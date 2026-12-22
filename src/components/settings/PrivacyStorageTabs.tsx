import React, { useState } from 'react';
import { AlertTriangle, Lock, Trash2 } from 'lucide-react';
import type { StorageStats, WorkspaceSettings } from '@/types/workspace';
import { requestPersistentStorage, workspaceStore } from '@/lib/db';
import { triggerFileDownload } from '@/lib/backup';
import { formatBytes, formatRelativeDate } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { SettingRow, StatCard } from './SettingsShared';

export const PrivacySettingsTab: React.FC<{
  settings: WorkspaceSettings;
  onUpdateSettings: (next: WorkspaceSettings) => Promise<void>;
  onLockWorkspace: () => void;
}> = ({ settings, onUpdateSettings, onLockWorkspace }) => {
  const [currentPwd, setCurrentPwd] = useState('');
  const [newPwd, setNewPwd] = useState('');
  const [confirmPwd, setConfirmPwd] = useState('');
  const [pwdMessage, setPwdMessage] = useState<{
    type: 'ok' | 'err';
    text: string;
  } | null>(null);
  const [pwdBusy, setPwdBusy] = useState(false);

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

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2 pr-10">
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
          className="h-9 sm:h-8 w-full sm:w-auto rounded border bg-background px-2 text-xs"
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
          Re-encrypts all records atomically using a temporary recovery snapshot so an
          interrupted password change cannot corrupt your data.
        </p>
        <div className="grid gap-2 sm:grid-cols-3">
          <Input
            type="password"
            placeholder="Current password"
            value={currentPwd}
            onChange={(e) => setCurrentPwd(e.target.value)}
            disabled={pwdBusy}
            className="min-w-0 w-full"
          />
          <Input
            type="password"
            placeholder="New password (min 6)"
            value={newPwd}
            onChange={(e) => setNewPwd(e.target.value)}
            disabled={pwdBusy}
            className="min-w-0 w-full"
          />
          <Input
            type="password"
            placeholder="Confirm new password"
            value={confirmPwd}
            onChange={(e) => setConfirmPwd(e.target.value)}
            disabled={pwdBusy}
            className="min-w-0 w-full"
          />
        </div>
        {pwdMessage && (
          <div
            className={`text-xs ${
              pwdMessage.type === 'ok'
                ? 'text-emerald-600 dark:text-emerald-400'
                : 'text-destructive'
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
            Key derivation: <strong>PBKDF2 (SHA-256, 310,000 iterations)</strong> with a
            locally stored random 128-bit salt.
          </li>
          <li>
            Record encryption: <strong>AES-GCM (256-bit)</strong> with unique 96-bit IVs
            per note, section, attachment, revision, and draft.
          </li>
          <li>
            Memory protection: Derived keys and the decrypted MiniSearch index reside in
            memory only and are cleared immediately upon locking.
          </li>
          <li>
            Limitations: Browser IndexedDB does not protect against an attacker with
            active XSS/extension access while the workspace is unlocked, and lost
            passwords cannot be recovered. An independent security review is recommended
            before making formal cryptographic guarantees.
          </li>
        </ul>
      </div>
    </div>
  );
};

export const StorageSettingsTab: React.FC<{
  settings: WorkspaceSettings;
  stats: StorageStats | null;
  onRefreshStats: () => Promise<void>;
  onUpdateSettings: (next: WorkspaceSettings) => Promise<void>;
  onOpenRecycleBin: () => void;
}> = ({
  settings,
  stats,
  onRefreshStats,
  onUpdateSettings,
  onOpenRecycleBin,
}) => (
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
                await onRefreshStats();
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

    <div className="flex flex-col sm:flex-row sm:flex-wrap gap-2">
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="w-full sm:w-auto justify-center"
        onClick={onOpenRecycleBin}
      >
        <Trash2 className="h-3.5 w-3.5" />
        Manage Recycle Bin ({stats?.deletedCount ?? 0} notes)
      </Button>
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="w-full sm:w-auto justify-center"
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
);
