import JSZip from 'jszip';
import type {
  Attachment,
  ConflictDecision,
  EncryptedBackupEnvelope,
  ImportNoteConflict,
  Note,
  NoteRevision,
  SavedSearch,
  Section,
  Subsection,
  WorkspacePayload,
} from '@/types/workspace';
import {
  base64ToBytes,
  bytesToBase64,
  decryptBytes,
  DEFAULT_PBKDF2_ITERATIONS,
  deriveAesGcmKey,
  encryptBytes,
  generateRandomBytes,
  gzipCompress,
  gzipDecompress,
} from './crypto';
import {
  extractPlainTextFromTiptapJson,
  generateId,
  sanitizeFilename,
  sha256Hex,
  sha256HexBytes,
} from './utils';
import {
  markdownToTiptapJson,
  noteRelativePathInZip,
  tiptapJsonToMarkdown,
} from './markdown';
import type { WorkspaceStore } from './db';
import { optimizeTiptapEmbeddedImages } from './media';

export const BACKUP_FORMAT_ID = 'personal-knowledge-workspace-backup';
export const SUPPORTED_BACKUP_VERSION = 2;

export interface BackupInspectionResult {
  envelope: EncryptedBackupEnvelope;
  payload: WorkspacePayload;
  checksumValid: boolean;
}

export interface ImportSummary {
  createdSections: number;
  createdSubsections: number;
  importedNotes: number;
  replacedNotes: number;
  duplicatedNotes: number;
  skippedIdentical: number;
  skippedByUser: number;
  importedAttachments: number;
}

export function filterPayloadBySelection(
  fullPayload: WorkspacePayload,
  selectedNoteIds: Set<string>,
  selectedSectionIds?: Set<string>,
): WorkspacePayload {
  const notes = fullPayload.notes.filter((n) => selectedNoteIds.has(n.id));
  const usedNoteIds = new Set(notes.map((n) => n.id));
  const usedSectionIds = new Set<string>(selectedSectionIds ?? []);
  const usedSubIds = new Set<string>();

  for (const n of notes) {
    usedSectionIds.add(n.sectionId);
    if (n.subsectionId) usedSubIds.add(n.subsectionId);
  }

  return {
    ...fullPayload,
    exportedAt: Date.now(),
    sections: fullPayload.sections.filter((s) => usedSectionIds.has(s.id)),
    subsections: fullPayload.subsections.filter(
      (sub) => usedSubIds.has(sub.id) || usedSectionIds.has(sub.sectionId),
    ),
    notes,
    revisions: fullPayload.revisions.filter((r) => usedNoteIds.has(r.noteId)),
    attachments: fullPayload.attachments.filter((a) => usedNoteIds.has(a.noteId)),
    savedSearches: fullPayload.savedSearches,
    templates: fullPayload.templates,
  };
}

export async function createEncryptedBackupEnvelope(
  payload: WorkspacePayload,
  backupPassword: string,
): Promise<EncryptedBackupEnvelope> {
  if (!backupPassword || backupPassword.length < 4) {
    throw new Error('Backup password must be at least 4 characters.');
  }
  const rawBytes = new TextEncoder().encode(JSON.stringify(payload));
  const sha256Checksum = await sha256HexBytes(rawBytes);
  const compressedBytes = await gzipCompress(rawBytes);
  const salt = generateRandomBytes(16);
  const key = await deriveAesGcmKey(backupPassword, salt, DEFAULT_PBKDF2_ITERATIONS);
  const encrypted = await encryptBytes(compressedBytes, key);

  return {
    format: BACKUP_FORMAT_ID,
    formatVersion: SUPPORTED_BACKUP_VERSION,
    compression: 'gzip',
    appVersion: payload.appVersion,
    createdAt: Date.now(),
    deviceId: payload.deviceId,
    manifest: {
      sectionCount: payload.sections.length,
      subsectionCount: payload.subsections.length,
      noteCount: payload.notes.length,
      attachmentCount: payload.attachments.length,
      revisionCount: payload.revisions.length,
    },
    kdf: {
      algorithm: 'PBKDF2',
      hash: 'SHA-256',
      iterations: DEFAULT_PBKDF2_ITERATIONS,
      saltBase64: bytesToBase64(salt),
    },
    cipher: {
      algorithm: 'AES-GCM',
      ivBase64: encrypted.iv,
    },
    payloadCipherBase64: encrypted.cipher,
    sha256Checksum,
  };
}

export type BackupInspectProgressStage = 'decrypting' | 'decompressing';

export async function inspectEncryptedBackup(
  rawText: string,
  backupPassword: string,
  onProgress?: (stage: BackupInspectProgressStage) => void,
): Promise<BackupInspectionResult> {
  let envelope: EncryptedBackupEnvelope;
  try {
    envelope = JSON.parse(rawText) as EncryptedBackupEnvelope;
  } catch {
    throw new Error('Corrupted backup file: invalid JSON format.');
  }

  if (
    !envelope ||
    envelope.format !== BACKUP_FORMAT_ID ||
    typeof envelope.formatVersion !== 'number' ||
    !envelope.kdf?.saltBase64 ||
    !envelope.cipher?.ivBase64 ||
    !envelope.payloadCipherBase64
  ) {
    throw new Error('Invalid backup file: missing required backup envelope fields.');
  }

  if (envelope.formatVersion !== 1 && envelope.formatVersion !== 2) {
    throw new Error(
      `Incompatible backup version (${envelope.formatVersion}). Supported versions: 1, 2.`,
    );
  }

  onProgress?.('decrypting');
  const salt = base64ToBytes(envelope.kdf.saltBase64);
  const key = await deriveAesGcmKey(
    backupPassword,
    salt,
    envelope.kdf.iterations || DEFAULT_PBKDF2_ITERATIONS,
  );

  let decryptedBytes: Uint8Array;
  try {
    decryptedBytes = await decryptBytes(
      { iv: envelope.cipher.ivBase64, cipher: envelope.payloadCipherBase64 },
      key,
    );
  } catch {
    throw new Error('Incorrect backup password or corrupted encrypted payload.');
  }

  let rawBytes: Uint8Array;
  if (envelope.compression === 'gzip') {
    onProgress?.('decompressing');
    try {
      rawBytes = await gzipDecompress(decryptedBytes);
    } catch {
      throw new Error('Corrupted backup file: failed to decompress gzip payload.');
    }
  } else if (!envelope.compression || envelope.compression === 'none') {
    rawBytes = decryptedBytes;
  } else {
    throw new Error(`Unsupported backup compression format: ${String(envelope.compression)}.`);
  }

  const computedHash = await sha256HexBytes(rawBytes);
  const checksumValid = computedHash === envelope.sha256Checksum;
  if (!checksumValid) {
    throw new Error('Backup integrity check failed: SHA-256 checksum mismatch.');
  }

  let payload: WorkspacePayload;
  try {
    const plaintext = new TextDecoder().decode(rawBytes);
    payload = JSON.parse(plaintext) as WorkspacePayload;
  } catch {
    throw new Error('Corrupted backup payload: decrypted content is not valid JSON.');
  }

  if (!Array.isArray(payload.sections) || !Array.isArray(payload.notes)) {
    throw new Error('Invalid backup structure: missing sections or notes arrays.');
  }

  return { envelope, payload, checksumValid };
}

export async function buildMarkdownZipBlob(
  payload: WorkspacePayload,
): Promise<Blob> {
  const zip = new JSZip();
  const sectionById = new Map(payload.sections.map((s) => [s.id, s]));
  const subsectionById = new Map(payload.subsections.map((s) => [s.id, s]));
  const noteById = new Map(payload.notes.map((n) => [n.id, n]));
  const attachmentsByNote = new Map<string, Attachment[]>();

  for (const att of payload.attachments) {
    if (att.deletedAt !== null) continue;
    const list = attachmentsByNote.get(att.noteId) ?? [];
    list.push(att);
    attachmentsByNote.set(att.noteId, list);
  }

  // Write attachments into /assets
  const assetsFolder = zip.folder('assets');
  if (assetsFolder) {
    for (const att of payload.attachments) {
      if (att.deletedAt !== null) continue;
      const safeName = `${att.id.slice(0, 8)}-${sanitizeFilename(att.name)}`;
      assetsFolder.file(safeName, att.dataBase64, { base64: true });
    }
  }

  // Avoid filename collisions within the same folder
  const usedPaths = new Set<string>();

  for (const note of payload.notes) {
    if (note.deletedAt !== null) continue;
    let relPath = noteRelativePathInZip(note, sectionById, subsectionById);
    if (usedPaths.has(relPath)) {
      relPath = relPath.replace(/\.md$/, `-${note.id.slice(0, 6)}.md`);
    }
    usedPaths.add(relPath);

    const depth = relPath.split('/').length - 1;
    let md = tiptapJsonToMarkdown(note.contentJson, {
      noteById,
      sectionById,
      subsectionById,
      currentFolderDepth: depth,
      attachments: attachmentsByNote.get(note.id) ?? [],
    });

    // Replace inline data:image/... URLs with relative asset links if matching attachment exists
    const noteAtts = attachmentsByNote.get(note.id) ?? [];
    for (const att of noteAtts) {
      if (att.mimeType.startsWith('image/')) {
        const dataPrefix = `data:${att.mimeType};base64,${att.dataBase64}`;
        const safeName = `${att.id.slice(0, 8)}-${sanitizeFilename(att.name)}`;
        const assetRel = `${'../'.repeat(depth)}assets/${safeName}`;
        if (md.includes(dataPrefix)) {
          md = md.split(dataPrefix).join(assetRel);
        }
      }
    }

    const frontmatter = [
      '---',
      `id: ${note.id}`,
      `title: "${note.title.replace(/"/g, '\\"')}"`,
      `tags: [${note.tags.map((t) => `"${t}"`).join(', ')}]`,
      `created: ${new Date(note.createdAt).toISOString()}`,
      `updated: ${new Date(note.updatedAt).toISOString()}`,
      '---',
      '',
    ].join('\n');

    zip.file(relPath, frontmatter + md);
  }

  return zip.generateAsync({
    type: 'blob',
    compression: 'DEFLATE',
    compressionOptions: { level: 9 },
  });
}

export function buildStructuredJsonString(payload: WorkspacePayload): string {
  return JSON.stringify(payload, null, 2);
}

export async function parseImportedMarkdownFiles(
  files: File[],
  targetSectionId: string,
  targetSubsectionId: string | null = null,
): Promise<WorkspacePayload> {
  const now = Date.now();
  const notes: Note[] = [];

  for (const file of files) {
    const raw = await file.text();
    let title = file.name.replace(/\.md$/i, '');
    let body = raw;
    let tags: string[] = [];

    // Strip optional YAML frontmatter
    if (raw.startsWith('---\n') || raw.startsWith('---\r\n')) {
      const endIdx = raw.indexOf('\n---', 3);
      if (endIdx !== -1) {
        const fm = raw.slice(4, endIdx);
        body = raw.slice(endIdx + 4).trimStart();
        const titleMatch = fm.match(/^title:\s*["']?(.+?)["']?\s*$/m);
        if (titleMatch) title = titleMatch[1];
        const tagsMatch = fm.match(/^tags:\s*\[([^\]]*)\]/m);
        if (tagsMatch) {
          tags = tagsMatch[1]
            .split(',')
            .map((t) => t.trim().replace(/^["']|["']$/g, ''))
            .filter(Boolean);
        }
      }
    }

    const contentJson = markdownToTiptapJson(body);
    const contentText = extractPlainTextFromTiptapJson(contentJson);
    const contentHash = await sha256Hex(`${title}\n${contentJson}`);

    notes.push({
      id: generateId(),
      title,
      contentJson,
      contentText,
      sectionId: targetSectionId,
      subsectionId: targetSubsectionId,
      tags,
      isPinned: false,
      isFavorite: false,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
      contentHash,
      syncVersion: 1,
      linkedNoteIds: [],
    });
  }

  return {
    formatVersion: 1,
    exportedAt: now,
    appVersion: '1.0.0',
    sections: [],
    subsections: [],
    notes,
    revisions: [],
    attachments: [],
    savedSearches: [],
    templates: [],
  };
}

export function detectImportConflicts(
  incomingNotes: Note[],
  existingNotes: Note[],
): {
  nonConflicting: Note[];
  identical: Note[];
  conflicts: ImportNoteConflict[];
} {
  const existingById = new Map(existingNotes.map((n) => [n.id, n]));
  const nonConflicting: Note[] = [];
  const identical: Note[] = [];
  const conflicts: ImportNoteConflict[] = [];

  for (const incoming of incomingNotes) {
    const existing = existingById.get(incoming.id);
    if (!existing) {
      nonConflicting.push(incoming);
    } else if (existing.contentHash === incoming.contentHash) {
      identical.push(incoming);
    } else {
      conflicts.push({
        importedNote: incoming,
        existingNote: existing,
        decision: 'keep-existing',
      });
    }
  }

  return { nonConflicting, identical, conflicts };
}

/**
 * Executes a selective import into an unlocked workspace:
 * - Creates missing sections/subsections automatically without duplicating matching ones.
 * - Takes a pre-import revision snapshot before replacing any existing note.
 * - Preserves attachments and revisions.
 */
export async function executeSelectiveImport(
  store: WorkspaceStore,
  incomingPayload: WorkspacePayload,
  selectedNoteIds: Set<string>,
  conflictDecisions: Map<string, ConflictDecision>,
): Promise<ImportSummary> {
  const [existingSections, existingSubsections, existingNotes] = await Promise.all([
    store.getAllSections(),
    store.getAllSubsections(),
    store.getAllNotes(),
  ]);

  const sectionIdMap = new Map<string, string>(); // incoming sectionId -> local sectionId
  const subsectionIdMap = new Map<string, string>(); // incoming subId -> local subId

  const localSectionsById = new Map(existingSections.map((s) => [s.id, s]));
  const localSectionsByName = new Map(
    existingSections
      .filter((s) => s.deletedAt === null)
      .map((s) => [s.name.toLowerCase(), s]),
  );

  let createdSections = 0;
  let maxSectionOrder = existingSections.reduce((m, s) => Math.max(m, s.order), -1);

  const selectedNotes = incomingPayload.notes.filter((n) => selectedNoteIds.has(n.id));
  const neededSectionIds = new Set(selectedNotes.map((n) => n.sectionId));
  const neededSubsectionIds = new Set(
    selectedNotes.map((n) => n.subsectionId).filter((id): id is string => Boolean(id)),
  );

  for (const incSec of incomingPayload.sections) {
    if (!neededSectionIds.has(incSec.id)) continue;
    const byId = localSectionsById.get(incSec.id);
    if (byId) {
      sectionIdMap.set(incSec.id, byId.id);
      if (byId.deletedAt !== null) {
        await store.saveSection({ ...byId, deletedAt: null, updatedAt: Date.now() });
      }
      continue;
    }
    const byName = localSectionsByName.get(incSec.name.toLowerCase());
    if (byName) {
      sectionIdMap.set(incSec.id, byName.id);
      continue;
    }
    const newSec: Section = {
      ...incSec,
      order: ++maxSectionOrder,
      deletedAt: null,
    };
    await store.saveSection(newSec);
    sectionIdMap.set(incSec.id, newSec.id);
    localSectionsById.set(newSec.id, newSec);
    localSectionsByName.set(newSec.name.toLowerCase(), newSec);
    createdSections++;
  }

  // Ensure every note's sectionId resolves even if section wasn't in incomingPayload.sections
  for (const secId of neededSectionIds) {
    if (!sectionIdMap.has(secId)) {
      if (localSectionsById.has(secId)) {
        sectionIdMap.set(secId, secId);
      } else {
        const fallback: Section = {
          id: secId,
          name: 'Imported Notes',
          icon: 'inbox',
          order: ++maxSectionOrder,
          createdAt: Date.now(),
          updatedAt: Date.now(),
          deletedAt: null,
        };
        await store.saveSection(fallback);
        sectionIdMap.set(secId, fallback.id);
        createdSections++;
      }
    }
  }

  const localSubById = new Map(existingSubsections.map((s) => [s.id, s]));
  let createdSubsections = 0;
  let maxSubOrder = existingSubsections.reduce((m, s) => Math.max(m, s.order), -1);

  for (const incSub of incomingPayload.subsections) {
    if (!neededSubsectionIds.has(incSub.id)) continue;
    const mappedParentId = sectionIdMap.get(incSub.sectionId) ?? incSub.sectionId;
    const byId = localSubById.get(incSub.id);
    if (byId) {
      subsectionIdMap.set(incSub.id, byId.id);
      continue;
    }
    const byName = existingSubsections.find(
      (s) =>
        s.deletedAt === null &&
        s.sectionId === mappedParentId &&
        s.name.toLowerCase() === incSub.name.toLowerCase(),
    );
    if (byName) {
      subsectionIdMap.set(incSub.id, byName.id);
      continue;
    }
    const newSub: Subsection = {
      ...incSub,
      sectionId: mappedParentId,
      order: ++maxSubOrder,
      deletedAt: null,
    };
    await store.saveSubsection(newSub);
    subsectionIdMap.set(incSub.id, newSub.id);
    createdSubsections++;
  }

  const existingNotesById = new Map(existingNotes.map((n) => [n.id, n]));
  let importedNotes = 0;
  let replacedNotes = 0;
  let duplicatedNotes = 0;
  let skippedIdentical = 0;
  let skippedByUser = 0;
  let importedAttachments = 0;

  const noteIdRemap = new Map<string, string>();

  for (const incNote of selectedNotes) {
    const mappedSectionId = sectionIdMap.get(incNote.sectionId) ?? incNote.sectionId;
    const mappedSubId = incNote.subsectionId
      ? subsectionIdMap.get(incNote.subsectionId) ?? incNote.subsectionId
      : null;

    const optimizedContentJson = incNote.contentJson.includes('data:image/')
      ? await optimizeTiptapEmbeddedImages(incNote.contentJson)
      : incNote.contentJson;

    const preparedNote =
      optimizedContentJson === incNote.contentJson
        ? incNote
        : { ...incNote, contentJson: optimizedContentJson };

    const existing = existingNotesById.get(incNote.id);
    if (!existing) {
      await store.saveNote(
        {
          ...preparedNote,
          sectionId: mappedSectionId,
          subsectionId: mappedSubId,
          syncVersion: Math.max(0, incNote.syncVersion - 1),
        },
        { recordRevision: true, revisionReason: 'pre-import' },
      );
      noteIdRemap.set(incNote.id, incNote.id);
      importedNotes++;
    } else if (existing.contentHash === incNote.contentHash) {
      skippedIdentical++;
    } else {
      const decision = conflictDecisions.get(incNote.id) ?? 'keep-existing';
      if (decision === 'keep-existing') {
        skippedByUser++;
      } else if (decision === 'replace') {
        // Snapshot existing note before overwriting
        await store.addRevision({
          id: generateId(),
          noteId: existing.id,
          title: existing.title,
          contentJson: existing.contentJson,
          contentText: existing.contentText,
          createdAt: Date.now(),
          contentHash: existing.contentHash,
          reason: 'pre-import',
        });
        await store.saveNote({
          ...preparedNote,
          sectionId: mappedSectionId,
          subsectionId: mappedSubId,
          syncVersion: existing.syncVersion,
        });
        noteIdRemap.set(incNote.id, existing.id);
        replacedNotes++;
      } else if (decision === 'keep-both') {
        const newNoteId = generateId();
        await store.saveNote(
          {
            ...preparedNote,
            id: newNoteId,
            title: `${incNote.title} (Imported)`,
            sectionId: mappedSectionId,
            subsectionId: mappedSubId,
            syncVersion: 0,
          },
          { recordRevision: true, revisionReason: 'pre-import' },
        );
        noteIdRemap.set(incNote.id, newNoteId);
        duplicatedNotes++;
      }
    }
  }

  // Import attachments belonging to imported/replaced/duplicated notes
  for (const att of incomingPayload.attachments) {
    const targetNoteId = noteIdRemap.get(att.noteId);
    if (!targetNoteId) continue;
    const newAttId = targetNoteId === att.noteId ? att.id : generateId();
    await store.saveAttachment({
      ...att,
      id: newAttId,
      noteId: targetNoteId,
    });
    importedAttachments++;
  }

  // Import saved revisions for newly imported notes
  for (const rev of incomingPayload.revisions) {
    const targetNoteId = noteIdRemap.get(rev.noteId);
    if (!targetNoteId) continue;
    await store.addRevision({
      ...rev,
      id: targetNoteId === rev.noteId ? rev.id : generateId(),
      noteId: targetNoteId,
    } as NoteRevision);
  }

  // Import saved searches if not present
  const existingSearches = await store.getAllSavedSearches();
  const existingSearchIds = new Set(existingSearches.map((s) => s.id));
  for (const ss of incomingPayload.savedSearches ?? []) {
    if (!existingSearchIds.has(ss.id)) {
      await store.saveSavedSearch(ss as SavedSearch);
    }
  }

  return {
    createdSections,
    createdSubsections,
    importedNotes,
    replacedNotes,
    duplicatedNotes,
    skippedIdentical,
    skippedByUser,
    importedAttachments,
  };
}

export function triggerFileDownload(
  content: BlobPart,
  filename: string,
  mimeType: string,
): void {
  const blob = content instanceof Blob ? content : new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
