import React, { useState } from 'react';
import { Eye, Package, Pencil, Plus, Trash2, X } from 'lucide-react';
import { useAppData } from '../context/AppDataContext';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { EmptyState } from '../components/ui/EmptyState';
import { useToast } from '../components/ui/Toast';
import { formatIDR } from '../shared/finance';
import type { NavTab, ProductRecord } from '../shared/types';

interface ProductsPageProps {
  onNavigate: (tab: NavTab) => void;
}

export function ProductsPage({ onNavigate }: ProductsPageProps) {
  const { products, addProduct, editProduct, removeProduct } = useAppData();
  const { showToast } = useToast();

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<ProductRecord | null>(null);
  const [detailProd, setDetailProd] = useState<ProductRecord | null>(null);
  const [deleting, setDeleting] = useState<ProductRecord | null>(null);

  const [name, setName] = useState('');
  const [sku, setSku] = useState('');
  const [category, setCategory] = useState('Umum');
  const [productType, setProductType] = useState('physical');
  const [sellingPrice, setSellingPrice] = useState('');
  const [currentCost, setCurrentCost] = useState('');
  const [unit, setUnit] = useState('pcs');
  const [stock, setStock] = useState('0');
  const [description, setDescription] = useState('');
  const [saving, setSaving] = useState(false);

  const openModal = (prod?: ProductRecord) => {
    if (prod) {
      setEditing(prod);
      setName(prod.name);
      setSku(prod.sku || '');
      setCategory(prod.category || 'Umum');
      setProductType(prod.productType || 'physical');
      setSellingPrice(String(prod.sellingPrice));
      setCurrentCost(String(prod.currentCost));
      setUnit(prod.unit || 'pcs');
      setStock(String(prod.stock));
      setDescription(prod.description || '');
    } else {
      setEditing(null);
      setName('');
      setSku('');
      setCategory('Umum');
      setProductType('food_beverage');
      setSellingPrice('');
      setCurrentCost('');
      setUnit('pcs');
      setStock('0');
      setDescription('');
    }
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      showToast('Nama produk wajib diisi.', 'error');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        name: name.trim(),
        sku: sku.trim(),
        category: category.trim() || 'Umum',
        productType,
        sellingPrice: Math.max(0, Math.round(Number(sellingPrice) || 0)),
        currentCost: Math.max(0, Math.round(Number(currentCost) || 0)),
        unit: unit.trim() || 'pcs',
        stock: Math.max(0, Math.round(Number(stock) || 0)),
        description: description.trim(),
        isActive: true,
      };
      if (editing) {
        await editProduct(editing.id, payload);
        showToast('Produk berhasil diperbarui.');
      } else {
        await addProduct(payload);
        showToast('Produk berhasil ditambahkan.');
      }
      setModalOpen(false);
    } catch (err: any) {
      showToast(err.message || 'Gagal menyimpan produk.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-bold text-[#111827]">Katalog &amp; Performa Produk</h2>
          <p className="text-xs text-[#64748B] mt-0.5">
            Kelola harga jual, HPP per unit, stok, dan margin keuntungan setiap produk
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onNavigate('hpp')}
            className="px-3.5 py-2 text-xs font-semibold text-[#166534] bg-[#F0FDF4] border border-[#DCFCE7] rounded-lg hover:bg-[#DCFCE7] whitespace-nowrap"
          >
            Hitung HPP
          </button>
          <button
            type="button"
            onClick={() => openModal()}
            className="px-4 py-2 text-xs font-semibold text-white bg-[#166534] rounded-lg hover:bg-[#14532D] inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Tambah Produk
          </button>
        </div>
      </div>

      {products.length === 0 ? (
        <EmptyState
          icon={Package}
          title="Belum ada produk terdaftar"
          description="Tambahkan produk atau jasa bisnis kamu untuk mulai melacak omzet, HPP, dan margin per item."
          actionLabel="Tambah Produk Pertama"
          onAction={() => openModal()}
        />
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-semibold text-[#64748B]">
                  <th className="py-3 px-4">Produk</th>
                  <th className="py-3 px-4">Kategori</th>
                  <th className="py-3 px-4 text-right">Harga Jual</th>
                  <th className="py-3 px-4 text-right">HPP</th>
                  <th className="py-3 px-4 text-right">Margin</th>
                  <th className="py-3 px-4 text-right">Terjual</th>
                  <th className="py-3 px-4 text-right">Stok</th>
                  <th className="py-3 px-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {products.map((p) => {
                  const unitMargin =
                    p.sellingPrice > 0
                      ? Number((((p.sellingPrice - p.currentCost) / p.sellingPrice) * 100).toFixed(1))
                      : 0;
                  return (
                    <tr key={p.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4">
                        <p className="font-semibold text-[#111827]">{p.name}</p>
                        <p className="text-xs text-[#64748B]">
                          {p.sku || 'Tanpa SKU'} · {p.unit}
                        </p>
                      </td>
                      <td className="py-3 px-4 text-xs text-[#64748B]">{p.category}</td>
                      <td className="py-3 px-4 text-right font-mono-num font-medium text-[#111827] whitespace-nowrap">
                        {formatIDR(p.sellingPrice)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono-num text-[#64748B] whitespace-nowrap">
                        {formatIDR(p.currentCost)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono-num font-semibold whitespace-nowrap">
                        <span className={unitMargin >= 30 ? 'text-[#16A34A]' : unitMargin > 0 ? 'text-[#D97706]' : 'text-[#DC2626]'}>
                          {unitMargin}%
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right font-mono-num text-xs text-[#111827] whitespace-nowrap">
                        {p.totalQuantitySold ?? 0} {p.unit}
                      </td>
                      <td className="py-3 px-4 text-right font-mono-num text-xs text-[#64748B]">
                        {p.stock}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setDetailProd(p)}
                            className="p-1.5 text-slate-400 hover:text-[#166534]"
                            title="Detail"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => openModal(p)}
                            className="p-1.5 text-slate-400 hover:text-[#111827]"
                            title="Edit"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleting(p)}
                            className="p-1.5 text-slate-400 hover:text-[#DC2626]"
                            title="Hapus"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Product Detail Drawer/Modal */}
      {detailProd && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-lg w-full p-6 space-y-4 shadow-xl">
            <div className="flex items-start justify-between">
              <div>
                <h3 className="font-display text-lg font-bold text-[#111827]">{detailProd.name}</h3>
                <p className="text-xs text-[#64748B]">
                  {detailProd.category} · SKU {detailProd.sku || '-'} · Satuan {detailProd.unit}
                </p>
              </div>
              <button type="button" onClick={() => setDetailProd(null)} className="p-1 text-slate-400 hover:text-slate-700">
                <X className="w-5 h-5" />
              </button>
            </div>
            {detailProd.description && (
              <p className="text-sm text-[#64748B]">{detailProd.description}</p>
            )}
            <div className="grid grid-cols-2 gap-3 p-4 rounded-lg bg-[#F8FAFC] border border-slate-200 text-sm">
              <div>
                <span className="text-xs text-[#64748B] block">Harga Jual</span>
                <span className="font-bold font-mono-num text-[#111827]">{formatIDR(detailProd.sellingPrice)}</span>
              </div>
              <div>
                <span className="text-xs text-[#64748B] block">HPP Saat Ini</span>
                <span className="font-bold font-mono-num text-[#64748B]">{formatIDR(detailProd.currentCost)}</span>
              </div>
              <div>
                <span className="text-xs text-[#64748B] block">Total Omzet (Periode)</span>
                <span className="font-bold font-mono-num text-[#166534]">{formatIDR(detailProd.totalRevenue ?? 0)}</span>
              </div>
              <div>
                <span className="text-xs text-[#64748B] block">Laba Kotor (Periode)</span>
                <span className="font-bold font-mono-num text-[#16A34A]">{formatIDR(detailProd.grossProfit ?? 0)}</span>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  setDetailProd(null);
                  onNavigate('pricing');
                }}
                className="px-4 py-2 text-xs font-semibold text-[#166534] bg-[#F0FDF4] border border-[#DCFCE7] rounded-lg"
              >
                Simulasi Harga Jual
              </button>
              <button
                type="button"
                onClick={() => setDetailProd(null)}
                className="px-4 py-2 text-xs font-semibold text-white bg-[#166534] rounded-lg"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add/Edit Product Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-lg w-full max-h-[90vh] overflow-y-auto shadow-xl">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-[#111827]">
                {editing ? 'Edit Produk' : 'Tambah Produk Baru'}
              </h3>
              <button type="button" onClick={() => setModalOpen(false)} className="p-1 text-slate-400">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSave} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-medium text-[#64748B] mb-1">Nama Produk *</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Contoh: Es Kopi Susu Gula Aren"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#64748B] mb-1">Jenis Produk</label>
                  <select
                    value={productType}
                    onChange={(e) => setProductType(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="food_beverage">Makanan / Minuman</option>
                    <option value="physical">Produk Fisik</option>
                    <option value="service">Jasa</option>
                    <option value="digital">Produk Digital</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#64748B] mb-1">Kategori</label>
                  <input
                    type="text"
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#64748B] mb-1">Harga Jual (Rp) *</label>
                  <input
                    type="number"
                    min={0}
                    required
                    value={sellingPrice}
                    onChange={(e) => setSellingPrice(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono-num border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#64748B] mb-1">HPP per Unit (Rp)</label>
                  <input
                    type="number"
                    min={0}
                    value={currentCost}
                    onChange={(e) => setCurrentCost(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono-num border border-slate-200 rounded-lg"
                  />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#64748B] mb-1">SKU</label>
                  <input
                    type="text"
                    value={sku}
                    onChange={(e) => setSku(e.target.value)}
                    placeholder="KPN-01"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#64748B] mb-1">Satuan</label>
                  <input
                    type="text"
                    value={unit}
                    onChange={(e) => setUnit(e.target.value)}
                    placeholder="pcs / cup"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#64748B] mb-1">Stok</label>
                  <input
                    type="number"
                    min={0}
                    value={stock}
                    onChange={(e) => setStock(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono-num border border-slate-200 rounded-lg"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#64748B] mb-1">Deskripsi</label>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 text-xs font-semibold text-white bg-[#166534] rounded-lg"
                >
                  {saving ? 'Menyimpan...' : 'Simpan Produk'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleting)}
        title="Hapus Produk?"
        description={`Produk "${deleting?.name}" akan dihapus dari katalog. Riwayat penjualan lama tetap tersimpan.`}
        onConfirm={async () => {
          if (!deleting) return;
          await removeProduct(deleting.id);
          showToast('Produk berhasil dihapus.');
          setDeleting(null);
        }}
        onCancel={() => setDeleting(null)}
      />
    </div>
  );
}
