import React, { useMemo, useState } from 'react';
import {
  Clock,
  FileText,
  History,
  Link2,
  ListTree,
  RotateCcw,
  Sparkles,
  Unlink,
  X,
} from 'lucide-react';
import type { Note, NoteRevision } from '@/types/workspace';
import type { OutlineHeading } from '@/editor/NoteEditor';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { formatRelativeDate } from '@/lib/utils';

interface RightPanelProps {
  activeNote: Note;
  allNotes: Note[];
  headings: OutlineHeading[];
  revisions: NoteRevision[];
  onSelectNote: (noteId: string) => void;
  onRestoreRevision: (revision: NoteRevision) => Promise<void>;
  onLinkMentionInNote: (sourceNote: Note, targetNote: Note) => Promise<void>;
  onJumpToHeading?: (headingText: string) => void;
  onClose?: () => void;
}

export const RightPanel: React.FC<RightPanelProps> = ({
  activeNote,
  allNotes,
  headings,
  revisions,
  onSelectNote,
  onRestoreRevision,
  onLinkMentionInNote,
  onJumpToHeading,
  onClose,
}) => {
  const [tab, setTab] = useState<'outline' | 'links' | 'history'>('outline');
  const [previewRevision, setPreviewRevision] = useState<NoteRevision | null>(null);

  const activeNotes = useMemo(
    () => allNotes.filter((n) => n.deletedAt === null),
    [allNotes],
  );

  // Backlinks: notes whose linkedNoteIds include activeNote.id
  const backlinks = useMemo(
    () =>
      activeNotes.filter(
        (n) => n.id !== activeNote.id && n.linkedNoteIds.includes(activeNote.id),
      ),
    [activeNotes, activeNote.id],
  );

  // Unlinked mentions: notes mentioning activeNote.title in plain text without linking
  const unlinkedMentions = useMemo(() => {
    const title = activeNote.title.trim();
    if (title.length < 3) return [];
    const lowerTitle = title.toLowerCase();
    return activeNotes.filter(
      (n) =>
        n.id !== activeNote.id &&
        !n.linkedNoteIds.includes(activeNote.id) &&
        n.contentText.toLowerCase().includes(lowerTitle),
    );
  }, [activeNotes, activeNote.id, activeNote.title]);

  // Related notes: share tags or outbound/inbound links
  const relatedNotes = useMemo(() => {
    const activeTags = new Set(activeNote.tags);
    const activeLinks = new Set(activeNote.linkedNoteIds);
    const scored: Array<{ note: Note; score: number; reason: string }> = [];

    for (const candidate of activeNotes) {
      if (candidate.id === activeNote.id) continue;
      let score = 0;
      const reasons: string[] = [];

      const sharedTags = candidate.tags.filter((t) => activeTags.has(t));
      if (sharedTags.length > 0) {
        score += sharedTags.length * 2;
        reasons.push(`tags: ${sharedTags.join(', ')}`);
      }
      if (
        activeLinks.has(candidate.id) ||
        candidate.linkedNoteIds.includes(activeNote.id)
      ) {
        score += 3;
        reasons.push('linked');
      }
      if (score > 0) {
        scored.push({ note: candidate, score, reason: reasons.join(' · ') });
      }
    }
    return scored.sort((a, b) => b.score - a.score).slice(0, 8);
  }, [activeNotes, activeNote]);

  return (
    <aside className="no-print flex h-full w-[88vw] max-w-72 sm:w-72 shrink-0 flex-col border-l bg-muted/10">
      <div className="flex items-center border-b p-1.5 sm:p-1 text-xs">
        <div className="grid flex-1 grid-cols-3">
          <button
            type="button"
            onClick={() => setTab('outline')}
            className={`flex items-center justify-center gap-1 rounded py-2 sm:py-1.5 font-medium ${
              tab === 'outline'
                ? 'bg-background text-foreground shadow-sm'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            <ListTree className="h-3.5 w-3.5" />
            Outline
          </button>
          <button
            type="button"
            onClick={() => setTab('links')}
            className={`flex items-center justify-center gap-1 rounded py-2 sm:py-1.5 font-medium ${
              tab === 'links'
                ? 'bg-background text-foreground shadow-sm'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            <Link2 className="h-3.5 w-3.5" />
            Links ({backlinks.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('history')}
            className={`flex items-center justify-center gap-1 rounded py-2 sm:py-1.5 font-medium ${
              tab === 'history'
                ? 'bg-background text-foreground shadow-sm'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            <History className="h-3.5 w-3.5" />
            History
          </button>
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="ml-1 inline-flex h-9 w-9 items-center justify-center rounded text-muted-foreground hover:bg-accent hover:text-foreground lg:hidden"
            aria-label="Close right panel"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-5 text-xs">
        {tab === 'outline' && (
          <div>
            <h3 className="mb-2 font-semibold uppercase tracking-wider text-[11px] text-muted-foreground">
              Table of Contents
            </h3>
            {headings.length === 0 ? (
              <p className="text-muted-foreground">
                Add headings (#, ##, ###) to generate an outline.
              </p>
            ) : (
              <ul className="space-y-1">
                {headings.map((h) => (
                  <li
                    key={h.id}
                    style={{ paddingLeft: `${(h.level - 1) * 10}px` }}
                  >
                    <button
                      type="button"
                      onClick={() => onJumpToHeading?.(h.text)}
                      className="w-full truncate rounded px-1.5 py-1 text-left text-foreground/85 hover:bg-accent hover:text-foreground"
                    >
                      {h.text}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        {tab === 'links' && (
          <>
            <div>
              <h3 className="mb-2 flex items-center gap-1.5 font-semibold uppercase tracking-wider text-[11px] text-muted-foreground">
                <Link2 className="h-3.5 w-3.5" />
                Backlinks ({backlinks.length})
              </h3>
              {backlinks.length === 0 ? (
                <p className="text-muted-foreground">
                  No other notes link to “{activeNote.title}” yet.
                </p>
              ) : (
                <ul className="space-y-1.5">
                  {backlinks.map((n) => (
                    <li key={n.id}>
                      <button
                        type="button"
                        onClick={() => onSelectNote(n.id)}
                        className="w-full rounded border bg-card p-2 text-left hover:bg-accent/50"
                      >
                        <div className="font-medium text-foreground truncate">
                          {n.title}
                        </div>
                        <div className="mt-0.5 line-clamp-2 text-[11px] text-muted-foreground">
                          {n.contentText || 'Empty note'}
                        </div>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div>
              <h3 className="mb-2 flex items-center gap-1.5 font-semibold uppercase tracking-wider text-[11px] text-muted-foreground">
                <Unlink className="h-3.5 w-3.5" />
                Unlinked Mentions ({unlinkedMentions.length})
              </h3>
              {unlinkedMentions.length === 0 ? (
                <p className="text-muted-foreground">
                  No unlinked occurrences of “{activeNote.title}”.
                </p>
              ) : (
                <ul className="space-y-1.5">
                  {unlinkedMentions.map((n) => (
                    <li
                      key={n.id}
                      className="rounded border bg-card p-2 space-y-1.5"
                    >
                      <button
                        type="button"
                        onClick={() => onSelectNote(n.id)}
                        className="font-medium text-foreground hover:underline truncate block w-full text-left"
                      >
                        {n.title}
                      </button>
                      <p className="line-clamp-2 text-[11px] text-muted-foreground">
                        {n.contentText}
                      </p>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="h-6 text-[11px]"
                        onClick={() => void onLinkMentionInNote(n, activeNote)}
                      >
                        Convert to [[Link]]
                      </Button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div>
              <h3 className="mb-2 flex items-center gap-1.5 font-semibold uppercase tracking-wider text-[11px] text-muted-foreground">
                <Sparkles className="h-3.5 w-3.5" />
                Related Notes
              </h3>
              {relatedNotes.length === 0 ? (
                <p className="text-muted-foreground">
                  Add tags or internal [[links]] to surface related notes.
                </p>
              ) : (
                <ul className="space-y-1">
                  {relatedNotes.map(({ note, reason }) => (
                    <li key={note.id}>
                      <button
                        type="button"
                        onClick={() => onSelectNote(note.id)}
                        className="flex w-full items-center justify-between rounded px-2 py-1.5 text-left hover:bg-accent"
                      >
                        <span className="flex items-center gap-1.5 truncate font-medium">
                          <FileText className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                          <span className="truncate">{note.title}</span>
                        </span>
                        <Badge variant="outline" className="ml-2 shrink-0 text-[10px]">
                          {reason}
                        </Badge>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </>
        )}

        {tab === 'history' && (
          <div className="space-y-3">
            <h3 className="font-semibold uppercase tracking-wider text-[11px] text-muted-foreground">
              Last 10 Saved Revisions
            </h3>
            {revisions.length === 0 ? (
              <p className="text-muted-foreground">
                Snapshots are saved automatically as you edit or before imports.
              </p>
            ) : (
              <ul className="space-y-2">
                {revisions.map((rev) => (
                  <li
                    key={rev.id}
                    className="rounded border bg-card p-2.5 space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1 font-medium text-foreground">
                        <Clock className="h-3 w-3 text-muted-foreground" />
                        {formatRelativeDate(rev.createdAt)}
                      </span>
                      <Badge variant="secondary" className="text-[10px]">
                        {rev.reason}
                      </Badge>
                    </div>
                    <div className="truncate text-[11px] font-medium">
                      {rev.title}
                    </div>
                    <div className="line-clamp-2 text-[11px] text-muted-foreground">
                      {rev.contentText || '(empty)'}
                    </div>
                    <div className="flex gap-1.5 pt-1">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-6 px-2 text-[11px]"
                        onClick={() =>
                          setPreviewRevision(
                            previewRevision?.id === rev.id ? null : rev,
                          )
                        }
                      >
                        {previewRevision?.id === rev.id ? 'Hide' : 'Preview'}
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="h-6 px-2 text-[11px]"
                        onClick={() => void onRestoreRevision(rev)}
                      >
                        <RotateCcw className="h-3 w-3" />
                        Restore
                      </Button>
                    </div>
                    {previewRevision?.id === rev.id && (
                      <pre className="max-h-36 overflow-y-auto whitespace-pre-wrap rounded bg-muted p-2 text-[11px]">
                        {rev.contentText || '(empty)'}
                      </pre>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>
    </aside>
  );
};
