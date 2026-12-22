import { Node, mergeAttributes, InputRule } from '@tiptap/core';
import { ReactNodeViewRenderer } from '@tiptap/react';
import CodeBlockLowlight from '@tiptap/extension-code-block-lowlight';
import { common, createLowlight } from 'lowlight';
import python from 'highlight.js/lib/languages/python';
import sql from 'highlight.js/lib/languages/sql';
import javascript from 'highlight.js/lib/languages/javascript';
import typescript from 'highlight.js/lib/languages/typescript';
import json from 'highlight.js/lib/languages/json';
import bash from 'highlight.js/lib/languages/bash';
import css from 'highlight.js/lib/languages/css';
import xml from 'highlight.js/lib/languages/xml';
import {
  CalloutView,
  CodeBlockView,
  MathBlockView,
  MathInlineView,
  ToggleBlockView,
  WikiLinkView,
} from './NodeViews';
import { requestAutoOpenFormula } from './FormulaCalculatorKeypad';

export const lowlight = createLowlight(common);
lowlight.register('python', python);
lowlight.register('sql', sql);
lowlight.register('javascript', javascript);
lowlight.register('typescript', typescript);
lowlight.register('json', json);
lowlight.register('bash', bash);
lowlight.register('css', css);
lowlight.register('xml', xml);

export const CustomCodeBlock = CodeBlockLowlight.extend({
  addNodeView() {
    return ReactNodeViewRenderer(CodeBlockView);
  },
}).configure({
  lowlight,
  defaultLanguage: 'plaintext',
});

export const MathInline = Node.create({
  name: 'mathInline',
  group: 'inline',
  inline: true,
  atom: true,

  addAttributes() {
    return {
      latex: {
        default: 'x^2',
      },
    };
  },

  parseHTML() {
    return [{ tag: 'span[data-math-inline]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return [
      'span',
      mergeAttributes(HTMLAttributes, { 'data-math-inline': 'true' }),
    ];
  },

  addNodeView() {
    return ReactNodeViewRenderer(MathInlineView, {
      stopEvent: ({ event }) => {
        const target = event.target as HTMLElement | null;
        return Boolean(
          target?.closest('input, textarea, select, button, [data-formula-editor]'),
        );
      },
      ignoreMutation: () => true,
    });
  },

  addInputRules() {
    return [
      new InputRule({
        find: /\$([^$\n]+)\$$/,
        handler: ({ state, range, match }) => {
          const latex = match[1]?.trim();
          if (!latex) return null;
          const { tr } = state;
          tr.replaceWith(range.from, range.to, this.type.create({ latex }));
        },
      }),
    ];
  },
});

export const MathBlock = Node.create({
  name: 'mathBlock',
  group: 'block',
  atom: true,

  addAttributes() {
    return {
      latex: {
        default: '\\int_0^1 x^2\\,dx = \\frac{1}{3}',
      },
    };
  },

  parseHTML() {
    return [{ tag: 'div[data-math-block]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return ['div', mergeAttributes(HTMLAttributes, { 'data-math-block': 'true' })];
  },

  addNodeView() {
    return ReactNodeViewRenderer(MathBlockView, {
      stopEvent: ({ event }) => {
        const target = event.target as HTMLElement | null;
        return Boolean(
          target?.closest('input, textarea, select, button, [data-formula-editor]'),
        );
      },
      ignoreMutation: () => true,
    });
  },

  addInputRules() {
    return [
      new InputRule({
        find: /^\$\$\s*$/,
        handler: ({ state, range }) => {
          const { tr } = state;
          requestAutoOpenFormula();
          tr.replaceWith(
            range.from,
            range.to,
            this.type.create({ latex: '\\sum_{i=1}^{n} x_i' }),
          );
        },
      }),
    ];
  },
});

export const CalloutBlock = Node.create({
  name: 'callout',
  group: 'block',
  content: 'block+',

  addAttributes() {
    return {
      type: {
        default: 'note',
      },
    };
  },

  parseHTML() {
    return [{ tag: 'div[data-callout]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return [
      'div',
      mergeAttributes(HTMLAttributes, {
        'data-callout': 'true',
        class: 'callout-block',
      }),
      0,
    ];
  },

  addNodeView() {
    return ReactNodeViewRenderer(CalloutView);
  },
});

export const ToggleBlock = Node.create({
  name: 'toggleBlock',
  group: 'block',
  content: 'block+',

  addAttributes() {
    return {
      summary: {
        default: 'Toggle details',
      },
      open: {
        default: true,
      },
    };
  },

  parseHTML() {
    return [{ tag: 'div[data-toggle-block]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return [
      'div',
      mergeAttributes(HTMLAttributes, {
        'data-toggle-block': 'true',
        class: 'toggle-block',
      }),
      0,
    ];
  },

  addNodeView() {
    return ReactNodeViewRenderer(ToggleBlockView);
  },
});

export const WikiLink = Node.create({
  name: 'wikiLink',
  group: 'inline',
  inline: true,
  atom: true,

  addAttributes() {
    return {
      noteId: {
        default: '',
      },
      label: {
        default: 'Untitled',
      },
    };
  },

  parseHTML() {
    return [{ tag: 'span[data-wiki-link]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return ['span', mergeAttributes(HTMLAttributes, { 'data-wiki-link': 'true' })];
  },

  addNodeView() {
    return ReactNodeViewRenderer(WikiLinkView);
  },

  addInputRules() {
    return [
      new InputRule({
        find: /\[\[([^\[\]\n]+)\]\]$/,
        handler: ({ state, range, match }) => {
          const label = match[1]?.trim();
          if (!label) return null;
          const { tr } = state;
          tr.replaceWith(range.from, range.to, this.type.create({ noteId: '', label }));
        },
      }),
    ];
  },
});

/**
 * Strips inline styles, classes, and tracking attributes from external pasted HTML
 * (e.g. Wikipedia/blogs/Google Docs tables) while preserving clean semantic structure.
 */
export function sanitizePastedHtml(html: string): string {
  if (typeof DOMParser === 'undefined') return html;
  const parser = new DOMParser();
  const doc = parser.parseFromString(html, 'text/html');
  const disallowedAttrs = ['style', 'class', 'id', 'bgcolor', 'width', 'height', 'font'];

  doc.body.querySelectorAll('*').forEach((el) => {
    for (const attr of disallowedAttrs) {
      el.removeAttribute(attr);
    }
    if (el.tagName === 'FONT' || el.tagName === 'SPAN') {
      // Preserve text content cleanly
      if (!el.getAttribute('data-math-inline') && !el.getAttribute('data-wiki-link')) {
        const parent = el.parentNode;
        if (parent) {
          while (el.firstChild) {
            parent.insertBefore(el.firstChild, el);
          }
          parent.removeChild(el);
        }
      }
    }
  });

  return doc.body.innerHTML;
}
