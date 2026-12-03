export interface LocalAccountPublic {
  uid: string;
  email: string;
  fullName: string;
  photoURL: string;
}

interface StoredLocalAccount {
  uid: string;
  email: string;
  fullName: string;
  photoURL: string;
  salt: string;
  passwordHash: string;
  hashAlgo: 'pbkdf2-sha256' | 'sha256';
  createdAt: string;
  updatedAt: string;
}

const ACCOUNTS_STORAGE_KEY = 'tokoscale_local_accounts_v1';
const REMEMBERED_ACCOUNT_KEY = 'tokoscale_remembered_account_v1';

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function hexToBytes(hex: string): Uint8Array {
  const clean = hex.length % 2 === 0 ? hex : `0${hex}`;
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function generateSaltHex(lengthBytes = 16): string {
  const buf = new Uint8Array(lengthBytes);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(buf);
  } else {
    for (let i = 0; i < buf.length; i++) {
      buf[i] = Math.floor(Math.random() * 256);
    }
  }
  return bytesToHex(buf);
}

function generateUid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `local_${crypto.randomUUID()}`;
  }
  return `local_${Date.now().toString(36)}_${generateSaltHex(8)}`;
}

function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

async function hashPassword(
  password: string,
  saltHex: string,
  preferredAlgo?: 'pbkdf2-sha256' | 'sha256'
): Promise<{ hash: string; algo: 'pbkdf2-sha256' | 'sha256' }> {
  const encoder = new TextEncoder();

  if (
    preferredAlgo !== 'sha256' &&
    typeof crypto !== 'undefined' &&
    crypto.subtle &&
    typeof crypto.subtle.importKey === 'function'
  ) {
    try {
      const keyMaterial = await crypto.subtle.importKey(
        'raw',
        encoder.encode(password),
        'PBKDF2',
        false,
        ['deriveBits']
      );
      const saltBytes = hexToBytes(saltHex);
      const saltBuffer = saltBytes.buffer.slice(
        saltBytes.byteOffset,
        saltBytes.byteOffset + saltBytes.byteLength
      ) as ArrayBuffer;
      const derivedBits = await crypto.subtle.deriveBits(
        {
          name: 'PBKDF2',
          salt: saltBuffer,
          iterations: 100_000,
          hash: 'SHA-256',
        },
        keyMaterial,
        256
      );
      return {
        hash: bytesToHex(new Uint8Array(derivedBits)),
        algo: 'pbkdf2-sha256',
      };
    } catch {
      // Fallback below
    }
  }

  if (typeof crypto !== 'undefined' && crypto.subtle && typeof crypto.subtle.digest === 'function') {
    const digest = await crypto.subtle.digest(
      'SHA-256',
      encoder.encode(`${saltHex}:${password}`)
    );
    return {
      hash: bytesToHex(new Uint8Array(digest)),
      algo: 'sha256',
    };
  }

  // Deterministic JS-only fallback for restricted environments without WebCrypto
  const input = `${saltHex}:${password}`;
  let h1 = 0x811c9dc5;
  let h2 = 0xdeadbeef;
  for (let i = 0; i < input.length; i++) {
    const c = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 0x01000193) >>> 0;
    h2 = Math.imul(h2 ^ (c + i), 0x85ebca6b) >>> 0;
  }
  return {
    hash: `${h1.toString(16).padStart(8, '0')}${h2.toString(16).padStart(8, '0')}`,
    algo: 'sha256',
  };
}

function readStoredAccounts(): StoredLocalAccount[] {
  try {
    const raw = window.localStorage.getItem(ACCOUNTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item) =>
        item &&
        typeof item.uid === 'string' &&
        typeof item.email === 'string' &&
        typeof item.passwordHash === 'string' &&
        typeof item.salt === 'string'
    );
  } catch {
    return [];
  }
}

function writeStoredAccounts(accounts: StoredLocalAccount[]): void {
  window.localStorage.setItem(ACCOUNTS_STORAGE_KEY, JSON.stringify(accounts));
}

function toPublicAccount(acc: StoredLocalAccount): LocalAccountPublic {
  return {
    uid: acc.uid,
    email: acc.email,
    fullName: acc.fullName || acc.email.split('@')[0] || 'Pemilik Bisnis',
    photoURL: acc.photoURL || '',
  };
}

export function saveRememberedLocalAccount(account: LocalAccountPublic): void {
  try {
    window.localStorage.setItem(REMEMBERED_ACCOUNT_KEY, JSON.stringify(account));
  } catch {
    // Ignore storage quota errors
  }
}

export function getRememberedLocalAccount(): LocalAccountPublic | null {
  try {
    const raw = window.localStorage.getItem(REMEMBERED_ACCOUNT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed.uid !== 'string' || typeof parsed.email !== 'string') {
      return null;
    }
    const accounts = readStoredAccounts();
    const match = accounts.find((a) => a.uid === parsed.uid);
    if (!match) {
      return null;
    }
    return toPublicAccount(match);
  } catch {
    return null;
  }
}

export function clearRememberedLocalAccount(): void {
  try {
    window.localStorage.removeItem(REMEMBERED_ACCOUNT_KEY);
  } catch {
    // Ignore
  }
}

export async function registerLocalAccount(
  fullName: string,
  email: string,
  password: string
): Promise<LocalAccountPublic> {
  const normalized = normalizeEmail(email);
  if (!normalized || !normalized.includes('@')) {
    throw new Error('Format alamat email tidak valid.');
  }
  if (password.length < 6) {
    throw new Error('Kata sandi minimal 6 karakter.');
  }

  const accounts = readStoredAccounts();
  if (accounts.some((a) => normalizeEmail(a.email) === normalized)) {
    throw new Error('Email ini sudah terdaftar di browser ini. Silakan masuk.');
  }

  const salt = generateSaltHex(16);
  const { hash, algo } = await hashPassword(password, salt);
  const now = new Date().toISOString();
  const created: StoredLocalAccount = {
    uid: generateUid(),
    email: normalized,
    fullName: fullName.trim() || normalized.split('@')[0] || 'Pemilik Bisnis',
    photoURL: '',
    salt,
    passwordHash: hash,
    hashAlgo: algo,
    createdAt: now,
    updatedAt: now,
  };

  writeStoredAccounts([...accounts, created]);
  const publicAcc = toPublicAccount(created);
  saveRememberedLocalAccount(publicAcc);
  return publicAcc;
}

export async function loginLocalAccount(
  email: string,
  password: string,
  rememberMe: boolean
): Promise<LocalAccountPublic> {
  const normalized = normalizeEmail(email);
  if (!normalized || !normalized.includes('@')) {
    throw new Error('Format alamat email tidak valid.');
  }
  if (!password) {
    throw new Error('Kata sandi wajib diisi.');
  }

  const accounts = readStoredAccounts();
  const account = accounts.find((a) => normalizeEmail(a.email) === normalized);
  if (!account) {
    throw new Error('Akun belum terdaftar di browser ini. Silakan daftar terlebih dahulu.');
  }

  const { hash } = await hashPassword(password, account.salt, account.hashAlgo);
  if (!constantTimeEqual(hash, account.passwordHash)) {
    throw new Error('Email atau kata sandi salah. Silakan periksa kembali.');
  }

  const publicAcc = toPublicAccount(account);
  if (rememberMe) {
    saveRememberedLocalAccount(publicAcc);
  } else {
    clearRememberedLocalAccount();
  }
  return publicAcc;
}

export async function resetLocalAccountPassword(
  email: string,
  newPassword: string
): Promise<void> {
  const normalized = normalizeEmail(email);
  if (!normalized || !normalized.includes('@')) {
    throw new Error('Format alamat email tidak valid.');
  }
  if (newPassword.length < 6) {
    throw new Error('Kata sandi baru minimal 6 karakter.');
  }

  const accounts = readStoredAccounts();
  const index = accounts.findIndex((a) => normalizeEmail(a.email) === normalized);
  if (index === -1) {
    throw new Error('Email tersebut tidak ditemukan pada akun tersimpan di browser ini.');
  }

  const salt = generateSaltHex(16);
  const { hash, algo } = await hashPassword(newPassword, salt);
  accounts[index] = {
    ...accounts[index],
    salt,
    passwordHash: hash,
    hashAlgo: algo,
    updatedAt: new Date().toISOString(),
  };
  writeStoredAccounts(accounts);
}

export function updateLocalAccountProfile(
  uid: string,
  patch: { fullName?: string; photoURL?: string }
): LocalAccountPublic | null {
  const accounts = readStoredAccounts();
  const index = accounts.findIndex((a) => a.uid === uid);
  if (index === -1) return null;

  accounts[index] = {
    ...accounts[index],
    ...(patch.fullName !== undefined ? { fullName: patch.fullName } : {}),
    ...(patch.photoURL !== undefined ? { photoURL: patch.photoURL } : {}),
    updatedAt: new Date().toISOString(),
  };
  writeStoredAccounts(accounts);
  const publicAcc = toPublicAccount(accounts[index]);
  try {
    const remembered = window.localStorage.getItem(REMEMBERED_ACCOUNT_KEY);
    if (remembered) {
      const parsed = JSON.parse(remembered);
      if (parsed?.uid === uid) {
        saveRememberedLocalAccount(publicAcc);
      }
    }
  } catch {
    // Ignore
  }
  return publicAcc;
}
