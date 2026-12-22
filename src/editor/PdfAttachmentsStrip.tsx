import React from 'react';
import { Download, ExternalLink, FileText, Trash2 } from 'lucide-react';
import type { Attachment } from '@/types/workspace';
import { attachmentToBlobUrl } from '@/lib/media';
import { formatBytes } from '@/lib/utils';
import { Button } from '@/components/ui/button';

interface PdfAttachmentsStripProps {
  pdfAttachments: Attachment[];
  onDeleteAttachment: (attId: string) => Promise<void>;
}

export const PdfAttachmentsStrip: React.FC<PdfAttachmentsStripProps> = ({
  pdfAttachments,
  onDeleteAttachment,
}) => {
  if (pdfAttachments.length === 0) return null;

  return (
    <div className="mt-8 border-t pt-4">
      <h4 className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
        PDF Attachments ({pdfAttachments.length})
      </h4>
      <div className="grid gap-2 sm:grid-cols-2">
        {pdfAttachments.map((att) => (
          <div
            key={att.id}
            className="flex items-center justify-between rounded-md border bg-card px-3 py-2 text-sm"
          >
            <div className="flex min-w-0 items-center gap-2">
              <FileText className="h-4 w-4 shrink-0 text-red-500" />
              <div className="min-w-0">
                <div className="truncate font-medium">{att.name}</div>
                <div className="text-xs text-muted-foreground">
                  {formatBytes(att.size)}
                </div>
              </div>
            </div>
            <div className="no-print flex items-center gap-1">
              <Button
                variant="ghost"
                size="icon-sm"
                title="Open PDF in new tab"
                onClick={() => {
                  const url = attachmentToBlobUrl(att);
                  window.open(url, '_blank', 'noopener,noreferrer');
                }}
              >
                <ExternalLink className="h-3.5 w-3.5" />
              </Button>
              <Button
                variant="ghost"
                size="icon-sm"
                title="Download PDF"
                onClick={() => {
                  const url = attachmentToBlobUrl(att);
                  const a = document.createElement('a');
                  a.href = url;
                  a.download = att.name;
                  a.click();
                  setTimeout(() => URL.revokeObjectURL(url), 1000);
                }}
              >
                <Download className="h-3.5 w-3.5" />
              </Button>
              <Button
                variant="ghost"
                size="icon-sm"
                title="Remove attachment"
                onClick={() => void onDeleteAttachment(att.id)}
              >
                <Trash2 className="h-3.5 w-3.5 text-destructive" />
              </Button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
