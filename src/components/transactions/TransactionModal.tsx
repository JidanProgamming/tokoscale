import React, { useEffect, useState } from 'react';
import { Sparkles, X } from 'lucide-react';
import { useAppData } from '../../context/AppDataContext';
import { useToast } from '../ui/Toast';
import { apiRequest } from '../../services/api';
import { getTodayJakartaISO } from '../../shared/finance';
import type { TransactionRecord } from '../../shared/types';

interface TransactionModalProps {
  open: boolean;
  editing?: TransactionRecord | null;
  defaultType?: 'income' | 'expense' | 'transfer';
  onClose: () => void;
}

const PAYMENT_METHODS = ['Tunai', 'QRIS', 'Transfer Bank', 'E-Wallet', 'Kartu Debit'];

export function TransactionModal({
  open,
  editing,
  defaultType = 'expense',
  onClose,
}: TransactionModalProps) {
  const { categories, products, addTransaction, editTransaction, isDemoMode } = useAppData();
  const { showToast } = useToast();

  const [type, setType] = useState<'income' | 'expense' | 'transfer'>(defaultType);
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState('');
  const [transactionDate, setTransactionDate] = useState(getTodayJakartaISO());
  const [categoryName, setCategoryName] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('Tunai');
  const [productId, setProductId] = useState<string>('');
  const [counterparty, setCounterparty] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [suggesting, setSuggesting] = useState(false);

  const availableCategories = categories.filter(
    (c) => c.type === (type === 'income' ? 'income' : 'expense')
  );

  useEffect(() => {
    if (!open) return;
    if (editing) {
      setType(editing.type);
      setDescription(editing.description);
      setAmount(String(editing.amount));
      setTransactionDate(editing.transactionDate);
      setCategoryName(editing.categoryName);
      setPaymentMethod(editing.paymentMethod || 'Tunai');
      setProductId(editing.productId ? String(editing.productId) : '');
      setCounterparty(editing.counterparty || '');
      setNotes(editing.notes || '');
    } else {
      setType(defaultType);
      setDescription('');
      setAmount('');
      setTransactionDate(getTodayJakartaISO());
      const firstCat = categories.find(
        (c) => c.type === (defaultType === 'income' ? 'income' : 'expense')
      );
      setCategoryName(firstCat?.name || (defaultType === 'income' ? 'Penjualan Produk' : 'Bahan Baku'));
      setPaymentMethod('Tunai');
      setProductId('');
      setCounterparty('');
      setNotes('');
    }
  }, [open, editing, defaultType, categories]);

  if (!open) return null;

  const handleTypeChange = (nextType: 'income' | 'expense' | 'transfer') => {
    setType(nextType);
    if (nextType === 'transfer') {
      setCategoryName('Transfer Kas');
    } else {
      const firstCat = categories.find((c) => c.type === nextType);
      if (firstCat) setCategoryName(firstCat.name);
    }
  };

  const handleAiSuggest = async () => {
    if (!description.trim() || type === 'transfer' || isDemoMode) return;
    setSuggesting(true);
    try {
      const res = await apiRequest<{ category: string }>('/api/ai/suggest-category', {
        method: 'POST',
        body: JSON.stringify({
          description,
          type,
          categories: availableCategories.map((c) => c.name),
        }),
      });
      if (res.category) {
        setCategoryName(res.category);
        showToast(`Kategori disarankan: ${res.category}`);
      }
    } catch {
      // Ignore silent auto-suggest errors
    } finally {
      setSuggesting(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const numAmount = Number(amount);
    if (!description.trim()) {
      showToast('Nama / deskripsi transaksi wajib diisi.', 'error');
      return;
    }
    if (!Number.isFinite(numAmount) || numAmount <= 0) {
      showToast('Nominal transaksi harus lebih besar dari Rp0.', 'error');
      return;
    }
    if (!transactionDate) {
      showToast('Tanggal transaksi wajib diisi.', 'error');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        type,
        description: description.trim(),
        amount: Math.round(numAmount),
        transactionDate,
        categoryName: type === 'transfer' ? 'Transfer Kas' : categoryName || 'Lainnya',
        paymentMethod,
        productId: productId ? Number(productId) : null,
        counterparty: counterparty.trim(),
        notes: notes.trim(),
      };
      if (editing) {
        await editTransaction(editing.id, payload);
        showToast('Transaksi berhasil diperbarui.');
      } else {
        await addTransaction(payload);
        showToast('Transaksi berhasil disimpan.');
      }
      onClose();
    } catch (err: any) {
      showToast(err.message || 'Transaksi belum berhasil disimpan. Periksa koneksi dan coba kembali.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4" role="dialog" aria-modal="true">
      <div className="bg-white border border-slate-200 rounded-xl max-w-lg w-full max-h-[90vh] overflow-y-auto shadow-xl">
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
          <h2 className="font-display text-base font-bold text-[#111827]">
            {editing ? 'Edit Transaksi' : 'Tambah Transaksi Cepat'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-700 p-1 rounded-lg"
            aria-label="Tutup modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div className="grid grid-cols-3 gap-1.5 p-1 bg-slate-100 rounded-lg">
            {[
              { id: 'income', label: 'Pemasukan' },
              { id: 'expense', label: 'Pengeluaran' },
              { id: 'transfer', label: 'Transfer' },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => handleTypeChange(t.id as 'income' | 'expense' | 'transfer')}
                className={`py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                  type === t.id
                    ? t.id === 'income'
                      ? 'bg-[#166534] text-white'
                      : t.id === 'expense'
                      ? 'bg-[#DC2626] text-white'
                      : 'bg-white text-[#111827] shadow-sm'
                    : 'text-[#64748B] hover:text-[#111827]'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="block text-xs font-medium text-[#64748B]">
                Nama / Deskripsi Transaksi *
              </label>
              {!isDemoMode && type !== 'transfer' && (
                <button
                  type="button"
                  disabled={!description.trim() || suggesting}
                  onClick={handleAiSuggest}
                  className="inline-flex items-center gap-1 text-xs font-medium text-[#166534] hover:underline disabled:opacity-40"
                >
                  <Sparkles className="w-3 h-3" />
                  {suggesting ? 'Menebak...' : 'Saran Kategori AI'}
                </button>
              )}
            </div>
            <input
              type="text"
              required
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={
                type === 'income'
                  ? 'Contoh: Penjualan Kopi Susu 15 cup'
                  : 'Contoh: Beli Biji Kopi Arabika 2 kg'
              }
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#166534]/20 focus:border-[#166534]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#64748B] mb-1">Nominal (Rp) *</label>
              <input
                type="number"
                required
                min={1}
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="150000"
                className="w-full px-3 py-2 text-sm font-mono-num border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#166534]/20 focus:border-[#166534]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#64748B] mb-1">Tanggal *</label>
              <input
                type="date"
                required
                value={transactionDate}
                onChange={(e) => setTransactionDate(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#166534]/20 focus:border-[#166534]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {type !== 'transfer' && (
              <div>
                <label className="block text-xs font-medium text-[#64748B] mb-1">Kategori *</label>
                <select
                  value={categoryName}
                  onChange={(e) => setCategoryName(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#166534]/20 focus:border-[#166534]"
                >
                  {availableCategories.map((c) => (
                    <option key={c.id} value={c.name}>
                      {c.name}
                    </option>
                  ))}
                  {!availableCategories.some((c) => c.name === categoryName) && categoryName && (
                    <option value={categoryName}>{categoryName}</option>
                  )}
                </select>
              </div>
            )}
            <div>
              <label className="block text-xs font-medium text-[#64748B] mb-1">
                Metode Pembayaran
              </label>
              <select
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#166534]/20 focus:border-[#166534]"
              >
                {PAYMENT_METHODS.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#64748B] mb-1">
                {type === 'income' ? 'Pelanggan (Opsional)' : 'Vendor / Toko (Opsional)'}
              </label>
              <input
                type="text"
                value={counterparty}
                onChange={(e) => setCounterparty(e.target.value)}
                placeholder={type === 'income' ? 'Nama pelanggan' : 'Nama supplier/toko'}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#166534]/20 focus:border-[#166534]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#64748B] mb-1">
                Tautkan Produk (Opsional)
              </label>
              <select
                value={productId}
                onChange={(e) => setProductId(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#166534]/20 focus:border-[#166534]"
              >
                <option value="">Tidak ditautkan</option>
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#64748B] mb-1">Catatan (Opsional)</label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Catatan tambahan untuk transaksi ini"
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#166534]/20 focus:border-[#166534]"
            />
          </div>

          <div className="pt-2 flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 text-sm font-semibold text-white bg-[#166534] rounded-lg hover:bg-[#14532D] disabled:opacity-60"
            >
              {saving ? 'Menyimpan...' : editing ? 'Simpan Perubahan' : 'Simpan Transaksi'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
