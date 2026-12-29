import { AlertTriangle, ShieldAlert, ShieldCheck, SlidersHorizontal } from 'lucide-react';
import type { MonthlyRiskEvaluation } from '../types/trading';
import {
  LOSS_RED_THRESHOLD_PCT,
  LOSS_YELLOW_THRESHOLD_PCT,
  WEEKLY_LOSS_RED_COUNT,
  WEEKLY_LOSS_YELLOW_COUNT,
  formatDateID,
  formatIDR,
  formatMonthID,
} from '../utils/tradingLogic';

interface RiskBannerProps {
  risk: MonthlyRiskEvaluation;
  recapNetPnL: number;
  recapLabel: string;
  onOpenSettings: () => void;
}

export function RiskBanner({
  risk,
  recapNetPnL,
  recapLabel,
  onOpenSettings,
}: RiskBannerProps) {
  const isRed = risk.alertLevel === 'RED';
  const isYellow = risk.alertLevel === 'YELLOW';
  const monthLabel = formatMonthID(risk.monthStr);
  const prevMonthLabel = formatMonthID(risk.prevMonthStr);

  const containerStyle = isRed
    ? 'border-red-500/75 bg-gradient-to-br from-red-950/65 via-[#111827] to-[#111827]'
    : isYellow
      ? 'border-yellow-400/70 bg-gradient-to-br from-yellow-950/45 via-[#111827] to-[#111827]'
      : 'border-emerald-500/35 bg-gradient-to-br from-emerald-950/35 via-[#111827] to-[#111827]';

  const disciplineStyle = isRed
    ? 'border-red-500/45 bg-red-950/50 text-red-100'
    : isYellow
      ? 'border-yellow-400/45 bg-yellow-950/35 text-yellow-100'
      : 'border-emerald-500/30 bg-emerald-950/30 text-emerald-100';

  const iconBoxStyle = isRed
    ? 'bg-red-500/15 text-red-400 border-red-500/35'
    : isYellow
      ? 'bg-yellow-400/15 text-yellow-300 border-yellow-400/40'
      : 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30';

  const barColor = isRed
    ? 'bg-red-500'
    : isYellow
      ? 'bg-yellow-400'
      : 'bg-emerald-500';

  const statusTextClass = isRed
    ? 'text-red-300'
    : isYellow
      ? 'text-yellow-300'
      : 'text-emerald-300';

  const statusLabel = (() => {
    switch (risk.primaryReason) {
      case 'LOSS_EXCEEDED_100':
        return `Peringatan Merah · Batas Loss ${monthLabel} Terlampaui (100%+)`;
      case 'LOSS_60_RED':
        return `Peringatan Merah · Loss Menggerus ≥ ${LOSS_RED_THRESHOLD_PCT}% Batas ${monthLabel}`;
      case 'PROFIT_1TO1_RED':
        return `Peringatan Merah · Profit 1:1 Turun & ${risk.lossesBelowProfit1to1}x Loss`;
      case 'WEEKLY_LOSS_4_RED':
        return `Peringatan Merah · Loss Mingguan ${risk.weeklyLossCount}x (≥ ${WEEKLY_LOSS_RED_COUNT}x)`;
      case 'LOSS_40_YELLOW':
        return `Peringatan Kuning · Loss Menggerus ≥ ${LOSS_YELLOW_THRESHOLD_PCT}% Batas ${monthLabel}`;
      case 'PROFIT_1TO1_CAUTION':
        return 'Peringatan Kuning · Profit 1:1 Turun & 1x Loss';
      case 'PROFIT_1TO1_RETURNED_YELLOW':
        return 'Peringatan Kuning · Profit > 1:1 Kembali ke 1:1';
      case 'WEEKLY_LOSS_3_YELLOW':
        return `Peringatan Kuning · Loss Mingguan ${risk.weeklyLossCount}x`;
      case 'PREV_MONTH_LOSS_EXCEEDED_YELLOW':
        return `Peringatan Ringan · Bulan Kemarin (${prevMonthLabel}) Minus`;
      case 'CUSTOM_THRESHOLD_YELLOW':
        return `Peringatan Kuning · Mendekati Batas Loss ${monthLabel}`;
      default:
        return risk.isAboveProfit1to1Now
          ? `Status Risiko ${monthLabel} · Aman (Profit > 1:1)`
          : risk.hasReachedProfit1to1
            ? `Status Risiko ${monthLabel} · Aman (Profit 1:1 Tercapai)`
            : `Status Risiko ${monthLabel} · Aman`;
    }
  })();

  const headline = (() => {
    switch (risk.primaryReason) {
      case 'LOSS_EXCEEDED_100':
        return `STOP TRADING! Batas Loss ${monthLabel} Sudah Terlampaui`;
      case 'LOSS_60_RED':
        return `BAHAYA! Loss Sudah Menggerus ${risk.pctUsed.toFixed(1)}% dari Batas Maksimal`;
      case 'PROFIT_1TO1_RED':
        return `STOP TRADING! Profit Turun di Bawah 1:1 & ${risk.lossesBelowProfit1to1}x Loss`;
      case 'WEEKLY_LOSS_4_RED':
        return `STOP TRADING! Sudah Loss ${risk.weeklyLossCount}x Minggu Ini`;
      case 'LOSS_40_YELLOW':
        return `Hati-hati! Loss Sudah Menggerus ${risk.pctUsed.toFixed(1)}% dari Batas Maksimal`;
      case 'PROFIT_1TO1_CAUTION':
        return 'Hati-hati! Profit Turun di Bawah 1:1 (1x Loss)';
      case 'PROFIT_1TO1_RETURNED_YELLOW':
        return 'Hati-hati! Profit > 1:1 Kembali Menyentuh 1:1';
      case 'WEEKLY_LOSS_3_YELLOW':
        return `Hati-hati! Sudah Loss ${risk.weeklyLossCount}x Minggu Ini`;
      case 'PREV_MONTH_LOSS_EXCEEDED_YELLOW':
        return `Lebih Berhati-hati di ${monthLabel}! Bulan Kemarin Minus`;
      case 'CUSTOM_THRESHOLD_YELLOW':
        return `Hati-hati! Kerugian ${monthLabel} Mencapai ${risk.pctUsed.toFixed(1)}%`;
      default:
        return risk.isAboveProfit1to1Now
          ? `Profit Di Atas 1:1 — Pertahankan Disiplin ${monthLabel}`
          : risk.hasReachedProfit1to1
            ? `Profit 1:1 Tercapai — Pertahankan Disiplin ${monthLabel}`
            : risk.netPnL > 0
              ? `Performa Positif — Net Profit ${monthLabel} ${formatIDR(risk.netPnL, true)}`
              : `Kerugian ${monthLabel} Masih Dalam Batas Aman`;
    }
  })();

  const description = (() => {
    switch (risk.primaryReason) {
      case 'LOSS_EXCEEDED_100':
        return `Kerugian bulan ${monthLabel} sudah mencapai ${formatIDR(risk.usedLoss)} (${risk.pctUsed.toFixed(1)}% dari batas ${formatIDR(risk.limit)}). Tutup platform trading Anda hingga bulan depan untuk menjaga modal.`;
      case 'LOSS_60_RED':
        return `Loss ${monthLabel} telah menggerus ${formatIDR(risk.usedLoss)} dari batas maksimal ${formatIDR(risk.limit)} (${risk.pctUsed.toFixed(1)}%, melewati ambang merah ${LOSS_RED_THRESHOLD_PCT}%). Sisa toleransi hanya ${formatIDR(risk.remaining)}. Segera hentikan trading atau turunkan risiko drastis!`;
      case 'PROFIT_1TO1_RED':
        return `Anda sempat mencapai target profit 1:1 (${formatIDR(risk.profit1to1Target)}) pada ${risk.profit1to1ReachedDate ? formatDateID(risk.profit1to1ReachedDate) : monthLabel}, lalu turun di bawah 1:1 dan terkena ${risk.lossesBelowProfit1to1}x loss. Segera amankan sisa profit dan berhenti trading sementara!`;
      case 'WEEKLY_LOSS_4_RED':
        return `Tercatat ${risk.weeklyLossCount}x transaksi loss pada minggu ${formatDateID(risk.weeklyStartDate)} – ${formatDateID(risk.weeklyEndDate)} (ambang merah ${WEEKLY_LOSS_RED_COUNT}x). Segera berhenti trading minggu ini untuk evaluasi dan menjaga modal!`;
      case 'LOSS_40_YELLOW':
        return `Loss ${monthLabel} telah menggerus ${formatIDR(risk.usedLoss)} dari batas maksimal ${formatIDR(risk.limit)} (${risk.pctUsed.toFixed(1)}%, melewati ambang kuning ${LOSS_YELLOW_THRESHOLD_PCT}%). Sisa toleransi ${formatIDR(risk.remaining)}. Di 60% (${formatIDR(risk.limit * 0.6)}) peringatan merah otomatis aktif.`;
      case 'PROFIT_1TO1_CAUTION':
        return `Setelah mencapai profit 1:1 (${formatIDR(risk.profit1to1Target)}), net profit turun di bawah 1:1 akibat 1x loss. Tradinglah lebih selektif dan tenang — 1x loss lagi di bawah 1:1 memicu peringatan merah otomatis.`;
      case 'PROFIT_1TO1_RETURNED_YELLOW':
        return `Net profit Anda sempat melampaui 1:1 (puncak ${formatIDR(risk.peakNetPnL, true)}) lalu kembali lagi ke level 1:1 (${formatIDR(risk.profit1to1Target)}). Evaluasi dan amankan profit Anda agar tidak tergerus lebih dalam!`;
      case 'WEEKLY_LOSS_3_YELLOW':
        return `Tercatat ${risk.weeklyLossCount}x transaksi loss pada minggu ${formatDateID(risk.weeklyStartDate)} – ${formatDateID(risk.weeklyEndDate)}. Hati-hati, 1x loss lagi minggu ini akan memicu peringatan merah otomatis (${WEEKLY_LOSS_RED_COUNT}x).`;
      case 'PREV_MONTH_LOSS_EXCEEDED_YELLOW':
        return `Total P&L bersih bulan kemarin (${prevMonthLabel}) ditutup minus sebesar ${formatIDR(risk.prevMonthNetPnL)}. Di bulan ${monthLabel} ini, harap lebih berhati-hati: kurangi ukuran lot, pilih setup terbaik saja, dan tetap disiplin pada rencana trading!`;
      case 'CUSTOM_THRESHOLD_YELLOW':
        return `Anda sudah menggunakan ${risk.pctUsed.toFixed(1)}% dari batas loss ${monthLabel} (${formatIDR(risk.usedLoss)} dari ${formatIDR(risk.limit)}). Sisa toleransi ${formatIDR(risk.remaining)}.`;
      default:
        return risk.isAboveProfit1to1Now
          ? `Net profit saat ini (${formatIDR(risk.netPnL, true)}) masih berada di atas target 1:1 (${formatIDR(risk.profit1to1Target)}). Peringatan kuning otomatis muncul jika kembali ke 1:1.`
          : risk.hasReachedProfit1to1
            ? `Target profit 1:1 (${formatIDR(risk.profit1to1Target)}) sudah tercapai. Jika turun di bawah 1:1: 1x loss Kuning, 2x loss Merah.`
            : `Anda masih memiliki sisa toleransi loss sebesar ${formatIDR(risk.remaining)} untuk bulan ${monthLabel}. Target Profit 1:1 berada di +${formatIDR(risk.profit1to1Target)}.`;
    }
  })();

  const secondaryNote = (() => {
    const notes: string[] = [];
    if (
      risk.primaryReason !== 'PROFIT_1TO1_RED' &&
      risk.triggerReasons.includes('PROFIT_1TO1_RED')
    ) {
      notes.push(`Profit turun di bawah 1:1 & ${risk.lossesBelowProfit1to1}x loss (Merah)`);
    } else if (
      risk.primaryReason !== 'PROFIT_1TO1_CAUTION' &&
      risk.triggerReasons.includes('PROFIT_1TO1_CAUTION')
    ) {
      notes.push('Profit turun di bawah 1:1 & 1x loss (Kuning)');
    } else if (
      risk.primaryReason !== 'PROFIT_1TO1_RETURNED_YELLOW' &&
      risk.triggerReasons.includes('PROFIT_1TO1_RETURNED_YELLOW')
    ) {
      notes.push('Profit > 1:1 kembali ke level 1:1 (Kuning)');
    }
    if (
      risk.primaryReason !== 'WEEKLY_LOSS_4_RED' &&
      risk.triggerReasons.includes('WEEKLY_LOSS_4_RED')
    ) {
      notes.push(`Loss mingguan ${risk.weeklyLossCount}x (Merah ≥ ${WEEKLY_LOSS_RED_COUNT}x)`);
    } else if (
      risk.primaryReason !== 'WEEKLY_LOSS_3_YELLOW' &&
      risk.triggerReasons.includes('WEEKLY_LOSS_3_YELLOW')
    ) {
      notes.push(`Loss mingguan ${risk.weeklyLossCount}x (Kuning ≥ ${WEEKLY_LOSS_YELLOW_COUNT}x)`);
    }
    if (
      risk.primaryReason !== 'LOSS_60_RED' &&
      risk.triggerReasons.includes('LOSS_60_RED')
    ) {
      notes.push(`Loss sudah menggerus ${risk.pctUsed.toFixed(1)}% (Merah ≥ 60%)`);
    } else if (
      risk.primaryReason !== 'LOSS_40_YELLOW' &&
      risk.triggerReasons.includes('LOSS_40_YELLOW')
    ) {
      notes.push(`Loss sudah menggerus ${risk.pctUsed.toFixed(1)}% (Kuning ≥ 40%)`);
    }
    return notes.join(' · ');
  })();

  const clampedPct = Math.min(100, Math.max(0, risk.pctUsed));

  return (
    <section
      aria-label="Status Proteksi Batas Loss Bulanan"
      data-testid="risk-banner"
      data-risk-status={risk.status}
      data-risk-alert-level={risk.alertLevel}
      data-risk-reason={risk.primaryReason}
      className={`rounded-xl border p-5 transition-colors duration-200 ${containerStyle}`}
    >
      <div
        data-testid="risk-discipline-quote"
        className={`mb-4 rounded-lg border px-3.5 py-2.5 text-xs sm:text-sm font-medium leading-relaxed ${disciplineStyle}`}
      >
        <span className="font-bold text-amber-300">Pengingat Disiplin:</span>{' '}
        Jaga risiko Anda — ingat, cari uang itu susah. Tetap disiplin mengikuti trading plan, batasi lot, dan berhenti sejenak jika emosi mulai tidak tenang.
      </div>

      {risk.prevMonthExceededLimit && risk.primaryReason !== 'PREV_MONTH_LOSS_EXCEEDED_YELLOW' && (
        <div
          data-testid="risk-prev-month-reminder"
          className="mb-4 rounded-lg border border-yellow-400/55 bg-yellow-950/40 px-3.5 py-2.5 text-xs sm:text-sm font-medium leading-relaxed text-yellow-100"
        >
          <span className="font-bold text-yellow-300">Peringatan Ringan ({prevMonthLabel}):</span>{' '}
          Total P&amp;L bersih bulan kemarin minus ({formatIDR(risk.prevMonthNetPnL)}). Harap lebih berhati-hati dan disiplin di {monthLabel}!
        </div>
      )}

      <div className="flex flex-col gap-4 xl:flex-row xl:items-start xl:justify-between">
        <div className="flex items-start gap-3.5 min-w-0 xl:max-w-[460px]">
          <div
            className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border ${iconBoxStyle}`}
            aria-hidden="true"
          >
            {isRed ? (
              <ShieldAlert className="h-5 w-5" />
            ) : isYellow ? (
              <AlertTriangle className="h-5 w-5" />
            ) : (
              <ShieldCheck className="h-5 w-5" />
            )}
          </div>
          <div className="min-w-0">
            <p className={`text-xs font-semibold tracking-wide ${statusTextClass}`}>
              {statusLabel}
            </p>
            <h2 className="mt-0.5 text-base font-bold text-slate-50 sm:text-lg [text-wrap:balance]">
              {headline}
            </h2>
            <p className="mt-1 text-sm text-slate-300 leading-relaxed">{description}</p>
            {secondaryNote && (
              <p className="mt-1.5 text-xs font-semibold text-amber-300">
                Peringatan tambahan: {secondaryNote}
              </p>
            )}
          </div>
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between xl:justify-end xl:gap-5 shrink-0">
          <div className="grid grid-cols-2 gap-x-5 gap-y-3 sm:grid-cols-4 xl:flex xl:items-center xl:gap-5">
            <div className="xl:text-right">
              <div className="text-xs text-slate-400">Total P&amp;L Bersih</div>
              <div
                data-testid="risk-recap-pnl"
                className={`font-mono-num text-base font-bold whitespace-nowrap ${
                  recapNetPnL > 0
                    ? 'text-emerald-400'
                    : recapNetPnL < 0
                      ? 'text-red-400'
                      : 'text-slate-100'
                }`}
              >
                {formatIDR(recapNetPnL, recapNetPnL > 0)}
              </div>
            </div>

            <div className="xl:text-right">
              <div className="text-xs text-slate-400">
                {risk.lossCalcMode === 'gross' ? 'Gross Loss' : 'Net Loss'}
              </div>
              <div
                data-testid="risk-used-val"
                className={`font-mono-num text-base font-bold whitespace-nowrap ${
                  risk.usedLoss > 0 ? 'text-red-400' : 'text-emerald-400'
                }`}
              >
                {formatIDR(risk.usedLoss)}
              </div>
            </div>

            <div className="xl:text-right">
              <div className="text-xs text-slate-400">Batas Max / Bulan</div>
              <div
                data-testid="risk-limit-val"
                className="font-mono-num text-base font-bold text-amber-400 whitespace-nowrap"
              >
                {formatIDR(risk.limit)}
              </div>
            </div>

            <div className="xl:text-right">
              <div className="text-xs text-slate-400">Sisa Toleransi</div>
              <div
                className={`font-mono-num text-base font-bold whitespace-nowrap ${
                  risk.remaining === 0 || isRed
                    ? 'text-red-400'
                    : isYellow
                      ? 'text-yellow-300'
                      : 'text-emerald-400'
                }`}
              >
                {formatIDR(risk.remaining)}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onOpenSettings}
            className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-700 bg-[#1a2234] px-3.5 py-2 text-xs font-semibold text-slate-100 hover:border-amber-500/60 hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer self-start sm:self-center"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            Atur Batas
          </button>
        </div>
      </div>

      <div className="mt-4">
        <div
          className="relative h-2.5 w-full overflow-hidden rounded-md bg-slate-950/80 border border-slate-800"
          role="progressbar"
          aria-valuenow={Math.round(clampedPct)}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="Persentase batas loss bulanan terpakai"
        >
          <div
            className={`h-full transition-all duration-300 ${barColor}`}
            style={{ width: `${clampedPct.toFixed(1)}%` }}
          />
          <span
            aria-hidden="true"
            title="Ambang Peringatan Kuning 40%"
            className="pointer-events-none absolute inset-y-0 w-px bg-yellow-300/80"
            style={{ left: `${LOSS_YELLOW_THRESHOLD_PCT}%` }}
          />
          <span
            aria-hidden="true"
            title="Ambang Peringatan Merah 60%"
            className="pointer-events-none absolute inset-y-0 w-px bg-red-400/90"
            style={{ left: `${LOSS_RED_THRESHOLD_PCT}%` }}
          />
        </div>

        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
          <span>
            Pengawasan: <strong className="text-slate-200">{monthLabel}</strong> · Rekap ({recapLabel}):{' '}
            <span
              className={`font-mono-num font-semibold ${
                recapNetPnL > 0
                  ? 'text-emerald-400'
                  : recapNetPnL < 0
                    ? 'text-red-400'
                    : 'text-slate-200'
              }`}
            >
              {formatIDR(recapNetPnL, recapNetPnL > 0)}
            </span>{' '}
            · {risk.lossCalcMode === 'gross' ? 'Mode Gross Loss' : 'Mode Net Loss'}
          </span>
          <span className="font-mono-num font-semibold text-slate-300">
            Terpakai: {risk.pctUsed.toFixed(1)}% · Kuning: 40% · Merah: 60%
          </span>
        </div>

        <div
          data-testid="risk-profit1to1-status"
          className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400"
        >
          <span>
            Proteksi Profit 1:1 (+{formatIDR(risk.profit1to1Target)}):{' '}
            {risk.isAboveProfit1to1Now ? (
              <strong className="text-emerald-300">
                Di atas 1:1 (puncak: {formatIDR(risk.peakNetPnL, true)})
              </strong>
            ) : risk.hasReturnedToProfit1to1 && risk.lossesBelowProfit1to1 === 0 ? (
              <strong className="text-yellow-300">
                Kembali ke 1:1 (puncak: {formatIDR(risk.peakNetPnL, true)})
              </strong>
            ) : risk.hasReachedProfit1to1 ? (
              <strong
                className={
                  risk.netPnL < risk.limit && risk.lossesBelowProfit1to1 >= 2
                    ? 'text-red-300'
                    : risk.netPnL < risk.limit && risk.lossesBelowProfit1to1 === 1
                      ? 'text-yellow-300'
                      : 'text-emerald-300'
                }
              >
                {risk.netPnL < risk.limit
                  ? `Turun di bawah 1:1 · ${risk.lossesBelowProfit1to1}x loss`
                  : 'Tercapai tepat 1:1'}
              </strong>
            ) : (
              <span className="text-slate-300">
                Belum tercapai (puncak: {formatIDR(risk.peakNetPnL, risk.peakNetPnL > 0)})
              </span>
            )}
          </span>
          <span
            data-testid="risk-weekly-loss-status"
            className="font-mono-num text-slate-300"
          >
            Loss Minggu Ini:{' '}
            <strong
              className={
                risk.weeklyLossCount >= WEEKLY_LOSS_RED_COUNT
                  ? 'text-red-300'
                  : risk.weeklyLossCount >= WEEKLY_LOSS_YELLOW_COUNT
                    ? 'text-yellow-300'
                    : 'text-emerald-300'
              }
            >
              {risk.weeklyLossCount}x
            </strong>{' '}
            (Kuning {WEEKLY_LOSS_YELLOW_COUNT}x · Merah {WEEKLY_LOSS_RED_COUNT}x)
          </span>
        </div>
      </div>
    </section>
  );
}
