import type { QuoteCardTheme } from '@/store/useQuoteCardStore';

export interface QuoteCardRenderOptions {
  text: string;
  attribution: string;
  theme: QuoteCardTheme;
}

interface ThemePalette {
  bgStart: string;
  bgEnd: string;
  gridColor: string;
  textColor: string;
  attrColor: string;
}

const PALETTES: Record<QuoteCardTheme, ThemePalette> = {
  charcoal: {
    bgStart: '#1f1f21',
    bgEnd: '#19191b',
    gridColor: 'rgba(255, 255, 255, 0.03)',
    textColor: '#e5e5e7',
    attrColor: '#9ca3af',
  },
  paper: {
    bgStart: '#faf6ee',
    bgEnd: '#f1eadc',
    gridColor: 'rgba(0, 0, 0, 0.025)',
    textColor: '#22201c',
    attrColor: '#6b655c',
  },
  midnight: {
    bgStart: '#0f172a',
    bgEnd: '#1e293b',
    gridColor: 'rgba(148, 163, 184, 0.04)',
    textColor: '#f1f5f9',
    attrColor: '#94a3b8',
  },
};

export function wrapCanvasLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): string[] {
  const paragraphs = text.replace(/\r\n/g, '\n').split(/\n+/);
  const lines: string[] = [];

  for (const para of paragraphs) {
    const words = para.trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) continue;
    let current = '';
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (ctx.measureText(candidate).width <= maxWidth) {
        current = candidate;
      } else {
        if (current) lines.push(current);
        current = word;
      }
    }
    if (current) lines.push(current);
  }

  return lines;
}

export function renderQuoteCardToCanvas(
  canvas: HTMLCanvasElement,
  options: QuoteCardRenderOptions,
): void {
  const width = 1080;
  const paddingX = 96;
  const paddingY = 104;
  const maxWidth = width - paddingX * 2;
  const palette = PALETTES[options.theme];

  const probeCtx = canvas.getContext('2d');
  if (!probeCtx) return;

  const cleanText = options.text.trim();
  const fontSize = cleanText.length > 340 ? 40 : cleanText.length > 180 ? 46 : 52;
  const lineHeight = Math.round(fontSize * 1.48);

  probeCtx.font = `400 ${fontSize}px "Inter", "Segoe UI", system-ui, sans-serif`;
  const quoteLines = wrapCanvasLines(probeCtx, cleanText, maxWidth);

  const attrFontSize = 30;
  const attrLineHeight = 42;
  const attrRaw = options.attribution.trim();
  const attrPrefixed = attrRaw ? `— ${attrRaw}` : '';
  probeCtx.font = `400 ${attrFontSize}px "Inter", "Segoe UI", system-ui, sans-serif`;
  const attrLines = attrPrefixed
    ? wrapCanvasLines(probeCtx, attrPrefixed, maxWidth * 0.72)
    : [];

  const bodyHeight = quoteLines.length * lineHeight;
  const attrBlockHeight = attrLines.length > 0 ? 48 + attrLines.length * attrLineHeight : 0;
  const height = Math.max(820, paddingY * 2 + bodyHeight + attrBlockHeight);

  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const gradient = ctx.createLinearGradient(0, 0, width, height);
  gradient.addColorStop(0, palette.bgStart);
  gradient.addColorStop(1, palette.bgEnd);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, width, height);

  // Subtle book-cloth / linen grid texture
  ctx.strokeStyle = palette.gridColor;
  ctx.lineWidth = 1;
  for (let x = 0; x < width; x += 12) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, height);
    ctx.stroke();
  }
  for (let y = 0; y < height; y += 12) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(width, y);
    ctx.stroke();
  }

  ctx.fillStyle = palette.textColor;
  ctx.font = `400 ${fontSize}px "Inter", "Segoe UI", system-ui, sans-serif`;
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';

  const totalContentHeight = bodyHeight + attrBlockHeight;
  let y = Math.max(paddingY, Math.round((height - totalContentHeight) / 2));

  for (const line of quoteLines) {
    ctx.fillText(line, paddingX, y);
    y += lineHeight;
  }

  if (attrLines.length > 0) {
    y += 48;
    ctx.fillStyle = palette.attrColor;
    ctx.font = `400 ${attrFontSize}px "Inter", "Segoe UI", system-ui, sans-serif`;
    ctx.textAlign = 'right';
    for (const line of attrLines) {
      ctx.fillText(line, width - paddingX, y);
      y += attrLineHeight;
    }
  }
}
