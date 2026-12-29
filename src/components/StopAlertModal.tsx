import { ShieldAlert, X } from 'lucide-react';
import type { MonthlyRiskEvaluation } from '../types/trading';
import { formatDateID, formatIDR, formatMonthID } from '../utils/tradingLogic';

interface StopAlertModalProps {
  open: boolean;
  risk: MonthlyRiskEvaluation;
  onClose: () => void;
}

export function StopAlertModal({ open, risk, onClose }: StopAlertModalProps) {
  if (!open) return null;

  const isProfit1to1Red = risk.primaryReason === 'PROFIT_1TO1_RED';
  const isWeeklyLossRed = risk.primaryReason === 'WEEKLY_LOSS_4_RED';
  const isLoss60Red = risk.primaryReason === 'LOSS_60_RED';

  const modalTitle = isProfit1to1Red
    ? 'PERINGATAN MERAH: AMANKAN PROFIT 1:1!'
    : isWeeklyLossRed
      ? 'PERINGATAN MERAH: LOSS MINGGUAN MAKSIMAL!'
      : isLoss60Red
        ? 'PERINGATAN MERAH: LOSS MENCAPAI 60%!'
        : 'PERINGATAN KERAS: STOP TRADING!';

  const modalSubtitle = isProfit1to1Red
    ? `Profit Turun di Bawah 1:1 & Terkena ${risk.lossesBelowProfit1to1}x Loss!`
    : isWeeklyLossRed
      ? `Sudah Terjadi ${risk.weeklyLossCount}x Loss pada Minggu Ini!`
      : isLoss60Red
        ? `Loss Sudah Menggerus ${risk.pctUsed.toFixed(1)}% dari Batas Maksimal Bulanan!`
        : 'Batas Loss Maksimal Bulan Ini Telah Tercapai / Terlampaui!';

  const modalBody = isProfit1to1Red ? (
    <>
      Anda sempat mencapai target profit 1:1 sebesar{' '}
      <span className="font-mono-num font-bold text-emerald-300">{formatIDR(risk.profit1to1Target)}</span> pada{' '}
      <span className="font-semibold">{formatMonthID(risk.monthStr)}</span>, namun turun di bawah 1:1 dan sudah mengalami{' '}
      <span className="font-mono-num font-bold text-red-300">{risk.lossesBelowProfit1to1}x loss</span>. Segera berhenti trading sementara untuk mengamankan profit yang sudah didapat!
    </>
  ) : isWeeklyLossRed ? (
    <>
      Tercatat <span className="font-mono-num font-bold text-red-300">{risk.weeklyLossCount}x transaksi loss</span> pada minggu{' '}
      <span className="font-semibold">{formatDateID(risk.weeklyStartDate)} – {formatDateID(risk.weeklyEndDate)}</span>.
      Sesuai aturan disiplin mingguan (kuning 3x, merah 4x), segera hentikan trading minggu ini untuk evaluasi!
    </>
  ) : isLoss60Red ? (
    <>
      Kerugian Anda pada <span className="font-semibold">{formatMonthID(risk.monthStr)}</span> telah menggerus{' '}
      <span className="font-mono-num font-bold text-red-300">{formatIDR(risk.usedLoss)}</span> ({risk.pctUsed.toFixed(1)}% dari batas maksimal{' '}
      <span className="font-mono-num font-bold text-amber-300">{formatIDR(risk.limit)}</span>). Sisa toleransi tinggal{' '}
      <span className="font-mono-num font-bold text-red-300">{formatIDR(risk.remaining)}</span>. Hentikan entry XAUUSD untuk evaluasi dan menjaga modal!
    </>
  ) : (
    <>
      Kerugian Anda pada <span className="font-semibold">{formatMonthID(risk.monthStr)}</span> telah mencapai{' '}
      <span className="font-mono-num font-bold text-red-300">{formatIDR(risk.usedLoss)}</span> ({risk.pctUsed.toFixed(1)}% dari batas maksimal{' '}
      <span className="font-mono-num font-bold text-amber-300">{formatIDR(risk.limit)}</span>). Segera hentikan seluruh aktivitas trading XAUUSD bulan ini untuk menyelamatkan modal Anda.
    </>
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 backdrop-blur-sm p-4"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="stop-alert-title"
      data-testid="stop-alert-modal"
      data-alert-reason={risk.primaryReason}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-lg rounded-xl border-2 border-red-500 bg-[#111827] shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between border-b border-red-500/40 bg-red-950/60 px-5 py-4">
          <div className="flex items-center gap-2.5 text-red-200">
            <ShieldAlert className="h-5 w-5 text-red-400" />
            <h2 id="stop-alert-title" className="text-base font-extrabold tracking-tight">
              {modalTitle}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup peringatan merah"
            className="rounded-md p-1 text-red-200/80 hover:bg-red-900/50 hover:text-white cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-4 p-5">
          <p className="text-base font-bold text-red-200">
            {modalSubtitle}
          </p>
          <p className="text-sm text-slate-200 leading-relaxed">
            {modalBody}
          </p>

          <div className="grid grid-cols-2 gap-3 rounded-lg border border-red-500/35 bg-[#090d16] p-3.5">
            {isProfit1to1Red ? (
              <>
                <div>
                  <div className="text-xs text-slate-400">Net P&amp;L Bulan Ini</div>
                  <div
                    className={`font-mono-num text-lg font-bold ${
                      risk.netPnL >= 0 ? 'text-emerald-400' : 'text-red-400'
                    }`}
                  >
                    {formatIDR(risk.netPnL, risk.netPnL > 0)}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-slate-400">Loss di Bawah 1:1</div>
                  <div className="font-mono-num text-lg font-bold text-red-400">
                    {risk.lossesBelowProfit1to1}x Loss
                  </div>
                </div>
              </>
            ) : isWeeklyLossRed ? (
              <>
                <div>
                  <div className="text-xs text-slate-400">Jumlah Loss Minggu Ini</div>
                  <div className="font-mono-num text-lg font-bold text-red-400">
                    {risk.weeklyLossCount}x Loss
                  </div>
                </div>
                <div>
                  <div className="text-xs text-slate-400">Batas Merah Mingguan</div>
                  <div className="font-mono-num text-lg font-bold text-amber-400">
                    4x Loss / Minggu
                  </div>
                </div>
              </>
            ) : (
              <>
                <div>
                  <div className="text-xs text-slate-400">Loss Terakumulasi</div>
                  <div className="font-mono-num text-lg font-bold text-red-400">
                    {formatIDR(risk.usedLoss)}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-slate-400">Batas Loss Bulanan</div>
                  <div className="font-mono-num text-lg font-bold text-amber-400">
                    {formatIDR(risk.limit)}
                  </div>
                </div>
              </>
            )}
          </div>

          <ul className="list-disc space-y-1.5 pl-5 text-xs text-slate-300">
            <li>Ingat, cari uang itu susah — jaga modal dan tetap disiplin pada batas yang Anda buat sendiri.</li>
            <li>Jangan menaikkan lot untuk mengejar balik modal (Revenge Trade).</li>
            <li>Evaluasi kembali jurnal log bulan ini dan kembali trading saat kondisi benar-benar tenang.</li>
          </ul>
        </div>

        <div className="flex justify-end border-t border-slate-800 bg-[#0d1320] px-5 py-3.5">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-red-500/60 bg-red-600 px-4 py-2 text-xs font-bold text-white hover:bg-red-500 cursor-pointer"
          >
            Saya Mengerti &amp; Akan Berhenti Trading
          </button>
        </div>
      </div>
    </div>
  );
}
