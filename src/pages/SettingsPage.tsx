import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Cpu,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  PlugZap,
  Save,
  Trash2,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useAppData } from '../context/AppDataContext';
import { useToast } from '../components/ui/Toast';
import { testAiProviderConnectionSmart } from '../services/aiClient';
import { getSavedAiProviderEntry } from '../services/dataService';
import { normalizeUserBaseUrl } from '../shared/aiEndpoint';
import {
  AI_PROVIDER_LIST,
  AI_PROVIDER_PRESETS,
  isValidAiProviderId,
  type AiProviderId,
} from '../shared/aiProviders';

interface ConnectionTestResult {
  ok: boolean;
  message: string;
  latencyMs?: number;
  model?: string;
  replyPreview?: string;
}

export function SettingsPage() {
  const { authUser } = useAuth();
  const { isDemoMode, user, business, updateBusiness, updateUser } = useAppData();
  const { showToast } = useToast();

  const [fullName, setFullName] = useState(user?.fullName || '');
  const [businessName, setBusinessName] = useState(business?.businessName || '');
  const [businessType, setBusinessType] = useState(business?.businessType || 'UMKM');
  const [businessCategory, setBusinessCategory] = useState(business?.businessCategory || 'Makanan & Minuman');
  const [description, setDescription] = useState(business?.description || '');
  const [phone, setPhone] = useState(business?.phone || '');
  const [address, setAddress] = useState(business?.address || '');
  const [initialBalance, setInitialBalance] = useState(String(business?.initialBalance ?? 0));
  const [monthlyRevenueTarget, setMonthlyRevenueTarget] = useState(String(business?.monthlyRevenueTarget ?? 0));
  const [monthlyProfitTarget, setMonthlyProfitTarget] = useState(String(business?.monthlyProfitTarget ?? 0));
  const [timezone, setTimezone] = useState(business?.timezone || 'Asia/Jakarta');
  const [aiStyle, setAiStyle] = useState(business?.aiStyle || 'ringkas');

  // Custom AI Provider State
  const [aiProvider, setAiProvider] = useState<AiProviderId>('default');
  const [aiBaseUrl, setAiBaseUrl] = useState('');
  const [aiModel, setAiModel] = useState('gemini-4-hydrogen');
  const [aiApiKeyInput, setAiApiKeyInput] = useState('');
  const [showApiKey, setShowApiKey] = useState(false);
  const [clearSavedKey, setClearSavedKey] = useState(false);

  const [savedProviderHasKey, setSavedProviderHasKey] = useState(false);
  const [savedProviderKeyMasked, setSavedProviderKeyMasked] = useState('');

  const [saving, setSaving] = useState(false);
  const [testingAi, setTestingAi] = useState(false);
  const [testResult, setTestResult] = useState<ConnectionTestResult | null>(null);

  useEffect(() => {
    if (user) setFullName(user.fullName);
    if (business) {
      setBusinessName(business.businessName);
      setBusinessType(business.businessType);
      setBusinessCategory(business.businessCategory);
      setDescription(business.description);
      setPhone(business.phone);
      setAddress(business.address);
      setInitialBalance(String(business.initialBalance));
      setMonthlyRevenueTarget(String(business.monthlyRevenueTarget));
      setMonthlyProfitTarget(String(business.monthlyProfitTarget));
      setTimezone(business.timezone);
      setAiStyle(business.aiStyle);

      const savedProvider: AiProviderId = isValidAiProviderId(business.aiProvider)
        ? business.aiProvider
        : 'default';
      const preset = AI_PROVIDER_PRESETS[savedProvider];
      setAiProvider(savedProvider);
      setAiBaseUrl(business.aiBaseUrl ?? preset.defaultBaseUrl);
      setAiModel(business.aiModel || preset.defaultModel);
      setAiApiKeyInput('');
      setClearSavedKey(false);
      setSavedProviderHasKey(Boolean(business.hasCustomAiApiKey) && savedProvider !== 'default');
      setSavedProviderKeyMasked(business.aiApiKeyMasked || '');
    }
  }, [user, business]);

  const activePreset = AI_PROVIDER_PRESETS[aiProvider];

  const handleSelectProvider = async (nextProvider: AiProviderId) => {
    const preset = AI_PROVIDER_PRESETS[nextProvider];
    setAiProvider(nextProvider);
    setAiApiKeyInput('');
    setClearSavedKey(false);
    setTestResult(null);

    if (authUser && !isDemoMode && nextProvider !== 'default') {
      try {
        const savedEntry = await getSavedAiProviderEntry(authUser.id, nextProvider);
        setAiBaseUrl(savedEntry.baseUrl || preset.defaultBaseUrl);
        setAiModel(savedEntry.model || preset.defaultModel);
        setSavedProviderHasKey(savedEntry.hasKey);
        setSavedProviderKeyMasked(savedEntry.apiKeyMasked);
        return;
      } catch {
        // Fallback to preset defaults
      }
    }

    setAiBaseUrl(preset.defaultBaseUrl);
    setAiModel(preset.defaultModel);
    setSavedProviderHasKey(false);
    setSavedProviderKeyMasked('');
  };

  const handleTestConnection = async () => {
    if (isDemoMode) {
      showToast('Masuk dengan akun Anda terlebih dahulu untuk menguji koneksi API AI secara langsung.', 'error');
      return;
    }

    const normalizedBase =
      aiProvider === 'default' ? '' : normalizeUserBaseUrl(aiBaseUrl);

    if (activePreset.requiresBaseUrl && !normalizedBase) {
      setTestResult({
        ok: false,
        message: `Base URL untuk ${activePreset.name} wajib diisi sebelum menguji koneksi.`,
      });
      return;
    }

    if (!aiModel.trim()) {
      setTestResult({
        ok: false,
        message: 'Nama Model AI Chat wajib diisi.',
      });
      return;
    }

    const hasEffectiveKey =
      Boolean(aiApiKeyInput.trim()) || (savedProviderHasKey && !clearSavedKey);
    if (activePreset.requiresApiKey && aiProvider !== 'custom' && !hasEffectiveKey) {
      setTestResult({
        ok: false,
        message: `Masukkan API Key ${activePreset.name} terlebih dahulu untuk menguji koneksi.`,
      });
      return;
    }

    setTestingAi(true);
    setTestResult(null);
    try {
      let effectiveKey = aiApiKeyInput.trim();
      if (!effectiveKey && !clearSavedKey && authUser && aiProvider !== 'default') {
        const savedEntry = await getSavedAiProviderEntry(authUser.id, aiProvider);
        effectiveKey = savedEntry.apiKey;
      }
      const res = await testAiProviderConnectionSmart({
        provider: aiProvider,
        baseUrl: normalizedBase,
        model: aiModel.trim(),
        apiKey: effectiveKey,
      });
      if (normalizedBase && normalizedBase !== aiBaseUrl) {
        setAiBaseUrl(normalizedBase);
      }
      setTestResult({
        ok: true,
        message: `Terhubung ke ${res.providerName} (${res.model})`,
        latencyMs: res.latencyMs,
        model: res.model,
        replyPreview: res.replyPreview,
      });
      showToast(`Koneksi ${res.providerName} berhasil!`);
    } catch (err: any) {
      setTestResult({
        ok: false,
        message: err.message || 'Gagal terhubung ke provider AI.',
      });
    } finally {
      setTestingAi(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    const normalizedBase =
      aiProvider === 'default' ? '' : normalizeUserBaseUrl(aiBaseUrl);

    if (activePreset.requiresBaseUrl && !normalizedBase) {
      showToast(`Base URL untuk ${activePreset.name} wajib diisi.`, 'error');
      return;
    }
    if (aiProvider !== 'default' && !aiModel.trim()) {
      showToast('Model AI Chat wajib diisi.', 'error');
      return;
    }

    setSaving(true);
    try {
      await Promise.all([
        updateUser({ fullName: fullName.trim() }),
        updateBusiness({
          businessName: businessName.trim() || 'Bisnis Saya',
          businessType,
          businessCategory,
          description,
          phone,
          address,
          initialBalance: Math.max(0, Math.round(Number(initialBalance) || 0)),
          monthlyRevenueTarget: Math.max(0, Math.round(Number(monthlyRevenueTarget) || 0)),
          monthlyProfitTarget: Math.max(0, Math.round(Number(monthlyProfitTarget) || 0)),
          timezone,
          aiStyle,
          aiProvider,
          aiBaseUrl: normalizedBase,
          aiModel: aiModel.trim() || activePreset.defaultModel,
          ...(aiApiKeyInput.trim() ? { aiApiKey: aiApiKeyInput.trim() } : {}),
          ...(clearSavedKey && !aiApiKeyInput.trim() ? { clearAiApiKey: true } : {}),
        }),
      ]);
      if (normalizedBase && normalizedBase !== aiBaseUrl) {
        setAiBaseUrl(normalizedBase);
      }
      setAiApiKeyInput('');
      setClearSavedKey(false);
      showToast('Pengaturan bisnis & konfigurasi AI berhasil disimpan.');
    } catch (err: any) {
      showToast(err.message || 'Gagal menyimpan pengaturan.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const hasSavedKey = savedProviderHasKey && !clearSavedKey;

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h2 className="font-display text-xl font-bold text-[#111827]">Pengaturan &amp; Profil Bisnis</h2>
        <p className="text-xs text-[#64748B] mt-0.5">
          Perbarui identitas usaha, saldo awal kas, target bulanan, dan konfigurasi provider AI Chat
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-5">
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <h3 className="font-display text-sm font-bold text-[#111827]">01. Profil Bisnis</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#64748B] mb-1">Nama Bisnis</label>
              <input
                type="text"
                required
                value={businessName}
                onChange={(e) => setBusinessName(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#64748B] mb-1">Jenis Usaha</label>
              <input
                type="text"
                value={businessType}
                onChange={(e) => setBusinessType(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#64748B] mb-1">Kategori</label>
              <input
                type="text"
                value={businessCategory}
                onChange={(e) => setBusinessCategory(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#64748B] mb-1">Nomor Telepon / WA</label>
              <input
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#64748B] mb-1">Alamat</label>
              <input
                type="text"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#64748B] mb-1">Deskripsi</label>
              <textarea
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <h3 className="font-display text-sm font-bold text-[#111827]">02. Pengaturan Keuangan &amp; Target</h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#64748B] mb-1">Saldo Kas Awal (Rp)</label>
              <input
                type="number"
                min={0}
                value={initialBalance}
                onChange={(e) => setInitialBalance(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono-num border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#64748B] mb-1">Target Omzet Bulanan</label>
              <input
                type="number"
                min={0}
                value={monthlyRevenueTarget}
                onChange={(e) => setMonthlyRevenueTarget(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono-num border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#64748B] mb-1">Target Laba Bulanan</label>
              <input
                type="number"
                min={0}
                value={monthlyProfitTarget}
                onChange={(e) => setMonthlyProfitTarget(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono-num border border-slate-200 rounded-lg"
              />
            </div>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <h3 className="font-display text-sm font-bold text-[#111827]">03. Profil Pengguna &amp; Preferensi AI</h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#64748B] mb-1">Nama Pemilik</label>
              <input
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#64748B] mb-1">Zona Waktu</label>
              <select
                value={timezone}
                onChange={(e) => setTimezone(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
              >
                <option value="Asia/Jakarta">WIB (Asia/Jakarta)</option>
                <option value="Asia/Makassar">WITA (Asia/Makassar)</option>
                <option value="Asia/Jayapura">WIT (Asia/Jayapura)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#64748B] mb-1">Gaya Respons AI</label>
              <select
                value={aiStyle}
                onChange={(e) => setAiStyle(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
              >
                <option value="ringkas">Ringkas &amp; Praktis</option>
                <option value="detail">Mendalam &amp; Analitis</option>
              </select>
            </div>
          </div>
        </div>

        {/* 04. Custom AI Provider & API Settings */}
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div>
              <h3 className="font-display text-sm font-bold text-[#111827]">
                04. Custom API &amp; Provider AI Chat
              </h3>
              <p className="text-xs text-[#64748B] mt-0.5">
                Pilih 1 dari {AI_PROVIDER_LIST.length} provider AI untuk Asisten Keuangan AI, atur Base URL, Model AI Chat, dan API Key Anda
              </p>
            </div>
            <button
              type="button"
              onClick={handleTestConnection}
              disabled={testingAi || saving}
              className="px-3.5 py-2 text-xs font-semibold text-[#166534] bg-[#F0FDF4] border border-[#BBF7D0] rounded-lg hover:bg-[#DCFCE7] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 disabled:opacity-60"
            >
              {testingAi ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <PlugZap className="w-3.5 h-3.5" />
              )}
              {testingAi ? 'Menguji Koneksi...' : 'Uji Koneksi AI'}
            </button>
          </div>

          {/* Provider Selector Cards */}
          <div>
            <label className="block text-xs font-medium text-[#64748B] mb-2">
              Pilih Provider AI ({AI_PROVIDER_LIST.length} Provider Tersedia)
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {AI_PROVIDER_LIST.map((provider) => {
                const active = aiProvider === provider.id;
                return (
                  <button
                    key={provider.id}
                    type="button"
                    onClick={() => handleSelectProvider(provider.id)}
                    className={`text-left p-3 rounded-xl border transition-all ${
                      active
                        ? 'bg-[#F0FDF4] border-[#166534] ring-1 ring-[#166534]/20'
                        : 'bg-white border-slate-200 hover:border-slate-300 hover:bg-slate-50/60'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`text-sm font-semibold truncate ${
                          active ? 'text-[#166534]' : 'text-[#111827]'
                        }`}
                      >
                        {provider.name}
                      </span>
                      <Cpu
                        className={`w-3.5 h-3.5 shrink-0 ${
                          active ? 'text-[#166534]' : 'text-slate-400'
                        }`}
                      />
                    </div>
                    <p className="text-[11px] text-[#64748B] mt-0.5 truncate">
                      {provider.shortLabel}
                    </p>
                  </button>
                );
              })}
            </div>
            <p className="text-xs text-[#64748B] mt-2.5">{activePreset.description}</p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
            {/* Base URL */}
            <div className="sm:col-span-2">
              <label htmlFor="ai-base-url" className="block text-xs font-medium text-[#64748B] mb-1">
                Base URL
              </label>
              <input
                id="ai-base-url"
                type="text"
                inputMode="url"
                disabled={aiProvider === 'default'}
                value={aiBaseUrl}
                onChange={(e) => {
                  setAiBaseUrl(e.target.value);
                  setTestResult(null);
                }}
                onBlur={() => {
                  if (aiProvider !== 'default' && aiBaseUrl.trim()) {
                    setAiBaseUrl(normalizeUserBaseUrl(aiBaseUrl));
                  }
                }}
                placeholder={activePreset.baseUrlPlaceholder}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg disabled:bg-slate-50 disabled:text-slate-400"
              />
              {aiProvider !== 'default' && (
                <p className="text-[11px] text-[#64748B] mt-1">
                  {aiProvider === 'gemini'
                    ? 'Biarkan default atau masukkan URL proxy Gemini / endpoint OpenAI-compatible.'
                    : 'Endpoint /chat/completions akan otomatis disesuaikan jika belum disertakan.'}
                </p>
              )}
            </div>

            {/* Model AI Chat */}
            <div className="sm:col-span-2">
              <label htmlFor="ai-model-chat" className="block text-xs font-medium text-[#64748B] mb-1">
                Model AI Chat
              </label>
              <input
                id="ai-model-chat"
                type="text"
                disabled={aiProvider === 'default'}
                value={aiModel}
                onChange={(e) => {
                  setAiModel(e.target.value);
                  setTestResult(null);
                }}
                placeholder={activePreset.defaultModel}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg disabled:bg-slate-50 disabled:text-slate-400"
              />
              {activePreset.suggestedModels.length > 0 && aiProvider !== 'default' && (
                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] text-[#64748B] mr-1">Model populer:</span>
                  {activePreset.suggestedModels.map((modelId) => (
                    <button
                      key={modelId}
                      type="button"
                      onClick={() => {
                        setAiModel(modelId);
                        setTestResult(null);
                      }}
                      className={`px-2 py-0.5 text-[11px] font-mono rounded border transition-colors ${
                        aiModel === modelId
                          ? 'bg-[#F0FDF4] border-[#166534] text-[#166534] font-semibold'
                          : 'bg-slate-50 border-slate-200 text-[#475569] hover:border-slate-300'
                      }`}
                    >
                      {modelId}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* API Key */}
            <div className="sm:col-span-2">
              <div className="flex items-center justify-between gap-2 mb-1">
                <label htmlFor="ai-api-key" className="block text-xs font-medium text-[#64748B]">
                  API Key
                </label>
                {hasSavedKey && aiProvider !== 'default' && (
                  <button
                    type="button"
                    onClick={() => {
                      setClearSavedKey(true);
                      setAiApiKeyInput('');
                      setTestResult(null);
                    }}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-[#DC2626] hover:underline"
                  >
                    <Trash2 className="w-3 h-3" />
                    Hapus API Key tersimpan
                  </button>
                )}
              </div>
              <div className="relative">
                <KeyRound className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="ai-api-key"
                  type={showApiKey ? 'text' : 'password'}
                  autoComplete="new-password"
                  disabled={aiProvider === 'default'}
                  value={aiApiKeyInput}
                  onChange={(e) => {
                    setAiApiKeyInput(e.target.value);
                    if (e.target.value) setClearSavedKey(false);
                    setTestResult(null);
                  }}
                  placeholder={
                    hasSavedKey && aiProvider !== 'default'
                      ? `Tersimpan: ${savedProviderKeyMasked} (isi jika ingin mengganti)`
                      : activePreset.apiKeyPlaceholder
                  }
                  className="w-full pl-9 pr-10 py-2 text-sm font-mono border border-slate-200 rounded-lg disabled:bg-slate-50 disabled:text-slate-400"
                />
                {aiProvider !== 'default' && (
                  <button
                    type="button"
                    onClick={() => setShowApiKey((prev) => !prev)}
                    aria-label={showApiKey ? 'Sembunyikan API Key' : 'Tampilkan API Key'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-[#111827]"
                  >
                    {showApiKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                )}
              </div>
              {aiProvider !== 'default' && (
                <p className="text-[11px] text-[#64748B] mt-1">
                  {clearSavedKey
                    ? 'API Key tersimpan akan dihapus saat Anda menekan Simpan Pengaturan.'
                    : hasSavedKey
                    ? `API Key tersimpan di penyimpanan lokal browser (${savedProviderKeyMasked}). Kosongkan jika tidak ingin mengubah.`
                    : 'API Key disimpan lokal di browser untuk akun dan provider ini.'}
                </p>
              )}
            </div>
          </div>

          {/* Connection Test Result */}
          {testResult && (
            <div
              role="status"
              className={`p-3.5 rounded-xl border text-xs flex items-start gap-2.5 ${
                testResult.ok
                  ? 'bg-[#F0FDF4] border-[#BBF7D0] text-[#166534]'
                  : 'bg-red-50 border-red-200 text-[#DC2626]'
              }`}
            >
              {testResult.ok ? (
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              ) : (
                <XCircle className="w-4 h-4 shrink-0 mt-0.5" />
              )}
              <div className="space-y-1">
                <p className="font-semibold">
                  {testResult.message}
                  {testResult.latencyMs !== undefined && (
                    <span className="font-mono font-normal ml-2">({testResult.latencyMs} ms)</span>
                  )}
                </p>
                {testResult.replyPreview && (
                  <p className="text-[#14532D]/90">Respons AI: &ldquo;{testResult.replyPreview}&rdquo;</p>
                )}
              </div>
            </div>
          )}
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="px-5 py-2.5 text-sm font-semibold text-white bg-[#166534] rounded-lg hover:bg-[#14532D] inline-flex items-center gap-2 disabled:opacity-60"
          >
            <Save className="w-4 h-4" />
            {saving ? 'Menyimpan...' : 'Simpan Pengaturan'}
          </button>
        </div>
      </form>
    </div>
  );
}
