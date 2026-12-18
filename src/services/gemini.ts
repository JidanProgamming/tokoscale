import { GoogleGenAI, Type } from '@google/genai';
import { AI_PROVIDER_PRESETS, isValidAiProviderId, type AiProviderId } from '../shared/aiProviders.ts';
import type { ParsedReceiptDraft } from '../shared/types.ts';
import { formatCleanAiText } from '../shared/aiTextFormat.ts';
import {
  mapHttpProviderError,
  normalizeUserBaseUrl,
  parseOpenAiResponseBody,
  resolveGeminiRestEndpoint,
  resolveOpenAiEndpoint,
  validateSafeAiBaseUrl,
  type AiRuntimeConfig,
  type BusinessAiContext,
} from '../shared/aiEndpoint.ts';
import { buildFinancialAssistantSystemInstruction } from '../shared/aiFinancialPrompt.ts';

export type { AiRuntimeConfig, BusinessAiContext };
export { validateSafeAiBaseUrl };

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

function handleGeminiError(
  error: unknown,
  isCustomKey = false
): { status: number; message: string; upstreamError: boolean } {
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
      upstreamError: true,
      message: isCustomKey
        ? 'API Key Google Gemini tidak valid atau tidak memiliki izin. Periksa kembali API Key di Pengaturan.'
        : 'Konfigurasi Gemini API key perlu diperiksa di Settings > Secrets.',
    };
  }
  if (msg.includes('404') || msg.includes('NOT_FOUND')) {
    return {
      status: 404,
      upstreamError: true,
      message:
        'Model Google Gemini tidak ditemukan atau tidak didukung. Pilih model seperti gemini-4-hydrogen atau gemini-2.5-flash.',
    };
  }
  if (msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED')) {
    return {
      status: 429,
      upstreamError: true,
      message: 'Kuota permintaan Google Gemini sedang penuh (429). Silakan coba beberapa saat lagi.',
    };
  }
  if (msg.includes('400')) {
    return {
      status: 400,
      upstreamError: true,
      message: `Permintaan Google Gemini ditolak: ${msg.slice(0, 180)}`,
    };
  }
  return {
    status: 500,
    upstreamError: false,
    message: 'Asisten AI Google Gemini sedang mengalami gangguan. Silakan coba kembali.',
  };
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
    Accept: 'application/json, text/event-stream',
  };

  if (apiKey.trim()) {
    headers.Authorization = `Bearer ${apiKey.trim()}`;
  }

  if (provider === 'openrouter') {
    headers['HTTP-Referer'] = process.env.APP_URL || 'https://tokoscale.app';
    headers['X-Title'] = 'TokoScale UMKM Finance';
    headers['X-OpenRouter-Title'] = 'TokoScale UMKM Finance';
  } else if (provider === 'maia') {
    headers['User-Agent'] = 'curl/8.7.1';
  } else {
    headers['User-Agent'] = 'TokoScale-AI/1.0';
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 30000);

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
    const contentType = res.headers.get('content-type') || '';

    if (!res.ok) {
      return { status: res.status, ok: false, text: '', rawBody };
    }

    const parsed = parseOpenAiResponseBody(rawBody, contentType);
    if (!parsed.ok) {
      return {
        status: 502,
        ok: false,
        text: '',
        rawBody: parsed.detail || 'Respons dari server AI tidak valid.',
      };
    }

    return { status: res.status, ok: true, text: parsed.text, rawBody };
  } catch (err: any) {
    if (err?.name === 'AbortError') {
      const timeoutErr = new Error(
        `Koneksi ke ${AI_PROVIDER_PRESETS[provider].name} melebihi batas waktu (30 detik).`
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

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 30000);

  try {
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
      signal: controller.signal,
    });

    const rawBody = await res.text();
    if (!res.ok) {
      throw mapHttpProviderError('Google Gemini', res.status, rawBody);
    }
    const parsed = JSON.parse(rawBody);
    const text = parsed?.candidates?.[0]?.content?.parts
      ?.map((p: any) => p.text || '')
      .join('')
      .trim();
    return text || 'Maaf, respons dari endpoint Gemini kosong.';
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
  const baseUrl = normalizeUserBaseUrl(config.baseUrl || '');

  if (baseUrl) {
    const resolved = resolveGeminiRestEndpoint(baseUrl, model);
    if (resolved.mode === 'openai') {
      return callOpenAiCompatibleProvider(
        {
          ...config,
          baseUrl: resolved.url,
          apiKey: config.apiKey?.trim() || process.env.GEMINI_API_KEY || '',
        },
        systemInstruction,
        history,
        question
      );
    }
    if (baseUrl.includes(':generateContent')) {
      return callNativeGeminiEndpointDirect(
        resolved.url,
        config.apiKey?.trim() || process.env.GEMINI_API_KEY || '',
        systemInstruction,
        history,
        question
      );
    }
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
        const err = new Error(mapped.message) as Error & {
          statusCode?: number;
          upstreamError?: boolean;
        };
        err.statusCode = mapped.status;
        err.upstreamError = mapped.upstreamError;
        throw err;
      }
    }
    const mapped = handleGeminiError(error, isCustomKey);
    const err = new Error(mapped.message) as Error & {
      statusCode?: number;
      upstreamError?: boolean;
    };
    err.statusCode = mapped.status;
    err.upstreamError = mapped.upstreamError;
    throw err;
  }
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
      upstreamError?: boolean;
    };
    err.statusCode = 400;
    err.upstreamError = true;
    throw err;
  }

  if (provider === 'custom' && !config.baseUrl?.trim()) {
    const err = new Error('Base URL untuk Custom Proxy wajib diisi di menu Pengaturan.') as Error & {
      statusCode?: number;
      upstreamError?: boolean;
    };
    err.statusCode = 400;
    err.upstreamError = true;
    throw err;
  }

  if (provider === 'custom' && config.baseUrl.includes(':generateContent')) {
    return callNativeGeminiEndpointDirect(
      normalizeUserBaseUrl(config.baseUrl),
      apiKey,
      systemInstruction,
      history,
      question
    );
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

  if (!result.ok && result.status === 404 && fallbackUrl) {
    activeEndpointUrl = fallbackUrl;
    result = await postOpenAiChatRequest(activeEndpointUrl, provider, apiKey, model, messages);
  }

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
    ) as Error & { statusCode?: number; upstreamError?: boolean };
    err.statusCode = 502;
    err.upstreamError = true;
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
      model: raw?.model?.trim() || preset.defaultModel,
      apiKey: process.env.GEMINI_API_KEY || '',
    };
  }

  const normalizedBase = normalizeUserBaseUrl((raw?.baseUrl ?? preset.defaultBaseUrl).trim());
  return {
    provider,
    baseUrl: normalizedBase || preset.defaultBaseUrl,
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
    'Anda adalah asisten uji koneksi API. Jawab sangat singkat maksimal 1 kalimat.',
    [],
    'Balas singkat dengan "Koneksi AI berhasil!" jika pesan ini diterima.'
  );
  return {
    ok: true,
    provider: result.provider,
    providerName: AI_PROVIDER_PRESETS[result.provider].name,
    model: result.model,
    latencyMs: Date.now() - startedAt,
    replyPreview: formatCleanAiText(result.text).slice(0, 140),
  };
}

export async function generateFinancialAssistantReply(
  question: string,
  history: Array<{ role: 'user' | 'assistant'; content: string }>,
  context: BusinessAiContext,
  aiConfig?: Partial<AiRuntimeConfig>
): Promise<{ reply: string; provider: AiProviderId; model: string }> {
  const systemInstruction = buildFinancialAssistantSystemInstruction(context);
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
        recommendation:
          'Mulai catat minimal 3 transaksi pemasukan dan pengeluaran agar AI dapat memetakan tren bisnis Anda.',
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
          'Anda adalah analis keuangan UMKM. Hasilkan insight objektif dalam Bahasa Indonesia formal hanya dari angka JSON yang diberikan. Jangan mengarang angka. Gunakan format Rupiah seperti Rp150.000.',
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
