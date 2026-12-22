import React from 'react';
import { FileText, X } from 'lucide-react';
import type { Note } from '@/types/workspace';

interface OpenTabsBarProps {
  openTabIds: string[];
  activeNoteId: string | null;
  notes: Note[];
  onSelectNote: (noteId: string) => void;
  onCloseTab: (noteId: string) => void;
}

export const OpenTabsBar: React.FC<OpenTabsBarProps> = ({
  openTabIds,
  activeNoteId,
  notes,
  onSelectNote,
  onCloseTab,
}) => {
  if (openTabIds.length === 0) return null;

  return (
    <div className="no-print flex items-center gap-1 overflow-x-auto scrollbar-none border-b bg-muted/20 px-2 py-1">
      {openTabIds.map((tabId) => {
        const tabNote = notes.find((n) => n.id === tabId && n.deletedAt === null);
        if (!tabNote) return null;
        const isCurrent = tabId === activeNoteId;
        return (
          <div
            key={tabId}
            className={`group flex items-center gap-1.5 rounded px-2.5 py-1.5 sm:py-1 text-xs shrink-0 cursor-pointer border ${
              isCurrent
                ? 'bg-background border-border font-medium text-foreground shadow-sm'
                : 'border-transparent text-muted-foreground hover:bg-accent/50'
            }`}
            onClick={() => onSelectNote(tabId)}
          >
            <FileText className="h-3 w-3 shrink-0" />
            <span className="max-w-[120px] sm:max-w-[140px] truncate">
              {tabNote.title}
            </span>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onCloseTab(tabId);
              }}
              className="inline-flex h-5 w-5 items-center justify-center rounded opacity-60 hover:bg-accent hover:opacity-100"
              aria-label={`Close ${tabNote.title}`}
            >
              <X className="h-3 w-3" />
            </button>
          </div>
        );
      })}
    </div>
  );
};
