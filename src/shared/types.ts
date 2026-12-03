import type { AiProviderId } from './aiProviders.ts';

export type NavTab =
  | 'dashboard'
  | 'transactions'
  | 'sales'
  | 'expenses'
  | 'products'
  | 'hpp'
  | 'pricing'
  | 'debts'
  | 'reports'
  | 'analytics'
  | 'ai-assistant'
  | 'receipt-scanner'
  | 'settings';

export type DateRangePreset = 'today' | 'yesterday' | '7d' | '30d' | 'this_month' | 'last_month' | 'this_year' | 'custom';

export interface UserProfile {
  id: number;
  uid: string;
  email: string;
  fullName: string;
  photoUrl: string;
  preferredLanguage: string;
}

export interface BusinessProfile {
  id: number;
  userId: number;
  businessName: string;
  businessType: string;
  businessCategory: string;
  description: string;
  logoUrl: string;
  phone: string;
  email: string;
  address: string;
  initialBalance: number;
  monthlyRevenueTarget: number;
  monthlyProfitTarget: number;
  startDate: string;
  currency: string;
  timezone: string;
  defaultReportPeriod: string;
  recordingMethod: string;
  aiStyle: string;
  aiProvider?: AiProviderId;
  aiBaseUrl?: string;
  aiModel?: string;
  hasCustomAiApiKey?: boolean;
  aiApiKeyMasked?: string;
  onboardingCompleted: boolean;
}

export interface TransactionCategory {
  id: number;
  businessId: number;
  name: string;
  type: 'income' | 'expense';
  color: string;
  icon: string;
  isDefault: boolean;
}

export interface TransactionRecord {
  id: number;
  businessId: number;
  userId: number;
  type: 'income' | 'expense' | 'transfer';
  categoryId: number | null;
  categoryName: string;
  description: string;
  amount: number;
  transactionDate: string;
  paymentMethod: string;
  productId: number | null;
  counterparty: string;
  referenceNumber: string;
  attachmentUrl: string;
  notes: string;
  status: string;
  saleId: number | null;
  createdAt?: string;
}

export interface ProductRecord {
  id: number;
  businessId: number;
  name: string;
  sku: string;
  category: string;
  productType: string;
  description: string;
  imageUrl: string;
  sellingPrice: number;
  currentCost: number;
  unit: string;
  stock: number;
  isActive: boolean;
  totalQuantitySold?: number;
  totalRevenue?: number;
  totalCost?: number;
  grossProfit?: number;
  profitMargin?: number;
}

export interface SaleItemRecord {
  id?: number;
  productId: number | null;
  productNameSnapshot: string;
  quantity: number;
  unitPrice: number;
  unitCostSnapshot: number;
  discount: number;
  total: number;
  profit: number;
}

export interface SaleRecord {
  id: number;
  businessId: number;
  saleNumber: string;
  customerName: string;
  saleDate: string;
  subtotal: number;
  discount: number;
  total: number;
  costTotal: number;
  profitTotal: number;
  paymentStatus: 'paid' | 'unpaid' | 'partial' | 'cancelled';
  paymentMethod: string;
  notes: string;
  items?: SaleItemRecord[];
}

export interface RecurringExpenseRecord {
  id: number;
  businessId: number;
  expenseName: string;
  categoryId: number | null;
  categoryName: string;
  vendor: string;
  amount: number;
  frequency: 'daily' | 'weekly' | 'monthly';
  paymentMethod: string;
  nextRunDate: string;
  lastGeneratedDate: string | null;
  isActive: boolean;
  notes: string;
}

export interface HppItemRecord {
  id?: number;
  itemName: string;
  quantity: number;
  unit: string;
  unitPrice: number;
  totalCost: number;
  costType: string;
}

export interface HppCalculationRecord {
  id: number;
  businessId: number;
  productId: number | null;
  calculationName: string;
  productionQuantity: number;
  materialsCost: number;
  packagingCost: number;
  laborCost: number;
  operationalCost: number;
  otherCost: number;
  totalCost: number;
  costPerUnit: number;
  items: HppItemRecord[];
  history?: Array<{
    id: number;
    previousCostPerUnit: number;
    newCostPerUnit: number;
    changeNote: string;
    createdAt: string;
  }>;
  updatedAt?: string;
}

export interface DebtRecord {
  id: number;
  businessId: number;
  partyName: string; // customerName or vendorName
  contact?: string;
  amount: number;
  paidAmount: number;
  outstandingAmount: number;
  transactionDate: string;
  dueDate: string;
  status: 'unpaid' | 'partial' | 'paid' | 'overdue';
  notes: string;
  payments?: Array<{
    id: number;
    amount: number;
    paymentDate: string;
    paymentMethod: string;
    notes: string;
  }>;
}

export interface NotificationRecord {
  id: number;
  title: string;
  description: string;
  type: 'info' | 'warning' | 'success' | 'danger';
  isRead: boolean;
  createdAt: string;
}

export interface DashboardSummary {
  period: { startDate: string; endDate: string; prevStartDate: string; prevEndDate: string };
  kpis: {
    totalRevenue: number;
    prevRevenue: number;
    revenueChangePct: number | null;
    totalExpense: number;
    prevExpense: number;
    expenseChangePct: number | null;
    estimatedProfit: number;
    prevProfit: number;
    profitChangePct: number | null;
    cashBalance: number;
    cashChangePeriod: number;
    totalCOGS: number;
    grossProfit: number;
    totalReceivables: number;
    totalPayables: number;
    overdueReceivablesCount: number;
    overduePayablesCount: number;
  };
  chartSeries: Array<{
    date: string;
    label: string;
    revenue: number;
    expense: number;
    profit: number;
  }>;
  expenseBreakdown: Array<{
    category: string;
    amount: number;
    percentage: number;
    color: string;
  }>;
  recentTransactions: TransactionRecord[];
  productPerformance: ProductRecord[];
  hasSufficientData: boolean;
}

export interface AiChatMessage {
  id: number;
  role: 'user' | 'assistant';
  content: string;
  createdAt: string;
}

export interface AiConversationSummary {
  id: number;
  title: string;
  updatedAt: string;
}

export interface ParsedReceiptDraft {
  receiptId?: number;
  storeName: string;
  date: string;
  receiptNumber: string;
  paymentMethod: string;
  items: Array<{
    name: string;
    quantity: number;
    unitPrice: number;
    total: number;
    uncertain?: boolean;
  }>;
  subtotal: number;
  tax: number;
  total: number;
  suggestedCategory: string;
  confidence: 'high' | 'medium' | 'low';
  warnings: string[];
  rawText?: string;
}
