import { AI_PROVIDER_PRESETS, type AiProviderId } from '../shared/aiProviders';
import {
  mapHttpProviderError,
  normalizeAiRuntimeConfigClient,
  normalizeUserBaseUrl,
  parseOpenAiResponseBody,
  resolveGeminiRestEndpoint,
  resolveOpenAiEndpoint,
  validateSafeAiBaseUrl,
  type AiRuntimeConfig,
  type BusinessAiContext,
} from '../shared/aiEndpoint';
import { buildFinancialAssistantSystemInstruction } from '../shared/aiFinancialPrompt';
import { formatCleanAiText } from '../shared/aiTextFormat';

export interface TestConnectionResponse {
  ok: true;
  provider: AiProviderId;
  providerName: string;
  model: string;
  latencyMs: number;
  replyPreview: string;
}

export interface FinancialAssistantResponse {
  reply: string;
  providerUsed: AiProviderId;
  modelUsed: string;
}

async function callProxyEndpoint<T>(
  url: string,
  payload: unknown
): Promise<
  | { ok: true; data: T }
  | { ok: false; shouldFallback: boolean; message: string }
> {
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    const rawText = await res.text();

    if (!contentType.includes('application/json')) {
      return {
        ok: false,
        shouldFallback: true,
        message: `Endpoint proxy ${url} mengembalikan status HTTP ${res.status} (non-JSON).`,
      };
    }

    let parsed: any;
    try {
      parsed = JSON.parse(rawText);
    } catch {
      return {
        ok: false,
        shouldFallback: true,
        message: `Respons proxy ${url} tidak valid.`,
      };
    }

    if (res.ok) {
      return { ok: true, data: parsed as T };
    }

    const message =
      typeof parsed?.error === 'string' && parsed.error
        ? parsed.error
        : `Permintaan gagal (HTTP ${res.status}).`;

    // If the server actually reached the upstream AI provider and received a definitive client error
    // (400/401/402/404/429), surface that exact error immediately.
    // Note: 403 / 500 / 502 / 503 / 504 may be caused by datacenter IP WAF blocks or serverless timeouts,
    // so we allow browser fallback for custom/BYO-key providers.
    const isDefinitiveUpstreamError =
      Boolean(parsed?.upstreamError) &&
      (res.status === 400 || res.status === 401 || res.status === 402 || res.status === 404 || res.status === 429);

    return {
      ok: false,
      shouldFallback: !isDefinitiveUpstreamError,
      message,
    };
  } catch (err: any) {
    return {
      ok: false,
      shouldFallback: true,
      message: err?.message || 'Gagal menghubungi proxy server aplikasi.',
    };
  }
}

async function browserPostOpenAi(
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
    if (typeof window !== 'undefined' && window.location?.origin) {
      headers['HTTP-Referer'] = window.location.origin;
    }
    headers['X-Title'] = 'TokoScale UMKM Finance';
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
      throw new Error(`Koneksi ke ${AI_PROVIDER_PRESETS[provider].name} melebihi batas waktu (45 detik).`);
    }
    throw new Error(
      `Koneksi browser langsung ke ${AI_PROVIDER_PRESETS[provider].name} gagal (kemungkinan diblokir CORS atau Base URL tidak dapat dijangkau).`
    );
  } finally {
    clearTimeout(timer);
  }
}

async function runBrowserDirectGemini(
  config: AiRuntimeConfig,
  systemInstruction: string,
  history: Array<{ role: 'user' | 'assistant'; content: string }>,
  question: string
): Promise<string> {
  const apiKey = config.apiKey.trim();
  if (!apiKey) {
    throw new Error(
      'API Key Google Gemini belum diisi. Masukkan API Key Gemini Anda atau pastikan server TokoScale tersedia.'
    );
  }

  const model = config.model || 'gemini-4-hydrogen';
  const resolved = resolveGeminiRestEndpoint(config.baseUrl, model);

  if (resolved.mode === 'openai') {
    return runBrowserDirectOpenAi(
      { ...config, baseUrl: resolved.url },
      systemInstruction,
      history,
      question
    );
  }

  validateSafeAiBaseUrl(resolved.url);
  const conversationTurns = history
    .slice(-8)
    .map((m) => `${m.role === 'user' ? 'Pemilik Bisnis' : 'Asisten'}: ${m.content}`)
    .join('\n\n');
  const prompt = conversationTurns
    ? `Riwayat percakapan sebelumnya:\n${conversationTurns}\n\nPertanyaan terbaru Pemilik Bisnis:\n${question}`
    : question;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 45000);

  try {
    const res = await fetch(resolved.url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey,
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

    if (!text) {
      throw new Error('Respons dari Google Gemini kosong.');
    }
    return text;
  } finally {
    clearTimeout(timer);
  }
}

async function runBrowserDirectOpenAi(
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
    throw new Error(`API Key ${providerName} belum diisi. Atur API Key di menu Pengaturan.`);
  }

  if (provider === 'custom' && !config.baseUrl.trim()) {
    throw new Error('Base URL untuk Custom Proxy wajib diisi di menu Pengaturan.');
  }

  if (provider === 'custom' && config.baseUrl.includes(':generateContent')) {
    return runBrowserDirectGemini(config, systemInstruction, history, question);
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

  let activeUrl = primaryUrl;
  let result = await browserPostOpenAi(activeUrl, provider, apiKey, model, messages);

  if (!result.ok && result.status === 404 && fallbackUrl) {
    activeUrl = fallbackUrl;
    result = await browserPostOpenAi(activeUrl, provider, apiKey, model, messages);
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
    result = await browserPostOpenAi(activeUrl, provider, apiKey, model, mergedMessages);
  }

  if (!result.ok) {
    throw mapHttpProviderError(providerName, result.status, result.rawBody);
  }

  if (!result.text) {
    throw new Error(
      `${providerName} tidak mengembalikan teks jawaban. Pastikan nama Model (${model}) valid untuk chat.`
    );
  }

  return result.text;
}

async function runBrowserDirectChat(
  rawConfig: Partial<AiRuntimeConfig>,
  systemInstruction: string,
  history: Array<{ role: 'user' | 'assistant'; content: string }>,
  question: string
): Promise<{ text: string; provider: AiProviderId; model: string }> {
  const config = normalizeAiRuntimeConfigClient(rawConfig);

  if (config.provider === 'default') {
    throw new Error(
      'TokoScale Default menggunakan kunci AI di server dan tidak dapat dijalankan tanpa backend API.'
    );
  }

  if (config.provider === 'gemini') {
    const text = await runBrowserDirectGemini(config, systemInstruction, history, question);
    return { text, provider: 'gemini', model: config.model };
  }

  const text = await runBrowserDirectOpenAi(config, systemInstruction, history, question);
  return { text, provider: config.provider, model: config.model };
}

export async function testAiProviderConnectionSmart(
  rawConfig: Partial<AiRuntimeConfig>
): Promise<TestConnectionResponse> {
  const normalized = normalizeAiRuntimeConfigClient({
    ...rawConfig,
    baseUrl: normalizeUserBaseUrl(rawConfig.baseUrl || ''),
  });

  const proxyAttempt = await callProxyEndpoint<TestConnectionResponse>('/api/ai/test-connection', {
    provider: normalized.provider,
    baseUrl: normalized.baseUrl,
    model: normalized.model,
    apiKey: normalized.apiKey,
  });

  if (proxyAttempt.ok) {
    return proxyAttempt.data;
  }

  if (!proxyAttempt.shouldFallback || normalized.provider === 'default') {
    throw new Error(proxyAttempt.message);
  }

  const startedAt = Date.now();
  try {
    const direct = await runBrowserDirectChat(
      normalized,
      'Anda adalah asisten uji koneksi API. Jawab sangat singkat maksimal 1 kalimat.',
      [],
      'Balas singkat dengan "Koneksi AI berhasil!" jika pesan ini diterima.'
    );
    return {
      ok: true,
      provider: direct.provider,
      providerName: AI_PROVIDER_PRESETS[direct.provider].name,
      model: direct.model,
      latencyMs: Date.now() - startedAt,
      replyPreview: formatCleanAiText(direct.text).slice(0, 140),
    };
  } catch (directErr: any) {
    throw new Error(directErr?.message || proxyAttempt.message);
  }
}

export async function askFinancialAssistantSmart(params: {
  question: string;
  history: Array<{ role: 'user' | 'assistant'; content: string }>;
  context: BusinessAiContext;
  aiConfig: Partial<AiRuntimeConfig>;
}): Promise<FinancialAssistantResponse> {
  const normalized = normalizeAiRuntimeConfigClient({
    ...params.aiConfig,
    baseUrl: normalizeUserBaseUrl(params.aiConfig.baseUrl || ''),
  });

  const proxyAttempt = await callProxyEndpoint<FinancialAssistantResponse>(
    '/api/ai/financial-assistant',
    {
      question: params.question,
      history: params.history,
      context: params.context,
      aiConfig: normalized,
    }
  );

  if (proxyAttempt.ok) {
    return {
      ...proxyAttempt.data,
      reply: formatCleanAiText(proxyAttempt.data.reply),
    };
  }

  if (!proxyAttempt.shouldFallback || normalized.provider === 'default') {
    throw new Error(proxyAttempt.message);
  }

  try {
    const systemInstruction = buildFinancialAssistantSystemInstruction(params.context);
    const direct = await runBrowserDirectChat(
      normalized,
      systemInstruction,
      params.history,
      params.question
    );
    return {
      reply: formatCleanAiText(direct.text),
      providerUsed: direct.provider,
      modelUsed: direct.model,
    };
  } catch (directErr: any) {
    throw new Error(directErr?.message || proxyAttempt.message);
  }
}
