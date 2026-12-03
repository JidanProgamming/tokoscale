import { useMemo, useState } from 'react';
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import { Copy, History, Plus, Save, Trash2 } from 'lucide-react';
import { useAppData } from '../context/AppDataContext';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { useToast } from '../components/ui/Toast';
import { calculateHPP, formatIDR } from '../shared/finance';
import type { HppCalculationRecord } from '../shared/types';

interface MaterialLine {
  itemName: string;
  quantity: string;
  unit: string;
  unitPrice: string;
}

export function HppCalculatorPage() {
  const { products, hppCalculations, saveHpp, removeHpp } = useAppData();
  const { showToast } = useToast();

  const [editingId, setEditingId] = useState<number | undefined>(undefined);
  const [calculationName, setCalculationName] = useState('');
  const [productId, setProductId] = useState<string>('');
  const [productionQuantity, setProductionQuantity] = useState('10');
  const [items, setItems] = useState<MaterialLine[]>([
    { itemName: 'Bahan Utama', quantity: '1', unit: 'kg', unitPrice: '50000' },
  ]);
  const [packagingCost, setPackagingCost] = useState('0');
  const [laborCost, setLaborCost] = useState('0');
  const [operationalCost, setOperationalCost] = useState('0');
  const [otherCost, setOtherCost] = useState('0');
  const [syncProductCost, setSyncProductCost] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deletingCalc, setDeletingCalc] = useState<HppCalculationRecord | null>(null);

  const parsedItems = useMemo(
    () =>
      items.map((it) => ({
        itemName: it.itemName,
        quantity: Number(it.quantity) || 0,
        unit: it.unit || 'unit',
        unitPrice: Number(it.unitPrice) || 0,
      })),
    [items]
  );

  const result = useMemo(
    () =>
      calculateHPP({
        productionQuantity: Number(productionQuantity) || 1,
        items: parsedItems,
        packagingCost: Number(packagingCost) || 0,
        laborCost: Number(laborCost) || 0,
        operationalCost: Number(operationalCost) || 0,
        otherCost: Number(otherCost) || 0,
      }),
    [productionQuantity, parsedItems, packagingCost, laborCost, operationalCost, otherCost]
  );

  const chartData = useMemo(
    () =>
      [
        { name: 'Bahan Baku', value: result.materialsCost, color: '#166534' },
        { name: 'Packaging', value: result.packagingCost, color: '#D97706' },
        { name: 'Tenaga Kerja', value: result.laborCost, color: '#2563EB' },
        { name: 'Operasional', value: result.operationalCost, color: '#7C3AED' },
        { name: 'Biaya Lain', value: result.otherCost, color: '#64748B' },
      ].filter((d) => d.value > 0),
    [result]
  );

  const loadCalculation = (calc: HppCalculationRecord, duplicate = false) => {
    setEditingId(duplicate ? undefined : calc.id);
    setCalculationName(duplicate ? `${calc.calculationName} (Salinan)` : calc.calculationName);
    setProductId(calc.productId ? String(calc.productId) : '');
    setProductionQuantity(String(calc.productionQuantity));
    setPackagingCost(String(calc.packagingCost));
    setLaborCost(String(calc.laborCost));
    setOperationalCost(String(calc.operationalCost));
    setOtherCost(String(calc.otherCost));
    setItems(
      calc.items.length
        ? calc.items.map((it) => ({
            itemName: it.itemName,
            quantity: String(it.quantity),
            unit: it.unit,
            unitPrice: String(it.unitPrice),
          }))
        : [{ itemName: '', quantity: '1', unit: 'pcs', unitPrice: '0' }]
    );
  };

  const resetForm = () => {
    setEditingId(undefined);
    setCalculationName('');
    setProductId('');
    setProductionQuantity('10');
    setPackagingCost('0');
    setLaborCost('0');
    setOperationalCost('0');
    setOtherCost('0');
    setItems([{ itemName: '', quantity: '1', unit: 'gram', unitPrice: '0' }]);
  };

  const handleSave = async () => {
    if (!calculationName.trim()) {
      showToast('Tulis nama produk atau kalkulasi HPP terlebih dahulu.', 'error');
      return;
    }
    setSaving(true);
    try {
      await saveHpp({
        id: editingId,
        productId: productId ? Number(productId) : null,
        calculationName: calculationName.trim(),
        productionQuantity: result.productionQuantity,
        packagingCost: result.packagingCost,
        laborCost: result.laborCost,
        operationalCost: result.operationalCost,
        otherCost: result.otherCost,
        items: parsedItems.filter((i) => i.itemName.trim()),
        syncProductCost: Boolean(productId && syncProductCost),
      });
      showToast('HPP berhasil dihitung dan disimpan.');
    } catch (err: any) {
      showToast(err.message || 'Gagal menyimpan kalkulasi HPP.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-bold text-[#111827]">Kalkulator HPP (Harga Pokok Penjualan)</h2>
          <p className="text-xs text-[#64748B] mt-0.5">
            Hitung modal produksi sebenarnya per unit dari bahan baku, kemasan, tenaga kerja, dan operasional
          </p>
        </div>
        {editingId && (
          <button
            type="button"
            onClick={resetForm}
            className="px-3.5 py-2 text-xs font-semibold text-[#111827] bg-white border border-slate-200 rounded-lg"
          >
            + Kalkulasi Baru
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Form */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#64748B] mb-1">
                Nama Produk / Batch Produksi *
              </label>
              <input
                type="text"
                value={calculationName}
                onChange={(e) => setCalculationName(e.target.value)}
                placeholder="Contoh: Brownies Panggang Batch 20 Box"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#64748B] mb-1">
                Jumlah Hasil Jadi *
              </label>
              <input
                type="number"
                min={1}
                value={productionQuantity}
                onChange={(e) => setProductionQuantity(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono-num border border-slate-200 rounded-lg"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-end">
            <div>
              <label className="block text-xs font-medium text-[#64748B] mb-1">
                Tautkan ke Produk (Opsional)
              </label>
              <select
                value={productId}
                onChange={(e) => setProductId(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
              >
                <option value="">Tidak ditautkan</option>
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
            {productId && (
              <label className="flex items-center gap-2 text-xs text-[#111827] pb-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={syncProductCost}
                  onChange={(e) => setSyncProductCost(e.target.checked)}
                  className="rounded border-slate-300 text-[#166534]"
                />
                Perbarui HPP di katalog produk saat disimpan
              </label>
            )}
          </div>

          {/* Materials list */}
          <div className="space-y-3 pt-2 border-t border-slate-100">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-[#111827]">Komponen Bahan Baku</h3>
              <button
                type="button"
                onClick={() =>
                  setItems((prev) => [
                    ...prev,
                    { itemName: '', quantity: '1', unit: 'gram', unitPrice: '0' },
                  ])
                }
                className="px-3 py-1 text-xs font-semibold text-[#166534] bg-[#F0FDF4] border border-[#DCFCE7] rounded-lg inline-flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" />
                Tambah Bahan
              </button>
            </div>

            <div className="space-y-2">
              {items.map((it, idx) => {
                const rowCost = Math.round((Number(it.quantity) || 0) * (Number(it.unitPrice) || 0));
                return (
                  <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                    <input
                      type="text"
                      value={it.itemName}
                      onChange={(e) => {
                        const val = e.target.value;
                        setItems((prev) => prev.map((x, i) => (i === idx ? { ...x, itemName: val } : x)));
                      }}
                      placeholder="Nama bahan"
                      className="col-span-4 px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg"
                    />
                    <input
                      type="number"
                      step="0.01"
                      min={0}
                      value={it.quantity}
                      onChange={(e) => {
                        const val = e.target.value;
                        setItems((prev) => prev.map((x, i) => (i === idx ? { ...x, quantity: val } : x)));
                      }}
                      placeholder="Qty"
                      className="col-span-2 px-2 py-1.5 text-xs font-mono-num border border-slate-200 rounded-lg"
                    />
                    <input
                      type="text"
                      value={it.unit}
                      onChange={(e) => {
                        const val = e.target.value;
                        setItems((prev) => prev.map((x, i) => (i === idx ? { ...x, unit: val } : x)));
                      }}
                      placeholder="Unit"
                      className="col-span-2 px-2 py-1.5 text-xs border border-slate-200 rounded-lg"
                    />
                    <input
                      type="number"
                      min={0}
                      value={it.unitPrice}
                      onChange={(e) => {
                        const val = e.target.value;
                        setItems((prev) => prev.map((x, i) => (i === idx ? { ...x, unitPrice: val } : x)));
                      }}
                      placeholder="Harga/unit"
                      className="col-span-3 px-2 py-1.5 text-xs font-mono-num border border-slate-200 rounded-lg"
                    />
                    <button
                      type="button"
                      disabled={items.length === 1}
                      onClick={() => setItems((prev) => prev.filter((_, i) => i !== idx))}
                      className="col-span-1 p-1.5 text-slate-400 hover:text-[#DC2626] disabled:opacity-30"
                      title="Hapus baris"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                    <div className="col-span-12 text-right text-[11px] font-mono-num text-[#64748B] -mt-1">
                      Subtotal bahan: {formatIDR(rowCost)}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Non-material production costs */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-3 border-t border-slate-100">
            <div>
              <label className="block text-xs font-medium text-[#64748B] mb-1">Packaging (Rp)</label>
              <input
                type="number"
                min={0}
                value={packagingCost}
                onChange={(e) => setPackagingCost(e.target.value)}
                className="w-full px-2.5 py-1.5 text-xs font-mono-num border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#64748B] mb-1">Tenaga Kerja (Rp)</label>
              <input
                type="number"
                min={0}
                value={laborCost}
                onChange={(e) => setLaborCost(e.target.value)}
                className="w-full px-2.5 py-1.5 text-xs font-mono-num border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#64748B] mb-1">Operasional (Rp)</label>
              <input
                type="number"
                min={0}
                value={operationalCost}
                onChange={(e) => setOperationalCost(e.target.value)}
                className="w-full px-2.5 py-1.5 text-xs font-mono-num border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#64748B] mb-1">Biaya Tambahan</label>
              <input
                type="number"
                min={0}
                value={otherCost}
                onChange={(e) => setOtherCost(e.target.value)}
                className="w-full px-2.5 py-1.5 text-xs font-mono-num border border-slate-200 rounded-lg"
              />
            </div>
          </div>

          <div className="pt-2 flex justify-end">
            <button
              type="button"
              disabled={saving}
              onClick={handleSave}
              className="px-5 py-2.5 text-sm font-semibold text-white bg-[#166534] rounded-lg hover:bg-[#14532D] inline-flex items-center gap-2 disabled:opacity-60"
            >
              <Save className="w-4 h-4" />
              {saving ? 'Menyimpan...' : editingId ? 'Perbarui Kalkulasi HPP' : 'Simpan Kalkulasi HPP'}
            </button>
          </div>
        </div>

        {/* Right Breakdown */}
        <div className="lg:col-span-5 space-y-5">
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <p className="text-xs font-medium text-[#64748B]">Hasil Perhitungan HPP per Unit</p>
            <p className="font-display text-3xl font-bold font-mono-num text-[#166534]">
              {formatIDR(result.costPerUnit)}
            </p>
            <p className="text-xs text-[#64748B]">
              Total Biaya Produksi <strong className="font-mono-num text-[#111827]">{formatIDR(result.totalCost)}</strong> dibagi{' '}
              <strong className="font-mono-num text-[#111827]">{result.productionQuantity}</strong> unit
            </p>

            {chartData.length > 0 && (
              <div className="h-44 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={chartData} dataKey="value" nameKey="name" innerRadius={42} outerRadius={68} paddingAngle={2}>
                      {chartData.map((d, i) => (
                        <Cell key={i} fill={d.color} />
                      ))}
                    </Pie>
                    <Tooltip formatter={(v: any) => formatIDR(Number(v))} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            )}

            <div className="space-y-2 text-xs pt-2 border-t border-slate-100">
              {[
                { label: 'Total Bahan Baku', val: result.materialsCost },
                { label: 'Packaging', val: result.packagingCost },
                { label: 'Tenaga Kerja', val: result.laborCost },
                { label: 'Operasional Produksi', val: result.operationalCost },
                { label: 'Biaya Tambahan', val: result.otherCost },
              ].map((row) => (
                <div key={row.label} className="flex justify-between">
                  <span className="text-[#64748B]">{row.label}</span>
                  <span className="font-mono-num font-medium text-[#111827]">{formatIDR(row.val)}</span>
                </div>
              ))}
              <div className="flex justify-between pt-2 border-t border-slate-100 font-semibold text-sm">
                <span className="text-[#111827]">Total Biaya Produksi</span>
                <span className="font-mono-num text-[#111827]">{formatIDR(result.totalCost)}</span>
              </div>
            </div>
          </div>

          {/* Saved HPP Calculations & History */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <div className="flex items-center gap-2">
              <History className="w-4 h-4 text-[#166534]" />
              <h3 className="font-display text-sm font-bold text-[#111827]">Kalkulasi HPP Tersimpan</h3>
            </div>
            {hppCalculations.length === 0 ? (
              <p className="text-xs text-[#64748B]">Belum ada kalkulasi HPP yang disimpan.</p>
            ) : (
              <div className="divide-y divide-slate-100 max-h-72 overflow-y-auto">
                {hppCalculations.map((c) => (
                  <div key={c.id} className="py-2.5 flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => loadCalculation(c, false)}
                      className="text-left min-w-0 flex-1 hover:underline"
                    >
                      <p className="text-xs font-semibold text-[#111827] truncate">{c.calculationName}</p>
                      <p className="text-[11px] font-mono-num text-[#166534]">
                        HPP/unit: {formatIDR(c.costPerUnit)} · Batch {c.productionQuantity} unit
                      </p>
                    </button>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => loadCalculation(c, true)}
                        className="p-1 text-slate-400 hover:text-[#166534]"
                        title="Duplikasi"
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeletingCalc(c)}
                        className="p-1 text-slate-400 hover:text-[#DC2626]"
                        title="Hapus"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      <ConfirmDialog
        open={Boolean(deletingCalc)}
        title="Hapus Kalkulasi HPP?"
        description={`Kalkulasi "${deletingCalc?.calculationName}" akan dihapus. Riwayat penjualan lama tidak akan berubah.`}
        onConfirm={async () => {
          if (!deletingCalc) return;
          await removeHpp(deletingCalc.id);
          showToast('Kalkulasi HPP dihapus.');
          setDeletingCalc(null);
        }}
        onCancel={() => setDeletingCalc(null)}
      />
    </div>
  );
}
