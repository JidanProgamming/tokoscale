import React, { useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, HandCoins, Plus, Trash2, X } from 'lucide-react';
import { useAppData } from '../context/AppDataContext';
import { KpiCard } from '../components/ui/KpiCard';
import { EmptyState } from '../components/ui/EmptyState';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { useToast } from '../components/ui/Toast';
import { addDaysISO, formatIDR, getTodayJakartaISO } from '../shared/finance';
import type { DebtRecord } from '../shared/types';

export function DebtsPage() {
  const { receivables, payables, addDebt, payDebt, removeDebt } = useAppData();
  const { showToast } = useToast();

  const [tab, setTab] = useState<'receivable' | 'payable'>('receivable');
  const [formOpen, setFormOpen] = useState(false);
  const [partyName, setPartyName] = useState('');
  const [contact, setContact] = useState('');
  const [amount, setAmount] = useState('');
  const [txDate, setTxDate] = useState(getTodayJakartaISO());
  const [dueDate, setDueDate] = useState(addDaysISO(getTodayJakartaISO(), 7));
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const [payingRecord, setPayingRecord] = useState<DebtRecord | null>(null);
  const [payAmount, setPayAmount] = useState('');
  const [payDate, setPayDate] = useState(getTodayJakartaISO());
  const [payMethod, setPayMethod] = useState('Transfer Bank');
  const [payNotes, setPayNotes] = useState('');

  const [deletingRecord, setDeletingRecord] = useState<DebtRecord | null>(null);

  const today = getTodayJakartaISO();
  const soon = addDaysISO(today, 3);

  const totalReceivables = useMemo(
    () => receivables.reduce((s, r) => s + r.outstandingAmount, 0),
    [receivables]
  );
  const totalPayables = useMemo(
    () => payables.reduce((s, p) => s + p.outstandingAmount, 0),
    [payables]
  );
  const dueAlerts = useMemo(() => {
    const recAlerts = receivables.filter((r) => r.outstandingAmount > 0 && r.dueDate <= soon);
    const payAlerts = payables.filter((p) => p.outstandingAmount > 0 && p.dueDate <= soon);
    return { recAlerts, payAlerts };
  }, [receivables, payables, soon]);

  const activeList = tab === 'receivable' ? receivables : payables;

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    const numAmt = Number(amount);
    if (!partyName.trim() || !Number.isFinite(numAmt) || numAmt <= 0 || !dueDate) {
      showToast('Nama pihak, nominal (> 0), dan tanggal jatuh tempo wajib diisi.', 'error');
      return;
    }
    setSaving(true);
    try {
      await addDebt(tab, {
        partyName: partyName.trim(),
        contact: contact.trim(),
        amount: numAmt,
        transactionDate: txDate,
        dueDate,
        notes: notes.trim(),
      });
      showToast(tab === 'receivable' ? 'Piutang berhasil dicatat.' : 'Hutang berhasil dicatat.');
      setFormOpen(false);
      setPartyName('');
      setContact('');
      setAmount('');
      setNotes('');
    } catch (err: any) {
      showToast(err.message || 'Gagal menyimpan data.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payingRecord) return;
    const numPay = Number(payAmount);
    if (!Number.isFinite(numPay) || numPay <= 0) {
      showToast('Nominal pembayaran harus lebih besar dari Rp0.', 'error');
      return;
    }
    setSaving(true);
    try {
      await payDebt(tab, payingRecord.id, {
        amount: numPay,
        paymentDate: payDate,
        paymentMethod: payMethod,
        notes: payNotes.trim(),
      });
      showToast('Pembayaran berhasil dicatat & saldo diperbarui.');
      setPayingRecord(null);
      setPayAmount('');
      setPayNotes('');
    } catch (err: any) {
      showToast(err.message || 'Gagal mencatat pembayaran.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const statusLabel = (status: DebtRecord['status']) => {
    if (status === 'paid') return { text: 'Lunas', cls: 'text-[#16A34A]' };
    if (status === 'partial') return { text: 'Dibayar Sebagian', cls: 'text-[#2563EB]' };
    if (status === 'overdue') return { text: 'Terlambat', cls: 'text-[#DC2626]' };
    return { text: 'Belum Dibayar', cls: 'text-[#D97706]' };
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-bold text-[#111827]">Hutang &amp; Piutang</h2>
          <p className="text-xs text-[#64748B] mt-0.5">
            Kelola tagihan pelanggan (piutang) dan kewajiban ke supplier (hutang) beserta riwayat cicilan
          </p>
        </div>
        <button
          type="button"
          onClick={() => setFormOpen((o) => !o)}
          className="px-4 py-2 text-xs font-semibold text-white bg-[#166534] rounded-lg hover:bg-[#14532D] inline-flex items-center gap-1.5 whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          {tab === 'receivable' ? 'Tambah Piutang' : 'Tambah Hutang'}
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <KpiCard
          title="Total Piutang Pelanggan"
          value={totalReceivables}
          subtitle={`${receivables.filter((r) => r.outstandingAmount > 0).length} tagihan aktif`}
        />
        <KpiCard
          title="Total Hutang Usaha"
          value={totalPayables}
          tone={totalPayables > 0 ? 'warning' : 'default'}
          subtitle={`${payables.filter((p) => p.outstandingAmount > 0).length} kewajiban aktif`}
        />
        <KpiCard
          title="Jatuh Tempo / Terlambat"
          value={
            dueAlerts.recAlerts.reduce((s, r) => s + r.outstandingAmount, 0) +
            dueAlerts.payAlerts.reduce((s, p) => s + p.outstandingAmount, 0)
          }
          tone={dueAlerts.recAlerts.length + dueAlerts.payAlerts.length > 0 ? 'negative' : 'default'}
          subtitle={`${dueAlerts.recAlerts.length} piutang · ${dueAlerts.payAlerts.length} hutang`}
        />
      </div>

      {(dueAlerts.recAlerts.length > 0 || dueAlerts.payAlerts.length > 0) && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 flex items-start gap-3 text-xs sm:text-sm">
          <AlertTriangle className="w-5 h-5 text-[#D97706] shrink-0 mt-0.5" />
          <div className="space-y-1">
            {dueAlerts.recAlerts.map((r) => (
              <p key={`r-${r.id}`}>
                <strong>{r.dueDate < today ? 'Piutang Terlambat' : 'Piutang Jatuh Tempo'}:</strong> {r.partyName} — Sisa {formatIDR(r.outstandingAmount)} (Jatuh tempo {r.dueDate})
              </p>
            ))}
            {dueAlerts.payAlerts.map((p) => (
              <p key={`p-${p.id}`}>
                <strong>{p.dueDate < today ? 'Hutang Terlambat' : 'Hutang Jatuh Tempo'}:</strong> {p.partyName} — Sisa {formatIDR(p.outstandingAmount)} (Jatuh tempo {p.dueDate})
              </p>
            ))}
          </div>
        </div>
      )}

      {/* Segmented Switch */}
      <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg w-fit">
        <button
          type="button"
          onClick={() => setTab('receivable')}
          className={`px-4 py-1.5 text-xs font-semibold rounded-md transition-colors ${
            tab === 'receivable' ? 'bg-white text-[#111827] shadow-sm' : 'text-[#64748B]'
          }`}
        >
          Piutang Pelanggan ({receivables.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('payable')}
          className={`px-4 py-1.5 text-xs font-semibold rounded-md transition-colors ${
            tab === 'payable' ? 'bg-white text-[#111827] shadow-sm' : 'text-[#64748B]'
          }`}
        >
          Hutang Usaha ({payables.length})
        </button>
      </div>

      {formOpen && (
        <form onSubmit={handleAdd} className="bg-white border border-slate-200 rounded-xl p-5 grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-medium text-[#64748B] mb-1">
              {tab === 'receivable' ? 'Nama Pelanggan *' : 'Nama Vendor / Supplier *'}
            </label>
            <input
              type="text"
              required
              value={partyName}
              onChange={(e) => setPartyName(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#64748B] mb-1">Nominal (Rp) *</label>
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
            <label className="block text-xs font-medium text-[#64748B] mb-1">Jatuh Tempo *</label>
            <input
              type="date"
              required
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>
          {tab === 'receivable' && (
            <div>
              <label className="block text-xs font-medium text-[#64748B] mb-1">Kontak (Opsional)</label>
              <input
                type="text"
                value={contact}
                onChange={(e) => setContact(e.target.value)}
                placeholder="No. WhatsApp"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
          )}
          <div>
            <label className="block text-xs font-medium text-[#64748B] mb-1">Tanggal Transaksi</label>
            <input
              type="date"
              value={txDate}
              onChange={(e) => setTxDate(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#64748B] mb-1">Catatan</label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>
          <div className="sm:col-span-3 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 text-xs font-semibold text-white bg-[#166534] rounded-lg"
            >
              {saving ? 'Menyimpan...' : 'Simpan'}
            </button>
          </div>
        </form>
      )}

      {activeList.length === 0 ? (
        <EmptyState
          icon={HandCoins}
          title={tab === 'receivable' ? 'Belum ada piutang pelanggan' : 'Belum ada hutang usaha'}
          description={
            tab === 'receivable'
              ? 'Catat tagihan pelanggan yang belum lunas agar arus kas dan jatuh tempo terpantau.'
              : 'Catat tagihan pembelian ke supplier agar tidak terlambat membayar.'
          }
          actionLabel={tab === 'receivable' ? 'Tambah Piutang' : 'Tambah Hutang'}
          onAction={() => setFormOpen(true)}
        />
      ) : (
        <div className="space-y-3">
          {activeList.map((item) => {
            const st = statusLabel(item.status);
            return (
              <div key={item.id} className="bg-white border border-slate-200 rounded-xl p-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[#64748B]">
                      <span className={`font-semibold ${st.cls}`}>{st.text}</span>
                      <span>·</span>
                      <span>Jatuh tempo {item.dueDate}</span>
                      {item.contact && (
                        <>
                          <span>·</span>
                          <span>{item.contact}</span>
                        </>
                      )}
                    </div>
                    <h3 className="text-base font-bold text-[#111827] mt-1">{item.partyName}</h3>
                    {item.notes && <p className="text-xs text-[#64748B] mt-0.5">{item.notes}</p>}
                  </div>

                  <div className="flex flex-wrap items-center gap-4">
                    <div className="text-left sm:text-right">
                      <p className="text-xs text-[#64748B]">
                        Total {formatIDR(item.amount)} · Terbayar {formatIDR(item.paidAmount)}
                      </p>
                      <p className="text-lg font-bold font-mono-num text-[#111827]">
                        Sisa {formatIDR(item.outstandingAmount)}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      {item.outstandingAmount > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            setPayingRecord(item);
                            setPayAmount(String(item.outstandingAmount));
                          }}
                          className="px-3.5 py-2 text-xs font-semibold text-white bg-[#166534] rounded-lg hover:bg-[#14532D] inline-flex items-center gap-1.5 whitespace-nowrap"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Catat Bayar
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setDeletingRecord(item)}
                        className="p-2 text-slate-400 hover:text-[#DC2626] rounded-lg"
                        title="Hapus"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>

                {item.payments && item.payments.length > 0 && (
                  <div className="mt-4 pt-3 border-t border-slate-100">
                    <p className="text-xs font-semibold text-[#64748B] mb-1.5">Riwayat Pembayaran</p>
                    <div className="space-y-1">
                      {item.payments.map((p) => (
                        <div key={p.id} className="flex items-center justify-between text-xs text-[#64748B]">
                          <span>
                            {p.paymentDate} · {p.paymentMethod} {p.notes ? `· ${p.notes}` : ''}
                          </span>
                          <span className="font-mono-num font-semibold text-[#16A34A]">
                            {formatIDR(p.amount)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Payment Modal */}
      {payingRecord && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 space-y-4 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-[#111827]">
                Catat Pembayaran — {payingRecord.partyName}
              </h3>
              <button type="button" onClick={() => setPayingRecord(null)} className="text-slate-400">
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-xs text-[#64748B]">
              Sisa tagihan saat ini: <strong className="font-mono-num text-[#111827]">{formatIDR(payingRecord.outstandingAmount)}</strong>
            </p>
            <form onSubmit={handleRecordPayment} className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-[#64748B] mb-1">Nominal Bayar (Rp) *</label>
                <input
                  type="number"
                  min={1}
                  max={payingRecord.outstandingAmount}
                  required
                  value={payAmount}
                  onChange={(e) => setPayAmount(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono-num border border-slate-200 rounded-lg"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#64748B] mb-1">Tanggal Bayar</label>
                  <input
                    type="date"
                    value={payDate}
                    onChange={(e) => setPayDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#64748B] mb-1">Metode</label>
                  <select
                    value={payMethod}
                    onChange={(e) => setPayMethod(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="Transfer Bank">Transfer Bank</option>
                    <option value="Tunai">Tunai</option>
                    <option value="QRIS">QRIS</option>
                    <option value="E-Wallet">E-Wallet</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#64748B] mb-1">Catatan</label>
                <input
                  type="text"
                  value={payNotes}
                  onChange={(e) => setPayNotes(e.target.value)}
                  placeholder="Cicilan 1 / Pelunasan"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setPayingRecord(null)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 text-xs font-semibold text-white bg-[#166534] rounded-lg"
                >
                  {saving ? 'Menyimpan...' : 'Simpan Pembayaran'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deletingRecord)}
        title="Hapus Catatan?"
        description={`Catatan untuk "${deletingRecord?.partyName}" akan dihapus.`}
        onConfirm={async () => {
          if (!deletingRecord) return;
          await removeDebt(tab, deletingRecord.id);
          showToast('Catatan berhasil dihapus.');
          setDeletingRecord(null);
        }}
        onCancel={() => setDeletingRecord(null)}
      />
    </div>
  );
}
