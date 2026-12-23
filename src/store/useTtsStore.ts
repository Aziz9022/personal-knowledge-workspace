import { create } from 'zustand';
import {
  findBestVoiceForLang,
  getSpeechVoices,
  isSpeechSynthesisSupported,
  type SpeechChunkItem,
} from '@/lib/tts';

export type TtsScope = 'selection' | 'note' | 'section';
export type TtsStatus = 'idle' | 'playing' | 'paused';

interface TtsQueueConfig {
  lang: string;
  label?: string;
  voiceUri?: string;
  rate: number;
  scope: TtsScope;
  items: SpeechChunkItem[];
}

interface TtsStoreState {
  supported: boolean;
  voices: SpeechSynthesisVoice[];
  status: TtsStatus;
  activeLang: string | null;
  activeScope: TtsScope | null;
  activeLabel: string;
  activeRate: number;
  chunkIndex: number;
  totalChunks: number;
  error: string | null;
  notice: string | null;
  selectedTextSnapshot: string;

  initVoices: () => () => void;
  setSelectedTextSnapshot: (text: string) => void;
  speakItems: (config: TtsQueueConfig) => void;
  pause: () => void;
  resume: () => void;
  togglePause: () => void;
  setPlaybackRate: (rate: number) => void;
  stop: () => void;
  clearError: () => void;
  clearNotice: () => void;
}

let sessionCounter = 0;
let activeQueue: TtsQueueConfig | null = null;
let startTimer: number | null = null;
let currentUtterance: SpeechSynthesisUtterance | null = null;
let sessionStartTime = 0;
let sessionTotalChars = 0;

function clearPendingStartTimer(): void {
  if (startTimer !== null) {
    window.clearTimeout(startTimer);
    startTimer = null;
  }
}

function speakChunkAt(
  sessionId: number,
  queue: TtsQueueConfig,
  index: number,
  voices: SpeechSynthesisVoice[],
  set: (partial: Partial<TtsStoreState>) => void,
  initialNotice: string | null = null,
): void {
  if (sessionId !== sessionCounter) return;
  if (index >= queue.items.length) {
    const elapsed = Date.now() - sessionStartTime;
    const finishedTooFast = sessionTotalChars > 25 && elapsed < 120;
    currentUtterance = null;
    activeQueue = null;
    set({
      status: 'idle',
      activeLang: null,
      activeScope: null,
      activeLabel: '',
      chunkIndex: 0,
      totalChunks: 0,
      notice: finishedTooFast
        ? 'Browser speech engine completed silently—verify audio output or device TTS voices in OS settings.'
        : initialNotice,
    });
    return;
  }

  const item = queue.items[index];
  const utterance = new SpeechSynthesisUtterance(item.text);
  currentUtterance = utterance;
  const voice = findBestVoiceForLang(voices, queue.lang, queue.voiceUri);
  if (voice) {
    utterance.voice = voice;
    utterance.lang = voice.lang;
  } else {
    utterance.lang = queue.lang;
  }
  utterance.rate = queue.rate;

  set({
    status: 'playing',
    activeLang: queue.lang,
    activeScope: queue.scope,
    activeLabel: item.label,
    activeRate: queue.rate,
    chunkIndex: index,
    totalChunks: queue.items.length,
    error: null,
    notice: initialNotice,
  });

  utterance.onend = () => {
    if (sessionId !== sessionCounter || currentUtterance !== utterance) return;
    speakChunkAt(sessionId, queue, index + 1, getSpeechVoices(), set, initialNotice);
  };

  utterance.onerror = (ev) => {
    if (sessionId !== sessionCounter || currentUtterance !== utterance) return;
    const code = ev.error;
    if (code === 'canceled' || code === 'interrupted') {
      return;
    }
    currentUtterance = null;
    activeQueue = null;
    set({
      status: 'idle',
      activeLang: null,
      activeScope: null,
      activeLabel: '',
      chunkIndex: 0,
      totalChunks: 0,
      error: `Speech playback failed (${code || 'unknown error'}).`,
    });
  };

  window.speechSynthesis.speak(utterance);
}

export const useTtsStore = create<TtsStoreState>((set, get) => ({
  supported: isSpeechSynthesisSupported(),
  voices: getSpeechVoices(),
  status: 'idle',
  activeLang: null,
  activeScope: null,
  activeLabel: '',
  activeRate: 1,
  chunkIndex: 0,
  totalChunks: 0,
  error: null,
  notice: null,
  selectedTextSnapshot: '',

  initVoices: () => {
    const supported = isSpeechSynthesisSupported();
    set({ supported });
    if (!supported) return () => {};

    const sync = () => {
      set({ voices: getSpeechVoices() });
    };
    sync();

    const synth = window.speechSynthesis;
    if (typeof synth.addEventListener === 'function') {
      synth.addEventListener('voiceschanged', sync);
      return () => synth.removeEventListener('voiceschanged', sync);
    }
    synth.onvoiceschanged = sync;
    return () => {
      if (synth.onvoiceschanged === sync) synth.onvoiceschanged = null;
    };
  },

  setSelectedTextSnapshot: (text) => {
    if (get().selectedTextSnapshot === text) return;
    set({ selectedTextSnapshot: text });
  },

  speakItems: (config) => {
    if (!isSpeechSynthesisSupported()) {
      set({ error: 'Browser text-to-speech is not supported in this browser.' });
      return;
    }
    if (config.items.length === 0) {
      set({ error: 'There is no readable text to play.' });
      return;
    }

    clearPendingStartTimer();
    sessionCounter += 1;
    const sessionId = sessionCounter;
    activeQueue = config;
    sessionStartTime = Date.now();
    sessionTotalChars = config.items.reduce((acc, item) => acc + item.text.length, 0);

    const wasBusy = window.speechSynthesis.speaking || window.speechSynthesis.pending;
    window.speechSynthesis.cancel();

    const run = () => {
      const voices = getSpeechVoices();
      const resolvedVoices = voices.length ? voices : get().voices;
      if (voices.length > 0 && get().voices.length === 0) {
        set({ voices });
      }
      const matchedVoice = findBestVoiceForLang(
        resolvedVoices,
        config.lang,
        config.voiceUri,
      );
      const missingVoiceNotice =
        resolvedVoices.length === 0
          ? 'No device speech voices detected—install a TTS voice in your OS/browser settings.'
          : !matchedVoice
            ? `No device voice found for ${config.label || config.lang} (${config.lang})—using default voice.`
            : null;
      speakChunkAt(sessionId, config, 0, resolvedVoices, set, missingVoiceNotice);
    };

    if (wasBusy) {
      startTimer = window.setTimeout(() => {
        startTimer = null;
        run();
      }, 45);
    } else {
      run();
    }
  },

  pause: () => {
    if (!isSpeechSynthesisSupported()) return;
    if (get().status !== 'playing') return;
    window.speechSynthesis.pause();
    set({ status: 'paused' });
  },

  resume: () => {
    if (!isSpeechSynthesisSupported()) return;
    if (get().status !== 'paused') return;
    window.speechSynthesis.resume();
    set({ status: 'playing' });
  },

  togglePause: () => {
    const { status, pause, resume } = get();
    if (status === 'playing') pause();
    else if (status === 'paused') resume();
  },

  setPlaybackRate: (rate) => {
    const state = get();
    set({ activeRate: rate });
    if (!activeQueue || state.status === 'idle') return;
    const resumeIndex = state.chunkIndex;
    const nextQueue: TtsQueueConfig = { ...activeQueue, rate };
    clearPendingStartTimer();
    sessionCounter += 1;
    const sessionId = sessionCounter;
    activeQueue = nextQueue;
    sessionStartTime = Date.now();
    window.speechSynthesis.cancel();
    startTimer = window.setTimeout(() => {
      startTimer = null;
      speakChunkAt(sessionId, nextQueue, resumeIndex, getSpeechVoices(), set);
    }, 45);
  },

  stop: () => {
    clearPendingStartTimer();
    sessionCounter += 1;
    activeQueue = null;
    currentUtterance = null;
    if (isSpeechSynthesisSupported()) {
      window.speechSynthesis.cancel();
    }
    set({
      status: 'idle',
      activeLang: null,
      activeScope: null,
      activeLabel: '',
      chunkIndex: 0,
      totalChunks: 0,
      notice: null,
    });
  },

  clearError: () => set({ error: null }),
  clearNotice: () => set({ notice: null }),
}));
