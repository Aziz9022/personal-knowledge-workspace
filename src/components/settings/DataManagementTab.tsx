import React, { useState } from 'react';
import type {
  Note,
  Section,
  Subsection,
  WorkspaceSettings,
} from '@/types/workspace';
import { ExportDataSection } from './ExportDataSection';
import { ImportDataSection } from './ImportDataSection';
import { GoogleDriveSection } from './GoogleDriveSection';

interface DataManagementTabProps {
  dataSubTab: 'export' | 'import' | 'drive';
  onChangeDataSubTab: (tab: 'export' | 'import' | 'drive') => void;
  settings: WorkspaceSettings;
  sections: Section[];
  activeSections: Section[];
  subsections: Subsection[];
  notes: Note[];
  activeNote: Note | null;
  exportSelectedIds: Set<string>;
  onChangeExportSelectedIds: (next: Set<string>) => void;
  onUpdateSettings: (next: WorkspaceSettings) => Promise<void>;
  onRefreshStats: () => Promise<void>;
  onWorkspaceMutated: () => Promise<void>;
  onExportActiveMarkdown: () => void;
  onPrintActivePdf: () => void;
}

export const DataManagementTab: React.FC<DataManagementTabProps> = ({
  dataSubTab,
  onChangeDataSubTab,
  settings,
  sections,
  activeSections,
  subsections,
  notes,
  activeNote,
  exportSelectedIds,
  onChangeExportSelectedIds,
  onUpdateSettings,
  onRefreshStats,
  onWorkspaceMutated,
  onExportActiveMarkdown,
  onPrintActivePdf,
}) => {
  const [pendingBackupRaw, setPendingBackupRaw] = useState<string | null>(null);
  const [pendingBackupFileName, setPendingBackupFileName] = useState('');
  const [driveDownloadedHint, setDriveDownloadedHint] = useState<string | null>(null);

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center sm:justify-between gap-2 border-b pb-3 pr-0 sm:pr-10">
        <h3 className="text-base font-semibold pr-10 sm:pr-0">Data Management & Portability</h3>
        <div className="grid grid-cols-3 sm:flex gap-1 rounded-md bg-muted p-1 text-xs w-full sm:w-auto">
          {(
            [
              ['export', 'Export', 'Export Data'],
              ['import', 'Import', 'Import Data'],
              ['drive', 'Drive', 'Google Drive (Optional)'],
            ] as const
          ).map(([id, shortLabel, fullLabel]) => (
            <button
              key={id}
              type="button"
              onClick={() => onChangeDataSubTab(id)}
              className={`rounded px-2 sm:px-2.5 py-1.5 sm:py-1 font-medium text-center truncate ${
                dataSubTab === id
                  ? 'bg-background shadow-sm'
                  : 'text-muted-foreground'
              }`}
            >
              <span className="sm:hidden">{shortLabel}</span>
              <span className="hidden sm:inline">{fullLabel}</span>
            </button>
          ))}
        </div>
      </div>

      {driveDownloadedHint && dataSubTab === 'import' && (
        <div className="rounded border bg-accent/40 px-3 py-2 text-xs">
          {driveDownloadedHint}
        </div>
      )}

      {dataSubTab === 'export' && (
        <ExportDataSection
          sections={sections}
          subsections={subsections}
          notes={notes}
          activeNote={activeNote}
          exportSelectedIds={exportSelectedIds}
          onChangeExportSelectedIds={onChangeExportSelectedIds}
          onRefreshStats={onRefreshStats}
          onWorkspaceMutated={onWorkspaceMutated}
          onExportActiveMarkdown={onExportActiveMarkdown}
          onPrintActivePdf={onPrintActivePdf}
        />
      )}

      {dataSubTab === 'import' && (
        <ImportDataSection
          settings={settings}
          activeSections={activeSections}
          notes={notes}
          pendingBackupRaw={pendingBackupRaw}
          pendingBackupFileName={pendingBackupFileName}
          onPendingBackupChange={(raw, name) => {
            setPendingBackupRaw(raw);
            setPendingBackupFileName(name);
            setDriveDownloadedHint(null);
          }}
          onRefreshStats={onRefreshStats}
          onWorkspaceMutated={onWorkspaceMutated}
        />
      )}

      {dataSubTab === 'drive' && (
        <GoogleDriveSection
          settings={settings}
          onUpdateSettings={onUpdateSettings}
          onWorkspaceMutated={onWorkspaceMutated}
          onDownloadedBackup={(raw, fileName, msg) => {
            setPendingBackupRaw(raw);
            setPendingBackupFileName(fileName);
            setDriveDownloadedHint(msg);
            onChangeDataSubTab('import');
          }}
        />
      )}
    </div>
  );
};
