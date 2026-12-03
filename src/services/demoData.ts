import { addDaysISO, getTodayJakartaISO } from '../shared/finance';
import type {
  BusinessProfile,
  DashboardSummary,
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

export interface DemoStore {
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
}

export function createEmptyWorkspaceStore(workspaceId = 'default'): DemoStore {
  const today = getTodayJakartaISO();

  const user: UserProfile = {
    id: 0,
    uid: `ws-${workspaceId}`,
    email: '',
    fullName: 'Pemilik Bisnis',
    photoUrl: '',
    preferredLanguage: 'id',
  };

  const business: BusinessProfile = {
    id: 0,
    userId: 0,
    businessName: '',
    businessType: 'UMKM',
    businessCategory: 'Makanan & Minuman',
    description: '',
    logoUrl: '',
    phone: '',
    email: '',
    address: '',
    initialBalance: 0,
    monthlyRevenueTarget: 0,
    monthlyProfitTarget: 0,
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

  const categories: TransactionCategory[] = [
    { id: 1, businessId: 0, name: 'Penjualan Produk', type: 'income', color: '#166534', icon: 'shopping-bag', isDefault: true },
    { id: 2, businessId: 0, name: 'Penjualan Jasa', type: 'income', color: '#15803D', icon: 'briefcase', isDefault: true },
    { id: 3, businessId: 0, name: 'Pendapatan Lainnya', type: 'income', color: '#0F766E', icon: 'wallet', isDefault: true },
    { id: 4, businessId: 0, name: 'Bahan Baku', type: 'expense', color: '#DC2626', icon: 'package', isDefault: true },
    { id: 5, businessId: 0, name: 'Packaging', type: 'expense', color: '#D97706', icon: 'box', isDefault: true },
    { id: 6, businessId: 0, name: 'Operasional', type: 'expense', color: '#EA580C', icon: 'settings', isDefault: true },
    { id: 7, businessId: 0, name: 'Marketing', type: 'expense', color: '#2563EB', icon: 'megaphone', isDefault: true },
    { id: 8, businessId: 0, name: 'Sewa', type: 'expense', color: '#4F46E5', icon: 'home', isDefault: true },
    { id: 9, businessId: 0, name: 'Listrik', type: 'expense', color: '#CA8A04', icon: 'zap', isDefault: true },
    { id: 10, businessId: 0, name: 'Internet', type: 'expense', color: '#0891B2', icon: 'wifi', isDefault: true },
    { id: 11, businessId: 0, name: 'Transportasi', type: 'expense', color: '#7C3AED', icon: 'truck', isDefault: true },
    { id: 12, businessId: 0, name: 'Gaji', type: 'expense', color: '#0284C7', icon: 'users', isDefault: true },
    { id: 13, businessId: 0, name: 'Lainnya', type: 'expense', color: '#64748B', icon: 'tag', isDefault: true },
  ];

  return {
    user,
    business,
    categories,
    products: [],
    transactions: [],
    sales: [],
    recurringExpenses: [],
    hppCalculations: [],
    receivables: [],
    payables: [],
    notifications: [],
  };
}

export function createInitialDemoStore(): DemoStore {
  const today = getTodayJakartaISO();
  const d = (offset: number) => addDaysISO(today, offset);

  const user: UserProfile = {
    id: 0,
    uid: 'demo-user',
    email: 'owner@kopinusantara.id',
    fullName: 'Raka Pratama (Demo)',
    photoUrl: '',
    preferredLanguage: 'id',
  };

  const business: BusinessProfile = {
    id: 0,
    userId: 0,
    businessName: 'Kedai Kopi Nusantara (Data Contoh)',
    businessType: 'Kedai Kopi & Bakery',
    businessCategory: 'Makanan & Minuman',
    description: 'Usaha kopi susu kekinian, minuman non-kopi, dan pastry rumahan.',
    logoUrl: '',
    phone: '0812-3456-7890',
    email: 'halo@kopinusantara.id',
    address: 'Jl. Kemang Selatan No. 18, Jakarta Selatan',
    initialBalance: 12000000,
    monthlyRevenueTarget: 25000000,
    monthlyProfitTarget: 8500000,
    startDate: d(-90),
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
    onboardingCompleted: true,
  };

  const categories: TransactionCategory[] = [
    { id: 1, businessId: 0, name: 'Penjualan Produk', type: 'income', color: '#166534', icon: 'shopping-bag', isDefault: true },
    { id: 2, businessId: 0, name: 'Penjualan Jasa', type: 'income', color: '#15803D', icon: 'briefcase', isDefault: true },
    { id: 3, businessId: 0, name: 'Pendapatan Lainnya', type: 'income', color: '#0F766E', icon: 'wallet', isDefault: true },
    { id: 4, businessId: 0, name: 'Bahan Baku', type: 'expense', color: '#DC2626', icon: 'package', isDefault: true },
    { id: 5, businessId: 0, name: 'Packaging', type: 'expense', color: '#D97706', icon: 'box', isDefault: true },
    { id: 6, businessId: 0, name: 'Operasional', type: 'expense', color: '#EA580C', icon: 'settings', isDefault: true },
    { id: 7, businessId: 0, name: 'Marketing', type: 'expense', color: '#2563EB', icon: 'megaphone', isDefault: true },
    { id: 8, businessId: 0, name: 'Sewa', type: 'expense', color: '#4F46E5', icon: 'home', isDefault: true },
    { id: 9, businessId: 0, name: 'Listrik', type: 'expense', color: '#CA8A04', icon: 'zap', isDefault: true },
    { id: 10, businessId: 0, name: 'Internet', type: 'expense', color: '#0891B2', icon: 'wifi', isDefault: true },
    { id: 11, businessId: 0, name: 'Transportasi', type: 'expense', color: '#7C3AED', icon: 'truck', isDefault: true },
    { id: 12, businessId: 0, name: 'Gaji', type: 'expense', color: '#0284C7', icon: 'users', isDefault: true },
    { id: 13, businessId: 0, name: 'Lainnya', type: 'expense', color: '#64748B', icon: 'tag', isDefault: true },
  ];

  const products: ProductRecord[] = [
    {
      id: 1,
      businessId: 0,
      name: 'Es Kopi Susu Gula Aren',
      sku: 'KPN-001',
      category: 'Minuman Kopi',
      productType: 'food_beverage',
      description: 'Espresso blend Arabika-Robusta dengan susu segar dan gula aren organik.',
      imageUrl: '',
      sellingPrice: 22000,
      currentCost: 7850,
      unit: 'cup',
      stock: 140,
      isActive: true,
    },
    {
      id: 2,
      businessId: 0,
      name: 'Matcha Latte Premium',
      sku: 'KPN-002',
      category: 'Non-Kopi',
      productType: 'food_beverage',
      description: 'Pure Uji Matcha dengan fresh milk.',
      imageUrl: '',
      sellingPrice: 26000,
      currentCost: 10200,
      unit: 'cup',
      stock: 85,
      isActive: true,
    },
    {
      id: 3,
      businessId: 0,
      name: 'Croissant Butter Almond',
      sku: 'PST-001',
      category: 'Pastry',
      productType: 'food_beverage',
      description: 'Croissant renyah dengan isian almond cream.',
      imageUrl: '',
      sellingPrice: 28000,
      currentCost: 11500,
      unit: 'pcs',
      stock: 42,
      isActive: true,
    },
    {
      id: 4,
      businessId: 0,
      name: 'Kopi Literan 1L (Signature)',
      sku: 'KPN-003',
      category: 'Botolan',
      productType: 'food_beverage',
      description: 'Kemasan botol 1 liter untuk acara kantor dan keluarga.',
      imageUrl: '',
      sellingPrice: 85000,
      currentCost: 31000,
      unit: 'botol',
      stock: 24,
      isActive: true,
    },
  ];

  const sales: SaleRecord[] = [
    {
      id: 1,
      businessId: 0,
      saleNumber: 'INV-DEMO-101',
      customerName: 'Pelanggan Walk-in',
      saleDate: d(-12),
      subtotal: 2940000,
      discount: 0,
      total: 2940000,
      costTotal: 1094500,
      profitTotal: 1845500,
      paymentStatus: 'paid',
      paymentMethod: 'QRIS',
      notes: 'Rekap penjualan harian akhir pekan',
      items: [
        { productId: 1, productNameSnapshot: 'Es Kopi Susu Gula Aren', quantity: 70, unitPrice: 22000, unitCostSnapshot: 7850, discount: 0, total: 1540000, profit: 990500 },
        { productId: 3, productNameSnapshot: 'Croissant Butter Almond', quantity: 50, unitPrice: 28000, unitCostSnapshot: 11500, discount: 0, total: 1400000, profit: 825000 },
      ],
    },
    {
      id: 2,
      businessId: 0,
      saleNumber: 'INV-DEMO-102',
      customerName: 'PT Kreatif Mandiri (Catering Kantor)',
      saleDate: d(-6),
      subtotal: 2550000,
      discount: 100000,
      total: 2450000,
      costTotal: 930000,
      profitTotal: 1520000,
      paymentStatus: 'paid',
      paymentMethod: 'Transfer Bank',
      notes: 'Pesanan rapat bulanan 30 botol kopi literan',
      items: [
        { productId: 4, productNameSnapshot: 'Kopi Literan 1L (Signature)', quantity: 30, unitPrice: 85000, unitCostSnapshot: 31000, discount: 100000, total: 2450000, profit: 1520000 },
      ],
    },
    {
      id: 3,
      businessId: 0,
      saleNumber: 'INV-DEMO-103',
      customerName: 'Order Online & Outlet',
      saleDate: d(-2),
      subtotal: 3420000,
      discount: 0,
      total: 3420000,
      costTotal: 1261000,
      profitTotal: 2159000,
      paymentStatus: 'paid',
      paymentMethod: 'QRIS',
      notes: 'Penjualan outlet & GoFood/GrabFood',
      items: [
        { productId: 1, productNameSnapshot: 'Es Kopi Susu Gula Aren', quantity: 90, unitPrice: 22000, unitCostSnapshot: 7850, discount: 0, total: 1980000, profit: 1273500 },
        { productId: 2, productNameSnapshot: 'Matcha Latte Premium', quantity: 40, unitPrice: 26000, unitCostSnapshot: 10200, discount: 0, total: 1040000, profit: 632000 },
        { productId: 3, productNameSnapshot: 'Croissant Butter Almond', quantity: 14, unitPrice: 28000, unitCostSnapshot: 11500, discount: 0, total: 400000, profit: 239000 },
      ],
    },
    {
      id: 4,
      businessId: 0,
      saleNumber: 'INV-DEMO-104',
      customerName: 'Komunitas Lari Kemang',
      saleDate: d(0),
      subtotal: 1320000,
      discount: 0,
      total: 1320000,
      costTotal: 471000,
      profitTotal: 849000,
      paymentStatus: 'unpaid',
      paymentMethod: 'Transfer Bank',
      notes: 'Invoice event pagi (pembayaran tempo 7 hari)',
      items: [
        { productId: 1, productNameSnapshot: 'Es Kopi Susu Gula Aren', quantity: 60, unitPrice: 22000, unitCostSnapshot: 7850, discount: 0, total: 1320000, profit: 849000 },
      ],
    },
  ];

  const transactions: TransactionRecord[] = [
    { id: 1, businessId: 0, userId: 0, type: 'income', categoryId: 1, categoryName: 'Penjualan Produk', description: 'Penjualan INV-DEMO-101 (Outlet)', amount: 2940000, transactionDate: d(-12), paymentMethod: 'QRIS', productId: null, counterparty: 'Pelanggan Walk-in', referenceNumber: 'INV-DEMO-101', attachmentUrl: '', notes: '', status: 'completed', saleId: 1 },
    { id: 2, businessId: 0, userId: 0, type: 'expense', categoryId: 4, categoryName: 'Bahan Baku', description: 'Belanja Biji Kopi Arabika & Susu UHT 6 Karton', amount: 1850000, transactionDate: d(-11), paymentMethod: 'Transfer Bank', productId: null, counterparty: 'Roastery Jaya', referenceNumber: 'PO-401', attachmentUrl: '', notes: '', status: 'completed', saleId: null },
    { id: 3, businessId: 0, userId: 0, type: 'expense', categoryId: 5, categoryName: 'Packaging', description: 'Cetak Cup 16oz Sablon & Tutup (1.000 pcs)', amount: 720000, transactionDate: d(-9), paymentMethod: 'Transfer Bank', productId: null, counterparty: 'KemasPack ID', referenceNumber: 'PO-402', attachmentUrl: '', notes: '', status: 'completed', saleId: null },
    { id: 4, businessId: 0, userId: 0, type: 'income', categoryId: 1, categoryName: 'Penjualan Produk', description: 'Penjualan INV-DEMO-102 (PT Kreatif Mandiri)', amount: 2450000, transactionDate: d(-6), paymentMethod: 'Transfer Bank', productId: null, counterparty: 'PT Kreatif Mandiri', referenceNumber: 'INV-DEMO-102', attachmentUrl: '', notes: '', status: 'completed', saleId: 2 },
    { id: 5, businessId: 0, userId: 0, type: 'expense', categoryId: 7, categoryName: 'Marketing', description: 'Iklan Instagram & Promo Diskon Bundle', amount: 450000, transactionDate: d(-5), paymentMethod: 'Kartu Debit', productId: null, counterparty: 'Meta Ads', referenceNumber: '', attachmentUrl: '', notes: '', status: 'completed', saleId: null },
    { id: 6, businessId: 0, userId: 0, type: 'expense', categoryId: 9, categoryName: 'Listrik', description: 'Token Listrik & Air Kedai', amount: 680000, transactionDate: d(-4), paymentMethod: 'E-Wallet', productId: null, counterparty: 'PLN', referenceNumber: '', attachmentUrl: '', notes: '', status: 'completed', saleId: null },
    { id: 7, businessId: 0, userId: 0, type: 'income', categoryId: 1, categoryName: 'Penjualan Produk', description: 'Penjualan INV-DEMO-103 (Outlet & Online)', amount: 3420000, transactionDate: d(-2), paymentMethod: 'QRIS', productId: null, counterparty: 'Order Online & Outlet', referenceNumber: 'INV-DEMO-103', attachmentUrl: '', notes: '', status: 'completed', saleId: 3 },
    { id: 8, businessId: 0, userId: 0, type: 'expense', categoryId: 4, categoryName: 'Bahan Baku', description: 'Restock Gula Aren Cair & Bubuk Matcha', amount: 940000, transactionDate: d(-1), paymentMethod: 'Tunai', productId: null, counterparty: 'Pasar Induk & Supplier Matcha', referenceNumber: '', attachmentUrl: '', notes: '', status: 'completed', saleId: null },
  ];

  const recurringExpenses: RecurringExpenseRecord[] = [
    { id: 1, businessId: 0, expenseName: 'Sewa Ruko Kedai Kemang', categoryId: 8, categoryName: 'Sewa', vendor: 'Bpk. Hendra (Pemilik Ruko)', amount: 3500000, frequency: 'monthly', paymentMethod: 'Transfer Bank', nextRunDate: d(10), lastGeneratedDate: d(-20), isActive: true, notes: 'Jatuh tempo setiap tanggal 1' },
    { id: 2, businessId: 0, expenseName: 'Internet WiFi Bisnis 100Mbps', categoryId: 10, categoryName: 'Internet', vendor: 'Biznet', amount: 425000, frequency: 'monthly', paymentMethod: 'Transfer Bank', nextRunDate: d(5), lastGeneratedDate: d(-25), isActive: true, notes: '' },
  ];

  const hppCalculations: HppCalculationRecord[] = [
    {
      id: 1,
      businessId: 0,
      productId: 1,
      calculationName: 'Es Kopi Susu Gula Aren (Batch 100 Cup)',
      productionQuantity: 100,
      materialsCost: 545000,
      packagingCost: 110000,
      laborCost: 80000,
      operationalCost: 50000,
      otherCost: 0,
      totalCost: 785000,
      costPerUnit: 7850,
      items: [
        { id: 1, itemName: 'Biji Kopi House Blend', quantity: 1.8, unit: 'kg', unitPrice: 145000, totalCost: 261000, costType: 'material' },
        { id: 2, itemName: 'Susu Fresh Milk', quantity: 12, unit: 'liter', unitPrice: 17500, totalCost: 210000, costType: 'material' },
        { id: 3, itemName: 'Gula Aren Organik', quantity: 2, unit: 'liter', unitPrice: 37000, totalCost: 74000, costType: 'material' },
      ],
      history: [
        { id: 1, previousCostPerUnit: 7500, newCostPerUnit: 7850, changeNote: 'Penyesuaian harga susu fresh milk per liter', createdAt: d(-5) },
      ],
      updatedAt: d(-5),
    },
  ];

  const receivables: DebtRecord[] = [
    {
      id: 1,
      businessId: 0,
      partyName: 'Komunitas Lari Kemang',
      contact: '0813-8899-1122',
      amount: 1320000,
      paidAmount: 0,
      outstandingAmount: 1320000,
      transactionDate: d(0),
      dueDate: d(7),
      status: 'unpaid',
      notes: 'Tagihan event lari minggu pagi (INV-DEMO-104)',
      payments: [],
    },
    {
      id: 2,
      businessId: 0,
      partyName: 'Studio Yoga Harmoni',
      contact: '0817-2233-4455',
      amount: 850000,
      paidAmount: 400000,
      outstandingAmount: 450000,
      transactionDate: d(-14),
      dueDate: d(-1),
      status: 'overdue',
      notes: 'Sisa pembayaran paket Kopi Literan 10 botol',
      payments: [
        { id: 1, amount: 400000, paymentDate: d(-7), paymentMethod: 'Transfer Bank', notes: 'DP pertama' },
      ],
    },
  ];

  const payables: DebtRecord[] = [
    {
      id: 1,
      businessId: 0,
      partyName: 'Supplier Dairy Segar Nusantara',
      amount: 1400000,
      paidAmount: 0,
      outstandingAmount: 1400000,
      transactionDate: d(-3),
      dueDate: d(4),
      status: 'unpaid',
      notes: 'Pengiriman susu UHT & creamer invoice #SN-882',
      payments: [],
    },
  ];

  const notifications: NotificationRecord[] = [
    {
      id: 1,
      title: 'Piutang Terlambat: Studio Yoga Harmoni',
      description: 'Sisa tagihan Rp450.000 melewati jatuh tempo.',
      type: 'danger',
      isRead: false,
      createdAt: new Date().toISOString(),
    },
    {
      id: 2,
      title: 'Hutang Akan Jatuh Tempo: Supplier Dairy',
      description: 'Tagihan Rp1.400.000 jatuh tempo dalam 4 hari.',
      type: 'warning',
      isRead: false,
      createdAt: new Date().toISOString(),
    },
  ];

  return {
    user,
    business,
    categories,
    products,
    transactions,
    sales,
    recurringExpenses,
    hppCalculations,
    receivables,
    payables,
    notifications,
  };
}

export function computeDemoSummary(store: DemoStore, startDate: string, endDate: string): DashboardSummary {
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

  for (const tx of store.transactions) {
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
    for (const tx of store.transactions) {
      if (!fn(tx.transactionDate)) continue;
      if (tx.type === 'income' && !tx.saleId) directIncome += tx.amount;
      else if (tx.type === 'expense') expense += tx.amount;
    }
    let salesRev = 0;
    let cogs = 0;
    for (const s of store.sales) {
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
  const pct = (c: number, p: number) => (p === 0 ? (c === 0 ? 0 : null) : Number((((c - p) / Math.abs(p)) * 100).toFixed(1)));

  const chartMap = new Map<string, { revenue: number; expense: number }>();
  const steps = Math.min(diffDays, 45);
  for (let i = 0; i < steps; i++) {
    const dt = addDaysISO(startDate, i);
    chartMap.set(dt, { revenue: 0, expense: 0 });
  }
  for (const tx of store.transactions) {
    if (!inPeriod(tx.transactionDate)) continue;
    const b = chartMap.get(tx.transactionDate);
    if (b) {
      if (tx.type === 'income' && !tx.saleId) b.revenue += tx.amount;
      else if (tx.type === 'expense') b.expense += tx.amount;
    }
  }
  for (const s of store.sales) {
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
  for (const tx of store.transactions) {
    if (inPeriod(tx.transactionDate) && tx.type === 'expense') {
      catTotals.set(tx.categoryName, (catTotals.get(tx.categoryName) ?? 0) + tx.amount);
    }
  }
  const colorMap = new Map(store.categories.map((c) => [c.name, c.color]));
  const expenseBreakdown = Array.from(catTotals.entries())
    .sort((a, b) => b[1] - a[1])
    .map(([category, amount]) => ({
      category,
      amount,
      percentage: curr.expense > 0 ? Number(((amount / curr.expense) * 100).toFixed(1)) : 0,
      color: colorMap.get(category) ?? '#64748B',
    }));

  const prodStats = new Map<number, { qty: number; revenue: number; cost: number; profit: number }>();
  for (const s of store.sales) {
    if (s.paymentStatus === 'cancelled' || !inPeriod(s.saleDate)) continue;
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

  const productPerformance = store.products.map((p) => {
    const st = prodStats.get(p.id) ?? { qty: 0, revenue: 0, cost: 0, profit: 0 };
    const unitMargin = p.sellingPrice > 0 ? Number((((p.sellingPrice - p.currentCost) / p.sellingPrice) * 100).toFixed(1)) : 0;
    return {
      ...p,
      totalQuantitySold: st.qty,
      totalRevenue: st.revenue,
      totalCost: st.cost,
      grossProfit: st.profit,
      profitMargin: st.revenue > 0 ? Number(((st.profit / st.revenue) * 100).toFixed(1)) : unitMargin,
    };
  });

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
      cashBalance: store.business.initialBalance + cashInAll - cashOutAll,
      cashChangePeriod: cashInP - cashOutP,
      totalCOGS: curr.cogs,
      grossProfit: curr.grossProfit,
      totalReceivables: store.receivables.reduce((s, r) => s + r.outstandingAmount, 0),
      totalPayables: store.payables.reduce((s, p) => s + p.outstandingAmount, 0),
      overdueReceivablesCount: store.receivables.filter((r) => r.status === 'overdue').length,
      overduePayablesCount: store.payables.filter((p) => p.status === 'overdue').length,
    },
    chartSeries,
    expenseBreakdown,
    recentTransactions: store.transactions.slice(0, 8),
    productPerformance,
    hasSufficientData: store.transactions.length >= 2,
  };
}
