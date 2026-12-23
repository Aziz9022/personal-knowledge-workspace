import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  detectSourceLanguage,
  getTranslationTtsLang,
  splitTranslateChunks,
  translateText,
} from '@/lib/translate';

describe('Translation helpers', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    delete (globalThis as Record<string, unknown>).Translator;
    delete (globalThis as Record<string, unknown>).LanguageDetector;
  });

  it('detects scripts and resolves TTS voice codes cleanly', async () => {
    expect(await detectSourceLanguage('Guten Tag, schöne Grüße', 'en')).toBe('de');
    expect(await detectSourceLanguage('नमस्ते दुनिया', 'en')).toBe('hi');
    expect(await detectSourceLanguage('Hello world', 'de')).toBe('en');
    expect(getTranslationTtsLang('de')).toBe('de-DE');
  });

  it('splits long text into chunks under maxLen', () => {
    const longText = [
      'Sentence one explains the theorem clearly for students.',
      'Sentence two walks through the proof carefully step by step.',
      'Sentence three translates cleanly into German or French.',
    ].join(' ');
    const chunks = splitTranslateChunks(longText, 90);
    expect(chunks.length).toBeGreaterThan(1);
    for (const c of chunks) {
      expect(c.length).toBeLessThanOrEqual(90);
    }
  });

  it('uses Chrome on-device Translator API first when available', async () => {
    const destroy = vi.fn();
    const translate = vi.fn(async (t: string) => `DE:${t}`);
    (globalThis as Record<string, unknown>).Translator = {
      availability: async () => 'available',
      create: async () => ({ translate, destroy }),
    };

    const res = await translateText({
      text: 'Hello world',
      sourceLang: 'en',
      targetLang: 'de',
      allowOnlineFallback: false,
    });

    expect(res).toEqual({
      translatedText: 'DE:Hello world',
      detectedSourceLang: 'en',
      engine: 'on-device',
    });
    expect(destroy).toHaveBeenCalledTimes(1);
  });

  it('rejects gracefully when on-device is unavailable and online fallback is disabled', async () => {
    await expect(
      translateText({
        text: 'Hello world',
        sourceLang: 'en',
        targetLang: 'de',
        allowOnlineFallback: false,
      }),
    ).rejects.toThrow(/Online translation fallback/i);
  });

  it('falls back to online translation API when enabled', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => ({
        responseStatus: 200,
        responseData: { translatedText: 'Hallo Welt' },
      }),
    } as Response);

    const res = await translateText({
      text: 'Hello world',
      sourceLang: 'en',
      targetLang: 'de',
      allowOnlineFallback: true,
    });

    expect(res).toEqual({
      translatedText: 'Hallo Welt',
      detectedSourceLang: 'en',
      engine: 'online',
    });
  });

  it('skips Chrome on-device AI when availability is downloadable instead of hanging', async () => {
    const createSpy = vi.fn();
    (globalThis as Record<string, unknown>).Translator = {
      availability: async () => 'downloadable',
      create: createSpy,
    };
    vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => ({
        responseStatus: 200,
        responseData: { translatedText: 'Hallo' },
      }),
    } as Response);

    const res = await translateText({
      text: 'Hello',
      sourceLang: 'en',
      targetLang: 'de',
      allowOnlineFallback: true,
    });

    expect(createSpy).not.toHaveBeenCalled();
    expect(res.engine).toBe('online');
    expect(res.translatedText).toBe('Hallo');
  });
});
