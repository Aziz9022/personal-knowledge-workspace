import { create } from 'zustand';
import { translateText, type TranslationEngineUsed } from '@/lib/translate';

interface TranslateStoreState {
  open: boolean;
  sourceText: string;
  sourceLang: string;
  targetLang: string;
  translatedText: string;
  detectedSourceLang: string | null;
  engineUsed: TranslationEngineUsed | null;
  loading: boolean;
  error: string | null;
  replaceSelectionHandler: ((text: string) => boolean) | null;

  setReplaceSelectionHandler: (handler: ((text: string) => boolean) | null) => void;
  openAndTranslate: (params: {
    text: string;
    targetLang: string;
    allowOnlineFallback: boolean;
  }) => Promise<void>;
  setSourceLang: (lang: string, allowOnlineFallback: boolean) => Promise<void>;
  setTargetLang: (lang: string, allowOnlineFallback: boolean) => Promise<void>;
  retranslate: (allowOnlineFallback: boolean) => Promise<void>;
  replaceSelection: (text: string) => boolean;
  close: () => void;
}

let requestCounter = 0;

export const useTranslateStore = create<TranslateStoreState>((set, get) => ({
  open: false,
  sourceText: '',
  sourceLang: 'auto',
  targetLang: 'de',
  translatedText: '',
  detectedSourceLang: null,
  engineUsed: null,
  loading: false,
  error: null,
  replaceSelectionHandler: null,

  setReplaceSelectionHandler: (handler) => set({ replaceSelectionHandler: handler }),

  openAndTranslate: async ({ text, targetLang, allowOnlineFallback }) => {
    const clean = text.trim();
    if (!clean) return;
    set({
      open: true,
      sourceText: clean,
      targetLang,
      translatedText: '',
      detectedSourceLang: null,
      engineUsed: null,
      loading: true,
      error: null,
    });
    await get().retranslate(allowOnlineFallback);
  },

  setSourceLang: async (sourceLang, allowOnlineFallback) => {
    set({ sourceLang });
    if (get().open && get().sourceText.trim()) {
      await get().retranslate(allowOnlineFallback);
    }
  },

  setTargetLang: async (targetLang, allowOnlineFallback) => {
    set({ targetLang });
    if (get().open && get().sourceText.trim()) {
      await get().retranslate(allowOnlineFallback);
    }
  },

  retranslate: async (allowOnlineFallback) => {
    const { sourceText, sourceLang, targetLang } = get();
    if (!sourceText.trim()) return;
    const reqId = ++requestCounter;
    set({ loading: true, error: null });
    try {
      const result = await translateText({
        text: sourceText,
        sourceLang,
        targetLang,
        allowOnlineFallback,
      });
      if (reqId !== requestCounter) return;
      set({
        translatedText: result.translatedText,
        detectedSourceLang: result.detectedSourceLang,
        engineUsed: result.engine,
        loading: false,
        error: null,
      });
    } catch (err) {
      if (reqId !== requestCounter) return;
      set({
        loading: false,
        error: err instanceof Error ? err.message : 'Translation failed.',
      });
    }
  },

  replaceSelection: (text) => {
    const handler = get().replaceSelectionHandler;
    if (!handler) return false;
    return handler(text);
  },

  close: () => {
    requestCounter += 1;
    set({
      open: false,
      loading: false,
      error: null,
    });
  },
}));
