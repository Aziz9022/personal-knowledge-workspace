import React, { useState } from 'react';
import { RotateCcw, Trash2 } from 'lucide-react';
import type { Note, Section, Subsection } from '@/types/workspace';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { formatRelativeDate } from '@/lib/utils';
import { SectionIcon } from './SectionIcon';

interface RecycleBinModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  sections: Section[];
  subsections: Subsection[];
  notes: Note[];
  retentionDays: number;
  onRestoreNote: (noteId: string) => Promise<void>;
  onRestoreSection: (sectionId: string) => Promise<void>;
  onRestoreSubsection: (subId: string) => Promise<void>;
  onPermanentDeleteNote: (noteId: string) => Promise<void>;
  onEmptyRecycleBin: () => Promise<void>;
}

export const RecycleBinModal: React.FC<RecycleBinModalProps> = ({
  open,
  onOpenChange,
  sections,
  subsections,
  notes,
  retentionDays,
  onRestoreNote,
  onRestoreSection,
  onRestoreSubsection,
  onPermanentDeleteNote,
  onEmptyRecycleBin,
}) => {
  const [confirmEmpty, setConfirmEmpty] = useState(false);

  const deletedNotes = notes.filter((n) => n.deletedAt !== null);
  const deletedSections = sections.filter((s) => s.deletedAt !== null);
  const deletedSubsections = subsections.filter((s) => s.deletedAt !== null);
  const totalCount =
    deletedNotes.length + deletedSections.length + deletedSubsections.length;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>Recycle Bin</DialogTitle>
          <DialogDescription>
            Deleted items are retained for {retentionDays} days before automatic
            permanent purge.
          </DialogDescription>
        </DialogHeader>

        <div className="flex items-center justify-between border-b pb-3">
          <span className="text-xs text-muted-foreground">
            {totalCount} {totalCount === 1 ? 'item' : 'items'} in Recycle Bin
          </span>
          {totalCount > 0 && !confirmEmpty && (
            <Button
              type="button"
              variant="destructive"
              size="sm"
              onClick={() => setConfirmEmpty(true)}
            >
              <Trash2 className="h-3.5 w-3.5" />
              Empty Recycle Bin
            </Button>
          )}
          {confirmEmpty && (
            <div className="flex items-center gap-2">
              <span className="text-xs text-destructive font-medium">
                Permanently erase all?
              </span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setConfirmEmpty(false)}
              >
                Cancel
              </Button>
              <Button
                type="button"
                variant="destructive"
                size="sm"
                onClick={async () => {
                  await onEmptyRecycleBin();
                  setConfirmEmpty(false);
                }}
              >
                Confirm Erase
              </Button>
            </div>
          )}
        </div>

        <div className="max-h-[55vh] overflow-y-auto space-y-2">
          {deletedSections.map((s) => (
            <div
              key={s.id}
              className="flex items-center justify-between rounded-md border px-3 py-2 text-xs"
            >
              <div>
                <div className="flex items-center gap-1.5 font-medium">
                  <SectionIcon icon={s.icon} className="h-3.5 w-3.5 shrink-0" />
                  <span>Section: {s.name}</span>
                </div>
                <div className="text-muted-foreground">
                  Deleted {s.deletedAt ? formatRelativeDate(s.deletedAt) : ''}
                </div>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => void onRestoreSection(s.id)}
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Restore
              </Button>
            </div>
          ))}

          {deletedSubsections.map((sub) => (
            <div
              key={sub.id}
              className="flex items-center justify-between rounded-md border px-3 py-2 text-xs"
            >
              <div>
                <div className="font-medium">Subsection: {sub.name}</div>
                <div className="text-muted-foreground">
                  Deleted {sub.deletedAt ? formatRelativeDate(sub.deletedAt) : ''}
                </div>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => void onRestoreSubsection(sub.id)}
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Restore
              </Button>
            </div>
          ))}

          {deletedNotes.map((n) => (
            <div
              key={n.id}
              className="flex items-center justify-between gap-2 rounded-md border px-3 py-2 text-xs"
            >
              <div className="min-w-0">
                <div className="truncate font-medium">{n.title}</div>
                <div className="text-muted-foreground">
                  Deleted {n.deletedAt ? formatRelativeDate(n.deletedAt) : ''}
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => void onRestoreNote(n.id)}
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Restore
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  onClick={() => void onPermanentDeleteNote(n.id)}
                  title="Delete permanently"
                >
                  <Trash2 className="h-3.5 w-3.5 text-destructive" />
                </Button>
              </div>
            </div>
          ))}

          {totalCount === 0 && (
            <div className="py-10 text-center text-xs text-muted-foreground">
              Recycle Bin is empty.
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
};
