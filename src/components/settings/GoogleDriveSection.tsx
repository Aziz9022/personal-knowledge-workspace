import React, { useState } from 'react';
import { Cloud, Download, RefreshCw, Upload } from 'lucide-react';
import type { WorkspaceSettings } from '@/types/workspace';
import { createEncryptedBackupEnvelope } from '@/lib/backup';
import { workspaceStore } from '@/lib/db';
import { useWorkspaceStore } from '@/store/useWorkspaceStore';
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
} from '@/lib/gdrive';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';

interface GoogleDriveSectionProps {
  settings: WorkspaceSettings;
  onUpdateSettings: (next: WorkspaceSettings) => Promise<void>;
  onWorkspaceMutated: () => Promise<void>;
  onDownloadedBackup: (raw: string, fileName: string, statusMsg: string) => void;
}

export const GoogleDriveSection: React.FC<GoogleDriveSectionProps> = ({
  settings,
  onUpdateSettings,
  onWorkspaceMutated,
  onDownloadedBackup,
}) => {
  const driveToken = useWorkspaceStore((s) => s.driveToken);
  const driveProfile = useWorkspaceStore((s) => s.driveProfile);
  const driveFiles = useWorkspaceStore((s) => s.driveFiles);
  const setDriveSession = useWorkspaceStore((s) => s.setDriveSession);
  const addDriveFile = useWorkspaceStore((s) => s.addDriveFile);
  const clearDriveSession = useWorkspaceStore((s) => s.clearDriveSession);

  const [drivePwd, setDrivePwd] = useState('');
  const [driveStatus, setDriveStatus] = useState<string | null>(null);
  const [driveBusy, setDriveBusy] = useState(false);
  const [showCustomClientId, setShowCustomClientId] = useState(false);

  const handleDriveSignIn = async () => {
    setDriveStatus(null);
    setDriveBusy(true);
    try {
      const token = await requestGoogleAccessToken(
        settings.googleDriveClientId ?? '',
        !driveToken,
      );
      const [profile, files] = await Promise.all([
        fetchGoogleUserProfile(token),
        listDriveBackups(token),
      ]);
      setDriveSession(token, profile, files);
      setDriveStatus(
        `Connected${profile?.email ? ` as ${profile.email}` : ''} (${files.length} backup file(s) found).`,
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
    clearDriveSession();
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
      addDriveFile(uploaded);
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
      onDownloadedBackup(
        raw,
        file.name,
        `Downloaded ${file.name} from Google Drive. Enter its backup password below to verify & import.`,
      );
    } catch (err) {
      setDriveStatus(err instanceof Error ? err.message : 'Download failed.');
    } finally {
      setDriveBusy(false);
    }
  };

  return (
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
          Sign in with Google to grant permission for <code>drive.file</code> (only files
          created or opened by this app) and connect your Google Drive directly. Backups
          are encrypted locally as <code>.knowledgebackup</code> before upload.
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
                  driveBusy || !getEffectiveGoogleClientId(settings.googleDriveClientId)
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
                {showCustomClientId ? 'Hide custom Client ID' : 'Use custom Client ID'}
              </button>
            )}
          </div>
          {!getEffectiveGoogleClientId(settings.googleDriveClientId) && (
            <p className="text-[11px] text-muted-foreground">
              In Google Cloud Console → Credentials → Create OAuth Client ID (Web
              application), add <code>{window.location.origin}</code> under Authorized
              JavaScript origins, then paste the Client ID above (or set{' '}
              <code>VITE_GOOGLE_CLIENT_ID</code> in GitHub repository variables).
            </p>
          )}
        </div>

        {driveProfile && (
          <div className="flex items-center gap-2 rounded border bg-background px-2.5 py-2">
            {driveProfile.picture && (
              <img src={driveProfile.picture} alt="" className="h-6 w-6 rounded-full" />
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
          <div className="flex flex-col sm:flex-row sm:flex-wrap gap-2 items-stretch sm:items-center">
            <Input
              type="password"
              placeholder="Backup encryption password (min 4)"
              value={drivePwd}
              onChange={(e) => setDrivePwd(e.target.value)}
              className="h-9 sm:h-8 w-full sm:flex-1 min-w-0 text-xs"
            />
            <Button
              type="button"
              size="sm"
              className="w-full sm:w-auto"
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
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-3 py-2 text-xs"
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
                  Import Backup
                </Button>
              </div>
            ))}
            {driveFiles.length === 0 && (
              <div className="p-4 text-center text-xs text-muted-foreground space-y-1">
                <div>No <code>.knowledgebackup</code> files uploaded by this app yet.</div>
                <div className="text-[11px]">
                  Note: <code>drive.file</code> only lists backups uploaded directly via
                  this app. To import a file saved to Drive manually, download it and use{' '}
                  <strong>Import Data → Select .knowledgebackup</strong>.
                </div>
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
  );
};
