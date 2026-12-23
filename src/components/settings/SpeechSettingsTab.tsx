import React, { useMemo, useState } from 'react';
import {
  LuCheck,
  LuCpu,
  LuGlobe,
  LuInfo,
  LuLanguages,
  LuPlay,
  LuPlus,
  LuSquare,
  LuTrash2,
  LuVolume2,
} from 'react-icons/lu';
import type { SpeechLanguageConfig, WorkspaceSettings } from '@/types/workspace';
import {
  COMMON_SPEECH_LANGUAGES,
  TTS_SPEED_OPTIONS,
  getConfiguredTtsLanguages,
  getSampleTextForLang,
  getVoicesForLang,
  normalizeLangCode,
} from '@/lib/tts';
import {
  TRANSLATION_LANGUAGES,
  hasChromeOnDeviceTranslator,
} from '@/lib/translate';
import { useTtsStore } from '@/store/useTtsStore';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import { SettingRow } from './SettingsShared';

interface SpeechSettingsTabProps {
  settings: WorkspaceSettings;
  onUpdateSettings: (next: WorkspaceSettings) => Promise<void>;
}

export const SpeechSettingsTab: React.FC<SpeechSettingsTabProps> = ({
  settings,
  onUpdateSettings,
}) => {
  const supported = useTtsStore((s) => s.supported);
  const voices = useTtsStore((s) => s.voices);
  const status = useTtsStore((s) => s.status);
  const activeLang = useTtsStore((s) => s.activeLang);
  const speakItems = useTtsStore((s) => s.speakItems);
  const stop = useTtsStore((s) => s.stop);

  const configured = useMemo(() => getConfiguredTtsLanguages(settings), [settings]);
  const rate = settings.ttsRate ?? 1;

  const [selectedPresetLang, setSelectedPresetLang] = useState('de-DE');
  const [customLangCode, setCustomLangCode] = useState('');
  const [customLangLabel, setCustomLangLabel] = useState('');

  const languageOptions = useMemo(() => {
    const byCode = new Map<string, { lang: string; label: string }>();
    for (const preset of COMMON_SPEECH_LANGUAGES) {
      byCode.set(normalizeLangCode(preset.lang), {
        lang: preset.lang,
        label: preset.label,
      });
    }
    for (const voice of voices) {
      const norm = normalizeLangCode(voice.lang);
      if (norm && !byCode.has(norm)) {
        byCode.set(norm, {
          lang: voice.lang,
          label: `${voice.lang} (${voice.name})`,
        });
      }
    }
    return Array.from(byCode.values());
  }, [voices]);

  const configuredCodes = useMemo(
    () => new Set(configured.map((item) => normalizeLangCode(item.lang))),
    [configured],
  );

  const saveLanguages = (nextLanguages: SpeechLanguageConfig[]) => {
    void onUpdateSettings({
      ...settings,
      ttsLanguages: nextLanguages,
    });
  };

  const handleAddLanguage = (lang: string, label: string) => {
    const cleanCode = lang.trim();
    const cleanLabel = label.trim() || cleanCode;
    if (!cleanCode) return;
    if (configuredCodes.has(normalizeLangCode(cleanCode))) return;
    saveLanguages([...configured, { lang: cleanCode, label: cleanLabel }]);
  };

  const handleRemoveLanguage = (lang: string) => {
    const norm = normalizeLangCode(lang);
    saveLanguages(configured.filter((item) => normalizeLangCode(item.lang) !== norm));
  };

  const handleVoiceChange = (lang: string, voiceUri: string) => {
    const norm = normalizeLangCode(lang);
    saveLanguages(
      configured.map((item) =>
        normalizeLangCode(item.lang) === norm
          ? { ...item, voiceUri: voiceUri || undefined }
          : item,
      ),
    );
  };

  const handleTestLanguage = (item: SpeechLanguageConfig) => {
    if (status !== 'idle' && activeLang === item.lang) {
      stop();
      return;
    }
    speakItems({
      lang: item.lang,
      label: item.label,
      voiceUri: item.voiceUri,
      rate,
      scope: 'note',
      items: [
        {
          label: `${item.label} preview`,
          text: getSampleTextForLang(item.lang, item.label),
        },
      ],
    });
  };

  const selectedOption =
    languageOptions.find((opt) => opt.lang === selectedPresetLang) ??
    languageOptions[0];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 pr-10 sm:pr-0">
        <h3 className="text-base font-semibold">Speech &amp; Translate</h3>
        <Badge variant="outline" className="text-[11px]">
          {voices.length} device {voices.length === 1 ? 'voice' : 'voices'} detected
        </Badge>
      </div>

      {!supported && (
        <div className="rounded-md border border-destructive/40 bg-destructive/10 p-3 text-xs text-destructive">
          Web Speech API is unavailable in this browser environment.
        </div>
      )}

      <SettingRow
        label="Default playback speed"
        description="Applied when starting Read Aloud from the note header or a section."
      >
        <select
          value={rate}
          onChange={(e) =>
            void onUpdateSettings({
              ...settings,
              ttsRate: Number(e.target.value),
            })
          }
          className="h-9 sm:h-8 w-full sm:w-auto rounded border bg-background px-2 text-xs"
        >
          {TTS_SPEED_OPTIONS.map((r) => (
            <option key={r} value={r}>
              {r}x
            </option>
          ))}
        </select>
      </SettingRow>

      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="text-sm font-medium">Read-Aloud Language Buttons</div>
            <div className="text-xs text-muted-foreground">
              Added languages appear as quick Listen buttons above every note.
            </div>
          </div>
        </div>

        {configured.length === 0 ? (
          <div className="rounded-md border border-dashed p-3 text-xs text-muted-foreground">
            No quick languages added yet. Add one below to show Listen buttons above your notes.
          </div>
        ) : (
          <div className="space-y-2">
            {configured.map((item) => {
              const matchingVoices = getVoicesForLang(voices, item.lang);
              const isTestingThis = status !== 'idle' && activeLang === item.lang;
              return (
                <div
                  key={item.lang}
                  className="rounded-md border bg-muted/15 p-3 space-y-2"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                      <LuVolume2 className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                      <span className="text-xs font-medium">{item.label}</span>
                      <Badge variant="outline" className="text-[10px]">
                        {item.lang}
                      </Badge>
                      {matchingVoices.length > 0 ? (
                        <Badge
                          variant="secondary"
                          className="text-[10px] gap-1 font-normal"
                        >
                          <LuCheck className="h-2.5 w-2.5" />
                          {matchingVoices.length}{' '}
                          {matchingVoices.length === 1 ? 'voice' : 'voices'} ready
                        </Badge>
                      ) : (
                        <Badge
                          variant="outline"
                          className="text-[10px] text-amber-600 dark:text-amber-400 border-amber-500/40 font-normal"
                        >
                          No device voice found
                        </Badge>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="h-8 sm:h-7 px-2.5 text-xs"
                        disabled={!supported}
                        onClick={() => handleTestLanguage(item)}
                      >
                        {isTestingThis ? (
                          <>
                            <LuSquare className="h-3 w-3" /> Stop
                          </>
                        ) : (
                          <>
                            <LuPlay className="h-3 w-3" /> Test
                          </>
                        )}
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        className="h-8 w-8 sm:h-7 sm:w-7 p-0 text-muted-foreground hover:text-destructive"
                        aria-label={`Remove ${item.label}`}
                        title={`Remove ${item.label}`}
                        onClick={() => handleRemoveLanguage(item.lang)}
                      >
                        <LuTrash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>

                  {matchingVoices.length > 0 && (
                    <div className="flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-2">
                      <span className="text-[11px] text-muted-foreground shrink-0">
                        Voice:
                      </span>
                      <select
                        value={item.voiceUri ?? ''}
                        onChange={(e) => handleVoiceChange(item.lang, e.target.value)}
                        className="h-8 w-full sm:flex-1 min-w-0 rounded border bg-background px-2 text-xs"
                      >
                        <option value="">Automatic best device voice</option>
                        {matchingVoices.map((v) => (
                          <option key={v.voiceURI} value={v.voiceURI}>
                            {v.name} ({v.lang})
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div className="rounded-md border bg-muted/20 p-3.5 space-y-3">
        <div className="text-xs font-medium">Add Language Button</div>
        <div className="flex flex-col sm:flex-row gap-2">
          <select
            value={selectedPresetLang}
            onChange={(e) => setSelectedPresetLang(e.target.value)}
            className="h-9 sm:h-8 w-full sm:flex-1 min-w-0 rounded border bg-background px-2 text-xs"
          >
            {languageOptions.map((opt) => (
              <option key={opt.lang} value={opt.lang}>
                {opt.label} ({opt.lang})
              </option>
            ))}
          </select>
          <Button
            type="button"
            size="sm"
            className="h-9 sm:h-8 w-full sm:w-auto shrink-0"
            disabled={
              !selectedOption ||
              configuredCodes.has(normalizeLangCode(selectedOption.lang))
            }
            onClick={() =>
              selectedOption &&
              handleAddLanguage(selectedOption.lang, selectedOption.label)
            }
          >
            <LuPlus className="h-3.5 w-3.5" />
            Add Language
          </Button>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {COMMON_SPEECH_LANGUAGES.slice(0, 6).map((preset) => {
            const added = configuredCodes.has(normalizeLangCode(preset.lang));
            return (
              <button
                key={preset.lang}
                type="button"
                disabled={added}
                onClick={() => handleAddLanguage(preset.lang, preset.label)}
                className={`inline-flex items-center gap-1 rounded border px-2 py-1 text-[11px] transition-colors ${
                  added
                    ? 'bg-accent/50 text-muted-foreground opacity-60 cursor-default'
                    : 'hover:bg-accent hover:text-accent-foreground'
                }`}
              >
                {added ? <LuCheck className="h-2.5 w-2.5" /> : <LuPlus className="h-2.5 w-2.5" />}
                {preset.label}
              </button>
            );
          })}
        </div>

        <div className="border-t pt-2.5 space-y-2">
          <div className="text-[11px] font-medium text-muted-foreground">
            Or add custom language tag (BCP-47)
          </div>
          <div className="flex flex-col sm:flex-row gap-2">
            <Input
              value={customLangCode}
              onChange={(e) => setCustomLangCode(e.target.value)}
              placeholder="Code (e.g. de-DE, fr-FR)"
              className="h-9 sm:h-8 w-full sm:w-40 text-xs"
            />
            <Input
              value={customLangLabel}
              onChange={(e) => setCustomLangLabel(e.target.value)}
              placeholder="Button label (e.g. Deutsch)"
              className="h-9 sm:h-8 w-full sm:flex-1 min-w-0 text-xs"
            />
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-9 sm:h-8 w-full sm:w-auto shrink-0"
              disabled={
                !customLangCode.trim() ||
                configuredCodes.has(normalizeLangCode(customLangCode))
              }
              onClick={() => {
                handleAddLanguage(customLangCode, customLangLabel);
                setCustomLangCode('');
                setCustomLangLabel('');
              }}
            >
              Add Custom
            </Button>
          </div>
        </div>

        <div className="flex items-start gap-2 text-[11px] text-muted-foreground leading-relaxed">
          <LuInfo className="h-3.5 w-3.5 mt-0.5 shrink-0" />
          <span>
            Lightweight browser synthesis uses the voices installed on your device or
            browser—no large offline packs are stored inside the workspace. If a language
            shows &ldquo;No device voice found&rdquo;, install its Speech voice in your OS
            or browser language settings and reopen this tab.
          </span>
        </div>
      </div>

      <div className="border-t pt-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <LuLanguages className="h-4 w-4 text-primary" />
            <h4 className="text-sm font-semibold">Select-to-Translate</h4>
          </div>
          {hasChromeOnDeviceTranslator() ? (
            <Badge variant="secondary" className="text-[10px] gap-1 font-normal">
              <LuCpu className="h-3 w-3" />
              On-device AI ready
            </Badge>
          ) : (
            <Badge variant="outline" className="text-[10px] gap-1 font-normal">
              <LuGlobe className="h-3 w-3" />
              Uses online fallback
            </Badge>
          )}
        </div>

        <SettingRow
          label="Default target language"
          description="Language used when you highlight text and click Translate."
        >
          <select
            value={settings.translationTargetLang ?? 'de'}
            onChange={(e) =>
              void onUpdateSettings({
                ...settings,
                translationTargetLang: e.target.value,
              })
            }
            className="h-9 sm:h-8 w-full sm:w-auto rounded border bg-background px-2 text-xs"
          >
            {TRANSLATION_LANGUAGES.map((lang) => (
              <option key={lang.code} value={lang.code}>
                {lang.label}
              </option>
            ))}
          </select>
        </SettingRow>

        <SettingRow
          label="Online translation & dictionary lookup"
          description="Tries Chrome's offline Translator first; when enabled, allows sending selected snippets for translation and single words for definitions & synonyms."
        >
          <Switch
            checked={settings.translationAllowOnlineFallback !== false}
            onCheckedChange={(checked) =>
              void onUpdateSettings({
                ...settings,
                translationAllowOnlineFallback: checked,
              })
            }
          />
        </SettingRow>
      </div>
    </div>
  );
};
