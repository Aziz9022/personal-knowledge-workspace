import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Copy,
  Download,
  FileText,
  FolderInput,
  Menu,
  PanelLeft,
  PanelRight,
  Pin,
  Plus,
  Printer,
  RefreshCw,
  Star,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import { useRegisterSW } from 'virtual:pwa-register/react';
import type {
  Attachment,
  Note,
  NoteRevision,
  NoteTemplate,
  SaveStatus,
  SavedSearch,
  Section,
  Subsection,
  WorkspaceSettings,
} from '@/types/workspace';
import { getDefaultSettings, workspaceStore } from '@/lib/db';
import { getBuiltInTemplates } from '@/lib/templates';
import { WorkspaceSearchIndex } from '@/lib/search';
import { TabSyncBroadcaster } from '@/lib/broadcast';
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
import { LockScreen } from '@/components/LockScreen';
import { Sidebar } from '@/components/Sidebar';
import { NoteEditor, type OutlineHeading } from '@/editor/NoteEditor';
import { RightPanel } from '@/components/RightPanel';
import { GlobalSearchModal } from '@/components/GlobalSearchModal';
import { SettingsModal, type SettingsTab } from '@/components/SettingsModal';
import { TemplatesModal } from '@/components/TemplatesModal';
import { RecycleBinModal } from '@/components/RecycleBinModal';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export function App() {
  const [booting, setBooting] = useState(true);
  const [isInitialized, setIsInitialized] = useState(false);
  const [isUnlocked, setIsUnlocked] = useState(false);

  // Decrypted session state (strictly cleared on lock)
  const [settings, setSettings] = useState<WorkspaceSettings>(() => getDefaultSettings());
  const [sections, setSections] = useState<Section[]>([]);
  const [subsections, setSubsections] = useState<Subsection[]>([]);
  const [notes, setNotes] = useState<Note[]>([]);
  const [savedSearches, setSavedSearches] = useState<SavedSearch[]>([]);
  const [templates, setTemplates] = useState<NoteTemplate[]>([]);
  const [activeNoteAttachments, setActiveNoteAttachments] = useState<Attachment[]>([]);
  const [activeNoteRevisions, setActiveNoteRevisions] = useState<NoteRevision[]>([]);

  // Navigation & Editor UI state
  const [openTabIds, setOpenTabIds] = useState<string[]>([]);
  const [activeNoteId, setActiveNoteId] = useState<string | null>(null);
  const [recentNoteIds, setRecentNoteIds] = useState<string[]>([]);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [rightPanelOpen, setRightPanelOpen] = useState(false);
  const [headings, setHeadings] = useState<OutlineHeading[]>([]);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('idle');
  const [tagInput, setTagInput] = useState('');
  const [showMoveMenu, setShowMoveMenu] = useState(false);

  // Banners & Alerts
  const [lastBackupAt, setLastBackupAt] = useState<number | null>(null);
  const [backupBannerDismissed, setBackupBannerDismissed] = useState(false);
  const [quotaWarning, setQuotaWarning] = useState<string | null>(null);
  const [concurrentConflictNoteId, setConcurrentConflictNoteId] = useState<string | null>(
    null,
  );
  const [recoveredDraftBanner, setRecoveredDraftBanner] = useState<string | null>(null);

  // Modals
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchPreset, setSearchPreset] = useState<{
    query?: string;
    sectionId?: string | null;
    subsectionId?: string | null;
    tag?: string | null;
  }>({});
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsInitialTab, setSettingsInitialTab] = useState<SettingsTab>('general');
  const [settingsDataView, setSettingsDataView] = useState<'export' | 'import' | 'drive'>(
    'export',
  );
  const [exportPreselectIds, setExportPreselectIds] = useState<string[] | null>(null);
  const [templatesOpen, setTemplatesOpen] = useState(false);
  const [recycleBinOpen, setRecycleBinOpen] = useState(false);

  // Refs
  const searchIndexRef = useRef<WorkspaceSearchIndex>(new WorkspaceSearchIndex());
  const broadcasterRef = useRef<TabSyncBroadcaster | null>(null);
  const saveTimerRef = useRef<number | null>(null);
  const pendingNoteRef = useRef<Note | null>(null);
  const resizingRef = useRef(false);

  // PWA Service Worker update prompt & Install prompt
  const [deferredInstallPrompt, setDeferredInstallPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [isPwaInstalled, setIsPwaInstalled] = useState<boolean>(() =>
    typeof window !== 'undefined'
      ? window.matchMedia('(display-mode: standalone)').matches
      : false,
  );

  useEffect(() => {
    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredInstallPrompt(e as BeforeInstallPromptEvent);
    };
    const handleInstalled = () => {
      setIsPwaInstalled(true);
      setDeferredInstallPrompt(null);
    };
    window.addEventListener('beforeinstallprompt', handleBeforeInstall);
    window.addEventListener('appinstalled', handleInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
      window.removeEventListener('appinstalled', handleInstalled);
    };
  }, []);

  const handleInstallPwa = useCallback(async (): Promise<boolean> => {
    if (!deferredInstallPrompt) return false;
    await deferredInstallPrompt.prompt();
    const { outcome } = await deferredInstallPrompt.userChoice;
    if (outcome === 'accepted') {
      setDeferredInstallPrompt(null);
      return true;
    }
    return false;
  }, [deferredInstallPrompt]);

  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW() {
      // SW registered
    },
  });

  // Boot check
  useEffect(() => {
    void workspaceStore.isWorkspaceInitialized().then((init) => {
      setIsInitialized(init);
      setBooting(false);
    });
  }, []);

  // Theme application
  useEffect(() => {
    const root = document.documentElement;
    const apply = (dark: boolean) => {
      root.classList.toggle('dark', dark);
    };

    if (settings.theme === 'dark') {
      apply(true);
    } else if (settings.theme === 'light') {
      apply(false);
    } else {
      const mql = window.matchMedia('(prefers-color-scheme: dark)');
      apply(mql.matches);
      const handler = (e: MediaQueryListEvent) => apply(e.matches);
      mql.addEventListener('change', handler);
      return () => mql.removeEventListener('change', handler);
    }
  }, [settings.theme]);

  const lockWorkspace = useCallback(() => {
    if (saveTimerRef.current) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    pendingNoteRef.current = null;
    workspaceStore.lock();
    searchIndexRef.current.clear();
    broadcasterRef.current?.postWorkspaceLocked();

    // Purge all decrypted state from memory
    setIsUnlocked(false);
    setSections([]);
    setSubsections([]);
    setNotes([]);
    setSavedSearches([]);
    setTemplates([]);
    setActiveNoteAttachments([]);
    setActiveNoteRevisions([]);
    setOpenTabIds([]);
    setActiveNoteId(null);
    setRecentNoteIds([]);
    setHeadings([]);
    setConcurrentConflictNoteId(null);
    setRecoveredDraftBanner(null);
    setSearchOpen(false);
    setSettingsOpen(false);
    setTemplatesOpen(false);
    setRecycleBinOpen(false);
  }, []);

  const loadWorkspaceData = useCallback(async (selectPreferred = false) => {
    const [loadedSettings, meta, secs, subs, allNotes, searches, tpls] =
      await Promise.all([
        workspaceStore.getSettings(),
        workspaceStore.getMeta(),
        workspaceStore.getAllSections(),
        workspaceStore.getAllSubsections(),
        workspaceStore.getAllNotes(),
        workspaceStore.getAllSavedSearches(),
        workspaceStore.getAllTemplates(),
      ]);

    // Auto-purge Recycle Bin items past retention period
    await workspaceStore.purgeExpiredDeletedItems(
      loadedSettings.recycleBinRetentionDays,
    );

    // Merge latest built-in templates with user's custom templates
    const customTemplates = tpls.filter((t) => !t.isBuiltIn);
    const mergedTemplates = [...getBuiltInTemplates(), ...customTemplates];

    setSettings(loadedSettings);
    setLastBackupAt(meta?.lastBackupAt ?? null);
    setSections(secs);
    setSubsections(subs);
    setNotes(allNotes);
    setSavedSearches(searches);
    setTemplates(mergedTemplates);

    await searchIndexRef.current.buildIndexChunked(allNotes, secs, subs);

    if (selectPreferred) {
      setRightPanelOpen(loadedSettings.outlineDefaultOpen);
      const activeList = allNotes
        .filter((n) => n.deletedAt === null)
        .sort((a, b) => b.updatedAt - a.updatedAt);

      if (activeList.length > 0) {
        const chosen = activeList[0];
        setActiveNoteId(chosen.id);
        setOpenTabIds([chosen.id]);
        setRecentNoteIds([chosen.id]);
      }
    }
  }, []);

  const handleUnlocked = useCallback(async () => {
    setIsInitialized(true);
    setIsUnlocked(true);
    await loadWorkspaceData(true);
  }, [loadWorkspaceData]);

  // Multi-tab BroadcastChannel listener
  useEffect(() => {
    if (!isUnlocked) return;
    const bc = new TabSyncBroadcaster((msg) => {
      if (msg.type === 'NOTE_SAVED') {
        if (msg.noteId === activeNoteId) {
          setConcurrentConflictNoteId(msg.noteId);
        } else {
          void loadWorkspaceData(false);
        }
      } else if (msg.type === 'WORKSPACE_MUTATED') {
        void loadWorkspaceData(false);
      } else if (msg.type === 'WORKSPACE_LOCKED') {
        // Keep data isolated per tab or notify; reloading state keeps consistency
      }
    });
    broadcasterRef.current = bc;
    return () => {
      bc.close();
      broadcasterRef.current = null;
    };
  }, [isUnlocked, activeNoteId, loadWorkspaceData]);

  // Inactivity auto-lock timer
  useEffect(() => {
    if (!isUnlocked || settings.autoLockMinutes <= 0) return;
    let timer = window.setTimeout(
      lockWorkspace,
      settings.autoLockMinutes * 60 * 1000,
    );
    const resetTimer = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(
        lockWorkspace,
        settings.autoLockMinutes * 60 * 1000,
      );
    };
    const events = ['mousemove', 'keydown', 'pointerdown', 'scroll'];
    for (const ev of events) {
      window.addEventListener(ev, resetTimer, { passive: true });
    }
    return () => {
      window.clearTimeout(timer);
      for (const ev of events) {
        window.removeEventListener(ev, resetTimer);
      }
    };
  }, [isUnlocked, settings.autoLockMinutes, lockWorkspace]);

  const activeNote = useMemo(
    () => notes.find((n) => n.id === activeNoteId && n.deletedAt === null) ?? null,
    [notes, activeNoteId],
  );

  // Load attachments, revisions & check interrupted draft buffer when active note changes
  useEffect(() => {
    if (!isUnlocked || !activeNoteId) {
      setActiveNoteAttachments([]);
      setActiveNoteRevisions([]);
      return;
    }

    let cancelled = false;
    void (async () => {
      const [atts, revs, draft] = await Promise.all([
        workspaceStore.getAttachmentsForNote(activeNoteId),
        workspaceStore.getRevisionsForNote(activeNoteId),
        workspaceStore.getDraftBuffer(activeNoteId),
      ]);
      if (cancelled) return;
      setActiveNoteAttachments(atts);
      setActiveNoteRevisions(revs);

      const currentNote = notes.find((n) => n.id === activeNoteId);
      if (draft && currentNote && draft.updatedAt > currentNote.updatedAt) {
        setRecoveredDraftBanner(
          `Recovered unsaved edits from interrupted session (${new Date(draft.updatedAt).toLocaleTimeString()}).`,
        );
        const recovered: Note = {
          ...currentNote,
          title: draft.title,
          contentJson: draft.contentJson,
          contentText: draft.contentText,
          tags: draft.tags,
          updatedAt: draft.updatedAt,
          linkedNoteIds: extractLinkedNoteIdsFromTiptapJson(draft.contentJson),
        };
        setNotes((prev) => prev.map((n) => (n.id === recovered.id ? recovered : n)));
        await persistNoteNow(recovered, true);
      } else {
        setRecoveredDraftBanner(null);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [isUnlocked, activeNoteId]);

  const sectionById = useMemo(
    () => new Map(sections.map((s) => [s.id, s])),
    [sections],
  );
  const subsectionById = useMemo(
    () => new Map(subsections.map((s) => [s.id, s])),
    [subsections],
  );

  const persistNoteNow = useCallback(
    async (noteToSave: Note, recordRevision = true) => {
      setSaveStatus('saving');
      try {
        const saved = await workspaceStore.saveNote(noteToSave, {
          recordRevision,
          revisionReason: 'autosave',
          expectedSyncVersion: noteToSave.syncVersion,
        });
        await workspaceStore.clearDraftBuffer(saved.id);
        setNotes((prev) => prev.map((n) => (n.id === saved.id ? saved : n)));
        const secName = sectionById.get(saved.sectionId)?.name ?? '';
        const subName = saved.subsectionId
          ? subsectionById.get(saved.subsectionId)?.name ?? null
          : null;
        searchIndexRef.current.upsertNote(saved, secName, subName);
        broadcasterRef.current?.postNoteSaved(
          saved.id,
          saved.syncVersion,
          saved.updatedAt,
        );
        setSaveStatus('saved');
        if (saved.id === activeNoteId) {
          setActiveNoteRevisions(await workspaceStore.getRevisionsForNote(saved.id));
        }
      } catch (err) {
        if (err instanceof Error && err.message.startsWith('CONFLICT:')) {
          setConcurrentConflictNoteId(noteToSave.id);
        }
        setSaveStatus('failed');
      }
    },
    [sectionById, subsectionById, activeNoteId],
  );

  const scheduleAutosave = useCallback(
    (updatedNote: Note) => {
      pendingNoteRef.current = updatedNote;
      setSaveStatus('saving');
      // Immediately persist encrypted local draft buffer for crash/refresh recovery
      void workspaceStore.saveDraftBuffer({
        noteId: updatedNote.id,
        title: updatedNote.title,
        contentJson: updatedNote.contentJson,
        contentText: updatedNote.contentText,
        tags: updatedNote.tags,
        baseSyncVersion: updatedNote.syncVersion,
        updatedAt: updatedNote.updatedAt,
      });

      if (saveTimerRef.current) {
        window.clearTimeout(saveTimerRef.current);
      }
      saveTimerRef.current = window.setTimeout(() => {
        const target = pendingNoteRef.current;
        pendingNoteRef.current = null;
        saveTimerRef.current = null;
        if (target) {
          void persistNoteNow(target, true);
        }
      }, settings.autoSaveMs);
    },
    [settings.autoSaveMs, persistNoteNow],
  );

  const selectNote = useCallback((noteId: string) => {
    setActiveNoteId(noteId);
    setConcurrentConflictNoteId(null);
    setOpenTabIds((prev) => (prev.includes(noteId) ? prev : [...prev, noteId]));
    setRecentNoteIds((prev) => [noteId, ...prev.filter((id) => id !== noteId)].slice(0, 12));
  }, []);

  const closeTab = useCallback(
    (noteId: string) => {
      setOpenTabIds((prev) => {
        const next = prev.filter((id) => id !== noteId);
        if (activeNoteId === noteId) {
          setActiveNoteId(next[next.length - 1] ?? null);
        }
        return next;
      });
    },
    [activeNoteId],
  );

  const createNote = useCallback(
    async (
      sectionId: string,
      subsectionId: string | null = null,
      options?: {
        title?: string;
        contentJson?: string;
        tags?: string[];
        isDailyNote?: boolean;
        dailyDate?: string;
      },
    ): Promise<Note> => {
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
      setNotes((prev) => [saved, ...prev]);
      const secName = sectionById.get(saved.sectionId)?.name ?? '';
      const subName = saved.subsectionId
        ? subsectionById.get(saved.subsectionId)?.name ?? null
        : null;
      searchIndexRef.current.upsertNote(saved, secName, subName);
      broadcasterRef.current?.postWorkspaceMutated();
      selectNote(saved.id);
      return saved;
    },
    [sectionById, subsectionById, selectNote],
  );

  const ensureFallbackSection = useCallback(async (): Promise<Section> => {
    const active = sections.filter((s) => s.deletedAt === null);
    if (active.length > 0) return active[0];
    const now = Date.now();
    const inbox: Section = {
      id: generateId(),
      name: 'Inbox',
      icon: '📥',
      order: 0,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    };
    await workspaceStore.saveSection(inbox);
    setSections((prev) => [...prev, inbox]);
    return inbox;
  }, [sections]);

  const handleQuickCapture = useCallback(async () => {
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
  }, [sections, settings.quickCaptureSectionId, ensureFallbackSection, createNote]);

  const handleOpenDailyNote = useCallback(async () => {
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
        { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: `Daily Study Log — ${today}` }] },
        {
          type: 'taskList',
          content: [
            { type: 'taskItem', attrs: { checked: false }, content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Focus goal for today' }] }] },
          ],
        },
        { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'Notes & Takeaways' }] },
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
  }, [notes, ensureFallbackSection, createNote, selectNote]);

  // Global keyboard shortcuts
  useEffect(() => {
    if (!isUnlocked) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey;
      if (!mod) return;

      const key = e.key.toLowerCase();
      if (key === 'k') {
        e.preventDefault();
        setSearchPreset({});
        setSearchOpen((v) => !v);
      } else if (key === 'l') {
        e.preventDefault();
        lockWorkspace();
      } else if (key === '/') {
        e.preventDefault();
        setSidebarOpen((v) => !v);
      } else if (key === 'n') {
        e.preventDefault();
        void handleQuickCapture();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isUnlocked, lockWorkspace, handleQuickCapture]);

  // Navigate to internal [[wikiLink]] note (or create if missing)
  const handleNavigateWikiLink = useCallback(
    async (noteId: string, fallbackTitle: string) => {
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
      const targetSecId = activeNote?.sectionId ?? (await ensureFallbackSection()).id;
      await createNote(targetSecId, activeNote?.subsectionId ?? null, {
        title: fallbackTitle || 'Untitled Note',
      });
    },
    [notes, activeNote, ensureFallbackSection, createNote, selectNote],
  );

  // Section & Subsection operations
  const handleCreateSection = async () => {
    const name = window.prompt('New section name:');
    if (!name?.trim()) return;
    const now = Date.now();
    const maxOrder = sections.reduce((m, s) => Math.max(m, s.order), -1);
    const sec: Section = {
      id: generateId(),
      name: name.trim(),
      icon: '📘',
      order: maxOrder + 1,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    };
    await workspaceStore.saveSection(sec);
    setSections((prev) => [...prev, sec]);
  };

  const handleRenameSection = async (sec: Section) => {
    const name = window.prompt('Rename section:', sec.name);
    if (!name?.trim() || name.trim() === sec.name) return;
    const updated = { ...sec, name: name.trim(), updatedAt: Date.now() };
    await workspaceStore.saveSection(updated);
    const nextSecs = sections.map((s) => (s.id === updated.id ? updated : s));
    setSections(nextSecs);
    await searchIndexRef.current.buildIndexChunked(notes, nextSecs, subsections);
  };

  const handleCustomizeSection = async (
    sec: Section,
    icon: string,
    color?: string,
  ) => {
    const updated = { ...sec, icon, color, updatedAt: Date.now() };
    await workspaceStore.saveSection(updated);
    setSections((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
  };

  const handleReorderSection = async (sectionId: string, dir: 'up' | 'down') => {
    const ordered = sections
      .filter((s) => s.deletedAt === null)
      .sort((a, b) => a.order - b.order);
    const idx = ordered.findIndex((s) => s.id === sectionId);
    const targetIdx = dir === 'up' ? idx - 1 : idx + 1;
    if (idx < 0 || targetIdx < 0 || targetIdx >= ordered.length) return;
    const copy = [...ordered];
    const [moved] = copy.splice(idx, 1);
    copy.splice(targetIdx, 0, moved);
    const reindexed = copy.map((s, i) => ({ ...s, order: i }));
    await workspaceStore.saveSectionsBulk(reindexed);
    setSections((prev) => {
      const map = new Map(reindexed.map((s) => [s.id, s]));
      return prev.map((s) => map.get(s.id) ?? s);
    });
  };

  const handleDeleteSection = async (sec: Section) => {
    if (
      !window.confirm(
        `Move section "${sec.name}" and all its subsections & notes to the Recycle Bin?`,
      )
    ) {
      return;
    }
    const now = Date.now();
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
      searchIndexRef.current.removeNote(n.id);
    }
    await loadWorkspaceData(false);
    if (activeNote && activeNote.sectionId === sec.id) {
      setActiveNoteId(null);
    }
  };

  const handleCreateSubsection = async (sectionId: string) => {
    const name = window.prompt('New subsection name:');
    if (!name?.trim()) return;
    const now = Date.now();
    const maxOrder = subsections.reduce((m, s) => Math.max(m, s.order), -1);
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
    setSubsections((prev) => [...prev, sub]);
  };

  const handleRenameSubsection = async (sub: Subsection) => {
    const name = window.prompt('Rename subsection:', sub.name);
    if (!name?.trim() || name.trim() === sub.name) return;
    const updated = { ...sub, name: name.trim(), updatedAt: Date.now() };
    await workspaceStore.saveSubsection(updated);
    const nextSubs = subsections.map((s) => (s.id === updated.id ? updated : s));
    setSubsections(nextSubs);
    await searchIndexRef.current.buildIndexChunked(notes, sections, nextSubs);
  };

  const handleMoveSubsection = async (sub: Subsection, targetSectionId: string) => {
    const now = Date.now();
    const updatedSub = { ...sub, sectionId: targetSectionId, updatedAt: now };
    const affectedNotes = notes
      .filter((n) => n.subsectionId === sub.id)
      .map((n) => ({ ...n, sectionId: targetSectionId, updatedAt: now }));
    await workspaceStore.saveSubsection(updatedSub);
    if (affectedNotes.length) await workspaceStore.saveNotesBulk(affectedNotes);
    await loadWorkspaceData(false);
  };

  const handleReorderSubsection = async (subId: string, dir: 'up' | 'down') => {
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
    setSubsections((prev) => {
      const map = new Map(reindexed.map((s) => [s.id, s]));
      return prev.map((s) => map.get(s.id) ?? s);
    });
  };

  const handleDeleteSubsection = async (sub: Subsection) => {
    if (
      !window.confirm(
        `Move subsection "${sub.name}" and its notes to the Recycle Bin?`,
      )
    ) {
      return;
    }
    const now = Date.now();
    const updatedSub = { ...sub, deletedAt: now, updatedAt: now };
    const affectedNotes = notes
      .filter((n) => n.subsectionId === sub.id && n.deletedAt === null)
      .map((n) => ({ ...n, deletedAt: now, updatedAt: now }));
    await workspaceStore.saveSubsection(updatedSub);
    if (affectedNotes.length) await workspaceStore.saveNotesBulk(affectedNotes);
    for (const n of affectedNotes) searchIndexRef.current.removeNote(n.id);
    await loadWorkspaceData(false);
  };

  // Active Note Editing & Actions
  const handleNoteTitleChange = (newTitle: string) => {
    if (!activeNote) return;
    const updated: Note = {
      ...activeNote,
      title: newTitle,
      updatedAt: Date.now(),
    };
    setNotes((prev) => prev.map((n) => (n.id === updated.id ? updated : n)));
    scheduleAutosave(updated);
  };

  const handleNoteContentChange = useCallback(
    (contentJson: string, contentText: string) => {
      setNotes((prev) => {
        const current = prev.find((n) => n.id === activeNoteId);
        if (!current) return prev;
        const updated: Note = {
          ...current,
          contentJson,
          contentText,
          updatedAt: Date.now(),
          linkedNoteIds: extractLinkedNoteIdsFromTiptapJson(contentJson),
        };
        scheduleAutosave(updated);
        return prev.map((n) => (n.id === updated.id ? updated : n));
      });
    },
    [activeNoteId, scheduleAutosave],
  );

  const handleDeleteActiveNote = async () => {
    if (!activeNote) return;
    const now = Date.now();
    const deleted: Note = { ...activeNote, deletedAt: now, updatedAt: now };
    await workspaceStore.saveNote(deleted);
    searchIndexRef.current.removeNote(deleted.id);
    setNotes((prev) => prev.map((n) => (n.id === deleted.id ? deleted : n)));
    closeTab(deleted.id);
  };

  const handleDuplicateActiveNote = async () => {
    if (!activeNote) return;
    await createNote(activeNote.sectionId, activeNote.subsectionId, {
      title: `${activeNote.title} (Copy)`,
      contentJson: activeNote.contentJson,
      tags: [...activeNote.tags],
    });
  };

  const handleMoveActiveNote = async (
    targetSectionId: string,
    targetSubsectionId: string | null,
  ) => {
    if (!activeNote) return;
    const updated: Note = {
      ...activeNote,
      sectionId: targetSectionId,
      subsectionId: targetSubsectionId,
      updatedAt: Date.now(),
    };
    await persistNoteNow(updated, false);
    setShowMoveMenu(false);
  };

  const handleExportSingleMarkdown = useCallback(
    async (note: Note) => {
      const atts = await workspaceStore.getAttachmentsForNote(note.id);
      const md = tiptapJsonToMarkdown(note.contentJson, { attachments: atts });
      triggerFileDownload(
        md,
        `${sanitizeFilename(note.title)}.md`,
        'text/markdown;charset=utf-8',
      );
    },
    [],
  );

  const handleExportQuickZip = async (noteIds: string[], filenamePrefix: string) => {
    if (noteIds.length === 0) {
      window.alert('No notes in this folder to export.');
      return;
    }
    const full = await workspaceStore.exportAllDecryptedPayload();
    const filtered = filterPayloadBySelection(full, new Set(noteIds));
    const blob = await buildMarkdownZipBlob(filtered);
    triggerFileDownload(blob, `${sanitizeFilename(filenamePrefix)}.zip`, 'application/zip');
  };

  const handleLinkMentionInNote = async (sourceNote: Note, targetNote: Note) => {
    try {
      const doc = JSON.parse(sourceNote.contentJson) as {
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
      await persistNoteNow(updated, true);
    } catch {
      // Ignore malformed JSON
    }
  };

  const allTags = useMemo(() => {
    const set = new Set<string>();
    for (const n of notes) {
      if (n.deletedAt !== null) continue;
      for (const t of n.tags) set.add(t);
    }
    return Array.from(set).sort();
  }, [notes]);

  const deletedCount = useMemo(
    () =>
      notes.filter((n) => n.deletedAt !== null).length +
      sections.filter((s) => s.deletedAt !== null).length +
      subsections.filter((s) => s.deletedAt !== null).length,
    [notes, sections, subsections],
  );

  const showBackupReminder = useMemo(() => {
    if (backupBannerDismissed || notes.filter((n) => n.deletedAt === null).length === 0) {
      return false;
    }
    if (!lastBackupAt) return true;
    const ageDays = (Date.now() - lastBackupAt) / (1000 * 60 * 60 * 24);
    return ageDays >= settings.backupReminderDays;
  }, [backupBannerDismissed, lastBackupAt, settings.backupReminderDays, notes]);

  // Sidebar drag resize (desktop)
  const startSidebarResize = (e: React.MouseEvent) => {
    e.preventDefault();
    resizingRef.current = true;
    const onMove = (ev: MouseEvent) => {
      if (!resizingRef.current) return;
      const width = Math.min(420, Math.max(220, ev.clientX));
      setSettings((prev) => ({ ...prev, sidebarWidth: width }));
    };
    const onUp = () => {
      resizingRef.current = false;
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
      setSettings((latest) => {
        void workspaceStore.saveSettings(latest);
        return latest;
      });
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  if (booting) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background text-sm text-muted-foreground">
        Loading Knowledge Workspace…
      </div>
    );
  }

  if (!isUnlocked) {
    return <LockScreen isInitialized={isInitialized} onUnlocked={handleUnlocked} />;
  }

  const activeSection = activeNote ? sectionById.get(activeNote.sectionId) : null;
  const activeSubsection = activeNote?.subsectionId
    ? subsectionById.get(activeNote.subsectionId)
    : null;

  const uiSizeClass =
    settings.uiFontSize === 'sm'
      ? 'text-xs'
      : settings.uiFontSize === 'lg'
        ? 'text-base'
        : 'text-sm';

  return (
    <div className={`flex h-screen w-screen overflow-hidden bg-background text-foreground ${uiSizeClass}`}>
      {/* Desktop Resizable Sidebar */}
      {sidebarOpen && !settings.distractionFree && (
        <div
          className="no-print hidden md:flex h-full shrink-0 relative border-r"
          style={{ width: settings.sidebarWidth }}
        >
          <div className="w-full h-full">
            <Sidebar
              sections={sections}
              subsections={subsections}
              notes={notes}
              savedSearches={savedSearches}
              recentNoteIds={recentNoteIds}
              activeNoteId={activeNoteId}
              deletedCount={deletedCount}
              settings={settings}
              onSelectNote={selectNote}
              onOpenSearch={(preset) => {
                setSearchPreset(preset ?? {});
                setSearchOpen(true);
              }}
              onQuickCapture={() => void handleQuickCapture()}
              onOpenDailyNote={() => void handleOpenDailyNote()}
              onOpenTemplates={() => setTemplatesOpen(true)}
              onCreateSection={() => void handleCreateSection()}
              onRenameSection={(s) => void handleRenameSection(s)}
              onCustomizeSection={(s, ic, col) => void handleCustomizeSection(s, ic, col)}
              onReorderSection={(id, dir) => void handleReorderSection(id, dir)}
              onDeleteSection={(s) => void handleDeleteSection(s)}
              onExportSection={(secId) => {
                const ids = notes
                  .filter((n) => n.deletedAt === null && n.sectionId === secId)
                  .map((n) => n.id);
                setExportPreselectIds(ids);
                setSettingsInitialTab('data');
                setSettingsDataView('export');
                setSettingsOpen(true);
              }}
              onCreateSubsection={(secId) => void handleCreateSubsection(secId)}
              onRenameSubsection={(sub) => void handleRenameSubsection(sub)}
              onMoveSubsection={(sub, targetSecId) =>
                void handleMoveSubsection(sub, targetSecId)
              }
              onReorderSubsection={(id, dir) => void handleReorderSubsection(id, dir)}
              onDeleteSubsection={(sub) => void handleDeleteSubsection(sub)}
              onExportSubsection={(subId) => {
                const ids = notes
                  .filter((n) => n.deletedAt === null && n.subsectionId === subId)
                  .map((n) => n.id);
                void handleExportQuickZip(
                  ids,
                  subsectionById.get(subId)?.name ?? 'subsection',
                );
              }}
              onCreateNote={(secId, subId) => void createNote(secId, subId)}
              onDeleteSavedSearch={async (id) => {
                await workspaceStore.deleteSavedSearch(id);
                setSavedSearches((prev) => prev.filter((s) => s.id !== id));
              }}
              onOpenRecycleBin={() => setRecycleBinOpen(true)}
              onOpenSettings={(tab, dataView) => {
                setExportPreselectIds(null);
                setSettingsInitialTab((tab as SettingsTab) || 'general');
                if (dataView) setSettingsDataView(dataView);
                setSettingsOpen(true);
              }}
              onLockWorkspace={lockWorkspace}
            />
          </div>
          <div
            onMouseDown={startSidebarResize}
            className="absolute right-0 top-0 bottom-0 w-1 cursor-col-resize hover:bg-primary/40"
            title="Drag to resize sidebar"
          />
        </div>
      )}

      {/* Mobile Navigation Drawer */}
      {mobileDrawerOpen && (
        <div className="no-print fixed inset-0 z-50 flex md:hidden">
          <div
            className="fixed inset-0 bg-black/50"
            onClick={() => setMobileDrawerOpen(false)}
          />
          <div className="relative z-10 w-72 max-w-[85vw] h-full border-r bg-background shadow-xl">
            <Sidebar
              sections={sections}
              subsections={subsections}
              notes={notes}
              savedSearches={savedSearches}
              recentNoteIds={recentNoteIds}
              activeNoteId={activeNoteId}
              deletedCount={deletedCount}
              settings={settings}
              onSelectNote={selectNote}
              onOpenSearch={(preset) => {
                setSearchPreset(preset ?? {});
                setSearchOpen(true);
              }}
              onQuickCapture={() => void handleQuickCapture()}
              onOpenDailyNote={() => void handleOpenDailyNote()}
              onOpenTemplates={() => setTemplatesOpen(true)}
              onCreateSection={() => void handleCreateSection()}
              onRenameSection={(s) => void handleRenameSection(s)}
              onCustomizeSection={(s, ic, col) => void handleCustomizeSection(s, ic, col)}
              onReorderSection={(id, dir) => void handleReorderSection(id, dir)}
              onDeleteSection={(s) => void handleDeleteSection(s)}
              onExportSection={(secId) => {
                const ids = notes
                  .filter((n) => n.deletedAt === null && n.sectionId === secId)
                  .map((n) => n.id);
                setExportPreselectIds(ids);
                setSettingsInitialTab('data');
                setSettingsDataView('export');
                setSettingsOpen(true);
              }}
              onCreateSubsection={(secId) => void handleCreateSubsection(secId)}
              onRenameSubsection={(sub) => void handleRenameSubsection(sub)}
              onMoveSubsection={(sub, targetSecId) =>
                void handleMoveSubsection(sub, targetSecId)
              }
              onReorderSubsection={(id, dir) => void handleReorderSubsection(id, dir)}
              onDeleteSubsection={(sub) => void handleDeleteSubsection(sub)}
              onExportSubsection={(subId) => {
                const ids = notes
                  .filter((n) => n.deletedAt === null && n.subsectionId === subId)
                  .map((n) => n.id);
                void handleExportQuickZip(
                  ids,
                  subsectionById.get(subId)?.name ?? 'subsection',
                );
              }}
              onCreateNote={(secId, subId) => void createNote(secId, subId)}
              onDeleteSavedSearch={async (id) => {
                await workspaceStore.deleteSavedSearch(id);
                setSavedSearches((prev) => prev.filter((s) => s.id !== id));
              }}
              onOpenRecycleBin={() => setRecycleBinOpen(true)}
              onOpenSettings={(tab, dataView) => {
                setExportPreselectIds(null);
                setSettingsInitialTab((tab as SettingsTab) || 'general');
                if (dataView) setSettingsDataView(dataView);
                setSettingsOpen(true);
              }}
              onLockWorkspace={lockWorkspace}
              mobileCloseDrawer={() => setMobileDrawerOpen(false)}
            />
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col h-full">
        {/* Top Navigation Bar */}
        <header className="no-print flex h-12 shrink-0 items-center justify-between gap-2 border-b px-3">
          <div className="flex items-center gap-2 min-w-0">
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              className="md:hidden"
              onClick={() => setMobileDrawerOpen(true)}
              aria-label="Open menu"
            >
              <Menu className="h-4 w-4" />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              className="hidden md:inline-flex"
              onClick={() => setSidebarOpen((v) => !v)}
              title="Toggle sidebar (Ctrl+/)"
            >
              <PanelLeft className="h-4 w-4" />
            </Button>

            {activeNote ? (
              <div className="flex items-center gap-1.5 text-xs text-muted-foreground min-w-0 truncate">
                <span className="truncate hidden sm:inline">
                  {activeSection?.icon} {activeSection?.name ?? 'Section'}
                </span>
                {activeSubsection && (
                  <>
                    <span className="hidden sm:inline">→</span>
                    <span className="truncate hidden sm:inline">
                      {activeSubsection.name}
                    </span>
                  </>
                )}
                <span className="hidden sm:inline">→</span>
                <span className="truncate font-medium text-foreground">
                  {activeNote.title}
                </span>
              </div>
            ) : (
              <span className="text-xs text-muted-foreground">No note selected</span>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {activeNote && (
              <>
                <span
                  className={`text-[11px] px-2 py-0.5 rounded ${
                    saveStatus === 'failed'
                      ? 'bg-destructive/15 text-destructive'
                      : saveStatus === 'saving'
                        ? 'text-amber-600 dark:text-amber-400'
                        : 'text-muted-foreground'
                  }`}
                >
                  {saveStatus === 'saving'
                    ? 'Saving…'
                    : saveStatus === 'failed'
                      ? 'Save failed'
                      : saveStatus === 'saved'
                        ? 'Saved'
                        : ''}
                </span>
                {saveStatus === 'failed' && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-7 text-xs"
                    onClick={() => void persistNoteNow(activeNote, true)}
                  >
                    Retry
                  </Button>
                )}

                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  title={activeNote.isPinned ? 'Unpin note' : 'Pin note'}
                  onClick={() =>
                    void persistNoteNow(
                      {
                        ...activeNote,
                        isPinned: !activeNote.isPinned,
                        updatedAt: Date.now(),
                      },
                      false,
                    )
                  }
                >
                  <Pin
                    className={`h-4 w-4 ${
                      activeNote.isPinned ? 'text-amber-500 fill-amber-500' : ''
                    }`}
                  />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  title={activeNote.isFavorite ? 'Remove favorite' : 'Favorite note'}
                  onClick={() =>
                    void persistNoteNow(
                      {
                        ...activeNote,
                        isFavorite: !activeNote.isFavorite,
                        updatedAt: Date.now(),
                      },
                      false,
                    )
                  }
                >
                  <Star
                    className={`h-4 w-4 ${
                      activeNote.isFavorite ? 'text-amber-400 fill-amber-400' : ''
                    }`}
                  />
                </Button>

                <div className="relative">
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    title="Move note"
                    onClick={() => setShowMoveMenu((v) => !v)}
                  >
                    <FolderInput className="h-4 w-4" />
                  </Button>
                  {showMoveMenu && (
                    <div className="absolute right-0 top-full z-30 mt-1 w-56 rounded-md border bg-popover p-2 text-xs shadow-lg space-y-1">
                      <div className="font-semibold px-1 pb-1 border-b">
                        Move to Section / Subsection
                      </div>
                      <div className="max-h-56 overflow-y-auto space-y-1">
                        {sections
                          .filter((s) => s.deletedAt === null)
                          .map((sec) => (
                            <div key={sec.id}>
                              <button
                                type="button"
                                onClick={() => void handleMoveActiveNote(sec.id, null)}
                                className="w-full rounded px-2 py-1 text-left font-medium hover:bg-accent"
                              >
                                {sec.icon} {sec.name}
                              </button>
                              {subsections
                                .filter((sub) => sub.deletedAt === null && sub.sectionId === sec.id)
                                .map((sub) => (
                                  <button
                                    key={sub.id}
                                    type="button"
                                    onClick={() => void handleMoveActiveNote(sec.id, sub.id)}
                                    className="w-full rounded pl-5 pr-2 py-1 text-left text-muted-foreground hover:bg-accent hover:text-foreground"
                                  >
                                    ↳ {sub.name}
                                  </button>
                                ))}
                            </div>
                          ))}
                      </div>
                    </div>
                  )}
                </div>

                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  className="hidden sm:inline-flex"
                  title="Duplicate note"
                  onClick={() => void handleDuplicateActiveNote()}
                >
                  <Copy className="h-4 w-4" />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  className="hidden sm:inline-flex"
                  title="Export Markdown (.md)"
                  onClick={() => void handleExportSingleMarkdown(activeNote)}
                >
                  <Download className="h-4 w-4" />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  className="hidden sm:inline-flex"
                  title="Print / Export PDF"
                  onClick={() => window.print()}
                >
                  <Printer className="h-4 w-4" />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  title="Delete note to Recycle Bin"
                  onClick={() => void handleDeleteActiveNote()}
                >
                  <Trash2 className="h-4 w-4 text-destructive" />
                </Button>
              </>
            )}

            <Button
              type="button"
              variant={rightPanelOpen ? 'secondary' : 'ghost'}
              size="icon-sm"
              title="Toggle Outline, Links & History"
              onClick={() => setRightPanelOpen((v) => !v)}
            >
              <PanelRight className="h-4 w-4" />
            </Button>
          </div>
        </header>

        {/* Open Note Tabs */}
        {openTabIds.length > 0 && (
          <div className="no-print flex items-center gap-1 overflow-x-auto border-b bg-muted/20 px-2 py-1">
            {openTabIds.map((tabId) => {
              const tabNote = notes.find((n) => n.id === tabId && n.deletedAt === null);
              if (!tabNote) return null;
              const isCurrent = tabId === activeNoteId;
              return (
                <div
                  key={tabId}
                  className={`group flex items-center gap-1.5 rounded px-2.5 py-1 text-xs shrink-0 cursor-pointer border ${
                    isCurrent
                      ? 'bg-background border-border font-medium text-foreground shadow-sm'
                      : 'border-transparent text-muted-foreground hover:bg-accent/50'
                  }`}
                  onClick={() => selectNote(tabId)}
                >
                  <FileText className="h-3 w-3 shrink-0" />
                  <span className="max-w-[140px] truncate">{tabNote.title}</span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      closeTab(tabId);
                    }}
                    className="rounded p-0.5 opacity-60 hover:bg-accent hover:opacity-100"
                    aria-label={`Close ${tabNote.title}`}
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
              );
            })}
          </div>
        )}

        {/* Contextual Banners (Backup Reminder, Draft Recovery, Multi-Tab Conflict, Quota) */}
        {showBackupReminder && (
          <div className="no-print flex items-center justify-between gap-2 border-b bg-amber-500/10 px-4 py-1.5 text-xs">
            <span className="flex items-center gap-2">
              <AlertTriangle className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
              {lastBackupAt
                ? `It has been over ${settings.backupReminderDays} days since your last encrypted backup.`
                : 'You have not exported an encrypted .knowledgebackup yet. Browser storage is not a permanent solo copy.'}
            </span>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-6 text-[11px]"
                onClick={() => {
                  setSettingsInitialTab('data');
                  setSettingsDataView('export');
                  setSettingsOpen(true);
                }}
              >
                Backup Now
              </Button>
              <button
                type="button"
                onClick={() => setBackupBannerDismissed(true)}
                className="text-muted-foreground hover:text-foreground"
                aria-label="Dismiss backup reminder"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}

        {concurrentConflictNoteId === activeNoteId && activeNoteId && (
          <div className="no-print flex flex-wrap items-center justify-between gap-2 border-b bg-destructive/10 px-4 py-2 text-xs">
            <span className="font-medium text-destructive">
              Concurrent edit detected: this note was updated in another browser tab.
            </span>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-7 text-xs"
                onClick={async () => {
                  const latest = await workspaceStore.getNoteById(activeNoteId);
                  if (latest) {
                    setNotes((prev) =>
                      prev.map((n) => (n.id === latest.id ? latest : n)),
                    );
                  }
                  setConcurrentConflictNoteId(null);
                }}
              >
                <RefreshCw className="h-3 w-3" />
                Reload Latest
              </Button>
              <Button
                type="button"
                variant="destructive"
                size="sm"
                className="h-7 text-xs"
                onClick={async () => {
                  if (!activeNote) return;
                  const latest = await workspaceStore.getNoteById(activeNote.id);
                  const baseVer = latest?.syncVersion ?? activeNote.syncVersion;
                  setConcurrentConflictNoteId(null);
                  await persistNoteNow({ ...activeNote, syncVersion: baseVer }, true);
                }}
              >
                Keep Local Edits (Overwrite)
              </Button>
            </div>
          </div>
        )}

        {recoveredDraftBanner && (
          <div className="no-print flex items-center justify-between border-b bg-blue-500/10 px-4 py-1.5 text-xs text-blue-700 dark:text-blue-300">
            <span>{recoveredDraftBanner}</span>
            <button type="button" onClick={() => setRecoveredDraftBanner(null)}>
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {quotaWarning && (
          <div className="no-print flex items-center justify-between border-b bg-amber-500/15 px-4 py-1.5 text-xs text-amber-800 dark:text-amber-300">
            <span>{quotaWarning}</span>
            <button type="button" onClick={() => setQuotaWarning(null)}>
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* Workspace Body */}
        <div className="flex min-h-0 flex-1 overflow-hidden">
          <main className="print-only-content flex min-w-0 flex-1 flex-col overflow-hidden">
            {activeNote ? (
              <>
                {/* Note Title & Tags Header */}
                <div className="mx-auto w-full max-w-3xl px-4 pt-5 pb-2 sm:px-8">
                  <input
                    value={activeNote.title}
                    onChange={(e) => handleNoteTitleChange(e.target.value)}
                    placeholder="Note title…"
                    className="w-full bg-transparent text-2xl sm:text-3xl font-bold tracking-tight focus:outline-none"
                  />
                  <div className="no-print mt-2 flex flex-wrap items-center gap-1.5 text-xs">
                    {activeNote.tags.map((t) => (
                      <Badge
                        key={t}
                        variant="secondary"
                        className="gap-1 cursor-pointer"
                        onClick={() => {
                          setSearchPreset({ tag: t });
                          setSearchOpen(true);
                        }}
                      >
                        <Tag className="h-2.5 w-2.5" />
                        {t}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            const updated: Note = {
                              ...activeNote,
                              tags: activeNote.tags.filter((x) => x !== t),
                              updatedAt: Date.now(),
                            };
                            setNotes((prev) =>
                              prev.map((n) => (n.id === updated.id ? updated : n)),
                            );
                            scheduleAutosave(updated);
                          }}
                          className="ml-0.5 hover:text-destructive"
                          aria-label={`Remove tag ${t}`}
                        >
                          ×
                        </button>
                      </Badge>
                    ))}
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        const clean = tagInput.trim().toLowerCase().replace(/^#/, '');
                        if (!clean || activeNote.tags.includes(clean)) {
                          setTagInput('');
                          return;
                        }
                        const updated: Note = {
                          ...activeNote,
                          tags: [...activeNote.tags, clean],
                          updatedAt: Date.now(),
                        };
                        setNotes((prev) =>
                          prev.map((n) => (n.id === updated.id ? updated : n)),
                        );
                        setTagInput('');
                        scheduleAutosave(updated);
                      }}
                      className="inline-flex items-center"
                    >
                      <input
                        value={tagInput}
                        onChange={(e) => setTagInput(e.target.value)}
                        placeholder="+ add tag"
                        className="h-6 w-24 bg-transparent px-1.5 text-xs text-muted-foreground focus:outline-none focus:text-foreground"
                      />
                    </form>
                  </div>
                </div>

                {/* Rich Text Editor */}
                <div className="min-h-0 flex-1 overflow-hidden">
                  <NoteEditor
                    key={activeNote.id}
                    note={activeNote}
                    allNotes={notes}
                    attachments={activeNoteAttachments}
                    settings={settings}
                    onChangeContent={handleNoteContentChange}
                    onSaveAttachment={async (att) => {
                      await workspaceStore.saveAttachment(att);
                      setActiveNoteAttachments((prev) => [...prev, att]);
                    }}
                    onDeleteAttachment={async (attId) => {
                      await workspaceStore.deleteAttachmentPermanently(attId);
                      setActiveNoteAttachments((prev) =>
                        prev.filter((a) => a.id !== attId),
                      );
                    }}
                    onNavigateToNote={(id, title) =>
                      void handleNavigateWikiLink(id, title)
                    }
                    onHeadingsChange={setHeadings}
                    onQuotaWarning={setQuotaWarning}
                  />
                </div>
              </>
            ) : (
              <div className="flex flex-1 flex-col items-center justify-center p-6 text-center space-y-4">
                <div className="max-w-sm space-y-2">
                  <h2 className="text-lg font-semibold">Select or Create a Note</h2>
                  <p className="text-xs text-muted-foreground">
                    Choose a note from the sidebar, search with Ctrl+K, or create a new
                    note from an academic template.
                  </p>
                </div>
                <div className="flex flex-wrap justify-center gap-2">
                  <Button type="button" size="sm" onClick={() => void handleQuickCapture()}>
                    <Plus className="h-4 w-4" />
                    Quick Note (Ctrl+N)
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setTemplatesOpen(true)}
                  >
                    Browse Templates
                  </Button>
                </div>
              </div>
            )}
          </main>

          {/* Right Panel: Outline, Backlinks, Unlinked Mentions, Related & History */}
          {rightPanelOpen && activeNote && !settings.distractionFree && (
            <div className="hidden lg:flex h-full">
              <RightPanel
                activeNote={activeNote}
                allNotes={notes}
                headings={headings}
                revisions={activeNoteRevisions}
                onSelectNote={selectNote}
                onRestoreRevision={async (rev) => {
                  // Snapshot current state before restoring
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
                }}
                onLinkMentionInNote={handleLinkMentionInNote}
                onJumpToHeading={(text) => {
                  const el = Array.from(
                    document.querySelectorAll('.ProseMirror h1, .ProseMirror h2, .ProseMirror h3, .ProseMirror h4'),
                  ).find((h) => h.textContent?.trim() === text);
                  el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                }}
              />
            </div>
          )}
        </div>
      </div>

      {/* PWA Update Notification Toast (Non-destructive) */}
      {needRefresh && (
        <div className="no-print fixed bottom-4 right-4 z-50 flex items-center gap-3 rounded-lg border bg-card px-4 py-3 text-xs shadow-lg">
          <span>New version available — Reload to update safely.</span>
          <Button
            type="button"
            size="sm"
            className="h-7 text-xs"
            onClick={() => void updateServiceWorker(true)}
          >
            Reload
          </Button>
          <button
            type="button"
            onClick={() => setNeedRefresh(false)}
            className="text-muted-foreground hover:text-foreground"
            aria-label="Dismiss update"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Modals */}
      <GlobalSearchModal
        open={searchOpen}
        onOpenChange={setSearchOpen}
        searchIndex={searchIndexRef.current}
        sections={sections}
        subsections={subsections}
        allTags={allTags}
        initialQuery={searchPreset.query}
        initialSectionId={searchPreset.sectionId}
        initialSubsectionId={searchPreset.subsectionId}
        initialTag={searchPreset.tag}
        onSelectNote={selectNote}
        onSaveSearch={async (params) => {
          const item: SavedSearch = {
            id: generateId(),
            ...params,
            createdAt: Date.now(),
          };
          await workspaceStore.saveSavedSearch(item);
          setSavedSearches((prev) => [...prev, item]);
        }}
      />

      <SettingsModal
        open={settingsOpen}
        initialTab={settingsInitialTab}
        initialDataView={settingsDataView}
        initialPreselectedNoteIds={exportPreselectIds}
        onOpenChange={setSettingsOpen}
        settings={settings}
        sections={sections}
        subsections={subsections}
        notes={notes}
        activeNote={activeNote}
        onUpdateSettings={async (next) => {
          setSettings(next);
          await workspaceStore.saveSettings(next);
        }}
        onLockWorkspace={lockWorkspace}
        onWorkspaceMutated={() => loadWorkspaceData(false)}
        onOpenRecycleBin={() => {
          setSettingsOpen(false);
          setRecycleBinOpen(true);
        }}
        onExportActiveMarkdown={() => {
          if (activeNote) void handleExportSingleMarkdown(activeNote);
        }}
        onPrintActivePdf={() => {
          setSettingsOpen(false);
          setTimeout(() => window.print(), 150);
        }}
        canInstallPwa={Boolean(deferredInstallPrompt)}
        isPwaInstalled={isPwaInstalled}
        onInstallPwa={handleInstallPwa}
      />

      <TemplatesModal
        open={templatesOpen}
        onOpenChange={setTemplatesOpen}
        templates={templates}
        sections={sections}
        subsections={subsections}
        activeNote={activeNote}
        onCreateNoteFromTemplate={async (tpl, secId, subId, title) => {
          await createNote(secId, subId, {
            title,
            contentJson: tpl.contentJson,
            tags: [...tpl.tags],
          });
        }}
        onSaveCustomTemplate={async (name, description, category) => {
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
          setTemplates((prev) => [...prev, tpl]);
        }}
        onDeleteCustomTemplate={async (id) => {
          await workspaceStore.deleteTemplate(id);
          setTemplates((prev) => prev.filter((t) => t.id !== id));
        }}
      />

      <RecycleBinModal
        open={recycleBinOpen}
        onOpenChange={setRecycleBinOpen}
        sections={sections}
        subsections={subsections}
        notes={notes}
        retentionDays={settings.recycleBinRetentionDays}
        onRestoreNote={async (noteId) => {
          const target = notes.find((n) => n.id === noteId);
          if (!target) return;
          const restored = { ...target, deletedAt: null, updatedAt: Date.now() };
          await workspaceStore.saveNote(restored);
          await loadWorkspaceData(false);
        }}
        onRestoreSection={async (secId) => {
          const target = sections.find((s) => s.id === secId);
          if (!target) return;
          await workspaceStore.saveSection({
            ...target,
            deletedAt: null,
            updatedAt: Date.now(),
          });
          await loadWorkspaceData(false);
        }}
        onRestoreSubsection={async (subId) => {
          const target = subsections.find((s) => s.id === subId);
          if (!target) return;
          await workspaceStore.saveSubsection({
            ...target,
            deletedAt: null,
            updatedAt: Date.now(),
          });
          await loadWorkspaceData(false);
        }}
        onPermanentDeleteNote={async (noteId) => {
          await workspaceStore.permanentlyDeleteNote(noteId);
          await loadWorkspaceData(false);
        }}
        onEmptyRecycleBin={async () => {
          await workspaceStore.emptyRecycleBin();
          await loadWorkspaceData(false);
        }}
      />
    </div>
  );
}

export default App;
