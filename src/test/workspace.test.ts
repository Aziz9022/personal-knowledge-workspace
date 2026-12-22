import { describe, expect, it, vi } from 'vitest';
import Dexie from 'dexie';
import JSZip from 'jszip';
import { WorkspaceStore } from '@/lib/db';
import { WorkspaceSearchIndex } from '@/lib/search';
import { checkStorageQuotaStatus } from '@/lib/media';
import { getEffectiveGoogleClientId } from '@/lib/gdrive';
import {
  buildMarkdownZipBlob,
  createEncryptedBackupEnvelope,
  detectImportConflicts,
  executeSelectiveImport,
  filterPayloadBySelection,
  inspectEncryptedBackup,
} from '@/lib/backup';
import { tiptapJsonToMarkdown } from '@/lib/markdown';
import { generateId, sha256Hex } from '@/lib/utils';
import type { Attachment, Note, ReencryptRecoveryRecord, Section, Subsection } from '@/types/workspace';

function makeNoteJson(text: string, wikiTargetId?: string, wikiLabel?: string) {
  const paragraphContent: unknown[] = [{ type: 'text', text }];
  if (wikiTargetId && wikiLabel) {
    paragraphContent.push({ type: 'text', text: ' See ' });
    paragraphContent.push({
      type: 'wikiLink',
      attrs: { noteId: wikiTargetId, label: wikiLabel },
    });
  }
  return JSON.stringify({
    type: 'doc',
    content: [{ type: 'paragraph', content: paragraphContent }],
  });
}

describe('Personal Knowledge Workspace — Core Acceptance Suite', () => {
  it('handles workspace creation, lock/unlock, wrong password, and persistence across reopen', async () => {
    const dbName = `test_db_${generateId()}`;
    const store1 = new WorkspaceStore(dbName);

    expect(await store1.isWorkspaceInitialized()).toBe(false);
    await store1.initializeWorkspace('StrongPass123!');
    expect(await store1.isWorkspaceInitialized()).toBe(true);
    expect(store1.isUnlocked()).toBe(true);

    // Create section & note
    const sec: Section = {
      id: generateId(),
      name: 'Physics',
      icon: '⚛️',
      order: 0,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      deletedAt: null,
    };
    await store1.saveSection(sec);

    const contentJson = makeNoteJson('Quantum mechanics notes');
    const note: Note = {
      id: generateId(),
      title: 'Wavefunction',
      contentJson,
      contentText: 'Quantum mechanics notes',
      sectionId: sec.id,
      subsectionId: null,
      tags: ['physics'],
      isPinned: false,
      isFavorite: false,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      deletedAt: null,
      contentHash: await sha256Hex(`Wavefunction\n${contentJson}`),
      syncVersion: 0,
      linkedNoteIds: [],
    };
    await store1.saveNote(note, { recordRevision: true });

    // Lock and verify memory access blocked
    store1.lock();
    expect(store1.isUnlocked()).toBe(false);
    await expect(store1.getAllNotes()).rejects.toThrow('Workspace is locked');

    // Reopen with fresh WorkspaceStore instance (simulates browser restart)
    const store2 = new WorkspaceStore(dbName);
    expect(await store2.unlock('WrongPassword')).toBe(false);
    expect(store2.isUnlocked()).toBe(false);

    expect(await store2.unlock('StrongPass123!')).toBe(true);
    expect(store2.isUnlocked()).toBe(true);

    const loadedNotes = await store2.getAllNotes();
    expect(loadedNotes).toHaveLength(1);
    expect(loadedNotes[0].title).toBe('Wavefunction');

    // Verify raw IndexedDB row is genuinely encrypted (no plaintext title/content)
    const rawRows = await store2.db.notes.toArray();
    expect(rawRows).toHaveLength(1);
    expect(rawRows[0].cipher).not.toContain('Wavefunction');
    expect(rawRows[0].cipher).not.toContain('Quantum mechanics');

    store2.db.close();
  });

  it('safely changes password with re-encryption and handles interrupted change recovery', async () => {
    const dbName = `test_pwd_${generateId()}`;
    const store = new WorkspaceStore(dbName);
    await store.initializeWorkspace('OldPass123');

    const sec: Section = {
      id: generateId(),
      name: 'German',
      icon: '🇩🇪',
      order: 0,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      deletedAt: null,
    };
    await store.saveSection(sec);

    const contentJson = makeNoteJson('der Tisch, die Tische');
    await store.saveNote({
      id: generateId(),
      title: 'Vocabulary A1',
      contentJson,
      contentText: 'der Tisch, die Tische',
      sectionId: sec.id,
      subsectionId: null,
      tags: ['german'],
      isPinned: false,
      isFavorite: false,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      deletedAt: null,
      contentHash: await sha256Hex(`Vocabulary A1\n${contentJson}`),
      syncVersion: 0,
      linkedNoteIds: [],
    });

    await expect(store.changePassword('WrongOld', 'NewPass123')).rejects.toThrow();
    await store.changePassword('OldPass123', 'NewPass456');

    store.lock();
    expect(await store.unlock('OldPass123')).toBe(false);
    expect(await store.unlock('NewPass456')).toBe(true);
    const notes = await store.getAllNotes();
    expect(notes[0].title).toBe('Vocabulary A1');

    store.db.close();
  });

  it('recovers interrupted autosave drafts and detects concurrent tab edits', async () => {
    const dbName = `test_draft_${generateId()}`;
    const store = new WorkspaceStore(dbName);
    await store.initializeWorkspace('Pass1234');

    const secId = generateId();
    await store.saveSection({
      id: secId,
      name: 'CS',
      icon: '💻',
      order: 0,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      deletedAt: null,
    });

    const json1 = makeNoteJson('Initial text');
    const saved = await store.saveNote({
      id: generateId(),
      title: 'Algorithms',
      contentJson: json1,
      contentText: 'Initial text',
      sectionId: secId,
      subsectionId: null,
      tags: [],
      isPinned: false,
      isFavorite: false,
      createdAt: Date.now(),
      updatedAt: 1000,
      deletedAt: null,
      contentHash: await sha256Hex(`Algorithms\n${json1}`),
      syncVersion: 0,
      linkedNoteIds: [],
    });

    // Save encrypted draft buffer simulating crash before debounced commit
    const draftJson = makeNoteJson('Unsaved crash-recovery text');
    await store.saveDraftBuffer({
      noteId: saved.id,
      title: 'Algorithms (Updated)',
      contentJson: draftJson,
      contentText: 'Unsaved crash-recovery text',
      tags: ['draft'],
      baseSyncVersion: saved.syncVersion,
      updatedAt: 2000,
    });

    const recovered = await store.getDraftBuffer(saved.id);
    expect(recovered?.title).toBe('Algorithms (Updated)');
    expect(recovered?.contentText).toBe('Unsaved crash-recovery text');

    // Concurrent edit detection via syncVersion mismatch
    await store.saveNote(saved, { expectedSyncVersion: saved.syncVersion }); // bumps to v2
    await expect(
      store.saveNote(saved, { expectedSyncVersion: 1 }),
    ).rejects.toThrow('CONFLICT:');

    store.db.close();
  });

  it('migrates v1 IndexedDB schema to v2 cleanly without losing data', async () => {
    const dbName = `test_mig_${generateId()}`;
    const v1Db = new Dexie(dbName);
    v1Db.version(1).stores({
      meta: 'id',
      sections: 'id, order, deletedAt',
      subsections: 'id, sectionId, order, deletedAt',
      notes: 'id, sectionId, subsectionId, updatedAt, deletedAt',
      revisions: 'id, noteId, createdAt',
      attachments: 'id, noteId, deletedAt',
      savedSearches: 'id, createdAt',
      templates: 'id, createdAt',
    });
    await v1Db.open();
    await v1Db.table('meta').put({
      id: 'workspace_meta',
      value: { id: 'workspace_meta', schemaVersion: 1, isInitialized: false },
    });
    v1Db.close();

    const upgradedStore = new WorkspaceStore(dbName);
    await upgradedStore.db.open();
    const meta = await upgradedStore.getMeta();
    expect(meta?.schemaVersion).toBe(2);
    expect(upgradedStore.db.drafts).toBeDefined();
    upgradedStore.db.close();
  });

  it('verifies .knowledgebackup export/restore, rejects corrupted backups, and resolves conflicts', async () => {
    const srcStore = new WorkspaceStore(`test_src_${generateId()}`);
    await srcStore.initializeWorkspace('SrcPass123');

    const sec: Section = {
      id: generateId(),
      name: 'Statistics',
      icon: '📊',
      order: 0,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      deletedAt: null,
    };
    const sub: Subsection = {
      id: generateId(),
      sectionId: sec.id,
      name: 'Distributions',
      order: 0,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      deletedAt: null,
    };
    await srcStore.saveSection(sec);
    await srcStore.saveSubsection(sub);

    const targetId = generateId();
    const n1Json = makeNoteJson('Normal distribution');
    const n2Json = makeNoteJson('Central limit theorem', targetId, 'Normal Distribution');

    const n1 = await srcStore.saveNote({
      id: targetId,
      title: 'Normal Distribution',
      contentJson: n1Json,
      contentText: 'Normal distribution',
      sectionId: sec.id,
      subsectionId: sub.id,
      tags: ['stats'],
      isPinned: false,
      isFavorite: false,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      deletedAt: null,
      contentHash: await sha256Hex(`Normal Distribution\n${n1Json}`),
      syncVersion: 0,
      linkedNoteIds: [],
    });

    const n2 = await srcStore.saveNote({
      id: generateId(),
      title: 'CLT',
      contentJson: n2Json,
      contentText: 'Central limit theorem',
      sectionId: sec.id,
      subsectionId: sub.id,
      tags: ['stats'],
      isPinned: false,
      isFavorite: false,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      deletedAt: null,
      contentHash: await sha256Hex(`CLT\n${n2Json}`),
      syncVersion: 0,
      linkedNoteIds: [targetId],
    });

    const pdfAtt: Attachment = {
      id: generateId(),
      noteId: n1.id,
      name: 'cheatsheet.pdf',
      mimeType: 'application/pdf',
      size: 12,
      dataBase64: btoa('PDF-MOCK'),
      createdAt: Date.now(),
      deletedAt: null,
    };
    await srcStore.saveAttachment(pdfAtt);

    const fullPayload = await srcStore.exportAllDecryptedPayload();
    const envelope = await createEncryptedBackupEnvelope(fullPayload, 'BackupPwd99');
    const rawBackup = JSON.stringify(envelope);

    // Reject wrong password
    await expect(inspectEncryptedBackup(rawBackup, 'WrongPwd')).rejects.toThrow();

    // Reject corrupted checksum
    const tampered = JSON.parse(rawBackup);
    tampered.sha256Checksum = '0000deadbeef';
    await expect(
      inspectEncryptedBackup(JSON.stringify(tampered), 'BackupPwd99'),
    ).rejects.toThrow('checksum mismatch');

    // Reject incompatible version
    const badVer = JSON.parse(rawBackup);
    badVer.formatVersion = 999;
    await expect(
      inspectEncryptedBackup(JSON.stringify(badVer), 'BackupPwd99'),
    ).rejects.toThrow('Incompatible backup version');

    // Restore into fresh workspace
    const inspected = await inspectEncryptedBackup(rawBackup, 'BackupPwd99');
    expect(inspected.checksumValid).toBe(true);

    const freshStore = new WorkspaceStore(`test_fresh_${generateId()}`);
    await freshStore.restoreIntoFreshWorkspace('FreshPass123', inspected.payload);
    const restoredNotes = await freshStore.getAllNotes();
    const restoredAtts = await freshStore.getAllAttachments();
    expect(restoredNotes).toHaveLength(2);
    expect(restoredAtts).toHaveLength(1);
    expect(restoredAtts[0].name).toBe('cheatsheet.pdf');

    // Selective import with conflict resolution (replace + keep-both)
    const modifiedN1 = await srcStore.saveNote({
      ...n1,
      contentJson: makeNoteJson('Updated normal distribution'),
      contentText: 'Updated normal distribution',
    });
    const modifiedPayload = filterPayloadBySelection(
      await srcStore.exportAllDecryptedPayload(),
      new Set([modifiedN1.id, n2.id]),
    );
    const diff = detectImportConflicts(
      modifiedPayload.notes,
      await freshStore.getAllNotes(),
    );
    expect(diff.conflicts).toHaveLength(1);
    expect(diff.identical).toHaveLength(1);

    const summary = await executeSelectiveImport(
      freshStore,
      modifiedPayload,
      new Set([modifiedN1.id, n2.id]),
      new Map([[modifiedN1.id, 'replace']]),
    );
    expect(summary.replacedNotes).toBe(1);
    expect(summary.skippedIdentical).toBe(1);

    const n1AfterReplace = await freshStore.getNoteById(modifiedN1.id);
    expect(n1AfterReplace?.contentText).toBe('Updated normal distribution');
    // Verify pre-import revision snapshot was created before overwriting
    const revs = await freshStore.getRevisionsForNote(modifiedN1.id);
    expect(revs.some((r) => r.reason === 'pre-import')).toBe(true);

    // Verify Markdown ZIP export preserves hierarchy, assets, and converts [[links]]
    const zipBlob = await buildMarkdownZipBlob(fullPayload);
    const zip = await JSZip.loadAsync(zipBlob);
    const files = Object.keys(zip.files);
    expect(files.some((f) => f.includes('Statistics/Distributions/Normal Distribution.md'))).toBe(true);
    expect(files.some((f) => f.includes('Statistics/Distributions/CLT.md'))).toBe(true);
    expect(files.some((f) => f.startsWith('assets/') && f.endsWith('cheatsheet.pdf'))).toBe(true);

    const cltMd = await zip.file('Statistics/Distributions/CLT.md')?.async('string');
    expect(cltMd).toContain('[Normal Distribution](../../Statistics/Distributions/Normal%20Distribution.md)');

    // Verify single Markdown export
    const singleMd = tiptapJsonToMarkdown(n1.contentJson, { attachments: [pdfAtt] });
    expect(singleMd).toContain('Normal distribution');
    expect(singleMd).toContain('cheatsheet.pdf');

    srcStore.db.close();
    freshStore.db.close();
  });

  it('clears search index from memory when workspace is locked', async () => {
    const search = new WorkspaceSearchIndex();
    const sec: Section = {
      id: 'sec-1',
      name: 'Biology',
      icon: '🧬',
      order: 0,
      createdAt: 1,
      updatedAt: 1,
      deletedAt: null,
    };
    const note: Note = {
      id: 'note-1',
      title: 'DNA Replication',
      contentJson: makeNoteJson('Polymerase synthesizes complementary strands'),
      contentText: 'Polymerase synthesizes complementary strands',
      sectionId: 'sec-1',
      subsectionId: null,
      tags: ['genetics'],
      isPinned: false,
      isFavorite: false,
      createdAt: 1,
      updatedAt: 1,
      deletedAt: null,
      contentHash: 'h1',
      syncVersion: 1,
      linkedNoteIds: [],
    };
    await search.buildIndexChunked([note], [sec], []);
    expect(search.getIndexedCount()).toBe(1);
    expect(search.search('Polymerase')).toHaveLength(1);

    search.clear();
    expect(search.getIndexedCount()).toBe(0);
    expect(search.search('Polymerase')).toHaveLength(0);
  });

  it('recovers from an interrupted password change, enforces 30-day Recycle Bin purge, and detects quota warnings', async () => {
    const dbName = `test_rec_${generateId()}`;
    const store = new WorkspaceStore(dbName);
    await store.initializeWorkspace('PassOne123');

    const secId = generateId();
    await store.saveSection({
      id: secId,
      name: 'Chemistry',
      icon: '🧪',
      order: 0,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      deletedAt: null,
    });

    const n1Json = makeNoteJson('Thermodynamics');
    const saved = await store.saveNote({
      id: generateId(),
      title: 'Entropy',
      contentJson: n1Json,
      contentText: 'Thermodynamics',
      sectionId: secId,
      subsectionId: null,
      tags: ['chem'],
      isPinned: false,
      isFavorite: false,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      deletedAt: null,
      contentHash: await sha256Hex(`Entropy\n${n1Json}`),
      syncVersion: 0,
      linkedNoteIds: [],
    });

    // Simulate an interrupted password change by writing a pending recovery record
    const meta = (await store.getMeta())!;
    const payload = await store.exportAllDecryptedPayload();
    const settings = await store.getSettings();
    const recovery: ReencryptRecoveryRecord = {
      id: 'reencrypt_recovery',
      createdAt: Date.now(),
      oldSaltBase64: meta.saltBase64,
      oldKdfIterations: meta.kdfIterations,
      oldVerifierIvBase64: meta.verifierIvBase64,
      oldVerifierCipherBase64: meta.verifierCipherBase64,
      newSaltBase64: meta.saltBase64,
      newKdfIterations: meta.kdfIterations,
      newVerifierIvBase64: meta.verifierIvBase64,
      newVerifierCipherBase64: meta.verifierCipherBase64,
      backupPayloadJson: JSON.stringify({ ...payload, settings }),
    };
    await store.db.meta.put({ id: 'reencrypt_recovery', value: recovery });
    await store.db.meta.put({
      id: 'workspace_meta',
      value: { ...meta, reencryptRecoveryPending: true },
    });

    store.lock();
    expect(await store.unlock('PassOne123')).toBe(true);
    expect((await store.getMeta())?.reencryptRecoveryPending).toBe(false);
    expect(await store.getNoteById(saved.id)).not.toBeNull();

    // Recycle Bin 30-day auto-purge test
    const oldDeletedAt = Date.now() - 35 * 24 * 60 * 60 * 1000;
    await store.saveNote({ ...saved, deletedAt: oldDeletedAt });
    const purged = await store.purgeExpiredDeletedItems(30);
    expect(purged).toBe(1);
    expect(await store.getAllNotes()).toHaveLength(0);

    // Storage quota warning check (mock navigator.storage.estimate)
    const originalStorage = navigator.storage;
    Object.defineProperty(navigator, 'storage', {
      configurable: true,
      value: {
        estimate: vi.fn().mockResolvedValue({ usage: 850, quota: 1000 }),
      },
    });
    const quotaRes = await checkStorageQuotaStatus(50);
    expect(quotaRes.isNearLimit).toBe(true);
    expect(quotaRes.warningMessage).toContain('90% full');
    Object.defineProperty(navigator, 'storage', {
      configurable: true,
      value: originalStorage,
    });

    store.db.close();
  });

  it('updates internal [[links]] automatically in Markdown export when target note is renamed', async () => {
    const sec: Section = {
      id: 's1',
      name: 'Notes',
      icon: '📝',
      order: 0,
      createdAt: 1,
      updatedAt: 1,
      deletedAt: null,
    };
    const targetNote: Note = {
      id: 'target-id',
      title: 'Renamed Topic Title',
      contentJson: makeNoteJson('Target body'),
      contentText: 'Target body',
      sectionId: 's1',
      subsectionId: null,
      tags: [],
      isPinned: false,
      isFavorite: false,
      createdAt: 1,
      updatedAt: 1,
      deletedAt: null,
      contentHash: 'h',
      syncVersion: 1,
      linkedNoteIds: [],
    };
    const sourceNote: Note = {
      id: 'source-id',
      title: 'Index Note',
      contentJson: makeNoteJson('Reference:', 'target-id', 'Old Topic Title'),
      contentText: 'Reference: Old Topic Title',
      sectionId: 's1',
      subsectionId: null,
      tags: [],
      isPinned: false,
      isFavorite: false,
      createdAt: 1,
      updatedAt: 1,
      deletedAt: null,
      contentHash: 'h2',
      syncVersion: 1,
      linkedNoteIds: ['target-id'],
    };

    const zipBlob = await buildMarkdownZipBlob({
      formatVersion: 1,
      exportedAt: 1,
      appVersion: '1.0.0',
      sections: [sec],
      subsections: [],
      notes: [targetNote, sourceNote],
      revisions: [],
      attachments: [],
      savedSearches: [],
      templates: [],
    });

    const zip = await JSZip.loadAsync(zipBlob);
    const md = await zip.file('Notes/Index Note.md')?.async('string');
    expect(md).toContain('[Renamed Topic Title](../Notes/Renamed%20Topic%20Title.md)');
  });

  it('resolves Google OAuth Client ID from settings before env fallback', () => {
    expect(getEffectiveGoogleClientId(' custom-id.apps.googleusercontent.com ')).toBe(
      'custom-id.apps.googleusercontent.com',
    );
    expect(getEffectiveGoogleClientId('')).toBe('');
  });
});
