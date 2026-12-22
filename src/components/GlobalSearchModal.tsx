import React, { useEffect, useMemo, useState } from 'react';
import { BookmarkPlus, Search, Tag, X } from 'lucide-react';
import type { SearchResultItem, Section, Subsection } from '@/types/workspace';
import type { WorkspaceSearchIndex } from '@/lib/search';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { formatRelativeDate } from '@/lib/utils';

interface GlobalSearchModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  searchIndex: WorkspaceSearchIndex;
  sections: Section[];
  subsections: Subsection[];
  allTags: string[];
  initialQuery?: string;
  initialSectionId?: string | null;
  initialSubsectionId?: string | null;
  initialTag?: string | null;
  onSelectNote: (noteId: string) => void;
  onSaveSearch: (params: {
    name: string;
    query: string;
    sectionId: string | null;
    subsectionId: string | null;
    tag: string | null;
  }) => Promise<void>;
}

export const GlobalSearchModal: React.FC<GlobalSearchModalProps> = ({
  open,
  onOpenChange,
  searchIndex,
  sections,
  subsections,
  allTags,
  initialQuery = '',
  initialSectionId = null,
  initialSubsectionId = null,
  initialTag = null,
  onSelectNote,
  onSaveSearch,
}) => {
  const [query, setQuery] = useState(initialQuery);
  const [sectionId, setSectionId] = useState<string>(initialSectionId ?? '');
  const [subsectionId, setSubsectionId] = useState<string>(initialSubsectionId ?? '');
  const [tag, setTag] = useState<string>(initialTag ?? '');
  const [savingName, setSavingName] = useState('');
  const [showSaveForm, setShowSaveForm] = useState(false);

  useEffect(() => {
    if (open) {
      setQuery(initialQuery);
      setSectionId(initialSectionId ?? '');
      setSubsectionId(initialSubsectionId ?? '');
      setTag(initialTag ?? '');
      setShowSaveForm(false);
    }
  }, [open, initialQuery, initialSectionId, initialSubsectionId, initialTag]);

  const activeSections = useMemo(
    () => sections.filter((s) => s.deletedAt === null),
    [sections],
  );

  const filteredSubsections = useMemo(
    () =>
      subsections.filter(
        (s) => s.deletedAt === null && (!sectionId || s.sectionId === sectionId),
      ),
    [subsections, sectionId],
  );

  const results: SearchResultItem[] = useMemo(() => {
    if (!open) return [];
    return searchIndex.search(query, {
      sectionId: sectionId || null,
      subsectionId: subsectionId || null,
      tag: tag || null,
      limit: 60,
    });
  }, [open, searchIndex, query, sectionId, subsectionId, tag]);

  const handleSaveCurrent = async (e: React.FormEvent) => {
    e.preventDefault();
    const name =
      savingName.trim() ||
      [query, tag && `#${tag}`].filter(Boolean).join(' ') ||
      'Saved Search';
    await onSaveSearch({
      name,
      query,
      sectionId: sectionId || null,
      subsectionId: subsectionId || null,
      tag: tag || null,
    });
    setSavingName('');
    setShowSaveForm(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl p-0 overflow-hidden max-h-[88dvh] flex flex-col">
        <DialogHeader className="sr-only">
          <DialogTitle>Global Search</DialogTitle>
        </DialogHeader>
        <div className="flex items-center border-b pl-3 pr-12 py-2.5 gap-2">
          <Search className="h-4 w-4 shrink-0 text-muted-foreground" />
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search notes, sections, tags…"
            className="flex-1 min-w-0 bg-transparent text-sm focus:outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              className="rounded p-1 text-muted-foreground hover:bg-accent"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setShowSaveForm((v) => !v)}
            title="Save this search"
          >
            <BookmarkPlus className="h-4 w-4" />
            <span className="hidden sm:inline">Save</span>
          </Button>
        </div>

        {/* Filters */}
        <div className="flex flex-wrap items-center gap-2 border-b bg-muted/30 px-3 py-2 text-xs">
          <select
            value={sectionId}
            onChange={(e) => {
              setSectionId(e.target.value);
              setSubsectionId('');
            }}
            className="h-8 sm:h-7 rounded border bg-background px-2 text-xs max-w-full"
            aria-label="Filter by section"
          >
            <option value="">All sections</option>
            {activeSections.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>

          {filteredSubsections.length > 0 && (
            <select
              value={subsectionId}
              onChange={(e) => setSubsectionId(e.target.value)}
              className="h-8 sm:h-7 rounded border bg-background px-2 text-xs max-w-full"
              aria-label="Filter by subsection"
            >
              <option value="">All subsections</option>
              {filteredSubsections.map((sub) => (
                <option key={sub.id} value={sub.id}>
                  {sub.name}
                </option>
              ))}
            </select>
          )}

          <select
            value={tag}
            onChange={(e) => setTag(e.target.value)}
            className="h-8 sm:h-7 rounded border bg-background px-2 text-xs max-w-full"
            aria-label="Filter by tag"
          >
            <option value="">All tags</option>
            {allTags.map((t) => (
              <option key={t} value={t}>
                #{t}
              </option>
            ))}
          </select>

          <span className="ml-auto text-muted-foreground">
            {results.length} {results.length === 1 ? 'result' : 'results'} (
            {searchIndex.getIndexedCount()} indexed)
          </span>
        </div>

        {showSaveForm && (
          <form
            onSubmit={handleSaveCurrent}
            className="flex items-center gap-2 border-b bg-accent/30 px-3 py-2"
          >
            <Input
              value={savingName}
              onChange={(e) => setSavingName(e.target.value)}
              placeholder="Name for saved search…"
              className="h-8 text-xs"
            />
            <Button type="submit" size="sm">
              Save Search
            </Button>
          </form>
        )}

        <div className="flex-1 min-h-0 overflow-y-auto divide-y">
          {results.map((item) => (
            <button
              key={item.noteId}
              type="button"
              onClick={() => {
                onSelectNote(item.noteId);
                onOpenChange(false);
              }}
              className="flex w-full flex-col gap-1 px-4 py-3 text-left transition-colors hover:bg-accent/60"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-medium text-sm text-foreground truncate">
                  {item.title}
                </span>
                <span className="shrink-0 text-[11px] text-muted-foreground">
                  {formatRelativeDate(item.updatedAt)}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                <span>
                  {item.sectionName}
                  {item.subsectionName ? ` → ${item.subsectionName}` : ''}
                </span>
                {item.tags.map((t) => (
                  <Badge key={t} variant="secondary" className="text-[10px] py-0 px-1.5">
                    <Tag className="mr-0.5 h-2.5 w-2.5" />
                    {t}
                  </Badge>
                ))}
              </div>
              {item.snippet && (
                <p className="line-clamp-2 text-xs text-muted-foreground">
                  {item.snippet}
                </p>
              )}
            </button>
          ))}

          {results.length === 0 && (
            <div className="py-12 text-center text-sm text-muted-foreground">
              No matching notes found.
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
};
