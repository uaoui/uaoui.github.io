import type { EncryptedPayload } from '@/types/content'

const encoder = new TextEncoder()
const decoder = new TextDecoder()
const PBKDF2_ITERATIONS = 210_000

function fromBase64(value: string): Uint8Array<ArrayBuffer> {
  const binary = window.atob(value)
  const bytes = new Uint8Array(binary.length)
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index)
  }
  return bytes
}

export async function deriveKey(password: string, salt: string): Promise<CryptoKey> {
  const keyMaterial = await window.crypto.subtle.importKey(
    'raw',
    encoder.encode(password),
    'PBKDF2',
    false,
    ['deriveKey'],
  )

  return window.crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: fromBase64(salt),
      iterations: PBKDF2_ITERATIONS,
      hash: 'SHA-256',
    },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  )
}

export async function decryptBytesWithKey(
  key: CryptoKey,
  payload: EncryptedPayload,
): Promise<Uint8Array<ArrayBuffer>> {
  const decrypted = await window.crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: fromBase64(payload.iv) },
    key,
    fromBase64(payload.data),
  )
  return new Uint8Array(decrypted)
}

export async function decryptRawBytesWithKey(
  key: CryptoKey,
  ivBase64: string,
  ciphertext: ArrayBuffer,
): Promise<Uint8Array<ArrayBuffer>> {
  const decrypted = await window.crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: fromBase64(ivBase64) },
    key,
    ciphertext,
  )
  return new Uint8Array(decrypted)
}

export async function decryptWithKey(
  key: CryptoKey,
  payload: EncryptedPayload,
): Promise<string> {
  const decrypted = await window.crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: fromBase64(payload.iv) },
    key,
    fromBase64(payload.data),
  )
  return decoder.decode(decrypted)
}

export async function decryptWithPassword(
  password: string,
  payload: EncryptedPayload,
): Promise<string> {
  if (!payload.salt) throw new Error('缺少加密盐值')
  const key = await deriveKey(password, payload.salt)
  return decryptWithKey(key, payload)
}
