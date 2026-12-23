import React, { useEffect, useRef, useState } from 'react';
import { LuSearch } from 'react-icons/lu';
import { launchFormulaGoogleSearch } from '@/lib/dictionary';
import {
  FormulaCalculatorKeypad,
  useFormulaInputHelpers,
} from './FormulaCalculatorKeypad';

export type SimpleFormulaKind =
  | 'plain'
  | 'fraction'
  | 'integral'
  | 'sum'
  | 'derivative'
  | 'sqrt'
  | 'matrix';

const FORMULA_PRESETS: Array<[SimpleFormulaKind, string]> = [
  ['plain', 'Calculator'],
  ['fraction', 'Fraction (a/b)'],
  ['integral', 'Integral (∫)'],
  ['sum', 'Summation (∑)'],
  ['derivative', 'Derivative (d/dx)'],
  ['sqrt', 'Square Root (√)'],
  ['matrix', '2×2 Matrix'],
];

interface FormulaEditorPanelProps {
  draft: string;
  onChangeDraft: (next: string) => void;
  onCommit: () => void;
  onCancel: () => void;
}

export const FormulaEditorPanel: React.FC<FormulaEditorPanelProps> = ({
  draft,
  onChangeDraft,
  onCommit,
  onCancel,
}) => {
  const [mode, setMode] = useState<'simple' | 'code'>('simple');
  const [kind, setKind] = useState<SimpleFormulaKind>('plain');
  const [lhs, setLhs] = useState('');
  const [valA, setValA] = useState('a');
  const [valB, setValB] = useState('b');
  const [valC, setValC] = useState('f(x)');
  const [valD, setValD] = useState('x');
  const [searchError, setSearchError] = useState<string | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    requestAnimationFrame(() => {
      panelRef.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    });
  }, []);

  const {
    inputRef,
    insertAtCursor,
    backspaceAtCursor,
    moveCursor,
    clearDraft,
  } = useFormulaInputHelpers(draft, onChangeDraft);

  useEffect(() => {
    if (mode === 'code') textareaRef.current?.focus();
    else if (kind === 'plain') inputRef.current?.focus();
  }, [mode, kind, inputRef]);

  const assembleSimpleLatex = (
    nextKind: SimpleFormulaKind,
    nextLhs: string,
    a: string,
    b: string,
    c: string,
    d: string,
  ): string => {
    const prefix = nextLhs.trim() ? `${nextLhs.trim()} = ` : '';
    switch (nextKind) {
      case 'fraction':
        return `${prefix}\\frac{${a || '1'}}{${b || '2'}}`;
      case 'integral':
        return `${prefix}\\int_{${a || '0'}}^{${b || '1'}} ${c || 'f(x)'}\\,d${d || 'x'}`;
      case 'sum':
        return `${prefix}\\sum_{${a || 'i=1'}}^{${b || 'n'}} ${c || 'x_i'}`;
      case 'derivative':
        return `${prefix}\\frac{d}{d${d || 'x'}} \\left(${c || 'f(x)'}\\right)`;
      case 'sqrt':
        return `${prefix}\\sqrt{${c || 'x'}}`;
      case 'matrix':
        return `${prefix}\\begin{pmatrix} ${a || 'a'} & ${b || 'b'} \\\\ ${c || 'c'} & ${d || 'd'} \\end{pmatrix}`;
      case 'plain':
      default:
        return draft;
    }
  };

  const applyKindPreset = (nextKind: SimpleFormulaKind) => {
    setKind(nextKind);
    if (nextKind === 'plain') return;
    let nextLhs = lhs;
    let a = valA;
    let b = valB;
    let c = valC;
    let d = valD;
    if (nextKind === 'fraction') {
      nextLhs = '';
      a = 'a';
      b = 'b';
    } else if (nextKind === 'integral') {
      nextLhs = 'I';
      a = 'a';
      b = 'b';
      c = 'f(x)';
      d = 'x';
    } else if (nextKind === 'sum') {
      nextLhs = 'S';
      a = 'i=1';
      b = 'n';
      c = 'x_i';
    } else if (nextKind === 'derivative') {
      nextLhs = "f'(x)";
      c = 'f(x)';
      d = 'x';
    } else if (nextKind === 'sqrt') {
      nextLhs = 'y';
      c = 'x^2 + 1';
    } else if (nextKind === 'matrix') {
      nextLhs = 'A';
      a = '1';
      b = '0';
      c = '0';
      d = '1';
    }
    setLhs(nextLhs);
    setValA(a);
    setValB(b);
    setValC(c);
    setValD(d);
    onChangeDraft(assembleSimpleLatex(nextKind, nextLhs, a, b, c, d));
  };

  const updateStructured = (
    patch: Partial<{ lhs: string; a: string; b: string; c: string; d: string }>,
  ) => {
    const nextLhs = patch.lhs ?? lhs;
    const a = patch.a ?? valA;
    const b = patch.b ?? valB;
    const c = patch.c ?? valC;
    const d = patch.d ?? valD;
    if (patch.lhs !== undefined) setLhs(nextLhs);
    if (patch.a !== undefined) setValA(a);
    if (patch.b !== undefined) setValB(b);
    if (patch.c !== undefined) setValC(c);
    if (patch.d !== undefined) setValD(d);
    onChangeDraft(assembleSimpleLatex(kind, nextLhs, a, b, c, d));
  };

  return (
    <div
      ref={panelRef}
      contentEditable={false}
      data-formula-editor="true"
      onKeyDown={(e) => e.stopPropagation()}
      onMouseDown={(e) => e.stopPropagation()}
      className="mt-1.5 rounded-md border bg-popover p-3 text-popover-foreground shadow-md no-print space-y-3 max-h-[75dvh] overflow-y-auto"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-semibold">Formula Calculator</span>
        <div className="flex rounded-md bg-muted p-0.5 text-xs">
          <button
            type="button"
            onClick={() => setMode('simple')}
            className={`rounded px-2.5 py-1 ${
              mode === 'simple'
                ? 'bg-background text-foreground shadow-sm font-medium'
                : 'text-muted-foreground'
            }`}
          >
            Simple Mode
          </button>
          <button
            type="button"
            onClick={() => setMode('code')}
            className={`rounded px-2.5 py-1 ${
              mode === 'code'
                ? 'bg-background text-foreground shadow-sm font-medium'
                : 'text-muted-foreground'
            }`}
          >
            LaTeX Code
          </button>
        </div>
      </div>

      {mode === 'simple' ? (
        <div className="space-y-3">
          <div className="flex flex-nowrap overflow-x-auto scrollbar-none sm:flex-wrap gap-1.5 pb-0.5">
            {FORMULA_PRESETS.map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => applyKindPreset(k)}
                className={`rounded border px-2.5 py-1.5 sm:px-2 sm:py-1 text-xs whitespace-nowrap shrink-0 transition-colors ${
                  kind === k
                    ? 'bg-primary text-primary-foreground border-primary'
                    : 'bg-background hover:bg-accent'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {kind === 'plain' ? (
            <div className="space-y-2.5">
              <input
                ref={inputRef}
                value={draft}
                onChange={(e) => onChangeDraft(e.target.value)}
                onKeyDown={(e) => {
                  e.stopPropagation();
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    onCommit();
                  } else if (e.key === 'Escape') {
                    e.preventDefault();
                    onCancel();
                  }
                }}
                placeholder="Tap calculator keys or type (e.g. y = \frac{x^2}{2})"
                className="w-full rounded border bg-background px-2.5 py-1.5 text-sm font-mono focus:outline-none focus:ring-1 focus:ring-ring"
              />
              <FormulaCalculatorKeypad
                onInsert={insertAtCursor}
                onBackspace={backspaceAtCursor}
                onClear={clearDraft}
                onMoveCursor={moveCursor}
              />
            </div>
          ) : (
            <div className="grid gap-2 sm:grid-cols-2 md:grid-cols-3 text-xs">
              <label className="space-y-1">
                <span className="text-[11px] text-muted-foreground">
                  Left side (optional, e.g. y or E[X])
                </span>
                <input
                  value={lhs}
                  onChange={(e) => updateStructured({ lhs: e.target.value })}
                  className="w-full rounded border bg-background px-2 py-1 text-xs"
                />
              </label>

              {(kind === 'fraction' ||
                kind === 'integral' ||
                kind === 'sum' ||
                kind === 'matrix') && (
                <label className="space-y-1">
                  <span className="text-[11px] text-muted-foreground">
                    {kind === 'fraction'
                      ? 'Top (Numerator)'
                      : kind === 'matrix'
                        ? 'Top-Left'
                        : 'Lower Limit'}
                  </span>
                  <input
                    value={valA}
                    onChange={(e) => updateStructured({ a: e.target.value })}
                    className="w-full rounded border bg-background px-2 py-1 text-xs"
                  />
                </label>
              )}

              {(kind === 'fraction' ||
                kind === 'integral' ||
                kind === 'sum' ||
                kind === 'matrix') && (
                <label className="space-y-1">
                  <span className="text-[11px] text-muted-foreground">
                    {kind === 'fraction'
                      ? 'Bottom (Denominator)'
                      : kind === 'matrix'
                        ? 'Top-Right'
                        : 'Upper Limit'}
                  </span>
                  <input
                    value={valB}
                    onChange={(e) => updateStructured({ b: e.target.value })}
                    className="w-full rounded border bg-background px-2 py-1 text-xs"
                  />
                </label>
              )}

              {kind !== 'fraction' && (
                <label className="space-y-1">
                  <span className="text-[11px] text-muted-foreground">
                    {kind === 'matrix' ? 'Bottom-Left' : 'Expression'}
                  </span>
                  <input
                    value={valC}
                    onChange={(e) => updateStructured({ c: e.target.value })}
                    className="w-full rounded border bg-background px-2 py-1 text-xs"
                  />
                </label>
              )}

              {(kind === 'integral' ||
                kind === 'derivative' ||
                kind === 'matrix') && (
                <label className="space-y-1">
                  <span className="text-[11px] text-muted-foreground">
                    {kind === 'matrix' ? 'Bottom-Right' : 'Variable (e.g. x)'}
                  </span>
                  <input
                    value={valD}
                    onChange={(e) => updateStructured({ d: e.target.value })}
                    className="w-full rounded border bg-background px-2 py-1 text-xs"
                  />
                </label>
              )}
            </div>
          )}
        </div>
      ) : (
        <textarea
          ref={textareaRef}
          rows={3}
          value={draft}
          onChange={(e) => onChangeDraft(e.target.value)}
          onKeyDown={(e) => {
            e.stopPropagation();
            if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
              e.preventDefault();
              onCommit();
            } else if (e.key === 'Escape') {
              e.preventDefault();
              onCancel();
            }
          }}
          className="w-full rounded border bg-background p-2 font-mono text-xs focus:outline-none focus:ring-1 focus:ring-ring"
          placeholder="Enter block LaTeX equation..."
        />
      )}

      {searchError && (
        <div
          role="alert"
          className="rounded border border-destructive/40 bg-destructive/10 px-2.5 py-1.5 text-[11px] text-destructive"
        >
          {searchError}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        <button
          type="button"
          onClick={() => {
            const res = launchFormulaGoogleSearch(draft);
            setSearchError(res.ok ? null : res.error);
          }}
          title="Search this formula on Google"
          className="inline-flex items-center gap-1 rounded border px-3 py-2 sm:px-2.5 sm:py-1 text-xs hover:bg-accent"
        >
          <LuSearch className="h-3.5 w-3.5" />
          <span>Search Google</span>
        </button>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="rounded border px-3.5 py-2 sm:px-2.5 sm:py-1 text-xs hover:bg-accent"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onCommit}
            className="rounded bg-primary px-4 py-2 sm:px-3 sm:py-1 text-xs text-primary-foreground"
          >
            Save Formula
          </button>
        </div>
      </div>
    </div>
  );
};
