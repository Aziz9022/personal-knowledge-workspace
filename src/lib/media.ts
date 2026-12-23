import type { Attachment } from '@/types/workspace';
import { generateId } from './utils';

export interface QuotaCheckResult {
  usageBytes: number | null;
  quotaBytes: number | null;
  ratio: number | null;
  isNearLimit: boolean;
  warningMessage: string | null;
}

export async function checkStorageQuotaStatus(
  additionalBytes = 0,
): Promise<QuotaCheckResult> {
  try {
    if (typeof navigator !== 'undefined' && navigator.storage?.estimate) {
      const { usage = 0, quota = 0 } = await navigator.storage.estimate();
      if (quota > 0) {
        const projected = usage + additionalBytes;
        const ratio = projected / quota;
        const isNearLimit = ratio >= 0.8;
        return {
          usageBytes: usage,
          quotaBytes: quota,
          ratio,
          isNearLimit,
          warningMessage: isNearLimit
            ? `Browser storage is ${Math.round(ratio * 100)}% full. Consider exporting a .knowledgebackup and pruning large attachments.`
            : null,
        };
      }
    }
  } catch {
    // Ignore unsupported
  }
  return {
    usageBytes: null,
    quotaBytes: null,
    ratio: null,
    isNearLimit: false,
    warningMessage: null,
  };
}

export interface CompressedImageResult {
  dataUrl: string;
  base64: string;
  mimeType: string;
  width: number;
  height: number;
  estimatedBytes: number;
}

export async function compressImageDataUrlToWebP(
  dataUrl: string,
  maxWidth = 1200,
  quality = 0.75,
): Promise<CompressedImageResult> {
  const img = await loadImage(dataUrl);

  let targetW = img.naturalWidth || img.width;
  let targetH = img.naturalHeight || img.height;
  if (targetW > maxWidth && targetW > 0) {
    targetH = Math.round((targetH * maxWidth) / targetW);
    targetW = maxWidth;
  }

  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, targetW);
  canvas.height = Math.max(1, targetH);
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Could not initialize 2D canvas context for image compression.');
  }
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

  let compressedDataUrl = canvas.toDataURL('image/webp', quality);
  let mimeType = 'image/webp';
  if (!compressedDataUrl.startsWith('data:image/webp')) {
    compressedDataUrl = canvas.toDataURL('image/jpeg', quality);
    mimeType = 'image/jpeg';
  }

  const base64 = compressedDataUrl.split(',')[1] ?? '';
  const estimatedBytes = Math.ceil((base64.length * 3) / 4);

  return {
    dataUrl: compressedDataUrl,
    base64,
    mimeType,
    width: canvas.width,
    height: canvas.height,
    estimatedBytes,
  };
}

export async function optimizeTiptapEmbeddedImages(
  contentJsonString: string,
  maxWidth = 1200,
  quality = 0.75,
): Promise<string> {
  if (
    typeof document === 'undefined' ||
    !contentJsonString.includes('data:image/')
  ) {
    return contentJsonString;
  }

  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(contentJsonString) as Record<string, unknown>;
  } catch {
    return contentJsonString;
  }

  let changed = false;
  async function walk(node: unknown): Promise<void> {
    if (!node || typeof node !== 'object') return;
    const rec = node as {
      type?: string;
      attrs?: { src?: string };
      content?: unknown[];
    };
    if (
      rec.type === 'image' &&
      typeof rec.attrs?.src === 'string' &&
      rec.attrs.src.startsWith('data:image/')
    ) {
      try {
        const res = await compressImageDataUrlToWebP(
          rec.attrs.src,
          maxWidth,
          quality,
        );
        if (res.dataUrl && res.dataUrl.length < rec.attrs.src.length) {
          rec.attrs.src = res.dataUrl;
          changed = true;
        }
      } catch {
        // Skip optimization gracefully if image fails to decode in current runtime
      }
    }
    if (Array.isArray(rec.content)) {
      for (const child of rec.content) {
        await walk(child);
      }
    }
  }

  await walk(parsed);
  return changed ? JSON.stringify(parsed) : contentJsonString;
}

export async function compressImageFileToAttachment(
  file: File,
  noteId: string,
  maxWidth = 1200,
  quality = 0.75,
): Promise<{ attachment: Attachment; quotaWarning: string | null }> {
  const dataUrl = await readFileAsDataUrl(file);
  const compressed = await compressImageDataUrlToWebP(dataUrl, maxWidth, quality);
  const quota = await checkStorageQuotaStatus(compressed.estimatedBytes);

  if (quota.quotaBytes && quota.usageBytes !== null) {
    if (quota.usageBytes + compressed.estimatedBytes > quota.quotaBytes) {
      throw new Error(
        'Insufficient browser storage quota for this image. Export a backup and free up space first.',
      );
    }
  }

  const attachment: Attachment = {
    id: generateId(),
    noteId,
    name:
      file.name.replace(/\.[^.]+$/, '') +
      (compressed.mimeType === 'image/webp' ? '.webp' : '.jpg'),
    mimeType: compressed.mimeType,
    size: compressed.estimatedBytes,
    dataBase64: compressed.base64,
    width: compressed.width,
    height: compressed.height,
    createdAt: Date.now(),
    deletedAt: null,
  };

  return { attachment, quotaWarning: quota.warningMessage };
}

export async function readPdfFileToAttachment(
  file: File,
  noteId: string,
): Promise<{ attachment: Attachment; quotaWarning: string | null }> {
  if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
    throw new Error('Selected file is not a PDF document.');
  }
  const quota = await checkStorageQuotaStatus(file.size);
  if (quota.quotaBytes && quota.usageBytes !== null) {
    if (quota.usageBytes + file.size > quota.quotaBytes) {
      throw new Error(
        'Insufficient browser storage quota to attach this PDF. Export a backup and free up space first.',
      );
    }
  }

  const dataUrl = await readFileAsDataUrl(file);
  const base64 = dataUrl.split(',')[1] ?? '';

  const attachment: Attachment = {
    id: generateId(),
    noteId,
    name: file.name,
    mimeType: 'application/pdf',
    size: file.size,
    dataBase64: base64,
    createdAt: Date.now(),
    deletedAt: null,
  };

  return { attachment, quotaWarning: quota.warningMessage };
}

export function attachmentToDataUrl(att: Attachment): string {
  return `data:${att.mimeType};base64,${att.dataBase64}`;
}

export function attachmentToBlobUrl(att: Attachment): string {
  const binary = atob(att.dataBase64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const blob = new Blob([bytes], { type: att.mimeType });
  return URL.createObjectURL(blob);
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Failed to read file.'));
    reader.readAsDataURL(file);
  });
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Failed to decode image.'));
    img.src = src;
  });
}
