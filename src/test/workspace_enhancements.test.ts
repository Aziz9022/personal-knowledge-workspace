import { describe, expect, it } from 'vitest';
import {
  extractBigWordsFromText,
  getBigWordSuggestions,
} from '@/lib/autocomplete';
import { workspaceStore } from '@/lib/db';
import { useWorkspaceStore } from '@/store/useWorkspaceStore';
import { generateId } from '@/lib/utils';

describe('Big-Word Autocomplete', () => {
  it('suggests long words (>=7 chars) for prefixes >=3 chars and preserves capitalization', () => {
    const lower = getBigWordSuggestions('theo');
    expect(lower.length).toBeGreaterThan(0);
    expect(lower.every((w) => w.length >= 7)).toBe(true);
    expect(lower).toContain('theoretical');

    const capitalized = getBigWordSuggestions('Theo');
    expect(capitalized[0]?.charAt(0)).toBe('T');
    expect(capitalized).toContain('Theoretical');

    const upper = getBigWordSuggestions('ARCHI');
    expect(upper).toContain('ARCHITECTURE');

    expect(getBigWordSuggestions('th')).toEqual([]);
    expect(getBigWordSuggestions('ab1')).toEqual([]);
  });

  it('prioritizes dynamic long words extracted from note context', () => {
    const contextWords = extractBigWordsFromText(
      'We studied electrocardiogram patterns and electrocardiography metrics.',
      7,
    );
    expect(contextWords).toContain('electrocardiogram');
    const suggestions = getBigWordSuggestions('electroc', contextWords);
    expect(suggestions[0]).toBe('electrocardiogram');
  });
});

describe('Store Enhancements — Inline Rename, Bulk Move & Autosave Safety', () => {
  it('supports direct section/subsection rename, bulk note move preserving content, and non-clobbering autosaves', async () => {
    await workspaceStore.initializeWorkspace('EnhTestPass123!');
    await useWorkspaceStore.getState().handleUnlocked();

    const store = useWorkspaceStore.getState();
    const secA = await store.ensureFallbackSection();
    // Create a second section directly via db + reload
    const now = Date.now();
    const secB = {
      id: generateId(),
      name: 'Target Archive',
      icon: 'book',
      order: 2,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    };
    await workspaceStore.saveSection(secB);
    const subB = {
      id: generateId(),
      sectionId: secB.id,
      name: 'Migrated Sub',
      order: 0,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    };
    await workspaceStore.saveSubsection(subB);
    await useWorkspaceStore.getState().loadWorkspaceData(false);

    // Inline rename without window.prompt
    await useWorkspaceStore.getState().handleRenameSection(secB, 'Renamed Target Archive');
    await useWorkspaceStore.getState().handleRenameSubsection(subB, 'Renamed Migrated Sub');
    expect(
      useWorkspaceStore.getState().sections.find((s) => s.id === secB.id)?.name,
    ).toBe('Renamed Target Archive');
    expect(
      useWorkspaceStore.getState().subsections.find((s) => s.id === subB.id)?.name,
    ).toBe('Renamed Migrated Sub');

    // Create two notes in secA with custom content
    const n1 = await useWorkspaceStore.getState().createNote(secA.id, null, {
      title: 'Note One',
      contentJson: JSON.stringify({
        type: 'doc',
        content: [{ type: 'paragraph', content: [{ type: 'text', text: 'First body' }] }],
      }),
    });
    const n2 = await useWorkspaceStore.getState().createNote(secA.id, null, {
      title: 'Note Two',
      contentJson: JSON.stringify({
        type: 'doc',
        content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Second body' }] }],
      }),
    });

    // Reload metadata stubs so Note One becomes deferred (unhydrated) in store
    await useWorkspaceStore.getState().loadWorkspaceData(false);
    const stub1 = useWorkspaceStore.getState().notes.find((n) => n.id === n1.id);
    expect(stub1?.contentJson).toBe('');

    // Mass-move both notes to secB / subB without losing contentJson
    await useWorkspaceStore
      .getState()
      .handleMoveNotesBulk([n1.id, n2.id], secB.id, subB.id);

    const moved1FromDb = await workspaceStore.getNoteById(n1.id);
    const moved2FromDb = await workspaceStore.getNoteById(n2.id);
    expect(moved1FromDb?.sectionId).toBe(secB.id);
    expect(moved1FromDb?.subsectionId).toBe(subB.id);
    expect(moved1FromDb?.contentText).toContain('First body');
    expect(moved2FromDb?.sectionId).toBe(secB.id);
    expect(moved2FromDb?.subsectionId).toBe(subB.id);
    expect(moved2FromDb?.contentText).toContain('Second body');

    // Local persistNoteNow must preserve newer in-memory edits typed during async save
    useWorkspaceStore.getState().selectNote(n2.id);
    const snapshotBeforeMoreTyping = { ...moved2FromDb! };
    const savePromise = useWorkspaceStore
      .getState()
      .persistNoteNow(snapshotBeforeMoreTyping, false);

    // Simulate newer keystroke while save is in flight
    const newerJson = JSON.stringify({
      type: 'doc',
      content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Line 1\nLine 2 typed' }] }],
    });
    useWorkspaceStore.getState().handleNoteContentChange(newerJson, 'Line 1\nLine 2 typed');
    await savePromise;

    const afterSave = useWorkspaceStore.getState().notes.find((n) => n.id === n2.id);
    expect(afterSave?.contentJson).toBe(newerJson);
    expect(useWorkspaceStore.getState().externalSyncTick[n2.id] ?? 0).toBe(0);
  });
});
