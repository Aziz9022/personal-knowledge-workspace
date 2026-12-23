import React, { useEffect, useMemo, useState } from 'react';
import {
  Download,
  FileText,
  HardDrive,
  Keyboard,
  Shield,
  Sliders,
} from 'lucide-react';
import { LuVolume2 } from 'react-icons/lu';
import type {
  Note,
  Section,
  SettingsTab,
  StorageStats,
  Subsection,
  WorkspaceSettings,
} from '@/types/workspace';
import { workspaceStore } from '@/lib/db';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import {
  AppearanceSettingsTab,
  EditorSettingsTab,
  GeneralSettingsTab,
  ShortcutsSettingsTab,
} from './settings/GeneralAppearanceTabs';
import {
  PrivacySettingsTab,
  StorageSettingsTab,
} from './settings/PrivacyStorageTabs';
import { DataManagementTab } from './settings/DataManagementTab';
import { SpeechSettingsTab } from './settings/SpeechSettingsTab';

export type { SettingsTab };

interface SettingsModalProps {
  open: boolean;
  initialTab?: SettingsTab;
  initialDataView?: 'export' | 'import' | 'drive';
  initialPreselectedNoteIds?: string[] | null;
  onOpenChange: (open: boolean) => void;
  settings: WorkspaceSettings;
  sections: Section[];
  subsections: Subsection[];
  notes: Note[];
  activeNote: Note | null;
  onUpdateSettings: (next: WorkspaceSettings) => Promise<void>;
  onLockWorkspace: () => void;
  onWorkspaceMutated: () => Promise<void>;
  onOpenRecycleBin: () => void;
  onExportActiveMarkdown: () => void;
  onPrintActivePdf: () => void;
  canInstallPwa?: boolean;
  isPwaInstalled?: boolean;
  onInstallPwa?: () => Promise<boolean>;
}

const NAV_ITEMS: Array<{ id: SettingsTab; label: string; icon: React.ReactNode }> = [
  { id: 'general', label: 'General', icon: <Sliders className="h-4 w-4" /> },
  { id: 'appearance', label: 'Appearance', icon: <Sliders className="h-4 w-4" /> },
  { id: 'editor', label: 'Editor', icon: <FileText className="h-4 w-4" /> },
  { id: 'speech', label: 'Speech & Translate', icon: <LuVolume2 className="h-4 w-4" /> },
  { id: 'privacy', label: 'Privacy', icon: <Shield className="h-4 w-4" /> },
  { id: 'storage', label: 'Storage', icon: <HardDrive className="h-4 w-4" /> },
  { id: 'data', label: 'Data Management', icon: <Download className="h-4 w-4" /> },
  { id: 'shortcuts', label: 'Shortcuts', icon: <Keyboard className="h-4 w-4" /> },
];

export const SettingsModal: React.FC<SettingsModalProps> = ({
  open,
  initialTab = 'general',
  initialDataView = 'export',
  initialPreselectedNoteIds = null,
  onOpenChange,
  settings,
  sections,
  subsections,
  notes,
  activeNote,
  onUpdateSettings,
  onLockWorkspace,
  onWorkspaceMutated,
  onOpenRecycleBin,
  onExportActiveMarkdown,
  onPrintActivePdf,
  canInstallPwa = false,
  isPwaInstalled = false,
  onInstallPwa,
}) => {
  const [tab, setTab] = useState<SettingsTab>(initialTab);
  const [dataSubTab, setDataSubTab] = useState<'export' | 'import' | 'drive'>(
    initialDataView,
  );
  const [stats, setStats] = useState<StorageStats | null>(null);

  const activeNotes = useMemo(() => notes.filter((n) => n.deletedAt === null), [notes]);
  const activeSections = useMemo(
    () => sections.filter((s) => s.deletedAt === null),
    [sections],
  );
  const [exportSelectedIds, setExportSelectedIds] = useState<Set<string>>(
    () => new Set(activeNotes.map((n) => n.id)),
  );

  const refreshStats = async () => {
    setStats(await workspaceStore.getStorageStats());
  };

  useEffect(() => {
    if (open) {
      setTab(initialTab);
      setDataSubTab(initialDataView);
      if (initialPreselectedNoteIds && initialPreselectedNoteIds.length > 0) {
        setExportSelectedIds(new Set(initialPreselectedNoteIds));
      } else {
        setExportSelectedIds(new Set(activeNotes.map((n) => n.id)));
      }
      void refreshStats();
    }
  }, [open, initialTab, initialDataView, initialPreselectedNoteIds, activeNotes]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl p-0 overflow-hidden">
        <div className="flex flex-col md:flex-row h-[88dvh] md:h-[82vh] max-h-[760px] w-full min-w-0 overflow-hidden">
          <div className="border-b md:border-b-0 md:border-r bg-muted/20 p-3 md:w-52 shrink-0 min-w-0">
            <DialogHeader className="mb-2.5 px-1 pr-10 md:mb-3 md:px-2 md:pr-2">
              <DialogTitle className="text-base">Settings</DialogTitle>
            </DialogHeader>
            <nav className="flex md:flex-col gap-1 overflow-x-auto scrollbar-none pb-0.5">
              {NAV_ITEMS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`flex items-center gap-2 rounded-md px-2.5 py-2 md:py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                    tab === item.id
                      ? 'bg-accent text-accent-foreground'
                      : 'text-muted-foreground hover:bg-accent/50 hover:text-foreground'
                  }`}
                >
                  {item.icon}
                  {item.label}
                </button>
              ))}
            </nav>
          </div>

          <div className="flex-1 min-w-0 overflow-y-auto overflow-x-hidden p-4 sm:p-5 space-y-5 text-sm">
            {tab === 'general' && (
              <GeneralSettingsTab
                settings={settings}
                activeSections={activeSections}
                onUpdateSettings={onUpdateSettings}
                canInstallPwa={canInstallPwa}
                isPwaInstalled={isPwaInstalled}
                onInstallPwa={onInstallPwa}
              />
            )}
            {tab === 'appearance' && (
              <AppearanceSettingsTab
                settings={settings}
                onUpdateSettings={onUpdateSettings}
              />
            )}
            {tab === 'editor' && (
              <EditorSettingsTab
                settings={settings}
                onUpdateSettings={onUpdateSettings}
              />
            )}
            {tab === 'speech' && (
              <SpeechSettingsTab
                settings={settings}
                onUpdateSettings={onUpdateSettings}
              />
            )}
            {tab === 'privacy' && (
              <PrivacySettingsTab
                settings={settings}
                onUpdateSettings={onUpdateSettings}
                onLockWorkspace={onLockWorkspace}
              />
            )}
            {tab === 'storage' && (
              <StorageSettingsTab
                settings={settings}
                stats={stats}
                onRefreshStats={refreshStats}
                onUpdateSettings={onUpdateSettings}
                onOpenRecycleBin={onOpenRecycleBin}
              />
            )}
            {tab === 'data' && (
              <DataManagementTab
                dataSubTab={dataSubTab}
                onChangeDataSubTab={setDataSubTab}
                settings={settings}
                sections={sections}
                activeSections={activeSections}
                subsections={subsections}
                notes={notes}
                activeNote={activeNote}
                exportSelectedIds={exportSelectedIds}
                onChangeExportSelectedIds={setExportSelectedIds}
                onUpdateSettings={onUpdateSettings}
                onRefreshStats={refreshStats}
                onWorkspaceMutated={onWorkspaceMutated}
                onExportActiveMarkdown={onExportActiveMarkdown}
                onPrintActivePdf={onPrintActivePdf}
              />
            )}
            {tab === 'shortcuts' && <ShortcutsSettingsTab />}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
};
