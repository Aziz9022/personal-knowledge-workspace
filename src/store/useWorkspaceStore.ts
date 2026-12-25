import { create } from 'zustand';
import type {
  Attachment,
  BeforeInstallPromptEvent,
  Note,
  NoteRevision,
  NoteTemplate,
  OutlineHeading,
  SaveStatus,
  SavedSearch,
  SearchPreset,
  Section,
  SettingsTab,
  Subsection,
  WorkspaceSettings,
} from '@/types/workspace';
import { getDefaultSettings, workspaceStore } from '@/lib/db';
import { getBuiltInTemplates } from '@/lib/templates';
import { WorkspaceSearchIndex } from '@/lib/search';
import { useTtsStore } from '@/store/useTtsStore';
import { useTranslateStore } from '@/store/useTranslateStore';
import { useDictionaryStore } from '@/store/useDictionaryStore';
import { useQuoteCardStore } from '@/store/useQuoteCardStore';
import { useGrammarStore } from '@/store/useGrammarStore';
import { TabSyncBroadcaster } from '@/lib/broadcast';
import type { DriveBackupFileSummary, GoogleUserProfile } from '@/lib/gdrive';
import {
  buildMarkdownZipBlob,
  filterPayloadBySelection,
  triggerFileDownload,
} from '@/lib/backup';
import { tiptapJsonToMarkdown } from '@/lib/markdown';
import {
  createEmptyDocJson,
  extractLinkedNoteIdsFromTiptapJson,
  extractPlainTextFromTiptapJson,
  formatDateISO,
  generateId,
  sanitizeFilename,
  sha256Hex,
} from '@/lib/utils';

// Runtime singletons kept outside React render trees
export const workspaceSearchIndex = new WorkspaceSearchIndex();
let broadcaster: TabSyncBroadcaster | null = null;
let saveTimer: number | null = null;
let pendingNote: Note | null = null;

export interface WorkspaceStoreState {
  // Boot & auth
  booting: boolean;
  isInitialized: boolean;
  isUnlocked: boolean;

  // Decrypted session state (purged immediately on lock)
  settings: WorkspaceSettings;
  sections: Section[];
  subsections: Subsection[];
  notes: Note[];
  savedSearches: SavedSearch[];
  templates: NoteTemplate[];
  activeNoteAttachments: Attachment[];
  activeNoteRevisions: NoteRevision[];

  // Navigation & Editor UI state
  openTabIds: string[];
  activeNoteId: string | null;
  recentNoteIds: string[];
  sidebarOpen: boolean;
  mobileDrawerOpen: boolean;
  rightPanelOpen: boolean;
  headings: OutlineHeading[];
  saveStatus: SaveStatus;
  tagInput: string;
  showMoveMenu: boolean;
  noteToolsOpen: boolean;
  readerMode: boolean;
  readerFont: 'serif' | 'sans';
  readerSize: 'md' | 'lg' | 'xl';

  // Banners & Alerts
  lastBackupAt: number | null;
  backupBannerDismissed: boolean;
  quotaWarning: string | null;
  concurrentConflictNoteId: string | null;
  recoveredDraftBanner: string | null;
  externalSyncTick: Record<string, number>;
  lastEditedAt: number;

  // Modals
  searchOpen: boolean;
  searchPreset: SearchPreset;
  settingsOpen: boolean;
  settingsInitialTab: SettingsTab;
  settingsDataView: 'export' | 'import' | 'drive';
  exportPreselectIds: string[] | null;
  templatesOpen: boolean;
  recycleBinOpen: boolean;

  // PWA Install state
  deferredInstallPrompt: BeforeInstallPromptEvent | null;
  isPwaInstalled: boolean;

  // Google Drive session state (in-memory only, cleared on lock)
  driveToken: string | null;
  driveProfile: GoogleUserProfile | null;
  driveFiles: DriveBackupFileSummary[];

  // Actions
  checkBoot: () => Promise<void>;
  handleUnlocked: () => Promise<void>;
  lockWorkspace: () => void;
  loadWorkspaceData: (selectPreferred?: boolean) => Promise<void>;
  initBroadcaster: () => () => void;
  loadActiveNoteSidecars: (noteId: string) => Promise<void>;
  hydrateNotesByIds: (noteIds: string[]) => Promise<Note[]>;

  updateSettings: (next: WorkspaceSettings, persist?: boolean) => Promise<void>;
  setDeferredInstallPrompt: (ev: BeforeInstallPromptEvent | null) => void;
  setIsPwaInstalled: (installed: boolean) => void;
  installPwa: () => Promise<boolean>;

  setDriveSession: (
    token: string | null,
    profile: GoogleUserProfile | null,
    files: DriveBackupFileSummary[],
  ) => void;
  addDriveFile: (file: DriveBackupFileSummary) => void;
  clearDriveSession: () => void;

  selectNote: (noteId: string) => void;
  closeTab: (noteId: string) => void;
  createNote: (
    sectionId: string,
    subsectionId?: string | null,
    options?: {
      title?: string;
      contentJson?: string;
      tags?: string[];
      isDailyNote?: boolean;
      dailyDate?: string;
    },
  ) => Promise<Note>;
  ensureFallbackSection: () => Promise<Section>;
  handleQuickCapture: () => Promise<void>;
  handleOpenDailyNote: () => Promise<void>;
  handleNavigateWikiLink: (noteId: string, fallbackTitle: string) => Promise<void>;

  persistNoteNow: (noteToSave: Note, recordRevision?: boolean) => Promise<void>;
  flushPendingSave: () => Promise<void>;
  scheduleAutosave: (updatedNote: Note) => void;
  handleNoteTitleChange: (newTitle: string) => void;
  handleNoteContentChange: (contentJson: string, contentText: string) => void;
  handleDeleteActiveNote: () => Promise<void>;
  handleDuplicateActiveNote: () => Promise<void>;
  handleMoveActiveNote: (
    targetSectionId: string,
    targetSubsectionId: string | null,
  ) => Promise<void>;
  handleMoveNotesBulk: (
    noteIds: string[],
    targetSectionId: string,
    targetSubsectionId: string | null,
  ) => Promise<void>;
  handleTogglePinActiveNote: () => Promise<void>;
  handleToggleFavoriteActiveNote: () => Promise<void>;
  handleAddTagToActiveNote: (rawTag: string) => void;
  handleRemoveTagFromActiveNote: (tag: string) => void;
  handleReloadConflictNote: (noteId: string) => Promise<void>;
  handleOverwriteConflictNote: () => Promise<void>;

  handleExportSingleMarkdown: (note: Note) => Promise<void>;
  handleExportQuickZip: (noteIds: string[], filenamePrefix: string) => Promise<void>;
  handleLinkMentionInNote: (sourceNote: Note, targetNote: Note) => Promise<void>;

  handleCreateSection: () => Promise<void>;
  handleRenameSection: (sec: Section, newName?: string) => Promise<void>;
  handleCustomizeSection: (sec: Section, icon: string, color?: string) => Promise<void>;
  handleReorderSection: (sectionId: string, dir: 'up' | 'down') => Promise<void>;
  handleDeleteSection: (sec: Section) => Promise<void>;

  handleCreateSubsection: (sectionId: string) => Promise<void>;
  handleRenameSubsection: (sub: Subsection, newName?: string) => Promise<void>;
  handleMoveSubsection: (sub: Subsection, targetSectionId: string) => Promise<void>;
  handleReorderSubsection: (subId: string, dir: 'up' | 'down') => Promise<void>;
  handleDeleteSubsection: (sub: Subsection) => Promise<void>;

  saveAttachment: (att: Attachment) => Promise<void>;
  deleteAttachment: (attId: string) => Promise<void>;
  restoreRevision: (rev: NoteRevision) => Promise<void>;

  saveSearch: (params: {
    name: string;
    query: string;
    sectionId: string | null;
    subsectionId: string | null;
    tag: string | null;
  }) => Promise<void>;
  deleteSavedSearch: (id: string) => Promise<void>;

  createNoteFromTemplate: (
    tpl: NoteTemplate,
    sectionId: string,
    subsectionId: string | null,
    title: string,
  ) => Promise<void>;
  saveCustomTemplate: (
    name: string,
    description: string,
    category: string,
  ) => Promise<void>;
  deleteCustomTemplate: (id: string) => Promise<void>;

  restoreDeletedNote: (noteId: string) => Promise<void>;
  restoreDeletedSection: (secId: string) => Promise<void>;
  restoreDeletedSubsection: (subId: string) => Promise<void>;
  permanentlyDeleteNote: (noteId: string) => Promise<void>;
  emptyRecycleBin: () => Promise<void>;

  // UI state setters
  setSidebarOpen: (open: boolean | ((prev: boolean) => boolean)) => void;
  setMobileDrawerOpen: (open: boolean) => void;
  setRightPanelOpen: (open: boolean | ((prev: boolean) => boolean)) => void;
  setHeadings: (headings: OutlineHeading[]) => void;
  setTagInput: (value: string) => void;
  setShowMoveMenu: (open: boolean | ((prev: boolean) => boolean)) => void;
  setNoteToolsOpen: (open: boolean | ((prev: boolean) => boolean)) => void;
  setReaderMode: (open: boolean | ((prev: boolean) => boolean)) => void;
  setReaderFont: (font: 'serif' | 'sans') => void;
  setReaderSize: (size: 'md' | 'lg' | 'xl') => void;
  setBackupBannerDismissed: (dismissed: boolean) => void;
  setQuotaWarning: (warning: string | null) => void;
  setConcurrentConflictNoteId: (id: string | null) => void;
  setRecoveredDraftBanner: (banner: string | null) => void;
  openSearchModal: (preset?: SearchPreset) => void;
  setSearchOpen: (open: boolean | ((prev: boolean) => boolean)) => void;
  openSettingsModal: (
    tab?: SettingsTab,
    dataView?: 'export' | 'import' | 'drive',
    preselectIds?: string[] | null,
  ) => void;
  setSettingsOpen: (open: boolean) => void;
  setTemplatesOpen: (open: boolean) => void;
  setRecycleBinOpen: (open: boolean) => void;
}

export const useWorkspaceStore = create<WorkspaceStoreState>((set, get) => ({
  booting: true,
  isInitialized: false,
  isUnlocked: false,

  settings: getDefaultSettings(),
  sections: [],
  subsections: [],
  notes: [],
  savedSearches: [],
  templates: [],
  activeNoteAttachments: [],
  activeNoteRevisions: [],

  openTabIds: [],
  activeNoteId: null,
  recentNoteIds: [],
  sidebarOpen: true,
  mobileDrawerOpen: false,
  rightPanelOpen: false,
  headings: [],
  saveStatus: 'idle',
  tagInput: '',
  showMoveMenu: false,
  noteToolsOpen: false,
  readerMode: false,
  readerFont: 'serif',
  readerSize: 'lg',

  lastBackupAt: null,
  backupBannerDismissed: false,
  quotaWarning: null,
  concurrentConflictNoteId: null,
  recoveredDraftBanner: null,
  externalSyncTick: {},
  lastEditedAt: 0,

  searchOpen: false,
  searchPreset: {},
  settingsOpen: false,
  settingsInitialTab: 'general',
  settingsDataView: 'export',
  exportPreselectIds: null,
  templatesOpen: false,
  recycleBinOpen: false,

  deferredInstallPrompt: null,
  isPwaInstalled:
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(display-mode: standalone)').matches
      : false,

  driveToken: null,
  driveProfile: null,
  driveFiles: [],

  checkBoot: async () => {
    const init = await workspaceStore.isWorkspaceInitialized();
    set({ isInitialized: init, booting: false });
  },

  handleUnlocked: async () => {
    set({ isInitialized: true, isUnlocked: true });
    await get().loadWorkspaceData(true);
  },

  lockWorkspace: () => {
    if (saveTimer) {
      window.clearTimeout(saveTimer);
      saveTimer = null;
    }
    pendingNote = null;
    useTtsStore.getState().stop();
    useTranslateStore.getState().close();
    useDictionaryStore.getState().close();
    useQuoteCardStore.getState().closeQuoteCard();
    useGrammarStore.getState().close();
    workspaceStore.lock();
    workspaceSearchIndex.clear();
    broadcaster?.postWorkspaceLocked();

    set({
      isUnlocked: false,
      settings: getDefaultSettings(),
      sections: [],
      subsections: [],
      notes: [],
      savedSearches: [],
      templates: [],
      activeNoteAttachments: [],
      activeNoteRevisions: [],
      openTabIds: [],
      activeNoteId: null,
      recentNoteIds: [],
      headings: [],
      saveStatus: 'idle',
      tagInput: '',
      showMoveMenu: false,
      noteToolsOpen: false,
      readerMode: false,
      concurrentConflictNoteId: null,
      recoveredDraftBanner: null,
      externalSyncTick: {},
      lastEditedAt: 0,
      quotaWarning: null,
      searchOpen: false,
      settingsOpen: false,
      templatesOpen: false,
      recycleBinOpen: false,
      mobileDrawerOpen: false,
      driveToken: null,
      driveProfile: null,
      driveFiles: [],
    });
  },

  loadWorkspaceData: async (selectPreferred = false) => {
    const [loadedSettings, meta, secs, subs, noteStubs, searches, tpls] =
      await Promise.all([
        workspaceStore.getSettings(),
        workspaceStore.getMeta(),
        workspaceStore.getAllSections(),
        workspaceStore.getAllSubsections(),
        workspaceStore.getAllNoteMetadata(),
        workspaceStore.getAllSavedSearches(),
        workspaceStore.getAllTemplates(),
      ]);

    await workspaceStore.purgeExpiredDeletedItems(
      loadedSettings.recycleBinRetentionDays,
    );

    const customTemplates = tpls.filter((t) => !t.isBuiltIn);
    const mergedTemplates = [...getBuiltInTemplates(), ...customTemplates];

    const activeList = noteStubs
      .filter((n) => n.deletedAt === null)
      .sort((a, b) => b.updatedAt - a.updatedAt);

    const existingActiveId = get().activeNoteId;
    const chosenId = selectPreferred
      ? (activeList[0]?.id ?? null)
      : existingActiveId && noteStubs.some((n) => n.id === existingActiveId)
        ? existingActiveId
        : null;

    // Defer parsing/loading heavy contentJson until the user selects a note
    let initialNotes = noteStubs;
    if (chosenId) {
      const activeFull = await workspaceStore.getNoteById(chosenId);
      if (activeFull) {
        initialNotes = noteStubs.map((n) => (n.id === chosenId ? activeFull : n));
      }
    }

    set({
      settings: loadedSettings,
      lastBackupAt: meta?.lastBackupAt ?? null,
      sections: secs,
      subsections: subs,
      notes: initialNotes,
      savedSearches: searches,
      templates: mergedTemplates,
    });

    await workspaceSearchIndex.buildIndexChunked(initialNotes, secs, subs);

    // Index full note text asynchronously for search without keeping heavy contentJson in UI state
    window.setTimeout(() => {
      if (!get().isUnlocked) return;
      void workspaceStore
        .getAllNotes()
        .then((fullNotes) => {
          if (!get().isUnlocked) return;
          return workspaceSearchIndex.buildIndexChunked(
            fullNotes,
            get().sections,
            get().subsections,
          );
        })
        .catch(() => {});
    }, 50);

    if (selectPreferred) {
      if (chosenId) {
        set({
          rightPanelOpen: loadedSettings.outlineDefaultOpen,
          activeNoteId: chosenId,
          openTabIds: [chosenId],
          recentNoteIds: [chosenId],
        });
      } else {
        set({ rightPanelOpen: loadedSettings.outlineDefaultOpen });
      }
    }
  },

  initBroadcaster: () => {
    const bc = new TabSyncBroadcaster((msg) => {
      const { activeNoteId, loadWorkspaceData } = get();
      if (msg.type === 'NOTE_SAVED') {
        if (msg.noteId === activeNoteId) {
          set({ concurrentConflictNoteId: msg.noteId });
        } else {
          void loadWorkspaceData(false);
        }
      } else if (msg.type === 'WORKSPACE_MUTATED') {
        void loadWorkspaceData(false);
      }
    });
    broadcaster = bc;
    return () => {
      bc.close();
      broadcaster = null;
    };
  },

  hydrateNotesByIds: async (noteIds) => {
    const uniqueIds = Array.from(new Set(noteIds));
    const currentNotes = get().notes;
    const byId = new Map(currentNotes.map((n) => [n.id, n]));
    const missing = uniqueIds.filter((id) => {
      const existing = byId.get(id);
      return existing && !existing.contentJson;
    });
    if (missing.length > 0) {
      const loaded = await Promise.all(
        missing.map((id) => workspaceStore.getNoteById(id)),
      );
      const updates = new Map<string, Note>();
      for (const note of loaded) {
        if (note) updates.set(note.id, note);
      }
      if (updates.size > 0 && get().isUnlocked) {
        set((state) => ({
          notes: state.notes.map((n) => updates.get(n.id) ?? n),
        }));
      }
      return uniqueIds
        .map((id) => updates.get(id) ?? byId.get(id))
        .filter((n): n is Note => Boolean(n));
    }
    return uniqueIds
      .map((id) => byId.get(id))
      .filter((n): n is Note => Boolean(n));
  },

  loadActiveNoteSidecars: async (noteId: string) => {
    const existing = get().notes.find((n) => n.id === noteId);
    const needsHydration = !existing || !existing.contentJson;
    const [atts, revs, draft, hydratedNote] = await Promise.all([
      workspaceStore.getAttachmentsForNote(noteId),
      workspaceStore.getRevisionsForNote(noteId),
      workspaceStore.getDraftBuffer(noteId),
      needsHydration ? workspaceStore.getNoteById(noteId) : Promise.resolve(null),
    ]);
    if (get().activeNoteId !== noteId || !get().isUnlocked) return;
    if (hydratedNote) {
      set((state) => ({
        notes: state.notes.map((n) => (n.id === hydratedNote.id ? hydratedNote : n)),
      }));
    }
    set({ activeNoteAttachments: atts, activeNoteRevisions: revs });

    const currentNote = hydratedNote ?? get().notes.find((n) => n.id === noteId);
    if (draft && currentNote && draft.updatedAt > currentNote.updatedAt) {
      set({
        recoveredDraftBanner: `Recovered unsaved edits from interrupted session (${new Date(draft.updatedAt).toLocaleTimeString()}).`,
      });
      const recovered: Note = {
        ...currentNote,
        title: draft.title,
        contentJson: draft.contentJson,
        contentText: draft.contentText,
        tags: draft.tags,
        updatedAt: draft.updatedAt,
        linkedNoteIds: extractLinkedNoteIdsFromTiptapJson(draft.contentJson),
      };
      set((state) => ({
        notes: state.notes.map((n) => (n.id === recovered.id ? recovered : n)),
        externalSyncTick: {
          ...state.externalSyncTick,
          [recovered.id]: (state.externalSyncTick[recovered.id] ?? 0) + 1,
        },
      }));
      await get().persistNoteNow(recovered, true);
    } else {
      set({ recoveredDraftBanner: null });
    }
  },

  updateSettings: async (next, persist = true) => {
    set({ settings: next });
    if (persist) {
      await workspaceStore.saveSettings(next);
    }
  },

  setDeferredInstallPrompt: (ev) => set({ deferredInstallPrompt: ev }),
  setIsPwaInstalled: (installed) => set({ isPwaInstalled: installed }),
  installPwa: async () => {
    const prompt = get().deferredInstallPrompt;
    if (!prompt) return false;
    await prompt.prompt();
    const { outcome } = await prompt.userChoice;
    if (outcome === 'accepted') {
      set({ deferredInstallPrompt: null });
      return true;
    }
    return false;
  },

  setDriveSession: (driveToken, driveProfile, driveFiles) =>
    set({ driveToken, driveProfile, driveFiles }),
  addDriveFile: (file) =>
    set((state) => ({ driveFiles: [file, ...state.driveFiles] })),
  clearDriveSession: () =>
    set({ driveToken: null, driveProfile: null, driveFiles: [] }),

  selectNote: (noteId) => {
    set((state) => ({
      activeNoteId: noteId,
      concurrentConflictNoteId: null,
      openTabIds: state.openTabIds.includes(noteId)
        ? state.openTabIds
        : [...state.openTabIds, noteId],
      recentNoteIds: [
        noteId,
        ...state.recentNoteIds.filter((id) => id !== noteId),
      ].slice(0, 12),
    }));
  },

  closeTab: (noteId) => {
    set((state) => {
      const nextTabs = state.openTabIds.filter((id) => id !== noteId);
      const nextActive =
        state.activeNoteId === noteId
          ? (nextTabs[nextTabs.length - 1] ?? null)
          : state.activeNoteId;
      return { openTabIds: nextTabs, activeNoteId: nextActive };
    });
  },

  persistNoteNow: async (noteToSave, recordRevision = true) => {
    set({ saveStatus: 'saving' });
    try {
      const saved = await workspaceStore.saveNote(noteToSave, {
        recordRevision,
        revisionReason: 'autosave',
        expectedSyncVersion: noteToSave.syncVersion,
      });
      await workspaceStore.clearDraftBuffer(saved.id);
      const { sections, subsections, activeNoteId } = get();
      set((state) => ({
        notes: state.notes.map((n) => {
          if (n.id !== saved.id) return n;
          if (n.updatedAt > saved.updatedAt) {
            return { ...n, syncVersion: saved.syncVersion };
          }
          return saved;
        }),
        saveStatus: pendingNote ? 'saving' : 'saved',
      }));
      const secName = sections.find((s) => s.id === saved.sectionId)?.name ?? '';
      const subName = saved.subsectionId
        ? (subsections.find((s) => s.id === saved.subsectionId)?.name ?? null)
        : null;
      workspaceSearchIndex.upsertNote(saved, secName, subName);
      broadcaster?.postNoteSaved(saved.id, saved.syncVersion, saved.updatedAt);
      if (saved.id === activeNoteId) {
        const revs = await workspaceStore.getRevisionsForNote(saved.id);
        set({ activeNoteRevisions: revs });
      }
    } catch (err) {
      if (err instanceof Error && err.message.startsWith('CONFLICT:')) {
        set({ concurrentConflictNoteId: noteToSave.id });
      }
      set({ saveStatus: 'failed' });
    }
  },

  flushPendingSave: async () => {
    if (saveTimer) {
      window.clearTimeout(saveTimer);
      saveTimer = null;
    }
    const target = pendingNote;
    pendingNote = null;
    if (target) {
      await get().persistNoteNow(target, true);
    }
  },

  scheduleAutosave: (updatedNote) => {
    pendingNote = updatedNote;
    set({ saveStatus: 'saving' });
    void workspaceStore.saveDraftBuffer({
      noteId: updatedNote.id,
      title: updatedNote.title,
      contentJson: updatedNote.contentJson,
      contentText: updatedNote.contentText,
      tags: updatedNote.tags,
      baseSyncVersion: updatedNote.syncVersion,
      updatedAt: updatedNote.updatedAt,
    });

    if (saveTimer) {
      window.clearTimeout(saveTimer);
    }
    saveTimer = window.setTimeout(() => {
      const target = pendingNote;
      pendingNote = null;
      saveTimer = null;
      if (target) {
        void get().persistNoteNow(target, true);
      }
    }, get().settings.autoSaveMs);
  },

  createNote: async (sectionId, subsectionId = null, options) => {
    const now = Date.now();
    const title = options?.title?.trim() || 'Untitled Note';
    const contentJson = options?.contentJson ?? createEmptyDocJson();
    const contentText = extractPlainTextFromTiptapJson(contentJson);
    const newNote: Note = {
      id: generateId(),
      title,
      contentJson,
      contentText,
      sectionId,
      subsectionId,
      tags: options?.tags ?? [],
      isPinned: false,
      isFavorite: false,
      isDailyNote: options?.isDailyNote,
      dailyDate: options?.dailyDate ?? null,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
      contentHash: await sha256Hex(`${title}\n${contentJson}`),
      syncVersion: 0,
      linkedNoteIds: extractLinkedNoteIdsFromTiptapJson(contentJson),
    };

    const saved = await workspaceStore.saveNote(newNote, {
      recordRevision: true,
      revisionReason: 'manual',
    });
    const { sections, subsections } = get();
    set((state) => ({ notes: [saved, ...state.notes] }));
    const secName = sections.find((s) => s.id === saved.sectionId)?.name ?? '';
    const subName = saved.subsectionId
      ? (subsections.find((s) => s.id === saved.subsectionId)?.name ?? null)
      : null;
    workspaceSearchIndex.upsertNote(saved, secName, subName);
    broadcaster?.postWorkspaceMutated();
    get().selectNote(saved.id);
    return saved;
  },

  ensureFallbackSection: async () => {
    const active = get().sections.filter((s) => s.deletedAt === null);
    if (active.length > 0) return active[0];
    const now = Date.now();
    const inbox: Section = {
      id: generateId(),
      name: 'Inbox',
      icon: 'inbox',
      order: 0,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    };
    await workspaceStore.saveSection(inbox);
    set((state) => ({ sections: [...state.sections, inbox] }));
    return inbox;
  },

  handleQuickCapture: async () => {
    const { sections, settings, ensureFallbackSection, createNote } = get();
    const activeSecs = sections.filter((s) => s.deletedAt === null);
    let targetSec = activeSecs.find((s) => s.id === settings.quickCaptureSectionId);
    if (!targetSec) {
      targetSec =
        activeSecs.find((s) => s.name.toLowerCase() === 'inbox') ??
        (await ensureFallbackSection());
    }
    const stamp = new Date().toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
    });
    await createNote(targetSec.id, null, {
      title: `Quick Note (${formatDateISO()} ${stamp})`,
      tags: ['quick-note'],
    });
  },

  handleOpenDailyNote: async () => {
    const { notes, selectNote, ensureFallbackSection, createNote } = get();
    const today = formatDateISO();
    const existing = notes.find(
      (n) => n.deletedAt === null && n.isDailyNote && n.dailyDate === today,
    );
    if (existing) {
      selectNote(existing.id);
      return;
    }
    const sec = await ensureFallbackSection();
    const contentJson = JSON.stringify({
      type: 'doc',
      content: [
        {
          type: 'heading',
          attrs: { level: 2 },
          content: [{ type: 'text', text: `Daily Study Log — ${today}` }],
        },
        {
          type: 'taskList',
          content: [
            {
              type: 'taskItem',
              attrs: { checked: false },
              content: [
                {
                  type: 'paragraph',
                  content: [{ type: 'text', text: 'Focus goal for today' }],
                },
              ],
            },
          ],
        },
        {
          type: 'heading',
          attrs: { level: 2 },
          content: [{ type: 'text', text: 'Notes & Takeaways' }],
        },
        { type: 'paragraph' },
      ],
    });
    await createNote(sec.id, null, {
      title: `Daily Note — ${today}`,
      contentJson,
      tags: ['daily-note'],
      isDailyNote: true,
      dailyDate: today,
    });
  },

  handleNavigateWikiLink: async (noteId, fallbackTitle) => {
    const { notes, activeNoteId, selectNote, ensureFallbackSection, createNote } = get();
    if (noteId) {
      const found = notes.find((n) => n.id === noteId && n.deletedAt === null);
      if (found) {
        selectNote(found.id);
        return;
      }
    }
    const byTitle = notes.find(
      (n) =>
        n.deletedAt === null &&
        n.title.trim().toLowerCase() === fallbackTitle.trim().toLowerCase(),
    );
    if (byTitle) {
      selectNote(byTitle.id);
      return;
    }
    const activeNote = notes.find((n) => n.id === activeNoteId && n.deletedAt === null);
    const targetSecId = activeNote?.sectionId ?? (await ensureFallbackSection()).id;
    await createNote(targetSecId, activeNote?.subsectionId ?? null, {
      title: fallbackTitle || 'Untitled Note',
    });
  },

  handleNoteTitleChange: (newTitle) => {
    const { activeNoteId, notes, scheduleAutosave } = get();
    const activeNote = notes.find((n) => n.id === activeNoteId && n.deletedAt === null);
    if (!activeNote) return;
    const updated: Note = {
      ...activeNote,
      title: newTitle,
      updatedAt: Date.now(),
    };
    set((state) => ({
      notes: state.notes.map((n) => (n.id === updated.id ? updated : n)),
      lastEditedAt: Date.now(),
    }));
    scheduleAutosave(updated);
  },

  handleNoteContentChange: (contentJson, contentText) => {
    const { activeNoteId, notes, scheduleAutosave } = get();
    const current = notes.find((n) => n.id === activeNoteId);
    if (!current) return;
    const updated: Note = {
      ...current,
      contentJson,
      contentText,
      updatedAt: Date.now(),
      linkedNoteIds: extractLinkedNoteIdsFromTiptapJson(contentJson),
    };
    set((state) => ({
      notes: state.notes.map((n) => (n.id === updated.id ? updated : n)),
      lastEditedAt: updated.updatedAt,
    }));
    scheduleAutosave(updated);
  },

  handleDeleteActiveNote: async () => {
    const { activeNoteId, notes, closeTab } = get();
    const activeNote = notes.find((n) => n.id === activeNoteId && n.deletedAt === null);
    if (!activeNote) return;
    const now = Date.now();
    const deleted: Note = { ...activeNote, deletedAt: now, updatedAt: now };
    await workspaceStore.saveNote(deleted);
    workspaceSearchIndex.removeNote(deleted.id);
    set((state) => ({
      notes: state.notes.map((n) => (n.id === deleted.id ? deleted : n)),
    }));
    closeTab(deleted.id);
  },

  handleDuplicateActiveNote: async () => {
    const { activeNoteId, notes, createNote } = get();
    const activeNote = notes.find((n) => n.id === activeNoteId && n.deletedAt === null);
    if (!activeNote) return;
    await createNote(activeNote.sectionId, activeNote.subsectionId, {
      title: `${activeNote.title} (Copy)`,
      contentJson: activeNote.contentJson,
      tags: [...activeNote.tags],
    });
  },

  handleMoveActiveNote: async (targetSectionId, targetSubsectionId) => {
    const { activeNoteId, notes, persistNoteNow } = get();
    const activeNote = notes.find((n) => n.id === activeNoteId && n.deletedAt === null);
    if (!activeNote) return;
    const updated: Note = {
      ...activeNote,
      sectionId: targetSectionId,
      subsectionId: targetSubsectionId,
      updatedAt: Date.now(),
    };
    await persistNoteNow(updated, false);
    set({ showMoveMenu: false });
  },

  handleMoveNotesBulk: async (noteIds, targetSectionId, targetSubsectionId) => {
    const uniqueIds = Array.from(new Set(noteIds));
    if (uniqueIds.length === 0) return;
    const hydrated = await get().hydrateNotesByIds(uniqueIds);
    const activeTargets = hydrated.filter((n) => n.deletedAt === null);
    if (activeTargets.length === 0) return;

    const now = Date.now();
    const movedNotes: Note[] = activeTargets.map((n) => ({
      ...n,
      sectionId: targetSectionId,
      subsectionId: targetSubsectionId,
      updatedAt: now,
      syncVersion: n.syncVersion + 1,
    }));

    await workspaceStore.saveNotesBulk(movedNotes);
    const movedById = new Map(movedNotes.map((n) => [n.id, n]));
    const { sections, subsections } = get();
    const secName = sections.find((s) => s.id === targetSectionId)?.name ?? '';
    const subName = targetSubsectionId
      ? (subsections.find((s) => s.id === targetSubsectionId)?.name ?? null)
      : null;

    for (const moved of movedNotes) {
      workspaceSearchIndex.upsertNote(moved, secName, subName);
    }

    set((state) => ({
      notes: state.notes.map((n) => movedById.get(n.id) ?? n),
    }));
    broadcaster?.postWorkspaceMutated();
  },

  handleTogglePinActiveNote: async () => {
    const { activeNoteId, notes, persistNoteNow } = get();
    const activeNote = notes.find((n) => n.id === activeNoteId && n.deletedAt === null);
    if (!activeNote) return;
    await persistNoteNow(
      { ...activeNote, isPinned: !activeNote.isPinned, updatedAt: Date.now() },
      false,
    );
  },

  handleToggleFavoriteActiveNote: async () => {
    const { activeNoteId, notes, persistNoteNow } = get();
    const activeNote = notes.find((n) => n.id === activeNoteId && n.deletedAt === null);
    if (!activeNote) return;
    await persistNoteNow(
      { ...activeNote, isFavorite: !activeNote.isFavorite, updatedAt: Date.now() },
      false,
    );
  },

  handleAddTagToActiveNote: (rawTag) => {
    const { activeNoteId, notes, scheduleAutosave } = get();
    const activeNote = notes.find((n) => n.id === activeNoteId && n.deletedAt === null);
    if (!activeNote) return;
    const clean = rawTag.trim().toLowerCase().replace(/^#/, '');
    if (!clean || activeNote.tags.includes(clean)) {
      set({ tagInput: '' });
      return;
    }
    const updated: Note = {
      ...activeNote,
      tags: [...activeNote.tags, clean],
      updatedAt: Date.now(),
    };
    set((state) => ({
      notes: state.notes.map((n) => (n.id === updated.id ? updated : n)),
      tagInput: '',
    }));
    scheduleAutosave(updated);
  },

  handleRemoveTagFromActiveNote: (tag) => {
    const { activeNoteId, notes, scheduleAutosave } = get();
    const activeNote = notes.find((n) => n.id === activeNoteId && n.deletedAt === null);
    if (!activeNote) return;
    const updated: Note = {
      ...activeNote,
      tags: activeNote.tags.filter((x) => x !== tag),
      updatedAt: Date.now(),
    };
    set((state) => ({
      notes: state.notes.map((n) => (n.id === updated.id ? updated : n)),
    }));
    scheduleAutosave(updated);
  },

  handleReloadConflictNote: async (noteId) => {
    const latest = await workspaceStore.getNoteById(noteId);
    if (latest) {
      set((state) => ({
        notes: state.notes.map((n) => (n.id === latest.id ? latest : n)),
        externalSyncTick: {
          ...state.externalSyncTick,
          [latest.id]: (state.externalSyncTick[latest.id] ?? 0) + 1,
        },
      }));
    }
    set({ concurrentConflictNoteId: null });
  },

  handleOverwriteConflictNote: async () => {
    const { activeNoteId, notes, persistNoteNow } = get();
    const activeNote = notes.find((n) => n.id === activeNoteId && n.deletedAt === null);
    if (!activeNote) return;
    const latest = await workspaceStore.getNoteById(activeNote.id);
    const baseVer = latest?.syncVersion ?? activeNote.syncVersion;
    set({ concurrentConflictNoteId: null });
    await persistNoteNow({ ...activeNote, syncVersion: baseVer }, true);
  },

  handleExportSingleMarkdown: async (note) => {
    const hydrated = note.contentJson
      ? note
      : ((await workspaceStore.getNoteById(note.id)) ?? note);
    const atts = await workspaceStore.getAttachmentsForNote(hydrated.id);
    const md = tiptapJsonToMarkdown(hydrated.contentJson, { attachments: atts });
    triggerFileDownload(
      md,
      `${sanitizeFilename(hydrated.title)}.md`,
      'text/markdown;charset=utf-8',
    );
  },

  handleExportQuickZip: async (noteIds, filenamePrefix) => {
    if (noteIds.length === 0) {
      window.alert('No notes in this folder to export.');
      return;
    }
    const full = await workspaceStore.exportAllDecryptedPayload();
    const filtered = filterPayloadBySelection(full, new Set(noteIds));
    const blob = await buildMarkdownZipBlob(filtered);
    triggerFileDownload(blob, `${sanitizeFilename(filenamePrefix)}.zip`, 'application/zip');
  },

  handleLinkMentionInNote: async (sourceNote, targetNote) => {
    try {
      const hydratedSource = sourceNote.contentJson
        ? sourceNote
        : ((await workspaceStore.getNoteById(sourceNote.id)) ?? sourceNote);
      const doc = JSON.parse(hydratedSource.contentJson) as {
        type: string;
        content?: unknown[];
      };
      const targetLower = targetNote.title.toLowerCase();
      let replaced = false;

      const transform = (nodes: unknown[]): unknown[] =>
        nodes.flatMap((raw) => {
          if (!raw || typeof raw !== 'object') return [raw];
          const node = raw as {
            type?: string;
            text?: string;
            marks?: unknown[];
            content?: unknown[];
          };
          if (node.type === 'text' && typeof node.text === 'string' && !replaced) {
            const idx = node.text.toLowerCase().indexOf(targetLower);
            if (idx !== -1) {
              replaced = true;
              const before = node.text.slice(0, idx);
              const after = node.text.slice(idx + targetNote.title.length);
              const out: unknown[] = [];
              if (before) out.push({ ...node, text: before });
              out.push({
                type: 'wikiLink',
                attrs: { noteId: targetNote.id, label: targetNote.title },
              });
              if (after) out.push({ ...node, text: after });
              return out;
            }
          }
          if (Array.isArray(node.content)) {
            return [{ ...node, content: transform(node.content) }];
          }
          return [node];
        });

      doc.content = transform(doc.content ?? []);
      if (!replaced) return;
      const contentJson = JSON.stringify(doc);
      const updated: Note = {
        ...sourceNote,
        contentJson,
        contentText: extractPlainTextFromTiptapJson(contentJson),
        linkedNoteIds: extractLinkedNoteIdsFromTiptapJson(contentJson),
        updatedAt: Date.now(),
      };
      await get().persistNoteNow(updated, true);
      set((state) => ({
        externalSyncTick: {
          ...state.externalSyncTick,
          [updated.id]: (state.externalSyncTick[updated.id] ?? 0) + 1,
        },
      }));
    } catch {
      // Ignore malformed JSON
    }
  },

  handleCreateSection: async () => {
    const name = window.prompt('New section name:');
    if (!name?.trim()) return;
    const now = Date.now();
    const maxOrder = get().sections.reduce((m, s) => Math.max(m, s.order), -1);
    const sec: Section = {
      id: generateId(),
      name: name.trim(),
      icon: 'book',
      order: maxOrder + 1,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    };
    await workspaceStore.saveSection(sec);
    set((state) => ({ sections: [...state.sections, sec] }));
  },

  handleRenameSection: async (sec, providedName) => {
    const name =
      providedName !== undefined
        ? providedName
        : window.prompt('Rename section:', sec.name);
    if (!name?.trim() || name.trim() === sec.name) return;
    const updated = { ...sec, name: name.trim(), updatedAt: Date.now() };
    await workspaceStore.saveSection(updated);
    const nextSecs = get().sections.map((s) => (s.id === updated.id ? updated : s));
    set({ sections: nextSecs });
    await workspaceSearchIndex.buildIndexChunked(
      get().notes,
      nextSecs,
      get().subsections,
    );
  },

  handleCustomizeSection: async (sec, icon, color) => {
    const updated = { ...sec, icon, color, updatedAt: Date.now() };
    await workspaceStore.saveSection(updated);
    set((state) => ({
      sections: state.sections.map((s) => (s.id === updated.id ? updated : s)),
    }));
  },

  handleReorderSection: async (sectionId, dir) => {
    const ordered = get()
      .sections.filter((s) => s.deletedAt === null)
      .sort((a, b) => a.order - b.order);
    const idx = ordered.findIndex((s) => s.id === sectionId);
    const targetIdx = dir === 'up' ? idx - 1 : idx + 1;
    if (idx < 0 || targetIdx < 0 || targetIdx >= ordered.length) return;
    const copy = [...ordered];
    const [moved] = copy.splice(idx, 1);
    copy.splice(targetIdx, 0, moved);
    const reindexed = copy.map((s, i) => ({ ...s, order: i }));
    await workspaceStore.saveSectionsBulk(reindexed);
    const map = new Map(reindexed.map((s) => [s.id, s]));
    set((state) => ({
      sections: state.sections.map((s) => map.get(s.id) ?? s),
    }));
  },

  handleDeleteSection: async (sec) => {
    if (
      !window.confirm(
        `Move section "${sec.name}" and all its subsections & notes to the Recycle Bin?`,
      )
    ) {
      return;
    }
    const now = Date.now();
    const { subsections, notes, activeNoteId } = get();
    const updatedSec = { ...sec, deletedAt: now, updatedAt: now };
    const affectedSubs = subsections
      .filter((sub) => sub.sectionId === sec.id && sub.deletedAt === null)
      .map((sub) => ({ ...sub, deletedAt: now, updatedAt: now }));
    const affectedNotes = notes
      .filter((n) => n.sectionId === sec.id && n.deletedAt === null)
      .map((n) => ({ ...n, deletedAt: now, updatedAt: now }));

    await workspaceStore.saveSection(updatedSec);
    if (affectedSubs.length) await workspaceStore.saveSubsectionsBulk(affectedSubs);
    if (affectedNotes.length) await workspaceStore.saveNotesBulk(affectedNotes);
    for (const n of affectedNotes) {
      workspaceSearchIndex.removeNote(n.id);
    }
    await get().loadWorkspaceData(false);
    const activeNote = notes.find((n) => n.id === activeNoteId);
    if (activeNote && activeNote.sectionId === sec.id) {
      set({ activeNoteId: null });
    }
  },

  handleCreateSubsection: async (sectionId) => {
    const name = window.prompt('New subsection name:');
    if (!name?.trim()) return;
    const now = Date.now();
    const maxOrder = get().subsections.reduce((m, s) => Math.max(m, s.order), -1);
    const sub: Subsection = {
      id: generateId(),
      sectionId,
      name: name.trim(),
      order: maxOrder + 1,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    };
    await workspaceStore.saveSubsection(sub);
    set((state) => ({ subsections: [...state.subsections, sub] }));
  },

  handleRenameSubsection: async (sub, providedName) => {
    const name =
      providedName !== undefined
        ? providedName
        : window.prompt('Rename subsection:', sub.name);
    if (!name?.trim() || name.trim() === sub.name) return;
    const updated = { ...sub, name: name.trim(), updatedAt: Date.now() };
    await workspaceStore.saveSubsection(updated);
    const nextSubs = get().subsections.map((s) => (s.id === updated.id ? updated : s));
    set({ subsections: nextSubs });
    await workspaceSearchIndex.buildIndexChunked(
      get().notes,
      get().sections,
      nextSubs,
    );
  },

  handleMoveSubsection: async (sub, targetSectionId) => {
    const now = Date.now();
    const updatedSub = { ...sub, sectionId: targetSectionId, updatedAt: now };
    const affectedNotes = get()
      .notes.filter((n) => n.subsectionId === sub.id)
      .map((n) => ({ ...n, sectionId: targetSectionId, updatedAt: now }));
    await workspaceStore.saveSubsection(updatedSub);
    if (affectedNotes.length) await workspaceStore.saveNotesBulk(affectedNotes);
    await get().loadWorkspaceData(false);
  },

  handleReorderSubsection: async (subId, dir) => {
    const subsections = get().subsections;
    const target = subsections.find((s) => s.id === subId);
    if (!target) return;
    const siblings = subsections
      .filter((s) => s.deletedAt === null && s.sectionId === target.sectionId)
      .sort((a, b) => a.order - b.order);
    const idx = siblings.findIndex((s) => s.id === subId);
    const nextIdx = dir === 'up' ? idx - 1 : idx + 1;
    if (idx < 0 || nextIdx < 0 || nextIdx >= siblings.length) return;
    const copy = [...siblings];
    const [moved] = copy.splice(idx, 1);
    copy.splice(nextIdx, 0, moved);
    const reindexed = copy.map((s, i) => ({ ...s, order: i }));
    await workspaceStore.saveSubsectionsBulk(reindexed);
    const map = new Map(reindexed.map((s) => [s.id, s]));
    set((state) => ({
      subsections: state.subsections.map((s) => map.get(s.id) ?? s),
    }));
  },

  handleDeleteSubsection: async (sub) => {
    if (
      !window.confirm(
        `Move subsection "${sub.name}" and its notes to the Recycle Bin?`,
      )
    ) {
      return;
    }
    const now = Date.now();
    const updatedSub = { ...sub, deletedAt: now, updatedAt: now };
    const affectedNotes = get()
      .notes.filter((n) => n.subsectionId === sub.id && n.deletedAt === null)
      .map((n) => ({ ...n, deletedAt: now, updatedAt: now }));
    await workspaceStore.saveSubsection(updatedSub);
    if (affectedNotes.length) await workspaceStore.saveNotesBulk(affectedNotes);
    for (const n of affectedNotes) workspaceSearchIndex.removeNote(n.id);
    await get().loadWorkspaceData(false);
  },

  saveAttachment: async (att) => {
    await workspaceStore.saveAttachment(att);
    set((state) => ({ activeNoteAttachments: [...state.activeNoteAttachments, att] }));
  },

  deleteAttachment: async (attId) => {
    await workspaceStore.deleteAttachmentPermanently(attId);
    set((state) => ({
      activeNoteAttachments: state.activeNoteAttachments.filter((a) => a.id !== attId),
    }));
  },

  restoreRevision: async (rev) => {
    const { activeNoteId, notes, persistNoteNow } = get();
    const activeNote = notes.find((n) => n.id === activeNoteId && n.deletedAt === null);
    if (!activeNote) return;
    await workspaceStore.addRevision({
      id: generateId(),
      noteId: activeNote.id,
      title: activeNote.title,
      contentJson: activeNote.contentJson,
      contentText: activeNote.contentText,
      createdAt: Date.now(),
      contentHash: activeNote.contentHash,
      reason: 'pre-overwrite',
    });
    const restored: Note = {
      ...activeNote,
      title: rev.title,
      contentJson: rev.contentJson,
      contentText: rev.contentText,
      updatedAt: Date.now(),
      linkedNoteIds: extractLinkedNoteIdsFromTiptapJson(rev.contentJson),
    };
    await persistNoteNow(restored, false);
    set((state) => ({
      externalSyncTick: {
        ...state.externalSyncTick,
        [restored.id]: (state.externalSyncTick[restored.id] ?? 0) + 1,
      },
    }));
  },

  saveSearch: async (params) => {
    const item: SavedSearch = {
      id: generateId(),
      ...params,
      createdAt: Date.now(),
    };
    await workspaceStore.saveSavedSearch(item);
    set((state) => ({ savedSearches: [...state.savedSearches, item] }));
  },

  deleteSavedSearch: async (id) => {
    await workspaceStore.deleteSavedSearch(id);
    set((state) => ({
      savedSearches: state.savedSearches.filter((s) => s.id !== id),
    }));
  },

  createNoteFromTemplate: async (tpl, sectionId, subsectionId, title) => {
    await get().createNote(sectionId, subsectionId, {
      title,
      contentJson: tpl.contentJson,
      tags: [...tpl.tags],
    });
  },

  saveCustomTemplate: async (name, description, category) => {
    const { activeNoteId, notes } = get();
    const activeNote = notes.find((n) => n.id === activeNoteId && n.deletedAt === null);
    if (!activeNote) return;
    const tpl: NoteTemplate = {
      id: generateId(),
      name,
      description,
      category,
      contentJson: activeNote.contentJson,
      tags: [...activeNote.tags],
      isBuiltIn: false,
      createdAt: Date.now(),
    };
    await workspaceStore.saveTemplate(tpl);
    set((state) => ({ templates: [...state.templates, tpl] }));
  },

  deleteCustomTemplate: async (id) => {
    await workspaceStore.deleteTemplate(id);
    set((state) => ({ templates: state.templates.filter((t) => t.id !== id) }));
  },

  restoreDeletedNote: async (noteId) => {
    const target = get().notes.find((n) => n.id === noteId);
    if (!target) return;
    await workspaceStore.saveNote({
      ...target,
      deletedAt: null,
      updatedAt: Date.now(),
    });
    await get().loadWorkspaceData(false);
  },

  restoreDeletedSection: async (secId) => {
    const target = get().sections.find((s) => s.id === secId);
    if (!target) return;
    await workspaceStore.saveSection({
      ...target,
      deletedAt: null,
      updatedAt: Date.now(),
    });
    await get().loadWorkspaceData(false);
  },

  restoreDeletedSubsection: async (subId) => {
    const target = get().subsections.find((s) => s.id === subId);
    if (!target) return;
    await workspaceStore.saveSubsection({
      ...target,
      deletedAt: null,
      updatedAt: Date.now(),
    });
    await get().loadWorkspaceData(false);
  },

  permanentlyDeleteNote: async (noteId) => {
    await workspaceStore.permanentlyDeleteNote(noteId);
    await get().loadWorkspaceData(false);
  },

  emptyRecycleBin: async () => {
    await workspaceStore.emptyRecycleBin();
    await get().loadWorkspaceData(false);
  },

  setSidebarOpen: (open) =>
    set((state) => ({
      sidebarOpen: typeof open === 'function' ? open(state.sidebarOpen) : open,
    })),
  setMobileDrawerOpen: (open) => set({ mobileDrawerOpen: open }),
  setRightPanelOpen: (open) =>
    set((state) => ({
      rightPanelOpen: typeof open === 'function' ? open(state.rightPanelOpen) : open,
    })),
  setHeadings: (headings) => set({ headings }),
  setTagInput: (tagInput) => set({ tagInput }),
  setShowMoveMenu: (open) =>
    set((state) => ({
      showMoveMenu: typeof open === 'function' ? open(state.showMoveMenu) : open,
    })),
  setNoteToolsOpen: (open) =>
    set((state) => ({
      noteToolsOpen: typeof open === 'function' ? open(state.noteToolsOpen) : open,
    })),
  setReaderMode: (open) =>
    set((state) => ({
      readerMode: typeof open === 'function' ? open(state.readerMode) : open,
    })),
  setReaderFont: (readerFont) => set({ readerFont }),
  setReaderSize: (readerSize) => set({ readerSize }),
  setBackupBannerDismissed: (backupBannerDismissed) => set({ backupBannerDismissed }),
  setQuotaWarning: (quotaWarning) => set({ quotaWarning }),
  setConcurrentConflictNoteId: (concurrentConflictNoteId) =>
    set({ concurrentConflictNoteId }),
  setRecoveredDraftBanner: (recoveredDraftBanner) => set({ recoveredDraftBanner }),
  openSearchModal: (preset = {}) => set({ searchPreset: preset, searchOpen: true }),
  setSearchOpen: (open) =>
    set((state) => ({
      searchOpen: typeof open === 'function' ? open(state.searchOpen) : open,
    })),
  openSettingsModal: (tab = 'general', dataView, preselectIds = null) =>
    set((state) => ({
      settingsInitialTab: tab,
      settingsDataView: dataView ?? state.settingsDataView,
      exportPreselectIds: preselectIds,
      settingsOpen: true,
    })),
  setSettingsOpen: (settingsOpen) => set({ settingsOpen }),
  setTemplatesOpen: (templatesOpen) => set({ templatesOpen }),
  setRecycleBinOpen: (recycleBinOpen) => set({ recycleBinOpen }),
}));
