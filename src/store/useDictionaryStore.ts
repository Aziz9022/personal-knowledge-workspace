import { create } from 'zustand';
import {
  type DictionaryMeaning,
  lookupDictionaryWord,
} from '@/lib/dictionary';

interface DictionaryStoreState {
  open: boolean;
  query: string;
  word: string;
  phonetic?: string;
  languageCode?: string;
  meanings: DictionaryMeaning[];
  synonyms: string[];
  antonyms: string[];
  loading: boolean;
  error: string | null;

  lookup: (text: string, allowOnline: boolean) => Promise<void>;
  close: () => void;
}

let reqCounter = 0;

export const useDictionaryStore = create<DictionaryStoreState>((set) => ({
  open: false,
  query: '',
  word: '',
  phonetic: undefined,
  languageCode: undefined,
  meanings: [],
  synonyms: [],
  antonyms: [],
  loading: false,
  error: null,

  lookup: async (text, allowOnline) => {
    const reqId = ++reqCounter;
    set({
      open: true,
      query: text.trim(),
      word: text.trim(),
      phonetic: undefined,
      languageCode: undefined,
      meanings: [],
      synonyms: [],
      antonyms: [],
      loading: true,
      error: null,
    });
    try {
      const result = await lookupDictionaryWord(text, allowOnline);
      if (reqId !== reqCounter) return;
      set({
        word: result.word,
        phonetic: result.phonetic,
        languageCode: result.languageCode,
        meanings: result.meanings,
        synonyms: result.synonyms,
        antonyms: result.antonyms,
        loading: false,
        error: null,
      });
    } catch (err) {
      if (reqId !== reqCounter) return;
      set({
        loading: false,
        error: err instanceof Error ? err.message : 'Dictionary lookup failed.',
      });
    }
  },

  close: () => {
    reqCounter += 1;
    set({
      open: false,
      loading: false,
      error: null,
    });
  },
}));
