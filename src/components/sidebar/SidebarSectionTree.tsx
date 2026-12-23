import React, { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronRight,
  Download,
  FileText,
  FolderPlus,
  MoreHorizontal,
  Palette,
  Plus,
  Star,
  Trash2,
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
                <SectionIcon
                  icon={sec.icon}
                  className="h-3.5 w-3.5 shrink-0 text-muted-foreground"
                  style={sec.color ? { color: sec.color } : undefined}
                />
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
                          <button
                            type="button"
                            onClick={() => toggleSub(sub.id)}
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
                              <NoteNavRow
                                key={n.id}
                                note={n}
                                active={activeNoteId === n.id}
                                itemPad={itemPad}
                                onSelect={onSelectNote}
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
                      itemPad={itemPad}
                      onSelect={onSelectNote}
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
  itemPad,
  onSelect,
}: {
  note: Note;
  active: boolean;
  itemPad: string;
  onSelect: (noteId: string) => void;
}) {
  return (
    <button
      type="button"
      onClick={() => onSelect(note.id)}
      className={`flex w-full items-center gap-1.5 rounded-md px-2 ${itemPad} text-left text-xs ${
        active
          ? 'bg-accent text-accent-foreground font-medium'
          : 'text-foreground/80 hover:bg-accent/50'
      }`}
    >
      <FileText className="h-3 w-3 shrink-0 text-muted-foreground" />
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
