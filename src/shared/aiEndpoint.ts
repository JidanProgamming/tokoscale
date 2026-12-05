import { AI_PROVIDER_PRESETS, isValidAiProviderId, type AiProviderId } from './aiProviders.ts';
import type { DashboardSummary } from './types.ts';

export interface AiRuntimeConfig {
  provider: AiProviderId;
  baseUrl: string;
  model: string;
  apiKey: string;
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

  if (host.startsWith('fc') || host.startsWith('fd') || host.startsWith('fe80:')) {
    return true;
  }

  return false;
}

export function normalizeUserBaseUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) {
    return trimmed;
  }
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed)) {
    return trimmed;
  }
  return `https://${trimmed.replace(/^\/+/, '')}`;
}

export function validateSafeAiBaseUrl(rawUrl: string): URL {
  const normalized = normalizeUserBaseUrl(rawUrl);
  let parsed: URL;
  try {
    parsed = new URL(normalized);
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
    const err = new Error('Base URL tujuan lokal atau privat tidak diizinkan demi keamanan server.') as Error & {
      statusCode?: number;
    };
    err.statusCode = 400;
    throw err;
  }

  return parsed;
}

export function normalizeAiRuntimeConfigClient(
  raw?: Partial<AiRuntimeConfig>
): AiRuntimeConfig {
  const provider: AiProviderId = isValidAiProviderId(raw?.provider) ? raw!.provider : 'default';
  const preset = AI_PROVIDER_PRESETS[provider];

  if (provider === 'default') {
    return {
      provider: 'default',
      baseUrl: '',
      model: raw?.model?.trim() || preset.defaultModel,
      apiKey: '',
    };
  }

  const rawBase = (raw?.baseUrl ?? '').trim();
  return {
    provider,
    baseUrl: normalizeUserBaseUrl(rawBase || preset.defaultBaseUrl),
    model: (raw?.model ?? preset.defaultModel).trim() || preset.defaultModel,
    apiKey: (raw?.apiKey ?? '').trim(),
  };
}

export function resolveOpenAiEndpoint(
  provider: AiProviderId,
  rawBaseUrl: string
): { primaryUrl: string; fallbackUrl?: string } {
  const preset = AI_PROVIDER_PRESETS[provider];
  const effectiveUrl = normalizeUserBaseUrl(rawBaseUrl) || preset.defaultBaseUrl;
  const parsed = validateSafeAiBaseUrl(effectiveUrl);

  const cleanHref = parsed.href.replace(/\/+$/, '');
  const cleanPath = parsed.pathname.replace(/\/+$/, '');

  if (cleanPath.toLowerCase().endsWith('/chat/completions')) {
    return { primaryUrl: cleanHref };
  }

  if (provider === 'openrouter') {
    if (
      parsed.hostname === 'openrouter.ai' &&
      (!cleanPath || cleanPath === '/' || cleanPath === '/api' || cleanPath === '/v1')
    ) {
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

  if (!cleanPath || cleanPath === '/') {
    return {
      primaryUrl: `${parsed.origin}/v1/chat/completions`,
      fallbackUrl: `${parsed.origin}/chat/completions`,
    };
  }

  return { primaryUrl: `${cleanHref}/chat/completions` };
}

export function resolveGeminiRestEndpoint(
  rawBaseUrl: string,
  model: string
): { mode: 'openai' | 'native'; url: string } {
  const effectiveBase =
    normalizeUserBaseUrl(rawBaseUrl) || 'https://generativelanguage.googleapis.com/v1beta';
  const parsed = validateSafeAiBaseUrl(effectiveBase);
  const cleanHref = parsed.href.replace(/\/+$/, '');
  const cleanPath = parsed.pathname.replace(/\/+$/, '');

  if (
    cleanPath.toLowerCase().includes('/openai') ||
    cleanPath.toLowerCase().endsWith('/chat/completions')
  ) {
    return {
      mode: 'openai',
      url: cleanPath.toLowerCase().endsWith('/chat/completions')
        ? cleanHref
        : `${cleanHref}/chat/completions`,
    };
  }

  if (cleanPath.includes(':generateContent')) {
    return { mode: 'native', url: cleanHref };
  }

  const cleanModel = (model || 'gemini-4-hydrogen').trim().replace(/^models\//, '');
  if (!cleanPath || cleanPath === '/') {
    return {
      mode: 'native',
      url: `${parsed.origin}/v1beta/models/${encodeURIComponent(cleanModel)}:generateContent`,
    };
  }
  if (/\/v1(beta)?$/i.test(cleanPath)) {
    return {
      mode: 'native',
      url: `${cleanHref}/models/${encodeURIComponent(cleanModel)}:generateContent`,
    };
  }
  return {
    mode: 'native',
    url: `${cleanHref}/v1beta/models/${encodeURIComponent(cleanModel)}:generateContent`,
  };
}

export function stripThinkTags(text: string): string {
  const withoutThink = text.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
  return withoutThink || text.replace(/<\/?think>/gi, '').trim();
}

export function extractTextFromOpenAiPayload(data: any): string {
  if (!data) return '';

  const choice = Array.isArray(data.choices) ? data.choices[0] : undefined;
  if (choice) {
    const content = choice.message?.content ?? choice.delta?.content;
    if (typeof content === 'string' && content.trim()) {
      return stripThinkTags(content.trim());
    }
    if (Array.isArray(content)) {
      const joined = content
        .map((part: any) => (typeof part === 'string' ? part : part?.text || part?.content || ''))
        .join('')
        .trim();
      if (joined) return stripThinkTags(joined);
    }
    if (typeof choice.text === 'string' && choice.text.trim()) {
      return stripThinkTags(choice.text.trim());
    }
    if (typeof choice.message?.reasoning_content === 'string' && choice.message.reasoning_content.trim()) {
      return stripThinkTags(choice.message.reasoning_content.trim());
    }
    if (typeof choice.message?.reasoning === 'string' && choice.message.reasoning.trim()) {
      return stripThinkTags(choice.message.reasoning.trim());
    }
  }

  if (typeof data.output_text === 'string' && data.output_text.trim()) {
    return stripThinkTags(data.output_text.trim());
  }

  if (Array.isArray(data.output)) {
    const joined = data.output
      .flatMap((item: any) => (Array.isArray(item?.content) ? item.content : []))
      .map((part: any) => part?.text || '')
      .join('')
      .trim();
    if (joined) return stripThinkTags(joined);
  }

  if (typeof data.response === 'string' && data.response.trim()) {
    return stripThinkTags(data.response.trim());
  }

  if (Array.isArray(data.content)) {
    const joined = data.content
      .map((part: any) => (typeof part === 'string' ? part : part?.text || ''))
      .join('')
      .trim();
    if (joined) return stripThinkTags(joined);
  }

  if (Array.isArray(data.candidates)) {
    const geminiText = data.candidates?.[0]?.content?.parts
      ?.map((p: any) => p?.text || '')
      .join('')
      .trim();
    if (geminiText) return stripThinkTags(geminiText);
  }

  return '';
}

export function extractTextFromSseBody(rawText: string): string {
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
        parsed.delta?.text ??
        '';
      if (typeof piece === 'string') {
        combined += piece;
      }
    } catch {
      // Ignore non-JSON SSE keepalive/metadata lines
    }
  }
  return stripThinkTags(combined.trim());
}

export function parseOpenAiResponseBody(
  rawBody: string,
  contentType = ''
): { ok: boolean; text: string; detail?: string } {
  const trimmed = rawBody.trim();
  const looksLikeSse =
    contentType.toLowerCase().includes('text/event-stream') ||
    trimmed.startsWith('data:') ||
    /(?:^|\n)\s*data:\s*(\{|\[DONE\])/.test(trimmed);

  if (looksLikeSse) {
    const sseText = extractTextFromSseBody(rawBody);
    return { ok: true, text: sseText };
  }

  try {
    const parsed = JSON.parse(rawBody);
    if (parsed?.error && !parsed?.choices && !parsed?.output_text && !parsed?.candidates) {
      const errMsg =
        parsed.error?.message ||
        (typeof parsed.error === 'string' ? parsed.error : JSON.stringify(parsed.error));
      return { ok: false, text: '', detail: String(errMsg) };
    }
    const extracted = extractTextFromOpenAiPayload(parsed);
    return { ok: true, text: extracted };
  } catch {
    if (trimmed && !trimmed.startsWith('<')) {
      return {
        ok: false,
        text: '',
        detail: `Respons dari server AI bukan JSON yang valid: ${trimmed.slice(0, 140)}`,
      };
    }
    return {
      ok: false,
      text: '',
      detail: 'Server AI mengembalikan halaman HTML atau format yang tidak dikenali. Periksa Base URL Anda.',
    };
  }
}

export function extractErrorMessageFromBody(rawBody: string): string {
  const trimmed = rawBody.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('<')) {
    const titleMatch = trimmed.match(/<title>([^<]+)<\/title>/i);
    return titleMatch ? titleMatch[1].trim() : 'Endpoint mengembalikan halaman HTML (bukan API JSON).';
  }
  try {
    const parsed = JSON.parse(trimmed);
    const msg =
      parsed?.error?.message ||
      parsed?.message ||
      parsed?.detail ||
      parsed?.error_description ||
      (typeof parsed?.error === 'string' ? parsed.error : '');
    return String(msg || trimmed);
  } catch {
    return trimmed;
  }
}

export function mapHttpProviderError(
  providerName: string,
  status: number,
  detail: string
): Error & { statusCode?: number; upstreamError?: boolean } {
  const cleanDetail = extractErrorMessageFromBody(detail).replace(/\s+/g, ' ').trim().slice(0, 220);
  let message = `Gagal menghubungi ${providerName} (HTTP ${status}).`;

  if (status === 401) {
    message = `Autentikasi ${providerName} gagal (HTTP 401). Periksa kembali API Key Anda di Pengaturan.`;
  } else if (status === 402) {
    message = `Saldo atau kredit akun ${providerName} tidak mencukupi (HTTP 402). ${cleanDetail}`.trim();
  } else if (status === 403) {
    message = `Akses ke ${providerName} ditolak (HTTP 403). Periksa izin API Key atau Base URL Anda.`;
  } else if (status === 404) {
    message = `Endpoint atau Model di ${providerName} tidak ditemukan (HTTP 404). Periksa Base URL dan nama Model AI Chat.`;
  } else if (status === 429) {
    message = `Kuota atau rate limit ${providerName} sedang penuh (HTTP 429). Coba lagi beberapa saat atau ganti model.`;
  } else if (status >= 500) {
    message = `Server ${providerName} sedang bermasalah (HTTP ${status}). ${cleanDetail || 'Silakan coba lagi nanti.'}`;
  } else if (cleanDetail) {
    message = `${providerName} menolak permintaan (${status}): ${cleanDetail}`;
  }

  const err = new Error(message) as Error & { statusCode?: number; upstreamError?: boolean };
  err.statusCode = status >= 400 && status < 600 ? status : 502;
  err.upstreamError = true;
  return err;
}
