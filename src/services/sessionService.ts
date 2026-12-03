import {
  deleteRecord,
  getAllByIndex,
  getRecord,
  putRecord,
  STORE_SESSIONS,
  STORE_USERS,
  type StoredSessionRecord,
  type StoredUserRecord,
} from './databaseService';

const SESSION_POINTER_KEY = 'tokoscale_active_session_id_v1';
const PERSISTENT_SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 hari
const EPHEMERAL_SESSION_TTL_MS = 12 * 60 * 60 * 1000; // 12 jam

function generateSessionId(): string {
  if (typeof globalThis.crypto?.randomUUID === 'function') {
    return `sess_${globalThis.crypto.randomUUID().replace(/-/g, '')}`;
  }
  const bytes = new Uint8Array(24);
  if (typeof globalThis.crypto?.getRandomValues === 'function') {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  return `sess_${Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')}`;
}

function saveSessionPointer(sessionId: string, rememberMe: boolean) {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(SESSION_POINTER_KEY, sessionId);
    if (rememberMe) {
      window.localStorage.setItem(SESSION_POINTER_KEY, sessionId);
    } else {
      window.localStorage.removeItem(SESSION_POINTER_KEY);
    }
  } catch {
    // Ignore restricted storage access
  }
}

export function getActiveSessionPointer(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return (
      window.sessionStorage.getItem(SESSION_POINTER_KEY) ||
      window.localStorage.getItem(SESSION_POINTER_KEY)
    );
  } catch {
    return null;
  }
}

function clearSessionPointer() {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.removeItem(SESSION_POINTER_KEY);
    window.localStorage.removeItem(SESSION_POINTER_KEY);
  } catch {
    // Ignore storage cleanup errors
  }
}

export function isSessionExpired(session: StoredSessionRecord, nowMs = Date.now()): boolean {
  const exp = Date.parse(session.expiresAt);
  if (!Number.isFinite(exp)) return true;
  return exp <= nowMs;
}

export async function cleanupExpiredSessionsForUser(userId: string): Promise<void> {
  const existing = await getAllByIndex<StoredSessionRecord>(STORE_SESSIONS, 'by_userId', userId);
  const nowMs = Date.now();
  await Promise.all(
    existing
      .filter((s) => isSessionExpired(s, nowMs))
      .map((s) => deleteRecord(STORE_SESSIONS, s.sessionId))
  );
}

export async function createSession(
  userId: string,
  rememberMe: boolean
): Promise<StoredSessionRecord> {
  await cleanupExpiredSessionsForUser(userId);
  const now = Date.now();
  const ttl = rememberMe ? PERSISTENT_SESSION_TTL_MS : EPHEMERAL_SESSION_TTL_MS;
  const session: StoredSessionRecord = {
    sessionId: generateSessionId(),
    userId,
    rememberMe,
    createdAt: new Date(now).toISOString(),
    expiresAt: new Date(now + ttl).toISOString(),
  };
  await putRecord(STORE_SESSIONS, session);
  saveSessionPointer(session.sessionId, rememberMe);
  return session;
}

export interface SessionValidationResult {
  session: StoredSessionRecord | null;
  user: StoredUserRecord | null;
  expired: boolean;
}

export async function validateActiveSession(): Promise<SessionValidationResult> {
  const sessionId = getActiveSessionPointer();
  if (!sessionId) {
    return { session: null, user: null, expired: false };
  }

  const session = await getRecord<StoredSessionRecord>(STORE_SESSIONS, sessionId);
  if (!session) {
    clearSessionPointer();
    return { session: null, user: null, expired: false };
  }

  if (isSessionExpired(session)) {
    await deleteRecord(STORE_SESSIONS, session.sessionId);
    clearSessionPointer();
    return { session: null, user: null, expired: true };
  }

  const user = await getRecord<StoredUserRecord>(STORE_USERS, session.userId);
  if (!user) {
    await deleteRecord(STORE_SESSIONS, session.sessionId);
    clearSessionPointer();
    return { session: null, user: null, expired: false };
  }

  // Keep sessionStorage synced when page reloads from localStorage
  saveSessionPointer(session.sessionId, session.rememberMe);
  return { session, user, expired: false };
}

export async function clearActiveSession(): Promise<void> {
  const sessionId = getActiveSessionPointer();
  clearSessionPointer();
  if (sessionId) {
    await deleteRecord(STORE_SESSIONS, sessionId);
  }
}
