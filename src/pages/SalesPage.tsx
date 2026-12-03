import React, { useMemo, useState } from 'react';
import { Plus, ShoppingBag, Trash2 } from 'lucide-react';
import { useAppData } from '../context/AppDataContext';
import { KpiCard } from '../components/ui/KpiCard';
import { EmptyState } from '../components/ui/EmptyState';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { useToast } from '../components/ui/Toast';
import { formatIDR, getTodayJakartaISO } from '../shared/finance';
import type { SaleRecord } from '../shared/types';

export function SalesPage() {
  const { sales, products, addSale, changeSaleStatus, removeSale } = useAppData();
  const { showToast } = useToast();

  const [formOpen, setFormOpen] = useState(false);
  const [selectedProductId, setSelectedProductId] = useState<string>('');
  const [customProductName, setCustomProductName] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [unitPrice, setUnitPrice] = useState('0');
  const [unitCost, setUnitCost] = useState('0');
  const [discount, setDiscount] = useState('0');
  const [saleDate, setSaleDate] = useState(getTodayJakartaISO());
  const [customerName, setCustomerName] = useState('');
  const [paymentStatus, setPaymentStatus] = useState<'paid' | 'unpaid' | 'partial'>('paid');
  const [paymentMethod, setPaymentMethod] = useState('Tunai');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [deletingSale, setDeletingSale] = useState<SaleRecord | null>(null);

  const handleProductPick = (prodIdStr: string) => {
    setSelectedProductId(prodIdStr);
    const prod = products.find((p) => String(p.id) === prodIdStr);
    if (prod) {
      setCustomProductName(prod.name);
      setUnitPrice(String(prod.sellingPrice));
      setUnitCost(String(prod.currentCost));
    }
  };

  const qtyNum = Math.max(1, Math.round(Number(quantity) || 1));
  const priceNum = Math.max(0, Math.round(Number(unitPrice) || 0));
  const costNum = Math.max(0, Math.round(Number(unitCost) || 0));
  const discNum = Math.max(0, Math.round(Number(discount) || 0));
  const previewTotal = Math.max(0, qtyNum * priceNum - discNum);
  const previewGrossProfit = previewTotal - qtyNum * costNum;

  const stats = useMemo(() => {
    const active = sales.filter((s) => s.paymentStatus !== 'cancelled');
    const totalSales = active.reduce((s, r) => s + r.total, 0);
    const totalDiscount = active.reduce((s, r) => s + r.discount, 0);
    const grossProfit = active.reduce((s, r) => s + r.profitTotal, 0);
    const totalQty = active.reduce(
      (s, r) => s + (r.items?.reduce((q, it) => q + it.quantity, 0) ?? 0),
      0
    );
    const avgOrder = active.length > 0 ? Math.round(totalSales / active.length) : 0;
    return { totalSales, totalDiscount, grossProfit, totalQty, avgOrder };
  }, [sales]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const productName = customProductName.trim();
    if (!productName) {
      showToast('Pilih produk atau tulis nama item penjualan.', 'error');
      return;
    }
    if (priceNum <= 0) {
      showToast('Harga jual harus lebih besar dari Rp0.', 'error');
      return;
    }
    setSaving(true);
    try {
      await addSale({
        customerName: customerName.trim(),
        saleDate,
        discount: discNum,
        paymentStatus,
        paymentMethod,
        notes: notes.trim(),
        items: [
          {
            productId: selectedProductId ? Number(selectedProductId) : null,
            productName,
            quantity: qtyNum,
            unitPrice: priceNum,
            unitCost: costNum,
            discount: 0,
          },
        ],
      });
      showToast('Penjualan berhasil dicatat.');
      setFormOpen(false);
      setSelectedProductId('');
      setCustomProductName('');
      setQuantity('1');
      setUnitPrice('0');
      setUnitCost('0');
      setDiscount('0');
      setCustomerName('');
      setNotes('');
    } catch (err: any) {
      showToast(err.message || 'Gagal mencatat penjualan.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-bold text-[#111827]">Manajemen Penjualan</h2>
          <p className="text-xs text-[#64748B] mt-0.5">
            Catat pesanan penjualan, hitung HPP terjual, dan pantau laba kotor secara otomatis
          </p>
        </div>
        <button
          type="button"
          onClick={() => setFormOpen((o) => !o)}
          className="px-4 py-2 text-xs font-semibold text-white bg-[#166534] rounded-lg hover:bg-[#14532D] inline-flex items-center gap-1.5 whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          {formOpen ? 'Tutup Form' : 'Catat Penjualan Baru'}
        </button>
      </div>

      {/* Sales KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <KpiCard title="Total Penjualan" value={stats.totalSales} subtitle={`${stats.totalQty} unit terjual`} />
        <KpiCard title="Estimasi Laba Kotor" value={stats.grossProfit} tone="positive" subtitle="Penjualan dikurangi HPP" />
        <KpiCard title="Rata-rata Nilai Order" value={stats.avgOrder} subtitle={`${sales.length} transaksi penjualan`} />
        <KpiCard title="Total Diskon Diberikan" value={stats.totalDiscount} subtitle="Akumulasi potongan harga" />
      </div>

      {/* Quick Sales Recording Form */}
      {formOpen && (
        <form onSubmit={handleSubmit} className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <h3 className="font-display text-base font-bold text-[#111827]">Catat Penjualan Cepat</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#64748B] mb-1">Pilih Produk Tersimpan</label>
              <select
                value={selectedProductId}
                onChange={(e) => handleProductPick(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
              >
                <option value="">-- Input Manual / Pilih Produk --</option>
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} (Jual {formatIDR(p.sellingPrice)} · HPP {formatIDR(p.currentCost)})
                  </option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#64748B] mb-1">Nama Produk / Item *</label>
              <input
                type="text"
                required
                value={customProductName}
                onChange={(e) => setCustomProductName(e.target.value)}
                placeholder="Nama produk yang dijual"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#64748B] mb-1">Quantity *</label>
              <input
                type="number"
                min={1}
                required
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono-num border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#64748B] mb-1">Harga Jual Satuan (Rp) *</label>
              <input
                type="number"
                min={1}
                required
                value={unitPrice}
                onChange={(e) => setUnitPrice(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono-num border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#64748B] mb-1">HPP Satuan (Rp)</label>
              <input
                type="number"
                min={0}
                value={unitCost}
                onChange={(e) => setUnitCost(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono-num border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#64748B] mb-1">Diskon Total (Rp)</label>
              <input
                type="number"
                min={0}
                value={discount}
                onChange={(e) => setDiscount(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono-num border border-slate-200 rounded-lg"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#64748B] mb-1">Tanggal *</label>
              <input
                type="date"
                required
                value={saleDate}
                onChange={(e) => setSaleDate(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#64748B] mb-1">Pelanggan (Opsional)</label>
              <input
                type="text"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="Nama pembeli"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#64748B] mb-1">Status Pembayaran</label>
              <select
                value={paymentStatus}
                onChange={(e) => setPaymentStatus(e.target.value as any)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
              >
                <option value="paid">Lunas (Masuk Kas)</option>
                <option value="unpaid">Belum Dibayar (Masuk Piutang)</option>
                <option value="partial">Dibayar Sebagian</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#64748B] mb-1">Metode Pembayaran</label>
              <select
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
              >
                <option value="Tunai">Tunai</option>
                <option value="QRIS">QRIS</option>
                <option value="Transfer Bank">Transfer Bank</option>
                <option value="E-Wallet">E-Wallet</option>
              </select>
            </div>
          </div>

          <div className="p-4 rounded-lg bg-[#F0FDF4] border border-[#DCFCE7] flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-6 text-sm">
              <div>
                <span className="text-xs text-[#64748B] block">Total Penjualan</span>
                <span className="font-bold font-mono-num text-[#111827]">{formatIDR(previewTotal)}</span>
              </div>
              <div>
                <span className="text-xs text-[#64748B] block">Total HPP Terjual</span>
                <span className="font-semibold font-mono-num text-[#64748B]">{formatIDR(qtyNum * costNum)}</span>
              </div>
              <div>
                <span className="text-xs text-[#64748B] block">Estimasi Laba Kotor</span>
                <span className="font-bold font-mono-num text-[#166534]">{formatIDR(previewGrossProfit)}</span>
              </div>
            </div>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 text-sm font-semibold text-white bg-[#166534] rounded-lg hover:bg-[#14532D] disabled:opacity-60"
            >
              {saving ? 'Menyimpan...' : 'Simpan Penjualan'}
            </button>
          </div>
        </form>
      )}

      {/* Sales Table */}
      {sales.length === 0 ? (
        <EmptyState
          icon={ShoppingBag}
          title="Belum ada penjualan tercatat"
          description="Catat penjualan produk untuk melacak omzet, HPP produk terjual, dan laba kotor secara otomatis."
          actionLabel="Catat Penjualan Pertama"
          onAction={() => setFormOpen(true)}
        />
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-semibold text-[#64748B]">
                  <th className="py-3 px-4">No. Invoice</th>
                  <th className="py-3 px-4">Tanggal</th>
                  <th className="py-3 px-4">Item &amp; Pelanggan</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Total</th>
                  <th className="py-3 px-4 text-right">Laba Kotor</th>
                  <th className="py-3 px-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {sales.map((s) => (
                  <tr key={s.id} className="hover:bg-slate-50/60">
                    <td className="py-3 px-4 font-mono-num text-xs font-semibold text-[#111827] whitespace-nowrap">
                      {s.saleNumber}
                    </td>
                    <td className="py-3 px-4 font-mono-num text-xs text-[#64748B] whitespace-nowrap">
                      {s.saleDate}
                    </td>
                    <td className="py-3 px-4">
                      <p className="font-medium text-[#111827]">
                        {s.items?.map((it) => `${it.productNameSnapshot} (${it.quantity})`).join(', ') || 'Penjualan'}
                      </p>
                      <p className="text-xs text-[#64748B]">
                        {s.customerName || 'Pelanggan Umum'} · {s.paymentMethod}
                      </p>
                    </td>
                    <td className="py-3 px-4">
                      <select
                        value={s.paymentStatus}
                        onChange={async (e) => {
                          try {
                            await changeSaleStatus(s.id, e.target.value as any);
                            showToast('Status pembayaran diperbarui.');
                          } catch (err: any) {
                            showToast(err.message, 'error');
                          }
                        }}
                        className={`text-xs font-semibold border border-slate-200 rounded px-2 py-1 bg-white ${
                          s.paymentStatus === 'paid'
                            ? 'text-[#16A34A]'
                            : s.paymentStatus === 'cancelled'
                            ? 'text-[#64748B]'
                            : 'text-[#D97706]'
                        }`}
                      >
                        <option value="paid">Lunas</option>
                        <option value="unpaid">Belum Dibayar</option>
                        <option value="partial">Sebagian</option>
                        <option value="cancelled">Dibatalkan</option>
                      </select>
                    </td>
                    <td className="py-3 px-4 text-right font-mono-num font-semibold text-[#111827] whitespace-nowrap">
                      {formatIDR(s.total)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono-num font-semibold text-[#16A34A] whitespace-nowrap">
                      {formatIDR(s.profitTotal)}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => setDeletingSale(s)}
                        className="p-1.5 text-slate-400 hover:text-[#DC2626] rounded"
                        title="Hapus penjualan"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deletingSale)}
        title="Hapus Data Penjualan?"
        description={`Penjualan ${deletingSale?.saleNumber} senilai ${formatIDR(deletingSale?.total ?? 0)} akan dihapus.`}
        onConfirm={async () => {
          if (!deletingSale) return;
          await removeSale(deletingSale.id);
          showToast('Penjualan dihapus.');
          setDeletingSale(null);
        }}
        onCancel={() => setDeletingSale(null)}
      />
    </div>
  );
}
