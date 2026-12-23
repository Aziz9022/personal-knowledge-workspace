import React, { useEffect, useRef, useState } from 'react';
import { CheckCircle2, Cloud, Download, RefreshCw, Upload } from 'lucide-react';
import type {
  ConflictDecision,
  ImportNoteConflict,
  Note,
  Section,
  WorkspacePayload,
  WorkspaceSettings,
} from '@/types/workspace';
import {
  detectImportConflicts,
  executeSelectiveImport,
  inspectEncryptedBackup,
  parseImportedMarkdownFiles,
  type BackupInspectionResult,
  type ImportSummary,
} from '@/lib/backup';
import {
  downloadDriveBackup,
  fetchGoogleUserProfile,
  getEffectiveGoogleClientId,
  listDriveBackups,
  requestGoogleAccessToken,
  type DriveBackupFileSummary,
} from '@/lib/gdrive';
import { workspaceStore } from '@/lib/db';
import { useWorkspaceStore } from '@/store/useWorkspaceStore';
import { SelectionTree } from '@/components/SelectionTree';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

interface ImportDataSectionProps {
  settings: WorkspaceSettings;
  activeSections: Section[];
  notes: Note[];
  pendingBackupRaw: string | null;
  pendingBackupFileName: string;
  onPendingBackupChange: (raw: string | null, fileName: string) => void;
  onRefreshStats: () => Promise<void>;
  onWorkspaceMutated: () => Promise<void>;
}

export const ImportDataSection: React.FC<ImportDataSectionProps> = ({
  settings,
  activeSections,
  notes,
  pendingBackupRaw,
  pendingBackupFileName,
  onPendingBackupChange,
  onRefreshStats,
  onWorkspaceMutated,
}) => {
  const driveToken = useWorkspaceStore((s) => s.driveToken);
  const driveFiles = useWorkspaceStore((s) => s.driveFiles);
  const setDriveSession = useWorkspaceStore((s) => s.setDriveSession);

  const importBackupInputRef = useRef<HTMLInputElement>(null);
  const importMdInputRef = useRef<HTMLInputElement>(null);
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
    activeSections[0]?.id ?? '',
  );
  const [confirmFullRestore, setConfirmFullRestore] = useState(false);
  const [showDrivePicker, setShowDrivePicker] = useState(false);
  const [driveBusy, setDriveBusy] = useState(false);
  const [importProgress, setImportProgress] = useState<string | null>(null);

  const activeImportPayload = inspectedBackup?.payload ?? inspectedMdPayload;

  useEffect(() => {
    setInspectedBackup(null);
  }, [pendingBackupRaw]);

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

  const handleConnectDriveForImport = async () => {
    setImportError(null);
    setDriveBusy(true);
    try {
      const token =
        driveToken ??
        (await requestGoogleAccessToken(settings.googleDriveClientId ?? '', true));
      const [profile, files] = await Promise.all([
        fetchGoogleUserProfile(token),
        listDriveBackups(token),
      ]);
      setDriveSession(token, profile, files);
      setShowDrivePicker(true);
    } catch (err) {
      setImportError(
        err instanceof Error ? err.message : 'Google Drive connection failed.',
      );
    } finally {
      setDriveBusy(false);
    }
  };

  const handleLoadDriveFile = async (file: DriveBackupFileSummary) => {
    if (!driveToken) return;
    setImportError(null);
    setDriveBusy(true);
    try {
      const raw = await downloadDriveBackup(driveToken, file.id);
      onPendingBackupChange(raw, file.name);
      setInspectedBackup(null);
      setInspectedMdPayload(null);
      setImportSummary(null);
      setShowDrivePicker(false);
    } catch (err) {
      setImportError(
        err instanceof Error ? err.message : 'Failed to download backup from Drive.',
      );
    } finally {
      setDriveBusy(false);
    }
  };

  const handleVerifyBackupFile = async (e: React.FormEvent) => {
    e.preventDefault();
    setImportError(null);
    setImportSummary(null);
    if (!pendingBackupRaw) return;
    setImportProgress('Decrypting...');
    try {
      const res = await inspectEncryptedBackup(
        pendingBackupRaw,
        importBackupPwd,
        (stage) =>
          setImportProgress(
            stage === 'decrypting' ? 'Decrypting...' : 'Decompressing...',
          ),
      );
      setInspectedBackup(res);
      setInspectedMdPayload(null);
      setImportSelectedIds(new Set(res.payload.notes.map((n) => n.id)));
      const diff = detectImportConflicts(res.payload.notes, notes);
      setImportConflicts(diff.conflicts);
      setIdenticalSkipCount(diff.identical.length);
    } catch (err) {
      setInspectedBackup(null);
      setImportError(
        err instanceof Error ? err.message : 'Backup verification failed.',
      );
    } finally {
      setImportProgress(null);
    }
  };

  const handleRunSelectiveImport = async () => {
    if (!activeImportPayload) return;
    setImportError(null);
    setImportProgress('Restoring notes...');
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
      await onRefreshStats();
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'Import failed.');
    } finally {
      setImportProgress(null);
    }
  };

  const handleFullWorkspaceRestore = async () => {
    if (!inspectedBackup) return;
    setImportError(null);
    setImportProgress('Restoring notes...');
    try {
      await workspaceStore.replaceWorkspaceWithPayload(inspectedBackup.payload);
      setConfirmFullRestore(false);
      await onWorkspaceMutated();
      await onRefreshStats();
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
    } finally {
      setImportProgress(null);
    }
  };

  const hasGoogleClientId = Boolean(
    getEffectiveGoogleClientId(settings.googleDriveClientId),
  );

  return (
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
            onPendingBackupChange(await f.text(), f.name);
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
            const payload = await parseImportedMarkdownFiles(files, targetSec);
            onPendingBackupChange(null, '');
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

        {hasGoogleClientId && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={driveBusy}
            onClick={() => void handleConnectDriveForImport()}
          >
            <Cloud className="h-3.5 w-3.5" />
            {driveBusy ? 'Loading Drive…' : 'Import from Google Drive'}
          </Button>
        )}

        <div className="flex flex-wrap items-center gap-1.5 w-full sm:w-auto min-w-0">
          <select
            value={mdTargetSectionId}
            onChange={(e) => setMdTargetSectionId(e.target.value)}
            className="h-9 sm:h-8 flex-1 sm:flex-none min-w-0 max-w-full rounded border bg-background px-2 text-xs"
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

      {showDrivePicker && driveToken && (
        <div className="rounded-md border bg-muted/20 p-3 space-y-2 text-xs">
          <div className="flex items-center justify-between">
            <span className="font-semibold flex items-center gap-1.5">
              <Cloud className="h-3.5 w-3.5" />
              Google Drive Backups ({driveFiles.length})
            </span>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-7 text-xs"
              disabled={driveBusy}
              onClick={() => void handleConnectDriveForImport()}
            >
              <RefreshCw className="h-3 w-3" />
              Refresh
            </Button>
          </div>
          {driveFiles.length > 0 ? (
            <div className="divide-y rounded border bg-background max-h-44 overflow-y-auto">
              {driveFiles.map((f) => (
                <div
                  key={f.id}
                  className="flex items-center justify-between gap-2 px-3 py-2"
                >
                  <div className="min-w-0">
                    <div className="truncate font-medium">{f.name}</div>
                    <div className="text-[11px] text-muted-foreground">
                      {new Date(f.modifiedTime).toLocaleString()}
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
                    onClick={() => void handleLoadDriveFile(f)}
                  >
                    <Download className="h-3.5 w-3.5" />
                    Load &amp; Verify
                  </Button>
                </div>
              ))}
            </div>
          ) : (
            <div className="text-muted-foreground">
              No app-created <code>.knowledgebackup</code> files found in Google Drive yet.
              Upload one from <strong>Google Drive (Optional)</strong>, or download a
              manually saved file and click <strong>Select .knowledgebackup</strong>.
            </div>
          )}
        </div>
      )}

      {pendingBackupRaw && !inspectedBackup && (
        <form
          onSubmit={handleVerifyBackupFile}
          className="rounded-md border bg-muted/20 p-3 space-y-2"
        >
          <div className="text-xs font-medium">
            Verify & Decrypt: {pendingBackupFileName}
          </div>
          <div className="flex flex-col sm:flex-row gap-2">
            <Input
              type="password"
              placeholder="Backup file password"
              value={importBackupPwd}
              onChange={(e) => setImportBackupPwd(e.target.value)}
              className="h-9 sm:h-8 min-w-0 w-full text-xs"
            />
            <Button
              type="submit"
              size="sm"
              className="w-full sm:w-auto shrink-0"
              disabled={importProgress !== null}
            >
              {importProgress ?? 'Verify Backup'}
            </Button>
          </div>
        </form>
      )}

      {importProgress && (
        <div
          role="status"
          className="rounded-md border bg-muted/40 px-3 py-2 text-xs font-medium text-foreground"
        >
          {importProgress}
        </div>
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
                      <span className="font-semibold">{conf.importedNote.title}</span>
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
              disabled={importSelectedIds.size === 0 || importProgress !== null}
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
                  disabled={importProgress !== null}
                  onClick={() => void handleFullWorkspaceRestore()}
                >
                  {importProgress === 'Restoring notes...'
                    ? 'Restoring notes...'
                    : 'Confirm Full Replace'}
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
  );
};
