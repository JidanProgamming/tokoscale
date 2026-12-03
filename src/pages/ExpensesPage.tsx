import React, { useMemo, useState } from 'react';
import { Play, Plus, Repeat, Tag, Trash2, TrendingDown } from 'lucide-react';
import { useAppData } from '../context/AppDataContext';
import { TransactionModal } from '../components/transactions/TransactionModal';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { EmptyState } from '../components/ui/EmptyState';
import { KpiCard } from '../components/ui/KpiCard';
import { useToast } from '../components/ui/Toast';
import { formatIDR, getTodayJakartaISO } from '../shared/finance';

export function ExpensesPage() {
  const {
    transactions,
    categories,
    recurringExpenses,
    dashboard,
    addCategory,
    removeCategory,
    addRecurring,
    runRecurringNow,
    removeRecurring,
  } = useAppData();
  const { showToast } = useToast();

  const [txModalOpen, setTxModalOpen] = useState(false);
  const [newCatName, setNewCatName] = useState('');
  const [catSaving, setCatSaving] = useState(false);

  const [recOpen, setRecOpen] = useState(false);
  const [recName, setRecName] = useState('');
  const [recCat, setRecCat] = useState('Sewa');
  const [recVendor, setRecVendor] = useState('');
  const [recAmount, setRecAmount] = useState('');
  const [recFreq, setRecFreq] = useState<'daily' | 'weekly' | 'monthly'>('monthly');
  const [recDate, setRecDate] = useState(getTodayJakartaISO());
  const [runningRec, setRunningRec] = useState(false);
  const [deletingCatId, setDeletingCatId] = useState<number | null>(null);

  const expenseCategories = useMemo(
    () => categories.filter((c) => c.type === 'expense'),
    [categories]
  );

  const expenseTransactions = useMemo(
    () => transactions.filter((t) => t.type === 'expense'),
    [transactions]
  );

  const highestCat = dashboard?.expenseBreakdown[0];

  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCatName.trim()) return;
    setCatSaving(true);
    try {
      await addCategory(newCatName.trim(), 'expense', '#475569');
      setNewCatName('');
      showToast('Kategori pengeluaran ditambahkan.');
    } catch (err: any) {
      showToast(err.message || 'Gagal menambah kategori.', 'error');
    } finally {
      setCatSaving(false);
    }
  };

  const handleAddRecurring = async (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(recAmount);
    if (!recName.trim() || !Number.isFinite(amt) || amt <= 0) {
      showToast('Nama biaya dan nominal (> 0) wajib diisi.', 'error');
      return;
    }
    try {
      await addRecurring({
        expenseName: recName.trim(),
        categoryName: recCat,
        vendor: recVendor.trim(),
        amount: amt,
        frequency: recFreq,
        paymentMethod: 'Transfer Bank',
        nextRunDate: recDate,
      });
      showToast('Jadwal pengeluaran berulang berhasil dibuat.');
      setRecOpen(false);
      setRecName('');
      setRecVendor('');
      setRecAmount('');
    } catch (err: any) {
      showToast(err.message || 'Gagal membuat pengeluaran berulang.', 'error');
    }
  };

  const handleRunRecurring = async () => {
    setRunningRec(true);
    try {
      const res = await runRecurringNow();
      if (res.generatedCount > 0) {
        showToast(`${res.generatedCount} transaksi pengeluaran berulang berhasil dibuat.`);
      } else {
        showToast('Tidak ada jadwal pengeluaran berulang yang jatuh tempo hari ini.');
      }
    } catch (err: any) {
      showToast(err.message || 'Gagal menjalankan jadwal.', 'error');
    } finally {
      setRunningRec(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-bold text-[#111827]">Manajemen Pengeluaran</h2>
          <p className="text-xs text-[#64748B] mt-0.5">
            Pantau pos biaya terbesar, kelola kategori biaya, dan atur pengeluaran rutin
          </p>
        </div>
        <button
          type="button"
          onClick={() => setTxModalOpen(true)}
          className="px-4 py-2 text-xs font-semibold text-white bg-[#166534] rounded-lg hover:bg-[#14532D] inline-flex items-center gap-1.5 whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          Catat Pengeluaran
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <KpiCard
          title="Total Pengeluaran (Periode)"
          value={dashboard?.kpis.totalExpense ?? 0}
          changePct={dashboard?.kpis.expenseChangePct}
          invertTrendColor
        />
        <KpiCard
          title="Kategori Terbesar"
          value={highestCat?.amount ?? 0}
          subtitle={highestCat ? `${highestCat.category} (${highestCat.percentage}%)` : 'Belum ada data'}
        />
        <KpiCard
          title="Jadwal Pengeluaran Rutin"
          value={recurringExpenses.reduce((s, r) => s + r.amount, 0)}
          subtitle={`${recurringExpenses.length} jadwal aktif`}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Recurring Expenses */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Repeat className="w-4 h-4 text-[#166534]" />
              <h3 className="font-display text-base font-bold text-[#111827]">Pengeluaran Berulang</h3>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={runningRec}
                onClick={handleRunRecurring}
                className="px-3 py-1.5 text-xs font-medium text-[#111827] bg-white border border-slate-200 rounded-lg hover:bg-slate-50 inline-flex items-center gap-1"
              >
                <Play className="w-3.5 h-3.5 text-[#166534]" />
                {runningRec ? 'Memproses...' : 'Proses Jatuh Tempo'}
              </button>
              <button
                type="button"
                onClick={() => setRecOpen((o) => !o)}
                className="px-3 py-1.5 text-xs font-semibold text-[#166534] bg-[#F0FDF4] border border-[#DCFCE7] rounded-lg"
              >
                {recOpen ? 'Tutup' : '+ Jadwal Baru'}
              </button>
            </div>
          </div>

          {recOpen && (
            <form onSubmit={handleAddRecurring} className="p-4 rounded-lg bg-[#F8FAFC] border border-slate-200 grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="text"
                required
                value={recName}
                onChange={(e) => setRecName(e.target.value)}
                placeholder="Nama biaya (mis. Sewa Ruko)"
                className="px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg"
              />
              <input
                type="number"
                required
                min={1}
                value={recAmount}
                onChange={(e) => setRecAmount(e.target.value)}
                placeholder="Nominal (Rp)"
                className="px-3 py-2 text-xs font-mono-num bg-white border border-slate-200 rounded-lg"
              />
              <select
                value={recCat}
                onChange={(e) => setRecCat(e.target.value)}
                className="px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg"
              >
                {expenseCategories.map((c) => (
                  <option key={c.id} value={c.name}>{c.name}</option>
                ))}
              </select>
              <select
                value={recFreq}
                onChange={(e) => setRecFreq(e.target.value as any)}
                className="px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg"
              >
                <option value="daily">Harian</option>
                <option value="weekly">Mingguan</option>
                <option value="monthly">Bulanan</option>
              </select>
              <input
                type="text"
                value={recVendor}
                onChange={(e) => setRecVendor(e.target.value)}
                placeholder="Vendor / Penerima"
                className="px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg"
              />
              <input
                type="date"
                value={recDate}
                onChange={(e) => setRecDate(e.target.value)}
                className="px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg"
              />
              <div className="sm:col-span-2 flex justify-end">
                <button type="submit" className="px-4 py-1.5 text-xs font-semibold text-white bg-[#166534] rounded-lg">
                  Simpan Jadwal
                </button>
              </div>
            </form>
          )}

          {recurringExpenses.length === 0 ? (
            <p className="text-xs text-[#64748B] py-4 text-center">
              Belum ada pengeluaran berulang (sewa, internet, gaji, langganan).
            </p>
          ) : (
            <div className="divide-y divide-slate-100">
              {recurringExpenses.map((r) => (
                <div key={r.id} className="py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-[#111827] truncate">{r.expenseName}</p>
                    <p className="text-xs text-[#64748B]">
                      {r.categoryName} · {r.frequency === 'monthly' ? 'Bulanan' : r.frequency === 'weekly' ? 'Mingguan' : 'Harian'} · Jadwal berikut: {r.nextRunDate}
                    </p>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <span className="text-sm font-semibold font-mono-num text-[#111827]">
                      {formatIDR(r.amount)}
                    </span>
                    <button
                      type="button"
                      onClick={() => removeRecurring(r.id)}
                      className="p-1 text-slate-400 hover:text-[#DC2626]"
                      title="Hapus jadwal"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Custom Expense Categories */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Tag className="w-4 h-4 text-[#166534]" />
            <h3 className="font-display text-base font-bold text-[#111827]">Kategori Pengeluaran</h3>
          </div>
          <form onSubmit={handleAddCategory} className="flex gap-2">
            <input
              type="text"
              value={newCatName}
              onChange={(e) => setNewCatName(e.target.value)}
              placeholder="Tambah kategori kustom..."
              className="flex-1 px-3 py-2 text-xs border border-slate-200 rounded-lg"
            />
            <button
              type="submit"
              disabled={catSaving || !newCatName.trim()}
              className="px-3.5 py-2 text-xs font-semibold text-white bg-[#166534] rounded-lg disabled:opacity-50 whitespace-nowrap"
            >
              Tambah
            </button>
          </form>
          <div className="divide-y divide-slate-100 max-h-64 overflow-y-auto">
            {expenseCategories.map((c) => (
              <div key={c.id} className="py-2 flex items-center justify-between text-xs">
                <span className="flex items-center gap-2 text-[#111827] font-medium">
                  <span className="w-2.5 h-2.5 rounded-sm" style={{ backgroundColor: c.color }} />
                  {c.name}
                </span>
                {!c.isDefault && (
                  <button
                    type="button"
                    onClick={() => setDeletingCatId(c.id)}
                    className="text-slate-400 hover:text-[#DC2626] p-1"
                    title="Hapus kategori"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Expense History */}
      {expenseTransactions.length === 0 ? (
        <EmptyState
          icon={TrendingDown}
          title="Belum ada pengeluaran tercatat"
          description="Catat biaya bahan baku, operasional, packaging, atau marketing agar estimasi laba bersih akurat."
          actionLabel="Catat Pengeluaran Pertama"
          onAction={() => setTxModalOpen(true)}
        />
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200">
            <h3 className="font-display text-sm font-bold text-[#111827]">Riwayat Pengeluaran</h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-semibold text-[#64748B]">
                  <th className="py-3 px-4">Tanggal</th>
                  <th className="py-3 px-4">Nama Pengeluaran</th>
                  <th className="py-3 px-4">Kategori</th>
                  <th className="py-3 px-4">Vendor</th>
                  <th className="py-3 px-4 text-right">Nominal</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {expenseTransactions.slice(0, 20).map((t) => (
                  <tr key={t.id} className="hover:bg-slate-50/60">
                    <td className="py-3 px-4 font-mono-num text-xs text-[#64748B] whitespace-nowrap">
                      {t.transactionDate}
                    </td>
                    <td className="py-3 px-4 font-medium text-[#111827]">{t.description}</td>
                    <td className="py-3 px-4 text-xs text-[#64748B]">{t.categoryName}</td>
                    <td className="py-3 px-4 text-xs text-[#64748B]">{t.counterparty || '-'}</td>
                    <td className="py-3 px-4 text-right font-mono-num font-semibold text-[#DC2626] whitespace-nowrap">
                      -{formatIDR(t.amount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <TransactionModal
        open={txModalOpen}
        defaultType="expense"
        onClose={() => setTxModalOpen(false)}
      />

      <ConfirmDialog
        open={deletingCatId !== null}
        title="Hapus Kategori?"
        description="Kategori pengeluaran kustom ini akan dihapus. Transaksi lama tetap tersimpan."
        onConfirm={async () => {
          if (deletingCatId !== null) {
            await removeCategory(deletingCatId);
            showToast('Kategori berhasil dihapus.');
            setDeletingCatId(null);
          }
        }}
        onCancel={() => setDeletingCatId(null)}
      />
    </div>
  );
}
