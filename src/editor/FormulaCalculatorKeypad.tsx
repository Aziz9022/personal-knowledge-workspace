import React, { useCallback, useRef } from 'react';
import { Delete } from 'lucide-react';

let pendingAutoOpenFormula = false;
let pendingCancelRevertText: string | null = null;

export function requestAutoOpenFormula(cancelRevertText?: string): void {
  pendingAutoOpenFormula = true;
  pendingCancelRevertText = cancelRevertText ?? null;
}

export function consumeAutoOpenFormulaDetails(): {
  autoOpen: boolean;
  revertText: string | null;
} {
  if (!pendingAutoOpenFormula) {
    return { autoOpen: false, revertText: null };
  }
  const revertText = pendingCancelRevertText;
  pendingAutoOpenFormula = false;
  pendingCancelRevertText = null;
  return { autoOpen: true, revertText };
}

export function consumeAutoOpenFormula(): boolean {
  return consumeAutoOpenFormulaDetails().autoOpen;
}

export function useFormulaInputHelpers(
  draft: string,
  setDraft: (next: string) => void,
) {
  const inputRef = useRef<HTMLInputElement>(null);

  const insertAtCursor = useCallback(
    (text: string, cursorOffset?: number) => {
      const el = inputRef.current;
      const start = el?.selectionStart ?? draft.length;
      const end = el?.selectionEnd ?? draft.length;
      const next = draft.slice(0, start) + text + draft.slice(end);
      setDraft(next);
      const nextPos = start + (cursorOffset ?? text.length);
      requestAnimationFrame(() => {
        if (!inputRef.current) return;
        inputRef.current.focus();
        inputRef.current.setSelectionRange(nextPos, nextPos);
      });
    },
    [draft, setDraft],
  );

  const backspaceAtCursor = useCallback(() => {
    const el = inputRef.current;
    const start = el?.selectionStart ?? draft.length;
    const end = el?.selectionEnd ?? draft.length;
    if (start === 0 && end === 0) {
      el?.focus();
      return;
    }
    let next: string;
    let nextPos: number;
    if (end > start) {
      next = draft.slice(0, start) + draft.slice(end);
      nextPos = start;
    } else {
      next = draft.slice(0, start - 1) + draft.slice(end);
      nextPos = Math.max(0, start - 1);
    }
    setDraft(next);
    requestAnimationFrame(() => {
      if (!inputRef.current) return;
      inputRef.current.focus();
      inputRef.current.setSelectionRange(nextPos, nextPos);
    });
  }, [draft, setDraft]);

  const moveCursor = useCallback(
    (delta: number) => {
      const el = inputRef.current;
      const cur = el?.selectionStart ?? draft.length;
      const nextPos = Math.max(0, Math.min(draft.length, cur + delta));
      requestAnimationFrame(() => {
        if (!inputRef.current) return;
        inputRef.current.focus();
        inputRef.current.setSelectionRange(nextPos, nextPos);
      });
    },
    [draft.length],
  );

  const clearDraft = useCallback(() => {
    setDraft('');
    requestAnimationFrame(() => {
      inputRef.current?.focus();
    });
  }, [setDraft]);

  return { inputRef, insertAtCursor, backspaceAtCursor, moveCursor, clearDraft };
}

export interface CalcKey {
  label: string;
  insert: string;
  /** Optional cursor offset inside `insert` (counted from start of `insert`) */
  cursorOffset?: number;
  title?: string;
  variant?: 'num' | 'op' | 'fn';
}

const FUNCTION_KEYS: CalcKey[] = [
  { label: 'a/b', insert: '\\frac{}{}', cursorOffset: 6, title: 'Fraction', variant: 'fn' },
  { label: '√', insert: '\\sqrt{}', cursorOffset: 6, title: 'Square root', variant: 'fn' },
  { label: 'x²', insert: '^2', title: 'Squared', variant: 'fn' },
  { label: 'xⁿ', insert: '^{}', cursorOffset: 2, title: 'Power / Exponent', variant: 'fn' },
  { label: 'xₙ', insert: '_{}', cursorOffset: 2, title: 'Subscript', variant: 'fn' },
  { label: '∫', insert: '\\int_{}^{} ', cursorOffset: 6, title: 'Integral', variant: 'fn' },
  { label: '∑', insert: '\\sum_{}^{} ', cursorOffset: 6, title: 'Summation', variant: 'fn' },
  { label: 'd/dx', insert: '\\frac{d}{dx}', title: 'Derivative', variant: 'fn' },
  { label: 'sin', insert: '\\sin()', cursorOffset: 5, title: 'Sine', variant: 'fn' },
  { label: 'cos', insert: '\\cos()', cursorOffset: 5, title: 'Cosine', variant: 'fn' },
  { label: 'tan', insert: '\\tan()', cursorOffset: 5, title: 'Tangent', variant: 'fn' },
  { label: 'log', insert: '\\log()', cursorOffset: 5, title: 'Logarithm', variant: 'fn' },
  { label: 'ln', insert: '\\ln()', cursorOffset: 4, title: 'Natural log', variant: 'fn' },
  { label: 'lim', insert: '\\lim_{x \\to } ', cursorOffset: 12, title: 'Limit', variant: 'fn' },
  { label: 'π', insert: '\\pi', title: 'Pi', variant: 'fn' },
  { label: '∞', insert: '\\infty', title: 'Infinity', variant: 'fn' },
];

const KEYPAD_ROWS: CalcKey[][] = [
  [
    { label: '7', insert: '7', variant: 'num' },
    { label: '8', insert: '8', variant: 'num' },
    { label: '9', insert: '9', variant: 'num' },
    { label: '÷', insert: '\\div ', title: 'Divide', variant: 'op' },
    { label: '(', insert: '(', variant: 'op' },
  ],
  [
    { label: '4', insert: '4', variant: 'num' },
    { label: '5', insert: '5', variant: 'num' },
    { label: '6', insert: '6', variant: 'num' },
    { label: '×', insert: '\\times ', title: 'Multiply', variant: 'op' },
    { label: ')', insert: ')', variant: 'op' },
  ],
  [
    { label: '1', insert: '1', variant: 'num' },
    { label: '2', insert: '2', variant: 'num' },
    { label: '3', insert: '3', variant: 'num' },
    { label: '−', insert: '-', title: 'Minus', variant: 'op' },
    { label: '=', insert: ' = ', title: 'Equals', variant: 'op' },
  ],
  [
    { label: '0', insert: '0', variant: 'num' },
    { label: '.', insert: '.', variant: 'num' },
    { label: 'x', insert: 'x', variant: 'num' },
    { label: '+', insert: '+', title: 'Plus', variant: 'op' },
    { label: 'y', insert: 'y', variant: 'num' },
  ],
];

const SYMBOL_KEYS: CalcKey[] = [
  { label: '±', insert: '\\pm ', title: 'Plus-minus' },
  { label: '≤', insert: '\\le ', title: 'Less than or equal' },
  { label: '≥', insert: '\\ge ', title: 'Greater than or equal' },
  { label: '≠', insert: '\\neq ', title: 'Not equal' },
  { label: '≈', insert: '\\approx ', title: 'Approximately equal' },
  { label: 'θ', insert: '\\theta', title: 'Theta' },
  { label: 'α', insert: '\\alpha', title: 'Alpha' },
  { label: 'β', insert: '\\beta', title: 'Beta' },
  { label: 'μ', insert: '\\mu', title: 'Mu' },
  { label: 'σ', insert: '\\sigma', title: 'Sigma' },
  { label: 'λ', insert: '\\lambda', title: 'Lambda' },
  { label: '→', insert: '\\to ', title: 'Arrow / approaches' },
  { label: '∈', insert: '\\in ', title: 'Element of' },
  { label: '| |', insert: '|{}|', cursorOffset: 2, title: 'Absolute value' },
  { label: 'Space', insert: ' ', title: 'Insert space' },
];

interface FormulaCalculatorKeypadProps {
  compact?: boolean;
  onInsert: (text: string, cursorOffset?: number) => void;
  onBackspace: () => void;
  onClear: () => void;
  onMoveCursor: (delta: number) => void;
}

export const FormulaCalculatorKeypad: React.FC<FormulaCalculatorKeypadProps> = ({
  compact = false,
  onInsert,
  onBackspace,
  onClear,
  onMoveCursor,
}) => {
  const btnPad = compact
    ? 'min-h-[36px] sm:min-h-0 py-1.5 sm:py-1 text-xs sm:text-[11px]'
    : 'min-h-[38px] sm:min-h-0 py-2 sm:py-1.5 text-xs';

  return (
    <div className="space-y-2 select-none">
      {/* Control Row: Cursor & Edit Actions */}
      <div className="grid grid-cols-4 gap-1">
        <button
          type="button"
          onClick={() => onMoveCursor(-1)}
          title="Move cursor left"
          className={`rounded border bg-background font-medium hover:bg-accent ${btnPad}`}
        >
          ←
        </button>
        <button
          type="button"
          onClick={() => onMoveCursor(1)}
          title="Move cursor right"
          className={`rounded border bg-background font-medium hover:bg-accent ${btnPad}`}
        >
          →
        </button>
        <button
          type="button"
          onClick={onBackspace}
          title="Backspace (delete 1 character)"
          aria-label="Calculator Backspace"
          className={`inline-flex items-center justify-center gap-1 rounded border bg-amber-500/10 font-medium text-amber-700 dark:text-amber-300 hover:bg-amber-500/20 ${btnPad}`}
        >
          <Delete className="h-3.5 w-3.5" />
          <span>⌫</span>
        </button>
        <button
          type="button"
          onClick={onClear}
          title="Clear formula input"
          aria-label="Clear formula input"
          className={`rounded border bg-destructive/10 font-semibold text-destructive hover:bg-destructive/20 ${btnPad}`}
        >
          AC
        </button>
      </div>

      {/* Scientific & Calculus Functions */}
      <div className="grid grid-cols-4 sm:grid-cols-8 gap-1">
        {FUNCTION_KEYS.map((key) => (
          <button
            key={key.label}
            type="button"
            title={key.title || key.label}
            onClick={() => onInsert(key.insert, key.cursorOffset)}
            className={`rounded border bg-muted/60 font-medium hover:bg-accent ${btnPad}`}
          >
            {key.label}
          </button>
        ))}
      </div>

      {/* Calculator Number & Operator Pad */}
      <div className="space-y-1">
        {KEYPAD_ROWS.map((row, rowIdx) => (
          <div key={rowIdx} className="grid grid-cols-5 gap-1">
            {row.map((key) => (
              <button
                key={key.label}
                type="button"
                title={key.title || key.label}
                onClick={() => onInsert(key.insert, key.cursorOffset)}
                className={`rounded border font-medium transition-colors ${btnPad} ${
                  key.variant === 'op'
                    ? 'bg-primary/10 text-primary border-primary/25 hover:bg-primary/20'
                    : 'bg-background hover:bg-accent'
                }`}
              >
                {key.label}
              </button>
            ))}
          </div>
        ))}
      </div>

      {/* Extra Math Symbols */}
      <div className="flex flex-wrap gap-1">
        {SYMBOL_KEYS.map((key) => (
          <button
            key={key.label}
            type="button"
            title={key.title || key.label}
            onClick={() => onInsert(key.insert, key.cursorOffset)}
            className="rounded border bg-background px-2.5 py-1.5 sm:px-2 sm:py-0.5 text-xs sm:text-[11px] hover:bg-accent"
          >
            {key.label}
          </button>
        ))}
      </div>
    </div>
  );
};
