import React, { useState, useEffect } from 'react';
import {
  X,
  Lock,
  Plus,
  Trash2,
  Download,
  Search,
  Database,
  Check,
  ShieldCheck,
  Pencil,
  Pin,
} from 'lucide-react';
import {
  MemoryCategory,
  SmartMemoryItem,
  loadEncryptedMemories,
  saveEncryptedMemories,
} from '../utils/encryptedMemory';

interface SmartMemoryPanelProps {
  isOpen: boolean;
  onClose: () => void;
  uid: string | null;
}

const CATEGORIES: MemoryCategory[] = ['Identity', 'Preference', 'Project', 'Goal', 'Rule'];

const CATEGORY_COLORS: Record<MemoryCategory, string> = {
  Identity: 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border-indigo-500/30',
  Preference: 'bg-cyan-500/15 text-cyan-700 dark:text-cyan-300 border-cyan-500/30',
  Project: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30',
  Goal: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
  Rule: 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30',
};

export const SmartMemoryPanel: React.FC<SmartMemoryPanelProps> = ({
  isOpen,
  onClose,
  uid,
}) => {
  const [items, setItems] = useState<SmartMemoryItem[]>([]);
  const [encrypted, setEncrypted] = useState(false);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterCat, setFilterCat] = useState<'All' | MemoryCategory>('All');
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [category, setCategory] = useState<MemoryCategory>('Preference');
  const [savedNotice, setSavedNotice] = useState(false);

  // Inline edit state for individual pinned memory cards
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editContent, setEditContent] = useState('');
  const [editCategory, setEditCategory] = useState<MemoryCategory>('Preference');

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    setLoading(true);
    loadEncryptedMemories(uid)
      .then(res => {
        if (!active) return;
        setItems(res.items);
        setEncrypted(res.encrypted);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [isOpen, uid]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (editingId) {
          setEditingId(null);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose, editingId]);

  if (!isOpen) return null;

  const persist = async (next: SmartMemoryItem[]) => {
    setItems(next);
    const res = await saveEncryptedMemories(uid, next);
    setEncrypted(res.encrypted);
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 1400);
  };

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !content.trim()) return;
    const newItem: SmartMemoryItem = {
      id: `mem_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      category,
      title: title.trim().slice(0, 80),
      content: content.trim().slice(0, 500),
      active: true,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    setTitle('');
    setContent('');
    await persist([newItem, ...items]);
  };

  const handleStartEdit = (mem: SmartMemoryItem) => {
    setEditingId(mem.id);
    setEditTitle(mem.title);
    setEditContent(mem.content);
    setEditCategory(mem.category);
  };

  const handleSaveEdit = async (id: string) => {
    if (!editTitle.trim() || !editContent.trim()) return;
    const next = items.map(m =>
      m.id === id
        ? {
            ...m,
            title: editTitle.trim().slice(0, 80),
            content: editContent.trim().slice(0, 500),
            category: editCategory,
            updatedAt: Date.now(),
          }
        : m
    );
    setEditingId(null);
    await persist(next);
  };

  const handleToggle = async (id: string) => {
    await persist(
      items.map(m => (m.id === id ? { ...m, active: !m.active, updatedAt: Date.now() } : m))
    );
  };

  const handleDelete = async (id: string) => {
    if (editingId === id) setEditingId(null);
    await persist(items.filter(m => m.id !== id));
  };

  const handleExport = () => {
    const blob = new Blob([JSON.stringify(items, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `nexus-smart-memory-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const filtered = items
    .filter(m => {
      if (filterCat !== 'All' && m.category !== filterCat) return false;
      const q = searchQuery.trim().toLowerCase();
      if (!q) return true;
      return `${m.title} ${m.content} ${m.category}`.toLowerCase().includes(q);
    })
    .sort((a, b) => Number(b.active) - Number(a.active) || b.updatedAt - a.updatedAt);

  const activeCount = items.filter(m => m.active).length;

  return (
    <div
      className="fixed inset-0 z-[65] bg-slate-950/70 backdrop-blur-sm flex justify-end"
      onClick={onClose}
    >
      <aside
        role="dialog"
        aria-modal="true"
        aria-label="Pinned Memory Cards Vault"
        onClick={e => e.stopPropagation()}
        className="w-full max-w-md h-full bg-white dark:bg-[#0b1121] border-l border-slate-200 dark:border-amber-500/25 shadow-2xl flex flex-col"
      >
        {/* Header */}
        <div className="px-4 py-3.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0e162b] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-indigo-600 to-cyan-500 flex items-center justify-center text-white shrink-0 shadow">
              <Database className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white truncate">
                Pinned Memory Cards
              </h3>
              <p className="text-[11px] font-mono text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                <Lock className="w-3 h-3" />
                {encrypted ? 'AES-GCM 256 Encrypted' : 'Local Safe Vault'} · {activeCount} pinned
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            {savedNotice && (
              <span className="text-[11px] font-bold text-emerald-500 flex items-center gap-0.5">
                <Check className="w-3.5 h-3.5" /> Saved
              </span>
            )}
            <button
              type="button"
              onClick={handleExport}
              disabled={items.length === 0}
              title="Export memories as JSON"
              className="p-2 rounded-lg text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-slate-800 cursor-pointer disabled:opacity-35"
            >
              <Download className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Memory Vault"
              className="p-2 rounded-lg text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-slate-800 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Add Memory Form */}
        <form onSubmit={handleAdd} className="p-4 border-b border-slate-200 dark:border-slate-800 space-y-2.5 bg-slate-50/60 dark:bg-[#0d1426]/60">
          <div className="flex gap-2">
            <select
              value={category}
              onChange={e => setCategory(e.target.value as MemoryCategory)}
              className="rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 px-2.5 py-2 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-cyan-500"
            >
              {CATEGORIES.map(c => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
            <input
              type="text"
              value={title}
              onChange={e => setTitle(e.target.value)}
              placeholder="Short label (e.g. Response Style)"
              maxLength={80}
              className="flex-1 min-w-0 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-cyan-500"
            />
          </div>
          <textarea
            value={content}
            onChange={e => setContent(e.target.value)}
            rows={2}
            maxLength={500}
            placeholder="What should NeXuS remember across chats? (stored & encrypted locally)"
            className="w-full rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-cyan-500 resize-none"
          />
          <button
            type="submit"
            disabled={!title.trim() || !content.trim()}
            className="w-full py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-40"
          >
            <Plus className="w-3.5 h-3.5" /> Pin &amp; Encrypt Memory
          </button>
        </form>

        {/* Search & Category Filter */}
        <div className="px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 space-y-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              placeholder="Search memory cards..."
              className="w-full pl-8 pr-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-cyan-500"
            />
          </div>
          <div className="flex gap-1 overflow-x-auto no-scrollbar">
            {(['All', ...CATEGORIES] as const).map(cat => (
              <button
                key={cat}
                type="button"
                onClick={() => setFilterCat(cat)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold whitespace-nowrap cursor-pointer border transition-colors ${
                  filterCat === cat
                    ? 'bg-cyan-600 text-white border-cyan-400'
                    : 'bg-slate-100 dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-800'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        {/* Memory Card List */}
        <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
          {loading ? (
            <div className="text-center text-xs text-slate-400 py-8">Decrypting vault...</div>
          ) : filtered.length === 0 ? (
            <div className="text-center py-10 space-y-2">
              <ShieldCheck className="w-8 h-8 text-cyan-500/50 mx-auto" />
              <p className="text-xs text-slate-500 dark:text-slate-400">
                No memory cards yet. Pinned cards are automatically woven into Omni Chat responses.
              </p>
            </div>
          ) : (
            filtered.map(mem => {
              const isEditing = editingId === mem.id;
              return (
                <div
                  key={mem.id}
                  className={`p-3 rounded-xl border transition-all space-y-2 ${
                    mem.active
                      ? 'bg-white dark:bg-slate-900/80 border-slate-200 dark:border-slate-700'
                      : 'bg-slate-100/70 dark:bg-slate-900/30 border-slate-200/70 dark:border-slate-800/60 opacity-70'
                  }`}
                >
                  {isEditing ? (
                    <div className="space-y-2">
                      <div className="flex gap-2">
                        <select
                          value={editCategory}
                          onChange={e => setEditCategory(e.target.value as MemoryCategory)}
                          className="rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 px-2 py-1 text-[11px] text-slate-900 dark:text-white"
                        >
                          {CATEGORIES.map(c => (
                            <option key={c} value={c}>{c}</option>
                          ))}
                        </select>
                        <input
                          type="text"
                          value={editTitle}
                          onChange={e => setEditTitle(e.target.value)}
                          maxLength={80}
                          className="flex-1 min-w-0 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 px-2.5 py-1 text-xs text-slate-900 dark:text-white"
                        />
                      </div>
                      <textarea
                        value={editContent}
                        onChange={e => setEditContent(e.target.value)}
                        rows={3}
                        maxLength={500}
                        className="w-full rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 px-2.5 py-1.5 text-xs text-slate-900 dark:text-white resize-none"
                      />
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          className="px-2.5 py-1 rounded-lg bg-slate-200 dark:bg-slate-800 text-[11px] font-semibold text-slate-700 dark:text-slate-300 cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleSaveEdit(mem.id)}
                          disabled={!editTitle.trim() || !editContent.trim()}
                          className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-[11px] font-bold text-white cursor-pointer disabled:opacity-40"
                        >
                          Save
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="flex items-center justify-between gap-2">
                        <span className={`px-2 py-0.5 rounded-md border text-[10px] font-bold ${CATEGORY_COLORS[mem.category]}`}>
                          {mem.category}
                        </span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => void handleToggle(mem.id)}
                            title={mem.active ? 'Unpin memory' : 'Pin memory'}
                            className={`text-[10px] font-bold px-2 py-0.5 rounded-md flex items-center gap-1 cursor-pointer ${
                              mem.active
                                ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                                : 'bg-slate-200 dark:bg-slate-800 text-slate-500'
                            }`}
                          >
                            <Pin className="w-2.5 h-2.5" />
                            {mem.active ? 'Pinned' : 'Paused'}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleStartEdit(mem)}
                            aria-label="Edit memory card"
                            className="p-1 text-slate-400 hover:text-cyan-500 cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDelete(mem.id)}
                            aria-label="Delete memory"
                            className="p-1 text-slate-400 hover:text-rose-500 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                      <div className="text-xs font-bold text-slate-900 dark:text-white">{mem.title}</div>
                      <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                        {mem.content}
                      </p>
                    </>
                  )}
                </div>
              );
            })
          )}
        </div>
      </aside>
    </div>
  );
};
