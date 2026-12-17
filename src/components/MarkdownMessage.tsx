import React, { useState } from 'react';
import { Copy, Check, ExternalLink } from 'lucide-react';

interface MarkdownMessageProps {
  text: string;
  isUser?: boolean;
  inheritColor?: boolean;
  surfaceTone?: 'auto' | 'light' | 'dark';
}

function isSafeHttpUrl(url: string): boolean {
  try {
    const parsed = new URL(url.trim());
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function normalizeProseLine(line: string): string {
  let out = line.replace(/^(\s*)\*\s+/, '$1- ');
  const inlineChunks = out.split(/(`[^`]*`)/g);
  out = inlineChunks
    .map((chunk, idx) => {
      if (idx % 2 === 1) return chunk;
      return chunk
        .replace(/\*\*([^*\n]+)\*\*/g, '<<B_START>>$1<<B_END>>')
        .replace(/\*([^*\n]+)\*/g, '<<I_START>>$1<<I_END>>')
        .replace(/\*/g, '')
        .replace(/<<B_START>>/g, '**')
        .replace(/<<B_END>>/g, '**')
        .replace(/<<I_START>>/g, '*')
        .replace(/<<I_END>>/g, '*');
    })
    .join('');

  return out;
}

function formatSentencePunctuationAndCase(prose: string): string {
  const trimmed = prose.trim();
  if (!trimmed) return prose;
  if (/^(https?:\/\/|\/|[a-zA-Z0-9_-]+\.[a-z]+)/.test(trimmed)) return trimmed;
  let result = trimmed.replace(/^([a-z])/, ch => ch.toUpperCase());
  result = result.replace(/([.!?]\s+)([a-z])/g, (_, sep, ch) => `${sep}${ch.toUpperCase()}`);
  return result;
}

function CodeBlock({ language, code }: { language: string; code: string }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    navigator.clipboard.writeText(code).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="my-2.5 rounded-xl overflow-hidden border border-slate-300 dark:border-slate-700/80 bg-slate-900 dark:bg-[#080d18] text-slate-100">
      <div className="px-3 py-1.5 bg-slate-800 dark:bg-[#0d1424] border-b border-slate-700 dark:border-slate-800 flex items-center justify-between text-[11px]">
        <span className="font-mono text-cyan-300 uppercase tracking-wider">
          {language || 'code'}
        </span>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-700 dark:bg-slate-800 hover:bg-slate-600 dark:hover:bg-slate-700 text-slate-100 transition-colors cursor-pointer whitespace-nowrap"
        >
          {copied ? (
            <>
              <Check className="w-3 h-3 text-emerald-400" />
              <span className="text-emerald-300">Copied</span>
            </>
          ) : (
            <>
              <Copy className="w-3 h-3" />
              <span>Copy</span>
            </>
          )}
        </button>
      </div>
      <pre className="p-3 overflow-x-auto text-xs font-mono text-slate-100 leading-relaxed">
        <code>{code}</code>
      </pre>
    </div>
  );
}

function InlineCodeChip({ value }: { value: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      onClick={() => {
        navigator.clipboard.writeText(value).catch(() => {});
        setCopied(true);
        setTimeout(() => setCopied(false), 1400);
      }}
      title="Click to copy"
      className="inline-flex items-center gap-1 px-1.5 py-0.5 mx-0.5 rounded bg-slate-900 text-cyan-300 border border-slate-700/80 font-mono text-[0.86em] hover:border-cyan-400 transition-colors cursor-pointer align-baseline"
    >
      <span>{value}</span>
      {copied ? (
        <Check className="w-2.5 h-2.5 text-emerald-400 shrink-0" />
      ) : (
        <Copy className="w-2.5 h-2.5 opacity-60 shrink-0" />
      )}
    </button>
  );
}

function renderInlineNodes(
  line: string,
  keyPrefix: string,
  surfaceTone: 'auto' | 'light' | 'dark',
  inheritColor: boolean
): React.ReactNode[] {
  const cleanLine = normalizeProseLine(line);
  const tokens: React.ReactNode[] = [];
  const regex = /(`[^`]+`|\*\*[^*]+\*\*|\*[^*]+\*|\[[^\]]+\]\([^)]+\))/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let idx = 0;

  const strongClass = inheritColor
    ? 'font-bold text-current'
    : surfaceTone === 'light'
      ? 'font-bold text-slate-950'
      : surfaceTone === 'dark'
        ? 'font-bold text-white'
        : 'font-bold text-slate-950 dark:text-white';
  const emClass = inheritColor
    ? 'italic text-current opacity-90'
    : surfaceTone === 'light'
      ? 'italic text-slate-800'
      : surfaceTone === 'dark'
        ? 'italic text-slate-200'
        : 'italic text-slate-800 dark:text-slate-200';
  const linkClass = inheritColor
    ? 'inline-flex items-center gap-0.5 text-current underline font-semibold'
    : surfaceTone === 'light'
      ? 'inline-flex items-center gap-0.5 text-indigo-700 underline decoration-indigo-500/60 hover:text-indigo-900 font-semibold'
      : surfaceTone === 'dark'
        ? 'inline-flex items-center gap-0.5 text-cyan-300 underline decoration-cyan-400/60 hover:text-cyan-200 font-semibold'
        : 'inline-flex items-center gap-0.5 text-indigo-600 dark:text-cyan-300 underline decoration-indigo-400/50 dark:decoration-cyan-500/50 hover:text-indigo-500 dark:hover:text-cyan-200';

  while ((match = regex.exec(cleanLine)) !== null) {
    if (match.index > lastIndex) {
      tokens.push(cleanLine.slice(lastIndex, match.index));
    }

    const token = match[0];
    if (token.startsWith('`') && token.endsWith('`')) {
      tokens.push(<InlineCodeChip key={`${keyPrefix}_c_${idx++}`} value={token.slice(1, -1)} />);
    } else if (token.startsWith('**') && token.endsWith('**')) {
      tokens.push(
        <strong key={`${keyPrefix}_b_${idx++}`} className={strongClass}>
          {token.slice(2, -2)}
        </strong>
      );
    } else if (token.startsWith('*') && token.endsWith('*')) {
      tokens.push(
        <em key={`${keyPrefix}_i_${idx++}`} className={emClass}>
          {token.slice(1, -1)}
        </em>
      );
    } else if (token.startsWith('[')) {
      const linkMatch = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(token);
      if (linkMatch && isSafeHttpUrl(linkMatch[2])) {
        tokens.push(
          <a
            key={`${keyPrefix}_a_${idx++}`}
            href={linkMatch[2]}
            target="_blank"
            rel="noopener noreferrer"
            className={linkClass}
          >
            <span>{linkMatch[1]}</span>
            <ExternalLink className="w-3 h-3 inline" />
          </a>
        );
      } else {
        tokens.push(token);
      }
    }

    lastIndex = regex.lastIndex;
  }

  if (lastIndex < cleanLine.length) {
    tokens.push(cleanLine.slice(lastIndex));
  }

  return tokens;
}

function renderTextBlocks(
  text: string,
  blockKey: string,
  surfaceTone: 'auto' | 'light' | 'dark',
  inheritColor: boolean
): React.ReactNode {
  const lines = text.split('\n');
  const elements: React.ReactNode[] = [];

  const h3Class = inheritColor
    ? 'text-xs sm:text-sm font-bold text-current mt-2 mb-1'
    : surfaceTone === 'light'
      ? 'text-xs sm:text-sm font-bold text-indigo-800 mt-2 mb-1'
      : surfaceTone === 'dark'
        ? 'text-xs sm:text-sm font-bold text-cyan-200 mt-2 mb-1'
        : 'text-xs sm:text-sm font-bold text-indigo-700 dark:text-cyan-200 mt-2 mb-1';
  const h2Class = inheritColor
    ? 'text-sm sm:text-base font-bold text-current mt-2.5 mb-1'
    : surfaceTone === 'light'
      ? 'text-sm sm:text-base font-bold text-slate-950 mt-2.5 mb-1'
      : surfaceTone === 'dark'
        ? 'text-sm sm:text-base font-bold text-white mt-2.5 mb-1'
        : 'text-sm sm:text-base font-bold text-slate-900 dark:text-white mt-2.5 mb-1';
  const h1Class = inheritColor
    ? 'text-base font-extrabold text-current mt-3 mb-1.5'
    : surfaceTone === 'light'
      ? 'text-base font-extrabold text-slate-950 mt-3 mb-1.5'
      : surfaceTone === 'dark'
        ? 'text-base font-extrabold text-white mt-3 mb-1.5'
        : 'text-base font-extrabold text-slate-950 dark:text-white mt-3 mb-1.5';
  const quoteClass = inheritColor
    ? 'border-l-2 border-current/50 pl-3 py-0.5 my-1 text-current opacity-85 italic'
    : surfaceTone === 'light'
      ? 'border-l-2 border-indigo-600/70 pl-3 py-0.5 my-1 text-slate-700 italic'
      : surfaceTone === 'dark'
        ? 'border-l-2 border-cyan-400/70 pl-3 py-0.5 my-1 text-slate-200 italic'
        : 'border-l-2 border-indigo-500/70 pl-3 py-0.5 my-1 text-slate-600 dark:text-slate-300 italic';

  lines.forEach((rawLine, i) => {
    const cleanedLine = normalizeProseLine(rawLine);
    const trimmed = cleanedLine.trim();
    if (!trimmed) {
      elements.push(<div key={`${blockKey}_sp_${i}`} className="h-1.5" />);
      return;
    }

    if (trimmed.startsWith('### ')) {
      elements.push(
        <h4 key={`${blockKey}_h3_${i}`} className={h3Class}>
          {renderInlineNodes(formatSentencePunctuationAndCase(trimmed.slice(4)), `${blockKey}_h3_${i}`, surfaceTone, inheritColor)}
        </h4>
      );
    } else if (trimmed.startsWith('## ')) {
      elements.push(
        <h3 key={`${blockKey}_h2_${i}`} className={h2Class}>
          {renderInlineNodes(formatSentencePunctuationAndCase(trimmed.slice(3)), `${blockKey}_h2_${i}`, surfaceTone, inheritColor)}
        </h3>
      );
    } else if (trimmed.startsWith('# ')) {
      elements.push(
        <h2 key={`${blockKey}_h1_${i}`} className={h1Class}>
          {renderInlineNodes(formatSentencePunctuationAndCase(trimmed.slice(2)), `${blockKey}_h1_${i}`, surfaceTone, inheritColor)}
        </h2>
      );
    } else if (trimmed.startsWith('> ')) {
      elements.push(
        <blockquote key={`${blockKey}_bq_${i}`} className={quoteClass}>
          {renderInlineNodes(formatSentencePunctuationAndCase(trimmed.slice(2)), `${blockKey}_bq_${i}`, surfaceTone, inheritColor)}
        </blockquote>
      );
    } else if (/^[-•]\s+/.test(trimmed)) {
      const itemBody = formatSentencePunctuationAndCase(trimmed.replace(/^[-•]\s+/, ''));
      elements.push(
        <div key={`${blockKey}_ul_${i}`} className="flex items-start gap-2 pl-1 my-0.5">
          <span className={inheritColor ? 'text-current mt-1 text-[10px]' : surfaceTone === 'light' ? 'text-indigo-700 mt-1 text-[10px]' : surfaceTone === 'dark' ? 'text-cyan-400 mt-1 text-[10px]' : 'text-indigo-500 dark:text-cyan-400 mt-1 text-[10px]'}>●</span>
          <span className="flex-1">{renderInlineNodes(itemBody, `${blockKey}_ul_${i}`, surfaceTone, inheritColor)}</span>
        </div>
      );
    } else if (/^\d+\.\s+/.test(trimmed)) {
      const numMatch = /^(\d+\.)\s+(.*)$/.exec(trimmed);
      const itemBody = formatSentencePunctuationAndCase(numMatch?.[2] || trimmed);
      elements.push(
        <div key={`${blockKey}_ol_${i}`} className="flex items-start gap-2 pl-1 my-0.5">
          <span className={inheritColor ? 'text-current font-semibold shrink-0' : surfaceTone === 'light' ? 'text-indigo-700 font-semibold shrink-0' : surfaceTone === 'dark' ? 'text-cyan-300 font-semibold shrink-0' : 'text-indigo-600 dark:text-indigo-300 font-semibold shrink-0'}>{numMatch?.[1]}</span>
          <span className="flex-1">{renderInlineNodes(itemBody, `${blockKey}_ol_${i}`, surfaceTone, inheritColor)}</span>
        </div>
      );
    } else {
      let para = formatSentencePunctuationAndCase(trimmed);
      if (para.length > 24 && /[a-zA-Z0-9)]$/.test(para) && !/[.!?:;]$/.test(para)) {
        para = `${para}.`;
      }
      elements.push(
        <p key={`${blockKey}_p_${i}`} className="leading-relaxed">
          {renderInlineNodes(para, `${blockKey}_p_${i}`, surfaceTone, inheritColor)}
        </p>
      );
    }
  });

  return <div className="space-y-0.5">{elements}</div>;
}

export const MarkdownMessage: React.FC<MarkdownMessageProps> = ({
  text,
  isUser = false,
  inheritColor = false,
  surfaceTone = 'auto',
}) => {
  if (isUser) {
    return <span className="whitespace-pre-wrap">{text}</span>;
  }

  const segments: React.ReactNode[] = [];
  const fenceRegex = /```([a-zA-Z0-9_-]*)\n([\s\S]*?)```/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let segIdx = 0;

  while ((match = fenceRegex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      const before = text.slice(lastIndex, match.index);
      if (before.trim()) {
        segments.push(
          <React.Fragment key={`txt_${segIdx++}`}>
            {renderTextBlocks(before, `txt_${segIdx}`, surfaceTone, inheritColor)}
          </React.Fragment>
        );
      }
    }
    segments.push(
      <CodeBlock key={`code_${segIdx++}`} language={match[1] || 'text'} code={match[2].replace(/\n$/, '')} />
    );
    lastIndex = fenceRegex.lastIndex;
  }

  if (lastIndex < text.length) {
    const rest = text.slice(lastIndex);
    if (rest.trim()) {
      segments.push(
        <React.Fragment key={`txt_${segIdx++}`}>
          {renderTextBlocks(rest, `txt_${segIdx}`, surfaceTone, inheritColor)}
        </React.Fragment>
      );
    }
  }

  return (
    <div className="nexus-answer-font space-y-1 break-words">
      {segments.length > 0 ? segments : formatSentencePunctuationAndCase(text.replace(/\*/g, ''))}
    </div>
  );
};
