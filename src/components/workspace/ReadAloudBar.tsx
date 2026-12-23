import React, { useMemo, useState } from 'react';
import {
  LuBookA,
  LuBookOpen,
  LuInfo,
  LuLanguages,
  LuPause,
  LuPlay,
  LuSearch,
  LuSettings2,
  LuSpellCheck,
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
import { launchGoogleSearch } from '@/lib/dictionary';
import { useWorkspaceStore } from '@/store/useWorkspaceStore';
import { type TtsScope, useTtsStore } from '@/store/useTtsStore';
import { useTranslateStore } from '@/store/useTranslateStore';
import { useDictionaryStore } from '@/store/useDictionaryStore';
import { useGrammarStore } from '@/store/useGrammarStore';
import { TranslationPanel } from './TranslationPanel';
import { DictionaryPanel } from './DictionaryPanel';
import { GrammarPanel } from './GrammarPanel';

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
  const translateOpen = useTranslateStore((s) => s.open);
  const openAndTranslate = useTranslateStore((s) => s.openAndTranslate);
  const closeTranslate = useTranslateStore((s) => s.close);
  const dictionaryOpen = useDictionaryStore((s) => s.open);
  const lookupDictionary = useDictionaryStore((s) => s.lookup);
  const closeDictionary = useDictionaryStore((s) => s.close);
  const grammarOpen = useGrammarStore((s) => s.open);
  const runGrammarCheck = useGrammarStore((s) => s.runCheck);
  const closeGrammar = useGrammarStore((s) => s.close);
  const [searchError, setSearchError] = useState<string | null>(null);
  const grammarFeatureEnabled =
    settings.proofreadingEnabled !== false && settings.grammarCheck !== false;

  const languages = useMemo(() => getConfiguredTtsLanguages(settings), [settings]);
  const [selectedLangCode, setSelectedLangCode] = useState<string | null>(null);

  const currentLangCfg: SpeechLanguageConfig = useMemo(() => {
    if (selectedLangCode) {
      const matched = languages.find((l) => l.lang === selectedLangCode);
      if (matched) return matched;
    }
    return languages[0] ?? { lang: 'en-US', label: 'English' };
  }, [languages, selectedLangCode]);

  const hasSelection = selectedTextSnapshot.trim().length > 0;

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

  const playScope = async (scope: TtsScope, langCfg: SpeechLanguageConfig = currentLangCfg) => {
    if (
      status !== 'idle' &&
      activeScope === scope &&
      activeLang === langCfg.lang
    ) {
      togglePause();
      return;
    }

    const rate = settings.ttsRate ?? 1;
    let items;

    if (scope === 'selection') {
      if (!hasSelection) return;
      items = splitSpeechChunks(selectedTextSnapshot).map((text) => ({
        text,
        label: 'Selected text',
      }));
    } else if (scope === 'section') {
      const targetNotes = sectionNotes.length > 0 ? sectionNotes : [activeNote];
      const hydratedNotes = targetNotes.some((n) => !n.contentJson)
        ? await useWorkspaceStore
            .getState()
            .hydrateNotesByIds(targetNotes.map((n) => n.id))
        : targetNotes;
      items = buildSectionSpeechItems(
        activeSection?.name ?? 'Section',
        hydratedNotes,
      );
    } else {
      items = buildNoteSpeechItems(activeNote.title, activeNote.contentText);
    }

    speakItems({
      lang: langCfg.lang,
      label: langCfg.label,
      voiceUri: langCfg.voiceUri,
      rate,
      scope,
      items,
    });
  };

  const handleLanguageClick = (langCfg: SpeechLanguageConfig) => {
    setSelectedLangCode(langCfg.lang);
    const targetScope: TtsScope = activeScope ?? 'note';
    playScope(targetScope, langCfg);
  };

  const handleCycleSpeed = () => {
    const idx = TTS_SPEED_OPTIONS.findIndex((r) => r === activeRate);
    const next = TTS_SPEED_OPTIONS[(idx + 1) % TTS_SPEED_OPTIONS.length];
    setPlaybackRate(next);
  };

  if (!supported) return null;

  const isPlayingNote = status !== 'idle' && activeScope === 'note';
  const isPlayingSection = status !== 'idle' && activeScope === 'section';
  const isPlayingSelection = status !== 'idle' && activeScope === 'selection';

  return (
    <div className="no-print space-y-1.5">
      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={() => playScope('note')}
          title={`Read entire note aloud (${currentLangCfg.label})`}
          className={`inline-flex h-7 items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium transition-colors shrink-0 ${
            isPlayingNote
              ? 'border-primary bg-primary text-primary-foreground'
              : 'bg-primary/10 border-primary/30 text-primary hover:bg-primary/15'
          }`}
        >
          {isPlayingNote && status === 'playing' ? (
            <LuPause className="h-3.5 w-3.5" />
          ) : (
            <LuPlay className="h-3.5 w-3.5" />
          )}
          <span>{isPlayingNote && status === 'paused' ? 'Resume Note' : isPlayingNote ? 'Pause Note' : 'Play Note'}</span>
        </button>

        <button
          type="button"
          onClick={() => playScope('section')}
          title={`Read all ${sectionNotes.length} notes in ${activeSection?.name ?? 'this section'} (${currentLangCfg.label})`}
          className={`inline-flex h-7 items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium transition-colors shrink-0 ${
            isPlayingSection
              ? 'border-primary bg-primary text-primary-foreground'
              : 'bg-background hover:bg-accent hover:text-accent-foreground'
          }`}
        >
          {isPlayingSection && status === 'playing' ? (
            <LuPause className="h-3.5 w-3.5" />
          ) : (
            <LuBookOpen className="h-3.5 w-3.5" />
          )}
          <span>
            {isPlayingSection
              ? status === 'paused'
                ? 'Resume Section'
                : 'Pause Section'
              : `Play Section (${sectionNotes.length})`}
          </span>
        </button>

        {hasSelection && (
          <>
            <button
              type="button"
              onClick={() => playScope('selection')}
              title={`Read selected text aloud (${currentLangCfg.label})`}
              className={`inline-flex h-7 items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium transition-colors shrink-0 ${
                isPlayingSelection
                  ? 'border-primary bg-primary text-primary-foreground'
                  : 'border-primary/40 bg-background text-primary hover:bg-primary/10'
              }`}
            >
              {isPlayingSelection && status === 'playing' ? (
                <LuPause className="h-3.5 w-3.5" />
              ) : (
                <LuTextSelect className="h-3.5 w-3.5" />
              )}
              <span>
                {isPlayingSelection && status === 'playing'
                  ? 'Pause Selection'
                  : 'Read Selection'}
              </span>
            </button>
            <button
              type="button"
              onClick={() => {
                if (translateOpen) {
                  closeTranslate();
                } else {
                  closeDictionary();
                  void openAndTranslate({
                    text: selectedTextSnapshot,
                    targetLang: settings.translationTargetLang ?? 'de',
                    allowOnlineFallback:
                      settings.translationAllowOnlineFallback !== false,
                  });
                }
              }}
              title="Translate selected text"
              className={`inline-flex h-7 items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium transition-colors shrink-0 ${
                translateOpen
                  ? 'border-primary bg-primary text-primary-foreground'
                  : 'border-primary/40 bg-background text-primary hover:bg-primary/10'
              }`}
            >
              <LuLanguages className="h-3.5 w-3.5" />
              <span>Translate</span>
            </button>
            <button
              type="button"
              onClick={() => {
                if (dictionaryOpen) {
                  closeDictionary();
                } else {
                  closeTranslate();
                  void lookupDictionary(
                    selectedTextSnapshot,
                    settings.translationAllowOnlineFallback !== false,
                  );
                }
              }}
              title="Look up word definition & synonyms"
              className={`inline-flex h-7 items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium transition-colors shrink-0 ${
                dictionaryOpen
                  ? 'border-primary bg-primary text-primary-foreground'
                  : 'border-primary/40 bg-background text-primary hover:bg-primary/10'
              }`}
            >
              <LuBookA className="h-3.5 w-3.5" />
              <span>Define</span>
            </button>
            <button
              type="button"
              onClick={() => {
                const res = launchGoogleSearch(selectedTextSnapshot);
                setSearchError(res.ok ? null : res.error);
              }}
              title="Search selected text on Google"
              className="inline-flex h-7 items-center gap-1.5 rounded-md border border-primary/40 bg-background px-2.5 text-xs font-medium text-primary hover:bg-primary/10 transition-colors shrink-0"
            >
              <LuSearch className="h-3.5 w-3.5" />
              <span>Search</span>
            </button>
          </>
        )}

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
            const isSelected = currentLangCfg.lang === langCfg.lang;
            const isSpeakingThis = status !== 'idle' && activeLang === langCfg.lang;
            return (
              <button
                key={langCfg.lang}
                type="button"
                onClick={() => handleLanguageClick(langCfg)}
                title={`Read aloud in ${langCfg.label} (${langCfg.lang})`}
                className={`inline-flex h-7 items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium transition-colors shrink-0 ${
                  isSpeakingThis
                    ? 'border-primary bg-primary text-primary-foreground'
                    : isSelected
                      ? 'border-primary/40 bg-accent text-accent-foreground'
                      : 'bg-background text-muted-foreground hover:bg-accent hover:text-foreground'
                }`}
              >
                <LuVolume2 className="h-3.5 w-3.5" />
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

        {grammarFeatureEnabled && (
          <button
            type="button"
            onClick={() => {
              if (grammarOpen) {
                closeGrammar();
              } else {
                closeTranslate();
                closeDictionary();
                void runGrammarCheck(
                  activeNote.contentText,
                  settings.translationAllowOnlineFallback !== false,
                );
              }
            }}
            title="Check note spelling, grammar & punctuation"
            aria-label="Check grammar and spelling"
            className={`inline-flex h-7 items-center gap-1 rounded-md border px-2 text-xs font-medium transition-colors shrink-0 ${
              grammarOpen
                ? 'border-primary bg-primary text-primary-foreground'
                : 'bg-background text-muted-foreground hover:bg-accent hover:text-foreground'
            }`}
          >
            <LuSpellCheck className="h-3.5 w-3.5" />
            <span>Grammar</span>
          </button>
        )}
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

      {searchError && (
        <div
          role="alert"
          className="flex items-center justify-between gap-2 rounded-md border border-destructive/40 bg-destructive/10 px-2.5 py-1.5 text-xs text-destructive"
        >
          <span className="min-w-0 truncate">{searchError}</span>
          <button
            type="button"
            onClick={() => setSearchError(null)}
            aria-label="Dismiss search alert"
            className="shrink-0 rounded p-0.5 hover:bg-destructive/20"
          >
            <LuX className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      <TranslationPanel />
      <DictionaryPanel />
      {grammarFeatureEnabled && <GrammarPanel noteText={activeNote.contentText} />}
    </div>
  );
};
