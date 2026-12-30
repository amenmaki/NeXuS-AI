import React, { useEffect, useState } from 'react';
import {
  Bot,
  Plus,
  MessageSquare,
  Pencil,
  Copy,
  Trash2,
  X,
  Check,
  Sparkles,
  Image as ImageIcon,
  Music,
  Code2,
  FileText,
} from 'lucide-react';
import {
  BOT_ICONS,
  BOT_THEME_META,
  BOTS_UPDATED_EVENT,
  BotCapabilities,
  BotMineralThemeId,
  NexusBot,
  loadActiveBotId,
  loadAllBots,
  saveActiveBotId,
  saveAllBots,
} from '../utils/nexusBots';

interface NexusBotsTabProps {
  onStartBotChat: (bot: NexusBot) => void;
}

const CAPABILITY_META: {
  key: keyof BotCapabilities;
  label: string;
  icon: React.FC<{ className?: string }>;
}[] = [
  { key: 'chat', label: 'Chat', icon: MessageSquare },
  { key: 'webCode', label: 'Web/Code', icon: Code2 },
  { key: 'imageFlux', label: 'Image FLUX.1', icon: ImageIcon },
  { key: 'music', label: 'Music /music', icon: Music },
  { key: 'fileExport', label: 'File Export', icon: FileText },
];

const DEFAULT_CAPABILITIES: BotCapabilities = {
  chat: true,
  webCode: true,
  imageFlux: true,
  music: false,
  fileExport: true,
};

const THEME_OPTIONS: BotMineralThemeId[] = [
  'marble-gold',
  'lapis-sapphire',
  'obsidian-cyan',
  'quartz-rose',
];

export const NexusBotsTab: React.FC<NexusBotsTabProps> = ({ onStartBotChat }) => {
  const [bots, setBots] = useState<NexusBot[]>(() => loadAllBots());
  const [activeBotId, setActiveBotId] = useState<string | null>(() => loadActiveBotId());
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Bot Creator Studio Drawer State
  const [isEditorOpen, setIsEditorOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [icon, setIcon] = useState(BOT_ICONS[0]);
  const [theme, setTheme] = useState<BotMineralThemeId>('marble-gold');
  const [role, setRole] = useState('');
  const [instructions, setInstructions] = useState('');
  const [capabilities, setCapabilities] = useState<BotCapabilities>(DEFAULT_CAPABILITIES);
  const [starters, setStarters] = useState<string[]>(['', '', '']);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    const syncBots = () => setBots(loadAllBots());
    const syncActive = () => setActiveBotId(loadActiveBotId());
    window.addEventListener(BOTS_UPDATED_EVENT, syncBots);
    window.addEventListener('nexus-active-bot-changed', syncActive);
    return () => {
      window.removeEventListener(BOTS_UPDATED_EVENT, syncBots);
      window.removeEventListener('nexus-active-bot-changed', syncActive);
    };
  }, []);

  const openCreateEditor = () => {
    setEditingId(null);
    setName('');
    setIcon('✨');
    setTheme('marble-gold');
    setRole('');
    setInstructions('');
    setCapabilities({ ...DEFAULT_CAPABILITIES });
    setStarters(['', '', '']);
    setFormError(null);
    setIsEditorOpen(true);
  };

  const openEditEditor = (bot: NexusBot) => {
    setEditingId(bot.id);
    setName(bot.name);
    setIcon(bot.icon);
    setTheme(bot.theme);
    setRole(bot.role);
    setInstructions(bot.instructions);
    setCapabilities({ ...bot.capabilities });
    setStarters([
      bot.starterPrompts[0] || '',
      bot.starterPrompts[1] || '',
      bot.starterPrompts[2] || '',
    ]);
    setFormError(null);
    setIsEditorOpen(true);
  };

  const handleSaveBot = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim();
    const cleanRole = role.trim();
    const cleanInstructions = instructions.trim();

    if (!cleanName) {
      setFormError('Give your bot a name.');
      return;
    }
    if (!cleanInstructions) {
      setFormError('Add system instructions or personality guidance so your bot knows how to respond.');
      return;
    }

    const cleanedStarters = starters.map((s) => s.trim()).filter(Boolean).slice(0, 3);
    const now = Date.now();

    let nextList: NexusBot[];
    if (editingId) {
      nextList = bots.map((b) =>
        b.id === editingId
          ? {
              ...b,
              name: cleanName,
              icon,
              theme,
              role: cleanRole || 'Custom NeXuS specialist',
              instructions: cleanInstructions,
              capabilities: { ...capabilities, chat: true },
              starterPrompts: cleanedStarters,
              updatedAt: now,
            }
          : b
      );
    } else {
      const created: NexusBot = {
        id: `bot_custom_${now}_${Math.random().toString(36).slice(2, 6)}`,
        name: cleanName,
        icon,
        theme,
        role: cleanRole || 'Custom NeXuS specialist',
        instructions: cleanInstructions,
        capabilities: { ...capabilities, chat: true },
        starterPrompts: cleanedStarters,
        builtIn: false,
        createdAt: now,
        updatedAt: now,
      };
      nextList = [created, ...bots];
    }

    setBots(nextList);
    saveAllBots(nextList);
    setIsEditorOpen(false);
    setFormError(null);
  };

  const handleDuplicate = (bot: NexusBot) => {
    const now = Date.now();
    const copy: NexusBot = {
      ...bot,
      id: `bot_custom_${now}_${Math.random().toString(36).slice(2, 6)}`,
      name: `${bot.name} Copy`,
      builtIn: false,
      createdAt: now,
      updatedAt: now,
      capabilities: { ...bot.capabilities },
      starterPrompts: [...bot.starterPrompts],
    };
    const nextList = [copy, ...bots];
    setBots(nextList);
    saveAllBots(nextList);
  };

  const handleDelete = (bot: NexusBot) => {
    if (bot.builtIn) return;
    if (confirmDeleteId !== bot.id) {
      setConfirmDeleteId(bot.id);
      window.setTimeout(() => {
        setConfirmDeleteId((prev) => (prev === bot.id ? null : prev));
      }, 4000);
      return;
    }
    const nextList = bots.filter((b) => b.id !== bot.id);
    setBots(nextList);
    saveAllBots(nextList);
    if (activeBotId === bot.id) {
      saveActiveBotId(null);
      setActiveBotId(null);
    }
    setConfirmDeleteId(null);
  };

  const handleStartChat = (bot: NexusBot) => {
    saveActiveBotId(bot.id);
    setActiveBotId(bot.id);
    onStartBotChat(bot);
  };

  return (
    <div className="h-full overflow-y-auto px-3 sm:px-6 py-4 sm:py-6">
      <div className="max-w-5xl mx-auto space-y-5">
        {/* Header */}
        <div className="rounded-3xl border border-amber-400/35 bg-gradient-to-br from-amber-500/10 via-white to-blue-600/10 dark:from-[#171625] dark:via-[#0d1428] dark:to-[#101c35] p-4 sm:p-6 shadow-lg flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-gradient-to-tr from-amber-500 via-yellow-400 to-blue-600 flex items-center justify-center text-white shadow-lg shadow-amber-500/25 shrink-0">
              <Bot className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-lg sm:text-xl font-extrabold text-slate-900 dark:text-amber-50 tracking-tight">
                NeXuS Bots
              </h1>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300">
                Build custom AI specialists with unique instructions, mineral themes, capabilities, and starter prompts. Stored locally on your device.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {activeBotId && (
              <button
                type="button"
                onClick={() => {
                  saveActiveBotId(null);
                  setActiveBotId(null);
                }}
                className="min-h-[40px] px-3.5 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                Exit Active Bot
              </button>
            )}
            <button
              type="button"
              onClick={openCreateEditor}
              className="min-h-[40px] px-4 rounded-xl bg-gradient-to-r from-amber-500 via-yellow-500 to-blue-600 hover:brightness-110 text-slate-950 font-extrabold text-xs sm:text-sm flex items-center gap-1.5 shadow-md cursor-pointer transition-all"
            >
              <Plus className="w-4 h-4" />
              <span>Create Bot</span>
            </button>
          </div>
        </div>

        {/* Bot Cards Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {bots.map((bot) => {
            const themeMeta = BOT_THEME_META[bot.theme] || BOT_THEME_META['marble-gold'];
            const isActive = activeBotId === bot.id;
            const enabledCaps = CAPABILITY_META.filter((c) => bot.capabilities[c.key]);

            return (
              <div
                key={bot.id}
                className={`rounded-3xl border bg-gradient-to-br ${themeMeta.cardGradient} ${
                  isActive
                    ? 'border-amber-400 ring-2 ring-amber-400/35 shadow-xl'
                    : themeMeta.accentRing
                } p-4 sm:p-5 flex flex-col justify-between gap-4 transition-all shadow-md`}
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-11 h-11 rounded-2xl bg-white/85 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-700 flex items-center justify-center text-2xl shadow-sm shrink-0">
                        {bot.icon}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <h2 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white truncate">
                            {bot.name}
                          </h2>
                          {isActive && (
                            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-400/40 shrink-0">
                              Active
                            </span>
                          )}
                        </div>
                        <span
                          className={`inline-block mt-0.5 text-[10px] font-bold px-2 py-0.5 rounded-full border ${themeMeta.badgeClass}`}
                        >
                          {themeMeta.name}
                          {bot.builtIn ? ' · Starter' : ''}
                        </span>
                      </div>
                    </div>
                  </div>

                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed line-clamp-2">
                    {bot.role}
                  </p>

                  {/* Capability chips */}
                  <div className="flex flex-wrap gap-1.5">
                    {enabledCaps.map((cap) => {
                      const CapIcon = cap.icon;
                      return (
                        <span
                          key={cap.key}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-white/75 dark:bg-slate-950/55 border border-slate-200/80 dark:border-slate-700/80 text-[10px] font-semibold text-slate-700 dark:text-slate-300"
                        >
                          <CapIcon className="w-3 h-3" />
                          <span>{cap.label}</span>
                        </span>
                      );
                    })}
                  </div>
                </div>

                {/* Actions */}
                <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-200/70 dark:border-slate-800/80">
                  <button
                    type="button"
                    onClick={() => handleStartChat(bot)}
                    className="flex-1 min-h-[36px] px-3 rounded-xl bg-slate-900 dark:bg-amber-400 text-white dark:text-slate-950 hover:opacity-90 text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer transition-opacity"
                  >
                    <MessageSquare className="w-3.5 h-3.5" />
                    <span>Chat</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => openEditEditor(bot)}
                    title="Edit bot"
                    className="min-w-[36px] min-h-[36px] rounded-xl bg-white/80 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-amber-400 flex items-center justify-center cursor-pointer transition-colors"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>

                  <button
                    type="button"
                    onClick={() => handleDuplicate(bot)}
                    title="Duplicate bot"
                    className="min-w-[36px] min-h-[36px] rounded-xl bg-white/80 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-cyan-400 flex items-center justify-center cursor-pointer transition-colors"
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </button>

                  {!bot.builtIn && (
                    <button
                      type="button"
                      onClick={() => handleDelete(bot)}
                      title={confirmDeleteId === bot.id ? 'Click again to confirm delete' : 'Delete bot'}
                      className={`min-h-[36px] rounded-xl border text-xs font-bold flex items-center justify-center gap-1 cursor-pointer transition-colors ${
                        confirmDeleteId === bot.id
                          ? 'px-2.5 bg-rose-600 border-rose-500 text-white'
                          : 'min-w-[36px] bg-white/80 dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-rose-600 dark:text-rose-400 hover:border-rose-400'
                      }`}
                    >
                      {confirmDeleteId === bot.id ? (
                        <>
                          <Check className="w-3.5 h-3.5" />
                          <span>Sure?</span>
                        </>
                      ) : (
                        <Trash2 className="w-3.5 h-3.5" />
                      )}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Bot Creator Studio Modal / Drawer */}
      {isEditorOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-end sm:items-center justify-center sm:p-4"
          onClick={() => setIsEditorOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-2xl max-h-[90dvh] bg-white dark:bg-[#0d1425] border border-amber-400/35 rounded-t-3xl sm:rounded-3xl shadow-2xl flex flex-col overflow-hidden"
          >
            {/* Modal Header */}
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <Sparkles className="w-4 h-4 text-amber-500" />
                <h2 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white">
                  {editingId ? 'Edit NeXuS Bot' : 'Bot Creator Studio'}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setIsEditorOpen(false)}
                aria-label="Close Bot Creator"
                className="min-w-[36px] min-h-[36px] rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-600 dark:text-slate-300 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Form Body */}
            <form onSubmit={handleSaveBot} className="flex-1 overflow-y-auto p-5 space-y-4">
              {formError && (
                <div className="rounded-xl bg-rose-500/15 border border-rose-400/40 px-3 py-2 text-xs text-rose-700 dark:text-rose-200">
                  {formError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">
                    Bot Name
                  </label>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    maxLength={48}
                    placeholder="e.g., Architect Oracle"
                    className="w-full min-h-[42px] rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 px-3 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-amber-400"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">
                    Role / Short Description
                  </label>
                  <input
                    type="text"
                    value={role}
                    onChange={(e) => setRole(e.target.value)}
                    maxLength={120}
                    placeholder="e.g., Systems design & clean diagrams"
                    className="w-full min-h-[42px] rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 px-3 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-amber-400"
                  />
                </div>
              </div>

              {/* Icon Picker */}
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
                  Icon
                </label>
                <div className="flex flex-wrap gap-2">
                  {BOT_ICONS.map((emoji) => (
                    <button
                      key={emoji}
                      type="button"
                      onClick={() => setIcon(emoji)}
                      className={`w-10 h-10 rounded-xl text-xl border flex items-center justify-center cursor-pointer transition-all ${
                        icon === emoji
                          ? 'bg-amber-400/25 border-amber-400 scale-105'
                          : 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 hover:border-slate-400'
                      }`}
                    >
                      {emoji}
                    </button>
                  ))}
                </div>
              </div>

              {/* Mineral Theme Color */}
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
                  Mineral Theme Color
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {THEME_OPTIONS.map((tId) => {
                    const meta = BOT_THEME_META[tId];
                    const selected = theme === tId;
                    return (
                      <button
                        key={tId}
                        type="button"
                        onClick={() => setTheme(tId)}
                        className={`min-h-[40px] px-2.5 rounded-xl border text-xs font-bold bg-gradient-to-br ${meta.cardGradient} ${
                          selected
                            ? 'border-amber-400 ring-2 ring-amber-400/40 text-slate-900 dark:text-white'
                            : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                        } cursor-pointer transition-all`}
                      >
                        {meta.name}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* System Instructions */}
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">
                  System Instructions / Personality
                </label>
                <textarea
                  value={instructions}
                  onChange={(e) => setInstructions(e.target.value)}
                  rows={4}
                  maxLength={2500}
                  placeholder="Define how this bot thinks, writes, formats answers, and uses tools..."
                  className="w-full rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 px-3 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-amber-400 resize-y"
                />
              </div>

              {/* Capabilities Toggles */}
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
                  Default Capabilities
                </label>
                <div className="flex flex-wrap gap-2">
                  {CAPABILITY_META.map((cap) => {
                    const CapIcon = cap.icon;
                    const active = capabilities[cap.key];
                    const locked = cap.key === 'chat';
                    return (
                      <button
                        key={cap.key}
                        type="button"
                        disabled={locked}
                        onClick={() =>
                          setCapabilities((prev) => ({
                            ...prev,
                            [cap.key]: !prev[cap.key],
                          }))
                        }
                        className={`min-h-[36px] px-3 rounded-xl border text-xs font-bold flex items-center gap-1.5 transition-colors ${
                          locked ? 'cursor-default opacity-90' : 'cursor-pointer'
                        } ${
                          active
                            ? 'bg-indigo-600/15 border-indigo-400/60 text-indigo-700 dark:text-indigo-200'
                            : 'bg-slate-50 dark:bg-slate-950 border-slate-300 dark:border-slate-700 text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        <CapIcon className="w-3.5 h-3.5" />
                        <span>{cap.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Quick Starter Prompts (up to 3) */}
              <div className="space-y-2">
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Quick Starter Prompts (Up to 3)
                </label>
                {[0, 1, 2].map((idx) => (
                  <input
                    key={idx}
                    type="text"
                    value={starters[idx]}
                    onChange={(e) => {
                      const val = e.target.value;
                      setStarters((prev) => prev.map((s, i) => (i === idx ? val : s)));
                    }}
                    maxLength={140}
                    placeholder={`Starter prompt ${idx + 1} (optional)`}
                    className="w-full min-h-[38px] rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 px-3 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-amber-400"
                  />
                ))}
              </div>

              {/* Footer Buttons */}
              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsEditorOpen(false)}
                  className="min-h-[40px] px-4 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="min-h-[40px] px-5 rounded-xl bg-gradient-to-r from-amber-500 to-blue-600 text-white text-xs font-extrabold cursor-pointer shadow-md hover:brightness-110"
                >
                  {editingId ? 'Save Changes' : 'Create Bot'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
