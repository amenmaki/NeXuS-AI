import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Music,
  Sparkles,
  Disc3,
  AlertCircle,
  CheckCircle2,
  Clock,
  Trash2,
  SlidersHorizontal,
} from 'lucide-react';
import { NexusThinkingStatus } from './NexusThinkingStatus';
import { SunoAudioCard } from './SunoAudioCard';
import {
  SUNO_MODEL_OPTIONS,
  SUNO_VAULT_UPDATED_EVENT,
  SunoConfigResponse,
  SunoTrack,
  clearMusicVault,
  fetchSunoConfig,
  isSunoErrorStatus,
  isSunoTerminalStatus,
  loadMusicVault,
  pollSunoStatus,
  removeTrackFromMusicVault,
  saveTracksToMusicVault,
  startSunoGeneration,
} from '../utils/sunoMusic';

const QUICK_PROMPTS = [
  {
    label: 'Lapis Synthwave',
    prompt: 'Uplifting cyberpunk synthwave anthem with shimmering arpeggios and crisp punchy drums',
    style: 'Synthwave, Electronic, Cinematic',
    title: 'Lapis Horizon',
    instrumental: true,
  },
  {
    label: 'Golden Lo-Fi',
    prompt: 'Warm midnight lo-fi study beat with soft piano chords, vinyl crackle, and gentle bass',
    style: 'Lo-Fi Hip Hop, Chill, Jazz Piano',
    title: 'Marble Rain',
    instrumental: true,
  },
  {
    label: 'Epic Vocal Pop',
    prompt: 'Inspiring futuristic pop song about building bright dreams out of marble, lapis, and light',
    style: 'Dream Pop, Anthemic, Ethereal Vocals',
    title: 'Circuits of Gold',
    instrumental: false,
  },
];

export const SunoMusicTab: React.FC = () => {
  const [config, setConfig] = useState<SunoConfigResponse | null>(null);
  const [prompt, setPrompt] = useState('');
  const [style, setStyle] = useState('');
  const [title, setTitle] = useState('');
  const [instrumental, setInstrumental] = useState(false);
  const [model, setModel] = useState('V6');

  const [activeTaskId, setActiveTaskId] = useState<string | null>(null);
  const [activeStatus, setActiveStatus] = useState<string>('');
  const [isGenerating, setIsGenerating] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [latestTracks, setLatestTracks] = useState<SunoTrack[]>([]);
  const [vault, setVault] = useState<SunoTrack[]>(() => loadMusicVault());
  const [confirmClearVault, setConfirmClearVault] = useState(false);

  const pollTimerRef = useRef<number | null>(null);
  const mountedRef = useRef(true);

  const stopPolling = useCallback(() => {
    if (pollTimerRef.current !== null) {
      window.clearTimeout(pollTimerRef.current);
      pollTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    void fetchSunoConfig()
      .then((cfg) => {
        if (!mountedRef.current) return;
        setConfig(cfg);
        if (cfg.defaultModel) setModel(cfg.defaultModel);
      })
      .catch(() => {
        if (!mountedRef.current) return;
        setConfig({
          sunoConfigured: false,
          defaultModel: 'V6',
          models: SUNO_MODEL_OPTIONS.map((m) => m.id),
        });
      });

    const syncVault = () => setVault(loadMusicVault());
    window.addEventListener(SUNO_VAULT_UPDATED_EVENT, syncVault);
    return () => {
      mountedRef.current = false;
      stopPolling();
      window.removeEventListener(SUNO_VAULT_UPDATED_EVENT, syncVault);
    };
  }, [stopPolling]);

  const pollTask = useCallback(
    async (taskId: string, startedAt: number) => {
      if (!mountedRef.current) return;
      if (Date.now() - startedAt > 180_000) {
        setIsGenerating(false);
        setActiveStatus('');
        setErrorMsg('Generation is taking longer than expected. Please check again shortly.');
        return;
      }

      try {
        const res = await pollSunoStatus(taskId);
        if (!mountedRef.current) return;

        setActiveStatus(res.status);
        if (res.tracks.length > 0) {
          setLatestTracks(res.tracks);
          const merged = saveTracksToMusicVault(res.tracks);
          setVault(merged);
        }

        if (isSunoErrorStatus(res.status)) {
          setIsGenerating(false);
          setErrorMsg(res.error || `Music generation ended with status: ${res.status}`);
          return;
        }

        if (isSunoTerminalStatus(res.status)) {
          setIsGenerating(false);
          setActiveTaskId(null);
          return;
        }

        pollTimerRef.current = window.setTimeout(() => {
          void pollTask(taskId, startedAt);
        }, 3500);
      } catch (err: any) {
        if (!mountedRef.current) return;
        setIsGenerating(false);
        setErrorMsg(err?.message || 'Lost connection while polling track status.');
      }
    },
    []
  );

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanPrompt = prompt.trim();
    if (!cleanPrompt) {
      setErrorMsg('Please describe the song, mood, or lyrics you want to create.');
      return;
    }

    stopPolling();
    setErrorMsg(null);
    setLatestTracks([]);
    setIsGenerating(true);
    setActiveStatus('PENDING');

    const hasCustomFields = Boolean(style.trim() || title.trim());

    try {
      const started = await startSunoGeneration({
        prompt: cleanPrompt,
        style: style.trim() || undefined,
        title: title.trim() || undefined,
        instrumental,
        customMode: hasCustomFields,
        model,
      });

      if (!mountedRef.current) return;
      setActiveTaskId(started.taskId);
      setActiveStatus(started.status || 'PENDING');
      pollTimerRef.current = window.setTimeout(() => {
        void pollTask(started.taskId, Date.now());
      }, 3000);
    } catch (err: any) {
      if (!mountedRef.current) return;
      setIsGenerating(false);
      setActiveStatus('');
      setErrorMsg(err?.message || 'Unable to start music generation.');
    }
  };

  const handleRemoveTrack = (id: string) => {
    setVault(removeTrackFromMusicVault(id));
  };

  const handleClearVault = () => {
    if (!confirmClearVault) {
      setConfirmClearVault(true);
      window.setTimeout(() => setConfirmClearVault(false), 4000);
      return;
    }
    clearMusicVault();
    setVault([]);
    setConfirmClearVault(false);
  };

  const statusStepLabel =
    activeStatus === 'TEXT_SUCCESS'
      ? 'Lyrics & arrangement composed — rendering audio...'
      : activeStatus === 'FIRST_SUCCESS'
        ? 'First track ready — mastering second variation...'
        : activeStatus === 'SUCCESS'
          ? 'Mastered and added to your Music Vault'
          : 'Submitting & synthesizing via SunoAPI.org...';

  return (
    <div className="h-full overflow-y-auto px-3 sm:px-6 py-4 sm:py-6">
      <div className="max-w-4xl mx-auto space-y-5">
        {/* Header Card */}
        <div className="rounded-3xl border border-amber-400/35 bg-gradient-to-br from-violet-600/10 via-white to-amber-500/10 dark:from-[#1b1230] dark:via-[#0d1428] dark:to-[#1d1722] p-4 sm:p-6 shadow-lg">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-2xl bg-gradient-to-tr from-violet-600 via-indigo-500 to-amber-400 flex items-center justify-center text-white shadow-lg shadow-violet-500/30 shrink-0">
                <Music className="w-5 h-5" />
              </div>
              <div>
                <h1 className="text-lg sm:text-xl font-extrabold text-slate-900 dark:text-amber-50 tracking-tight">
                  NeXuS Music Studio
                </h1>
                <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300">
                  Compose full vocal songs or instrumentals via SunoAPI.org — or use{' '}
                  <span className="font-mono text-violet-600 dark:text-amber-300 font-bold">/music</span> right inside Omni Chat.
                </p>
              </div>
            </div>

            {config && (
              <div
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-[11px] font-bold ${
                  config.sunoConfigured
                    ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-700 dark:text-emerald-300'
                    : 'bg-amber-500/15 border-amber-400/45 text-amber-800 dark:text-amber-200'
                }`}
              >
                {config.sunoConfigured ? (
                  <>
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>SunoAPI Ready</span>
                  </>
                ) : (
                  <>
                    <AlertCircle className="w-3.5 h-3.5" />
                    <span>Key Needed</span>
                  </>
                )}
              </div>
            )}
          </div>

          {config && !config.sunoConfigured && (
            <div className="mt-4 rounded-2xl bg-amber-500/10 border border-amber-400/40 p-3 text-xs text-amber-900 dark:text-amber-100 flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
              <span>
                Add your <span className="font-mono font-bold">SUNOAPI_KEY</span> environment variable in your app Secrets / Settings to enable live track generation. Your key stays strictly server-side.
              </span>
            </div>
          )}

          {/* Quick Starter Chips */}
          <div className="mt-4 flex flex-wrap gap-2">
            {QUICK_PROMPTS.map((preset) => (
              <button
                key={preset.label}
                type="button"
                onClick={() => {
                  setPrompt(preset.prompt);
                  setStyle(preset.style);
                  setTitle(preset.title);
                  setInstrumental(preset.instrumental);
                  setErrorMsg(null);
                }}
                className="min-h-[34px] px-3 rounded-xl bg-white/80 dark:bg-slate-900/75 hover:bg-amber-500/15 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer transition-colors"
              >
                {preset.label}
              </button>
            ))}
          </div>
        </div>

        {/* Composer Form */}
        <form
          onSubmit={handleGenerate}
          className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0e1529] p-4 sm:p-6 shadow-md space-y-4"
        >
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
              Prompt or Song Concept
            </label>
            <textarea
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              rows={3}
              maxLength={1200}
              placeholder="Describe the mood, instruments, story, or lyrics (e.g., dreamy synthwave anthem about wandering marble cities at dusk)..."
              className="w-full rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-amber-400 resize-y"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
                Style / Genre (Optional)
              </label>
              <input
                type="text"
                value={style}
                onChange={(e) => setStyle(e.target.value)}
                maxLength={200}
                placeholder="e.g., Synthwave, Lo-Fi, Orchestral"
                className="w-full min-h-[42px] rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 px-3.5 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-amber-400"
              />
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
                Title (Optional)
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                maxLength={80}
                placeholder="e.g., Lapis Dreams"
                className="w-full min-h-[42px] rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 px-3.5 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-amber-400"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="flex flex-wrap items-center gap-3">
              {/* Model selector */}
              <div className="flex items-center gap-2">
                <SlidersHorizontal className="w-3.5 h-3.5 text-slate-400" />
                <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                  Model
                </label>
                <select
                  value={model}
                  onChange={(e) => setModel(e.target.value)}
                  className="min-h-[38px] rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 px-2.5 text-xs font-bold text-slate-900 dark:text-white focus:outline-none focus:border-amber-400 cursor-pointer"
                >
                  {SUNO_MODEL_OPTIONS.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.label} — {m.desc}
                    </option>
                  ))}
                </select>
              </div>

              {/* Instrumental toggle */}
              <button
                type="button"
                role="switch"
                aria-checked={instrumental}
                onClick={() => setInstrumental((prev) => !prev)}
                className={`min-h-[38px] px-3 rounded-xl border text-xs font-bold flex items-center gap-2 cursor-pointer transition-colors ${
                  instrumental
                    ? 'bg-violet-600/15 border-violet-400/50 text-violet-700 dark:text-violet-200'
                    : 'bg-slate-50 dark:bg-slate-950 border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                }`}
              >
                <Disc3 className={`w-3.5 h-3.5 ${instrumental ? 'text-violet-500' : ''}`} />
                <span>Instrumental {instrumental ? 'ON' : 'OFF'}</span>
              </button>
            </div>

            <button
              type="submit"
              disabled={isGenerating || !prompt.trim()}
              className="min-h-[42px] px-5 rounded-xl bg-gradient-to-r from-violet-600 via-indigo-600 to-amber-500 hover:brightness-110 disabled:opacity-50 text-white text-xs sm:text-sm font-extrabold flex items-center gap-2 shadow-lg shadow-violet-500/25 cursor-pointer transition-all"
            >
              <Sparkles className="w-4 h-4" />
              <span>{isGenerating ? 'Composing...' : 'Generate Track'}</span>
            </button>
          </div>
        </form>

        {/* Active Generation Progress */}
        {isGenerating && (
          <div className="rounded-3xl border border-violet-400/40 bg-violet-50/70 dark:bg-[#161129] p-4 sm:p-5 space-y-2.5">
            <NexusThinkingStatus mode="music" />
            <div className="text-[11px] font-mono text-violet-700 dark:text-violet-300 flex items-center justify-between gap-2 pl-10">
              <span>{statusStepLabel}</span>
              {activeTaskId && (
                <span className="hidden sm:inline opacity-75">
                  Task: {activeTaskId.slice(0, 12)}…
                </span>
              )}
            </div>
          </div>
        )}

        {/* Error Display */}
        {errorMsg && (
          <div className="rounded-2xl border border-rose-400/45 bg-rose-50 dark:bg-rose-950/35 p-3.5 text-xs sm:text-sm text-rose-800 dark:text-rose-200 flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* Latest Output */}
        {latestTracks.length > 0 && (
          <div className="space-y-2.5">
            <h2 className="text-xs font-extrabold uppercase tracking-wider text-amber-600 dark:text-amber-300">
              Just Generated
            </h2>
            <div className="space-y-2.5">
              {latestTracks.map((track) => (
                <SunoAudioCard key={track.id} track={track} showRetentionNote />
              ))}
            </div>
          </div>
        )}

        {/* Session Music Vault */}
        <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0e1529] p-4 sm:p-6 space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white">
                Music Vault ({vault.length})
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1 mt-0.5">
                <Clock className="w-3 h-3 text-amber-500 shrink-0" />
                <span>SunoAPI.org retains generated files temporarily — download favorites to keep them.</span>
              </p>
            </div>

            {vault.length > 0 && (
              <button
                type="button"
                onClick={handleClearVault}
                className={`min-h-[34px] px-3 rounded-xl border text-[11px] font-bold flex items-center gap-1.5 cursor-pointer transition-colors ${
                  confirmClearVault
                    ? 'bg-rose-600 border-rose-500 text-white'
                    : 'bg-slate-100 dark:bg-slate-900 border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:text-rose-500'
                }`}
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{confirmClearVault ? 'Confirm Clear' : 'Clear Vault'}</span>
              </button>
            )}
          </div>

          {vault.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 p-6 text-center text-xs text-slate-500 dark:text-slate-400">
              No tracks saved yet. Generate your first song above or type{' '}
              <span className="font-mono font-bold text-violet-600 dark:text-amber-300">/music</span> in Omni Chat.
            </div>
          ) : (
            <div className="space-y-2.5">
              {vault.map((track) => (
                <SunoAudioCard
                  key={track.id}
                  track={track}
                  compact
                  onRemove={handleRemoveTrack}
                />
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
