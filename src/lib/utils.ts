import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function generateId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export async function sha256HexBytes(bytes: Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', bytes as BufferSource);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function sha256Hex(text: string): Promise<string> {
  return sha256HexBytes(new TextEncoder().encode(text));
}

export function formatBytes(bytes: number | null | undefined): string {
  if (bytes == null || Number.isNaN(bytes)) return 'Unknown';
  if (bytes < 1024) return `${bytes} B`;
  const units = ['KB', 'MB', 'GB', 'TB'];
  let value = bytes / 1024;
  let unitIdx = 0;
  while (value >= 1024 && unitIdx < units.length - 1) {
    value /= 1024;
    unitIdx++;
  }
  return `${value.toFixed(value >= 10 ? 1 : 2)} ${units[unitIdx]}`;
}

export function formatRelativeDate(timestamp: number): string {
  const diffMs = Date.now() - timestamp;
  const diffSec = Math.floor(diffMs / 1000);
  if (diffSec < 45) return 'just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDays = Math.floor(diffHr / 24);
  if (diffDays < 7) return `${diffDays}d ago`;
  return new Date(timestamp).toLocaleDateString();
}

export function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

export function estimateReadingTimeMinutes(text: string): number {
  const words = countWords(text);
  if (words === 0) return 0;
  return Math.max(1, Math.ceil(words / 200));
}

export function sanitizeFilename(name: string): string {
  return (
    name
      .replace(/[<>:"/\\|?*\x00-\x1f]/g, '_')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 120) || 'untitled'
  );
}

export function formatDateISO(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function createEmptyDocJson(): string {
  return JSON.stringify({
    type: 'doc',
    content: [{ type: 'paragraph' }],
  });
}

export function extractPlainTextFromTiptapJson(jsonStr: string): string {
  try {
    const doc = JSON.parse(jsonStr);
    const parts: string[] = [];
    const walk = (node: unknown) => {
      if (!node || typeof node !== 'object') return;
      const n = node as {
        type?: string;
        text?: string;
        attrs?: Record<string, unknown>;
        content?: unknown[];
      };
      if (typeof n.text === 'string') {
        parts.push(n.text);
      }
      if (n.type === 'mathInline' || n.type === 'mathBlock') {
        if (typeof n.attrs?.latex === 'string') {
          parts.push(n.attrs.latex);
        }
      }
      if (n.type === 'wikiLink' && typeof n.attrs?.label === 'string') {
        parts.push(n.attrs.label);
      }
      if (Array.isArray(n.content)) {
        for (const child of n.content) {
          walk(child);
        }
        if (
          n.type === 'paragraph' ||
          n.type === 'heading' ||
          n.type === 'listItem' ||
          n.type === 'taskItem' ||
          n.type === 'tableRow' ||
          n.type === 'blockquote'
        ) {
          parts.push('\n');
        }
      }
    };
    walk(doc);
    return parts.join(' ').replace(/\s+\n/g, '\n').replace(/[ \t]+/g, ' ').trim();
  } catch {
    return '';
  }
}

export function extractLinkedNoteIdsFromTiptapJson(jsonStr: string): string[] {
  const ids = new Set<string>();
  try {
    const doc = JSON.parse(jsonStr);
    const walk = (node: unknown) => {
      if (!node || typeof node !== 'object') return;
      const n = node as {
        type?: string;
        attrs?: Record<string, unknown>;
        content?: unknown[];
      };
      if (n.type === 'wikiLink' && typeof n.attrs?.noteId === 'string' && n.attrs.noteId) {
        ids.add(n.attrs.noteId);
      }
      if (Array.isArray(n.content)) {
        for (const child of n.content) {
          walk(child);
        }
      }
    };
    walk(doc);
  } catch {
    // Ignore malformed JSON
  }
  return Array.from(ids);
}
