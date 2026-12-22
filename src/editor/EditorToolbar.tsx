import React, { useRef, useState } from 'react';
import type { Editor } from '@tiptap/react';
import {
  Bold,
  Calculator,
  CheckSquare,
  ChevronDown,
  Code,
  Code2,
  Columns,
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
  Quote,
  Redo,
  Rows,
  Strikethrough,
  Table as TableIcon,
  Trash2,
  Underline as UnderlineIcon,
  Undo,
} from 'lucide-react';
import { requestAutoOpenFormula } from './FormulaCalculatorKeypad';

interface EditorToolbarProps {
  editor: Editor;
  wikiLinkOpen?: boolean;
  onToggleWikiLink: () => void;
  onSetHyperlink: () => void;
  onPickImages: (files: File[]) => Promise<void>;
  onPickPdf: (file: File) => Promise<void>;
}

const TEXT_COLORS = [
  { label: 'Default', val: '' },
  { label: 'Blue', val: '#2563eb' },
  { label: 'Green', val: '#16a34a' },
  { label: 'Amber', val: '#d97706' },
  { label: 'Red', val: '#dc2626' },
  { label: 'Purple', val: '#9333ea' },
];

export const EditorToolbar: React.FC<EditorToolbarProps> = ({
  editor,
  wikiLinkOpen = false,
  onToggleWikiLink,
  onSetHyperlink,
  onPickImages,
  onPickPdf,
}) => {
  const [showColorMenu, setShowColorMenu] = useState(false);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const pdfInputRef = useRef<HTMLInputElement>(null);

  return (
    <div className="no-print sticky top-0 z-10 border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/80">
      <div className="flex flex-nowrap overflow-x-auto scrollbar-none md:flex-wrap items-center gap-0.5 px-2 sm:px-3 py-1.5">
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
      <div>
        <ToolbarBtn onClick={() => setShowColorMenu((v) => !v)} title="Text Color">
          <span className="text-xs font-bold underline decoration-2 decoration-blue-500">
            A
          </span>
        </ToolbarBtn>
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
        onClick={() => {
          requestAutoOpenFormula();
          editor
            .chain()
            .focus()
            .insertContent({ type: 'mathInline', attrs: { latex: 'x^2' } })
            .run();
        }}
        title="Inline Math Calculator (or type $latex$)"
      >
        <span className="font-serif text-xs font-semibold">$x$</span>
      </ToolbarBtn>
      <ToolbarBtn
        onClick={() => {
          requestAutoOpenFormula();
          editor
            .chain()
            .focus()
            .insertContent({
              type: 'mathBlock',
              attrs: { latex: '\\sum_{i=1}^{n} x_i' },
            })
            .run();
        }}
        title="Block Formula Calculator (or type $$)"
      >
        <Calculator className="h-4 w-4" />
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
              content: [
                { type: 'paragraph', content: [{ type: 'text', text: 'Callout note…' }] },
              ],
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
              content: [
                { type: 'paragraph', content: [{ type: 'text', text: 'Details…' }] },
              ],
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
      <ToolbarBtn active={editor.isActive('link')} onClick={onSetHyperlink} title="Hyperlink">
        <Link2 className="h-4 w-4" />
      </ToolbarBtn>
      <ToolbarBtn
        active={wikiLinkOpen}
        onClick={onToggleWikiLink}
        title={
          wikiLinkOpen
            ? 'Close Internal Note Link (]])'
            : 'Open Internal Note Link ([[)'
        }
      >
        <span className="text-xs font-mono font-semibold">
          {wikiLinkOpen ? ']]' : '[['}
        </span>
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
        onChange={(e) => {
          const files = e.target.files ? Array.from(e.target.files) : [];
          e.target.value = '';
          if (files.length > 0) void onPickImages(files);
        }}
      />
      <input
        ref={pdfInputRef}
        type="file"
        accept="application/pdf,.pdf"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (file) void onPickPdf(file);
        }}
      />
      </div>
      {showColorMenu && (
        <div className="flex items-center gap-1.5 border-t bg-muted/20 px-3 py-1.5">
          <span className="text-[11px] text-muted-foreground mr-1">Text color:</span>
          {TEXT_COLORS.map((c) => (
            <button
              key={c.label}
              type="button"
              title={c.label}
              onClick={() => {
                if (c.val) editor.chain().focus().setColor(c.val).run();
                else editor.chain().focus().unsetColor().run();
                setShowColorMenu(false);
              }}
              className="h-6 w-6 rounded border"
              style={{ backgroundColor: c.val || 'transparent' }}
            />
          ))}
        </div>
      )}
    </div>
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
      className={`inline-flex h-9 w-9 sm:h-7 sm:w-7 shrink-0 items-center justify-center rounded text-sm transition-colors disabled:opacity-40 ${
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
