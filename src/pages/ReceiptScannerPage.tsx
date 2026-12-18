import React, { useState } from 'react';
import { AlertTriangle, CheckCircle2, ScanLine, Trash2, Upload } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useAppData } from '../context/AppDataContext';
import { apiRequest } from '../services/api';
import { approveReceiptDraft, saveReceiptDraft } from '../services/dataService';
import { useToast } from '../components/ui/Toast';
import { formatIDR, getTodayJakartaISO } from '../shared/finance';
import type { ParsedReceiptDraft } from '../shared/types';

export function ReceiptScannerPage() {
  const { authUser, exitDemoMode } = useAuth();
  const { isDemoMode, categories, refreshAll } = useAppData();
  const { showToast } = useToast();

  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [fileName, setFileName] = useState<string>('');
  const [mimeType, setMimeType] = useState<string>('image/jpeg');
  const [base64Payload, setBase64Payload] = useState<string>('');
  const [scanning, setScanning] = useState(false);
  const [saving, setSaving] = useState(false);
  const [draft, setDraft] = useState<ParsedReceiptDraft | null>(null);

  // Editable confirmation fields
  const [description, setDescription] = useState('');
  const [storeName, setStoreName] = useState('');
  const [txDate, setTxDate] = useState('');
  const [amount, setAmount] = useState('');
  const [categoryName, setCategoryName] = useState('Bahan Baku');
  const [paymentMethod, setPaymentMethod] = useState('Tunai');
  const [notes, setNotes] = useState('');

  const expenseCategories = categories.filter((c) => c.type === 'expense');

  const handleFileChange = (file: File | undefined) => {
    if (!file) return;
    const valid = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'application/pdf'];
    if (!valid.includes(file.type)) {
      showToast('Format file harus JPG, PNG, WEBP, atau PDF.', 'error');
      return;
    }
    if (file.size > 7 * 1024 * 1024) {
      showToast('Ukuran file maksimal 7MB.', 'error');
      return;
    }

    setFileName(file.name);
    setMimeType(file.type);
    setDraft(null);

    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      setPreviewUrl(file.type.startsWith('image/') ? result : null);
      setBase64Payload(result);
    };
    reader.readAsDataURL(file);
  };

  const handleScan = async () => {
    if (!base64Payload || !authUser) return;
    setScanning(true);
    try {
      const parsed = await apiRequest<ParsedReceiptDraft>('/api/ai/receipt-parser', {
        method: 'POST',
        body: JSON.stringify({
          imageBase64: base64Payload,
          mimeType,
          fileName,
          expenseCategories: expenseCategories.map((c) => c.name),
        }),
      });
      const savedDraft = await saveReceiptDraft(authUser.id, {
        fileName: fileName || 'nota.jpg',
        mimeType,
        ocrText: parsed.rawText || '',
        parsedData: parsed,
        confidence: parsed.confidence,
      });
      setDraft({ ...parsed, receiptId: savedDraft.id });
      setStoreName(parsed.storeName || '');
      setDescription(
        parsed.storeName
          ? `Belanja di ${parsed.storeName}`
          : parsed.items.length
          ? parsed.items.map((i) => i.name).slice(0, 2).join(', ')
          : 'Pembelian Nota'
      );
      setTxDate(parsed.date || getTodayJakartaISO());
      setAmount(parsed.total > 0 ? String(parsed.total) : '');
      setCategoryName(parsed.suggestedCategory || 'Bahan Baku');
      setPaymentMethod(parsed.paymentMethod || 'Tunai');
      setNotes(
        parsed.items.length
          ? parsed.items.map((i) => `${i.name} (${i.quantity}x ${formatIDR(i.unitPrice)})`).join('; ')
          : ''
      );
      showToast('Nota berhasil dipindai. Periksa draft sebelum menyimpan.');
    } catch (err: any) {
      showToast(err.message || 'File tidak dapat diproses.', 'error');
    } finally {
      setScanning(false);
    }
  };

  const handleApproveAndSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft?.receiptId) return;
    const numAmount = Number(amount);
    if (!Number.isFinite(numAmount) || numAmount <= 0) {
      showToast('Nominal total wajib diisi dan lebih besar dari Rp0.', 'error');
      return;
    }
    if (!txDate) {
      showToast('Tanggal transaksi wajib diisi.', 'error');
      return;
    }
    setSaving(true);
    try {
      if (!authUser) return;
      await approveReceiptDraft(authUser.id, draft.receiptId, {
        description: description.trim() || 'Belanja Nota',
        storeName: storeName.trim(),
        transactionDate: txDate,
        amount: numAmount,
        categoryName,
        paymentMethod,
        receiptNumber: draft.receiptNumber || '',
        notes,
      });
      showToast('Transaksi dari nota berhasil disimpan.');
      setDraft(null);
      setPreviewUrl(null);
      setBase64Payload('');
      setFileName('');
      await refreshAll();
    } catch (err: any) {
      showToast(err.message || 'Gagal menyimpan transaksi nota.', 'error');
    } finally {
      setSaving(false);
    }
  };

  if (isDemoMode) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-8 text-center max-w-2xl mx-auto mt-6 space-y-4">
        <div className="w-12 h-12 rounded-xl bg-[#F0FDF4] border border-[#DCFCE7] flex items-center justify-center mx-auto">
          <ScanLine className="w-6 h-6 text-[#166534]" />
        </div>
        <h2 className="font-display text-xl font-bold text-[#111827]">Scan Nota Belanja (OCR AI)</h2>
        <p className="text-sm text-[#64748B]">
          Unggah foto nota atau struk supplier dan biarkan Gemini Vision mengekstrak daftar belanja, tanggal, dan total biaya menjadi draft transaksi. Masuk atau daftar akun terlebih dahulu untuk menggunakan fitur OCR.
        </p>
        <button
          type="button"
          onClick={exitDemoMode}
          className="px-5 py-2.5 text-sm font-semibold text-white bg-[#166534] rounded-lg hover:bg-[#14532D]"
        >
          Masuk / Daftar Akun
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-xl font-bold text-[#111827]">Scan Nota &amp; Struk (OCR AI)</h2>
        <p className="text-xs text-[#64748B] mt-0.5">
          Unggah foto struk belanja atau nota supplier. Data akan menjadi draft untuk Anda konfirmasi sebelum disimpan.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Upload Zone */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          {!base64Payload ? (
            <label
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                handleFileChange(e.dataTransfer.files?.[0]);
              }}
              className="flex flex-col items-center justify-center border-2 border-dashed border-slate-200 rounded-xl p-8 text-center cursor-pointer hover:border-[#166534] transition-colors"
            >
              <Upload className="w-8 h-8 text-[#166534] mb-3" />
              <p className="text-sm font-semibold text-[#111827]">Pilih atau tarik file nota ke sini</p>
              <p className="text-xs text-[#64748B] mt-1">Mendukung JPG, JPEG, PNG, WEBP, PDF (maks. 7MB)</p>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp,application/pdf"
                className="hidden"
                onChange={(e) => handleFileChange(e.target.files?.[0])}
              />
            </label>
          ) : (
            <div className="space-y-3">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-[#111827] truncate">{fileName}</span>
                <button
                  type="button"
                  onClick={() => {
                    setBase64Payload('');
                    setPreviewUrl(null);
                    setDraft(null);
                  }}
                  className="text-[#DC2626] hover:underline inline-flex items-center gap-1"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Hapus File
                </button>
              </div>
              {previewUrl && (
                <img
                  src={previewUrl}
                  alt="Preview Nota"
                  className="w-full max-h-80 object-contain rounded-lg border border-slate-200 bg-slate-50"
                />
              )}
              <button
                type="button"
                disabled={scanning}
                onClick={handleScan}
                className="w-full py-2.5 text-sm font-semibold text-white bg-[#166534] rounded-lg hover:bg-[#14532D] disabled:opacity-60 inline-flex items-center justify-center gap-2"
              >
                <ScanLine className="w-4 h-4" />
                {scanning ? 'Membaca Nota dengan AI...' : 'Ekstrak Data Nota'}
              </button>
            </div>
          )}
        </div>

        {/* Confirmation Draft Form */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6">
          {!draft ? (
            <div className="h-full flex flex-col items-center justify-center text-center py-12">
              <ScanLine className="w-8 h-8 text-slate-300 mb-2" />
              <p className="text-sm font-semibold text-[#111827]">Menunggu Nota Dipindai</p>
              <p className="text-xs text-[#64748B] mt-1 max-w-sm">
                Unggah gambar nota lalu klik Ekstrak Data Nota. Anda dapat memeriksa dan mengoreksi nominal sebelum disimpan.
              </p>
            </div>
          ) : (
            <form onSubmit={handleApproveAndSave} className="space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <h3 className="font-display text-base font-bold text-[#111827]">
                  Konfirmasi Draft Transaksi Nota
                </h3>
                <span
                  className={`text-xs font-semibold ${
                    draft.confidence === 'high'
                      ? 'text-[#16A34A]'
                      : draft.confidence === 'medium'
                      ? 'text-[#D97706]'
                      : 'text-[#DC2626]'
                  }`}
                >
                  Kepercayaan OCR: {draft.confidence === 'high' ? 'Tinggi' : draft.confidence === 'medium' ? 'Sedang' : 'Rendah'}
                </span>
              </div>

              {(draft.confidence === 'low' || !draft.date || draft.total <= 0 || draft.warnings.length > 0) && (
                <div className="p-3.5 rounded-lg bg-amber-50 border border-amber-200 text-xs text-[#111827] space-y-1">
                  <div className="flex items-center gap-1.5 font-semibold text-[#D97706]">
                    <AlertTriangle className="w-4 h-4" />
                    Perlu Verifikasi Manual
                  </div>
                  {!draft.date && <p>• Tanggal pada nota tidak terbaca jelas, harap isi manual.</p>}
                  {draft.total <= 0 && <p>• Total nominal tidak terbaca, harap masukkan total belanja.</p>}
                  {draft.warnings.map((w, i) => (
                    <p key={i}>• {w}</p>
                  ))}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#64748B] mb-1">Deskripsi Transaksi *</label>
                  <input
                    type="text"
                    required
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#64748B] mb-1">Nama Toko / Vendor</label>
                  <input
                    type="text"
                    value={storeName}
                    onChange={(e) => setStoreName(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#64748B] mb-1">Total Belanja (Rp) *</label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono-num border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#64748B] mb-1">Tanggal Transaksi *</label>
                  <input
                    type="date"
                    required
                    value={txDate}
                    onChange={(e) => setTxDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#64748B] mb-1">Kategori Pengeluaran</label>
                  <select
                    value={categoryName}
                    onChange={(e) => setCategoryName(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                  >
                    {expenseCategories.map((c) => (
                      <option key={c.id} value={c.name}>{c.name}</option>
                    ))}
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
                    <option value="Kartu Debit">Kartu Debit</option>
                  </select>
                </div>
              </div>

              {draft.items.length > 0 && (
                <div className="border border-slate-200 rounded-lg overflow-hidden">
                  <div className="bg-slate-50 px-3 py-2 text-xs font-semibold text-[#64748B]">
                    Rincian Barang Terdeteksi ({draft.items.length} item)
                  </div>
                  <div className="divide-y divide-slate-100 max-h-40 overflow-y-auto text-xs">
                    {draft.items.map((it, idx) => (
                      <div key={idx} className="px-3 py-2 flex items-center justify-between gap-2">
                        <span className={it.uncertain ? 'text-[#D97706] font-medium' : 'text-[#111827]'}>
                          {it.name} {it.uncertain ? '(Perlu dicek)' : ''} · {it.quantity}x
                        </span>
                        <span className="font-mono-num text-[#111827]">{formatIDR(it.total)}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-[#64748B] mb-1">Catatan</label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
                />
              </div>

              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setDraft(null)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 text-xs font-semibold text-white bg-[#166534] rounded-lg hover:bg-[#14532D] inline-flex items-center gap-1.5"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  {saving ? 'Menyimpan...' : 'Simpan Transaksi'}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
