import { describe, expect, it } from 'vitest';
import { wrapCanvasLines } from '@/lib/quoteCard';
import { useQuoteCardStore } from '@/store/useQuoteCardStore';

describe('Quote Card generator and store', () => {
  it('wraps long quote lines neatly within maxWidth', () => {
    const fakeCtx = {
      measureText: (txt: string) => ({ width: txt.length * 10 }),
    } as unknown as CanvasRenderingContext2D;

    const lines = wrapCanvasLines(
      fakeCtx,
      'Hindsight, the ability to explain the past, gives us the illusion that the world is understandable.',
      260,
    );
    expect(lines.length).toBeGreaterThan(2);
    for (const line of lines) {
      expect(line.length * 10).toBeLessThanOrEqual(260);
    }
  });

  it('opens and closes QuoteCardModal store with fallback attribution', () => {
    useQuoteCardStore.getState().openQuoteCard('Test quote text', '');
    const state = useQuoteCardStore.getState();
    expect(state.open).toBe(true);
    expect(state.quoteText).toBe('Test quote text');
    expect(state.attribution).toBe('Knowledge Workspace');

    useQuoteCardStore.getState().setTheme('paper');
    expect(useQuoteCardStore.getState().theme).toBe('paper');

    useQuoteCardStore.getState().closeQuoteCard();
    expect(useQuoteCardStore.getState().open).toBe(false);
  });
});
