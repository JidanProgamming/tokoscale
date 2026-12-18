import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { useAuth } from './AuthContext';
import { apiRequest } from '../services/api';
import { computeDemoSummary, createInitialDemoStore, type DemoStore } from '../services/demoData';
import { resolvePresetRange } from '../components/ui/DateRangeControl';
import { addDaysISO, calculateHPP, getTodayJakartaISO } from '../shared/finance';
import type {
  BusinessProfile,
  DashboardSummary,
  DateRangePreset,
  DebtRecord,
  HppCalculationRecord,
  NotificationRecord,
  ProductRecord,
  RecurringExpenseRecord,
  SaleRecord,
  TransactionCategory,
  TransactionRecord,
  UserProfile,
} from '../shared/types';

interface AppDataContextValue {
  loading: boolean;
  error: string | null;
  isDemoMode: boolean;
  user: UserProfile | null;
  business: BusinessProfile | null;
  categories: TransactionCategory[];
  dashboard: DashboardSummary | null;
  transactions: TransactionRecord[];
  products: ProductRecord[];
  sales: SaleRecord[];
  recurringExpenses: RecurringExpenseRecord[];
  hppCalculations: HppCalculationRecord[];
  receivables: DebtRecord[];
  payables: DebtRecord[];
  notifications: NotificationRecord[];
  datePreset: DateRangePreset;
  startDate: string;
  endDate: string;
  setDateRange: (preset: DateRangePreset, start: string, end: string) => void;
  refreshAll: () => Promise<void>;
  updateBusiness: (
    patch: Partial<BusinessProfile> & { aiApiKey?: string; clearAiApiKey?: boolean }
  ) => Promise<BusinessProfile>;
  updateUser: (patch: Partial<UserProfile>) => Promise<void>;
  addTransaction: (input: {
    type: 'income' | 'expense' | 'transfer';
    categoryName: string;
    description: string;
    amount: number;
    transactionDate: string;
    paymentMethod: string;
    productId?: number | null;
    counterparty?: string;
    notes?: string;
  }) => Promise<void>;
  editTransaction: (id: number, patch: Partial<TransactionRecord>) => Promise<void>;
  removeTransaction: (id: number) => Promise<void>;
  addCategory: (name: string, type: 'income' | 'expense', color?: string) => Promise<void>;
  removeCategory: (id: number) => Promise<void>;
  addProduct: (input: Partial<ProductRecord> & { name: string }) => Promise<void>;
  editProduct: (id: number, patch: Partial<ProductRecord>) => Promise<void>;
  removeProduct: (id: number) => Promise<void>;
  addSale: (input: {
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
  }) => Promise<void>;
  changeSaleStatus: (id: number, status: 'paid' | 'unpaid' | 'partial' | 'cancelled') => Promise<void>;
  removeSale: (id: number) => Promise<void>;
  addRecurring: (input: {
    expenseName: string;
    categoryName: string;
    vendor?: string;
    amount: number;
    frequency: 'daily' | 'weekly' | 'monthly';
    paymentMethod: string;
    nextRunDate: string;
    notes?: string;
  }) => Promise<void>;
  runRecurringNow: () => Promise<{ generatedCount: number }>;
  removeRecurring: (id: number) => Promise<void>;
  saveHpp: (input: {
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
  }) => Promise<HppCalculationRecord>;
  removeHpp: (id: number) => Promise<void>;
  addDebt: (
    kind: 'receivable' | 'payable',
    input: {
      partyName: string;
      contact?: string;
      amount: number;
      transactionDate: string;
      dueDate: string;
      notes?: string;
    }
  ) => Promise<void>;
  payDebt: (
    kind: 'receivable' | 'payable',
    id: number,
    input: { amount: number; paymentDate: string; paymentMethod: string; notes?: string }
  ) => Promise<void>;
  removeDebt: (kind: 'receivable' | 'payable', id: number) => Promise<void>;
  markAllNotificationsRead: () => Promise<void>;
  clearAllNotifications: () => Promise<void>;
}

const AppDataContext = createContext<AppDataContextValue | null>(null);

export function AppDataProvider({ children }: { children: React.ReactNode }) {
  const { authUser, isDemoMode } = useAuth();
  const initialRange = resolvePresetRange('30d');
  const [datePreset, setDatePreset] = useState<DateRangePreset>('30d');
  const [startDate, setStartDate] = useState<string>(initialRange.startDate);
  const [endDate, setEndDate] = useState<string>(initialRange.endDate);

  const [demoStore, setDemoStore] = useState<DemoStore>(() => createInitialDemoStore());
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [user, setUser] = useState<UserProfile | null>(null);
  const [business, setBusiness] = useState<BusinessProfile | null>(null);
  const [categories, setCategories] = useState<TransactionCategory[]>([]);
  const [dashboard, setDashboard] = useState<DashboardSummary | null>(null);
  const [transactions, setTransactions] = useState<TransactionRecord[]>([]);
  const [products, setProducts] = useState<ProductRecord[]>([]);
  const [sales, setSales] = useState<SaleRecord[]>([]);
  const [recurringExpenses, setRecurringExpenses] = useState<RecurringExpenseRecord[]>([]);
  const [hppCalculations, setHppCalculations] = useState<HppCalculationRecord[]>([]);
  const [receivables, setReceivables] = useState<DebtRecord[]>([]);
  const [payables, setPayables] = useState<DebtRecord[]>([]);
  const [notifications, setNotifications] = useState<NotificationRecord[]>([]);

  const syncFromDemo = useCallback(
    (store: DemoStore, sDate: string, eDate: string) => {
      const summary = computeDemoSummary(store, sDate, eDate);
      setUser(store.user);
      setBusiness(store.business);
      setCategories(store.categories);
      setDashboard(summary);
      setTransactions(store.transactions);
      setProducts(summary.productPerformance);
      setSales(store.sales);
      setRecurringExpenses(store.recurringExpenses);
      setHppCalculations(store.hppCalculations);
      setReceivables(store.receivables);
      setPayables(store.payables);
      setNotifications(store.notifications);
    },
    []
  );

  const refreshAll = useCallback(async () => {
    if (isDemoMode) {
      syncFromDemo(demoStore, startDate, endDate);
      return;
    }
    if (!authUser) {
      setUser(null);
      setBusiness(null);
      setDashboard(null);
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const qs = `startDate=${encodeURIComponent(startDate)}&endDate=${encodeURIComponent(endDate)}`;
      const [meRes, dashRes, txRes, prodRes, salesRes, recExpRes, hppRes, recRes, payRes] =
        await Promise.all([
          apiRequest<{
            user: UserProfile;
            business: BusinessProfile;
            categories: TransactionCategory[];
            notifications: NotificationRecord[];
          }>('/api/me'),
          apiRequest<DashboardSummary>(`/api/dashboard/summary?${qs}`),
          apiRequest<TransactionRecord[]>('/api/transactions'),
          apiRequest<ProductRecord[]>(`/api/products?${qs}`),
          apiRequest<SaleRecord[]>('/api/sales'),
          apiRequest<RecurringExpenseRecord[]>('/api/recurring-expenses'),
          apiRequest<HppCalculationRecord[]>('/api/hpp'),
          apiRequest<DebtRecord[]>('/api/receivables'),
          apiRequest<DebtRecord[]>('/api/payables'),
        ]);

      setUser(meRes.user);
      setBusiness(meRes.business);
      setCategories(meRes.categories);
      setNotifications(meRes.notifications);
      setDashboard(dashRes);
      setTransactions(txRes);
      setProducts(prodRes);
      setSales(salesRes);
      setRecurringExpenses(recExpRes);
      setHppCalculations(hppRes);
      setReceivables(recRes);
      setPayables(payRes);
    } catch (err: any) {
      console.error('Failed to refresh data:', err);
      setError(err.message || 'Gagal memuat data bisnis.');
    } finally {
      setLoading(false);
    }
  }, [isDemoMode, authUser, startDate, endDate, demoStore, syncFromDemo]);

  useEffect(() => {
    if (isDemoMode) {
      syncFromDemo(demoStore, startDate, endDate);
    } else if (authUser) {
      refreshAll();
    }
  }, [isDemoMode, authUser, startDate, endDate]);

  const setDateRange = (preset: DateRangePreset, s: string, e: string) => {
    setDatePreset(preset);
    setStartDate(s);
    setEndDate(e);
  };

  const updateDemo = (mutator: (prev: DemoStore) => DemoStore) => {
    setDemoStore((prev) => {
      const next = mutator(prev);
      syncFromDemo(next, startDate, endDate);
      return next;
    });
  };

  const updateBusiness = async (
    patch: Partial<BusinessProfile> & { aiApiKey?: string; clearAiApiKey?: boolean }
  ) => {
    if (isDemoMode) {
      let updated!: BusinessProfile;
      updateDemo((prev) => {
        const { aiApiKey, clearAiApiKey, ...restPatch } = patch;
        updated = {
          ...prev.business,
          ...restPatch,
          ...(clearAiApiKey
            ? { hasCustomAiApiKey: false, aiApiKeyMasked: '' }
            : aiApiKey?.trim()
            ? { hasCustomAiApiKey: true, aiApiKeyMasked: 'demo-••••••key' }
            : {}),
        };
        return { ...prev, business: updated };
      });
      return updated;
    }
    const updated = await apiRequest<BusinessProfile>('/api/business', {
      method: 'PUT',
      body: JSON.stringify(patch),
    });
    setBusiness(updated);
    await refreshAll();
    return updated;
  };

  const updateUser = async (patch: Partial<UserProfile>) => {
    if (isDemoMode) {
      updateDemo((prev) => ({ ...prev, user: { ...prev.user, ...patch } }));
      return;
    }
    const updated = await apiRequest<UserProfile>('/api/user', {
      method: 'PUT',
      body: JSON.stringify(patch),
    });
    setUser(updated);
  };

  const addTransaction = async (input: {
    type: 'income' | 'expense' | 'transfer';
    categoryName: string;
    description: string;
    amount: number;
    transactionDate: string;
    paymentMethod: string;
    productId?: number | null;
    counterparty?: string;
    notes?: string;
  }) => {
    if (isDemoMode) {
      updateDemo((prev) => {
        const newTx: TransactionRecord = {
          id: Date.now(),
          businessId: 0,
          userId: 0,
          type: input.type,
          categoryId: null,
          categoryName: input.categoryName,
          description: input.description,
          amount: Math.round(input.amount),
          transactionDate: input.transactionDate,
          paymentMethod: input.paymentMethod,
          productId: input.productId ?? null,
          counterparty: input.counterparty ?? '',
          referenceNumber: '',
          attachmentUrl: '',
          notes: input.notes ?? '',
          status: 'completed',
          saleId: null,
        };
        return { ...prev, transactions: [newTx, ...prev.transactions] };
      });
      return;
    }
    await apiRequest('/api/transactions', { method: 'POST', body: JSON.stringify(input) });
    await refreshAll();
  };

  const editTransaction = async (id: number, patch: Partial<TransactionRecord>) => {
    if (isDemoMode) {
      updateDemo((prev) => ({
        ...prev,
        transactions: prev.transactions.map((t) => (t.id === id ? { ...t, ...patch } : t)),
      }));
      return;
    }
    await apiRequest(`/api/transactions/${id}`, { method: 'PUT', body: JSON.stringify(patch) });
    await refreshAll();
  };

  const removeTransaction = async (id: number) => {
    if (isDemoMode) {
      updateDemo((prev) => ({
        ...prev,
        transactions: prev.transactions.filter((t) => t.id !== id),
      }));
      return;
    }
    await apiRequest(`/api/transactions/${id}`, { method: 'DELETE' });
    await refreshAll();
  };

  const addCategory = async (name: string, type: 'income' | 'expense', color?: string) => {
    if (isDemoMode) {
      updateDemo((prev) => ({
        ...prev,
        categories: [
          ...prev.categories,
          { id: Date.now(), businessId: 0, name, type, color: color || '#166534', icon: 'tag', isDefault: false },
        ],
      }));
      return;
    }
    await apiRequest('/api/categories', { method: 'POST', body: JSON.stringify({ name, type, color }) });
    await refreshAll();
  };

  const removeCategory = async (id: number) => {
    if (isDemoMode) {
      updateDemo((prev) => ({
        ...prev,
        categories: prev.categories.filter((c) => c.id !== id),
      }));
      return;
    }
    await apiRequest(`/api/categories/${id}`, { method: 'DELETE' });
    await refreshAll();
  };

  const addProduct = async (input: Partial<ProductRecord> & { name: string }) => {
    if (isDemoMode) {
      updateDemo((prev) => ({
        ...prev,
        products: [
          {
            id: Date.now(),
            businessId: 0,
            name: input.name,
            sku: input.sku ?? '',
            category: input.category ?? 'Umum',
            productType: input.productType ?? 'physical',
            description: input.description ?? '',
            imageUrl: '',
            sellingPrice: Math.round(input.sellingPrice ?? 0),
            currentCost: Math.round(input.currentCost ?? 0),
            unit: input.unit ?? 'pcs',
            stock: input.stock ?? 0,
            isActive: true,
          },
          ...prev.products,
        ],
      }));
      return;
    }
    await apiRequest('/api/products', { method: 'POST', body: JSON.stringify(input) });
    await refreshAll();
  };

  const editProduct = async (id: number, patch: Partial<ProductRecord>) => {
    if (isDemoMode) {
      updateDemo((prev) => ({
        ...prev,
        products: prev.products.map((p) => (p.id === id ? { ...p, ...patch } : p)),
      }));
      return;
    }
    await apiRequest(`/api/products/${id}`, { method: 'PUT', body: JSON.stringify(patch) });
    await refreshAll();
  };

  const removeProduct = async (id: number) => {
    if (isDemoMode) {
      updateDemo((prev) => ({
        ...prev,
        products: prev.products.filter((p) => p.id !== id),
      }));
      return;
    }
    await apiRequest(`/api/products/${id}`, { method: 'DELETE' });
    await refreshAll();
  };

  const addSale = async (input: {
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
  }) => {
    if (isDemoMode) {
      updateDemo((prev) => {
        const saleId = Date.now();
        let subtotal = 0;
        let costTotal = 0;
        const prepared = input.items.map((it) => {
          const prod = prev.products.find((p) => p.id === it.productId);
          const unitCost = prod ? prod.currentCost : it.unitCost ?? 0;
          const lineTotal = Math.max(0, it.quantity * it.unitPrice - (it.discount ?? 0));
          const profit = lineTotal - it.quantity * unitCost;
          subtotal += lineTotal;
          costTotal += it.quantity * unitCost;
          return {
            productId: it.productId,
            productNameSnapshot: prod ? prod.name : it.productName,
            quantity: it.quantity,
            unitPrice: it.unitPrice,
            unitCostSnapshot: unitCost,
            discount: it.discount ?? 0,
            total: lineTotal,
            profit,
          };
        });
        const total = Math.max(0, subtotal - (input.discount ?? 0));
        const saleNumber = `INV-DEMO-${Math.floor(100 + Math.random() * 899)}`;
        const newSale: SaleRecord = {
          id: saleId,
          businessId: 0,
          saleNumber,
          customerName: input.customerName ?? '',
          saleDate: input.saleDate,
          subtotal,
          discount: input.discount ?? 0,
          total,
          costTotal,
          profitTotal: total - costTotal,
          paymentStatus: input.paymentStatus,
          paymentMethod: input.paymentMethod,
          notes: input.notes ?? '',
          items: prepared,
        };
        const nextTx =
          input.paymentStatus === 'paid' && total > 0
            ? [
                {
                  id: saleId + 1,
                  businessId: 0,
                  userId: 0,
                  type: 'income' as const,
                  categoryId: 1,
                  categoryName: 'Penjualan Produk',
                  description: `Penjualan ${saleNumber}`,
                  amount: total,
                  transactionDate: input.saleDate,
                  paymentMethod: input.paymentMethod,
                  productId: null,
                  counterparty: input.customerName ?? '',
                  referenceNumber: saleNumber,
                  attachmentUrl: '',
                  notes: '',
                  status: 'completed',
                  saleId,
                },
                ...prev.transactions,
              ]
            : prev.transactions;
        return { ...prev, sales: [newSale, ...prev.sales], transactions: nextTx };
      });
      return;
    }
    await apiRequest('/api/sales', { method: 'POST', body: JSON.stringify(input) });
    await refreshAll();
  };

  const changeSaleStatus = async (id: number, status: 'paid' | 'unpaid' | 'partial' | 'cancelled') => {
    if (isDemoMode) {
      updateDemo((prev) => ({
        ...prev,
        sales: prev.sales.map((s) => (s.id === id ? { ...s, paymentStatus: status } : s)),
      }));
      return;
    }
    await apiRequest(`/api/sales/${id}`, { method: 'PUT', body: JSON.stringify({ paymentStatus: status }) });
    await refreshAll();
  };

  const removeSale = async (id: number) => {
    if (isDemoMode) {
      updateDemo((prev) => ({
        ...prev,
        sales: prev.sales.filter((s) => s.id !== id),
        transactions: prev.transactions.filter((t) => t.saleId !== id),
      }));
      return;
    }
    await apiRequest(`/api/sales/${id}`, { method: 'DELETE' });
    await refreshAll();
  };

  const addRecurring = async (input: {
    expenseName: string;
    categoryName: string;
    vendor?: string;
    amount: number;
    frequency: 'daily' | 'weekly' | 'monthly';
    paymentMethod: string;
    nextRunDate: string;
    notes?: string;
  }) => {
    if (isDemoMode) {
      updateDemo((prev) => ({
        ...prev,
        recurringExpenses: [
          {
            id: Date.now(),
            businessId: 0,
            expenseName: input.expenseName,
            categoryId: null,
            categoryName: input.categoryName,
            vendor: input.vendor ?? '',
            amount: Math.round(input.amount),
            frequency: input.frequency,
            paymentMethod: input.paymentMethod,
            nextRunDate: input.nextRunDate,
            lastGeneratedDate: null,
            isActive: true,
            notes: input.notes ?? '',
          },
          ...prev.recurringExpenses,
        ],
      }));
      return;
    }
    await apiRequest('/api/recurring-expenses', { method: 'POST', body: JSON.stringify(input) });
    await refreshAll();
  };

  const runRecurringNow = async () => {
    if (isDemoMode) {
      const today = getTodayJakartaISO();
      let count = 0;
      updateDemo((prev) => {
        const added: TransactionRecord[] = [];
        const updatedRec = prev.recurringExpenses.map((r) => {
          if (r.isActive && r.nextRunDate <= today && r.lastGeneratedDate !== r.nextRunDate) {
            count++;
            added.push({
              id: Date.now() + count,
              businessId: 0,
              userId: 0,
              type: 'expense',
              categoryId: null,
              categoryName: r.categoryName,
              description: `${r.expenseName} (Pengeluaran Berulang)`,
              amount: r.amount,
              transactionDate: r.nextRunDate,
              paymentMethod: r.paymentMethod,
              productId: null,
              counterparty: r.vendor,
              referenceNumber: '',
              attachmentUrl: '',
              notes: '',
              status: 'completed',
              saleId: null,
            });
            const nextDate = addDaysISO(r.nextRunDate, r.frequency === 'daily' ? 1 : r.frequency === 'weekly' ? 7 : 30);
            return { ...r, lastGeneratedDate: r.nextRunDate, nextRunDate: nextDate };
          }
          return r;
        });
        return { ...prev, recurringExpenses: updatedRec, transactions: [...added, ...prev.transactions] };
      });
      return { generatedCount: count };
    }
    const res = await apiRequest<{ generatedCount: number }>('/api/recurring-expenses/run', { method: 'POST' });
    await refreshAll();
    return res;
  };

  const removeRecurring = async (id: number) => {
    if (isDemoMode) {
      updateDemo((prev) => ({
        ...prev,
        recurringExpenses: prev.recurringExpenses.filter((r) => r.id !== id),
      }));
      return;
    }
    await apiRequest(`/api/recurring-expenses/${id}`, { method: 'DELETE' });
    await refreshAll();
  };

  const saveHpp = async (input: {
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
  }) => {
    if (isDemoMode) {
      const calc = calculateHPP({
        productionQuantity: input.productionQuantity,
        items: input.items,
        packagingCost: input.packagingCost,
        laborCost: input.laborCost,
        operationalCost: input.operationalCost,
        otherCost: input.otherCost,
      });
      const rec: HppCalculationRecord = {
        id: input.id ?? Date.now(),
        businessId: 0,
        productId: input.productId ?? null,
        calculationName: input.calculationName,
        ...calc,
        items: input.items.map((it) => ({
          itemName: it.itemName,
          quantity: it.quantity,
          unit: it.unit,
          unitPrice: it.unitPrice,
          totalCost: Math.round(it.quantity * it.unitPrice),
          costType: it.costType || 'material',
        })),
        updatedAt: getTodayJakartaISO(),
      };
      updateDemo((prev) => {
        const exists = prev.hppCalculations.some((c) => c.id === rec.id);
        const nextCalcs = exists
          ? prev.hppCalculations.map((c) => (c.id === rec.id ? rec : c))
          : [rec, ...prev.hppCalculations];
        const nextProducts =
          input.syncProductCost && input.productId
            ? prev.products.map((p) => (p.id === input.productId ? { ...p, currentCost: rec.costPerUnit } : p))
            : prev.products;
        return { ...prev, hppCalculations: nextCalcs, products: nextProducts };
      });
      return rec;
    }
    const saved = await apiRequest<HppCalculationRecord>('/api/hpp/save', {
      method: 'POST',
      body: JSON.stringify(input),
    });
    await refreshAll();
    return saved;
  };

  const removeHpp = async (id: number) => {
    if (isDemoMode) {
      updateDemo((prev) => ({
        ...prev,
        hppCalculations: prev.hppCalculations.filter((c) => c.id !== id),
      }));
      return;
    }
    await apiRequest(`/api/hpp/${id}`, { method: 'DELETE' });
    await refreshAll();
  };

  const addDebt = async (
    kind: 'receivable' | 'payable',
    input: {
      partyName: string;
      contact?: string;
      amount: number;
      transactionDate: string;
      dueDate: string;
      notes?: string;
    }
  ) => {
    if (isDemoMode) {
      const rec: DebtRecord = {
        id: Date.now(),
        businessId: 0,
        partyName: input.partyName,
        contact: input.contact,
        amount: Math.round(input.amount),
        paidAmount: 0,
        outstandingAmount: Math.round(input.amount),
        transactionDate: input.transactionDate,
        dueDate: input.dueDate,
        status: input.dueDate < getTodayJakartaISO() ? 'overdue' : 'unpaid',
        notes: input.notes ?? '',
        payments: [],
      };
      updateDemo((prev) => ({
        ...prev,
        receivables: kind === 'receivable' ? [rec, ...prev.receivables] : prev.receivables,
        payables: kind === 'payable' ? [rec, ...prev.payables] : prev.payables,
      }));
      return;
    }
    const endpoint = kind === 'receivable' ? '/api/receivables' : '/api/payables';
    await apiRequest(endpoint, { method: 'POST', body: JSON.stringify(input) });
    await refreshAll();
  };

  const payDebt = async (
    kind: 'receivable' | 'payable',
    id: number,
    input: { amount: number; paymentDate: string; paymentMethod: string; notes?: string }
  ) => {
    if (isDemoMode) {
      updateDemo((prev) => {
        const list = kind === 'receivable' ? prev.receivables : prev.payables;
        let appliedAmt = 0;
        let partyName = '';
        const updatedList = list.map((d) => {
          if (d.id !== id) return d;
          partyName = d.partyName;
          appliedAmt = Math.min(Math.round(input.amount), d.outstandingAmount);
          const paidAmount = d.paidAmount + appliedAmt;
          const outstandingAmount = Math.max(0, d.amount - paidAmount);
          return {
            ...d,
            paidAmount,
            outstandingAmount,
            status: (outstandingAmount === 0 ? 'paid' : 'partial') as DebtRecord['status'],
            payments: [
              ...(d.payments ?? []),
              {
                id: Date.now(),
                amount: appliedAmt,
                paymentDate: input.paymentDate,
                paymentMethod: input.paymentMethod,
                notes: input.notes ?? '',
              },
            ],
          };
        });
        const cashTx: TransactionRecord | null =
          appliedAmt > 0
            ? {
                id: Date.now() + 2,
                businessId: 0,
                userId: 0,
                type: kind === 'receivable' ? 'income' : 'expense',
                categoryId: null,
                categoryName: kind === 'receivable' ? 'Pendapatan Lainnya' : 'Operasional',
                description: `${kind === 'receivable' ? 'Pembayaran Piutang' : 'Pembayaran Hutang'}: ${partyName}`,
                amount: appliedAmt,
                transactionDate: input.paymentDate,
                paymentMethod: input.paymentMethod,
                productId: null,
                counterparty: partyName,
                referenceNumber: '',
                attachmentUrl: '',
                notes: input.notes ?? '',
                status: 'completed',
                saleId: null,
              }
            : null;
        return {
          ...prev,
          receivables: kind === 'receivable' ? updatedList : prev.receivables,
          payables: kind === 'payable' ? updatedList : prev.payables,
          transactions: cashTx ? [cashTx, ...prev.transactions] : prev.transactions,
        };
      });
      return;
    }
    const endpoint =
      kind === 'receivable' ? `/api/receivables/${id}/payments` : `/api/payables/${id}/payments`;
    await apiRequest(endpoint, { method: 'POST', body: JSON.stringify(input) });
    await refreshAll();
  };

  const removeDebt = async (kind: 'receivable' | 'payable', id: number) => {
    if (isDemoMode) {
      updateDemo((prev) => ({
        ...prev,
        receivables: kind === 'receivable' ? prev.receivables.filter((d) => d.id !== id) : prev.receivables,
        payables: kind === 'payable' ? prev.payables.filter((d) => d.id !== id) : prev.payables,
      }));
      return;
    }
    const endpoint = kind === 'receivable' ? `/api/receivables/${id}` : `/api/payables/${id}`;
    await apiRequest(endpoint, { method: 'DELETE' });
    await refreshAll();
  };

  const markAllNotificationsRead = async () => {
    if (isDemoMode) {
      updateDemo((prev) => ({
        ...prev,
        notifications: prev.notifications.map((n) => ({ ...n, isRead: true })),
      }));
      return;
    }
    await apiRequest('/api/notifications/read-all', { method: 'POST' });
    setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
  };

  const clearAllNotifications = async () => {
    if (isDemoMode) {
      updateDemo((prev) => ({ ...prev, notifications: [] }));
      return;
    }
    await apiRequest('/api/notifications', { method: 'DELETE' });
    setNotifications([]);
  };

  return (
    <AppDataContext.Provider
      value={{
        loading,
        error,
        isDemoMode,
        user,
        business,
        categories,
        dashboard,
        transactions,
        products,
        sales,
        recurringExpenses,
        hppCalculations,
        receivables,
        payables,
        notifications,
        datePreset,
        startDate,
        endDate,
        setDateRange,
        refreshAll,
        updateBusiness,
        updateUser,
        addTransaction,
        editTransaction,
        removeTransaction,
        addCategory,
        removeCategory,
        addProduct,
        editProduct,
        removeProduct,
        addSale,
        changeSaleStatus,
        removeSale,
        addRecurring,
        runRecurringNow,
        removeRecurring,
        saveHpp,
        removeHpp,
        addDebt,
        payDebt,
        removeDebt,
        markAllNotificationsRead,
        clearAllNotifications,
      }}
    >
      {children}
    </AppDataContext.Provider>
  );
}

export function useAppData() {
  const ctx = useContext(AppDataContext);
  if (!ctx) throw new Error('useAppData must be used inside AppDataProvider');
  return ctx;
}
