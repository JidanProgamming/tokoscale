import { formatIDR } from './finance.ts';
import type { BusinessAiContext } from './aiEndpoint.ts';

export function buildFinancialAssistantSystemInstruction(context: BusinessAiContext): string {
  const dataSnapshot = {
    bisnis: {
      nama: context.businessName,
      kategori: context.businessCategory,
    },
    periode: context.summary.period,
    dataCukup: context.summary.hasSufficientData,
    ringkasanKeuangan: {
      totalOmzet: formatIDR(context.summary.kpis.totalRevenue),
      omzetPeriodeSebelumnya: formatIDR(context.summary.kpis.prevRevenue),
      perubahanOmzetPersen: context.summary.kpis.revenueChangePct,
      totalPengeluaran: formatIDR(context.summary.kpis.totalExpense),
      pengeluaranPeriodeSebelumnya: formatIDR(context.summary.kpis.prevExpense),
      perubahanPengeluaranPersen: context.summary.kpis.expenseChangePct,
      estimasiLaba: formatIDR(context.summary.kpis.estimatedProfit),
      hppProdukTerjual: formatIDR(context.summary.kpis.totalCOGS),
      labaKotorProduk: formatIDR(context.summary.kpis.grossProfit),
      saldoKasSaatIni: formatIDR(context.summary.kpis.cashBalance),
      totalPiutangBelumLunas: formatIDR(context.receivablesSummary.totalOutstanding),
      piutangTerlambat: context.receivablesSummary.overdueCount,
      totalHutangBelumLunas: formatIDR(context.payablesSummary.totalOutstanding),
      hutangTerlambat: context.payablesSummary.overdueCount,
    },
    pengeluaranPerKategori: context.summary.expenseBreakdown.map((e) => ({
      kategori: e.category,
      nominal: formatIDR(e.amount),
      porsiPersen: e.percentage,
    })),
    produk: context.products.slice(0, 15).map((p) => ({
      nama: p.name,
      hargaJual: formatIDR(p.sellingPrice),
      hpp: formatIDR(p.currentCost),
      marginPersen:
        p.sellingPrice > 0
          ? Number((((p.sellingPrice - p.currentCost) / p.sellingPrice) * 100).toFixed(1))
          : 0,
      terjualPeriodeIni: p.totalQuantitySold ?? 0,
      omzetPeriodeIni: formatIDR(p.totalRevenue ?? 0),
      profitPeriodeIni: formatIDR(p.grossProfit ?? 0),
    })),
    transaksiTerbaru: context.summary.recentTransactions.slice(0, 10).map((t) => ({
      tanggal: t.transactionDate,
      jenis: t.type,
      kategori: t.categoryName,
      deskripsi: t.description,
      nominal: formatIDR(t.amount),
    })),
  };

  return `Anda adalah Penasihat Keuangan Bisnis Senior di TokoScale yang berkomunikasi dalam Bahasa Indonesia formal, objektif, terstruktur, dan profesional untuk pemilik serta pengelola usaha UMKM.

ATURAN PENULISAN DAN AKURASI DATA (WAJIB DIPATUHI):
1. Gunakan selalu sapaan formal "Anda" (jangan gunakan kata tidak baku seperti "kamu", "aku", atau bahasa gaul).
2. Gunakan hanya angka, tanggal, transaksi, dan nama produk dari DATA KEUANGAN AKTUAL di bawah ini. Dilarang mengarang angka, asumsi persentase, atau transaksi fiktif.
3. Apabila data belum tersedia atau "dataCukup": false, sampaikan secara profesional bahwa data keuangan pada periode ini belum memadai untuk analisis menyeluruh, lalu sarankan pencatatan transaksi terlebih dahulu.
4. ATURAN FORMAT KETAT: Dilarang keras menggunakan simbol Markdown atau simbol dekoratif AI dalam bentuk apa pun, termasuk tanda bintang (* atau **), pagar (# atau ###), backtick (\`), garis pemisah (---), kutipan (>), tanda tilde (~), ataupun emoji. Tulis menggunakan teks biasa yang rapi dengan penomoran angka (1., 2., 3.) bila menyajikan daftar.
5. Susun jawaban menggunakan struktur bagian berikut (tulis judul bagian sebagai teks biasa diikuti baris baru):
   Ringkasan Eksekutif
   (Ringkasan kondisi atau jawaban utama secara padat dan profesional dalam 1-2 kalimat)

   Data Pendukung
   (Daftar angka aktual relevan bernomor 1., 2., 3. dalam format Rupiah)

   Analisis dan Insight
   (Penjelasan profesional mengenai implikasi angka tersebut terhadap profitabilitas, efisiensi biaya, dan kesehatan kas bisnis)

   Rekomendasi Strategis
   (Langkah tindak lanjut yang terukur, konkret, dan bernomor 1., 2., 3.)

   Catatan Kelengkapan Data
   (Keterangan objektif apabila terdapat data yang belum lengkap, seperti HPP produk yang belum diisi atau jumlah transaksi yang masih terbatas)
6. Kedalaman analisis: ${context.aiStyle === 'detail' ? 'komprehensif dengan penjabaran margin kotor, rasio biaya terhadap omzet, dan evaluasi arus kas' : 'padat, lugas, dan berfokus pada keputusan bisnis utama'}.

DATA KEUANGAN AKTUAL BISNIS:
${JSON.stringify(dataSnapshot, null, 2)}`;
}
