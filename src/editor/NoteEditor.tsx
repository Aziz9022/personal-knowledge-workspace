import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { EditorContent, useEditor } from '@tiptap/react';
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
import {
  Bold,
  CheckSquare,
  ChevronDown,
  Code,
  Code2,
  Columns,
  Download,
  ExternalLink,
  FileText,
  Heading1,
  Heading2,
  Heading3,
  Highlighter,
  ImagePlus,
  Italic,
  Link2,
  List,
  ListOrdered,
  MessageSquareQuote,
  Minus,
  Paperclip,
  Plus,
  Quote,
  Redo,
  Rows,
  Sigma,
  Strikethrough,
  Table as TableIcon,
  Trash2,
  Underline as UnderlineIcon,
  Undo,
} from 'lucide-react';
import type { Attachment, Note, WorkspaceSettings } from '@/types/workspace';
import {
  attachmentToBlobUrl,
  attachmentToDataUrl,
  compressImageFileToAttachment,
  readPdfFileToAttachment,
} from '@/lib/media';
import { countWords, estimateReadingTimeMinutes, formatBytes } from '@/lib/utils';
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
import { Button } from '@/components/ui/button';

export interface OutlineHeading {
  id: string;
  level: number;
  text: string;
  pos: number;
}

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
  const imageInputRef = useRef<HTMLInputElement>(null);
  const pdfInputRef = useRef<HTMLInputElement>(null);
  const [wikiPicker, setWikiPicker] = useState<{
    open: boolean;
    query: string;
    from: number;
    to: number;
    selectedIndex: number;
  } | null>(null);
  const [showColorMenu, setShowColorMenu] = useState(false);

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
          if (quotaWarning && onQuotaWarning) {
            onQuotaWarning(quotaWarning);
          }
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

  const editorRef = useRef<ReturnType<typeof useEditor>>(null);

  const editor = useEditor(
    {
      extensions: [
        StarterKit.configure({
          codeBlock: false,
          heading: { levels: [1, 2, 3, 4] },
        }),
        CustomCodeBlock,
        Underline,
        Highlight.configure({ multicolor: false }),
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
        Image.configure({
          inline: false,
          allowBase64: true,
        }),
        Placeholder.configure({
          placeholder:
            'Start writing… Use # for headings, **bold**, `code`, $math$, or [[ to link notes.',
        }),
        CharacterCount,
        Typography,
        MathInline,
        MathBlock,
        CalloutBlock,
        ToggleBlock,
        WikiLink,
      ],
      content: (() => {
        try {
          return JSON.parse(note.contentJson);
        } catch {
          return { type: 'doc', content: [{ type: 'paragraph' }] };
        }
      })(),
      editorProps: {
        attributes: {
          spellcheck: settings.spellcheck ? 'true' : 'false',
          class: `prose prose-zinc dark:prose-invert max-w-none focus:outline-none ${
            settings.editorFontSize === 'sm'
              ? 'prose-sm'
              : settings.editorFontSize === 'lg'
                ? 'prose-lg'
                : 'prose-base'
          }`,
        },
        transformPastedHTML(html) {
          return sanitizePastedHtml(html);
        },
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
        const json = JSON.stringify(ed.getJSON());
        const text = ed.getText({ blockSeparator: '\n' });
        onChangeContent(json, text);

        // Extract headings for TOC outline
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

        // Detect `[[query` pattern for live internal note linking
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
    },
    [note.id],
  );

  editorRef.current = editor;

  // Sync external note content changes (e.g. revision restore or cross-tab reload)
  useEffect(() => {
    if (!editor) return;
    const currentJson = JSON.stringify(editor.getJSON());
    if (currentJson !== note.contentJson) {
      try {
        editor.commands.setContent(JSON.parse(note.contentJson), false);
      } catch {
        // Ignore invalid json
      }
    }
    if (onHeadingsChange) {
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
    }
  }, [editor, note.id, note.syncVersion]);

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

  const handleAttachPdf = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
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

  const handlePickImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files ? Array.from(e.target.files) : [];
    e.target.value = '';
    if (files.length > 0) {
      await handleImageFiles(files);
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
  const chars = editor.storage.characterCount?.characters() ?? plainText.length;
  const readingMins = estimateReadingTimeMinutes(plainText);
  const pdfAttachments = attachments.filter(
    (a) => a.deletedAt === null && a.mimeType === 'application/pdf',
  );

  return (
    <WorkspaceEditorProvider
      value={{
        notes: allNotes,
        resolveNoteByIdOrTitle,
        onNavigateToNote,
      }}
    >
      <div className="flex flex-col h-full">
        {/* Formatting Toolbar */}
        <div className="no-print sticky top-0 z-10 flex flex-wrap items-center gap-0.5 border-b bg-background/95 px-3 py-1.5 backdrop-blur supports-[backdrop-filter]:bg-background/80">
          <ToolbarBtn
            onClick={() => editor.chain().focus().undo().run()}
            disabled={!editor.can().undo()}
            title="Undo (Ctrl+Z)"
          >
            <Undo className="h-4 w-4" />
          </ToolbarBtn>
          <ToolbarBtn
            onClick={() => editor.chain().focus().redo().run()}
            disabled={!editor.can().redo()}
            title="Redo (Ctrl+Y)"
          >
            <Redo className="h-4 w-4" />
          </ToolbarBtn>
          <Divider />
          <ToolbarBtn
            active={editor.isActive('heading', { level: 1 })}
            onClick={() => editor.chain().focus().toggleHeading({ level: 1 }).run()}
            title="Heading 1"
          >
            <Heading1 className="h-4 w-4" />
          </ToolbarBtn>
          <ToolbarBtn
            active={editor.isActive('heading', { level: 2 })}
            onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}
            title="Heading 2"
          >
            <Heading2 className="h-4 w-4" />
          </ToolbarBtn>
          <ToolbarBtn
            active={editor.isActive('heading', { level: 3 })}
            onClick={() => editor.chain().focus().toggleHeading({ level: 3 }).run()}
            title="Heading 3"
          >
            <Heading3 className="h-4 w-4" />
          </ToolbarBtn>
          <Divider />
          <ToolbarBtn
            active={editor.isActive('bold')}
            onClick={() => editor.chain().focus().toggleBold().run()}
            title="Bold (Ctrl+B)"
          >
            <Bold className="h-4 w-4" />
          </ToolbarBtn>
          <ToolbarBtn
            active={editor.isActive('italic')}
            onClick={() => editor.chain().focus().toggleItalic().run()}
            title="Italic (Ctrl+I)"
          >
            <Italic className="h-4 w-4" />
          </ToolbarBtn>
          <ToolbarBtn
            active={editor.isActive('underline')}
            onClick={() => editor.chain().focus().toggleUnderline().run()}
            title="Underline (Ctrl+U)"
          >
            <UnderlineIcon className="h-4 w-4" />
          </ToolbarBtn>
          <ToolbarBtn
            active={editor.isActive('strike')}
            onClick={() => editor.chain().focus().toggleStrike().run()}
            title="Strikethrough"
          >
            <Strikethrough className="h-4 w-4" />
          </ToolbarBtn>
          <ToolbarBtn
            active={editor.isActive('highlight')}
            onClick={() => editor.chain().focus().toggleHighlight().run()}
            title="Highlight"
          >
            <Highlighter className="h-4 w-4" />
          </ToolbarBtn>
          <div className="relative">
            <ToolbarBtn
              onClick={() => setShowColorMenu((v) => !v)}
              title="Text Color"
            >
              <span className="text-xs font-bold underline decoration-2 decoration-blue-500">
                A
              </span>
            </ToolbarBtn>
            {showColorMenu && (
              <div className="absolute left-0 top-full z-20 mt-1 flex gap-1 rounded-md border bg-popover p-1.5 shadow-md">
                {[
                  { label: 'Default', val: '' },
                  { label: 'Blue', val: '#2563eb' },
                  { label: 'Green', val: '#16a34a' },
                  { label: 'Amber', val: '#d97706' },
                  { label: 'Red', val: '#dc2626' },
                  { label: 'Purple', val: '#9333ea' },
                ].map((c) => (
                  <button
                    key={c.label}
                    type="button"
                    title={c.label}
                    onClick={() => {
                      if (c.val) editor.chain().focus().setColor(c.val).run();
                      else editor.chain().focus().unsetColor().run();
                      setShowColorMenu(false);
                    }}
                    className="h-5 w-5 rounded border"
                    style={{ backgroundColor: c.val || 'transparent' }}
                  />
                ))}
              </div>
            )}
          </div>
          <Divider />
          <ToolbarBtn
            active={editor.isActive('bulletList')}
            onClick={() => editor.chain().focus().toggleBulletList().run()}
            title="Bullet List"
          >
            <List className="h-4 w-4" />
          </ToolbarBtn>
          <ToolbarBtn
            active={editor.isActive('orderedList')}
            onClick={() => editor.chain().focus().toggleOrderedList().run()}
            title="Numbered List"
          >
            <ListOrdered className="h-4 w-4" />
          </ToolbarBtn>
          <ToolbarBtn
            active={editor.isActive('taskList')}
            onClick={() => editor.chain().focus().toggleTaskList().run()}
            title="Checklist"
          >
            <CheckSquare className="h-4 w-4" />
          </ToolbarBtn>
          <ToolbarBtn
            active={editor.isActive('blockquote')}
            onClick={() => editor.chain().focus().toggleBlockquote().run()}
            title="Blockquote"
          >
            <Quote className="h-4 w-4" />
          </ToolbarBtn>
          <Divider />
          <ToolbarBtn
            active={editor.isActive('code')}
            onClick={() => editor.chain().focus().toggleCode().run()}
            title="Inline Code"
          >
            <Code className="h-4 w-4" />
          </ToolbarBtn>
          <ToolbarBtn
            active={editor.isActive('codeBlock')}
            onClick={() => editor.chain().focus().toggleCodeBlock().run()}
            title="Code Block"
          >
            <Code2 className="h-4 w-4" />
          </ToolbarBtn>
          <ToolbarBtn
            onClick={() =>
              editor.chain().focus().insertContent({ type: 'mathInline', attrs: { latex: 'x^2' } }).run()
            }
            title="Inline Math (or type $latex$)"
          >
            <span className="font-serif text-xs font-semibold">$x$</span>
          </ToolbarBtn>
          <ToolbarBtn
            onClick={() =>
              editor
                .chain()
                .focus()
                .insertContent({
                  type: 'mathBlock',
                  attrs: { latex: '\\sum_{i=1}^{n} x_i' },
                })
                .run()
            }
            title="Block Equation (or type $$)"
          >
            <Sigma className="h-4 w-4" />
          </ToolbarBtn>
          <Divider />
          <ToolbarBtn
            onClick={() =>
              editor
                .chain()
                .focus()
                .insertTable({ rows: 3, cols: 3, withHeaderRow: true })
                .run()
            }
            title="Insert Table"
          >
            <TableIcon className="h-4 w-4" />
          </ToolbarBtn>
          {editor.isActive('table') && (
            <>
              <ToolbarBtn
                onClick={() => editor.chain().focus().addRowAfter().run()}
                title="Add Row"
              >
                <Rows className="h-4 w-4" />
              </ToolbarBtn>
              <ToolbarBtn
                onClick={() => editor.chain().focus().addColumnAfter().run()}
                title="Add Column"
              >
                <Columns className="h-4 w-4" />
              </ToolbarBtn>
              <ToolbarBtn
                onClick={() => editor.chain().focus().deleteTable().run()}
                title="Delete Table"
              >
                <Trash2 className="h-4 w-4 text-destructive" />
              </ToolbarBtn>
            </>
          )}
          <ToolbarBtn
            onClick={() =>
              editor
                .chain()
                .focus()
                .insertContent({
                  type: 'callout',
                  attrs: { type: 'note' },
                  content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Callout note…' }] }],
                })
                .run()
            }
            title="Callout Block"
          >
            <MessageSquareQuote className="h-4 w-4" />
          </ToolbarBtn>
          <ToolbarBtn
            onClick={() =>
              editor
                .chain()
                .focus()
                .insertContent({
                  type: 'toggleBlock',
                  attrs: { summary: 'Collapsible section', open: true },
                  content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Details…' }] }],
                })
                .run()
            }
            title="Collapsible Toggle Block"
          >
            <ChevronDown className="h-4 w-4" />
          </ToolbarBtn>
          <ToolbarBtn
            onClick={() => editor.chain().focus().setHorizontalRule().run()}
            title="Horizontal Divider"
          >
            <Minus className="h-4 w-4" />
          </ToolbarBtn>
          <Divider />
          <ToolbarBtn active={editor.isActive('link')} onClick={setHyperlink} title="Hyperlink">
            <Link2 className="h-4 w-4" />
          </ToolbarBtn>
          <ToolbarBtn
            onClick={() => editor.chain().focus().insertContent('[[').run()}
            title="Insert Internal Note Link [[...]]"
          >
            <span className="text-xs font-mono font-semibold">[[]]</span>
          </ToolbarBtn>
          <ToolbarBtn
            onClick={() => imageInputRef.current?.click()}
            title="Insert Image (Compressed WebP)"
          >
            <ImagePlus className="h-4 w-4" />
          </ToolbarBtn>
          <ToolbarBtn
            onClick={() => pdfInputRef.current?.click()}
            title="Attach PDF Document"
          >
            <Paperclip className="h-4 w-4" />
          </ToolbarBtn>

          <input
            ref={imageInputRef}
            type="file"
            accept="image/*"
            multiple
            className="hidden"
            onChange={handlePickImage}
          />
          <input
            ref={pdfInputRef}
            type="file"
            accept="application/pdf,.pdf"
            className="hidden"
            onChange={handleAttachPdf}
          />
        </div>

        {/* Editor Canvas */}
        <div
          className="relative flex-1 overflow-y-auto px-4 py-5 sm:px-8"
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
            } else if (e.key === 'Enter' && matchingNotes.length > 0) {
              e.preventDefault();
              const chosen = matchingNotes[wikiPicker.selectedIndex] ?? matchingNotes[0];
              if (chosen) insertWikiLink(chosen);
            } else if (e.key === 'Escape') {
              setWikiPicker(null);
            }
          }}
        >
          <div
            className={`mx-auto ${
              settings.editorWidth === 'narrow'
                ? 'max-w-2xl'
                : settings.editorWidth === 'wide'
                  ? 'max-w-5xl'
                  : 'max-w-3xl'
            }`}
          >
            <EditorContent editor={editor} />

            {/* Live [[WikiLink]] Picker */}
            {wikiPicker?.open && (
              <div className="no-print mt-2 w-full max-w-sm rounded-md border bg-popover p-1.5 text-popover-foreground shadow-lg">
                <div className="px-2 py-1 text-[11px] font-medium text-muted-foreground">
                  Link to note {wikiPicker.query ? `matching “${wikiPicker.query}”` : ''}
                </div>
                {matchingNotes.length > 0 ? (
                  <ul className="max-h-52 overflow-y-auto">
                    {matchingNotes.map((item, idx) => (
                      <li key={item.id}>
                        <button
                          type="button"
                          onClick={() => insertWikiLink(item)}
                          className={`flex w-full items-center justify-between rounded px-2 py-1.5 text-left text-sm ${
                            idx === wikiPicker.selectedIndex
                              ? 'bg-accent text-accent-foreground'
                              : 'hover:bg-accent/60'
                          }`}
                        >
                          <span className="truncate font-medium">{item.title}</span>
                          <span className="ml-2 text-xs text-muted-foreground">Link</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      const title = wikiPicker.query.trim() || 'Untitled Note';
                      insertWikiLink({ id: '', title });
                    }}
                    className="flex w-full items-center gap-1.5 rounded px-2 py-1.5 text-left text-sm hover:bg-accent"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>
                      Create link [[{wikiPicker.query.trim() || 'Untitled Note'}]]
                    </span>
                  </button>
                )}
              </div>
            )}

            {/* PDF Attachments Strip */}
            {pdfAttachments.length > 0 && (
              <div className="mt-8 border-t pt-4">
                <h4 className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  PDF Attachments ({pdfAttachments.length})
                </h4>
                <div className="grid gap-2 sm:grid-cols-2">
                  {pdfAttachments.map((att) => (
                    <div
                      key={att.id}
                      className="flex items-center justify-between rounded-md border bg-card px-3 py-2 text-sm"
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        <FileText className="h-4 w-4 shrink-0 text-red-500" />
                        <div className="min-w-0">
                          <div className="truncate font-medium">{att.name}</div>
                          <div className="text-xs text-muted-foreground">
                            {formatBytes(att.size)}
                          </div>
                        </div>
                      </div>
                      <div className="no-print flex items-center gap-1">
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          title="Open PDF in new tab"
                          onClick={() => {
                            const url = attachmentToBlobUrl(att);
                            window.open(url, '_blank', 'noopener,noreferrer');
                          }}
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          title="Download PDF"
                          onClick={() => {
                            const url = attachmentToBlobUrl(att);
                            const a = document.createElement('a');
                            a.href = url;
                            a.download = att.name;
                            a.click();
                            setTimeout(() => URL.revokeObjectURL(url), 1000);
                          }}
                        >
                          <Download className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          title="Remove attachment"
                          onClick={() => void onDeleteAttachment(att.id)}
                        >
                          <Trash2 className="h-3.5 w-3.5 text-destructive" />
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Editor Footer */}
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
      </div>
    </WorkspaceEditorProvider>
  );
};

function ToolbarBtn({
  active,
  disabled,
  onClick,
  title,
  children,
}: {
  active?: boolean;
  disabled?: boolean;
  onClick: () => void;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      title={title}
      aria-label={title}
      className={`inline-flex h-7 w-7 items-center justify-center rounded text-sm transition-colors disabled:opacity-40 ${
        active
          ? 'bg-accent text-accent-foreground font-semibold'
          : 'text-muted-foreground hover:bg-accent hover:text-accent-foreground'
      }`}
    >
      {children}
    </button>
  );
}

function Divider() {
  return <span className="mx-1 h-4 w-px bg-border" />;
}
