import React from 'react';
import { Bookmark, FileText, Pin, Star, Trash2 } from 'lucide-react';
import type { Note, SavedSearch } from '@/types/workspace';

export const PinnedNotesList: React.FC<{
  notes: Note[];
  activeNoteId: string | null;
  itemPad: string;
  onSelectNote: (noteId: string) => void;
}> = ({ notes, activeNoteId, itemPad, onSelectNote }) => {
  if (notes.length === 0) return null;
  return (
    <div>
      <div className="mb-1 px-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
        Pinned
      </div>
      <ul className="space-y-0.5">
        {notes.map((n) => (
          <li key={n.id}>
            <button
              type="button"
              onClick={() => onSelectNote(n.id)}
              className={`flex w-full items-center gap-2 rounded-md px-2 ${itemPad} text-left text-xs ${
                activeNoteId === n.id
                  ? 'bg-accent text-accent-foreground font-medium'
                  : 'text-foreground/85 hover:bg-accent/50'
              }`}
            >
              <Pin className="h-3 w-3 shrink-0 text-amber-500" />
              <span className="truncate flex-1">{n.title}</span>
              {n.isFavorite && (
                <Star className="h-3 w-3 shrink-0 fill-amber-400 text-amber-400" />
              )}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
};

export const RecentNotesList: React.FC<{
  notes: Note[];
  activeNoteId: string | null;
  itemPad: string;
  onSelectNote: (noteId: string) => void;
}> = ({ notes, activeNoteId, itemPad, onSelectNote }) => {
  if (notes.length === 0) return null;
  return (
    <div>
      <div className="mb-1 px-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
        Recently Viewed
      </div>
      <ul className="space-y-0.5">
        {notes.map((n) => (
          <li key={n.id}>
            <button
              type="button"
              onClick={() => onSelectNote(n.id)}
              className={`flex w-full items-center gap-2 rounded-md px-2 ${itemPad} text-left text-xs ${
                activeNoteId === n.id
                  ? 'bg-accent text-accent-foreground font-medium'
                  : 'text-foreground/80 hover:bg-accent/50'
              }`}
            >
              <FileText className="h-3 w-3 shrink-0 text-muted-foreground" />
              <span className="truncate">{n.title}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
};

export const SavedSearchesList: React.FC<{
  savedSearches: SavedSearch[];
  itemPad: string;
  onOpenSearch: (preset: {
    query?: string;
    sectionId?: string | null;
    subsectionId?: string | null;
    tag?: string | null;
  }) => void;
  onDeleteSavedSearch: (id: string) => void;
  mobileCloseDrawer?: () => void;
}> = ({
  savedSearches,
  itemPad,
  onOpenSearch,
  onDeleteSavedSearch,
  mobileCloseDrawer,
}) => {
  if (savedSearches.length === 0) return null;
  return (
    <div>
      <div className="mb-1 px-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
        Saved Searches
      </div>
      <ul className="space-y-0.5">
        {savedSearches.map((ss) => (
          <li key={ss.id} className="group flex items-center gap-1">
            <button
              type="button"
              onClick={() => {
                onOpenSearch({
                  query: ss.query,
                  sectionId: ss.sectionId,
                  subsectionId: ss.subsectionId,
                  tag: ss.tag,
                });
                mobileCloseDrawer?.();
              }}
              className={`flex flex-1 items-center gap-2 rounded-md px-2 ${itemPad} text-left text-xs hover:bg-accent/50 truncate`}
            >
              <Bookmark className="h-3 w-3 shrink-0 text-blue-500" />
              <span className="truncate">{ss.name}</span>
            </button>
            <button
              type="button"
              onClick={() => onDeleteSavedSearch(ss.id)}
              className="rounded p-1 text-muted-foreground opacity-0 group-hover:opacity-100 hover:text-destructive"
              title="Remove saved search"
            >
              <Trash2 className="h-3 w-3" />
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
};
