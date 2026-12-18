import type { SupabaseClient } from '@supabase/supabase-js';
import { addDaysISO, calculateHPP, getTodayJakartaISO } from '../shared/finance.ts';
import { isValidAiProviderId, type AiProviderId } from '../shared/aiProviders.ts';
import type { DashboardSummary } from '../shared/types.ts';
import { decryptApiKey, maskApiKey } from '../services/gemini.ts';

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

function wrapDbError(context: string, error: any): never {
  if (error instanceof Error && 'statusCode' in error && (error as any).statusCode) {
    throw error;
  }
  console.error(`Supabase error (${context}):`, error);
  const code = error?.code ? String(error.code) : '';
  const message = error?.message ? String(error.message) : '';

  if (
    code === '42P01' ||
    code === 'PGRST205' ||
    message.includes('schema cache') ||
    message.includes('does not exist')
  ) {
    const err = new Error(
      'Tabel database Supabase belum dibuat. Jalankan isi file supabase/schema.sql di SQL Editor proyek Supabase Anda terlebih dahulu.'
    ) as Error & { statusCode?: number };
    err.statusCode = 503;
    throw err;
  }

  if (code === '42501') {
    const err = new Error(
      'Akses ke database ditolak oleh kebijakan keamanan Supabase (RLS). Pastikan SUPABASE_SERVICE_ROLE_KEY telah diatur di Secrets server atau jalankan ulang supabase/schema.sql.'
    ) as Error & { statusCode?: number };
    err.statusCode = 403;
    throw err;
  }

  throw new Error('Gagal memproses data di Supabase. Silakan coba kembali.', { cause: error });
}

function assertNoError<T>(
  context: string,
  result: { data: T; error: any }
): T {
  if (result.error) {
    wrapDbError(context, result.error);
  }
  return result.data;
}

function mapUserRow(row: any) {
  return {
    id: Number(row.id),
    uid: String(row.uid),
    email: String(row.email || ''),
    fullName: String(row.full_name || ''),
    photoUrl: String(row.photo_url || ''),
    preferredLanguage: String(row.preferred_language || 'id'),
  };
}

export function sanitizeBusinessRow(row: any) {
  const plainKey = decryptApiKey(row.ai_api_key_enc);
  const provider: AiProviderId = isValidAiProviderId(row.ai_provider)
    ? row.ai_provider
    : 'default';

  return {
    id: Number(row.id),
    userId: Number(row.user_id),
    businessName: String(row.business_name || 'Bisnis Saya'),
    businessType: String(row.business_type || 'UMKM'),
    businessCategory: String(row.business_category || 'Makanan & Minuman'),
    description: String(row.description || ''),
    logoUrl: String(row.logo_url || ''),
    phone: String(row.phone || ''),
    email: String(row.email || ''),
    address: String(row.address || ''),
    initialBalance: Number(row.initial_balance || 0),
    monthlyRevenueTarget: Number(row.monthly_revenue_target || 0),
    monthlyProfitTarget: Number(row.monthly_profit_target || 0),
    startDate: String(row.start_date || ''),
    currency: String(row.currency || 'IDR'),
    timezone: String(row.timezone || 'Asia/Jakarta'),
    defaultReportPeriod: String(row.default_report_period || '30d'),
    recordingMethod: String(row.recording_method || 'cash'),
    aiStyle: String(row.ai_style || 'ringkas'),
    aiProvider: provider,
    aiBaseUrl: String(row.ai_base_url || ''),
    aiModel: String(row.ai_model || 'gemini-4-hydrogen'),
    hasCustomAiApiKey: Boolean(plainKey),
    aiApiKeyMasked: plainKey ? maskApiKey(plainKey) : '',
    onboardingCompleted: Boolean(row.onboarding_completed),
  };
}

function mapCategoryRow(row: any) {
  return {
    id: Number(row.id),
    businessId: Number(row.business_id),
    name: String(row.name),
    type: (row.type === 'income' ? 'income' : 'expense') as 'income' | 'expense',
    color: String(row.color || '#166534'),
    icon: String(row.icon || 'tag'),
    isDefault: Boolean(row.is_default),
  };
}

function mapTransactionRow(row: any) {
  return {
    id: Number(row.id),
    businessId: Number(row.business_id),
    userId: Number(row.user_id),
    type: (row.type === 'expense' || row.type === 'transfer' ? row.type : 'income') as
      | 'income'
      | 'expense'
      | 'transfer',
    categoryId: row.category_id !== null && row.category_id !== undefined ? Number(row.category_id) : null,
    categoryName: String(row.category_name || 'Lainnya'),
    description: String(row.description || ''),
    amount: Number(row.amount || 0),
    transactionDate: String(row.transaction_date || ''),
    paymentMethod: String(row.payment_method || 'Tunai'),
    productId: row.product_id !== null && row.product_id !== undefined ? Number(row.product_id) : null,
    counterparty: String(row.counterparty || ''),
    referenceNumber: String(row.reference_number || ''),
    attachmentUrl: String(row.attachment_url || ''),
    notes: String(row.notes || ''),
    status: String(row.status || 'completed'),
    saleId: row.sale_id !== null && row.sale_id !== undefined ? Number(row.sale_id) : null,
    createdAt: row.created_at ? String(row.created_at) : new Date().toISOString(),
  };
}

function mapProductRow(row: any) {
  return {
    id: Number(row.id),
    businessId: Number(row.business_id),
    name: String(row.name || ''),
    sku: String(row.sku || ''),
    category: String(row.category || 'Umum'),
    productType: String(row.product_type || 'physical'),
    description: String(row.description || ''),
    imageUrl: String(row.image_url || ''),
    sellingPrice: Number(row.selling_price || 0),
    currentCost: Number(row.current_cost || 0),
    unit: String(row.unit || 'pcs'),
    stock: Number(row.stock || 0),
    isActive: row.is_active !== false,
  };
}

function mapSaleItemRow(row: any) {
  return {
    id: row.id !== undefined ? Number(row.id) : undefined,
    saleId: row.sale_id !== undefined ? Number(row.sale_id) : undefined,
    productId: row.product_id !== null && row.product_id !== undefined ? Number(row.product_id) : null,
    productNameSnapshot: String(row.product_name_snapshot || ''),
    quantity: Number(row.quantity || 1),
    unitPrice: Number(row.unit_price || 0),
    unitCostSnapshot: Number(row.unit_cost_snapshot || 0),
    discount: Number(row.discount || 0),
    total: Number(row.total || 0),
    profit: Number(row.profit || 0),
  };
}

function mapSaleRow(row: any, items: any[] = []) {
  return {
    id: Number(row.id),
    businessId: Number(row.business_id),
    saleNumber: String(row.sale_number || ''),
    customerName: String(row.customer_name || ''),
    saleDate: String(row.sale_date || ''),
    subtotal: Number(row.subtotal || 0),
    discount: Number(row.discount || 0),
    total: Number(row.total || 0),
    costTotal: Number(row.cost_total || 0),
    profitTotal: Number(row.profit_total || 0),
    paymentStatus: (row.payment_status || 'paid') as 'paid' | 'unpaid' | 'partial' | 'cancelled',
    paymentMethod: String(row.payment_method || 'Tunai'),
    notes: String(row.notes || ''),
    items,
  };
}

function mapRecurringRow(row: any) {
  return {
    id: Number(row.id),
    businessId: Number(row.business_id),
    expenseName: String(row.expense_name || ''),
    categoryId: row.category_id !== null && row.category_id !== undefined ? Number(row.category_id) : null,
    categoryName: String(row.category_name || 'Operasional'),
    vendor: String(row.vendor || ''),
    amount: Number(row.amount || 0),
    frequency: (row.frequency || 'monthly') as 'daily' | 'weekly' | 'monthly',
    paymentMethod: String(row.payment_method || 'Transfer Bank'),
    nextRunDate: String(row.next_run_date || ''),
    lastGeneratedDate: row.last_generated_date ? String(row.last_generated_date) : null,
    isActive: row.is_active !== false,
    notes: String(row.notes || ''),
  };
}

export async function seedDefaultCategories(supabase: SupabaseClient, businessId: number) {
  const existing = assertNoError(
    'seedDefaultCategories:check',
    await supabase
      .from('transaction_categories')
      .select('id')
      .eq('business_id', businessId)
      .limit(1)
  );

  if (existing && existing.length > 0) return;

  const rows = [
    ...DEFAULT_INCOME_CATEGORIES.map((c) => ({
      business_id: businessId,
      name: c.name,
      type: 'income',
      color: c.color,
      icon: c.icon,
      is_default: true,
    })),
    ...DEFAULT_EXPENSE_CATEGORIES.map((c) => ({
      business_id: businessId,
      name: c.name,
      type: 'expense',
      color: c.color,
      icon: c.icon,
      is_default: true,
    })),
  ];

  assertNoError(
    'seedDefaultCategories:insert',
    await supabase.from('transaction_categories').insert(rows)
  );
}

export async function getOrCreateUserAndBusiness(
  supabase: SupabaseClient,
  uid: string,
  email: string,
  fullName: string,
  photoUrl: string
) {
  try {
    const safeEmail = email || `${uid}@user.local`;
    const safeName = fullName || 'Pemilik Bisnis';

    const existingUsers = assertNoError(
      'getOrCreateUserAndBusiness:findUser',
      await supabase.from('users').select('*').eq('uid', uid).limit(1)
    );

    let userRow = existingUsers?.[0];
    if (!userRow) {
      const insertedRes = await supabase
        .from('users')
        .insert({
          uid,
          email: safeEmail,
          full_name: safeName,
          photo_url: photoUrl || '',
        })
        .select('*')
        .single();

      if (insertedRes.error && insertedRes.error.code === '23505') {
        const retry = assertNoError(
          'getOrCreateUserAndBusiness:retryFindUser',
          await supabase.from('users').select('*').eq('uid', uid).limit(1)
        );
        userRow = retry?.[0];
      } else if (insertedRes.error) {
        wrapDbError('getOrCreateUserAndBusiness:insertUser', insertedRes.error);
      } else {
        userRow = insertedRes.data;
      }
    } else if (userRow.email !== safeEmail) {
      const updatedUser = assertNoError(
        'getOrCreateUserAndBusiness:updateEmail',
        await supabase
          .from('users')
          .update({
            email: safeEmail,
            updated_at: new Date().toISOString(),
          })
          .eq('id', userRow.id)
          .select('*')
          .single()
      );
      userRow = updatedUser;
    }

    const existingBusinesses = assertNoError(
      'getOrCreateUserAndBusiness:findBusiness',
      await supabase.from('businesses').select('*').eq('user_id', userRow.id).limit(1)
    );

    let businessRow = existingBusinesses?.[0];
    if (!businessRow) {
      businessRow = assertNoError(
        'getOrCreateUserAndBusiness:insertBusiness',
        await supabase
          .from('businesses')
          .insert({
            user_id: userRow.id,
            business_name: fullName ? `Usaha ${fullName}` : 'Bisnis Saya',
            business_type: 'UMKM',
            business_category: 'Makanan & Minuman',
            currency: 'IDR',
            timezone: 'Asia/Jakarta',
            onboarding_completed: false,
          })
          .select('*')
          .single()
      );
    }

    await seedDefaultCategories(supabase, Number(businessRow.id));

    return {
      user: mapUserRow(userRow),
      business: sanitizeBusinessRow(businessRow),
    };
  } catch (error) {
    wrapDbError('getOrCreateUserAndBusiness', error);
  }
}

export async function getBusinessProfile(supabase: SupabaseClient, businessId: number) {
  try {
    const rows = assertNoError(
      'getBusinessProfile',
      await supabase.from('businesses').select('*').eq('id', businessId).limit(1)
    );
    return rows?.[0] ? sanitizeBusinessRow(rows[0]) : null;
  } catch (error) {
    wrapDbError('getBusinessProfile', error);
  }
}

export async function getBusinessAiRuntimeConfig(supabase: SupabaseClient, businessId: number) {
  try {
    const rows = assertNoError(
      'getBusinessAiRuntimeConfig',
      await supabase
        .from('businesses')
        .select('ai_provider, ai_base_url, ai_model, ai_api_key_enc')
        .eq('id', businessId)
        .limit(1)
    );
    const row = rows?.[0];
    if (!row) {
      return {
        provider: 'default' as AiProviderId,
        baseUrl: '',
        model: 'gemini-4-hydrogen',
        apiKey: '',
      };
    }
    return {
      provider: isValidAiProviderId(row.ai_provider) ? row.ai_provider : ('default' as AiProviderId),
      baseUrl: String(row.ai_base_url ?? ''),
      model: String(row.ai_model ?? 'gemini-4-hydrogen'),
      apiKey: decryptApiKey(row.ai_api_key_enc),
    };
  } catch (error) {
    wrapDbError('getBusinessAiRuntimeConfig', error);
  }
}

export async function updateBusinessProfile(
  supabase: SupabaseClient,
  businessId: number,
  data: Partial<{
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
    aiProvider: AiProviderId;
    aiBaseUrl: string;
    aiModel: string;
    aiApiKeyEnc: string;
    onboardingCompleted: boolean;
  }>
) {
  try {
    const patch: Record<string, any> = { updated_at: new Date().toISOString() };
    if (data.businessName !== undefined) patch.business_name = data.businessName;
    if (data.businessType !== undefined) patch.business_type = data.businessType;
    if (data.businessCategory !== undefined) patch.business_category = data.businessCategory;
    if (data.description !== undefined) patch.description = data.description;
    if (data.logoUrl !== undefined) patch.logo_url = data.logoUrl;
    if (data.phone !== undefined) patch.phone = data.phone;
    if (data.email !== undefined) patch.email = data.email;
    if (data.address !== undefined) patch.address = data.address;
    if (data.initialBalance !== undefined) patch.initial_balance = data.initialBalance;
    if (data.monthlyRevenueTarget !== undefined) patch.monthly_revenue_target = data.monthlyRevenueTarget;
    if (data.monthlyProfitTarget !== undefined) patch.monthly_profit_target = data.monthlyProfitTarget;
    if (data.startDate !== undefined) patch.start_date = data.startDate;
    if (data.currency !== undefined) patch.currency = data.currency;
    if (data.timezone !== undefined) patch.timezone = data.timezone;
    if (data.defaultReportPeriod !== undefined) patch.default_report_period = data.defaultReportPeriod;
    if (data.recordingMethod !== undefined) patch.recording_method = data.recordingMethod;
    if (data.aiStyle !== undefined) patch.ai_style = data.aiStyle;
    if (data.aiProvider !== undefined) patch.ai_provider = data.aiProvider;
    if (data.aiBaseUrl !== undefined) patch.ai_base_url = data.aiBaseUrl;
    if (data.aiModel !== undefined) patch.ai_model = data.aiModel;
    if (data.aiApiKeyEnc !== undefined) patch.ai_api_key_enc = data.aiApiKeyEnc;
    if (data.onboardingCompleted !== undefined) patch.onboarding_completed = data.onboardingCompleted;

    const rows = assertNoError(
      'updateBusinessProfile',
      await supabase.from('businesses').update(patch).eq('id', businessId).select('*')
    );
    return rows?.[0] ? sanitizeBusinessRow(rows[0]) : null;
  } catch (error) {
    wrapDbError('updateBusinessProfile', error);
  }
}

export async function updateUserProfile(
  supabase: SupabaseClient,
  userId: number,
  data: Partial<{ fullName: string; photoUrl: string; preferredLanguage: string }>
) {
  try {
    const patch: Record<string, any> = { updated_at: new Date().toISOString() };
    if (data.fullName !== undefined) patch.full_name = data.fullName;
    if (data.photoUrl !== undefined) patch.photo_url = data.photoUrl;
    if (data.preferredLanguage !== undefined) patch.preferred_language = data.preferredLanguage;

    const rows = assertNoError(
      'updateUserProfile',
      await supabase.from('users').update(patch).eq('id', userId).select('*')
    );
    return rows?.[0] ? mapUserRow(rows[0]) : null;
  } catch (error) {
    wrapDbError('updateUserProfile', error);
  }
}

export async function listCategories(supabase: SupabaseClient, businessId: number) {
  try {
    const rows = assertNoError(
      'listCategories',
      await supabase
        .from('transaction_categories')
        .select('*')
        .eq('business_id', businessId)
        .order('type', { ascending: true })
        .order('name', { ascending: true })
    );
    return (rows || []).map(mapCategoryRow);
  } catch (error) {
    wrapDbError('listCategories', error);
  }
}

export async function createCategory(
  supabase: SupabaseClient,
  businessId: number,
  data: { name: string; type: 'income' | 'expense'; color?: string; icon?: string }
) {
  try {
    const row = assertNoError(
      'createCategory',
      await supabase
        .from('transaction_categories')
        .insert({
          business_id: businessId,
          name: data.name.trim(),
          type: data.type,
          color: data.color || (data.type === 'income' ? '#166534' : '#64748B'),
          icon: data.icon || 'tag',
          is_default: false,
        })
        .select('*')
        .single()
    );
    return mapCategoryRow(row);
  } catch (error) {
    wrapDbError('createCategory', error);
  }
}

export async function updateCategory(
  supabase: SupabaseClient,
  businessId: number,
  id: number,
  data: { name?: string; color?: string }
) {
  try {
    const patch: Record<string, any> = {};
    if (data.name !== undefined) patch.name = data.name;
    if (data.color !== undefined) patch.color = data.color;

    const rows = assertNoError(
      'updateCategory',
      await supabase
        .from('transaction_categories')
        .update(patch)
        .eq('id', id)
        .eq('business_id', businessId)
        .select('*')
    );
    return rows?.[0] ? mapCategoryRow(rows[0]) : null;
  } catch (error) {
    wrapDbError('updateCategory', error);
  }
}

export async function deleteCategory(supabase: SupabaseClient, businessId: number, id: number) {
  try {
    const rows = assertNoError(
      'deleteCategory',
      await supabase
        .from('transaction_categories')
        .delete()
        .eq('id', id)
        .eq('business_id', businessId)
        .select('*')
    );
    return rows?.[0] ? mapCategoryRow(rows[0]) : null;
  } catch (error) {
    wrapDbError('deleteCategory', error);
  }
}

export async function listTransactions(
  supabase: SupabaseClient,
  businessId: number,
  filters?: {
    search?: string;
    type?: string;
    categoryName?: string;
    paymentMethod?: string;
    startDate?: string;
    endDate?: string;
  }
) {
  try {
    let query = supabase
      .from('transactions')
      .select('*')
      .eq('business_id', businessId);

    if (filters?.type && filters.type !== 'all') {
      query = query.eq('type', filters.type);
    }
    if (filters?.categoryName && filters.categoryName !== 'all') {
      query = query.eq('category_name', filters.categoryName);
    }
    if (filters?.paymentMethod && filters.paymentMethod !== 'all') {
      query = query.eq('payment_method', filters.paymentMethod);
    }
    if (filters?.startDate) {
      query = query.gte('transaction_date', filters.startDate);
    }
    if (filters?.endDate) {
      query = query.lte('transaction_date', filters.endDate);
    }

    const rawRows = assertNoError(
      'listTransactions',
      await query
        .order('transaction_date', { ascending: false })
        .order('id', { ascending: false })
    );

    const rows = (rawRows || []).map(mapTransactionRow);

    if (filters?.search?.trim()) {
      const q = filters.search.trim().toLowerCase();
      return rows.filter(
        (r) =>
          r.description.toLowerCase().includes(q) ||
          r.categoryName.toLowerCase().includes(q) ||
          r.counterparty.toLowerCase().includes(q) ||
          r.notes.toLowerCase().includes(q)
      );
    }

    return rows;
  } catch (error) {
    wrapDbError('listTransactions', error);
  }
}

export async function createTransaction(
  supabase: SupabaseClient,
  businessId: number,
  userId: number,
  data: {
    type: 'income' | 'expense' | 'transfer';
    categoryId?: number | null;
    categoryName: string;
    description: string;
    amount: number;
    transactionDate: string;
    paymentMethod: string;
    productId?: number | null;
    counterparty?: string;
    referenceNumber?: string;
    attachmentUrl?: string;
    notes?: string;
    status?: string;
    saleId?: number | null;
  }
) {
  try {
    const row = assertNoError(
      'createTransaction',
      await supabase
        .from('transactions')
        .insert({
          business_id: businessId,
          user_id: userId,
          type: data.type,
          category_id: data.categoryId ?? null,
          category_name: data.categoryName || 'Lainnya',
          description: data.description.trim(),
          amount: Math.round(data.amount),
          transaction_date: data.transactionDate,
          payment_method: data.paymentMethod || 'Tunai',
          product_id: data.productId ?? null,
          counterparty: data.counterparty ?? '',
          reference_number: data.referenceNumber ?? '',
          attachment_url: data.attachmentUrl ?? '',
          notes: data.notes ?? '',
          status: data.status || 'completed',
          sale_id: data.saleId ?? null,
        })
        .select('*')
        .single()
    );
    return mapTransactionRow(row);
  } catch (error) {
    wrapDbError('createTransaction', error);
  }
}

export async function updateTransaction(
  supabase: SupabaseClient,
  businessId: number,
  id: number,
  data: Partial<{
    type: 'income' | 'expense' | 'transfer';
    categoryId: number | null;
    categoryName: string;
    description: string;
    amount: number;
    transactionDate: string;
    paymentMethod: string;
    productId: number | null;
    counterparty: string;
    notes: string;
    status: string;
  }>
) {
  try {
    const patch: Record<string, any> = { updated_at: new Date().toISOString() };
    if (data.type !== undefined) patch.type = data.type;
    if (data.categoryId !== undefined) patch.category_id = data.categoryId;
    if (data.categoryName !== undefined) patch.category_name = data.categoryName;
    if (data.description !== undefined) patch.description = data.description;
    if (data.amount !== undefined) patch.amount = Math.round(data.amount);
    if (data.transactionDate !== undefined) patch.transaction_date = data.transactionDate;
    if (data.paymentMethod !== undefined) patch.payment_method = data.paymentMethod;
    if (data.productId !== undefined) patch.product_id = data.productId;
    if (data.counterparty !== undefined) patch.counterparty = data.counterparty;
    if (data.notes !== undefined) patch.notes = data.notes;
    if (data.status !== undefined) patch.status = data.status;

    const rows = assertNoError(
      'updateTransaction',
      await supabase
        .from('transactions')
        .update(patch)
        .eq('id', id)
        .eq('business_id', businessId)
        .select('*')
    );
    return rows?.[0] ? mapTransactionRow(rows[0]) : null;
  } catch (error) {
    wrapDbError('updateTransaction', error);
  }
}

export async function deleteTransaction(supabase: SupabaseClient, businessId: number, id: number) {
  try {
    const rows = assertNoError(
      'deleteTransaction',
      await supabase
        .from('transactions')
        .delete()
        .eq('id', id)
        .eq('business_id', businessId)
        .select('*')
    );
    return rows?.[0] ? mapTransactionRow(rows[0]) : null;
  } catch (error) {
    wrapDbError('deleteTransaction', error);
  }
}

export async function listProductsWithStats(
  supabase: SupabaseClient,
  businessId: number,
  startDate?: string,
  endDate?: string
) {
  try {
    const productRows = assertNoError(
      'listProductsWithStats:products',
      await supabase
        .from('products')
        .select('*')
        .eq('business_id', businessId)
        .order('created_at', { ascending: false })
    );

    let saleQuery = supabase
      .from('sales')
      .select('id')
      .eq('business_id', businessId)
      .neq('payment_status', 'cancelled');

    if (startDate) saleQuery = saleQuery.gte('sale_date', startDate);
    if (endDate) saleQuery = saleQuery.lte('sale_date', endDate);

    const saleRows = assertNoError('listProductsWithStats:sales', await saleQuery);
    const saleIds = (saleRows || []).map((s: any) => Number(s.id));

    const statsByProduct = new Map<
      number,
      { qty: number; revenue: number; cost: number; profit: number }
    >();

    if (saleIds.length > 0) {
      const items = assertNoError(
        'listProductsWithStats:saleItems',
        await supabase.from('sale_items').select('*').in('sale_id', saleIds)
      );

      for (const raw of items || []) {
        const item = mapSaleItemRow(raw);
        if (!item.productId) continue;
        const curr = statsByProduct.get(item.productId) ?? {
          qty: 0,
          revenue: 0,
          cost: 0,
          profit: 0,
        };
        curr.qty += item.quantity;
        curr.revenue += item.total;
        curr.cost += item.unitCostSnapshot * item.quantity;
        curr.profit += item.profit;
        statsByProduct.set(item.productId, curr);
      }
    }

    return (productRows || []).map((raw: any) => {
      const p = mapProductRow(raw);
      const st = statsByProduct.get(p.id) ?? { qty: 0, revenue: 0, cost: 0, profit: 0 };
      const unitMargin =
        p.sellingPrice > 0
          ? Number((((p.sellingPrice - p.currentCost) / p.sellingPrice) * 100).toFixed(1))
          : 0;
      const realizedMargin =
        st.revenue > 0 ? Number(((st.profit / st.revenue) * 100).toFixed(1)) : unitMargin;

      return {
        ...p,
        totalQuantitySold: st.qty,
        totalRevenue: st.revenue,
        totalCost: st.cost,
        grossProfit: st.profit,
        profitMargin: realizedMargin,
      };
    });
  } catch (error) {
    wrapDbError('listProductsWithStats', error);
  }
}

export async function createProduct(
  supabase: SupabaseClient,
  businessId: number,
  data: {
    name: string;
    sku?: string;
    category?: string;
    productType?: string;
    description?: string;
    imageUrl?: string;
    sellingPrice: number;
    currentCost: number;
    unit?: string;
    stock?: number;
    isActive?: boolean;
  }
) {
  try {
    const row = assertNoError(
      'createProduct',
      await supabase
        .from('products')
        .insert({
          business_id: businessId,
          name: data.name.trim(),
          sku: data.sku ?? '',
          category: data.category || 'Umum',
          product_type: data.productType || 'physical',
          description: data.description ?? '',
          image_url: data.imageUrl ?? '',
          selling_price: Math.round(data.sellingPrice || 0),
          current_cost: Math.round(data.currentCost || 0),
          unit: data.unit || 'pcs',
          stock: Math.round(data.stock || 0),
          is_active: data.isActive ?? true,
        })
        .select('*')
        .single()
    );
    return mapProductRow(row);
  } catch (error) {
    wrapDbError('createProduct', error);
  }
}

export async function updateProduct(
  supabase: SupabaseClient,
  businessId: number,
  id: number,
  data: Partial<{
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
  }>
) {
  try {
    const patch: Record<string, any> = { updated_at: new Date().toISOString() };
    if (data.name !== undefined) patch.name = data.name;
    if (data.sku !== undefined) patch.sku = data.sku;
    if (data.category !== undefined) patch.category = data.category;
    if (data.productType !== undefined) patch.product_type = data.productType;
    if (data.description !== undefined) patch.description = data.description;
    if (data.imageUrl !== undefined) patch.image_url = data.imageUrl;
    if (data.sellingPrice !== undefined) patch.selling_price = Math.round(data.sellingPrice);
    if (data.currentCost !== undefined) patch.current_cost = Math.round(data.currentCost);
    if (data.unit !== undefined) patch.unit = data.unit;
    if (data.stock !== undefined) patch.stock = data.stock;
    if (data.isActive !== undefined) patch.is_active = data.isActive;

    const rows = assertNoError(
      'updateProduct',
      await supabase
        .from('products')
        .update(patch)
        .eq('id', id)
        .eq('business_id', businessId)
        .select('*')
    );
    return rows?.[0] ? mapProductRow(rows[0]) : null;
  } catch (error) {
    wrapDbError('updateProduct', error);
  }
}

export async function deleteProduct(supabase: SupabaseClient, businessId: number, id: number) {
  try {
    const rows = assertNoError(
      'deleteProduct',
      await supabase
        .from('products')
        .delete()
        .eq('id', id)
        .eq('business_id', businessId)
        .select('*')
    );
    return rows?.[0] ? mapProductRow(rows[0]) : null;
  } catch (error) {
    wrapDbError('deleteProduct', error);
  }
}

export async function listSales(
  supabase: SupabaseClient,
  businessId: number,
  startDate?: string,
  endDate?: string
) {
  try {
    let query = supabase.from('sales').select('*').eq('business_id', businessId);
    if (startDate) query = query.gte('sale_date', startDate);
    if (endDate) query = query.lte('sale_date', endDate);

    const saleRows = assertNoError(
      'listSales:sales',
      await query.order('sale_date', { ascending: false }).order('id', { ascending: false })
    );

    if (!saleRows || saleRows.length === 0) return [];

    const saleIds = saleRows.map((s: any) => Number(s.id));
    const itemRows = assertNoError(
      'listSales:items',
      await supabase.from('sale_items').select('*').in('sale_id', saleIds)
    );

    const itemsBySale = new Map<number, any[]>();
    for (const rawItem of itemRows || []) {
      const mapped = mapSaleItemRow(rawItem);
      const list = itemsBySale.get(mapped.saleId!) ?? [];
      list.push(mapped);
      itemsBySale.set(mapped.saleId!, list);
    }

    return saleRows.map((s: any) => mapSaleRow(s, itemsBySale.get(Number(s.id)) ?? []));
  } catch (error) {
    wrapDbError('listSales', error);
  }
}

export async function createSale(
  supabase: SupabaseClient,
  businessId: number,
  userId: number,
  data: {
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
  try {
    const productIds = data.items
      .map((i) => i.productId)
      .filter((id): id is number => id !== null && id !== undefined);

    const dbProducts =
      productIds.length > 0
        ? (
            assertNoError(
              'createSale:products',
              await supabase
                .from('products')
                .select('*')
                .eq('business_id', businessId)
                .in('id', productIds)
            ) || []
          ).map(mapProductRow)
        : [];

    const productMap = new Map(dbProducts.map((p) => [p.id, p]));

    let subtotal = 0;
    let costTotal = 0;
    const preparedItems = data.items.map((item) => {
      const prod = item.productId ? productMap.get(item.productId) : undefined;
      const qty = Math.max(1, Math.round(item.quantity));
      const unitPrice = Math.max(0, Math.round(item.unitPrice));
      const unitCostSnapshot = prod ? prod.currentCost : Math.max(0, Math.round(item.unitCost ?? 0));
      const lineDiscount = Math.max(0, Math.round(item.discount ?? 0));
      const lineTotal = Math.max(0, qty * unitPrice - lineDiscount);
      const lineCost = qty * unitCostSnapshot;
      const lineProfit = lineTotal - lineCost;

      subtotal += lineTotal;
      costTotal += lineCost;

      return {
        productId: prod ? prod.id : null,
        productNameSnapshot: prod ? prod.name : item.productName,
        quantity: qty,
        unitPrice,
        unitCostSnapshot,
        discount: lineDiscount,
        total: lineTotal,
        profit: lineProfit,
      };
    });

    const orderDiscount = Math.max(0, Math.round(data.discount ?? 0));
    const total = Math.max(0, subtotal - orderDiscount);
    const profitTotal = total - costTotal;
    const saleNumber = `INV-${data.saleDate.replace(/-/g, '')}-${Math.floor(1000 + Math.random() * 9000)}`;

    const createdSaleRow = assertNoError(
      'createSale:insertSale',
      await supabase
        .from('sales')
        .insert({
          business_id: businessId,
          sale_number: saleNumber,
          customer_name: data.customerName ?? '',
          sale_date: data.saleDate,
          subtotal,
          discount: orderDiscount,
          total,
          cost_total: costTotal,
          profit_total: profitTotal,
          payment_status: data.paymentStatus || 'paid',
          payment_method: data.paymentMethod || 'Tunai',
          notes: data.notes ?? '',
        })
        .select('*')
        .single()
    );

    const createdSaleId = Number(createdSaleRow.id);

    if (preparedItems.length > 0) {
      assertNoError(
        'createSale:insertItems',
        await supabase.from('sale_items').insert(
          preparedItems.map((it) => ({
            sale_id: createdSaleId,
            product_id: it.productId,
            product_name_snapshot: it.productNameSnapshot,
            quantity: it.quantity,
            unit_price: it.unitPrice,
            unit_cost_snapshot: it.unitCostSnapshot,
            discount: it.discount,
            total: it.total,
            profit: it.profit,
          }))
        )
      );
    }

    for (const it of preparedItems) {
      if (it.productId) {
        const prod = productMap.get(it.productId);
        if (prod && prod.stock > 0) {
          assertNoError(
            'createSale:updateStock',
            await supabase
              .from('products')
              .update({
                stock: Math.max(0, prod.stock - it.quantity),
                updated_at: new Date().toISOString(),
              })
              .eq('id', prod.id)
              .eq('business_id', businessId)
          );
        }
      }
    }

    if (data.paymentStatus === 'paid' && total > 0) {
      await createTransaction(supabase, businessId, userId, {
        type: 'income',
        categoryName: 'Penjualan Produk',
        description: `Penjualan ${saleNumber}${data.customerName ? ` (${data.customerName})` : ''}`,
        amount: total,
        transactionDate: data.saleDate,
        paymentMethod: data.paymentMethod || 'Tunai',
        counterparty: data.customerName ?? '',
        referenceNumber: saleNumber,
        notes: data.notes ?? '',
        saleId: createdSaleId,
      });
    } else if ((data.paymentStatus === 'unpaid' || data.paymentStatus === 'partial') && total > 0) {
      assertNoError(
        'createSale:insertReceivable',
        await supabase.from('receivables').insert({
          business_id: businessId,
          customer_name: data.customerName || 'Pelanggan',
          amount: total,
          paid_amount: 0,
          outstanding_amount: total,
          transaction_date: data.saleDate,
          due_date: addDaysISO(data.saleDate, 14),
          status: 'unpaid',
          notes: `Tagihan dari penjualan ${saleNumber}`,
        })
      );
    }

    return mapSaleRow(createdSaleRow, preparedItems);
  } catch (error) {
    wrapDbError('createSale', error);
  }
}

export async function updateSaleStatus(
  supabase: SupabaseClient,
  businessId: number,
  userId: number,
  saleId: number,
  paymentStatus: 'paid' | 'unpaid' | 'partial' | 'cancelled'
) {
  try {
    const existing = assertNoError(
      'updateSaleStatus:find',
      await supabase
        .from('sales')
        .select('*')
        .eq('id', saleId)
        .eq('business_id', businessId)
        .limit(1)
    );
    const sale = existing?.[0];
    if (!sale) return null;

    const updated = assertNoError(
      'updateSaleStatus:update',
      await supabase
        .from('sales')
        .update({ payment_status: paymentStatus, updated_at: new Date().toISOString() })
        .eq('id', saleId)
        .eq('business_id', businessId)
        .select('*')
    );

    if (paymentStatus === 'paid' && sale.payment_status !== 'paid') {
      const linkedTx = assertNoError(
        'updateSaleStatus:findTx',
        await supabase
          .from('transactions')
          .select('id')
          .eq('business_id', businessId)
          .eq('sale_id', sale.id)
          .limit(1)
      );
      if ((!linkedTx || linkedTx.length === 0) && Number(sale.total) > 0) {
        await createTransaction(supabase, businessId, userId, {
          type: 'income',
          categoryName: 'Penjualan Produk',
          description: `Pelunasan ${sale.sale_number}`,
          amount: Number(sale.total),
          transactionDate: getTodayJakartaISO(),
          paymentMethod: String(sale.payment_method || 'Tunai'),
          counterparty: String(sale.customer_name || ''),
          referenceNumber: String(sale.sale_number || ''),
          saleId: Number(sale.id),
        });
      }
    }

    return updated?.[0] ? mapSaleRow(updated[0]) : null;
  } catch (error) {
    wrapDbError('updateSaleStatus', error);
  }
}

export async function deleteSale(supabase: SupabaseClient, businessId: number, id: number) {
  try {
    assertNoError(
      'deleteSale:deleteLinkedTx',
      await supabase
        .from('transactions')
        .delete()
        .eq('business_id', businessId)
        .eq('sale_id', id)
    );

    const rows = assertNoError(
      'deleteSale:deleteSale',
      await supabase
        .from('sales')
        .delete()
        .eq('id', id)
        .eq('business_id', businessId)
        .select('*')
    );
    return rows?.[0] ? mapSaleRow(rows[0]) : null;
  } catch (error) {
    wrapDbError('deleteSale', error);
  }
}

export async function listRecurringExpenses(supabase: SupabaseClient, businessId: number) {
  try {
    const rows = assertNoError(
      'listRecurringExpenses',
      await supabase
        .from('recurring_expenses')
        .select('*')
        .eq('business_id', businessId)
        .order('created_at', { ascending: false })
    );
    return (rows || []).map(mapRecurringRow);
  } catch (error) {
    wrapDbError('listRecurringExpenses', error);
  }
}

export async function createRecurringExpense(
  supabase: SupabaseClient,
  businessId: number,
  data: {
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
  try {
    const row = assertNoError(
      'createRecurringExpense',
      await supabase
        .from('recurring_expenses')
        .insert({
          business_id: businessId,
          expense_name: data.expenseName.trim(),
          category_name: data.categoryName || 'Operasional',
          vendor: data.vendor ?? '',
          amount: Math.round(data.amount),
          frequency: data.frequency || 'monthly',
          payment_method: data.paymentMethod || 'Transfer Bank',
          next_run_date: data.nextRunDate,
          is_active: true,
          notes: data.notes ?? '',
        })
        .select('*')
        .single()
    );
    return mapRecurringRow(row);
  } catch (error) {
    wrapDbError('createRecurringExpense', error);
  }
}

export async function deleteRecurringExpense(
  supabase: SupabaseClient,
  businessId: number,
  id: number
) {
  try {
    const rows = assertNoError(
      'deleteRecurringExpense',
      await supabase
        .from('recurring_expenses')
        .delete()
        .eq('id', id)
        .eq('business_id', businessId)
        .select('*')
    );
    return rows?.[0] ? mapRecurringRow(rows[0]) : null;
  } catch (error) {
    wrapDbError('deleteRecurringExpense', error);
  }
}

export async function processRecurringExpenses(
  supabase: SupabaseClient,
  businessId: number,
  userId: number
) {
  try {
    const today = getTodayJakartaISO();
    const active = assertNoError(
      'processRecurringExpenses:list',
      await supabase
        .from('recurring_expenses')
        .select('*')
        .eq('business_id', businessId)
        .eq('is_active', true)
    );

    let generatedCount = 0;
    for (const rec of active || []) {
      if (rec.next_run_date <= today && rec.last_generated_date !== rec.next_run_date) {
        await createTransaction(supabase, businessId, userId, {
          type: 'expense',
          categoryName: String(rec.category_name || 'Operasional'),
          description: `${rec.expense_name} (Pengeluaran Berulang)`,
          amount: Number(rec.amount),
          transactionDate: String(rec.next_run_date),
          paymentMethod: String(rec.payment_method || 'Transfer Bank'),
          counterparty: String(rec.vendor ?? ''),
          referenceNumber: `REC-${rec.id}-${rec.next_run_date}`,
          notes: String(rec.notes ?? ''),
        });

        let nextDate = addDaysISO(rec.next_run_date, 30);
        if (rec.frequency === 'daily') nextDate = addDaysISO(rec.next_run_date, 1);
        else if (rec.frequency === 'weekly') nextDate = addDaysISO(rec.next_run_date, 7);

        assertNoError(
          'processRecurringExpenses:update',
          await supabase
            .from('recurring_expenses')
            .update({
              last_generated_date: rec.next_run_date,
              next_run_date: nextDate,
            })
            .eq('id', rec.id)
        );
        generatedCount++;
      }
    }
    return { generatedCount };
  } catch (error) {
    wrapDbError('processRecurringExpenses', error);
  }
}

export async function listHppCalculations(supabase: SupabaseClient, businessId: number) {
  try {
    const calcs = assertNoError(
      'listHppCalculations:calcs',
      await supabase
        .from('hpp_calculations')
        .select('*')
        .eq('business_id', businessId)
        .order('updated_at', { ascending: false })
    );

    if (!calcs || calcs.length === 0) return [];
    const calcIds = calcs.map((c: any) => Number(c.id));

    const items = assertNoError(
      'listHppCalculations:items',
      await supabase.from('hpp_items').select('*').in('calculation_id', calcIds)
    );
    const history = assertNoError(
      'listHppCalculations:history',
      await supabase
        .from('hpp_history')
        .select('*')
        .in('calculation_id', calcIds)
        .order('created_at', { ascending: false })
    );

    return calcs.map((c: any) => ({
      id: Number(c.id),
      businessId: Number(c.business_id),
      productId: c.product_id !== null && c.product_id !== undefined ? Number(c.product_id) : null,
      calculationName: String(c.calculation_name || ''),
      productionQuantity: Number(c.production_quantity || 1),
      materialsCost: Number(c.materials_cost || 0),
      packagingCost: Number(c.packaging_cost || 0),
      laborCost: Number(c.labor_cost || 0),
      operationalCost: Number(c.operational_cost || 0),
      otherCost: Number(c.other_cost || 0),
      totalCost: Number(c.total_cost || 0),
      costPerUnit: Number(c.cost_per_unit || 0),
      updatedAt: c.updated_at ? String(c.updated_at) : undefined,
      items: (items || [])
        .filter((it: any) => Number(it.calculation_id) === Number(c.id))
        .map((it: any) => ({
          id: Number(it.id),
          itemName: String(it.item_name || ''),
          quantity: Number(it.quantity),
          unit: String(it.unit || 'gram'),
          unitPrice: Number(it.unit_price || 0),
          totalCost: Number(it.total_cost || 0),
          costType: String(it.cost_type || 'material'),
        })),
      history: (history || [])
        .filter((h: any) => Number(h.calculation_id) === Number(c.id))
        .map((h: any) => ({
          id: Number(h.id),
          previousCostPerUnit: Number(h.previous_cost_per_unit || 0),
          newCostPerUnit: Number(h.new_cost_per_unit || 0),
          changeNote: String(h.change_note || ''),
          createdAt: String(h.created_at),
        })),
    }));
  } catch (error) {
    wrapDbError('listHppCalculations', error);
  }
}

export async function saveHppCalculation(
  supabase: SupabaseClient,
  businessId: number,
  data: {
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
) {
  try {
    const summary = calculateHPP({
      productionQuantity: data.productionQuantity,
      items: data.items.map((i) => ({ quantity: i.quantity, unitPrice: i.unitPrice })),
      packagingCost: data.packagingCost,
      laborCost: data.laborCost,
      operationalCost: data.operationalCost,
      otherCost: data.otherCost,
    });

    let calcId = data.id;
    let previousCostPerUnit = 0;

    if (calcId) {
      const existing = assertNoError(
        'saveHppCalculation:find',
        await supabase
          .from('hpp_calculations')
          .select('*')
          .eq('id', calcId)
          .eq('business_id', businessId)
          .limit(1)
      );
      if (existing?.[0]) {
        previousCostPerUnit = Number(existing[0].cost_per_unit || 0);
        assertNoError(
          'saveHppCalculation:update',
          await supabase
            .from('hpp_calculations')
            .update({
              product_id: data.productId ?? null,
              calculation_name: data.calculationName.trim(),
              production_quantity: summary.productionQuantity,
              materials_cost: summary.materialsCost,
              packaging_cost: summary.packagingCost,
              labor_cost: summary.laborCost,
              operational_cost: summary.operationalCost,
              other_cost: summary.otherCost,
              total_cost: summary.totalCost,
              cost_per_unit: summary.costPerUnit,
              updated_at: new Date().toISOString(),
            })
            .eq('id', calcId)
        );

        assertNoError(
          'saveHppCalculation:clearItems',
          await supabase.from('hpp_items').delete().eq('calculation_id', calcId)
        );
      } else {
        calcId = undefined;
      }
    }

    if (!calcId) {
      const inserted = assertNoError(
        'saveHppCalculation:insert',
        await supabase
          .from('hpp_calculations')
          .insert({
            business_id: businessId,
            product_id: data.productId ?? null,
            calculation_name: data.calculationName.trim(),
            production_quantity: summary.productionQuantity,
            materials_cost: summary.materialsCost,
            packaging_cost: summary.packagingCost,
            labor_cost: summary.laborCost,
            operational_cost: summary.operationalCost,
            other_cost: summary.otherCost,
            total_cost: summary.totalCost,
            cost_per_unit: summary.costPerUnit,
          })
          .select('*')
          .single()
      );
      calcId = Number(inserted.id);
    }

    if (data.items.length > 0) {
      assertNoError(
        'saveHppCalculation:insertItems',
        await supabase.from('hpp_items').insert(
          data.items.map((it) => ({
            calculation_id: calcId!,
            item_name: it.itemName.trim(),
            quantity: Number(it.quantity),
            unit: it.unit || 'gram',
            unit_price: Math.round(it.unitPrice || 0),
            total_cost: Math.round((Number(it.quantity) || 0) * (Number(it.unitPrice) || 0)),
            cost_type: it.costType || 'material',
          }))
        )
      );
    }

    if (previousCostPerUnit !== summary.costPerUnit || !data.id) {
      assertNoError(
        'saveHppCalculation:insertHistory',
        await supabase.from('hpp_history').insert({
          business_id: businessId,
          calculation_id: calcId,
          product_id: data.productId ?? null,
          previous_cost_per_unit: previousCostPerUnit,
          new_cost_per_unit: summary.costPerUnit,
          change_note:
            data.changeNote ||
            (data.id ? 'Pembaruan komponen biaya HPP' : 'Perhitungan HPP awal disimpan'),
        })
      );
    }

    if (data.syncProductCost && data.productId) {
      assertNoError(
        'saveHppCalculation:syncProduct',
        await supabase
          .from('products')
          .update({ current_cost: summary.costPerUnit, updated_at: new Date().toISOString() })
          .eq('id', data.productId)
          .eq('business_id', businessId)
      );
    }

    const all = await listHppCalculations(supabase, businessId);
    return all.find((c) => c.id === calcId) ?? null;
  } catch (error) {
    wrapDbError('saveHppCalculation', error);
  }
}

export async function deleteHppCalculation(
  supabase: SupabaseClient,
  businessId: number,
  id: number
) {
  try {
    const rows = assertNoError(
      'deleteHppCalculation',
      await supabase
        .from('hpp_calculations')
        .delete()
        .eq('id', id)
        .eq('business_id', businessId)
        .select('*')
    );
    return rows?.[0] ?? null;
  } catch (error) {
    wrapDbError('deleteHppCalculation', error);
  }
}

export async function listDebts(
  supabase: SupabaseClient,
  businessId: number,
  kind: 'receivable' | 'payable'
) {
  try {
    const today = getTodayJakartaISO();
    const table = kind === 'receivable' ? 'receivables' : 'payables';
    const rows = assertNoError(
      `listDebts:${kind}`,
      await supabase
        .from(table)
        .select('*')
        .eq('business_id', businessId)
        .order('created_at', { ascending: false })
    );

    const ids = (rows || []).map((r: any) => Number(r.id));
    let payments: any[] = [];
    if (ids.length > 0) {
      const col = kind === 'receivable' ? 'receivable_id' : 'payable_id';
      payments =
        assertNoError(
          `listDebts:${kind}:payments`,
          await supabase
            .from('payment_records')
            .select('*')
            .eq('business_id', businessId)
            .in(col, ids)
            .order('payment_date', { ascending: false })
        ) || [];
    }

    return (rows || []).map((r: any) => {
      const outstanding = Number(r.outstanding_amount || 0);
      let computedStatus = String(r.status || 'unpaid');
      if (outstanding > 0 && String(r.due_date) < today && computedStatus !== 'paid') {
        computedStatus = 'overdue';
      }
      const rid = Number(r.id);
      return {
        id: rid,
        businessId: Number(r.business_id),
        partyName: kind === 'receivable' ? String(r.customer_name || '') : String(r.vendor_name || ''),
        contact: kind === 'receivable' ? String(r.customer_contact || '') : '',
        amount: Number(r.amount || 0),
        paidAmount: Number(r.paid_amount || 0),
        outstandingAmount: outstanding,
        transactionDate: String(r.transaction_date || ''),
        dueDate: String(r.due_date || ''),
        status: computedStatus as 'unpaid' | 'partial' | 'paid' | 'overdue',
        notes: String(r.notes || ''),
        payments: (payments || [])
          .filter((p: any) =>
            kind === 'receivable' ? Number(p.receivable_id) === rid : Number(p.payable_id) === rid
          )
          .map((p: any) => ({
            id: Number(p.id),
            amount: Number(p.amount || 0),
            paymentDate: String(p.payment_date || ''),
            paymentMethod: String(p.payment_method || 'Transfer Bank'),
            notes: String(p.notes || ''),
          })),
      };
    });
  } catch (error) {
    wrapDbError(`listDebts:${kind}`, error);
  }
}

export async function createDebt(
  supabase: SupabaseClient,
  businessId: number,
  kind: 'receivable' | 'payable',
  data: {
    partyName: string;
    contact?: string;
    amount: number;
    transactionDate: string;
    dueDate: string;
    notes?: string;
  }
) {
  try {
    const amt = Math.round(data.amount);
    const status = data.dueDate < getTodayJakartaISO() ? 'overdue' : 'unpaid';
    if (kind === 'receivable') {
      return assertNoError(
        'createDebt:receivable',
        await supabase
          .from('receivables')
          .insert({
            business_id: businessId,
            customer_name: data.partyName.trim(),
            customer_contact: data.contact ?? '',
            amount: amt,
            paid_amount: 0,
            outstanding_amount: amt,
            transaction_date: data.transactionDate,
            due_date: data.dueDate,
            status,
            notes: data.notes ?? '',
          })
          .select('*')
          .single()
      );
    } else {
      return assertNoError(
        'createDebt:payable',
        await supabase
          .from('payables')
          .insert({
            business_id: businessId,
            vendor_name: data.partyName.trim(),
            amount: amt,
            paid_amount: 0,
            outstanding_amount: amt,
            transaction_date: data.transactionDate,
            due_date: data.dueDate,
            status,
            notes: data.notes ?? '',
          })
          .select('*')
          .single()
      );
    }
  } catch (error) {
    wrapDbError(`createDebt:${kind}`, error);
  }
}

export async function recordDebtPayment(
  supabase: SupabaseClient,
  businessId: number,
  userId: number,
  kind: 'receivable' | 'payable',
  id: number,
  data: {
    amount: number;
    paymentDate: string;
    paymentMethod: string;
    notes?: string;
    recordCashTransaction?: boolean;
  }
) {
  try {
    const payAmt = Math.max(1, Math.round(data.amount));
    const table = kind === 'receivable' ? 'receivables' : 'payables';

    const rows = assertNoError(
      `recordDebtPayment:${kind}:find`,
      await supabase
        .from(table)
        .select('*')
        .eq('id', id)
        .eq('business_id', businessId)
        .limit(1)
    );
    const record = rows?.[0];
    if (!record) return null;

    const applied = Math.min(payAmt, Number(record.outstanding_amount || 0));
    const newPaid = Number(record.paid_amount || 0) + applied;
    const newOut = Math.max(0, Number(record.amount || 0) - newPaid);
    const newStatus = newOut === 0 ? 'paid' : 'partial';

    assertNoError(
      `recordDebtPayment:${kind}:insertPayment`,
      await supabase.from('payment_records').insert({
        business_id: businessId,
        receivable_id: kind === 'receivable' ? record.id : null,
        payable_id: kind === 'payable' ? record.id : null,
        amount: applied,
        payment_date: data.paymentDate,
        payment_method: data.paymentMethod || 'Transfer Bank',
        notes: data.notes ?? '',
      })
    );

    const updated = assertNoError(
      `recordDebtPayment:${kind}:update`,
      await supabase
        .from(table)
        .update({
          paid_amount: newPaid,
          outstanding_amount: newOut,
          status: newStatus,
          updated_at: new Date().toISOString(),
        })
        .eq('id', record.id)
        .select('*')
    );

    if (data.recordCashTransaction !== false && applied > 0) {
      const partyName =
        kind === 'receivable' ? String(record.customer_name) : String(record.vendor_name);
      await createTransaction(supabase, businessId, userId, {
        type: kind === 'receivable' ? 'income' : 'expense',
        categoryName: kind === 'receivable' ? 'Pendapatan Lainnya' : 'Operasional',
        description: `${kind === 'receivable' ? 'Pembayaran Piutang' : 'Pembayaran Hutang'}: ${partyName}`,
        amount: applied,
        transactionDate: data.paymentDate,
        paymentMethod: data.paymentMethod || 'Transfer Bank',
        counterparty: partyName,
        notes: data.notes ?? '',
      });
    }

    return updated?.[0] ?? null;
  } catch (error) {
    wrapDbError(`recordDebtPayment:${kind}`, error);
  }
}

export async function deleteDebt(
  supabase: SupabaseClient,
  businessId: number,
  kind: 'receivable' | 'payable',
  id: number
) {
  try {
    const table = kind === 'receivable' ? 'receivables' : 'payables';
    const rows = assertNoError(
      `deleteDebt:${kind}`,
      await supabase
        .from(table)
        .delete()
        .eq('id', id)
        .eq('business_id', businessId)
        .select('*')
    );
    return rows?.[0] ?? null;
  } catch (error) {
    wrapDbError(`deleteDebt:${kind}`, error);
  }
}

export async function getDashboardSummary(
  supabase: SupabaseClient,
  businessId: number,
  startDate: string,
  endDate: string
): Promise<DashboardSummary> {
  try {
    const business = await getBusinessProfile(supabase, businessId);
    const initialBalance = business?.initialBalance ?? 0;

    const startMs = new Date(`${startDate}T00:00:00Z`).getTime();
    const endMs = new Date(`${endDate}T00:00:00Z`).getTime();
    const diffDays = Math.max(1, Math.round((endMs - startMs) / (1000 * 60 * 60 * 24)) + 1);
    const prevEndDate = addDaysISO(startDate, -1);
    const prevStartDate = addDaysISO(prevEndDate, -(diffDays - 1));

    const [rawTx, rawSales, allCategories, productPerformance, recRows, payRows] = await Promise.all([
      supabase
        .from('transactions')
        .select('*')
        .eq('business_id', businessId)
        .order('transaction_date', { ascending: false })
        .order('id', { ascending: false })
        .then((res) => assertNoError('getDashboardSummary:tx', res)),
      supabase
        .from('sales')
        .select('*')
        .eq('business_id', businessId)
        .neq('payment_status', 'cancelled')
        .then((res) => assertNoError('getDashboardSummary:sales', res)),
      listCategories(supabase, businessId),
      listProductsWithStats(supabase, businessId, startDate, endDate),
      supabase
        .from('receivables')
        .select('id, outstanding_amount, due_date')
        .eq('business_id', businessId)
        .then((res) => assertNoError('getDashboardSummary:receivables', res)),
      supabase
        .from('payables')
        .select('id, outstanding_amount, due_date')
        .eq('business_id', businessId)
        .then((res) => assertNoError('getDashboardSummary:payables', res)),
    ]);

    const allTx = (rawTx || []).map(mapTransactionRow);
    const allSales = (rawSales || []).map((s: any) => mapSaleRow(s));
    const catColorMap = new Map(allCategories.map((c) => [c.name, c.color]));

    const inPeriod = (d: string) => d >= startDate && d <= endDate;
    const inPrevPeriod = (d: string) => d >= prevStartDate && d <= prevEndDate;

    let cashInAll = 0;
    let cashOutAll = 0;
    let cashInPeriod = 0;
    let cashOutPeriod = 0;

    for (const tx of allTx) {
      if (tx.transactionDate <= endDate) {
        if (tx.type === 'income') cashInAll += tx.amount;
        else if (tx.type === 'expense') cashOutAll += tx.amount;
      }
      if (inPeriod(tx.transactionDate)) {
        if (tx.type === 'income') cashInPeriod += tx.amount;
        else if (tx.type === 'expense') cashOutPeriod += tx.amount;
      }
    }
    const cashBalance = initialBalance + cashInAll - cashOutAll;

    const calcRevenueAndExpense = (rangeFn: (d: string) => boolean) => {
      let directIncome = 0;
      let expense = 0;
      for (const tx of allTx) {
        if (!rangeFn(tx.transactionDate)) continue;
        if (tx.type === 'income' && !tx.saleId) directIncome += tx.amount;
        else if (tx.type === 'expense') expense += tx.amount;
      }
      let salesRev = 0;
      let cogs = 0;
      for (const s of allSales) {
        if (!rangeFn(s.saleDate)) continue;
        salesRev += s.total;
        cogs += s.costTotal;
      }
      const totalRevenue = directIncome + salesRev;
      const grossProfit = totalRevenue - cogs;
      const estimatedProfit = totalRevenue - expense;
      return { totalRevenue, expense, cogs, grossProfit, estimatedProfit };
    };

    const curr = calcRevenueAndExpense(inPeriod);
    const prev = calcRevenueAndExpense(inPrevPeriod);

    const pctChange = (c: number, p: number) => {
      if (p === 0) return c === 0 ? 0 : null;
      return Number((((c - p) / Math.abs(p)) * 100).toFixed(1));
    };

    const chartMap = new Map<string, { revenue: number; expense: number }>();
    if (diffDays <= 45) {
      for (let i = 0; i < diffDays; i++) {
        const d = addDaysISO(startDate, i);
        chartMap.set(d, { revenue: 0, expense: 0 });
      }
      for (const tx of allTx) {
        if (!inPeriod(tx.transactionDate)) continue;
        const bucket = chartMap.get(tx.transactionDate);
        if (!bucket) continue;
        if (tx.type === 'income' && !tx.saleId) bucket.revenue += tx.amount;
        else if (tx.type === 'expense') bucket.expense += tx.amount;
      }
      for (const s of allSales) {
        if (!inPeriod(s.saleDate)) continue;
        const bucket = chartMap.get(s.saleDate);
        if (bucket) bucket.revenue += s.total;
      }
    } else {
      for (const tx of allTx) {
        if (!inPeriod(tx.transactionDate)) continue;
        const key = tx.transactionDate.slice(0, 7);
        const bucket = chartMap.get(key) ?? { revenue: 0, expense: 0 };
        if (tx.type === 'income' && !tx.saleId) bucket.revenue += tx.amount;
        else if (tx.type === 'expense') bucket.expense += tx.amount;
        chartMap.set(key, bucket);
      }
      for (const s of allSales) {
        if (!inPeriod(s.saleDate)) continue;
        const key = s.saleDate.slice(0, 7);
        const bucket = chartMap.get(key) ?? { revenue: 0, expense: 0 };
        bucket.revenue += s.total;
        chartMap.set(key, bucket);
      }
    }

    const chartSeries = Array.from(chartMap.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([dateKey, vals]) => {
        const label =
          dateKey.length === 10
            ? `${dateKey.slice(8, 10)}/${dateKey.slice(5, 7)}`
            : dateKey;
        return {
          date: dateKey,
          label,
          revenue: vals.revenue,
          expense: vals.expense,
          profit: vals.revenue - vals.expense,
        };
      });

    const expCatMap = new Map<string, number>();
    for (const tx of allTx) {
      if (inPeriod(tx.transactionDate) && tx.type === 'expense') {
        const cat = tx.categoryName || 'Lainnya';
        expCatMap.set(cat, (expCatMap.get(cat) ?? 0) + tx.amount);
      }
    }
    const fallbackColors = ['#166534', '#EA580C', '#2563EB', '#D97706', '#7C3AED', '#DC2626', '#64748B'];
    const expenseBreakdown = Array.from(expCatMap.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([category, amount], idx) => ({
        category,
        amount,
        percentage: curr.expense > 0 ? Number(((amount / curr.expense) * 100).toFixed(1)) : 0,
        color: catColorMap.get(category) ?? fallbackColors[idx % fallbackColors.length],
      }));

    const today = getTodayJakartaISO();
    const totalReceivables = (recRows || []).reduce(
      (s: number, r: any) => s + Number(r.outstanding_amount || 0),
      0
    );
    const totalPayables = (payRows || []).reduce(
      (s: number, p: any) => s + Number(p.outstanding_amount || 0),
      0
    );
    const overdueReceivablesCount = (recRows || []).filter(
      (r: any) => Number(r.outstanding_amount || 0) > 0 && String(r.due_date) < today
    ).length;
    const overduePayablesCount = (payRows || []).filter(
      (p: any) => Number(p.outstanding_amount || 0) > 0 && String(p.due_date) < today
    ).length;

    const periodTransactions = allTx.filter((t) => inPeriod(t.transactionDate));
    const hasSufficientData = allTx.length >= 2 || allSales.length >= 1;

    return {
      period: { startDate, endDate, prevStartDate, prevEndDate },
      kpis: {
        totalRevenue: curr.totalRevenue,
        prevRevenue: prev.totalRevenue,
        revenueChangePct: pctChange(curr.totalRevenue, prev.totalRevenue),
        totalExpense: curr.expense,
        prevExpense: prev.expense,
        expenseChangePct: pctChange(curr.expense, prev.expense),
        estimatedProfit: curr.estimatedProfit,
        prevProfit: prev.estimatedProfit,
        profitChangePct: pctChange(curr.estimatedProfit, prev.estimatedProfit),
        cashBalance,
        cashChangePeriod: cashInPeriod - cashOutPeriod,
        totalCOGS: curr.cogs,
        grossProfit: curr.grossProfit,
        totalReceivables,
        totalPayables,
        overdueReceivablesCount,
        overduePayablesCount,
      },
      chartSeries,
      expenseBreakdown,
      recentTransactions: (periodTransactions.length > 0 ? periodTransactions : allTx).slice(0, 8),
      productPerformance,
      hasSufficientData,
    };
  } catch (error) {
    wrapDbError('getDashboardSummary', error);
  }
}

export async function listNotifications(supabase: SupabaseClient, businessId: number) {
  try {
    const today = getTodayJakartaISO();
    const soon = addDaysISO(today, 3);

    const [existing, recRows, payRows] = await Promise.all([
      supabase
        .from('notifications')
        .select('*')
        .eq('business_id', businessId)
        .order('created_at', { ascending: false })
        .limit(30)
        .then((res) => assertNoError('listNotifications:existing', res)),
      supabase
        .from('receivables')
        .select('id, customer_name, outstanding_amount, due_date')
        .eq('business_id', businessId)
        .then((res) => assertNoError('listNotifications:receivables', res)),
      supabase
        .from('payables')
        .select('id, vendor_name, outstanding_amount, due_date')
        .eq('business_id', businessId)
        .then((res) => assertNoError('listNotifications:payables', res)),
    ]);

    const dynamicAlerts: Array<{
      id: number;
      title: string;
      description: string;
      type: 'info' | 'warning' | 'success' | 'danger';
      isRead: boolean;
      createdAt: string;
    }> = [];

    for (const r of recRows || []) {
      const out = Number(r.outstanding_amount || 0);
      if (out > 0 && String(r.due_date) <= soon) {
        dynamicAlerts.push({
          id: -(10000 + Number(r.id)),
          title:
            String(r.due_date) < today
              ? `Piutang Terlambat: ${r.customer_name}`
              : `Piutang Jatuh Tempo: ${r.customer_name}`,
          description: `Sisa tagihan Rp${new Intl.NumberFormat('id-ID').format(out)} jatuh tempo ${r.due_date}.`,
          type: String(r.due_date) < today ? 'danger' : 'warning',
          isRead: false,
          createdAt: new Date().toISOString(),
        });
      }
    }

    for (const p of payRows || []) {
      const out = Number(p.outstanding_amount || 0);
      if (out > 0 && String(p.due_date) <= soon) {
        dynamicAlerts.push({
          id: -(20000 + Number(p.id)),
          title:
            String(p.due_date) < today
              ? `Hutang Terlambat: ${p.vendor_name}`
              : `Hutang Jatuh Tempo: ${p.vendor_name}`,
          description: `Sisa kewajiban Rp${new Intl.NumberFormat('id-ID').format(out)} jatuh tempo ${p.due_date}.`,
          type: String(p.due_date) < today ? 'danger' : 'warning',
          isRead: false,
          createdAt: new Date().toISOString(),
        });
      }
    }

    return [
      ...dynamicAlerts,
      ...(existing || []).map((n: any) => ({
        id: Number(n.id),
        title: String(n.title || ''),
        description: String(n.description || ''),
        type: (n.type as 'info' | 'warning' | 'success' | 'danger') || 'info',
        isRead: Boolean(n.is_read),
        createdAt: String(n.created_at),
      })),
    ];
  } catch (error) {
    wrapDbError('listNotifications', error);
  }
}

export async function markNotificationsRead(supabase: SupabaseClient, businessId: number) {
  try {
    assertNoError(
      'markNotificationsRead',
      await supabase.from('notifications').update({ is_read: true }).eq('business_id', businessId)
    );
  } catch (error) {
    wrapDbError('markNotificationsRead', error);
  }
}

export async function clearNotifications(supabase: SupabaseClient, businessId: number) {
  try {
    assertNoError(
      'clearNotifications',
      await supabase.from('notifications').delete().eq('business_id', businessId)
    );
  } catch (error) {
    wrapDbError('clearNotifications', error);
  }
}

export async function listAiConversations(
  supabase: SupabaseClient,
  businessId: number,
  userId: number
) {
  try {
    const rows = assertNoError(
      'listAiConversations',
      await supabase
        .from('ai_conversations')
        .select('*')
        .eq('business_id', businessId)
        .eq('user_id', userId)
        .order('updated_at', { ascending: false })
    );
    return (rows || []).map((c: any) => ({
      id: Number(c.id),
      title: String(c.title || ''),
      updatedAt: String(c.updated_at || c.created_at),
    }));
  } catch (error) {
    wrapDbError('listAiConversations', error);
  }
}

export async function getAiConversationMessages(
  supabase: SupabaseClient,
  businessId: number,
  userId: number,
  conversationId: number
) {
  try {
    const convRows = assertNoError(
      'getAiConversationMessages:conv',
      await supabase
        .from('ai_conversations')
        .select('*')
        .eq('id', conversationId)
        .eq('business_id', businessId)
        .eq('user_id', userId)
        .limit(1)
    );
    const conv = convRows?.[0];
    if (!conv) return null;

    const msgs = assertNoError(
      'getAiConversationMessages:msgs',
      await supabase
        .from('ai_messages')
        .select('*')
        .eq('conversation_id', conversationId)
        .order('id', { ascending: true })
    );

    return {
      conversation: {
        id: Number(conv.id),
        title: String(conv.title || ''),
        updatedAt: String(conv.updated_at || conv.created_at),
      },
      messages: (msgs || []).map((m: any) => ({
        id: Number(m.id),
        conversationId: Number(m.conversation_id),
        role: (m.role === 'user' ? 'user' : 'assistant') as 'user' | 'assistant',
        content: String(m.content || ''),
        createdAt: String(m.created_at),
      })),
    };
  } catch (error) {
    wrapDbError('getAiConversationMessages', error);
  }
}

export async function createOrAppendAiMessages(
  supabase: SupabaseClient,
  businessId: number,
  userId: number,
  conversationId: number | null,
  title: string,
  userMessage: string,
  assistantMessage: string
) {
  try {
    let convId = conversationId;
    if (convId) {
      const owned = assertNoError(
        'createOrAppendAiMessages:findConv',
        await supabase
          .from('ai_conversations')
          .select('id')
          .eq('id', convId)
          .eq('business_id', businessId)
          .eq('user_id', userId)
          .limit(1)
      );
      if (!owned || owned.length === 0) convId = null;
    }

    if (!convId) {
      const created = assertNoError(
        'createOrAppendAiMessages:createConv',
        await supabase
          .from('ai_conversations')
          .insert({
            business_id: businessId,
            user_id: userId,
            title: title.slice(0, 60) || 'Konsultasi Keuangan',
          })
          .select('*')
          .single()
      );
      convId = Number(created.id);
    } else {
      assertNoError(
        'createOrAppendAiMessages:touchConv',
        await supabase
          .from('ai_conversations')
          .update({ updated_at: new Date().toISOString() })
          .eq('id', convId)
      );
    }

    const inserted = assertNoError(
      'createOrAppendAiMessages:insertMsgs',
      await supabase
        .from('ai_messages')
        .insert([
          { conversation_id: convId, role: 'user', content: userMessage },
          { conversation_id: convId, role: 'assistant', content: assistantMessage },
        ])
        .select('*')
    );

    return {
      conversationId: convId,
      messages: (inserted || []).map((m: any) => ({
        id: Number(m.id),
        role: (m.role === 'user' ? 'user' : 'assistant') as 'user' | 'assistant',
        content: String(m.content || ''),
        createdAt: String(m.created_at),
      })),
    };
  } catch (error) {
    wrapDbError('createOrAppendAiMessages', error);
  }
}

export async function deleteAiConversation(
  supabase: SupabaseClient,
  businessId: number,
  userId: number,
  conversationId: number
) {
  try {
    const rows = assertNoError(
      'deleteAiConversation',
      await supabase
        .from('ai_conversations')
        .delete()
        .eq('id', conversationId)
        .eq('business_id', businessId)
        .eq('user_id', userId)
        .select('*')
    );
    return rows?.[0] ?? null;
  } catch (error) {
    wrapDbError('deleteAiConversation', error);
  }
}

export async function saveReceiptDraft(
  supabase: SupabaseClient,
  businessId: number,
  userId: number,
  data: {
    fileName: string;
    mimeType: string;
    ocrText: string;
    parsedData: unknown;
    confidence: string;
  }
) {
  try {
    const row = assertNoError(
      'saveReceiptDraft',
      await supabase
        .from('receipts')
        .insert({
          business_id: businessId,
          user_id: userId,
          file_name: data.fileName,
          mime_type: data.mimeType,
          ocr_text: data.ocrText,
          parsed_data: data.parsedData,
          status: 'draft',
          confidence: data.confidence,
        })
        .select('*')
        .single()
    );
    return {
      id: Number(row.id),
      businessId: Number(row.business_id),
      userId: Number(row.user_id),
      fileName: String(row.file_name || 'nota.jpg'),
      mimeType: String(row.mime_type || 'image/jpeg'),
      ocrText: String(row.ocr_text || ''),
      parsedData: row.parsed_data,
      status: String(row.status || 'draft'),
      confidence: String(row.confidence || 'high'),
      createdAt: String(row.created_at),
    };
  } catch (error) {
    wrapDbError('saveReceiptDraft', error);
  }
}

export async function markReceiptApproved(
  supabase: SupabaseClient,
  businessId: number,
  receiptId: number
) {
  try {
    assertNoError(
      'markReceiptApproved',
      await supabase
        .from('receipts')
        .update({ status: 'approved', updated_at: new Date().toISOString() })
        .eq('id', receiptId)
        .eq('business_id', businessId)
    );
  } catch (error) {
    wrapDbError('markReceiptApproved', error);
  }
}

export async function listRecentReceipts(supabase: SupabaseClient, businessId: number) {
  try {
    const rows = assertNoError(
      'listRecentReceipts',
      await supabase
        .from('receipts')
        .select('*')
        .eq('business_id', businessId)
        .order('created_at', { ascending: false })
        .limit(10)
    );
    return (rows || []).map((r: any) => ({
      id: Number(r.id),
      businessId: Number(r.business_id),
      userId: Number(r.user_id),
      fileName: String(r.file_name || 'nota.jpg'),
      mimeType: String(r.mime_type || 'image/jpeg'),
      ocrText: String(r.ocr_text || ''),
      parsedData: r.parsed_data,
      status: String(r.status || 'draft'),
      confidence: String(r.confidence || 'high'),
      createdAt: String(r.created_at),
    }));
  } catch (error) {
    wrapDbError('listRecentReceipts', error);
  }
}
