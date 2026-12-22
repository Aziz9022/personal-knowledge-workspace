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
            <option key={lang.value} value={lang.value} className="bg-popover text-popover-foreground">
              {lang.label}
            </option>
          ))}
        </select>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1 rounded px-2 py-0.5 hover:bg-accent hover:text-accent-foreground"
        >
          {copied ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
          <span>{copied ? 'Copied' : 'Copy'}</span>
        </button>
      </div>
      <pre className="!my-0 !border-0 !bg-transparent p-3 overflow-x-auto">
        <NodeViewContent as="code" />
      </pre>
    </NodeViewWrapper>
  );
};

const MATH_SNIPPETS = [
  { label: 'Frac', tex: '\\frac{a}{b}' },
  { label: 'Int', tex: '\\int_{a}^{b} f(x)\\,dx' },
  { label: 'Sum', tex: '\\sum_{i=1}^{n} x_i' },
  { label: 'Deriv', tex: '\\frac{d}{dx}' },
  { label: 'Matrix', tex: '\\begin{pmatrix} a & b \\\\ c & d \\end{pmatrix}' },
  { label: 'Prob', tex: '\\mathbb{P}(A \\mid B)' },
];

export const MathInlineView: React.FC<NodeViewProps> = ({
  node,
  updateAttributes,
  selected,
}) => {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(String(node.attrs.latex || ''));
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setDraft(String(node.attrs.latex || ''));
  }, [node.attrs.latex]);

  useEffect(() => {
    if (editing) inputRef.current?.focus();
  }, [editing]);

  const html = katex.renderToString(String(node.attrs.latex || ''), {
    throwOnError: false,
    displayMode: false,
  });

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
        title="Click to edit inline math"
        dangerouslySetInnerHTML={{ __html: html }}
      />
      {editing && (
        <span
          contentEditable={false}
          className="absolute left-0 top-full z-30 mt-1 flex w-72 flex-col gap-2 rounded-md border bg-popover p-2.5 text-popover-foreground shadow-lg no-print"
        >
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
            placeholder="LaTeX expression..."
            className="w-full rounded border bg-background px-2 py-1 font-mono text-xs focus:outline-none focus:ring-1 focus:ring-ring"
          />
          <div className="flex flex-wrap gap-1">
            {MATH_SNIPPETS.slice(0, 4).map((s) => (
              <button
                key={s.label}
                type="button"
                onClick={() => setDraft((prev) => prev + s.tex)}
                className="rounded border px-1.5 py-0.5 text-[11px] hover:bg-accent"
              >
                {s.label}
              </button>
            ))}
            <button
              type="button"
              onClick={commit}
              className="ml-auto rounded bg-primary px-2 py-0.5 text-[11px] text-primary-foreground"
            >
              Done
            </button>
          </div>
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
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    setDraft(String(node.attrs.latex || ''));
  }, [node.attrs.latex]);

  useEffect(() => {
    if (editing) textareaRef.current?.focus();
  }, [editing]);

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
        dangerouslySetInnerHTML={{ __html: html }}
      />
      {editing && (
        <div
          contentEditable={false}
          className="mt-1 rounded-md border bg-popover p-3 text-popover-foreground shadow-sm no-print"
        >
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
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            {MATH_SNIPPETS.map((s) => (
              <button
                key={s.label}
                type="button"
                onClick={() => setDraft((prev) => (prev ? `${prev} ${s.tex}` : s.tex))}
                className="rounded border px-2 py-0.5 text-xs hover:bg-accent"
              >
                {s.label}
              </button>
            ))}
            <div className="ml-auto flex gap-2">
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
                className="rounded bg-primary px-2.5 py-1 text-xs text-primary-foreground"
              >
                Apply (Ctrl+Enter)
              </button>
            </div>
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
