import { useMemo } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Download, FileSpreadsheet, FileText } from 'lucide-react';
import { useAppData } from '../context/AppDataContext';
import { KpiCard } from '../components/ui/KpiCard';
import { useToast } from '../components/ui/Toast';
import {
  exportFinancialReportExcel,
  exportFinancialReportPDF,
  exportTransactionsCSV,
} from '../services/reportExport';
import { formatDateID, formatIDR } from '../shared/finance';

export function ReportsPage() {
  const { business, dashboard, transactions, products, startDate, endDate } = useAppData();
  const { showToast } = useToast();

  const periodTransactions = useMemo(
    () => transactions.filter((t) => t.transactionDate >= startDate && t.transactionDate <= endDate),
    [transactions, startDate, endDate]
  );

  const cashflow = useMemo(() => {
    const cashIn = periodTransactions
      .filter((t) => t.type === 'income')
      .reduce((s, t) => s + t.amount, 0);
    const cashOut = periodTransactions
      .filter((t) => t.type === 'expense')
      .reduce((s, t) => s + t.amount, 0);
    const closingBalance = dashboard?.kpis.cashBalance ?? 0;
    const openingBalance = closingBalance - cashIn + cashOut;
    return {
      openingBalance,
      cashIn,
      cashOut,
      netCashflow: cashIn - cashOut,
      closingBalance,
    };
  }, [periodTransactions, dashboard]);

  const buildPayload = () => ({
    businessName: business?.businessName || 'Bisnis Saya',
    startDate,
    endDate,
    summary: dashboard!,
    cashflow,
    transactions: periodTransactions,
    products,
  });

  const handleExportPDF = () => {
    if (!dashboard) return;
    exportFinancialReportPDF(buildPayload());
    showToast('Laporan PDF berhasil diekspor.');
  };

  const handleExportExcel = () => {
    if (!dashboard) return;
    exportFinancialReportExcel(buildPayload());
    showToast('Laporan Excel (.xlsx) berhasil diekspor.');
  };

  const handleExportCSV = () => {
    exportTransactionsCSV(periodTransactions, `laporan-transaksi-${startDate}-${endDate}.csv`);
    showToast('Laporan CSV berhasil diekspor.');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-bold text-[#111827]">Laporan Keuangan &amp; Arus Kas</h2>
          <p className="text-xs text-[#64748B] mt-0.5">
            Periode {formatDateID(startDate)} – {formatDateID(endDate)}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={!dashboard}
            onClick={handleExportPDF}
            className="px-3.5 py-2 text-xs font-semibold text-white bg-[#166534] rounded-lg hover:bg-[#14532D] inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <FileText className="w-3.5 h-3.5" />
            Ekspor PDF
          </button>
          <button
            type="button"
            disabled={!dashboard}
            onClick={handleExportExcel}
            className="px-3.5 py-2 text-xs font-semibold text-[#111827] bg-white border border-slate-200 rounded-lg hover:bg-slate-50 inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-[#166534]" />
            Ekspor Excel
          </button>
          <button
            type="button"
            disabled={!dashboard}
            onClick={handleExportCSV}
            className="px-3.5 py-2 text-xs font-semibold text-[#111827] bg-white border border-slate-200 rounded-lg hover:bg-slate-50 inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            CSV
          </button>
        </div>
      </div>

      {/* Cashflow Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <KpiCard title="Saldo Kas Awal Periode" value={cashflow.openingBalance} subtitle="Saldo sebelum periode ini" />
        <KpiCard title="Total Kas Masuk (Inflow)" value={cashflow.cashIn} tone="positive" subtitle="Pemasukan kas aktual" />
        <KpiCard title="Total Kas Keluar (Outflow)" value={cashflow.cashOut} tone="negative" subtitle="Pengeluaran kas aktual" />
        <KpiCard title="Saldo Kas Akhir" value={cashflow.closingBalance} subtitle={`Arus kas bersih: ${formatIDR(cashflow.netCashflow)}`} />
      </div>

      {/* Profit & Position Summary */}
      <div className="bg-white border border-slate-200 rounded-xl p-6">
        <h3 className="font-display text-base font-bold text-[#111827] mb-4">Ringkasan Laporan Laba Rugi &amp; Posisi</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-sm">
          <div className="p-3.5 rounded-lg bg-[#F8FAFC] border border-slate-200">
            <span className="text-xs text-[#64748B] block">Total Omzet</span>
            <span className="font-bold font-mono-num text-[#111827] text-base">{formatIDR(dashboard?.kpis.totalRevenue ?? 0)}</span>
          </div>
          <div className="p-3.5 rounded-lg bg-[#F8FAFC] border border-slate-200">
            <span className="text-xs text-[#64748B] block">HPP Produk Terjual</span>
            <span className="font-bold font-mono-num text-[#64748B] text-base">{formatIDR(dashboard?.kpis.totalCOGS ?? 0)}</span>
          </div>
          <div className="p-3.5 rounded-lg bg-[#F8FAFC] border border-slate-200">
            <span className="text-xs text-[#64748B] block">Laba Kotor Produk</span>
            <span className="font-bold font-mono-num text-[#166534] text-base">{formatIDR(dashboard?.kpis.grossProfit ?? 0)}</span>
          </div>
          <div className="p-3.5 rounded-lg bg-[#F0FDF4] border border-[#DCFCE7]">
            <span className="text-xs text-[#64748B] block">Estimasi Laba (Omzet − Biaya)</span>
            <span className="font-bold font-mono-num text-[#166534] text-base">{formatIDR(dashboard?.kpis.estimatedProfit ?? 0)}</span>
          </div>
        </div>
      </div>

      {/* Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <h3 className="font-display text-sm font-bold text-[#111827] mb-3">Omzet vs Pengeluaran</h3>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={dashboard?.chartSeries ?? []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} tickFormatter={(v) => `${Math.round(v / 1000)}rb`} />
                <Tooltip formatter={(v: any) => formatIDR(Number(v))} />
                <Line type="monotone" dataKey="revenue" name="Omzet" stroke="#166534" strokeWidth={2} dot={false} />
                <Line type="monotone" dataKey="expense" name="Pengeluaran" stroke="#DC2626" strokeWidth={2} dot={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <h3 className="font-display text-sm font-bold text-[#111827] mb-3">Tren Laba Bersih</h3>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={dashboard?.chartSeries ?? []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} tickFormatter={(v) => `${Math.round(v / 1000)}rb`} />
                <Tooltip formatter={(v: any) => formatIDR(Number(v))} />
                <Area type="monotone" dataKey="profit" name="Estimasi Laba" stroke="#166534" fill="#DCFCE7" strokeWidth={2} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <h3 className="font-display text-sm font-bold text-[#111827] mb-3">Distribusi Pengeluaran</h3>
          <div className="h-60">
            {dashboard?.expenseBreakdown.length ? (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={dashboard.expenseBreakdown} dataKey="amount" nameKey="category" innerRadius={48} outerRadius={80} paddingAngle={2}>
                    {dashboard.expenseBreakdown.map((e, i) => (
                      <Cell key={i} fill={e.color} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(v: any) => formatIDR(Number(v))} />
                </PieChart>
              </ResponsiveContainer>
            ) : (
              <p className="text-xs text-[#64748B] text-center pt-20">Belum ada data pengeluaran pada periode ini.</p>
            )}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <h3 className="font-display text-sm font-bold text-[#111827] mb-3">Performa Penjualan Harian</h3>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={dashboard?.chartSeries ?? []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} tickFormatter={(v) => `${Math.round(v / 1000)}rb`} />
                <Tooltip formatter={(v: any) => formatIDR(Number(v))} />
                <Bar dataKey="revenue" name="Penjualan" fill="#166534" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  );
}
