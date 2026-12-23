import React from 'react';
import { Tag } from 'lucide-react';
import type { Note } from '@/types/workspace';
import { Badge } from '@/components/ui/badge';
import { ReadAloudBar } from './ReadAloudBar';

interface NoteHeaderProps {
  note: Note;
  tagInput: string;
  onChangeTitle: (title: string) => void;
  onClickTag: (tag: string) => void;
  onRemoveTag: (tag: string) => void;
  onChangeTagInput: (value: string) => void;
  onSubmitTag: (rawTag: string) => void;
}

export const NoteHeader: React.FC<NoteHeaderProps> = ({
  note,
  tagInput,
  onChangeTitle,
  onClickTag,
  onRemoveTag,
  onChangeTagInput,
  onSubmitTag,
}) => (
  <div className="mx-auto w-full max-w-3xl px-3 pt-2.5 pb-1.5 sm:px-8 sm:pt-5 sm:pb-2">
    <input
      value={note.title}
      onChange={(e) => onChangeTitle(e.target.value)}
      placeholder="Note title…"
      className="w-full bg-transparent text-xl sm:text-3xl font-bold tracking-tight focus:outline-none"
    />
    <div className="no-print mt-2 flex flex-wrap items-center gap-1.5 text-xs">
      {note.tags.map((t) => (
        <Badge
          key={t}
          variant="secondary"
          className="gap-1 cursor-pointer"
          onClick={() => onClickTag(t)}
        >
          <Tag className="h-2.5 w-2.5" />
          {t}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onRemoveTag(t);
            }}
            className="ml-0.5 hover:text-destructive"
            aria-label={`Remove tag ${t}`}
          >
            ×
          </button>
        </Badge>
      ))}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onSubmitTag(tagInput);
        }}
        className="inline-flex items-center"
      >
        <input
          value={tagInput}
          onChange={(e) => onChangeTagInput(e.target.value)}
          placeholder="+ add tag"
          className="h-6 w-24 bg-transparent px-1.5 text-xs text-muted-foreground focus:outline-none focus:text-foreground"
        />
      </form>
    </div>

    <ReadAloudBar activeNote={note} />
  </div>
);
