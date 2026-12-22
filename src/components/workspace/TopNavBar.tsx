import React, { useState } from 'react';
import {
  Copy,
  Download,
  FolderInput,
  Menu,
  MoreVertical,
  PanelLeft,
  PanelRight,
  Pin,
  Printer,
  Star,
  Trash2,
} from 'lucide-react';
import type { Note, SaveStatus, Section, Subsection } from '@/types/workspace';
import { SectionIcon } from '@/components/SectionIcon';
import { Button } from '@/components/ui/button';

interface TopNavBarProps {
  activeNote: Note | null;
  activeSection: Section | null;
  activeSubsection: Subsection | null;
  sections: Section[];
  subsections: Subsection[];
  saveStatus: SaveStatus;
  rightPanelOpen: boolean;
  showMoveMenu: boolean;
  onOpenMobileDrawer: () => void;
  onToggleSidebar: () => void;
  onToggleRightPanel: () => void;
  onToggleMoveMenu: () => void;
  onRetrySave: (note: Note) => void;
  onTogglePin: () => void;
  onToggleFavorite: () => void;
  onMoveNote: (sectionId: string, subsectionId: string | null) => void;
  onDuplicateNote: () => void;
  onExportMarkdown: (note: Note) => void;
  onPrintNote: () => void;
  onDeleteNote: () => void;
}

export const TopNavBar: React.FC<TopNavBarProps> = ({
  activeNote,
  activeSection,
  activeSubsection,
  sections,
  subsections,
  saveStatus,
  rightPanelOpen,
  showMoveMenu,
  onOpenMobileDrawer,
  onToggleSidebar,
  onToggleRightPanel,
  onToggleMoveMenu,
  onRetrySave,
  onTogglePin,
  onToggleFavorite,
  onMoveNote,
  onDuplicateNote,
  onExportMarkdown,
  onPrintNote,
  onDeleteNote,
}) => {
  const [showMobileMore, setShowMobileMore] = useState(false);

  return (
    <header className="no-print flex h-12 shrink-0 items-center justify-between gap-1.5 sm:gap-2 border-b px-2 sm:px-3">
      <div className="flex flex-1 items-center gap-1.5 sm:gap-2 min-w-0">
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          className="md:hidden h-9 w-9 shrink-0"
          onClick={onOpenMobileDrawer}
          aria-label="Open menu"
        >
          <Menu className="h-4 w-4" />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          className="hidden md:inline-flex shrink-0"
          onClick={onToggleSidebar}
          title="Toggle sidebar (Ctrl+/)"
        >
          <PanelLeft className="h-4 w-4" />
        </Button>

        {activeNote ? (
          <div className="flex items-center gap-1.5 text-xs text-muted-foreground min-w-0 flex-1 truncate">
            <span className="hidden sm:inline-flex items-center gap-1 truncate">
              <SectionIcon
                icon={activeSection?.icon}
                className="h-3.5 w-3.5 shrink-0"
                style={activeSection?.color ? { color: activeSection.color } : undefined}
              />
              <span>{activeSection?.name ?? 'Section'}</span>
            </span>
            {activeSubsection && (
              <>
                <span className="hidden sm:inline">→</span>
                <span className="truncate hidden sm:inline">{activeSubsection.name}</span>
              </>
            )}
            <span className="hidden sm:inline">→</span>
            <span className="truncate font-medium text-foreground">
              {activeNote.title}
            </span>
          </div>
        ) : (
          <span className="text-xs text-muted-foreground truncate">No note selected</span>
        )}
      </div>

      <div className="flex items-center gap-0.5 sm:gap-1.5 shrink-0">
        {activeNote && (
          <>
            <span
              className={`text-[11px] px-1.5 sm:px-2 py-0.5 rounded ${
                saveStatus === 'failed'
                  ? 'bg-destructive/15 text-destructive'
                  : saveStatus === 'saving'
                    ? 'text-amber-600 dark:text-amber-400'
                    : 'text-muted-foreground hidden sm:inline'
              }`}
            >
              {saveStatus === 'saving'
                ? 'Saving…'
                : saveStatus === 'failed'
                  ? 'Save failed'
                  : saveStatus === 'saved'
                    ? 'Saved'
                    : ''}
            </span>
            {saveStatus === 'failed' && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-7 text-xs"
                onClick={() => onRetrySave(activeNote)}
              >
                Retry
              </Button>
            )}

            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              className="h-9 w-9 sm:h-7 sm:w-7"
              title={activeNote.isPinned ? 'Unpin note' : 'Pin note'}
              onClick={onTogglePin}
            >
              <Pin
                className={`h-4 w-4 ${
                  activeNote.isPinned ? 'text-amber-500 fill-amber-500' : ''
                }`}
              />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              className="h-9 w-9 sm:h-7 sm:w-7"
              title={activeNote.isFavorite ? 'Remove favorite' : 'Favorite note'}
              onClick={onToggleFavorite}
            >
              <Star
                className={`h-4 w-4 ${
                  activeNote.isFavorite ? 'text-amber-400 fill-amber-400' : ''
                }`}
              />
            </Button>

            <div className="relative">
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                className="h-9 w-9 sm:h-7 sm:w-7"
                title="Move note"
                onClick={() => {
                  setShowMobileMore(false);
                  onToggleMoveMenu();
                }}
              >
                <FolderInput className="h-4 w-4" />
              </Button>
              {showMoveMenu && (
                <div className="absolute right-0 top-full z-30 mt-1 w-56 max-w-[calc(100vw-1rem)] rounded-md border bg-popover p-2 text-xs shadow-lg space-y-1">
                  <div className="font-semibold px-1 pb-1 border-b">
                    Move to Section / Subsection
                  </div>
                  <div className="max-h-56 overflow-y-auto space-y-1">
                    {sections
                      .filter((s) => s.deletedAt === null)
                      .map((sec) => (
                        <div key={sec.id}>
                          <button
                            type="button"
                            onClick={() => onMoveNote(sec.id, null)}
                            className="flex w-full items-center gap-1.5 rounded px-2 py-2 sm:py-1 text-left font-medium hover:bg-accent"
                          >
                            <SectionIcon
                              icon={sec.icon}
                              className="h-3.5 w-3.5 shrink-0"
                              style={sec.color ? { color: sec.color } : undefined}
                            />
                            <span className="truncate">{sec.name}</span>
                          </button>
                          {subsections
                            .filter((sub) => sub.deletedAt === null && sub.sectionId === sec.id)
                            .map((sub) => (
                              <button
                                key={sub.id}
                                type="button"
                                onClick={() => onMoveNote(sec.id, sub.id)}
                                className="w-full rounded pl-5 pr-2 py-2 sm:py-1 text-left text-muted-foreground hover:bg-accent hover:text-foreground"
                              >
                                ↳ {sub.name}
                              </button>
                            ))}
                        </div>
                      ))}
                  </div>
                </div>
              )}
            </div>

            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              className="hidden sm:inline-flex"
              title="Duplicate note"
              onClick={onDuplicateNote}
            >
              <Copy className="h-4 w-4" />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              className="hidden sm:inline-flex"
              title="Export Markdown (.md)"
              onClick={() => onExportMarkdown(activeNote)}
            >
              <Download className="h-4 w-4" />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              className="hidden sm:inline-flex"
              title="Print / Export PDF"
              onClick={onPrintNote}
            >
              <Printer className="h-4 w-4" />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              className="hidden sm:inline-flex"
              title="Delete note to Recycle Bin"
              onClick={onDeleteNote}
            >
              <Trash2 className="h-4 w-4 text-destructive" />
            </Button>

            {/* Mobile Overflow Actions Menu */}
            <div className="relative sm:hidden">
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                className="h-9 w-9"
                title="More note actions"
                aria-label="More note actions"
                onClick={() => setShowMobileMore((v) => !v)}
              >
                <MoreVertical className="h-4 w-4" />
              </Button>
              {showMobileMore && (
                <div className="absolute right-0 top-full z-30 mt-1 w-48 rounded-md border bg-popover p-1.5 text-xs shadow-lg space-y-0.5">
                  <button
                    type="button"
                    onClick={() => {
                      setShowMobileMore(false);
                      onDuplicateNote();
                    }}
                    className="flex w-full items-center gap-2 rounded px-2.5 py-2 text-left hover:bg-accent"
                  >
                    <Copy className="h-3.5 w-3.5" /> Duplicate Note
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowMobileMore(false);
                      onExportMarkdown(activeNote);
                    }}
                    className="flex w-full items-center gap-2 rounded px-2.5 py-2 text-left hover:bg-accent"
                  >
                    <Download className="h-3.5 w-3.5" /> Export Markdown
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowMobileMore(false);
                      onPrintNote();
                    }}
                    className="flex w-full items-center gap-2 rounded px-2.5 py-2 text-left hover:bg-accent"
                  >
                    <Printer className="h-3.5 w-3.5" /> Print / Save PDF
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowMobileMore(false);
                      onDeleteNote();
                    }}
                    className="flex w-full items-center gap-2 rounded px-2.5 py-2 text-left text-destructive hover:bg-destructive/10"
                  >
                    <Trash2 className="h-3.5 w-3.5" /> Delete Note
                  </button>
                </div>
              )}
            </div>
          </>
        )}

        <Button
          type="button"
          variant={rightPanelOpen ? 'secondary' : 'ghost'}
          size="icon-sm"
          className="h-9 w-9 sm:h-7 sm:w-7"
          title="Toggle Outline, Links & History"
          onClick={onToggleRightPanel}
        >
          <PanelRight className="h-4 w-4" />
        </Button>
      </div>
    </header>
  );
};
