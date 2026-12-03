import { useMemo, useState } from 'react';
import { useAppData } from '../context/AppDataContext';
import { calculateProfitAndMargin, calculateSellingPrice, formatIDR } from '../shared/finance';

export function PricingCalculatorPage() {
  const { products, hppCalculations, dashboard } = useAppData();

  const [activeTab, setActiveTab] = useState<'pricing' | 'profit'>('pricing');

  // Selling Price Calculator State
  const [hppPerUnit, setHppPerUnit] = useState('10000');
  const [extraCostPerUnit, setExtraCostPerUnit] = useState('0');
  const [mode, setMode] = useState<'margin' | 'markup'>('margin');
  const [targetPercent, setTargetPercent] = useState('40');
  const [plannedDiscount, setPlannedDiscount] = useState('0');
  const [platformFee, setPlatformFee] = useState('0');
  const [paymentFee, setPaymentFee] = useState('0');

  const [tierHematPct, setTierHematPct] = useState('25');
  const [tierNormalPct, setTierNormalPct] = useState('40');
  const [tierPremiumPct, setTierPremiumPct] = useState('55');

  const priceResult = useMemo(
    () =>
      calculateSellingPrice({
        hppPerUnit: Number(hppPerUnit) || 0,
        extraCostPerUnit: Number(extraCostPerUnit) || 0,
        mode,
        targetPercent: Number(targetPercent) || 0,
        plannedDiscountPercent: Number(plannedDiscount) || 0,
        platformFeePercent: Number(platformFee) || 0,
        paymentFeePercent: Number(paymentFee) || 0,
      }),
    [hppPerUnit, extraCostPerUnit, mode, targetPercent, plannedDiscount, platformFee, paymentFee]
  );

  const simTiers = useMemo(() => {
    return [
      { label: 'Harga Hemat', pct: Number(tierHematPct) || 0, setter: setTierHematPct, val: tierHematPct },
      { label: 'Harga Normal', pct: Number(tierNormalPct) || 0, setter: setTierNormalPct, val: tierNormalPct },
      { label: 'Harga Premium', pct: Number(tierPremiumPct) || 0, setter: setTierPremiumPct, val: tierPremiumPct },
    ].map((t) => ({
      ...t,
      calc: calculateSellingPrice({
        hppPerUnit: Number(hppPerUnit) || 0,
        extraCostPerUnit: Number(extraCostPerUnit) || 0,
        mode,
        targetPercent: t.pct,
        plannedDiscountPercent: Number(plannedDiscount) || 0,
        platformFeePercent: Number(platformFee) || 0,
        paymentFeePercent: Number(paymentFee) || 0,
      }),
    }));
  }, [hppPerUnit, extraCostPerUnit, mode, tierHematPct, tierNormalPct, tierPremiumPct, plannedDiscount, platformFee, paymentFee]);

  // Profit & Margin Calculator State
  const [revInput, setRevInput] = useState(String(dashboard?.kpis.totalRevenue || 10000000));
  const [cogsInput, setCogsInput] = useState(String(dashboard?.kpis.totalCOGS || 4000000));
  const [opexInput, setOpexInput] = useState(String(dashboard?.kpis.totalExpense || 2500000));
  const [mktInput, setMktInput] = useState('0');
  const [platExpInput, setPlatExpInput] = useState('0');
  const [otherExpInput, setOtherExpInput] = useState('0');

  const profitResult = useMemo(
    () =>
      calculateProfitAndMargin({
        revenue: Number(revInput) || 0,
        cogs: Number(cogsInput) || 0,
        operatingExpenses: Number(opexInput) || 0,
        marketingExpenses: Number(mktInput) || 0,
        platformExpenses: Number(platExpInput) || 0,
        otherExpenses: Number(otherExpInput) || 0,
      }),
    [revInput, cogsInput, opexInput, mktInput, platExpInput, otherExpInput]
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-bold text-[#111827]">Kalkulator Harga Jual &amp; Profit Margin</h2>
          <p className="text-xs text-[#64748B] mt-0.5">
            Tentukan harga jual yang menguntungkan dengan membedakan metode Margin dan Markup secara tepat
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start">
          <button
            type="button"
            onClick={() => setActiveTab('pricing')}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
              activeTab === 'pricing' ? 'bg-white text-[#111827] shadow-sm' : 'text-[#64748B]'
            }`}
          >
            Kalkulator Harga Jual
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('profit')}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
              activeTab === 'profit' ? 'bg-white text-[#111827] shadow-sm' : 'text-[#64748B]'
            }`}
          >
            Kalkulator Profit &amp; Margin
          </button>
        </div>
      </div>

      {activeTab === 'pricing' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <div>
              <label className="block text-xs font-medium text-[#64748B] mb-1">
                Ambil HPP dari Produk / Kalkulasi Tersimpan (Opsional)
              </label>
              <select
                onChange={(e) => {
                  const val = e.target.value;
                  if (val.startsWith('p:')) {
                    const found = products.find((p) => p.id === Number(val.slice(2)));
                    if (found) setHppPerUnit(String(found.currentCost));
                  } else if (val.startsWith('h:')) {
                    const found = hppCalculations.find((h) => h.id === Number(val.slice(2)));
                    if (found) setHppPerUnit(String(found.costPerUnit));
                  }
                }}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
              >
                <option value="">-- Masukkan manual atau pilih data --</option>
                {products.map((p) => (
                  <option key={`p-${p.id}`} value={`p:${p.id}`}>
                    Produk: {p.name} (HPP {formatIDR(p.currentCost)})
                  </option>
                ))}
                {hppCalculations.map((h) => (
                  <option key={`h-${h.id}`} value={`h:${h.id}`}>
                    HPP: {h.calculationName} ({formatIDR(h.costPerUnit)})
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#64748B] mb-1">HPP per Unit (Rp)</label>
                <input
                  type="number"
                  min={0}
                  value={hppPerUnit}
                  onChange={(e) => setHppPerUnit(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono-num border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#64748B] mb-1">Biaya Tambahan / Unit (Rp)</label>
                <input
                  type="number"
                  min={0}
                  value={extraCostPerUnit}
                  onChange={(e) => setExtraCostPerUnit(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono-num border border-slate-200 rounded-lg"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#64748B] mb-1.5">Metode Perhitungan</label>
              <div className="grid grid-cols-2 gap-2 p-1 bg-slate-100 rounded-lg">
                <button
                  type="button"
                  onClick={() => setMode('margin')}
                  className={`py-2 text-xs font-semibold rounded-md transition-colors ${
                    mode === 'margin' ? 'bg-white text-[#111827] shadow-sm' : 'text-[#64748B]'
                  }`}
                >
                  Target Margin (% dari Harga Jual)
                </button>
                <button
                  type="button"
                  onClick={() => setMode('markup')}
                  className={`py-2 text-xs font-semibold rounded-md transition-colors ${
                    mode === 'markup' ? 'bg-white text-[#111827] shadow-sm' : 'text-[#64748B]'
                  }`}
                >
                  Target Markup (% dari HPP)
                </button>
              </div>
              <p className="text-[11px] text-[#64748B] mt-1.5">
                {mode === 'margin'
                  ? 'Rumus Margin: Harga = HPP ÷ (1 − Target Margin). Contoh: HPP Rp10.000 dengan margin 40% → Rp16.667.'
                  : 'Rumus Markup: Harga = HPP × (1 + Target Markup). Contoh: HPP Rp10.000 dengan markup 50% → Rp15.000.'}
              </p>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#64748B] mb-1">
                  {mode === 'margin' ? 'Target Margin (%)' : 'Target Markup (%)'}
                </label>
                <input
                  type="number"
                  min={0}
                  max={mode === 'margin' ? 95 : 1000}
                  value={targetPercent}
                  onChange={(e) => setTargetPercent(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono-num border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#64748B] mb-1">Diskon (%)</label>
                <input
                  type="number"
                  min={0}
                  max={80}
                  value={plannedDiscount}
                  onChange={(e) => setPlannedDiscount(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono-num border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#64748B] mb-1">Biaya Platform (%)</label>
                <input
                  type="number"
                  min={0}
                  max={50}
                  value={platformFee}
                  onChange={(e) => setPlatformFee(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono-num border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#64748B] mb-1">Biaya Bayar (%)</label>
                <input
                  type="number"
                  min={0}
                  max={30}
                  value={paymentFee}
                  onChange={(e) => setPaymentFee(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono-num border border-slate-200 rounded-lg"
                />
              </div>
            </div>
          </div>

          <div className="lg:col-span-6 space-y-5">
            <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
              <p className="text-xs font-medium text-[#64748B]">Harga Jual Rekomendasi</p>
              <p className="font-display text-3xl font-bold font-mono-num text-[#166534]">
                {formatIDR(priceResult.recommendedPrice)}
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 pt-3 border-t border-slate-100 text-xs">
                <div>
                  <span className="text-[#64748B] block">Laba per Unit</span>
                  <span className="text-sm font-bold font-mono-num text-[#16A34A]">
                    {formatIDR(priceResult.profitPerUnit)}
                  </span>
                </div>
                <div>
                  <span className="text-[#64748B] block">Margin Aktual</span>
                  <span className="text-sm font-bold font-mono-num text-[#111827]">
                    {priceResult.actualMarginPercent}%
                  </span>
                </div>
                <div>
                  <span className="text-[#64748B] block">Markup Aktual</span>
                  <span className="text-sm font-bold font-mono-num text-[#111827]">
                    {priceResult.actualMarkupPercent}%
                  </span>
                </div>
                <div>
                  <span className="text-[#64748B] block">Total Modal/Unit</span>
                  <span className="text-sm font-semibold font-mono-num text-[#111827]">
                    {formatIDR(priceResult.effectiveCost)}
                  </span>
                </div>
                <div>
                  <span className="text-[#64748B] block">Harga Jual Minimum (BEP)</span>
                  <span className="text-sm font-semibold font-mono-num text-[#D97706]">
                    {formatIDR(priceResult.minBreakEvenPrice)}
                  </span>
                </div>
              </div>
            </div>

            {/* 3 Price Comparisons */}
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
              <h3 className="font-display text-sm font-bold text-[#111827]">
                Simulasi 3 Tingkat Harga (Dapat Diedit)
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {simTiers.map((tier) => (
                  <div key={tier.label} className="p-3.5 rounded-lg border border-slate-200 bg-[#F8FAFC] space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[#111827]">{tier.label}</span>
                      <div className="flex items-center gap-1">
                        <input
                          type="number"
                          min={0}
                          max={95}
                          value={tier.val}
                          onChange={(e) => tier.setter(e.target.value)}
                          className="w-12 px-1.5 py-0.5 text-xs font-mono-num bg-white border border-slate-200 rounded text-right"
                        />
                        <span className="text-xs text-[#64748B]">%</span>
                      </div>
                    </div>
                    <p className="text-base font-bold font-mono-num text-[#166534]">
                      {formatIDR(tier.calc.recommendedPrice)}
                    </p>
                    <p className="text-[11px] font-mono-num text-[#64748B]">
                      Laba {formatIDR(tier.calc.profitPerUnit)}/unit
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-[#111827]">Input Omzet &amp; Biaya</h3>
              {dashboard && (
                <button
                  type="button"
                  onClick={() => {
                    setRevInput(String(dashboard.kpis.totalRevenue));
                    setCogsInput(String(dashboard.kpis.totalCOGS));
                    setOpexInput(String(dashboard.kpis.totalExpense));
                  }}
                  className="text-xs font-semibold text-[#166534] hover:underline"
                >
                  Isi dari Data Dashboard
                </button>
              )}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#64748B] mb-1">Total Omzet / Revenue (Rp)</label>
                <input
                  type="number"
                  min={0}
                  value={revInput}
                  onChange={(e) => setRevInput(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono-num border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#64748B] mb-1">Total HPP Terjual (Rp)</label>
                <input
                  type="number"
                  min={0}
                  value={cogsInput}
                  onChange={(e) => setCogsInput(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono-num border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#64748B] mb-1">Biaya Operasional (Rp)</label>
                <input
                  type="number"
                  min={0}
                  value={opexInput}
                  onChange={(e) => setOpexInput(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono-num border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#64748B] mb-1">Biaya Marketing (Rp)</label>
                <input
                  type="number"
                  min={0}
                  value={mktInput}
                  onChange={(e) => setMktInput(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono-num border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#64748B] mb-1">Biaya Platform (Rp)</label>
                <input
                  type="number"
                  min={0}
                  value={platExpInput}
                  onChange={(e) => setPlatExpInput(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono-num border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#64748B] mb-1">Biaya Lainnya (Rp)</label>
                <input
                  type="number"
                  min={0}
                  value={otherExpInput}
                  onChange={(e) => setOtherExpInput(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono-num border border-slate-200 rounded-lg"
                />
              </div>
            </div>
          </div>

          <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <h3 className="font-display text-base font-bold text-[#111827]">Hasil Analisis Profit &amp; Margin</h3>
            <div className="grid grid-cols-2 gap-4">
              <div className="p-4 rounded-lg bg-[#F8FAFC] border border-slate-200">
                <span className="text-xs text-[#64748B] block">Laba Kotor (Gross Profit)</span>
                <span className="text-xl font-bold font-mono-num text-[#111827] mt-1 block">
                  {formatIDR(profitResult.grossProfit)}
                </span>
                <span className="text-xs font-mono-num text-[#166534]">
                  Gross Margin: {profitResult.revenue > 0 ? `${profitResult.grossMargin}%` : 'N/A'}
                </span>
              </div>
              <div className="p-4 rounded-lg bg-[#F0FDF4] border border-[#DCFCE7]">
                <span className="text-xs text-[#64748B] block">Estimasi Laba Bersih</span>
                <span
                  className={`text-xl font-bold font-mono-num mt-1 block ${
                    profitResult.netProfit >= 0 ? 'text-[#166534]' : 'text-[#DC2626]'
                  }`}
                >
                  {formatIDR(profitResult.netProfit)}
                </span>
                <span className="text-xs font-mono-num text-[#166534]">
                  Net Margin: {profitResult.revenue > 0 ? `${profitResult.netMargin}%` : 'N/A'}
                </span>
              </div>
            </div>

            <div className="space-y-2 text-sm pt-2 border-t border-slate-100">
              <div className="flex justify-between">
                <span className="text-[#64748B]">Omzet</span>
                <span className="font-mono-num font-medium">{formatIDR(profitResult.revenue)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#64748B]">Total HPP</span>
                <span className="font-mono-num text-[#DC2626]">-{formatIDR(profitResult.cogs)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#64748B]">Total Biaya Operasional &amp; Lainnya</span>
                <span className="font-mono-num text-[#DC2626]">-{formatIDR(profitResult.operatingExpenses)}</span>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
