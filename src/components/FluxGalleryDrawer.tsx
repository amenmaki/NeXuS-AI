import React, { useState, useEffect, useCallback } from 'react';
import {
  X,
  Download,
  Trash2,
  Copy,
  Check,
  Wand2,
  Search,
  Sparkles,
  Image as ImageIcon,
  Maximize2,
} from 'lucide-react';
import {
  StoredMediaEntry,
  StoredMediaKind,
  listMediaFromLibrary,
  deleteMediaFromLibrary,
} from '../utils/mediaLibraryDb';

export interface FluxStylePreset {
  id: string;
  name: string;
  tag: string;
  swatch: string;
  suffix: string;
}

export const FLUX_STYLE_PRESETS: FluxStylePreset[] = [
  {
    id: 'mineral-oracle',
    name: 'Mineral Lapis Oracle',
    tag: 'Signature',
    swatch: 'from-blue-900 via-slate-200 to-amber-400',
    suffix: 'sculpted Carrara white marble, deep ultramarine lapis lazuli crystalline inlay, luminous 24k gold kintsugi filigree veins, museum rim lighting, 8k octane render',
  },
  {
    id: 'carrara-gold',
    name: 'Carrara & Gold Sculpture',
    tag: 'Editorial',
    swatch: 'from-stone-100 via-stone-300 to-amber-500',
    suffix: 'fine carved Carrara marble statue with delicate gilded gold leaf seams, soft gallery spotlight, crisp stone micro-texture, architectural minimalism',
  },
  {
    id: 'cyber-noir',
    name: 'Cyber Noir',
    tag: 'Cinema',
    swatch: 'from-slate-950 via-cyan-800 to-fuchsia-600',
    suffix: 'rain-slick futuristic metropolis at midnight, anamorphic cyan and amber neon reflections, moody volumetric fog, cinematic 35mm photography',
  },
  {
    id: 'photoreal-8k',
    name: 'Photoreal Studio 8K',
    tag: 'Photo',
    swatch: 'from-zinc-700 via-zinc-400 to-amber-100',
    suffix: 'ultra-realistic studio photograph, 85mm prime lens f/1.8, softbox key light, natural skin and material micro-detail, balanced dynamic range',
  },
  {
    id: 'anime-cinema',
    name: 'Anime Cinema',
    tag: 'Stylized',
    swatch: 'from-sky-400 via-indigo-500 to-pink-400',
    suffix: 'high-budget theatrical anime film frame, luminous painted clouds, crisp expressive cel shading, golden hour lens flare, breathtaking depth',
  },
  {
    id: 'isometric-future',
    name: 'Isometric Diorama',
    tag: '3D',
    swatch: 'from-teal-500 via-cyan-300 to-amber-200',
    suffix: 'clean isometric 3D architectural diorama, tactile matte ceramic and brass materials, soft daylight ambient occlusion, sharp miniature detail',
  },
  {
    id: 'classical-fresco',
    name: 'Classical Fresco',
    tag: 'Fine Art',
    swatch: 'from-amber-900 via-amber-600 to-stone-200',
    suffix: 'Renaissance fresco painting, aged plaster craquelure texture, lapis pigment blues, burnished gold halo accents, dramatic chiaroscuro',
  },
  {
    id: 'glass-3d',
    name: 'Frosted Glass 3D',
    tag: 'UI Art',
    swatch: 'from-indigo-400 via-cyan-200 to-white',
    suffix: 'abstract sculptural frosted glass geometry, internal caustic dispersion, delicate gold refraction lines, clean soft studio horizon',
  },
];

interface FluxGalleryDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  onSendPresetPrompt: (enhancedPrompt: string) => void;
}

export const FluxGalleryDrawer: React.FC<FluxGalleryDrawerProps> = ({
  isOpen,
  onClose,
  onSendPresetPrompt,
}) => {
  const [activeTab, setActiveTab] = useState<'presets' | 'gallery'>('presets');
  const [entries, setEntries] = useState<StoredMediaEntry[]>([]);
  const [kindFilter, setKindFilter] = useState<'all' | StoredMediaKind>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [baseSubject, setBaseSubject] = useState('');
  const [selectedPresetId, setSelectedPresetId] = useState(FLUX_STYLE_PRESETS[0].id);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [lightboxItem, setLightboxItem] = useState<StoredMediaEntry | null>(null);

  const loadGallery = useCallback(async () => {
    const list = await listMediaFromLibrary();
    setEntries(list);
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    void loadGallery();
    const onUpdated = () => void loadGallery();
    window.addEventListener('nexus-media-library-updated', onUpdated);
    return () => window.removeEventListener('nexus-media-library-updated', onUpdated);
  }, [isOpen, loadGallery]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (lightboxItem) setLightboxItem(null);
        else onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, lightboxItem, onClose]);

  if (!isOpen) return null;

  const selectedPreset =
    FLUX_STYLE_PRESETS.find(p => p.id === selectedPresetId) || FLUX_STYLE_PRESETS[0];

  const handleLaunchPreset = () => {
    const subject = baseSubject.trim() || 'futuristic sentient guardian bust floating in serene hall';
    const fullPrompt = `${subject}, ${selectedPreset.suffix}`;
    onSendPresetPrompt(fullPrompt);
    onClose();
  };

  const handleDownload = (item: StoredMediaEntry) => {
    const ext = item.mimeType.includes('svg')
      ? 'svg'
      : item.mimeType.includes('jpeg') || item.mimeType.includes('jpg')
        ? 'jpg'
        : item.mimeType.includes('webm')
          ? 'webm'
          : item.mimeType.includes('wav')
            ? 'wav'
            : 'png';
    const safeName =
      (item.title || 'nexus-art')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')
        .slice(0, 42) || 'nexus-art';
    const a = document.createElement('a');
    a.href = item.url;
    a.download = `${safeName}.${ext}`;
    a.click();
  };

  const handleCopyPrompt = async (id: string, prompt: string) => {
    try {
      await navigator.clipboard.writeText(prompt);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1400);
    } catch {
      // ignore clipboard errors
    }
  };

  const filteredEntries = entries.filter(item => {
    if (kindFilter !== 'all' && item.kind !== kindFilter) return false;
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return `${item.title} ${item.prompt} ${item.model || ''}`.toLowerCase().includes(q);
  });

  const totalBytes = entries.reduce((sum, e) => sum + (e.sizeBytes || 0), 0);

  return (
    <div
      className="fixed inset-0 z-[65] bg-slate-950/70 backdrop-blur-sm flex justify-end"
      onClick={onClose}
    >
      <aside
        role="dialog"
        aria-modal="true"
        aria-label="FLUX Style Presets and Gallery"
        onClick={e => e.stopPropagation()}
        className="w-full max-w-xl h-full bg-white dark:bg-[#0b1121] border-l border-slate-200 dark:border-amber-500/25 shadow-2xl flex flex-col"
      >
        {/* Header */}
        <div className="px-4 py-3.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0e162b] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-blue-700 via-indigo-500 to-amber-400 flex items-center justify-center text-white shadow">
              <ImageIcon className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                FLUX.1 Presets &amp; Gallery
              </h3>
              <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                {entries.length} saved · {(totalBytes / (1024 * 1024)).toFixed(2)} MB local cache
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Gallery"
            className="p-2 rounded-lg text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Sub-tab Switcher */}
        <div className="px-4 pt-3 flex gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('presets')}
            className={`flex-1 py-2 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
              activeTab === 'presets'
                ? 'bg-indigo-600 text-white border-indigo-400'
                : 'bg-slate-100 dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-800'
            }`}
          >
            <span className="inline-flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5" /> Style Presets ({FLUX_STYLE_PRESETS.length})
            </span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('gallery')}
            className={`flex-1 py-2 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
              activeTab === 'gallery'
                ? 'bg-indigo-600 text-white border-indigo-400'
                : 'bg-slate-100 dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-800'
            }`}
          >
            History Gallery ({entries.length})
          </button>
        </div>

        {/* Content Body */}
        {activeTab === 'presets' ? (
          <div className="flex-1 overflow-y-auto p-4 space-y-4">
            <div className="space-y-2">
              <label className="text-xs font-bold text-slate-800 dark:text-slate-200">
                1. Describe Your Subject
              </label>
              <textarea
                value={baseSubject}
                onChange={e => setBaseSubject(e.target.value)}
                rows={2}
                placeholder="e.g. Serene celestial library with floating brass astrolabes"
                className="w-full rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-amber-400 resize-none"
              />
            </div>

            <div className="space-y-2">
              <label className="text-xs font-bold text-slate-800 dark:text-slate-200">
                2. Choose a NeXuS Visual Aesthetic
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {FLUX_STYLE_PRESETS.map(preset => {
                  const selected = preset.id === selectedPresetId;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => setSelectedPresetId(preset.id)}
                      className={`text-left p-3 rounded-xl border transition-all cursor-pointer space-y-2 ${
                        selected
                          ? 'bg-indigo-500/10 border-amber-400 ring-1 ring-amber-400/50'
                          : 'bg-slate-50 dark:bg-slate-900/70 border-slate-200 dark:border-slate-800 hover:border-indigo-400'
                      }`}
                    >
                      <div className={`h-8 rounded-lg bg-gradient-to-r ${preset.swatch}`} />
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
                          {preset.name}
                        </span>
                        <span className="text-[10px] font-mono text-slate-500 dark:text-slate-400">
                          {preset.tag}
                        </span>
                      </div>
                      <p className="text-[10px] text-slate-500 dark:text-slate-400 line-clamp-2">
                        {preset.suffix}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            <button
              type="button"
              onClick={handleLaunchPreset}
              className="w-full py-3 rounded-xl bg-gradient-to-r from-indigo-600 via-blue-600 to-amber-500 hover:opacity-95 text-white font-bold text-xs shadow-lg flex items-center justify-center gap-2 cursor-pointer"
            >
              <Wand2 className="w-4 h-4" />
              Generate in Omni Lab with &ldquo;{selectedPreset.name}&rdquo;
            </button>
          </div>
        ) : (
          <div className="flex-1 flex flex-col min-h-0">
            <div className="p-4 pb-2 space-y-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                  placeholder="Search saved creations..."
                  className="w-full pl-8 pr-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-cyan-500"
                />
              </div>
              <div className="flex gap-1.5">
                {(['all', 'image', 'video', 'audio'] as const).map(k => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setKindFilter(k)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold capitalize border cursor-pointer ${
                      kindFilter === k
                        ? 'bg-cyan-600 text-white border-cyan-400'
                        : 'bg-slate-100 dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-800'
                    }`}
                  >
                    {k}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-4 pt-2">
              {filteredEntries.length === 0 ? (
                <div className="text-center py-12 text-xs text-slate-500 dark:text-slate-400">
                  No saved media matches your filter yet. Generate artwork from Omni Lab or a style preset!
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-3">
                  {filteredEntries.map(item => (
                    <div
                      key={item.id}
                      className="rounded-xl overflow-hidden bg-slate-50 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 flex flex-col"
                    >
                      {item.kind === 'image' ? (
                        <button
                          type="button"
                          onClick={() => setLightboxItem(item)}
                          className="relative group aspect-square bg-slate-950 overflow-hidden cursor-pointer"
                        >
                          <img
                            src={item.url}
                            alt={item.title}
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                          />
                          <div className="absolute top-2 right-2 p-1 rounded-lg bg-black/60 text-white opacity-0 group-hover:opacity-100 transition-opacity">
                            <Maximize2 className="w-3.5 h-3.5" />
                          </div>
                        </button>
                      ) : (
                        <div className="aspect-square bg-slate-950 flex items-center justify-center text-[11px] font-mono text-cyan-300 uppercase p-2">
                          {item.kind}
                        </div>
                      )}
                      <div className="p-2.5 space-y-1.5 flex-1 flex flex-col justify-between">
                        <div>
                          <div className="text-[11px] font-bold text-slate-900 dark:text-white truncate">
                            {item.title}
                          </div>
                          <div className="text-[10px] font-mono text-slate-500 truncate">
                            {item.model || 'NeXuS Engine'}
                          </div>
                        </div>
                        <div className="flex items-center justify-between gap-1 pt-1">
                          <button
                            type="button"
                            onClick={() => handleDownload(item)}
                            title="Download"
                            className="flex-1 py-1 rounded-lg bg-indigo-600/15 hover:bg-indigo-600 hover:text-white text-indigo-600 dark:text-cyan-300 text-[10px] font-bold flex items-center justify-center gap-1 cursor-pointer transition-colors"
                          >
                            <Download className="w-3 h-3" /> Save
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleCopyPrompt(item.id, item.prompt)}
                            title="Copy prompt"
                            className="p-1.5 rounded-lg bg-slate-200/80 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:text-amber-400 cursor-pointer"
                          >
                            {copiedId === item.id ? (
                              <Check className="w-3 h-3 text-emerald-500" />
                            ) : (
                              <Copy className="w-3 h-3" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => void deleteMediaFromLibrary(item.id)}
                            title="Delete"
                            className="p-1.5 rounded-lg bg-slate-200/80 dark:bg-slate-800 text-slate-500 hover:text-rose-500 cursor-pointer"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </aside>

      {/* Lightbox Modal */}
      {lightboxItem && (
        <div
          className="fixed inset-0 z-[80] bg-black/90 backdrop-blur-md flex items-center justify-center p-4"
          onClick={e => {
            e.stopPropagation();
            setLightboxItem(null);
          }}
        >
          <div
            onClick={e => e.stopPropagation()}
            className="max-w-3xl w-full bg-[#0b1121] border border-amber-400/30 rounded-2xl overflow-hidden shadow-2xl"
          >
            <div className="max-h-[70vh] bg-black flex items-center justify-center">
              <img
                src={lightboxItem.url}
                alt={lightboxItem.title}
                className="max-h-[70vh] w-auto object-contain"
              />
            </div>
            <div className="p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0 flex-1">
                <div className="text-sm font-bold text-white truncate">{lightboxItem.title}</div>
                <p className="text-xs text-slate-400 line-clamp-2 mt-0.5">{lightboxItem.prompt}</p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    onSendPresetPrompt(lightboxItem.prompt);
                    setLightboxItem(null);
                    onClose();
                  }}
                  className="px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs cursor-pointer"
                >
                  Remix
                </button>
                <button
                  type="button"
                  onClick={() => handleDownload(lightboxItem)}
                  className="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs flex items-center gap-1 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" /> Download
                </button>
                <button
                  type="button"
                  onClick={() => setLightboxItem(null)}
                  className="p-1.5 rounded-xl bg-slate-800 text-slate-300 hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
