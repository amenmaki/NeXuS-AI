export type DocumentFormat = 'pdf' | 'docx' | 'xlsx' | 'csv' | 'md' | 'txt';

export interface ParsedTable {
  headers: string[];
  rows: string[][];
}

export interface GeneratedDocMeta {
  format: DocumentFormat;
  filename: string;
  title: string;
  rawContent: string;
  sizeBytes: number;
  createdAt: number;
  tablePreview?: ParsedTable;
}

export interface DocumentIntent {
  format: DocumentFormat;
  titleHint: string;
}

export const FORMAT_META: Record<
  DocumentFormat,
  {
    badge: string;
    label: string;
    ext: string;
    mime: string;
    accentClass: string;
    badgeClass: string;
  }
> = {
  pdf: {
    badge: 'PDF',
    label: 'PDF Document',
    ext: 'pdf',
    mime: 'application/pdf',
    accentClass: 'from-rose-500/20 via-amber-500/15 to-slate-900/10 border-rose-400/45',
    badgeClass: 'bg-rose-500/20 text-rose-700 dark:text-rose-200 border-rose-400/40',
  },
  docx: {
    badge: 'DOCX',
    label: 'Word Document',
    ext: 'docx',
    mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    accentClass: 'from-blue-500/20 via-indigo-500/15 to-slate-900/10 border-blue-400/45',
    badgeClass: 'bg-blue-500/20 text-blue-700 dark:text-blue-200 border-blue-400/40',
  },
  xlsx: {
    badge: 'XLSX',
    label: 'Excel Spreadsheet',
    ext: 'xlsx',
    mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    accentClass: 'from-emerald-500/20 via-teal-500/15 to-slate-900/10 border-emerald-400/45',
    badgeClass: 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-200 border-emerald-400/40',
  },
  csv: {
    badge: 'CSV',
    label: 'CSV Data Table',
    ext: 'csv',
    mime: 'text/csv;charset=utf-8',
    accentClass: 'from-teal-500/20 via-cyan-500/15 to-slate-900/10 border-teal-400/45',
    badgeClass: 'bg-teal-500/20 text-teal-700 dark:text-teal-200 border-teal-400/40',
  },
  md: {
    badge: 'MD',
    label: 'Markdown File',
    ext: 'md',
    mime: 'text/markdown;charset=utf-8',
    accentClass: 'from-violet-500/20 via-indigo-500/15 to-slate-900/10 border-violet-400/45',
    badgeClass: 'bg-violet-500/20 text-violet-700 dark:text-violet-200 border-violet-400/40',
  },
  txt: {
    badge: 'TXT',
    label: 'Plain Text File',
    ext: 'txt',
    mime: 'text/plain;charset=utf-8',
    accentClass: 'from-amber-500/20 via-stone-400/15 to-slate-900/10 border-amber-400/45',
    badgeClass: 'bg-amber-500/20 text-amber-800 dark:text-amber-200 border-amber-400/40',
  },
};

const ACTION_VERB_RE =
  /\b(create|make|generate|export|save|download|give me|turn .* into|convert|build|prepare|write|draft|format|produce|output|send me)\b/i;
const QUESTION_ONLY_RE = /^\s*(what|who|where|when|why|how do i open|can you explain what)\b/i;

/**
 * Detects whether a user prompt is asking NeXuS to create, export, or download a document file.
 */
export function detectDocumentIntent(rawPrompt: string): DocumentIntent | null {
  const text = rawPrompt.trim();
  if (!text || text.length < 6) return null;
  if (QUESTION_ONLY_RE.test(text) && !/\b(export|download|generate|create|save as)\b/i.test(text)) {
    return null;
  }

  let format: DocumentFormat | null = null;

  if (/\b(\.xlsx|xlsx|excel(\s+file|\s+sheet|\s+spreadsheet)?|spreadsheet)\b/i.test(text)) {
    format = 'xlsx';
  } else if (/\b(\.csv|csv(\s+file)?)\b/i.test(text)) {
    format = 'csv';
  } else if (/\b(\.docx|docx|word(\s+doc|\s+document|\s+file)?|microsoft word)\b/i.test(text)) {
    format = 'docx';
  } else if (/\b(\.pdf|pdf(\s+file|\s+document|\s+report)?)\b/i.test(text)) {
    format = 'pdf';
  } else if (/\b(\.md|markdown(\s+file|\s+doc|\s+document)?)\b/i.test(text)) {
    format = 'md';
  } else if (/\b(\.txt|plain\s*text\s+file|text\s+file|txt\s+file)\b/i.test(text)) {
    format = 'txt';
  } else if (
    /\b(downloadable\s+(report|resume|cv|proposal|contract|table|summary|doc|document|guide))\b/i.test(text)
  ) {
    format = /\btable\b/i.test(text) ? 'xlsx' : 'pdf';
  } else if (
    /\b(export|save|download)\b/i.test(text) &&
    /\b(this|it|above|chat|answer|report|resume|cv|notes|summary|document|doc|table)\b/i.test(text)
  ) {
    format = /\btable\b/i.test(text) ? 'xlsx' : 'pdf';
  }

  if (!format) return null;

  // Require either an explicit action verb or a clear "as PDF / to Excel / in Word" phrasing
  const explicitPreposition = /\b(as|to|into|in)\s+(a|an|the)?\s*(\.)?(pdf|docx|word|xlsx|excel|csv|markdown|md|txt|text)\b/i.test(text);
  if (!ACTION_VERB_RE.test(text) && !explicitPreposition) {
    return null;
  }

  const titleHint = deriveTitleFromPrompt(text, format);
  return { format, titleHint };
}

function deriveTitleFromPrompt(prompt: string, format: DocumentFormat): string {
  const cleaned = prompt
    .replace(/\b(please|can you|could you|give me|create|make|generate|export|save|download|convert|turn this into|build|prepare|write|draft|format|produce|output|send me|as a|as an|as|to a|to|into a|into|in a|in|a|an|the)\b/gi, ' ')
    .replace(/\b(\.pdf|pdf|\.docx|docx|word doc(ument)?|word file|word|\.xlsx|xlsx|excel( sheet| file| spreadsheet)?|spreadsheet|\.csv|csv( file)?|\.md|markdown( file)?|\.txt|text file|txt file|file|downloadable)\b/gi, ' ')
    .replace(/[^a-zA-Z0-9\s-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (cleaned.length >= 3 && cleaned.length <= 56) {
    return toTitleCase(cleaned);
  }
  const defaults: Record<DocumentFormat, string> = {
    pdf: 'Report',
    docx: 'Document',
    xlsx: 'Spreadsheet',
    csv: 'Data_Table',
    md: 'Notes',
    txt: 'Summary',
  };
  return defaults[format];
}

function toTitleCase(str: string): string {
  return str
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 6)
    .map(w => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
    .join(' ');
}

export function buildDocumentFilename(title: string, format: DocumentFormat): string {
  const year = new Date().getFullYear();
  const safeBase = title
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 42);
  const core = safeBase || 'Document';
  const withYear = core.includes(String(year)) ? core : `${core}_${year}`;
  return `NeXuS_${withYear}.${FORMAT_META[format].ext}`;
}

export function buildDocumentPromptInstruction(format: DocumentFormat): string {
  if (format === 'xlsx' || format === 'csv') {
    return [
      `The user wants a real downloadable ${FORMAT_META[format].label} (.${format}).`,
      'Provide a clean, well-organized GitHub-Flavored Markdown table using exact `| Column A | Column B |` header syntax, a `| --- | --- |` divider row, and rich, realistic data rows.',
      'Start with a concise `# Title` heading followed immediately by the table so it converts cleanly into a spreadsheet.',
    ].join(' ');
  }
  if (format === 'pdf' || format === 'docx') {
    return [
      `The user wants a real downloadable ${FORMAT_META[format].label} (.${format}).`,
      'Return publication-ready, cleanly structured Markdown: start with a clear `# Document Title`, organize sections with `## Headings`, write polished paragraphs, use `- bullet points` for lists, and include Markdown tables (`| Col | Col |`) where structured data fits naturally.',
      'Do not apologize or say you cannot generate files — NeXuS will automatically render your response into a downloadable file card.',
    ].join(' ');
  }
  if (format === 'md') {
    return 'The user wants a downloadable Markdown (.md) file. Output crisp, cleanly structured Markdown with headings, bullet points, code blocks (if relevant), and tables where useful. Do not say you cannot create files.';
  }
  return 'The user wants a downloadable plain text (.txt) file. Output cleanly organized text with clear section titles, readable paragraphs, and concise bullet lists. Do not say you cannot create files.';
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${Math.max(1, bytes)} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function stripInlineMarkdown(text: string): string {
  return text
    .replace(/\*\*(.+?)\*\*/g, '$1')
    .replace(/__(.+?)__/g, '$1')
    .replace(/\*(.+?)\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '$1 ($2)')
    .trim();
}

function splitTableRow(line: string): string[] {
  return line
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map(cell => stripInlineMarkdown(cell.trim()));
}

function isTableSeparator(line: string): boolean {
  return /^\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)+\|?\s*$/.test(line.trim());
}

/**
 * Extracts structured tables from Markdown or fenced JSON arrays of objects.
 */
export function extractTablesFromContent(rawContent: string): ParsedTable[] {
  const tables: ParsedTable[] = [];
  const lines = rawContent.split(/\r?\n/);

  let i = 0;
  while (i < lines.length) {
    if (
      lines[i].includes('|') &&
      i + 1 < lines.length &&
      isTableSeparator(lines[i + 1])
    ) {
      const headers = splitTableRow(lines[i]);
      const rows: string[][] = [];
      i += 2;
      while (i < lines.length && lines[i].trim().startsWith('|') && lines[i].includes('|')) {
        const cols = splitTableRow(lines[i]);
        while (cols.length < headers.length) cols.push('');
        rows.push(cols.slice(0, headers.length));
        i += 1;
      }
      if (headers.length > 0 && rows.length > 0) {
        tables.push({ headers, rows });
      }
      continue;
    }
    i += 1;
  }

  // Fallback: detect JSON array of objects inside a ```json block or raw body
  if (tables.length === 0) {
    const jsonBlocks = [...rawContent.matchAll(/```json\s*([\s\S]*?)```/gi)].map(m => m[1]);
    if (rawContent.trim().startsWith('[')) jsonBlocks.unshift(rawContent.trim());
    for (const block of jsonBlocks) {
      try {
        const parsed = JSON.parse(block);
        if (Array.isArray(parsed) && parsed.length > 0 && typeof parsed[0] === 'object' && parsed[0] !== null) {
          const headerSet = new Set<string>();
          parsed.forEach(item => {
            if (item && typeof item === 'object') {
              Object.keys(item).forEach(k => headerSet.add(k));
            }
          });
          const headers = Array.from(headerSet);
          const rows = parsed.map(item =>
            headers.map(h => {
              const v = (item as Record<string, unknown>)[h];
              return v == null ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v);
            })
          );
          tables.push({ headers, rows });
          break;
        }
      } catch {
        // ignore invalid JSON blocks
      }
    }
  }

  return tables;
}

type DocBlock =
  | { type: 'h1' | 'h2' | 'h3'; text: string }
  | { type: 'bullet' | 'numbered'; text: string }
  | { type: 'paragraph'; text: string }
  | { type: 'table'; table: ParsedTable }
  | { type: 'code'; text: string };

function parseMarkdownBlocks(rawContent: string): DocBlock[] {
  const lines = rawContent.split(/\r?\n/);
  const blocks: DocBlock[] = [];
  let i = 0;

  while (i < lines.length) {
    const rawLine = lines[i];
    const line = rawLine.trim();

    if (!line) {
      i += 1;
      continue;
    }

    // Fenced code blocks
    if (line.startsWith('```')) {
      const codeLines: string[] = [];
      i += 1;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i += 1;
      }
      i += 1;
      if (codeLines.length > 0) {
        blocks.push({ type: 'code', text: codeLines.join('\n') });
      }
      continue;
    }

    // Horizontal divider skipped visually
    if (/^[-*_]{3,}$/.test(line)) {
      i += 1;
      continue;
    }

    // Tables
    if (line.includes('|') && i + 1 < lines.length && isTableSeparator(lines[i + 1])) {
      const headers = splitTableRow(line);
      const rows: string[][] = [];
      i += 2;
      while (i < lines.length && lines[i].trim().includes('|') && !isTableSeparator(lines[i])) {
        const cols = splitTableRow(lines[i]);
        while (cols.length < headers.length) cols.push('');
        rows.push(cols.slice(0, headers.length));
        i += 1;
      }
      if (headers.length > 0) {
        blocks.push({ type: 'table', table: { headers, rows } });
      }
      continue;
    }

    // Headings
    if (line.startsWith('### ')) {
      blocks.push({ type: 'h3', text: stripInlineMarkdown(line.slice(4)) });
      i += 1;
      continue;
    }
    if (line.startsWith('## ')) {
      blocks.push({ type: 'h2', text: stripInlineMarkdown(line.slice(3)) });
      i += 1;
      continue;
    }
    if (line.startsWith('# ')) {
      blocks.push({ type: 'h1', text: stripInlineMarkdown(line.slice(2)) });
      i += 1;
      continue;
    }

    // Bullets
    if (/^[-*+]\s+/.test(line)) {
      blocks.push({ type: 'bullet', text: line.replace(/^[-*+]\s+/, '') });
      i += 1;
      continue;
    }

    // Numbered lists
    if (/^\d+\.\s+/.test(line)) {
      blocks.push({ type: 'numbered', text: line });
      i += 1;
      continue;
    }

    // Regular paragraph (merge consecutive plain lines)
    const paraLines: string[] = [line];
    i += 1;
    while (
      i < lines.length &&
      lines[i].trim() !== '' &&
      !/^(#{1,3}\s|[-*+]\s|\d+\.\s|```)/.test(lines[i].trim()) &&
      !(lines[i].includes('|') && i + 1 < lines.length && isTableSeparator(lines[i + 1]))
    ) {
      paraLines.push(lines[i].trim());
      i += 1;
    }
    blocks.push({ type: 'paragraph', text: paraLines.join(' ') });
  }

  return blocks;
}

export function extractDocumentTitle(rawContent: string, fallbackTitle: string): string {
  const h1Match = /^\s*#\s+(.+)$/m.exec(rawContent);
  if (h1Match && h1Match[1]) {
    return stripInlineMarkdown(h1Match[1]).slice(0, 72);
  }
  return fallbackTitle || 'NeXuS Document';
}

function buildSpreadsheetFallbackTable(rawContent: string): ParsedTable {
  const lines = rawContent
    .split(/\r?\n/)
    .map(l => stripInlineMarkdown(l))
    .filter(l => l.length > 0 && !/^[-=]{3,}$/.test(l));
  const rows = lines.map((line, idx) => [String(idx + 1), line]);
  return {
    headers: ['Row', 'Content'],
    rows: rows.length > 0 ? rows : [['1', 'No tabular rows detected']],
  };
}

function toCsvBlob(table: ParsedTable): Blob {
  const escapeCsv = (val: string) => {
    const clean = String(val ?? '');
    if (/[",\r\n]/.test(clean)) {
      return `"${clean.replace(/"/g, '""')}"`;
    }
    return clean;
  };
  const lines = [
    table.headers.map(escapeCsv).join(','),
    ...table.rows.map(r => r.map(escapeCsv).join(',')),
  ];
  // UTF-8 BOM ensures Excel opens special characters properly
  return new Blob(['\uFEFF' + lines.join('\r\n')], { type: FORMAT_META.csv.mime });
}

/**
 * Generates a real downloadable Blob in the requested format entirely client-side.
 * Heavy libraries (jsPDF, docx, xlsx) are dynamically imported on demand.
 */
export async function buildDocumentBlob(
  format: DocumentFormat,
  title: string,
  rawContent: string
): Promise<Blob> {
  const cleanTitle = extractDocumentTitle(rawContent, title);

  if (format === 'md') {
    const hasHeading = /^\s*#\s+/m.test(rawContent);
    const mdBody = hasHeading ? rawContent : `# ${cleanTitle}\n\n${rawContent}`;
    return new Blob([mdBody], { type: FORMAT_META.md.mime });
  }

  if (format === 'txt') {
    const plain = rawContent
      .split(/\r?\n/)
      .map(l => {
        if (l.trim().startsWith('#')) return `\n${stripInlineMarkdown(l.replace(/^#+\s*/, '')).toUpperCase()}\n${'-'.repeat(32)}`;
        return stripInlineMarkdown(l);
      })
      .join('\n')
      .trim();
    const header = `${cleanTitle.toUpperCase()}\nGenerated by NeXuS · ${new Date().toLocaleDateString()}\n${'='.repeat(48)}\n\n`;
    return new Blob([header + plain], { type: FORMAT_META.txt.mime });
  }

  if (format === 'csv') {
    const tables = extractTablesFromContent(rawContent);
    const target = tables[0] || buildSpreadsheetFallbackTable(rawContent);
    return toCsvBlob(target);
  }

  if (format === 'xlsx') {
    const XLSX = await import('xlsx');
    const tables = extractTablesFromContent(rawContent);
    const workbook = XLSX.utils.book_new();
    const targets = tables.length > 0 ? tables : [buildSpreadsheetFallbackTable(rawContent)];

    targets.forEach((tbl, idx) => {
      const aoa = [tbl.headers, ...tbl.rows];
      const sheet = XLSX.utils.aoa_to_sheet(aoa);
      // Auto-size columns gently
      sheet['!cols'] = tbl.headers.map((h, colIdx) => {
        const maxLen = Math.max(
          h.length,
          ...tbl.rows.map(r => (r[colIdx] || '').length)
        );
        return { wch: Math.min(48, Math.max(12, maxLen + 3)) };
      });
      const sheetName = (idx === 0 ? cleanTitle : `Sheet_${idx + 1}`)
        .replace(/[\\/?*[\]:]/g, ' ')
        .trim()
        .slice(0, 28) || `Sheet_${idx + 1}`;
      XLSX.utils.book_append_sheet(workbook, sheet, sheetName);
    });

    const out = XLSX.write(workbook, { bookType: 'xlsx', type: 'array' });
    return new Blob([out], { type: FORMAT_META.xlsx.mime });
  }

  if (format === 'pdf') {
    const [{ jsPDF }, autoTableMod] = await Promise.all([
      import('jspdf'),
      import('jspdf-autotable'),
    ]);
    const autoTable = autoTableMod.default;
    const pdf = new jsPDF({ unit: 'pt', format: 'a4' });
    const pageW = pdf.internal.pageSize.getWidth();
    const pageH = pdf.internal.pageSize.getHeight();
    const marginX = 44;
    const maxW = pageW - marginX * 2;
    let y = 58;

    const ensureSpace = (needed: number) => {
      if (y + needed > pageH - 54) {
        pdf.addPage();
        y = 54;
      }
    };

    // Subtle gilded & lapis top header stripe
    pdf.setFillColor(15, 23, 42);
    pdf.rect(0, 0, pageW, 28, 'F');
    pdf.setFillColor(234, 179, 8);
    pdf.rect(0, 28, pageW, 2.5, 'F');
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(9);
    pdf.setTextColor(245, 196, 81);
    pdf.text('NeXuS  ·  OMNI AI STUDIO', marginX, 17.5);
    pdf.setTextColor(203, 213, 225);
    pdf.setFont('helvetica', 'normal');
    pdf.text(new Date().toLocaleDateString(), pageW - marginX, 17.5, { align: 'right' });

    const blocks = parseMarkdownBlocks(rawContent);
    let renderedH1 = false;

    const renderWrapped = (text: string, fontSize: number, bold: boolean, color: [number, number, number], indent = 0, lineH = 1.42) => {
      pdf.setFont('helvetica', bold ? 'bold' : 'normal');
      pdf.setFontSize(fontSize);
      pdf.setTextColor(color[0], color[1], color[2]);
      const lines = pdf.splitTextToSize(text, maxW - indent);
      const step = fontSize * lineH;
      for (const ln of lines) {
        ensureSpace(step + 2);
        pdf.text(ln, marginX + indent, y);
        y += step;
      }
    };

    if (!blocks.some(b => b.type === 'h1')) {
      renderWrapped(cleanTitle, 20, true, [15, 23, 42], 0, 1.25);
      y += 8;
      pdf.setDrawColor(234, 179, 8);
      pdf.setLineWidth(1.2);
      pdf.line(marginX, y - 4, pageW - marginX, y - 4);
      y += 10;
      renderedH1 = true;
    }

    for (const block of blocks) {
      if (block.type === 'h1') {
        if (renderedH1) y += 8;
        ensureSpace(34);
        renderWrapped(block.text, 19, true, [15, 23, 42], 0, 1.25);
        y += 6;
        pdf.setDrawColor(234, 179, 8);
        pdf.setLineWidth(1.2);
        pdf.line(marginX, y - 3, pageW - marginX, y - 3);
        y += 10;
        renderedH1 = true;
      } else if (block.type === 'h2') {
        y += 8;
        ensureSpace(26);
        renderWrapped(block.text, 13.5, true, [30, 58, 138], 0, 1.3);
        y += 4;
      } else if (block.type === 'h3') {
        y += 5;
        ensureSpace(22);
        renderWrapped(block.text, 11.5, true, [51, 65, 85], 0, 1.35);
        y += 3;
      } else if (block.type === 'bullet') {
        ensureSpace(18);
        pdf.setFont('helvetica', 'bold');
        pdf.setFontSize(10.5);
        pdf.setTextColor(217, 119, 6);
        pdf.text('•', marginX + 4, y);
        renderWrapped(stripInlineMarkdown(block.text), 10.2, false, [30, 41, 59], 16, 1.4);
        y += 3;
      } else if (block.type === 'numbered') {
        renderWrapped(stripInlineMarkdown(block.text), 10.2, false, [30, 41, 59], 10, 1.4);
        y += 3;
      } else if (block.type === 'code') {
        const codeLines = pdf.splitTextToSize(block.text, maxW - 18);
        const boxH = codeLines.length * 12 + 16;
        ensureSpace(Math.min(boxH, 160));
        pdf.setFillColor(241, 245, 249);
        pdf.roundedRect(marginX, y - 10, maxW, Math.min(boxH, pageH - y - 50), 4, 4, 'F');
        pdf.setFont('courier', 'normal');
        pdf.setFontSize(8.5);
        pdf.setTextColor(15, 23, 42);
        for (const cl of codeLines) {
          ensureSpace(13);
          pdf.text(cl, marginX + 9, y);
          y += 12;
        }
        y += 10;
      } else if (block.type === 'table') {
        ensureSpace(48);
        autoTable(pdf, {
          startY: y,
          head: [block.table.headers],
          body: block.table.rows,
          margin: { left: marginX, right: marginX },
          styles: { fontSize: 9, cellPadding: 5, textColor: [30, 41, 59] },
          headStyles: { fillColor: [15, 23, 42], textColor: [248, 250, 252], fontStyle: 'bold' },
          alternateRowStyles: { fillColor: [248, 250, 252] },
        });
        const finalY = (pdf as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY;
        y = (finalY || y + 36) + 14;
      } else {
        renderWrapped(stripInlineMarkdown(block.text), 10.3, false, [30, 41, 59], 0, 1.45);
        y += 7;
      }
    }

    // Add subtle page numbers on every page
    const totalPages = pdf.getNumberOfPages();
    for (let p = 1; p <= totalPages; p++) {
      pdf.setPage(p);
      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(8.5);
      pdf.setTextColor(100, 116, 139);
      pdf.text(`Generated by NeXuS`, marginX, pageH - 22);
      pdf.text(`Page ${p} of ${totalPages}`, pageW - marginX, pageH - 22, { align: 'right' });
    }

    return pdf.output('blob');
  }

  // Real Word (.docx) using the docx library
  const {
    Document,
    Packer,
    Paragraph,
    TextRun,
    HeadingLevel,
    Table,
    TableRow,
    TableCell,
    WidthType,
    BorderStyle,
    ShadingType,
    AlignmentType,
    Header,
    Footer,
    PageNumber,
  } = await import('docx');

  const blocks = parseMarkdownBlocks(rawContent);
  const children: Array<InstanceType<typeof Paragraph> | InstanceType<typeof Table>> = [];

  const buildRuns = (line: string, baseSize = 22) => {
    const parts = line.split(/(\*\*[^*]+\*\*|`[^`]+`)/g).filter(Boolean);
    return parts.map(part => {
      if (part.startsWith('**') && part.endsWith('**')) {
        return new TextRun({ text: part.slice(2, -2), bold: true, size: baseSize, font: 'Calibri' });
      }
      if (part.startsWith('`') && part.endsWith('`')) {
        return new TextRun({ text: part.slice(1, -1), font: 'Consolas', size: baseSize - 2, color: '1E3A8A' });
      }
      return new TextRun({ text: stripInlineMarkdown(part), size: baseSize, font: 'Calibri' });
    });
  };

  if (!blocks.some(b => b.type === 'h1')) {
    children.push(
      new Paragraph({
        text: cleanTitle,
        heading: HeadingLevel.HEADING_1,
        spacing: { after: 200 },
      })
    );
  }

  for (const block of blocks) {
    if (block.type === 'h1') {
      children.push(
        new Paragraph({
          heading: HeadingLevel.HEADING_1,
          spacing: { before: 120, after: 180 },
          children: [new TextRun({ text: block.text, bold: true, color: '0F172A', size: 36, font: 'Calibri' })],
        })
      );
    } else if (block.type === 'h2') {
      children.push(
        new Paragraph({
          heading: HeadingLevel.HEADING_2,
          spacing: { before: 220, after: 100 },
          children: [new TextRun({ text: block.text, bold: true, color: '1E3A8A', size: 28, font: 'Calibri' })],
        })
      );
    } else if (block.type === 'h3') {
      children.push(
        new Paragraph({
          heading: HeadingLevel.HEADING_3,
          spacing: { before: 140, after: 80 },
          children: [new TextRun({ text: block.text, bold: true, color: '334155', size: 24, font: 'Calibri' })],
        })
      );
    } else if (block.type === 'bullet') {
      children.push(
        new Paragraph({
          bullet: { level: 0 },
          spacing: { after: 80 },
          children: buildRuns(block.text, 22),
        })
      );
    } else if (block.type === 'numbered') {
      children.push(
        new Paragraph({
          spacing: { after: 80 },
          indent: { left: 320 },
          children: buildRuns(block.text, 22),
        })
      );
    } else if (block.type === 'code') {
      children.push(
        new Paragraph({
          shading: { type: ShadingType.CLEAR, fill: 'F1F5F9' },
          spacing: { before: 100, after: 120 },
          children: [new TextRun({ text: block.text, font: 'Consolas', size: 18, color: '0F172A' })],
        })
      );
    } else if (block.type === 'table') {
      const colPct = Math.floor(100 / Math.max(1, block.table.headers.length));
      const borderCfg = { style: BorderStyle.SINGLE, size: 4, color: 'CBD5E1' };
      const borders = { top: borderCfg, bottom: borderCfg, left: borderCfg, right: borderCfg };

      const headerRow = new TableRow({
        tableHeader: true,
        children: block.table.headers.map(
          h =>
            new TableCell({
              width: { size: colPct, type: WidthType.PERCENTAGE },
              shading: { type: ShadingType.CLEAR, fill: '0F172A' },
              borders,
              children: [
                new Paragraph({
                  children: [new TextRun({ text: h, bold: true, color: 'F8FAFC', size: 20, font: 'Calibri' })],
                }),
              ],
            })
        ),
      });

      const bodyRows = block.table.rows.map(
        (r, rIdx) =>
          new TableRow({
            children: r.map(
              cell =>
                new TableCell({
                  width: { size: colPct, type: WidthType.PERCENTAGE },
                  shading: rIdx % 2 === 1 ? { type: ShadingType.CLEAR, fill: 'F8FAFC' } : undefined,
                  borders,
                  children: [
                    new Paragraph({
                      children: [new TextRun({ text: cell, size: 20, color: '1E293B', font: 'Calibri' })],
                    }),
                  ],
                })
            ),
          })
      );

      children.push(
        new Table({
          width: { size: 100, type: WidthType.PERCENTAGE },
          rows: [headerRow, ...bodyRows],
        })
      );
      children.push(new Paragraph({ text: '', spacing: { after: 140 } }));
    } else {
      children.push(
        new Paragraph({
          spacing: { after: 120 },
          children: buildRuns(block.text, 22),
        })
      );
    }
  }

  const doc = new Document({
    sections: [
      {
        headers: {
          default: new Header({
            children: [
              new Paragraph({
                alignment: AlignmentType.RIGHT,
                children: [
                  new TextRun({ text: 'NeXuS · Omni AI Studio', size: 16, color: '64748B', font: 'Calibri' }),
                ],
              }),
            ],
          }),
        },
        footers: {
          default: new Footer({
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [
                  new TextRun({ text: 'Page ', size: 16, color: '64748B' }),
                  new TextRun({ children: [PageNumber.CURRENT], size: 16, color: '64748B' }),
                  new TextRun({ text: ' of ', size: 16, color: '64748B' }),
                  new TextRun({ children: [PageNumber.TOTAL_PAGES], size: 16, color: '64748B' }),
                ],
              }),
            ],
          }),
        },
        children,
      },
    ],
  });

  return Packer.toBlob(doc);
}

export function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export async function createDocumentMetaAndBlob(
  format: DocumentFormat,
  titleHint: string,
  rawContent: string
): Promise<{ meta: GeneratedDocMeta; blob: Blob }> {
  const title = extractDocumentTitle(rawContent, titleHint);
  const filename = buildDocumentFilename(title, format);
  const blob = await buildDocumentBlob(format, title, rawContent);
  const tables = extractTablesFromContent(rawContent);
  const meta: GeneratedDocMeta = {
    format,
    filename,
    title,
    rawContent: rawContent.slice(0, 28000),
    sizeBytes: blob.size,
    createdAt: Date.now(),
    ...(tables[0] ? { tablePreview: { headers: tables[0].headers.slice(0, 8), rows: tables[0].rows.slice(0, 6) } } : {}),
  };
  return { meta, blob };
}
