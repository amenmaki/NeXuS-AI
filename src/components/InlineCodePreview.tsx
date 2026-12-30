import React, { useState } from 'react';
import { Play, X, Maximize2 } from 'lucide-react';

/**
 * Extracts runnable HTML/CSS/JS code from a markdown AI reply.
 */
export function extractRunnableHtmlSnippet(markdown: string): string | null {
  const htmlMatch = /```(?:html|htm)\s*\n([\s\S]*?)```/i.exec(markdown);
  if (htmlMatch?.[1]?.trim()) {
    const raw = htmlMatch[1].trim();
    if (/<html|<body|<!doctype/i.test(raw)) return raw;
    return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{font-family:system-ui,sans-serif;padding:16px;margin:0;background:#0f172a;color:#f8fafc;}</style></head><body>${raw}</body></html>`;
  }

  const cssMatch = /```css\s*\n([\s\S]*?)```/i.exec(markdown);
  const jsMatch = /```(?:js|javascript)\s*\n([\s\S]*?)```/i.exec(markdown);
  if (cssMatch?.[1] && jsMatch?.[1]) {
    return `<!doctype html><html lang="en"><head><meta charset="utf-8"><style>${cssMatch[1]}</style></head><body><div id="app"></div><script>${jsMatch[1]}</script></body></html>`;
  }
  return null;
}

interface InlineCodePreviewProps {
  html: string;
}

export const InlineCodePreview: React.FC<InlineCodePreviewProps> = ({ html }) => {
  const [open, setOpen] = useState(false);
  const [tall, setTall] = useState(false);

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="mt-2 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-emerald-700 dark:text-emerald-300 text-[11px] font-bold transition-colors cursor-pointer"
      >
        <Play className="w-3 h-3 fill-current" /> Run Preview
      </button>
    );
  }

  return (
    <div className="mt-2.5 rounded-xl overflow-hidden border border-emerald-500/40 bg-slate-950 shadow-lg">
      <div className="px-3 py-1.5 bg-slate-900 border-b border-slate-800 flex items-center justify-between text-[11px] text-slate-300">
        <span className="font-mono font-bold text-emerald-400">Live Sandbox Preview</span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setTall(t => !t)}
            title="Toggle preview height"
            className="p-1 rounded hover:bg-slate-800 text-slate-300 cursor-pointer"
          >
            <Maximize2 className="w-3 h-3" />
          </button>
          <button
            type="button"
            onClick={() => setOpen(false)}
            aria-label="Close Preview"
            className="p-1 rounded hover:bg-slate-800 text-slate-300 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
      <iframe
        title="NeXuS Inline Code Sandbox"
        sandbox="allow-scripts"
        srcDoc={html}
        className={`w-full bg-white transition-all ${tall ? 'h-[420px]' : 'h-[240px]'}`}
      />
    </div>
  );
};
