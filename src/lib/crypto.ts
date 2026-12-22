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

export async function encryptString(
  plaintext: string,
  key: CryptoKey,
): Promise<EncryptedBlob> {
  const iv = generateRandomBytes(12);
  const encoded = new TextEncoder().encode(plaintext);
  const cipherBuffer = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: iv as BufferSource },
    key,
    encoded,
  );
  return {
    iv: bytesToBase64(iv),
    cipher: bytesToBase64(new Uint8Array(cipherBuffer)),
  };
}

export async function decryptString(
  blob: EncryptedBlob,
  key: CryptoKey,
): Promise<string> {
  const iv = base64ToBytes(blob.iv);
  const cipher = base64ToBytes(blob.cipher);
  const plainBuffer = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: iv as BufferSource },
    key,
    cipher as BufferSource,
  );
  return new TextDecoder().decode(plainBuffer);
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
