import React, { useEffect, useRef, useState } from 'react';
import { LuCheck, LuCopy, LuDownload, LuShare2 } from 'react-icons/lu';
import { renderQuoteCardToCanvas } from '@/lib/quoteCard';
import { type QuoteCardTheme, useQuoteCardStore } from '@/store/useQuoteCardStore';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

const THEME_OPTIONS: Array<{ id: QuoteCardTheme; label: string }> = [
  { id: 'charcoal', label: 'Charcoal Book' },
  { id: 'paper', label: 'Warm Paper' },
  { id: 'midnight', label: 'Midnight Slate' },
];

export const QuoteCardModal: React.FC = () => {
  const open = useQuoteCardStore((s) => s.open);
  const quoteText = useQuoteCardStore((s) => s.quoteText);
  const attribution = useQuoteCardStore((s) => s.attribution);
  const theme = useQuoteCardStore((s) => s.theme);
  const setAttribution = useQuoteCardStore((s) => s.setAttribution);
  const setTheme = useQuoteCardStore((s) => s.setTheme);
  const closeQuoteCard = useQuoteCardStore((s) => s.closeQuoteCard);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string>('');
  const [copied, setCopied] = useState(false);
  const [shareNote, setShareNote] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !quoteText) return;
    const canvas = canvasRef.current ?? document.createElement('canvas');
    canvasRef.current = canvas;
    renderQuoteCardToCanvas(canvas, { text: quoteText, attribution, theme });
    setPreviewUrl(canvas.toDataURL('image/png'));
  }, [open, quoteText, attribution, theme]);

  const getPngBlob = (): Promise<Blob | null> =>
    new Promise((resolve) => {
      if (!canvasRef.current) {
        resolve(null);
        return;
      }
      canvasRef.current.toBlob((blob) => resolve(blob), 'image/png');
    });

  const handleDownload = () => {
    if (!previewUrl) return;
    const link = document.createElement('a');
    link.href = previewUrl;
    link.download = 'quote-card.png';
    link.click();
  };

  const handleCopyImage = async () => {
    const blob = await getPngBlob();
    if (!blob || typeof ClipboardItem === 'undefined' || !navigator.clipboard?.write) {
      setShareNote('Image copy is unavailable in this browser—use Download PNG.');
      return;
    }
    try {
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
      setShareNote(null);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      setShareNote('Clipboard blocked image copy—use Download PNG.');
    }
  };

  const handleShare = async () => {
    const blob = await getPngBlob();
    if (!blob) return;
    const file = new File([blob], 'quote-card.png', { type: 'image/png' });
    if (
      typeof navigator.share === 'function' &&
      (!navigator.canShare || navigator.canShare({ files: [file] }))
    ) {
      try {
        await navigator.share({
          files: [file],
          title: attribution || 'Quote Card',
        });
        setShareNote(null);
        return;
      } catch {
        // User cancelled or share unsupported
      }
    }
    handleDownload();
  };

  return (
    <Dialog open={open} onOpenChange={(v) => !v && closeQuoteCard()}>
      <DialogContent className="max-w-lg">
        <DialogHeader className="pr-10">
          <DialogTitle className="text-base">Share Quote Card</DialogTitle>
        </DialogHeader>

        <div className="space-y-3">
          {previewUrl && (
            <div className="overflow-hidden rounded-lg border bg-muted/20">
              <img
                src={previewUrl}
                alt="Generated quote card preview"
                className="w-full max-h-[46dvh] object-contain mx-auto"
              />
            </div>
          )}

          <div className="flex flex-wrap gap-1.5">
            {THEME_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setTheme(opt.id)}
                className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${
                  theme === opt.id
                    ? 'border-primary bg-primary text-primary-foreground'
                    : 'bg-background text-muted-foreground hover:bg-accent hover:text-foreground'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="space-y-1">
            <label className="text-xs font-medium text-muted-foreground">
              Attribution (author / note title)
            </label>
            <Input
              value={attribution}
              onChange={(e) => setAttribution(e.target.value)}
              placeholder="e.g. The Psychology of Money by Morgan Housel"
              className="h-9 sm:h-8 text-xs"
            />
          </div>

          {shareNote && (
            <p className="text-[11px] text-muted-foreground">{shareNote}</p>
          )}

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <Button
              type="button"
              size="sm"
              className="h-9 sm:h-8 flex-1 sm:flex-initial"
              onClick={handleDownload}
            >
              <LuDownload className="h-3.5 w-3.5" /> Download PNG
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-9 sm:h-8"
              onClick={() => void handleCopyImage()}
            >
              {copied ? (
                <>
                  <LuCheck className="h-3.5 w-3.5 text-emerald-600" /> Copied
                </>
              ) : (
                <>
                  <LuCopy className="h-3.5 w-3.5" /> Copy Image
                </>
              )}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-9 sm:h-8"
              onClick={() => void handleShare()}
            >
              <LuShare2 className="h-3.5 w-3.5" /> Share
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
};
