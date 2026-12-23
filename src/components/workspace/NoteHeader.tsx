import React from 'react';
import {
  LuBookOpen,
  LuChevronDown,
  LuPause,
  LuPlay,
  LuSlidersHorizontal,
  LuSquare,
  LuTag,
} from 'react-icons/lu';
import type { Note } from '@/types/workspace';
import { useWorkspaceStore } from '@/store/useWorkspaceStore';
import { useTtsStore } from '@/store/useTtsStore';
import { useTranslateStore } from '@/store/useTranslateStore';
import { useDictionaryStore } from '@/store/useDictionaryStore';
import { useGrammarStore } from '@/store/useGrammarStore';
import { Badge } from '@/components/ui/badge';
import { ReadAloudBar } from './ReadAloudBar';
import { TranslationPanel } from './TranslationPanel';
import { DictionaryPanel } from './DictionaryPanel';
import { GrammarPanel } from './GrammarPanel';
import { ReaderHeaderBar } from './ReaderHeaderBar';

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
}) => {
  const settings = useWorkspaceStore((s) => s.settings);
  const noteToolsOpen = useWorkspaceStore((s) => s.noteToolsOpen);
  const setNoteToolsOpen = useWorkspaceStore((s) => s.setNoteToolsOpen);
  const readerMode = useWorkspaceStore((s) => s.readerMode);
  const readerFont = useWorkspaceStore((s) => s.readerFont);
  const setReaderMode = useWorkspaceStore((s) => s.setReaderMode);

  const ttsStatus = useTtsStore((s) => s.status);
  const togglePause = useTtsStore((s) => s.togglePause);
  const stopTts = useTtsStore((s) => s.stop);

  const translateOpen = useTranslateStore((s) => s.open);
  const dictionaryOpen = useDictionaryStore((s) => s.open);
  const grammarOpen = useGrammarStore((s) => s.open);
  const grammarEnabled =
    settings.proofreadingEnabled !== false && settings.grammarCheck !== false;

  if (readerMode) {
    return (
      <div className="mx-auto w-full max-w-2xl px-4 pt-4 pb-2 sm:px-8 sm:pt-8">
        <ReaderHeaderBar note={note} />
        <h1
          className={`text-2xl sm:text-4xl font-bold tracking-tight leading-tight ${
            readerFont === 'serif' ? 'font-serif' : ''
          }`}
        >
          {note.title || 'Untitled Note'}
        </h1>

        {translateOpen && (
          <div className="no-print mt-3">
            <TranslationPanel />
          </div>
        )}
        {dictionaryOpen && (
          <div className="no-print mt-3">
            <DictionaryPanel />
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-3xl px-3 pt-2.5 pb-1.5 sm:px-8 sm:pt-5 sm:pb-2">
      <div className="flex items-center justify-between gap-2">
        <input
          value={note.title}
          onChange={(e) => onChangeTitle(e.target.value)}
          placeholder="Note title…"
          className="flex-1 min-w-0 bg-transparent text-xl sm:text-3xl font-bold tracking-tight focus:outline-none"
        />

        <div className="no-print flex items-center gap-1 shrink-0">
          {!noteToolsOpen && ttsStatus !== 'idle' && (
            <>
              <button
                type="button"
                onClick={togglePause}
                title={ttsStatus === 'playing' ? 'Pause playback' : 'Resume playback'}
                aria-label={
                  ttsStatus === 'playing' ? 'Pause playback' : 'Resume playback'
                }
                className="inline-flex h-7 w-7 items-center justify-center rounded-md border bg-primary/10 text-primary hover:bg-primary/20"
              >
                {ttsStatus === 'playing' ? (
                  <LuPause className="h-3.5 w-3.5" />
                ) : (
                  <LuPlay className="h-3.5 w-3.5" />
                )}
              </button>
              <button
                type="button"
                onClick={stopTts}
                title="Stop playback"
                aria-label="Stop playback"
                className="inline-flex h-7 w-7 items-center justify-center rounded-md border bg-background text-destructive hover:bg-destructive/10"
              >
                <LuSquare className="h-3 w-3" />
              </button>
            </>
          )}

          <button
            type="button"
            onClick={() => setReaderMode(true)}
            title="Read like a book (Reader Mode)"
            aria-label="Enter book reader mode"
            className="inline-flex h-7 items-center gap-1 rounded-md border border-transparent bg-muted/25 px-2 text-[11px] font-medium text-muted-foreground hover:border-border hover:bg-accent/60 hover:text-foreground transition-colors"
          >
            <LuBookOpen className="h-3.5 w-3.5" />
            <span className="hidden md:inline">Reader</span>
          </button>

          <button
            type="button"
            onClick={() => setNoteToolsOpen((v) => !v)}
            aria-expanded={noteToolsOpen}
            aria-label="Toggle note tags, speech, and translation tools"
            title={
              noteToolsOpen
                ? 'Hide tags, read aloud, and translation tools'
                : 'Show tags, read aloud, and translation tools'
            }
            className={`inline-flex h-7 items-center gap-1 rounded-md border px-2 text-[11px] font-medium transition-colors ${
              noteToolsOpen
                ? 'bg-accent text-accent-foreground border-border'
                : 'bg-muted/25 text-muted-foreground border-transparent hover:border-border hover:bg-accent/60 hover:text-foreground'
            }`}
          >
            <LuSlidersHorizontal className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Tools</span>
            {!noteToolsOpen && note.tags.length > 0 && (
              <span className="rounded bg-muted px-1 text-[10px] leading-4 text-muted-foreground">
                {note.tags.length}
              </span>
            )}
            <LuChevronDown
              className={`h-3.5 w-3.5 transition-transform duration-150 ${
                noteToolsOpen ? 'rotate-180' : ''
              }`}
            />
          </button>
        </div>
      </div>

      {noteToolsOpen && (
        <div className="no-print mt-2.5 rounded-lg border bg-muted/20 p-2.5 sm:p-3 space-y-2.5">
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            {note.tags.map((t) => (
              <Badge
                key={t}
                variant="secondary"
                className="gap-1 cursor-pointer"
                onClick={() => onClickTag(t)}
              >
                <LuTag className="h-2.5 w-2.5" />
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

          <div className="border-t pt-2">
            <ReadAloudBar activeNote={note} />
          </div>
        </div>
      )}

      {!noteToolsOpen && translateOpen && (
        <div className="no-print mt-2.5">
          <TranslationPanel />
        </div>
      )}

      {!noteToolsOpen && dictionaryOpen && (
        <div className="no-print mt-2.5">
          <DictionaryPanel />
        </div>
      )}

      {!noteToolsOpen && grammarOpen && grammarEnabled && (
        <div className="no-print mt-2.5">
          <GrammarPanel noteText={note.contentText} />
        </div>
      )}
    </div>
  );
};
