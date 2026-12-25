import React from 'react';
import { FileText, Plus, X } from 'lucide-react';
import type { Note } from '@/types/workspace';

interface OpenTabsBarProps {
  openTabIds: string[];
  activeNoteId: string | null;
  notes: Note[];
  onSelectNote: (noteId: string) => void;
  onCloseTab: (noteId: string) => void;
  onCreateNoteInCurrentLocation: () => void;
  currentLocationLabel?: string;
}

export const OpenTabsBar: React.FC<OpenTabsBarProps> = ({
  openTabIds,
  activeNoteId,
  notes,
  onSelectNote,
  onCloseTab,
  onCreateNoteInCurrentLocation,
  currentLocationLabel,
}) => {
  const visibleTabs = openTabIds.filter((tabId) =>
    notes.some((n) => n.id === tabId && n.deletedAt === null),
  );
  if (visibleTabs.length === 0 && !activeNoteId) return null;

  return (
    <div className="no-print flex items-center gap-1 overflow-x-auto scrollbar-none border-b bg-muted/20 px-2 py-1">
      {visibleTabs.map((tabId) => {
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
      <button
        type="button"
        onClick={onCreateNoteInCurrentLocation}
        title={
          currentLocationLabel
            ? `New note in ${currentLocationLabel}`
            : 'New note in current section'
        }
        aria-label={
          currentLocationLabel
            ? `New note in ${currentLocationLabel}`
            : 'New note in current section'
        }
        className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded border border-dashed border-border/80 text-muted-foreground hover:bg-accent hover:text-foreground"
      >
        <Plus className="h-3.5 w-3.5" />
      </button>
    </div>
  );
};
