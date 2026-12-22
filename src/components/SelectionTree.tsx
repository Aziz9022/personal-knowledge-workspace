import React, { useMemo, useState } from 'react';
import { ChevronDown, ChevronRight, Folder, FolderOpen, FileText, Search } from 'lucide-react';
import type { Note, Section, Subsection } from '@/types/workspace';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { SectionIcon } from './SectionIcon';

interface SelectionTreeProps {
  sections: Section[];
  subsections: Subsection[];
  notes: Note[];
  selectedNoteIds: Set<string>;
  onChangeSelectedNoteIds: (next: Set<string>) => void;
}

export const SelectionTree: React.FC<SelectionTreeProps> = ({
  sections,
  subsections,
  notes,
  selectedNoteIds,
  onChangeSelectedNoteIds,
}) => {
  const [filterText, setFilterText] = useState('');
  const [expandedSections, setExpandedSections] = useState<Set<string>>(
    () => new Set(sections.map((s) => s.id)),
  );
  const [expandedSubs, setExpandedSubs] = useState<Set<string>>(
    () => new Set(subsections.map((s) => s.id)),
  );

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

  const query = filterText.trim().toLowerCase();

  const notesBySectionDirect = useMemo(() => {
    const map = new Map<string, Note[]>();
    for (const n of activeNotes) {
      if (n.subsectionId) continue;
      if (query && !n.title.toLowerCase().includes(query)) continue;
      const arr = map.get(n.sectionId) ?? [];
      arr.push(n);
      map.set(n.sectionId, arr);
    }
    return map;
  }, [activeNotes, query]);

  const notesBySubsection = useMemo(() => {
    const map = new Map<string, Note[]>();
    for (const n of activeNotes) {
      if (!n.subsectionId) continue;
      if (query && !n.title.toLowerCase().includes(query)) continue;
      const arr = map.get(n.subsectionId) ?? [];
      arr.push(n);
      map.set(n.subsectionId, arr);
    }
    return map;
  }, [activeNotes, query]);

  const subsBySection = useMemo(() => {
    const map = new Map<string, Subsection[]>();
    for (const sub of activeSubsections) {
      const arr = map.get(sub.sectionId) ?? [];
      arr.push(sub);
      map.set(sub.sectionId, arr);
    }
    return map;
  }, [activeSubsections]);

  const getNoteIdsInSection = (sectionId: string): string[] =>
    activeNotes.filter((n) => n.sectionId === sectionId).map((n) => n.id);

  const getNoteIdsInSubsection = (subsectionId: string): string[] =>
    activeNotes.filter((n) => n.subsectionId === subsectionId).map((n) => n.id);

  const toggleIds = (ids: string[], checked: boolean) => {
    const next = new Set(selectedNoteIds);
    for (const id of ids) {
      if (checked) next.add(id);
      else next.delete(id);
    }
    onChangeSelectedNoteIds(next);
  };

  const selectAll = () => {
    onChangeSelectedNoteIds(new Set(activeNotes.map((n) => n.id)));
  };

  const deselectAll = () => {
    onChangeSelectedNoteIds(new Set());
  };

  const expandAll = () => {
    setExpandedSections(new Set(activeSections.map((s) => s.id)));
    setExpandedSubs(new Set(activeSubsections.map((s) => s.id)));
  };

  const collapseAll = () => {
    setExpandedSections(new Set());
    setExpandedSubs(new Set());
  };

  const selectedSectionCount = activeSections.filter((s) => {
    const ids = getNoteIdsInSection(s.id);
    return ids.length > 0 && ids.some((id) => selectedNoteIds.has(id));
  }).length;

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center gap-1.5 min-w-0">
        <div className="relative w-full sm:w-auto sm:flex-1 min-w-0">
          <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
          <Input
            value={filterText}
            onChange={(e) => setFilterText(e.target.value)}
            placeholder="Filter tree by title…"
            className="h-8 pl-8 text-xs w-full min-w-0"
          />
        </div>
        <Button type="button" variant="outline" size="sm" onClick={selectAll}>
          Select all
        </Button>
        <Button type="button" variant="outline" size="sm" onClick={deselectAll}>
          Deselect all
        </Button>
        <Button type="button" variant="ghost" size="sm" onClick={expandAll}>
          Expand
        </Button>
        <Button type="button" variant="ghost" size="sm" onClick={collapseAll}>
          Collapse
        </Button>
      </div>

      <div className="text-xs text-muted-foreground">
        Selected: <strong>{selectedNoteIds.size}</strong> of {activeNotes.length} notes
        across <strong>{selectedSectionCount}</strong> sections
      </div>

      <div className="max-h-72 overflow-y-auto rounded-md border bg-background p-2 space-y-1">
        {activeSections.map((sec) => {
          const secSubs = subsBySection.get(sec.id) ?? [];
          const directNotes = notesBySectionDirect.get(sec.id) ?? [];
          const allSecNoteIds = getNoteIdsInSection(sec.id);

          if (
            query &&
            !sec.name.toLowerCase().includes(query) &&
            directNotes.length === 0 &&
            secSubs.every((sub) => (notesBySubsection.get(sub.id) ?? []).length === 0)
          ) {
            return null;
          }

          const checkedCount = allSecNoteIds.filter((id) =>
            selectedNoteIds.has(id),
          ).length;
          const allChecked =
            allSecNoteIds.length > 0 && checkedCount === allSecNoteIds.length;
          const indeterminate =
            checkedCount > 0 && checkedCount < allSecNoteIds.length;
          const isExp = expandedSections.has(sec.id);

          return (
            <div key={sec.id} className="select-none">
              <div className="flex items-center gap-1.5 rounded px-1.5 py-1 hover:bg-accent/50">
                <button
                  type="button"
                  onClick={() =>
                    setExpandedSections((prev) => {
                      const next = new Set(prev);
                      if (next.has(sec.id)) next.delete(sec.id);
                      else next.add(sec.id);
                      return next;
                    })
                  }
                  className="p-0.5 text-muted-foreground"
                >
                  {isExp ? (
                    <ChevronDown className="h-3.5 w-3.5" />
                  ) : (
                    <ChevronRight className="h-3.5 w-3.5" />
                  )}
                </button>
                <input
                  type="checkbox"
                  checked={allChecked}
                  ref={(el) => {
                    if (el) el.indeterminate = indeterminate;
                  }}
                  onChange={(e) => toggleIds(allSecNoteIds, e.target.checked)}
                />
                <SectionIcon
                  icon={sec.icon}
                  className="h-3.5 w-3.5 shrink-0 text-muted-foreground"
                  style={sec.color ? { color: sec.color } : undefined}
                />
                <span className="flex-1 truncate text-sm font-medium">{sec.name}</span>
                <span className="text-[11px] text-muted-foreground">
                  {checkedCount}/{allSecNoteIds.length}
                </span>
              </div>

              {isExp && (
                <div className="ml-5 border-l pl-2 space-y-0.5">
                  {secSubs.map((sub) => {
                    const subNotes = notesBySubsection.get(sub.id) ?? [];
                    const allSubIds = getNoteIdsInSubsection(sub.id);
                    if (
                      query &&
                      !sub.name.toLowerCase().includes(query) &&
                      subNotes.length === 0
                    ) {
                      return null;
                    }
                    const subCheckedCount = allSubIds.filter((id) =>
                      selectedNoteIds.has(id),
                    ).length;
                    const subAll =
                      allSubIds.length > 0 && subCheckedCount === allSubIds.length;
                    const subIndet =
                      subCheckedCount > 0 && subCheckedCount < allSubIds.length;
                    const isSubExp = expandedSubs.has(sub.id);

                    return (
                      <div key={sub.id}>
                        <div className="flex items-center gap-1.5 rounded px-1.5 py-1 hover:bg-accent/50">
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedSubs((prev) => {
                                const next = new Set(prev);
                                if (next.has(sub.id)) next.delete(sub.id);
                                else next.add(sub.id);
                                return next;
                              })
                            }
                            className="p-0.5 text-muted-foreground"
                          >
                            {isSubExp ? (
                              <ChevronDown className="h-3.5 w-3.5" />
                            ) : (
                              <ChevronRight className="h-3.5 w-3.5" />
                            )}
                          </button>
                          <input
                            type="checkbox"
                            checked={subAll}
                            ref={(el) => {
                              if (el) el.indeterminate = subIndet;
                            }}
                            onChange={(e) => toggleIds(allSubIds, e.target.checked)}
                          />
                          {isSubExp ? (
                            <FolderOpen className="h-3.5 w-3.5 text-muted-foreground" />
                          ) : (
                            <Folder className="h-3.5 w-3.5 text-muted-foreground" />
                          )}
                          <span className="flex-1 truncate text-xs font-medium">
                            {sub.name}
                          </span>
                          <span className="text-[11px] text-muted-foreground">
                            {subCheckedCount}/{allSubIds.length}
                          </span>
                        </div>
                        {isSubExp && (
                          <div className="ml-5 border-l pl-2 space-y-0.5">
                            {subNotes.map((n) => (
                              <label
                                key={n.id}
                                className="flex items-center gap-1.5 rounded px-1.5 py-0.5 text-xs hover:bg-accent/40 cursor-pointer"
                              >
                                <input
                                  type="checkbox"
                                  checked={selectedNoteIds.has(n.id)}
                                  onChange={(e) => toggleIds([n.id], e.target.checked)}
                                />
                                <FileText className="h-3 w-3 shrink-0 text-muted-foreground" />
                                <span className="truncate">{n.title}</span>
                              </label>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}

                  {directNotes.map((n) => (
                    <label
                      key={n.id}
                      className="flex items-center gap-1.5 rounded px-1.5 py-0.5 text-xs hover:bg-accent/40 cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={selectedNoteIds.has(n.id)}
                        onChange={(e) => toggleIds([n.id], e.target.checked)}
                      />
                      <FileText className="h-3 w-3 shrink-0 text-muted-foreground" />
                      <span className="truncate">{n.title}</span>
                    </label>
                  ))}
                </div>
              )}
            </div>
          );
        })}

        {activeNotes.length === 0 && (
          <div className="py-6 text-center text-xs text-muted-foreground">
            No notes available.
          </div>
        )}
      </div>
    </div>
  );
};
