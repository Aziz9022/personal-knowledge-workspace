import React, { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Bookmark,
  BookOpen,
  Calendar,
  ChevronDown,
  ChevronRight,
  Cloud,
  Download,
  FilePlus,
  FileText,
  FolderPlus,
  Keyboard,
  Lock,
  MoreHorizontal,
  Palette,
  Pin,
  Plus,
  Search,
  Settings,
  Star,
  Trash2,
  Zap,
} from 'lucide-react';
import type { Note, SavedSearch, Section, Subsection, WorkspaceSettings } from '@/types/workspace';
import { Button } from '@/components/ui/button';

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
  onRenameSection: (section: Section) => void;
  onCustomizeSection: (section: Section, icon: string, color?: string) => void;
  onReorderSection: (sectionId: string, dir: 'up' | 'down') => void;
  onDeleteSection: (section: Section) => void;
  onExportSection: (sectionId: string) => void;
  onCreateSubsection: (sectionId: string) => void;
  onRenameSubsection: (sub: Subsection) => void;
  onMoveSubsection: (sub: Subsection, targetSectionId: string) => void;
  onReorderSubsection: (subId: string, dir: 'up' | 'down') => void;
  onDeleteSubsection: (sub: Subsection) => void;
  onExportSubsection: (subsectionId: string) => void;
  onCreateNote: (sectionId: string, subsectionId: string | null) => void;
  onDeleteSavedSearch: (id: string) => void;
  onOpenRecycleBin: () => void;
  onOpenSettings: (tab?: string, dataView?: 'export' | 'import' | 'drive') => void;
  onLockWorkspace: () => void;
  mobileCloseDrawer?: () => void;
}

const ICON_CHOICES = ['📘', '📚', '🧮', '💻', '🇩🇪', '🧪', '📝', '📥', '🔬', '🗂️'];
const COLOR_CHOICES = ['', '#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6'];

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
  onDeleteSavedSearch,
  onOpenRecycleBin,
  onOpenSettings,
  onLockWorkspace,
  mobileCloseDrawer,
}) => {
  const [expandedSections, setExpandedSections] = useState<Set<string>>(
    () => new Set(sections.map((s) => s.id)),
  );
  const [expandedSubs, setExpandedSubs] = useState<Set<string>>(
    () => new Set(subsections.map((s) => s.id)),
  );
  const [menuSectionId, setMenuSectionId] = useState<string | null>(null);
  const [menuSubId, setMenuSubId] = useState<string | null>(null);
  const [customizingSection, setCustomizingSection] = useState<Section | null>(null);

  const activeSections = useMemo(
    () => sections.filter((s) => s.deletedAt === null).sort((a, b) => a.order - b.order),
    [sections],
  );
  const activeSubsections = useMemo(
    () => subsections.filter((s) => s.deletedAt === null).sort((a, b) => a.order - b.order),
    [subsections],
  );
  const activeNotes = useMemo(
    () => notes.filter((n) => n.deletedAt === null),
    [notes],
  );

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

  const toggleSec = (id: string) => {
    setExpandedSections((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSub = (id: string) => {
    setExpandedSubs((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleSelectNote = (noteId: string) => {
    onSelectNote(noteId);
    mobileCloseDrawer?.();
  };

  const itemPad = settings.density === 'compact' ? 'py-1' : 'py-1.5';

  return (
    <div className="flex h-full flex-col bg-muted/20 text-sm select-none">
      {/* Header */}
      <div className="flex items-center justify-between border-b px-3 py-2.5">
        <div className="flex items-center gap-2 min-w-0">
          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-primary text-primary-foreground">
            <BookOpen className="h-4 w-4" />
          </div>
          <span className="truncate font-semibold text-sm tracking-tight">
            Knowledge Workspace
          </span>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          onClick={onLockWorkspace}
          title="Lock workspace (Ctrl+L)"
        >
          <Lock className="h-4 w-4" />
        </Button>
      </div>

      {/* Primary Quick Actions */}
      <div className="space-y-1.5 border-b p-2.5">
        <button
          type="button"
          onClick={() => {
            onOpenSearch();
            mobileCloseDrawer?.();
          }}
          className="flex w-full items-center justify-between rounded-md border bg-background px-2.5 py-1.5 text-xs text-muted-foreground hover:bg-accent/50 hover:text-foreground"
        >
          <span className="flex items-center gap-2">
            <Search className="h-3.5 w-3.5" />
            Search workspace…
          </span>
          <kbd className="rounded border bg-muted px-1.5 py-0.5 text-[10px]">
            Ctrl+K
          </kbd>
        </button>

        <div className="grid grid-cols-2 gap-1.5">
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-7 justify-start text-xs"
            onClick={() => {
              onQuickCapture();
              mobileCloseDrawer?.();
            }}
          >
            <Zap className="h-3.5 w-3.5 text-amber-500" />
            Quick Note
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-7 justify-start text-xs"
            onClick={() => {
              onOpenDailyNote();
              mobileCloseDrawer?.();
            }}
          >
            <Calendar className="h-3.5 w-3.5 text-blue-500" />
            Daily Note
          </Button>
        </div>

        <div className="grid grid-cols-2 gap-1.5">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-7 justify-start text-xs"
            onClick={onCreateSection}
          >
            <FolderPlus className="h-3.5 w-3.5" />
            New Section
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-7 justify-start text-xs"
            onClick={() => {
              onOpenTemplates();
              mobileCloseDrawer?.();
            }}
          >
            <FilePlus className="h-3.5 w-3.5" />
            Templates
          </Button>
        </div>
      </div>

      {/* Scrollable Navigation Tree */}
      <div className="flex-1 overflow-y-auto px-2 py-2.5 space-y-4">
        {/* Pinned Notes */}
        {pinnedNotes.length > 0 && (
          <div>
            <div className="mb-1 px-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              Pinned
            </div>
            <ul className="space-y-0.5">
              {pinnedNotes.map((n) => (
                <li key={n.id}>
                  <button
                    type="button"
                    onClick={() => handleSelectNote(n.id)}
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
        )}

        {/* Recently Viewed */}
        {recentNotes.length > 0 && (
          <div>
            <div className="mb-1 px-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              Recently Viewed
            </div>
            <ul className="space-y-0.5">
              {recentNotes.map((n) => (
                <li key={n.id}>
                  <button
                    type="button"
                    onClick={() => handleSelectNote(n.id)}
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
        )}

        {/* Sections Tree */}
        <div>
          <div className="mb-1 flex items-center justify-between px-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              Sections
            </span>
            <button
              type="button"
              onClick={onCreateSection}
              className="rounded p-0.5 text-muted-foreground hover:bg-accent hover:text-foreground"
              title="New Section"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="space-y-1">
            {activeSections.map((sec, secIdx) => {
              const isExp = expandedSections.has(sec.id);
              const secSubs = activeSubsections.filter((s) => s.sectionId === sec.id);
              const directNotes = activeNotes
                .filter((n) => n.sectionId === sec.id && !n.subsectionId)
                .sort((a, b) => b.updatedAt - a.updatedAt);

              return (
                <div key={sec.id} className="relative">
                  <div
                    className={`group flex items-center gap-1 rounded-md px-1.5 ${itemPad} hover:bg-accent/50`}
                  >
                    <button
                      type="button"
                      onClick={() => toggleSec(sec.id)}
                      className="p-0.5 text-muted-foreground"
                    >
                      {isExp ? (
                        <ChevronDown className="h-3.5 w-3.5" />
                      ) : (
                        <ChevronRight className="h-3.5 w-3.5" />
                      )}
                    </button>
                    <span
                      className="text-sm leading-none"
                      style={sec.color ? { color: sec.color } : undefined}
                    >
                      {sec.icon}
                    </span>
                    <button
                      type="button"
                      onClick={() => toggleSec(sec.id)}
                      className="flex-1 truncate text-left text-xs font-semibold text-foreground"
                    >
                      {sec.name}
                    </button>
                    <div className="flex items-center gap-0.5 opacity-100 sm:opacity-0 sm:group-hover:opacity-100">
                      <button
                        type="button"
                        onClick={() => onCreateNote(sec.id, null)}
                        title="New note in section"
                        className="rounded p-1 text-muted-foreground hover:bg-accent hover:text-foreground"
                      >
                        <Plus className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setMenuSectionId(menuSectionId === sec.id ? null : sec.id)
                        }
                        title="Section actions"
                        className="rounded p-1 text-muted-foreground hover:bg-accent hover:text-foreground"
                      >
                        <MoreHorizontal className="h-3 w-3" />
                      </button>
                    </div>
                  </div>

                  {/* Section Context Menu */}
                  {menuSectionId === sec.id && (
                    <div className="z-20 mx-2 my-1 rounded-md border bg-popover p-1 text-xs shadow-md space-y-0.5">
                      <MenuBtn
                        onClick={() => {
                          setMenuSectionId(null);
                          onCreateSubsection(sec.id);
                        }}
                      >
                        <FolderPlus className="h-3.5 w-3.5" /> New Subsection
                      </MenuBtn>
                      <MenuBtn
                        onClick={() => {
                          setMenuSectionId(null);
                          onRenameSection(sec);
                        }}
                      >
                        Rename Section
                      </MenuBtn>
                      <MenuBtn
                        onClick={() => {
                          setMenuSectionId(null);
                          setCustomizingSection(sec);
                        }}
                      >
                        <Palette className="h-3.5 w-3.5" /> Icon & Colour
                      </MenuBtn>
                      {secIdx > 0 && (
                        <MenuBtn
                          onClick={() => {
                            setMenuSectionId(null);
                            onReorderSection(sec.id, 'up');
                          }}
                        >
                          <ArrowUp className="h-3.5 w-3.5" /> Move Up
                        </MenuBtn>
                      )}
                      {secIdx < activeSections.length - 1 && (
                        <MenuBtn
                          onClick={() => {
                            setMenuSectionId(null);
                            onReorderSection(sec.id, 'down');
                          }}
                        >
                          <ArrowDown className="h-3.5 w-3.5" /> Move Down
                        </MenuBtn>
                      )}
                      <MenuBtn
                        onClick={() => {
                          setMenuSectionId(null);
                          onExportSection(sec.id);
                        }}
                      >
                        <Download className="h-3.5 w-3.5" /> Export Section
                      </MenuBtn>
                      <MenuBtn
                        destructive
                        onClick={() => {
                          setMenuSectionId(null);
                          onDeleteSection(sec);
                        }}
                      >
                        <Trash2 className="h-3.5 w-3.5" /> Delete Section
                      </MenuBtn>
                    </div>
                  )}

                  {customizingSection?.id === sec.id && (
                    <div className="mx-2 my-1 rounded-md border bg-popover p-2 text-xs shadow-md space-y-2">
                      <div className="flex flex-wrap gap-1">
                        {ICON_CHOICES.map((ic) => (
                          <button
                            key={ic}
                            type="button"
                            onClick={() => {
                              onCustomizeSection(sec, ic, sec.color);
                              setCustomizingSection(null);
                            }}
                            className="rounded p-1 hover:bg-accent"
                          >
                            {ic}
                          </button>
                        ))}
                      </div>
                      <div className="flex items-center gap-1.5">
                        {COLOR_CHOICES.map((col) => (
                          <button
                            key={col || 'none'}
                            type="button"
                            onClick={() => {
                              onCustomizeSection(sec, sec.icon, col || undefined);
                              setCustomizingSection(null);
                            }}
                            className="h-4 w-4 rounded-full border"
                            style={{ backgroundColor: col || 'transparent' }}
                            title={col || 'Default color'}
                          />
                        ))}
                      </div>
                    </div>
                  )}

                  {isExp && (
                    <div className="ml-3.5 border-l pl-2 space-y-0.5">
                      {secSubs.map((sub, subIdx) => {
                        const isSubExp = expandedSubs.has(sub.id);
                        const subNotes = activeNotes
                          .filter((n) => n.subsectionId === sub.id)
                          .sort((a, b) => b.updatedAt - a.updatedAt);

                        return (
                          <div key={sub.id}>
                            <div
                              className={`group flex items-center gap-1 rounded-md px-1.5 ${itemPad} hover:bg-accent/50`}
                            >
                              <button
                                type="button"
                                onClick={() => toggleSub(sub.id)}
                                className="p-0.5 text-muted-foreground"
                              >
                                {isSubExp ? (
                                  <ChevronDown className="h-3 w-3" />
                                ) : (
                                  <ChevronRight className="h-3 w-3" />
                                )}
                              </button>
                              <button
                                type="button"
                                onClick={() => toggleSub(sub.id)}
                                className="flex-1 truncate text-left text-xs font-medium text-foreground/90"
                              >
                                {sub.icon ? `${sub.icon} ` : ''}
                                {sub.name}
                              </button>
                              <div className="flex items-center gap-0.5 opacity-100 sm:opacity-0 sm:group-hover:opacity-100">
                                <button
                                  type="button"
                                  onClick={() => onCreateNote(sec.id, sub.id)}
                                  title="New note in subsection"
                                  className="rounded p-0.5 text-muted-foreground hover:bg-accent hover:text-foreground"
                                >
                                  <Plus className="h-3 w-3" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setMenuSubId(menuSubId === sub.id ? null : sub.id)
                                  }
                                  title="Subsection actions"
                                  className="rounded p-0.5 text-muted-foreground hover:bg-accent hover:text-foreground"
                                >
                                  <MoreHorizontal className="h-3 w-3" />
                                </button>
                              </div>
                            </div>

                            {menuSubId === sub.id && (
                              <div className="z-20 mx-2 my-1 rounded-md border bg-popover p-1 text-xs shadow-md space-y-0.5">
                                <MenuBtn
                                  onClick={() => {
                                    setMenuSubId(null);
                                    onRenameSubsection(sub);
                                  }}
                                >
                                  Rename Subsection
                                </MenuBtn>
                                {activeSections.length > 1 && (
                                  <div className="px-2 py-1">
                                    <label className="text-[10px] text-muted-foreground block mb-0.5">
                                      Move to section:
                                    </label>
                                    <select
                                      value={sub.sectionId}
                                      onChange={(e) => {
                                        setMenuSubId(null);
                                        if (e.target.value !== sub.sectionId) {
                                          onMoveSubsection(sub, e.target.value);
                                        }
                                      }}
                                      className="w-full rounded border bg-background px-1 py-0.5 text-xs"
                                    >
                                      {activeSections.map((targetSec) => (
                                        <option key={targetSec.id} value={targetSec.id}>
                                          {targetSec.name}
                                        </option>
                                      ))}
                                    </select>
                                  </div>
                                )}
                                {subIdx > 0 && (
                                  <MenuBtn
                                    onClick={() => {
                                      setMenuSubId(null);
                                      onReorderSubsection(sub.id, 'up');
                                    }}
                                  >
                                    <ArrowUp className="h-3 w-3" /> Move Up
                                  </MenuBtn>
                                )}
                                {subIdx < secSubs.length - 1 && (
                                  <MenuBtn
                                    onClick={() => {
                                      setMenuSubId(null);
                                      onReorderSubsection(sub.id, 'down');
                                    }}
                                  >
                                    <ArrowDown className="h-3 w-3" /> Move Down
                                  </MenuBtn>
                                )}
                                <MenuBtn
                                  onClick={() => {
                                    setMenuSubId(null);
                                    onExportSubsection(sub.id);
                                  }}
                                >
                                  <Download className="h-3 w-3" /> Export Subsection
                                </MenuBtn>
                                <MenuBtn
                                  destructive
                                  onClick={() => {
                                    setMenuSubId(null);
                                    onDeleteSubsection(sub);
                                  }}
                                >
                                  <Trash2 className="h-3 w-3" /> Delete Subsection
                                </MenuBtn>
                              </div>
                            )}

                            {isSubExp && (
                              <div className="ml-3 border-l pl-2 space-y-0.5">
                                {subNotes.map((n) => (
                                  <button
                                    key={n.id}
                                    type="button"
                                    onClick={() => handleSelectNote(n.id)}
                                    className={`flex w-full items-center gap-1.5 rounded-md px-2 ${itemPad} text-left text-xs ${
                                      activeNoteId === n.id
                                        ? 'bg-accent text-accent-foreground font-medium'
                                        : 'text-foreground/80 hover:bg-accent/50'
                                    }`}
                                  >
                                    <FileText className="h-3 w-3 shrink-0 text-muted-foreground" />
                                    <span className="truncate flex-1">{n.title}</span>
                                    {n.isFavorite && (
                                      <Star className="h-2.5 w-2.5 shrink-0 fill-amber-400 text-amber-400" />
                                    )}
                                  </button>
                                ))}
                              </div>
                            )}
                          </div>
                        );
                      })}

                      {directNotes.map((n) => (
                        <button
                          key={n.id}
                          type="button"
                          onClick={() => handleSelectNote(n.id)}
                          className={`flex w-full items-center gap-1.5 rounded-md px-2 ${itemPad} text-left text-xs ${
                            activeNoteId === n.id
                              ? 'bg-accent text-accent-foreground font-medium'
                              : 'text-foreground/80 hover:bg-accent/50'
                          }`}
                        >
                          <FileText className="h-3 w-3 shrink-0 text-muted-foreground" />
                          <span className="truncate flex-1">{n.title}</span>
                          {n.isFavorite && (
                            <Star className="h-2.5 w-2.5 shrink-0 fill-amber-400 text-amber-400" />
                          )}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Saved Searches */}
        {savedSearches.length > 0 && (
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
        )}
      </div>

      {/* Footer Controls */}
      <div className="border-t p-2 space-y-0.5 text-xs">
        <button
          type="button"
          onClick={() => {
            onOpenRecycleBin();
            mobileCloseDrawer?.();
          }}
          className="flex w-full items-center justify-between rounded-md px-2.5 py-1.5 hover:bg-accent/60"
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
          className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 hover:bg-accent/60"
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
          className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 hover:bg-accent/60"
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
          className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 hover:bg-accent/60"
        >
          <Keyboard className="h-3.5 w-3.5 text-muted-foreground" />
          Keyboard Shortcuts
        </button>
        <button
          type="button"
          onClick={onLockWorkspace}
          className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-destructive hover:bg-destructive/10"
        >
          <Lock className="h-3.5 w-3.5" />
          Lock Workspace
        </button>
      </div>
    </div>
  );
};

function MenuBtn({
  children,
  onClick,
  destructive,
}: {
  children: React.ReactNode;
  onClick: () => void;
  destructive?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex w-full items-center gap-2 rounded px-2 py-1 text-left ${
        destructive
          ? 'text-destructive hover:bg-destructive/10'
          : 'hover:bg-accent'
      }`}
    >
      {children}
    </button>
  );
}
