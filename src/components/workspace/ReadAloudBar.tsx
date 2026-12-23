import React, { useMemo, useState } from 'react';
import {
  LuBookOpen,
  LuFileText,
  LuInfo,
  LuPause,
  LuPlay,
  LuSettings2,
  LuSquare,
  LuTextSelect,
  LuVolume2,
  LuX,
} from 'react-icons/lu';
import type { Note, SpeechLanguageConfig } from '@/types/workspace';
import {
  TTS_SPEED_OPTIONS,
  buildNoteSpeechItems,
  buildSectionSpeechItems,
  getConfiguredTtsLanguages,
  splitSpeechChunks,
} from '@/lib/tts';
import { useWorkspaceStore } from '@/store/useWorkspaceStore';
import { type TtsScope, useTtsStore } from '@/store/useTtsStore';

interface ReadAloudBarProps {
  activeNote: Note;
}

export const ReadAloudBar: React.FC<ReadAloudBarProps> = ({ activeNote }) => {
  const settings = useWorkspaceStore((s) => s.settings);
  const notes = useWorkspaceStore((s) => s.notes);
  const sections = useWorkspaceStore((s) => s.sections);
  const openSettingsModal = useWorkspaceStore((s) => s.openSettingsModal);

  const supported = useTtsStore((s) => s.supported);
  const status = useTtsStore((s) => s.status);
  const activeLang = useTtsStore((s) => s.activeLang);
  const activeScope = useTtsStore((s) => s.activeScope);
  const activeLabel = useTtsStore((s) => s.activeLabel);
  const activeRate = useTtsStore((s) => s.activeRate);
  const chunkIndex = useTtsStore((s) => s.chunkIndex);
  const totalChunks = useTtsStore((s) => s.totalChunks);
  const error = useTtsStore((s) => s.error);
  const notice = useTtsStore((s) => s.notice);
  const selectedTextSnapshot = useTtsStore((s) => s.selectedTextSnapshot);
  const speakItems = useTtsStore((s) => s.speakItems);
  const togglePause = useTtsStore((s) => s.togglePause);
  const stop = useTtsStore((s) => s.stop);
  const setPlaybackRate = useTtsStore((s) => s.setPlaybackRate);
  const clearError = useTtsStore((s) => s.clearError);
  const clearNotice = useTtsStore((s) => s.clearNotice);

  const [selectedScope, setSelectedScope] = useState<'note' | 'section' | 'selection'>('note');

  const languages = useMemo(() => getConfiguredTtsLanguages(settings), [settings]);
  const hasSelection = selectedTextSnapshot.trim().length > 0;
  const effectiveScope: TtsScope =
    selectedScope === 'selection' && !hasSelection ? 'note' : selectedScope;

  const activeSection = useMemo(
    () => sections.find((s) => s.id === activeNote.sectionId && s.deletedAt === null),
    [sections, activeNote.sectionId],
  );

  const sectionNotes = useMemo(
    () =>
      notes.filter(
        (n) => n.sectionId === activeNote.sectionId && n.deletedAt === null,
      ),
    [notes, activeNote.sectionId],
  );

  const handleSpeakLanguage = (langCfg: SpeechLanguageConfig) => {
    if (
      status !== 'idle' &&
      activeLang === langCfg.lang &&
      activeScope === effectiveScope
    ) {
      togglePause();
      return;
    }

    const rate = settings.ttsRate ?? 1;
    let items;

    if (effectiveScope === 'selection' && hasSelection) {
      items = splitSpeechChunks(selectedTextSnapshot).map((text) => ({
        text,
        label: 'Selected text',
      }));
    } else if (effectiveScope === 'section') {
      items = buildSectionSpeechItems(
        activeSection?.name ?? 'Section',
        sectionNotes.length > 0 ? sectionNotes : [activeNote],
      );
    } else {
      items = buildNoteSpeechItems(activeNote.title, activeNote.contentText);
    }

    speakItems({
      lang: langCfg.lang,
      label: langCfg.label,
      voiceUri: langCfg.voiceUri,
      rate,
      scope: effectiveScope,
      items,
    });
  };

  const handleCycleSpeed = () => {
    const idx = TTS_SPEED_OPTIONS.findIndex((r) => r === activeRate);
    const next = TTS_SPEED_OPTIONS[(idx + 1) % TTS_SPEED_OPTIONS.length];
    setPlaybackRate(next);
  };

  if (!supported) return null;

  return (
    <div className="no-print mt-2.5 space-y-1.5">
      <div className="flex flex-wrap items-center gap-1.5">
        <div
          className="inline-flex items-center rounded-md border bg-muted/30 p-0.5 shrink-0"
          role="group"
          aria-label="Read aloud scope"
        >
          <button
            type="button"
            onClick={() => setSelectedScope('note')}
            title="Read current note aloud"
            className={`inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
              effectiveScope === 'note'
                ? 'bg-background text-foreground shadow-sm'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            <LuFileText className="h-3 w-3" />
            Note
          </button>
          <button
            type="button"
            onClick={() => setSelectedScope('section')}
            title={`Read all ${sectionNotes.length} notes in ${activeSection?.name ?? 'this section'}`}
            className={`inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
              effectiveScope === 'section'
                ? 'bg-background text-foreground shadow-sm'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            <LuBookOpen className="h-3 w-3" />
            Section ({sectionNotes.length})
          </button>
          {hasSelection && (
            <button
              type="button"
              onClick={() => setSelectedScope('selection')}
              title="Read selected text aloud"
              className={`inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
                effectiveScope === 'selection'
                  ? 'bg-primary text-primary-foreground shadow-sm'
                  : 'text-primary hover:bg-primary/10'
              }`}
            >
              <LuTextSelect className="h-3 w-3" />
              Selection
            </button>
          )}
        </div>

        <span className="h-4 w-px bg-border shrink-0" aria-hidden="true" />

        {languages.length === 0 ? (
          <button
            type="button"
            onClick={() => openSettingsModal('speech')}
            className="inline-flex h-7 items-center gap-1.5 rounded-md border border-dashed px-2.5 text-xs text-muted-foreground hover:bg-accent hover:text-foreground shrink-0"
          >
            <LuVolume2 className="h-3.5 w-3.5" />
            Add Speech Language
          </button>
        ) : (
          languages.map((langCfg) => {
            const isActive =
              status !== 'idle' &&
              activeLang === langCfg.lang &&
              activeScope === effectiveScope;
            return (
              <button
                key={langCfg.lang}
                type="button"
                onClick={() => handleSpeakLanguage(langCfg)}
                title={`Read ${effectiveScope} aloud in ${langCfg.label} (${langCfg.lang})`}
                className={`inline-flex h-7 items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium transition-colors shrink-0 ${
                  isActive
                    ? 'border-primary bg-primary text-primary-foreground'
                    : 'bg-background hover:bg-accent hover:text-accent-foreground'
                }`}
              >
                {isActive ? (
                  status === 'playing' ? (
                    <LuPause className="h-3 w-3" />
                  ) : (
                    <LuPlay className="h-3 w-3" />
                  )
                ) : (
                  <LuVolume2 className="h-3.5 w-3.5" />
                )}
                <span>{langCfg.label}</span>
              </button>
            );
          })
        )}

        <button
          type="button"
          onClick={() => openSettingsModal('speech')}
          title="Configure speech languages and voices in Settings"
          aria-label="Configure speech languages"
          className="inline-flex h-7 w-7 items-center justify-center rounded-md border bg-background text-muted-foreground hover:bg-accent hover:text-foreground shrink-0"
        >
          <LuSettings2 className="h-3.5 w-3.5" />
        </button>
      </div>

      {status !== 'idle' && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border bg-muted/30 px-2.5 py-1.5 text-xs">
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <LuVolume2 className="h-3.5 w-3.5 text-primary shrink-0" />
            <span className="truncate font-medium">
              {status === 'paused' ? 'Paused · ' : ''}
              {activeLabel}
            </span>
            {totalChunks > 1 && (
              <span className="shrink-0 text-[11px] text-muted-foreground">
                ({chunkIndex + 1}/{totalChunks})
              </span>
            )}
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={handleCycleSpeed}
              title="Cycle speech playback speed"
              className="rounded border bg-background px-1.5 py-0.5 text-[11px] font-medium hover:bg-accent"
            >
              {activeRate}x
            </button>
            <button
              type="button"
              onClick={togglePause}
              aria-label={status === 'playing' ? 'Pause playback' : 'Resume playback'}
              className="inline-flex h-6 items-center gap-1 rounded border bg-background px-2 text-[11px] hover:bg-accent"
            >
              {status === 'playing' ? (
                <>
                  <LuPause className="h-3 w-3" /> Pause
                </>
              ) : (
                <>
                  <LuPlay className="h-3 w-3" /> Resume
                </>
              )}
            </button>
            <button
              type="button"
              onClick={stop}
              aria-label="Stop playback"
              className="inline-flex h-6 items-center gap-1 rounded border bg-background px-2 text-[11px] text-destructive hover:bg-destructive/10"
            >
              <LuSquare className="h-3 w-3" /> Stop
            </button>
          </div>
        </div>
      )}

      {notice && !error && (
        <div
          role="status"
          className="flex items-center justify-between gap-2 rounded-md border bg-muted/40 px-2.5 py-1.5 text-xs text-muted-foreground"
        >
          <span className="flex items-center gap-1.5 min-w-0">
            <LuInfo className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">{notice}</span>
          </span>
          <button
            type="button"
            onClick={clearNotice}
            aria-label="Dismiss speech notice"
            className="shrink-0 rounded p-0.5 hover:bg-accent"
          >
            <LuX className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="flex items-center justify-between gap-2 rounded-md border border-destructive/40 bg-destructive/10 px-2.5 py-1.5 text-xs text-destructive"
        >
          <span className="min-w-0 truncate">{error}</span>
          <button
            type="button"
            onClick={clearError}
            aria-label="Dismiss speech error"
            className="shrink-0 rounded p-0.5 hover:bg-destructive/20"
          >
            <LuX className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </div>
  );
};
