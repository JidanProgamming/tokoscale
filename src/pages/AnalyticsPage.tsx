import { useMemo } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useAppData } from '../context/AppDataContext';
import { KpiCard } from '../components/ui/KpiCard';
import { formatDateID, formatIDR } from '../shared/finance';

export function AnalyticsPage() {
  const { dashboard, products, business, startDate, endDate } = useAppData();

  const daysCount = useMemo(() => {
    const s = new Date(`${startDate}T00:00:00Z`).getTime();
    const e = new Date(`${endDate}T00:00:00Z`).getTime();
    return Math.max(1, Math.round((e - s) / (1000 * 60 * 60 * 24)) + 1);
  }, [startDate, endDate]);

  const dailyAvgRevenue = Math.round((dashboard?.kpis.totalRevenue ?? 0) / daysCount);
  const netMarginPct =
    (dashboard?.kpis.totalRevenue ?? 0) > 0
      ? Number((((dashboard?.kpis.estimatedProfit ?? 0) / dashboard!.kpis.totalRevenue) * 100).toFixed(1))
      : 0;

  const sortedByProfit = useMemo(
    () => [...products].sort((a, b) => (b.grossProfit ?? 0) - (a.grossProfit ?? 0)),
    [products]
  );
  const lowestMarginProducts = useMemo(
    () =>
      [...products]
        .filter((p) => p.sellingPrice > 0)
        .sort((a, b) => (a.profitMargin ?? 0) - (b.profitMargin ?? 0)),
    [products]
  );

  const revenueTargetProgress =
    business?.monthlyRevenueTarget && business.monthlyRevenueTarget > 0
      ? Math.min(100, Math.round(((dashboard?.kpis.totalRevenue ?? 0) / business.monthlyRevenueTarget) * 100))
      : null;

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-xl font-bold text-[#111827]">Analisis Bisnis &amp; Perbandingan Periode</h2>
        <p className="text-xs text-[#64748B] mt-0.5">
          Perbandingan periode {formatDateID(startDate)} – {formatDateID(endDate)} terhadap periode sebelumnya ({formatDateID(dashboard?.period.prevStartDate)} – {formatDateID(dashboard?.period.prevEndDate)})
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <KpiCard
          title="Rata-rata Omzet Harian"
          value={dailyAvgRevenue}
          subtitle={`Berdasarkan rentang ${daysCount} hari`}
        />
        <KpiCard
          title="Pertumbuhan Omzet"
          value={dashboard?.kpis.totalRevenue ?? 0}
          changePct={dashboard?.kpis.revenueChangePct}
          comparisonLabel={`vs ${formatIDR(dashboard?.kpis.prevRevenue ?? 0)}`}
        />
        <KpiCard
          title="Pengeluaran Terbesar"
          value={dashboard?.expenseBreakdown[0]?.amount ?? 0}
          subtitle={dashboard?.expenseBreakdown[0]?.category || 'Belum ada pengeluaran'}
        />
        <KpiCard
          title="Estimasi Laba Bersih"
          value={dashboard?.kpis.estimatedProfit ?? 0}
          tone={(dashboard?.kpis.estimatedProfit ?? 0) >= 0 ? 'positive' : 'negative'}
          subtitle={`Net margin: ${netMarginPct}%`}
        />
      </div>

      {revenueTargetProgress !== null && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-[#111827]">Pencapaian Target Omzet Bulanan</span>
            <span className="font-mono-num font-semibold text-[#166534]">
              {formatIDR(dashboard?.kpis.totalRevenue ?? 0)} / {formatIDR(business!.monthlyRevenueTarget)} ({revenueTargetProgress}%)
            </span>
          </div>
          <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
            <div className="h-full bg-[#166534] rounded-full" style={{ width: `${revenueTargetProgress}%` }} />
          </div>
        </div>
      )}

      {/* Period Comparison Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200">
          <h3 className="font-display text-base font-bold text-[#111827]">Perbandingan Periode Berjalan vs Sebelumnya</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-[#64748B]">
                <th className="py-3 px-4">Metrik</th>
                <th className="py-3 px-4 text-right">Periode Ini</th>
                <th className="py-3 px-4 text-right">Periode Sebelumnya</th>
                <th className="py-3 px-4 text-right">Selisih</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {[
                {
                  label: 'Total Omzet',
                  curr: dashboard?.kpis.totalRevenue ?? 0,
                  prev: dashboard?.kpis.prevRevenue ?? 0,
                },
                {
                  label: 'Total Pengeluaran',
                  curr: dashboard?.kpis.totalExpense ?? 0,
                  prev: dashboard?.kpis.prevExpense ?? 0,
                },
                {
                  label: 'Estimasi Laba',
                  curr: dashboard?.kpis.estimatedProfit ?? 0,
                  prev: dashboard?.kpis.prevProfit ?? 0,
                },
              ].map((row) => {
                const diff = row.curr - row.prev;
                return (
                  <tr key={row.label}>
                    <td className="py-3 px-4 font-medium text-[#111827]">{row.label}</td>
                    <td className="py-3 px-4 text-right font-mono-num font-semibold">{formatIDR(row.curr)}</td>
                    <td className="py-3 px-4 text-right font-mono-num text-[#64748B]">{formatIDR(row.prev)}</td>
                    <td className={`py-3 px-4 text-right font-mono-num font-semibold ${diff >= 0 ? 'text-[#16A34A]' : 'text-[#DC2626]'}`}>
                      {diff >= 0 ? '+' : ''}{formatIDR(diff)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Product Analysis */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <h3 className="font-display text-sm font-bold text-[#111827] mb-3">Produk Dengan Profit Terbesar</h3>
          {sortedByProfit.length === 0 ? (
            <p className="text-xs text-[#64748B]">Belum ada data penjualan produk.</p>
          ) : (
            <div className="h-60">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={sortedByProfit.slice(0, 5)} layout="vertical" margin={{ left: 16 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" horizontal={false} />
                  <XAxis type="number" tick={{ fontSize: 11, fill: '#64748B' }} tickFormatter={(v) => `${Math.round(v / 1000)}rb`} />
                  <YAxis type="category" dataKey="name" width={120} tick={{ fontSize: 11, fill: '#111827' }} />
                  <Tooltip formatter={(v: any) => formatIDR(Number(v))} />
                  <Bar dataKey="grossProfit" name="Laba Kotor" fill="#166534" radius={[0, 4, 4, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <h3 className="font-display text-sm font-bold text-[#111827] mb-3">Produk Dengan Margin Terendah (Perlu Evaluasi)</h3>
          {lowestMarginProducts.length === 0 ? (
            <p className="text-xs text-[#64748B]">Belum ada produk terdaftar.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {lowestMarginProducts.slice(0, 5).map((p) => (
                <div key={p.id} className="py-2.5 flex items-center justify-between text-sm">
                  <div>
                    <p className="font-medium text-[#111827]">{p.name}</p>
                    <p className="text-xs text-[#64748B]">
                      Harga {formatIDR(p.sellingPrice)} · HPP {formatIDR(p.currentCost)}
                    </p>
                  </div>
                  <span className={`font-mono-num font-bold ${(p.profitMargin ?? 0) < 25 ? 'text-[#DC2626]' : 'text-[#166534]'}`}>
                    {p.profitMargin ?? 0}%
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
