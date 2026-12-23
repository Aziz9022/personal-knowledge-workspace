import type { EncryptedBlob } from '@/types/workspace';

export const DEFAULT_PBKDF2_ITERATIONS = 310_000;
export const VERIFIER_PLAINTEXT = 'PKW_WORKSPACE_VERIFIER_V1';

export function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

export function base64ToBytes(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function generateRandomBytes(length: number): Uint8Array {
  const arr = new Uint8Array(length);
  crypto.getRandomValues(arr);
  return arr;
}

export async function deriveAesGcmKey(
  password: string,
  salt: Uint8Array,
  iterations: number = DEFAULT_PBKDF2_ITERATIONS,
): Promise<CryptoKey> {
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(password),
    'PBKDF2',
    false,
    ['deriveKey'],
  );

  return crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: salt as BufferSource,
      iterations,
      hash: 'SHA-256',
    },
    keyMaterial,
    {
      name: 'AES-GCM',
      length: 256,
    },
    false,
    ['encrypt', 'decrypt'],
  );
}

async function transformWithStream(
  data: Uint8Array,
  stream: CompressionStream | DecompressionStream,
): Promise<Uint8Array> {
  const writer = stream.writable.getWriter();
  const reader = stream.readable.getReader();

  const writeAll = (async () => {
    await writer.write(data as BufferSource);
    await writer.close();
  })();

  const chunks: Uint8Array[] = [];
  let totalLength = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    totalLength += value.byteLength;
  }
  await writeAll;

  const result = new Uint8Array(totalLength);
  let offset = 0;
  for (const chunk of chunks) {
    result.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return result;
}

export async function gzipCompress(data: Uint8Array): Promise<Uint8Array> {
  return transformWithStream(data, new CompressionStream('gzip'));
}

export async function gzipDecompress(data: Uint8Array): Promise<Uint8Array> {
  return transformWithStream(data, new DecompressionStream('gzip'));
}

export async function encryptBytes(
  plainBytes: Uint8Array,
  key: CryptoKey,
): Promise<EncryptedBlob> {
  const iv = generateRandomBytes(12);
  const cipherBuffer = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: iv as BufferSource },
    key,
    plainBytes as BufferSource,
  );
  return {
    iv: bytesToBase64(iv),
    cipher: bytesToBase64(new Uint8Array(cipherBuffer)),
  };
}

export async function decryptBytes(
  blob: EncryptedBlob,
  key: CryptoKey,
): Promise<Uint8Array> {
  const iv = base64ToBytes(blob.iv);
  const cipher = base64ToBytes(blob.cipher);
  const plainBuffer = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: iv as BufferSource },
    key,
    cipher as BufferSource,
  );
  return new Uint8Array(plainBuffer);
}

export async function encryptString(
  plaintext: string,
  key: CryptoKey,
): Promise<EncryptedBlob> {
  return encryptBytes(new TextEncoder().encode(plaintext), key);
}

export async function decryptString(
  blob: EncryptedBlob,
  key: CryptoKey,
): Promise<string> {
  const bytes = await decryptBytes(blob, key);
  return new TextDecoder().decode(bytes);
}

export async function encryptJson<T>(data: T, key: CryptoKey): Promise<EncryptedBlob> {
  return encryptString(JSON.stringify(data), key);
}

export async function decryptJson<T>(blob: EncryptedBlob, key: CryptoKey): Promise<T> {
  const json = await decryptString(blob, key);
  return JSON.parse(json) as T;
}

export async function createKeyVerifier(key: CryptoKey): Promise<EncryptedBlob> {
  return encryptString(VERIFIER_PLAINTEXT, key);
}

export async function verifyKeyWithVerifier(
  key: CryptoKey,
  verifier: EncryptedBlob,
): Promise<boolean> {
  try {
    const plain = await decryptString(verifier, key);
    return plain === VERIFIER_PLAINTEXT;
  } catch {
    return false;
  }
}
