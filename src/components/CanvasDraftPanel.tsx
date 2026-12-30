import React, { useState } from 'react';
import { X, Copy, Check, Download, FileCode2, Send, Eye, Pencil } from 'lucide-react';
import { MarkdownMessage } from './MarkdownMessage';
import { markdownToSafeHtmlDocument } from '../utils/chatHelpers';

interface CanvasDraftPanelProps {
  title: string;
  content: string;
  onChangeTitle: (next: string) => void;
  onChangeContent: (next: string) => void;
  onClose: () => void;
  onSendBackToChat: (draft: string) => void;
}

export const CanvasDraftPanel: React.FC<CanvasDraftPanelProps> = ({
  title,
  content,
  onChangeTitle,
  onChangeContent,
  onClose,
  onSendBackToChat,
}) => {
  const [mode, setMode] = useState<'edit' | 'preview'>('edit');
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(content);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // ignore clipboard errors
    }
  };

  const downloadBlob = (raw: string, ext: string, mime: string) => {
    const safeName = (title || 'nexus-draft')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 48) || 'nexus-draft';
    const blob = new Blob([raw], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${safeName}.${ext}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <aside
      aria-label="Canvas Draft Editor"
      className="fixed inset-0 z-50 lg:static lg:z-auto lg:w-[44%] xl:w-[46%] lg:max-w-[620px] flex flex-col bg-white dark:bg-[#0b1121] border-l border-slate-200 dark:border-slate-800 shadow-2xl lg:shadow-none min-h-0"
    >
      <div className="px-3.5 py-2.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 bg-slate-50 dark:bg-[#0d1426]">
        <input
          type="text"
          value={title}
          onChange={e => onChangeTitle(e.target.value)}
          placeholder="Draft title..."
          className="flex-1 min-w-0 bg-transparent text-sm font-bold text-slate-900 dark:text-white focus:outline-none truncate"
        />
        <div className="flex items-center gap-1 shrink-0">
          <div className="flex rounded-lg bg-slate-200/80 dark:bg-slate-800 p-0.5 text-[11px] font-semibold">
            <button
              type="button"
              onClick={() => setMode('edit')}
              className={`px-2 py-1 rounded-md flex items-center gap-1 cursor-pointer transition-colors ${
                mode === 'edit' ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-cyan-300 shadow-xs' : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <Pencil className="w-3 h-3" /> Edit
            </button>
            <button
              type="button"
              onClick={() => setMode('preview')}
              className={`px-2 py-1 rounded-md flex items-center gap-1 cursor-pointer transition-colors ${
                mode === 'preview' ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-cyan-300 shadow-xs' : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <Eye className="w-3 h-3" /> Preview
            </button>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Canvas"
            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto p-4">
        {mode === 'edit' ? (
          <textarea
            value={content}
            onChange={e => onChangeContent(e.target.value)}
            placeholder="Write or refine your draft side by side with chat..."
            className="nexus-answer-font w-full h-full min-h-[320px] resize-none bg-transparent text-[15px] text-slate-900 dark:text-slate-100 focus:outline-none placeholder:text-slate-400"
          />
        ) : (
          <div className="nexus-answer-font text-[15px] text-slate-900 dark:text-slate-100">
            <MarkdownMessage text={content} isUser={false} surfaceTone="auto" />
          </div>
        )}
      </div>

      <div className="px-3.5 py-2.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0d1426] flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={handleCopy}
            className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 font-semibold flex items-center gap-1 cursor-pointer"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
            {copied ? 'Copied' : 'Copy'}
          </button>
          <button
            type="button"
            onClick={() => downloadBlob(content, 'md', 'text/markdown;charset=utf-8')}
            className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 font-semibold flex items-center gap-1 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" /> .md
          </button>
          <button
            type="button"
            onClick={() =>
              downloadBlob(
                markdownToSafeHtmlDocument(title, content),
                'html',
                'text/html;charset=utf-8'
              )
            }
            className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 font-semibold flex items-center gap-1 cursor-pointer"
          >
            <FileCode2 className="w-3.5 h-3.5" /> .html
          </button>
        </div>

        <button
          type="button"
          onClick={() => onSendBackToChat(content)}
          disabled={!content.trim()}
          className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
        >
          <Send className="w-3.5 h-3.5" /> Send to Chat
        </button>
      </div>
    </aside>
  );
};
