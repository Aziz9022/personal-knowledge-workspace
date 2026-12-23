export interface TranslationLanguageOption {
  code: string;
  label: string;
  ttsLang: string;
}

export const TRANSLATION_LANGUAGES: TranslationLanguageOption[] = [
  { code: 'en', label: 'English', ttsLang: 'en-US' },
  { code: 'de', label: 'German (Deutsch)', ttsLang: 'de-DE' },
  { code: 'fr', label: 'French (Français)', ttsLang: 'fr-FR' },
  { code: 'es', label: 'Spanish (Español)', ttsLang: 'es-ES' },
  { code: 'it', label: 'Italian (Italiano)', ttsLang: 'it-IT' },
  { code: 'pt', label: 'Portuguese (Português)', ttsLang: 'pt-BR' },
  { code: 'hi', label: 'Hindi', ttsLang: 'hi-IN' },
  { code: 'ja', label: 'Japanese', ttsLang: 'ja-JP' },
  { code: 'zh-CN', label: 'Chinese', ttsLang: 'zh-CN' },
  { code: 'ko', label: 'Korean', ttsLang: 'ko-KR' },
  { code: 'ar', label: 'Arabic', ttsLang: 'ar-SA' },
  { code: 'nl', label: 'Dutch (Nederlands)', ttsLang: 'nl-NL' },
  { code: 'pl', label: 'Polish (Polski)', ttsLang: 'pl-PL' },
  { code: 'tr', label: 'Turkish (Türkçe)', ttsLang: 'tr-TR' },
  { code: 'ru', label: 'Russian', ttsLang: 'ru-RU' },
];

export type TranslationEngineUsed = 'on-device' | 'online';

export interface TranslationResult {
  translatedText: string;
  detectedSourceLang: string;
  engine: TranslationEngineUsed;
}

interface ChromeTranslatorInstance {
  translate: (text: string) => Promise<string>;
  destroy?: () => void;
}

interface ChromeTranslatorStatic {
  availability?: (opts: {
    sourceLanguage: string;
    targetLanguage: string;
  }) => Promise<'available' | 'downloadable' | 'downloading' | 'unavailable'>;
  create: (opts: {
    sourceLanguage: string;
    targetLanguage: string;
  }) => Promise<ChromeTranslatorInstance>;
}

interface ChromeLanguageDetectorStatic {
  availability?: () => Promise<'available' | 'downloadable' | 'downloading' | 'unavailable'>;
  create: () => Promise<{
    detect: (
      text: string,
    ) => Promise<Array<{ detectedLanguage: string; confidence: number }>>;
    destroy?: () => void;
  }>;
}

function withTimeout<T>(promise: Promise<T>, ms: number, fallback: T): Promise<T> {
  return new Promise((resolve) => {
    const timer = globalThis.setTimeout(() => resolve(fallback), ms);
    promise
      .then((val) => {
        globalThis.clearTimeout(timer);
        resolve(val);
      })
      .catch(() => {
        globalThis.clearTimeout(timer);
        resolve(fallback);
      });
  });
}

export function getTranslationTtsLang(code: string): string {
  const base = code.trim().toLowerCase();
  const match = TRANSLATION_LANGUAGES.find(
    (l) => l.code.toLowerCase() === base || l.code.split('-')[0].toLowerCase() === base,
  );
  return match?.ttsLang ?? code;
}

export function getTranslationLabel(code: string): string {
  const match = TRANSLATION_LANGUAGES.find(
    (l) => l.code.toLowerCase() === code.trim().toLowerCase(),
  );
  return match?.label ?? code;
}

export function hasChromeOnDeviceTranslator(): boolean {
  const g = globalThis as unknown as { Translator?: ChromeTranslatorStatic };
  return typeof g.Translator?.create === 'function';
}

export async function detectSourceLanguage(
  text: string,
  targetLang: string,
): Promise<string> {
  const g = globalThis as unknown as {
    LanguageDetector?: ChromeLanguageDetectorStatic;
  };
  if (typeof g.LanguageDetector?.create === 'function') {
    try {
      const avail =
        typeof g.LanguageDetector.availability === 'function'
          ? await withTimeout(g.LanguageDetector.availability(), 600, 'unavailable')
          : 'available';
      if (avail === 'available') {
        const detected = await withTimeout(
          (async () => {
            const detector = await g.LanguageDetector!.create();
            try {
              const results = await detector.detect(text.slice(0, 500));
              return results[0]?.detectedLanguage ?? null;
            } finally {
              detector.destroy?.();
            }
          })(),
          1200,
          null,
        );
        if (detected && detected !== 'und') {
          return detected.split('-')[0].toLowerCase();
        }
      }
    } catch {
      // Fallback to script heuristic below
    }
  }

  // Lightweight script & character fallback heuristic
  if (/[\u0900-\u097F]/.test(text)) return 'hi';
  if (/[\u0600-\u06FF]/.test(text)) return 'ar';
  if (/[\u3040-\u30FF]/.test(text)) return 'ja';
  if (/[\uAC00-\uD7AF]/.test(text)) return 'ko';
  if (/[\u4E00-\u9FFF]/.test(text)) return 'zh-CN';
  if (/[\u0400-\u04FF]/.test(text)) return 'ru';
  if (/[äöüßÄÖÜ]/.test(text)) return 'de';
  if (/[éèêëàâçùûîïœ]/i.test(text)) return 'fr';
  if (/[ñ¿¡]/i.test(text)) return 'es';

  return targetLang === 'en' ? 'de' : 'en';
}

export function splitTranslateChunks(text: string, maxLen = 420): string[] {
  const normalized = text.replace(/\r\n/g, '\n').trim();
  if (!normalized) return [];
  if (normalized.length <= maxLen) return [normalized];

  const lines = normalized.split(/\n+/);
  const chunks: string[] = [];

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    if (trimmed.length <= maxLen) {
      chunks.push(trimmed);
      continue;
    }

    const sentences = trimmed.split(/(?<=[.!?।。！？])\s+/);
    let buf = '';
    for (const sentence of sentences) {
      if (sentence.length > maxLen) {
        if (buf) {
          chunks.push(buf);
          buf = '';
        }
        for (let i = 0; i < sentence.length; i += maxLen) {
          chunks.push(sentence.slice(i, i + maxLen));
        }
        continue;
      }
      if (buf && buf.length + sentence.length + 1 > maxLen) {
        chunks.push(buf);
        buf = sentence;
      } else {
        buf = buf ? `${buf} ${sentence}` : sentence;
      }
    }
    if (buf) chunks.push(buf);
  }

  return chunks;
}

async function tryChromeOnDeviceTranslate(
  text: string,
  sourceLanguage: string,
  targetLanguage: string,
): Promise<string | null> {
  const g = globalThis as unknown as { Translator?: ChromeTranslatorStatic };
  const TranslatorApi = g.Translator;
  if (!TranslatorApi?.create) return null;

  const src = sourceLanguage.split('-')[0].toLowerCase();
  const tgt = targetLanguage.split('-')[0].toLowerCase();
  if (src === tgt) return text;

  try {
    if (typeof TranslatorApi.availability === 'function') {
      const status = await withTimeout(
        TranslatorApi.availability({
          sourceLanguage: src,
          targetLanguage: tgt,
        }),
        800,
        'unavailable',
      );
      if (status !== 'available') return null;
    }

    return await withTimeout(
      (async () => {
        const instance = await TranslatorApi.create({
          sourceLanguage: src,
          targetLanguage: tgt,
        });
        try {
          return await instance.translate(text);
        } finally {
          instance.destroy?.();
        }
      })(),
      2500,
      null,
    );
  } catch {
    return null;
  }
}

async function translateViaMyMemory(
  text: string,
  sourceLang: string,
  targetLang: string,
): Promise<string> {
  const chunks = splitTranslateChunks(text, 420);
  const translatedChunks: string[] = [];

  for (const chunk of chunks) {
    const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(
      chunk,
    )}&langpair=${encodeURIComponent(`${sourceLang}|${targetLang}`)}`;

    const controller = new AbortController();
    const timer = globalThis.setTimeout(() => controller.abort(), 8000);
    let res: Response;
    try {
      res = await fetch(url, { signal: controller.signal });
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        throw new Error('Online translation request timed out.');
      }
      throw new Error('Online translation request failed. Check network access.');
    } finally {
      globalThis.clearTimeout(timer);
    }
    if (!res.ok) {
      throw new Error(`Translation request failed (HTTP ${res.status}).`);
    }
    const data = (await res.json()) as {
      responseStatus?: number;
      responseDetails?: string;
      responseData?: { translatedText?: string };
    };

    if (data.responseStatus !== 200 || !data.responseData?.translatedText) {
      throw new Error(
        data.responseDetails || 'Online translation service returned no result.',
      );
    }
    translatedChunks.push(data.responseData.translatedText);
  }

  return translatedChunks.join('\n');
}

export async function translateText(params: {
  text: string;
  sourceLang: string;
  targetLang: string;
  allowOnlineFallback: boolean;
}): Promise<TranslationResult> {
  const cleanText = params.text.trim();
  if (!cleanText) {
    throw new Error('Select some text to translate.');
  }

  const resolvedSource =
    params.sourceLang === 'auto'
      ? await detectSourceLanguage(cleanText, params.targetLang)
      : params.sourceLang;

  if (resolvedSource.toLowerCase() === params.targetLang.toLowerCase()) {
    return {
      translatedText: cleanText,
      detectedSourceLang: resolvedSource,
      engine: hasChromeOnDeviceTranslator() ? 'on-device' : 'online',
    };
  }

  const localResult = await tryChromeOnDeviceTranslate(
    cleanText,
    resolvedSource,
    params.targetLang,
  );
  if (localResult !== null) {
    return {
      translatedText: localResult,
      detectedSourceLang: resolvedSource,
      engine: 'on-device',
    };
  }

  if (!params.allowOnlineFallback) {
    throw new Error(
      'On-device translation is unavailable in this browser. Enable "Online translation fallback" in Settings → Speech & Translate.',
    );
  }

  const onlineResult = await translateViaMyMemory(
    cleanText,
    resolvedSource,
    params.targetLang,
  );
  return {
    translatedText: onlineResult,
    detectedSourceLang: resolvedSource,
    engine: 'online',
  };
}
