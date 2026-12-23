import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { Editor } from '@tiptap/react';
import {
  LuBold,
  LuBookA,
  LuCalculator,
  LuCheck,
  LuChevronDown,
  LuCode,
  LuCopy,
  LuHighlighter,
  LuItalic,
  LuLanguages,
  LuLink2,
  LuQuote,
  LuSearch,
  LuSpellCheck,
  LuStrikethrough,
  LuTerminal,
  LuUnderline,
  LuVolume2,
  LuX,
} from 'react-icons/lu';
import { launchGoogleSearch } from '@/lib/dictionary';
import { getConfiguredTtsLanguages, splitSpeechChunks } from '@/lib/tts';
import { requestAutoOpenFormula } from './FormulaCalculatorKeypad';
import { useWorkspaceStore } from '@/store/useWorkspaceStore';
import { useTtsStore } from '@/store/useTtsStore';
import { useTranslateStore } from '@/store/useTranslateStore';
import { useDictionaryStore } from '@/store/useDictionaryStore';
import { useQuoteCardStore } from '@/store/useQuoteCardStore';
import { useGrammarStore } from '@/store/useGrammarStore';

export const HIGHLIGHT_COLORS = [
  { name: 'Yellow', color: '#fef08a' },
  { name: 'Green', color: '#bbf7d0' },
  { name: 'Blue', color: '#bfdbfe' },
  { name: 'Pink', color: '#fbcfe8' },
  { name: 'Orange', color: '#fed7aa' },
] as const;

export interface SelectionMenuAnchor {
  x: number;
  yTop: number;
  yBottom: number;
  selectedText: string;
  initialExpanded: boolean;
}

interface SelectionContextMenuProps {
  editor: Editor;
  noteTitle: string;
  readerMode: boolean;
  anchor: SelectionMenuAnchor | null;
  onClose: () => void;
  onCreateWikiLink: () => void;
  onOfflineAlert: (msg: string) => void;
}

export const SelectionContextMenu: React.FC<SelectionContextMenuProps> = ({
  editor,
  noteTitle,
  readerMode,
  anchor,
  onClose,
  onCreateWikiLink,
  onOfflineAlert,
}) => {
  const settings = useWorkspaceStore((s) => s.settings);
  const speakItems = useTtsStore((s) => s.speakItems);
  const openAndTranslate = useTranslateStore((s) => s.openAndTranslate);
  const closeTranslate = useTranslateStore((s) => s.close);
  const lookupDictionary = useDictionaryStore((s) => s.lookup);
  const closeDictionary = useDictionaryStore((s) => s.close);
  const openQuoteCard = useQuoteCardStore((s) => s.openQuoteCard);
  const runGrammarCheck = useGrammarStore((s) => s.runCheck);

  const menuRef = useRef<HTMLDivElement | null>(null);
  const [expanded, setExpanded] = useState(false);
  const [copied, setCopied] = useState(false);
  const [pos, setPos] = useState<{ top: number; left: number }>({
    top: -9999,
    left: -9999,
  });

  useEffect(() => {
    if (anchor) {
      setExpanded(anchor.initialExpanded);
      setCopied(false);
    }
  }, [anchor]);

  useLayoutEffect(() => {
    if (!anchor || !menuRef.current) return;
    const rect = menuRef.current.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const margin = 8;

    const mainRect = editor.view.dom.closest('main')?.getBoundingClientRect();
    const minLeft = mainRect ? Math.max(margin, mainRect.left + 4) : margin;
    const maxLeft = mainRect
      ? Math.min(vw - rect.width - margin, mainRect.right - rect.width - 4)
      : vw - rect.width - margin;

    let left = anchor.x - rect.width / 2;
    left = Math.max(minLeft, Math.min(left, Math.max(minLeft, maxLeft)));

    const preferBelow = vw < 640 || anchor.yTop - rect.height - 10 < margin;
    let top = preferBelow ? anchor.yBottom + 10 : anchor.yTop - rect.height - 10;
    if (top + rect.height > vh - margin) {
      top = Math.max(margin, anchor.yTop - rect.height - 10);
    }
    if (top < margin) top = margin;

    setPos({ top, left });
  }, [anchor, expanded]);

  useEffect(() => {
    if (!anchor) return;
    const onPointerDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [anchor, onClose]);

  if (!anchor) return null;

  const text = anchor.selectedText;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => {
        setCopied(false);
        onClose();
      }, 650);
    } catch {
      onClose();
    }
  };

  const handleRead = () => {
    const primary = getConfiguredTtsLanguages(settings)[0] ?? {
      lang: 'en-US',
      label: 'English',
    };
    speakItems({
      lang: primary.lang,
      label: primary.label,
      voiceUri: primary.voiceUri,
      rate: settings.ttsRate ?? 1,
      scope: 'selection',
      items: splitSpeechChunks(text).map((chunk) => ({
        text: chunk,
        label: 'Selected text',
      })),
    });
    onClose();
  };

  const handleDefine = () => {
    closeTranslate();
    void lookupDictionary(text, settings.translationAllowOnlineFallback !== false);
    onClose();
  };

  const handleTranslate = () => {
    closeDictionary();
    void openAndTranslate({
      text,
      targetLang: settings.translationTargetLang ?? 'de',
      allowOnlineFallback: settings.translationAllowOnlineFallback !== false,
    });
    onClose();
  };

  const handleSearch = () => {
    const res = launchGoogleSearch(text);
    if (!res.ok) {
      onOfflineAlert(res.error);
    }
    onClose();
  };

  const handleCheckGrammar = () => {
    closeTranslate();
    closeDictionary();
    const noteText = editor.getText({ blockSeparator: '\n' });
    void runGrammarCheck(noteText, settings.translationAllowOnlineFallback !== false);
    onClose();
  };

  const handleShareQuote = () => {
    openQuoteCard(text, noteTitle);
    onClose();
  };

  const handleOpenMathCalculator = () => {
    const cleanLatex = text
      .replace(/^\$\$|\$\$$/g, '')
      .replace(/^\$|\$$/g, '')
      .trim();
    requestAutoOpenFormula(text);
    editor
      .chain()
      .focus()
      .insertContent({
        type: cleanLatex.includes('\n') ? 'mathBlock' : 'mathInline',
        attrs: { latex: cleanLatex || 'x^2' },
      })
      .run();
    onClose();
  };

  return (
    <div
      ref={menuRef}
      role="dialog"
      aria-label="Selection context menu"
      style={{ top: pos.top, left: pos.left }}
      onMouseDown={(e) => e.preventDefault()}
      className="no-print fixed z-50 max-w-[calc(100vw-16px)] select-none"
    >
      <div className="flex flex-wrap items-center gap-1 rounded-lg border bg-popover/95 backdrop-blur px-1.5 py-1 shadow-lg">
        {!readerMode && (
          <>
            <div className="flex items-center gap-1 px-0.5" title="Highlight color">
              <LuHighlighter className="h-3.5 w-3.5 text-muted-foreground mr-0.5" />
              {HIGHLIGHT_COLORS.map((swatch) => {
                const active = editor.isActive('highlight', { color: swatch.color });
                return (
                  <button
                    key={swatch.name}
                    type="button"
                    aria-label={`Highlight ${swatch.name}`}
                    title={`Highlight ${swatch.name}`}
                    onClick={() =>
                      editor.chain().focus().toggleHighlight({ color: swatch.color }).run()
                    }
                    style={{ backgroundColor: swatch.color }}
                    className={`h-4 w-4 rounded-full border transition-transform hover:scale-110 ${
                      active
                        ? 'ring-2 ring-primary ring-offset-1 border-primary'
                        : 'border-black/20'
                    }`}
                  />
                );
              })}
              {editor.isActive('highlight') && (
                <button
                  type="button"
                  aria-label="Remove highlight"
                  title="Remove highlight"
                  onClick={() => editor.chain().focus().unsetHighlight().run()}
                  className="inline-flex h-5 w-5 items-center justify-center rounded hover:bg-accent text-muted-foreground"
                >
                  <LuX className="h-3 w-3" />
                </button>
              )}
            </div>

            <span className="h-4 w-px bg-border mx-0.5" />

            <button
              type="button"
              aria-label="Underline"
              title="Underline"
              onClick={() => editor.chain().focus().toggleUnderline().run()}
              className={`inline-flex h-7 w-7 items-center justify-center rounded text-xs transition-colors ${
                editor.isActive('underline')
                  ? 'bg-accent text-accent-foreground'
                  : 'hover:bg-accent/70'
              }`}
            >
              <LuUnderline className="h-3.5 w-3.5" />
            </button>
          </>
        )}

        <button
          type="button"
          onClick={() => void handleCopy()}
          title="Copy selected text"
          className="inline-flex h-7 items-center gap-1 rounded px-2 text-xs hover:bg-accent"
        >
          {copied ? (
            <>
              <LuCheck className="h-3.5 w-3.5 text-emerald-600" />
              <span>Copied</span>
            </>
          ) : (
            <>
              <LuCopy className="h-3.5 w-3.5" />
              <span>Copy</span>
            </>
          )}
        </button>

        {readerMode && (
          <>
            <button
              type="button"
              onClick={handleRead}
              className="inline-flex h-7 items-center gap-1 rounded px-2 text-xs hover:bg-accent"
            >
              <LuVolume2 className="h-3.5 w-3.5" />
              <span>Read</span>
            </button>
            <button
              type="button"
              onClick={handleDefine}
              className="inline-flex h-7 items-center gap-1 rounded px-2 text-xs hover:bg-accent"
            >
              <LuBookA className="h-3.5 w-3.5" />
              <span>Define</span>
            </button>
            <button
              type="button"
              onClick={handleTranslate}
              className="inline-flex h-7 items-center gap-1 rounded px-2 text-xs hover:bg-accent"
            >
              <LuLanguages className="h-3.5 w-3.5" />
              <span>Translate</span>
            </button>
          </>
        )}

        <button
          type="button"
          aria-expanded={expanded}
          aria-label="More selection actions"
          onClick={() => setExpanded((v) => !v)}
          className={`inline-flex h-7 items-center gap-1 rounded px-2 text-xs font-medium transition-colors ${
            expanded ? 'bg-accent text-accent-foreground' : 'hover:bg-accent/70'
          }`}
        >
          <span>More</span>
          <LuChevronDown
            className={`h-3.5 w-3.5 transition-transform ${expanded ? 'rotate-180' : ''}`}
          />
        </button>
      </div>

      {expanded && (
        <div className="mt-1 w-56 rounded-lg border bg-popover p-1.5 shadow-xl text-xs space-y-0.5">
          {!readerMode && (
            <>
              <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                Actions
              </div>
              <MenuAction
                icon={<LuVolume2 className="h-3.5 w-3.5" />}
                label="Read Selection Aloud"
                onClick={handleRead}
              />
              <MenuAction
                icon={<LuBookA className="h-3.5 w-3.5" />}
                label="Define & Synonyms"
                onClick={handleDefine}
              />
              <MenuAction
                icon={<LuLanguages className="h-3.5 w-3.5" />}
                label="Translate"
                onClick={handleTranslate}
              />
              {settings.proofreadingEnabled !== false &&
                settings.grammarCheck !== false && (
                  <MenuAction
                    icon={<LuSpellCheck className="h-3.5 w-3.5" />}
                    label="Check Grammar & Spelling"
                    onClick={handleCheckGrammar}
                  />
                )}
            </>
          )}
          <MenuAction
            icon={<LuSearch className="h-3.5 w-3.5" />}
            label="Search on Google"
            onClick={handleSearch}
          />
          <MenuAction
            icon={<LuQuote className="h-3.5 w-3.5" />}
            label="Share as Quote Card"
            onClick={handleShareQuote}
          />

          {!readerMode && (
            <>
              <div className="my-1 border-t" />
              <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                Format Text
              </div>
              <div className="flex items-center gap-1 px-1.5 py-1">
                <FormatIconBtn
                  active={editor.isActive('bold')}
                  label="Bold"
                  onClick={() => editor.chain().focus().toggleBold().run()}
                >
                  <LuBold className="h-3.5 w-3.5" />
                </FormatIconBtn>
                <FormatIconBtn
                  active={editor.isActive('italic')}
                  label="Italic"
                  onClick={() => editor.chain().focus().toggleItalic().run()}
                >
                  <LuItalic className="h-3.5 w-3.5" />
                </FormatIconBtn>
                <FormatIconBtn
                  active={editor.isActive('strike')}
                  label="Strikethrough"
                  onClick={() => editor.chain().focus().toggleStrike().run()}
                >
                  <LuStrikethrough className="h-3.5 w-3.5" />
                </FormatIconBtn>
                <FormatIconBtn
                  active={editor.isActive('code')}
                  label="Inline Code"
                  onClick={() => editor.chain().focus().toggleCode().run()}
                >
                  <LuCode className="h-3.5 w-3.5" />
                </FormatIconBtn>
                <FormatIconBtn
                  active={false}
                  label="Create Wiki-Link"
                  onClick={() => {
                    onCreateWikiLink();
                    onClose();
                  }}
                >
                  <LuLink2 className="h-3.5 w-3.5" />
                </FormatIconBtn>
              </div>
              <MenuAction
                icon={<LuCalculator className="h-3.5 w-3.5" />}
                label="Math Calculator"
                onClick={handleOpenMathCalculator}
              />
              <MenuAction
                icon={<LuTerminal className="h-3.5 w-3.5" />}
                label="Code Block"
                onClick={() => {
                  editor.chain().focus().toggleCodeBlock().run();
                  onClose();
                }}
              />
            </>
          )}
        </div>
      )}
    </div>
  );
};

const MenuAction: React.FC<{
  icon: React.ReactNode;
  label: string;
  onClick: () => void;
}> = ({ icon, label, onClick }) => (
  <button
    type="button"
    onClick={onClick}
    className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left hover:bg-accent hover:text-accent-foreground transition-colors"
  >
    <span className="text-muted-foreground">{icon}</span>
    <span>{label}</span>
  </button>
);

const FormatIconBtn: React.FC<{
  active: boolean;
  label: string;
  onClick: () => void;
  children: React.ReactNode;
}> = ({ active, label, onClick, children }) => (
  <button
    type="button"
    aria-label={label}
    title={label}
    onClick={onClick}
    className={`inline-flex h-7 w-7 items-center justify-center rounded border transition-colors ${
      active
        ? 'border-primary bg-accent text-accent-foreground'
        : 'border-transparent hover:border-border hover:bg-accent/60'
    }`}
  >
    {children}
  </button>
);
