import type { Attachment, Note, Section, Subsection } from '@/types/workspace';
import { sanitizeFilename } from './utils';

interface TiptapNode {
  type?: string;
  text?: string;
  attrs?: Record<string, unknown>;
  marks?: Array<{ type: string; attrs?: Record<string, unknown> }>;
  content?: TiptapNode[];
}

export interface MarkdownExportOptions {
  noteById?: Map<string, Note>;
  sectionById?: Map<string, Section>;
  subsectionById?: Map<string, Subsection>;
  currentFolderDepth?: number; // depth of current note inside ZIP (1 for section, 2 for subsection)
  attachments?: Attachment[];
}

export function noteRelativePathInZip(
  note: Note,
  sectionById: Map<string, Section>,
  subsectionById: Map<string, Subsection>,
): string {
  const sec = sectionById.get(note.sectionId);
  const secName = sanitizeFilename(sec?.name ?? 'Uncategorized');
  const fileName = `${sanitizeFilename(note.title)}.md`;
  if (note.subsectionId) {
    const sub = subsectionById.get(note.subsectionId);
    if (sub) {
      return `${secName}/${sanitizeFilename(sub.name)}/${fileName}`;
    }
  }
  return `${secName}/${fileName}`;
}

export function tiptapJsonToMarkdown(
  jsonStr: string,
  options: MarkdownExportOptions = {},
): string {
  let doc: TiptapNode;
  try {
    doc = JSON.parse(jsonStr) as TiptapNode;
  } catch {
    return '';
  }
  const lines = renderBlockList(doc.content ?? [], options, '');
  let output = lines.join('\n').replace(/\n{3,}/g, '\n\n').trim();

  // Append PDF / non-image attachments at the bottom if present
  const pdfAttachments = (options.attachments ?? []).filter(
    (a) => a.deletedAt === null && a.mimeType === 'application/pdf',
  );
  if (pdfAttachments.length > 0) {
    const prefix = options.currentFolderDepth
      ? '../'.repeat(options.currentFolderDepth)
      : '';
    output += '\n\n## Attachments\n';
    for (const att of pdfAttachments) {
      const safeName = `${att.id.slice(0, 8)}-${sanitizeFilename(att.name)}`;
      output += `- [${att.name}](${prefix}assets/${safeName})\n`;
    }
  }

  return output.trim() + '\n';
}

function renderBlockList(
  nodes: TiptapNode[],
  options: MarkdownExportOptions,
  indent: string,
): string[] {
  const out: string[] = [];
  for (const node of nodes) {
    const rendered = renderBlockNode(node, options, indent);
    if (rendered !== null) {
      out.push(rendered);
    }
  }
  return out;
}

function renderBlockNode(
  node: TiptapNode,
  options: MarkdownExportOptions,
  indent: string,
): string | null {
  switch (node.type) {
    case 'heading': {
      const level = Math.min(6, Math.max(1, Number(node.attrs?.level ?? 1)));
      const text = renderInlineList(node.content ?? [], options);
      return `${'#'.repeat(level)} ${text}\n`;
    }
    case 'paragraph': {
      const text = renderInlineList(node.content ?? [], options);
      return `${indent}${text}\n`;
    }
    case 'blockquote': {
      const inner = renderBlockList(node.content ?? [], options, '')
        .join('\n')
        .trim()
        .split('\n')
        .map((l) => `> ${l}`)
        .join('\n');
      return `${inner}\n`;
    }
    case 'callout': {
      const calloutType = String(node.attrs?.type ?? 'note').toUpperCase();
      const inner = renderBlockList(node.content ?? [], options, '')
        .join('\n')
        .trim()
        .split('\n')
        .map((l) => `> ${l}`)
        .join('\n');
      return `> [!${calloutType}]\n${inner}\n`;
    }
    case 'toggleBlock': {
      const summary = String(node.attrs?.summary ?? 'Details');
      const inner = renderBlockList(node.content ?? [], options, '').join('\n').trim();
      return `<details>\n<summary>${summary}</summary>\n\n${inner}\n\n</details>\n`;
    }
    case 'codeBlock': {
      const lang = String(node.attrs?.language ?? '');
      const code = (node.content ?? []).map((c) => c.text ?? '').join('');
      return `\`\`\`${lang}\n${code}\n\`\`\`\n`;
    }
    case 'mathBlock': {
      const latex = String(node.attrs?.latex ?? '').trim();
      return `$$\n${latex}\n$$\n`;
    }
    case 'horizontalRule': {
      return `---\n`;
    }
    case 'bulletList': {
      const items = (node.content ?? []).map((item) =>
        renderListItem(item, '- ', options, indent),
      );
      return `${items.join('\n')}\n`;
    }
    case 'orderedList': {
      const start = Number(node.attrs?.start ?? 1);
      const items = (node.content ?? []).map((item, idx) =>
        renderListItem(item, `${start + idx}. `, options, indent),
      );
      return `${items.join('\n')}\n`;
    }
    case 'taskList': {
      const items = (node.content ?? []).map((item) => {
        const checked = Boolean(item.attrs?.checked);
        return renderListItem(item, `- [${checked ? 'x' : ' '}] `, options, indent);
      });
      return `${items.join('\n')}\n`;
    }
    case 'table': {
      return renderTable(node, options) + '\n';
    }
    case 'image': {
      const src = String(node.attrs?.src ?? '');
      const alt = String(node.attrs?.alt ?? 'image');
      return `![${alt}](${src})\n`;
    }
    default: {
      if (node.content) {
        return renderBlockList(node.content, options, indent).join('\n');
      }
      return null;
    }
  }
}

function renderListItem(
  item: TiptapNode,
  marker: string,
  options: MarkdownExportOptions,
  indent: string,
): string {
  const children = item.content ?? [];
  const lines: string[] = [];
  children.forEach((child, index) => {
    if (child.type === 'paragraph') {
      const text = renderInlineList(child.content ?? [], options);
      if (index === 0) {
        lines.push(`${indent}${marker}${text}`);
      } else {
        lines.push(`${indent}  ${text}`);
      }
    } else if (
      child.type === 'bulletList' ||
      child.type === 'orderedList' ||
      child.type === 'taskList'
    ) {
      const nested = renderBlockNode(child, options, `${indent}  `);
      if (nested) lines.push(nested.trimEnd());
    } else {
      const other = renderBlockNode(child, options, `${indent}  `);
      if (other) lines.push(other.trimEnd());
    }
  });
  return lines.join('\n');
}

function renderTable(table: TiptapNode, options: MarkdownExportOptions): string {
  const rows = table.content ?? [];
  if (rows.length === 0) return '';
  const matrix: string[][] = rows.map((row) =>
    (row.content ?? []).map((cell) => {
      const cellText = (cell.content ?? [])
        .map((c) => renderInlineList(c.content ?? [], options))
        .join(' ')
        .replace(/\|/g, '\\|')
        .replace(/\n+/g, ' ')
        .trim();
      return cellText;
    }),
  );
  const colCount = Math.max(...matrix.map((r) => r.length), 1);
  const normalized = matrix.map((r) => {
    const padded = [...r];
    while (padded.length < colCount) padded.push('');
    return `| ${padded.join(' | ')} |`;
  });
  const separator = `| ${Array(colCount).fill('---').join(' | ')} |`;
  return [normalized[0], separator, ...normalized.slice(1)].join('\n');
}

function renderInlineList(nodes: TiptapNode[], options: MarkdownExportOptions): string {
  return nodes.map((n) => renderInlineNode(n, options)).join('');
}

function renderInlineNode(node: TiptapNode, options: MarkdownExportOptions): string {
  if (node.type === 'hardBreak') return '  \n';
  if (node.type === 'mathInline') {
    return `$${String(node.attrs?.latex ?? '').trim()}$`;
  }
  if (node.type === 'wikiLink') {
    const noteId = String(node.attrs?.noteId ?? '');
    const label = String(node.attrs?.label ?? 'Untitled');
    if (
      options.noteById &&
      options.sectionById &&
      options.subsectionById &&
      options.currentFolderDepth !== undefined
    ) {
      const target = options.noteById.get(noteId);
      if (target && target.deletedAt === null) {
        const targetPath = noteRelativePathInZip(
          target,
          options.sectionById,
          options.subsectionById,
        );
        const prefix = '../'.repeat(options.currentFolderDepth);
        const encodedPath = targetPath
          .split('/')
          .map((seg) => encodeURIComponent(seg))
          .join('/');
        return `[${target.title}](${prefix}${encodedPath})`;
      }
    }
    return `[[${label}]]`;
  }
  if (node.type === 'image') {
    const src = String(node.attrs?.src ?? '');
    const alt = String(node.attrs?.alt ?? 'image');
    return `![${alt}](${src})`;
  }

  let text = node.text ?? '';
  if (!text) return '';
  const marks = node.marks ?? [];
  for (const mark of marks) {
    switch (mark.type) {
      case 'code':
        text = `\`${text}\``;
        break;
      case 'bold':
        text = `**${text}**`;
        break;
      case 'italic':
        text = `*${text}*`;
        break;
      case 'strike':
        text = `~~${text}~~`;
        break;
      case 'underline':
        text = `<u>${text}</u>`;
        break;
      case 'highlight':
        text = `==${text}==`;
        break;
      case 'link': {
        const href = String(mark.attrs?.href ?? '');
        text = `[${text}](${href})`;
        break;
      }
      default:
        break;
    }
  }
  return text;
}

/**
 * Lightweight, reliable Markdown -> Tiptap JSON parser for importing .md files.
 */
export function markdownToTiptapJson(markdown: string): string {
  const lines = markdown.replace(/\r\n/g, '\n').split('\n');
  const content: TiptapNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];

    // Blank line
    if (line.trim() === '') {
      i++;
      continue;
    }

    // Fenced code block
    const fenceMatch = line.match(/^```(\w*)\s*$/);
    if (fenceMatch) {
      const lang = fenceMatch[1] || 'plaintext';
      const codeLines: string[] = [];
      i++;
      while (i < lines.length && !lines[i].startsWith('```')) {
        codeLines.push(lines[i]);
        i++;
      }
      i++; // skip closing fence
      content.push({
        type: 'codeBlock',
        attrs: { language: lang },
        content: [{ type: 'text', text: codeLines.join('\n') }],
      });
      continue;
    }

    // Block math $$...$$
    if (line.trim().startsWith('$$')) {
      const singleLineMatch = line.trim().match(/^\$\$(.+)\$\$$/);
      if (singleLineMatch) {
        content.push({
          type: 'mathBlock',
          attrs: { latex: singleLineMatch[1].trim() },
        });
        i++;
        continue;
      }
      const mathLines: string[] = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith('$$')) {
        mathLines.push(lines[i]);
        i++;
      }
      i++;
      content.push({
        type: 'mathBlock',
        attrs: { latex: mathLines.join('\n').trim() },
      });
      continue;
    }

    // Horizontal rule
    if (/^(-{3,}|\*{3,}|_{3,})\s*$/.test(line.trim())) {
      content.push({ type: 'horizontalRule' });
      i++;
      continue;
    }

    // Heading
    const headingMatch = line.match(/^(#{1,6})\s+(.+)$/);
    if (headingMatch) {
      content.push({
        type: 'heading',
        attrs: { level: headingMatch[1].length },
        content: parseInlineMarkdown(headingMatch[2]),
      });
      i++;
      continue;
    }

    // Table
    if (
      line.trim().startsWith('|') &&
      i + 1 < lines.length &&
      /^\s*\|[\s:|-]+\|\s*$/.test(lines[i + 1])
    ) {
      const headerCells = splitTableRow(line);
      i += 2; // skip header + separator
      const rows: TiptapNode[] = [
        {
          type: 'tableRow',
          content: headerCells.map((cell) => ({
            type: 'tableHeader',
            content: [{ type: 'paragraph', content: parseInlineMarkdown(cell) }],
          })),
        },
      ];
      while (i < lines.length && lines[i].trim().startsWith('|')) {
        const rowCells = splitTableRow(lines[i]);
        rows.push({
          type: 'tableRow',
          content: rowCells.map((cell) => ({
            type: 'tableCell',
            content: [{ type: 'paragraph', content: parseInlineMarkdown(cell) }],
          })),
        });
        i++;
      }
      content.push({ type: 'table', content: rows });
      continue;
    }

    // Blockquote
    if (line.startsWith('>')) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].startsWith('>')) {
        quoteLines.push(lines[i].replace(/^>\s?/, ''));
        i++;
      }
      content.push({
        type: 'blockquote',
        content: [
          {
            type: 'paragraph',
            content: parseInlineMarkdown(quoteLines.join(' ')),
          },
        ],
      });
      continue;
    }

    // Task list
    if (/^\s*[-*]\s+\[[ xX]\]\s+/.test(line)) {
      const items: TiptapNode[] = [];
      while (i < lines.length && /^\s*[-*]\s+\[[ xX]\]\s+/.test(lines[i])) {
        const m = lines[i].match(/^\s*[-*]\s+\[([ xX])\]\s+(.*)$/);
        if (m) {
          items.push({
            type: 'taskItem',
            attrs: { checked: m[1].toLowerCase() === 'x' },
            content: [{ type: 'paragraph', content: parseInlineMarkdown(m[2]) }],
          });
        }
        i++;
      }
      content.push({ type: 'taskList', content: items });
      continue;
    }

    // Bullet list
    if (/^\s*[-*+]\s+/.test(line)) {
      const items: TiptapNode[] = [];
      while (i < lines.length && /^\s*[-*+]\s+/.test(lines[i])) {
        const text = lines[i].replace(/^\s*[-*+]\s+/, '');
        items.push({
          type: 'listItem',
          content: [{ type: 'paragraph', content: parseInlineMarkdown(text) }],
        });
        i++;
      }
      content.push({ type: 'bulletList', content: items });
      continue;
    }

    // Ordered list
    if (/^\s*\d+\.\s+/.test(line)) {
      const items: TiptapNode[] = [];
      while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) {
        const text = lines[i].replace(/^\s*\d+\.\s+/, '');
        items.push({
          type: 'listItem',
          content: [{ type: 'paragraph', content: parseInlineMarkdown(text) }],
        });
        i++;
      }
      content.push({ type: 'orderedList', content: items });
      continue;
    }

    // Paragraph (consume contiguous non-empty lines)
    const paraLines: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() !== '' &&
      !lines[i].startsWith('#') &&
      !lines[i].startsWith('```') &&
      !lines[i].startsWith('>') &&
      !lines[i].trim().startsWith('$$') &&
      !/^\s*[-*+]\s+/.test(lines[i]) &&
      !/^\s*\d+\.\s+/.test(lines[i])
    ) {
      paraLines.push(lines[i]);
      i++;
    }
    if (paraLines.length > 0) {
      content.push({
        type: 'paragraph',
        content: parseInlineMarkdown(paraLines.join(' ')),
      });
    }
  }

  if (content.length === 0) {
    content.push({ type: 'paragraph' });
  }

  return JSON.stringify({ type: 'doc', content });
}

function splitTableRow(line: string): string[] {
  return line
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((c) => c.trim());
}

function parseInlineMarkdown(text: string): TiptapNode[] {
  if (!text) return [];
  const nodes: TiptapNode[] = [];
  const tokenRegex =
    /(\*\*[^*]+\*\*|`[^`]+`|\*[^*]+\*|~~[^~]+~~|\$[^$\n]+\$|\[\[[^\]]+\]\]|\[[^\]]+\]\([^)]+\))/g;

  let lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = tokenRegex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push({ type: 'text', text: text.slice(lastIndex, match.index) });
    }
    const token = match[0];
    if (token.startsWith('**') && token.endsWith('**')) {
      nodes.push({
        type: 'text',
        text: token.slice(2, -2),
        marks: [{ type: 'bold' }],
      });
    } else if (token.startsWith('*') && token.endsWith('*')) {
      nodes.push({
        type: 'text',
        text: token.slice(1, -1),
        marks: [{ type: 'italic' }],
      });
    } else if (token.startsWith('~~') && token.endsWith('~~')) {
      nodes.push({
        type: 'text',
        text: token.slice(2, -2),
        marks: [{ type: 'strike' }],
      });
    } else if (token.startsWith('`') && token.endsWith('`')) {
      nodes.push({
        type: 'text',
        text: token.slice(1, -1),
        marks: [{ type: 'code' }],
      });
    } else if (token.startsWith('$') && token.endsWith('$')) {
      nodes.push({
        type: 'mathInline',
        attrs: { latex: token.slice(1, -1) },
      });
    } else if (token.startsWith('[[') && token.endsWith(']]')) {
      const label = token.slice(2, -2);
      nodes.push({
        type: 'wikiLink',
        attrs: { noteId: '', label },
      });
    } else if (token.startsWith('[')) {
      const linkMatch = token.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
      if (linkMatch) {
        nodes.push({
          type: 'text',
          text: linkMatch[1],
          marks: [{ type: 'link', attrs: { href: linkMatch[2] } }],
        });
      } else {
        nodes.push({ type: 'text', text: token });
      }
    }
    lastIndex = tokenRegex.lastIndex;
  }

  if (lastIndex < text.length) {
    nodes.push({ type: 'text', text: text.slice(lastIndex) });
  }

  return nodes;
}
