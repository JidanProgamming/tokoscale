import { supabase } from './supabaseClient';

// Modular IndexedDB connection & schema manager for TokoScale local persistence.
// Stores:
// - users:      { id, username, email, passwordHash, passwordSalt, createdAt, updatedAt }
// - sessions:   { sessionId, userId, rememberMe, createdAt, expiresAt }
// - userData:   { id: `${userId}:${dataType}`, userId, dataType, data, createdAt, updatedAt }

export const IDB_NAME = 'tokoscale_local_db_v1';
export const IDB_VERSION = 1;

export const STORE_USERS = 'users';
export const STORE_SESSIONS = 'sessions';
export const STORE_USER_DATA = 'userData';

export type StoreName = typeof STORE_USERS | typeof STORE_SESSIONS | typeof STORE_USER_DATA;

export interface StoredUserRecord {
  id: string;
  username: string;
  email: string;
  passwordHash: string;
  passwordSalt: string;
  createdAt: string;
  updatedAt: string;
}

export interface StoredSessionRecord {
  sessionId: string;
  userId: string;
  rememberMe: boolean;
  createdAt: string;
  expiresAt: string;
}

export interface StoredUserDataRecord<T = unknown> {
  id: string;
  userId: string;
  dataType: string;
  data: T;
  createdAt: string;
  updatedAt: string;
}

// Optional in-memory fallback ONLY for non-browser test runners where indexedDB does not exist.
const memoryStores: Record<StoreName, Map<string, any>> = {
  users: new Map(),
  sessions: new Map(),
  userData: new Map(),
};

function hasNativeIndexedDb(): boolean {
  return typeof globalThis !== 'undefined' && typeof globalThis.indexedDB !== 'undefined';
}

let dbPromise: Promise<IDBDatabase> | null = null;

export function resetDatabaseConnectionForTest() {
  dbPromise = null;
  memoryStores.users.clear();
  memoryStores.sessions.clear();
  memoryStores.userData.clear();
}

export function openDatabase(): Promise<IDBDatabase> {
  if (!hasNativeIndexedDb()) {
    return Promise.reject(new Error('IndexedDB tidak tersedia di lingkungan ini.'));
  }

  if (dbPromise) return dbPromise;

  dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
    const request = globalThis.indexedDB.open(IDB_NAME, IDB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;

      if (!db.objectStoreNames.contains(STORE_USERS)) {
        const usersStore = db.createObjectStore(STORE_USERS, { keyPath: 'id' });
        usersStore.createIndex('by_email', 'email', { unique: true });
      }

      if (!db.objectStoreNames.contains(STORE_SESSIONS)) {
        const sessionsStore = db.createObjectStore(STORE_SESSIONS, { keyPath: 'sessionId' });
        sessionsStore.createIndex('by_userId', 'userId', { unique: false });
      }

      if (!db.objectStoreNames.contains(STORE_USER_DATA)) {
        const dataStore = db.createObjectStore(STORE_USER_DATA, { keyPath: 'id' });
        dataStore.createIndex('by_userId', 'userId', { unique: false });
        dataStore.createIndex('by_userId_dataType', ['userId', 'dataType'], { unique: true });
      }
    };

    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => {
        db.close();
        dbPromise = null;
      };
      resolve(db);
    };

    request.onerror = () => {
      dbPromise = null;
      reject(request.error || new Error('Gagal membuka database IndexedDB lokal.'));
    };

    request.onblocked = () => {
      dbPromise = null;
      reject(new Error('Database IndexedDB diblokir oleh tab lain. Tutup tab lain dan muat ulang.'));
    };
  });

  return dbPromise;
}

function idbRequestToPromise<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('Operasi IndexedDB gagal.'));
  });
}

export async function getRecord<T>(storeName: StoreName, key: string): Promise<T | null> {
  if (!hasNativeIndexedDb()) {
    return (memoryStores[storeName].get(key) as T | undefined) ?? null;
  }
  const db = await openDatabase();
  const tx = db.transaction(storeName, 'readonly');
  const store = tx.objectStore(storeName);
  const res = await idbRequestToPromise<T | undefined>(store.get(key));
  return res ?? null;
}

export async function getRecordByIndex<T>(
  storeName: StoreName,
  indexName: string,
  key: IDBValidKey
): Promise<T | null> {
  if (!hasNativeIndexedDb()) {
    for (const item of memoryStores[storeName].values()) {
      if (indexName === 'by_email' && item.email === key) return item as T;
      if (indexName === 'by_userId' && item.userId === key) return item as T;
      if (
        indexName === 'by_userId_dataType' &&
        Array.isArray(key) &&
        item.userId === key[0] &&
        item.dataType === key[1]
      ) {
        return item as T;
      }
    }
    return null;
  }
  const db = await openDatabase();
  const tx = db.transaction(storeName, 'readonly');
  const store = tx.objectStore(storeName);
  const idx = store.index(indexName);
  const res = await idbRequestToPromise<T | undefined>(idx.get(key));
  return res ?? null;
}

export async function getAllByIndex<T>(
  storeName: StoreName,
  indexName: string,
  key: IDBValidKey
): Promise<T[]> {
  if (!hasNativeIndexedDb()) {
    const out: T[] = [];
    for (const item of memoryStores[storeName].values()) {
      if (indexName === 'by_userId' && item.userId === key) out.push(item as T);
      if (indexName === 'by_email' && item.email === key) out.push(item as T);
    }
    return out;
  }
  const db = await openDatabase();
  const tx = db.transaction(storeName, 'readonly');
  const store = tx.objectStore(storeName);
  const idx = store.index(indexName);
  const res = await idbRequestToPromise<T[]>(idx.getAll(key));
  return Array.isArray(res) ? res : [];
}

export async function putRecord<T extends Record<string, any>>(storeName: StoreName, value: T): Promise<T> {
  if (!hasNativeIndexedDb()) {
    const key = storeName === STORE_SESSIONS ? value.sessionId : value.id;
    memoryStores[storeName].set(String(key), structuredClone(value));
    return value;
  }
  const db = await openDatabase();
  return new Promise<T>((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.oncomplete = () => resolve(value);
    tx.onerror = () => reject(tx.error || new Error('Gagal menyimpan data ke IndexedDB.'));
    tx.onabort = () => reject(tx.error || new Error('Transaksi IndexedDB dibatalkan.'));
    tx.objectStore(storeName).put(value);
  });
}

export async function deleteRecord(storeName: StoreName, key: string): Promise<void> {
  if (!hasNativeIndexedDb()) {
    memoryStores[storeName].delete(key);
    return;
  }
  const db = await openDatabase();
  return new Promise<void>((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('Gagal menghapus data dari IndexedDB.'));
    tx.objectStore(storeName).delete(key);
  });
}

export function buildUserDataKey(userId: string, dataType: string): string {
  if (!userId) {
    throw new Error('Identitas pengguna (userId) wajib ada untuk akses data.');
  }
  return `${userId}:${dataType}`;
}

async function assertCurrentUser(userId: string) {
  if (!userId) throw new Error('Sesi pengguna tidak valid.');
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user || user.id !== userId) {
    throw new Error('Akses ditolak. Silakan masuk kembali.');
  }
}

export async function getUserData<T>(userId: string, dataType: string): Promise<T | null> {
  await assertCurrentUser(userId);
  const { data, error } = await supabase
    .from('user_data')
    .select('data')
    .eq('user_id', userId)
    .eq('data_type', dataType)
    .maybeSingle();
  if (error) throw new Error('Gagal memuat data bisnis dari Supabase.');
  return (data?.data as T | undefined) ?? null;
}

export async function setUserData<T>(userId: string, dataType: string, data: T): Promise<T> {
  await assertCurrentUser(userId);
  const { error } = await supabase.from('user_data').upsert(
    { user_id: userId, data_type: dataType, data, updated_at: new Date().toISOString() },
    { onConflict: 'user_id,data_type' }
  );
  if (error) throw new Error('Gagal menyimpan data bisnis ke Supabase.');
  return data;
}

export async function getAllUserDataForUser(
  userId: string
): Promise<Map<string, StoredUserDataRecord<any>>> {
  await assertCurrentUser(userId);
  const { data, error } = await supabase
    .from('user_data')
    .select('user_id,data_type,data,created_at,updated_at')
    .eq('user_id', userId);
  if (error) throw new Error('Gagal memuat data bisnis dari Supabase.');
  const map = new Map<string, StoredUserDataRecord<any>>();
  for (const row of data ?? []) {
    if (row.user_id === userId) {
      map.set(row.data_type, {
        id: `${userId}:${row.data_type}`,
        userId,
        dataType: row.data_type,
        data: row.data,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
      });
    }
  }
  return map;
}

// Non-destructive migration from legacy localStorage storage (if present in browser)
const LEGACY_ACCOUNTS_KEY = 'tokoscale_local_accounts_v1';
const LEGACY_DB_PREFIX = 'tokoscale_db_v1:';
const MIGRATION_MARKER_KEY = 'tokoscale_idb_migrated_v1';

export async function migrateLegacyLocalStorageIfNeeded(): Promise<void> {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    if (window.localStorage.getItem(MIGRATION_MARKER_KEY) === '1') return;

    const rawAccounts = window.localStorage.getItem(LEGACY_ACCOUNTS_KEY);
    if (!rawAccounts) {
      window.localStorage.setItem(MIGRATION_MARKER_KEY, '1');
      return;
    }

    const legacyAccounts = JSON.parse(rawAccounts) as Array<{
      uid: string;
      email: string;
      fullName: string;
      passwordHash: string;
      createdAt?: string;
      updatedAt?: string;
    }>;

    if (!Array.isArray(legacyAccounts)) {
      window.localStorage.setItem(MIGRATION_MARKER_KEY, '1');
      return;
    }

    for (const acc of legacyAccounts) {
      if (!acc?.uid || !acc?.email || !acc?.passwordHash) continue;
      const normalizedEmail = acc.email.trim().toLowerCase();
      const existingByEmail = await getRecordByIndex<StoredUserRecord>(
        STORE_USERS,
        'by_email',
        normalizedEmail
      );
      if (existingByEmail) continue;

      // Legacy format was pbkdf2$iterations$salt$digest or sha256$salt$digest
      const parts = String(acc.passwordHash).split('$');
      const salt = parts[0] === 'pbkdf2' ? parts[2] || '' : parts[1] || '';

      const userRecord: StoredUserRecord = {
        id: acc.uid,
        username: acc.fullName || normalizedEmail.split('@')[0] || 'Pemilik Bisnis',
        email: normalizedEmail,
        passwordHash: acc.passwordHash,
        passwordSalt: salt,
        createdAt: acc.createdAt || new Date().toISOString(),
        updatedAt: acc.updatedAt || new Date().toISOString(),
      };
      await putRecord(STORE_USERS, userRecord);

      const rawLegacyDb = window.localStorage.getItem(`${LEGACY_DB_PREFIX}${acc.uid}`);
      if (rawLegacyDb) {
        const legacyDb = JSON.parse(rawLegacyDb);
        const dataTypes: Array<[string, any]> = [
          ['meta', { nextId: legacyDb.nextId || 100 }],
          ['profile', legacyDb.user],
          ['business', legacyDb.business],
          [
            'aiConfig',
            {
              provider: legacyDb.business?.aiProvider || 'default',
              baseUrl: legacyDb.business?.aiBaseUrl || '',
              model: legacyDb.business?.aiModel || 'gemini-4-hydrogen',
              apiKey: legacyDb.aiApiKey || '',
            },
          ],
          ['categories', legacyDb.categories || []],
          ['products', legacyDb.products || []],
          ['transactions', legacyDb.transactions || []],
          ['sales', legacyDb.sales || []],
          ['recurringExpenses', legacyDb.recurringExpenses || []],
          ['hppCalculations', legacyDb.hppCalculations || []],
          ['receivables', legacyDb.receivables || []],
          ['payables', legacyDb.payables || []],
          ['notifications', legacyDb.notifications || []],
          ['aiConversations', legacyDb.aiConversations || []],
          ['receipts', legacyDb.receipts || []],
        ];
        for (const [dataType, payload] of dataTypes) {
          if (payload !== undefined) {
            await setUserData(acc.uid, dataType, payload);
          }
        }
      }
    }

    window.localStorage.setItem(MIGRATION_MARKER_KEY, '1');
  } catch (err) {
    console.warn('Legacy localStorage migration skipped:', err);
  }
}
