import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Plus, X } from 'lucide-react';
import { useRegisterSW } from 'virtual:pwa-register/react';
import type { BeforeInstallPromptEvent, SettingsTab } from '@/types/workspace';
import { useWorkspaceStore, workspaceSearchIndex } from '@/store/useWorkspaceStore';
import { useTtsStore } from '@/store/useTtsStore';
import { LockScreen } from '@/components/LockScreen';
import { Sidebar } from '@/components/Sidebar';
import { NoteEditor } from '@/editor/NoteEditor';
import { RightPanel } from '@/components/RightPanel';
import { GlobalSearchModal } from '@/components/GlobalSearchModal';
import { SettingsModal } from '@/components/SettingsModal';
import { TemplatesModal } from '@/components/TemplatesModal';
import { RecycleBinModal } from '@/components/RecycleBinModal';
import { TopNavBar } from '@/components/workspace/TopNavBar';
import { OpenTabsBar } from '@/components/workspace/OpenTabsBar';
import { WorkspaceBanners } from '@/components/workspace/WorkspaceBanners';
import { NoteHeader } from '@/components/workspace/NoteHeader';
import { QuoteCardModal } from '@/components/workspace/QuoteCardModal';
import { Button } from '@/components/ui/button';
import { useQuoteCardStore } from '@/store/useQuoteCardStore';

export function App() {
  const booting = useWorkspaceStore((s) => s.booting);
  const isInitialized = useWorkspaceStore((s) => s.isInitialized);
  const isUnlocked = useWorkspaceStore((s) => s.isUnlocked);
  const settings = useWorkspaceStore((s) => s.settings);
  const sections = useWorkspaceStore((s) => s.sections);
  const subsections = useWorkspaceStore((s) => s.subsections);
  const notes = useWorkspaceStore((s) => s.notes);
  const savedSearches = useWorkspaceStore((s) => s.savedSearches);
  const templates = useWorkspaceStore((s) => s.templates);
  const activeNoteAttachments = useWorkspaceStore((s) => s.activeNoteAttachments);
  const activeNoteRevisions = useWorkspaceStore((s) => s.activeNoteRevisions);
  const openTabIds = useWorkspaceStore((s) => s.openTabIds);
  const activeNoteId = useWorkspaceStore((s) => s.activeNoteId);
  const recentNoteIds = useWorkspaceStore((s) => s.recentNoteIds);
  const sidebarOpen = useWorkspaceStore((s) => s.sidebarOpen);
  const mobileDrawerOpen = useWorkspaceStore((s) => s.mobileDrawerOpen);
  const rightPanelOpen = useWorkspaceStore((s) => s.rightPanelOpen);
  const headings = useWorkspaceStore((s) => s.headings);
  const saveStatus = useWorkspaceStore((s) => s.saveStatus);
  const lastEditedAt = useWorkspaceStore((s) => s.lastEditedAt);
  const tagInput = useWorkspaceStore((s) => s.tagInput);
  const showMoveMenu = useWorkspaceStore((s) => s.showMoveMenu);
  const readerMode = useWorkspaceStore((s) => s.readerMode);
  const lastBackupAt = useWorkspaceStore((s) => s.lastBackupAt);
  const backupBannerDismissed = useWorkspaceStore((s) => s.backupBannerDismissed);
  const quotaWarning = useWorkspaceStore((s) => s.quotaWarning);
  const concurrentConflictNoteId = useWorkspaceStore((s) => s.concurrentConflictNoteId);
  const recoveredDraftBanner = useWorkspaceStore((s) => s.recoveredDraftBanner);
  const searchOpen = useWorkspaceStore((s) => s.searchOpen);
  const searchPreset = useWorkspaceStore((s) => s.searchPreset);
  const settingsOpen = useWorkspaceStore((s) => s.settingsOpen);
  const settingsInitialTab = useWorkspaceStore((s) => s.settingsInitialTab);
  const settingsDataView = useWorkspaceStore((s) => s.settingsDataView);
  const exportPreselectIds = useWorkspaceStore((s) => s.exportPreselectIds);
  const templatesOpen = useWorkspaceStore((s) => s.templatesOpen);
  const recycleBinOpen = useWorkspaceStore((s) => s.recycleBinOpen);
  const deferredInstallPrompt = useWorkspaceStore((s) => s.deferredInstallPrompt);
  const isPwaInstalled = useWorkspaceStore((s) => s.isPwaInstalled);

  const store = useWorkspaceStore.getState();
  const resizingRef = useRef(false);

  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({ onRegisteredSW() {} });

  const [swDismissed, setSwDismissed] = useState<boolean>(() => {
    try {
      return sessionStorage.getItem('pkw_sw_update_dismissed') === '1';
    } catch {
      return false;
    }
  });
  const [swIdleReady, setSwIdleReady] = useState(true);

  useEffect(() => {
    if (!needRefresh || swDismissed) return;
    const elapsed = lastEditedAt > 0 ? Date.now() - lastEditedAt : Infinity;
    if (saveStatus === 'saving' || elapsed < 15000) {
      setSwIdleReady(false);
      const waitMs = Math.max(1500, 15000 - Math.max(0, elapsed));
      const id = window.setTimeout(() => setSwIdleReady(true), waitMs);
      return () => window.clearTimeout(id);
    }
    setSwIdleReady(true);
  }, [needRefresh, swDismissed, saveStatus, lastEditedAt]);

  useEffect(() => {
    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      useWorkspaceStore
        .getState()
        .setDeferredInstallPrompt(e as BeforeInstallPromptEvent);
    };
    const handleInstalled = () => {
      const s = useWorkspaceStore.getState();
      s.setIsPwaInstalled(true);
      s.setDeferredInstallPrompt(null);
    };
    window.addEventListener('beforeinstallprompt', handleBeforeInstall);
    window.addEventListener('appinstalled', handleInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
      window.removeEventListener('appinstalled', handleInstalled);
    };
  }, []);

  useEffect(() => {
    void useWorkspaceStore.getState().checkBoot();
    return useTtsStore.getState().initVoices();
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    const apply = (dark: boolean) => root.classList.toggle('dark', dark);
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

  useEffect(() => {
    if (!isUnlocked) return;
    return useWorkspaceStore.getState().initBroadcaster();
  }, [isUnlocked]);

  useEffect(() => {
    if (!isUnlocked || settings.autoLockMinutes <= 0) return;
    const timeoutMs = settings.autoLockMinutes * 60 * 1000;
    let timer = window.setTimeout(
      () => useWorkspaceStore.getState().lockWorkspace(),
      timeoutMs,
    );
    const resetTimer = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(
        () => useWorkspaceStore.getState().lockWorkspace(),
        timeoutMs,
      );
    };
    const events = [
      'mousemove',
      'pointermove',
      'keydown',
      'input',
      'compositionend',
      'pointerdown',
      'touchstart',
      'scroll',
    ];
    for (const ev of events) window.addEventListener(ev, resetTimer, { passive: true });
    return () => {
      window.clearTimeout(timer);
      for (const ev of events) window.removeEventListener(ev, resetTimer);
    };
  }, [isUnlocked, settings.autoLockMinutes]);

  useEffect(() => {
    if (!isUnlocked || !activeNoteId) return;
    void useWorkspaceStore.getState().loadActiveNoteSidecars(activeNoteId);
  }, [isUnlocked, activeNoteId]);

  useEffect(() => {
    if (!isUnlocked) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const s = useWorkspaceStore.getState();
      if (
        e.key === 'Escape' &&
        s.readerMode &&
        !s.searchOpen &&
        !s.settingsOpen &&
        !s.templatesOpen &&
        !s.recycleBinOpen &&
        !useQuoteCardStore.getState().open
      ) {
        s.setReaderMode(false);
        return;
      }
      if (!(e.ctrlKey || e.metaKey)) return;
      const key = e.key.toLowerCase();
      if (key === 'k') {
        e.preventDefault();
        if (s.searchOpen) s.setSearchOpen(false);
        else s.openSearchModal({});
      } else if (key === 'l') {
        e.preventDefault();
        s.lockWorkspace();
      } else if (key === '/') {
        e.preventDefault();
        s.setSidebarOpen((v) => !v);
      } else if (key === 'n') {
        e.preventDefault();
        void s.handleQuickCapture();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isUnlocked]);

  const activeNote = useMemo(
    () => notes.find((n) => n.id === activeNoteId && n.deletedAt === null) ?? null,
    [notes, activeNoteId],
  );
  const sectionById = useMemo(
    () => new Map(sections.map((s) => [s.id, s])),
    [sections],
  );
  const subsectionById = useMemo(
    () => new Map(subsections.map((s) => [s.id, s])),
    [subsections],
  );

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
    return (Date.now() - lastBackupAt) / (1000 * 60 * 60 * 24) >= settings.backupReminderDays;
  }, [backupBannerDismissed, lastBackupAt, settings.backupReminderDays, notes]);

  const startSidebarResize = (e: React.MouseEvent) => {
    e.preventDefault();
    resizingRef.current = true;
    const onMove = (ev: MouseEvent) => {
      if (!resizingRef.current) return;
      const width = Math.min(420, Math.max(220, ev.clientX));
      const latest = useWorkspaceStore.getState().settings;
      void useWorkspaceStore
        .getState()
        .updateSettings({ ...latest, sidebarWidth: width }, false);
    };
    const onUp = () => {
      resizingRef.current = false;
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
      const latest = useWorkspaceStore.getState().settings;
      void useWorkspaceStore.getState().updateSettings(latest, true);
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

  const updateToast =
    needRefresh && !swDismissed && swIdleReady ? (
      <div className="no-print fixed bottom-4 right-4 z-50 flex items-center gap-3 rounded-lg border bg-card px-4 py-3 text-xs shadow-lg">
        <span>New version available — Reload to update safely.</span>
        <Button
          type="button"
          size="sm"
          className="h-7 text-xs"
          onClick={async () => {
            await store.flushPendingSave();
            await updateServiceWorker(true);
          }}
        >
          Reload
        </Button>
        <button
          type="button"
          onClick={() => {
            setSwDismissed(true);
            try {
              sessionStorage.setItem('pkw_sw_update_dismissed', '1');
            } catch {
              // Ignore storage errors
            }
            setNeedRefresh(false);
          }}
          className="text-muted-foreground hover:text-foreground"
          aria-label="Dismiss update"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    ) : null;

  if (!isUnlocked) {
    return (
      <>
        <LockScreen isInitialized={isInitialized} onUnlocked={store.handleUnlocked} />
        {updateToast}
      </>
    );
  }

  const activeSection = activeNote ? (sectionById.get(activeNote.sectionId) ?? null) : null;
  const activeSubsection = activeNote?.subsectionId
    ? (subsectionById.get(activeNote.subsectionId) ?? null)
    : null;

  const uiSizeClass =
    settings.uiFontSize === 'sm'
      ? 'text-xs'
      : settings.uiFontSize === 'lg'
        ? 'text-base'
        : 'text-sm';

  const sidebarProps = {
    sections,
    subsections,
    notes,
    savedSearches,
    recentNoteIds,
    activeNoteId,
    deletedCount,
    settings,
    onSelectNote: store.selectNote,
    onOpenSearch: (preset?: {
      query?: string;
      sectionId?: string | null;
      subsectionId?: string | null;
      tag?: string | null;
    }) => store.openSearchModal(preset ?? {}),
    onQuickCapture: () => void store.handleQuickCapture(),
    onOpenDailyNote: () => void store.handleOpenDailyNote(),
    onOpenTemplates: () => store.setTemplatesOpen(true),
    onCreateSection: () => void store.handleCreateSection(),
    onRenameSection: (s: typeof sections[number], newName?: string) =>
      void store.handleRenameSection(s, newName),
    onCustomizeSection: (s: typeof sections[number], ic: string, col?: string) =>
      void store.handleCustomizeSection(s, ic, col),
    onReorderSection: (id: string, dir: 'up' | 'down') =>
      void store.handleReorderSection(id, dir),
    onDeleteSection: (s: typeof sections[number]) => void store.handleDeleteSection(s),
    onExportSection: (secId: string) => {
      const ids = notes
        .filter((n) => n.deletedAt === null && n.sectionId === secId)
        .map((n) => n.id);
      store.openSettingsModal('data', 'export', ids);
    },
    onCreateSubsection: (secId: string) => void store.handleCreateSubsection(secId),
    onRenameSubsection: (sub: typeof subsections[number], newName?: string) =>
      void store.handleRenameSubsection(sub, newName),
    onMoveSubsection: (sub: typeof subsections[number], targetSecId: string) =>
      void store.handleMoveSubsection(sub, targetSecId),
    onReorderSubsection: (id: string, dir: 'up' | 'down') =>
      void store.handleReorderSubsection(id, dir),
    onDeleteSubsection: (sub: typeof subsections[number]) =>
      void store.handleDeleteSubsection(sub),
    onExportSubsection: (subId: string) => {
      const ids = notes
        .filter((n) => n.deletedAt === null && n.subsectionId === subId)
        .map((n) => n.id);
      void store.handleExportQuickZip(
        ids,
        subsectionById.get(subId)?.name ?? 'subsection',
      );
    },
    onCreateNote: (secId: string, subId: string | null) =>
      void store.createNote(secId, subId),
    onMoveNotesBulk: (
      noteIds: string[],
      targetSectionId: string,
      targetSubsectionId: string | null,
    ) => store.handleMoveNotesBulk(noteIds, targetSectionId, targetSubsectionId),
    onDeleteSavedSearch: (id: string) => void store.deleteSavedSearch(id),
    onOpenRecycleBin: () => store.setRecycleBinOpen(true),
    onOpenSettings: (tab?: string, dataView?: 'export' | 'import' | 'drive') =>
      store.openSettingsModal((tab as SettingsTab) || 'general', dataView, null),
    onLockWorkspace: store.lockWorkspace,
  };

  const rightPanelElement = activeNote ? (
    <RightPanel
      activeNote={activeNote}
      allNotes={notes}
      headings={headings}
      revisions={activeNoteRevisions}
      onSelectNote={store.selectNote}
      onRestoreRevision={store.restoreRevision}
      onLinkMentionInNote={store.handleLinkMentionInNote}
      onJumpToHeading={(text) => {
        const el = Array.from(
          document.querySelectorAll(
            '.ProseMirror h1, .ProseMirror h2, .ProseMirror h3, .ProseMirror h4',
          ),
        ).find((h) => h.textContent?.trim() === text);
        el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }}
      onClose={() => store.setRightPanelOpen(false)}
    />
  ) : null;

  const isBookReading = readerMode && Boolean(activeNote);

  return (
    <div
      className={`flex h-[100dvh] w-screen overflow-hidden bg-background text-foreground ${uiSizeClass}`}
    >
      {sidebarOpen && !settings.distractionFree && !isBookReading && (
        <div
          className="no-print hidden md:flex h-full shrink-0 relative border-r"
          style={{ width: settings.sidebarWidth }}
        >
          <div className="w-full h-full">
            <Sidebar {...sidebarProps} />
          </div>
          <div
            onMouseDown={startSidebarResize}
            className="absolute right-0 top-0 bottom-0 w-1 cursor-col-resize hover:bg-primary/40"
            title="Drag to resize sidebar"
          />
        </div>
      )}

      {mobileDrawerOpen && !isBookReading && (
        <div className="no-print fixed inset-0 z-50 flex md:hidden">
          <div
            className="fixed inset-0 bg-black/50"
            onClick={() => store.setMobileDrawerOpen(false)}
          />
          <div className="relative z-10 w-72 max-w-[85vw] h-full border-r bg-background shadow-xl">
            <Sidebar
              {...sidebarProps}
              mobileCloseDrawer={() => store.setMobileDrawerOpen(false)}
            />
          </div>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col h-full">
        {!isBookReading && (
          <>
            <TopNavBar
              activeNote={activeNote}
              activeSection={activeSection}
              activeSubsection={activeSubsection}
              sections={sections}
              subsections={subsections}
              saveStatus={saveStatus}
              rightPanelOpen={rightPanelOpen}
              showMoveMenu={showMoveMenu}
              onOpenMobileDrawer={() => store.setMobileDrawerOpen(true)}
              onToggleSidebar={() => store.setSidebarOpen((v) => !v)}
              onToggleRightPanel={() => store.setRightPanelOpen((v) => !v)}
              onToggleMoveMenu={() => store.setShowMoveMenu((v) => !v)}
              onRetrySave={(n) => void store.persistNoteNow(n, true)}
              onTogglePin={() => void store.handleTogglePinActiveNote()}
              onToggleFavorite={() => void store.handleToggleFavoriteActiveNote()}
              onMoveNote={(secId, subId) => void store.handleMoveActiveNote(secId, subId)}
              onDuplicateNote={() => void store.handleDuplicateActiveNote()}
              onExportMarkdown={(n) => void store.handleExportSingleMarkdown(n)}
              onPrintNote={() => window.print()}
              onDeleteNote={() => void store.handleDeleteActiveNote()}
            />

            <OpenTabsBar
              openTabIds={openTabIds}
              activeNoteId={activeNoteId}
              notes={notes}
              onSelectNote={store.selectNote}
              onCloseTab={store.closeTab}
              currentLocationLabel={
                activeSubsection
                  ? `${activeSection?.name ?? 'Section'} / ${activeSubsection.name}`
                  : activeSection?.name
              }
              onCreateNoteInCurrentLocation={() => {
                if (activeNote) {
                  void store.createNote(
                    activeNote.sectionId,
                    activeNote.subsectionId,
                  );
                } else {
                  void store
                    .ensureFallbackSection()
                    .then((sec) => store.createNote(sec.id, null));
                }
              }}
            />
          </>
        )}

        <WorkspaceBanners
          showBackupReminder={showBackupReminder}
          lastBackupAt={lastBackupAt}
          backupReminderDays={settings.backupReminderDays}
          onBackupNow={() => store.openSettingsModal('data', 'export', null)}
          onDismissBackupReminder={() => store.setBackupBannerDismissed(true)}
          hasConcurrentConflict={Boolean(
            concurrentConflictNoteId === activeNoteId && activeNoteId,
          )}
          onReloadConflict={() =>
            activeNoteId && void store.handleReloadConflictNote(activeNoteId)
          }
          onOverwriteConflict={() => void store.handleOverwriteConflictNote()}
          recoveredDraftBanner={recoveredDraftBanner}
          onDismissDraftBanner={() => store.setRecoveredDraftBanner(null)}
          quotaWarning={quotaWarning}
          onDismissQuotaWarning={() => store.setQuotaWarning(null)}
        />

        <div className="flex min-h-0 flex-1 overflow-hidden">
          <main className="print-only-content flex min-w-0 flex-1 flex-col overflow-hidden">
            {activeNote ? (
              <>
                <NoteHeader
                  note={activeNote}
                  tagInput={tagInput}
                  onChangeTitle={store.handleNoteTitleChange}
                  onClickTag={(t) => store.openSearchModal({ tag: t })}
                  onRemoveTag={store.handleRemoveTagFromActiveNote}
                  onChangeTagInput={store.setTagInput}
                  onSubmitTag={store.handleAddTagToActiveNote}
                />
                <div className="min-h-0 flex-1 overflow-hidden">
                  <NoteEditor
                    key={activeNote.id}
                    note={activeNote}
                    allNotes={notes}
                    attachments={activeNoteAttachments}
                    settings={settings}
                    onChangeContent={store.handleNoteContentChange}
                    onSaveAttachment={store.saveAttachment}
                    onDeleteAttachment={store.deleteAttachment}
                    onNavigateToNote={(id, title) =>
                      void store.handleNavigateWikiLink(id, title)
                    }
                    onHeadingsChange={store.setHeadings}
                    onQuotaWarning={store.setQuotaWarning}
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
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => void store.handleQuickCapture()}
                  >
                    <Plus className="h-4 w-4" />
                    Quick Note (Ctrl+N)
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => store.setTemplatesOpen(true)}
                  >
                    Browse Templates
                  </Button>
                </div>
              </div>
            )}
          </main>

          {rightPanelOpen &&
            rightPanelElement &&
            !settings.distractionFree &&
            !isBookReading && (
            <div className="hidden lg:flex h-full">{rightPanelElement}</div>
          )}

          {rightPanelOpen && rightPanelElement && !settings.distractionFree && (
            <div className="no-print fixed inset-0 z-50 flex justify-end lg:hidden">
              <div
                className="fixed inset-0 bg-black/50"
                onClick={() => store.setRightPanelOpen(false)}
              />
              <div className="relative z-10 h-full bg-background shadow-xl">
                {rightPanelElement}
              </div>
            </div>
          )}
        </div>
      </div>

      {updateToast}

      <GlobalSearchModal
        open={searchOpen}
        onOpenChange={store.setSearchOpen}
        searchIndex={workspaceSearchIndex}
        sections={sections}
        subsections={subsections}
        allTags={allTags}
        initialQuery={searchPreset.query}
        initialSectionId={searchPreset.sectionId}
        initialSubsectionId={searchPreset.subsectionId}
        initialTag={searchPreset.tag}
        onSelectNote={store.selectNote}
        onSaveSearch={store.saveSearch}
      />

      <SettingsModal
        open={settingsOpen}
        initialTab={settingsInitialTab}
        initialDataView={settingsDataView}
        initialPreselectedNoteIds={exportPreselectIds}
        onOpenChange={store.setSettingsOpen}
        settings={settings}
        sections={sections}
        subsections={subsections}
        notes={notes}
        activeNote={activeNote}
        onUpdateSettings={(next) => store.updateSettings(next, true)}
        onLockWorkspace={store.lockWorkspace}
        onWorkspaceMutated={() => store.loadWorkspaceData(false)}
        onOpenRecycleBin={() => {
          store.setSettingsOpen(false);
          store.setRecycleBinOpen(true);
        }}
        onExportActiveMarkdown={() => {
          if (activeNote) void store.handleExportSingleMarkdown(activeNote);
        }}
        onPrintActivePdf={() => {
          store.setSettingsOpen(false);
          setTimeout(() => window.print(), 150);
        }}
        canInstallPwa={Boolean(deferredInstallPrompt)}
        isPwaInstalled={isPwaInstalled}
        onInstallPwa={store.installPwa}
      />

      <TemplatesModal
        open={templatesOpen}
        onOpenChange={store.setTemplatesOpen}
        templates={templates}
        sections={sections}
        subsections={subsections}
        activeNote={activeNote}
        onCreateNoteFromTemplate={store.createNoteFromTemplate}
        onSaveCustomTemplate={store.saveCustomTemplate}
        onDeleteCustomTemplate={store.deleteCustomTemplate}
      />

      <RecycleBinModal
        open={recycleBinOpen}
        onOpenChange={store.setRecycleBinOpen}
        sections={sections}
        subsections={subsections}
        notes={notes}
        retentionDays={settings.recycleBinRetentionDays}
        onRestoreNote={store.restoreDeletedNote}
        onRestoreSection={store.restoreDeletedSection}
        onRestoreSubsection={store.restoreDeletedSubsection}
        onPermanentDeleteNote={store.permanentlyDeleteNote}
        onEmptyRecycleBin={store.emptyRecycleBin}
      />

      <QuoteCardModal />
    </div>
  );
}

export default App;
