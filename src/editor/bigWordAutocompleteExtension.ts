import { Extension } from '@tiptap/core';
import { Plugin, PluginKey } from '@tiptap/pm/state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';
import { getBigWordSuggestions } from '@/lib/autocomplete';

export interface AutocompletePopupState {
  open: boolean;
  prefix: string;
  from: number;
  to: number;
  suggestions: string[];
  selectedIndex: number;
  coords: { left: number; top: number; bottom: number };
}

export interface BigWordAutocompleteOptions {
  isEnabled: () => boolean;
  getContextWords: () => readonly string[];
  onStateChange?: (state: AutocompletePopupState | null) => void;
}

export const bigWordAutocompletePluginKey = new PluginKey<AutocompletePopupState | null>(
  'workspaceBigWordAutocomplete',
);

export const BigWordAutocompleteExtension = Extension.create<BigWordAutocompleteOptions>({
  name: 'workspaceBigWordAutocomplete',

  addOptions() {
    return {
      isEnabled: () => true,
      getContextWords: () => [],
      onStateChange: undefined,
    };
  },

  addProseMirrorPlugins() {
    const { isEnabled, getContextWords, onStateChange } = this.options;
    let dismissedAtPos: number | null = null;
    let dismissedPrefix: string | null = null;

    const computeState = (viewState: Parameters<typeof bigWordAutocompletePluginKey.getState>[0]): {
      prefix: string;
      from: number;
      to: number;
      suggestions: string[];
    } | null => {
      if (!isEnabled()) return null;
      const { selection } = viewState;
      if (!selection.empty) return null;

      const $from = selection.$from;
      if ($from.parent.type.spec.code) return null;
      if ($from.marks().some((m) => m.type.name === 'code')) return null;

      const textBefore = $from.parent.textBetween(
        0,
        $from.parentOffset,
        undefined,
        '\ufffc',
      );
      const match = textBefore.match(/(?:^|[\s([{"'“‘—-])([A-Za-z]{3,})$/);
      if (!match) return null;

      // Ensure caret is at the end of a word (next character is not a letter)
      const textAfter = $from.parent.textBetween(
        $from.parentOffset,
        Math.min($from.parent.content.size, $from.parentOffset + 1),
        undefined,
        '\ufffc',
      );
      if (/^[A-Za-z]/.test(textAfter)) return null;

      const prefix = match[1];
      const to = selection.from;
      const from = to - prefix.length;

      if (dismissedAtPos === to && dismissedPrefix === prefix) {
        return null;
      }

      const suggestions = getBigWordSuggestions(prefix, getContextWords(), {
        minPrefixLength: 3,
        minWordLength: 7,
        limit: 5,
      });
      if (suggestions.length === 0) return null;

      return { prefix, from, to, suggestions };
    };

    const emitNull = () => {
      onStateChange?.(null);
    };

    return [
      new Plugin<AutocompletePopupState | null>({
        key: bigWordAutocompletePluginKey,
        state: {
          init: () => null,
          apply(tr, prev, _oldState, newState) {
            const meta = tr.getMeta(bigWordAutocompletePluginKey) as
              | { selectedIndex?: number }
              | undefined;
            const match = computeState(newState);
            if (!match) {
              if (dismissedAtPos !== newState.selection.from) {
                dismissedAtPos = null;
                dismissedPrefix = null;
              }
              return null;
            }
            const baseIndex =
              typeof meta?.selectedIndex === 'number'
                ? meta.selectedIndex
                : prev && prev.prefix === match.prefix
                  ? prev.selectedIndex
                  : 0;
            const keptIndex = Math.max(
              0,
              Math.min(baseIndex, match.suggestions.length - 1),
            );
            return {
              open: true,
              prefix: match.prefix,
              from: match.from,
              to: match.to,
              suggestions: match.suggestions,
              selectedIndex: keptIndex,
              coords: prev?.coords ?? { left: 0, top: 0, bottom: 0 },
            };
          },
        },
        view(editorView) {
          const notify = () => {
            const pluginState = bigWordAutocompletePluginKey.getState(editorView.state);
            if (!pluginState || !editorView.hasFocus()) {
              emitNull();
              return;
            }
            try {
              const coords = editorView.coordsAtPos(pluginState.to);
              onStateChange?.({
                ...pluginState,
                coords: {
                  left: coords.left,
                  top: coords.top,
                  bottom: coords.bottom,
                },
              });
            } catch {
              emitNull();
            }
          };

          return {
            update(view, prevState) {
              const nextPluginState = bigWordAutocompletePluginKey.getState(view.state);
              const prevPluginState = bigWordAutocompletePluginKey.getState(prevState);
              if (
                nextPluginState?.prefix !== prevPluginState?.prefix ||
                nextPluginState?.to !== prevPluginState?.to ||
                nextPluginState?.selectedIndex !== prevPluginState?.selectedIndex ||
                nextPluginState?.suggestions[0] !== prevPluginState?.suggestions[0] ||
                Boolean(nextPluginState) !== Boolean(prevPluginState)
              ) {
                notify();
              }
            },
            destroy() {
              emitNull();
            },
          };
        },
        props: {
          decorations(state) {
            const pluginState = bigWordAutocompletePluginKey.getState(state);
            if (!pluginState) return DecorationSet.empty;
            const activeWord =
              pluginState.suggestions[pluginState.selectedIndex] ??
              pluginState.suggestions[0];
            if (!activeWord) return DecorationSet.empty;
            const remainder = activeWord.slice(pluginState.prefix.length);
            if (!remainder) return DecorationSet.empty;

            const ghost = Decoration.widget(
              pluginState.to,
              () => {
                const span = document.createElement('span');
                span.className = 'pointer-events-none select-none opacity-45';
                span.setAttribute('aria-hidden', 'true');
                span.textContent = remainder;
                return span;
              },
              { side: 1 },
            );
            return DecorationSet.create(state.doc, [ghost]);
          },
          handleKeyDown(view, event) {
            const pluginState = bigWordAutocompletePluginKey.getState(view.state);
            if (!pluginState) return false;

            if (event.key === 'Tab') {
              event.preventDefault();
              const chosen =
                pluginState.suggestions[pluginState.selectedIndex] ??
                pluginState.suggestions[0];
              if (!chosen) return false;
              const tr = view.state.tr.insertText(
                `${chosen} `,
                pluginState.from,
                pluginState.to,
              );
              view.dispatch(tr);
              return true;
            }

            if (event.key === 'Escape') {
              event.preventDefault();
              dismissedAtPos = pluginState.to;
              dismissedPrefix = pluginState.prefix;
              emitNull();
              view.dispatch(view.state.tr.setMeta('autocompleteDismissed', true));
              return true;
            }

            if (event.key === 'ArrowDown' && pluginState.suggestions.length > 1) {
              event.preventDefault();
              const nextIndex =
                (pluginState.selectedIndex + 1) % pluginState.suggestions.length;
              view.dispatch(
                view.state.tr.setMeta(bigWordAutocompletePluginKey, {
                  selectedIndex: nextIndex,
                }),
              );
              return true;
            }

            if (event.key === 'ArrowUp' && pluginState.suggestions.length > 1) {
              event.preventDefault();
              const nextIndex =
                (pluginState.selectedIndex - 1 + pluginState.suggestions.length) %
                pluginState.suggestions.length;
              view.dispatch(
                view.state.tr.setMeta(bigWordAutocompletePluginKey, {
                  selectedIndex: nextIndex,
                }),
              );
              return true;
            }

            return false;
          },
          handleDOMEvents: {
            blur() {
              window.setTimeout(() => {
                onStateChange?.(null);
              }, 120);
              return false;
            },
          },
        },
      }),
    ];
  },
});
