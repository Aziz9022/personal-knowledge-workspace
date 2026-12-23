import { describe, expect, it } from 'vitest';
import {
  buildNoteSpeechItems,
  buildSectionSpeechItems,
  cleanTextForSpeech,
  findBestVoiceForLang,
  getConfiguredTtsLanguages,
  splitSpeechChunks,
} from '@/lib/tts';
import { getDefaultSettings } from '@/lib/db';
import type { Note } from '@/types/workspace';

const makeNote = (overrides: Partial<Note>): Note => ({
  id: 'n1',
  title: 'Sample Note',
  contentJson: '{}',
  contentText: 'Hello world.',
  sectionId: 's1',
  subsectionId: null,
  tags: [],
  isPinned: false,
  isFavorite: false,
  createdAt: 1,
  updatedAt: 1,
  deletedAt: null,
  contentHash: 'h',
  syncVersion: 1,
  linkedNoteIds: [],
  ...overrides,
});

describe('TTS speech utilities', () => {
  it('cleans headings, wiki links, and math delimiters for speech', () => {
    const cleaned = cleanTextForSpeech(
      '## Derivative Rules\nSee [[Chain Rule]] and $f(x) = x^2$ or $$a+b$$.',
    );
    expect(cleaned).toBe('Derivative Rules\nSee Chain Rule and f(x) = x^2 or a+b .');
  });

  it('splits long paragraphs into sentence-safe chunks under maxLen', () => {
    const longText = [
      'First sentence introduces the topic in clear detail for students.',
      'Second sentence expands on how Web Speech handles short chunks cleanly without cutting out.',
      'Third sentence confirms German and English switching works across whole sections.',
      'Fourth sentence wraps up the paragraph neatly.',
    ].join(' ');
    const chunks = splitSpeechChunks(longText, 120);
    expect(chunks.length).toBeGreaterThan(1);
    for (const chunk of chunks) {
      expect(chunk.length).toBeLessThanOrEqual(120);
    }
  });

  it('builds sequential speech items across an entire section of notes', () => {
    const notes: Note[] = [
      makeNote({ id: 'n1', title: 'Intro', contentText: 'First note body.' }),
      makeNote({ id: 'n2', title: 'Summary', contentText: 'Second note body.' }),
    ];
    const items = buildSectionSpeechItems('Physics', notes);
    expect(items).toEqual([
      { label: 'Physics (1/2) · Intro', text: 'Intro' },
      { label: 'Physics (1/2) · Intro', text: 'First note body.' },
      { label: 'Physics (2/2) · Summary', text: 'Summary' },
      { label: 'Physics (2/2) · Summary', text: 'Second note body.' },
    ]);
  });

  it('builds note speech items and returns configured or default languages', () => {
    const noteItems = buildNoteSpeechItems('Note Title', 'Line one.');
    expect(noteItems).toHaveLength(2);
    const defaults = getDefaultSettings();
    expect(getConfiguredTtsLanguages(defaults)).toEqual([
      { lang: 'en-US', label: 'English' },
    ]);
  });

  it('matches preferred voice URI, exact lang, or base language prefix', () => {
    const mockVoices = [
      { name: 'English US', lang: 'en-US', voiceURI: 'en-1', localService: true, default: true },
      { name: 'German DE', lang: 'de-DE', voiceURI: 'de-1', localService: true, default: false },
      { name: 'French FR', lang: 'fr-FR', voiceURI: 'fr-1', localService: false, default: false },
    ] as unknown as SpeechSynthesisVoice[];

    expect(findBestVoiceForLang(mockVoices, 'de-AT')?.voiceURI).toBe('de-1');
    expect(findBestVoiceForLang(mockVoices, 'fr-FR', 'fr-1')?.voiceURI).toBe('fr-1');
    expect(findBestVoiceForLang(mockVoices, 'ja-JP')).toBeNull();
  });
});
