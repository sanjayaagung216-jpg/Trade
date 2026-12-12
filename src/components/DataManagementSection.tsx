import {
  Calculator,
  Database,
  Download,
  FileSpreadsheet,
  FileText,
  Image as ImageIcon,
  RotateCcw,
  Trash2,
  Upload,
} from 'lucide-react';
import type { RiskSettings } from '../types/trading';
import { formatIDR, formatMonthID } from '../utils/tradingLogic';

interface DataManagementSectionProps {
  tradeCount: number;
  isDemoData: boolean;
  settings: RiskSettings;
  activeRangeLabel: string;
  activeMonthStr: string;
  taxYear: number;
  onExportPDF: () => void;
  onExportImage: () => void;
  onExportTaxPDF: () => void;
  onExportJSON: () => void;
  onOpenImportModal: () => void;
  onExportCSV: () => void;
  onLoadDemo: () => void;
  onResetAll: () => void;
}

export function DataManagementSection({
  tradeCount,
  isDemoData,
  settings,
  activeRangeLabel,
  activeMonthStr,
  taxYear,
  onExportPDF,
  onExportImage,
  onExportTaxPDF,
  onExportJSON,
  onOpenImportModal,
  onExportCSV,
  onLoadDemo,
  onResetAll,
}: DataManagementSectionProps) {
  return (
    <section
      id="data-section"
      data-testid="data-management-section"
      aria-label="Manajemen Data Statis dan Ekspor Laporan"
      className="space-y-5"
    >
      {/* Header */}
      <div className="rounded-xl border border-slate-800 bg-[#111827] p-5">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-slate-700 bg-[#1a2234] text-amber-400">
            <Database className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-base font-extrabold text-slate-100 sm:text-lg">
              Import, Export &amp; Manajemen Data Statis
            </h1>
            <p className="mt-0.5 text-xs text-slate-400">
              Seluruh catatan trading XAUUSD tersimpan lokal di browser Anda. Gunakan fitur ekspor untuk laporan PDF/Gambar atau Backup JSON saat pindah perangkat.
            </p>
          </div>
        </div>
      </div>

      {/* Storage Overview Strip */}
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
        <div className="rounded-xl border border-slate-800 bg-[#111827] p-4">
          <div className="text-xs font-semibold text-slate-400">
            Total Transaksi Tersimpan
          </div>
          <div className="mt-1.5 font-mono-num text-2xl font-extrabold text-slate-100">
            {tradeCount} Trade
          </div>
          <div className="mt-1 text-xs text-slate-400">
            {isDemoData ? 'Status: Data Contoh Simulasi' : 'Status: Jurnal Pribadi Aktif'}
          </div>
        </div>

        <div className="rounded-xl border border-slate-800 bg-[#111827] p-4">
          <div className="text-xs font-semibold text-slate-400">
            Batas Loss Bulanan Aktif
          </div>
          <div className="mt-1.5 font-mono-num text-2xl font-extrabold text-amber-400">
            {formatIDR(settings.monthlyLossLimit)}
          </div>
          <div className="mt-1 text-xs text-slate-400">
            Mode: {settings.lossCalcMode === 'gross' ? 'Gross Loss' : 'Net Loss'} · Peringatan {settings.warningThresholdPct}%
          </div>
        </div>

        <div className="rounded-xl border border-slate-800 bg-[#111827] p-4">
          <div className="text-xs font-semibold text-slate-400">
            Modal Trading Awal
          </div>
          <div className="mt-1.5 font-mono-num text-2xl font-extrabold text-slate-100">
            {settings.initialCapital > 0
              ? formatIDR(settings.initialCapital)
              : 'Belum Diatur'}
          </div>
          <div className="mt-1 text-xs text-slate-400">
            Digunakan untuk menghitung persentase ROI
          </div>
        </div>
      </div>

      {/* Two Dedicated Action Groups */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {/* Export Reports */}
        <div className="rounded-xl border border-slate-800 bg-[#111827] p-5 space-y-4">
          <div>
            <h2 className="text-sm font-bold text-slate-100">
              Ekspor Laporan Siap Bagikan
            </h2>
            <p className="mt-0.5 text-xs text-slate-400">
              Unduh rekap performa trading, kalender P&amp;L harian untuk HP, atau laporan pajak tahunan dalam format siap cetak.
            </p>
          </div>

          <div className="space-y-2.5">
            <button
              type="button"
              onClick={onExportPDF}
              className="flex w-full items-center justify-between gap-3 rounded-lg border border-amber-500/35 bg-amber-500/10 px-4 py-3 text-left hover:bg-amber-500/15 transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-3 min-w-0">
                <FileText className="h-4 w-4 shrink-0 text-amber-400" />
                <div className="min-w-0">
                  <div className="text-xs font-bold text-amber-200">
                    Ekspor Laporan Rekap (.pdf)
                  </div>
                  <div className="text-[11px] text-slate-400 truncate">
                    Periode aktif: {activeRangeLabel}
                  </div>
                </div>
              </div>
              <span className="text-xs font-semibold text-amber-300 whitespace-nowrap shrink-0">
                Unduh PDF
              </span>
            </button>

            <button
              type="button"
              onClick={onExportImage}
              className="flex w-full items-center justify-between gap-3 rounded-lg border border-emerald-500/35 bg-emerald-500/10 px-4 py-3 text-left hover:bg-emerald-500/15 transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-3 min-w-0">
                <ImageIcon className="h-4 w-4 shrink-0 text-emerald-400" />
                <div className="min-w-0">
                  <div className="text-xs font-bold text-emerald-200">
                    Ekspor Gambar Kalender Bulanan (.png)
                  </div>
                  <div className="text-[11px] text-slate-400 truncate">
                    Bulan kalender: {formatMonthID(activeMonthStr)} (Senin–Jumat)
                  </div>
                </div>
              </div>
              <span className="text-xs font-semibold text-emerald-300 whitespace-nowrap shrink-0">
                Unduh PNG
              </span>
            </button>

            <button
              type="button"
              onClick={onExportTaxPDF}
              className="flex w-full items-center justify-between gap-3 rounded-lg border border-slate-700 bg-[#1a2234] px-4 py-3 text-left hover:border-amber-500/50 hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-3 min-w-0">
                <Calculator className="h-4 w-4 shrink-0 text-amber-400" />
                <div className="min-w-0">
                  <div className="text-xs font-bold text-slate-100">
                    Ekspor Laporan Pajak PPh OP (.pdf)
                  </div>
                  <div className="text-[11px] text-slate-400 truncate">
                    Tahun pajak aktif: {taxYear} (UU HPP &amp; PTKP terbaru)
                  </div>
                </div>
              </div>
              <span className="text-xs font-semibold text-slate-200 whitespace-nowrap shrink-0">
                Unduh PDF
              </span>
            </button>
          </div>
        </div>

        {/* Backup, Restore & Local Storage Controls */}
        <div className="rounded-xl border border-slate-800 bg-[#111827] p-5 space-y-4">
          <div>
            <h2 className="text-sm font-bold text-slate-100">
              Backup, Restore &amp; Pemeliharaan Data
            </h2>
            <p className="mt-0.5 text-xs text-slate-400">
              Simpan cadangan file JSON sebelum membersihkan cache browser, atau impor data dari file backup dan Excel CSV.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <button
              type="button"
              onClick={onExportJSON}
              className="flex items-center justify-center gap-2 rounded-lg border border-slate-700 bg-[#1a2234] px-3.5 py-2.5 text-xs font-semibold text-slate-100 hover:bg-slate-800 whitespace-nowrap cursor-pointer"
            >
              <Download className="h-4 w-4 text-sky-400" />
              Export Backup (.json)
            </button>

            <button
              type="button"
              onClick={onOpenImportModal}
              className="flex items-center justify-center gap-2 rounded-lg border border-slate-700 bg-[#1a2234] px-3.5 py-2.5 text-xs font-semibold text-slate-100 hover:bg-slate-800 whitespace-nowrap cursor-pointer"
            >
              <Upload className="h-4 w-4 text-emerald-400" />
              Import Restore (.json)
            </button>

            <button
              type="button"
              onClick={onExportCSV}
              className="flex items-center justify-center gap-2 rounded-lg border border-slate-700 bg-[#1a2234] px-3.5 py-2.5 text-xs font-semibold text-slate-100 hover:bg-slate-800 whitespace-nowrap cursor-pointer"
            >
              <FileSpreadsheet className="h-4 w-4 text-emerald-400" />
              Export Excel (.csv)
            </button>

            <button
              type="button"
              onClick={onLoadDemo}
              className="flex items-center justify-center gap-2 rounded-lg border border-slate-700 bg-[#1a2234] px-3.5 py-2.5 text-xs font-semibold text-slate-100 hover:bg-slate-800 whitespace-nowrap cursor-pointer"
            >
              <RotateCcw className="h-4 w-4 text-amber-400" />
              Muat Data Contoh
            </button>
          </div>

          <div className="border-t border-slate-800 pt-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <span className="text-xs text-slate-400">
              Hapus seluruh entri jurnal dari penyimpanan browser saat ini.
            </span>
            <button
              type="button"
              onClick={onResetAll}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-red-500/40 bg-red-500/10 px-3.5 py-2 text-xs font-semibold text-red-300 hover:bg-red-500/20 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Reset Semua Data
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
