export interface DictionaryMeaning {
  partOfSpeech: string;
  language?: string;
  languageCode?: string;
  definitions: Array<{
    definition: string;
    example?: string;
    translation?: string;
  }>;
}

export interface DictionaryLookupResult {
  word: string;
  phonetic?: string;
  languageCode?: string;
  meanings: DictionaryMeaning[];
  synonyms: string[];
  antonyms: string[];
}

export function extractLookupQuery(rawText: string): string {
  const cleaned = rawText
    .trim()
    .replace(/^["'“”‘’(\[{]+|["'“”‘’)\]}.,;:!?]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned;
}

export function buildGoogleSearchUrl(query: string): string {
  return `https://www.google.com/search?q=${encodeURIComponent(query.trim())}`;
}

export function launchFormulaGoogleSearch(
  latex: string,
): { ok: true } | { ok: false; error: string } {
  const cleaned = latex
    .replace(/\\left|\\right|\\,/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return launchGoogleSearch(cleaned);
}

export function launchGoogleSearch(
  rawQuery: string,
): { ok: true } | { ok: false; error: string } {
  const clean = rawQuery.trim().replace(/\s+/g, ' ');
  if (!clean) {
    return { ok: false, error: 'Highlight text first to search on Google.' };
  }
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return {
      ok: false,
      error: 'You appear to be offline. Connect to Wi-Fi or internet to search Google.',
    };
  }
  window.open(buildGoogleSearchUrl(clean), '_blank', 'noopener,noreferrer');
  return { ok: true };
}

export function stripHtmlTags(rawHtml: string): string {
  return rawHtml
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<link[^>]*>/gi, '')
    .replace(/<\/?(?:a|b|strong|em|i|span|small|sub|sup|code)[^>]*>/gi, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

function capitalizeWord(word: string): string {
  if (!word) return word;
  return word.charAt(0).toUpperCase() + word.slice(1);
}

async function fetchJsonWithTimeout<T>(url: string, timeoutMs = 8000): Promise<T | null> {
  const controller = new AbortController();
  const timer = globalThis.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  } finally {
    globalThis.clearTimeout(timer);
  }
}

interface FreeDictEntry {
  word?: string;
  phonetic?: string;
  phonetics?: Array<{ text?: string }>;
  meanings?: Array<{
    partOfSpeech?: string;
    synonyms?: string[];
    antonyms?: string[];
    definitions?: Array<{
      definition?: string;
      example?: string;
      synonyms?: string[];
      antonyms?: string[];
    }>;
  }>;
}

interface DatamuseWord {
  word?: string;
}

interface WiktionaryDefinitionItem {
  definition?: string;
  examples?: string[];
  parsedExamples?: Array<{
    example?: string;
    translation?: string;
  }>;
}

interface WiktionaryBucketEntry {
  partOfSpeech?: string;
  language?: string;
  definitions?: WiktionaryDefinitionItem[];
}

type WiktionaryResponse = Record<string, WiktionaryBucketEntry[]>;

const PRIORITY_WIKTIONARY_LANGS = [
  'de',
  'fr',
  'es',
  'it',
  'pt',
  'hi',
  'ja',
  'zh',
  'ko',
  'ar',
  'nl',
  'pl',
  'tr',
  'ru',
  'en',
];

function extractWiktionaryMeanings(
  data: WiktionaryResponse,
  includeEnglish: boolean,
): DictionaryMeaning[] {
  const keys = Object.keys(data);
  const orderedKeys = [
    ...PRIORITY_WIKTIONARY_LANGS.filter((k) => keys.includes(k)),
    ...keys.filter(
      (k) => !PRIORITY_WIKTIONARY_LANGS.includes(k) && k !== 'other',
    ),
  ];

  const results: DictionaryMeaning[] = [];
  for (const langKey of orderedKeys) {
    if (!includeEnglish && langKey === 'en') continue;
    const entries = data[langKey];
    if (!Array.isArray(entries)) continue;
    for (const entry of entries.slice(0, 2)) {
      const defs: DictionaryMeaning['definitions'] = [];
      for (const rawDef of (entry.definitions ?? []).slice(0, 2)) {
        const cleanedDef = rawDef.definition ? stripHtmlTags(rawDef.definition) : '';
        if (!cleanedDef) continue;
        const firstParsed = rawDef.parsedExamples?.[0];
        const rawExample = firstParsed?.example ?? rawDef.examples?.[0];
        const cleanedExample = rawExample ? stripHtmlTags(rawExample) : undefined;
        const cleanedTranslation = firstParsed?.translation
          ? stripHtmlTags(firstParsed.translation)
          : undefined;
        defs.push({
          definition: cleanedDef,
          example: cleanedExample,
          translation: cleanedTranslation,
        });
      }
      if (defs.length > 0) {
        results.push({
          partOfSpeech: entry.partOfSpeech || 'term',
          language: entry.language || langKey.toUpperCase(),
          languageCode: langKey,
          definitions: defs,
        });
      }
    }
  }
  return results;
}

export async function lookupDictionaryWord(
  rawText: string,
  allowOnline: boolean,
): Promise<DictionaryLookupResult> {
  const query = extractLookupQuery(rawText);
  if (!query) {
    throw new Error('Highlight a word first to look it up.');
  }
  if (!allowOnline) {
    throw new Error(
      'Online lookup is turned off. Enable "Online translation & dictionary lookup" in Settings → Speech & Translate.',
    );
  }
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    throw new Error('You appear to be offline. Connect to Wi-Fi or internet to use the dictionary.');
  }

  const singleWord = query.split(' ')[0];
  const capitalizedWord = capitalizeWord(singleWord);

  const [dictEntries, wikiExact, wikiCapitalized, datamuseSyns, datamuseAnts] =
    await Promise.all([
      fetchJsonWithTimeout<FreeDictEntry[]>(
        `https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(singleWord)}`,
      ),
      fetchJsonWithTimeout<WiktionaryResponse>(
        `https://en.wiktionary.org/api/rest_v1/page/definition/${encodeURIComponent(singleWord)}`,
      ),
      capitalizedWord !== singleWord
        ? fetchJsonWithTimeout<WiktionaryResponse>(
            `https://en.wiktionary.org/api/rest_v1/page/definition/${encodeURIComponent(capitalizedWord)}`,
          )
        : Promise.resolve(null),
      fetchJsonWithTimeout<DatamuseWord[]>(
        `https://api.datamuse.com/words?rel_syn=${encodeURIComponent(query)}&max=12`,
      ),
      fetchJsonWithTimeout<DatamuseWord[]>(
        `https://api.datamuse.com/words?rel_ant=${encodeURIComponent(query)}&max=8`,
      ),
    ]);

  const synSet = new Set<string>();
  const antSet = new Set<string>();
  const englishMeanings: DictionaryMeaning[] = [];
  let phonetic: string | undefined;
  let resolvedWord = query;

  if (Array.isArray(dictEntries) && dictEntries.length > 0) {
    const first = dictEntries[0];
    if (first.word) resolvedWord = first.word;
    phonetic =
      first.phonetic || first.phonetics?.find((p) => p.text)?.text || undefined;

    for (const entry of dictEntries.slice(0, 2)) {
      for (const m of entry.meanings ?? []) {
        const partOfSpeech = m.partOfSpeech || 'term';
        for (const s of m.synonyms ?? []) synSet.add(s);
        for (const a of m.antonyms ?? []) antSet.add(a);

        const defs: DictionaryMeaning['definitions'] = [];
        for (const d of (m.definitions ?? []).slice(0, 2)) {
          if (d.definition) {
            defs.push({ definition: d.definition, example: d.example });
          }
          for (const s of d.synonyms ?? []) synSet.add(s);
          for (const a of d.antonyms ?? []) antSet.add(a);
        }

        if (defs.length > 0) {
          englishMeanings.push({
            partOfSpeech,
            language: 'English',
            languageCode: 'en',
            definitions: defs,
          });
        }
      }
    }
  }

  const wikiData = wikiExact ?? wikiCapitalized;
  const wikiMeanings = wikiData
    ? extractWiktionaryMeanings(wikiData, englishMeanings.length === 0)
    : [];

  // Put German/multilingual Wiktionary entries first when Free Dictionary had no English entry
  const combinedMeanings =
    englishMeanings.length > 0
      ? [...englishMeanings.slice(0, 3), ...wikiMeanings.slice(0, 2)]
      : wikiMeanings.slice(0, 5);

  if (englishMeanings.length > 0) {
    for (const item of datamuseSyns ?? []) {
      if (item.word && item.word.toLowerCase() !== resolvedWord.toLowerCase()) {
        synSet.add(item.word);
      }
    }
    for (const item of datamuseAnts ?? []) {
      if (item.word && item.word.toLowerCase() !== resolvedWord.toLowerCase()) {
        antSet.add(item.word);
      }
    }
  }

  if (combinedMeanings.length === 0 && synSet.size === 0 && antSet.size === 0) {
    throw new Error(`No dictionary definitions or synonyms found for "${query}".`);
  }

  const primaryLanguageCode =
    combinedMeanings[0]?.languageCode || (englishMeanings.length > 0 ? 'en' : undefined);

  return {
    word: resolvedWord,
    phonetic,
    languageCode: primaryLanguageCode,
    meanings: combinedMeanings,
    synonyms: Array.from(synSet).slice(0, 12),
    antonyms: Array.from(antSet).slice(0, 8),
  };
}
