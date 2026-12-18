import React, { useState, useEffect, useRef } from 'react';
import {
  BrainCircuit,
  Plus,
  Lock,
  Send,
  Sparkles,
  Trash2,
  MessageSquarePlus,
  Globe,
  Cpu,
  Copy,
  Check,
  ShieldAlert,
  Loader2,
  ArrowRight,
  Menu,
  X,
} from 'lucide-react';
import { MarkdownMessage } from './MarkdownMessage';

export interface AsiMessage {
  id: string;
  role: 'user' | 'model';
  text: string;
  timestamp: number;
  sources?: Array<{ title: string; uri: string }>;
}

export interface AsiChatSession {
  id: string;
  interest: string;
  createdAt: number;
  updatedAt: number;
  messages: AsiMessage[];
}

interface AsiInterestChatProps {
  userId?: string | null;
  isTimeLocked?: boolean;
  onOpenParentalControls?: () => void;
  safeMode?: boolean;
}

const STARTER_INTERESTS = [
  'Cybersecurity',
  'AI & Coding',
  'Football',
  'Space & Astronomy',
  'Medicine & Health',
  'Music Production',
  'Cooking & Culinary',
  'Finance & Investing',
];

function getStorageKey(userId?: string | null) {
  return `nexus_asi_chats_${userId || 'guest'}`;
}

function loadSessions(userId?: string | null): AsiChatSession[] {
  try {
    const raw = localStorage.getItem(getStorageKey(userId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveSessions(userId: string | null | undefined, sessions: AsiChatSession[]) {
  try {
    localStorage.setItem(getStorageKey(userId), JSON.stringify(sessions.slice(0, 40)));
  } catch {
    // ignore storage quota errors
  }
}

export const AsiInterestChat: React.FC<AsiInterestChatProps> = ({
  userId,
  isTimeLocked = false,
  onOpenParentalControls,
  safeMode = false,
}) => {
  const [sessions, setSessions] = useState<AsiChatSession[]>(() => loadSessions(userId));
  // Start on the "Ask Interest" new chat box when user has no sessions or clicks "+ New Interest Chat"
  const [activeSessionId, setActiveSessionId] = useState<string | null>(() => {
    const initial = loadSessions(userId);
    return initial.length > 0 ? initial[0].id : null;
  });

  const [interestDraft, setInterestDraft] = useState('');
  const [messageInput, setMessageInput] = useState('');
  const [isStreaming, setIsStreaming] = useState(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [webSearch, setWebSearch] = useState(false);
  const [deepThink, setDeepThink] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  // Sync when userId changes
  useEffect(() => {
    const loaded = loadSessions(userId);
    setSessions(loaded);
    setActiveSessionId(loaded.length > 0 ? loaded[0].id : null);
  }, [userId]);

  useEffect(() => {
    saveSessions(userId, sessions);
  }, [sessions, userId]);

  const activeSession = sessions.find(s => s.id === activeSessionId) || null;

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [activeSession?.messages.length, isStreaming]);

  const handleOpenNewChatBox = () => {
    if (isStreaming) {
      abortRef.current?.abort();
      setIsStreaming(false);
    }
    setErrorBanner(null);
    setInterestDraft('');
    setActiveSessionId(null);
    setMobileSidebarOpen(false);
  };

  const handleCreateInterestChat = (chosenInterest: string) => {
    const clean = chosenInterest.trim().slice(0, 100);
    if (!clean) return;
    if (isTimeLocked) {
      onOpenParentalControls?.();
      return;
    }

    const now = Date.now();
    const newSession: AsiChatSession = {
      id: `asi_${now}_${Math.random().toString(36).slice(2, 7)}`,
      interest: clean,
      createdAt: now,
      updatedAt: now,
      messages: [
        {
          id: `msg_welcome_${now}`,
          role: 'model',
          text:
            `ASI Interest Chat opened and locked to **${clean}**.\n\n` +
            `Ask me anything related to **${clean}** — I will strictly answer questions about this interest only. ` +
            `Want to explore a different topic later? Click **+ New Interest Chat** anytime.`,
          timestamp: now,
        },
      ],
    };

    setSessions(prev => [newSession, ...prev]);
    setActiveSessionId(newSession.id);
    setInterestDraft('');
    setErrorBanner(null);
    setMobileSidebarOpen(false);
  };

  const handleDeleteSession = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setSessions(prev => {
      const next = prev.filter(s => s.id !== id);
      if (activeSessionId === id) {
        setActiveSessionId(next.length > 0 ? next[0].id : null);
      }
      return next;
    });
  };

  const handleSendMessage = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!activeSession || isStreaming) return;
    if (isTimeLocked) {
      onOpenParentalControls?.();
      return;
    }

    const trimmed = messageInput.trim();
    if (!trimmed) return;

    const now = Date.now();
    const userMsg: AsiMessage = {
      id: `u_${now}`,
      role: 'user',
      text: trimmed,
      timestamp: now,
    };
    const modelMsgId = `m_${now + 1}`;
    const placeholderModelMsg: AsiMessage = {
      id: modelMsgId,
      role: 'model',
      text: '',
      timestamp: now + 1,
    };

    const historyPayload = activeSession.messages
      .filter(m => m.text.trim().length > 0)
      .slice(-16)
      .map(m => ({ role: m.role, text: m.text }));

    setSessions(prev =>
      prev.map(s =>
        s.id === activeSession.id
          ? {
              ...s,
              updatedAt: now,
              messages: [...s.messages, userMsg, placeholderModelMsg],
            }
          : s
      )
    );
    setMessageInput('');
    setErrorBanner(null);
    setIsStreaming(true);

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          message: trimmed,
          history: historyPayload,
          thinking: deepThink,
          webSearch,
          safeMode,
          stream: true,
          asiInterest: activeSession.interest,
        }),
      });

      const contentType = res.headers.get('content-type') || '';
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData?.error || `HTTP ${res.status}`);
      }

      if (contentType.includes('text/event-stream') && res.body) {
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        let accumulated = '';
        let finalSources: Array<{ title: string; uri: string }> = [];

        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split('\n');
          buffer = lines.pop() || '';

          for (const line of lines) {
            const cleanLine = line.trim();
            if (!cleanLine.startsWith('data:')) continue;
            const jsonStr = cleanLine.slice(5).trim();
            if (!jsonStr) continue;
            try {
              const evt = JSON.parse(jsonStr);
              if (evt.error) {
                throw new Error(evt.error);
              }
              if (typeof evt.delta === 'string' && evt.delta.length > 0) {
                accumulated += evt.delta;
                setSessions(prev =>
                  prev.map(s =>
                    s.id === activeSession.id
                      ? {
                          ...s,
                          updatedAt: Date.now(),
                          messages: s.messages.map(m =>
                            m.id === modelMsgId ? { ...m, text: accumulated } : m
                          ),
                        }
                      : s
                  )
                );
              }
              if (evt.done && Array.isArray(evt.sources)) {
                finalSources = evt.sources;
              }
            } catch (parseErr: any) {
              if (parseErr?.message && !String(parseErr.message).includes('JSON')) {
                throw parseErr;
              }
            }
          }
        }

        if (finalSources.length > 0) {
          setSessions(prev =>
            prev.map(s =>
              s.id === activeSession.id
                ? {
                    ...s,
                    messages: s.messages.map(m =>
                      m.id === modelMsgId ? { ...m, sources: finalSources } : m
                    ),
                  }
                : s
            )
          );
        }
      } else {
        const data = await res.json();
        const replyText = String(data?.text || 'No response returned.');
        const sources = Array.isArray(data?.sources) ? data.sources : [];
        setSessions(prev =>
          prev.map(s =>
            s.id === activeSession.id
              ? {
                  ...s,
                  updatedAt: Date.now(),
                  messages: s.messages.map(m =>
                    m.id === modelMsgId ? { ...m, text: replyText, sources } : m
                  ),
                }
              : s
          )
        );
      }
    } catch (err: any) {
      if (err?.name === 'AbortError') return;
      const errMsg = err?.message || 'Failed to get ASI response.';
      setErrorBanner(errMsg);
      setSessions(prev =>
        prev.map(s =>
          s.id === activeSession.id
            ? {
                ...s,
                messages: s.messages.map(m =>
                  m.id === modelMsgId && !m.text
                    ? { ...m, text: `Unable to reply right now: ${errMsg}` }
                    : m
                ),
              }
            : s
        )
      );
    } finally {
      setIsStreaming(false);
      abortRef.current = null;
    }
  };

  const handleCopy = (id: string, text: string) => {
    navigator.clipboard.writeText(text).catch(() => {});
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1500);
  };

  return (
    <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#090d16] shadow-2xl overflow-hidden flex flex-col lg:flex-row min-h-[72vh]">
      {/* Left Sidebar: Saved ASI Interest Chat Boxes */}
      <aside
        className={`${
          mobileSidebarOpen ? 'flex' : 'hidden'
        } lg:flex flex-col w-full lg:w-72 shrink-0 border-b lg:border-b-0 lg:border-r border-slate-200 dark:border-slate-800/90 bg-slate-50/90 dark:bg-[#060911] p-4 gap-3`}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-violet-600 to-fuchsia-600 flex items-center justify-center text-white shadow-md shadow-violet-600/25">
              <BrainCircuit className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-extrabold tracking-tight text-slate-900 dark:text-white">
                ASI Workspace
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Single-Interest AI Chats
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setMobileSidebarOpen(false)}
            className="lg:hidden p-1.5 rounded-lg text-slate-500 hover:bg-slate-200 dark:hover:bg-slate-800 cursor-pointer"
            aria-label="Close sidebar"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <button
          type="button"
          onClick={handleOpenNewChatBox}
          className="w-full py-2.5 px-3 rounded-xl bg-gradient-to-r from-violet-600 to-fuchsia-600 hover:from-violet-500 hover:to-fuchsia-500 text-white text-xs font-bold flex items-center justify-center gap-2 shadow-lg shadow-violet-600/25 transition-all cursor-pointer"
        >
          <MessageSquarePlus className="w-4 h-4" />
          <span>+ New Interest Chat</span>
        </button>

        <div className="flex-1 overflow-y-auto space-y-1.5 pr-1 max-h-[48vh] lg:max-h-[56vh]">
          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 px-1 pt-1">
            Your Interest Chats ({sessions.length})
          </div>
          {sessions.length === 0 ? (
            <div className="text-xs text-slate-500 dark:text-slate-400 px-2 py-4 rounded-xl border border-dashed border-slate-300 dark:border-slate-800 text-center">
              No interest chats yet. Pick an interest on the right to open your first ASI chat box.
            </div>
          ) : (
            sessions.map(session => {
              const isSelected = session.id === activeSessionId;
              return (
                <div
                  key={session.id}
                  onClick={() => {
                    setActiveSessionId(session.id);
                    setMobileSidebarOpen(false);
                    setErrorBanner(null);
                  }}
                  role="button"
                  tabIndex={0}
                  onKeyDown={e => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      setActiveSessionId(session.id);
                      setMobileSidebarOpen(false);
                    }
                  }}
                  className={`group flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl border transition-all cursor-pointer ${
                    isSelected
                      ? 'bg-violet-600/15 border-violet-500/60 text-slate-900 dark:text-white'
                      : 'bg-white dark:bg-slate-900/60 border-slate-200 dark:border-slate-800/80 text-slate-700 dark:text-slate-300 hover:border-violet-400/50'
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <Lock className="w-3 h-3 text-violet-500 dark:text-fuchsia-400 shrink-0" />
                      <span className="text-xs font-bold truncate">{session.interest}</span>
                    </div>
                    <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">
                      {session.messages.length} messages
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={e => handleDeleteSession(session.id, e)}
                    className="opacity-70 group-hover:opacity-100 p-1 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-500/10 transition-colors cursor-pointer"
                    title="Delete chat"
                    aria-label={`Delete ${session.interest} chat`}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              );
            })
          )}
        </div>
      </aside>

      {/* Main Content Area: Either "New Chat Box -> Ask Interest" OR Active Interest-Locked Chat */}
      <section className="flex-1 flex flex-col min-w-0 bg-white dark:bg-[#090d16]">
        {/* Top Bar */}
        <header className="px-4 sm:px-6 py-3.5 border-b border-slate-200 dark:border-slate-800/90 flex flex-wrap items-center justify-between gap-3 bg-slate-50/70 dark:bg-[#0b101b]">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setMobileSidebarOpen(prev => !prev)}
              className="lg:hidden p-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 cursor-pointer"
              aria-label="Toggle ASI chat list"
            >
              <Menu className="w-4 h-4" />
            </button>

            {activeSession ? (
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-violet-600/15 border border-violet-500/40 text-violet-700 dark:text-fuchsia-300 text-xs font-extrabold">
                    <Lock className="w-3.5 h-3.5" />
                    <span>Locked Strictly to: {activeSession.interest}</span>
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                  ASI only answers questions about {activeSession.interest}. Off-topic questions are blocked.
                </p>
              </div>
            ) : (
              <div>
                <h1 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-violet-500" />
                  <span>New ASI Chat Box</span>
                </h1>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Tell ASI your interest first to unlock a dedicated chat box.
                </p>
              </div>
            )}
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {activeSession && (
              <>
                <button
                  type="button"
                  onClick={() => setWebSearch(v => !v)}
                  className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold flex items-center gap-1.5 border transition-colors cursor-pointer ${
                    webSearch
                      ? 'bg-cyan-600/20 border-cyan-500 text-cyan-700 dark:text-cyan-300'
                      : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400'
                  }`}
                >
                  <Globe className="w-3.5 h-3.5" />
                  <span>Web Search</span>
                </button>
                <button
                  type="button"
                  onClick={() => setDeepThink(v => !v)}
                  className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold flex items-center gap-1.5 border transition-colors cursor-pointer ${
                    deepThink
                      ? 'bg-violet-600/20 border-violet-500 text-violet-700 dark:text-violet-300'
                      : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400'
                  }`}
                >
                  <Cpu className="w-3.5 h-3.5" />
                  <span>Deep Think</span>
                </button>
                <button
                  type="button"
                  onClick={handleOpenNewChatBox}
                  className="px-3 py-1.5 rounded-xl text-[11px] font-bold bg-violet-600 hover:bg-violet-500 text-white flex items-center gap-1.5 shadow-sm cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>New Chat Box</span>
                </button>
              </>
            )}
          </div>
        </header>

        {/* Body */}
        {!activeSession ? (
          /* NEW CHAT BOX -> ASKS "WHAT IS YOUR INTEREST?" FIRST */
          <div className="flex-1 flex items-center justify-center p-4 sm:p-8 overflow-y-auto">
            <div className="w-full max-w-2xl rounded-3xl border border-violet-500/30 bg-gradient-to-b from-violet-50/70 via-white to-white dark:from-violet-950/25 dark:via-[#0b101c] dark:to-[#090d16] p-6 sm:p-8 shadow-xl space-y-6">
              <div className="flex items-start gap-4">
                <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-violet-600 to-fuchsia-600 flex items-center justify-center text-white shrink-0 shadow-lg shadow-violet-600/30">
                  <BrainCircuit className="w-6 h-6" />
                </div>
                <div className="space-y-1.5">
                  <span className="inline-flex items-center gap-1 text-[11px] font-extrabold uppercase tracking-wider text-violet-600 dark:text-fuchsia-400">
                    <Lock className="w-3 h-3" />
                    <span>ASI Interest-Locked Chat Box</span>
                  </span>
                  <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white tracking-tight">
                    What is your interest?
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                    Tell me the topic you care about before we open this chat box. Once opened, the AI will{' '}
                    <strong className="text-slate-900 dark:text-white">only answer questions about your chosen interest</strong>{' '}
                    and ignore everything off-topic.
                  </p>
                </div>
              </div>

              <form
                onSubmit={e => {
                  e.preventDefault();
                  handleCreateInterestChat(interestDraft);
                }}
                className="space-y-3"
              >
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-200">
                  Enter your interest to open this chat box
                </label>
                <div className="flex flex-col sm:flex-row gap-2.5">
                  <input
                    type="text"
                    value={interestDraft}
                    onChange={e => setInterestDraft(e.target.value)}
                    placeholder="e.g. Cybersecurity, Robotics, Football, Chess, Cooking..."
                    maxLength={100}
                    autoFocus
                    className="flex-1 px-4 py-3 rounded-2xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-violet-500"
                  />
                  <button
                    type="submit"
                    disabled={!interestDraft.trim()}
                    className="px-5 py-3 rounded-2xl bg-gradient-to-r from-violet-600 to-fuchsia-600 hover:from-violet-500 hover:to-fuchsia-500 disabled:opacity-40 disabled:cursor-not-allowed text-white text-sm font-bold flex items-center justify-center gap-2 shadow-lg shadow-violet-600/25 transition-all cursor-pointer shrink-0"
                  >
                    <span>Open Interest Chat</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </form>

              <div className="space-y-2.5 pt-2 border-t border-slate-200 dark:border-slate-800/80">
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Or pick a starter interest
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {STARTER_INTERESTS.map(topic => (
                    <button
                      key={topic}
                      type="button"
                      onClick={() => handleCreateInterestChat(topic)}
                      className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/80 hover:border-violet-500 hover:bg-violet-50 dark:hover:bg-violet-950/30 text-xs font-semibold text-slate-700 dark:text-slate-200 text-left transition-all cursor-pointer truncate"
                    >
                      {topic}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        ) : (
          /* ACTIVE INTEREST-LOCKED CHAT THREAD */
          <>
            {errorBanner && (
              <div className="mx-4 sm:mx-6 mt-3 px-4 py-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-600 dark:text-rose-300 text-xs flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 shrink-0" />
                <span className="flex-1">{errorBanner}</span>
              </div>
            )}

            <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4 max-h-[56vh]">
              {activeSession.messages.map(msg => {
                const isUser = msg.role === 'user';
                return (
                  <div
                    key={msg.id}
                    className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}
                  >
                    <div
                      className={`max-w-[88%] sm:max-w-[78%] rounded-2xl px-4 py-3 text-sm ${
                        isUser
                          ? 'bg-gradient-to-r from-violet-600 to-fuchsia-600 text-white shadow-md shadow-violet-600/20'
                          : 'bg-slate-100 dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100'
                      }`}
                    >
                      {!isUser && (
                        <div className="flex items-center justify-between gap-3 mb-1.5 pb-1 border-b border-slate-200/70 dark:border-slate-800">
                          <span className="text-[10px] font-extrabold uppercase tracking-wider text-violet-600 dark:text-fuchsia-400 flex items-center gap-1">
                            <Lock className="w-3 h-3" />
                            <span>ASI · {activeSession.interest}</span>
                          </span>
                          {msg.text && (
                            <button
                              type="button"
                              onClick={() => handleCopy(msg.id, msg.text)}
                              className="text-[10px] text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 inline-flex items-center gap-1 cursor-pointer"
                            >
                              {copiedId === msg.id ? (
                                <>
                                  <Check className="w-3 h-3 text-emerald-500" />
                                  <span>Copied</span>
                                </>
                              ) : (
                                <>
                                  <Copy className="w-3 h-3" />
                                  <span>Copy</span>
                                </>
                              )}
                            </button>
                          )}
                        </div>
                      )}

                      {msg.text ? (
                        <MarkdownMessage
                          text={msg.text}
                          isUser={isUser}
                          inheritColor={isUser}
                        />
                      ) : (
                        <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                          <Loader2 className="w-3.5 h-3.5 animate-spin text-violet-500" />
                          <span>Thinking strictly within {activeSession.interest}...</span>
                        </div>
                      )}

                      {msg.sources && msg.sources.length > 0 && (
                        <div className="mt-2 pt-2 border-t border-slate-200 dark:border-slate-800 flex flex-wrap gap-1.5">
                          {msg.sources.map((src, idx) => (
                            <a
                              key={idx}
                              href={src.uri}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-[10px] px-2 py-0.5 rounded-md bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-cyan-700 dark:text-cyan-300 hover:underline truncate max-w-[200px]"
                            >
                              {src.title}
                            </a>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
              <div ref={messagesEndRef} />
            </div>

            {/* Composer */}
            <form
              onSubmit={handleSendMessage}
              className="p-3 sm:p-4 border-t border-slate-200 dark:border-slate-800/90 bg-slate-50/70 dark:bg-[#0b101b]"
            >
              <div className="flex items-end gap-2">
                <textarea
                  rows={1}
                  value={messageInput}
                  onChange={e => setMessageInput(e.target.value)}
                  onKeyDown={e => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      handleSendMessage();
                    }
                  }}
                  placeholder={`Ask strictly about ${activeSession.interest}...`}
                  className="flex-1 resize-none px-4 py-3 rounded-2xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-violet-500 max-h-36"
                />
                <button
                  type="submit"
                  disabled={!messageInput.trim() || isStreaming}
                  className="px-4 py-3 rounded-2xl bg-gradient-to-r from-violet-600 to-fuchsia-600 hover:from-violet-500 hover:to-fuchsia-500 disabled:opacity-40 disabled:cursor-not-allowed text-white font-bold text-sm flex items-center gap-1.5 shadow-lg shadow-violet-600/25 transition-all cursor-pointer shrink-0"
                >
                  {isStreaming ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Send className="w-4 h-4" />
                  )}
                  <span className="hidden sm:inline">Send</span>
                </button>
              </div>
            </form>
          </>
        )}
      </section>
    </div>
  );
};
