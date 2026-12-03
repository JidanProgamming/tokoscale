import {
  getRecordByIndex,
  migrateLegacyLocalStorageIfNeeded,
  openDatabase,
  putRecord,
  STORE_USERS,
  type StoredSessionRecord,
  type StoredUserRecord,
} from './databaseService';
import {
  clearActiveSession,
  createSession,
  validateActiveSession,
} from './sessionService';
import { initializeUserWorkspace } from './dataService';

export interface LocalAuthUser {
  id: string;
  uid: string;
  username: string;
  email: string;
  displayName: string;
  createdAt: string;
}

const PBKDF2_ITERATIONS = 100_000;

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function hexToBytes(hex: string): Uint8Array {
  const clean = hex.trim();
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function generateSaltHex(byteLength = 16): string {
  const bytes = new Uint8Array(byteLength);
  if (typeof globalThis.crypto?.getRandomValues === 'function') {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  return bytesToHex(bytes);
}

function constantTimeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

// Pure-JS SHA-256 fallback ONLY when Web Crypto SubtleCrypto is unavailable
function sha256HexFallback(input: string): string {
  const bytes = new TextEncoder().encode(input);
  const K = new Uint32Array([
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
  ]);
  const H = new Uint32Array([
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
    0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
  ]);
  const bitLen = bytes.length * 8;
  const paddedLen = Math.ceil((bytes.length + 9) / 64) * 64;
  const padded = new Uint8Array(paddedLen);
  padded.set(bytes);
  padded[bytes.length] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(paddedLen - 4, bitLen >>> 0, false);
  view.setUint32(paddedLen - 8, Math.floor(bitLen / 0x100000000), false);

  const rotr = (x: number, n: number) => (x >>> n) | (x << (32 - n));
  const w = new Uint32Array(64);
  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let i = 0; i < 16; i++) w[i] = view.getUint32(offset + i * 4, false);
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }
    let [a, b, c, d, e, f, g, h] = H;
    for (let i = 0; i < 64; i++) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + K[i] + w[i]) >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;
      h = g; g = f; f = e; e = (d + temp1) >>> 0;
      d = c; c = b; b = a; a = (temp1 + temp2) >>> 0;
    }
    H[0] = (H[0] + a) >>> 0; H[1] = (H[1] + b) >>> 0;
    H[2] = (H[2] + c) >>> 0; H[3] = (H[3] + d) >>> 0;
    H[4] = (H[4] + e) >>> 0; H[5] = (H[5] + f) >>> 0;
    H[6] = (H[6] + g) >>> 0; H[7] = (H[7] + h) >>> 0;
  }
  return Array.from(H, (x) => x.toString(16).padStart(8, '0')).join('');
}

async function derivePbkdf2Hash(
  password: string,
  saltHex: string,
  iterations = PBKDF2_ITERATIONS
): Promise<{ passwordHash: string; passwordSalt: string }> {
  if (typeof globalThis.crypto?.subtle !== 'undefined') {
    const keyMaterial = await globalThis.crypto.subtle.importKey(
      'raw',
      new TextEncoder().encode(password),
      'PBKDF2',
      false,
      ['deriveBits']
    );
    const rawSalt = hexToBytes(saltHex);
    const saltBuffer = new Uint8Array(rawSalt.length);
    saltBuffer.set(rawSalt);
    const derivedBits = await globalThis.crypto.subtle.deriveBits(
      {
        name: 'PBKDF2',
        salt: saltBuffer,
        iterations,
        hash: 'SHA-256',
      },
      keyMaterial,
      256
    );
    const digestHex = bytesToHex(new Uint8Array(derivedBits));
    return {
      passwordHash: `pbkdf2$${iterations}$${saltHex}$${digestHex}`,
      passwordSalt: saltHex,
    };
  }
  const digestHex = sha256HexFallback(`${saltHex}:${password}:tokoscale-local-v1`);
  return {
    passwordHash: `sha256$${saltHex}$${digestHex}`,
    passwordSalt: saltHex,
  };
}

export async function hashPasswordWithSalt(password: string): Promise<{
  passwordHash: string;
  passwordSalt: string;
}> {
  const saltHex = generateSaltHex(16);
  return derivePbkdf2Hash(password, saltHex, PBKDF2_ITERATIONS);
}

export async function verifyPasswordHash(
  password: string,
  storedHash: string,
  storedSalt?: string
): Promise<boolean> {
  const parts = storedHash.split('$');
  if (parts[0] === 'pbkdf2' && parts.length === 4) {
    const iterations = Number(parts[1]) || PBKDF2_ITERATIONS;
    const saltHex = storedSalt || parts[2];
    const expectedHex = parts[3];
    if (typeof globalThis.crypto?.subtle === 'undefined') return false;
    const derived = await derivePbkdf2Hash(password, saltHex, iterations);
    const actualHex = derived.passwordHash.split('$')[3] || '';
    return constantTimeEqualHex(actualHex, expectedHex);
  }
  if (parts[0] === 'sha256' && parts.length === 3) {
    const saltHex = storedSalt || parts[1];
    const expectedHex = parts[2];
    const actualHex = sha256HexFallback(`${saltHex}:${password}:tokoscale-local-v1`);
    return constantTimeEqualHex(actualHex, expectedHex);
  }
  return false;
}

function toLocalAuthUser(record: StoredUserRecord): LocalAuthUser {
  return {
    id: record.id,
    uid: record.id,
    username: record.username,
    email: record.email,
    displayName: record.username,
    createdAt: record.createdAt,
  };
}

export function isValidEmailFormat(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

function generateUserId(): string {
  if (typeof globalThis.crypto?.randomUUID === 'function') {
    return `usr_${globalThis.crypto.randomUUID()}`;
  }
  return `usr_${Date.now()}_${generateSaltHex(6)}`;
}

export async function initAuthStorage(): Promise<void> {
  if (typeof globalThis.indexedDB !== 'undefined') {
    await openDatabase();
  }
  await migrateLegacyLocalStorageIfNeeded();
}

export async function registerUser(input: {
  username: string;
  email: string;
  password: string;
  confirmPassword: string;
}): Promise<{ user: LocalAuthUser; session: StoredSessionRecord }> {
  await initAuthStorage();

  const cleanName = input.username.trim();
  const normalizedEmail = input.email.trim().toLowerCase();

  if (!cleanName) {
    throw new Error('Nama pengguna wajib diisi untuk mendaftar.');
  }
  if (!isValidEmailFormat(normalizedEmail)) {
    throw new Error('Format alamat email tidak valid.');
  }
  if (input.password.length < 6) {
    throw new Error('Kata sandi minimal 6 karakter.');
  }
  if (input.password !== input.confirmPassword) {
    throw new Error('Konfirmasi kata sandi tidak cocok.');
  }

  const existing = await getRecordByIndex<StoredUserRecord>(
    STORE_USERS,
    'by_email',
    normalizedEmail
  );
  if (existing) {
    throw new Error(
      'Email ini sudah terdaftar di browser ini. Silakan masuk atau gunakan email lain.'
    );
  }

  const userId = generateUserId();
  const now = new Date().toISOString();
  const { passwordHash, passwordSalt } = await hashPasswordWithSalt(input.password);

  const userRecord: StoredUserRecord = {
    id: userId,
    username: cleanName,
    email: normalizedEmail,
    passwordHash,
    passwordSalt,
    createdAt: now,
    updatedAt: now,
  };

  await putRecord(STORE_USERS, userRecord);
  await initializeUserWorkspace(userId, normalizedEmail, cleanName);
  const session = await createSession(userId, true);

  return {
    user: toLocalAuthUser(userRecord),
    session,
  };
}

export async function loginUser(input: {
  email: string;
  password: string;
  rememberMe: boolean;
}): Promise<{ user: LocalAuthUser; session: StoredSessionRecord }> {
  await initAuthStorage();

  const normalizedEmail = input.email.trim().toLowerCase();
  if (!isValidEmailFormat(normalizedEmail)) {
    throw new Error('Masukkan alamat email yang valid.');
  }
  if (!input.password) {
    throw new Error('Kata sandi wajib diisi.');
  }

  const account = await getRecordByIndex<StoredUserRecord>(
    STORE_USERS,
    'by_email',
    normalizedEmail
  );
  if (!account) {
    throw new Error('Email atau kata sandi salah. Silakan periksa kembali.');
  }

  const valid = await verifyPasswordHash(
    input.password,
    account.passwordHash,
    account.passwordSalt
  );
  if (!valid) {
    throw new Error('Email atau kata sandi salah. Silakan periksa kembali.');
  }

  await initializeUserWorkspace(account.id, account.email, account.username);
  const session = await createSession(account.id, input.rememberMe);

  return {
    user: toLocalAuthUser(account),
    session,
  };
}

export async function resetUserPassword(input: {
  email: string;
  newPassword: string;
  confirmPassword: string;
}): Promise<void> {
  await initAuthStorage();

  const normalizedEmail = input.email.trim().toLowerCase();
  if (!isValidEmailFormat(normalizedEmail)) {
    throw new Error('Format alamat email tidak valid.');
  }
  if (input.newPassword.length < 6) {
    throw new Error('Kata sandi baru minimal 6 karakter.');
  }
  if (input.newPassword !== input.confirmPassword) {
    throw new Error('Konfirmasi kata sandi baru tidak cocok.');
  }

  const account = await getRecordByIndex<StoredUserRecord>(
    STORE_USERS,
    'by_email',
    normalizedEmail
  );
  if (!account) {
    throw new Error('Akun dengan email tersebut belum terdaftar di browser ini.');
  }

  const { passwordHash, passwordSalt } = await hashPasswordWithSalt(input.newPassword);
  await putRecord(STORE_USERS, {
    ...account,
    passwordHash,
    passwordSalt,
    updatedAt: new Date().toISOString(),
  });
}

export async function restoreAuthSession(): Promise<{
  user: LocalAuthUser | null;
  session: StoredSessionRecord | null;
  expired: boolean;
}> {
  await initAuthStorage();
  const result = await validateActiveSession();
  if (!result.user || !result.session) {
    return { user: null, session: null, expired: result.expired };
  }
  return {
    user: toLocalAuthUser(result.user),
    session: result.session,
    expired: false,
  };
}

export async function logoutUser(): Promise<void> {
  await clearActiveSession();
}
