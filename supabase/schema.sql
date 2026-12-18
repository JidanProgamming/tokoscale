-- TokoScale Supabase Schema & Row Level Security (RLS)
-- Jalankan script ini di Supabase Dashboard -> SQL Editor

CREATE TABLE IF NOT EXISTS public.users (
  id SERIAL PRIMARY KEY,
  uid TEXT NOT NULL UNIQUE,
  email TEXT NOT NULL,
  full_name TEXT DEFAULT '',
  photo_url TEXT DEFAULT '',
  preferred_language TEXT DEFAULT 'id',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.businesses (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  business_name TEXT NOT NULL,
  business_type TEXT DEFAULT 'UMKM',
  business_category TEXT DEFAULT 'Makanan & Minuman',
  description TEXT DEFAULT '',
  logo_url TEXT DEFAULT '',
  phone TEXT DEFAULT '',
  email TEXT DEFAULT '',
  address TEXT DEFAULT '',
  initial_balance BIGINT NOT NULL DEFAULT 0,
  monthly_revenue_target BIGINT NOT NULL DEFAULT 0,
  monthly_profit_target BIGINT NOT NULL DEFAULT 0,
  start_date TEXT DEFAULT '',
  currency TEXT NOT NULL DEFAULT 'IDR',
  timezone TEXT NOT NULL DEFAULT 'Asia/Jakarta',
  default_report_period TEXT NOT NULL DEFAULT '30d',
  recording_method TEXT NOT NULL DEFAULT 'cash',
  ai_style TEXT NOT NULL DEFAULT 'ringkas',
  ai_provider TEXT NOT NULL DEFAULT 'default',
  ai_base_url TEXT NOT NULL DEFAULT '',
  ai_model TEXT NOT NULL DEFAULT 'gemini-4-hydrogen',
  ai_api_key_enc TEXT NOT NULL DEFAULT '',
  onboarding_completed BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS businesses_user_id_idx ON public.businesses(user_id);

CREATE TABLE IF NOT EXISTS public.transaction_categories (
  id SERIAL PRIMARY KEY,
  business_id INTEGER NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  type TEXT NOT NULL,
  color TEXT NOT NULL DEFAULT '#166534',
  icon TEXT DEFAULT 'tag',
  is_default BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS categories_business_id_idx ON public.transaction_categories(business_id);

CREATE TABLE IF NOT EXISTS public.products (
  id SERIAL PRIMARY KEY,
  business_id INTEGER NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  sku TEXT DEFAULT '',
  category TEXT DEFAULT 'Umum',
  product_type TEXT NOT NULL DEFAULT 'physical',
  description TEXT DEFAULT '',
  image_url TEXT DEFAULT '',
  selling_price BIGINT NOT NULL DEFAULT 0,
  current_cost BIGINT NOT NULL DEFAULT 0,
  unit TEXT NOT NULL DEFAULT 'pcs',
  stock INTEGER NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS products_business_id_idx ON public.products(business_id);

CREATE TABLE IF NOT EXISTS public.sales (
  id SERIAL PRIMARY KEY,
  business_id INTEGER NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  sale_number TEXT NOT NULL,
  customer_name TEXT DEFAULT '',
  sale_date TEXT NOT NULL,
  subtotal BIGINT NOT NULL DEFAULT 0,
  discount BIGINT NOT NULL DEFAULT 0,
  total BIGINT NOT NULL DEFAULT 0,
  cost_total BIGINT NOT NULL DEFAULT 0,
  profit_total BIGINT NOT NULL DEFAULT 0,
  payment_status TEXT NOT NULL DEFAULT 'paid',
  payment_method TEXT NOT NULL DEFAULT 'Tunai',
  notes TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS sales_business_id_idx ON public.sales(business_id);
CREATE INDEX IF NOT EXISTS sales_date_idx ON public.sales(sale_date);

CREATE TABLE IF NOT EXISTS public.sale_items (
  id SERIAL PRIMARY KEY,
  sale_id INTEGER NOT NULL REFERENCES public.sales(id) ON DELETE CASCADE,
  product_id INTEGER REFERENCES public.products(id) ON DELETE SET NULL,
  product_name_snapshot TEXT NOT NULL,
  quantity INTEGER NOT NULL DEFAULT 1,
  unit_price BIGINT NOT NULL DEFAULT 0,
  unit_cost_snapshot BIGINT NOT NULL DEFAULT 0,
  discount BIGINT NOT NULL DEFAULT 0,
  total BIGINT NOT NULL DEFAULT 0,
  profit BIGINT NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS sale_items_sale_id_idx ON public.sale_items(sale_id);
CREATE INDEX IF NOT EXISTS sale_items_product_id_idx ON public.sale_items(product_id);

CREATE TABLE IF NOT EXISTS public.transactions (
  id SERIAL PRIMARY KEY,
  business_id INTEGER NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  type TEXT NOT NULL,
  category_id INTEGER REFERENCES public.transaction_categories(id) ON DELETE SET NULL,
  category_name TEXT NOT NULL DEFAULT 'Lainnya',
  description TEXT NOT NULL,
  amount BIGINT NOT NULL,
  transaction_date TEXT NOT NULL,
  payment_method TEXT NOT NULL DEFAULT 'Tunai',
  product_id INTEGER REFERENCES public.products(id) ON DELETE SET NULL,
  counterparty TEXT DEFAULT '',
  reference_number TEXT DEFAULT '',
  attachment_url TEXT DEFAULT '',
  notes TEXT DEFAULT '',
  status TEXT NOT NULL DEFAULT 'completed',
  sale_id INTEGER REFERENCES public.sales(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS transactions_business_id_idx ON public.transactions(business_id);
CREATE INDEX IF NOT EXISTS transactions_user_id_idx ON public.transactions(user_id);
CREATE INDEX IF NOT EXISTS transactions_date_idx ON public.transactions(transaction_date);
CREATE INDEX IF NOT EXISTS transactions_category_id_idx ON public.transactions(category_id);

CREATE TABLE IF NOT EXISTS public.recurring_expenses (
  id SERIAL PRIMARY KEY,
  business_id INTEGER NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  expense_name TEXT NOT NULL,
  category_id INTEGER REFERENCES public.transaction_categories(id) ON DELETE SET NULL,
  category_name TEXT NOT NULL DEFAULT 'Operasional',
  vendor TEXT DEFAULT '',
  amount BIGINT NOT NULL,
  frequency TEXT NOT NULL DEFAULT 'monthly',
  payment_method TEXT NOT NULL DEFAULT 'Transfer Bank',
  next_run_date TEXT NOT NULL,
  last_generated_date TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  notes TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS recurring_business_id_idx ON public.recurring_expenses(business_id);

CREATE TABLE IF NOT EXISTS public.hpp_calculations (
  id SERIAL PRIMARY KEY,
  business_id INTEGER NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  product_id INTEGER REFERENCES public.products(id) ON DELETE SET NULL,
  calculation_name TEXT NOT NULL,
  production_quantity INTEGER NOT NULL DEFAULT 1,
  materials_cost BIGINT NOT NULL DEFAULT 0,
  packaging_cost BIGINT NOT NULL DEFAULT 0,
  labor_cost BIGINT NOT NULL DEFAULT 0,
  operational_cost BIGINT NOT NULL DEFAULT 0,
  other_cost BIGINT NOT NULL DEFAULT 0,
  total_cost BIGINT NOT NULL DEFAULT 0,
  cost_per_unit BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS hpp_business_id_idx ON public.hpp_calculations(business_id);

CREATE TABLE IF NOT EXISTS public.hpp_items (
  id SERIAL PRIMARY KEY,
  calculation_id INTEGER NOT NULL REFERENCES public.hpp_calculations(id) ON DELETE CASCADE,
  item_name TEXT NOT NULL,
  quantity NUMERIC(12, 2) NOT NULL DEFAULT 1,
  unit TEXT NOT NULL DEFAULT 'gram',
  unit_price BIGINT NOT NULL DEFAULT 0,
  total_cost BIGINT NOT NULL DEFAULT 0,
  cost_type TEXT NOT NULL DEFAULT 'material'
);
CREATE INDEX IF NOT EXISTS hpp_items_calc_id_idx ON public.hpp_items(calculation_id);

CREATE TABLE IF NOT EXISTS public.hpp_history (
  id SERIAL PRIMARY KEY,
  business_id INTEGER NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  calculation_id INTEGER NOT NULL REFERENCES public.hpp_calculations(id) ON DELETE CASCADE,
  product_id INTEGER REFERENCES public.products(id) ON DELETE SET NULL,
  previous_cost_per_unit BIGINT NOT NULL DEFAULT 0,
  new_cost_per_unit BIGINT NOT NULL,
  change_note TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS hpp_history_calc_id_idx ON public.hpp_history(calculation_id);

CREATE TABLE IF NOT EXISTS public.receivables (
  id SERIAL PRIMARY KEY,
  business_id INTEGER NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  customer_name TEXT NOT NULL,
  customer_contact TEXT DEFAULT '',
  amount BIGINT NOT NULL,
  paid_amount BIGINT NOT NULL DEFAULT 0,
  outstanding_amount BIGINT NOT NULL,
  transaction_date TEXT NOT NULL,
  due_date TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'unpaid',
  notes TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS receivables_business_id_idx ON public.receivables(business_id);
CREATE INDEX IF NOT EXISTS receivables_due_date_idx ON public.receivables(due_date);

CREATE TABLE IF NOT EXISTS public.payables (
  id SERIAL PRIMARY KEY,
  business_id INTEGER NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  vendor_name TEXT NOT NULL,
  amount BIGINT NOT NULL,
  paid_amount BIGINT NOT NULL DEFAULT 0,
  outstanding_amount BIGINT NOT NULL,
  transaction_date TEXT NOT NULL,
  due_date TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'unpaid',
  notes TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS payables_business_id_idx ON public.payables(business_id);
CREATE INDEX IF NOT EXISTS payables_due_date_idx ON public.payables(due_date);

CREATE TABLE IF NOT EXISTS public.payment_records (
  id SERIAL PRIMARY KEY,
  business_id INTEGER NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  payable_id INTEGER REFERENCES public.payables(id) ON DELETE CASCADE,
  receivable_id INTEGER REFERENCES public.receivables(id) ON DELETE CASCADE,
  amount BIGINT NOT NULL,
  payment_date TEXT NOT NULL,
  payment_method TEXT NOT NULL DEFAULT 'Transfer Bank',
  notes TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS payment_records_business_id_idx ON public.payment_records(business_id);

CREATE TABLE IF NOT EXISTS public.ai_conversations (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  business_id INTEGER NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS ai_conv_business_id_idx ON public.ai_conversations(business_id);

CREATE TABLE IF NOT EXISTS public.ai_messages (
  id SERIAL PRIMARY KEY,
  conversation_id INTEGER NOT NULL REFERENCES public.ai_conversations(id) ON DELETE CASCADE,
  role TEXT NOT NULL,
  content TEXT NOT NULL,
  metadata JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS ai_msg_conv_id_idx ON public.ai_messages(conversation_id);

CREATE TABLE IF NOT EXISTS public.receipts (
  id SERIAL PRIMARY KEY,
  business_id INTEGER NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  file_name TEXT DEFAULT 'nota.jpg',
  mime_type TEXT DEFAULT 'image/jpeg',
  ocr_text TEXT DEFAULT '',
  parsed_data JSONB,
  status TEXT NOT NULL DEFAULT 'draft',
  confidence TEXT NOT NULL DEFAULT 'high',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS receipts_business_id_idx ON public.receipts(business_id);

CREATE TABLE IF NOT EXISTS public.notifications (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  business_id INTEGER NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  type TEXT NOT NULL DEFAULT 'info',
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS notifications_business_id_idx ON public.notifications(business_id);

-- Ownership Helper Functions for Row Level Security
CREATE OR REPLACE FUNCTION public.user_owns_business(bid INTEGER)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.businesses b
    JOIN public.users u ON u.id = b.user_id
    WHERE b.id = bid AND u.uid = auth.uid()::text
  );
$$;

CREATE OR REPLACE FUNCTION public.user_owns_sale(sid INTEGER)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.sales s
    WHERE s.id = sid AND public.user_owns_business(s.business_id)
  );
$$;

CREATE OR REPLACE FUNCTION public.user_owns_hpp(cid INTEGER)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.hpp_calculations h
    WHERE h.id = cid AND public.user_owns_business(h.business_id)
  );
$$;

CREATE OR REPLACE FUNCTION public.user_owns_conversation(conv_id INTEGER)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.ai_conversations c
    WHERE c.id = conv_id AND public.user_owns_business(c.business_id)
  );
$$;

-- Enable Row Level Security on all tables
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.businesses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.transaction_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sales ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sale_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.recurring_expenses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hpp_calculations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hpp_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hpp_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.receivables ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payables ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.receipts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

-- Policies (Idempotent: drop if exists then create)
DROP POLICY IF EXISTS users_owner_policy ON public.users;
CREATE POLICY users_owner_policy ON public.users
  FOR ALL USING (uid = auth.uid()::text)
  WITH CHECK (uid = auth.uid()::text);

DROP POLICY IF EXISTS businesses_owner_policy ON public.businesses;
CREATE POLICY businesses_owner_policy ON public.businesses
  FOR ALL USING (
    user_id IN (SELECT id FROM public.users WHERE uid = auth.uid()::text)
  )
  WITH CHECK (
    user_id IN (SELECT id FROM public.users WHERE uid = auth.uid()::text)
  );

DROP POLICY IF EXISTS transaction_categories_owner_policy ON public.transaction_categories;
CREATE POLICY transaction_categories_owner_policy ON public.transaction_categories
  FOR ALL USING (public.user_owns_business(business_id))
  WITH CHECK (public.user_owns_business(business_id));

DROP POLICY IF EXISTS products_owner_policy ON public.products;
CREATE POLICY products_owner_policy ON public.products
  FOR ALL USING (public.user_owns_business(business_id))
  WITH CHECK (public.user_owns_business(business_id));

DROP POLICY IF EXISTS sales_owner_policy ON public.sales;
CREATE POLICY sales_owner_policy ON public.sales
  FOR ALL USING (public.user_owns_business(business_id))
  WITH CHECK (public.user_owns_business(business_id));

DROP POLICY IF EXISTS sale_items_owner_policy ON public.sale_items;
CREATE POLICY sale_items_owner_policy ON public.sale_items
  FOR ALL USING (public.user_owns_sale(sale_id))
  WITH CHECK (public.user_owns_sale(sale_id));

DROP POLICY IF EXISTS transactions_owner_policy ON public.transactions;
CREATE POLICY transactions_owner_policy ON public.transactions
  FOR ALL USING (public.user_owns_business(business_id))
  WITH CHECK (public.user_owns_business(business_id));

DROP POLICY IF EXISTS recurring_expenses_owner_policy ON public.recurring_expenses;
CREATE POLICY recurring_expenses_owner_policy ON public.recurring_expenses
  FOR ALL USING (public.user_owns_business(business_id))
  WITH CHECK (public.user_owns_business(business_id));

DROP POLICY IF EXISTS hpp_calculations_owner_policy ON public.hpp_calculations;
CREATE POLICY hpp_calculations_owner_policy ON public.hpp_calculations
  FOR ALL USING (public.user_owns_business(business_id))
  WITH CHECK (public.user_owns_business(business_id));

DROP POLICY IF EXISTS hpp_items_owner_policy ON public.hpp_items;
CREATE POLICY hpp_items_owner_policy ON public.hpp_items
  FOR ALL USING (public.user_owns_hpp(calculation_id))
  WITH CHECK (public.user_owns_hpp(calculation_id));

DROP POLICY IF EXISTS hpp_history_owner_policy ON public.hpp_history;
CREATE POLICY hpp_history_owner_policy ON public.hpp_history
  FOR ALL USING (public.user_owns_business(business_id))
  WITH CHECK (public.user_owns_business(business_id));

DROP POLICY IF EXISTS receivables_owner_policy ON public.receivables;
CREATE POLICY receivables_owner_policy ON public.receivables
  FOR ALL USING (public.user_owns_business(business_id))
  WITH CHECK (public.user_owns_business(business_id));

DROP POLICY IF EXISTS payables_owner_policy ON public.payables;
CREATE POLICY payables_owner_policy ON public.payables
  FOR ALL USING (public.user_owns_business(business_id))
  WITH CHECK (public.user_owns_business(business_id));

DROP POLICY IF EXISTS payment_records_owner_policy ON public.payment_records;
CREATE POLICY payment_records_owner_policy ON public.payment_records
  FOR ALL USING (public.user_owns_business(business_id))
  WITH CHECK (public.user_owns_business(business_id));

DROP POLICY IF EXISTS ai_conversations_owner_policy ON public.ai_conversations;
CREATE POLICY ai_conversations_owner_policy ON public.ai_conversations
  FOR ALL USING (public.user_owns_business(business_id))
  WITH CHECK (public.user_owns_business(business_id));

DROP POLICY IF EXISTS ai_messages_owner_policy ON public.ai_messages;
CREATE POLICY ai_messages_owner_policy ON public.ai_messages
  FOR ALL USING (public.user_owns_conversation(conversation_id))
  WITH CHECK (public.user_owns_conversation(conversation_id));

DROP POLICY IF EXISTS receipts_owner_policy ON public.receipts;
CREATE POLICY receipts_owner_policy ON public.receipts
  FOR ALL USING (public.user_owns_business(business_id))
  WITH CHECK (public.user_owns_business(business_id));

DROP POLICY IF EXISTS notifications_owner_policy ON public.notifications;
CREATE POLICY notifications_owner_policy ON public.notifications
  FOR ALL USING (public.user_owns_business(business_id))
  WITH CHECK (public.user_owns_business(business_id));
