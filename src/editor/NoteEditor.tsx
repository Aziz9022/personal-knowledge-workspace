import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { EditorContent, useEditor } from '@tiptap/react';
import { EditorState } from '@tiptap/pm/state';
import StarterKit from '@tiptap/starter-kit';
import Underline from '@tiptap/extension-underline';
import Highlight from '@tiptap/extension-highlight';
import TextStyle from '@tiptap/extension-text-style';
import Color from '@tiptap/extension-color';
import TaskList from '@tiptap/extension-task-list';
import TaskItem from '@tiptap/extension-task-item';
import Table from '@tiptap/extension-table';
import TableRow from '@tiptap/extension-table-row';
import TableHeader from '@tiptap/extension-table-header';
import TableCell from '@tiptap/extension-table-cell';
import Link from '@tiptap/extension-link';
import Image from '@tiptap/extension-image';
import Placeholder from '@tiptap/extension-placeholder';
import CharacterCount from '@tiptap/extension-character-count';
import Typography from '@tiptap/extension-typography';
import type {
  Attachment,
  Note,
  OutlineHeading,
  WorkspaceSettings,
} from '@/types/workspace';
import {
  attachmentToDataUrl,
  compressImageFileToAttachment,
  readPdfFileToAttachment,
} from '@/lib/media';
import { countWords, estimateReadingTimeMinutes } from '@/lib/utils';
import {
  CalloutBlock,
  CustomCodeBlock,
  MathBlock,
  MathInline,
  sanitizePastedHtml,
  ToggleBlock,
  WikiLink,
} from './extensions';
import { WorkspaceEditorProvider } from './EditorContext';
import { EditorToolbar } from './EditorToolbar';
import { WikiLinkPicker } from './WikiLinkPicker';
import { PdfAttachmentsStrip } from './PdfAttachmentsStrip';
import { useTtsStore } from '@/store/useTtsStore';
import { useTranslateStore } from '@/store/useTranslateStore';
import { useDictionaryStore } from '@/store/useDictionaryStore';
import { useGrammarStore } from '@/store/useGrammarStore';
import { useWorkspaceStore } from '@/store/useWorkspaceStore';
import { extractBigWordsFromText } from '@/lib/autocomplete';
import { AutoCorrectExtension } from './autoCorrectExtension';
import {
  BigWordAutocompleteExtension,
  type AutocompletePopupState,
} from './bigWordAutocompleteExtension';
import {
  SelectionContextMenu,
  type SelectionMenuAnchor,
} from './SelectionContextMenu';

export type { OutlineHeading };

interface NoteEditorProps {
  note: Note;
  allNotes: Note[];
  attachments: Attachment[];
  settings: WorkspaceSettings;
  onChangeContent: (contentJson: string, contentText: string) => void;
  onSaveAttachment: (att: Attachment) => Promise<void>;
  onDeleteAttachment: (attId: string) => Promise<void>;
  onNavigateToNote: (noteId: string, fallbackTitle: string) => void;
  onHeadingsChange?: (headings: OutlineHeading[]) => void;
  onQuotaWarning?: (msg: string) => void;
}

export const NoteEditor: React.FC<NoteEditorProps> = ({
  note,
  allNotes,
  attachments,
  settings,
  onChangeContent,
  onSaveAttachment,
  onDeleteAttachment,
  onNavigateToNote,
  onHeadingsChange,
  onQuotaWarning,
}) => {
  const [wikiPicker, setWikiPicker] = useState<{
    open: boolean;
    query: string;
    from: number;
    to: number;
    selectedIndex: number;
  } | null>(null);
  const [, setDocTick] = useState(0);
  const [selectionAnchor, setSelectionAnchor] =
    useState<SelectionMenuAnchor | null>(null);
  const [autocompletePopup, setAutocompletePopup] =
    useState<AutocompletePopupState | null>(null);
  const [offlineAlert, setOfflineAlert] = useState<string | null>(null);
  const editorRef = useRef<ReturnType<typeof useEditor>>(null);
  const lastSelectionRangeRef = useRef<{ from: number; to: number } | null>(null);
  const lastEmittedJsonRef = useRef<string | null>(null);
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const hasLoadedContent = note.contentJson.length > 0;
  const hasLoadedContentRef = useRef(hasLoadedContent);
  hasLoadedContentRef.current = hasLoadedContent;

  const readerMode = useWorkspaceStore((s) => s.readerMode);
  const readerFont = useWorkspaceStore((s) => s.readerFont);
  const readerSize = useWorkspaceStore((s) => s.readerSize);
  const externalSyncTick = useWorkspaceStore(
    (s) => s.externalSyncTick[note.id] ?? 0,
  );

  const contextWordsBucket = Math.floor((note.contentText?.length ?? 0) / 80);
  const contextBigWords = useMemo(() => {
    const titleWords = allNotes
      .filter((n) => n.deletedAt === null)
      .map((n) => `${n.title} ${n.tags.join(' ')}`)
      .join(' ');
    return extractBigWordsFromText(`${note.contentText ?? ''} ${titleWords}`, 7);
  }, [note.id, contextWordsBucket, allNotes.length]);
  const contextBigWordsRef = useRef<string[]>(contextBigWords);
  contextBigWordsRef.current = contextBigWords;

  const noteById = useMemo(
    () => new Map(allNotes.map((n) => [n.id, n])),
    [allNotes],
  );

  const resolveNoteByIdOrTitle = useCallback(
    (noteId: string, label: string) => {
      if (noteId && noteById.has(noteId)) {
        const found = noteById.get(noteId);
        if (found && found.deletedAt === null) return found;
      }
      const lower = label.trim().toLowerCase();
      return allNotes.find(
        (n) => n.deletedAt === null && n.title.trim().toLowerCase() === lower,
      );
    },
    [allNotes, noteById],
  );

  const handleImageFiles = useCallback(
    async (files: File[]) => {
      for (const file of files) {
        if (!file.type.startsWith('image/')) continue;
        try {
          const { attachment, quotaWarning } = await compressImageFileToAttachment(
            file,
            note.id,
          );
          await onSaveAttachment(attachment);
          if (quotaWarning && onQuotaWarning) onQuotaWarning(quotaWarning);
          const src = attachmentToDataUrl(attachment);
          editorRef.current?.chain().focus().setImage({ src, alt: attachment.name }).run();
        } catch (err) {
          if (onQuotaWarning) {
            onQuotaWarning(
              err instanceof Error ? err.message : 'Failed to process image.',
            );
          }
        }
      }
    },
    [note.id, onSaveAttachment, onQuotaWarning],
  );

  const extensions = useMemo(
    () => [
      StarterKit.configure({
        codeBlock: false,
        heading: { levels: [1, 2, 3, 4] },
      }),
      CustomCodeBlock,
      Underline,
      Highlight.configure({ multicolor: true }),
      TextStyle,
      Color,
      TaskList,
      TaskItem.configure({ nested: true }),
      Table.configure({ resizable: false }),
      TableRow,
      TableHeader,
      TableCell,
      Link.configure({
        openOnClick: true,
        HTMLAttributes: {
          class: 'text-blue-600 dark:text-blue-400 underline underline-offset-2',
          rel: 'noopener noreferrer',
        },
      }),
      Image.configure({ inline: false, allowBase64: true }),
      Placeholder.configure({
        placeholder:
          'Start writing… Use # for headings, **bold**, `code`, $math$, or [[ to link notes.',
      }),
      CharacterCount,
      Typography,
      AutoCorrectExtension.configure({
        isEnabled: () =>
          settingsRef.current.proofreadingEnabled !== false &&
          settingsRef.current.autoCorrect !== false,
      }),
      BigWordAutocompleteExtension.configure({
        isEnabled: () =>
          settingsRef.current.proofreadingEnabled !== false &&
          settingsRef.current.bigWordAutocomplete !== false,
        getContextWords: () => contextBigWordsRef.current,
        onStateChange: (next) => setAutocompletePopup(next),
      }),
      MathInline,
      MathBlock,
      CalloutBlock,
      ToggleBlock,
      WikiLink,
    ],
    [],
  );

  const initialDoc = useMemo(() => {
    try {
      return JSON.parse(note.contentJson) as Record<string, unknown>;
    } catch {
      return { type: 'doc', content: [{ type: 'paragraph' }] };
    }
  }, [note.id]);

  const spellcheckActive =
    settings.proofreadingEnabled !== false && settings.spellcheck;

  const editor = useEditor(
    {
      extensions,
      editable: !readerMode && hasLoadedContent,
      content: initialDoc,
      editorProps: {
        attributes: {
          spellcheck: spellcheckActive ? 'true' : 'false',
          ...(spellcheckActive
            ? { 'data-enable-grammarly': 'true' }
            : {
                'data-gramm': 'false',
                'data-gramm_editor': 'false',
                'data-enable-grammarly': 'false',
              }),
          class: `prose prose-zinc dark:prose-invert max-w-none focus:outline-none ${
            settings.editorFontSize === 'sm'
              ? 'prose-sm'
              : settings.editorFontSize === 'lg'
                ? 'prose-lg'
                : 'prose-base'
          }`,
        },
        transformPastedHTML: sanitizePastedHtml,
        handlePaste(_view, event) {
          const items = event.clipboardData?.items;
          if (!items) return false;
          const imageFiles: File[] = [];
          for (const item of Array.from(items)) {
            if (item.type.startsWith('image/')) {
              const f = item.getAsFile();
              if (f) imageFiles.push(f);
            }
          }
          if (imageFiles.length > 0) {
            event.preventDefault();
            void handleImageFiles(imageFiles);
            return true;
          }
          return false;
        },
        handleDrop(_view, event) {
          const files = event.dataTransfer?.files;
          if (!files || files.length === 0) return false;
          const imageFiles = Array.from(files).filter((f) =>
            f.type.startsWith('image/'),
          );
          if (imageFiles.length > 0) {
            event.preventDefault();
            void handleImageFiles(imageFiles);
            return true;
          }
          return false;
        },
      },
      onUpdate({ editor: ed }) {
        if (!hasLoadedContentRef.current) return;
        const json = JSON.stringify(ed.getJSON());
        const text = ed.getText({ blockSeparator: '\n' });
        lastEmittedJsonRef.current = json;
        onChangeContent(json, text);

        if (onHeadingsChange) {
          const headings: OutlineHeading[] = [];
          ed.state.doc.descendants((node, pos) => {
            if (node.type.name === 'heading') {
              const headingText = node.textContent.trim();
              if (headingText) {
                headings.push({
                  id: `h-${pos}`,
                  level: Number(node.attrs.level || 1),
                  text: headingText,
                  pos,
                });
              }
            }
          });
          onHeadingsChange(headings);
        }

        const { from } = ed.state.selection;
        const textBefore = ed.state.doc.textBetween(
          Math.max(0, from - 60),
          from,
          '\n',
        );
        const match = textBefore.match(/\[\[([^\[\]\n]*)$/);
        if (match) {
          setWikiPicker({
            open: true,
            query: match[1],
            from: from - match[0].length,
            to: from,
            selectedIndex: 0,
          });
        } else {
          setWikiPicker(null);
        }
      },
      onSelectionUpdate({ editor: ed }) {
        const { from, to } = ed.state.selection;
        lastSelectionRangeRef.current = from < to ? { from, to } : null;
        const selected =
          from < to ? ed.state.doc.textBetween(from, to, '\n').trim() : '';
        useTtsStore.getState().setSelectedTextSnapshot(selected);
        if (!selected) {
          setSelectionAnchor(null);
        }
      },
    },
    [note.id],
  );

  editorRef.current = editor;

  useEffect(() => {
    if (!editor) return;
    const dom = editor.view.dom as HTMLElement;
    const active = settings.proofreadingEnabled !== false && settings.spellcheck;
    dom.setAttribute('spellcheck', active ? 'true' : 'false');
    if (active) {
      dom.setAttribute('data-enable-grammarly', 'true');
      dom.removeAttribute('data-gramm');
      dom.removeAttribute('data-gramm_editor');
    } else {
      dom.setAttribute('data-gramm', 'false');
      dom.setAttribute('data-gramm_editor', 'false');
      dom.setAttribute('data-enable-grammarly', 'false');
    }
  }, [editor, settings.proofreadingEnabled, settings.spellcheck]);

  useEffect(() => {
    if (!editor) return;
    const targetEditable = !readerMode && hasLoadedContent;
    if (editor.isEditable !== targetEditable) {
      editor.setEditable(targetEditable, false);
    }
    setSelectionAnchor(null);
  }, [editor, readerMode, hasLoadedContent]);

  useEffect(() => {
    lastSelectionRangeRef.current = null;
    setSelectionAnchor(null);
    setOfflineAlert(null);
    useTranslateStore.getState().close();
    useDictionaryStore.getState().close();
    useGrammarStore.getState().close();
    return () => {
      useTtsStore.getState().setSelectedTextSnapshot('');
    };
  }, [note.id]);

  useEffect(() => {
    if (!editor) return;
    useGrammarStore.getState().setApplyHandler((issue, replacement) => {
      const doc = editor.state.doc;
      let cursor = 0;
      let prevTextBlockSeen = false;
      let found: { from: number; to: number } | null = null;

      doc.descendants((node, pos) => {
        if (found) return false;
        if (node.isTextblock) {
          if (prevTextBlockSeen) cursor += 1;
          prevTextBlockSeen = true;
          return true;
        }
        if (node.isText && node.text) {
          const textLen = node.text.length;
          const startOff = cursor;
          const endOff = cursor + textLen;
          if (issue.offset >= startOff && issue.offset + issue.length <= endOff) {
            const localStart = issue.offset - startOff;
            const from = pos + localStart;
            const to = from + issue.length;
            if (doc.textBetween(from, to, '\n') === issue.originalText) {
              found = { from, to };
              return false;
            }
          }
          cursor = endOff;
        }
        return true;
      });

      // Fallback search across text nodes matching originalText closest to offset
      if (!found && issue.originalText) {
        doc.descendants((node, pos) => {
          if (found) return false;
          if (node.isText && node.text) {
            const idx = node.text.indexOf(issue.originalText);
            if (idx !== -1) {
              found = {
                from: pos + idx,
                to: pos + idx + issue.originalText.length,
              };
              return false;
            }
          }
          return true;
        });
      }

      if (!found) return false;
      editor
        .chain()
        .focus()
        .insertContentAt(found, replacement)
        .run();
      return true;
    });
    return () => {
      useGrammarStore.getState().setApplyHandler(null);
    };
  }, [editor]);

  useEffect(() => {
    if (!editor) return;
    useTranslateStore.getState().setReplaceSelectionHandler((replacementText) => {
      const current = editor.state.selection;
      const range =
        current.from < current.to
          ? { from: current.from, to: current.to }
          : lastSelectionRangeRef.current;
      if (!range || range.from >= range.to) return false;
      editor
        .chain()
        .focus()
        .insertContentAt({ from: range.from, to: range.to }, replacementText)
        .run();
      lastSelectionRangeRef.current = null;
      return true;
    });
    return () => {
      useTranslateStore.getState().setReplaceSelectionHandler(null);
    };
  }, [editor]);

  useEffect(() => {
    if (!editor || !hasLoadedContent) return;
    let cancelled = false;

    const extractHeadings = () => {
      if (!onHeadingsChange) return;
      const headings: OutlineHeading[] = [];
      editor.state.doc.descendants((node, pos) => {
        if (node.type.name === 'heading') {
          const headingText = node.textContent.trim();
          if (headingText) {
            headings.push({
              id: `h-${pos}`,
              level: Number(node.attrs.level || 1),
              text: headingText,
              pos,
            });
          }
        }
      });
      onHeadingsChange(headings);
    };

    queueMicrotask(() => {
      if (cancelled || editor.isDestroyed) return;
      const currentJson = JSON.stringify(editor.getJSON());
      if (
        lastEmittedJsonRef.current !== note.contentJson &&
        currentJson !== note.contentJson
      ) {
        try {
          const parsed = JSON.parse(note.contentJson) as Record<string, unknown>;
          const doc = editor.schema.nodeFromJSON(parsed);
          const nextState = EditorState.create({
            schema: editor.schema,
            doc,
            plugins: editor.state.plugins,
          });
          editor.view.updateState(nextState);
          lastEmittedJsonRef.current = note.contentJson;
          setDocTick((t) => t + 1);
        } catch {
          // Ignore invalid json
        }
      }
      extractHeadings();
    });

    return () => {
      cancelled = true;
    };
  }, [editor, note.id, hasLoadedContent, externalSyncTick]);

  const matchingNotes = useMemo(() => {
    if (!wikiPicker?.open) return [];
    const q = wikiPicker.query.trim().toLowerCase();
    return allNotes
      .filter(
        (n) =>
          n.deletedAt === null &&
          n.id !== note.id &&
          (!q || n.title.toLowerCase().includes(q)),
      )
      .slice(0, 8);
  }, [allNotes, note.id, wikiPicker]);

  const insertWikiLink = useCallback(
    (targetNote: Note | { id: string; title: string }) => {
      if (!editor || !wikiPicker) return;
      editor
        .chain()
        .focus()
        .deleteRange({ from: wikiPicker.from, to: wikiPicker.to })
        .insertContent({
          type: 'wikiLink',
          attrs: { noteId: targetNote.id, label: targetNote.title },
        })
        .insertContent(' ')
        .run();
      setWikiPicker(null);
    },
    [editor, wikiPicker],
  );

  const handleToggleWikiLink = useCallback(() => {
    if (!editor) return;
    const { from, to } = editor.state.selection;
    if (wikiPicker?.open) {
      const label = wikiPicker.query.trim();
      if (!label) {
        editor.chain().focus().insertContent(']]').run();
        setWikiPicker(null);
        return;
      }
      const matched = resolveNoteByIdOrTitle('', label);
      insertWikiLink(matched ?? { id: '', title: label });
      return;
    }

    if (from < to) {
      const selectedText = editor.state.doc.textBetween(from, to, ' ').trim();
      if (selectedText) {
        const matched = resolveNoteByIdOrTitle('', selectedText);
        editor
          .chain()
          .focus()
          .deleteRange({ from, to })
          .insertContent({
            type: 'wikiLink',
            attrs: {
              noteId: matched?.id ?? '',
              label: matched?.title ?? selectedText,
            },
          })
          .insertContent(' ')
          .run();
        return;
      }
    }

    editor.chain().focus().insertContent('[[').run();
  }, [editor, wikiPicker, resolveNoteByIdOrTitle, insertWikiLink]);

  const handleAttachPdf = async (file: File) => {
    try {
      const { attachment, quotaWarning } = await readPdfFileToAttachment(file, note.id);
      await onSaveAttachment(attachment);
      if (quotaWarning && onQuotaWarning) onQuotaWarning(quotaWarning);
    } catch (err) {
      if (onQuotaWarning) {
        onQuotaWarning(err instanceof Error ? err.message : 'Failed to attach PDF.');
      }
    }
  };

  const setHyperlink = () => {
    if (!editor) return;
    const prev = editor.getAttributes('link').href as string | undefined;
    const url = window.prompt('Enter URL (https://...)', prev ?? 'https://');
    if (url === null) return;
    if (url.trim() === '') {
      editor.chain().focus().unsetLink().run();
      return;
    }
    editor.chain().focus().setLink({ href: url.trim() }).run();
  };

  if (!editor) return null;

  const plainText = editor.getText({ blockSeparator: '\n' });
  const words = countWords(plainText);
  const chars = editor.state.doc.textBetween(
    0,
    editor.state.doc.content.size,
    undefined,
    ' ',
  ).length;
  const readingMins = estimateReadingTimeMinutes(plainText);
  const pdfAttachments = attachments.filter(
    (a) => a.deletedAt === null && a.mimeType === 'application/pdf',
  );

  const openSelectionMenu = useCallback(
    (expandDropdown: boolean, pointerCoords?: { x: number; y: number }) => {
      if (!editor) return;
      const { from, to } = editor.state.selection;
      if (from >= to) {
        setSelectionAnchor(null);
        return;
      }
      const selected = editor.state.doc.textBetween(from, to, '\n').trim();
      if (!selected) {
        setSelectionAnchor(null);
        return;
      }
      try {
        const start = editor.view.coordsAtPos(from);
        const end = editor.view.coordsAtPos(to);
        setSelectionAnchor({
          x: pointerCoords ? pointerCoords.x : (start.left + end.right) / 2,
          yTop: pointerCoords ? pointerCoords.y : Math.min(start.top, end.top),
          yBottom: pointerCoords ? pointerCoords.y : Math.max(start.bottom, end.bottom),
          selectedText: selected,
          initialExpanded: expandDropdown,
        });
      } catch {
        // Ignore out-of-range coord errors
      }
    },
    [editor],
  );

  const proseColumnClass = readerMode
    ? `max-w-2xl ${readerFont === 'serif' ? 'font-serif' : ''} ${
        readerSize === 'xl'
          ? 'prose-xl leading-relaxed'
          : readerSize === 'lg'
            ? 'prose-lg leading-relaxed'
            : 'prose-base leading-relaxed'
      }`
    : settings.editorWidth === 'narrow'
      ? 'max-w-[670px]'
      : settings.editorWidth === 'wide'
        ? 'max-w-5xl'
        : 'max-w-3xl';

  return (
    <WorkspaceEditorProvider
      value={{ notes: allNotes, resolveNoteByIdOrTitle, onNavigateToNote }}
    >
      <div className="flex flex-col h-full">
        {!readerMode && (
          <EditorToolbar
            editor={editor}
            wikiLinkOpen={Boolean(wikiPicker?.open)}
            onToggleWikiLink={handleToggleWikiLink}
            onSetHyperlink={setHyperlink}
            onPickImages={handleImageFiles}
            onPickPdf={handleAttachPdf}
          />
        )}

        {offlineAlert && (
          <div
            role="alert"
            className="no-print mx-auto mt-2 w-full max-w-3xl px-4 sm:px-8"
          >
            <div className="flex items-center justify-between gap-2 rounded-md border border-destructive/40 bg-destructive/10 px-3 py-1.5 text-xs text-destructive">
              <span>{offlineAlert}</span>
              <button
                type="button"
                onClick={() => setOfflineAlert(null)}
                className="font-medium hover:underline"
              >
                Dismiss
              </button>
            </div>
          </div>
        )}

        <div
          className="relative flex-1 overflow-y-auto px-4 py-5 sm:px-8"
          onScroll={() => {
            if (selectionAnchor) setSelectionAnchor(null);
          }}
          onMouseUp={() => {
            window.requestAnimationFrame(() => openSelectionMenu(false));
          }}
          onKeyUp={(e) => {
            if (e.shiftKey || e.key === 'Shift') {
              window.requestAnimationFrame(() => openSelectionMenu(false));
            }
          }}
          onContextMenu={(e) => {
            if (!editor) return;
            const { from, to } = editor.state.selection;
            if (from < to) {
              e.preventDefault();
              openSelectionMenu(true, { x: e.clientX, y: e.clientY });
            }
          }}
          onKeyDown={(e) => {
            if (!wikiPicker?.open) return;
            if (e.key === 'ArrowDown') {
              e.preventDefault();
              setWikiPicker((prev) =>
                prev
                  ? {
                      ...prev,
                      selectedIndex: Math.min(
                        Math.max(matchingNotes.length - 1, 0),
                        prev.selectedIndex + 1,
                      ),
                    }
                  : null,
              );
            } else if (e.key === 'ArrowUp') {
              e.preventDefault();
              setWikiPicker((prev) =>
                prev
                  ? { ...prev, selectedIndex: Math.max(0, prev.selectedIndex - 1) }
                  : null,
              );
            } else if (e.key === 'Enter' && matchingNotes[wikiPicker.selectedIndex]) {
              e.preventDefault();
              insertWikiLink(matchingNotes[wikiPicker.selectedIndex]);
            } else if (e.key === 'Escape') {
              setWikiPicker(null);
            }
          }}
        >
          <div className={`mx-auto ${proseColumnClass}`}>
            <EditorContent editor={editor} />

            {wikiPicker?.open && (
              <WikiLinkPicker
                query={wikiPicker.query}
                selectedIndex={wikiPicker.selectedIndex}
                matchingNotes={matchingNotes}
                onSelect={insertWikiLink}
              />
            )}

            <PdfAttachmentsStrip
              pdfAttachments={pdfAttachments}
              onDeleteAttachment={onDeleteAttachment}
            />
          </div>
        </div>

        <SelectionContextMenu
          editor={editor}
          noteTitle={note.title}
          readerMode={readerMode}
          anchor={selectionAnchor}
          onClose={() => setSelectionAnchor(null)}
          onCreateWikiLink={handleToggleWikiLink}
          onOfflineAlert={(msg) => setOfflineAlert(msg)}
        />

        {autocompletePopup?.open && !readerMode && editor && (
          <div
            role="listbox"
            aria-label="Big word autocomplete suggestions"
            className="no-print fixed z-40 flex flex-wrap items-center gap-1 rounded-md border bg-popover/95 px-2 py-1 text-xs shadow-md backdrop-blur-sm max-w-[min(92vw,360px)]"
            style={{
              left: Math.max(
                8,
                Math.min(
                  autocompletePopup.coords.left,
                  typeof window !== 'undefined' ? window.innerWidth - 280 : 600,
                ),
              ),
              top:
                typeof window !== 'undefined' &&
                autocompletePopup.coords.bottom + 48 > window.innerHeight
                  ? Math.max(8, autocompletePopup.coords.top - 40)
                  : autocompletePopup.coords.bottom + 6,
            }}
          >
            {autocompletePopup.suggestions.map((word, idx) => {
              const active = idx === autocompletePopup.selectedIndex;
              return (
                <button
                  key={word}
                  type="button"
                  role="option"
                  aria-selected={active}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    editor
                      .chain()
                      .focus()
                      .insertContentAt(
                        { from: autocompletePopup.from, to: autocompletePopup.to },
                        `${word} `,
                      )
                      .run();
                    setAutocompletePopup(null);
                  }}
                  className={`rounded px-1.5 py-0.5 font-medium transition-colors ${
                    active
                      ? 'bg-primary text-primary-foreground'
                      : 'text-foreground hover:bg-accent'
                  }`}
                >
                  {word}
                </button>
              );
            })}
            <span className="hidden sm:inline text-[10px] text-muted-foreground pl-1">
              Tab
            </span>
          </div>
        )}

        {!readerMode && (
          <div className="no-print flex items-center justify-between border-t bg-muted/20 px-4 py-1.5 text-xs text-muted-foreground">
            <div className="flex items-center gap-4">
              <span>{words} words</span>
              <span>{chars} characters</span>
              <span>{readingMins === 0 ? '< 1' : readingMins} min read</span>
            </div>
            <span className="hidden sm:inline">
              Shortcuts: # Heading · **Bold** · `Code` · $Math$ · [[Link]]
            </span>
          </div>
        )}
      </div>
    </WorkspaceEditorProvider>
  );
};
