import type { Note, SpeechLanguageConfig, WorkspaceSettings } from '@/types/workspace';

export interface SpeechLanguagePreset {
  lang: string;
  label: string;
  sample: string;
}

export const COMMON_SPEECH_LANGUAGES: SpeechLanguagePreset[] = [
  { lang: 'en-US', label: 'English', sample: 'Hello! Read aloud is ready for your notes.' },
  { lang: 'en-GB', label: 'English (UK)', sample: 'Hello! Read aloud is ready for your notes.' },
  { lang: 'de-DE', label: 'Deutsch', sample: 'Hallo! Die Vorlesefunktion für Ihre Notizen ist bereit.' },
  { lang: 'fr-FR', label: 'Français', sample: 'Bonjour ! La lecture vocale est prête pour vos notes.' },
  { lang: 'es-ES', label: 'Español', sample: '¡Hola! La lectura en voz alta está lista para tus notas.' },
  { lang: 'it-IT', label: 'Italiano', sample: 'Ciao! La lettura ad alta voce è pronta per i tuoi appunti.' },
  { lang: 'pt-BR', label: 'Português', sample: 'Olá! A leitura em voz alta está pronta para suas notas.' },
  { lang: 'hi-IN', label: 'Hindi', sample: 'नमस्ते! आपके नोट्स पढ़ने के लिए तैयार हैं।' },
  { lang: 'ja-JP', label: 'Japanese', sample: 'こんにちは。ノートの読み上げの準備ができました。' },
  { lang: 'zh-CN', label: 'Chinese', sample: '你好，笔记朗读功能已准备就绪。' },
  { lang: 'ko-KR', label: 'Korean', sample: '안녕하세요. 노트 읽어주기 기능이 준비되었습니다.' },
  { lang: 'ar-SA', label: 'Arabic', sample: 'مرحبًا! القراءة الصوتية جاهزة لملاحظاتك.' },
  { lang: 'nl-NL', label: 'Nederlands', sample: 'Hallo! Voorlezen voor je notities is klaar.' },
  { lang: 'pl-PL', label: 'Polski', sample: 'Cześć! Czytanie notatek na głos jest gotowe.' },
  { lang: 'tr-TR', label: 'Türkçe', sample: 'Merhaba! Notlarınız için sesli okuma hazır.' },
  { lang: 'ru-RU', label: 'Russian', sample: 'Здравствуйте! Озвучивание заметок готово.' },
];

export const DEFAULT_TTS_LANGUAGES: SpeechLanguageConfig[] = [
  { lang: 'en-US', label: 'English' },
];

export const TTS_SPEED_OPTIONS = [0.75, 0.9, 1, 1.25, 1.5, 1.75, 2] as const;

export function isSpeechSynthesisSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    typeof SpeechSynthesisUtterance !== 'undefined'
  );
}

export function getSpeechVoices(): SpeechSynthesisVoice[] {
  if (!isSpeechSynthesisSupported()) return [];
  try {
    return window.speechSynthesis.getVoices();
  } catch {
    return [];
  }
}

export function normalizeLangCode(lang: string): string {
  return lang.trim().replace(/_/g, '-').toLowerCase();
}

export function getLangBase(lang: string): string {
  return normalizeLangCode(lang).split('-')[0] ?? '';
}

export function getConfiguredTtsLanguages(
  settings: WorkspaceSettings,
): SpeechLanguageConfig[] {
  if (settings.ttsLanguages && settings.ttsLanguages.length > 0) {
    return settings.ttsLanguages;
  }
  return DEFAULT_TTS_LANGUAGES;
}

export function getVoicesForLang(
  voices: SpeechSynthesisVoice[],
  lang: string,
): SpeechSynthesisVoice[] {
  const norm = normalizeLangCode(lang);
  const base = getLangBase(lang);
  const exact = voices.filter((v) => normalizeLangCode(v.lang) === norm);
  if (exact.length > 0) return exact;
  return voices.filter((v) => getLangBase(v.lang) === base);
}

export function findBestVoiceForLang(
  voices: SpeechSynthesisVoice[],
  lang: string,
  preferredVoiceUri?: string,
): SpeechSynthesisVoice | null {
  if (voices.length === 0) return null;
  if (preferredVoiceUri) {
    const exactUri = voices.find((v) => v.voiceURI === preferredVoiceUri);
    if (exactUri) return exactUri;
  }
  const matching = getVoicesForLang(voices, lang);
  if (matching.length === 0) return null;
  return (
    matching.find((v) => v.localService) ??
    matching.find((v) => v.default) ??
    matching[0]
  );
}

export function getSampleTextForLang(lang: string, label?: string): string {
  const norm = normalizeLangCode(lang);
  const base = getLangBase(lang);
  const preset =
    COMMON_SPEECH_LANGUAGES.find((p) => normalizeLangCode(p.lang) === norm) ??
    COMMON_SPEECH_LANGUAGES.find((p) => getLangBase(p.lang) === base);
  if (preset) return preset.sample;
  return `${label || lang}: Text to speech preview is ready.`;
}

/**
 * Strips raw markup syntax like markdown headings/delimiters so speech sounds natural.
 */
export function cleanTextForSpeech(rawText: string): string {
  return rawText
    .replace(/\r\n/g, '\n')
    .replace(/\$\$([\s\S]*?)\$\$/g, ' $1 ')
    .replace(/\$([^$\n]+)\$/g, ' $1 ')
    .replace(/\[\[([^\]]+)\]\]/g, '$1')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/**
 * Splits note text into short paragraph/sentence chunks under maxLen characters
 * so Web Speech synthesis stays responsive across desktop and mobile browsers.
 */
export function splitSpeechChunks(rawText: string, maxLen = 220): string[] {
  const cleaned = cleanTextForSpeech(rawText);
  if (!cleaned) return [];

  const paragraphs = cleaned
    .split(/\n+/)
    .map((p) => p.trim())
    .filter(Boolean);

  const chunks: string[] = [];
  for (const para of paragraphs) {
    if (para.length <= maxLen) {
      chunks.push(para);
      continue;
    }

    const sentences = para.split(/(?<=[.!?।。！？])\s+/);
    let buffer = '';
    for (const sentence of sentences) {
      if (sentence.length > maxLen) {
        if (buffer) {
          chunks.push(buffer);
          buffer = '';
        }
        const words = sentence.split(/\s+/);
        let wordBuf = '';
        for (const word of words) {
          if (wordBuf && wordBuf.length + word.length + 1 > maxLen) {
            chunks.push(wordBuf);
            wordBuf = word;
          } else {
            wordBuf = wordBuf ? `${wordBuf} ${word}` : word;
          }
        }
        if (wordBuf) chunks.push(wordBuf);
        continue;
      }

      if (buffer && buffer.length + sentence.length + 1 > maxLen) {
        chunks.push(buffer);
        buffer = sentence;
      } else {
        buffer = buffer ? `${buffer} ${sentence}` : sentence;
      }
    }
    if (buffer) chunks.push(buffer);
  }

  return chunks;
}

export interface SpeechChunkItem {
  text: string;
  label: string;
}

export function buildNoteSpeechItems(title: string, bodyText: string): SpeechChunkItem[] {
  const noteLabel = title.trim() || 'Untitled Note';
  const combined = [title.trim(), bodyText.trim()].filter(Boolean).join('\n');
  return splitSpeechChunks(combined).map((text) => ({
    text,
    label: noteLabel,
  }));
}

export function buildSectionSpeechItems(
  sectionName: string,
  sectionNotes: Note[],
): SpeechChunkItem[] {
  const items: SpeechChunkItem[] = [];
  const total = sectionNotes.length;
  sectionNotes.forEach((note, idx) => {
    const title = note.title.trim() || 'Untitled Note';
    const label = `${sectionName} (${idx + 1}/${total}) · ${title}`;
    const chunks = splitSpeechChunks([title, note.contentText].filter(Boolean).join('\n'));
    for (const text of chunks) {
      items.push({ text, label });
    }
  });
  return items;
}
