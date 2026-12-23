import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  checkProofreading,
  getAutoCorrectReplacement,
  runLocalProofread,
} from '@/lib/proofread';

describe('Proofreading & Auto-Correct helpers', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('fixes common typos, contractions, and standalone lowercase i preserving case', () => {
    expect(getAutoCorrectReplacement('teh')).toBe('the');
    expect(getAutoCorrectReplacement('Teh')).toBe('The');
    expect(getAutoCorrectReplacement('dont')).toBe("don't");
    expect(getAutoCorrectReplacement('i')).toBe('I');
    expect(getAutoCorrectReplacement('hello')).toBeNull();
  });

  it('flags spelling, repeated words, extra spaces, and punctuation offline', () => {
    const issues = runLocalProofread('teh quick  fox jumps . next sentence');
    const categories = issues.map((i) => i.category);
    expect(categories).toContain('spelling');
    expect(categories).toContain('punctuation');
    expect(issues.some((i) => i.replacements[0] === 'the')).toBe(true);
    expect(issues.some((i) => i.replacements[0] === '.')).toBe(true);
    expect(issues.some((i) => i.replacements[0] === 'N')).toBe(true);

    const repeatIssues = runLocalProofread('This is the the test.');
    expect(repeatIssues.some((i) => i.category === 'grammar' && i.replacements[0] === 'the')).toBe(
      true,
    );
  });

  it('falls back to local checks when offline and integrates LanguageTool when online', async () => {
    const offlineRes = await checkProofreading({
      text: 'i recieve teh file',
      allowOnline: false,
    });
    expect(offlineRes.engine).toBe('local');
    expect(offlineRes.issues.length).toBeGreaterThanOrEqual(3);

    vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => ({
        matches: [
          {
            message: 'Use "an" instead of "a".',
            shortMessage: 'Article',
            offset: 8,
            length: 1,
            replacements: [{ value: 'an' }],
            rule: { issueType: 'grammar', category: { id: 'GRAMMAR' } },
          },
        ],
      }),
    } as Response);

    const onlineRes = await checkProofreading({
      text: 'This is a apple.',
      allowOnline: true,
    });
    expect(onlineRes.engine).toBe('languagetool');
    expect(onlineRes.issues[0].replacements).toEqual(['an']);
    expect(onlineRes.issues[0].originalText).toBe('a');
  });
});
