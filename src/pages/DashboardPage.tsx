import { useEffect, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AlertCircle, ArrowRight, Bot, Plus, RefreshCw, Sparkles, TrendingUp } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useAppData } from '../context/AppDataContext';
import { apiRequest } from '../services/api';
import { buildAiBusinessContext } from '../services/dataService';
import { KpiCard } from '../components/ui/KpiCard';
import { KpiSkeletonGrid, TableSkeleton } from '../components/ui/Skeletons';
import { EmptyState } from '../components/ui/EmptyState';
import { formatDateID, formatIDR } from '../shared/finance';
import type { NavTab } from '../shared/types';

interface DashboardPageProps {
  onNavigate: (tab: NavTab, categoryFilter?: string) => void;
  onQuickAdd: () => void;
}

interface AiInsightItem {
  title: string;
  detail: string;
  sentiment: 'positive' | 'warning' | 'neutral';
  recommendation: string;
}

function getGreetingWIB(): string {
  const hourStr = new Intl.DateTimeFormat('en-US', {
    hour: 'numeric',
    hour12: false,
    timeZone: 'Asia/Jakarta',
  }).format(new Date());
  const hour = Number(hourStr);
  if (hour < 11) return 'Selamat pagi';
  if (hour < 15) return 'Selamat siang';
  if (hour < 19) return 'Selamat sore';
  return 'Selamat malam';
}

export function DashboardPage({ onNavigate, onQuickAdd }: DashboardPageProps) {
  const { authUser } = useAuth();
  const { user, dashboard, loading, error, isDemoMode, startDate, endDate, refreshAll } = useAppData();
  const [chartType, setChartType] = useState<'area' | 'bar'>('area');
  const [insights, setInsights] = useState<AiInsightItem[]>([]);
  const [insightsLoading, setInsightsLoading] = useState(false);
  const [insightsError, setInsightsError] = useState<string | null>(null);

  const loadAiInsights = async () => {
    if (!dashboard) return;
    if (!dashboard.hasSufficientData) {
      setInsights([
        {
          title: 'Belum cukup data untuk analisis yang akurat',
          detail: 'Belum cukup data untuk memberikan analisis yang akurat. Tambahkan transaksi terlebih dahulu.',
          sentiment: 'neutral',
          recommendation: 'Catat minimal 2 pemasukan atau pengeluaran agar AI dapat memetakan tren bisnis kamu.',
        },
      ]);
      return;
    }

    if (isDemoMode) {
      const topProd = [...dashboard.productPerformance].sort(
        (a, b) => (b.totalRevenue ?? 0) - (a.totalRevenue ?? 0)
      )[0];
      const topExp = dashboard.expenseBreakdown[0];
      setInsights([
        {
          title: 'Produk kontributor omzet terbesar',
          detail: topProd
            ? `${topProd.name} menyumbang omzet ${formatIDR(topProd.totalRevenue ?? 0)} dengan margin ${topProd.profitMargin ?? 0}%.`
            : 'Penjualan produk berjalan stabil pada periode ini.',
          sentiment: 'positive',
          recommendation: 'Pertahankan ketersediaan stok bahan baku untuk menu terlaris dan tawarkan paket bundling.',
        },
        {
          title: 'Pos pengeluaran paling dominan',
          detail: topExp
            ? `Kategori ${topExp.category} menyerap ${topExp.percentage}% dari total pengeluaran (${formatIDR(topExp.amount)}).`
            : 'Pengeluaran masih terkendali.',
          sentiment: 'warning',
          recommendation: 'Bandingkan harga pemasok atau pesan bahan baku dalam jumlah lebih efisien untuk menjaga margin.',
        },
      ]);
      return;
    }

    setInsightsLoading(true);
    setInsightsError(null);
    try {
      if (!authUser) return;
      const context = await buildAiBusinessContext(authUser.id, startDate, endDate);
      const res = await apiRequest<{ hasSufficientData: boolean; insights: AiInsightItem[] }>(
        '/api/ai/business-insight',
        {
          method: 'POST',
          body: JSON.stringify({ context }),
        }
      );
      setInsights(res.insights || []);
    } catch (err: any) {
      setInsightsError(err.message || 'Insight AI belum dapat dimuat.');
    } finally {
      setInsightsLoading(false);
    }
  };

  useEffect(() => {
    if (dashboard) {
      loadAiInsights();
    }
  }, [dashboard?.period.startDate, dashboard?.period.endDate, dashboard?.kpis.totalRevenue, dashboard?.kpis.totalExpense, isDemoMode]);

  if (loading && !dashboard) {
    return (
      <div className="space-y-6">
        <KpiSkeletonGrid />
        <TableSkeleton rows={5} />
      </div>
    );
  }

  if (error && !dashboard) {
    return (
      <div className="bg-white border border-red-200 rounded-xl p-6 text-center">
        <p className="text-sm font-medium text-[#DC2626]">{error}</p>
        <button
          type="button"
          onClick={refreshAll}
          className="mt-3 px-4 py-2 text-xs font-semibold text-white bg-[#166534] rounded-lg"
        >
          Muat Ulang
        </button>
      </div>
    );
  }

  const kpis = dashboard?.kpis;
  const firstName = (user?.fullName || 'Pemilik Bisnis').split(' ')[0];

  const showExpenseWarning = kpis && kpis.totalExpense > kpis.totalRevenue && kpis.totalExpense > 0;
  const showLowCashWarning = kpis && kpis.cashBalance < 500000;
  const showOverdueWarning =
    kpis && (kpis.overdueReceivablesCount > 0 || kpis.overduePayablesCount > 0);

  return (
    <div className="space-y-6">
      {/* Welcome Banner */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-bold text-[#111827] tracking-tight">
            {getGreetingWIB()}, {firstName}!
          </h2>
          <p className="text-sm text-[#64748B] mt-1">
            Berikut ringkasan kondisi keuangan bisnis kamu · {formatDateID(startDate)} – {formatDateID(endDate)}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onNavigate('ai-assistant')}
            className="px-3.5 py-2 text-xs font-semibold text-[#166534] bg-[#F0FDF4] border border-[#DCFCE7] rounded-lg hover:bg-[#DCFCE7] transition-colors inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Bot className="w-4 h-4" />
            Tanya Asisten AI
          </button>
        </div>
      </div>

      {/* Deterministic Cashflow / Due Alerts */}
      {(showExpenseWarning || showLowCashWarning || showOverdueWarning) && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-[#D97706] shrink-0 mt-0.5" />
            <div className="text-xs sm:text-sm text-[#111827] space-y-0.5">
              {showExpenseWarning && (
                <p>
                  <strong>Perhatian Arus Kas:</strong> Pengeluaran periode ini ({formatIDR(kpis!.totalExpense)}) melebihi omzet ({formatIDR(kpis!.totalRevenue)}).
                </p>
              )}
              {showLowCashWarning && (
                <p>
                  <strong>Saldo Kas Rendah:</strong> Saldo kas tercatat saat ini {formatIDR(kpis!.cashBalance)}.
                </p>
              )}
              {showOverdueWarning && (
                <p>
                  <strong>Jatuh Tempo:</strong> Terdapat {kpis!.overdueReceivablesCount} piutang dan {kpis!.overduePayablesCount} hutang yang melewati tanggal jatuh tempo.
                </p>
              )}
            </div>
          </div>
          {showOverdueWarning && (
            <button
              type="button"
              onClick={() => onNavigate('debts')}
              className="text-xs font-semibold text-[#D97706] hover:underline whitespace-nowrap shrink-0"
            >
              Cek Hutang &amp; Piutang →
            </button>
          )}
        </div>
      )}

      {/* 4 KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <KpiCard
          title="Total Omzet"
          value={kpis?.totalRevenue ?? 0}
          changePct={kpis?.revenueChangePct}
          onClick={() => onNavigate('sales')}
        />
        <KpiCard
          title="Total Pengeluaran"
          value={kpis?.totalExpense ?? 0}
          changePct={kpis?.expenseChangePct}
          invertTrendColor
          onClick={() => onNavigate('expenses')}
        />
        <KpiCard
          title="Estimasi Laba"
          value={kpis?.estimatedProfit ?? 0}
          changePct={kpis?.profitChangePct}
          tone={(kpis?.estimatedProfit ?? 0) >= 0 ? 'positive' : 'negative'}
          onClick={() => onNavigate('analytics')}
        />
        <KpiCard
          title="Saldo Kas"
          value={kpis?.cashBalance ?? 0}
          subtitle={`Perubahan periode ini: ${(kpis?.cashChangePeriod ?? 0) >= 0 ? '+' : ''}${formatIDR(kpis?.cashChangePeriod ?? 0)}`}
          onClick={() => onNavigate('reports')}
        />
      </div>

      {/* Main Financial Chart + Expense Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div>
              <h3 className="font-display text-base font-bold text-[#111827]">
                Arus Keuangan: Omzet, Pengeluaran &amp; Laba
              </h3>
              <p className="text-xs text-[#64748B] mt-0.5">
                Pergerakan harian/bulanan berdasarkan transaksi tercatat
              </p>
            </div>
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
              <button
                type="button"
                onClick={() => setChartType('area')}
                className={`px-3 py-1 text-xs font-medium rounded-md transition-colors ${
                  chartType === 'area' ? 'bg-white text-[#111827] shadow-sm' : 'text-[#64748B]'
                }`}
              >
                Area
              </button>
              <button
                type="button"
                onClick={() => setChartType('bar')}
                className={`px-3 py-1 text-xs font-medium rounded-md transition-colors ${
                  chartType === 'bar' ? 'bg-white text-[#111827] shadow-sm' : 'text-[#64748B]'
                }`}
              >
                Batang
              </button>
            </div>
          </div>

          {!dashboard?.chartSeries.length ||
          dashboard.chartSeries.every((c) => c.revenue === 0 && c.expense === 0) ? (
            <div className="h-64 flex flex-col items-center justify-center text-center border border-dashed border-slate-200 rounded-lg p-6">
              <TrendingUp className="w-8 h-8 text-slate-300 mb-2" />
              <p className="text-sm font-medium text-[#111827]">Belum ada pergerakan transaksi pada periode ini</p>
              <p className="text-xs text-[#64748B] mt-1">
                Tambahkan pemasukan atau pengeluaran untuk melihat grafik perkembangan bisnis.
              </p>
              <button
                type="button"
                onClick={onQuickAdd}
                className="mt-4 px-3.5 py-2 text-xs font-semibold text-white bg-[#166534] rounded-lg"
              >
                + Tambah Transaksi
              </button>
            </div>
          ) : (
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                {chartType === 'area' ? (
                  <AreaChart data={dashboard.chartSeries} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                    <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                    <YAxis
                      tick={{ fontSize: 11, fill: '#64748B' }}
                      axisLine={false}
                      tickLine={false}
                      tickFormatter={(v) => (v >= 1000000 ? `${(v / 1000000).toFixed(1)}jt` : `${Math.round(v / 1000)}rb`)}
                    />
                    <Tooltip
                      formatter={(val: any, name: any) => [
                        formatIDR(Number(val)),
                        name === 'revenue' ? 'Omzet' : name === 'expense' ? 'Pengeluaran' : 'Laba',
                      ]}
                      contentStyle={{ borderRadius: 8, border: '1px solid #E2E8F0', fontSize: 12 }}
                    />
                    <Area type="monotone" dataKey="revenue" stroke="#166534" fill="#DCFCE7" strokeWidth={2} />
                    <Area type="monotone" dataKey="expense" stroke="#DC2626" fill="#FEE2E2" strokeWidth={2} fillOpacity={0.5} />
                    <Area type="monotone" dataKey="profit" stroke="#2563EB" fill="transparent" strokeWidth={1.75} strokeDasharray="4 4" />
                  </AreaChart>
                ) : (
                  <BarChart data={dashboard.chartSeries} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                    <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                    <YAxis
                      tick={{ fontSize: 11, fill: '#64748B' }}
                      axisLine={false}
                      tickLine={false}
                      tickFormatter={(v) => (v >= 1000000 ? `${(v / 1000000).toFixed(1)}jt` : `${Math.round(v / 1000)}rb`)}
                    />
                    <Tooltip
                      formatter={(val: any, name: any) => [
                        formatIDR(Number(val)),
                        name === 'revenue' ? 'Omzet' : 'Pengeluaran',
                      ]}
                      contentStyle={{ borderRadius: 8, border: '1px solid #E2E8F0', fontSize: 12 }}
                    />
                    <Bar dataKey="revenue" fill="#166534" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="expense" fill="#DC2626" radius={[4, 4, 0, 0]} />
                  </BarChart>
                )}
              </ResponsiveContainer>
            </div>
          )}
        </div>

        {/* Expense Breakdown Donut */}
        <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-5 flex flex-col">
          <div className="flex items-center justify-between gap-2 mb-3">
            <div>
              <h3 className="font-display text-base font-bold text-[#111827]">Komposisi Pengeluaran</h3>
              <p className="text-xs text-[#64748B] mt-0.5">Klik kategori untuk lihat rincian</p>
            </div>
          </div>

          {!dashboard?.expenseBreakdown.length ? (
            <div className="flex-1 flex items-center justify-center text-center py-10 text-xs text-[#64748B]">
              Belum ada pengeluaran tercatat pada periode ini.
            </div>
          ) : (
            <>
              <div className="h-48 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={dashboard.expenseBreakdown}
                      dataKey="amount"
                      nameKey="category"
                      innerRadius={48}
                      outerRadius={76}
                      paddingAngle={2}
                      onClick={(entry: any) => onNavigate('transactions', entry?.category || entry?.name)}
                    >
                      {dashboard.expenseBreakdown.map((entry, idx) => (
                        <Cell key={idx} fill={entry.color} className="cursor-pointer" />
                      ))}
                    </Pie>
                    <Tooltip formatter={(val: any) => formatIDR(Number(val))} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="mt-2 space-y-2 overflow-y-auto max-h-40">
                {dashboard.expenseBreakdown.map((item) => (
                  <button
                    key={item.category}
                    type="button"
                    onClick={() => onNavigate('transactions', item.category)}
                    className="w-full flex items-center justify-between text-xs py-1 px-1.5 rounded hover:bg-slate-50 transition-colors"
                  >
                    <span className="flex items-center gap-2 text-[#111827] font-medium truncate">
                      <span
                        className="w-2.5 h-2.5 rounded-sm shrink-0"
                        style={{ backgroundColor: item.color }}
                      />
                      <span className="truncate">{item.category}</span>
                    </span>
                    <span className="font-mono-num text-[#64748B] shrink-0 ml-2">
                      {item.percentage}% · {formatIDR(item.amount)}
                    </span>
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
      </div>

      {/* AI Business Insight + Product Performance */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between gap-3 mb-4">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg bg-[#F0FDF4] border border-[#DCFCE7] flex items-center justify-center">
                <Sparkles className="w-4 h-4 text-[#166534]" />
              </div>
              <div>
                <h3 className="font-display text-base font-bold text-[#111827]">
                  Insight Bisnis AI
                </h3>
                <p className="text-xs text-[#64748B]">Dihasilkan berdasarkan data keuangan aktual</p>
              </div>
            </div>
            <button
              type="button"
              disabled={insightsLoading}
              onClick={loadAiInsights}
              className="p-2 text-[#64748B] hover:text-[#111827] rounded-lg hover:bg-slate-50 transition-colors"
              title="Perbarui insight AI"
            >
              <RefreshCw className={`w-4 h-4 ${insightsLoading ? 'animate-spin' : ''}`} />
            </button>
          </div>

          {insightsLoading ? (
            <div className="space-y-3 animate-pulse">
              <div className="h-16 bg-slate-100 rounded-lg" />
              <div className="h-16 bg-slate-100 rounded-lg" />
            </div>
          ) : insightsError ? (
            <p className="text-xs text-[#DC2626] p-3 bg-red-50 rounded-lg">{insightsError}</p>
          ) : (
            <div className="space-y-3">
              {insights.map((ins, i) => (
                <div key={i} className="p-3.5 rounded-lg border border-slate-200 bg-[#F8FAFC]">
                  <p className="text-xs font-semibold text-[#111827]">{ins.title}</p>
                  <p className="text-xs text-[#64748B] mt-1 leading-relaxed">{ins.detail}</p>
                  {ins.recommendation && (
                    <p className="text-xs text-[#166534] font-medium mt-1.5">
                      Saran: {ins.recommendation}
                    </p>
                  )}
                </div>
              ))}
              <p className="text-[11px] text-[#94A3B8] pt-1">
                Insight AI merupakan analisis berdasarkan data yang kamu masukkan. Gunakan sebagai bahan pertimbangan bisnis.
              </p>
            </div>
          )}
        </div>

        {/* Product Performance */}
        <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between gap-2 mb-4">
            <div>
              <h3 className="font-display text-base font-bold text-[#111827]">Performa Produk</h3>
              <p className="text-xs text-[#64748B]">Produk dengan omzet &amp; margin terbaik</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('products')}
              className="text-xs font-semibold text-[#166534] hover:underline inline-flex items-center gap-1"
            >
              Kelola Produk
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {!dashboard?.productPerformance.length ? (
            <div className="py-8 text-center">
              <p className="text-sm font-medium text-[#111827]">Belum ada produk terdaftar</p>
              <p className="text-xs text-[#64748B] mt-1">
                Tambahkan produk dan HPP untuk melihat produk mana yang paling menguntungkan.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('products')}
                className="mt-4 px-3.5 py-2 text-xs font-semibold text-[#166534] bg-[#F0FDF4] border border-[#DCFCE7] rounded-lg"
              >
                Tambah Produk
              </button>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {[...dashboard.productPerformance]
                .sort((a, b) => (b.totalRevenue ?? 0) - (a.totalRevenue ?? 0))
                .slice(0, 5)
                .map((p, idx) => (
                  <div key={p.id} className="py-2.5 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-[#111827] truncate">
                        {idx + 1}. {p.name}
                      </p>
                      <p className="text-xs text-[#64748B] mt-0.5">
                        Terjual {p.totalQuantitySold ?? 0} {p.unit} · Margin {p.profitMargin ?? 0}%
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-sm font-semibold font-mono-num text-[#111827]">
                        {formatIDR(p.totalRevenue ?? 0)}
                      </p>
                      <p className="text-xs font-mono-num text-[#16A34A]">
                        Laba {formatIDR(p.grossProfit ?? 0)}
                      </p>
                    </div>
                  </div>
                ))}
            </div>
          )}
        </div>
      </div>

      {/* Recent Transactions */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-base font-bold text-[#111827]">Transaksi Terbaru</h3>
            <p className="text-xs text-[#64748B]">Catatan pemasukan, pengeluaran, dan transfer terkini</p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onQuickAdd}
              className="px-3 py-1.5 text-xs font-semibold text-[#166534] bg-[#F0FDF4] border border-[#DCFCE7] rounded-lg hover:bg-[#DCFCE7] inline-flex items-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" />
              Tambah
            </button>
            <button
              type="button"
              onClick={() => onNavigate('transactions')}
              className="px-3 py-1.5 text-xs font-semibold text-[#111827] bg-white border border-slate-200 rounded-lg hover:bg-slate-50"
            >
              Lihat Semua Transaksi
            </button>
          </div>
        </div>

        {!dashboard?.recentTransactions.length ? (
          <div className="p-6">
            <EmptyState
              icon={TrendingUp}
              title="Belum ada transaksi"
              description="Mulai catat pemasukan dan pengeluaran untuk melihat kondisi bisnis kamu."
              actionLabel="Tambah Transaksi"
              onAction={onQuickAdd}
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-[#64748B]">
                  <th className="py-3 px-4">Tanggal</th>
                  <th className="py-3 px-4">Deskripsi</th>
                  <th className="py-3 px-4">Kategori</th>
                  <th className="py-3 px-4">Jenis</th>
                  <th className="py-3 px-4 text-right">Nominal</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {dashboard.recentTransactions.map((tx) => (
                  <tr key={tx.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-3 px-4 text-xs text-[#64748B] whitespace-nowrap font-mono-num">
                      {tx.transactionDate}
                    </td>
                    <td className="py-3 px-4 font-medium text-[#111827]">{tx.description}</td>
                    <td className="py-3 px-4 text-xs text-[#64748B]">{tx.categoryName}</td>
                    <td className="py-3 px-4 text-xs font-medium">
                      <span
                        className={
                          tx.type === 'income'
                            ? 'text-[#16A34A]'
                            : tx.type === 'expense'
                            ? 'text-[#DC2626]'
                            : 'text-[#2563EB]'
                        }
                      >
                        {tx.type === 'income' ? 'Pemasukan' : tx.type === 'expense' ? 'Pengeluaran' : 'Transfer'}
                      </span>
                    </td>
                    <td
                      className={`py-3 px-4 text-right font-semibold font-mono-num whitespace-nowrap ${
                        tx.type === 'income'
                          ? 'text-[#16A34A]'
                          : tx.type === 'expense'
                          ? 'text-[#DC2626]'
                          : 'text-[#111827]'
                      }`}
                    >
                      {tx.type === 'income' ? '+' : tx.type === 'expense' ? '-' : ''}
                      {formatIDR(tx.amount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
