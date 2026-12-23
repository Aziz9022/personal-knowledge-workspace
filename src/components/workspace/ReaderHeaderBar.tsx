import React from 'react';
import { LuArrowLeft, LuPause, LuPlay, LuSquare } from 'react-icons/lu';
import type { Note } from '@/types/workspace';
import { estimateReadingTimeMinutes } from '@/lib/utils';
import { buildNoteSpeechItems, getConfiguredTtsLanguages } from '@/lib/tts';
import { useWorkspaceStore } from '@/store/useWorkspaceStore';
import { useTtsStore } from '@/store/useTtsStore';

interface ReaderHeaderBarProps {
  note: Note;
}

const SIZE_ORDER = ['md', 'lg', 'xl'] as const;

export const ReaderHeaderBar: React.FC<ReaderHeaderBarProps> = ({ note }) => {
  const settings = useWorkspaceStore((s) => s.settings);
  const readerFont = useWorkspaceStore((s) => s.readerFont);
  const readerSize = useWorkspaceStore((s) => s.readerSize);
  const setReaderMode = useWorkspaceStore((s) => s.setReaderMode);
  const setReaderFont = useWorkspaceStore((s) => s.setReaderFont);
  const setReaderSize = useWorkspaceStore((s) => s.setReaderSize);

  const ttsStatus = useTtsStore((s) => s.status);
  const activeScope = useTtsStore((s) => s.activeScope);
  const speakItems = useTtsStore((s) => s.speakItems);
  const togglePause = useTtsStore((s) => s.togglePause);
  const stopTts = useTtsStore((s) => s.stop);

  const readingMins = estimateReadingTimeMinutes(note.contentText);
  const isPlayingNote = ttsStatus !== 'idle' && activeScope === 'note';

  const handleTogglePlayNote = () => {
    if (isPlayingNote) {
      togglePause();
      return;
    }
    const primary = getConfiguredTtsLanguages(settings)[0] ?? {
      lang: 'en-US',
      label: 'English',
    };
    speakItems({
      lang: primary.lang,
      label: primary.label,
      voiceUri: primary.voiceUri,
      rate: settings.ttsRate ?? 1,
      scope: 'note',
      items: buildNoteSpeechItems(note.title, note.contentText),
    });
  };

  const handleCycleSize = () => {
    const idx = SIZE_ORDER.indexOf(readerSize);
    setReaderSize(SIZE_ORDER[(idx + 1) % SIZE_ORDER.length]);
  };

  return (
    <div className="no-print mb-4 flex flex-wrap items-center justify-between gap-2 border-b pb-2.5 text-xs">
      <button
        type="button"
        onClick={() => setReaderMode(false)}
        className="inline-flex h-7 items-center gap-1.5 rounded-md border bg-background px-2.5 font-medium hover:bg-accent"
      >
        <LuArrowLeft className="h-3.5 w-3.5" />
        <span>Exit Reader</span>
      </button>

      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-[11px] text-muted-foreground mr-1">
          {readingMins === 0 ? '< 1' : readingMins} min read
        </span>

        <button
          type="button"
          onClick={() => setReaderFont(readerFont === 'serif' ? 'sans' : 'serif')}
          title="Toggle book Serif / Sans typography"
          className="inline-flex h-7 items-center rounded-md border bg-background px-2 font-medium hover:bg-accent"
        >
          {readerFont === 'serif' ? 'Serif' : 'Sans'}
        </button>

        <button
          type="button"
          onClick={handleCycleSize}
          title="Cycle reading text size"
          className="inline-flex h-7 items-center rounded-md border bg-background px-2 font-medium hover:bg-accent"
        >
          {readerSize === 'md' ? 'A' : readerSize === 'lg' ? 'A+' : 'A++'}
        </button>

        <button
          type="button"
          onClick={handleTogglePlayNote}
          className={`inline-flex h-7 items-center gap-1 rounded-md border px-2.5 font-medium transition-colors ${
            isPlayingNote
              ? 'border-primary bg-primary text-primary-foreground'
              : 'bg-background hover:bg-accent'
          }`}
        >
          {isPlayingNote && ttsStatus === 'playing' ? (
            <>
              <LuPause className="h-3.5 w-3.5" /> Pause
            </>
          ) : (
            <>
              <LuPlay className="h-3.5 w-3.5" /> {isPlayingNote ? 'Resume' : 'Listen'}
            </>
          )}
        </button>

        {ttsStatus !== 'idle' && (
          <button
            type="button"
            onClick={stopTts}
            aria-label="Stop playback"
            className="inline-flex h-7 w-7 items-center justify-center rounded-md border bg-background text-destructive hover:bg-destructive/10"
          >
            <LuSquare className="h-3 w-3" />
          </button>
        )}
      </div>
    </div>
  );
};
