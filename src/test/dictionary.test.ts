import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  buildGoogleSearchUrl,
  extractLookupQuery,
  lookupDictionaryWord,
} from '@/lib/dictionary';

describe('Dictionary & Google Search utilities', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('cleans punctuation around selected words and builds Google Search URLs', () => {
    expect(extractLookupQuery('  "serendipity," ')).toBe('serendipity');
    expect(buildGoogleSearchUrl('Gaussian integral')).toBe(
      'https://www.google.com/search?q=Gaussian%20integral',
    );
  });

  it('rejects cleanly when online lookup setting is disabled', async () => {
    await expect(lookupDictionaryWord('ephemeral', false)).rejects.toThrow(
      /Online lookup is turned off/i,
    );
  });

  it('combines Free Dictionary definitions with Datamuse synonyms', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('dictionaryapi.dev')) {
        return {
          ok: true,
          json: async () => [
            {
              word: 'lucid',
              phonetic: '/ˈluːsɪd/',
              meanings: [
                {
                  partOfSpeech: 'adjective',
                  synonyms: ['clear'],
                  antonyms: ['confused'],
                  definitions: [
                    {
                      definition: 'Expressed clearly; easy to understand.',
                      example: 'a lucid explanation',
                    },
                  ],
                },
              ],
            },
          ],
        } as Response;
      }
      if (url.includes('rel_syn')) {
        return {
          ok: true,
          json: async () => [{ word: 'pellucid' }, { word: 'clear' }],
        } as Response;
      }
      return {
        ok: true,
        json: async () => [{ word: 'obscure' }],
      } as Response;
    });

    const result = await lookupDictionaryWord('lucid', true);
    expect(result.word).toBe('lucid');
    expect(result.phonetic).toBe('/ˈluːsɪd/');
    expect(result.meanings[0].partOfSpeech).toBe('adjective');
    expect(result.meanings[0].definitions[0].definition).toContain('Expressed clearly');
    expect(result.synonyms).toEqual(['clear', 'pellucid']);
    expect(result.antonyms).toEqual(['confused', 'obscure']);
  });

  it('falls back to Wiktionary for German words like Haus and schön', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('dictionaryapi.dev')) {
        return { ok: false } as Response;
      }
      if (url.includes('wiktionary.org')) {
        return {
          ok: true,
          json: async () => ({
            de: [
              {
                partOfSpeech: 'Noun',
                language: 'German',
                definitions: [
                  {
                    definition: '<a href="/wiki/house">house</a>; <a href="/wiki/building">building</a>',
                    parsedExamples: [
                      {
                        example: 'In dem <b>Haus</b> haben wir mal gewohnt.',
                        translation: 'We used to live in that <b>house</b>.',
                      },
                    ],
                  },
                ],
              },
            ],
          }),
        } as Response;
      }
      return { ok: true, json: async () => [] } as Response;
    });

    const result = await lookupDictionaryWord('Haus', true);
    expect(result.languageCode).toBe('de');
    expect(result.meanings[0].language).toBe('German');
    expect(result.meanings[0].partOfSpeech).toBe('Noun');
    expect(result.meanings[0].definitions[0].definition).toBe('house; building');
    expect(result.meanings[0].definitions[0].translation).toBe(
      'We used to live in that house.',
    );
  });
});
