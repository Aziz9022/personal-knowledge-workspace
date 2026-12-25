import React, { useMemo } from 'react';
import { BookOpen, Cloud, Keyboard, Lock, Settings, Trash2, X } from 'lucide-react';
import type {
  Note,
  SavedSearch,
  Section,
  Subsection,
  WorkspaceSettings,
} from '@/types/workspace';
import { Button } from '@/components/ui/button';
import { SidebarQuickActions } from './sidebar/SidebarQuickActions';
import {
  PinnedNotesList,
  RecentNotesList,
  SavedSearchesList,
} from './sidebar/SidebarNoteLists';
import { SidebarSectionTree } from './sidebar/SidebarSectionTree';

interface SidebarProps {
  sections: Section[];
  subsections: Subsection[];
  notes: Note[];
  savedSearches: SavedSearch[];
  recentNoteIds: string[];
  activeNoteId: string | null;
  deletedCount: number;
  settings: WorkspaceSettings;
  onSelectNote: (noteId: string) => void;
  onOpenSearch: (preset?: {
    query?: string;
    sectionId?: string | null;
    subsectionId?: string | null;
    tag?: string | null;
  }) => void;
  onQuickCapture: () => void;
  onOpenDailyNote: () => void;
  onOpenTemplates: () => void;
  onCreateSection: () => void;
  onRenameSection: (section: Section, newName?: string) => void;
  onCustomizeSection: (section: Section, icon: string, color?: string) => void;
  onReorderSection: (sectionId: string, dir: 'up' | 'down') => void;
  onDeleteSection: (section: Section) => void;
  onExportSection: (sectionId: string) => void;
  onCreateSubsection: (sectionId: string) => void;
  onRenameSubsection: (sub: Subsection, newName?: string) => void;
  onMoveSubsection: (sub: Subsection, targetSectionId: string) => void;
  onReorderSubsection: (subId: string, dir: 'up' | 'down') => void;
  onDeleteSubsection: (sub: Subsection) => void;
  onExportSubsection: (subsectionId: string) => void;
  onCreateNote: (sectionId: string, subsectionId: string | null) => void;
  onMoveNotesBulk: (
    noteIds: string[],
    targetSectionId: string,
    targetSubsectionId: string | null,
  ) => Promise<void>;
  onDeleteSavedSearch: (id: string) => void;
  onOpenRecycleBin: () => void;
  onOpenSettings: (tab?: string, dataView?: 'export' | 'import' | 'drive') => void;
  onLockWorkspace: () => void;
  mobileCloseDrawer?: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  sections,
  subsections,
  notes,
  savedSearches,
  recentNoteIds,
  activeNoteId,
  deletedCount,
  settings,
  onSelectNote,
  onOpenSearch,
  onQuickCapture,
  onOpenDailyNote,
  onOpenTemplates,
  onCreateSection,
  onRenameSection,
  onCustomizeSection,
  onReorderSection,
  onDeleteSection,
  onExportSection,
  onCreateSubsection,
  onRenameSubsection,
  onMoveSubsection,
  onReorderSubsection,
  onDeleteSubsection,
  onExportSubsection,
  onCreateNote,
  onMoveNotesBulk,
  onDeleteSavedSearch,
  onOpenRecycleBin,
  onOpenSettings,
  onLockWorkspace,
  mobileCloseDrawer,
}) => {
  const activeSections = useMemo(
    () => sections.filter((s) => s.deletedAt === null).sort((a, b) => a.order - b.order),
    [sections],
  );
  const activeSubsections = useMemo(
    () => subsections.filter((s) => s.deletedAt === null).sort((a, b) => a.order - b.order),
    [subsections],
  );
  const activeNotes = useMemo(() => notes.filter((n) => n.deletedAt === null), [notes]);

  const noteById = useMemo(
    () => new Map(activeNotes.map((n) => [n.id, n])),
    [activeNotes],
  );
  const pinnedNotes = useMemo(
    () => activeNotes.filter((n) => n.isPinned).slice(0, 10),
    [activeNotes],
  );
  const recentNotes = useMemo(
    () =>
      recentNoteIds
        .map((id) => noteById.get(id))
        .filter((n): n is Note => Boolean(n))
        .slice(0, 6),
    [recentNoteIds, noteById],
  );

  const handleSelectNote = (noteId: string) => {
    onSelectNote(noteId);
    mobileCloseDrawer?.();
  };

  const itemPad = settings.density === 'compact' ? 'py-1' : 'py-1.5';

  return (
    <div className="flex h-full flex-col bg-muted/20 text-sm select-none">
      <div className="flex items-center justify-between border-b px-3 py-2.5">
        <div className="flex items-center gap-2 min-w-0">
          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-primary text-primary-foreground">
            <BookOpen className="h-4 w-4" />
          </div>
          <span className="truncate font-semibold text-sm tracking-tight">
            Knowledge Workspace
          </span>
        </div>
        <div className="flex items-center gap-1">
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            className="h-9 w-9 sm:h-7 sm:w-7"
            onClick={onLockWorkspace}
            title="Lock workspace (Ctrl+L)"
          >
            <Lock className="h-4 w-4" />
          </Button>
          {mobileCloseDrawer && (
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              className="md:hidden h-9 w-9"
              onClick={mobileCloseDrawer}
              aria-label="Close navigation menu"
            >
              <X className="h-4 w-4" />
            </Button>
          )}
        </div>
      </div>

      <SidebarQuickActions
        onOpenSearch={() => onOpenSearch()}
        onQuickCapture={onQuickCapture}
        onOpenDailyNote={onOpenDailyNote}
        onCreateSection={onCreateSection}
        onOpenTemplates={onOpenTemplates}
        mobileCloseDrawer={mobileCloseDrawer}
      />

      <div className="flex-1 overflow-y-auto px-2 py-2.5 space-y-4">
        <PinnedNotesList
          notes={pinnedNotes}
          activeNoteId={activeNoteId}
          itemPad={itemPad}
          onSelectNote={handleSelectNote}
        />
        <RecentNotesList
          notes={recentNotes}
          activeNoteId={activeNoteId}
          itemPad={itemPad}
          onSelectNote={handleSelectNote}
        />
        <SidebarSectionTree
          activeSections={activeSections}
          activeSubsections={activeSubsections}
          activeNotes={activeNotes}
          activeNoteId={activeNoteId}
          itemPad={itemPad}
          onSelectNote={handleSelectNote}
          onCreateSection={onCreateSection}
          onRenameSection={onRenameSection}
          onCustomizeSection={onCustomizeSection}
          onReorderSection={onReorderSection}
          onDeleteSection={onDeleteSection}
          onExportSection={onExportSection}
          onCreateSubsection={onCreateSubsection}
          onRenameSubsection={onRenameSubsection}
          onMoveSubsection={onMoveSubsection}
          onReorderSubsection={onReorderSubsection}
          onDeleteSubsection={onDeleteSubsection}
          onExportSubsection={onExportSubsection}
          onCreateNote={onCreateNote}
          onMoveNotesBulk={onMoveNotesBulk}
        />
        <SavedSearchesList
          savedSearches={savedSearches}
          itemPad={itemPad}
          onOpenSearch={onOpenSearch}
          onDeleteSavedSearch={onDeleteSavedSearch}
          mobileCloseDrawer={mobileCloseDrawer}
        />
      </div>

      <div className="border-t p-2 space-y-0.5 text-xs">
        <button
          type="button"
          onClick={() => {
            onOpenRecycleBin();
            mobileCloseDrawer?.();
          }}
          className="flex w-full items-center justify-between rounded-md px-2.5 py-2 sm:py-1.5 hover:bg-accent/60"
        >
          <span className="flex items-center gap-2">
            <Trash2 className="h-3.5 w-3.5 text-muted-foreground" />
            Recycle Bin
          </span>
          {deletedCount > 0 && (
            <span className="rounded-full bg-muted px-1.5 py-0.5 text-[10px] font-medium">
              {deletedCount}
            </span>
          )}
        </button>
        <button
          type="button"
          onClick={() => {
            onOpenSettings('data', 'drive');
            mobileCloseDrawer?.();
          }}
          className="flex w-full items-center gap-2 rounded-md px-2.5 py-2 sm:py-1.5 hover:bg-accent/60"
        >
          <Cloud className="h-3.5 w-3.5 text-muted-foreground" />
          Google Drive
        </button>
        <button
          type="button"
          onClick={() => {
            onOpenSettings('general');
            mobileCloseDrawer?.();
          }}
          className="flex w-full items-center gap-2 rounded-md px-2.5 py-2 sm:py-1.5 hover:bg-accent/60"
        >
          <Settings className="h-3.5 w-3.5 text-muted-foreground" />
          Settings
        </button>
        <button
          type="button"
          onClick={() => {
            onOpenSettings('shortcuts');
            mobileCloseDrawer?.();
          }}
          className="flex w-full items-center gap-2 rounded-md px-2.5 py-2 sm:py-1.5 hover:bg-accent/60"
        >
          <Keyboard className="h-3.5 w-3.5 text-muted-foreground" />
          Keyboard Shortcuts
        </button>
        <button
          type="button"
          onClick={onLockWorkspace}
          className="flex w-full items-center gap-2 rounded-md px-2.5 py-2 sm:py-1.5 text-destructive hover:bg-destructive/10"
        >
          <Lock className="h-3.5 w-3.5" />
          Lock Workspace
        </button>
      </div>
    </div>
  );
};
