import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { formatDateID, formatIDR } from '../shared/finance';
import type { DashboardSummary, ProductRecord, TransactionRecord } from '../shared/types';

export interface ReportExportPayload {
  businessName: string;
  startDate: string;
  endDate: string;
  summary: DashboardSummary;
  cashflow: {
    openingBalance: number;
    cashIn: number;
    cashOut: number;
    netCashflow: number;
    closingBalance: number;
  };
  transactions: TransactionRecord[];
  products: ProductRecord[];
}

export function exportTransactionsCSV(transactions: TransactionRecord[], fileName = 'transaksi-tokoscale.csv') {
  const headers = ['Tanggal', 'Jenis', 'Kategori', 'Deskripsi', 'Nominal (IDR)', 'Metode Pembayaran', 'Pihak Terkait', 'Catatan'];
  const rows = transactions.map((t) => [
    t.transactionDate,
    t.type === 'income' ? 'Pemasukan' : t.type === 'expense' ? 'Pengeluaran' : 'Transfer',
    t.categoryName,
    t.description,
    t.amount,
    t.paymentMethod,
    t.counterparty || '',
    t.notes || '',
  ]);

  const csvContent =
    '\uFEFF' +
    [headers, ...rows]
      .map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(','))
      .join('\n');

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.click();
  URL.revokeObjectURL(url);
}

export function exportFinancialReportExcel(payload: ReportExportPayload) {
  const wb = XLSX.utils.book_new();

  const summaryRows = [
    ['Laporan Keuangan Bisnis', payload.businessName],
    ['Periode', `${formatDateID(payload.startDate)} - ${formatDateID(payload.endDate)}`],
    ['Diekspor Pada', formatDateID(new Date())],
    [],
    ['Metrik', 'Nilai (IDR)'],
    ['Total Omzet', payload.summary.kpis.totalRevenue],
    ['HPP Produk Terjual', payload.summary.kpis.totalCOGS],
    ['Laba Kotor', payload.summary.kpis.grossProfit],
    ['Total Pengeluaran', payload.summary.kpis.totalExpense],
    ['Estimasi Laba Bersih', payload.summary.kpis.estimatedProfit],
    ['Saldo Awal Periode', payload.cashflow.openingBalance],
    ['Kas Masuk', payload.cashflow.cashIn],
    ['Kas Keluar', payload.cashflow.cashOut],
    ['Saldo Kas Akhir', payload.cashflow.closingBalance],
    ['Total Piutang Pelanggan', payload.summary.kpis.totalReceivables],
    ['Total Hutang Usaha', payload.summary.kpis.totalPayables],
  ];
  const wsSummary = XLSX.utils.aoa_to_sheet(summaryRows);
  XLSX.utils.book_append_sheet(wb, wsSummary, 'Summary');

  const mapTx = (items: TransactionRecord[]) =>
    items.map((t) => ({
      Tanggal: t.transactionDate,
      Jenis: t.type === 'income' ? 'Pemasukan' : t.type === 'expense' ? 'Pengeluaran' : 'Transfer',
      Kategori: t.categoryName,
      Deskripsi: t.description,
      Nominal: t.amount,
      Metode: t.paymentMethod,
      'Pelanggan/Vendor': t.counterparty || '-',
      Catatan: t.notes || '-',
    }));

  const incomeRows = mapTx(payload.transactions.filter((t) => t.type === 'income'));
  const expenseRows = mapTx(payload.transactions.filter((t) => t.type === 'expense'));
  const allTxRows = mapTx(payload.transactions);

  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(incomeRows.length ? incomeRows : [{ Info: 'Belum ada data pemasukan' }]), 'Income');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(expenseRows.length ? expenseRows : [{ Info: 'Belum ada data pengeluaran' }]), 'Expenses');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(allTxRows.length ? allTxRows : [{ Info: 'Belum ada data transaksi' }]), 'Transactions');

  const prodRows = payload.products.map((p) => ({
    'Nama Produk': p.name,
    SKU: p.sku || '-',
    Kategori: p.category,
    'Harga Jual': p.sellingPrice,
    HPP: p.currentCost,
    'Qty Terjual': p.totalQuantitySold ?? 0,
    Omzet: p.totalRevenue ?? 0,
    'Laba Kotor': p.grossProfit ?? 0,
    'Margin (%)': p.profitMargin ?? 0,
  }));
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(prodRows.length ? prodRows : [{ Info: 'Belum ada data produk' }]),
    'Product Performance'
  );

  XLSX.writeFile(wb, `laporan-keuangan-${payload.startDate}-${payload.endDate}.xlsx`);
}

export function exportFinancialReportPDF(payload: ReportExportPayload) {
  const doc = new jsPDF();

  doc.setFontSize(16);
  doc.setTextColor(22, 101, 52);
  doc.text('TokoScale — Laporan Keuangan Bisnis', 14, 18);

  doc.setFontSize(11);
  doc.setTextColor(17, 24, 39);
  doc.text(payload.businessName, 14, 26);

  doc.setFontSize(9);
  doc.setTextColor(100, 116, 139);
  doc.text(`Periode: ${formatDateID(payload.startDate)} – ${formatDateID(payload.endDate)}`, 14, 32);
  doc.text(`Dicetak: ${new Date().toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' })} WIB`, 14, 37);

  autoTable(doc, {
    startY: 43,
    head: [['Ringkasan Keuangan', 'Nilai']],
    body: [
      ['Total Omzet', formatIDR(payload.summary.kpis.totalRevenue)],
      ['HPP Produk Terjual', formatIDR(payload.summary.kpis.totalCOGS)],
      ['Laba Kotor', formatIDR(payload.summary.kpis.grossProfit)],
      ['Total Pengeluaran', formatIDR(payload.summary.kpis.totalExpense)],
      ['Estimasi Laba Bersih', formatIDR(payload.summary.kpis.estimatedProfit)],
      ['Saldo Kas Akhir', formatIDR(payload.cashflow.closingBalance)],
      ['Piutang Belum Lunas', formatIDR(payload.summary.kpis.totalReceivables)],
      ['Hutang Belum Lunas', formatIDR(payload.summary.kpis.totalPayables)],
    ],
    theme: 'grid',
    headStyles: { fillColor: [22, 101, 52] },
    styles: { fontSize: 9 },
  });

  const lastY = (doc as any).lastAutoTable?.finalY ?? 110;

  doc.setFontSize(11);
  doc.setTextColor(17, 24, 39);
  doc.text('Daftar Transaksi Periode Ini', 14, lastY + 10);

  autoTable(doc, {
    startY: lastY + 14,
    head: [['Tanggal', 'Deskripsi', 'Kategori', 'Jenis', 'Nominal']],
    body: payload.transactions.slice(0, 60).map((t) => [
      t.transactionDate,
      t.description,
      t.categoryName,
      t.type === 'income' ? 'Pemasukan' : t.type === 'expense' ? 'Pengeluaran' : 'Transfer',
      formatIDR(t.amount),
    ]),
    theme: 'striped',
    headStyles: { fillColor: [20, 83, 45] },
    styles: { fontSize: 8 },
  });

  doc.save(`laporan-tokoscale-${payload.startDate}-${payload.endDate}.pdf`);
}
