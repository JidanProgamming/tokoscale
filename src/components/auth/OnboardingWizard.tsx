import { useState } from 'react';
import { CheckCircle2, ArrowRight, ArrowLeft } from 'lucide-react';
import { useAppData } from '../../context/AppDataContext';
import { useToast } from '../ui/Toast';
import { getTodayJakartaISO } from '../../shared/finance';

const BUSINESS_CATEGORIES = [
  'Makanan & Minuman',
  'Fashion',
  'Retail',
  'Jasa',
  'Online Shop',
  'Reseller',
  'Beauty',
  'Kerajinan',
  'Digital Product',
  'Lainnya',
];

interface OnboardingWizardProps {
  onComplete: (openQuickTx?: boolean) => void;
}

export function OnboardingWizard({ onComplete }: OnboardingWizardProps) {
  const { business, updateBusiness } = useAppData();
  const { showToast } = useToast();

  const [step, setStep] = useState(1);
  const [saving, setSaving] = useState(false);

  const defaultInitialName =
    business?.onboardingCompleted
      ? business.businessName
      : business?.businessName === 'Bisnis Saya' || business?.businessName === 'Usaha Pemilik Bisnis'
      ? ''
      : business?.businessName || '';
  const [businessName, setBusinessName] = useState(defaultInitialName);
  const [businessType, setBusinessType] = useState(business?.businessType || 'UMKM');
  const [businessCategory, setBusinessCategory] = useState(
    business?.businessCategory || 'Makanan & Minuman'
  );
  const [description, setDescription] = useState(business?.description || '');
  const [phone, setPhone] = useState(business?.phone || '');

  const [initialBalance, setInitialBalance] = useState(String(business?.initialBalance ?? 0));
  const [monthlyRevenueTarget, setMonthlyRevenueTarget] = useState(
    String(business?.monthlyRevenueTarget ?? 0)
  );
  const [monthlyProfitTarget, setMonthlyProfitTarget] = useState(
    String(business?.monthlyProfitTarget ?? 0)
  );
  const [startDate, setStartDate] = useState(business?.startDate || getTodayJakartaISO());

  const [timezone, setTimezone] = useState(business?.timezone || 'Asia/Jakarta');
  const [defaultReportPeriod, setDefaultReportPeriod] = useState(
    business?.defaultReportPeriod || '30d'
  );
  const [recordingMethod, setRecordingMethod] = useState(business?.recordingMethod || 'cash');

  const handleFinish = async (openQuickTx = false) => {
    setSaving(true);
    try {
      await updateBusiness({
        businessName: businessName.trim() || 'Bisnis Saya',
        businessType,
        businessCategory,
        description,
        phone,
        initialBalance: Math.max(0, Math.round(Number(initialBalance) || 0)),
        monthlyRevenueTarget: Math.max(0, Math.round(Number(monthlyRevenueTarget) || 0)),
        monthlyProfitTarget: Math.max(0, Math.round(Number(monthlyProfitTarget) || 0)),
        startDate,
        timezone,
        defaultReportPeriod,
        recordingMethod,
        onboardingCompleted: true,
      });
      showToast('Profil bisnis berhasil disimpan.');
      onComplete(openQuickTx);
    } catch (err: any) {
      showToast(err.message || 'Gagal menyimpan pengaturan bisnis.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleSkip = async () => {
    setSaving(true);
    try {
      await updateBusiness({ onboardingCompleted: true });
      onComplete(false);
    } catch (err: any) {
      showToast(err.message || 'Gagal melewati onboarding.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center p-4 sm:p-6">
      <div className="max-w-2xl w-full bg-white border border-slate-200 rounded-xl p-6 sm:p-8">
        <div className="flex items-center justify-between gap-4 pb-5 border-b border-slate-100">
          <div className="flex items-center gap-3">
            <img
              src="/assets/aistudio/Membuat_logo_TokoScale_minimalis_6d704382_2K_c8853567.jpg"
              alt="TokoScale"
              className="w-9 h-9 rounded-lg object-cover border border-slate-200"
              referrerPolicy="no-referrer"
            />
            <div>
              <h1 className="font-display text-lg font-bold text-[#111827]">
                Atur Profil Bisnis Anda
              </h1>
              <p className="text-xs text-[#64748B]">Langkah {step} dari 4 · Bisa diubah kapan saja</p>
            </div>
          </div>
          <button
            type="button"
            disabled={saving}
            onClick={handleSkip}
            className="text-xs font-medium text-[#64748B] hover:text-[#111827] whitespace-nowrap"
          >
            Lewati dulu
          </button>
        </div>

        <div className="grid grid-cols-4 gap-2 my-5">
          {[1, 2, 3, 4].map((s) => (
            <div
              key={s}
              className={`h-1.5 rounded-full transition-colors ${
                s <= step ? 'bg-[#166534]' : 'bg-slate-200'
              }`}
            />
          ))}
        </div>

        {step === 1 && (
          <div className="space-y-4">
            <h2 className="text-base font-semibold text-[#111827]">01. Informasi Bisnis</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-[#64748B] mb-1">
                  Nama Bisnis *
                </label>
                <input
                  type="text"
                  value={businessName}
                  onChange={(e) => setBusinessName(e.target.value)}
                  placeholder="Contoh: Kedai Kopi Nusantara"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#166534]/20 focus:border-[#166534]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#64748B] mb-1">
                  Jenis Usaha
                </label>
                <input
                  type="text"
                  value={businessType}
                  onChange={(e) => setBusinessType(e.target.value)}
                  placeholder="Contoh: Kedai Kopi / Toko Online"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#166534]/20 focus:border-[#166534]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#64748B] mb-1">
                  Kategori Bisnis
                </label>
                <select
                  value={businessCategory}
                  onChange={(e) => setBusinessCategory(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#166534]/20 focus:border-[#166534]"
                >
                  {BUSINESS_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#64748B] mb-1">
                  Nomor WhatsApp (Opsional)
                </label>
                <input
                  type="text"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="0812-xxxx-xxxx"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#166534]/20 focus:border-[#166534]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#64748B] mb-1">
                  Deskripsi Singkat (Opsional)
                </label>
                <input
                  type="text"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Produk utama atau layanan Anda"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#166534]/20 focus:border-[#166534]"
                />
              </div>
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-4">
            <h2 className="text-base font-semibold text-[#111827]">02. Informasi Keuangan Awal</h2>
            <p className="text-xs text-[#64748B]">
              Saldo kas awal digunakan sebagai titik awal penghitungan saldo kas bisnis Anda.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#64748B] mb-1">
                  Saldo Kas Awal (Rp)
                </label>
                <input
                  type="number"
                  min={0}
                  value={initialBalance}
                  onChange={(e) => setInitialBalance(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono-num border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#166534]/20 focus:border-[#166534]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#64748B] mb-1">
                  Tanggal Mulai Pencatatan
                </label>
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#166534]/20 focus:border-[#166534]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#64748B] mb-1">
                  Target Omzet Bulanan (Rp)
                </label>
                <input
                  type="number"
                  min={0}
                  value={monthlyRevenueTarget}
                  onChange={(e) => setMonthlyRevenueTarget(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono-num border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#166534]/20 focus:border-[#166534]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#64748B] mb-1">
                  Target Laba Bulanan (Rp)
                </label>
                <input
                  type="number"
                  min={0}
                  value={monthlyProfitTarget}
                  onChange={(e) => setMonthlyProfitTarget(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono-num border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#166534]/20 focus:border-[#166534]"
                />
              </div>
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="space-y-4">
            <h2 className="text-base font-semibold text-[#111827]">03. Preferensi Pencatatan</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#64748B] mb-1">
                  Mata Uang &amp; Format Angka
                </label>
                <input
                  type="text"
                  disabled
                  value="IDR (Rupiah · id-ID)"
                  className="w-full px-3 py-2 text-sm bg-slate-50 text-slate-500 border border-slate-200 rounded-lg"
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
                <label className="block text-xs font-medium text-[#64748B] mb-1">
                  Periode Laporan Default
                </label>
                <select
                  value={defaultReportPeriod}
                  onChange={(e) => setDefaultReportPeriod(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                >
                  <option value="7d">7 hari terakhir</option>
                  <option value="30d">30 hari terakhir</option>
                  <option value="this_month">Bulan ini</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#64748B] mb-1">
                  Metode Pencatatan
                </label>
                <select
                  value={recordingMethod}
                  onChange={(e) => setRecordingMethod(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                >
                  <option value="cash">Berbasis Kas (Paling Sederhana)</option>
                  <option value="accrual">Kas + Piutang/Hutang</option>
                </select>
              </div>
            </div>
          </div>
        )}

        {step === 4 && (
          <div className="py-4 text-center space-y-3">
            <div className="w-12 h-12 rounded-xl bg-[#F0FDF4] border border-[#DCFCE7] flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-6 h-6 text-[#166534]" />
            </div>
            <h2 className="font-display text-xl font-bold text-[#111827]">
              Bisnis kamu siap dikelola!
            </h2>
            <p className="text-sm text-[#64748B] max-w-md mx-auto">
              Profil <strong className="text-[#111827]">{businessName || 'Bisnis Saya'}</strong> sudah siap. Anda dapat langsung mencatat transaksi pertama atau menjelajahi dashboard.
            </p>
            <div className="pt-4 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                disabled={saving}
                onClick={() => handleFinish(false)}
                className="px-5 py-2.5 text-sm font-semibold text-[#111827] bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors"
              >
                Mulai Kelola Keuangan
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => handleFinish(true)}
                className="px-5 py-2.5 text-sm font-semibold text-white bg-[#166534] rounded-lg hover:bg-[#14532D] transition-colors"
              >
                {saving ? 'Menyimpan...' : 'Tambahkan Transaksi Pertama'}
              </button>
            </div>
          </div>
        )}

        {step < 4 && (
          <div className="mt-8 pt-5 border-t border-slate-100 flex items-center justify-between">
            <button
              type="button"
              disabled={step === 1}
              onClick={() => setStep((s) => Math.max(1, s - 1))}
              className="px-4 py-2 text-sm font-medium text-slate-600 hover:text-slate-900 disabled:opacity-40 inline-flex items-center gap-1.5"
            >
              <ArrowLeft className="w-4 h-4" />
              Kembali
            </button>
            <button
              type="button"
              onClick={() => setStep((s) => Math.min(4, s + 1))}
              className="px-5 py-2 text-sm font-semibold text-white bg-[#166534] rounded-lg hover:bg-[#14532D] transition-colors inline-flex items-center gap-1.5"
            >
              Lanjut
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
