import React, { useEffect, useRef, useState } from 'react';
import {
  NodeViewContent,
  NodeViewWrapper,
  type NodeViewProps,
} from '@tiptap/react';
import katex from 'katex';
import {
  AlertTriangle,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Info,
  Lightbulb,
} from 'lucide-react';
import { useWorkspaceEditorContext } from './EditorContext';

const CODE_LANGUAGES = [
  { value: 'plaintext', label: 'Plain Text' },
  { value: 'python', label: 'Python' },
  { value: 'sql', label: 'SQL' },
  { value: 'javascript', label: 'JavaScript' },
  { value: 'typescript', label: 'TypeScript' },
  { value: 'json', label: 'JSON' },
  { value: 'bash', label: 'Bash' },
  { value: 'css', label: 'CSS' },
  { value: 'xml', label: 'HTML / XML' },
];

export const CodeBlockView: React.FC<NodeViewProps> = ({
  node,
  updateAttributes,
}) => {
  const [copied, setCopied] = useState(false);
  const language = String(node.attrs.language || 'plaintext');

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(node.textContent);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // Ignore clipboard failure
    }
  };

  return (
    <NodeViewWrapper className="relative my-3 rounded-md border bg-muted/60">
      <div
        className="flex items-center justify-between border-b px-3 py-1.5 text-xs text-muted-foreground no-print"
        contentEditable={false}
      >
        <select
          value={language}
          onChange={(e) => updateAttributes({ language: e.target.value })}
          className="rounded bg-transparent px-1.5 py-0.5 text-xs font-medium text-foreground focus:outline-none focus:ring-1 focus:ring-ring"
          aria-label="Code language"
        >
          {CODE_LANGUAGES.map((lang) => (
            <option
              key={lang.value}
              value={lang.value}
              className="bg-popover text-popover-foreground"
            >
              {lang.label}
            </option>
          ))}
        </select>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1 rounded px-2 py-0.5 hover:bg-accent hover:text-accent-foreground"
        >
          {copied ? (
            <Check className="h-3.5 w-3.5 text-emerald-500" />
          ) : (
            <Copy className="h-3.5 w-3.5" />
          )}
          <span>{copied ? 'Copied' : 'Copy'}</span>
        </button>
      </div>
      <pre className="!my-0 !border-0 !bg-transparent p-3 overflow-x-auto">
        <NodeViewContent as="code" />
      </pre>
    </NodeViewWrapper>
  );
};

type SimpleFormulaKind =
  | 'plain'
  | 'fraction'
  | 'integral'
  | 'sum'
  | 'derivative'
  | 'sqrt'
  | 'matrix';

const MATH_SYMBOLS = [
  { display: '±', tex: '\\pm ' },
  { display: '×', tex: '\\times ' },
  { display: '≤', tex: '\\le ' },
  { display: '≥', tex: '\\ge ' },
  { display: '≠', tex: '\\neq ' },
  { display: '≈', tex: '\\approx ' },
  { display: '∞', tex: '\\infty' },
  { display: 'π', tex: '\\pi' },
  { display: 'θ', tex: '\\theta' },
  { display: 'μ', tex: '\\mu' },
  { display: 'σ', tex: '\\sigma' },
  { display: 'λ', tex: '\\lambda' },
  { display: 'α', tex: '\\alpha' },
  { display: 'β', tex: '\\beta' },
  { display: '→', tex: '\\to ' },
  { display: '∈', tex: '\\in ' },
];

export const MathInlineView: React.FC<NodeViewProps> = ({
  node,
  updateAttributes,
  selected,
}) => {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(String(node.attrs.latex || ''));
  const [mode, setMode] = useState<'simple' | 'code'>('simple');
  const [fracNum, setFracNum] = useState('a');
  const [fracDen, setFracDen] = useState('b');
  const [showFracHelper, setShowFracHelper] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setDraft(String(node.attrs.latex || ''));
  }, [node.attrs.latex]);

  useEffect(() => {
    if (editing) inputRef.current?.focus();
  }, [editing]);

  const html = katex.renderToString(
    editing ? draft : String(node.attrs.latex || ''),
    {
      throwOnError: false,
      displayMode: false,
    },
  );

  const commit = () => {
    updateAttributes({ latex: draft.trim() || 'x' });
    setEditing(false);
  };

  return (
    <NodeViewWrapper as="span" className="relative inline-block">
      <span
        contentEditable={false}
        onClick={() => setEditing(true)}
        className={`math-node-inline ${selected ? 'ring-1 ring-primary' : ''}`}
        title="Click to edit inline formula"
        dangerouslySetInnerHTML={{ __html: html }}
      />
      {editing && (
        <span
          contentEditable={false}
          className="absolute left-0 top-full z-30 mt-1 flex w-80 flex-col gap-2 rounded-md border bg-popover p-2.5 text-popover-foreground shadow-lg no-print"
        >
          <span className="flex items-center justify-between text-[11px]">
            <span className="font-medium text-foreground">Edit Inline Formula</span>
            <span className="flex rounded bg-muted p-0.5">
              <button
                type="button"
                onClick={() => setMode('simple')}
                className={`rounded px-1.5 py-0.5 ${
                  mode === 'simple'
                    ? 'bg-background shadow-sm font-medium'
                    : 'text-muted-foreground'
                }`}
              >
                Simple
              </button>
              <button
                type="button"
                onClick={() => setMode('code')}
                className={`rounded px-1.5 py-0.5 ${
                  mode === 'code'
                    ? 'bg-background shadow-sm font-medium'
                    : 'text-muted-foreground'
                }`}
              >
                LaTeX
              </button>
            </span>
          </span>

          <input
            ref={inputRef}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                commit();
              } else if (e.key === 'Escape') {
                setEditing(false);
              }
            }}
            placeholder={
              mode === 'simple'
                ? 'Type formula (e.g. x^2 + y^2 = r^2)'
                : 'LaTeX expression...'
            }
            className={`w-full rounded border bg-background px-2 py-1 text-xs focus:outline-none focus:ring-1 focus:ring-ring ${
              mode === 'code' ? 'font-mono' : ''
            }`}
          />

          {mode === 'simple' && (
            <span className="space-y-1.5">
              <span className="flex flex-wrap gap-1">
                {MATH_SYMBOLS.slice(0, 10).map((sym) => (
                  <button
                    key={sym.display}
                    type="button"
                    onClick={() => setDraft((prev) => prev + sym.tex)}
                    className="rounded border px-1.5 py-0.5 text-xs hover:bg-accent"
                  >
                    {sym.display}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setShowFracHelper((v) => !v)}
                  className="rounded border px-1.5 py-0.5 text-[11px] hover:bg-accent"
                >
                  a/b Fraction
                </button>
              </span>

              {showFracHelper && (
                <span className="flex items-center gap-1 rounded border bg-muted/40 p-1.5 text-xs">
                  <input
                    value={fracNum}
                    onChange={(e) => setFracNum(e.target.value)}
                    placeholder="top"
                    className="w-16 rounded border bg-background px-1.5 py-0.5 text-xs"
                  />
                  <span>/</span>
                  <input
                    value={fracDen}
                    onChange={(e) => setFracDen(e.target.value)}
                    placeholder="bottom"
                    className="w-16 rounded border bg-background px-1.5 py-0.5 text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      setDraft(
                        (prev) =>
                          `${prev ? prev + ' ' : ''}\\frac{${fracNum || 'a'}}{${fracDen || 'b'}}`,
                      );
                      setShowFracHelper(false);
                    }}
                    className="ml-auto rounded bg-secondary px-2 py-0.5 text-[11px] font-medium hover:bg-secondary/80"
                  >
                    Insert
                  </button>
                </span>
              )}
            </span>
          )}

          <span className="flex items-center justify-end gap-1.5">
            <button
              type="button"
              onClick={() => setEditing(false)}
              className="rounded border px-2 py-0.5 text-[11px] hover:bg-accent"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={commit}
              className="rounded bg-primary px-2.5 py-0.5 text-[11px] text-primary-foreground"
            >
              Done
            </button>
          </span>
        </span>
      )}
    </NodeViewWrapper>
  );
};

export const MathBlockView: React.FC<NodeViewProps> = ({
  node,
  updateAttributes,
  selected,
}) => {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(String(node.attrs.latex || ''));
  const [mode, setMode] = useState<'simple' | 'code'>('simple');
  const [kind, setKind] = useState<SimpleFormulaKind>('plain');

  const [lhs, setLhs] = useState('');
  const [valA, setValA] = useState('a');
  const [valB, setValB] = useState('b');
  const [valC, setValC] = useState('f(x)');
  const [valD, setValD] = useState('x');

  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    setDraft(String(node.attrs.latex || ''));
  }, [node.attrs.latex]);

  useEffect(() => {
    if (editing && mode === 'code') textareaRef.current?.focus();
  }, [editing, mode]);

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
    setDraft(assembleSimpleLatex(nextKind, nextLhs, a, b, c, d));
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
    setDraft(assembleSimpleLatex(kind, nextLhs, a, b, c, d));
  };

  const html = katex.renderToString(
    editing ? draft : String(node.attrs.latex || ''),
    {
      throwOnError: false,
      displayMode: true,
    },
  );

  const commit = () => {
    updateAttributes({ latex: draft.trim() || '0' });
    setEditing(false);
  };

  return (
    <NodeViewWrapper className="my-3">
      <div
        contentEditable={false}
        onClick={() => !editing && setEditing(true)}
        className={`math-node-block ${selected ? 'ring-1 ring-primary' : ''}`}
        title="Click to edit equation"
        dangerouslySetInnerHTML={{ __html: html }}
      />
      {editing && (
        <div
          contentEditable={false}
          className="mt-1 rounded-md border bg-popover p-3 text-popover-foreground shadow-sm no-print space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold">Formula Editor</span>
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
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    ['plain', 'Free Expression'],
                    ['fraction', 'Fraction (a/b)'],
                    ['integral', 'Integral (∫)'],
                    ['sum', 'Summation (∑)'],
                    ['derivative', 'Derivative (d/dx)'],
                    ['sqrt', 'Square Root (√)'],
                    ['matrix', '2×2 Matrix'],
                  ] as Array<[SimpleFormulaKind, string]>
                ).map(([k, label]) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => applyKindPreset(k)}
                    className={`rounded border px-2 py-1 text-xs transition-colors ${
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
                <div className="space-y-2">
                  <input
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    placeholder="Type values or formula (e.g. E = mc^2 or P(A|B) = 0.75)"
                    className="w-full rounded border bg-background px-2.5 py-1.5 text-sm focus:outline-none focus:ring-1 focus:ring-ring"
                  />
                  <div className="flex flex-wrap gap-1">
                    {MATH_SYMBOLS.map((sym) => (
                      <button
                        key={sym.display}
                        type="button"
                        onClick={() => setDraft((prev) => prev + sym.tex)}
                        className="rounded border px-2 py-0.5 text-xs hover:bg-accent"
                      >
                        {sym.display}
                      </button>
                    ))}
                  </div>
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
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
                  e.preventDefault();
                  commit();
                } else if (e.key === 'Escape') {
                  setEditing(false);
                }
              }}
              className="w-full rounded border bg-background p-2 font-mono text-xs focus:outline-none focus:ring-1 focus:ring-ring"
              placeholder="Enter block LaTeX equation..."
            />
          )}

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => setEditing(false)}
              className="rounded border px-2.5 py-1 text-xs hover:bg-accent"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={commit}
              className="rounded bg-primary px-3 py-1 text-xs text-primary-foreground"
            >
              Save Formula
            </button>
          </div>
        </div>
      )}
    </NodeViewWrapper>
  );
};

export const CalloutView: React.FC<NodeViewProps> = ({
  node,
  updateAttributes,
}) => {
  const type = String(node.attrs.type || 'note');
  const Icon = type === 'warning' ? AlertTriangle : type === 'tip' ? Lightbulb : Info;

  return (
    <NodeViewWrapper
      className="callout-block flex gap-2.5"
      data-callout-type={type}
    >
      <div className="pt-0.5 no-print" contentEditable={false}>
        <button
          type="button"
          onClick={() => {
            const next = type === 'note' ? 'tip' : type === 'tip' ? 'warning' : 'note';
            updateAttributes({ type: next });
          }}
          title="Click to cycle callout style (Note / Tip / Warning)"
          className="rounded p-0.5 hover:bg-accent"
        >
          <Icon className="h-4 w-4 text-primary" />
        </button>
      </div>
      <div className="min-w-0 flex-1">
        <NodeViewContent />
      </div>
    </NodeViewWrapper>
  );
};

export const ToggleBlockView: React.FC<NodeViewProps> = ({
  node,
  updateAttributes,
}) => {
  const isOpen = Boolean(node.attrs.open);
  const summary = String(node.attrs.summary || 'Toggle details');

  return (
    <NodeViewWrapper className="toggle-block">
      <div className="flex items-center gap-1.5" contentEditable={false}>
        <button
          type="button"
          onClick={() => updateAttributes({ open: !isOpen })}
          className="rounded p-0.5 hover:bg-accent"
          aria-label="Toggle section"
        >
          {isOpen ? (
            <ChevronDown className="h-4 w-4" />
          ) : (
            <ChevronRight className="h-4 w-4" />
          )}
        </button>
        <input
          value={summary}
          onChange={(e) => updateAttributes({ summary: e.target.value })}
          className="flex-1 bg-transparent text-sm font-medium focus:outline-none"
          placeholder="Toggle heading..."
        />
      </div>
      {isOpen && (
        <div className="mt-2 pl-6">
          <NodeViewContent />
        </div>
      )}
    </NodeViewWrapper>
  );
};

export const WikiLinkView: React.FC<NodeViewProps> = ({ node }) => {
  const { resolveNoteByIdOrTitle, onNavigateToNote } = useWorkspaceEditorContext();
  const [hovered, setHovered] = useState(false);

  const noteId = String(node.attrs.noteId || '');
  const fallbackLabel = String(node.attrs.label || 'Untitled');
  const resolved = resolveNoteByIdOrTitle(noteId, fallbackLabel);
  const displayTitle = resolved ? resolved.title : fallbackLabel;

  return (
    <NodeViewWrapper as="span" className="relative inline-block">
      <span
        contentEditable={false}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          onNavigateToNote(resolved?.id ?? noteId, displayTitle);
        }}
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        className={`wikilink-pill ${!resolved ? 'opacity-70 border border-dashed border-amber-500/60' : ''}`}
      >
        [[{displayTitle}]]
      </span>
      {hovered && (
        <span
          contentEditable={false}
          className="absolute left-0 top-full z-30 mt-1 block w-64 rounded-md border bg-popover p-2.5 text-left text-xs text-popover-foreground shadow-lg no-print"
        >
          {resolved ? (
            <>
              <div className="font-semibold text-foreground">{resolved.title}</div>
              <div className="mt-1 line-clamp-3 text-muted-foreground">
                {resolved.contentText || 'Empty note'}
              </div>
            </>
          ) : (
            <div className="text-muted-foreground">
              Unlinked note “{displayTitle}”. Click to create it.
            </div>
          )}
        </span>
      )}
    </NodeViewWrapper>
  );
};
