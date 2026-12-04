import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import { AI_PROVIDER_PRESETS, isValidAiProviderId } from './src/shared/aiProviders.ts';
import {
  generateBusinessInsights,
  generateFinancialAssistantReply,
  parseReceiptWithGemini,
  suggestCategoryFast,
  testAiProviderConnection,
  validateSafeAiBaseUrl,
  type AiRuntimeConfig,
  type BusinessAiContext,
} from './src/services/gemini.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(express.json({ limit: '15mb' }));

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    service: 'TokoScale API',
    auth: 'local-indexeddb',
    database: 'indexeddb',
  });
});

function sanitizeAiConfigInput(raw: unknown): Partial<AiRuntimeConfig> | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const obj = raw as Record<string, unknown>;
  const provider = isValidAiProviderId(obj.provider) ? obj.provider : 'default';
  const preset = AI_PROVIDER_PRESETS[provider];

  let baseUrl = '';
  if (typeof obj.baseUrl === 'string') {
    const trimmed = obj.baseUrl.trim();
    if (trimmed && provider !== 'default') {
      validateSafeAiBaseUrl(trimmed);
      baseUrl = trimmed;
    } else if (provider !== 'default') {
      baseUrl = preset.defaultBaseUrl;
    }
  } else if (provider !== 'default') {
    baseUrl = preset.defaultBaseUrl;
  }

  const model =
    typeof obj.model === 'string' && obj.model.trim()
      ? obj.model.trim().slice(0, 140)
      : preset.defaultModel;

  const apiKey = typeof obj.apiKey === 'string' ? obj.apiKey.trim().slice(0, 512) : '';

  return {
    provider,
    baseUrl,
    model,
    apiKey,
  };
}

app.post('/api/ai/test-connection', async (req, res) => {
  try {
    const body = req.body || {};
    if (body.provider !== undefined && !isValidAiProviderId(body.provider)) {
      res.status(400).json({ error: 'Provider AI tidak dikenali.' });
      return;
    }

    const config = sanitizeAiConfigInput(body) || { provider: 'default' };
    const result = await testAiProviderConnection(config);
    res.json(result);
  } catch (error: any) {
    res.status(error.statusCode || 500).json({
      error: error.message || 'Gagal menguji koneksi provider AI.',
    });
  }
});

app.post('/api/ai/financial-assistant', async (req, res) => {
  try {
    const body = req.body || {};
    const question = typeof body.question === 'string' ? body.question.trim() : '';
    if (!question) {
      res.status(400).json({ error: 'Pertanyaan wajib diisi.' });
      return;
    }
    if (question.length > 4000) {
      res.status(400).json({ error: 'Pertanyaan terlalu panjang (maksimal 4.000 karakter).' });
      return;
    }

    const context = body.context as BusinessAiContext | undefined;
    if (!context || typeof context !== 'object' || !context.summary) {
      res.status(400).json({ error: 'Konteks keuangan bisnis tidak valid.' });
      return;
    }

    const rawHistory = Array.isArray(body.history) ? body.history : [];
    const history: Array<{ role: 'user' | 'assistant'; content: string }> = rawHistory
      .slice(-20)
      .filter(
        (item: any) =>
          item &&
          (item.role === 'user' || item.role === 'assistant') &&
          typeof item.content === 'string'
      )
      .map((item: any) => ({
        role: item.role as 'user' | 'assistant',
        content: item.content.slice(0, 4000),
      }));

    if (body.aiConfig?.provider !== undefined && !isValidAiProviderId(body.aiConfig.provider)) {
      res.status(400).json({ error: 'Provider AI tidak dikenali.' });
      return;
    }

    const aiConfig = sanitizeAiConfigInput(body.aiConfig);
    const aiResult = await generateFinancialAssistantReply(question, history, context, aiConfig);

    res.json({
      reply: aiResult.reply,
      providerUsed: aiResult.provider,
      modelUsed: aiResult.model,
    });
  } catch (error: any) {
    res.status(error.statusCode || 500).json({
      error: error.message || 'Asisten AI belum dapat merespons. Silakan coba kembali.',
    });
  }
});

app.post('/api/ai/business-insight', async (req, res) => {
  try {
    const context = req.body?.context as BusinessAiContext | undefined;
    if (!context || typeof context !== 'object' || !context.summary) {
      res.status(400).json({ error: 'Ringkasan data bisnis wajib disertakan.' });
      return;
    }

    const insights = await generateBusinessInsights(context);
    res.json({
      hasSufficientData: Boolean(context.summary.hasSufficientData),
      insights,
    });
  } catch (error: any) {
    res.status(error.statusCode || 500).json({
      error: error.message || 'Gagal menghasilkan insight AI.',
    });
  }
});

app.post('/api/ai/suggest-category', async (req, res) => {
  try {
    const body = req.body || {};
    const description = typeof body.description === 'string' ? body.description.trim() : '';
    if (!description) {
      res.status(400).json({ error: 'Deskripsi wajib diisi.' });
      return;
    }

    const txType = body.type === 'income' ? 'income' : 'expense';
    const categories = Array.isArray(body.categories)
      ? body.categories
          .filter((c: unknown): c is string => typeof c === 'string' && c.trim().length > 0)
          .slice(0, 50)
      : [];

    const suggestion = await suggestCategoryFast(
      description.slice(0, 500),
      txType,
      categories.length > 0 ? categories : ['Lainnya']
    );
    res.json(suggestion);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Gagal menyarankan kategori.' });
  }
});

app.post('/api/ai/receipt-parser', async (req, res) => {
  try {
    const body = req.body || {};
    const imageBase64 = typeof body.imageBase64 === 'string' ? body.imageBase64 : '';
    if (!imageBase64) {
      res.status(400).json({ error: 'File nota belum diunggah.' });
      return;
    }

    const allowedMimeTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'application/pdf'];
    const cleanMime =
      typeof body.mimeType === 'string' && allowedMimeTypes.includes(body.mimeType)
        ? body.mimeType
        : 'image/jpeg';

    const expenseCategories = Array.isArray(body.expenseCategories)
      ? body.expenseCategories
          .filter((c: unknown): c is string => typeof c === 'string' && c.trim().length > 0)
          .slice(0, 50)
      : ['Bahan Baku', 'Operasional', 'Lainnya'];

    const cleanBase64 = imageBase64.includes(',') ? imageBase64.split(',')[1] : imageBase64;
    if (cleanBase64.length > 10 * 1024 * 1024) {
      res.status(400).json({ error: 'Ukuran file maksimal 7MB.' });
      return;
    }

    const parsed = await parseReceiptWithGemini(cleanBase64, cleanMime, expenseCategories);
    res.json(parsed);
  } catch (error: any) {
    res.status(error.statusCode || 500).json({
      error: error.message || 'Nota belum dapat diproses. Pastikan gambar jelas dan coba lagi.',
    });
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

if (!process.env.VERCEL) {
  startServer();
}

export default app;
