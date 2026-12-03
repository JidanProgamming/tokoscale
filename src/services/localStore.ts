import type { DemoStore } from './demoData';
import { getTodayJakartaISO } from '../shared/finance';
import type {
  AiChatMessage,
  AiConversationSummary,
  BusinessProfile,
  TransactionCategory,
  UserProfile,
} from '../shared/types';
import type { LocalAccountPublic } from './localAuth';

export interface LocalAiConfig {
  provider: string;
  baseUrl: string;
  model: string;
  apiKey: string;
}

export interface LocalUserStore extends DemoStore {
  aiConfig?: LocalAiConfig;
  aiConversations?: Array<{
    id: number;
    title: string;
    createdAt: string;
    updatedAt: string;
    messages: AiChatMessage[];
  }>;
}

const USER_STORE_PREFIX = 'tokoscale_user_store_v1_';

function defaultCategories(): TransactionCategory[] {
  return [
    { id: 1, businessId: 1, name: 'Penjualan Produk', type: 'income', color: '#166534', icon: 'shopping-bag', isDefault: true },
    { id: 2, businessId: 1, name: 'Penjualan Jasa', type: 'income', color: '#15803D', icon: 'briefcase', isDefault: true },
    { id: 3, businessId: 1, name: 'Pendapatan Lainnya', type: 'income', color: '#0F766E', icon: 'wallet', isDefault: true },
    { id: 4, businessId: 1, name: 'Bahan Baku', type: 'expense', color: '#DC2626', icon: 'package', isDefault: true },
    { id: 5, businessId: 1, name: 'Operasional', type: 'expense', color: '#EA580C', icon: 'settings', isDefault: true },
    { id: 6, businessId: 1, name: 'Packaging', type: 'expense', color: '#D97706', icon: 'box', isDefault: true },
    { id: 7, businessId: 1, name: 'Marketing', type: 'expense', color: '#2563EB', icon: 'megaphone', isDefault: true },
    { id: 8, businessId: 1, name: 'Transportasi', type: 'expense', color: '#7C3AED', icon: 'truck', isDefault: true },
    { id: 9, businessId: 1, name: 'Gaji', type: 'expense', color: '#0284C7', icon: 'users', isDefault: true },
    { id: 10, businessId: 1, name: 'Sewa', type: 'expense', color: '#4F46E5', icon: 'home', isDefault: true },
    { id: 11, businessId: 1, name: 'Listrik', type: 'expense', color: '#CA8A04', icon: 'zap', isDefault: true },
    { id: 12, businessId: 1, name: 'Internet', type: 'expense', color: '#0891B2', icon: 'wifi', isDefault: true },
    { id: 13, businessId: 1, name: 'Peralatan', type: 'expense', color: '#475569', icon: 'wrench', isDefault: true },
    { id: 14, businessId: 1, name: 'Pajak', type: 'expense', color: '#BE123C', icon: 'file-text', isDefault: true },
    { id: 15, businessId: 1, name: 'Lainnya', type: 'expense', color: '#64748B', icon: 'tag', isDefault: true },
  ];
}

export function createInitialUserStore(account: LocalAccountPublic): LocalUserStore {
  const user: UserProfile = {
    id: 1,
    uid: account.uid,
    email: account.email,
    fullName: account.fullName || 'Pemilik Bisnis',
    photoUrl: account.photoURL || '',
    preferredLanguage: 'id',
  };

  const business: BusinessProfile = {
    id: 1,
    userId: 1,
    businessName: 'Bisnis Saya',
    businessType: 'UMKM',
    businessCategory: 'Makanan & Minuman',
    description: '',
    logoUrl: '',
    phone: '',
    email: account.email,
    address: '',
    initialBalance: 0,
    monthlyRevenueTarget: 15000000,
    monthlyProfitTarget: 5000000,
    startDate: getTodayJakartaISO(),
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
    user,
    business,
    categories: defaultCategories(),
    products: [],
    transactions: [],
    sales: [],
    recurringExpenses: [],
    hppCalculations: [],
    receivables: [],
    payables: [],
    notifications: [],
    aiConfig: {
      provider: 'default',
      baseUrl: '',
      model: 'gemini-4-hydrogen',
      apiKey: '',
    },
    aiConversations: [],
  };
}

export function loadLocalUserStore(account: LocalAccountPublic): LocalUserStore {
  try {
    const raw = window.localStorage.getItem(`${USER_STORE_PREFIX}${account.uid}`);
    if (raw) {
      const parsed = JSON.parse(raw) as LocalUserStore;
      if (parsed && parsed.user && parsed.business) {
        return {
          ...createInitialUserStore(account),
          ...parsed,
          user: {
            ...parsed.user,
            uid: account.uid,
            email: account.email,
            fullName: parsed.user.fullName || account.fullName,
          },
        };
      }
    }
  } catch {
    // Fallback to initial store
  }

  const initial = createInitialUserStore(account);
  saveLocalUserStore(account.uid, initial);
  return initial;
}

export function saveLocalUserStore(uid: string, store: LocalUserStore): void {
  try {
    window.localStorage.setItem(`${USER_STORE_PREFIX}${uid}`, JSON.stringify(store));
  } catch {
    // Ignore storage quota errors
  }
}

export function listLocalAiConversations(uid: string): AiConversationSummary[] {
  try {
    const raw = window.localStorage.getItem(`${USER_STORE_PREFIX}${uid}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as LocalUserStore;
    return (parsed.aiConversations || []).map((c) => ({
      id: c.id,
      title: c.title,
      updatedAt: c.updatedAt,
    }));
  } catch {
    return [];
  }
}

export function getLocalAiConversationMessages(uid: string, convId: number): AiChatMessage[] {
  try {
    const raw = window.localStorage.getItem(`${USER_STORE_PREFIX}${uid}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as LocalUserStore;
    const conv = (parsed.aiConversations || []).find((c) => c.id === convId);
    return conv?.messages || [];
  } catch {
    return [];
  }
}

export function appendLocalAiConversation(
  uid: string,
  convId: number | null,
  question: string,
  reply: string
): { conversationId: number; messages: AiChatMessage[] } {
  const now = new Date().toISOString();
  const userMsg: AiChatMessage = {
    id: Date.now(),
    role: 'user',
    content: question,
    createdAt: now,
  };
  const assistantMsg: AiChatMessage = {
    id: Date.now() + 1,
    role: 'assistant',
    content: reply,
    createdAt: now,
  };

  let store: LocalUserStore | null = null;
  try {
    const raw = window.localStorage.getItem(`${USER_STORE_PREFIX}${uid}`);
    if (raw) store = JSON.parse(raw) as LocalUserStore;
  } catch {
    store = null;
  }
  if (!store) {
    return { conversationId: convId || Date.now(), messages: [userMsg, assistantMsg] };
  }

  const list = [...(store.aiConversations || [])];
  if (convId) {
    const idx = list.findIndex((c) => c.id === convId);
    if (idx !== -1) {
      const updated = {
        ...list[idx],
        updatedAt: now,
        messages: [...list[idx].messages, userMsg, assistantMsg],
      };
      list.splice(idx, 1);
      list.unshift(updated);
      saveLocalUserStore(uid, { ...store, aiConversations: list });
      return { conversationId: updated.id, messages: updated.messages };
    }
  }

  const newId = Date.now();
  const title = question.slice(0, 60) + (question.length > 60 ? '...' : '');
  const created = {
    id: newId,
    title,
    createdAt: now,
    updatedAt: now,
    messages: [userMsg, assistantMsg],
  };
  saveLocalUserStore(uid, { ...store, aiConversations: [created, ...list] });
  return { conversationId: newId, messages: created.messages };
}

export function deleteLocalAiConversation(uid: string, convId: number): void {
  try {
    const raw = window.localStorage.getItem(`${USER_STORE_PREFIX}${uid}`);
    if (!raw) return;
    const store = JSON.parse(raw) as LocalUserStore;
    const next = (store.aiConversations || []).filter((c) => c.id !== convId);
    saveLocalUserStore(uid, { ...store, aiConversations: next });
  } catch {
    // Ignore
  }
}

export function getLocalAiConfig(uid: string): LocalAiConfig | null {
  try {
    const raw = window.localStorage.getItem(`${USER_STORE_PREFIX}${uid}`);
    if (!raw) return null;
    const store = JSON.parse(raw) as LocalUserStore;
    return store.aiConfig || null;
  } catch {
    return null;
  }
}
