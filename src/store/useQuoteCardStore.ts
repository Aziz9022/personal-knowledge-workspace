import { create } from 'zustand';

export type QuoteCardTheme = 'charcoal' | 'paper' | 'midnight';

interface QuoteCardStoreState {
  open: boolean;
  quoteText: string;
  attribution: string;
  theme: QuoteCardTheme;

  openQuoteCard: (text: string, defaultAttribution: string) => void;
  setAttribution: (attribution: string) => void;
  setTheme: (theme: QuoteCardTheme) => void;
  closeQuoteCard: () => void;
}

export const useQuoteCardStore = create<QuoteCardStoreState>((set) => ({
  open: false,
  quoteText: '',
  attribution: '',
  theme: 'charcoal',

  openQuoteCard: (text, defaultAttribution) =>
    set({
      open: true,
      quoteText: text.trim(),
      attribution: defaultAttribution.trim() || 'Knowledge Workspace',
    }),
  setAttribution: (attribution) => set({ attribution }),
  setTheme: (theme) => set({ theme }),
  closeQuoteCard: () => set({ open: false }),
}));
