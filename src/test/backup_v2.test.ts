import { describe, expect, it } from 'vitest';
import { WorkspaceStore } from '@/lib/db';
import {
  BACKUP_FORMAT_ID,
  buildMarkdownZipBlob,
  createEncryptedBackupEnvelope,
  inspectEncryptedBackup,
} from '@/lib/backup';
import {
  bytesToBase64,
  DEFAULT_PBKDF2_ITERATIONS,
  deriveAesGcmKey,
  encryptString,
  generateRandomBytes,
  gzipCompress,
  gzipDecompress,
} from '@/lib/crypto';
import { generateId, sha256Hex } from '@/lib/utils';
import type {
  EncryptedBackupEnvelope,
  Note,
  Section,
  Subsection,
  WorkspacePayload,
} from '@/types/workspace';

function buildBookChapterPayload(): WorkspacePayload {
  const secId = generateId();
  const sub1Id = generateId();
  const sub2Id = generateId();
  const now = Date.now();

  const sections: Section[] = [
    {
      id: secId,
      name: 'Linear Algebra Book',
      icon: 'book',
      order: 0,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    },
  ];

  const subsections: Subsection[] = [
    {
      id: sub1Id,
      sectionId: secId,
      name: 'Chapter 1: Vector Spaces',
      order: 0,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    },
    {
      id: sub2Id,
      sectionId: secId,
      name: 'Chapter 2: Eigenvalues',
      order: 1,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    },
  ];

  const notes: Note[] = Array.from({ length: 12 }, (_, idx) => {
    const bodyText = `Section ${idx + 1}.1 — Vector spaces, basis theorems, orthogonal projections, and eigenvalues. `.repeat(
      35,
    );
    const contentJson = JSON.stringify({
      type: 'doc',
      content: [{ type: 'paragraph', content: [{ type: 'text', text: bodyText }] }],
    });
    return {
      id: generateId(),
      title: `Lesson ${idx + 1}`,
      contentJson,
      contentText: bodyText,
      sectionId: secId,
      subsectionId: idx < 6 ? sub1Id : sub2Id,
      tags: ['math', 'linear-algebra', idx % 2 === 0 ? 'theory' : 'exercises'],
      isPinned: idx === 0,
      isFavorite: idx === 1,
      createdAt: now + idx,
      updatedAt: now + idx,
      deletedAt: null,
      contentHash: `hash_${idx}`,
      syncVersion: 1,
      linkedNoteIds: [],
    };
  });

  return {
    formatVersion: 1,
    exportedAt: now,
    appVersion: '1.0.0',
    deviceId: 'test-device',
    sections,
    subsections,
    notes,
    revisions: [],
    attachments: [],
    savedSearches: [],
    templates: [],
  };
}

describe('Backup v2 Native Gzip Compression & Book Optimizations', () => {
  it('exports formatVersion 2 with gzip compression, smaller size, and exact round-trip restore', async () => {
    const payload = buildBookChapterPayload();
    const rawJson = JSON.stringify(payload);
    const expectedChecksum = await sha256Hex(rawJson);

    const envelope = await createEncryptedBackupEnvelope(payload, 'BookSecret42');
    expect(envelope.format).toBe(BACKUP_FORMAT_ID);
    expect(envelope.formatVersion).toBe(2);
    expect(envelope.compression).toBe('gzip');
    expect(envelope.sha256Checksum).toBe(expectedChecksum);

    // Gzip + Base64 ciphertext must be substantially smaller than raw uncompressed JSON
    const serializedEnvelope = JSON.stringify(envelope);
    expect(serializedEnvelope.length).toBeLessThan(rawJson.length * 0.4);

    const stages: string[] = [];
    const inspected = await inspectEncryptedBackup(
      serializedEnvelope,
      'BookSecret42',
      (stage) => stages.push(stage),
    );

    expect(stages).toEqual(['decrypting', 'decompressing']);
    expect(inspected.checksumValid).toBe(true);
    expect(inspected.envelope.formatVersion).toBe(2);
    expect(inspected.envelope.compression).toBe('gzip');
    expect(inspected.payload.sections).toEqual(payload.sections);
    expect(inspected.payload.subsections).toEqual(payload.subsections);
    expect(inspected.payload.notes).toEqual(payload.notes);

    // Checksum tampering fails cleanly
    const tampered: EncryptedBackupEnvelope = {
      ...envelope,
      sha256Checksum: 'deadbeef0000',
    };
    await expect(
      inspectEncryptedBackup(JSON.stringify(tampered), 'BookSecret42'),
    ).rejects.toThrow('SHA-256 checksum mismatch');
  });

  it('preserves 100% backward compatibility with legacy uncompressed formatVersion 1 backups', async () => {
    const payload = buildBookChapterPayload();
    const serialized = JSON.stringify(payload);
    const sha256Checksum = await sha256Hex(serialized);
    const salt = generateRandomBytes(16);
    const key = await deriveAesGcmKey(
      'LegacyPass123',
      salt,
      DEFAULT_PBKDF2_ITERATIONS,
    );
    const encrypted = await encryptString(serialized, key);

    // Legacy v1 envelope intentionally omits `compression`
    const legacyV1Envelope: EncryptedBackupEnvelope = {
      format: BACKUP_FORMAT_ID,
      formatVersion: 1,
      appVersion: payload.appVersion,
      createdAt: Date.now(),
      deviceId: payload.deviceId,
      manifest: {
        sectionCount: payload.sections.length,
        subsectionCount: payload.subsections.length,
        noteCount: payload.notes.length,
        attachmentCount: 0,
        revisionCount: 0,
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

    const stages: string[] = [];
    const inspected = await inspectEncryptedBackup(
      JSON.stringify(legacyV1Envelope),
      'LegacyPass123',
      (stage) => stages.push(stage),
    );

    expect(stages).toEqual(['decrypting']);
    expect(inspected.checksumValid).toBe(true);
    expect(inspected.envelope.formatVersion).toBe(1);
    expect(inspected.payload.sections).toEqual(payload.sections);
    expect(inspected.payload.subsections).toEqual(payload.subsections);
    expect(inspected.payload.notes).toEqual(payload.notes);
  });

  it('handles large (>100KB) native gzip compress/decompress and chunked base64 cleanly', async () => {
    const bigText = 'Linear Algebra — Proof of Cayley-Hamilton theorem.\n'.repeat(2500);
    const input = new TextEncoder().encode(bigText);
    expect(input.byteLength).toBeGreaterThan(100_000);

    const compressed = await gzipCompress(input);
    expect(compressed.byteLength).toBeLessThan(input.byteLength * 0.1);

    const b64 = bytesToBase64(compressed);
    expect(b64.length).toBeGreaterThan(0);

    const decompressed = await gzipDecompress(compressed);
    expect(new TextDecoder().decode(decompressed)).toBe(bigText);
  });

  it('loads lightweight note metadata for sidebar queries and defers full contentJson until note selection', async () => {
    const dbName = `test_meta_${generateId()}`;
    const store = new WorkspaceStore(dbName);
    await store.initializeWorkspace('BookPass999');

    const payload = buildBookChapterPayload();
    await store.replaceWorkspaceWithPayload(payload);

    const stubs = await store.getAllNoteMetadata();
    expect(stubs).toHaveLength(payload.notes.length);

    const firstExpected = payload.notes[0];
    const firstStub = stubs.find((n) => n.id === firstExpected.id);
    expect(firstStub).toBeDefined();
    expect(firstStub?.title).toBe(firstExpected.title);
    expect(firstStub?.sectionId).toBe(firstExpected.sectionId);
    expect(firstStub?.subsectionId).toBe(firstExpected.subsectionId);
    expect(firstStub?.tags).toEqual(firstExpected.tags);
    expect(firstStub?.updatedAt).toBe(firstExpected.updatedAt);
    expect(firstStub?.isPinned).toBe(true);
    expect(firstStub?.isFavorite).toBe(false);
    // Deferred heavy fields must be empty in metadata query
    expect(firstStub?.contentJson).toBe('');
    expect(firstStub?.contentText).toBe('');

    // Selecting a note loads full contentJson on demand
    const hydrated = await store.getNoteById(firstExpected.id);
    expect(hydrated?.contentJson).toBe(firstExpected.contentJson);
    expect(hydrated?.contentText).toBe(firstExpected.contentText);

    // Markdown ZIP export uses DEFLATE compression and remains non-empty
    const zipBlob = await buildMarkdownZipBlob(payload);
    expect(zipBlob.size).toBeGreaterThan(0);
    expect(zipBlob.size).toBeLessThan(JSON.stringify(payload).length * 0.4);
  });
});
