import React from 'react';
import { AlertTriangle, RefreshCw, X } from 'lucide-react';
import { Button } from '@/components/ui/button';

interface WorkspaceBannersProps {
  showBackupReminder: boolean;
  lastBackupAt: number | null;
  backupReminderDays: number;
  onBackupNow: () => void;
  onDismissBackupReminder: () => void;

  hasConcurrentConflict: boolean;
  onReloadConflict: () => void;
  onOverwriteConflict: () => void;

  recoveredDraftBanner: string | null;
  onDismissDraftBanner: () => void;

  quotaWarning: string | null;
  onDismissQuotaWarning: () => void;
}

export const WorkspaceBanners: React.FC<WorkspaceBannersProps> = ({
  showBackupReminder,
  lastBackupAt,
  backupReminderDays,
  onBackupNow,
  onDismissBackupReminder,
  hasConcurrentConflict,
  onReloadConflict,
  onOverwriteConflict,
  recoveredDraftBanner,
  onDismissDraftBanner,
  quotaWarning,
  onDismissQuotaWarning,
}) => (
  <>
    {showBackupReminder && (
      <div className="no-print flex items-center justify-between gap-2 border-b bg-amber-500/10 px-3 sm:px-4 py-1.5 text-xs">
        <span className="flex items-center gap-2 min-w-0">
          <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
          <span className="line-clamp-2 sm:line-clamp-none">
            {lastBackupAt
              ? `It has been over ${backupReminderDays} days since your last encrypted backup.`
              : 'Export an encrypted .knowledgebackup regularly — browser storage is not a solo copy.'}
          </span>
        </span>
        <div className="flex items-center gap-1 sm:gap-2 shrink-0">
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-7 text-[11px]"
            onClick={onBackupNow}
          >
            Backup Now
          </Button>
          <button
            type="button"
            onClick={onDismissBackupReminder}
            className="inline-flex h-8 w-8 sm:h-6 sm:w-6 items-center justify-center rounded text-muted-foreground hover:bg-accent hover:text-foreground"
            aria-label="Dismiss backup reminder"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    )}

    {hasConcurrentConflict && (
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
            onClick={onReloadConflict}
          >
            <RefreshCw className="h-3 w-3" />
            Reload Latest
          </Button>
          <Button
            type="button"
            variant="destructive"
            size="sm"
            className="h-7 text-xs"
            onClick={onOverwriteConflict}
          >
            Keep Local Edits (Overwrite)
          </Button>
        </div>
      </div>
    )}

    {recoveredDraftBanner && (
      <div className="no-print flex items-center justify-between border-b bg-blue-500/10 px-4 py-1.5 text-xs text-blue-700 dark:text-blue-300">
        <span>{recoveredDraftBanner}</span>
        <button type="button" onClick={onDismissDraftBanner}>
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    )}

    {quotaWarning && (
      <div className="no-print flex items-center justify-between border-b bg-amber-500/15 px-4 py-1.5 text-xs text-amber-800 dark:text-amber-300">
        <span>{quotaWarning}</span>
        <button type="button" onClick={onDismissQuotaWarning}>
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    )}
  </>
);
