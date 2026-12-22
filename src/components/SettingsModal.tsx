import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Cloud,
  Download,
  FileJson,
  FileText,
  HardDrive,
  Keyboard,
  Lock,
  Printer,
  RefreshCw,
  Share2,
  Shield,
  Sliders,
  Smartphone,
  Trash2,
  Upload,
} from 'lucide-react';
import type {
  ConflictDecision,
  ImportNoteConflict,
  Note,
  Section,
  StorageStats,
  Subsection,
  WorkspacePayload,
  WorkspaceSettings,
} from '@/types/workspace';
import {
  buildMarkdownZipBlob,
  buildStructuredJsonString,
  createEncryptedBackupEnvelope,
  detectImportConflicts,
  executeSelectiveImport,
  filterPayloadBySelection,
  inspectEncryptedBackup,
  parseImportedMarkdownFiles,
  triggerFileDownload,
  type BackupInspectionResult,
  type ImportSummary,
} from '@/lib/backup';
import {
  downloadDriveBackup,
  fetchGoogleUserProfile,
  getEffectiveGoogleClientId,
  hasEnvGoogleClientId,
  listDriveBackups,
  requestGoogleAccessToken,
  revokeGoogleAccessToken,
  uploadBackupToGoogleDrive,
  type DriveBackupFileSummary,
  type GoogleUserProfile,
} from '@/lib/gdrive';
import { requestPersistentStorage, workspaceStore } from '@/lib/db';
import { formatBytes, formatRelativeDate } from '@/lib/utils';
import { SelectionTree } from './SelectionTree';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { Badge } from '@/components/ui/badge';

export type SettingsTab =
  | 'general'
  | 'appearance'
  | 'editor'
  | 'privacy'
  | 'storage'
  | 'data'
  | 'shortcuts';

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

  // Password change state
  const [currentPwd, setCurrentPwd] = useState('');
  const [newPwd, setNewPwd] = useState('');
  const [confirmPwd, setConfirmPwd] = useState('');
  const [pwdMessage, setPwdMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null,
  );
  const [pwdBusy, setPwdBusy] = useState(false);

  // Export state
  const activeNotes = useMemo(() => notes.filter((n) => n.deletedAt === null), [notes]);
  const [exportSelectedIds, setExportSelectedIds] = useState<Set<string>>(
    () => new Set(activeNotes.map((n) => n.id)),
  );
  const [exportBackupPwd, setExportBackupPwd] = useState('');
  const [exportStatus, setExportStatus] = useState<string | null>(null);

  // Import state
  const importBackupInputRef = useRef<HTMLInputElement>(null);
  const importMdInputRef = useRef<HTMLInputElement>(null);
  const [pendingBackupRaw, setPendingBackupRaw] = useState<string | null>(null);
  const [pendingBackupFileName, setPendingBackupFileName] = useState<string>('');
  const [importBackupPwd, setImportBackupPwd] = useState('');
  const [inspectedBackup, setInspectedBackup] = useState<BackupInspectionResult | null>(
    null,
  );
  const [inspectedMdPayload, setInspectedMdPayload] = useState<WorkspacePayload | null>(
    null,
  );
  const [importSelectedIds, setImportSelectedIds] = useState<Set<string>>(new Set());
  const [importConflicts, setImportConflicts] = useState<ImportNoteConflict[]>([]);
  const [identicalSkipCount, setIdenticalSkipCount] = useState(0);
  const [importSummary, setImportSummary] = useState<ImportSummary | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const [mdTargetSectionId, setMdTargetSectionId] = useState<string>(
    sections.find((s) => s.deletedAt === null)?.id ?? '',
  );
  const [confirmFullRestore, setConfirmFullRestore] = useState(false);

  // Google Drive optional state
  const [driveToken, setDriveToken] = useState<string | null>(null);
  const [driveProfile, setDriveProfile] = useState<GoogleUserProfile | null>(null);
  const [driveFiles, setDriveFiles] = useState<DriveBackupFileSummary[]>([]);
  const [drivePwd, setDrivePwd] = useState('');
  const [driveStatus, setDriveStatus] = useState<string | null>(null);
  const [driveBusy, setDriveBusy] = useState(false);
  const [showCustomClientId, setShowCustomClientId] = useState(false);

  useEffect(() => {
    if (open) {
      setTab(initialTab);
      setDataSubTab(initialDataView);
      if (initialPreselectedNoteIds && initialPreselectedNoteIds.length > 0) {
        setExportSelectedIds(new Set(initialPreselectedNoteIds));
      } else {
        setExportSelectedIds(new Set(activeNotes.map((n) => n.id)));
      }
      void workspaceStore.getStorageStats().then(setStats);
    }
  }, [open, initialTab, initialDataView, initialPreselectedNoteIds, activeNotes]);

  const activeSections = useMemo(
    () => sections.filter((s) => s.deletedAt === null),
    [sections],
  );

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwdMessage(null);
    if (newPwd.length < 6) {
      setPwdMessage({ type: 'err', text: 'New password must be at least 6 characters.' });
      return;
    }
    if (newPwd !== confirmPwd) {
      setPwdMessage({ type: 'err', text: 'New passwords do not match.' });
      return;
    }
    setPwdBusy(true);
    try {
      await workspaceStore.changePassword(currentPwd, newPwd);
      setCurrentPwd('');
      setNewPwd('');
      setConfirmPwd('');
      setPwdMessage({
        type: 'ok',
        text: 'Workspace re-encrypted cleanly with your new password.',
      });
    } catch (err) {
      setPwdMessage({
        type: 'err',
        text: err instanceof Error ? err.message : 'Password change failed.',
      });
    } finally {
      setPwdBusy(false);
    }
  };

  const handleShareBackup = async () => {
    setExportStatus(null);
    if (exportSelectedIds.size === 0) {
      setExportStatus('Select at least one note to share.');
      return;
    }
    if (exportBackupPwd.length < 4) {
      setExportStatus('Enter a backup encryption password (at least 4 characters).');
      return;
    }
    try {
      const fullPayload = await workspaceStore.exportAllDecryptedPayload();
      const filtered = filterPayloadBySelection(fullPayload, exportSelectedIds);
      const envelope = await createEncryptedBackupEnvelope(filtered, exportBackupPwd);
      const stamp = new Date().toISOString().slice(0, 10);
      const filename = `knowledge-backup-${stamp}.knowledgebackup`;
      const file = new File([JSON.stringify(envelope, null, 2)], filename, {
        type: 'application/json',
      });

      if (
        typeof navigator !== 'undefined' &&
        typeof navigator.share === 'function' &&
        (!navigator.canShare || navigator.canShare({ files: [file] }))
      ) {
        await navigator.share({
          title: 'Encrypted Knowledge Backup',
          files: [file],
        });
        await workspaceStore.updateLastBackupTimestamp();
        setStats(await workspaceStore.getStorageStats());
        await onWorkspaceMutated();
        setExportStatus(`Shared encrypted ${filename} (${filtered.notes.length} notes).`);
      } else {
        triggerFileDownload(
          JSON.stringify(envelope, null, 2),
          filename,
          'application/json',
        );
        setExportStatus(
          'Browser file-sharing is unavailable here; downloaded .knowledgebackup instead.',
        );
      }
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') return;
      setExportStatus(err instanceof Error ? err.message : 'Share failed.');
    }
  };

  const handleExport = async (format: 'knowledgebackup' | 'zip' | 'json') => {
    setExportStatus(null);
    if (exportSelectedIds.size === 0) {
      setExportStatus('Select at least one note to export.');
      return;
    }
    try {
      const fullPayload = await workspaceStore.exportAllDecryptedPayload();
      const filtered = filterPayloadBySelection(fullPayload, exportSelectedIds);
      const stamp = new Date().toISOString().slice(0, 10);

      if (format === 'knowledgebackup') {
        if (exportBackupPwd.length < 4) {
          setExportStatus('Enter a backup encryption password (at least 4 characters).');
          return;
        }
        const envelope = await createEncryptedBackupEnvelope(filtered, exportBackupPwd);
        triggerFileDownload(
          JSON.stringify(envelope, null, 2),
          `knowledge-backup-${stamp}.knowledgebackup`,
          'application/json',
        );
        await workspaceStore.updateLastBackupTimestamp();
        setStats(await workspaceStore.getStorageStats());
        await onWorkspaceMutated();
        setExportStatus(
          `Exported encrypted .knowledgebackup (${filtered.notes.length} notes).`,
        );
      } else if (format === 'zip') {
        const zipBlob = await buildMarkdownZipBlob(filtered);
        triggerFileDownload(
          zipBlob,
          `knowledge-markdown-${stamp}.zip`,
          'application/zip',
        );
        setExportStatus(
          `Exported Markdown ZIP (${filtered.notes.length} notes, ${filtered.attachments.length} assets).`,
        );
      } else {
        const jsonStr = buildStructuredJsonString(filtered);
        triggerFileDownload(
          jsonStr,
          `knowledge-export-${stamp}.json`,
          'application/json',
        );
        setExportStatus(`Exported structured JSON (${filtered.notes.length} notes).`);
      }
    } catch (err) {
      setExportStatus(err instanceof Error ? err.message : 'Export failed.');
    }
  };

  const handleVerifyBackupFile = async (e: React.FormEvent) => {
    e.preventDefault();
    setImportError(null);
    setImportSummary(null);
    if (!pendingBackupRaw) return;
    try {
      const res = await inspectEncryptedBackup(pendingBackupRaw, importBackupPwd);
      setInspectedBackup(res);
      setInspectedMdPayload(null);
      const incomingIds = new Set(res.payload.notes.map((n) => n.id));
      setImportSelectedIds(incomingIds);
      const diff = detectImportConflicts(res.payload.notes, notes);
      setImportConflicts(diff.conflicts);
      setIdenticalSkipCount(diff.identical.length);
    } catch (err) {
      setInspectedBackup(null);
      setImportError(
        err instanceof Error ? err.message : 'Backup verification failed.',
      );
    }
  };

  const activeImportPayload = inspectedBackup?.payload ?? inspectedMdPayload;

  useEffect(() => {
    if (!activeImportPayload) return;
    const selectedIncoming = activeImportPayload.notes.filter((n) =>
      importSelectedIds.has(n.id),
    );
    const diff = detectImportConflicts(selectedIncoming, notes);
    setImportConflicts((prev) => {
      const prevMap = new Map(prev.map((c) => [c.importedNote.id, c.decision]));
      return diff.conflicts.map((c) => ({
        ...c,
        decision: prevMap.get(c.importedNote.id) ?? 'keep-existing',
      }));
    });
    setIdenticalSkipCount(diff.identical.length);
  }, [importSelectedIds, activeImportPayload, notes]);

  const handleRunSelectiveImport = async () => {
    if (!activeImportPayload) return;
    setImportError(null);
    try {
      const decisionMap = new Map<string, ConflictDecision>(
        importConflicts.map((c) => [c.importedNote.id, c.decision]),
      );
      const summary = await executeSelectiveImport(
        workspaceStore,
        activeImportPayload,
        importSelectedIds,
        decisionMap,
      );
      setImportSummary(summary);
      await onWorkspaceMutated();
      setStats(await workspaceStore.getStorageStats());
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'Import failed.');
    }
  };

  const handleFullWorkspaceRestore = async () => {
    if (!inspectedBackup) return;
    setImportError(null);
    try {
      await workspaceStore.replaceWorkspaceWithPayload(inspectedBackup.payload);
      setConfirmFullRestore(false);
      await onWorkspaceMutated();
      setStats(await workspaceStore.getStorageStats());
      setImportSummary({
        createdSections: inspectedBackup.payload.sections.length,
        createdSubsections: inspectedBackup.payload.subsections.length,
        importedNotes: inspectedBackup.payload.notes.length,
        replacedNotes: 0,
        duplicatedNotes: 0,
        skippedIdentical: 0,
        skippedByUser: 0,
        importedAttachments: inspectedBackup.payload.attachments.length,
      });
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'Full restoration failed.');
    }
  };

  const handleDriveSignIn = async () => {
    setDriveStatus(null);
    setDriveBusy(true);
    try {
      const token = await requestGoogleAccessToken(
        settings.googleDriveClientId ?? '',
        !driveToken,
      );
      setDriveToken(token);
      const [profile, files] = await Promise.all([
        fetchGoogleUserProfile(token),
        listDriveBackups(token),
      ]);
      setDriveProfile(profile);
      setDriveFiles(files);
      setDriveStatus(
        `Connected${profile?.email ? ` as ${profile.email}` : ''} (${files.length} backup files found).`,
      );
    } catch (err) {
      setDriveStatus(err instanceof Error ? err.message : 'Google Drive auth failed.');
    } finally {
      setDriveBusy(false);
    }
  };

  const handleDriveSignOut = () => {
    if (driveToken) {
      revokeGoogleAccessToken(driveToken);
    }
    setDriveToken(null);
    setDriveProfile(null);
    setDriveFiles([]);
    setDriveStatus('Disconnected Google Drive session.');
  };

  const handleDriveUpload = async () => {
    if (!driveToken) return;
    if (drivePwd.length < 4) {
      setDriveStatus('Enter an encryption password (min 4 chars) before uploading.');
      return;
    }
    setDriveBusy(true);
    setDriveStatus(null);
    try {
      const fullPayload = await workspaceStore.exportAllDecryptedPayload();
      const envelope = await createEncryptedBackupEnvelope(fullPayload, drivePwd);
      const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
      const uploaded = await uploadBackupToGoogleDrive(
        driveToken,
        `knowledge-backup-${stamp}.knowledgebackup`,
        JSON.stringify(envelope),
        {
          deviceId: settings.deviceId,
          noteCount: fullPayload.notes.length,
          createdAt: envelope.createdAt,
        },
      );
      await workspaceStore.updateLastBackupTimestamp();
      setDriveFiles((prev) => [uploaded, ...prev]);
      setDriveStatus(`Uploaded encrypted backup: ${uploaded.name}`);
      await onWorkspaceMutated();
    } catch (err) {
      setDriveStatus(err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setDriveBusy(false);
    }
  };

  const handleDriveDownload = async (file: DriveBackupFileSummary) => {
    if (!driveToken) return;
    setDriveBusy(true);
    setDriveStatus(null);
    try {
      const raw = await downloadDriveBackup(driveToken, file.id);
      setPendingBackupRaw(raw);
      setPendingBackupFileName(file.name);
      setInspectedBackup(null);
      setDataSubTab('import');
      setDriveStatus(
        `Downloaded ${file.name}. Enter its backup password in Import Data to verify & merge.`,
      );
    } catch (err) {
      setDriveStatus(err instanceof Error ? err.message : 'Download failed.');
    } finally {
      setDriveBusy(false);
    }
  };

  const navItems: Array<{ id: SettingsTab; label: string; icon: React.ReactNode }> = [
    { id: 'general', label: 'General', icon: <Sliders className="h-4 w-4" /> },
    { id: 'appearance', label: 'Appearance', icon: <Sliders className="h-4 w-4" /> },
    { id: 'editor', label: 'Editor', icon: <FileText className="h-4 w-4" /> },
    { id: 'privacy', label: 'Privacy', icon: <Shield className="h-4 w-4" /> },
    { id: 'storage', label: 'Storage', icon: <HardDrive className="h-4 w-4" /> },
    { id: 'data', label: 'Data Management', icon: <Download className="h-4 w-4" /> },
    { id: 'shortcuts', label: 'Shortcuts', icon: <Keyboard className="h-4 w-4" /> },
  ];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl p-0 overflow-hidden">
        <div className="flex flex-col md:flex-row h-[82vh] max-h-[760px]">
          {/* Left Settings Nav */}
          <div className="border-b md:border-b-0 md:border-r bg-muted/20 p-3 md:w-52 shrink-0 overflow-x-auto">
            <DialogHeader className="mb-3 px-2">
              <DialogTitle className="text-base">Settings</DialogTitle>
            </DialogHeader>
            <nav className="flex md:flex-col gap-1">
              {navItems.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`flex items-center gap-2 rounded-md px-2.5 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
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

          {/* Right Settings Content */}
          <div className="flex-1 overflow-y-auto p-5 space-y-5 text-sm">
            {tab === 'general' && (
              <div className="space-y-4">
                <h3 className="text-base font-semibold">General</h3>
                <SettingRow
                  label="Default opening page"
                  description="Choose which note opens after unlocking."
                >
                  <select
                    value={settings.defaultOpeningPage}
                    onChange={(e) =>
                      void onUpdateSettings({
                        ...settings,
                        defaultOpeningPage: e.target.value as WorkspaceSettings['defaultOpeningPage'],
                      })
                    }
                    className="h-8 rounded border bg-background px-2 text-xs"
                  >
                    <option value="last">Last viewed note</option>
                    <option value="daily">Today’s daily note</option>
                    <option value="recent">Most recently modified note</option>
                  </select>
                </SettingRow>

                <SettingRow
                  label="Quick capture destination"
                  description="Target section for one-click Quick Note capture."
                >
                  <select
                    value={settings.quickCaptureSectionId ?? ''}
                    onChange={(e) =>
                      void onUpdateSettings({
                        ...settings,
                        quickCaptureSectionId: e.target.value || null,
                      })
                    }
                    className="h-8 rounded border bg-background px-2 text-xs"
                  >
                    <option value="">First available (Inbox)</option>
                    {activeSections.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.icon} {s.name}
                      </option>
                    ))}
                  </select>
                </SettingRow>

                <SettingRow
                  label="Backup reminder interval"
                  description="Show a dismissible reminder banner if no backup has been exported."
                >
                  <select
                    value={settings.backupReminderDays}
                    onChange={(e) =>
                      void onUpdateSettings({
                        ...settings,
                        backupReminderDays: Number(e.target.value),
                      })
                    }
                    className="h-8 rounded border bg-background px-2 text-xs"
                  >
                    <option value={3}>Every 3 days</option>
                    <option value={7}>Every 7 days</option>
                    <option value={14}>Every 14 days</option>
                    <option value={30}>Every 30 days</option>
                  </select>
                </SettingRow>

                <div className="rounded-md border bg-muted/20 p-3.5 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Smartphone className="h-4 w-4 text-muted-foreground" />
                      <div>
                        <div className="text-xs font-medium">
                          Install App (Progressive Web App)
                        </div>
                        <div className="text-[11px] text-muted-foreground">
                          Install Knowledge Workspace on your desktop or mobile home screen for offline access.
                        </div>
                      </div>
                    </div>

                    {isPwaInstalled ? (
                      <Badge variant="default" className="text-[11px]">
                        Installed
                      </Badge>
                    ) : canInstallPwa && onInstallPwa ? (
                      <Button
                        type="button"
                        size="sm"
                        onClick={() => void onInstallPwa()}
                      >
                        <Download className="h-3.5 w-3.5" />
                        Install App
                      </Button>
                    ) : (
                      <Badge variant="outline" className="text-[11px]">
                        Browser Menu Required
                      </Badge>
                    )}
                  </div>

                  {!isPwaInstalled && !canInstallPwa && (
                    <p className="text-[11px] text-muted-foreground leading-relaxed">
                      One-click install appears automatically in Chrome/Edge on the live
                      HTTPS build (not in local dev mode). On iOS Safari, tap{' '}
                      <strong>Share → Add to Home Screen</strong>; on Android Chrome/Edge,
                      tap <strong>⋮ → Install app</strong>.
                    </p>
                  )}
                </div>
              </div>
            )}

            {tab === 'appearance' && (
              <div className="space-y-4">
                <h3 className="text-base font-semibold">Appearance</h3>
                <SettingRow label="Theme" description="Light, Dark, or follow system.">
                  <select
                    value={settings.theme}
                    onChange={(e) =>
                      void onUpdateSettings({
                        ...settings,
                        theme: e.target.value as WorkspaceSettings['theme'],
                      })
                    }
                    className="h-8 rounded border bg-background px-2 text-xs"
                  >
                    <option value="system">System</option>
                    <option value="light">Light</option>
                    <option value="dark">Dark</option>
                  </select>
                </SettingRow>

                <SettingRow label="UI font size" description="Controls navigation and panels.">
                  <select
                    value={settings.uiFontSize}
                    onChange={(e) =>
                      void onUpdateSettings({
                        ...settings,
                        uiFontSize: e.target.value as WorkspaceSettings['uiFontSize'],
                      })
                    }
                    className="h-8 rounded border bg-background px-2 text-xs"
                  >
                    <option value="sm">Small</option>
                    <option value="md">Medium</option>
                    <option value="lg">Large</option>
                  </select>
                </SettingRow>

                <SettingRow label="Editor font size" description="Controls note body readability.">
                  <select
                    value={settings.editorFontSize}
                    onChange={(e) =>
                      void onUpdateSettings({
                        ...settings,
                        editorFontSize: e.target.value as WorkspaceSettings['editorFontSize'],
                      })
                    }
                    className="h-8 rounded border bg-background px-2 text-xs"
                  >
                    <option value="sm">Small</option>
                    <option value="md">Medium</option>
                    <option value="lg">Large</option>
                  </select>
                </SettingRow>

                <SettingRow label="Layout density" description="Spacing inside sidebar lists.">
                  <select
                    value={settings.density}
                    onChange={(e) =>
                      void onUpdateSettings({
                        ...settings,
                        density: e.target.value as WorkspaceSettings['density'],
                      })
                    }
                    className="h-8 rounded border bg-background px-2 text-xs"
                  >
                    <option value="comfortable">Comfortable</option>
                    <option value="compact">Compact</option>
                  </select>
                </SettingRow>

                <SettingRow
                  label="Sidebar width (px)"
                  description="Adjust desktop sidebar width (220–420px)."
                >
                  <Input
                    type="number"
                    min={220}
                    max={420}
                    value={settings.sidebarWidth}
                    onChange={(e) =>
                      void onUpdateSettings({
                        ...settings,
                        sidebarWidth: Math.min(420, Math.max(220, Number(e.target.value) || 280)),
                      })
                    }
                    className="h-8 w-24 text-xs"
                  />
                </SettingRow>
              </div>
            )}

            {tab === 'editor' && (
              <div className="space-y-4">
                <h3 className="text-base font-semibold">Editor</h3>
                <SettingRow label="Editor line width" description="Maximum reading width.">
                  <select
                    value={settings.editorWidth}
                    onChange={(e) =>
                      void onUpdateSettings({
                        ...settings,
                        editorWidth: e.target.value as WorkspaceSettings['editorWidth'],
                      })
                    }
                    className="h-8 rounded border bg-background px-2 text-xs"
                  >
                    <option value="narrow">Narrow (670px)</option>
                    <option value="medium">Medium (768px)</option>
                    <option value="wide">Wide (1024px)</option>
                  </select>
                </SettingRow>

                <SettingRow label="Spellcheck" description="Browser native spellchecking in editor.">
                  <Switch
                    checked={settings.spellcheck}
                    onCheckedChange={(v) =>
                      void onUpdateSettings({ ...settings, spellcheck: v })
                    }
                  />
                </SettingRow>

                <SettingRow label="Auto-save interval" description="Debounce delay while typing.">
                  <select
                    value={settings.autoSaveMs}
                    onChange={(e) =>
                      void onUpdateSettings({
                        ...settings,
                        autoSaveMs: Number(e.target.value),
                      })
                    }
                    className="h-8 rounded border bg-background px-2 text-xs"
                  >
                    <option value={500}>Fast (500 ms)</option>
                    <option value={900}>Balanced (900 ms)</option>
                    <option value={2000}>Relaxed (2 s)</option>
                  </select>
                </SettingRow>

                <SettingRow
                  label="Distraction-free mode"
                  description="Hide sidebar & outline panels when focusing."
                >
                  <Switch
                    checked={settings.distractionFree}
                    onCheckedChange={(v) =>
                      void onUpdateSettings({ ...settings, distractionFree: v })
                    }
                  />
                </SettingRow>

                <SettingRow
                  label="Open outline panel by default"
                  description="Show Table of Contents / Links panel on startup."
                >
                  <Switch
                    checked={settings.outlineDefaultOpen}
                    onCheckedChange={(v) =>
                      void onUpdateSettings({ ...settings, outlineDefaultOpen: v })
                    }
                  />
                </SettingRow>
              </div>
            )}

            {tab === 'privacy' && (
              <div className="space-y-5">
                <div className="flex items-center justify-between">
                  <h3 className="text-base font-semibold">Privacy & Encryption</h3>
                  <Button type="button" variant="destructive" size="sm" onClick={onLockWorkspace}>
                    <Lock className="h-3.5 w-3.5" />
                    Lock Workspace Now
                  </Button>
                </div>

                <SettingRow
                  label="Auto-lock inactivity timeout"
                  description="Automatically lock and wipe keys & search index from memory."
                >
                  <select
                    value={settings.autoLockMinutes}
                    onChange={(e) =>
                      void onUpdateSettings({
                        ...settings,
                        autoLockMinutes: Number(e.target.value),
                      })
                    }
                    className="h-8 rounded border bg-background px-2 text-xs"
                  >
                    <option value={5}>5 minutes</option>
                    <option value={15}>15 minutes</option>
                    <option value={30}>30 minutes</option>
                    <option value={60}>1 hour</option>
                    <option value={0}>Never (manual lock only)</option>
                  </select>
                </SettingRow>

                <form
                  onSubmit={handleChangePassword}
                  className="rounded-md border p-4 space-y-3 bg-muted/20"
                >
                  <div className="font-medium text-sm">Change Workspace Password</div>
                  <p className="text-xs text-muted-foreground">
                    Re-encrypts all records atomically using a temporary recovery snapshot
                    so an interrupted password change cannot corrupt your data.
                  </p>
                  <div className="grid gap-2 sm:grid-cols-3">
                    <Input
                      type="password"
                      placeholder="Current password"
                      value={currentPwd}
                      onChange={(e) => setCurrentPwd(e.target.value)}
                      disabled={pwdBusy}
                    />
                    <Input
                      type="password"
                      placeholder="New password (min 6)"
                      value={newPwd}
                      onChange={(e) => setNewPwd(e.target.value)}
                      disabled={pwdBusy}
                    />
                    <Input
                      type="password"
                      placeholder="Confirm new password"
                      value={confirmPwd}
                      onChange={(e) => setConfirmPwd(e.target.value)}
                      disabled={pwdBusy}
                    />
                  </div>
                  {pwdMessage && (
                    <div
                      className={`text-xs ${
                        pwdMessage.type === 'ok' ? 'text-emerald-600 dark:text-emerald-400' : 'text-destructive'
                      }`}
                    >
                      {pwdMessage.text}
                    </div>
                  )}
                  <Button type="submit" size="sm" disabled={pwdBusy}>
                    {pwdBusy ? 'Re-encrypting…' : 'Update Password'}
                  </Button>
                </form>

                <div className="rounded-md border bg-muted/30 p-3.5 text-xs text-muted-foreground space-y-1.5">
                  <div className="font-semibold text-foreground">
                    Encryption Architecture & Limitations
                  </div>
                  <ul className="list-disc pl-4 space-y-1">
                    <li>
                      Key derivation: <strong>PBKDF2 (SHA-256, 310,000 iterations)</strong>{' '}
                      with a locally stored random 128-bit salt.
                    </li>
                    <li>
                      Record encryption: <strong>AES-GCM (256-bit)</strong> with unique
                      96-bit IVs per note, section, attachment, revision, and draft.
                    </li>
                    <li>
                      Memory protection: Derived keys and the decrypted MiniSearch index
                      reside in memory only and are cleared immediately upon locking.
                    </li>
                    <li>
                      Limitations: Browser IndexedDB does not protect against an attacker
                      with active XSS/extension access while the workspace is unlocked, and
                      lost passwords cannot be recovered. An independent security review is
                      recommended before making formal cryptographic guarantees.
                    </li>
                  </ul>
                </div>
              </div>
            )}

            {tab === 'storage' && (
              <div className="space-y-4">
                <h3 className="text-base font-semibold">Storage & Reliability</h3>
                {stats && (
                  <div className="grid gap-2.5 sm:grid-cols-3 text-xs">
                    <StatCard label="Sections" value={String(stats.sectionCount)} />
                    <StatCard label="Subsections" value={String(stats.subsectionCount)} />
                    <StatCard label="Active Notes" value={String(stats.noteCount)} />
                    <StatCard label="Attachments" value={String(stats.attachmentCount)} />
                    <StatCard label="Saved Revisions" value={String(stats.revisionCount)} />
                    <StatCard label="DB Schema Version" value={`v${stats.databaseVersion}`} />
                  </div>
                )}

                <div className="rounded-md border p-3.5 space-y-2 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-medium">Storage Usage</span>
                    <span>
                      {formatBytes(stats?.usageBytes)} / {formatBytes(stats?.quotaBytes)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="font-medium">Persistent Storage (Eviction Guard)</span>
                    <div className="flex items-center gap-2">
                      <Badge variant={stats?.isPersisted ? 'default' : 'outline'}>
                        {stats?.isPersisted ? 'Persisted' : 'Best-effort / Unconfirmed'}
                      </Badge>
                      {!stats?.isPersisted && (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="h-6 text-[11px]"
                          onClick={async () => {
                            await requestPersistentStorage();
                            setStats(await workspaceStore.getStorageStats());
                          }}
                        >
                          Request Persist
                        </Button>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="font-medium">Last Successful Backup</span>
                    <span>
                      {stats?.lastBackupAt
                        ? `${new Date(stats.lastBackupAt).toLocaleString()} (${formatRelativeDate(stats.lastBackupAt)})`
                        : 'Never'}
                    </span>
                  </div>
                </div>

                <SettingRow
                  label="Recycle Bin auto-purge retention"
                  description="Automatically permanently delete items after this many days."
                >
                  <select
                    value={settings.recycleBinRetentionDays}
                    onChange={(e) =>
                      void onUpdateSettings({
                        ...settings,
                        recycleBinRetentionDays: Number(e.target.value),
                      })
                    }
                    className="h-8 rounded border bg-background px-2 text-xs"
                  >
                    <option value={7}>7 days</option>
                    <option value={14}>14 days</option>
                    <option value={30}>30 days (default)</option>
                    <option value={90}>90 days</option>
                  </select>
                </SettingRow>

                <div className="flex flex-wrap gap-2">
                  <Button type="button" variant="outline" size="sm" onClick={onOpenRecycleBin}>
                    <Trash2 className="h-3.5 w-3.5" />
                    Manage Recycle Bin ({stats?.deletedCount ?? 0} notes)
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={async () => {
                      const dump = await workspaceStore.exportEmergencyRawDump();
                      triggerFileDownload(
                        dump,
                        `emergency-raw-dump-${Date.now()}.json`,
                        'application/json',
                      );
                    }}
                  >
                    <AlertTriangle className="h-3.5 w-3.5 text-amber-500" />
                    Emergency Raw Encrypted Dump
                  </Button>
                </div>
              </div>
            )}

            {tab === 'data' && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-3">
                  <h3 className="text-base font-semibold">Data Management & Portability</h3>
                  <div className="flex gap-1 rounded-md bg-muted p-1 text-xs">
                    <button
                      type="button"
                      onClick={() => setDataSubTab('export')}
                      className={`rounded px-2.5 py-1 font-medium ${
                        dataSubTab === 'export'
                          ? 'bg-background shadow-sm'
                          : 'text-muted-foreground'
                      }`}
                    >
                      Export Data
                    </button>
                    <button
                      type="button"
                      onClick={() => setDataSubTab('import')}
                      className={`rounded px-2.5 py-1 font-medium ${
                        dataSubTab === 'import'
                          ? 'bg-background shadow-sm'
                          : 'text-muted-foreground'
                      }`}
                    >
                      Import Data
                    </button>
                    <button
                      type="button"
                      onClick={() => setDataSubTab('drive')}
                      className={`rounded px-2.5 py-1 font-medium ${
                        dataSubTab === 'drive'
                          ? 'bg-background shadow-sm'
                          : 'text-muted-foreground'
                      }`}
                    >
                      Google Drive (Optional)
                    </button>
                  </div>
                </div>

                {dataSubTab === 'export' && (
                  <div className="space-y-4">
                    <SelectionTree
                      sections={sections}
                      subsections={subsections}
                      notes={notes}
                      selectedNoteIds={exportSelectedIds}
                      onChangeSelectedNoteIds={setExportSelectedIds}
                    />

                    <div className="rounded-md border bg-muted/20 p-3 space-y-2.5">
                      <div className="text-xs font-semibold">
                        1. Portable Encrypted Backup (.knowledgebackup)
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <Input
                          type="password"
                          placeholder="Backup encryption password (min 4 chars)"
                          value={exportBackupPwd}
                          onChange={(e) => setExportBackupPwd(e.target.value)}
                          className="h-8 flex-1 min-w-[200px] text-xs"
                        />
                        <Button
                          type="button"
                          size="sm"
                          onClick={() => void handleExport('knowledgebackup')}
                        >
                          <Download className="h-3.5 w-3.5" />
                          Export .knowledgebackup
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => void handleShareBackup()}
                          title="Send encrypted backup directly to Google Drive, Files, or other apps"
                        >
                          <Share2 className="h-3.5 w-3.5" />
                          Share
                        </Button>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => void handleExport('zip')}
                      >
                        <Download className="h-3.5 w-3.5" />
                        Export Markdown ZIP
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => void handleExport('json')}
                      >
                        <FileJson className="h-3.5 w-3.5" />
                        Export Structured JSON
                      </Button>
                      {activeNote && (
                        <>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={onExportActiveMarkdown}
                          >
                            <FileText className="h-3.5 w-3.5" />
                            Current Note (.md)
                          </Button>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={onPrintActivePdf}
                          >
                            <Printer className="h-3.5 w-3.5" />
                            Print / Save PDF
                          </Button>
                        </>
                      )}
                    </div>

                    {exportStatus && (
                      <div className="rounded border bg-accent/40 px-3 py-2 text-xs">
                        {exportStatus}
                      </div>
                    )}

                    <p className="text-[11px] text-muted-foreground">
                      Markdown portability note: Standard Markdown preserves headings,
                      tables, code blocks, checklists, LaTeX math, links, and images;
                      editor-specific highlight marks, custom callout styles, and toggle
                      states degrade to standard GitHub/HTML blocks (`&gt; [!NOTE]`,
                      `&lt;details&gt;`).
                    </p>
                  </div>
                )}

                {dataSubTab === 'import' && (
                  <div className="space-y-4">
                    <div className="flex flex-wrap gap-2">
                      <input
                        ref={importBackupInputRef}
                        type="file"
                        accept=".knowledgebackup,application/json"
                        className="hidden"
                        onChange={async (e) => {
                          const f = e.target.files?.[0];
                          e.target.value = '';
                          if (!f) return;
                          setPendingBackupFileName(f.name);
                          setPendingBackupRaw(await f.text());
                          setInspectedBackup(null);
                          setInspectedMdPayload(null);
                          setImportSummary(null);
                          setImportError(null);
                        }}
                      />
                      <input
                        ref={importMdInputRef}
                        type="file"
                        accept=".md,text/markdown"
                        multiple
                        className="hidden"
                        onChange={async (e) => {
                          const files = e.target.files ? Array.from(e.target.files) : [];
                          e.target.value = '';
                          if (files.length === 0) return;
                          const targetSec = mdTargetSectionId || activeSections[0]?.id;
                          if (!targetSec) return;
                          const payload = await parseImportedMarkdownFiles(
                            files,
                            targetSec,
                          );
                          setPendingBackupRaw(null);
                          setInspectedBackup(null);
                          setInspectedMdPayload(payload);
                          setImportSelectedIds(new Set(payload.notes.map((n) => n.id)));
                          setImportSummary(null);
                          setImportError(null);
                        }}
                      />
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => importBackupInputRef.current?.click()}
                      >
                        <Upload className="h-3.5 w-3.5" />
                        Select .knowledgebackup
                      </Button>

                      <div className="flex items-center gap-1.5">
                        <select
                          value={mdTargetSectionId}
                          onChange={(e) => setMdTargetSectionId(e.target.value)}
                          className="h-8 rounded border bg-background px-2 text-xs"
                          aria-label="Target section for Markdown import"
                        >
                          {activeSections.map((s) => (
                            <option key={s.id} value={s.id}>
                              Into: {s.name}
                            </option>
                          ))}
                        </select>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => importMdInputRef.current?.click()}
                        >
                          <Upload className="h-3.5 w-3.5" />
                          Import .md Files
                        </Button>
                      </div>
                    </div>

                    {pendingBackupRaw && !inspectedBackup && (
                      <form
                        onSubmit={handleVerifyBackupFile}
                        className="rounded-md border bg-muted/20 p-3 space-y-2"
                      >
                        <div className="text-xs font-medium">
                          Verify & Decrypt: {pendingBackupFileName}
                        </div>
                        <div className="flex gap-2">
                          <Input
                            type="password"
                            placeholder="Backup file password"
                            value={importBackupPwd}
                            onChange={(e) => setImportBackupPwd(e.target.value)}
                            className="h-8 text-xs"
                          />
                          <Button type="submit" size="sm">
                            Verify Backup
                          </Button>
                        </div>
                      </form>
                    )}

                    {importError && (
                      <div className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
                        {importError}
                      </div>
                    )}

                    {inspectedBackup && (
                      <div className="rounded-md border bg-emerald-500/5 p-3 text-xs space-y-1">
                        <div className="flex items-center gap-1.5 font-semibold text-emerald-600 dark:text-emerald-400">
                          <CheckCircle2 className="h-4 w-4" />
                          Backup Verified (Format v{inspectedBackup.envelope.formatVersion}, SHA-256 OK)
                        </div>
                        <div className="text-muted-foreground">
                          Created: {new Date(inspectedBackup.envelope.createdAt).toLocaleString()} ·{' '}
                          {inspectedBackup.envelope.manifest.sectionCount} sections,{' '}
                          {inspectedBackup.envelope.manifest.noteCount} notes,{' '}
                          {inspectedBackup.envelope.manifest.attachmentCount} attachments
                        </div>
                      </div>
                    )}

                    {activeImportPayload && (
                      <div className="space-y-3">
                        <SelectionTree
                          sections={
                            activeImportPayload.sections.length > 0
                              ? activeImportPayload.sections
                              : activeSections.filter((s) => s.id === mdTargetSectionId)
                          }
                          subsections={activeImportPayload.subsections}
                          notes={activeImportPayload.notes}
                          selectedNoteIds={importSelectedIds}
                          onChangeSelectedNoteIds={setImportSelectedIds}
                        />

                        {identicalSkipCount > 0 && (
                          <div className="text-xs text-muted-foreground">
                            {identicalSkipCount} identical note(s) will be skipped automatically.
                          </div>
                        )}

                        {importConflicts.length > 0 && (
                          <div className="rounded-md border border-amber-500/40 bg-amber-500/5 p-3 space-y-3">
                            <div className="text-xs font-semibold text-amber-600 dark:text-amber-400">
                              {importConflicts.length} Conflict(s) Detected — Choose Resolution:
                            </div>
                            <div className="space-y-2 max-h-56 overflow-y-auto">
                              {importConflicts.map((conf) => (
                                <div
                                  key={conf.importedNote.id}
                                  className="rounded border bg-background p-2.5 text-xs space-y-2"
                                >
                                  <div className="flex flex-wrap items-center justify-between gap-2">
                                    <span className="font-semibold">
                                      {conf.importedNote.title}
                                    </span>
                                    <select
                                      value={conf.decision}
                                      onChange={(e) => {
                                        const dec = e.target.value as ConflictDecision;
                                        setImportConflicts((prev) =>
                                          prev.map((item) =>
                                            item.importedNote.id === conf.importedNote.id
                                              ? { ...item, decision: dec }
                                              : item,
                                          ),
                                        );
                                      }}
                                      className="h-7 rounded border bg-background px-2 text-xs"
                                    >
                                      <option value="keep-existing">Keep existing</option>
                                      <option value="replace">Replace with imported</option>
                                      <option value="keep-both">Keep both</option>
                                    </select>
                                  </div>
                                  <div className="grid gap-2 sm:grid-cols-2">
                                    <div className="rounded bg-muted/40 p-2">
                                      <div className="font-medium text-[10px] uppercase text-muted-foreground">
                                        Existing ({new Date(conf.existingNote.updatedAt).toLocaleString()})
                                      </div>
                                      <div className="mt-1 line-clamp-3 text-[11px]">
                                        {conf.existingNote.contentText || '(empty)'}
                                      </div>
                                    </div>
                                    <div className="rounded bg-muted/40 p-2">
                                      <div className="font-medium text-[10px] uppercase text-muted-foreground">
                                        Imported ({new Date(conf.importedNote.updatedAt).toLocaleString()})
                                      </div>
                                      <div className="mt-1 line-clamp-3 text-[11px]">
                                        {conf.importedNote.contentText || '(empty)'}
                                      </div>
                                    </div>
                                  </div>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}

                        <div className="flex flex-wrap items-center gap-2">
                          <Button
                            type="button"
                            size="sm"
                            disabled={importSelectedIds.size === 0}
                            onClick={() => void handleRunSelectiveImport()}
                          >
                            Import Selected ({importSelectedIds.size} notes)
                          </Button>

                          {inspectedBackup && !confirmFullRestore && (
                            <Button
                              type="button"
                              variant="destructive"
                              size="sm"
                              onClick={() => setConfirmFullRestore(true)}
                            >
                              Replace Entire Workspace with Backup
                            </Button>
                          )}
                          {inspectedBackup && confirmFullRestore && (
                            <div className="flex items-center gap-2">
                              <span className="text-xs text-destructive font-medium">
                                Overwrite all local data?
                              </span>
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() => setConfirmFullRestore(false)}
                              >
                                Cancel
                              </Button>
                              <Button
                                type="button"
                                variant="destructive"
                                size="sm"
                                onClick={() => void handleFullWorkspaceRestore()}
                              >
                                Confirm Full Replace
                              </Button>
                            </div>
                          )}
                        </div>
                      </div>
                    )}

                    {importSummary && (
                      <div className="rounded-md border bg-emerald-500/10 p-3 text-xs space-y-1">
                        <div className="font-semibold">Import Complete</div>
                        <div>
                          Created {importSummary.createdSections} sections,{' '}
                          {importSummary.createdSubsections} subsections · Imported{' '}
                          {importSummary.importedNotes} new notes, replaced{' '}
                          {importSummary.replacedNotes}, duplicated{' '}
                          {importSummary.duplicatedNotes}, skipped{' '}
                          {importSummary.skippedIdentical + importSummary.skippedByUser} ·{' '}
                          {importSummary.importedAttachments} attachments.
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {dataSubTab === 'drive' && (
                  <div className="space-y-4">
                    <div className="rounded-md border bg-muted/20 p-3.5 text-xs space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <div className="font-semibold flex items-center gap-1.5">
                          <Cloud className="h-4 w-4" />
                          Sign in with Google & Connect Google Drive
                        </div>
                        {driveToken && (
                          <Badge variant="default" className="text-[10px]">
                            Connected
                          </Badge>
                        )}
                      </div>
                      <p className="text-muted-foreground">
                        Sign in with Google to grant permission for{' '}
                        <code>drive.file</code> (only files created or opened by this app)
                        and connect your Google Drive directly. Backups are encrypted
                        locally as <code>.knowledgebackup</code> before upload.
                      </p>
                      <div className="space-y-2">
                        {(!hasEnvGoogleClientId() || showCustomClientId) && (
                          <div className="space-y-1">
                            <label className="text-[11px] font-medium text-foreground">
                              Google OAuth 2.0 Client ID (Web Application)
                            </label>
                            <Input
                              placeholder="xxxx.apps.googleusercontent.com"
                              value={settings.googleDriveClientId ?? ''}
                              onChange={(e) =>
                                void onUpdateSettings({
                                  ...settings,
                                  googleDriveClientId: e.target.value,
                                })
                              }
                              className="h-8 w-full text-xs"
                            />
                          </div>
                        )}

                        <div className="flex flex-wrap items-center gap-2">
                          {!driveToken ? (
                            <Button
                              type="button"
                              size="sm"
                              disabled={
                                driveBusy ||
                                !getEffectiveGoogleClientId(settings.googleDriveClientId)
                              }
                              onClick={() => void handleDriveSignIn()}
                            >
                              <Cloud className="h-3.5 w-3.5" />
                              Sign in with Google
                            </Button>
                          ) : (
                            <>
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                disabled={driveBusy}
                                onClick={() => void handleDriveSignIn()}
                              >
                                <RefreshCw className="h-3.5 w-3.5" /> Refresh
                              </Button>
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                disabled={driveBusy}
                                onClick={handleDriveSignOut}
                              >
                                Disconnect
                              </Button>
                            </>
                          )}
                          {hasEnvGoogleClientId() && (
                            <button
                              type="button"
                              onClick={() => setShowCustomClientId((v) => !v)}
                              className="ml-auto text-[11px] text-muted-foreground underline hover:text-foreground"
                            >
                              {showCustomClientId
                                ? 'Hide custom Client ID'
                                : 'Use custom Client ID'}
                            </button>
                          )}
                        </div>
                        {!getEffectiveGoogleClientId(settings.googleDriveClientId) && (
                          <p className="text-[11px] text-muted-foreground">
                            In Google Cloud Console → Credentials → Create OAuth Client ID
                            (Web application), add{' '}
                            <code>{window.location.origin}</code> under Authorized
                            JavaScript origins, then paste the Client ID above (or set{' '}
                            <code>VITE_GOOGLE_CLIENT_ID</code> in GitHub repository variables).
                          </p>
                        )}
                      </div>

                      {driveProfile && (
                        <div className="flex items-center gap-2 rounded border bg-background px-2.5 py-2">
                          {driveProfile.picture && (
                            <img
                              src={driveProfile.picture}
                              alt=""
                              className="h-6 w-6 rounded-full"
                            />
                          )}
                          <div className="min-w-0">
                            <div className="font-medium truncate">
                              {driveProfile.name || driveProfile.email}
                            </div>
                            <div className="text-[11px] text-muted-foreground truncate">
                              {driveProfile.email} · Google Drive connected
                            </div>
                          </div>
                        </div>
                      )}
                    </div>

                    {driveToken && (
                      <div className="space-y-3">
                        <div className="flex flex-wrap gap-2 items-center">
                          <Input
                            type="password"
                            placeholder="Backup encryption password (min 4)"
                            value={drivePwd}
                            onChange={(e) => setDrivePwd(e.target.value)}
                            className="h-8 flex-1 min-w-[200px] text-xs"
                          />
                          <Button
                            type="button"
                            size="sm"
                            disabled={driveBusy}
                            onClick={() => void handleDriveUpload()}
                          >
                            <Upload className="h-3.5 w-3.5" />
                            Upload Encrypted Backup
                          </Button>
                        </div>

                        <div className="rounded-md border divide-y max-h-56 overflow-y-auto">
                          {driveFiles.map((f) => (
                            <div
                              key={f.id}
                              className="flex items-center justify-between px-3 py-2 text-xs"
                            >
                              <div className="min-w-0">
                                <div className="truncate font-medium">{f.name}</div>
                                <div className="text-muted-foreground">
                                  {new Date(f.modifiedTime).toLocaleString()}
                                  {f.appProperties?.deviceId
                                    ? ` · Device ${f.appProperties.deviceId.slice(0, 8)}`
                                    : ''}
                                  {f.appProperties?.noteCount
                                    ? ` · ${f.appProperties.noteCount} notes`
                                    : ''}
                                </div>
                              </div>
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                disabled={driveBusy}
                                onClick={() => void handleDriveDownload(f)}
                              >
                                <Download className="h-3.5 w-3.5" />
                                Download & Inspect
                              </Button>
                            </div>
                          ))}
                          {driveFiles.length === 0 && (
                            <div className="p-4 text-center text-xs text-muted-foreground">
                              No <code>.knowledgebackup</code> files uploaded by this app yet.
                            </div>
                          )}
                        </div>
                      </div>
                    )}

                    {driveStatus && (
                      <div className="rounded border bg-accent/40 px-3 py-2 text-xs">
                        {driveStatus}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {tab === 'shortcuts' && (
              <div className="space-y-4">
                <h3 className="text-base font-semibold">Keyboard Shortcuts</h3>
                <div className="divide-y rounded-md border text-xs">
                  {[
                    ['Ctrl+K / Cmd+K', 'Open Global Search'],
                    ['Ctrl+N / Cmd+N', 'Create New Note'],
                    ['Ctrl+/ / Cmd+/', 'Toggle Left Sidebar'],
                    ['Ctrl+L / Cmd+L', 'Lock Workspace Immediately'],
                    ['Ctrl+P / Cmd+P', 'Print / Export Current Note as PDF'],
                    ['[[', 'Insert Internal Note Link (in editor)'],
                    ['$...$ / $$', 'Insert Inline or Block Math Equation'],
                    ['# / ## / ###', 'Markdown Heading Shortcuts'],
                    ['**text** / *text* / `code`', 'Markdown Inline Shortcuts'],
                  ].map(([key, desc]) => (
                    <div
                      key={key}
                      className="flex items-center justify-between px-3 py-2.5"
                    >
                      <span>{desc}</span>
                      <kbd className="rounded border bg-muted px-2 py-0.5 font-mono text-[11px]">
                        {key}
                      </kbd>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
};

function SettingRow({
  label,
  description,
  children,
}: {
  label: string;
  description: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border px-3.5 py-2.5">
      <div>
        <div className="text-xs font-medium">{label}</div>
        <div className="text-[11px] text-muted-foreground">{description}</div>
      </div>
      {children}
    </div>
  );
}

function StatCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-md border bg-muted/20 px-3 py-2">
      <div className="text-[11px] text-muted-foreground">{label}</div>
      <div className="text-base font-semibold">{value}</div>
    </div>
  );
}
