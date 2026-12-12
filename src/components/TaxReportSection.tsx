import {
  ArrowLeft,
  Calculator,
  CheckCircle2,
  FileText,
  Info,
  Landmark,
  Receipt,
  RotateCcw,
} from 'lucide-react';
import type { PtkpCode, TaxProfile, TradeEntry } from '../types/trading';
import {
  DEFAULT_TAX_PROFILE,
  PTKP_OPTIONS,
  calculateAnnualTaxReport,
  getAvailableTaxYears,
} from '../utils/taxLogic';
import { formatIDR } from '../utils/tradingLogic';

interface TaxReportSectionProps {
  trades: TradeEntry[];
  taxYear: number;
  taxProfile: TaxProfile;
  onChangeTaxYear: (year: number) => void;
  onChangeTaxProfile: (next: TaxProfile) => void;
  onBackToDashboard: () => void;
  onExportTaxPDF: () => void;
}

export function TaxReportSection({
  trades,
  taxYear,
  taxProfile,
  onChangeTaxYear,
  onChangeTaxProfile,
  onBackToDashboard,
  onExportTaxPDF,
}: TaxReportSectionProps) {
  const availableYears = getAvailableTaxYears(trades);
  const report = calculateAnnualTaxReport(trades, taxYear, taxProfile);

  const isTaxDue = report.status === 'TAX_DUE';
  const isOverpaid = report.status === 'OVERPAID';

  const bannerStyle = isTaxDue
    ? 'border-amber-500/50 bg-gradient-to-br from-amber-950/40 via-[#111827] to-[#111827]'
    : 'border-emerald-500/40 bg-gradient-to-br from-emerald-950/35 via-[#111827] to-[#111827]';

  const statusBadgeText = isTaxDue
    ? `Wajib Setor PPh Pasal 29 · Tahun Pajak ${report.year}`
    : isOverpaid
      ? `Status Lebih Bayar · Tahun Pajak ${report.year}`
      : report.status === 'NO_PROFIT'
        ? `Nihil (Net Trading Rugi / Impas) · Tahun Pajak ${report.year}`
        : `Nihil (Di Bawah PTKP / Tertutup Kredit Pajak) · Tahun Pajak ${report.year}`;

  const headlineText = isTaxDue
    ? `Total Pajak yang Harus Dibayar: ${formatIDR(report.taxPayable)}`
    : isOverpaid
      ? `Kredit Pajak Lebih Bayar: ${formatIDR(report.taxOverpaid)}`
      : 'Tidak Ada Pajak yang Harus Dibayar (Rp 0)';

  const subText = isTaxDue
    ? `Berdasarkan tarif progresif Pasal 17 UU HPP atas Penghasilan Kena Pajak ${formatIDR(report.pkpRounded)} (PTKP ${report.ptkpCode}). Batas setor & lapor SPT Tahunan: 31 Maret ${report.year + 1}.`
    : report.status === 'NO_PROFIT'
      ? `Akumulasi P&L bersih trading XAUUSD tahun ${report.year} adalah ${formatIDR(report.tradingNetPnL)}. Karena tidak ada laba bersih kena pajak dan penghasilan neto lainnya Rp 0, PPh terutang adalah Rp 0.`
      : `Total penghasilan neto setahun (${formatIDR(report.totalNetIncome)}) masih di bawah batas PTKP ${report.ptkpCode} (${formatIDR(report.ptkpAmount)}) atau sudah tertutup kredit pajak.`;

  return (
    <div data-testid="tax-report-section" className="space-y-5">
      {/* Top Action Header */}
      <div className="flex flex-col gap-3 rounded-xl border border-slate-800 bg-[#111827] p-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-amber-500/30 bg-amber-500/15 text-amber-400">
            <Calculator className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-base font-extrabold text-slate-100 sm:text-lg">
              Kalkulator &amp; Laporan Pajak Trading XAUUSD (PPh OP)
            </h1>
            <p className="text-xs text-slate-400">
              Dihitung otomatis dari jurnal log Anda mengacu pada UU No. 7 Tahun 2021 (UU HPP) &amp; PMK No. 101/PMK.010/2016
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onBackToDashboard}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-[#1a2234] px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-800 whitespace-nowrap cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Kembali ke Rekap
          </button>
          <button
            type="button"
            onClick={onExportTaxPDF}
            className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-3.5 py-2 text-xs font-bold text-slate-950 hover:bg-amber-400 whitespace-nowrap cursor-pointer"
          >
            <FileText className="h-3.5 w-3.5" />
            Ekspor Laporan Pajak (.pdf)
          </button>
        </div>
      </div>

      {/* Primary Tax Payable Summary Banner */}
      <section
        aria-label="Ringkasan Kewajiban Pajak"
        className={`rounded-xl border p-5 ${bannerStyle}`}
      >
        <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
          <div className="max-w-2xl">
            <p
              className={`text-xs font-semibold tracking-wide ${
                isTaxDue ? 'text-amber-300' : 'text-emerald-300'
              }`}
            >
              {statusBadgeText}
            </p>
            <h2
              data-testid="tax-payable-headline"
              className="mt-1 text-lg font-extrabold text-slate-50 sm:text-xl"
            >
              {headlineText}
            </h2>
            <p className="mt-1.5 text-xs sm:text-sm text-slate-300 leading-relaxed">
              {subText}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 xl:shrink-0">
            <div className="rounded-lg border border-slate-800 bg-[#0d1320]/90 px-3.5 py-2.5">
              <div className="text-[11px] text-slate-400">Harus Dibayar</div>
              <div
                data-testid="tax-payable-amount"
                className={`mt-0.5 font-mono-num text-base font-extrabold ${
                  report.taxPayable > 0 ? 'text-amber-400' : 'text-emerald-400'
                }`}
              >
                {formatIDR(report.taxPayable)}
              </div>
            </div>

            <div className="rounded-lg border border-slate-800 bg-[#0d1320]/90 px-3.5 py-2.5">
              <div className="text-[11px] text-slate-400">PPh Terutang/Thn</div>
              <div
                data-testid="tax-due-total"
                className="mt-0.5 font-mono-num text-base font-extrabold text-slate-100"
              >
                {formatIDR(report.totalTaxDue)}
              </div>
            </div>

            <div className="rounded-lg border border-slate-800 bg-[#0d1320]/90 px-3.5 py-2.5">
              <div className="text-[11px] text-slate-400">Tarif Efektif</div>
              <div className="mt-0.5 font-mono-num text-base font-extrabold text-sky-400">
                {report.effectiveRateOnNetPct.toFixed(2)}%
              </div>
            </div>

            <div className="rounded-lg border border-slate-800 bg-[#0d1320]/90 px-3.5 py-2.5">
              <div className="text-[11px] text-slate-400">Sisihan / Bulan</div>
              <div className="mt-0.5 font-mono-num text-base font-extrabold text-slate-200">
                {formatIDR(report.monthlyInstallmentEstimate)}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Tax Configuration Inputs */}
      <section
        aria-label="Pengaturan Profil Pajak Wajib Pajak"
        className="rounded-xl border border-slate-800 bg-[#111827] p-5 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-slate-100">
              Profil Wajib Pajak &amp; Tahun Pajak
            </h3>
            <p className="text-xs text-slate-400">
              Sesuaikan status PTKP dan penghasilan non-trading (jika digabung dalam SPT Tahunan) untuk perhitungan akurat.
            </p>
          </div>
          {(taxProfile.ptkpCode !== DEFAULT_TAX_PROFILE.ptkpCode ||
            taxProfile.otherNetIncomeAnnual !== 0 ||
            taxProfile.taxCreditPaid !== 0) && (
            <button
              type="button"
              onClick={() => onChangeTaxProfile({ ...DEFAULT_TAX_PROFILE })}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-[#1a2234] px-2.5 py-1.5 text-xs font-semibold text-slate-300 hover:bg-slate-800 cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset Default
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="space-y-1.5">
            <label htmlFor="tax-year-select" className="block text-xs font-semibold text-slate-300">
              Tahun Pajak (Jan–Des)
            </label>
            <select
              id="tax-year-select"
              value={taxYear}
              onChange={(e) => onChangeTaxYear(Number(e.target.value))}
              className="w-full rounded-lg border border-slate-700 bg-[#0d1320] px-3 py-2 font-mono-num text-sm text-slate-100 focus:border-amber-500 focus:outline-none"
            >
              {availableYears.map((yr) => (
                <option key={yr} value={yr}>
                  Tahun Pajak {yr}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="tax-ptkp-select" className="block text-xs font-semibold text-slate-300">
              Status PTKP (PMK 101/2016)
            </label>
            <select
              id="tax-ptkp-select"
              value={taxProfile.ptkpCode}
              onChange={(e) =>
                onChangeTaxProfile({
                  ...taxProfile,
                  ptkpCode: e.target.value as PtkpCode,
                })
              }
              className="w-full rounded-lg border border-slate-700 bg-[#0d1320] px-3 py-2 text-sm text-slate-100 focus:border-amber-500 focus:outline-none"
            >
              {PTKP_OPTIONS.map((opt) => (
                <option key={opt.code} value={opt.code}>
                  {opt.code} ({formatIDR(opt.amount)})
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="tax-other-income"
              className="block text-xs font-semibold text-slate-300"
            >
              Penghasilan Neto Lain/Thn (Rp)
            </label>
            <input
              id="tax-other-income"
              type="number"
              min="0"
              step="100000"
              value={taxProfile.otherNetIncomeAnnual || ''}
              onChange={(e) =>
                onChangeTaxProfile({
                  ...taxProfile,
                  otherNetIncomeAnnual: Math.max(0, Number(e.target.value) || 0),
                })
              }
              placeholder="0 (gaji/usaha non-final)"
              className="w-full rounded-lg border border-slate-700 bg-[#0d1320] px-3 py-2 font-mono-num text-sm text-slate-100 focus:border-amber-500 focus:outline-none"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="tax-credit-paid"
              className="block text-xs font-semibold text-slate-300"
            >
              Pajak Sudah Dipotong/Kredit (Rp)
            </label>
            <input
              id="tax-credit-paid"
              type="number"
              min="0"
              step="50000"
              value={taxProfile.taxCreditPaid || ''}
              onChange={(e) =>
                onChangeTaxProfile({
                  ...taxProfile,
                  taxCreditPaid: Math.max(0, Number(e.target.value) || 0),
                })
              }
              placeholder="0 (bukti potong PPh 21/23)"
              className="w-full rounded-lg border border-slate-700 bg-[#0d1320] px-3 py-2 font-mono-num text-sm text-slate-100 focus:border-amber-500 focus:outline-none"
            />
          </div>
        </div>
      </section>

      {/* Detailed Worksheet + Progressive Brackets Grid */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Step-by-step Worksheet */}
        <section
          aria-label="Kertas Kerja Perhitungan Pajak"
          className="rounded-xl border border-slate-800 bg-[#111827] p-5 lg:col-span-6 space-y-3"
        >
          <div className="flex items-center gap-2">
            <Receipt className="h-4 w-4 text-amber-400" />
            <h3 className="text-sm font-bold text-slate-100">
              Kertas Kerja Perhitungan Detail ({report.year})
            </h3>
          </div>

          <div className="divide-y divide-slate-800/80 rounded-lg border border-slate-800 bg-[#0d1320]">
            <div className="flex items-center justify-between px-3.5 py-2.5 text-xs">
              <span className="text-slate-400">
                1. Total Gross Profit Trading ({report.tradeCount} trade)
              </span>
              <span className="font-mono-num font-semibold text-emerald-400">
                {formatIDR(report.tradingGrossProfit, report.tradingGrossProfit > 0)}
              </span>
            </div>

            <div className="flex items-center justify-between px-3.5 py-2.5 text-xs">
              <span className="text-slate-400">
                2. Total Gross Loss Trading (Pengurang Tahun Sama)
              </span>
              <span className="font-mono-num font-semibold text-red-400">
                -{formatIDR(report.tradingGrossLoss)}
              </span>
            </div>

            <div className="flex items-center justify-between px-3.5 py-2.5 text-xs bg-slate-900/40">
              <span className="font-semibold text-slate-200">
                3. Net P&amp;L Trading XAUUSD Setahun
              </span>
              <span
                className={`font-mono-num font-bold ${
                  report.tradingNetPnL > 0
                    ? 'text-emerald-400'
                    : report.tradingNetPnL < 0
                      ? 'text-red-400'
                      : 'text-slate-200'
                }`}
              >
                {formatIDR(report.tradingNetPnL, report.tradingNetPnL > 0)}
              </span>
            </div>

            <div className="flex items-center justify-between px-3.5 py-2.5 text-xs">
              <span className="text-slate-400">
                4. Penghasilan Neto Trading Kena Pajak (Min. Rp 0)
              </span>
              <span className="font-mono-num font-semibold text-slate-200">
                {formatIDR(report.taxableTradingIncome)}
              </span>
            </div>

            <div className="flex items-center justify-between px-3.5 py-2.5 text-xs">
              <span className="text-slate-400">
                5. Penghasilan Neto Non-Trading Setahun
              </span>
              <span className="font-mono-num font-semibold text-slate-200">
                {formatIDR(report.otherNetIncomeAnnual)}
              </span>
            </div>

            <div className="flex items-center justify-between px-3.5 py-2.5 text-xs bg-slate-900/40">
              <span className="font-semibold text-slate-200">
                6. Total Penghasilan Neto Setahun
              </span>
              <span className="font-mono-num font-bold text-slate-100">
                {formatIDR(report.totalNetIncome)}
              </span>
            </div>

            <div className="flex items-center justify-between px-3.5 py-2.5 text-xs">
              <span className="text-slate-400">
                7. Pengurang PTKP ({report.ptkpCode})
              </span>
              <span className="font-mono-num font-semibold text-amber-300">
                -{formatIDR(report.ptkpAmount)}
              </span>
            </div>

            <div className="flex items-center justify-between px-3.5 py-2.5 text-xs bg-slate-900/40">
              <span className="font-semibold text-slate-200">
                8. Penghasilan Kena Pajak (PKP, bulat ribuan ke bawah)
              </span>
              <span
                data-testid="tax-pkp-amount"
                className="font-mono-num font-bold text-sky-300"
              >
                {formatIDR(report.pkpRounded)}
              </span>
            </div>

            <div className="flex items-center justify-between px-3.5 py-2.5 text-xs">
              <span className="text-slate-400">
                9. Total PPh Terutang Setahun (Pasal 17 UU HPP)
              </span>
              <span className="font-mono-num font-bold text-slate-100">
                {formatIDR(report.totalTaxDue)}
              </span>
            </div>

            {report.otherNetIncomeAnnual > 0 && (
              <div className="flex items-center justify-between px-3.5 py-2.5 text-xs">
                <span className="text-slate-400">
                  · Porsi Pajak Khusus dari Trading XAUUSD
                </span>
                <span className="font-mono-num font-semibold text-amber-300">
                  {formatIDR(report.incrementalTradingTax)} ({report.effectiveRateOnTradingPct.toFixed(1)}%)
                </span>
              </div>
            )}

            <div className="flex items-center justify-between px-3.5 py-2.5 text-xs">
              <span className="text-slate-400">
                10. Kredit Pajak / Sudah Dipotong Pihak Lain
              </span>
              <span className="font-mono-num font-semibold text-emerald-400">
                -{formatIDR(report.taxCreditPaid)}
              </span>
            </div>

            <div className="flex items-center justify-between px-3.5 py-3 text-xs bg-amber-500/10">
              <span className="font-extrabold text-amber-300">
                {isOverpaid
                  ? '11. PPh Lebih Bayar'
                  : '11. TOTAL PPh KURANG BAYAR (HARUS DISETOR)'}
              </span>
              <span className="font-mono-num text-sm font-extrabold text-amber-300">
                {isOverpaid
                  ? formatIDR(report.taxOverpaid)
                  : formatIDR(report.taxPayable)}
              </span>
            </div>

            <div className="flex items-center justify-between px-3.5 py-2.5 text-xs">
              <span className="font-semibold text-slate-300">
                12. Total Penghasilan Bersih Setelah Pajak
              </span>
              <span className="font-mono-num font-bold text-emerald-400">
                {formatIDR(report.netIncomeAfterTax)}
              </span>
            </div>
          </div>
        </section>

        {/* Progressive Bracket Breakdown */}
        <section
          aria-label="Rincian Tarif Progresif Pasal 17 UU HPP"
          className="rounded-xl border border-slate-800 bg-[#111827] p-5 lg:col-span-6 flex flex-col justify-between space-y-4"
        >
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <Landmark className="h-4 w-4 text-amber-400" />
              <h3 className="text-sm font-bold text-slate-100">
                Rincian Lapisan Tarif Progresif (Pasal 17 UU HPP)
              </h3>
            </div>

            <div className="overflow-x-auto rounded-lg border border-slate-800">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="bg-[#1a2234] text-slate-400 border-b border-slate-800">
                  <tr>
                    <th className="px-3 py-2.5 font-semibold">Lapisan PKP</th>
                    <th className="px-3 py-2.5 font-semibold text-center">Tarif</th>
                    <th className="px-3 py-2.5 font-semibold text-right">PKP di Lapisan</th>
                    <th className="px-3 py-2.5 font-semibold text-right">PPh Lapisan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/80">
                  {report.brackets.map((b) => {
                    const active = b.taxableAmount > 0;
                    return (
                      <tr
                        key={b.layer}
                        className={active ? 'bg-amber-500/5' : 'opacity-65'}
                      >
                        <td className="px-3 py-2.5 font-medium text-slate-200">
                          {b.label}
                        </td>
                        <td className="px-3 py-2.5 text-center font-mono-num font-bold text-amber-300">
                          {b.ratePct}%
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono-num text-slate-300">
                          {formatIDR(b.taxableAmount)}
                        </td>
                        <td
                          className={`px-3 py-2.5 text-right font-mono-num font-bold ${
                            active ? 'text-amber-300' : 'text-slate-500'
                          }`}
                        >
                          {formatIDR(b.taxAmount)}
                        </td>
                      </tr>
                    );
                  })}
                  <tr className="bg-[#1a2234]/80 font-bold">
                    <td className="px-3 py-2.5 text-slate-100" colSpan={2}>
                      Total PPh Terutang Setahun
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono-num text-sky-300">
                      {formatIDR(report.pkpRounded)}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono-num text-amber-300">
                      {formatIDR(report.totalTaxDue)}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          <div className="rounded-lg border border-sky-500/30 bg-sky-950/20 p-3.5 space-y-2 text-xs text-slate-300 leading-relaxed">
            <div className="flex items-center gap-1.5 font-bold text-sky-300">
              <Info className="h-4 w-4 shrink-0" />
              Ringkasan Aturan Pajak Trading XAUUSD Terbaru
            </div>
            <ul className="space-y-1.5 text-slate-300/95">
              <li className="flex items-start gap-2">
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400 mt-0.5" />
                <span>
                  <strong>Objek PPh Progresif (UU HPP):</strong> Keuntungan bersih trading forex/komoditi berjangka (XAUUSD) masuk kategori penghasilan neto dalam SPT Tahunan Orang Pribadi (tarif 5%–35%), karena belum ada tarif PPh Final khusus untuk transaksi ritel PBK/forex.
                </span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400 mt-0.5" />
                <span>
                  <strong>Kompensasi Rugi Tahun Berjalan:</strong> Seluruh trade loss pada tahun {report.year} otomatis mengurangi gross profit sebelum dikenakan pajak.
                </span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400 mt-0.5" />
                <span>
                  <strong>Pembayaran &amp; Pelaporan SPT:</strong> Setor kode billing PPh Pasal 29 &amp; lapor SPT Tahunan via Coretax / DJP Online (NIK = NPWP) paling lambat <strong>31 Maret {report.year + 1}</strong>.
                </span>
              </li>
            </ul>
          </div>
        </section>
      </div>

      {/* Monthly Tax Summary Breakdown */}
      <section
        aria-label="Rekap Pajak Bulanan Tahun Berjalan"
        className="rounded-xl border border-slate-800 bg-[#111827] p-5 space-y-3"
      >
        <div>
          <h3 className="text-sm font-bold text-slate-100">
            Rekapitulasi Trading Bulanan Tahun Pajak {report.year} (Lampiran Pendukung SPT)
          </h3>
          <p className="text-xs text-slate-400">
            Rincian profit, loss, dan net P&amp;L dari Januari hingga Desember {report.year}
          </p>
        </div>

        <div className="overflow-x-auto rounded-lg border border-slate-800">
          <table className="w-full text-left text-xs sm:text-sm border-collapse">
            <thead className="bg-[#1a2234] text-slate-400 border-b border-slate-800">
              <tr>
                <th className="px-3.5 py-2.5 font-semibold">Bulan</th>
                <th className="px-3.5 py-2.5 font-semibold text-center">Jumlah Trade</th>
                <th className="px-3.5 py-2.5 font-semibold text-right">Gross Profit (Rp)</th>
                <th className="px-3.5 py-2.5 font-semibold text-right">Gross Loss (Rp)</th>
                <th className="px-3.5 py-2.5 font-semibold text-right">Net P&amp;L (Rp)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80">
              {report.monthlyRows.map((m) => (
                <tr key={m.monthStr} className="hover:bg-slate-800/30">
                  <td className="px-3.5 py-2 font-semibold text-slate-200">{m.monthName}</td>
                  <td className="px-3.5 py-2 text-center font-mono-num text-slate-300">
                    {m.tradeCount}
                  </td>
                  <td className="px-3.5 py-2 text-right font-mono-num text-emerald-400">
                    {formatIDR(m.grossProfit)}
                  </td>
                  <td className="px-3.5 py-2 text-right font-mono-num text-red-400">
                    {m.grossLoss > 0 ? `-${formatIDR(m.grossLoss)}` : 'Rp 0'}
                  </td>
                  <td
                    className={`px-3.5 py-2 text-right font-mono-num font-bold ${
                      m.netPnL > 0
                        ? 'text-emerald-400'
                        : m.netPnL < 0
                          ? 'text-red-400'
                          : 'text-slate-500'
                    }`}
                  >
                    {formatIDR(m.netPnL, m.netPnL > 0)}
                  </td>
                </tr>
              ))}
              <tr className="bg-[#1a2234]/80 font-bold">
                <td className="px-3.5 py-2.5 text-slate-100">TOTAL TAHUN {report.year}</td>
                <td className="px-3.5 py-2.5 text-center font-mono-num text-slate-200">
                  {report.tradeCount}
                </td>
                <td className="px-3.5 py-2.5 text-right font-mono-num text-emerald-400">
                  {formatIDR(report.tradingGrossProfit)}
                </td>
                <td className="px-3.5 py-2.5 text-right font-mono-num text-red-400">
                  {report.tradingGrossLoss > 0
                    ? `-${formatIDR(report.tradingGrossLoss)}`
                    : 'Rp 0'}
                </td>
                <td
                  className={`px-3.5 py-2.5 text-right font-mono-num ${
                    report.tradingNetPnL > 0
                      ? 'text-emerald-400'
                      : report.tradingNetPnL < 0
                        ? 'text-red-400'
                        : 'text-slate-200'
                  }`}
                >
                  {formatIDR(report.tradingNetPnL, report.tradingNetPnL > 0)}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
