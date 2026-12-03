import { useMemo, useState } from 'react';
import { ArrowLeftRight, Copy, Download, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { useAppData } from '../context/AppDataContext';
import { TransactionModal } from '../components/transactions/TransactionModal';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { EmptyState } from '../components/ui/EmptyState';
import { useToast } from '../components/ui/Toast';
import { formatIDR } from '../shared/finance';
import { exportTransactionsCSV } from '../services/reportExport';
import type { TransactionRecord } from '../shared/types';

interface TransactionsPageProps {
  initialCategoryFilter?: string;
}

export function TransactionsPage({ initialCategoryFilter = 'all' }: TransactionsPageProps) {
  const { transactions, categories, addTransaction, removeTransaction } = useAppData();
  const { showToast } = useToast();

  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | 'income' | 'expense' | 'transfer'>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>(initialCategoryFilter);
  const [paymentFilter, setPaymentFilter] = useState<string>('all');
  const [sortBy, setSortBy] = useState<'date_desc' | 'date_asc' | 'amount_desc' | 'amount_asc'>('date_desc');
  const [page, setPage] = useState(1);
  const pageSize = 12;

  const [modalOpen, setModalOpen] = useState(false);
  const [editingTx, setEditingTx] = useState<TransactionRecord | null>(null);
  const [deletingTx, setDeletingTx] = useState<TransactionRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = transactions.filter((t) => {
      if (typeFilter !== 'all' && t.type !== typeFilter) return false;
      if (categoryFilter !== 'all' && t.categoryName !== categoryFilter) return false;
      if (paymentFilter !== 'all' && t.paymentMethod !== paymentFilter) return false;
      if (q) {
        const hay = `${t.description} ${t.categoryName} ${t.counterparty} ${t.notes}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    list.sort((a, b) => {
      if (sortBy === 'date_desc') return b.transactionDate.localeCompare(a.transactionDate) || b.id - a.id;
      if (sortBy === 'date_asc') return a.transactionDate.localeCompare(b.transactionDate) || a.id - b.id;
      if (sortBy === 'amount_desc') return b.amount - a.amount;
      return a.amount - b.amount;
    });

    return list;
  }, [transactions, search, typeFilter, categoryFilter, paymentFilter, sortBy]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const paginated = filtered.slice((page - 1) * pageSize, page * pageSize);

  const uniqueCategories = useMemo(() => {
    const set = new Set<string>(categories.map((c) => c.name));
    transactions.forEach((t) => set.add(t.categoryName));
    return Array.from(set).sort();
  }, [categories, transactions]);

  const handleDuplicate = async (tx: TransactionRecord) => {
    try {
      await addTransaction({
        type: tx.type,
        categoryName: tx.categoryName,
        description: `${tx.description} (Salinan)`,
        amount: tx.amount,
        transactionDate: tx.transactionDate,
        paymentMethod: tx.paymentMethod,
        productId: tx.productId,
        counterparty: tx.counterparty,
        notes: tx.notes,
      });
      showToast('Transaksi berhasil diduplikasi.');
    } catch (err: any) {
      showToast(err.message || 'Gagal menduplikasi transaksi.', 'error');
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingTx) return;
    setDeleting(true);
    try {
      await removeTransaction(deletingTx.id);
      showToast('Transaksi berhasil dihapus.');
      setDeletingTx(null);
    } catch (err: any) {
      showToast(err.message || 'Gagal menghapus transaksi.', 'error');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-bold text-[#111827]">Daftar Transaksi</h2>
          <p className="text-xs text-[#64748B] mt-0.5">
            Kelola pemasukan, pengeluaran, dan transfer kas bisnis
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={filtered.length === 0}
            onClick={() => exportTransactionsCSV(filtered)}
            className="px-3.5 py-2 text-xs font-semibold text-[#111827] bg-white border border-slate-200 rounded-lg hover:bg-slate-50 disabled:opacity-50 inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Ekspor CSV
          </button>
          <button
            type="button"
            onClick={() => {
              setEditingTx(null);
              setModalOpen(true);
            }}
            className="px-4 py-2 text-xs font-semibold text-white bg-[#166534] rounded-lg hover:bg-[#14532D] inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Tambah Transaksi
          </button>
        </div>
      </div>

      {/* Filters Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="relative lg:col-span-2">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Cari deskripsi, kategori, atau vendor..."
            className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#166534]/20 focus:border-[#166534]"
          />
        </div>

        <select
          value={typeFilter}
          onChange={(e) => {
            setTypeFilter(e.target.value as any);
            setPage(1);
          }}
          className="px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
        >
          <option value="all">Semua Jenis</option>
          <option value="income">Pemasukan</option>
          <option value="expense">Pengeluaran</option>
          <option value="transfer">Transfer</option>
        </select>

        <select
          value={categoryFilter}
          onChange={(e) => {
            setCategoryFilter(e.target.value);
            setPage(1);
          }}
          className="px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
        >
          <option value="all">Semua Kategori</option>
          {uniqueCategories.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>

        <div className="flex gap-2">
          <select
            value={paymentFilter}
            onChange={(e) => {
              setPaymentFilter(e.target.value);
              setPage(1);
            }}
            className="w-1/2 px-2.5 py-2 text-xs sm:text-sm border border-slate-200 rounded-lg bg-white"
          >
            <option value="all">Metode</option>
            <option value="Tunai">Tunai</option>
            <option value="QRIS">QRIS</option>
            <option value="Transfer Bank">Transfer Bank</option>
            <option value="E-Wallet">E-Wallet</option>
            <option value="Kartu Debit">Kartu Debit</option>
          </select>
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as any)}
            className="w-1/2 px-2.5 py-2 text-xs sm:text-sm border border-slate-200 rounded-lg bg-white"
          >
            <option value="date_desc">Terbaru</option>
            <option value="date_asc">Terlama</option>
            <option value="amount_desc">Terbesar</option>
            <option value="amount_asc">Terkecil</option>
          </select>
        </div>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={ArrowLeftRight}
          title="Belum ada transaksi yang sesuai"
          description="Catat pemasukan atau pengeluaran baru, atau ubah filter pencarian Anda."
          actionLabel="Tambah Transaksi"
          onAction={() => {
            setEditingTx(null);
            setModalOpen(true);
          }}
        />
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-semibold text-[#64748B]">
                  <th className="py-3 px-4">Tanggal</th>
                  <th className="py-3 px-4">Deskripsi</th>
                  <th className="py-3 px-4">Kategori</th>
                  <th className="py-3 px-4">Metode</th>
                  <th className="py-3 px-4">Jenis</th>
                  <th className="py-3 px-4 text-right">Nominal</th>
                  <th className="py-3 px-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {paginated.map((tx) => (
                  <tr key={tx.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-3 px-4 text-xs font-mono-num text-[#64748B] whitespace-nowrap">
                      {tx.transactionDate}
                    </td>
                    <td className="py-3 px-4">
                      <p className="font-medium text-[#111827]">{tx.description}</p>
                      {tx.counterparty && (
                        <p className="text-xs text-[#64748B]">{tx.counterparty}</p>
                      )}
                    </td>
                    <td className="py-3 px-4 text-xs text-[#64748B]">{tx.categoryName}</td>
                    <td className="py-3 px-4 text-xs text-[#64748B] whitespace-nowrap">
                      {tx.paymentMethod}
                    </td>
                    <td className="py-3 px-4 text-xs font-medium whitespace-nowrap">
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
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingTx(tx);
                            setModalOpen(true);
                          }}
                          className="p-1.5 text-slate-400 hover:text-[#111827] rounded"
                          title="Edit"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDuplicate(tx)}
                          className="p-1.5 text-slate-400 hover:text-[#166534] rounded"
                          title="Duplikasi"
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeletingTx(tx)}
                          className="p-1.5 text-slate-400 hover:text-[#DC2626] rounded"
                          title="Hapus"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {totalPages > 1 && (
            <div className="px-4 py-3 border-t border-slate-100 flex items-center justify-between text-xs text-[#64748B]">
              <span>
                Menampilkan {(page - 1) * pageSize + 1}–{Math.min(page * pageSize, filtered.length)} dari {filtered.length} transaksi
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={page === 1}
                  onClick={() => setPage((p) => p - 1)}
                  className="px-2.5 py-1 border border-slate-200 rounded bg-white disabled:opacity-40"
                >
                  Sebelumnya
                </button>
                <button
                  type="button"
                  disabled={page === totalPages}
                  onClick={() => setPage((p) => p + 1)}
                  className="px-2.5 py-1 border border-slate-200 rounded bg-white disabled:opacity-40"
                >
                  Berikutnya
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      <TransactionModal
        open={modalOpen}
        editing={editingTx}
        onClose={() => {
          setModalOpen(false);
          setEditingTx(null);
        }}
      />

      <ConfirmDialog
        open={Boolean(deletingTx)}
        title="Hapus Transaksi?"
        description={`Transaksi "${deletingTx?.description}" senilai ${formatIDR(deletingTx?.amount ?? 0)} akan dihapus permanen.`}
        loading={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeletingTx(null)}
      />
    </div>
  );
}
