import React, { useState } from 'react';
import { Download, FileJson, FileText, Printer, Share2 } from 'lucide-react';
import type { Note, Section, Subsection } from '@/types/workspace';
import {
  buildMarkdownZipBlob,
  buildStructuredJsonString,
  createEncryptedBackupEnvelope,
  filterPayloadBySelection,
  triggerFileDownload,
} from '@/lib/backup';
import { workspaceStore } from '@/lib/db';
import { SelectionTree } from '@/components/SelectionTree';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

interface ExportDataSectionProps {
  sections: Section[];
  subsections: Subsection[];
  notes: Note[];
  activeNote: Note | null;
  exportSelectedIds: Set<string>;
  onChangeExportSelectedIds: (next: Set<string>) => void;
  onRefreshStats: () => Promise<void>;
  onWorkspaceMutated: () => Promise<void>;
  onExportActiveMarkdown: () => void;
  onPrintActivePdf: () => void;
}

export const ExportDataSection: React.FC<ExportDataSectionProps> = ({
  sections,
  subsections,
  notes,
  activeNote,
  exportSelectedIds,
  onChangeExportSelectedIds,
  onRefreshStats,
  onWorkspaceMutated,
  onExportActiveMarkdown,
  onPrintActivePdf,
}) => {
  const [exportBackupPwd, setExportBackupPwd] = useState('');
  const [exportStatus, setExportStatus] = useState<string | null>(null);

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
        await onRefreshStats();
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
        await onRefreshStats();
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

  return (
    <div className="space-y-4">
      <SelectionTree
        sections={sections}
        subsections={subsections}
        notes={notes}
        selectedNoteIds={exportSelectedIds}
        onChangeSelectedNoteIds={onChangeExportSelectedIds}
      />

      <div className="rounded-md border bg-muted/20 p-3 space-y-2.5">
        <div className="text-xs font-semibold">
          1. Portable Encrypted Backup (.knowledgebackup)
        </div>
        <div className="flex flex-col sm:flex-row sm:flex-wrap gap-2">
          <Input
            type="password"
            placeholder="Backup encryption password (min 4 chars)"
            value={exportBackupPwd}
            onChange={(e) => setExportBackupPwd(e.target.value)}
            className="h-9 sm:h-8 w-full sm:flex-1 min-w-0 text-xs"
          />
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              size="sm"
              className="flex-1 sm:flex-none"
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
            <Button type="button" variant="outline" size="sm" onClick={onPrintActivePdf}>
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
        Markdown portability note: Standard Markdown preserves headings, tables, code
        blocks, checklists, LaTeX math, links, and images; editor-specific highlight
        marks, custom callout styles, and toggle states degrade to standard GitHub/HTML
        blocks (`&gt; [!NOTE]`, `&lt;details&gt;`).
      </p>
    </div>
  );
};
