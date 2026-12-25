import Dexie, { type Table } from 'dexie';
import type {
  Attachment,
  DraftBuffer,
  EncryptedBlob,
  Note,
  NoteMetadata,
  NoteRevision,
  NoteTemplate,
  ReencryptRecoveryRecord,
  RevisionReason,
  SavedSearch,
  Section,
  StorageStats,
  Subsection,
  WorkspaceMetaRecord,
  WorkspacePayload,
  WorkspaceSettings,
} from '@/types/workspace';
import {
  base64ToBytes,
  bytesToBase64,
  createKeyVerifier,
  decryptJson,
  DEFAULT_PBKDF2_ITERATIONS,
  deriveAesGcmKey,
  encryptJson,
  generateRandomBytes,
  verifyKeyWithVerifier,
} from './crypto';
import { generateId, sha256Hex } from './utils';

export const CURRENT_DB_VERSION = 2;

export interface EncryptedSectionRow {
  id: string;
  order: number;
  deletedAt: number | null;
  iv: string;
  cipher: string;
}

export interface EncryptedSubsectionRow {
  id: string;
  sectionId: string;
  order: number;
  deletedAt: number | null;
  iv: string;
  cipher: string;
}

export interface EncryptedNoteRow {
  id: string;
  sectionId: string;
  subsectionId: string | null;
  updatedAt: number;
  deletedAt: number | null;
  iv: string;
  cipher: string;
  metaIv?: string;
  metaCipher?: string;
}

export interface EncryptedRevisionRow {
  id: string;
  noteId: string;
  createdAt: number;
  iv: string;
  cipher: string;
}

export interface EncryptedAttachmentRow {
  id: string;
  noteId: string;
  deletedAt: number | null;
  iv: string;
  cipher: string;
}

export interface EncryptedGenericRow {
  id: string;
  createdAt: number;
  iv: string;
  cipher: string;
}

export interface EncryptedDraftRow {
  id: string; // noteId
  updatedAt: number;
  iv: string;
  cipher: string;
}

export interface MetaRow {
  id: string;
  value: unknown;
}

export class KnowledgeWorkspaceDB extends Dexie {
  meta!: Table<MetaRow, string>;
  sections!: Table<EncryptedSectionRow, string>;
  subsections!: Table<EncryptedSubsectionRow, string>;
  notes!: Table<EncryptedNoteRow, string>;
  revisions!: Table<EncryptedRevisionRow, string>;
  attachments!: Table<EncryptedAttachmentRow, string>;
  savedSearches!: Table<EncryptedGenericRow, string>;
  templates!: Table<EncryptedGenericRow, string>;
  drafts!: Table<EncryptedDraftRow, string>;

  constructor(name = 'PersonalKnowledgeWorkspaceDB') {
    super(name);

    this.version(1).stores({
      meta: 'id',
      sections: 'id, order, deletedAt',
      subsections: 'id, sectionId, order, deletedAt',
      notes: 'id, sectionId, subsectionId, updatedAt, deletedAt',
      revisions: 'id, noteId, createdAt',
      attachments: 'id, noteId, deletedAt',
      savedSearches: 'id, createdAt',
      templates: 'id, createdAt',
    });

    this.version(2)
      .stores({
        meta: 'id',
        sections: 'id, order, deletedAt',
        subsections: 'id, sectionId, order, deletedAt',
        notes: 'id, sectionId, subsectionId, updatedAt, deletedAt',
        revisions: 'id, noteId, createdAt',
        attachments: 'id, noteId, deletedAt',
        savedSearches: 'id, createdAt',
        templates: 'id, createdAt',
        drafts: 'id, updatedAt',
      })
      .upgrade(async (tx) => {
        // Safely update schemaVersion marker if workspace_meta exists
        const metaTable = tx.table('meta');
        const metaRow = (await metaTable.get('workspace_meta')) as MetaRow | undefined;
        if (metaRow && metaRow.value && typeof metaRow.value === 'object') {
          const val = metaRow.value as WorkspaceMetaRecord;
          await metaTable.put({
            id: 'workspace_meta',
            value: { ...val, schemaVersion: 2 },
          });
        }
      });
  }
}

export function getDefaultSettings(): WorkspaceSettings {
  return {
    theme: 'system',
    uiFontSize: 'md',
    editorFontSize: 'md',
    sidebarWidth: 280,
    density: 'comfortable',
    editorWidth: 'medium',
    spellcheck: true,
    proofreadingEnabled: true,
    autoCorrect: true,
    grammarCheck: true,
    bigWordAutocomplete: true,
    autoSaveMs: 900,
    distractionFree: false,
    outlineDefaultOpen: false,
    autoLockMinutes: 15,
    backupReminderDays: 7,
    recycleBinRetentionDays: 30,
    defaultOpeningPage: 'last',
    quickCaptureSectionId: null,
    googleDriveClientId: '',
    ttsLanguages: [{ lang: 'en-US', label: 'English' }],
    ttsRate: 1,
    translationTargetLang: 'de',
    translationAllowOnlineFallback: true,
    deviceId: generateId(),
  };
}

export async function requestPersistentStorage(): Promise<boolean | null> {
  try {
    if (typeof navigator !== 'undefined' && navigator.storage?.persist) {
      return await navigator.storage.persist();
    }
  } catch {
    // Ignore unsupported environments
  }
  return null;
}

export async function checkStoragePersisted(): Promise<boolean | null> {
  try {
    if (typeof navigator !== 'undefined' && navigator.storage?.persisted) {
      return await navigator.storage.persisted();
    }
  } catch {
    // Ignore
  }
  return null;
}

export class WorkspaceStore {
  public db: KnowledgeWorkspaceDB;
  private activeKey: CryptoKey | null = null;

  constructor(dbName = 'PersonalKnowledgeWorkspaceDB') {
    this.db = new KnowledgeWorkspaceDB(dbName);
  }

  public isUnlocked(): boolean {
    return this.activeKey !== null;
  }

  public lock(): void {
    this.activeKey = null;
  }

  private requireKey(): CryptoKey {
    if (!this.activeKey) {
      throw new Error('Workspace is locked');
    }
    return this.activeKey;
  }

  public async getMeta(): Promise<WorkspaceMetaRecord | null> {
    const row = await this.db.meta.get('workspace_meta');
    if (!row) return null;
    return row.value as WorkspaceMetaRecord;
  }

  public async isWorkspaceInitialized(): Promise<boolean> {
    const meta = await this.getMeta();
    return Boolean(meta?.isInitialized);
  }

  public async initializeWorkspace(
    password: string,
    seedData?: {
      sections: Section[];
      subsections: Subsection[];
      notes: Note[];
      templates: NoteTemplate[];
    },
  ): Promise<void> {
    if (password.length < 6) {
      throw new Error('Password must be at least 6 characters.');
    }
    const existing = await this.getMeta();
    if (existing?.isInitialized) {
      throw new Error('Workspace is already initialized.');
    }

    const salt = generateRandomBytes(16);
    const key = await deriveAesGcmKey(password, salt, DEFAULT_PBKDF2_ITERATIONS);
    const verifier = await createKeyVerifier(key);

    const meta: WorkspaceMetaRecord = {
      id: 'workspace_meta',
      schemaVersion: CURRENT_DB_VERSION,
      saltBase64: bytesToBase64(salt),
      kdfIterations: DEFAULT_PBKDF2_ITERATIONS,
      verifierIvBase64: verifier.iv,
      verifierCipherBase64: verifier.cipher,
      createdAt: Date.now(),
      lastBackupAt: null,
      isInitialized: true,
      reencryptRecoveryPending: false,
    };

    const settings = getDefaultSettings();
    const encryptedSettings = await encryptJson(settings, key);

    await this.db.transaction(
      'rw',
      [
        this.db.meta,
        this.db.sections,
        this.db.subsections,
        this.db.notes,
        this.db.templates,
      ],
      async () => {
        await this.db.meta.put({ id: 'workspace_meta', value: meta });
        await this.db.meta.put({ id: 'settings_encrypted', value: encryptedSettings });

        if (seedData) {
          for (const sec of seedData.sections) {
            const enc = await encryptJson(sec, key);
            await this.db.sections.put({
              id: sec.id,
              order: sec.order,
              deletedAt: sec.deletedAt,
              iv: enc.iv,
              cipher: enc.cipher,
            });
          }
          for (const sub of seedData.subsections) {
            const enc = await encryptJson(sub, key);
            await this.db.subsections.put({
              id: sub.id,
              sectionId: sub.sectionId,
              order: sub.order,
              deletedAt: sub.deletedAt,
              iv: enc.iv,
              cipher: enc.cipher,
            });
          }
          for (const note of seedData.notes) {
            const enc = await encryptJson(note, key);
            await this.db.notes.put({
              id: note.id,
              sectionId: note.sectionId,
              subsectionId: note.subsectionId,
              updatedAt: note.updatedAt,
              deletedAt: note.deletedAt,
              iv: enc.iv,
              cipher: enc.cipher,
            });
          }
          for (const tpl of seedData.templates) {
            const enc = await encryptJson(tpl, key);
            await this.db.templates.put({
              id: tpl.id,
              createdAt: tpl.createdAt,
              iv: enc.iv,
              cipher: enc.cipher,
            });
          }
        }
      },
    );

    this.activeKey = key;
    await requestPersistentStorage();
  }

  public async unlock(password: string): Promise<boolean> {
    const meta = await this.getMeta();
    if (!meta || !meta.isInitialized) {
      throw new Error('Workspace has not been initialized.');
    }

    // Check if an interrupted password change left a recovery record
    const recoveryRow = await this.db.meta.get('reencrypt_recovery');
    if (meta.reencryptRecoveryPending && recoveryRow) {
      const recovery = recoveryRow.value as ReencryptRecoveryRecord;
      // Try new password first, then old password
      const newKey = await deriveAesGcmKey(
        password,
        base64ToBytes(recovery.newSaltBase64),
        recovery.newKdfIterations,
      );
      const newOk = await verifyKeyWithVerifier(newKey, {
        iv: recovery.newVerifierIvBase64,
        cipher: recovery.newVerifierCipherBase64,
      });
      if (newOk) {
        const snapshot = JSON.parse(recovery.backupPayloadJson) as WorkspacePayload & {
          settings: WorkspaceSettings;
        };
        await this.restoreDecryptedSnapshotWithKey(snapshot, newKey, {
          ...meta,
          saltBase64: recovery.newSaltBase64,
          kdfIterations: recovery.newKdfIterations,
          verifierIvBase64: recovery.newVerifierIvBase64,
          verifierCipherBase64: recovery.newVerifierCipherBase64,
          reencryptRecoveryPending: false,
        });
        await this.db.meta.delete('reencrypt_recovery');
        this.activeKey = newKey;
        return true;
      }

      const oldKey = await deriveAesGcmKey(
        password,
        base64ToBytes(recovery.oldSaltBase64),
        recovery.oldKdfIterations,
      );
      const oldOk = await verifyKeyWithVerifier(oldKey, {
        iv: recovery.oldVerifierIvBase64,
        cipher: recovery.oldVerifierCipherBase64,
      });
      if (oldOk) {
        const snapshot = JSON.parse(recovery.backupPayloadJson) as WorkspacePayload & {
          settings: WorkspaceSettings;
        };
        await this.restoreDecryptedSnapshotWithKey(snapshot, oldKey, {
          ...meta,
          saltBase64: recovery.oldSaltBase64,
          kdfIterations: recovery.oldKdfIterations,
          verifierIvBase64: recovery.oldVerifierIvBase64,
          verifierCipherBase64: recovery.oldVerifierCipherBase64,
          reencryptRecoveryPending: false,
        });
        await this.db.meta.delete('reencrypt_recovery');
        this.activeKey = oldKey;
        return true;
      }
      return false;
    }

    const salt = base64ToBytes(meta.saltBase64);
    const derivedKey = await deriveAesGcmKey(password, salt, meta.kdfIterations);
    const valid = await verifyKeyWithVerifier(derivedKey, {
      iv: meta.verifierIvBase64,
      cipher: meta.verifierCipherBase64,
    });

    if (!valid) {
      return false;
    }

    this.activeKey = derivedKey;
    await requestPersistentStorage();
    return true;
  }

  public async verifyCurrentPassword(password: string): Promise<boolean> {
    const meta = await this.getMeta();
    if (!meta) return false;
    const salt = base64ToBytes(meta.saltBase64);
    const key = await deriveAesGcmKey(password, salt, meta.kdfIterations);
    return verifyKeyWithVerifier(key, {
      iv: meta.verifierIvBase64,
      cipher: meta.verifierCipherBase64,
    });
  }

  /**
   * Transactional password change with a temporary recovery snapshot in IndexedDB.
   * If interrupted mid-way, unlocking with either the old or new password recovers cleanly.
   */
  public async changePassword(
    currentPassword: string,
    newPassword: string,
  ): Promise<void> {
    if (newPassword.length < 6) {
      throw new Error('New password must be at least 6 characters.');
    }
    const meta = await this.getMeta();
    if (!meta) throw new Error('Workspace metadata missing.');

    const currentValid = await this.verifyCurrentPassword(currentPassword);
    if (!currentValid) {
      throw new Error('Current password is incorrect.');
    }

    // Read all decrypted data into memory
    const payload = await this.exportAllDecryptedPayload();
    const settings = await this.getSettings();
    const drafts = await this.getAllDrafts();

    const newSalt = generateRandomBytes(16);
    const newKey = await deriveAesGcmKey(
      newPassword,
      newSalt,
      DEFAULT_PBKDF2_ITERATIONS,
    );
    const newVerifier = await createKeyVerifier(newKey);

    const recoveryRecord: ReencryptRecoveryRecord = {
      id: 'reencrypt_recovery',
      createdAt: Date.now(),
      oldSaltBase64: meta.saltBase64,
      oldKdfIterations: meta.kdfIterations,
      oldVerifierIvBase64: meta.verifierIvBase64,
      oldVerifierCipherBase64: meta.verifierCipherBase64,
      newSaltBase64: bytesToBase64(newSalt),
      newKdfIterations: DEFAULT_PBKDF2_ITERATIONS,
      newVerifierIvBase64: newVerifier.iv,
      newVerifierCipherBase64: newVerifier.cipher,
      backupPayloadJson: JSON.stringify({ ...payload, settings }),
    };

    // Persist recovery snapshot and mark pending
    await this.db.meta.put({ id: 'reencrypt_recovery', value: recoveryRecord });
    await this.db.meta.put({
      id: 'workspace_meta',
      value: { ...meta, reencryptRecoveryPending: true },
    });

    // Re-encrypt everything in a single Dexie transaction
    const newMeta: WorkspaceMetaRecord = {
      ...meta,
      saltBase64: recoveryRecord.newSaltBase64,
      kdfIterations: recoveryRecord.newKdfIterations,
      verifierIvBase64: recoveryRecord.newVerifierIvBase64,
      verifierCipherBase64: recoveryRecord.newVerifierCipherBase64,
      reencryptRecoveryPending: false,
    };

    await this.restoreDecryptedSnapshotWithKey(
      { ...payload, settings },
      newKey,
      newMeta,
      drafts,
    );
    await this.db.meta.delete('reencrypt_recovery');
    this.activeKey = newKey;
  }

  private async restoreDecryptedSnapshotWithKey(
    snapshot: WorkspacePayload & { settings: WorkspaceSettings },
    key: CryptoKey,
    newMeta: WorkspaceMetaRecord,
    drafts: DraftBuffer[] = [],
  ): Promise<void> {
    const encSettings = await encryptJson(snapshot.settings, key);
    const encSections = await Promise.all(
      snapshot.sections.map(async (s) => {
        const enc = await encryptJson(s, key);
        return { id: s.id, order: s.order, deletedAt: s.deletedAt, ...enc };
      }),
    );
    const encSubsections = await Promise.all(
      snapshot.subsections.map(async (sub) => {
        const enc = await encryptJson(sub, key);
        return {
          id: sub.id,
          sectionId: sub.sectionId,
          order: sub.order,
          deletedAt: sub.deletedAt,
          ...enc,
        };
      }),
    );
    const encNotes = await Promise.all(
      snapshot.notes.map((n) => this.encodeEncryptedNoteRow(n, key)),
    );
    const encRevisions = await Promise.all(
      snapshot.revisions.map(async (r) => {
        const enc = await encryptJson(r, key);
        return { id: r.id, noteId: r.noteId, createdAt: r.createdAt, ...enc };
      }),
    );
    const encAttachments = await Promise.all(
      snapshot.attachments.map(async (a) => {
        const enc = await encryptJson(a, key);
        return { id: a.id, noteId: a.noteId, deletedAt: a.deletedAt, ...enc };
      }),
    );
    const encSavedSearches = await Promise.all(
      snapshot.savedSearches.map(async (ss) => {
        const enc = await encryptJson(ss, key);
        return { id: ss.id, createdAt: ss.createdAt, ...enc };
      }),
    );
    const encTemplates = await Promise.all(
      snapshot.templates.map(async (t) => {
        const enc = await encryptJson(t, key);
        return { id: t.id, createdAt: t.createdAt, ...enc };
      }),
    );
    const encDrafts = await Promise.all(
      drafts.map(async (d) => {
        const enc = await encryptJson(d, key);
        return { id: d.noteId, updatedAt: d.updatedAt, ...enc };
      }),
    );

    await this.db.transaction(
      'rw',
      [
        this.db.meta,
        this.db.sections,
        this.db.subsections,
        this.db.notes,
        this.db.revisions,
        this.db.attachments,
        this.db.savedSearches,
        this.db.templates,
        this.db.drafts,
      ],
      async () => {
        await this.db.meta.put({ id: 'workspace_meta', value: newMeta });
        await this.db.meta.put({ id: 'settings_encrypted', value: encSettings });

        await this.db.sections.clear();
        if (encSections.length) await this.db.sections.bulkPut(encSections);

        await this.db.subsections.clear();
        if (encSubsections.length) await this.db.subsections.bulkPut(encSubsections);

        await this.db.notes.clear();
        if (encNotes.length) await this.db.notes.bulkPut(encNotes);

        await this.db.revisions.clear();
        if (encRevisions.length) await this.db.revisions.bulkPut(encRevisions);

        await this.db.attachments.clear();
        if (encAttachments.length) await this.db.attachments.bulkPut(encAttachments);

        await this.db.savedSearches.clear();
        if (encSavedSearches.length) await this.db.savedSearches.bulkPut(encSavedSearches);

        await this.db.templates.clear();
        if (encTemplates.length) await this.db.templates.bulkPut(encTemplates);

        await this.db.drafts.clear();
        if (encDrafts.length) await this.db.drafts.bulkPut(encDrafts);
      },
    );
  }

  // --- Settings ---
  public async getSettings(): Promise<WorkspaceSettings> {
    const key = this.requireKey();
    const row = await this.db.meta.get('settings_encrypted');
    if (!row) return getDefaultSettings();
    const decrypted = await decryptJson<Partial<WorkspaceSettings>>(
      row.value as EncryptedBlob,
      key,
    );
    return { ...getDefaultSettings(), ...decrypted };
  }

  public async saveSettings(settings: WorkspaceSettings): Promise<void> {
    const key = this.requireKey();
    const enc = await encryptJson(settings, key);
    await this.db.meta.put({ id: 'settings_encrypted', value: enc });
  }

  public async updateLastBackupTimestamp(ts: number = Date.now()): Promise<void> {
    const meta = await this.getMeta();
    if (!meta) return;
    await this.db.meta.put({
      id: 'workspace_meta',
      value: { ...meta, lastBackupAt: ts },
    });
  }

  // --- Sections ---
  public async getAllSections(): Promise<Section[]> {
    const key = this.requireKey();
    const rows = await this.db.sections.orderBy('order').toArray();
    return Promise.all(
      rows.map((r) => decryptJson<Section>({ iv: r.iv, cipher: r.cipher }, key)),
    );
  }

  public async saveSection(section: Section): Promise<void> {
    const key = this.requireKey();
    const enc = await encryptJson(section, key);
    await this.db.sections.put({
      id: section.id,
      order: section.order,
      deletedAt: section.deletedAt,
      ...enc,
    });
  }

  public async saveSectionsBulk(sections: Section[]): Promise<void> {
    const key = this.requireKey();
    const rows = await Promise.all(
      sections.map(async (section) => {
        const enc = await encryptJson(section, key);
        return {
          id: section.id,
          order: section.order,
          deletedAt: section.deletedAt,
          ...enc,
        };
      }),
    );
    await this.db.sections.bulkPut(rows);
  }

  // --- Subsections ---
  public async getAllSubsections(): Promise<Subsection[]> {
    const key = this.requireKey();
    const rows = await this.db.subsections.orderBy('order').toArray();
    return Promise.all(
      rows.map((r) => decryptJson<Subsection>({ iv: r.iv, cipher: r.cipher }, key)),
    );
  }

  public async saveSubsection(sub: Subsection): Promise<void> {
    const key = this.requireKey();
    const enc = await encryptJson(sub, key);
    await this.db.subsections.put({
      id: sub.id,
      sectionId: sub.sectionId,
      order: sub.order,
      deletedAt: sub.deletedAt,
      ...enc,
    });
  }

  public async saveSubsectionsBulk(subsections: Subsection[]): Promise<void> {
    const key = this.requireKey();
    const rows = await Promise.all(
      subsections.map(async (sub) => {
        const enc = await encryptJson(sub, key);
        return {
          id: sub.id,
          sectionId: sub.sectionId,
          order: sub.order,
          deletedAt: sub.deletedAt,
          ...enc,
        };
      }),
    );
    await this.db.subsections.bulkPut(rows);
  }

  private extractNoteMetadata(note: Note): NoteMetadata {
    return {
      id: note.id,
      title: note.title,
      sectionId: note.sectionId,
      subsectionId: note.subsectionId,
      tags: note.tags,
      isPinned: note.isPinned,
      isFavorite: note.isFavorite,
      isDailyNote: note.isDailyNote,
      dailyDate: note.dailyDate,
      createdAt: note.createdAt,
      updatedAt: note.updatedAt,
      deletedAt: note.deletedAt,
      contentHash: note.contentHash,
      syncVersion: note.syncVersion,
      linkedNoteIds: note.linkedNoteIds,
    };
  }

  private async encodeEncryptedNoteRow(
    note: Note,
    key: CryptoKey,
  ): Promise<EncryptedNoteRow> {
    const metadata = this.extractNoteMetadata(note);
    const [encFull, encMeta] = await Promise.all([
      encryptJson(note, key),
      encryptJson(metadata, key),
    ]);
    return {
      id: note.id,
      sectionId: note.sectionId,
      subsectionId: note.subsectionId,
      updatedAt: note.updatedAt,
      deletedAt: note.deletedAt,
      iv: encFull.iv,
      cipher: encFull.cipher,
      metaIv: encMeta.iv,
      metaCipher: encMeta.cipher,
    };
  }

  // --- Notes ---
  public async getNoteById(noteId: string): Promise<Note | null> {
    const key = this.requireKey();
    const row = await this.db.notes.get(noteId);
    if (!row) return null;
    return decryptJson<Note>({ iv: row.iv, cipher: row.cipher }, key);
  }

  /**
   * Loads only lightweight note metadata (`id`, `title`, `sectionId`, `subsectionId`,
   * `tags`, `updatedAt`, `isPinned`, `isFavorite`, etc.) without reading/decrypting heavy
   * `contentJson` payloads unless a legacy row lacks `metaCipher`.
   */
  public async getAllNoteMetadata(): Promise<Note[]> {
    const key = this.requireKey();
    const rows = await this.db.notes.toArray();
    const results: Note[] = [];
    const chunkSize = 200;
    for (let i = 0; i < rows.length; i += chunkSize) {
      const chunk = rows.slice(i, i + chunkSize);
      const decrypted = await Promise.all(
        chunk.map(async (r): Promise<Note> => {
          if (r.metaIv && r.metaCipher) {
            const meta = await decryptJson<NoteMetadata>(
              { iv: r.metaIv, cipher: r.metaCipher },
              key,
            );
            return {
              ...meta,
              contentJson: '',
              contentText: '',
            };
          }
          const full = await decryptJson<Note>({ iv: r.iv, cipher: r.cipher }, key);
          return {
            ...this.extractNoteMetadata(full),
            contentJson: '',
            contentText: '',
          };
        }),
      );
      results.push(...decrypted);
    }
    return results;
  }

  public async getAllNotes(): Promise<Note[]> {
    const key = this.requireKey();
    const rows = await this.db.notes.toArray();
    const results: Note[] = [];
    // Decrypt in chunks to avoid blocking UI on very large workspaces
    const chunkSize = 200;
    for (let i = 0; i < rows.length; i += chunkSize) {
      const chunk = rows.slice(i, i + chunkSize);
      const decrypted = await Promise.all(
        chunk.map((r) => decryptJson<Note>({ iv: r.iv, cipher: r.cipher }, key)),
      );
      results.push(...decrypted);
    }
    return results;
  }

  public async saveNote(
    note: Note,
    options?: {
      recordRevision?: boolean;
      revisionReason?: RevisionReason;
      expectedSyncVersion?: number;
    },
  ): Promise<Note> {
    const key = this.requireKey();

    if (options?.expectedSyncVersion !== undefined) {
      const existing = await this.getNoteById(note.id);
      if (existing && existing.syncVersion !== options.expectedSyncVersion) {
        throw new Error(
          `CONFLICT: Note was modified elsewhere (local v${options.expectedSyncVersion}, stored v${existing.syncVersion})`,
        );
      }
    }

    const contentHash = await sha256Hex(`${note.title}\n${note.contentJson}`);
    const updatedNote: Note = {
      ...note,
      contentHash,
      syncVersion: note.syncVersion + 1,
    };

    const row = await this.encodeEncryptedNoteRow(updatedNote, key);
    await this.db.notes.put(row);

    if (options?.recordRevision) {
      await this.addRevision({
        id: generateId(),
        noteId: updatedNote.id,
        title: updatedNote.title,
        contentJson: updatedNote.contentJson,
        contentText: updatedNote.contentText,
        createdAt: Date.now(),
        contentHash,
        reason: options.revisionReason ?? 'autosave',
      });
    }

    return updatedNote;
  }

  public async saveNotesBulk(notes: Note[]): Promise<void> {
    const key = this.requireKey();
    const rows = await Promise.all(
      notes.map((n) => this.encodeEncryptedNoteRow(n, key)),
    );
    await this.db.notes.bulkPut(rows);
  }

  // --- Revisions (keep last 10 per note) ---
  public async addRevision(revision: NoteRevision): Promise<void> {
    const key = this.requireKey();
    const existingRows = await this.db.revisions
      .where('noteId')
      .equals(revision.noteId)
      .sortBy('createdAt');

    // Avoid duplicate consecutive revisions with identical contentHash
    if (existingRows.length > 0) {
      const latestRow = existingRows[existingRows.length - 1];
      const latest = await decryptJson<NoteRevision>(
        { iv: latestRow.iv, cipher: latestRow.cipher },
        key,
      );
      if (latest.contentHash === revision.contentHash && revision.reason === 'autosave') {
        return;
      }
    }

    const enc = await encryptJson(revision, key);
    await this.db.revisions.put({
      id: revision.id,
      noteId: revision.noteId,
      createdAt: revision.createdAt,
      ...enc,
    });

    const total = existingRows.length + 1;
    if (total > 10) {
      const toDelete = existingRows.slice(0, total - 10).map((r) => r.id);
      await this.db.revisions.bulkDelete(toDelete);
    }
  }

  public async getRevisionsForNote(noteId: string): Promise<NoteRevision[]> {
    const key = this.requireKey();
    const rows = await this.db.revisions
      .where('noteId')
      .equals(noteId)
      .reverse()
      .sortBy('createdAt');
    const decrypted = await Promise.all(
      rows.map((r) => decryptJson<NoteRevision>({ iv: r.iv, cipher: r.cipher }, key)),
    );
    return decrypted.sort((a, b) => b.createdAt - a.createdAt);
  }

  public async getAllRevisions(): Promise<NoteRevision[]> {
    const key = this.requireKey();
    const rows = await this.db.revisions.toArray();
    return Promise.all(
      rows.map((r) => decryptJson<NoteRevision>({ iv: r.iv, cipher: r.cipher }, key)),
    );
  }

  // --- Draft Buffers (interrupted autosave recovery) ---
  public async saveDraftBuffer(draft: DraftBuffer): Promise<void> {
    const key = this.requireKey();
    const enc = await encryptJson(draft, key);
    await this.db.drafts.put({
      id: draft.noteId,
      updatedAt: draft.updatedAt,
      ...enc,
    });
  }

  public async clearDraftBuffer(noteId: string): Promise<void> {
    await this.db.drafts.delete(noteId);
  }

  public async getDraftBuffer(noteId: string): Promise<DraftBuffer | null> {
    const key = this.requireKey();
    const row = await this.db.drafts.get(noteId);
    if (!row) return null;
    return decryptJson<DraftBuffer>({ iv: row.iv, cipher: row.cipher }, key);
  }

  public async getAllDrafts(): Promise<DraftBuffer[]> {
    const key = this.requireKey();
    const rows = await this.db.drafts.toArray();
    return Promise.all(
      rows.map((r) => decryptJson<DraftBuffer>({ iv: r.iv, cipher: r.cipher }, key)),
    );
  }

  // --- Attachments ---
  public async saveAttachment(att: Attachment): Promise<void> {
    const key = this.requireKey();
    const enc = await encryptJson(att, key);
    await this.db.attachments.put({
      id: att.id,
      noteId: att.noteId,
      deletedAt: att.deletedAt,
      ...enc,
    });
  }

  public async getAttachmentsForNote(noteId: string): Promise<Attachment[]> {
    const key = this.requireKey();
    const rows = await this.db.attachments.where('noteId').equals(noteId).toArray();
    return Promise.all(
      rows.map((r) => decryptJson<Attachment>({ iv: r.iv, cipher: r.cipher }, key)),
    );
  }

  public async getAllAttachments(): Promise<Attachment[]> {
    const key = this.requireKey();
    const rows = await this.db.attachments.toArray();
    return Promise.all(
      rows.map((r) => decryptJson<Attachment>({ iv: r.iv, cipher: r.cipher }, key)),
    );
  }

  public async deleteAttachmentPermanently(id: string): Promise<void> {
    await this.db.attachments.delete(id);
  }

  // --- Saved Searches ---
  public async getAllSavedSearches(): Promise<SavedSearch[]> {
    const key = this.requireKey();
    const rows = await this.db.savedSearches.orderBy('createdAt').toArray();
    return Promise.all(
      rows.map((r) => decryptJson<SavedSearch>({ iv: r.iv, cipher: r.cipher }, key)),
    );
  }

  public async saveSavedSearch(search: SavedSearch): Promise<void> {
    const key = this.requireKey();
    const enc = await encryptJson(search, key);
    await this.db.savedSearches.put({
      id: search.id,
      createdAt: search.createdAt,
      ...enc,
    });
  }

  public async deleteSavedSearch(id: string): Promise<void> {
    await this.db.savedSearches.delete(id);
  }

  // --- Templates ---
  public async getAllTemplates(): Promise<NoteTemplate[]> {
    const key = this.requireKey();
    const rows = await this.db.templates.orderBy('createdAt').toArray();
    return Promise.all(
      rows.map((r) => decryptJson<NoteTemplate>({ iv: r.iv, cipher: r.cipher }, key)),
    );
  }

  public async saveTemplate(tpl: NoteTemplate): Promise<void> {
    const key = this.requireKey();
    const enc = await encryptJson(tpl, key);
    await this.db.templates.put({
      id: tpl.id,
      createdAt: tpl.createdAt,
      ...enc,
    });
  }

  public async deleteTemplate(id: string): Promise<void> {
    await this.db.templates.delete(id);
  }

  // --- Recycle Bin Purge & Empty ---
  public async purgeExpiredDeletedItems(retentionDays: number): Promise<number> {
    const cutoff = Date.now() - retentionDays * 24 * 60 * 60 * 1000;
    let purgedCount = 0;

    const expiredNotes = await this.db.notes
      .filter((n) => n.deletedAt !== null && n.deletedAt < cutoff)
      .toArray();

    for (const n of expiredNotes) {
      await this.permanentlyDeleteNote(n.id);
      purgedCount++;
    }

    const expiredSubs = await this.db.subsections
      .filter((s) => s.deletedAt !== null && s.deletedAt < cutoff)
      .toArray();
    if (expiredSubs.length) {
      await this.db.subsections.bulkDelete(expiredSubs.map((s) => s.id));
      purgedCount += expiredSubs.length;
    }

    const expiredSecs = await this.db.sections
      .filter((s) => s.deletedAt !== null && s.deletedAt < cutoff)
      .toArray();
    if (expiredSecs.length) {
      await this.db.sections.bulkDelete(expiredSecs.map((s) => s.id));
      purgedCount += expiredSecs.length;
    }

    return purgedCount;
  }

  public async permanentlyDeleteNote(noteId: string): Promise<void> {
    await this.db.transaction(
      'rw',
      [this.db.notes, this.db.revisions, this.db.attachments, this.db.drafts],
      async () => {
        await this.db.notes.delete(noteId);
        await this.db.revisions.where('noteId').equals(noteId).delete();
        await this.db.attachments.where('noteId').equals(noteId).delete();
        await this.db.drafts.delete(noteId);
      },
    );
  }

  public async emptyRecycleBin(): Promise<void> {
    const deletedNotes = await this.db.notes.filter((n) => n.deletedAt !== null).toArray();
    for (const n of deletedNotes) {
      await this.permanentlyDeleteNote(n.id);
    }
    const deletedSubs = await this.db.subsections
      .filter((s) => s.deletedAt !== null)
      .toArray();
    await this.db.subsections.bulkDelete(deletedSubs.map((s) => s.id));
    const deletedSecs = await this.db.sections
      .filter((s) => s.deletedAt !== null)
      .toArray();
    await this.db.sections.bulkDelete(deletedSecs.map((s) => s.id));
  }

  // --- Full Workspace Export / Restore Helpers ---
  public async exportAllDecryptedPayload(): Promise<WorkspacePayload> {
    this.requireKey();
    const settings = await this.getSettings();
    const [sections, subsections, notes, revisions, attachments, savedSearches, templates] =
      await Promise.all([
        this.getAllSections(),
        this.getAllSubsections(),
        this.getAllNotes(),
        this.getAllRevisions(),
        this.getAllAttachments(),
        this.getAllSavedSearches(),
        this.getAllTemplates(),
      ]);

    return {
      formatVersion: 1,
      exportedAt: Date.now(),
      appVersion: '1.0.0',
      deviceId: settings.deviceId,
      sections,
      subsections,
      notes,
      revisions,
      attachments,
      savedSearches,
      templates,
    };
  }

  public async replaceWorkspaceWithPayload(payload: WorkspacePayload): Promise<void> {
    const key = this.requireKey();
    const meta = await this.getMeta();
    const settings = await this.getSettings();
    if (!meta) throw new Error('Workspace not initialized');

    await this.restoreDecryptedSnapshotWithKey(
      { ...payload, settings },
      key,
      meta,
      [],
    );
  }

  /**
   * Restores a decrypted payload into a completely fresh (uninitialized) workspace
   * by initializing the workspace with the given password and writing all items.
   */
  public async restoreIntoFreshWorkspace(
    password: string,
    payload: WorkspacePayload,
  ): Promise<void> {
    await this.initializeWorkspace(password);
    await this.replaceWorkspaceWithPayload(payload);
  }

  public async getStorageStats(): Promise<StorageStats> {
    const meta = await this.getMeta();
    const [
      sectionCount,
      subsectionCount,
      allNotesCount,
      deletedCount,
      attachmentCount,
      revisionCount,
      isPersisted,
    ] = await Promise.all([
      this.db.sections.filter((s) => s.deletedAt === null).count(),
      this.db.subsections.filter((s) => s.deletedAt === null).count(),
      this.db.notes.filter((n) => n.deletedAt === null).count(),
      this.db.notes.filter((n) => n.deletedAt !== null).count(),
      this.db.attachments.filter((a) => a.deletedAt === null).count(),
      this.db.revisions.count(),
      checkStoragePersisted(),
    ]);

    let usageBytes: number | null = null;
    let quotaBytes: number | null = null;
    try {
      if (typeof navigator !== 'undefined' && navigator.storage?.estimate) {
        const est = await navigator.storage.estimate();
        usageBytes = est.usage ?? null;
        quotaBytes = est.quota ?? null;
      }
    } catch {
      // Ignore
    }

    return {
      sectionCount,
      subsectionCount,
      noteCount: allNotesCount,
      deletedCount,
      attachmentCount,
      revisionCount,
      usageBytes,
      quotaBytes,
      isPersisted,
      databaseVersion: CURRENT_DB_VERSION,
      lastBackupAt: meta?.lastBackupAt ?? null,
    };
  }

  /**
   * Emergency dump of raw encrypted IndexedDB rows (works even if UI or key fails,
   * or decrypted JSON when unlocked).
   */
  public async exportEmergencyRawDump(): Promise<string> {
    const [
      meta,
      sections,
      subsections,
      notes,
      revisions,
      attachments,
      savedSearches,
      templates,
      drafts,
    ] = await Promise.all([
      this.db.meta.toArray(),
      this.db.sections.toArray(),
      this.db.subsections.toArray(),
      this.db.notes.toArray(),
      this.db.revisions.toArray(),
      this.db.attachments.toArray(),
      this.db.savedSearches.toArray(),
      this.db.templates.toArray(),
      this.db.drafts.toArray(),
    ]);

    return JSON.stringify(
      {
        emergencyDumpVersion: 1,
        exportedAt: Date.now(),
        encrypted: true,
        tables: {
          meta,
          sections,
          subsections,
          notes,
          revisions,
          attachments,
          savedSearches,
          templates,
          drafts,
        },
      },
      null,
      2,
    );
  }
}

export const workspaceStore = new WorkspaceStore();
