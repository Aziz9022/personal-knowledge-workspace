import React, { useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  CheckSquare,
  ChevronDown,
  ChevronRight,
  Download,
  FileText,
  FolderInput,
  FolderPlus,
  MoreHorizontal,
  Palette,
  Pencil,
  Plus,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import type { Note, Section, Subsection } from '@/types/workspace';
import { SECTION_ICON_CHOICES, SectionIcon } from '@/components/SectionIcon';
import { LuVolume2 } from 'react-icons/lu';
import { buildSectionSpeechItems, getConfiguredTtsLanguages } from '@/lib/tts';
import { useWorkspaceStore } from '@/store/useWorkspaceStore';
import { useTtsStore } from '@/store/useTtsStore';

const COLOR_CHOICES = ['', '#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6'];

interface SidebarSectionTreeProps {
  activeSections: Section[];
  activeSubsections: Subsection[];
  activeNotes: Note[];
  activeNoteId: string | null;
  itemPad: string;
  onSelectNote: (noteId: string) => void;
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
}

export const SidebarSectionTree: React.FC<SidebarSectionTreeProps> = ({
  activeSections,
  activeSubsections,
  activeNotes,
  activeNoteId,
  itemPad,
  onSelectNote,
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
}) => {
  const [expandedSections, setExpandedSections] = useState<Set<string>>(
    () => new Set(activeSections.map((s) => s.id)),
  );
  const [expandedSubs, setExpandedSubs] = useState<Set<string>>(
    () => new Set(activeSubsections.map((s) => s.id)),
  );
  const [menuSectionId, setMenuSectionId] = useState<string | null>(null);
  const [menuSubId, setMenuSubId] = useState<string | null>(null);
  const [customizingSection, setCustomizingSection] = useState<Section | null>(null);

  const [editingTarget, setEditingTarget] = useState<{
    kind: 'section' | 'subsection';
    id: string;
  } | null>(null);
  const [editingName, setEditingName] = useState('');

  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedNoteIds, setSelectedNoteIds] = useState<Set<string>>(new Set());
  const [bulkTargetSectionId, setBulkTargetSectionId] = useState<string>(
    activeSections[0]?.id ?? '',
  );
  const [bulkTargetSubsectionId, setBulkTargetSubsectionId] = useState<string>('');
  const [movingBulk, setMovingBulk] = useState(false);

  useEffect(() => {
    if (
      activeSections.length > 0 &&
      !activeSections.some((s) => s.id === bulkTargetSectionId)
    ) {
      setBulkTargetSectionId(activeSections[0].id);
      setBulkTargetSubsectionId('');
    }
  }, [activeSections, bulkTargetSectionId]);

  const startInlineRename = (
    kind: 'section' | 'subsection',
    id: string,
    currentName: string,
  ) => {
    setMenuSectionId(null);
    setMenuSubId(null);
    setEditingTarget({ kind, id });
    setEditingName(currentName);
  };

  const toggleNoteSelected = (noteId: string) => {
    setSelectedNoteIds((prev) => {
      const next = new Set(prev);
      if (next.has(noteId)) next.delete(noteId);
      else next.add(noteId);
      return next;
    });
  };

  const toggleGroupNotes = (groupNoteIds: string[]) => {
    if (groupNoteIds.length === 0) return;
    setSelectedNoteIds((prev) => {
      const next = new Set(prev);
      const allSelected = groupNoteIds.every((id) => next.has(id));
      for (const id of groupNoteIds) {
        if (allSelected) next.delete(id);
        else next.add(id);
      }
      return next;
    });
  };

  const handleBulkMoveSubmit = async () => {
    if (selectedNoteIds.size === 0 || !bulkTargetSectionId || movingBulk) return;
    setMovingBulk(true);
    try {
      await onMoveNotesBulk(
        Array.from(selectedNoteIds),
        bulkTargetSectionId,
        bulkTargetSubsectionId || null,
      );
      setSelectedNoteIds(new Set());
      setSelectionMode(false);
    } finally {
      setMovingBulk(false);
    }
  };

  const targetSubsectionsForBulk = activeSubsections.filter(
    (s) => s.sectionId === bulkTargetSectionId,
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

  return (
    <div>
      <div className="mb-1 flex items-center justify-between px-2">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
          Sections
        </span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => {
              setSelectionMode((v) => !v);
              setSelectedNoteIds(new Set());
            }}
            className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] ${
              selectionMode
                ? 'bg-primary text-primary-foreground'
                : 'text-muted-foreground hover:bg-accent hover:text-foreground'
            }`}
            title="Select multiple notes to move"
          >
            <CheckSquare className="h-3 w-3" />
            <span>{selectionMode ? 'Done' : 'Select'}</span>
          </button>
          <button
            type="button"
            onClick={onCreateSection}
            className="rounded p-0.5 text-muted-foreground hover:bg-accent hover:text-foreground"
            title="New Section"
          >
            <Plus className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {selectionMode && (
        <div className="mb-2 rounded-md border bg-muted/40 p-2 text-xs space-y-2">
          <div className="flex items-center justify-between gap-1">
            <span className="font-medium">
              {selectedNoteIds.size} note{selectedNoteIds.size === 1 ? '' : 's'} selected
            </span>
            {selectedNoteIds.size > 0 && (
              <button
                type="button"
                onClick={() => setSelectedNoteIds(new Set())}
                className="text-[11px] text-muted-foreground hover:underline"
              >
                Clear
              </button>
            )}
          </div>
          <div className="space-y-1.5">
            <select
              aria-label="Target section for bulk move"
              value={bulkTargetSectionId}
              onChange={(e) => {
                setBulkTargetSectionId(e.target.value);
                setBulkTargetSubsectionId('');
              }}
              className="h-7 w-full rounded border bg-background px-1.5 text-xs"
            >
              {activeSections.map((s) => (
                <option key={s.id} value={s.id}>
                  Section: {s.name}
                </option>
              ))}
            </select>
            <select
              aria-label="Target subsection for bulk move"
              value={bulkTargetSubsectionId}
              onChange={(e) => setBulkTargetSubsectionId(e.target.value)}
              className="h-7 w-full rounded border bg-background px-1.5 text-xs"
            >
              <option value="">(Direct in section — no subsection)</option>
              {targetSubsectionsForBulk.map((sub) => (
                <option key={sub.id} value={sub.id}>
                  Subsection: {sub.name}
                </option>
              ))}
            </select>
            <button
              type="button"
              disabled={selectedNoteIds.size === 0 || !bulkTargetSectionId || movingBulk}
              onClick={() => void handleBulkMoveSubmit()}
              className="flex w-full items-center justify-center gap-1.5 rounded bg-primary px-2 py-1.5 text-xs font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
            >
              <FolderInput className="h-3.5 w-3.5" />
              {movingBulk ? 'Moving…' : `Move Selected (${selectedNoteIds.size})`}
            </button>
          </div>
        </div>
      )}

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
                <SectionIcon
                  icon={sec.icon}
                  className="h-3.5 w-3.5 shrink-0 text-muted-foreground"
                  style={sec.color ? { color: sec.color } : undefined}
                />
                {editingTarget?.kind === 'section' && editingTarget.id === sec.id ? (
                  <form
                    className="flex flex-1 items-center gap-1 min-w-0"
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (editingName.trim()) {
                        onRenameSection(sec, editingName.trim());
                      }
                      setEditingTarget(null);
                    }}
                  >
                    <input
                      autoFocus
                      aria-label={`Rename section ${sec.name}`}
                      value={editingName}
                      onChange={(e) => setEditingName(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Escape') {
                          e.stopPropagation();
                          setEditingTarget(null);
                        }
                      }}
                      className="h-6 min-w-0 flex-1 rounded border bg-background px-1.5 text-xs font-semibold"
                    />
                    <button
                      type="submit"
                      title="Save section name"
                      className="rounded p-0.5 text-emerald-600 hover:bg-accent"
                    >
                      <Check className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      title="Cancel rename"
                      onClick={() => setEditingTarget(null)}
                      className="rounded p-0.5 text-muted-foreground hover:bg-accent"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </form>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => toggleSec(sec.id)}
                      onDoubleClick={() =>
                        startInlineRename('section', sec.id, sec.name)
                      }
                      className="flex-1 truncate text-left text-xs font-semibold text-foreground"
                    >
                      {sec.name}
                    </button>
                    <div className="flex items-center gap-0.5 opacity-100 sm:opacity-0 sm:group-hover:opacity-100">
                      {selectionMode && (
                        <button
                          type="button"
                          onClick={() => {
                            const secAllIds = activeNotes
                              .filter((n) => n.sectionId === sec.id)
                              .map((n) => n.id);
                            toggleGroupNotes(secAllIds);
                          }}
                          title="Select/deselect all notes in section"
                          className="rounded px-1 py-0.5 text-[10px] font-medium text-muted-foreground hover:bg-accent hover:text-foreground"
                        >
                          All
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          startInlineRename('section', sec.id, sec.name)
                        }
                        title="Rename section"
                        aria-label={`Rename section ${sec.name}`}
                        className="rounded p-1.5 sm:p-1 text-muted-foreground hover:bg-accent hover:text-foreground"
                      >
                        <Pencil className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onCreateNote(sec.id, null)}
                        title="New note in section"
                        className="rounded p-1.5 sm:p-1 text-muted-foreground hover:bg-accent hover:text-foreground"
                      >
                        <Plus className="h-3.5 w-3.5 sm:h-3 sm:w-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setMenuSectionId(menuSectionId === sec.id ? null : sec.id)
                        }
                        title="Section actions"
                        className="rounded p-1.5 sm:p-1 text-muted-foreground hover:bg-accent hover:text-foreground"
                      >
                        <MoreHorizontal className="h-3.5 w-3.5 sm:h-3 sm:w-3" />
                      </button>
                    </div>
                  </>
                )}
              </div>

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
                      startInlineRename('section', sec.id, sec.name);
                    }}
                  >
                    <Pencil className="h-3.5 w-3.5" /> Rename Section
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
                    onClick={async () => {
                      setMenuSectionId(null);
                      const secNotes = activeNotes.filter((n) => n.sectionId === sec.id);
                      const storeState = useWorkspaceStore.getState();
                      const hydratedNotes = secNotes.some((n) => !n.contentJson)
                        ? await storeState.hydrateNotesByIds(secNotes.map((n) => n.id))
                        : secNotes;
                      const settings = storeState.settings;
                      const primary = getConfiguredTtsLanguages(settings)[0];
                      useTtsStore.getState().speakItems({
                        lang: primary.lang,
                        voiceUri: primary.voiceUri,
                        rate: settings.ttsRate ?? 1,
                        scope: 'section',
                        items: buildSectionSpeechItems(sec.name, hydratedNotes),
                      });
                    }}
                  >
                    <LuVolume2 className="h-3.5 w-3.5" /> Read Section Aloud
                  </MenuBtn>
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
                    {SECTION_ICON_CHOICES.map(({ key, label, Icon }) => (
                      <button
                        key={key}
                        type="button"
                        title={label}
                        aria-label={label}
                        onClick={() => {
                          onCustomizeSection(sec, key, sec.color);
                          setCustomizingSection(null);
                        }}
                        className={`rounded p-1.5 hover:bg-accent ${
                          sec.icon === key
                            ? 'bg-accent text-accent-foreground'
                            : 'text-muted-foreground'
                        }`}
                      >
                        <Icon className="h-3.5 w-3.5" />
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
                          {editingTarget?.kind === 'subsection' &&
                          editingTarget.id === sub.id ? (
                            <form
                              className="flex flex-1 items-center gap-1 min-w-0"
                              onSubmit={(e) => {
                                e.preventDefault();
                                if (editingName.trim()) {
                                  onRenameSubsection(sub, editingName.trim());
                                }
                                setEditingTarget(null);
                              }}
                            >
                              <input
                                autoFocus
                                aria-label={`Rename subsection ${sub.name}`}
                                value={editingName}
                                onChange={(e) => setEditingName(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Escape') {
                                    e.stopPropagation();
                                    setEditingTarget(null);
                                  }
                                }}
                                className="h-6 min-w-0 flex-1 rounded border bg-background px-1.5 text-xs font-medium"
                              />
                              <button
                                type="submit"
                                title="Save subsection name"
                                className="rounded p-0.5 text-emerald-600 hover:bg-accent"
                              >
                                <Check className="h-3 w-3" />
                              </button>
                              <button
                                type="button"
                                title="Cancel rename"
                                onClick={() => setEditingTarget(null)}
                                className="rounded p-0.5 text-muted-foreground hover:bg-accent"
                              >
                                <X className="h-3 w-3" />
                              </button>
                            </form>
                          ) : (
                            <>
                              <button
                                type="button"
                                onClick={() => toggleSub(sub.id)}
                                onDoubleClick={() =>
                                  startInlineRename('subsection', sub.id, sub.name)
                                }
                                className="flex flex-1 items-center gap-1.5 truncate text-left text-xs font-medium text-foreground/90"
                              >
                                {sub.icon && (
                                  <SectionIcon
                                    icon={sub.icon}
                                    className="h-3 w-3 shrink-0 text-muted-foreground"
                                  />
                                )}
                                <span className="truncate">{sub.name}</span>
                              </button>
                              <div className="flex items-center gap-0.5 opacity-100 sm:opacity-0 sm:group-hover:opacity-100">
                                {selectionMode && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      toggleGroupNotes(subNotes.map((n) => n.id))
                                    }
                                    title="Select/deselect all notes in subsection"
                                    className="rounded px-1 py-0.5 text-[10px] font-medium text-muted-foreground hover:bg-accent hover:text-foreground"
                                  >
                                    All
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() =>
                                    startInlineRename('subsection', sub.id, sub.name)
                                  }
                                  title="Rename subsection"
                                  aria-label={`Rename subsection ${sub.name}`}
                                  className="rounded p-1.5 sm:p-0.5 text-muted-foreground hover:bg-accent hover:text-foreground"
                                >
                                  <Pencil className="h-3 w-3" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onCreateNote(sec.id, sub.id)}
                                  title="New note in subsection"
                                  className="rounded p-1.5 sm:p-0.5 text-muted-foreground hover:bg-accent hover:text-foreground"
                                >
                                  <Plus className="h-3.5 w-3.5 sm:h-3 sm:w-3" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setMenuSubId(menuSubId === sub.id ? null : sub.id)
                                  }
                                  title="Subsection actions"
                                  className="rounded p-1.5 sm:p-0.5 text-muted-foreground hover:bg-accent hover:text-foreground"
                                >
                                  <MoreHorizontal className="h-3.5 w-3.5 sm:h-3 sm:w-3" />
                                </button>
                              </div>
                            </>
                          )}
                        </div>

                        {menuSubId === sub.id && (
                          <div className="z-20 mx-2 my-1 rounded-md border bg-popover p-1 text-xs shadow-md space-y-0.5">
                            <MenuBtn
                              onClick={() => {
                                startInlineRename('subsection', sub.id, sub.name);
                              }}
                            >
                              <Pencil className="h-3 w-3" /> Rename Subsection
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
                              <NoteNavRow
                                key={n.id}
                                note={n}
                                active={activeNoteId === n.id}
                                selectionMode={selectionMode}
                                selected={selectedNoteIds.has(n.id)}
                                itemPad={itemPad}
                                onSelect={onSelectNote}
                                onToggleSelect={toggleNoteSelected}
                              />
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}

                  {directNotes.map((n) => (
                    <NoteNavRow
                      key={n.id}
                      note={n}
                      active={activeNoteId === n.id}
                      selectionMode={selectionMode}
                      selected={selectedNoteIds.has(n.id)}
                      itemPad={itemPad}
                      onSelect={onSelectNote}
                      onToggleSelect={toggleNoteSelected}
                    />
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};

function NoteNavRow({
  note,
  active,
  selectionMode,
  selected,
  itemPad,
  onSelect,
  onToggleSelect,
}: {
  note: Note;
  active: boolean;
  selectionMode: boolean;
  selected: boolean;
  itemPad: string;
  onSelect: (noteId: string) => void;
  onToggleSelect: (noteId: string) => void;
}) {
  return (
    <button
      type="button"
      onClick={() => (selectionMode ? onToggleSelect(note.id) : onSelect(note.id))}
      className={`flex w-full items-center gap-1.5 rounded-md px-2 ${itemPad} text-left text-xs ${
        selectionMode && selected
          ? 'bg-primary/15 text-foreground font-medium'
          : active
            ? 'bg-accent text-accent-foreground font-medium'
            : 'text-foreground/80 hover:bg-accent/50'
      }`}
    >
      {selectionMode ? (
        <input
          type="checkbox"
          checked={selected}
          onChange={() => {}}
          tabIndex={-1}
          aria-label={`Select ${note.title}`}
          className="h-3.5 w-3.5 shrink-0 accent-primary pointer-events-none"
        />
      ) : (
        <FileText className="h-3 w-3 shrink-0 text-muted-foreground" />
      )}
      <span className="truncate flex-1">{note.title}</span>
      {note.isFavorite && (
        <Star className="h-2.5 w-2.5 shrink-0 fill-amber-400 text-amber-400" />
      )}
    </button>
  );
}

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
        destructive ? 'text-destructive hover:bg-destructive/10' : 'hover:bg-accent'
      }`}
    >
      {children}
    </button>
  );
}
