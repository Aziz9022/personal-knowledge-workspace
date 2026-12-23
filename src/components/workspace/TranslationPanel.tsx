import React, { useState } from 'react';
import {
  LuArrowRight,
  LuCheck,
  LuCopy,
  LuCpu,
  LuGlobe,
  LuLanguages,
  LuLoaderCircle,
  LuReplace,
  LuVolume2,
  LuX,
} from 'react-icons/lu';
import {
  TRANSLATION_LANGUAGES,
  getTranslationLabel,
  getTranslationTtsLang,
} from '@/lib/translate';
import { splitSpeechChunks } from '@/lib/tts';
import { useWorkspaceStore } from '@/store/useWorkspaceStore';
import { useTtsStore } from '@/store/useTtsStore';
import { useTranslateStore } from '@/store/useTranslateStore';

export const TranslationPanel: React.FC = () => {
  const settings = useWorkspaceStore((s) => s.settings);
  const open = useTranslateStore((s) => s.open);
  const sourceText = useTranslateStore((s) => s.sourceText);
  const sourceLang = useTranslateStore((s) => s.sourceLang);
  const targetLang = useTranslateStore((s) => s.targetLang);
  const translatedText = useTranslateStore((s) => s.translatedText);
  const detectedSourceLang = useTranslateStore((s) => s.detectedSourceLang);
  const engineUsed = useTranslateStore((s) => s.engineUsed);
  const loading = useTranslateStore((s) => s.loading);
  const error = useTranslateStore((s) => s.error);
  const setSourceLang = useTranslateStore((s) => s.setSourceLang);
  const setTargetLang = useTranslateStore((s) => s.setTargetLang);
  const replaceSelection = useTranslateStore((s) => s.replaceSelection);
  const close = useTranslateStore((s) => s.close);

  const speakItems = useTtsStore((s) => s.speakItems);
  const [copied, setCopied] = useState(false);

  if (!open) return null;

  const allowOnlineFallback = settings.translationAllowOnlineFallback !== false;

  const handleCopy = async () => {
    if (!translatedText) return;
    try {
      await navigator.clipboard.writeText(translatedText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard unavailable
    }
  };

  const handleSpeakTranslation = () => {
    if (!translatedText.trim()) return;
    const ttsLang = getTranslationTtsLang(targetLang);
    const label = getTranslationLabel(targetLang);
    const chunks = splitSpeechChunks(translatedText).map((text) => ({
      text,
      label: `Translation (${label})`,
    }));
    speakItems({
      lang: ttsLang,
      label,
      rate: settings.ttsRate ?? 1,
      scope: 'selection',
      items: chunks,
    });
  };

  const handleReplace = () => {
    if (!translatedText.trim()) return;
    if (replaceSelection(translatedText)) {
      close();
    }
  };

  return (
    <div
      role="region"
      aria-label="Selection translation"
      className="rounded-md border bg-card p-3 shadow-sm space-y-2.5 text-xs"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5 min-w-0">
          <LuLanguages className="h-3.5 w-3.5 text-primary shrink-0" />
          <span className="font-semibold">Translate</span>

          <select
            aria-label="Source language"
            value={sourceLang}
            onChange={(e) => void setSourceLang(e.target.value, allowOnlineFallback)}
            className="h-7 rounded border bg-background px-1.5 text-[11px] max-w-[130px]"
          >
            <option value="auto">
              Auto
              {detectedSourceLang ? ` (${detectedSourceLang.toUpperCase()})` : ''}
            </option>
            {TRANSLATION_LANGUAGES.map((lang) => (
              <option key={lang.code} value={lang.code}>
                {lang.label}
              </option>
            ))}
          </select>

          <LuArrowRight className="h-3 w-3 text-muted-foreground shrink-0" />

          <select
            aria-label="Target language"
            value={targetLang}
            onChange={(e) => void setTargetLang(e.target.value, allowOnlineFallback)}
            className="h-7 rounded border bg-background px-1.5 text-[11px] max-w-[145px]"
          >
            {TRANSLATION_LANGUAGES.map((lang) => (
              <option key={lang.code} value={lang.code}>
                {lang.label}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {engineUsed && (
            <span className="inline-flex items-center gap-1 rounded border bg-muted/40 px-1.5 py-0.5 text-[10px] text-muted-foreground">
              {engineUsed === 'on-device' ? (
                <>
                  <LuCpu className="h-2.5 w-2.5" /> On-device
                </>
              ) : (
                <>
                  <LuGlobe className="h-2.5 w-2.5" /> Online
                </>
              )}
            </span>
          )}
          <button
            type="button"
            onClick={close}
            aria-label="Close translation"
            className="rounded p-1 text-muted-foreground hover:bg-accent hover:text-foreground"
          >
            <LuX className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <div className="rounded border bg-muted/20 px-2.5 py-1.5 text-[11px] text-muted-foreground line-clamp-2">
        {sourceText}
      </div>

      {loading ? (
        <div className="flex items-center gap-2 py-2 text-muted-foreground">
          <LuLoaderCircle className="h-3.5 w-3.5 animate-spin" />
          <span>Translating…</span>
        </div>
      ) : error ? (
        <div
          role="alert"
          className="rounded border border-destructive/40 bg-destructive/10 px-2.5 py-2 text-[11px] text-destructive"
        >
          {error}
        </div>
      ) : (
        <div className="space-y-2">
          <div className="rounded border bg-background px-2.5 py-2 text-xs leading-relaxed whitespace-pre-wrap select-text">
            {translatedText}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={handleSpeakTranslation}
              className="inline-flex h-7 items-center gap-1 rounded border bg-background px-2.5 text-[11px] font-medium hover:bg-accent"
            >
              <LuVolume2 className="h-3 w-3" /> Speak Translation
            </button>
            <button
              type="button"
              onClick={() => void handleCopy()}
              className="inline-flex h-7 items-center gap-1 rounded border bg-background px-2.5 text-[11px] font-medium hover:bg-accent"
            >
              {copied ? (
                <>
                  <LuCheck className="h-3 w-3 text-emerald-600" /> Copied
                </>
              ) : (
                <>
                  <LuCopy className="h-3 w-3" /> Copy
                </>
              )}
            </button>
            <button
              type="button"
              onClick={handleReplace}
              className="inline-flex h-7 items-center gap-1 rounded border bg-background px-2.5 text-[11px] font-medium hover:bg-accent"
            >
              <LuReplace className="h-3 w-3" /> Replace Selection
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
