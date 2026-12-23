import { Extension } from '@tiptap/core';
import { Plugin, PluginKey } from '@tiptap/pm/state';
import { getAutoCorrectReplacement } from '@/lib/proofread';

export interface AutoCorrectOptions {
  isEnabled: () => boolean;
}

const autoCorrectPluginKey = new PluginKey('workspaceAutoCorrect');

export const AutoCorrectExtension = Extension.create<AutoCorrectOptions>({
  name: 'workspaceAutoCorrect',

  addOptions() {
    return {
      isEnabled: () => true,
    };
  },

  addProseMirrorPlugins() {
    const { isEnabled } = this.options;

    return [
      new Plugin({
        key: autoCorrectPluginKey,
        props: {
          handleTextInput(view, from, to, text) {
            if (!isEnabled()) return false;
            if (text !== ' ') return false;
            if (from !== to) return false;

            const { state } = view;
            const $from = state.doc.resolve(from);
            if ($from.parent.type.spec.code) return false;
            if ($from.marks().some((m) => m.type.name === 'code')) return false;

            const textBefore = $from.parent.textBetween(0, $from.parentOffset, undefined, '\ufffc');
            const match = textBefore.match(/([A-Za-z]+)$/);
            if (!match) return false;

            const word = match[1];
            const replacement = getAutoCorrectReplacement(word);
            if (!replacement) return false;

            const wordStart = from - word.length;
            const tr = state.tr.insertText(`${replacement} `, wordStart, from);
            view.dispatch(tr);
            return true;
          },
        },
      }),
    ];
  },
});
