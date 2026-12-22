import React, { useEffect, useRef, useState } from 'react';
import { NodeViewWrapper, type NodeViewProps } from '@tiptap/react';
import katex from 'katex';
import { FormulaEditorPanel, MATH_SYMBOLS } from './FormulaEditorPanel';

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
    { throwOnError: false, displayMode: false },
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

  useEffect(() => {
    setDraft(String(node.attrs.latex || ''));
  }, [node.attrs.latex]);

  const html = katex.renderToString(
    editing ? draft : String(node.attrs.latex || ''),
    { throwOnError: false, displayMode: true },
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
        <FormulaEditorPanel
          draft={draft}
          onChangeDraft={setDraft}
          onCommit={commit}
          onCancel={() => setEditing(false)}
        />
      )}
    </NodeViewWrapper>
  );
};
