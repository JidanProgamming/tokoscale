import 'dotenv/config';
import express from 'express';
import type { SupabaseClient } from '@supabase/supabase-js';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import { requireAuth, type AuthRequest } from './src/middleware/auth.ts';
import {
  clearNotifications,
  createCategory,
  createDebt,
  createOrAppendAiMessages,
  createProduct,
  createRecurringExpense,
  createSale,
  createTransaction,
  deleteAiConversation,
  deleteCategory,
  deleteDebt,
  deleteHppCalculation,
  deleteProduct,
  deleteRecurringExpense,
  deleteSale,
  deleteTransaction,
  getAiConversationMessages,
  getBusinessAiRuntimeConfig,
  getBusinessProfile,
  getDashboardSummary,
  listAiConversations,
  listCategories,
  listDebts,
  listHppCalculations,
  listNotifications,
  listProductsWithStats,
  listRecentReceipts,
  listRecurringExpenses,
  listSales,
  listTransactions,
  markNotificationsRead,
  markReceiptApproved,
  processRecurringExpenses,
  recordDebtPayment,
  saveHppCalculation,
  saveReceiptDraft,
  updateBusinessProfile,
  updateCategory,
  updateProduct,
  updateSaleStatus,
  updateTransaction,
  updateUserProfile,
} from './src/db/repository.ts';
import { addDaysISO, calculateHPP, getTodayJakartaISO } from './src/shared/finance.ts';
import { isValidAiProviderId, type AiProviderId } from './src/shared/aiProviders.ts';
import {
  encryptApiKey,
  generateBusinessInsights,
  generateFinancialAssistantReply,
  parseReceiptWithGemini,
  suggestCategoryFast,
  testAiProviderConnection,
  validateSafeAiBaseUrl,
} from './src/services/gemini.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(express.json({ limit: '15mb' }));

function resolveDateRange(startDate?: unknown, endDate?: unknown) {
  const today = getTodayJakartaISO();
  const end = typeof endDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(endDate) ? endDate : today;
  const start =
    typeof startDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(startDate)
      ? startDate
      : addDaysISO(end, -29);
  return { startDate: start, endDate: end };
}

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    service: 'TokoScale API',
    auth: { google: 'firebase', email: 'supabase' },
    database: 'supabase',
  });
});

// Authenticated User & Business Bootstrap
app.get('/api/me', requireAuth, async (req: AuthRequest, res) => {
  try {
    const sb = req.supabase!;
    const business = await getBusinessProfile(sb, req.businessId!);
    const categories = await listCategories(sb, req.businessId!);
    const notifs = await listNotifications(sb, req.businessId!);
    res.json({
      user: req.dbUser,
      business,
      categories,
      notifications: notifs,
    });
  } catch (error: any) {
    res.status(error.statusCode || 500).json({ error: error.message || 'Gagal memuat profil bisnis.' });
  }
});

app.put('/api/business', requireAuth, async (req: AuthRequest, res) => {
  try {
    const sb = req.supabase!;
    const body = req.body || {};
    let validatedProvider: AiProviderId | undefined;
    if (body.aiProvider !== undefined) {
      if (!isValidAiProviderId(body.aiProvider)) {
        res.status(400).json({ error: 'Provider AI tidak dikenali.' });
        return;
      }
      validatedProvider = body.aiProvider;
    }

    let cleanAiBaseUrl: string | undefined;
    if (typeof body.aiBaseUrl === 'string') {
      const trimmedBase = body.aiBaseUrl.trim();
      if (trimmedBase && (validatedProvider ?? body.aiProvider) !== 'default') {
        validateSafeAiBaseUrl(trimmedBase);
      }
      cleanAiBaseUrl = trimmedBase;
    }

    let encryptedAiKey: string | undefined;
    if (body.clearAiApiKey === true) {
      encryptedAiKey = '';
    } else if (typeof body.aiApiKey === 'string' && body.aiApiKey.trim()) {
      encryptedAiKey = encryptApiKey(body.aiApiKey.trim());
    }

    const updated = await updateBusinessProfile(sb, req.businessId!, {
      businessName: typeof body.businessName === 'string' ? body.businessName.trim() : undefined,
      businessType: typeof body.businessType === 'string' ? body.businessType : undefined,
      businessCategory: typeof body.businessCategory === 'string' ? body.businessCategory : undefined,
      description: typeof body.description === 'string' ? body.description : undefined,
      logoUrl: typeof body.logoUrl === 'string' ? body.logoUrl : undefined,
      phone: typeof body.phone === 'string' ? body.phone : undefined,
      email: typeof body.email === 'string' ? body.email : undefined,
      address: typeof body.address === 'string' ? body.address : undefined,
      initialBalance: body.initialBalance !== undefined ? Math.round(Number(body.initialBalance) || 0) : undefined,
      monthlyRevenueTarget:
        body.monthlyRevenueTarget !== undefined ? Math.round(Number(body.monthlyRevenueTarget) || 0) : undefined,
      monthlyProfitTarget:
        body.monthlyProfitTarget !== undefined ? Math.round(Number(body.monthlyProfitTarget) || 0) : undefined,
      startDate: typeof body.startDate === 'string' ? body.startDate : undefined,
      currency: typeof body.currency === 'string' ? body.currency : undefined,
      timezone: typeof body.timezone === 'string' ? body.timezone : undefined,
      defaultReportPeriod:
        typeof body.defaultReportPeriod === 'string' ? body.defaultReportPeriod : undefined,
      recordingMethod: typeof body.recordingMethod === 'string' ? body.recordingMethod : undefined,
      aiStyle: typeof body.aiStyle === 'string' ? body.aiStyle : undefined,
      aiProvider: validatedProvider,
      aiBaseUrl: cleanAiBaseUrl,
      aiModel: typeof body.aiModel === 'string' ? body.aiModel.trim() : undefined,
      aiApiKeyEnc: encryptedAiKey,
      onboardingCompleted:
        typeof body.onboardingCompleted === 'boolean' ? body.onboardingCompleted : undefined,
    });
    res.json(updated);
  } catch (error: any) {
    res.status(error.statusCode || 500).json({ error: error.message || 'Gagal memperbarui profil bisnis.' });
  }
});

app.put('/api/user', requireAuth, async (req: AuthRequest, res) => {
  try {
    const body = req.body || {};
    const updated = await updateUserProfile(req.supabase!, req.dbUser!.id, {
      fullName: typeof body.fullName === 'string' ? body.fullName.trim() : undefined,
      photoUrl: typeof body.photoUrl === 'string' ? body.photoUrl : undefined,
      preferredLanguage: typeof body.preferredLanguage === 'string' ? body.preferredLanguage : undefined,
    });
    res.json(updated);
  } catch (error: any) {
    res.status(error.statusCode || 500).json({ error: error.message || 'Gagal memperbarui profil pengguna.' });
  }
});

// Dashboard
app.get('/api/dashboard/summary', requireAuth, async (req: AuthRequest, res) => {
  try {
    const { startDate, endDate } = resolveDateRange(req.query.startDate, req.query.endDate);
    const summary = await getDashboardSummary(req.supabase!, req.businessId!, startDate, endDate);
    res.json(summary);
  } catch (error: any) {
    res.status(error.statusCode || 500).json({ error: error.message || 'Gagal memuat ringkasan dashboard.' });
  }
});

app.get('/api/dashboard/product-performance', requireAuth, async (req: AuthRequest, res) => {
  try {
    const { startDate, endDate } = resolveDateRange(req.query.startDate, req.query.endDate);
    const items = await listProductsWithStats(req.supabase!, req.businessId!, startDate, endDate);
    res.json(items);
  } catch (error: any) {
    res.status(error.statusCode || 500).json({ error: error.message || 'Gagal memuat performa produk.' });
  }
});

// Categories
app.get('/api/categories', requireAuth, async (req: AuthRequest, res) => {
  try {
    const rows = await listCategories(req.supabase!, req.businessId!);
    res.json(rows);
  } catch (error: any) {
    res.status(error.statusCode || 500).json({ error: error.message || 'Gagal memuat kategori.' });
  }
});

app.post('/api/categories', requireAuth, async (req: AuthRequest, res) => {
  try {
    const { name, type, color } = req.body || {};
    if (!name || typeof name !== 'string' || !name.trim()) {
      res.status(400).json({ error: 'Nama kategori wajib diisi.' });
      return;
    }
    if (type !== 'income' && type !== 'expense') {
      res.status(400).json({ error: 'Tipe kategori harus income atau expense.' });
      return;
    }
    const created = await createCategory(req.supabase!, req.businessId!, { name, type, color });
    res.status(201).json(created);
  } catch (error: any) {
    res.status(error.statusCode || 500).json({ error: error.message || 'Gagal menambahkan kategori.' });
  }
});

app.put('/api/categories/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const { name, color } = req.body || {};
    const updated = await updateCategory(req.supabase!, req.businessId!, id, { name, color });
    if (!updated) {
      res.status(404).json({ error: 'Kategori tidak ditemukan.' });
      return;
    }
    res.json(updated);
  } catch (error: any) {
    res.status(error.statusCode || 500).json({ error: error.message || 'Gagal memperbarui kategori.' });
  }
});

app.delete('/api/categories/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const deleted = await deleteCategory(req.supabase!, req.businessId!, id);
    if (!deleted) {
      res.status(404).json({ error: 'Kategori tidak ditemukan.' });
      return;
    }
    res.json({ ok: true });
  } catch (error: any) {
    res.status(error.statusCode || 500).json({ error: error.message || 'Gagal menghapus kategori.' });
  }
});

// Transactions
app.get('/api/transactions', requireAuth, async (req: AuthRequest, res) => {
  try {
    const rows = await listTransactions(req.supabase!, req.businessId!, {
      search: typeof req.query.search === 'string' ? req.query.search : undefined,
      type: typeof req.query.type === 'string' ? req.query.type : undefined,
      categoryName: typeof req.query.categoryName === 'string' ? req.query.categoryName : undefined,
      paymentMethod: typeof req.query.paymentMethod === 'string' ? req.query.paymentMethod : undefined,
      startDate: typeof req.query.startDate === 'string' ? req.query.startDate : undefined,
      endDate: typeof req.query.endDate === 'string' ? req.query.endDate : undefined,
    });
    res.json(rows);
  } catch (error: any) {
    res.status(error.statusCode || 500).json({ error: error.message || 'Gagal memuat transaksi.' });
  }
});

app.post('/api/transactions', requireAuth, async (req: AuthRequest, res) => {
  try {
    const body = req.body || {};
    const amount = Number(body.amount);
    if (!Number.isFinite(amount) || amount <= 0) {
      res.status(400).json({ error: 'Nominal transaksi harus lebih besar dari Rp0.' });
      return;
    }
    if (!body.transactionDate || typeof body.transactionDate !== 'string') {
      res.status(400).json({ error: 'Tanggal transaksi wajib diisi.' });
      return;
    }
    if (!body.description || typeof body.description !== 'string' || !body.description.trim()) {
      res.status(400).json({ error: 'Nama / deskripsi transaksi wajib diisi.' });
      return;
    }
    const type = body.type === 'expense' || body.type === 'transfer' ? body.type : 'income';
    const created = await createTransaction(req.supabase!, req.businessId!, req.dbUser!.id, {
      type,
      categoryId: body.categoryId ? Number(body.categoryId) : null,
      categoryName: typeof body.categoryName === 'string' && body.categoryName ? body.categoryName : 'Lainnya',
      description: body.description,
      amount,
      transactionDate: body.transactionDate,
      paymentMethod: body.paymentMethod || 'Tunai',
      productId: body.productId ? Number(body.productId) : null,
      counterparty: body.counterparty || '',
      referenceNumber: body.referenceNumber || '',
      attachmentUrl: body.attachmentUrl || '',
      notes: body.notes || '',
      status: body.status || 'completed',
    });
    res.status(201).json(created);
  } catch (error: any) {
    res.status(error.statusCode || 500).json({ error: error.message || 'Transaksi belum berhasil disimpan.' });
  }
});

app.put('/api/transactions/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const body = req.body || {};
    if (body.amount !== undefined && (!Number.isFinite(Number(body.amount)) || Number(body.amount) <= 0)) {
      res.status(400).json({ error: 'Nominal transaksi harus lebih besar dari Rp0.' });
      return;
    }
    const updated = await updateTransaction(req.supabase!, req.businessId!, id, {
      type: body.type,
      categoryId: body.categoryId !== undefined ? (body.categoryId ? Number(body.categoryId) : null) : undefined,
      categoryName: body.categoryName,
      description: body.description,
      amount: body.amount !== undefined ? Number(body.amount) : undefined,
      transactionDate: body.transactionDate,
      paymentMethod: body.paymentMethod,
      productId: body.productId !== undefined ? (body.productId ? Number(body.productId) : null) : undefined,
      counterparty: body.counterparty,
      notes: body.notes,
      status: body.status,
    });
    if (!updated) {
      res.status(404).json({ error: 'Transaksi tidak ditemukan.' });
      return;
    }
    res.json(updated);
  } catch (error: any) {
    res.status(error.statusCode || 500).json({ error: error.message || 'Gagal memperbarui transaksi.' });
  }
});

app.delete('/api/transactions/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const deleted = await deleteTransaction(req.supabase!, req.businessId!, id);
    if (!deleted) {
      res.status(404).json({ error: 'Transaksi tidak ditemukan.' });
      return;
    }
    res.json({ ok: true });
  } catch (error: any) {
    res.status(error.statusCode || 500).json({ error: error.message || 'Gagal menghapus transaksi.' });
  }
});

// Products
app.get('/api/products', requireAuth, async (req: AuthRequest, res) => {
  try {
    const startDate = typeof req.query.startDate === 'string' ? req.query.startDate : undefined;
    const endDate = typeof req.query.endDate === 'string' ? req.query.endDate : undefined;
    const rows = await listProductsWithStats(req.supabase!, req.businessId!, startDate, endDate);
    res.json(rows);
  } catch (error: any) {
    res.status(error.statusCode || 500).json({ error: error.message || 'Gagal memuat produk.' });
  }
});

app.post('/api/products', requireAuth, async (req: AuthRequest, res) => {
  try {
    const body = req.body || {};
    if (!body.name || typeof body.name !== 'string' || !body.name.trim()) {
      res.status(400).json({ error: 'Nama produk wajib diisi.' });
      return;
    }
    const created = await createProduct(req.supabase!, req.businessId!, {
      name: body.name,
      sku: body.sku,
      category: body.category,
      productType: body.productType,
      description: body.description,
      imageUrl: body.imageUrl,
      sellingPrice: Number(body.sellingPrice) || 0,
      currentCost: Number(body.currentCost) || 0,
      unit: body.unit || 'pcs',
      stock: Number(body.stock) || 0,
      isActive: body.isActive ?? true,
    });
    res.status(201).json(created);
  } catch (error: any) {
    res.status(error.statusCode || 500).json({ error: error.message || 'Gagal menambahkan produk.' });
  }
});

app.put('/api/products/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const body = req.body || {};
    const updated = await updateProduct(req.supabase!, req.businessId!, id, {
      name: body.name,
      sku: body.sku,
      category: body.category,
      productType: body.productType,
      description: body.description,
      imageUrl: body.imageUrl,
      sellingPrice: body.sellingPrice !== undefined ? Number(body.sellingPrice) : undefined,
      currentCost: body.currentCost !== undefined ? Number(body.currentCost) : undefined,
      unit: body.unit,
      stock: body.stock !== undefined ? Number(body.stock) : undefined,
      isActive: body.isActive,
    });
    if (!updated) {
      res.status(404).json({ error: 'Produk tidak ditemukan.' });
      return;
    }
    res.json(updated);
  } catch (error: any) {
    res.status(error.statusCode || 500).json({ error: error.message || 'Gagal memperbarui produk.' });
  }
});

app.delete('/api/products/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const deleted = await deleteProduct(req.supabase!, req.businessId!, id);
    if (!deleted) {
      res.status(404).json({ error: 'Produk tidak ditemukan.' });
      return;
    }
    res.json({ ok: true });
  } catch (error: any) {
    res.status(error.statusCode || 500).json({ error: error.message || 'Gagal menghapus produk.' });
  }
});

// Sales
app.get('/api/sales', requireAuth, async (req: AuthRequest, res) => {
  try {
    const startDate = typeof req.query.startDate === 'string' ? req.query.startDate : undefined;
    const endDate = typeof req.query.endDate === 'string' ? req.query.endDate : undefined;
    const rows = await listSales(req.supabase!, req.businessId!, startDate, endDate);
    res.json(rows);
  } catch (error: any) {
    res.status(error.statusCode || 500).json({ error: error.message || 'Gagal memuat data penjualan.' });
  }
});

app.post('/api/sales', requireAuth, async (req: AuthRequest, res) => {
  try {
    const body = req.body || {};
    if (!body.saleDate || typeof body.saleDate !== 'string') {
      res.status(400).json({ error: 'Tanggal penjualan wajib diisi.' });
      return;
    }
    if (!Array.isArray(body.items) || body.items.length === 0) {
      res.status(400).json({ error: 'Pilih minimal satu produk atau item penjualan.' });
      return;
    }
    const created = await createSale(req.supabase!, req.businessId!, req.dbUser!.id, {
      customerName: body.customerName || '',
      saleDate: body.saleDate,
      discount: Number(body.discount) || 0,
      paymentStatus: body.paymentStatus || 'paid',
      paymentMethod: body.paymentMethod || 'Tunai',
      notes: body.notes || '',
      items: body.items,
    });
    res.status(201).json(created);
  } catch (error: any) {
    res.status(error.statusCode || 500).json({ error: error.message || 'Gagal mencatat penjualan.' });
  }
});

app.put('/api/sales/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const { paymentStatus } = req.body || {};
    const updated = await updateSaleStatus(req.supabase!, req.businessId!, req.dbUser!.id, id, paymentStatus);
    if (!updated) {
      res.status(404).json({ error: 'Penjualan tidak ditemukan.' });
      return;
    }
    res.json(updated);
  } catch (error: any) {
    res.status(error.statusCode || 500).json({ error: error.message || 'Gagal memperbarui status penjualan.' });
  }
});

app.delete('/api/sales/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const deleted = await deleteSale(req.supabase!, req.businessId!, id);
    if (!deleted) {
      res.status(404).json({ error: 'Penjualan tidak ditemukan.' });
      return;
    }
    res.json({ ok: true });
  } catch (error: any) {
    res.status(error.statusCode || 500).json({ error: error.message || 'Gagal menghapus penjualan.' });
  }
});

// Recurring Expenses
app.get('/api/recurring-expenses', requireAuth, async (req: AuthRequest, res) => {
  try {
    const rows = await listRecurringExpenses(req.supabase!, req.businessId!);
    res.json(rows);
  } catch (error: any) {
    res.status(error.statusCode || 500).json({ error: error.message || 'Gagal memuat pengeluaran berulang.' });
  }
});

app.post('/api/recurring-expenses', requireAuth, async (req: AuthRequest, res) => {
  try {
    const body = req.body || {};
    if (!body.expenseName || Number(body.amount) <= 0 || !body.nextRunDate) {
      res.status(400).json({ error: 'Nama biaya, nominal (> 0), dan tanggal jadwal wajib diisi.' });
      return;
    }
    const created = await createRecurringExpense(req.supabase!, req.businessId!, {
      expenseName: body.expenseName,
      categoryName: body.categoryName || 'Operasional',
      vendor: body.vendor || '',
      amount: Number(body.amount),
      frequency: body.frequency || 'monthly',
      paymentMethod: body.paymentMethod || 'Transfer Bank',
      nextRunDate: body.nextRunDate,
      notes: body.notes || '',
    });
    res.status(201).json(created);
  } catch (error: any) {
    res.status(error.statusCode || 500).json({ error: error.message || 'Gagal membuat pengeluaran berulang.' });
  }
});

app.post('/api/recurring-expenses/run', requireAuth, async (req: AuthRequest, res) => {
  try {
    const result = await processRecurringExpenses(req.supabase!, req.businessId!, req.dbUser!.id);
    res.json(result);
  } catch (error: any) {
    res.status(error.statusCode || 500).json({ error: error.message || 'Gagal menjalankan jadwal pengeluaran.' });
  }
});

app.delete('/api/recurring-expenses/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const deleted = await deleteRecurringExpense(req.supabase!, req.businessId!, id);
    if (!deleted) {
      res.status(404).json({ error: 'Jadwal tidak ditemukan.' });
      return;
    }
    res.json({ ok: true });
  } catch (error: any) {
    res.status(error.statusCode || 500).json({ error: error.message || 'Gagal menghapus pengeluaran berulang.' });
  }
});

// HPP Calculator
app.post('/api/hpp/calculate', requireAuth, (req: AuthRequest, res) => {
  const body = req.body || {};
  const result = calculateHPP({
    productionQuantity: Number(body.productionQuantity) || 1,
    items: Array.isArray(body.items) ? body.items : [],
    packagingCost: Number(body.packagingCost) || 0,
    laborCost: Number(body.laborCost) || 0,
    operationalCost: Number(body.operationalCost) || 0,
    otherCost: Number(body.otherCost) || 0,
  });
  res.json(result);
});

app.get('/api/hpp', requireAuth, async (req: AuthRequest, res) => {
  try {
    const rows = await listHppCalculations(req.supabase!, req.businessId!);
    res.json(rows);
  } catch (error: any) {
    res.status(error.statusCode || 500).json({ error: error.message || 'Gagal memuat daftar kalkulasi HPP.' });
  }
});

app.post('/api/hpp/save', requireAuth, async (req: AuthRequest, res) => {
  try {
    const body = req.body || {};
    if (!body.calculationName || typeof body.calculationName !== 'string' || !body.calculationName.trim()) {
      res.status(400).json({ error: 'Nama produk / kalkulasi HPP wajib diisi.' });
      return;
    }
    const saved = await saveHppCalculation(req.supabase!, req.businessId!, {
      id: body.id ? Number(body.id) : undefined,
      productId: body.productId ? Number(body.productId) : null,
      calculationName: body.calculationName,
      productionQuantity: Number(body.productionQuantity) || 1,
      packagingCost: Number(body.packagingCost) || 0,
      laborCost: Number(body.laborCost) || 0,
      operationalCost: Number(body.operationalCost) || 0,
      otherCost: Number(body.otherCost) || 0,
      items: Array.isArray(body.items) ? body.items : [],
      syncProductCost: Boolean(body.syncProductCost),
      changeNote: body.changeNote,
    });
    res.status(201).json(saved);
  } catch (error: any) {
    res.status(error.statusCode || 500).json({ error: error.message || 'Gagal menyimpan kalkulasi HPP.' });
  }
});

app.put('/api/hpp/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const body = req.body || {};
    const saved = await saveHppCalculation(req.supabase!, req.businessId!, {
      id,
      productId: body.productId ? Number(body.productId) : null,
      calculationName: body.calculationName || 'Kalkulasi HPP',
      productionQuantity: Number(body.productionQuantity) || 1,
      packagingCost: Number(body.packagingCost) || 0,
      laborCost: Number(body.laborCost) || 0,
      operationalCost: Number(body.operationalCost) || 0,
      otherCost: Number(body.otherCost) || 0,
      items: Array.isArray(body.items) ? body.items : [],
      syncProductCost: Boolean(body.syncProductCost),
      changeNote: body.changeNote,
    });
    res.json(saved);
  } catch (error: any) {
    res.status(error.statusCode || 500).json({ error: error.message || 'Gagal memperbarui kalkulasi HPP.' });
  }
});

app.delete('/api/hpp/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const deleted = await deleteHppCalculation(req.supabase!, req.businessId!, id);
    if (!deleted) {
      res.status(404).json({ error: 'Kalkulasi HPP tidak ditemukan.' });
      return;
    }
    res.json({ ok: true });
  } catch (error: any) {
    res.status(error.statusCode || 500).json({ error: error.message || 'Gagal menghapus kalkulasi HPP.' });
  }
});

// Receivables & Payables
app.get('/api/receivables', requireAuth, async (req: AuthRequest, res) => {
  try {
    const rows = await listDebts(req.supabase!, req.businessId!, 'receivable');
    res.json(rows);
  } catch (error: any) {
    res.status(error.statusCode || 500).json({ error: error.message || 'Gagal memuat piutang.' });
  }
});

app.post('/api/receivables', requireAuth, async (req: AuthRequest, res) => {
  try {
    const body = req.body || {};
    if (!body.partyName || Number(body.amount) <= 0 || !body.dueDate) {
      res.status(400).json({ error: 'Nama pelanggan, nominal (> 0), dan jatuh tempo wajib diisi.' });
      return;
    }
    const created = await createDebt(req.supabase!, req.businessId!, 'receivable', {
      partyName: body.partyName,
      contact: body.contact || '',
      amount: Number(body.amount),
      transactionDate: body.transactionDate || getTodayJakartaISO(),
      dueDate: body.dueDate,
      notes: body.notes || '',
    });
    res.status(201).json(created);
  } catch (error: any) {
    res.status(error.statusCode || 500).json({ error: error.message || 'Gagal menambahkan piutang.' });
  }
});

app.post('/api/receivables/:id/payments', requireAuth, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const body = req.body || {};
    if (Number(body.amount) <= 0) {
      res.status(400).json({ error: 'Nominal pembayaran harus lebih dari Rp0.' });
      return;
    }
    const updated = await recordDebtPayment(req.supabase!, req.businessId!, req.dbUser!.id, 'receivable', id, {
      amount: Number(body.amount),
      paymentDate: body.paymentDate || getTodayJakartaISO(),
      paymentMethod: body.paymentMethod || 'Transfer Bank',
      notes: body.notes || '',
      recordCashTransaction: body.recordCashTransaction !== false,
    });
    if (!updated) {
      res.status(404).json({ error: 'Piutang tidak ditemukan.' });
      return;
    }
    res.json(updated);
  } catch (error: any) {
    res.status(error.statusCode || 500).json({ error: error.message || 'Gagal mencatat pembayaran piutang.' });
  }
});

app.delete('/api/receivables/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const deleted = await deleteDebt(req.supabase!, req.businessId!, 'receivable', id);
    if (!deleted) {
      res.status(404).json({ error: 'Piutang tidak ditemukan.' });
      return;
    }
    res.json({ ok: true });
  } catch (error: any) {
    res.status(error.statusCode || 500).json({ error: error.message || 'Gagal menghapus piutang.' });
  }
});

app.get('/api/payables', requireAuth, async (req: AuthRequest, res) => {
  try {
    const rows = await listDebts(req.supabase!, req.businessId!, 'payable');
    res.json(rows);
  } catch (error: any) {
    res.status(error.statusCode || 500).json({ error: error.message || 'Gagal memuat hutang.' });
  }
});

app.post('/api/payables', requireAuth, async (req: AuthRequest, res) => {
  try {
    const body = req.body || {};
    if (!body.partyName || Number(body.amount) <= 0 || !body.dueDate) {
      res.status(400).json({ error: 'Nama vendor, nominal (> 0), dan jatuh tempo wajib diisi.' });
      return;
    }
    const created = await createDebt(req.supabase!, req.businessId!, 'payable', {
      partyName: body.partyName,
      amount: Number(body.amount),
      transactionDate: body.transactionDate || getTodayJakartaISO(),
      dueDate: body.dueDate,
      notes: body.notes || '',
    });
    res.status(201).json(created);
  } catch (error: any) {
    res.status(error.statusCode || 500).json({ error: error.message || 'Gagal menambahkan hutang.' });
  }
});

app.post('/api/payables/:id/payments', requireAuth, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const body = req.body || {};
    if (Number(body.amount) <= 0) {
      res.status(400).json({ error: 'Nominal pembayaran harus lebih dari Rp0.' });
      return;
    }
    const updated = await recordDebtPayment(req.supabase!, req.businessId!, req.dbUser!.id, 'payable', id, {
      amount: Number(body.amount),
      paymentDate: body.paymentDate || getTodayJakartaISO(),
      paymentMethod: body.paymentMethod || 'Transfer Bank',
      notes: body.notes || '',
      recordCashTransaction: body.recordCashTransaction !== false,
    });
    if (!updated) {
      res.status(404).json({ error: 'Hutang tidak ditemukan.' });
      return;
    }
    res.json(updated);
  } catch (error: any) {
    res.status(error.statusCode || 500).json({ error: error.message || 'Gagal mencatat pembayaran hutang.' });
  }
});

app.delete('/api/payables/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const deleted = await deleteDebt(req.supabase!, req.businessId!, 'payable', id);
    if (!deleted) {
      res.status(404).json({ error: 'Hutang tidak ditemukan.' });
      return;
    }
    res.json({ ok: true });
  } catch (error: any) {
    res.status(error.statusCode || 500).json({ error: error.message || 'Gagal menghapus hutang.' });
  }
});

// Reports
app.get('/api/reports/summary', requireAuth, async (req: AuthRequest, res) => {
  try {
    const sb = req.supabase!;
    const { startDate, endDate } = resolveDateRange(req.query.startDate, req.query.endDate);
    const [summary, txs, prods, recs, pays, business] = await Promise.all([
      getDashboardSummary(sb, req.businessId!, startDate, endDate),
      listTransactions(sb, req.businessId!, { startDate, endDate }),
      listProductsWithStats(sb, req.businessId!, startDate, endDate),
      listDebts(sb, req.businessId!, 'receivable'),
      listDebts(sb, req.businessId!, 'payable'),
      getBusinessProfile(sb, req.businessId!),
    ]);

    const cashIn = txs.filter((t) => t.type === 'income').reduce((s, t) => s + t.amount, 0);
    const cashOut = txs.filter((t) => t.type === 'expense').reduce((s, t) => s + t.amount, 0);
    const closingBalance = summary.kpis.cashBalance;
    const openingBalance = closingBalance - cashIn + cashOut;

    res.json({
      businessName: business?.businessName || 'Bisnis Saya',
      period: { startDate, endDate },
      summary,
      cashflow: {
        openingBalance,
        cashIn,
        cashOut,
        netCashflow: cashIn - cashOut,
        closingBalance,
      },
      transactions: txs,
      products: prods,
      receivables: recs,
      payables: pays,
    });
  } catch (error: any) {
    res.status(error.statusCode || 500).json({ error: error.message || 'Gagal memuat laporan keuangan.' });
  }
});

// Notifications
app.get('/api/notifications', requireAuth, async (req: AuthRequest, res) => {
  try {
    const rows = await listNotifications(req.supabase!, req.businessId!);
    res.json(rows);
  } catch (error: any) {
    res.status(error.statusCode || 500).json({ error: error.message || 'Gagal memuat notifikasi.' });
  }
});

app.post('/api/notifications/read-all', requireAuth, async (req: AuthRequest, res) => {
  try {
    await markNotificationsRead(req.supabase!, req.businessId!);
    res.json({ ok: true });
  } catch (error: any) {
    res.status(error.statusCode || 500).json({ error: error.message || 'Gagal menandai notifikasi.' });
  }
});

app.delete('/api/notifications', requireAuth, async (req: AuthRequest, res) => {
  try {
    await clearNotifications(req.supabase!, req.businessId!);
    res.json({ ok: true });
  } catch (error: any) {
    res.status(error.statusCode || 500).json({ error: error.message || 'Gagal membersihkan notifikasi.' });
  }
});

// AI Financial Assistant & Insights & OCR
app.get('/api/ai/conversations', requireAuth, async (req: AuthRequest, res) => {
  try {
    const rows = await listAiConversations(req.supabase!, req.businessId!, req.dbUser!.id);
    res.json(rows);
  } catch (error: any) {
    res.status(error.statusCode || 500).json({ error: error.message || 'Gagal memuat riwayat percakapan.' });
  }
});

app.get('/api/ai/conversations/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const data = await getAiConversationMessages(req.supabase!, req.businessId!, req.dbUser!.id, id);
    if (!data) {
      res.status(404).json({ error: 'Percakapan tidak ditemukan.' });
      return;
    }
    res.json(data);
  } catch (error: any) {
    res.status(error.statusCode || 500).json({ error: error.message || 'Gagal memuat pesan percakapan.' });
  }
});

app.delete('/api/ai/conversations/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const deleted = await deleteAiConversation(req.supabase!, req.businessId!, req.dbUser!.id, id);
    if (!deleted) {
      res.status(404).json({ error: 'Percakapan tidak ditemukan.' });
      return;
    }
    res.json({ ok: true });
  } catch (error: any) {
    res.status(error.statusCode || 500).json({ error: error.message || 'Gagal menghapus percakapan.' });
  }
});

async function buildAiBusinessContext(
  supabase: SupabaseClient,
  businessId: number,
  startDate: string,
  endDate: string
) {
  const [business, summary, prods, recs, pays] = await Promise.all([
    getBusinessProfile(supabase, businessId),
    getDashboardSummary(supabase, businessId, startDate, endDate),
    listProductsWithStats(supabase, businessId, startDate, endDate),
    listDebts(supabase, businessId, 'receivable'),
    listDebts(supabase, businessId, 'payable'),
  ]);

  return {
    businessName: business?.businessName || 'Bisnis Saya',
    businessCategory: business?.businessCategory || 'UMKM',
    aiStyle: business?.aiStyle || 'ringkas',
    summary,
    products: prods,
    receivablesSummary: {
      totalOutstanding: recs.reduce((s, r) => s + r.outstandingAmount, 0),
      overdueCount: recs.filter((r) => r.status === 'overdue').length,
    },
    payablesSummary: {
      totalOutstanding: pays.reduce((s, p) => s + p.outstandingAmount, 0),
      overdueCount: pays.filter((p) => p.status === 'overdue').length,
    },
  };
}

app.post('/api/ai/test-connection', requireAuth, async (req: AuthRequest, res) => {
  try {
    const body = req.body || {};
    const provider = isValidAiProviderId(body.provider) ? body.provider : 'default';
    const savedConfig = await getBusinessAiRuntimeConfig(req.supabase!, req.businessId!);

    const providedKey = typeof body.apiKey === 'string' ? body.apiKey.trim() : '';
    const effectiveKey =
      providedKey || (body.useSavedKey !== false ? savedConfig.apiKey : '');

    const result = await testAiProviderConnection({
      provider,
      baseUrl: typeof body.baseUrl === 'string' ? body.baseUrl : savedConfig.baseUrl,
      model: typeof body.model === 'string' ? body.model : savedConfig.model,
      apiKey: effectiveKey,
    });
    res.json(result);
  } catch (error: any) {
    res.status(error.statusCode || 500).json({
      error: error.message || 'Gagal menguji koneksi provider AI.',
    });
  }
});

app.post('/api/ai/financial-assistant', requireAuth, async (req: AuthRequest, res) => {
  try {
    const sb = req.supabase!;
    const { question, conversationId, startDate, endDate } = req.body || {};
    if (!question || typeof question !== 'string' || !question.trim()) {
      res.status(400).json({ error: 'Pertanyaan wajib diisi.' });
      return;
    }

    const range = resolveDateRange(startDate, endDate);
    const [context, aiConfig] = await Promise.all([
      buildAiBusinessContext(sb, req.businessId!, range.startDate, range.endDate),
      getBusinessAiRuntimeConfig(sb, req.businessId!),
    ]);

    let history: Array<{ role: 'user' | 'assistant'; content: string }> = [];
    if (conversationId) {
      const existing = await getAiConversationMessages(
        sb,
        req.businessId!,
        req.dbUser!.id,
        Number(conversationId)
      );
      if (existing) {
        history = existing.messages.map((m) => ({
          role: m.role as 'user' | 'assistant',
          content: m.content,
        }));
      }
    }

    const aiResult = await generateFinancialAssistantReply(
      question.trim(),
      history,
      context,
      aiConfig
    );
    const saved = await createOrAppendAiMessages(
      sb,
      req.businessId!,
      req.dbUser!.id,
      conversationId ? Number(conversationId) : null,
      question.trim(),
      question.trim(),
      aiResult.reply
    );

    res.json({
      conversationId: saved.conversationId,
      reply: aiResult.reply,
      providerUsed: aiResult.provider,
      modelUsed: aiResult.model,
      messages: saved.messages,
    });
  } catch (error: any) {
    res.status(error.statusCode || 500).json({
      error: error.message || 'Asisten AI belum dapat merespons. Silakan coba kembali.',
    });
  }
});

app.post('/api/ai/business-insight', requireAuth, async (req: AuthRequest, res) => {
  try {
    const range = resolveDateRange(req.body?.startDate ?? req.query.startDate, req.body?.endDate ?? req.query.endDate);
    const context = await buildAiBusinessContext(req.supabase!, req.businessId!, range.startDate, range.endDate);
    const insights = await generateBusinessInsights(context);
    res.json({
      hasSufficientData: context.summary.hasSufficientData,
      insights,
    });
  } catch (error: any) {
    res.status(error.statusCode || 500).json({
      error: error.message || 'Gagal menghasilkan insight AI.',
    });
  }
});

app.post('/api/ai/suggest-category', requireAuth, async (req: AuthRequest, res) => {
  try {
    const { description, type } = req.body || {};
    if (!description || typeof description !== 'string') {
      res.status(400).json({ error: 'Deskripsi wajib diisi.' });
      return;
    }
    const cats = await listCategories(req.supabase!, req.businessId!);
    const txType = type === 'income' ? 'income' : 'expense';
    const filtered = cats.filter((c) => c.type === txType).map((c) => c.name);
    const suggestion = await suggestCategoryFast(description, txType, filtered);
    res.json(suggestion);
  } catch (error: any) {
    res.status(error.statusCode || 500).json({ error: error.message || 'Gagal menyarankan kategori.' });
  }
});

app.post('/api/ai/receipt-parser', requireAuth, async (req: AuthRequest, res) => {
  try {
    const sb = req.supabase!;
    const { imageBase64, mimeType, fileName } = req.body || {};
    if (!imageBase64 || typeof imageBase64 !== 'string') {
      res.status(400).json({ error: 'File nota belum diunggah.' });
      return;
    }
    const allowedMimeTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'application/pdf'];
    const cleanMime = typeof mimeType === 'string' && allowedMimeTypes.includes(mimeType) ? mimeType : 'image/jpeg';
    const cats = await listCategories(sb, req.businessId!);
    const expenseCats = cats.filter((c) => c.type === 'expense').map((c) => c.name);

    const cleanBase64 = imageBase64.includes(',') ? imageBase64.split(',')[1] : imageBase64;
    if (cleanBase64.length > 10 * 1024 * 1024) {
      res.status(400).json({ error: 'Ukuran file maksimal 7MB.' });
      return;
    }

    const parsed = await parseReceiptWithGemini(cleanBase64, cleanMime, expenseCats);
    const savedDraft = await saveReceiptDraft(sb, req.businessId!, req.dbUser!.id, {
      fileName: typeof fileName === 'string' ? fileName : 'nota.jpg',
      mimeType: cleanMime,
      ocrText: parsed.rawText || '',
      parsedData: parsed,
      confidence: parsed.confidence,
    });

    res.json({
      ...parsed,
      receiptId: savedDraft.id,
    });
  } catch (error: any) {
    res.status(error.statusCode || 500).json({
      error: error.message || 'Nota belum dapat diproses. Pastikan gambar jelas dan coba lagi.',
    });
  }
});

app.get('/api/receipts', requireAuth, async (req: AuthRequest, res) => {
  try {
    const rows = await listRecentReceipts(req.supabase!, req.businessId!);
    res.json(rows);
  } catch (error: any) {
    res.status(error.statusCode || 500).json({ error: error.message || 'Gagal memuat riwayat nota.' });
  }
});

app.post('/api/receipts/:id/approve', requireAuth, async (req: AuthRequest, res) => {
  try {
    const sb = req.supabase!;
    const id = Number(req.params.id);
    const body = req.body || {};
    const amount = Number(body.amount);
    if (!Number.isFinite(amount) || amount <= 0) {
      res.status(400).json({ error: 'Nominal transaksi harus lebih besar dari Rp0.' });
      return;
    }
    if (!body.transactionDate || typeof body.transactionDate !== 'string') {
      res.status(400).json({ error: 'Tanggal transaksi wajib diisi sebelum menyimpan.' });
      return;
    }

    const tx = await createTransaction(sb, req.businessId!, req.dbUser!.id, {
      type: 'expense',
      categoryName: body.categoryName || 'Bahan Baku',
      description: body.description || 'Pembelian dari Nota',
      amount,
      transactionDate: body.transactionDate,
      paymentMethod: body.paymentMethod || 'Tunai',
      counterparty: body.storeName || '',
      referenceNumber: body.receiptNumber || '',
      notes: body.notes || '',
    });

    await markReceiptApproved(sb, req.businessId!, id);
    res.status(201).json(tx);
  } catch (error: any) {
    res.status(error.statusCode || 500).json({ error: error.message || 'Gagal menyimpan transaksi dari nota.' });
  }
});

async function startServer() {
  const PORT = Number(process.env.PORT) || 3000;

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`TokoScale server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
