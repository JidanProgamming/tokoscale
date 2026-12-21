import {
  getAllUserDataForUser,
  getUserData,
  setUserData,
} from './databaseService';
import { getUserProfile } from './userService';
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

export interface SavedProviderEntry {
  baseUrl: string;
  model: string;
  apiKey: string;
}

export interface LocalAiConfigRecord {
  provider: AiProviderId;
  baseUrl: string;
  model: string;
  apiKey: string;
  providerConfigs?: Partial<Record<AiProviderId, SavedProviderEntry>>;
}

interface StoredAiConversation extends AiConversationSummary {
  userId: string;
  messages: AiChatMessage[];
}

interface StoredReceiptDraft {
  id: number;
  userId: string;
  fileName: string;
  mimeType: string;
  ocrText: string;
  parsedData: ParsedReceiptDraft;
  confidence: string;
  status: 'draft' | 'approved';
  createdAt: string;
}

interface WorkspaceMeta {
  nextId: number;
}

export interface UserWorkspaceSnapshot {
  user: UserProfile;
  business: BusinessProfile;
  categories: TransactionCategory[];
  products: ProductRecord[];
  transactions: TransactionRecord[];
  sales: SaleRecord[];
  recurringExpenses: RecurringExpenseRecord[];
  hppCalculations: HppCalculationRecord[];
  receivables: DebtRecord[];
  payables: DebtRecord[];
  notifications: NotificationRecord[];
  dashboard: DashboardSummary;
}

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

// Per-userId async mutex to guarantee atomic multi-key IndexedDB mutations
const userLocks = new Map<string, Promise<unknown>>();

async function withUserLock<T>(userId: string, fn: () => Promise<T>): Promise<T> {
  if (!userId) {
    throw new Error('Identitas pengguna tidak valid. Silakan masuk kembali.');
  }
  const prev = userLocks.get(userId) ?? Promise.resolve();
  const next = prev.then(fn, fn);
  userLocks.set(
    userId,
    next.finally(() => {
      if (userLocks.get(userId) === next) {
        userLocks.delete(userId);
      }
    })
  );
  return next;
}

function assertUserId(userId: string) {
  if (!userId || typeof userId !== 'string') {
    throw new Error('Akses ditolak: identitas pengguna tidak valid.');
  }
}

function maskApiKeyLocal(plainText: string): string {
  const clean = plainText.trim();
  if (!clean) return '';
  if (clean.length <= 8) return `••••${clean.slice(-2)}`;
  return `${clean.slice(0, 5)}••••••${clean.slice(-4)}`;
}

async function allocateId(userId: string): Promise<number> {
  const meta = (await getUserData<WorkspaceMeta>(userId, 'meta')) ?? { nextId: 100 };
  const id = Math.max(1, meta.nextId || 100);
  await setUserData<WorkspaceMeta>(userId, 'meta', { nextId: id + 1 });
  return id;
}

function createDefaultCategories(businessId: number): TransactionCategory[] {
  let idCounter = 1;
  return [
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
}

function createDefaultBusiness(email: string, fullName: string): BusinessProfile {
  const today = getTodayJakartaISO();
  return {
    id: 1,
    userId: 1,
    businessName: fullName ? `Usaha ${fullName}` : 'Bisnis Saya',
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
}

function sanitizeBusinessWithAi(
  business: BusinessProfile,
  aiConfig: LocalAiConfigRecord | null
): BusinessProfile {
  const apiKey = aiConfig?.apiKey?.trim() || '';
  const provider: AiProviderId = isValidAiProviderId(aiConfig?.provider ?? business.aiProvider)
    ? (aiConfig?.provider ?? business.aiProvider)!
    : 'default';

  return {
    ...business,
    aiProvider: provider,
    aiBaseUrl: aiConfig?.baseUrl ?? business.aiBaseUrl ?? '',
    aiModel: aiConfig?.model ?? business.aiModel ?? 'gemini-4-hydrogen',
    hasCustomAiApiKey: Boolean(apiKey),
    aiApiKeyMasked: apiKey ? maskApiKeyLocal(apiKey) : '',
  };
}

function syncDebtListStatuses(list: DebtRecord[]): { list: DebtRecord[]; changed: boolean } {
  const today = getTodayJakartaISO();
  let changed = false;
  const nextList = list.map((d) => {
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
  return { list: nextList, changed };
}

export async function initializeUserWorkspace(
  userId: string,
  email: string,
  fullName: string
): Promise<void> {
  return withUserLock(userId, async () => {
    const existingData = await getAllUserDataForUser(userId);
    if (!existingData.has('meta')) {
      await setUserData<WorkspaceMeta>(userId, 'meta', { nextId: 100 });
    }
    if (!existingData.has('profile')) {
      await getUserProfile(userId, email, fullName);
    }
    if (!existingData.has('business')) {
      await setUserData<BusinessProfile>(userId, 'business', createDefaultBusiness(email, fullName));
    }
    if (!existingData.has('aiConfig')) {
      await setUserData<LocalAiConfigRecord>(userId, 'aiConfig', {
        provider: 'default',
        baseUrl: '',
        model: 'gemini-4-hydrogen',
        apiKey: '',
      });
    }
    if (!existingData.has('categories')) {
      await setUserData<TransactionCategory[]>(userId, 'categories', createDefaultCategories(1));
    }
    const arrayKeys = [
      'products',
      'transactions',
      'sales',
      'recurringExpenses',
      'hppCalculations',
      'receivables',
      'payables',
      'aiConversations',
      'receipts',
    ];
    for (const key of arrayKeys) {
      if (!existingData.has(key)) {
        await setUserData(userId, key, []);
      }
    }
    if (!existingData.has('notifications')) {
      await setUserData<NotificationRecord[]>(userId, 'notifications', [
        {
          id: 1,
          title: 'Selamat datang di TokoScale',
          description: 'Akun dan data bisnis Anda tersimpan aman dan hanya dapat diakses oleh akun Anda.',
          type: 'info',
          isRead: false,
          createdAt: new Date().toISOString(),
        },
      ]);
    }
  });
}

export function computeProductStats(
  products: ProductRecord[],
  sales: SaleRecord[],
  startDate?: string,
  endDate?: string
): ProductRecord[] {
  const prodStats = new Map<number, { qty: number; revenue: number; cost: number; profit: number }>();

  for (const s of sales) {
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

  return products.map((p) => {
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

export function computeDashboardSummaryFromArrays(params: {
  business: BusinessProfile;
  categories: TransactionCategory[];
  products: ProductRecord[];
  transactions: TransactionRecord[];
  sales: SaleRecord[];
  receivables: DebtRecord[];
  payables: DebtRecord[];
  startDate: string;
  endDate: string;
}): DashboardSummary {
  const {
    business,
    categories,
    products,
    transactions,
    sales,
    receivables,
    payables,
    startDate,
    endDate,
  } = params;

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

  for (const tx of transactions) {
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
    for (const tx of transactions) {
      if (!fn(tx.transactionDate)) continue;
      if (tx.type === 'income' && !tx.saleId) directIncome += tx.amount;
      else if (tx.type === 'expense') expense += tx.amount;
    }
    let salesRev = 0;
    let cogs = 0;
    for (const s of sales) {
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
  if (diffDays <= 45) {
    for (let i = 0; i < diffDays; i++) {
      chartMap.set(addDaysISO(startDate, i), { revenue: 0, expense: 0 });
    }
    for (const tx of transactions) {
      if (!inPeriod(tx.transactionDate)) continue;
      const b = chartMap.get(tx.transactionDate);
      if (b) {
        if (tx.type === 'income' && !tx.saleId) b.revenue += tx.amount;
        else if (tx.type === 'expense') b.expense += tx.amount;
      }
    }
    for (const s of sales) {
      if (s.paymentStatus === 'cancelled' || !inPeriod(s.saleDate)) continue;
      const b = chartMap.get(s.saleDate);
      if (b) b.revenue += s.total;
    }
  } else {
    for (const tx of transactions) {
      if (!inPeriod(tx.transactionDate)) continue;
      const key = tx.transactionDate.slice(0, 7);
      const b = chartMap.get(key) ?? { revenue: 0, expense: 0 };
      if (tx.type === 'income' && !tx.saleId) b.revenue += tx.amount;
      else if (tx.type === 'expense') b.expense += tx.amount;
      chartMap.set(key, b);
    }
    for (const s of sales) {
      if (s.paymentStatus === 'cancelled' || !inPeriod(s.saleDate)) continue;
      const key = s.saleDate.slice(0, 7);
      const b = chartMap.get(key) ?? { revenue: 0, expense: 0 };
      b.revenue += s.total;
      chartMap.set(key, b);
    }
  }

  const chartSeries = Array.from(chartMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([dateKey, vals]) => ({
      date: dateKey,
      label: dateKey.length === 10 ? `${dateKey.slice(8, 10)}/${dateKey.slice(5, 7)}` : dateKey,
      revenue: vals.revenue,
      expense: vals.expense,
      profit: vals.revenue - vals.expense,
    }));

  const catTotals = new Map<string, number>();
  for (const tx of transactions) {
    if (inPeriod(tx.transactionDate) && tx.type === 'expense') {
      catTotals.set(tx.categoryName, (catTotals.get(tx.categoryName) ?? 0) + tx.amount);
    }
  }
  const colorMap = new Map(categories.map((c) => [c.name, c.color]));
  const fallbackColors = ['#166534', '#EA580C', '#2563EB', '#D97706', '#7C3AED', '#DC2626', '#64748B'];
  const expenseBreakdown = Array.from(catTotals.entries())
    .sort((a, b) => b[1] - a[1])
    .map(([category, amount], idx) => ({
      category,
      amount,
      percentage: curr.expense > 0 ? Number(((amount / curr.expense) * 100).toFixed(1)) : 0,
      color: colorMap.get(category) ?? fallbackColors[idx % fallbackColors.length],
    }));

  const periodTx = transactions.filter((t) => inPeriod(t.transactionDate));
  const sortedRecentTx = [...(periodTx.length > 0 ? periodTx : transactions)]
    .sort((a, b) => b.transactionDate.localeCompare(a.transactionDate) || b.id - a.id)
    .slice(0, 8);

  const today = getTodayJakartaISO();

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
      cashBalance: business.initialBalance + cashInAll - cashOutAll,
      cashChangePeriod: cashInP - cashOutP,
      totalCOGS: curr.cogs,
      grossProfit: curr.grossProfit,
      totalReceivables: receivables.reduce((s, r) => s + r.outstandingAmount, 0),
      totalPayables: payables.reduce((s, p) => s + p.outstandingAmount, 0),
      overdueReceivablesCount: receivables.filter(
        (r) => r.outstandingAmount > 0 && r.dueDate < today
      ).length,
      overduePayablesCount: payables.filter(
        (p) => p.outstandingAmount > 0 && p.dueDate < today
      ).length,
    },
    chartSeries,
    expenseBreakdown,
    recentTransactions: sortedRecentTx,
    productPerformance: computeProductStats(products, sales, startDate, endDate),
    hasSufficientData: transactions.length >= 2 || sales.length >= 1,
  };
}

function buildDynamicNotifications(
  stored: NotificationRecord[],
  receivables: DebtRecord[],
  payables: DebtRecord[]
): NotificationRecord[] {
  const today = getTodayJakartaISO();
  const soon = addDaysISO(today, 3);
  const dynamicAlerts: NotificationRecord[] = [];

  for (const r of receivables) {
    if (r.outstandingAmount > 0 && r.dueDate <= soon) {
      dynamicAlerts.push({
        id: -(10000 + r.id),
        title:
          r.dueDate < today
            ? `Piutang Terlambat: ${r.partyName}`
            : `Piutang Jatuh Tempo: ${r.partyName}`,
        description: `Sisa tagihan Rp${new Intl.NumberFormat('id-ID').format(r.outstandingAmount)} jatuh tempo ${r.dueDate}.`,
        type: r.dueDate < today ? 'danger' : 'warning',
        isRead: false,
        createdAt: new Date().toISOString(),
      });
    }
  }

  for (const p of payables) {
    if (p.outstandingAmount > 0 && p.dueDate <= soon) {
      dynamicAlerts.push({
        id: -(20000 + p.id),
        title:
          p.dueDate < today
            ? `Hutang Terlambat: ${p.partyName}`
            : `Hutang Jatuh Tempo: ${p.partyName}`,
        description: `Sisa kewajiban Rp${new Intl.NumberFormat('id-ID').format(p.outstandingAmount)} jatuh tempo ${p.dueDate}.`,
        type: p.dueDate < today ? 'danger' : 'warning',
        isRead: false,
        createdAt: new Date().toISOString(),
      });
    }
  }

  return [...dynamicAlerts, ...stored];
}

export async function loadUserWorkspaceSnapshot(
  userId: string,
  startDate: string,
  endDate: string,
  fallbackEmail = '',
  fallbackName = ''
): Promise<UserWorkspaceSnapshot> {
  assertUserId(userId);
  await initializeUserWorkspace(userId, fallbackEmail, fallbackName);

  const map = await getAllUserDataForUser(userId);
  const user =
    (map.get('profile')?.data as UserProfile | undefined) ??
    (await getUserProfile(userId, fallbackEmail, fallbackName));
  const rawBusiness =
    (map.get('business')?.data as BusinessProfile | undefined) ??
    createDefaultBusiness(fallbackEmail, fallbackName);
  const aiConfig = (map.get('aiConfig')?.data as LocalAiConfigRecord | undefined) ?? null;
  const business = sanitizeBusinessWithAi(rawBusiness, aiConfig);

  const categories = (map.get('categories')?.data as TransactionCategory[] | undefined) ?? [];
  const rawProducts = (map.get('products')?.data as ProductRecord[] | undefined) ?? [];
  const transactions = (map.get('transactions')?.data as TransactionRecord[] | undefined) ?? [];
  const sales = (map.get('sales')?.data as SaleRecord[] | undefined) ?? [];
  const recurringExpenses =
    (map.get('recurringExpenses')?.data as RecurringExpenseRecord[] | undefined) ?? [];
  const hppCalculations =
    (map.get('hppCalculations')?.data as HppCalculationRecord[] | undefined) ?? [];
  const storedReceivables = (map.get('receivables')?.data as DebtRecord[] | undefined) ?? [];
  const storedPayables = (map.get('payables')?.data as DebtRecord[] | undefined) ?? [];
  const storedNotifications =
    (map.get('notifications')?.data as NotificationRecord[] | undefined) ?? [];

  const recSync = syncDebtListStatuses(storedReceivables);
  const paySync = syncDebtListStatuses(storedPayables);
  if (recSync.changed) {
    await setUserData(userId, 'receivables', recSync.list);
  }
  if (paySync.changed) {
    await setUserData(userId, 'payables', paySync.list);
  }

  const products = computeProductStats(rawProducts, sales, startDate, endDate);
  const dashboard = computeDashboardSummaryFromArrays({
    business,
    categories,
    products: rawProducts,
    transactions,
    sales,
    receivables: recSync.list,
    payables: paySync.list,
    startDate,
    endDate,
  });

  return {
    user,
    business,
    categories,
    products,
    transactions,
    sales,
    recurringExpenses,
    hppCalculations,
    receivables: recSync.list,
    payables: paySync.list,
    notifications: buildDynamicNotifications(storedNotifications, recSync.list, paySync.list),
    dashboard,
  };
}

export async function updateBusiness(
  userId: string,
  patch: Partial<BusinessProfile> & { aiApiKey?: string; clearAiApiKey?: boolean }
): Promise<BusinessProfile> {
  return withUserLock(userId, async () => {
    const current =
      (await getUserData<BusinessProfile>(userId, 'business')) ?? createDefaultBusiness('', '');
    const currentAi =
      (await getUserData<LocalAiConfigRecord>(userId, 'aiConfig')) ?? {
        provider: 'default',
        baseUrl: '',
        model: 'gemini-4-hydrogen',
        apiKey: '',
      };

    const { aiApiKey, clearAiApiKey, ...restPatch } = patch;
    const nextProvider: AiProviderId =
      restPatch.aiProvider !== undefined && isValidAiProviderId(restPatch.aiProvider)
        ? restPatch.aiProvider
        : currentAi.provider;

    const existingMap: Partial<Record<AiProviderId, SavedProviderEntry>> = {
      ...(currentAi.providerConfigs || {}),
    };
    if (currentAi.provider && currentAi.provider !== 'default' && !existingMap[currentAi.provider]) {
      existingMap[currentAi.provider] = {
        baseUrl: currentAi.baseUrl || '',
        model: currentAi.model || AI_PROVIDER_PRESETS[currentAi.provider].defaultModel,
        apiKey: currentAi.apiKey || '',
      };
    }

    const prevForProvider = existingMap[nextProvider];
    const nextBaseUrl =
      nextProvider === 'default'
        ? ''
        : restPatch.aiBaseUrl !== undefined
        ? restPatch.aiBaseUrl.trim()
        : prevForProvider?.baseUrl ?? AI_PROVIDER_PRESETS[nextProvider].defaultBaseUrl;

    const nextModel =
      restPatch.aiModel !== undefined
        ? restPatch.aiModel.trim() || AI_PROVIDER_PRESETS[nextProvider].defaultModel
        : prevForProvider?.model || AI_PROVIDER_PRESETS[nextProvider].defaultModel;

    const nextApiKey =
      nextProvider === 'default'
        ? ''
        : clearAiApiKey
        ? ''
        : typeof aiApiKey === 'string' && aiApiKey.trim()
        ? aiApiKey.trim()
        : prevForProvider?.apiKey ?? '';

    const updatedMap: Partial<Record<AiProviderId, SavedProviderEntry>> = {
      ...existingMap,
      [nextProvider]: {
        baseUrl: nextBaseUrl,
        model: nextModel,
        apiKey: nextApiKey,
      },
    };

    const nextAi: LocalAiConfigRecord = {
      provider: nextProvider,
      baseUrl: nextBaseUrl,
      model: nextModel,
      apiKey: nextApiKey,
      providerConfigs: updatedMap,
    };

    const nextBusinessRaw: BusinessProfile = {
      ...current,
      ...restPatch,
      aiProvider: nextAi.provider,
      aiBaseUrl: nextAi.baseUrl,
      aiModel: nextAi.model,
    };

    await setUserData(userId, 'aiConfig', nextAi);
    await setUserData(userId, 'business', sanitizeBusinessWithAi(nextBusinessRaw, nextAi));
    return sanitizeBusinessWithAi(nextBusinessRaw, nextAi);
  });
}

export async function getAiRuntimeConfig(userId: string): Promise<LocalAiConfigRecord> {
  assertUserId(userId);
  const cfg = await getUserData<LocalAiConfigRecord>(userId, 'aiConfig');
  if (!cfg) {
    return {
      provider: 'default',
      baseUrl: '',
      model: 'gemini-4-hydrogen',
      apiKey: '',
    };
  }
  const provider: AiProviderId = isValidAiProviderId(cfg.provider) ? cfg.provider : 'default';
  const entry = cfg.providerConfigs?.[provider];
  return {
    provider,
    baseUrl: entry?.baseUrl ?? cfg.baseUrl ?? '',
    model: entry?.model || cfg.model || AI_PROVIDER_PRESETS[provider].defaultModel,
    apiKey: entry?.apiKey ?? cfg.apiKey ?? '',
    providerConfigs: cfg.providerConfigs,
  };
}

export async function getSavedAiProviderEntry(
  userId: string,
  provider: AiProviderId
): Promise<{ baseUrl: string; model: string; apiKey: string; apiKeyMasked: string; hasKey: boolean }> {
  assertUserId(userId);
  const cfg = await getUserData<LocalAiConfigRecord>(userId, 'aiConfig');
  const preset = AI_PROVIDER_PRESETS[provider];
  if (!cfg) {
    return {
      baseUrl: preset.defaultBaseUrl,
      model: preset.defaultModel,
      apiKey: '',
      apiKeyMasked: '',
      hasKey: false,
    };
  }
  const entry =
    cfg.providerConfigs?.[provider] ??
    (cfg.provider === provider
      ? { baseUrl: cfg.baseUrl, model: cfg.model, apiKey: cfg.apiKey }
      : undefined);
  const key = (entry?.apiKey || '').trim();
  return {
    baseUrl: entry?.baseUrl ?? preset.defaultBaseUrl,
    model: entry?.model || preset.defaultModel,
    apiKey: key,
    apiKeyMasked: key ? maskApiKeyLocal(key) : '',
    hasKey: Boolean(key),
  };
}

export async function buildAiBusinessContext(userId: string, startDate: string, endDate: string) {
  const snap = await loadUserWorkspaceSnapshot(userId, startDate, endDate);
  return {
    businessName: snap.business.businessName || 'Bisnis Saya',
    businessCategory: snap.business.businessCategory || 'UMKM',
    aiStyle: snap.business.aiStyle || 'ringkas',
    summary: snap.dashboard,
    products: snap.products,
    receivablesSummary: {
      totalOutstanding: snap.receivables.reduce((s, r) => s + r.outstandingAmount, 0),
      overdueCount: snap.receivables.filter((r) => r.status === 'overdue').length,
    },
    payablesSummary: {
      totalOutstanding: snap.payables.reduce((s, p) => s + p.outstandingAmount, 0),
      overdueCount: snap.payables.filter((p) => p.status === 'overdue').length,
    },
  };
}

export async function addTransaction(
  userId: string,
  input: {
    type: 'income' | 'expense' | 'transfer';
    categoryName: string;
    description: string;
    amount: number;
    transactionDate: string;
    paymentMethod: string;
    productId?: number | null;
    counterparty?: string;
    notes?: string;
  }
): Promise<TransactionRecord> {
  return withUserLock(userId, async () => {
    const txs = (await getUserData<TransactionRecord[]>(userId, 'transactions')) ?? [];
    const cats = (await getUserData<TransactionCategory[]>(userId, 'categories')) ?? [];
    const cat = cats.find((c) => c.name === input.categoryName);
    const id = await allocateId(userId);

    const created: TransactionRecord = {
      id,
      businessId: 1,
      userId: 1,
      type: input.type,
      categoryId: cat?.id ?? null,
      categoryName: input.categoryName || 'Lainnya',
      description: input.description.trim(),
      amount: Math.round(input.amount),
      transactionDate: input.transactionDate,
      paymentMethod: input.paymentMethod || 'Tunai',
      productId: input.productId ?? null,
      counterparty: input.counterparty ?? '',
      referenceNumber: '',
      attachmentUrl: '',
      notes: input.notes ?? '',
      status: 'completed',
      saleId: null,
      createdAt: new Date().toISOString(),
    };

    const nextTxs = [created, ...txs].sort(
      (a, b) => b.transactionDate.localeCompare(a.transactionDate) || b.id - a.id
    );
    await setUserData(userId, 'transactions', nextTxs);
    return created;
  });
}

export async function editTransaction(
  userId: string,
  id: number,
  patch: Partial<TransactionRecord>
): Promise<void> {
  return withUserLock(userId, async () => {
    const txs = (await getUserData<TransactionRecord[]>(userId, 'transactions')) ?? [];
    const nextTxs = txs
      .map((t) =>
        t.id === id
          ? {
              ...t,
              ...patch,
              amount: patch.amount !== undefined ? Math.round(patch.amount) : t.amount,
            }
          : t
      )
      .sort((a, b) => b.transactionDate.localeCompare(a.transactionDate) || b.id - a.id);
    await setUserData(userId, 'transactions', nextTxs);
  });
}

export async function removeTransaction(userId: string, id: number): Promise<void> {
  return withUserLock(userId, async () => {
    const txs = (await getUserData<TransactionRecord[]>(userId, 'transactions')) ?? [];
    await setUserData(
      userId,
      'transactions',
      txs.filter((t) => t.id !== id)
    );
  });
}

export async function addCategory(
  userId: string,
  name: string,
  type: 'income' | 'expense',
  color?: string
): Promise<void> {
  return withUserLock(userId, async () => {
    const cats = (await getUserData<TransactionCategory[]>(userId, 'categories')) ?? [];
    const id = await allocateId(userId);
    const nextCats: TransactionCategory[] = [
      ...cats,
      {
        id,
        businessId: 1,
        name: name.trim(),
        type,
        color: color || (type === 'income' ? '#166534' : '#64748B'),
        icon: 'tag',
        isDefault: false,
      },
    ];
    await setUserData(userId, 'categories', nextCats);
  });
}

export async function removeCategory(userId: string, id: number): Promise<void> {
  return withUserLock(userId, async () => {
    const cats = (await getUserData<TransactionCategory[]>(userId, 'categories')) ?? [];
    await setUserData(
      userId,
      'categories',
      cats.filter((c) => c.id !== id)
    );
  });
}

export async function addProduct(
  userId: string,
  input: Partial<ProductRecord> & { name: string }
): Promise<ProductRecord> {
  return withUserLock(userId, async () => {
    const products = (await getUserData<ProductRecord[]>(userId, 'products')) ?? [];
    const id = await allocateId(userId);
    const created: ProductRecord = {
      id,
      businessId: 1,
      name: input.name.trim(),
      sku: input.sku ?? '',
      category: input.category ?? 'Umum',
      productType: input.productType ?? 'physical',
      description: input.description ?? '',
      imageUrl: input.imageUrl ?? '',
      sellingPrice: Math.round(input.sellingPrice ?? 0),
      currentCost: Math.round(input.currentCost ?? 0),
      unit: input.unit ?? 'pcs',
      stock: Math.round(input.stock ?? 0),
      isActive: input.isActive ?? true,
    };
    await setUserData(userId, 'products', [created, ...products]);
    return created;
  });
}

export async function editProduct(
  userId: string,
  id: number,
  patch: Partial<ProductRecord>
): Promise<void> {
  return withUserLock(userId, async () => {
    const products = (await getUserData<ProductRecord[]>(userId, 'products')) ?? [];
    await setUserData(
      userId,
      'products',
      products.map((p) => (p.id === id ? { ...p, ...patch } : p))
    );
  });
}

export async function removeProduct(userId: string, id: number): Promise<void> {
  return withUserLock(userId, async () => {
    const products = (await getUserData<ProductRecord[]>(userId, 'products')) ?? [];
    await setUserData(
      userId,
      'products',
      products.filter((p) => p.id !== id)
    );
  });
}

export async function addSale(
  userId: string,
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
): Promise<SaleRecord> {
  return withUserLock(userId, async () => {
    const products = (await getUserData<ProductRecord[]>(userId, 'products')) ?? [];
    const sales = (await getUserData<SaleRecord[]>(userId, 'sales')) ?? [];
    const txs = (await getUserData<TransactionRecord[]>(userId, 'transactions')) ?? [];
    const cats = (await getUserData<TransactionCategory[]>(userId, 'categories')) ?? [];
    const receivables = (await getUserData<DebtRecord[]>(userId, 'receivables')) ?? [];

    const saleId = await allocateId(userId);
    const prodMap = new Map(products.map((p) => [p.id, p]));

    let subtotal = 0;
    let costTotal = 0;
    const preparedItems: SaleRecord['items'] = [];
    for (const it of input.items) {
      const prod = it.productId ? prodMap.get(it.productId) : undefined;
      const qty = Math.max(1, Math.round(it.quantity || 1));
      const unitPrice = Math.max(0, Math.round(it.unitPrice || 0));
      const unitCost = prod ? prod.currentCost : Math.max(0, Math.round(it.unitCost ?? 0));
      const itemDiscount = Math.max(0, Math.round(it.discount ?? 0));
      const lineTotal = Math.max(0, qty * unitPrice - itemDiscount);
      const profit = lineTotal - qty * unitCost;
      subtotal += lineTotal;
      costTotal += qty * unitCost;
      preparedItems.push({
        id: await allocateId(userId),
        productId: prod ? prod.id : null,
        productNameSnapshot: prod ? prod.name : it.productName,
        quantity: qty,
        unitPrice,
        unitCostSnapshot: unitCost,
        discount: itemDiscount,
        total: lineTotal,
        profit,
      });
    }

    const orderDiscount = Math.max(0, Math.round(input.discount ?? 0));
    const total = Math.max(0, subtotal - orderDiscount);
    const profitTotal = total - costTotal;
    const saleNumber = `INV-${input.saleDate.replace(/-/g, '')}-${Math.floor(1000 + Math.random() * 9000)}`;

    const newSale: SaleRecord = {
      id: saleId,
      businessId: 1,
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

    const nextProducts = products.map((p) => {
      const soldQty = preparedItems
        .filter((it) => it.productId === p.id)
        .reduce((sum, it) => sum + it.quantity, 0);
      if (soldQty > 0 && p.stock > 0) {
        return { ...p, stock: Math.max(0, p.stock - soldQty) };
      }
      return p;
    });
    await setUserData(userId, 'products', nextProducts);
    await setUserData(userId, 'sales', [newSale, ...sales]);

    if (newSale.paymentStatus === 'paid' && total > 0) {
      const incomeCat = cats.find((c) => c.name === 'Penjualan Produk');
      const txId = await allocateId(userId);
      const newTx: TransactionRecord = {
        id: txId,
        businessId: 1,
        userId: 1,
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
      };
      await setUserData(
        userId,
        'transactions',
        [newTx, ...txs].sort((a, b) => b.transactionDate.localeCompare(a.transactionDate) || b.id - a.id)
      );
    } else if ((newSale.paymentStatus === 'unpaid' || newSale.paymentStatus === 'partial') && total > 0) {
      const recId = await allocateId(userId);
      const dueDate = addDaysISO(input.saleDate, 14);
      const newRec: DebtRecord = {
        id: recId,
        businessId: 1,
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
      };
      await setUserData(userId, 'receivables', [newRec, ...receivables]);
    }

    return newSale;
  });
}

export async function changeSaleStatus(
  userId: string,
  saleId: number,
  status: 'paid' | 'unpaid' | 'partial' | 'cancelled'
): Promise<void> {
  return withUserLock(userId, async () => {
    const sales = (await getUserData<SaleRecord[]>(userId, 'sales')) ?? [];
    const txs = (await getUserData<TransactionRecord[]>(userId, 'transactions')) ?? [];
    const cats = (await getUserData<TransactionCategory[]>(userId, 'categories')) ?? [];

    const sale = sales.find((s) => s.id === saleId);
    if (!sale) return;

    const nextSales = sales.map((s) => (s.id === saleId ? { ...s, paymentStatus: status } : s));
    await setUserData(userId, 'sales', nextSales);

    if (status === 'paid' && sale.paymentStatus !== 'paid' && sale.total > 0) {
      const hasLinkedTx = txs.some((t) => t.saleId === sale.id);
      if (!hasLinkedTx) {
        const incomeCat = cats.find((c) => c.name === 'Penjualan Produk');
        const txId = await allocateId(userId);
        const newTx: TransactionRecord = {
          id: txId,
          businessId: 1,
          userId: 1,
          type: 'income',
          categoryId: incomeCat?.id ?? null,
          categoryName: 'Penjualan Produk',
          description: `Pelunasan ${sale.saleNumber}`,
          amount: sale.total,
          transactionDate: getTodayJakartaISO(),
          paymentMethod: sale.paymentMethod,
          productId: null,
          counterparty: sale.customerName ?? '',
          referenceNumber: sale.saleNumber,
          attachmentUrl: '',
          notes: '',
          status: 'completed',
          saleId: sale.id,
          createdAt: new Date().toISOString(),
        };
        await setUserData(
          userId,
          'transactions',
          [newTx, ...txs].sort((a, b) => b.transactionDate.localeCompare(a.transactionDate) || b.id - a.id)
        );
      }
    }
  });
}

export async function removeSale(userId: string, saleId: number): Promise<void> {
  return withUserLock(userId, async () => {
    const sales = (await getUserData<SaleRecord[]>(userId, 'sales')) ?? [];
    const txs = (await getUserData<TransactionRecord[]>(userId, 'transactions')) ?? [];
    await setUserData(userId, 'sales', sales.filter((s) => s.id !== saleId));
    await setUserData(userId, 'transactions', txs.filter((t) => t.saleId !== saleId));
  });
}

export async function addRecurring(
  userId: string,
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
): Promise<void> {
  return withUserLock(userId, async () => {
    const list = (await getUserData<RecurringExpenseRecord[]>(userId, 'recurringExpenses')) ?? [];
    const id = await allocateId(userId);
    const created: RecurringExpenseRecord = {
      id,
      businessId: 1,
      expenseName: input.expenseName.trim(),
      categoryId: null,
      categoryName: input.categoryName || 'Operasional',
      vendor: input.vendor ?? '',
      amount: Math.round(input.amount),
      frequency: input.frequency,
      paymentMethod: input.paymentMethod,
      nextRunDate: input.nextRunDate,
      lastGeneratedDate: null,
      isActive: true,
      notes: input.notes ?? '',
    };
    await setUserData(userId, 'recurringExpenses', [created, ...list]);
  });
}

export async function runRecurringNow(userId: string): Promise<{ generatedCount: number }> {
  return withUserLock(userId, async () => {
    const list = (await getUserData<RecurringExpenseRecord[]>(userId, 'recurringExpenses')) ?? [];
    const txs = (await getUserData<TransactionRecord[]>(userId, 'transactions')) ?? [];
    const today = getTodayJakartaISO();
    let generatedCount = 0;
    const addedTxs: TransactionRecord[] = [];
    const nextList: RecurringExpenseRecord[] = [];

    for (const r of list) {
      if (r.isActive && r.nextRunDate <= today && r.lastGeneratedDate !== r.nextRunDate) {
        generatedCount++;
        const txId = await allocateId(userId);
        addedTxs.push({
          id: txId,
          businessId: 1,
          userId: 1,
          type: 'expense',
          categoryId: null,
          categoryName: r.categoryName,
          description: `${r.expenseName} (Pengeluaran Berulang)`,
          amount: r.amount,
          transactionDate: r.nextRunDate,
          paymentMethod: r.paymentMethod,
          productId: null,
          counterparty: r.vendor,
          referenceNumber: `REC-${r.id}-${r.nextRunDate}`,
          attachmentUrl: '',
          notes: r.notes ?? '',
          status: 'completed',
          saleId: null,
          createdAt: new Date().toISOString(),
        });
        const delta = r.frequency === 'daily' ? 1 : r.frequency === 'weekly' ? 7 : 30;
        nextList.push({
          ...r,
          lastGeneratedDate: r.nextRunDate,
          nextRunDate: addDaysISO(r.nextRunDate, delta),
        });
      } else {
        nextList.push(r);
      }
    }

    await setUserData(userId, 'recurringExpenses', nextList);
    if (addedTxs.length > 0) {
      await setUserData(
        userId,
        'transactions',
        [...addedTxs, ...txs].sort(
          (a, b) => b.transactionDate.localeCompare(a.transactionDate) || b.id - a.id
        )
      );
    }
    return { generatedCount };
  });
}

export async function removeRecurring(userId: string, id: number): Promise<void> {
  return withUserLock(userId, async () => {
    const list = (await getUserData<RecurringExpenseRecord[]>(userId, 'recurringExpenses')) ?? [];
    await setUserData(
      userId,
      'recurringExpenses',
      list.filter((r) => r.id !== id)
    );
  });
}

export async function saveHpp(
  userId: string,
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
): Promise<HppCalculationRecord> {
  return withUserLock(userId, async () => {
    const calcs = (await getUserData<HppCalculationRecord[]>(userId, 'hppCalculations')) ?? [];
    const products = (await getUserData<ProductRecord[]>(userId, 'products')) ?? [];

    const summary = calculateHPP({
      productionQuantity: input.productionQuantity,
      items: input.items,
      packagingCost: input.packagingCost,
      laborCost: input.laborCost,
      operationalCost: input.operationalCost,
      otherCost: input.otherCost,
    });

    const existing = input.id ? calcs.find((c) => c.id === input.id) : undefined;
    const prevCost = existing?.costPerUnit ?? 0;
    const calcId = existing ? existing.id : await allocateId(userId);
    const shouldAppendHistory = !existing || prevCost !== summary.costPerUnit;

    const history = [...(existing?.history ?? [])];
    if (shouldAppendHistory) {
      history.unshift({
        id: await allocateId(userId),
        previousCostPerUnit: prevCost,
        newCostPerUnit: summary.costPerUnit,
        changeNote:
          input.changeNote ||
          (existing ? 'Pembaruan komponen biaya HPP' : 'Perhitungan HPP awal disimpan'),
        createdAt: new Date().toISOString(),
      });
    }

    const preparedItems = [];
    for (const it of input.items) {
      preparedItems.push({
        id: await allocateId(userId),
        itemName: it.itemName.trim(),
        quantity: it.quantity,
        unit: it.unit || 'gram',
        unitPrice: Math.round(it.unitPrice || 0),
        totalCost: Math.round((Number(it.quantity) || 0) * (Number(it.unitPrice) || 0)),
        costType: it.costType || 'material',
      });
    }

    const record: HppCalculationRecord = {
      id: calcId,
      businessId: 1,
      productId: input.productId ?? null,
      calculationName: input.calculationName.trim(),
      ...summary,
      items: preparedItems,
      history,
      updatedAt: new Date().toISOString(),
    };

    const nextCalcs = existing
      ? calcs.map((c) => (c.id === calcId ? record : c))
      : [record, ...calcs];
    await setUserData(userId, 'hppCalculations', nextCalcs);

    if (input.syncProductCost && input.productId) {
      await setUserData(
        userId,
        'products',
        products.map((p) => (p.id === input.productId ? { ...p, currentCost: summary.costPerUnit } : p))
      );
    }

    return record;
  });
}

export async function removeHpp(userId: string, id: number): Promise<void> {
  return withUserLock(userId, async () => {
    const calcs = (await getUserData<HppCalculationRecord[]>(userId, 'hppCalculations')) ?? [];
    await setUserData(
      userId,
      'hppCalculations',
      calcs.filter((c) => c.id !== id)
    );
  });
}

export async function addDebt(
  userId: string,
  kind: 'receivable' | 'payable',
  input: {
    partyName: string;
    contact?: string;
    amount: number;
    transactionDate: string;
    dueDate: string;
    notes?: string;
  }
): Promise<void> {
  return withUserLock(userId, async () => {
    const key = kind === 'receivable' ? 'receivables' : 'payables';
    const list = (await getUserData<DebtRecord[]>(userId, key)) ?? [];
    const amt = Math.round(input.amount);
    const id = await allocateId(userId);
    const rec: DebtRecord = {
      id,
      businessId: 1,
      partyName: input.partyName.trim(),
      contact: input.contact ?? '',
      amount: amt,
      paidAmount: 0,
      outstandingAmount: amt,
      transactionDate: input.transactionDate,
      dueDate: input.dueDate,
      status: input.dueDate < getTodayJakartaISO() ? 'overdue' : 'unpaid',
      notes: input.notes ?? '',
      payments: [],
    };
    await setUserData(userId, key, [rec, ...list]);
  });
}

export async function payDebt(
  userId: string,
  kind: 'receivable' | 'payable',
  id: number,
  input: { amount: number; paymentDate: string; paymentMethod: string; notes?: string }
): Promise<void> {
  return withUserLock(userId, async () => {
    const key = kind === 'receivable' ? 'receivables' : 'payables';
    const list = (await getUserData<DebtRecord[]>(userId, key)) ?? [];
    const txs = (await getUserData<TransactionRecord[]>(userId, 'transactions')) ?? [];

    const target = list.find((d) => d.id === id);
    if (!target) return;

    const appliedAmt = Math.min(Math.max(1, Math.round(input.amount)), target.outstandingAmount);
    const paidAmount = target.paidAmount + appliedAmt;
    const outstandingAmount = Math.max(0, target.amount - paidAmount);
    const nextStatus: DebtRecord['status'] =
      outstandingAmount === 0
        ? 'paid'
        : target.dueDate < getTodayJakartaISO()
        ? 'overdue'
        : 'partial';

    const paymentId = await allocateId(userId);
    const nextList = list.map((d) =>
      d.id === id
        ? {
            ...d,
            paidAmount,
            outstandingAmount,
            status: nextStatus,
            payments: [
              {
                id: paymentId,
                amount: appliedAmt,
                paymentDate: input.paymentDate,
                paymentMethod: input.paymentMethod,
                notes: input.notes ?? '',
              },
              ...(d.payments ?? []),
            ],
          }
        : d
    );
    await setUserData(userId, key, nextList);

    if (appliedAmt > 0) {
      const txId = await allocateId(userId);
      const cashTx: TransactionRecord = {
        id: txId,
        businessId: 1,
        userId: 1,
        type: kind === 'receivable' ? 'income' : 'expense',
        categoryId: null,
        categoryName: kind === 'receivable' ? 'Pendapatan Lainnya' : 'Operasional',
        description: `${kind === 'receivable' ? 'Pembayaran Piutang' : 'Pembayaran Hutang'}: ${target.partyName}`,
        amount: appliedAmt,
        transactionDate: input.paymentDate,
        paymentMethod: input.paymentMethod || 'Transfer Bank',
        productId: null,
        counterparty: target.partyName,
        referenceNumber: '',
        attachmentUrl: '',
        notes: input.notes ?? '',
        status: 'completed',
        saleId: null,
        createdAt: new Date().toISOString(),
      };
      await setUserData(
        userId,
        'transactions',
        [cashTx, ...txs].sort((a, b) => b.transactionDate.localeCompare(a.transactionDate) || b.id - a.id)
      );
    }
  });
}

export async function removeDebt(
  userId: string,
  kind: 'receivable' | 'payable',
  id: number
): Promise<void> {
  return withUserLock(userId, async () => {
    const key = kind === 'receivable' ? 'receivables' : 'payables';
    const list = (await getUserData<DebtRecord[]>(userId, key)) ?? [];
    await setUserData(
      userId,
      key,
      list.filter((d) => d.id !== id)
    );
  });
}

export async function markNotificationsRead(userId: string): Promise<void> {
  return withUserLock(userId, async () => {
    const list = (await getUserData<NotificationRecord[]>(userId, 'notifications')) ?? [];
    await setUserData(
      userId,
      'notifications',
      list.map((n) => ({ ...n, isRead: true }))
    );
  });
}

export async function clearNotifications(userId: string): Promise<void> {
  return withUserLock(userId, async () => {
    await setUserData(userId, 'notifications', []);
  });
}

export async function listAiConversations(userId: string): Promise<AiConversationSummary[]> {
  assertUserId(userId);
  const convs = (await getUserData<StoredAiConversation[]>(userId, 'aiConversations')) ?? [];
  return convs
    .filter((c) => c.userId === userId)
    .map(({ id, title, updatedAt }) => ({ id, title, updatedAt }));
}

export async function getAiConversation(
  userId: string,
  convId: number
): Promise<{ conversation: AiConversationSummary; messages: AiChatMessage[] } | null> {
  assertUserId(userId);
  const convs = (await getUserData<StoredAiConversation[]>(userId, 'aiConversations')) ?? [];
  const found = convs.find((c) => c.id === convId && c.userId === userId);
  if (!found) return null;
  return {
    conversation: { id: found.id, title: found.title, updatedAt: found.updatedAt },
    messages: found.messages,
  };
}

export async function appendAiMessages(
  userId: string,
  conversationId: number | null,
  title: string,
  userMessage: string,
  assistantMessage: string
): Promise<{ conversationId: number; messages: AiChatMessage[] }> {
  return withUserLock(userId, async () => {
    const convs = (await getUserData<StoredAiConversation[]>(userId, 'aiConversations')) ?? [];
    const now = new Date().toISOString();
    const uMsg: AiChatMessage = {
      id: await allocateId(userId),
      role: 'user',
      content: userMessage,
      createdAt: now,
    };
    const aMsg: AiChatMessage = {
      id: await allocateId(userId),
      role: 'assistant',
      content: assistantMessage,
      createdAt: now,
    };

    const existing = conversationId
      ? convs.find((c) => c.id === conversationId && c.userId === userId)
      : undefined;

    if (existing) {
      const updatedConv: StoredAiConversation = {
        ...existing,
        updatedAt: now,
        messages: [...existing.messages, uMsg, aMsg],
      };
      const others = convs.filter((c) => c.id !== existing.id);
      await setUserData(userId, 'aiConversations', [updatedConv, ...others]);
      return { conversationId: existing.id, messages: [uMsg, aMsg] };
    }

    const newConvId = await allocateId(userId);
    const created: StoredAiConversation = {
      id: newConvId,
      userId,
      title: title.slice(0, 60) || 'Konsultasi Keuangan',
      updatedAt: now,
      messages: [uMsg, aMsg],
    };
    await setUserData(userId, 'aiConversations', [created, ...convs]);
    return { conversationId: newConvId, messages: [uMsg, aMsg] };
  });
}

export async function deleteAiConversation(userId: string, convId: number): Promise<void> {
  return withUserLock(userId, async () => {
    const convs = (await getUserData<StoredAiConversation[]>(userId, 'aiConversations')) ?? [];
    await setUserData(
      userId,
      'aiConversations',
      convs.filter((c) => !(c.id === convId && c.userId === userId))
    );
  });
}

export async function saveReceiptDraft(
  userId: string,
  input: {
    fileName: string;
    mimeType: string;
    ocrText: string;
    parsedData: ParsedReceiptDraft;
    confidence: string;
  }
): Promise<{ id: number }> {
  return withUserLock(userId, async () => {
    const receipts = (await getUserData<StoredReceiptDraft[]>(userId, 'receipts')) ?? [];
    const id = await allocateId(userId);
    const nextReceipts: StoredReceiptDraft[] = [
      {
        id,
        userId,
        fileName: input.fileName,
        mimeType: input.mimeType,
        ocrText: input.ocrText,
        parsedData: input.parsedData,
        confidence: input.confidence,
        status: 'draft' as const,
        createdAt: new Date().toISOString(),
      },
      ...receipts,
    ].slice(0, 30);
    await setUserData(userId, 'receipts', nextReceipts);
    return { id };
  });
}

export async function approveReceiptDraft(
  userId: string,
  receiptId: number,
  txInput: {
    description: string;
    storeName: string;
    transactionDate: string;
    amount: number;
    categoryName: string;
    paymentMethod: string;
    receiptNumber: string;
    notes: string;
  }
): Promise<TransactionRecord> {
  return withUserLock(userId, async () => {
    const receipts = (await getUserData<StoredReceiptDraft[]>(userId, 'receipts')) ?? [];
    const txs = (await getUserData<TransactionRecord[]>(userId, 'transactions')) ?? [];
    const cats = (await getUserData<TransactionCategory[]>(userId, 'categories')) ?? [];

    await setUserData(
      userId,
      'receipts',
      receipts.map((r) => (r.id === receiptId && r.userId === userId ? { ...r, status: 'approved' } : r))
    );

    const cat = cats.find((c) => c.name === txInput.categoryName);
    const txId = await allocateId(userId);
    const created: TransactionRecord = {
      id: txId,
      businessId: 1,
      userId: 1,
      type: 'expense',
      categoryId: cat?.id ?? null,
      categoryName: txInput.categoryName || 'Bahan Baku',
      description: txInput.description || 'Belanja Nota',
      amount: Math.round(txInput.amount),
      transactionDate: txInput.transactionDate,
      paymentMethod: txInput.paymentMethod || 'Tunai',
      productId: null,
      counterparty: txInput.storeName || '',
      referenceNumber: txInput.receiptNumber || '',
      attachmentUrl: '',
      notes: txInput.notes || '',
      status: 'completed',
      saleId: null,
      createdAt: new Date().toISOString(),
    };
    await setUserData(
      userId,
      'transactions',
      [created, ...txs].sort((a, b) => b.transactionDate.localeCompare(a.transactionDate) || b.id - a.id)
    );
    return created;
  });
}
