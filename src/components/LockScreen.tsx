import React, { useRef, useState } from 'react';
import { BookOpen, Cloud, Lock, ShieldCheck, Upload } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { inspectEncryptedBackup } from '@/lib/backup';
import { workspaceStore } from '@/lib/db';
import {
  downloadDriveBackup,
  getEffectiveGoogleClientId,
  hasEnvGoogleClientId,
  listDriveBackups,
  requestGoogleAccessToken,
  type DriveBackupFileSummary,
} from '@/lib/gdrive';
import { createDemoSeedData } from '@/lib/templates';

interface LockScreenProps {
  isInitialized: boolean;
  onUnlocked: () => Promise<void>;
}

export const LockScreen: React.FC<LockScreenProps> = ({
  isInitialized,
  onUnlocked,
}) => {
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [includeDemo, setIncludeDemo] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Fresh-workspace restore state (only shown when workspace is not yet initialized)
  const [restoreMode, setRestoreMode] = useState(false);
  const [backupFileText, setBackupFileText] = useState<string | null>(null);
  const [backupFileName, setBackupFileName] = useState<string>('');
  const [backupPassword, setBackupPassword] = useState('');
  const [newWorkspacePassword, setNewWorkspacePassword] = useState('');
  const [driveClientId, setDriveClientId] = useState('');
  const [driveFiles, setDriveFiles] = useState<DriveBackupFileSummary[] | null>(null);
  const [driveToken, setDriveToken] = useState<string | null>(null);
  const [showDriveRestore, setShowDriveRestore] = useState(false);
  const [restoreProgress, setRestoreProgress] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!password) {
      setError('Please enter your workspace password.');
      return;
    }
    setBusy(true);
    try {
      const ok = await workspaceStore.unlock(password);
      if (!ok) {
        setError('Incorrect password. Unable to decrypt workspace.');
        setBusy(false);
        return;
      }
      setPassword('');
      await onUnlocked();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to unlock workspace.');
    } finally {
      setBusy(false);
    }
  };

  const handleSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    setBusy(true);
    try {
      const seed = includeDemo ? await createDemoSeedData() : undefined;
      await workspaceStore.initializeWorkspace(password, seed);
      setPassword('');
      setConfirmPassword('');
      await onUnlocked();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create workspace.');
    } finally {
      setBusy(false);
    }
  };

  const handleFreshRestore = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!backupFileText) {
      setError('Please select a .knowledgebackup file.');
      return;
    }
    if (!backupPassword) {
      setError('Enter the password used to encrypt the backup file.');
      return;
    }
    if (newWorkspacePassword.length < 6) {
      setError('New workspace password must be at least 6 characters.');
      return;
    }
    setBusy(true);
    setRestoreProgress('Decrypting...');
    try {
      const inspected = await inspectEncryptedBackup(
        backupFileText,
        backupPassword,
        (stage) =>
          setRestoreProgress(
            stage === 'decrypting' ? 'Decrypting...' : 'Decompressing...',
          ),
      );
      setRestoreProgress('Restoring notes...');
      await workspaceStore.restoreIntoFreshWorkspace(
        newWorkspacePassword,
        inspected.payload,
      );
      setBackupPassword('');
      setNewWorkspacePassword('');
      await onUnlocked();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Backup restoration failed.');
    } finally {
      setRestoreProgress(null);
      setBusy(false);
    }
  };

  const handleLoadFromGoogleDrive = async () => {
    setError(null);
    setBusy(true);
    try {
      const token = await requestGoogleAccessToken(driveClientId, true);
      setDriveToken(token);
      const files = await listDriveBackups(token);
      setDriveFiles(files);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google Sign-In failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleSelectDriveBackup = async (file: DriveBackupFileSummary) => {
    if (!driveToken) return;
    setError(null);
    setBusy(true);
    try {
      const text = await downloadDriveBackup(driveToken, file.id);
      setBackupFileText(text);
      setBackupFileName(file.name);
      setShowDriveRestore(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to download Drive backup.');
    } finally {
      setBusy(false);
    }
  };

  // Locked existing workspace: strictly minimal screen (no metadata, no counts, no titles)
  if (isInitialized) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background px-4">
        <div className="w-full max-w-sm rounded-lg border bg-card p-6 shadow-sm">
          <div className="mb-6 flex flex-col items-center text-center">
            <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-lg bg-primary text-primary-foreground">
              <BookOpen className="h-6 w-6" />
            </div>
            <h1 className="text-xl font-semibold tracking-tight">
              Knowledge Workspace
            </h1>
          </div>

          <form onSubmit={handleUnlock} className="space-y-4">
            <div>
              <Input
                type="password"
                autoFocus
                autoComplete="current-password"
                placeholder="Enter workspace password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                disabled={busy}
                aria-label="Workspace password"
                className="h-11 sm:h-10"
              />
            </div>

            {error && (
              <div
                role="alert"
                className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive"
              >
                {error}
              </div>
            )}

            <Button type="submit" className="w-full h-11 sm:h-10" disabled={busy}>
              <Lock className="h-4 w-4" />
              {busy ? 'Decrypting…' : 'Unlock Workspace'}
            </Button>
          </form>
        </div>
      </div>
    );
  }

  // First-time local workspace setup (no default password, no public registration)
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4 py-8">
      <div className="w-full max-w-md rounded-lg border bg-card p-6 shadow-sm">
        <div className="mb-5 flex flex-col items-center text-center">
          <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-lg bg-primary text-primary-foreground">
            <BookOpen className="h-6 w-6" />
          </div>
          <h1 className="text-xl font-semibold tracking-tight">
            Knowledge Workspace
          </h1>
          <p className="mt-1 text-xs text-muted-foreground">
            Create your local client-side encrypted workspace or restore from a backup.
          </p>
        </div>

        <div className="mb-4 grid grid-cols-2 gap-1 rounded-md bg-muted p-1 text-xs">
          <button
            type="button"
            onClick={() => {
              setRestoreMode(false);
              setError(null);
            }}
            className={`rounded py-1.5 font-medium transition-colors ${
              !restoreMode
                ? 'bg-background text-foreground shadow-sm'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            New Local Workspace
          </button>
          <button
            type="button"
            onClick={() => {
              setRestoreMode(true);
              setError(null);
            }}
            className={`rounded py-1.5 font-medium transition-colors ${
              restoreMode
                ? 'bg-background text-foreground shadow-sm'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            Restore Backup
          </button>
        </div>

        {!restoreMode ? (
          <form onSubmit={handleSetup} className="space-y-4">
            <div className="space-y-2">
              <label className="text-xs font-medium">Workspace Password</label>
              <Input
                type="password"
                autoFocus
                autoComplete="new-password"
                placeholder="At least 6 characters"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                disabled={busy}
                className="h-11 sm:h-10"
              />
            </div>

            <div className="space-y-2">
              <label className="text-xs font-medium">Confirm Password</label>
              <Input
                type="password"
                autoComplete="new-password"
                placeholder="Re-enter password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                disabled={busy}
                className="h-11 sm:h-10"
              />
            </div>

            <label className="flex items-center gap-2 text-xs text-muted-foreground cursor-pointer">
              <input
                type="checkbox"
                checked={includeDemo}
                onChange={(e) => setIncludeDemo(e.target.checked)}
                className="rounded border-input"
              />
              Include generic starter guide & sample math note
            </label>

            <div className="rounded-md border bg-muted/40 p-3 text-xs text-muted-foreground">
              <div className="flex items-center gap-1.5 font-medium text-foreground">
                <ShieldCheck className="h-3.5 w-3.5" />
                Client-Side Encryption Notice
              </div>
              <p className="mt-1 leading-relaxed">
                Your password derives an AES-GCM key locally via PBKDF2. There is no server
                and no password recovery if forgotten—always keep regular{' '}
                <code>.knowledgebackup</code> exports.
              </p>
            </div>

            {error && (
              <div
                role="alert"
                className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive"
              >
                {error}
              </div>
            )}

            <Button type="submit" className="w-full h-11 sm:h-10" disabled={busy}>
              {busy ? 'Creating Encrypted Workspace…' : 'Create Workspace'}
            </Button>
          </form>
        ) : (
          <form onSubmit={handleFreshRestore} className="space-y-4">
            <div className="space-y-2">
              <input
                ref={fileInputRef}
                type="file"
                accept=".knowledgebackup,application/json"
                className="hidden"
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  e.target.value = '';
                  if (!f) return;
                  setBackupFileName(f.name);
                  setBackupFileText(await f.text());
                }}
              />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <Button
                  type="button"
                  variant="outline"
                  className="w-full h-10 sm:h-9 text-xs"
                  onClick={() => fileInputRef.current?.click()}
                >
                  <Upload className="h-3.5 w-3.5" />
                  {backupFileName || 'Local .knowledgebackup'}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  className="w-full h-10 sm:h-9 text-xs"
                  onClick={() => {
                    if (hasEnvGoogleClientId()) {
                      void handleLoadFromGoogleDrive();
                    } else {
                      setShowDriveRestore((v) => !v);
                    }
                  }}
                  disabled={busy}
                >
                  <Cloud className="h-3.5 w-3.5" />
                  Sign in with Google
                </Button>
              </div>
            </div>

            {showDriveRestore && !hasEnvGoogleClientId() && (
              <div className="rounded-md border bg-muted/30 p-3 space-y-2">
                <label className="text-[11px] font-medium block">
                  Google OAuth Client ID
                </label>
                <div className="flex gap-1.5">
                  <Input
                    value={driveClientId}
                    onChange={(e) => setDriveClientId(e.target.value)}
                    placeholder="xxxx.apps.googleusercontent.com"
                    className="h-10 sm:h-8 text-xs"
                  />
                  <Button
                    type="button"
                    size="sm"
                    className="h-10 sm:h-8 shrink-0"
                    disabled={busy || !getEffectiveGoogleClientId(driveClientId)}
                    onClick={() => void handleLoadFromGoogleDrive()}
                  >
                    Connect
                  </Button>
                </div>
              </div>
            )}

            {driveFiles && (
              <div className="rounded-md border divide-y max-h-36 overflow-y-auto text-xs">
                {driveFiles.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => void handleSelectDriveBackup(f)}
                    className="flex w-full items-center justify-between px-3 py-2 text-left hover:bg-accent"
                  >
                    <span className="truncate font-medium">{f.name}</span>
                    <span className="ml-2 shrink-0 text-[11px] text-muted-foreground">
                      {new Date(f.modifiedTime).toLocaleDateString()}
                    </span>
                  </button>
                ))}
                {driveFiles.length === 0 && (
                  <div className="p-3 text-center text-muted-foreground">
                    No .knowledgebackup files found in this Google Drive.
                  </div>
                )}
              </div>
            )}

            <div className="space-y-2">
              <label className="text-xs font-medium">Backup File Password</label>
              <Input
                type="password"
                placeholder="Password for this .knowledgebackup"
                value={backupPassword}
                onChange={(e) => setBackupPassword(e.target.value)}
                disabled={busy}
                className="h-11 sm:h-10"
              />
            </div>

            <div className="space-y-2">
              <label className="text-xs font-medium">New Local Workspace Password</label>
              <Input
                type="password"
                placeholder="Set password for this browser (min 6 chars)"
                value={newWorkspacePassword}
                onChange={(e) => setNewWorkspacePassword(e.target.value)}
                disabled={busy}
                className="h-11 sm:h-10"
              />
            </div>

            {error && (
              <div
                role="alert"
                className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive"
              >
                {error}
              </div>
            )}

            <Button type="submit" className="w-full h-11 sm:h-10" disabled={busy}>
              {busy ? (restoreProgress ?? 'Verifying & Restoring…') : 'Verify & Restore Workspace'}
            </Button>
          </form>
        )}
      </div>
    </div>
  );
};
