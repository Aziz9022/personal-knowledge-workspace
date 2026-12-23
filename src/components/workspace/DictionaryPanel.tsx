import React, { useState } from 'react';
import {
  LuBookA,
  LuCheck,
  LuLoaderCircle,
  LuSearch,
  LuVolume2,
  LuX,
} from 'react-icons/lu';
import { launchGoogleSearch } from '@/lib/dictionary';
import { getTranslationTtsLang } from '@/lib/translate';
import { getConfiguredTtsLanguages, splitSpeechChunks } from '@/lib/tts';
import { useWorkspaceStore } from '@/store/useWorkspaceStore';
import { useTtsStore } from '@/store/useTtsStore';
import { useTranslateStore } from '@/store/useTranslateStore';
import { useDictionaryStore } from '@/store/useDictionaryStore';

export const DictionaryPanel: React.FC = () => {
  const settings = useWorkspaceStore((s) => s.settings);
  const open = useDictionaryStore((s) => s.open);
  const query = useDictionaryStore((s) => s.query);
  const word = useDictionaryStore((s) => s.word);
  const phonetic = useDictionaryStore((s) => s.phonetic);
  const languageCode = useDictionaryStore((s) => s.languageCode);
  const meanings = useDictionaryStore((s) => s.meanings);
  const synonyms = useDictionaryStore((s) => s.synonyms);
  const antonyms = useDictionaryStore((s) => s.antonyms);
  const loading = useDictionaryStore((s) => s.loading);
  const error = useDictionaryStore((s) => s.error);
  const close = useDictionaryStore((s) => s.close);

  const speakItems = useTtsStore((s) => s.speakItems);
  const replaceSelection = useTranslateStore((s) => s.replaceSelection);
  const [copiedSyn, setCopiedSyn] = useState<string | null>(null);
  const [searchOfflineMsg, setSearchOfflineMsg] = useState<string | null>(null);

  if (!open) return null;

  const handleSpeakWord = () => {
    const text = word || query;
    if (!text) return;
    const primary = getConfiguredTtsLanguages(settings)[0] ?? {
      lang: 'en-US',
      label: 'English',
    };
    const lang = languageCode ? getTranslationTtsLang(languageCode) : primary.lang;
    speakItems({
      lang,
      label: languageCode ? languageCode.toUpperCase() : primary.label,
      voiceUri: lang === primary.lang ? primary.voiceUri : undefined,
      rate: settings.ttsRate ?? 1,
      scope: 'selection',
      items: splitSpeechChunks(text).map((chunk) => ({
        text: chunk,
        label: text,
      })),
    });
  };

  const handleGoogleSearch = () => {
    const res = launchGoogleSearch(word || query);
    if (!res.ok) {
      setSearchOfflineMsg(res.error);
      return;
    }
    setSearchOfflineMsg(null);
  };

  const handlePickSynonym = async (syn: string) => {
    if (replaceSelection(syn)) {
      close();
      return;
    }
    try {
      await navigator.clipboard.writeText(syn);
      setCopiedSyn(syn);
      window.setTimeout(() => setCopiedSyn(null), 1200);
    } catch {
      // Ignore clipboard restriction
    }
  };

  return (
    <div
      role="region"
      aria-label="Word dictionary and synonyms"
      className="rounded-md border bg-card p-3 shadow-sm space-y-2.5 text-xs"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5 min-w-0">
          <LuBookA className="h-3.5 w-3.5 text-primary shrink-0" />
          <span className="font-semibold text-sm">{word || query}</span>
          {phonetic && (
            <span className="text-[11px] text-muted-foreground">{phonetic}</span>
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={handleSpeakWord}
            title="Pronounce word"
            aria-label="Pronounce word"
            className="inline-flex h-7 items-center gap-1 rounded border bg-background px-2 text-[11px] hover:bg-accent"
          >
            <LuVolume2 className="h-3 w-3" /> Speak
          </button>
          <button
            type="button"
            onClick={handleGoogleSearch}
            title={`Search "${word || query}" on Google`}
            aria-label="Search on Google"
            className="inline-flex h-7 items-center gap-1 rounded border bg-background px-2 text-[11px] hover:bg-accent"
          >
            <LuSearch className="h-3 w-3" /> Google
          </button>
          <button
            type="button"
            onClick={close}
            aria-label="Close dictionary"
            className="rounded p-1 text-muted-foreground hover:bg-accent hover:text-foreground"
          >
            <LuX className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {searchOfflineMsg && (
        <div
          role="alert"
          className="rounded border border-destructive/40 bg-destructive/10 px-2.5 py-1.5 text-[11px] text-destructive"
        >
          {searchOfflineMsg}
        </div>
      )}

      {loading ? (
        <div className="flex items-center gap-2 py-2 text-muted-foreground">
          <LuLoaderCircle className="h-3.5 w-3.5 animate-spin" />
          <span>Looking up definitions &amp; synonyms…</span>
        </div>
      ) : error ? (
        <div
          role="alert"
          className="rounded border border-destructive/40 bg-destructive/10 px-2.5 py-2 text-[11px] text-destructive flex flex-wrap items-center justify-between gap-2"
        >
          <span>{error}</span>
          <button
            type="button"
            onClick={handleGoogleSearch}
            className="inline-flex h-6 items-center gap-1 rounded border border-destructive/30 bg-background px-2 text-[11px] font-medium text-foreground hover:bg-accent"
          >
            <LuSearch className="h-3 w-3" /> Search online on Google
          </button>
        </div>
      ) : (
        <div className="space-y-2.5">
          {meanings.length > 0 && (
            <div className="space-y-2">
              {meanings.map((meaning, idx) => (
                <div key={`${meaning.languageCode ?? 'en'}-${meaning.partOfSpeech}-${idx}`} className="space-y-1">
                  <div className="text-[11px] font-semibold italic text-primary">
                    {meaning.language && meaning.languageCode !== 'en'
                      ? `${meaning.language} · ${meaning.partOfSpeech}`
                      : meaning.partOfSpeech}
                  </div>
                  <ul className="list-disc pl-4 space-y-1 text-xs leading-relaxed">
                    {meaning.definitions.map((d, dIdx) => (
                      <li key={dIdx}>
                        <span>{d.definition}</span>
                        {d.example && (
                          <div className="text-[11px] text-muted-foreground italic mt-0.5">
                            &ldquo;{d.example}&rdquo;
                            {d.translation && (
                              <span className="not-italic"> — {d.translation}</span>
                            )}
                          </div>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          )}

          {synonyms.length > 0 && (
            <div className="space-y-1 border-t pt-2">
              <div className="text-[11px] font-medium text-muted-foreground">
                Synonyms (click to replace or copy)
              </div>
              <div className="flex flex-wrap gap-1.5">
                {synonyms.map((syn) => (
                  <button
                    key={syn}
                    type="button"
                    onClick={() => void handlePickSynonym(syn)}
                    className="inline-flex items-center gap-1 rounded-md border bg-muted/30 px-2 py-0.5 text-[11px] hover:bg-primary/10 hover:border-primary/40 hover:text-primary transition-colors"
                  >
                    {copiedSyn === syn && (
                      <LuCheck className="h-2.5 w-2.5 text-emerald-600" />
                    )}
                    {syn}
                  </button>
                ))}
              </div>
            </div>
          )}

          {antonyms.length > 0 && (
            <div className="space-y-1 border-t pt-2">
              <div className="text-[11px] font-medium text-muted-foreground">
                Antonyms
              </div>
              <div className="flex flex-wrap gap-1.5">
                {antonyms.map((ant) => (
                  <span
                    key={ant}
                    className="inline-flex items-center rounded-md border bg-muted/20 px-2 py-0.5 text-[11px] text-muted-foreground"
                  >
                    {ant}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
