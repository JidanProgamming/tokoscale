import crypto from 'crypto';
import { GoogleGenAI, Type } from '@google/genai';
import { AI_PROVIDER_PRESETS, isValidAiProviderId, type AiProviderId } from '../shared/aiProviders.ts';
import type { DashboardSummary, ParsedReceiptDraft } from '../shared/types.ts';
import { formatIDR } from '../shared/finance.ts';
import { formatCleanAiText } from '../shared/aiTextFormat.ts';

export interface AiRuntimeConfig {
  provider: AiProviderId;
  baseUrl: string;
  model: string;
  apiKey: string;
}

const AI_SECRET_SEED =
  process.env.AI_CONFIG_SECRET ||
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  process.env.GEMINI_API_KEY ||
  'tokoscale-ai-config-fallback-seed';

function getEncryptionKey(): Buffer {
  return crypto.scryptSync(AI_SECRET_SEED, 'tokoscale-ai-key-v1', 32);
}

export function encryptApiKey(plainText: string): string {
  const clean = plainText.trim();
  if (!clean) return '';
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', getEncryptionKey(), iv);
  const encrypted = Buffer.concat([cipher.update(clean, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `enc:v1:${iv.toString('hex')}:${tag.toString('hex')}:${encrypted.toString('hex')}`;
}

export function decryptApiKey(storedValue: string | null | undefined): string {
  if (!storedValue) return '';
  if (!storedValue.startsWith('enc:v1:')) {
    return storedValue.trim();
  }
  const parts = storedValue.split(':');
  if (parts.length !== 5) return '';
  try {
    const iv = Buffer.from(parts[2], 'hex');
    const tag = Buffer.from(parts[3], 'hex');
    const payload = Buffer.from(parts[4], 'hex');
    const decipher = crypto.createDecipheriv('aes-256-gcm', getEncryptionKey(), iv);
    decipher.setAuthTag(tag);
    const decrypted = Buffer.concat([decipher.update(payload), decipher.final()]);
    return decrypted.toString('utf8');
  } catch {
    return '';
  }
}

export function maskApiKey(plainText: string): string {
  const clean = plainText.trim();
  if (!clean) return '';
  if (clean.length <= 8) {
    return `••••${clean.slice(-2)}`;
  }
  return `${clean.slice(0, 5)}••••••${clean.slice(-4)}`;
}

function isBlockedHost(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (
    host === 'localhost' ||
    host === '0.0.0.0' ||
    host === '::1' ||
    host === 'metadata.google.internal' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal')
  ) {
    return true;
  }

  // IPv4 private / loopback / link-local ranges
  const ipv4Match = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4Match) {
    const [, aStr, bStr] = ipv4Match;
    const a = Number(aStr);
    const b = Number(bStr);
    if (
      a === 127 ||
      a === 10 ||
      a === 0 ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168)
    ) {
      return true;
    }
  }

  // IPv6 private / link-local
  if (host.startsWith('fc') || host.startsWith('fd') || host.startsWith('fe80:')) {
    return true;
  }

  return false;
}

export function validateSafeAiBaseUrl(rawUrl: string): URL {
  const trimmed = rawUrl.trim();
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    const err = new Error('Format Base URL tidak valid. Pastikan diawali https:// atau http://.') as Error & {
      statusCode?: number;
    };
    err.statusCode = 400;
    throw err;
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    const err = new Error('Base URL harus menggunakan protokol https:// atau http://.') as Error & {
      statusCode?: number;
    };
    err.statusCode = 400;
    throw err;
  }

  if (isBlockedHost(parsed.hostname)) {
    const err = new Error('Base URL tujuan lokal/privat tidak diizinkan demi keamanan server.') as Error & {
      statusCode?: number;
    };
    err.statusCode = 400;
    throw err;
  }

  return parsed;
}

function getAiClient(customApiKey?: string, customBaseUrl?: string): GoogleGenAI {
  const apiKey = customApiKey?.trim() || process.env.GEMINI_API_KEY;
  if (!apiKey) {
    const err = new Error(
      'API Key Google Gemini belum dikonfigurasi. Isi API Key Gemini di Pengaturan atau Secrets server.'
    ) as Error & { statusCode?: number };
    err.statusCode = 400;
    throw err;
  }

  let normalizedBaseUrl: string | undefined;
  if (customBaseUrl?.trim()) {
    const parsed = validateSafeAiBaseUrl(customBaseUrl);
    if (parsed.hostname !== 'generativelanguage.googleapis.com') {
      let cleanPath = parsed.pathname.replace(/\/+$/, '');
      cleanPath = cleanPath.replace(/\/v1beta$/i, '').replace(/\/v1$/i, '');
      normalizedBaseUrl = `${parsed.origin}${cleanPath}`;
    }
  }

  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      ...(normalizedBaseUrl ? { baseUrl: normalizedBaseUrl } : {}),
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function handleGeminiError(error: unknown, isCustomKey = false): { status: number; message: string } {
  const msg = error instanceof Error ? error.message : String(error);
  console.error('Gemini API error:', error);
  if (
    msg.includes('403') ||
    msg.includes('PERMISSION_DENIED') ||
    msg.includes('API_KEY_INVALID') ||
    msg.includes('API key not valid') ||
    msg.includes('401')
  ) {
    return {
      status: 400,
      message: isCustomKey
        ? 'API Key Google Gemini tidak valid atau tidak memiliki izin. Periksa kembali API Key di Pengaturan.'
        : 'Konfigurasi Gemini API key perlu diperiksa di Settings > Secrets.',
    };
  }
  if (msg.includes('404') || msg.includes('NOT_FOUND')) {
    return {
      status: 404,
      message: 'Model Google Gemini tidak ditemukan atau tidak didukung. Pilih model lain seperti gemini-4-hydrogen.',
    };
  }
  if (msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED')) {
    return {
      status: 429,
      message: 'Kuota permintaan Google Gemini sedang penuh (429). Silakan coba beberapa saat lagi.',
    };
  }
  if (msg.includes('400')) {
    return {
      status: 400,
      message: `Permintaan Google Gemini ditolak: ${msg.slice(0, 180)}`,
    };
  }
  return {
    status: 500,
    message: 'Asisten AI Google Gemini sedang mengalami gangguan. Silakan coba kembali.',
  };
}

function resolveOpenAiEndpoint(
  provider: AiProviderId,
  rawBaseUrl: string
): { primaryUrl: string; fallbackUrl?: string } {
  const preset = AI_PROVIDER_PRESETS[provider];
  const effectiveUrl = rawBaseUrl.trim() || preset.defaultBaseUrl;
  const parsed = validateSafeAiBaseUrl(effectiveUrl);

  const cleanHref = parsed.href.replace(/\/+$/, '');
  const cleanPath = parsed.pathname.replace(/\/+$/, '');

  if (cleanPath.toLowerCase().endsWith('/chat/completions')) {
    return { primaryUrl: cleanHref };
  }

  if (provider === 'openrouter') {
    if (parsed.hostname === 'openrouter.ai' && (!cleanPath || cleanPath === '/')) {
      return { primaryUrl: `${parsed.origin}/api/v1/chat/completions` };
    }
    if (parsed.hostname === 'openrouter.ai' && cleanPath === '/api') {
      return { primaryUrl: `${parsed.origin}/api/v1/chat/completions` };
    }
    return { primaryUrl: `${cleanHref}/chat/completions` };
  }

  if (provider === 'sumopod' || provider === 'maia' || provider === 'nararouter') {
    if (!cleanPath || cleanPath === '/') {
      return { primaryUrl: `${parsed.origin}/v1/chat/completions` };
    }
    return { primaryUrl: `${cleanHref}/chat/completions` };
  }

  // Custom Proxy or Gemini OpenAI-compatible endpoint
  if (!cleanPath || cleanPath === '/') {
    return {
      primaryUrl: `${parsed.origin}/v1/chat/completions`,
      fallbackUrl: `${parsed.origin}/chat/completions`,
    };
  }

  return { primaryUrl: `${cleanHref}/chat/completions` };
}

function extractTextFromOpenAiPayload(data: any): string {
  if (!data) return '';

  const choice = Array.isArray(data.choices) ? data.choices[0] : undefined;
  if (choice) {
    const content = choice.message?.content ?? choice.delta?.content;
    if (typeof content === 'string' && content.trim()) {
      return content.trim();
    }
    if (Array.isArray(content)) {
      const joined = content
        .map((part: any) => (typeof part === 'string' ? part : part?.text || part?.content || ''))
        .join('')
        .trim();
      if (joined) return joined;
    }
    if (typeof choice.text === 'string' && choice.text.trim()) {
      return choice.text.trim();
    }
    if (typeof choice.message?.reasoning_content === 'string' && choice.message.reasoning_content.trim()) {
      return choice.message.reasoning_content.trim();
    }
  }

  if (typeof data.output_text === 'string' && data.output_text.trim()) {
    return data.output_text.trim();
  }
  if (typeof data.response === 'string' && data.response.trim()) {
    return data.response.trim();
  }
  if (Array.isArray(data.content)) {
    const joined = data.content
      .map((part: any) => (typeof part === 'string' ? part : part?.text || ''))
      .join('')
      .trim();
    if (joined) return joined;
  }

  return '';
}

function extractTextFromSseBody(rawText: string): string {
  const lines = rawText.split(/\r?\n/);
  let combined = '';
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed.startsWith('data:')) continue;
    const payload = trimmed.slice(5).trim();
    if (!payload || payload === '[DONE]') continue;
    try {
      const parsed = JSON.parse(payload);
      const piece =
        parsed.choices?.[0]?.delta?.content ??
        parsed.choices?.[0]?.message?.content ??
        parsed.choices?.[0]?.text ??
        '';
      if (typeof piece === 'string') {
        combined += piece;
      }
    } catch {
      // Ignore malformed SSE chunk
    }
  }
  return combined.trim();
}

function mapHttpProviderError(providerName: string, status: number, detail: string): Error & { statusCode?: number } {
  const cleanDetail = detail.replace(/\s+/g, ' ').trim().slice(0, 220);
  let message = `Gagal menghubungi ${providerName} (HTTP ${status}).`;

  if (status === 401 || status === 403) {
    message = `Autentikasi ${providerName} gagal (HTTP ${status}). Periksa kembali API Key Anda di Pengaturan.`;
  } else if (status === 404) {
    message = `Endpoint atau Model di ${providerName} tidak ditemukan (HTTP 404). Periksa Base URL dan nama Model AI Chat.`;
  } else if (status === 429) {
    message = `Kuota atau rate limit ${providerName} sedang penuh (HTTP 429). Coba lagi beberapa saat atau ganti model.`;
  } else if (status >= 500) {
    message = `Server ${providerName} sedang bermasalah (HTTP ${status}). Silakan coba lagi nanti.`;
  } else if (cleanDetail) {
    message = `${providerName} menolak permintaan (${status}): ${cleanDetail}`;
  }

  const err = new Error(message) as Error & { statusCode?: number };
  err.statusCode = status >= 400 && status < 600 ? status : 502;
  return err;
}

async function postOpenAiChatRequest(
  endpointUrl: string,
  provider: AiProviderId,
  apiKey: string,
  model: string,
  messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }>
): Promise<{ status: number; ok: boolean; text: string; rawBody: string }> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'application/json',
  };

  if (apiKey.trim()) {
    headers.Authorization = `Bearer ${apiKey.trim()}`;
  }

  if (provider === 'openrouter') {
    headers['HTTP-Referer'] = process.env.APP_URL || 'https://tokoscale.app';
    headers['X-OpenRouter-Title'] = 'TokoScale UMKM Finance';
  } else if (provider === 'maia') {
    headers['User-Agent'] = 'curl/8.7.1';
  } else {
    headers['User-Agent'] = 'TokoScale-AI/1.0';
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 45000);

  try {
    const res = await fetch(endpointUrl, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        model,
        messages,
        stream: false,
      }),
      signal: controller.signal,
    });

    const rawBody = await res.text();
    if (!res.ok) {
      let errDetail = rawBody;
      try {
        const parsed = JSON.parse(rawBody);
        errDetail =
          parsed?.error?.message ||
          parsed?.message ||
          parsed?.detail ||
          (typeof parsed?.error === 'string' ? parsed.error : rawBody);
      } catch {
        // Keep text body
      }
      return { status: res.status, ok: false, text: '', rawBody: errDetail };
    }

    if (rawBody.trimStart().startsWith('data:')) {
      const sseText = extractTextFromSseBody(rawBody);
      return { status: res.status, ok: true, text: sseText, rawBody };
    }

    try {
      const parsed = JSON.parse(rawBody);
      const extracted = extractTextFromOpenAiPayload(parsed);
      return { status: res.status, ok: true, text: extracted, rawBody };
    } catch {
      return { status: 502, ok: false, text: '', rawBody: 'Respons dari server AI bukan format JSON yang valid.' };
    }
  } catch (err: any) {
    if (err?.name === 'AbortError') {
      const timeoutErr = new Error(
        `Koneksi ke ${AI_PROVIDER_PRESETS[provider].name} melebihi batas waktu (45 detik).`
      ) as Error & { statusCode?: number };
      timeoutErr.statusCode = 504;
      throw timeoutErr;
    }
    const netErr = new Error(
      `Tidak dapat terhubung ke ${AI_PROVIDER_PRESETS[provider].name}. Periksa Base URL dan koneksi jaringan.`
    ) as Error & { statusCode?: number };
    netErr.statusCode = 502;
    throw netErr;
  } finally {
    clearTimeout(timer);
  }
}

async function callNativeGeminiChat(
  config: AiRuntimeConfig,
  systemInstruction: string,
  history: Array<{ role: 'user' | 'assistant'; content: string }>,
  question: string
): Promise<string> {
  const isCustomKey = Boolean(config.apiKey?.trim());
  const model = (config.model || 'gemini-4-hydrogen').trim();
  const baseUrl = config.baseUrl?.trim() || '';

  // Support OpenAI-compatible Gemini proxy if user explicitly entered /openai
  if (baseUrl.toLowerCase().includes('/openai')) {
    return callOpenAiCompatibleProvider(
      {
        ...config,
        apiKey: config.apiKey?.trim() || process.env.GEMINI_API_KEY || '',
      },
      systemInstruction,
      history,
      question
    );
  }

  const ai = getAiClient(config.apiKey, baseUrl);
  const conversationTurns = history
    .slice(-8)
    .map((m) => `${m.role === 'user' ? 'Pemilik Bisnis' : 'Asisten'}: ${m.content}`)
    .join('\n\n');

  const prompt = conversationTurns
    ? `Riwayat percakapan sebelumnya:\n${conversationTurns}\n\nPertanyaan terbaru Pemilik Bisnis:\n${question}`
    : question;

  try {
    const response = await ai.models.generateContent({
      model,
      contents: prompt,
      config: systemInstruction ? { systemInstruction } : undefined,
    });
    return response.text?.trim() || 'Maaf, saya belum dapat menghasilkan jawaban saat ini.';
  } catch (error: any) {
    const rawMsg = error instanceof Error ? error.message : String(error);
    // Fallback if model doesn't support systemInstruction / developer instruction
    if (
      systemInstruction &&
      (rawMsg.includes('Developer instruction') || rawMsg.includes('systemInstruction'))
    ) {
      try {
        const mergedPrompt = `${systemInstruction}\n\n${prompt}`;
        const retryRes = await ai.models.generateContent({
          model,
          contents: mergedPrompt,
        });
        return retryRes.text?.trim() || 'Maaf, saya belum dapat menghasilkan jawaban saat ini.';
      } catch (retryErr) {
        const mapped = handleGeminiError(retryErr, isCustomKey);
        const err = new Error(mapped.message) as Error & { statusCode?: number };
        err.statusCode = mapped.status;
        throw err;
      }
    }
    const mapped = handleGeminiError(error, isCustomKey);
    const err = new Error(mapped.message) as Error & { statusCode?: number };
    err.statusCode = mapped.status;
    throw err;
  }
}

async function callNativeGeminiEndpointDirect(
  endpointUrl: string,
  apiKey: string,
  systemInstruction: string,
  history: Array<{ role: 'user' | 'assistant'; content: string }>,
  question: string
): Promise<string> {
  validateSafeAiBaseUrl(endpointUrl);
  const conversationTurns = history
    .slice(-8)
    .map((m) => `${m.role === 'user' ? 'Pemilik Bisnis' : 'Asisten'}: ${m.content}`)
    .join('\n\n');
  const prompt = conversationTurns
    ? `Riwayat percakapan sebelumnya:\n${conversationTurns}\n\nPertanyaan terbaru Pemilik Bisnis:\n${question}`
    : question;

  const res = await fetch(endpointUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(apiKey.trim() ? { 'x-goog-api-key': apiKey.trim() } : {}),
    },
    body: JSON.stringify({
      ...(systemInstruction
        ? { system_instruction: { parts: [{ text: systemInstruction }] } }
        : {}),
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
    }),
  });

  const rawBody = await res.text();
  if (!res.ok) {
    throw mapHttpProviderError('Custom Proxy (Gemini)', res.status, rawBody);
  }
  const parsed = JSON.parse(rawBody);
  const text = parsed?.candidates?.[0]?.content?.parts?.map((p: any) => p.text || '').join('').trim();
  return text || 'Maaf, respons dari Custom Proxy kosong.';
}

async function callOpenAiCompatibleProvider(
  config: AiRuntimeConfig,
  systemInstruction: string,
  history: Array<{ role: 'user' | 'assistant'; content: string }>,
  question: string
): Promise<string> {
  const provider = config.provider;
  const preset = AI_PROVIDER_PRESETS[provider];
  const providerName = preset.name;
  const model = (config.model || preset.defaultModel).trim();
  const apiKey = (config.apiKey || '').trim();

  if (preset.requiresApiKey && !apiKey && provider !== 'custom') {
    const err = new Error(`API Key ${providerName} belum diisi. Atur API Key di menu Pengaturan.`) as Error & {
      statusCode?: number;
    };
    err.statusCode = 400;
    throw err;
  }

  if (provider === 'custom' && !config.baseUrl?.trim()) {
    const err = new Error('Base URL untuk Custom Proxy wajib diisi di menu Pengaturan.') as Error & {
      statusCode?: number;
    };
    err.statusCode = 400;
    throw err;
  }

  // If user pasted a direct :generateContent Gemini proxy URL inside Custom Proxy
  if (provider === 'custom' && config.baseUrl.includes(':generateContent')) {
    return callNativeGeminiEndpointDirect(config.baseUrl.trim(), apiKey, systemInstruction, history, question);
  }

  const { primaryUrl, fallbackUrl } = resolveOpenAiEndpoint(provider, config.baseUrl);
  const messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }> = [
    ...(systemInstruction ? [{ role: 'system' as const, content: systemInstruction }] : []),
    ...history.slice(-8).map((m) => ({
      role: m.role,
      content: m.content,
    })),
    { role: 'user' as const, content: question },
  ];

  let activeEndpointUrl = primaryUrl;
  let result = await postOpenAiChatRequest(activeEndpointUrl, provider, apiKey, model, messages);

  // Automatic fallback for Custom Proxy root URL if /v1/chat/completions returns 404
  if (!result.ok && result.status === 404 && fallbackUrl) {
    activeEndpointUrl = fallbackUrl;
    result = await postOpenAiChatRequest(activeEndpointUrl, provider, apiKey, model, messages);
  }

  // Automatic retry if target model rejects `system` role (e.g. o1-mini / gemma variants)
  if (
    !result.ok &&
    result.status === 400 &&
    systemInstruction &&
    /system|developer|role/i.test(result.rawBody)
  ) {
    const mergedMessages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }> = [
      ...history.slice(-8).map((m) => ({
        role: m.role,
        content: m.content,
      })),
      {
        role: 'user' as const,
        content: `Instruksi Sistem:\n${systemInstruction}\n\nPertanyaan:\n${question}`,
      },
    ];
    result = await postOpenAiChatRequest(activeEndpointUrl, provider, apiKey, model, mergedMessages);
  }

  if (!result.ok) {
    throw mapHttpProviderError(providerName, result.status, result.rawBody);
  }

  if (!result.text) {
    const err = new Error(
      `${providerName} tidak mengembalikan teks jawaban. Pastikan nama Model (${model}) valid untuk chat.`
    ) as Error & { statusCode?: number };
    err.statusCode = 502;
    throw err;
  }

  return result.text;
}

export function normalizeAiRuntimeConfig(raw?: Partial<AiRuntimeConfig>): AiRuntimeConfig {
  const provider: AiProviderId = isValidAiProviderId(raw?.provider) ? raw!.provider : 'default';
  const preset = AI_PROVIDER_PRESETS[provider];

  if (provider === 'default') {
    return {
      provider: 'default',
      baseUrl: '',
      model: raw?.model?.trim() || 'gemini-4-hydrogen',
      apiKey: process.env.GEMINI_API_KEY || '',
    };
  }

  return {
    provider,
    baseUrl: (raw?.baseUrl ?? preset.defaultBaseUrl).trim(),
    model: (raw?.model ?? preset.defaultModel).trim() || preset.defaultModel,
    apiKey: (raw?.apiKey ?? '').trim(),
  };
}

export async function runChatWithAiProvider(
  configInput: Partial<AiRuntimeConfig> | undefined,
  systemInstruction: string,
  history: Array<{ role: 'user' | 'assistant'; content: string }>,
  question: string
): Promise<{ text: string; provider: AiProviderId; model: string }> {
  const config = normalizeAiRuntimeConfig(configInput);

  if (config.provider === 'default') {
    const text = await callNativeGeminiChat(
      {
        provider: 'default',
        baseUrl: '',
        model: config.model || 'gemini-4-hydrogen',
        apiKey: process.env.GEMINI_API_KEY || '',
      },
      systemInstruction,
      history,
      question
    );
    return { text, provider: 'default', model: config.model || 'gemini-4-hydrogen' };
  }

  if (config.provider === 'gemini') {
    const text = await callNativeGeminiChat(config, systemInstruction, history, question);
    return { text, provider: 'gemini', model: config.model };
  }

  const text = await callOpenAiCompatibleProvider(config, systemInstruction, history, question);
  return { text, provider: config.provider, model: config.model };
}

export async function testAiProviderConnection(configInput: Partial<AiRuntimeConfig>): Promise<{
  ok: true;
  provider: AiProviderId;
  providerName: string;
  model: string;
  latencyMs: number;
  replyPreview: string;
}> {
  const config = normalizeAiRuntimeConfig(configInput);
  const startedAt = Date.now();
  const result = await runChatWithAiProvider(
    config,
    'Kamu adalah asisten uji koneksi API. Jawab sangat singkat maksimal 1 kalimat.',
    [],
    'Balas singkat dengan "Koneksi AI berhasil!" jika pesan ini diterima.'
  );
  return {
    ok: true,
    provider: result.provider,
    providerName: AI_PROVIDER_PRESETS[result.provider].name,
    model: result.model,
    latencyMs: Date.now() - startedAt,
    replyPreview: result.text.slice(0, 140),
  };
}

export interface BusinessAiContext {
  businessName: string;
  businessCategory: string;
  aiStyle: string;
  summary: DashboardSummary;
  products: Array<{
    name: string;
    sellingPrice: number;
    currentCost: number;
    unit: string;
    totalQuantitySold?: number;
    totalRevenue?: number;
    grossProfit?: number;
    profitMargin?: number;
  }>;
  receivablesSummary: { totalOutstanding: number; overdueCount: number };
  payablesSummary: { totalOutstanding: number; overdueCount: number };
}

export async function generateFinancialAssistantReply(
  question: string,
  history: Array<{ role: 'user' | 'assistant'; content: string }>,
  context: BusinessAiContext,
  aiConfig?: Partial<AiRuntimeConfig>
): Promise<{ reply: string; provider: AiProviderId; model: string }> {
  const dataSnapshot = {
    bisnis: {
      nama: context.businessName,
      kategori: context.businessCategory,
    },
    periode: context.summary.period,
    dataCukup: context.summary.hasSufficientData,
    ringkasanKeuangan: {
      totalOmzet: formatIDR(context.summary.kpis.totalRevenue),
      omzetPeriodeSebelumnya: formatIDR(context.summary.kpis.prevRevenue),
      perubahanOmzetPersen: context.summary.kpis.revenueChangePct,
      totalPengeluaran: formatIDR(context.summary.kpis.totalExpense),
      pengeluaranPeriodeSebelumnya: formatIDR(context.summary.kpis.prevExpense),
      perubahanPengeluaranPersen: context.summary.kpis.expenseChangePct,
      estimasiLaba: formatIDR(context.summary.kpis.estimatedProfit),
      hppProdukTerjual: formatIDR(context.summary.kpis.totalCOGS),
      labaKotorProduk: formatIDR(context.summary.kpis.grossProfit),
      saldoKasSaatIni: formatIDR(context.summary.kpis.cashBalance),
      totalPiutangBelumLunas: formatIDR(context.receivablesSummary.totalOutstanding),
      piutangTerlambat: context.receivablesSummary.overdueCount,
      totalHutangBelumLunas: formatIDR(context.payablesSummary.totalOutstanding),
      hutangTerlambat: context.payablesSummary.overdueCount,
    },
    pengeluaranPerKategori: context.summary.expenseBreakdown.map((e) => ({
      kategori: e.category,
      nominal: formatIDR(e.amount),
      porsiPersen: e.percentage,
    })),
    produk: context.products.slice(0, 15).map((p) => ({
      nama: p.name,
      hargaJual: formatIDR(p.sellingPrice),
      hpp: formatIDR(p.currentCost),
      marginPersen:
        p.sellingPrice > 0
          ? Number((((p.sellingPrice - p.currentCost) / p.sellingPrice) * 100).toFixed(1))
          : 0,
      terjualPeriodeIni: p.totalQuantitySold ?? 0,
      omzetPeriodeIni: formatIDR(p.totalRevenue ?? 0),
      profitPeriodeIni: formatIDR(p.grossProfit ?? 0),
    })),
    transaksiTerbaru: context.summary.recentTransactions.slice(0, 10).map((t) => ({
      tanggal: t.transactionDate,
      jenis: t.type,
      kategori: t.categoryName,
      deskripsi: t.description,
      nominal: formatIDR(t.amount),
    })),
  };

  const systemInstruction = `Anda adalah Penasihat Keuangan Bisnis Senior di TokoScale yang berkomunikasi dalam Bahasa Indonesia formal, objektif, terstruktur, dan profesional untuk pemilik serta pengelola usaha UMKM.

ATURAN PENULISAN DAN AKURASI DATA (WAJIB DIPATUHI):
1. Gunakan selalu sapaan formal "Anda" (jangan gunakan kata tidak baku seperti "kamu", "aku", atau bahasa gaul).
2. Gunakan hanya angka, tanggal, transaksi, dan nama produk dari DATA KEUANGAN AKTUAL di bawah ini. Dilarang mengarang angka, asumsi persentase, atau transaksi fiktif.
3. Apabila data belum tersedia atau "dataCukup": false, sampaikan secara profesional bahwa data keuangan pada periode ini belum memadai untuk analisis menyeluruh, lalu sarankan pencatatan transaksi terlebih dahulu.
4. ATURAN FORMAT KETAT: Dilarang keras menggunakan simbol Markdown atau simbol dekoratif AI dalam bentuk apa pun, termasuk tanda bintang (* atau **), pagar (# atau ###), backtick (\`), garis pemisah (---), kutipan (>), tanda tilde (~), ataupun emoji. Tulis menggunakan teks biasa yang rapi dengan penomoran angka (1., 2., 3.) bila menyajikan daftar.
5. Susun jawaban menggunakan struktur bagian berikut (tulis judul bagian sebagai teks biasa diikuti baris baru):
   Ringkasan Eksekutif
   (Ringkasan kondisi atau jawaban utama secara padat dan profesional dalam 1-2 kalimat)

   Data Pendukung
   (Daftar angka aktual relevan bernomor 1., 2., 3. dalam format Rupiah)

   Analisis dan Insight
   (Penjelasan profesional mengenai implikasi angka tersebut terhadap profitabilitas, efisiensi biaya, dan kesehatan kas bisnis)

   Rekomendasi Strategis
   (Langkah tindak lanjut yang terukur, konkret, dan bernomor 1., 2., 3.)

   Catatan Kelengkapan Data
   (Keterangan objektif apabila terdapat data yang belum lengkap, seperti HPP produk yang belum diisi atau jumlah transaksi yang masih terbatas)
6. Kedalaman analisis: ${context.aiStyle === 'detail' ? 'komprehensif dengan penjabaran margin kotor, rasio biaya terhadap omzet, dan evaluasi arus kas' : 'padat, lugas, dan berfokus pada keputusan bisnis utama'}.

DATA KEUANGAN AKTUAL BISNIS:
${JSON.stringify(dataSnapshot, null, 2)}`;

  const res = await runChatWithAiProvider(aiConfig, systemInstruction, history, question);
  return {
    reply: formatCleanAiText(res.text),
    provider: res.provider,
    model: res.model,
  };
}

export async function generateBusinessInsights(
  context: BusinessAiContext
): Promise<Array<{ title: string; detail: string; sentiment: 'positive' | 'warning' | 'neutral'; recommendation: string }>> {
  if (!context.summary.hasSufficientData) {
    return [
      {
        title: 'Belum cukup data untuk analisis akurat',
        detail: 'Belum cukup data untuk memberikan analisis yang akurat. Tambahkan transaksi terlebih dahulu.',
        sentiment: 'neutral',
        recommendation: 'Mulai catat minimal 3 transaksi pemasukan dan pengeluaran agar AI dapat memetakan tren bisnis kamu.',
      },
    ];
  }

  const ai = getAiClient();
  const payload = {
    bisnis: context.businessName,
    periode: context.summary.period,
    kpis: context.summary.kpis,
    expenseBreakdown: context.summary.expenseBreakdown,
    topProducts: context.products.slice(0, 6),
  };

  try {
    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: `Hasilkan 3 sampai 4 insight keuangan singkat berbasis data aktual berikut:\n${JSON.stringify(payload)}`,
      config: {
        systemInstruction:
          'Kamu adalah analis keuangan UMKM. Hasilkan insight objektif dalam Bahasa Indonesia sederhana hanya dari angka JSON yang diberikan. Jangan mengarang angka. Gunakan format Rupiah seperti Rp150.000.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              detail: { type: Type.STRING },
              sentiment: { type: Type.STRING },
              recommendation: { type: Type.STRING },
            },
            required: ['title', 'detail', 'sentiment', 'recommendation'],
          },
        },
      },
    });

    const parsed = JSON.parse((response.text ?? '[]').trim());
    if (!Array.isArray(parsed) || parsed.length === 0) {
      return [];
    }
    return parsed.map((item) => ({
      title: String(item.title || 'Insight Keuangan'),
      detail: String(item.detail || ''),
      sentiment:
        item.sentiment === 'positive' || item.sentiment === 'warning' ? item.sentiment : 'neutral',
      recommendation: String(item.recommendation || ''),
    }));
  } catch (error) {
    const mapped = handleGeminiError(error);
    const err = new Error(mapped.message) as Error & { statusCode?: number };
    err.statusCode = mapped.status;
    throw err;
  }
}

export async function parseReceiptWithGemini(
  base64Data: string,
  mimeType: string,
  availableExpenseCategories: string[]
): Promise<ParsedReceiptDraft> {
  const ai = getAiClient();

  try {
    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: {
        parts: [
          {
            inlineData: {
              mimeType,
              data: base64Data,
            },
          },
          {
            text: `Ekstrak data dari nota/struk belanja Indonesia ini ke format JSON terstruktur.
Kategori pengeluaran yang tersedia: ${availableExpenseCategories.join(', ')}.
ATURAN PENTING:
- Jika tanggal tidak jelas/tidak terlihat, kosongkan string date (""), jangan menebak.
- Jika total tidak terbaca jelas, isi 0 dan tambahkan peringatan di warnings.
- Jika nama barang buram/kurang jelas, tandai uncertain: true pada item tersebut.
- Isi confidence: "high", "medium", atau "low" sesuai kejelasan foto struk.
- Semua nominal dalam bilangan bulat Rupiah (tanpa titik/koma desimal).`,
          },
        ],
      },
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            storeName: { type: Type.STRING },
            date: { type: Type.STRING, description: 'Format YYYY-MM-DD jika terbaca, atau string kosong' },
            receiptNumber: { type: Type.STRING },
            paymentMethod: { type: Type.STRING },
            items: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  name: { type: Type.STRING },
                  quantity: { type: Type.NUMBER },
                  unitPrice: { type: Type.INTEGER },
                  total: { type: Type.INTEGER },
                  uncertain: { type: Type.BOOLEAN },
                },
                required: ['name', 'quantity', 'unitPrice', 'total'],
              },
            },
            subtotal: { type: Type.INTEGER },
            tax: { type: Type.INTEGER },
            total: { type: Type.INTEGER },
            suggestedCategory: { type: Type.STRING },
            confidence: { type: Type.STRING },
            warnings: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
            rawText: { type: Type.STRING },
          },
          required: ['storeName', 'date', 'items', 'total', 'suggestedCategory', 'confidence', 'warnings'],
        },
      },
    });

    const parsed = JSON.parse((response.text ?? '{}').trim());
    return {
      storeName: String(parsed.storeName || ''),
      date: String(parsed.date || ''),
      receiptNumber: String(parsed.receiptNumber || ''),
      paymentMethod: String(parsed.paymentMethod || 'Tunai'),
      items: Array.isArray(parsed.items)
        ? parsed.items.map((it: any) => ({
            name: String(it.name || 'Item tidak terbaca'),
            quantity: Number(it.quantity) || 1,
            unitPrice: Math.round(Number(it.unitPrice) || 0),
            total: Math.round(Number(it.total) || 0),
            uncertain: Boolean(it.uncertain),
          }))
        : [],
      subtotal: Math.round(Number(parsed.subtotal) || 0),
      tax: Math.round(Number(parsed.tax) || 0),
      total: Math.round(Number(parsed.total) || 0),
      suggestedCategory: String(parsed.suggestedCategory || 'Lainnya'),
      confidence:
        parsed.confidence === 'high' || parsed.confidence === 'low' ? parsed.confidence : 'medium',
      warnings: Array.isArray(parsed.warnings) ? parsed.warnings.map(String) : [],
      rawText: String(parsed.rawText || ''),
    };
  } catch (error) {
    const mapped = handleGeminiError(error);
    const err = new Error(mapped.message) as Error & { statusCode?: number };
    err.statusCode = mapped.status;
    throw err;
  }
}

export async function suggestCategoryFast(
  description: string,
  type: 'income' | 'expense',
  categories: string[]
): Promise<{ category: string }> {
  const ai = getAiClient();
  try {
    const response = await ai.models.generateContent({
      model: 'gemini-3.1-flash-lite',
      contents: `Pilih SATU kategori terbaik dari daftar berikut untuk transaksi ${type === 'income' ? 'pemasukan' : 'pengeluaran'} berjudul "${description}": ${categories.join(', ')}.`,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            category: { type: Type.STRING },
          },
          required: ['category'],
        },
      },
    });
    const parsed = JSON.parse((response.text ?? '{}').trim());
    const chosen = categories.includes(parsed.category) ? parsed.category : categories[0] || 'Lainnya';
    return { category: chosen };
  } catch (error) {
    console.warn('Fast category suggestion fallback:', error);
    return { category: categories[0] || 'Lainnya' };
  }
}
