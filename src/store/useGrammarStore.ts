import { create } from 'zustand';
import { checkProofreading, type GrammarIssue } from '@/lib/proofread';

type ApplyFixHandler = (
  issue: GrammarIssue,
  replacement: string,
) => boolean;

interface GrammarStoreState {
  open: boolean;
  issues: GrammarIssue[];
  engine: 'languagetool' | 'local' | null;
  loading: boolean;
  error: string | null;
  checkedOnce: boolean;
  applyHandler: ApplyFixHandler | null;

  setApplyHandler: (handler: ApplyFixHandler | null) => void;
  runCheck: (text: string, allowOnline: boolean) => Promise<void>;
  applyFix: (issue: GrammarIssue, replacement: string) => boolean;
  dismissIssue: (id: string) => void;
  close: () => void;
}

let reqCounter = 0;

export const useGrammarStore = create<GrammarStoreState>((set, get) => ({
  open: false,
  issues: [],
  engine: null,
  loading: false,
  error: null,
  checkedOnce: false,
  applyHandler: null,

  setApplyHandler: (handler) => set({ applyHandler: handler }),

  runCheck: async (text, allowOnline) => {
    const reqId = ++reqCounter;
    set({
      open: true,
      loading: true,
      error: null,
    });
    try {
      const result = await checkProofreading({ text, allowOnline });
      if (reqId !== reqCounter) return;
      set({
        issues: result.issues,
        engine: result.engine,
        loading: false,
        checkedOnce: true,
        error: null,
      });
    } catch (err) {
      if (reqId !== reqCounter) return;
      set({
        loading: false,
        checkedOnce: true,
        error: err instanceof Error ? err.message : 'Grammar check failed.',
      });
    }
  },

  applyFix: (issue, replacement) => {
    const handler = get().applyHandler;
    if (!handler) return false;
    const ok = handler(issue, replacement);
    if (!ok) return false;

    const delta = replacement.length - issue.length;
    set((state) => ({
      issues: state.issues
        .filter((item) => item.id !== issue.id)
        .map((item) =>
          item.offset > issue.offset
            ? { ...item, offset: Math.max(0, item.offset + delta) }
            : item,
        ),
    }));
    return true;
  },

  dismissIssue: (id) =>
    set((state) => ({
      issues: state.issues.filter((item) => item.id !== id),
    })),

  close: () => {
    reqCounter += 1;
    set({
      open: false,
      issues: [],
      loading: false,
      error: null,
      checkedOnce: false,
    });
  },
}));
