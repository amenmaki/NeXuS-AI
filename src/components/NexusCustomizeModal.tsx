import React, { useState, useRef, useEffect } from 'react';
import {
  X,
  Sparkles,
  MessageSquarePlus,
  Palette,
  SlidersHorizontal,
  Send,
  Trash2,
  Check,
  Search,
  ToggleLeft,
  ToggleRight,
  Wand2,
  Loader2,
  Play,
  Upload,
  Image as ImageIcon,
  Plug,
  Pencil,
  Activity,
  Eye,
  EyeOff,
} from 'lucide-react';
import {
  NexusCustomRule,
  NexusSystemConnector,
  CustomUploadedBubbleFrame,
  CUSTOM_RULE_PRESETS,
  SYSTEM_CONNECTOR_TEMPLATES,
  SUGGESTED_BUBBLE_FRAMES,
  CHAT_BACKGROUNDS_13,
  CHAT_FILTERS_40,
  ChatVisualFilter,
  buildCustomInstructionPrompt,
  createAutoBubbleFromImageFile,
  compressBackgroundImageFile,
} from '../data/nexusCustomization';
import { BubbleFrameEmblem, getSuggestedBubbleFrame } from './ChatBubbleFrame';

interface CustomizeMiniMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  isRuleSaved?: boolean;
}

interface NexusCustomizeModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialTab?: 'rules' | 'bubbles' | 'backgrounds' | 'filters' | 'systems';
  rules: NexusCustomRule[];
  onUpdateRules: (nextRules: NexusCustomRule[]) => void;
  systemConnectors: NexusSystemConnector[];
  onUpdateSystemConnectors: (nextConnectors: NexusSystemConnector[]) => void;
  selectedBubbleFrameId: string;
  onSelectBubbleFrame: (frameId: string) => void;
  customBubbleFrames: CustomUploadedBubbleFrame[];
  onAddCustomBubbleFrame: (frame: CustomUploadedBubbleFrame) => void;
  onDeleteCustomBubbleFrame: (frameId: string) => void;
  bubbleApplyMode: 'live_all' | 'after_save';
  onChangeBubbleApplyMode: (mode: 'live_all' | 'after_save') => void;
  selectedBgId: string;
  customBgDataUrl: string;
  onSelectBg: (bgId: string, uploadedDataUrl?: string) => void;
  selectedFilterId: string;
  onSelectFilter: (filterId: string) => void;
  safeMode?: boolean;
}

export const NexusCustomizeModal: React.FC<NexusCustomizeModalProps> = ({
  isOpen,
  onClose,
  initialTab = 'rules',
  rules,
  onUpdateRules,
  systemConnectors,
  onUpdateSystemConnectors,
  selectedBubbleFrameId,
  onSelectBubbleFrame,
  customBubbleFrames,
  onAddCustomBubbleFrame,
  onDeleteCustomBubbleFrame,
  bubbleApplyMode,
  onChangeBubbleApplyMode,
  selectedBgId,
  customBgDataUrl,
  onSelectBg,
  selectedFilterId,
  onSelectFilter,
  safeMode = false,
}) => {
  const [activeTab, setActiveTab] = useState<'rules' | 'bubbles' | 'backgrounds' | 'filters' | 'systems'>(initialTab);
  const [ruleChatMode, setRuleChatMode] = useState<'teach' | 'test'>('teach');
  const [customInput, setCustomInput] = useState('');
  const [isTestingRule, setIsTestingRule] = useState(false);
  const [miniMessages, setMiniMessages] = useState<CustomizeMiniMessage[]>([
    {
      id: 'init_1',
      role: 'assistant',
      text: "Hey! 👋 Tell me how you want NeXuS to behave! For example: \"If I say bye, reply in 3 languages: Chinese, Amharic, and English\" 🌍✨",
    },
  ]);

  const [filterSearch, setFilterSearch] = useState('');
  const [filterCategory, setFilterCategory] = useState<'All' | ChatVisualFilter['category']>('All');
  const [customBubbleName, setCustomBubbleName] = useState('');
  const [customBubbleSide, setCustomBubbleSide] = useState<'left' | 'right'>('left');
  const [isBuildingBubble, setIsBuildingBubble] = useState(false);
  const [isUploadingBg, setIsUploadingBg] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  // Editable System Connector Form State
  const [editingConnectorId, setEditingConnectorId] = useState<string | null>(null);
  const [connName, setConnName] = useState('');
  const [connCategory, setConnCategory] = useState<NexusSystemConnector['category']>('Webhook');
  const [connEndpointUrl, setConnEndpointUrl] = useState('');
  const [connMethod, setConnMethod] = useState<NexusSystemConnector['method']>('POST');
  const [connAuthHeader, setConnAuthHeader] = useState('Authorization');
  const [connAuthToken, setConnAuthToken] = useState('');
  const [connShowToken, setConnShowToken] = useState(false);
  const [connDescription, setConnDescription] = useState('');
  const [connPayloadJson, setConnPayloadJson] = useState('{\n  "source": "NeXuS AI"\n}');
  const [connFormError, setConnFormError] = useState<string | null>(null);
  const [testingConnectorId, setTestingConnectorId] = useState<string | null>(null);
  const [connectorTestResult, setConnectorTestResult] = useState<{
    id: string;
    ok: boolean;
    message: string;
    preview?: string;
  } | null>(null);

  const miniEndRef = useRef<HTMLDivElement | null>(null);
  const bubbleFileInputRef = useRef<HTMLInputElement | null>(null);
  const bgFileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (isOpen) {
      setActiveTab(initialTab);
      setUploadError(null);
    }
  }, [isOpen, initialTab]);

  useEffect(() => {
    miniEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [miniMessages]);

  if (!isOpen) return null;

  const activeFrame = getSuggestedBubbleFrame(selectedBubbleFrameId, customBubbleFrames);
  const activeFilter = CHAT_FILTERS_40.find(f => f.id === selectedFilterId) || CHAT_FILTERS_40[0];
  const activeBgPreset = CHAT_BACKGROUNDS_13.find(b => b.id === selectedBgId);

  const handleUploadCustomBubbleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadError(null);
    setIsBuildingBubble(true);
    try {
      const created = await createAutoBubbleFromImageFile(file, customBubbleName, customBubbleSide);
      onAddCustomBubbleFrame(created);
      onSelectBubbleFrame(created.id);
      setCustomBubbleName('');
    } catch (err: any) {
      setUploadError(err?.message || 'Could not create custom chat bubble from image.');
    } finally {
      setIsBuildingBubble(false);
    }
  };

  const handleUploadBgFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadError(null);
    setIsUploadingBg(true);
    try {
      const compressedDataUrl = await compressBackgroundImageFile(file);
      onSelectBg('custom_device_bg', compressedDataUrl);
    } catch (err: any) {
      setUploadError(err?.message || 'Could not load background image from device.');
    } finally {
      setIsUploadingBg(false);
    }
  };

  const handleTeachOrTestSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const prompt = customInput.trim();
    if (!prompt || isTestingRule) return;

    const userMsg: CustomizeMiniMessage = {
      id: `cm_u_${Date.now()}`,
      role: 'user',
      text: prompt,
    };
    setCustomInput('');

    if (ruleChatMode === 'teach') {
      const newRule: NexusCustomRule = {
        id: `rule_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        instruction: prompt,
        active: true,
        createdAt: Date.now(),
      };
      const nextRules = [newRule, ...rules];
      onUpdateRules(nextRules);

      setMiniMessages(prev => [
        ...prev,
        userMsg,
        {
          id: `cm_a_${Date.now() + 1}`,
          role: 'assistant',
          isRuleSaved: true,
          text: `Saved & activated! ✅ NeXuS will now follow: "${prompt}". Switch to "Test Rule" right below or chat anywhere in NeXuS to try it out! 🚀`,
        },
      ]);
      return;
    }

    // Live test mode against /api/chat with active customization rules
    setMiniMessages(prev => [...prev, userMsg]);
    setIsTestingRule(true);
    try {
      const customPrompt = buildCustomInstructionPrompt(rules, systemConnectors);
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: prompt,
          agenticMode: true,
          safeMode,
          systemInstruction: customPrompt || undefined,
        }),
      });
      const data = await res.json().catch(() => ({}));
      const replyText =
        data?.text ||
        data?.error ||
        'Could not reach NeXuS test preview. Your rules are saved cleanly!';
      setMiniMessages(prev => [
        ...prev,
        {
          id: `cm_t_${Date.now()}`,
          role: 'assistant',
          text: replyText,
        },
      ]);
    } catch {
      setMiniMessages(prev => [
        ...prev,
        {
          id: `cm_err_${Date.now()}`,
          role: 'assistant',
          text: 'Network error while testing preview, but your rule is saved! ✨',
        },
      ]);
    } finally {
      setIsTestingRule(false);
    }
  };

  const handleAddPreset = (instruction: string, label: string) => {
    const alreadyExists = rules.some(
      r => r.instruction.trim().toLowerCase() === instruction.trim().toLowerCase()
    );
    if (!alreadyExists) {
      onUpdateRules([
        {
          id: `rule_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          instruction,
          active: true,
          createdAt: Date.now(),
        },
        ...rules,
      ]);
    }
    setMiniMessages(prev => [
      ...prev,
      {
        id: `cm_p_${Date.now()}`,
        role: 'assistant',
        isRuleSaved: true,
        text: `Preset activated: ${label}! ✨ Try typing a matching phrase in "Test Rule" or main chat!`,
      },
    ]);
  };

  const filteredFilters = CHAT_FILTERS_40.filter(f => {
    const matchesCat = filterCategory === 'All' || f.category === filterCategory;
    const q = filterSearch.trim().toLowerCase();
    const matchesQuery =
      !q ||
      f.name.toLowerCase().includes(q) ||
      f.category.toLowerCase().includes(q) ||
      String(f.index) === q;
    return matchesCat && matchesQuery;
  });

  const activeRuleCount = rules.filter(r => r.active).length;
  const activeSystemCount = systemConnectors.filter(c => c.active).length;

  const resetConnectorForm = () => {
    setEditingConnectorId(null);
    setConnName('');
    setConnCategory('Webhook');
    setConnEndpointUrl('');
    setConnMethod('POST');
    setConnAuthHeader('Authorization');
    setConnAuthToken('');
    setConnDescription('');
    setConnPayloadJson('{\n  "source": "NeXuS AI"\n}');
    setConnFormError(null);
  };

  const handleSaveSystemConnector = (e: React.FormEvent) => {
    e.preventDefault();
    setConnFormError(null);
    const cleanName = connName.trim();
    const cleanUrl = connEndpointUrl.trim();
    if (!cleanName) {
      setConnFormError('Please enter a system name.');
      return;
    }
    try {
      const parsed = new URL(cleanUrl);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        throw new Error('Only http:// or https:// URLs are supported.');
      }
    } catch {
      setConnFormError('Please enter a valid http:// or https:// endpoint URL.');
      return;
    }

    if (editingConnectorId) {
      onUpdateSystemConnectors(
        systemConnectors.map(c =>
          c.id === editingConnectorId
            ? {
                ...c,
                name: cleanName,
                category: connCategory,
                endpointUrl: cleanUrl,
                method: connMethod,
                authHeaderName: connAuthHeader.trim() || 'Authorization',
                authToken: connAuthToken.trim(),
                description: connDescription.trim() || `Connected ${connCategory} system`,
                defaultPayloadJson: connPayloadJson.trim(),
                updatedAt: Date.now(),
              }
            : c
        )
      );
      resetConnectorForm();
      return;
    }

    const created: NexusSystemConnector = {
      id: `sys_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name: cleanName,
      category: connCategory,
      endpointUrl: cleanUrl,
      method: connMethod,
      authHeaderName: connAuthHeader.trim() || 'Authorization',
      authToken: connAuthToken.trim(),
      description: connDescription.trim() || `Connected ${connCategory} system`,
      defaultPayloadJson: connPayloadJson.trim(),
      active: true,
      updatedAt: Date.now(),
    };
    onUpdateSystemConnectors([created, ...systemConnectors]);
    resetConnectorForm();
  };

  const handleEditConnector = (conn: NexusSystemConnector) => {
    setEditingConnectorId(conn.id);
    setConnName(conn.name);
    setConnCategory(conn.category);
    setConnEndpointUrl(conn.endpointUrl);
    setConnMethod(conn.method);
    setConnAuthHeader(conn.authHeaderName || 'Authorization');
    setConnAuthToken(conn.authToken || '');
    setConnDescription(conn.description || '');
    setConnPayloadJson(conn.defaultPayloadJson || '');
    setConnFormError(null);
  };

  const handleTestSystemConnector = async (conn: NexusSystemConnector) => {
    setTestingConnectorId(conn.id);
    setConnectorTestResult(null);
    try {
      const res = await fetch('/api/system-connector/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          endpointUrl: conn.endpointUrl,
          method: conn.method,
          authHeaderName: conn.authHeaderName,
          authToken: conn.authToken,
          payload: conn.defaultPayloadJson || { source: 'NeXuS AI', ping: true },
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setConnectorTestResult({
          id: conn.id,
          ok: false,
          message: data?.error || `Test failed (HTTP ${res.status})`,
        });
        return;
      }
      const previewStr =
        typeof data.preview === 'string'
          ? data.preview.slice(0, 260)
          : JSON.stringify(data.preview, null, 2).slice(0, 260);
      setConnectorTestResult({
        id: conn.id,
        ok: Boolean(data.ok),
        message: `HTTP ${data.status} ${data.statusText || ''} (${data.latencyMs}ms)`,
        preview: previewStr,
      });
      onUpdateSystemConnectors(
        systemConnectors.map(item =>
          item.id === conn.id ? { ...item, lastStatus: `HTTP ${data.status} (${data.latencyMs}ms)` } : item
        )
      );
    } catch (err: any) {
      setConnectorTestResult({
        id: conn.id,
        ok: false,
        message: err?.message || 'Could not reach connector proxy.',
      });
    } finally {
      setTestingConnectorId(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4">
      <div className="w-full max-w-4xl max-h-[90vh] flex flex-col bg-white dark:bg-[#0d1426] border border-slate-200 dark:border-slate-700/90 rounded-2xl shadow-2xl overflow-hidden">
        {/* Top Modal Header */}
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0a1020] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-indigo-600 via-purple-600 to-cyan-500 flex items-center justify-center text-white shadow">
              <SlidersHorizontal className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                <span>Customize NeXuS Studio</span>
                {activeRuleCount > 0 && (
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
                    {activeRuleCount} Rule{activeRuleCount > 1 ? 's' : ''} Active
                  </span>
                )}
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Teach custom AI rules, pick Suggested character bubbles, and switch between 40 live chat filters
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white cursor-pointer"
            aria-label="Close Customization Studio"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="px-5 py-2.5 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0d1426] flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('rules')}
            className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              activeTab === 'rules'
                ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/25'
                : 'bg-slate-100 dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-800 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <MessageSquarePlus className="w-3.5 h-3.5" />
            <span>NeXuS Customization Chat Box</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('bubbles')}
            className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              activeTab === 'bubbles'
                ? 'bg-gradient-to-r from-indigo-600 to-pink-600 text-white shadow-md'
                : 'bg-slate-100 dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-800 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Palette className="w-3.5 h-3.5" />
            <span>Bubbles (12 + Upload)</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('backgrounds')}
            className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              activeTab === 'backgrounds'
                ? 'bg-gradient-to-r from-purple-600 to-indigo-600 text-white shadow-md'
                : 'bg-slate-100 dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-800 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <ImageIcon className="w-3.5 h-3.5" />
            <span>13 Backgrounds + Device</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('filters')}
            className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
              activeTab === 'filters'
                ? 'bg-cyan-600 text-white shadow-md shadow-cyan-600/25'
                : 'bg-slate-100 dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-800 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Wand2 className="w-3.5 h-3.5" />
            <span>40 Chat Filters</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('systems')}
            className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
              activeTab === 'systems'
                ? 'bg-emerald-600 text-white shadow-md shadow-emerald-600/25'
                : 'bg-slate-100 dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-800 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Plug className="w-3.5 h-3.5" />
            <span>System Connector ({activeSystemCount})</span>
          </button>
        </div>

        {/* Scrollable Content Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-5">
          {/* TAB 1: CUSTOMIZATION CHAT BOX & BEHAVIOR RULES */}
          {activeTab === 'rules' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
              {/* Left / Main: Dedicated Interactive Customization Chat Box */}
              <div className="lg:col-span-7 flex flex-col bg-slate-50 dark:bg-[#090e1c] border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden min-h-[380px] max-h-[520px]">
                <div className="px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 bg-white dark:bg-[#0c1326]">
                  <div className="flex items-center gap-2 text-xs font-bold text-slate-900 dark:text-white">
                    <Sparkles className="w-4 h-4 text-indigo-500" />
                    <span>Customization Chat Box</span>
                  </div>
                  <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-900 p-0.5 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px]">
                    <button
                      type="button"
                      onClick={() => setRuleChatMode('teach')}
                      className={`px-2.5 py-1 rounded-md font-bold cursor-pointer transition-colors ${
                        ruleChatMode === 'teach'
                          ? 'bg-indigo-600 text-white'
                          : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      Teach Rule
                    </button>
                    <button
                      type="button"
                      onClick={() => setRuleChatMode('test')}
                      className={`flex items-center gap-1 px-2.5 py-1 rounded-md font-bold cursor-pointer transition-colors ${
                        ruleChatMode === 'test'
                          ? 'bg-emerald-600 text-white'
                          : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      <Play className="w-2.5 h-2.5 fill-current" /> Test Rule
                    </button>
                  </div>
                </div>

                {/* Mini Chat Stream */}
                <div className="flex-1 overflow-y-auto p-3.5 space-y-3">
                  {miniMessages.map(m => (
                    <div
                      key={m.id}
                      className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
                    >
                      <div
                        className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed whitespace-pre-wrap ${
                          m.role === 'user'
                            ? 'bg-indigo-600 text-white font-medium'
                            : m.isRuleSaved
                              ? 'bg-emerald-500/15 dark:bg-emerald-950/40 border border-emerald-500/40 text-emerald-900 dark:text-emerald-200'
                              : 'bg-white dark:bg-[#141d33] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100'
                        }`}
                      >
                        {m.text}
                      </div>
                    </div>
                  ))}
                  {isTestingRule && (
                    <div className="flex justify-start">
                      <div className="px-3.5 py-2 rounded-2xl bg-white dark:bg-[#141d33] border border-slate-200 dark:border-slate-700 text-xs text-indigo-600 dark:text-cyan-300 flex items-center gap-2">
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>Testing your custom NeXuS rules...</span>
                      </div>
                    </div>
                  )}
                  <div ref={miniEndRef} />
                </div>

                {/* Mini Customization Input Box */}
                <form
                  onSubmit={handleTeachOrTestSubmit}
                  className="p-2.5 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1326] flex items-center gap-2"
                >
                  <input
                    type="text"
                    value={customInput}
                    onChange={e => setCustomInput(e.target.value)}
                    placeholder={
                      ruleChatMode === 'teach'
                        ? 'Example: If I say bye, answer in Chinese, Amharic & English...'
                        : 'Test it here! Type e.g. "bye" or "hello"...'
                    }
                    className="flex-1 bg-slate-100 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:border-indigo-500"
                    disabled={isTestingRule}
                  />
                  <button
                    type="submit"
                    disabled={!customInput.trim() || isTestingRule}
                    className={`px-3.5 py-2 rounded-xl text-xs font-bold text-white flex items-center gap-1.5 cursor-pointer disabled:opacity-40 shrink-0 ${
                      ruleChatMode === 'test'
                        ? 'bg-emerald-600 hover:bg-emerald-500'
                        : 'bg-indigo-600 hover:bg-indigo-500'
                    }`}
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>{ruleChatMode === 'teach' ? 'Save Rule' : 'Test'}</span>
                  </button>
                </form>
              </div>

              {/* Right Column: One-Tap Presets + Active Rules List */}
              <div className="lg:col-span-5 space-y-4">
                {/* Presets */}
                <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-[#0a1020] border border-slate-200 dark:border-slate-800 space-y-2.5">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    One-Tap Customization Examples
                  </p>
                  <div className="space-y-1.5">
                    {CUSTOM_RULE_PRESETS.map(p => (
                      <button
                        key={p.label}
                        type="button"
                        onClick={() => handleAddPreset(p.instruction, p.label)}
                        className="w-full text-left px-3 py-2 rounded-xl bg-white dark:bg-slate-900 hover:border-indigo-500 border border-slate-200 dark:border-slate-700/80 text-xs transition-all cursor-pointer flex items-center justify-between gap-2"
                      >
                        <span className="font-semibold text-slate-800 dark:text-slate-100 truncate">
                          {p.emoji} {p.label}
                        </span>
                        <span className="text-[10px] font-bold text-indigo-600 dark:text-cyan-300 shrink-0">
                          + Add
                        </span>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Active Saved Rules */}
                <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-[#0a1020] border border-slate-200 dark:border-slate-800 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      Your Saved NeXuS Rules ({rules.length})
                    </p>
                    {rules.length > 0 && (
                      <button
                        type="button"
                        onClick={() => onUpdateRules([])}
                        className="text-[10px] font-semibold text-rose-600 dark:text-rose-400 hover:underline cursor-pointer"
                      >
                        Clear All
                      </button>
                    )}
                  </div>

                  {rules.length === 0 ? (
                    <p className="text-xs text-slate-500 dark:text-slate-400 py-3">
                      No custom rules yet. Type any instruction in the Customization Chat Box on the left or tap an example above!
                    </p>
                  ) : (
                    <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                      {rules.map(rule => (
                        <div
                          key={rule.id}
                          className={`p-2.5 rounded-xl border text-xs flex items-start justify-between gap-2 ${
                            rule.active
                              ? 'bg-white dark:bg-slate-900 border-indigo-500/40 text-slate-900 dark:text-slate-100'
                              : 'bg-slate-100/60 dark:bg-slate-900/40 border-slate-200 dark:border-slate-800 text-slate-400 line-through'
                          }`}
                        >
                          <span className="leading-snug break-words flex-1">{rule.instruction}</span>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() =>
                                onUpdateRules(
                                  rules.map(r => (r.id === rule.id ? { ...r, active: !r.active } : r))
                                )
                              }
                              title={rule.active ? 'Disable rule' : 'Enable rule'}
                              className="p-1 text-indigo-600 dark:text-cyan-400 cursor-pointer"
                            >
                              {rule.active ? (
                                <ToggleRight className="w-4 h-4" />
                              ) : (
                                <ToggleLeft className="w-4 h-4 text-slate-400" />
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() => onUpdateRules(rules.filter(r => r.id !== rule.id))}
                              title="Delete rule"
                              className="p-1 text-slate-400 hover:text-rose-500 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: SUGGESTED CHARACTER BUBBLE FRAMES (ALL 12 FROM SCREENSHOT) */}
          {activeTab === 'bubbles' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h4 className="text-lg font-extrabold text-slate-900 dark:text-white">Suggested</h4>
                  <p className="text-xs text-slate-600 dark:text-slate-400 max-w-md">
                    The bubble applies to all chats. It affects messages you send after saving (or toggle Live All below).
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-900 p-1 rounded-xl border border-slate-200 dark:border-slate-700 text-[11px]">
                    <button
                      type="button"
                      onClick={() => onChangeBubbleApplyMode('live_all')}
                      className={`px-2.5 py-1 rounded-lg font-bold cursor-pointer ${
                        bubbleApplyMode === 'live_all'
                          ? 'bg-indigo-600 text-white'
                          : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      Live All Messages
                    </button>
                    <button
                      type="button"
                      onClick={() => onChangeBubbleApplyMode('after_save')}
                      className={`px-2.5 py-1 rounded-lg font-bold cursor-pointer ${
                        bubbleApplyMode === 'after_save'
                          ? 'bg-indigo-600 text-white'
                          : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      New After Saving
                    </button>
                  </div>

                  {selectedBubbleFrameId !== 'none' && (
                    <button
                      type="button"
                      onClick={() => onSelectBubbleFrame('none')}
                      className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
                    >
                      Reset Default
                    </button>
                  )}
                </div>
              </div>

              {/* Auto-Create Chat Bubble From Uploaded Image File */}
              <div className="p-3.5 rounded-2xl bg-indigo-50/70 dark:bg-[#0e172f] border border-indigo-200 dark:border-indigo-500/30 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
                      <Upload className="w-3.5 h-3.5 text-indigo-500" />
                      <span>Upload Any Image to Auto-Create a Custom Chat Bubble</span>
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      NeXuS automatically extracts colors from your photo, builds a themed gradient bubble frame, and embeds your image!
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <input
                    ref={bubbleFileInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleUploadCustomBubbleFile}
                    className="hidden"
                  />
                  <input
                    type="text"
                    value={customBubbleName}
                    onChange={e => setCustomBubbleName(e.target.value)}
                    placeholder="Bubble name (optional)..."
                    className="flex-1 min-w-[140px] bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-1.5 text-xs text-slate-900 dark:text-white"
                  />
                  <div className="flex items-center gap-1 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl p-0.5 text-[11px]">
                    <button
                      type="button"
                      onClick={() => setCustomBubbleSide('left')}
                      className={`px-2 py-1 rounded-lg font-bold cursor-pointer ${
                        customBubbleSide === 'left'
                          ? 'bg-indigo-600 text-white'
                          : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      Left Crest
                    </button>
                    <button
                      type="button"
                      onClick={() => setCustomBubbleSide('right')}
                      className={`px-2 py-1 rounded-lg font-bold cursor-pointer ${
                        customBubbleSide === 'right'
                          ? 'bg-indigo-600 text-white'
                          : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      Right Crest
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => bubbleFileInputRef.current?.click()}
                    disabled={isBuildingBubble}
                    className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow disabled:opacity-50"
                  >
                    {isBuildingBubble ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
                    <span>{isBuildingBubble ? 'Building Bubble...' : 'Upload Image & Create'}</span>
                  </button>
                </div>

                {uploadError && (
                  <p className="text-[11px] text-rose-600 dark:text-rose-400 font-semibold">{uploadError}</p>
                )}

                {customBubbleFrames.length > 0 && (
                  <div className="pt-2 border-t border-indigo-200/70 dark:border-slate-800 space-y-1.5">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      Your Uploaded Image Bubbles ({customBubbleFrames.length})
                    </p>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                      {customBubbleFrames.map(cf => {
                        const isSel = selectedBubbleFrameId === cf.id;
                        return (
                          <div key={cf.id} className="relative group">
                            <button
                              type="button"
                              onClick={() => onSelectBubbleFrame(isSel ? 'none' : cf.id)}
                              style={{
                                background: cf.surfaceBg,
                                borderColor: cf.borderColor,
                                boxShadow: cf.glowShadow,
                              }}
                              className={`w-full h-14 rounded-2xl border-2 px-2.5 flex items-center gap-2 cursor-pointer transition-all ${
                                cf.badgeSide === 'right' ? 'flex-row-reverse justify-between' : 'justify-between'
                              } ${isSel ? 'ring-2 ring-white dark:ring-cyan-400 scale-[1.02]' : ''}`}
                            >
                              <BubbleFrameEmblem frameId={cf.id} imageDataUrl={cf.imageDataUrl} size="md" />
                              <span className={`text-xs font-bold truncate ${cf.textColorClass}`}>{cf.name}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteCustomBubbleFrame(cf.id)}
                              title="Remove uploaded bubble"
                              className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-rose-600 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity shadow cursor-pointer"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              {/* 3-Column x 4-Row Suggested Bubble Grid (Exact 12 from image) */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 bg-slate-900 dark:bg-[#11131f] p-4 rounded-2xl border border-slate-700/80">
                {SUGGESTED_BUBBLE_FRAMES.map(frame => {
                  const isSelected = selectedBubbleFrameId === frame.id;
                  return (
                    <button
                      key={frame.id}
                      type="button"
                      onClick={() => onSelectBubbleFrame(isSelected ? 'none' : frame.id)}
                      className={`group flex flex-col items-center gap-2 p-3 rounded-2xl border-2 transition-all cursor-pointer ${
                        isSelected
                          ? 'border-white bg-white/10 shadow-xl scale-[1.02]'
                          : 'border-transparent hover:border-white/30 bg-white/5 hover:bg-white/10'
                      }`}
                    >
                      {/* Bubble Visual Card */}
                      <div
                        style={{
                          background: frame.surfaceBg,
                          borderColor: frame.borderColor,
                          boxShadow: frame.glowShadow,
                        }}
                        className={`w-full h-14 sm:h-16 rounded-2xl border-2 px-2.5 flex items-center ${
                          frame.badgeSide === 'right' ? 'flex-row-reverse justify-between' : 'justify-between'
                        } relative overflow-hidden`}
                      >
                        <div className="z-10">
                          <BubbleFrameEmblem frameId={frame.id} size="md" />
                        </div>
                        <div
                          className={`flex-1 px-2 flex flex-col gap-1 ${
                            frame.badgeSide === 'right' ? 'items-start' : 'items-end'
                          }`}
                        >
                          <span
                            className={`h-1.5 w-10 rounded-full opacity-55 ${
                              frame.textColorClass.includes('white') || frame.textColorClass.includes('50')
                                ? 'bg-white'
                                : 'bg-slate-900'
                            }`}
                          />
                          <span
                            className={`h-1.5 w-7 rounded-full opacity-35 ${
                              frame.textColorClass.includes('white') || frame.textColorClass.includes('50')
                                ? 'bg-white'
                                : 'bg-slate-900'
                            }`}
                          />
                        </div>

                        {isSelected && (
                          <span className="absolute top-1 right-1 w-4 h-4 rounded-full bg-white text-indigo-700 flex items-center justify-center shadow">
                            <Check className="w-2.5 h-2.5 stroke-[3]" />
                          </span>
                        )}
                      </div>

                      <span className="text-xs font-bold text-white tracking-tight">
                        {frame.name}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Live Bubble Preview */}
              <div className="p-3.5 rounded-2xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
                <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                  Live Preview ({activeFrame ? activeFrame.name : 'Standard NeXuS'}):
                </span>
                <div
                  style={
                    activeFrame
                      ? {
                          background: activeFrame.surfaceBg,
                          borderColor: activeFrame.borderColor,
                          boxShadow: activeFrame.glowShadow,
                        }
                      : undefined
                  }
                  className={`px-4 py-2.5 rounded-2xl border-2 text-xs font-semibold flex items-center gap-2.5 ${
                    activeFrame
                      ? activeFrame.textColorClass
                      : 'bg-indigo-600 text-white border-indigo-500'
                  }`}
                >
                  {activeFrame && activeFrame.badgeSide === 'left' && (
                    <BubbleFrameEmblem frameId={activeFrame.id} imageDataUrl={activeFrame.imageDataUrl} size="sm" />
                  )}
                  <span>Hey! Looking awesome in NeXuS today! ✨</span>
                  {activeFrame && activeFrame.badgeSide === 'right' && (
                    <BubbleFrameEmblem frameId={activeFrame.id} imageDataUrl={activeFrame.imageDataUrl} size="sm" />
                  )}
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: 13 CHAT BOX BACKGROUNDS + DEVICE FILE UPLOAD */}
          {activeTab === 'backgrounds' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h4 className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                    <span>13 Chat Box Backgrounds &amp; Device Wallpaper</span>
                  </h4>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Pick any of the 13 curated NeXuS backgrounds or upload a photo straight from your device.
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <input
                    ref={bgFileInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleUploadBgFile}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => bgFileInputRef.current?.click()}
                    disabled={isUploadingBg}
                    className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-indigo-600 to-cyan-600 hover:from-indigo-500 hover:to-cyan-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow disabled:opacity-50"
                  >
                    {isUploadingBg ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
                    <span>Upload from Device</span>
                  </button>

                  {selectedBgId !== 'none' && (
                    <button
                      type="button"
                      onClick={() => onSelectBg('none')}
                      className="px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
                    >
                      Reset Default
                    </button>
                  )}
                </div>
              </div>

              {uploadError && (
                <p className="text-xs text-rose-600 dark:text-rose-400 font-semibold">{uploadError}</p>
              )}

              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3 max-h-[380px] overflow-y-auto pr-1">
                {/* Custom Uploaded Device Wallpaper Card (if uploaded) */}
                {customBgDataUrl && (
                  <button
                    type="button"
                    onClick={() => onSelectBg('custom_device_bg', customBgDataUrl)}
                    className={`p-2 rounded-xl border text-left transition-all cursor-pointer flex flex-col gap-1.5 ${
                      selectedBgId === 'custom_device_bg'
                        ? 'bg-indigo-500/15 border-indigo-500 ring-1 ring-indigo-400 shadow'
                        : 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-800'
                    }`}
                  >
                    <div className="w-full h-20 rounded-lg overflow-hidden relative border border-white/15">
                      <img src={customBgDataUrl} alt="My Uploaded Background" className="w-full h-full object-cover" />
                      {selectedBgId === 'custom_device_bg' && (
                        <span className="absolute top-1.5 right-1.5 w-5 h-5 rounded-full bg-white text-indigo-700 flex items-center justify-center shadow">
                          <Check className="w-3 h-3 stroke-[3]" />
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] font-bold text-slate-900 dark:text-white truncate">
                      My Device Photo
                    </p>
                  </button>
                )}

                {/* 13 Curated Backgrounds */}
                {CHAT_BACKGROUNDS_13.map(bg => {
                  const isSel = selectedBgId === bg.id;
                  return (
                    <button
                      key={bg.id}
                      type="button"
                      onClick={() => onSelectBg(bg.id)}
                      className={`p-2 rounded-xl border text-left transition-all cursor-pointer flex flex-col gap-1.5 ${
                        isSel
                          ? 'bg-indigo-500/15 border-indigo-500 ring-1 ring-indigo-400 shadow'
                          : 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-indigo-500/50'
                      }`}
                    >
                      <div
                        style={!bg.imageUrl ? { background: bg.backgroundCss } : undefined}
                        className="w-full h-20 rounded-lg overflow-hidden relative border border-white/15"
                      >
                        {bg.imageUrl && (
                          <img src={bg.imageUrl} alt={bg.name} className="w-full h-full object-cover" />
                        )}
                        <span className="absolute bottom-1 left-1 px-1.5 py-0.5 rounded bg-black/55 text-[10px] font-mono text-white font-bold">
                          #{bg.index}
                        </span>
                        {isSel && (
                          <span className="absolute top-1.5 right-1.5 w-5 h-5 rounded-full bg-white text-indigo-700 flex items-center justify-center shadow">
                            <Check className="w-3 h-3 stroke-[3]" />
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] font-bold text-slate-900 dark:text-white truncate">
                        {bg.name}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* TAB 3: 40 VISUAL CHAT FILTERS */}
          {activeTab === 'filters' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h4 className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                    <span>40 Chat Box Visual Filters</span>
                    <span className="text-[11px] font-mono px-2 py-0.5 rounded-md bg-cyan-500/15 text-cyan-700 dark:text-cyan-300 border border-cyan-500/30">
                      Active: #{activeFilter.index} {activeFilter.name}
                    </span>
                  </h4>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Transforms your Chat Box lighting, mood, contrast, and color atmosphere in real time.
                  </p>
                </div>

                {/* Filter Search */}
                <div className="relative w-full sm:w-56">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    value={filterSearch}
                    onChange={e => setFilterSearch(e.target.value)}
                    placeholder="Search 40 filters..."
                    className="w-full bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl pl-8 pr-7 py-1.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-cyan-500"
                  />
                  {filterSearch && (
                    <button
                      type="button"
                      onClick={() => setFilterSearch('')}
                      className="absolute right-2 top-2 text-slate-400 hover:text-slate-700 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              {/* Category Filter Strip */}
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    'All',
                    'Original',
                    'Neon & Cyber',
                    'Cinema & Film',
                    'Warm & Vintage',
                    'Cool & Glass',
                    'Art & Fx',
                  ] as const
                ).map(cat => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setFilterCategory(cat)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                      filterCategory === cat
                        ? 'bg-cyan-600 text-white'
                        : 'bg-slate-100 dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-800'
                    }`}
                  >
                    {cat === 'All' ? `All (${CHAT_FILTERS_40.length})` : cat}
                  </button>
                ))}
              </div>

              {/* 40 Filters Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 gap-2.5 max-h-[380px] overflow-y-auto pr-1">
                {filteredFilters.map(f => {
                  const isActive = selectedFilterId === f.id;
                  return (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => onSelectFilter(f.id)}
                      className={`p-2 rounded-xl border text-left transition-all cursor-pointer flex flex-col gap-1.5 ${
                        isActive
                          ? 'bg-cyan-500/15 border-cyan-500 ring-1 ring-cyan-400 shadow'
                          : 'bg-slate-50 dark:bg-slate-900/90 border-slate-200 dark:border-slate-800 hover:border-cyan-500/50'
                      }`}
                    >
                      <div
                        style={{
                          background: f.swatchGradient,
                          filter: f.cssFilter,
                        }}
                        className="w-full h-11 rounded-lg relative flex items-center justify-center overflow-hidden border border-white/15"
                      >
                        <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-black/45 text-white">
                          #{f.index}
                        </span>
                        {isActive && (
                          <span className="absolute top-1 right-1 w-4 h-4 rounded-full bg-white text-cyan-700 flex items-center justify-center shadow">
                            <Check className="w-2.5 h-2.5 stroke-[3]" />
                          </span>
                        )}
                      </div>
                      <div>
                        <p className="text-[11px] font-bold text-slate-900 dark:text-white truncate">
                          {f.name}
                        </p>
                        <p className="text-[9px] text-slate-500 dark:text-slate-400 truncate">
                          {f.category}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* TAB 5: EDITABLE EXTERNAL SYSTEM CONNECTOR */}
          {activeTab === 'systems' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
              {/* Left Form: Add or Edit System Connector */}
              <form
                onSubmit={handleSaveSystemConnector}
                className="lg:col-span-6 p-4 rounded-2xl bg-slate-50 dark:bg-[#0a1020] border border-slate-200 dark:border-slate-800 space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h4 className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
                      <Plug className="w-4 h-4 text-emerald-500" />
                      <span>{editingConnectorId ? 'Edit Connected System' : 'Connect External System'}</span>
                    </h4>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Link REST APIs, Webhooks, CRMs, or automation workflows so NeXuS can read and trigger them.
                    </p>
                  </div>
                  {editingConnectorId && (
                    <button
                      type="button"
                      onClick={resetConnectorForm}
                      className="px-2.5 py-1 rounded-lg bg-slate-200 dark:bg-slate-800 text-[11px] font-bold text-slate-700 dark:text-slate-200 cursor-pointer whitespace-nowrap"
                    >
                      Cancel Edit
                    </button>
                  )}
                </div>

                {/* Quick Templates */}
                <div className="flex flex-wrap gap-1.5">
                  {SYSTEM_CONNECTOR_TEMPLATES.map(tpl => (
                    <button
                      key={tpl.name}
                      type="button"
                      onClick={() => {
                        setEditingConnectorId(null);
                        setConnName(tpl.name);
                        setConnCategory(tpl.category);
                        setConnEndpointUrl(tpl.endpointUrl);
                        setConnMethod(tpl.method);
                        setConnAuthHeader(tpl.authHeaderName || 'Authorization');
                        setConnAuthToken('');
                        setConnDescription(tpl.description);
                        setConnPayloadJson(tpl.defaultPayloadJson || '');
                        setConnFormError(null);
                      }}
                      className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 hover:border-emerald-500 border border-slate-200 dark:border-slate-700 text-[10px] font-semibold text-slate-700 dark:text-slate-200 cursor-pointer whitespace-nowrap"
                    >
                      + {tpl.name}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[10px] font-bold uppercase text-slate-500 dark:text-slate-400 mb-1">
                      System Name
                    </label>
                    <input
                      type="text"
                      value={connName}
                      onChange={e => setConnName(e.target.value)}
                      placeholder="e.g. Company Orders API"
                      className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold uppercase text-slate-500 dark:text-slate-400 mb-1">
                      Category & Method
                    </label>
                    <div className="flex gap-1.5">
                      <select
                        value={connCategory}
                        onChange={e => setConnCategory(e.target.value as NexusSystemConnector['category'])}
                        className="flex-1 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl px-2 py-2 text-xs text-slate-800 dark:text-slate-200"
                      >
                        <option value="Webhook">Webhook</option>
                        <option value="REST API">REST API</option>
                        <option value="Automation">Automation</option>
                        <option value="Database / ERP">Database / ERP</option>
                        <option value="Messaging">Messaging</option>
                        <option value="Custom">Custom</option>
                      </select>
                      <select
                        value={connMethod}
                        onChange={e => setConnMethod(e.target.value as NexusSystemConnector['method'])}
                        className="w-20 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl px-2 py-2 text-xs font-mono font-bold text-slate-800 dark:text-slate-200"
                      >
                        <option value="POST">POST</option>
                        <option value="GET">GET</option>
                        <option value="PUT">PUT</option>
                        <option value="PATCH">PATCH</option>
                      </select>
                    </div>
                  </div>
                </div>

                <div>
                  <label className="block text-[10px] font-bold uppercase text-slate-500 dark:text-slate-400 mb-1">
                    System Endpoint URL (HTTPS / HTTP)
                  </label>
                  <input
                    type="url"
                    value={connEndpointUrl}
                    onChange={e => setConnEndpointUrl(e.target.value)}
                    placeholder="https://api.example.com/v1/webhook"
                    className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-mono text-slate-900 dark:text-white focus:outline-none focus:border-emerald-500"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[10px] font-bold uppercase text-slate-500 dark:text-slate-400 mb-1">
                      Auth Header Name (Optional)
                    </label>
                    <input
                      type="text"
                      value={connAuthHeader}
                      onChange={e => setConnAuthHeader(e.target.value)}
                      placeholder="Authorization"
                      className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-mono text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold uppercase text-slate-500 dark:text-slate-400 mb-1">
                      Token / API Key (Optional)
                    </label>
                    <div className="relative flex items-center">
                      <input
                        type={connShowToken ? 'text' : 'password'}
                        value={connAuthToken}
                        onChange={e => setConnAuthToken(e.target.value)}
                        placeholder="Bearer token or secret"
                        className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl pl-3 pr-8 py-2 text-xs font-mono text-slate-900 dark:text-white"
                      />
                      <button
                        type="button"
                        onClick={() => setConnShowToken(p => !p)}
                        className="absolute right-2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                        title={connShowToken ? 'Hide token' : 'Show token'}
                      >
                        {connShowToken ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                  </div>
                </div>

                <div>
                  <label className="block text-[10px] font-bold uppercase text-slate-500 dark:text-slate-400 mb-1">
                    AI Purpose & Access Notes
                  </label>
                  <input
                    type="text"
                    value={connDescription}
                    onChange={e => setConnDescription(e.target.value)}
                    placeholder="e.g. Send daily reports or check stock levels when requested"
                    className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white"
                  />
                </div>

                {connMethod !== 'GET' && (
                  <div>
                    <label className="block text-[10px] font-bold uppercase text-slate-500 dark:text-slate-400 mb-1">
                      Default JSON Payload (Optional)
                    </label>
                    <textarea
                      rows={2}
                      value={connPayloadJson}
                      onChange={e => setConnPayloadJson(e.target.value)}
                      placeholder='{"event":"nexus_trigger"}'
                      className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-[11px] font-mono text-slate-900 dark:text-white"
                    />
                  </div>
                )}

                {connFormError && (
                  <p className="text-xs font-semibold text-rose-600 dark:text-rose-400">{connFormError}</p>
                )}

                <button
                  type="submit"
                  className="w-full py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold shadow cursor-pointer flex items-center justify-center gap-1.5"
                >
                  <Plug className="w-3.5 h-3.5" />
                  <span>{editingConnectorId ? 'Save Changes to System' : 'Add Connected System'}</span>
                </button>
              </form>

              {/* Right Panel: Connected Systems List & Test Results */}
              <div className="lg:col-span-6 space-y-3">
                <div className="p-4 rounded-2xl bg-slate-50 dark:bg-[#0a1020] border border-slate-200 dark:border-slate-800 space-y-3">
                  <div className="flex items-center justify-between">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      Connected Systems ({systemConnectors.length})
                    </p>
                    <span className="text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
                      {activeSystemCount} Active for NeXuS AI
                    </span>
                  </div>

                  {systemConnectors.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-6 text-center space-y-1.5">
                      <Plug className="w-7 h-7 text-slate-400 mx-auto" />
                      <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                        No external systems connected yet
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        Pick a template or enter your API / Webhook URL on the left. You can edit, test, or disable any system anytime.
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-2.5 max-h-[340px] overflow-y-auto pr-1">
                      {systemConnectors.map(conn => {
                        const isTesting = testingConnectorId === conn.id;
                        const testRes = connectorTestResult?.id === conn.id ? connectorTestResult : null;
                        return (
                          <div
                            key={conn.id}
                            className={`p-3 rounded-xl border text-xs space-y-2 transition-colors ${
                              conn.active
                                ? 'bg-white dark:bg-slate-900 border-emerald-500/40'
                                : 'bg-slate-100/70 dark:bg-slate-900/40 border-slate-200 dark:border-slate-800 opacity-75'
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0 space-y-0.5">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <span className="font-extrabold text-slate-900 dark:text-white truncate">
                                    {conn.name}
                                  </span>
                                  <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-mono font-bold text-cyan-700 dark:text-cyan-300">
                                    {conn.method}
                                  </span>
                                  <span className="px-1.5 py-0.5 rounded bg-emerald-500/10 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
                                    {conn.category}
                                  </span>
                                </div>
                                <p className="text-[10px] font-mono text-slate-500 dark:text-slate-400 truncate">
                                  {conn.endpointUrl}
                                </p>
                                <p className="text-[11px] text-slate-600 dark:text-slate-300 line-clamp-2">
                                  {conn.description}
                                </p>
                              </div>

                              <div className="flex items-center gap-1 shrink-0">
                                <button
                                  type="button"
                                  onClick={() =>
                                    onUpdateSystemConnectors(
                                      systemConnectors.map(item =>
                                        item.id === conn.id ? { ...item, active: !item.active } : item
                                      )
                                    )
                                  }
                                  title={conn.active ? 'Disable access' : 'Enable access'}
                                  className="p-1 text-emerald-600 dark:text-emerald-400 cursor-pointer"
                                >
                                  {conn.active ? (
                                    <ToggleRight className="w-4 h-4" />
                                  ) : (
                                    <ToggleLeft className="w-4 h-4 text-slate-400" />
                                  )}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleEditConnector(conn)}
                                  title="Edit system connection"
                                  className="p-1 text-slate-500 hover:text-indigo-500 cursor-pointer"
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (editingConnectorId === conn.id) resetConnectorForm();
                                    onUpdateSystemConnectors(systemConnectors.filter(item => item.id !== conn.id));
                                  }}
                                  title="Remove system"
                                  className="p-1 text-slate-400 hover:text-rose-500 cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>

                            <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-slate-200 dark:border-slate-800">
                              <span className="text-[10px] font-mono text-slate-500 dark:text-slate-400">
                                {conn.lastStatus || 'Not tested yet'}
                              </span>
                              <button
                                type="button"
                                onClick={() => void handleTestSystemConnector(conn)}
                                disabled={isTesting}
                                className="px-2.5 py-1 rounded-lg bg-slate-900 dark:bg-slate-800 hover:bg-slate-700 text-white text-[10px] font-bold flex items-center gap-1 cursor-pointer disabled:opacity-50 whitespace-nowrap"
                              >
                                {isTesting ? (
                                  <Loader2 className="w-3 h-3 animate-spin" />
                                ) : (
                                  <Activity className="w-3 h-3 text-emerald-400" />
                                )}
                                <span>{isTesting ? 'Testing...' : 'Test Connection'}</span>
                              </button>
                            </div>

                            {testRes && (
                              <div
                                className={`p-2 rounded-lg text-[10px] space-y-1 border ${
                                  testRes.ok
                                    ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-800 dark:text-emerald-200'
                                    : 'bg-rose-500/10 border-rose-500/30 text-rose-700 dark:text-rose-200'
                                }`}
                              >
                                <div className="font-bold">{testRes.message}</div>
                                {testRes.preview && (
                                  <pre className="font-mono text-[10px] whitespace-pre-wrap break-all opacity-85 max-h-20 overflow-y-auto">
                                    {testRes.preview}
                                  </pre>
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0a1020] flex items-center justify-between gap-3">
          <div className="text-[11px] text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-2">
            <span>
              Bubble:{' '}
              <strong className="text-slate-900 dark:text-white">
                {activeFrame ? activeFrame.name : 'Default'}
              </strong>
            </span>
            <span>·</span>
            <span>
              Bg:{' '}
              <strong className="text-slate-900 dark:text-white">
                {selectedBgId === 'custom_device_bg'
                  ? 'Device Photo'
                  : activeBgPreset
                    ? activeBgPreset.name
                    : 'Default'}
              </strong>
            </span>
            <span>·</span>
            <span>
              Filter:{' '}
              <strong className="text-slate-900 dark:text-white">
                #{activeFilter.index} {activeFilter.name}
              </strong>
            </span>
            <span>·</span>
            <span>
              Rules: <strong className="text-slate-900 dark:text-white">{activeRuleCount}</strong>
            </span>
            <span>·</span>
            <span>
              Systems: <strong className="text-slate-900 dark:text-white">{activeSystemCount}</strong>
            </span>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold shadow cursor-pointer shrink-0"
          >
            Done & Apply
          </button>
        </div>
      </div>
    </div>
  );
};
