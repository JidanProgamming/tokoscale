import { AI_PROVIDER_PRESETS, isValidAiProviderId, type AiProviderId } from '../shared/aiProviders';
import { addDaysISO, calculateHPP, getTodayJakartaISO } from '../shared/finance';
import type {
  AiChatMessage,
  AiConversationSummary,
  BusinessProfile,
  DashboardSummary,
  DebtRecord,
  HppCalculationRecord,
  NotificationRecord,
  ParsedReceiptDraft,
  ProductRecord,
  RecurringExpenseRecord,
  SaleRecord,
  TransactionCategory,
  TransactionRecord,
  UserProfile,
} from '../shared/types';

export interface LocalAuthUser {
  uid: string;
  email: string;
  displayName: string;
  photoURL: string;
}

interface StoredAccountRecord {
  uid: string;
  email: string;
  fullName: string;
  passwordHash: string;
  createdAt: string;
  updatedAt: string;
}

interface LocalConversationRecord {
  id: number;
  title: string;
  updatedAt: string;
  messages: AiChatMessage[];
}

interface LocalReceiptRecord {
  id: number;
  fileName: string;
  parsedData: ParsedReceiptDraft;
  approved: boolean;
  createdAt: string;
}

export interface LocalBusinessDatabase {
  version: 1;
  nextId: number;
  user: UserProfile;
  business: BusinessProfile;
  aiApiKey: string;
  categories: TransactionCategory[];
  products: ProductRecord[];
  transactions: TransactionRecord[];
  sales: SaleRecord[];
  recurringExpenses: RecurringExpenseRecord[];
  hppCalculations: HppCalculationRecord[];
  receivables: DebtRecord[];
  payables: DebtRecord[];
  notifications: NotificationRecord[];
  aiConversations: LocalConversationRecord[];
  receipts: LocalReceiptRecord[];
}

const ACCOUNTS_STORAGE_KEY = 'tokoscale_local_accounts_v1';
const ACTIVE_SESSION_STORAGE_KEY = 'tokoscale_active_session_v1';
const DB_STORAGE_PREFIX = 'tokoscale_db_v1:';

const DEFAULT_INCOME_CATEGORIES = [
  { name: 'Penjualan Produk', color: '#166534', icon: 'shopping-bag' },
  { name: 'Penjualan Jasa', color: '#15803D', icon: 'briefcase' },
  { name: 'Pendapatan Lainnya', color: '#0F766E', icon: 'wallet' },
];

const DEFAULT_EXPENSE_CATEGORIES = [
  { name: 'Bahan Baku', color: '#DC2626', icon: 'package' },
  { name: 'Operasional', color: '#EA580C', icon: 'settings' },
  { name: 'Packaging', color: '#D97706', icon: 'box' },
  { name: 'Marketing', color: '#2563EB', icon: 'megaphone' },
  { name: 'Transportasi', color: '#7C3AED', icon: 'truck' },
  { name: 'Gaji', color: '#0284C7', icon: 'users' },
  { name: 'Sewa', color: '#4F46E5', icon: 'home' },
  { name: 'Listrik', color: '#CA8A04', icon: 'zap' },
  { name: 'Internet', color: '#0891B2', icon: 'wifi' },
  { name: 'Peralatan', color: '#475569', icon: 'wrench' },
  { name: 'Pajak', color: '#BE123C', icon: 'file-text' },
  { name: 'Lainnya', color: '#64748B', icon: 'tag' },
];

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function hexToBytes(hex: string): Uint8Array {
  const clean = hex.trim();
  const out = new Uint8Array(Math.floor(clean.length / 2));
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16) || 0;
  }
  return out;
}

function randomHex(byteLength = 16): string {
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

// Compact pure-JS SHA-256 fallback used only if crypto.subtle is unavailable
function fallbackSha256Hex(message: string): string {
  const utf8 = new TextEncoder().encode(message);
  const words: number[] = [];
  for (let i = 0; i < utf8.length; i++) {
    words[i >> 2] |= utf8[i] << (24 - (i % 4) * 8);
  }
  const bitLen = utf8.length * 8;
  words[bitLen >> 5] |= 0x80 << (24 - (bitLen % 32));
  words[(((bitLen + 64) >> 9) << 4) + 15] = bitLen;

  const K = [
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
  ];
  const H = [
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
    0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
  ];
  const rotr = (n: number, x: number) => (x >>> n) | (x << (32 - n));
  const w = new Array<number>(64);

  for (let i = 0; i < words.length; i += 16) {
    let [a, b, c, d, e, f, g, h] = H;
    for (let t = 0; t < 64; t++) {
      if (t < 16) {
        w[t] = words[i + t] | 0;
      } else {
        const s0 = rotr(7, w[t - 15]) ^ rotr(18, w[t - 15]) ^ (w[t - 15] >>> 3);
        const s1 = rotr(17, w[t - 2]) ^ rotr(19, w[t - 2]) ^ (w[t - 2] >>> 10);
        w[t] = (w[t - 16] + s0 + w[t - 7] + s1) | 0;
      }
      const S1 = rotr(6, e) ^ rotr(11, e) ^ rotr(25, e);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + K[t] + w[t]) | 0;
      const S0 = rotr(2, a) ^ rotr(13, a) ^ rotr(22, a);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) | 0;
      h = g;
      g = f;
      f = e;
      e = (d + temp1) | 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) | 0;
    }
    H[0] = (H[0] + a) | 0;
    H[1] = (H[1] + b) | 0;
    H[2] = (H[2] + c) | 0;
    H[3] = (H[3] + d) | 0;
    H[4] = (H[4] + e) | 0;
    H[5] = (H[5] + f) | 0;
    H[6] = (H[6] + g) | 0;
    H[7] = (H[7] + h) | 0;
  }

  return H.map((v) => (v >>> 0).toString(16).padStart(8, '0')).join('');
}

async function hashPassword(password: string): Promise<string> {
  const saltHex = randomHex(16);
  if (typeof globalThis.crypto?.subtle?.importKey === 'function') {
    const keyMaterial = await globalThis.crypto.subtle.importKey(
      'raw',
      new TextEncoder().encode(password),
      'PBKDF2',
      false,
      ['deriveBits']
    );
    const saltBytes = hexToBytes(saltHex);
    const derivedBits = await globalThis.crypto.subtle.deriveBits(
      {
        name: 'PBKDF2',
        salt: saltBytes.buffer as ArrayBuffer,
        iterations: 100_000,
        hash: 'SHA-256',
      },
      keyMaterial,
      256
    );
    return `pbkdf2:v1:${saltHex}:${bytesToHex(new Uint8Array(derivedBits))}`;
  }

  let acc = `${saltHex}:${password}`;
  for (let i = 0; i < 1000; i++) {
    acc = fallbackSha256Hex(`${saltHex}:${acc}`);
  }
  return `sha256:v1:${saltHex}:${acc}`;
}

async function verifyPassword(password: string, storedHash: string): Promise<boolean> {
  const parts = storedHash.split(':');
  if (parts.length !== 4) return false;
  const [scheme, version, saltHex, expectedHex] = parts;

  if (scheme === 'pbkdf2' && version === 'v1' && typeof globalThis.crypto?.subtle?.importKey === 'function') {
    const keyMaterial = await globalThis.crypto.subtle.importKey(
      'raw',
      new TextEncoder().encode(password),
      'PBKDF2',
      false,
      ['deriveBits']
    );
    const saltBytes = hexToBytes(saltHex);
    const derivedBits = await globalThis.crypto.subtle.deriveBits(
      {
        name: 'PBKDF2',
        salt: saltBytes.buffer as ArrayBuffer,
        iterations: 100_000,
        hash: 'SHA-256',
      },
      keyMaterial,
      256
    );
    return constantTimeEqualHex(bytesToHex(new Uint8Array(derivedBits)), expectedHex);
  }

  if (scheme === 'sha256' && version === 'v1') {
    let acc = `${saltHex}:${password}`;
    for (let i = 0; i < 1000; i++) {
      acc = fallbackSha256Hex(`${saltHex}:${acc}`);
    }
    return constantTimeEqualHex(acc, expectedHex);
  }

  return false;
}

function maskLocalApiKey(plainText: string): string {
  const clean = plainText.trim();
  if (!clean) return '';
  if (clean.length <= 8) return `••••${clean.slice(-2)}`;
  return `${clean.slice(0, 5)}••••••${clean.slice(-4)}`;
}

function readAccounts(): StoredAccountRecord[] {
  try {
    const raw = window.localStorage.getItem(ACCOUNTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeAccounts(accounts: StoredAccountRecord[]) {
  window.localStorage.setItem(ACCOUNTS_STORAGE_KEY, JSON.stringify(accounts));
}

function toLocalAuthUser(account: StoredAccountRecord): LocalAuthUser {
  return {
    uid: account.uid,
    email: account.email,
    displayName: account.fullName || account.email.split('@')[0] || 'Pemilik Bisnis',
    photoURL: '',
  };
}

function setActiveSessionUid(uid: string, rememberMe: boolean) {
  const payload = JSON.stringify({ uid, loggedInAt: new Date().toISOString() });
  if (rememberMe) {
    window.localStorage.setItem(ACTIVE_SESSION_STORAGE_KEY, payload);
    window.sessionStorage.removeItem(ACTIVE_SESSION_STORAGE_KEY);
  } else {
    window.sessionStorage.setItem(ACTIVE_SESSION_STORAGE_KEY, payload);
    window.localStorage.removeItem(ACTIVE_SESSION_STORAGE_KEY);
  }
}

export function getActiveLocalSessionUser(): LocalAuthUser | null {
  try {
    const raw =
      window.sessionStorage.getItem(ACTIVE_SESSION_STORAGE_KEY) ||
      window.localStorage.getItem(ACTIVE_SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { uid?: string };
    if (!parsed?.uid) return null;
    const account = readAccounts().find((a) => a.uid === parsed.uid);
    return account ? toLocalAuthUser(account) : null;
  } catch {
    return null;
  }
}

export async function registerLocalAccount(
  fullName: string,
  email: string,
  password: string
): Promise<LocalAuthUser> {
  const normalizedEmail = email.trim().toLowerCase();
  const cleanName = fullName.trim() || normalizedEmail.split('@')[0] || 'Pemilik Bisnis';

  if (!normalizedEmail || !normalizedEmail.includes('@')) {
    throw new Error('Format alamat email tidak valid.');
  }
  if (password.length < 6) {
    throw new Error('Kata sandi minimal 6 karakter.');
  }

  const accounts = readAccounts();
  if (accounts.some((a) => a.email.toLowerCase() === normalizedEmail)) {
    throw new Error('Email ini sudah terdaftar di browser ini. Silakan masuk atau gunakan email lain.');
  }

  const uid =
    typeof globalThis.crypto?.randomUUID === 'function'
      ? `local_${globalThis.crypto.randomUUID()}`
      : `local_${Date.now()}_${randomHex(6)}`;

  const now = new Date().toISOString();
  const passwordHash = await hashPassword(password);
  const newAccount: StoredAccountRecord = {
    uid,
    email: normalizedEmail,
    fullName: cleanName,
    passwordHash,
    createdAt: now,
    updatedAt: now,
  };

  writeAccounts([...accounts, newAccount]);
  getOrInitLocalDb(uid, normalizedEmail, cleanName);
  setActiveSessionUid(uid, true);
  return toLocalAuthUser(newAccount);
}

export async function signInLocalAccount(
  email: string,
  password: string,
  rememberMe: boolean
): Promise<LocalAuthUser> {
  const normalizedEmail = email.trim().toLowerCase();
  const accounts = readAccounts();
  const account = accounts.find((a) => a.email.toLowerCase() === normalizedEmail);
  if (!account) {
    throw new Error('Email atau kata sandi salah. Silakan periksa kembali.');
  }

  const valid = await verifyPassword(password, account.passwordHash);
  if (!valid) {
    throw new Error('Email atau kata sandi salah. Silakan periksa kembali.');
  }

  getOrInitLocalDb(account.uid, account.email, account.fullName);
  setActiveSessionUid(account.uid, rememberMe);
  return toLocalAuthUser(account);
}

export async function resetLocalAccountPassword(
  email: string,
  newPassword: string
): Promise<void> {
  const normalizedEmail = email.trim().toLowerCase();
  if (!normalizedEmail || !normalizedEmail.includes('@')) {
    throw new Error('Format alamat email tidak valid.');
  }
  if (newPassword.length < 6) {
    throw new Error('Kata sandi baru minimal 6 karakter.');
  }

  const accounts = readAccounts();
  const idx = accounts.findIndex((a) => a.email.toLowerCase() === normalizedEmail);
  if (idx === -1) {
    throw new Error('Akun dengan email tersebut belum terdaftar di browser ini.');
  }

  const passwordHash = await hashPassword(newPassword);
  accounts[idx] = {
    ...accounts[idx],
    passwordHash,
    updatedAt: new Date().toISOString(),
  };
  writeAccounts(accounts);
}

export function signOutLocalAccount() {
  try {
    window.localStorage.removeItem(ACTIVE_SESSION_STORAGE_KEY);
    window.sessionStorage.removeItem(ACTIVE_SESSION_STORAGE_KEY);
  } catch {
    // Ignore storage cleanup errors
  }
}

function createEmptyLocalDb(uid: string, email: string, fullName: string): LocalBusinessDatabase {
  const today = getTodayJakartaISO();
  let idCounter = 1;
  const businessId = 1;
  const userId = 1;

  const categories: TransactionCategory[] = [
    ...DEFAULT_INCOME_CATEGORIES.map((c) => ({
      id: idCounter++,
      businessId,
      name: c.name,
      type: 'income' as const,
      color: c.color,
      icon: c.icon,
      isDefault: true,
    })),
    ...DEFAULT_EXPENSE_CATEGORIES.map((c) => ({
      id: idCounter++,
      businessId,
      name: c.name,
      type: 'expense' as const,
      color: c.color,
      icon: c.icon,
      isDefault: true,
    })),
  ];

  const user: UserProfile = {
    id: userId,
    uid,
    email,
    fullName: fullName || email.split('@')[0] || 'Pemilik Bisnis',
    photoUrl: '',
    preferredLanguage: 'id',
  };

  const business: BusinessProfile = {
    id: businessId,
    userId,
    businessName: 'Bisnis Saya',
    businessType: 'UMKM',
    businessCategory: 'Makanan & Minuman',
    description: '',
    logoUrl: '',
    phone: '',
    email,
    address: '',
    initialBalance: 0,
    monthlyRevenueTarget: 15000000,
    monthlyProfitTarget: 5000000,
    startDate: today,
    currency: 'IDR',
    timezone: 'Asia/Jakarta',
    defaultReportPeriod: '30d',
    recordingMethod: 'cash',
    aiStyle: 'ringkas',
    aiProvider: 'default',
    aiBaseUrl: '',
    aiModel: 'gemini-4-hydrogen',
    hasCustomAiApiKey: false,
    aiApiKeyMasked: '',
    onboardingCompleted: false,
  };

  return {
    version: 1,
    nextId: idCounter + 10,
    user,
    business,
    aiApiKey: '',
    categories,
    products: [],
    transactions: [],
    sales: [],
    recurringExpenses: [],
    hppCalculations: [],
    receivables: [],
    payables: [],
    notifications: [
      {
        id: idCounter++,
        title: 'Selamat datang di TokoScale',
        description: 'Akun dan data bisnis Anda tersimpan lokal di browser ini.',
        type: 'info',
        isRead: false,
        createdAt: new Date().toISOString(),
      },
    ],
    aiConversations: [],
    receipts: [],
  };
}

function dbStorageKey(uid: string): string {
  return `${DB_STORAGE_PREFIX}${uid}`;
}

function syncDebtStatuses(db: LocalBusinessDatabase): boolean {
  const today = getTodayJakartaISO();
  let changed = false;

  const updateList = (list: DebtRecord[]) =>
    list.map((d) => {
      const outstanding = Math.max(0, d.amount - d.paidAmount);
      let nextStatus = d.status;
      if (outstanding === 0) {
        nextStatus = 'paid';
      } else if (d.dueDate && d.dueDate < today) {
        nextStatus = 'overdue';
      } else if (d.paidAmount > 0) {
        nextStatus = 'partial';
      } else {
        nextStatus = 'unpaid';
      }
      if (nextStatus !== d.status || outstanding !== d.outstandingAmount) {
        changed = true;
        return { ...d, outstandingAmount: outstanding, status: nextStatus };
      }
      return d;
    });

  db.receivables = updateList(db.receivables);
  db.payables = updateList(db.payables);
  return changed;
}

export function getOrInitLocalDb(
  uid: string,
  email = '',
  fullName = ''
): LocalBusinessDatabase {
  const key = dbStorageKey(uid);
  try {
    const raw = window.localStorage.getItem(key);
    if (raw) {
      const parsed = JSON.parse(raw) as LocalBusinessDatabase;
      if (parsed && parsed.user && parsed.business) {
        const sanitizedBusiness: BusinessProfile = {
          ...parsed.business,
          hasCustomAiApiKey: Boolean(parsed.aiApiKey),
          aiApiKeyMasked: parsed.aiApiKey ? maskLocalApiKey(parsed.aiApiKey) : '',
        };
        const db: LocalBusinessDatabase = {
          ...parsed,
          business: sanitizedBusiness,
          categories: Array.isArray(parsed.categories) ? parsed.categories : [],
          products: Array.isArray(parsed.products) ? parsed.products : [],
          transactions: Array.isArray(parsed.transactions) ? parsed.transactions : [],
          sales: Array.isArray(parsed.sales) ? parsed.sales : [],
          recurringExpenses: Array.isArray(parsed.recurringExpenses) ? parsed.recurringExpenses : [],
          hppCalculations: Array.isArray(parsed.hppCalculations) ? parsed.hppCalculations : [],
          receivables: Array.isArray(parsed.receivables) ? parsed.receivables : [],
          payables: Array.isArray(parsed.payables) ? parsed.payables : [],
          notifications: Array.isArray(parsed.notifications) ? parsed.notifications : [],
          aiConversations: Array.isArray(parsed.aiConversations) ? parsed.aiConversations : [],
          receipts: Array.isArray(parsed.receipts) ? parsed.receipts : [],
        };
        if (syncDebtStatuses(db)) {
          saveLocalDb(uid, db);
        }
        return db;
      }
    }
  } catch {
    // Re-initialize corrupted store cleanly
  }

  const fresh = createEmptyLocalDb(uid, email, fullName);
  saveLocalDb(uid, fresh);
  return fresh;
}

function saveLocalDb(uid: string, db: LocalBusinessDatabase): LocalBusinessDatabase {
  db.business = {
    ...db.business,
    hasCustomAiApiKey: Boolean(db.aiApiKey),
    aiApiKeyMasked: db.aiApiKey ? maskLocalApiKey(db.aiApiKey) : '',
  };
  window.localStorage.setItem(dbStorageKey(uid), JSON.stringify(db));
  return db;
}

function allocateId(db: LocalBusinessDatabase): number {
  const id = db.nextId || 1;
  db.nextId = id + 1;
  return id;
}

export function listLocalProductsWithStats(
  db: LocalBusinessDatabase,
  startDate?: string,
  endDate?: string
): ProductRecord[] {
  const prodStats = new Map<number, { qty: number; revenue: number; cost: number; profit: number }>();

  for (const s of db.sales) {
    if (s.paymentStatus === 'cancelled') continue;
    if (startDate && s.saleDate < startDate) continue;
    if (endDate && s.saleDate > endDate) continue;
    for (const it of s.items ?? []) {
      if (!it.productId) continue;
      const c = prodStats.get(it.productId) ?? { qty: 0, revenue: 0, cost: 0, profit: 0 };
      c.qty += it.quantity;
      c.revenue += it.total;
      c.cost += it.unitCostSnapshot * it.quantity;
      c.profit += it.profit;
      prodStats.set(it.productId, c);
    }
  }

  return db.products.map((p) => {
    const st = prodStats.get(p.id) ?? { qty: 0, revenue: 0, cost: 0, profit: 0 };
    const unitMargin =
      p.sellingPrice > 0
        ? Number((((p.sellingPrice - p.currentCost) / p.sellingPrice) * 100).toFixed(1))
        : 0;
    return {
      ...p,
      totalQuantitySold: st.qty,
      totalRevenue: st.revenue,
      totalCost: st.cost,
      grossProfit: st.profit,
      profitMargin: st.revenue > 0 ? Number(((st.profit / st.revenue) * 100).toFixed(1)) : unitMargin,
    };
  });
}

export function computeLocalDashboardSummary(
  db: LocalBusinessDatabase,
  startDate: string,
  endDate: string
): DashboardSummary {
  const startMs = new Date(`${startDate}T00:00:00Z`).getTime();
  const endMs = new Date(`${endDate}T00:00:00Z`).getTime();
  const diffDays = Math.max(1, Math.round((endMs - startMs) / (1000 * 60 * 60 * 24)) + 1);
  const prevEndDate = addDaysISO(startDate, -1);
  const prevStartDate = addDaysISO(prevEndDate, -(diffDays - 1));

  const inPeriod = (dt: string) => dt >= startDate && dt <= endDate;
  const inPrev = (dt: string) => dt >= prevStartDate && dt <= prevEndDate;

  let cashInAll = 0;
  let cashOutAll = 0;
  let cashInP = 0;
  let cashOutP = 0;

  for (const tx of db.transactions) {
    if (tx.transactionDate <= endDate) {
      if (tx.type === 'income') cashInAll += tx.amount;
      else if (tx.type === 'expense') cashOutAll += tx.amount;
    }
    if (inPeriod(tx.transactionDate)) {
      if (tx.type === 'income') cashInP += tx.amount;
      else if (tx.type === 'expense') cashOutP += tx.amount;
    }
  }

  const calc = (fn: (dt: string) => boolean) => {
    let directIncome = 0;
    let expense = 0;
    for (const tx of db.transactions) {
      if (!fn(tx.transactionDate)) continue;
      if (tx.type === 'income' && !tx.saleId) directIncome += tx.amount;
      else if (tx.type === 'expense') expense += tx.amount;
    }
    let salesRev = 0;
    let cogs = 0;
    for (const s of db.sales) {
      if (s.paymentStatus === 'cancelled' || !fn(s.saleDate)) continue;
      salesRev += s.total;
      cogs += s.costTotal;
    }
    const totalRevenue = directIncome + salesRev;
    return {
      totalRevenue,
      expense,
      cogs,
      grossProfit: totalRevenue - cogs,
      estimatedProfit: totalRevenue - expense,
    };
  };

  const curr = calc(inPeriod);
  const prev = calc(inPrev);
  const pct = (c: number, p: number) =>
    p === 0 ? (c === 0 ? 0 : null) : Number((((c - p) / Math.abs(p)) * 100).toFixed(1));

  const chartMap = new Map<string, { revenue: number; expense: number }>();
  const steps = Math.min(diffDays, 45);
  for (let i = 0; i < steps; i++) {
    const dt = addDaysISO(startDate, i);
    chartMap.set(dt, { revenue: 0, expense: 0 });
  }
  for (const tx of db.transactions) {
    if (!inPeriod(tx.transactionDate)) continue;
    const b = chartMap.get(tx.transactionDate);
    if (b) {
      if (tx.type === 'income' && !tx.saleId) b.revenue += tx.amount;
      else if (tx.type === 'expense') b.expense += tx.amount;
    }
  }
  for (const s of db.sales) {
    if (s.paymentStatus === 'cancelled' || !inPeriod(s.saleDate)) continue;
    const b = chartMap.get(s.saleDate);
    if (b) b.revenue += s.total;
  }

  const chartSeries = Array.from(chartMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([dateKey, vals]) => ({
      date: dateKey,
      label: `${dateKey.slice(8, 10)}/${dateKey.slice(5, 7)}`,
      revenue: vals.revenue,
      expense: vals.expense,
      profit: vals.revenue - vals.expense,
    }));

  const catTotals = new Map<string, number>();
  for (const tx of db.transactions) {
    if (inPeriod(tx.transactionDate) && tx.type === 'expense') {
      catTotals.set(tx.categoryName, (catTotals.get(tx.categoryName) ?? 0) + tx.amount);
    }
  }
  const colorMap = new Map(db.categories.map((c) => [c.name, c.color]));
  const expenseBreakdown = Array.from(catTotals.entries())
    .sort((a, b) => b[1] - a[1])
    .map(([category, amount]) => ({
      category,
      amount,
      percentage: curr.expense > 0 ? Number(((amount / curr.expense) * 100).toFixed(1)) : 0,
      color: colorMap.get(category) ?? '#64748B',
    }));

  const sortedRecentTx = [...db.transactions]
    .sort((a, b) => b.transactionDate.localeCompare(a.transactionDate) || b.id - a.id)
    .slice(0, 8);

  return {
    period: { startDate, endDate, prevStartDate, prevEndDate },
    kpis: {
      totalRevenue: curr.totalRevenue,
      prevRevenue: prev.totalRevenue,
      revenueChangePct: pct(curr.totalRevenue, prev.totalRevenue),
      totalExpense: curr.expense,
      prevExpense: prev.expense,
      expenseChangePct: pct(curr.expense, prev.expense),
      estimatedProfit: curr.estimatedProfit,
      prevProfit: prev.estimatedProfit,
      profitChangePct: pct(curr.estimatedProfit, prev.estimatedProfit),
      cashBalance: db.business.initialBalance + cashInAll - cashOutAll,
      cashChangePeriod: cashInP - cashOutP,
      totalCOGS: curr.cogs,
      grossProfit: curr.grossProfit,
      totalReceivables: db.receivables.reduce((s, r) => s + r.outstandingAmount, 0),
      totalPayables: db.payables.reduce((s, p) => s + p.outstandingAmount, 0),
      overdueReceivablesCount: db.receivables.filter((r) => r.status === 'overdue').length,
      overduePayablesCount: db.payables.filter((p) => p.status === 'overdue').length,
    },
    chartSeries,
    expenseBreakdown,
    recentTransactions: sortedRecentTx,
    productPerformance: listLocalProductsWithStats(db, startDate, endDate),
    hasSufficientData: db.transactions.length >= 2 || db.sales.length >= 1,
  };
}

export function updateLocalBusiness(
  uid: string,
  patch: Partial<BusinessProfile> & { aiApiKey?: string; clearAiApiKey?: boolean }
): BusinessProfile {
  const db = getOrInitLocalDb(uid);
  const { aiApiKey, clearAiApiKey, ...restPatch } = patch;

  if (clearAiApiKey) {
    db.aiApiKey = '';
  } else if (typeof aiApiKey === 'string' && aiApiKey.trim()) {
    db.aiApiKey = aiApiKey.trim();
  }

  const nextProvider: AiProviderId = isValidAiProviderId(restPatch.aiProvider ?? db.business.aiProvider)
    ? ((restPatch.aiProvider ?? db.business.aiProvider) as AiProviderId)
    : 'default';

  db.business = {
    ...db.business,
    ...restPatch,
    aiProvider: nextProvider,
    aiBaseUrl:
      restPatch.aiBaseUrl !== undefined
        ? restPatch.aiBaseUrl
        : db.business.aiBaseUrl ?? AI_PROVIDER_PRESETS[nextProvider].defaultBaseUrl,
    aiModel:
      restPatch.aiModel !== undefined
        ? restPatch.aiModel
        : db.business.aiModel || AI_PROVIDER_PRESETS[nextProvider].defaultModel,
  };

  saveLocalDb(uid, db);
  return db.business;
}

export function getLocalAiRuntimeConfig(uid: string): {
  provider: AiProviderId;
  baseUrl: string;
  model: string;
  apiKey: string;
} {
  const db = getOrInitLocalDb(uid);
  const provider: AiProviderId = isValidAiProviderId(db.business.aiProvider)
    ? (db.business.aiProvider as AiProviderId)
    : 'default';
  const preset = AI_PROVIDER_PRESETS[provider];
  return {
    provider,
    baseUrl: db.business.aiBaseUrl || preset.defaultBaseUrl,
    model: db.business.aiModel || preset.defaultModel,
    apiKey: db.aiApiKey || '',
  };
}

export function buildLocalAiBusinessContext(uid: string, startDate: string, endDate: string) {
  const db = getOrInitLocalDb(uid);
  const summary = computeLocalDashboardSummary(db, startDate, endDate);
  const products = listLocalProductsWithStats(db, startDate, endDate);

  return {
    businessName: db.business.businessName || 'Bisnis Saya',
    businessCategory: db.business.businessCategory || 'UMKM',
    aiStyle: db.business.aiStyle || 'ringkas',
    summary,
    products,
    receivablesSummary: {
      totalOutstanding: db.receivables.reduce((s, r) => s + r.outstandingAmount, 0),
      overdueCount: db.receivables.filter((r) => r.status === 'overdue').length,
    },
    payablesSummary: {
      totalOutstanding: db.payables.reduce((s, p) => s + p.outstandingAmount, 0),
      overdueCount: db.payables.filter((p) => p.status === 'overdue').length,
    },
  };
}

export function updateLocalUser(uid: string, patch: Partial<UserProfile>): UserProfile {
  const db = getOrInitLocalDb(uid);
  db.user = { ...db.user, ...patch };
  saveLocalDb(uid, db);

  if (patch.fullName !== undefined) {
    const accounts = readAccounts();
    const idx = accounts.findIndex((a) => a.uid === uid);
    if (idx !== -1) {
      accounts[idx] = {
        ...accounts[idx],
        fullName: patch.fullName.trim() || accounts[idx].fullName,
        updatedAt: new Date().toISOString(),
      };
      writeAccounts(accounts);
    }
  }

  return db.user;
}

export function addLocalTransaction(
  uid: string,
  input: {
    type: 'income' | 'expense' | 'transfer';
    categoryName: string;
    description: string;
    amount: number;
    transactionDate: string;
    paymentMethod: string;
    productId?: number | null;
    counterparty?: string;
    referenceNumber?: string;
    notes?: string;
    saleId?: number | null;
  }
): TransactionRecord {
  const db = getOrInitLocalDb(uid);
  const cat = db.categories.find(
    (c) => c.name.toLowerCase() === (input.categoryName || '').toLowerCase()
  );

  const tx: TransactionRecord = {
    id: allocateId(db),
    businessId: db.business.id,
    userId: db.user.id,
    type: input.type,
    categoryId: cat?.id ?? null,
    categoryName: input.categoryName || 'Lainnya',
    description: input.description.trim(),
    amount: Math.round(input.amount),
    transactionDate: input.transactionDate,
    paymentMethod: input.paymentMethod || 'Tunai',
    productId: input.productId ?? null,
    counterparty: input.counterparty ?? '',
    referenceNumber: input.referenceNumber ?? '',
    attachmentUrl: '',
    notes: input.notes ?? '',
    status: 'completed',
    saleId: input.saleId ?? null,
    createdAt: new Date().toISOString(),
  };

  db.transactions = [tx, ...db.transactions];
  saveLocalDb(uid, db);
  return tx;
}

export function editLocalTransaction(
  uid: string,
  id: number,
  patch: Partial<TransactionRecord>
) {
  const db = getOrInitLocalDb(uid);
  db.transactions = db.transactions.map((t) =>
    t.id === id
      ? {
          ...t,
          ...patch,
          amount: patch.amount !== undefined ? Math.round(patch.amount) : t.amount,
        }
      : t
  );
  saveLocalDb(uid, db);
}

export function removeLocalTransaction(uid: string, id: number) {
  const db = getOrInitLocalDb(uid);
  db.transactions = db.transactions.filter((t) => t.id !== id);
  saveLocalDb(uid, db);
}

export function addLocalCategory(
  uid: string,
  name: string,
  type: 'income' | 'expense',
  color?: string
) {
  const db = getOrInitLocalDb(uid);
  db.categories = [
    ...db.categories,
    {
      id: allocateId(db),
      businessId: db.business.id,
      name: name.trim(),
      type,
      color: color || (type === 'income' ? '#166534' : '#64748B'),
      icon: 'tag',
      isDefault: false,
    },
  ];
  saveLocalDb(uid, db);
}

export function removeLocalCategory(uid: string, id: number) {
  const db = getOrInitLocalDb(uid);
  db.categories = db.categories.filter((c) => c.id !== id);
  saveLocalDb(uid, db);
}

export function addLocalProduct(
  uid: string,
  input: Partial<ProductRecord> & { name: string }
) {
  const db = getOrInitLocalDb(uid);
  const newProd: ProductRecord = {
    id: allocateId(db),
    businessId: db.business.id,
    name: input.name.trim(),
    sku: input.sku ?? '',
    category: input.category || 'Umum',
    productType: input.productType || 'physical',
    description: input.description ?? '',
    imageUrl: input.imageUrl ?? '',
    sellingPrice: Math.round(input.sellingPrice ?? 0),
    currentCost: Math.round(input.currentCost ?? 0),
    unit: input.unit || 'pcs',
    stock: Math.round(input.stock ?? 0),
    isActive: input.isActive ?? true,
  };
  db.products = [newProd, ...db.products];
  saveLocalDb(uid, db);
}

export function editLocalProduct(uid: string, id: number, patch: Partial<ProductRecord>) {
  const db = getOrInitLocalDb(uid);
  db.products = db.products.map((p) => (p.id === id ? { ...p, ...patch } : p));
  saveLocalDb(uid, db);
}

export function removeLocalProduct(uid: string, id: number) {
  const db = getOrInitLocalDb(uid);
  db.products = db.products.filter((p) => p.id !== id);
  saveLocalDb(uid, db);
}

export function addLocalSale(
  uid: string,
  input: {
    customerName?: string;
    saleDate: string;
    discount?: number;
    paymentStatus: 'paid' | 'unpaid' | 'partial' | 'cancelled';
    paymentMethod: string;
    notes?: string;
    items: Array<{
      productId: number | null;
      productName: string;
      quantity: number;
      unitPrice: number;
      unitCost?: number;
      discount?: number;
    }>;
  }
) {
  const db = getOrInitLocalDb(uid);
  const saleId = allocateId(db);
  const prodMap = new Map(db.products.map((p) => [p.id, p]));

  let subtotal = 0;
  let costTotal = 0;
  const preparedItems = input.items.map((it) => {
    const prod = it.productId ? prodMap.get(it.productId) : undefined;
    const qty = Math.max(1, Math.round(it.quantity || 1));
    const unitPrice = Math.max(0, Math.round(it.unitPrice || 0));
    const unitCost = prod ? prod.currentCost : Math.max(0, Math.round(it.unitCost ?? 0));
    const itemDiscount = Math.max(0, Math.round(it.discount ?? 0));
    const lineTotal = Math.max(0, qty * unitPrice - itemDiscount);
    const profit = lineTotal - qty * unitCost;
    subtotal += lineTotal;
    costTotal += qty * unitCost;
    return {
      id: allocateId(db),
      productId: it.productId,
      productNameSnapshot: prod ? prod.name : it.productName,
      quantity: qty,
      unitPrice,
      unitCostSnapshot: unitCost,
      discount: itemDiscount,
      total: lineTotal,
      profit,
    };
  });

  const orderDiscount = Math.max(0, Math.round(input.discount ?? 0));
  const total = Math.max(0, subtotal - orderDiscount);
  const profitTotal = total - costTotal;
  const saleNumber = `INV-${input.saleDate.replace(/-/g, '')}-${Math.floor(1000 + Math.random() * 9000)}`;

  const newSale: SaleRecord = {
    id: saleId,
    businessId: db.business.id,
    saleNumber,
    customerName: input.customerName ?? '',
    saleDate: input.saleDate,
    subtotal,
    discount: orderDiscount,
    total,
    costTotal,
    profitTotal,
    paymentStatus: input.paymentStatus || 'paid',
    paymentMethod: input.paymentMethod || 'Tunai',
    notes: input.notes ?? '',
    items: preparedItems,
  };

  // Deduct stock for matching products
  db.products = db.products.map((p) => {
    const soldQty = preparedItems
      .filter((it) => it.productId === p.id)
      .reduce((sum, it) => sum + it.quantity, 0);
    if (soldQty > 0 && p.stock > 0) {
      return { ...p, stock: Math.max(0, p.stock - soldQty) };
    }
    return p;
  });

  db.sales = [newSale, ...db.sales];

  if (newSale.paymentStatus === 'paid' && total > 0) {
    const incomeCat = db.categories.find((c) => c.name === 'Penjualan Produk');
    db.transactions = [
      {
        id: allocateId(db),
        businessId: db.business.id,
        userId: db.user.id,
        type: 'income',
        categoryId: incomeCat?.id ?? null,
        categoryName: 'Penjualan Produk',
        description: `Penjualan ${saleNumber}${input.customerName ? ` (${input.customerName})` : ''}`,
        amount: total,
        transactionDate: input.saleDate,
        paymentMethod: input.paymentMethod || 'Tunai',
        productId: null,
        counterparty: input.customerName ?? '',
        referenceNumber: saleNumber,
        attachmentUrl: '',
        notes: input.notes ?? '',
        status: 'completed',
        saleId,
        createdAt: new Date().toISOString(),
      },
      ...db.transactions,
    ];
  } else if ((newSale.paymentStatus === 'unpaid' || newSale.paymentStatus === 'partial') && total > 0) {
    const dueDate = addDaysISO(input.saleDate, 14);
    db.receivables = [
      {
        id: allocateId(db),
        businessId: db.business.id,
        partyName: input.customerName || 'Pelanggan',
        contact: '',
        amount: total,
        paidAmount: 0,
        outstandingAmount: total,
        transactionDate: input.saleDate,
        dueDate,
        status: dueDate < getTodayJakartaISO() ? 'overdue' : 'unpaid',
        notes: `Tagihan dari penjualan ${saleNumber}`,
        payments: [],
      },
      ...db.receivables,
    ];
  }

  saveLocalDb(uid, db);
}

export function changeLocalSaleStatus(
  uid: string,
  saleId: number,
  status: 'paid' | 'unpaid' | 'partial' | 'cancelled'
) {
  const db = getOrInitLocalDb(uid);
  const existing = db.sales.find((s) => s.id === saleId);
  if (!existing) return;

  db.sales = db.sales.map((s) => (s.id === saleId ? { ...s, paymentStatus: status } : s));

  if (status === 'paid' && existing.paymentStatus !== 'paid' && existing.total > 0) {
    const hasLinkedTx = db.transactions.some((t) => t.saleId === saleId);
    if (!hasLinkedTx) {
      const incomeCat = db.categories.find((c) => c.name === 'Penjualan Produk');
      db.transactions = [
        {
          id: allocateId(db),
          businessId: db.business.id,
          userId: db.user.id,
          type: 'income',
          categoryId: incomeCat?.id ?? null,
          categoryName: 'Penjualan Produk',
          description: `Pelunasan ${existing.saleNumber}`,
          amount: existing.total,
          transactionDate: getTodayJakartaISO(),
          paymentMethod: existing.paymentMethod || 'Tunai',
          productId: null,
          counterparty: existing.customerName || '',
          referenceNumber: existing.saleNumber,
          attachmentUrl: '',
          notes: '',
          status: 'completed',
          saleId,
          createdAt: new Date().toISOString(),
        },
        ...db.transactions,
      ];
    }
  }

  saveLocalDb(uid, db);
}

export function removeLocalSale(uid: string, saleId: number) {
  const db = getOrInitLocalDb(uid);
  db.sales = db.sales.filter((s) => s.id !== saleId);
  db.transactions = db.transactions.filter((t) => t.saleId !== saleId);
  saveLocalDb(uid, db);
}

export function addLocalRecurring(
  uid: string,
  input: {
    expenseName: string;
    categoryName: string;
    vendor?: string;
    amount: number;
    frequency: 'daily' | 'weekly' | 'monthly';
    paymentMethod: string;
    nextRunDate: string;
    notes?: string;
  }
) {
  const db = getOrInitLocalDb(uid);
  const cat = db.categories.find((c) => c.name === input.categoryName);
  const rec: RecurringExpenseRecord = {
    id: allocateId(db),
    businessId: db.business.id,
    expenseName: input.expenseName.trim(),
    categoryId: cat?.id ?? null,
    categoryName: input.categoryName || 'Operasional',
    vendor: input.vendor ?? '',
    amount: Math.round(input.amount),
    frequency: input.frequency || 'monthly',
    paymentMethod: input.paymentMethod || 'Transfer Bank',
    nextRunDate: input.nextRunDate,
    lastGeneratedDate: null,
    isActive: true,
    notes: input.notes ?? '',
  };
  db.recurringExpenses = [rec, ...db.recurringExpenses];
  saveLocalDb(uid, db);
}

export function runLocalRecurringNow(uid: string): { generatedCount: number } {
  const db = getOrInitLocalDb(uid);
  const today = getTodayJakartaISO();
  let generatedCount = 0;

  const addedTransactions: TransactionRecord[] = [];
  db.recurringExpenses = db.recurringExpenses.map((r) => {
    if (r.isActive && r.nextRunDate <= today && r.lastGeneratedDate !== r.nextRunDate) {
      generatedCount++;
      const cat = db.categories.find((c) => c.name === r.categoryName);
      addedTransactions.push({
        id: allocateId(db),
        businessId: db.business.id,
        userId: db.user.id,
        type: 'expense',
        categoryId: cat?.id ?? null,
        categoryName: r.categoryName,
        description: `${r.expenseName} (Pengeluaran Berulang)`,
        amount: r.amount,
        transactionDate: r.nextRunDate,
        paymentMethod: r.paymentMethod,
        productId: null,
        counterparty: r.vendor,
        referenceNumber: `REC-${r.id}-${r.nextRunDate}`,
        attachmentUrl: '',
        notes: r.notes,
        status: 'completed',
        saleId: null,
        createdAt: new Date().toISOString(),
      });
      const nextDate = addDaysISO(
        r.nextRunDate,
        r.frequency === 'daily' ? 1 : r.frequency === 'weekly' ? 7 : 30
      );
      return { ...r, lastGeneratedDate: r.nextRunDate, nextRunDate: nextDate };
    }
    return r;
  });

  if (addedTransactions.length > 0) {
    db.transactions = [...addedTransactions, ...db.transactions];
    saveLocalDb(uid, db);
  }
  return { generatedCount };
}

export function removeLocalRecurring(uid: string, id: number) {
  const db = getOrInitLocalDb(uid);
  db.recurringExpenses = db.recurringExpenses.filter((r) => r.id !== id);
  saveLocalDb(uid, db);
}

export function saveLocalHpp(
  uid: string,
  input: {
    id?: number;
    productId?: number | null;
    calculationName: string;
    productionQuantity: number;
    packagingCost: number;
    laborCost: number;
    operationalCost: number;
    otherCost: number;
    items: Array<{
      itemName: string;
      quantity: number;
      unit: string;
      unitPrice: number;
      costType?: string;
    }>;
    syncProductCost?: boolean;
    changeNote?: string;
  }
): HppCalculationRecord {
  const db = getOrInitLocalDb(uid);
  const calc = calculateHPP({
    productionQuantity: input.productionQuantity,
    items: input.items,
    packagingCost: input.packagingCost,
    laborCost: input.laborCost,
    operationalCost: input.operationalCost,
    otherCost: input.otherCost,
  });

  const existing = input.id ? db.hppCalculations.find((c) => c.id === input.id) : undefined;
  const history = [...(existing?.history ?? [])];
  if (existing && existing.costPerUnit !== calc.costPerUnit) {
    history.unshift({
      id: allocateId(db),
      previousCostPerUnit: existing.costPerUnit,
      newCostPerUnit: calc.costPerUnit,
      changeNote: input.changeNote || 'Pembaruan kalkulasi HPP',
      createdAt: getTodayJakartaISO(),
    });
  }

  const record: HppCalculationRecord = {
    id: existing ? existing.id : allocateId(db),
    businessId: db.business.id,
    productId: input.productId ?? null,
    calculationName: input.calculationName.trim(),
    ...calc,
    items: input.items.map((it) => ({
      id: allocateId(db),
      itemName: it.itemName,
      quantity: it.quantity,
      unit: it.unit,
      unitPrice: it.unitPrice,
      totalCost: Math.round(it.quantity * it.unitPrice),
      costType: it.costType || 'material',
    })),
    history,
    updatedAt: getTodayJakartaISO(),
  };

  db.hppCalculations = existing
    ? db.hppCalculations.map((c) => (c.id === record.id ? record : c))
    : [record, ...db.hppCalculations];

  if (input.syncProductCost && input.productId) {
    db.products = db.products.map((p) =>
      p.id === input.productId ? { ...p, currentCost: record.costPerUnit } : p
    );
  }

  saveLocalDb(uid, db);
  return record;
}

export function removeLocalHpp(uid: string, id: number) {
  const db = getOrInitLocalDb(uid);
  db.hppCalculations = db.hppCalculations.filter((c) => c.id !== id);
  saveLocalDb(uid, db);
}

export function addLocalDebt(
  uid: string,
  kind: 'receivable' | 'payable',
  input: {
    partyName: string;
    contact?: string;
    amount: number;
    transactionDate: string;
    dueDate: string;
    notes?: string;
  }
) {
  const db = getOrInitLocalDb(uid);
  const amount = Math.round(input.amount);
  const rec: DebtRecord = {
    id: allocateId(db),
    businessId: db.business.id,
    partyName: input.partyName.trim(),
    contact: input.contact ?? '',
    amount,
    paidAmount: 0,
    outstandingAmount: amount,
    transactionDate: input.transactionDate,
    dueDate: input.dueDate,
    status: input.dueDate < getTodayJakartaISO() ? 'overdue' : 'unpaid',
    notes: input.notes ?? '',
    payments: [],
  };

  if (kind === 'receivable') {
    db.receivables = [rec, ...db.receivables];
  } else {
    db.payables = [rec, ...db.payables];
  }

  saveLocalDb(uid, db);
}

export function payLocalDebt(
  uid: string,
  kind: 'receivable' | 'payable',
  id: number,
  input: { amount: number; paymentDate: string; paymentMethod: string; notes?: string }
) {
  const db = getOrInitLocalDb(uid);
  const targetList = kind === 'receivable' ? db.receivables : db.payables;

  let appliedAmt = 0;
  let partyName = '';

  const updatedList = targetList.map((d) => {
    if (d.id !== id) return d;
    partyName = d.partyName;
    appliedAmt = Math.min(Math.max(0, Math.round(input.amount)), d.outstandingAmount);
    const paidAmount = d.paidAmount + appliedAmt;
    const outstandingAmount = Math.max(0, d.amount - paidAmount);
    const nextStatus: DebtRecord['status'] =
      outstandingAmount === 0
        ? 'paid'
        : d.dueDate < getTodayJakartaISO()
        ? 'overdue'
        : 'partial';
    return {
      ...d,
      paidAmount,
      outstandingAmount,
      status: nextStatus,
      payments: [
        ...(d.payments ?? []),
        {
          id: allocateId(db),
          amount: appliedAmt,
          paymentDate: input.paymentDate,
          paymentMethod: input.paymentMethod,
          notes: input.notes ?? '',
        },
      ],
    };
  });

  if (kind === 'receivable') {
    db.receivables = updatedList;
  } else {
    db.payables = updatedList;
  }

  if (appliedAmt > 0) {
    const catName = kind === 'receivable' ? 'Pendapatan Lainnya' : 'Operasional';
    const cat = db.categories.find((c) => c.name === catName);
    db.transactions = [
      {
        id: allocateId(db),
        businessId: db.business.id,
        userId: db.user.id,
        type: kind === 'receivable' ? 'income' : 'expense',
        categoryId: cat?.id ?? null,
        categoryName: catName,
        description: `${kind === 'receivable' ? 'Pembayaran Piutang' : 'Pembayaran Hutang'}: ${partyName}`,
        amount: appliedAmt,
        transactionDate: input.paymentDate,
        paymentMethod: input.paymentMethod || 'Transfer Bank',
        productId: null,
        counterparty: partyName,
        referenceNumber: '',
        attachmentUrl: '',
        notes: input.notes ?? '',
        status: 'completed',
        saleId: null,
        createdAt: new Date().toISOString(),
      },
      ...db.transactions,
    ];
  }

  saveLocalDb(uid, db);
}

export function removeLocalDebt(uid: string, kind: 'receivable' | 'payable', id: number) {
  const db = getOrInitLocalDb(uid);
  if (kind === 'receivable') {
    db.receivables = db.receivables.filter((d) => d.id !== id);
  } else {
    db.payables = db.payables.filter((d) => d.id !== id);
  }
  saveLocalDb(uid, db);
}

export function markLocalNotificationsRead(uid: string) {
  const db = getOrInitLocalDb(uid);
  db.notifications = db.notifications.map((n) => ({ ...n, isRead: true }));
  saveLocalDb(uid, db);
}

export function clearLocalNotifications(uid: string) {
  const db = getOrInitLocalDb(uid);
  db.notifications = [];
  saveLocalDb(uid, db);
}

// Local AI Conversation History
export function listLocalAiConversations(uid: string): AiConversationSummary[] {
  const db = getOrInitLocalDb(uid);
  return [...db.aiConversations]
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .map(({ id, title, updatedAt }) => ({ id, title, updatedAt }));
}

export function getLocalAiConversation(
  uid: string,
  convId: number
): { id: number; title: string; messages: AiChatMessage[] } | null {
  const db = getOrInitLocalDb(uid);
  const found = db.aiConversations.find((c) => c.id === convId);
  return found ? { id: found.id, title: found.title, messages: found.messages } : null;
}

export function appendLocalAiMessages(
  uid: string,
  convId: number | null,
  title: string,
  userQuestion: string,
  assistantReply: string
): { conversationId: number; messages: AiChatMessage[] } {
  const db = getOrInitLocalDb(uid);
  const now = new Date().toISOString();

  const userMsg: AiChatMessage = {
    id: allocateId(db),
    role: 'user',
    content: userQuestion,
    createdAt: now,
  };
  const aiMsg: AiChatMessage = {
    id: allocateId(db),
    role: 'assistant',
    content: assistantReply,
    createdAt: now,
  };

  let targetId = convId;
  if (targetId) {
    const existing = db.aiConversations.find((c) => c.id === targetId);
    if (existing) {
      existing.updatedAt = now;
      existing.messages = [...existing.messages, userMsg, aiMsg];
      saveLocalDb(uid, db);
      return { conversationId: existing.id, messages: [userMsg, aiMsg] };
    }
  }

  targetId = allocateId(db);
  const created: LocalConversationRecord = {
    id: targetId,
    title: title.slice(0, 80) || 'Konsultasi Keuangan',
    updatedAt: now,
    messages: [userMsg, aiMsg],
  };
  db.aiConversations = [created, ...db.aiConversations];
  saveLocalDb(uid, db);
  return { conversationId: targetId, messages: [userMsg, aiMsg] };
}

export function deleteLocalAiConversation(uid: string, convId: number) {
  const db = getOrInitLocalDb(uid);
  db.aiConversations = db.aiConversations.filter((c) => c.id !== convId);
  saveLocalDb(uid, db);
}

// Local Receipt Drafts
export function saveLocalReceiptDraft(
  uid: string,
  fileName: string,
  parsedData: ParsedReceiptDraft
): number {
  const db = getOrInitLocalDb(uid);
  const id = allocateId(db);
  db.receipts = [
    {
      id,
      fileName,
      parsedData: { ...parsedData, receiptId: id },
      approved: false,
      createdAt: new Date().toISOString(),
    },
    ...db.receipts,
  ];
  saveLocalDb(uid, db);
  return id;
}

export function approveLocalReceiptDraft(
  uid: string,
  receiptId: number,
  input: {
    description: string;
    storeName: string;
    transactionDate: string;
    amount: number;
    categoryName: string;
    paymentMethod: string;
    receiptNumber: string;
    notes: string;
  }
) {
  const db = getOrInitLocalDb(uid);
  db.receipts = db.receipts.map((r) => (r.id === receiptId ? { ...r, approved: true } : r));
  saveLocalDb(uid, db);

  return addLocalTransaction(uid, {
    type: 'expense',
    categoryName: input.categoryName || 'Bahan Baku',
    description: input.description || 'Pembelian dari Nota',
    amount: input.amount,
    transactionDate: input.transactionDate,
    paymentMethod: input.paymentMethod || 'Tunai',
    counterparty: input.storeName || '',
    referenceNumber: input.receiptNumber || '',
    notes: input.notes || '',
  });
}
