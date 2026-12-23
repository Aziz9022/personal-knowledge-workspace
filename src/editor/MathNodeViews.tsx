import React, { useEffect, useRef, useState } from 'react';
import { NodeViewWrapper, type NodeViewProps } from '@tiptap/react';
import katex from 'katex';
import { LuSearch } from 'react-icons/lu';
import { launchFormulaGoogleSearch } from '@/lib/dictionary';
import {
  consumeAutoOpenFormulaDetails,
  FormulaCalculatorKeypad,
  useFormulaInputHelpers,
} from './FormulaCalculatorKeypad';
import { FormulaEditorPanel } from './FormulaEditorPanel';

export const MathInlineView: React.FC<NodeViewProps> = ({
  editor,
  getPos,
  node,
  updateAttributes,
  selected,
}) => {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(String(node.attrs.latex || ''));
  const [mode, setMode] = useState<'simple' | 'code'>('simple');
  const [searchError, setSearchError] = useState<string | null>(null);
  const [revertOnCancel, setRevertOnCancel] = useState<string | null>(null);
  const popoverRef = useRef<HTMLSpanElement>(null);

  const {
    inputRef,
    insertAtCursor,
    backspaceAtCursor,
    moveCursor,
    clearDraft,
  } = useFormulaInputHelpers(draft, setDraft);

  useEffect(() => {
    const details = consumeAutoOpenFormulaDetails();
    if (details.autoOpen) {
      setEditing(true);
      if (details.revertText !== null) {
        setRevertOnCancel(details.revertText);
      }
    }
  }, []);

  useEffect(() => {
    setDraft(String(node.attrs.latex || ''));
  }, [node.attrs.latex]);

  useEffect(() => {
    if (editing) {
      inputRef.current?.focus();
      requestAnimationFrame(() => {
        popoverRef.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      });
    }
  }, [editing, mode, inputRef]);

  const previewSource = editing ? draft : String(node.attrs.latex || '');
  const html = katex.renderToString(previewSource || '\\square', {
    throwOnError: false,
    displayMode: false,
  });

  const commit = () => {
    setRevertOnCancel(null);
    updateAttributes({ latex: draft.trim() || 'x' });
    setEditing(false);
  };

  const cancel = () => {
    if (revertOnCancel !== null && typeof getPos === 'function') {
      const pos = getPos();
      if (typeof pos === 'number') {
        const plain = revertOnCancel;
        setRevertOnCancel(null);
        setEditing(false);
        editor
          .chain()
          .focus()
          .insertContentAt({ from: pos, to: pos + node.nodeSize }, plain)
          .run();
        return;
      }
    }
    setDraft(String(node.attrs.latex || ''));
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
          ref={popoverRef}
          contentEditable={false}
          data-formula-editor="true"
          onKeyDown={(e) => e.stopPropagation()}
          onMouseDown={(e) => e.stopPropagation()}
          className="fixed inset-x-2 bottom-2 sm:inset-auto sm:absolute sm:left-0 sm:top-full z-40 sm:mt-1 flex sm:w-[24rem] max-h-[75dvh] overflow-y-auto flex-col gap-2 rounded-lg sm:rounded-md border bg-popover p-3 sm:p-2.5 text-popover-foreground shadow-2xl sm:shadow-lg no-print"
        >
          <span className="flex items-center justify-between text-[11px]">
            <span className="font-semibold text-foreground">Inline Formula Calculator</span>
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
                Calculator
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

          <span
            className="rounded border bg-muted/30 px-2 py-1.5 text-center text-sm"
            dangerouslySetInnerHTML={{ __html: html }}
          />

          <input
            ref={inputRef}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              e.stopPropagation();
              if (e.key === 'Enter') {
                e.preventDefault();
                commit();
              } else if (e.key === 'Escape') {
                e.preventDefault();
                cancel();
              }
            }}
            placeholder={
              mode === 'simple'
                ? 'Tap calculator keys or type (e.g. x^2 + y^2 = r^2)'
                : 'LaTeX expression...'
            }
            className={`w-full rounded border bg-background px-2 py-1 text-xs focus:outline-none focus:ring-1 focus:ring-ring ${
              mode === 'code' ? 'font-mono' : ''
            }`}
          />

          {mode === 'simple' && (
            <FormulaCalculatorKeypad
              compact
              onInsert={insertAtCursor}
              onBackspace={backspaceAtCursor}
              onClear={clearDraft}
              onMoveCursor={moveCursor}
            />
          )}

          {searchError && (
            <span
              role="alert"
              className="rounded border border-destructive/40 bg-destructive/10 px-2 py-1 text-[11px] text-destructive"
            >
              {searchError}
            </span>
          )}

          <span className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <button
              type="button"
              onClick={() => {
                const res = launchFormulaGoogleSearch(draft);
                setSearchError(res.ok ? null : res.error);
              }}
              title="Search this formula on Google"
              className="inline-flex items-center gap-1 rounded border px-2.5 py-1.5 sm:px-2 sm:py-0.5 text-xs sm:text-[11px] hover:bg-accent"
            >
              <LuSearch className="h-3 w-3" />
              <span>Search Google</span>
            </button>
            <span className="flex items-center gap-2">
              <button
                type="button"
                onClick={cancel}
                className="rounded border px-3 py-1.5 sm:px-2 sm:py-0.5 text-xs sm:text-[11px] hover:bg-accent"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={commit}
                className="rounded bg-primary px-3.5 py-1.5 sm:px-2.5 sm:py-0.5 text-xs sm:text-[11px] text-primary-foreground"
              >
                Done
              </button>
            </span>
          </span>
        </span>
      )}
    </NodeViewWrapper>
  );
};

export const MathBlockView: React.FC<NodeViewProps> = ({
  editor,
  getPos,
  node,
  updateAttributes,
  selected,
}) => {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(String(node.attrs.latex || ''));
  const [revertOnCancel, setRevertOnCancel] = useState<string | null>(null);

  useEffect(() => {
    const details = consumeAutoOpenFormulaDetails();
    if (details.autoOpen) {
      setEditing(true);
      if (details.revertText !== null) {
        setRevertOnCancel(details.revertText);
      }
    }
  }, []);

  useEffect(() => {
    setDraft(String(node.attrs.latex || ''));
  }, [node.attrs.latex]);

  const previewSource = editing ? draft : String(node.attrs.latex || '');
  const html = katex.renderToString(previewSource || '\\square', {
    throwOnError: false,
    displayMode: true,
  });

  const commit = () => {
    setRevertOnCancel(null);
    updateAttributes({ latex: draft.trim() || '0' });
    setEditing(false);
  };

  const cancel = () => {
    if (revertOnCancel !== null && typeof getPos === 'function') {
      const pos = getPos();
      if (typeof pos === 'number') {
        const plain = revertOnCancel;
        setRevertOnCancel(null);
        setEditing(false);
        editor
          .chain()
          .focus()
          .insertContentAt({ from: pos, to: pos + node.nodeSize }, plain)
          .run();
        return;
      }
    }
    setDraft(String(node.attrs.latex || ''));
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
          onCancel={cancel}
        />
      )}
    </NodeViewWrapper>
  );
};
