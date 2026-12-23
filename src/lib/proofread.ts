export type GrammarIssueCategory = 'spelling' | 'grammar' | 'punctuation' | 'style';

export interface GrammarIssue {
  id: string;
  offset: number;
  length: number;
  originalText: string;
  message: string;
  category: GrammarIssueCategory;
  replacements: string[];
  contextSnippet: string;
}

export const COMMON_TYPOS: Record<string, string> = {
  teh: 'the',
  hte: 'the',
  adn: 'and',
  nad: 'and',
  taht: 'that',
  tath: 'that',
  wiht: 'with',
  wtih: 'with',
  wich: 'which',
  whcih: 'which',
  becuase: 'because',
  beacuse: 'because',
  recieve: 'receive',
  recieved: 'received',
  seperate: 'separate',
  seperated: 'separated',
  definately: 'definitely',
  definitly: 'definitely',
  occured: 'occurred',
  occurence: 'occurrence',
  untill: 'until',
  thier: 'their',
  alot: 'a lot',
  langauge: 'language',
  grammer: 'grammar',
  dont: "don't",
  cant: "can't",
  wont: "won't",
  didnt: "didn't",
  doesnt: "doesn't",
  isnt: "isn't",
  arent: "aren't",
  wasnt: "wasn't",
  werent: "weren't",
  shouldnt: "shouldn't",
  couldnt: "couldn't",
  wouldnt: "wouldn't",
  havent: "haven't",
  hasnt: "hasn't",
  hadnt: "hadn't",
  im: "I'm",
  ive: "I've",
  ill: "I'll",
  youre: "you're",
  theyre: "they're",
  weve: "we've",
  thats: "that's",
  whats: "what's",
};

function preserveCase(source: string, replacement: string): string {
  if (!source) return replacement;
  if (
    source.charAt(0) === source.charAt(0).toUpperCase() &&
    source.charAt(0) !== source.charAt(0).toLowerCase()
  ) {
    return replacement.charAt(0).toUpperCase() + replacement.slice(1);
  }
  return replacement;
}

export function getAutoCorrectReplacement(word: string): string | null {
  if (!word) return null;
  if (word === 'i') return 'I';
  const lower = word.toLowerCase();
  const mapped = COMMON_TYPOS[lower];
  if (!mapped) return null;
  const adjusted = preserveCase(word, mapped);
  return adjusted === word ? null : adjusted;
}

function makeSnippet(text: string, offset: number, length: number): string {
  const start = Math.max(0, offset - 18);
  const end = Math.min(text.length, offset + length + 18);
  const prefix = start > 0 ? '…' : '';
  const suffix = end < text.length ? '…' : '';
  return `${prefix}${text.slice(start, end).replace(/\n/g, ' ')}${suffix}`;
}

export function runLocalProofread(text: string): GrammarIssue[] {
  const issues: GrammarIssue[] = [];
  if (!text.trim()) return issues;

  // 1. Common typos & standalone lowercase 'i'
  const wordRegex = /\b[A-Za-z]+\b/g;
  let match: RegExpExecArray | null;
  while ((match = wordRegex.exec(text)) !== null) {
    const token = match[0];
    const replacement = getAutoCorrectReplacement(token);
    if (replacement) {
      issues.push({
        id: `local-typo-${match.index}`,
        offset: match.index,
        length: token.length,
        originalText: token,
        message: `Possible spelling or contraction typo for "${replacement}".`,
        category: 'spelling',
        replacements: [replacement],
        contextSnippet: makeSnippet(text, match.index, token.length),
      });
    }
  }

  // 2. Repeated adjacent words (e.g., "the the")
  const repeatRegex = /\b([A-Za-z]+)\s+\1\b/gi;
  while ((match = repeatRegex.exec(text)) !== null) {
    issues.push({
      id: `local-repeat-${match.index}`,
      offset: match.index,
      length: match[0].length,
      originalText: match[0],
      message: `Repeated word "${match[1]}".`,
      category: 'grammar',
      replacements: [match[1]],
      contextSnippet: makeSnippet(text, match.index, match[0].length),
    });
  }

  // 3. Space before punctuation (e.g. "word ," -> "word,")
  const spaceBeforePunct = /(\S)[ \t]+([,.;!?])/g;
  while ((match = spaceBeforePunct.exec(text)) !== null) {
    const offset = match.index + 1;
    const full = match[0].slice(1);
    issues.push({
      id: `local-punct-${offset}`,
      offset,
      length: full.length,
      originalText: full,
      message: `Remove extra space before "${match[2]}".`,
      category: 'punctuation',
      replacements: [match[2]],
      contextSnippet: makeSnippet(text, match.index, match[0].length),
    });
  }

  // 4. Lowercase sentence start after terminal punctuation
  const lowerStart = /(?:^|[.!?]\s+)([a-z])/g;
  while ((match = lowerStart.exec(text)) !== null) {
    const letterOffset = match.index + match[0].length - 1;
    const ch = match[1];
    if (ch === 'i') continue; // Already flagged by typo rule above
    issues.push({
      id: `local-cap-${letterOffset}`,
      offset: letterOffset,
      length: 1,
      originalText: ch,
      message: 'Sentence should begin with a capital letter.',
      category: 'punctuation',
      replacements: [ch.toUpperCase()],
      contextSnippet: makeSnippet(text, letterOffset, 1),
    });
  }

  // 5. Multiple spaces inside a line
  const multiSpace = /([^\n ]) {2,}([^\n ])/g;
  while ((match = multiSpace.exec(text)) !== null) {
    const offset = match.index + 1;
    const len = match[0].length - 2;
    issues.push({
      id: `local-space-${offset}`,
      offset,
      length: len,
      originalText: match[0].slice(1, 1 + len),
      message: 'Multiple consecutive spaces.',
      category: 'punctuation',
      replacements: [' '],
      contextSnippet: makeSnippet(text, match.index, match[0].length),
    });
  }

  return issues.sort((a, b) => a.offset - b.offset);
}

interface LanguageToolMatch {
  message?: string;
  shortMessage?: string;
  offset?: number;
  length?: number;
  replacements?: Array<{ value?: string }>;
  rule?: {
    issueType?: string;
    category?: { id?: string; name?: string };
  };
}

function mapLtCategory(ltMatch: LanguageToolMatch): GrammarIssueCategory {
  const issueType = (ltMatch.rule?.issueType || '').toLowerCase();
  const catId = (ltMatch.rule?.category?.id || '').toLowerCase();
  if (issueType === 'misspelling' || catId.includes('typo')) return 'spelling';
  if (catId.includes('punct') || issueType === 'whitespace') return 'punctuation';
  if (issueType === 'style') return 'style';
  return 'grammar';
}

function rangesOverlap(aStart: number, aLen: number, bStart: number, bLen: number): boolean {
  return aStart < bStart + bLen && bStart < aStart + aLen;
}

export async function checkProofreading(params: {
  text: string;
  allowOnline: boolean;
}): Promise<{ issues: GrammarIssue[]; engine: 'languagetool' | 'local' }> {
  const text = params.text;
  const localIssues = runLocalProofread(text);
  if (!text.trim()) {
    return { issues: [], engine: 'local' };
  }

  const canCallOnline =
    params.allowOnline &&
    (typeof navigator === 'undefined' || navigator.onLine !== false);

  if (!canCallOnline) {
    return { issues: localIssues, engine: 'local' };
  }

  const controller = new AbortController();
  const timer = globalThis.setTimeout(() => controller.abort(), 8000);
  try {
    const sample = text.slice(0, 8000);
    const body = new URLSearchParams({
      text: sample,
      language: 'auto',
    });
    const res = await fetch('https://api.languagetool.org/v2/check', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: body.toString(),
      signal: controller.signal,
    });
    if (!res.ok) {
      return { issues: localIssues, engine: 'local' };
    }
    const data = (await res.json()) as { matches?: LanguageToolMatch[] };
    const ltIssues: GrammarIssue[] = [];
    for (const [idx, m] of (data.matches ?? []).slice(0, 30).entries()) {
      const offset = m.offset ?? -1;
      const length = m.length ?? 0;
      if (offset < 0 || length <= 0 || offset + length > sample.length) continue;
      const replacements = (m.replacements ?? [])
        .map((r) => r.value)
        .filter((v): v is string => Boolean(v))
        .slice(0, 4);
      ltIssues.push({
        id: `lt-${offset}-${length}-${idx}`,
        offset,
        length,
        originalText: sample.slice(offset, offset + length),
        message: m.shortMessage || m.message || 'Suggested correction.',
        category: mapLtCategory(m),
        replacements,
        contextSnippet: makeSnippet(sample, offset, length),
      });
    }

    const merged = [...ltIssues];
    for (const loc of localIssues) {
      if (!merged.some((lt) => rangesOverlap(lt.offset, lt.length, loc.offset, loc.length))) {
        merged.push(loc);
      }
    }
    merged.sort((a, b) => a.offset - b.offset);
    return { issues: merged, engine: 'languagetool' };
  } catch {
    return { issues: localIssues, engine: 'local' };
  } finally {
    globalThis.clearTimeout(timer);
  }
}
