import { AlertTriangle, ShieldAlert, ShieldCheck, SlidersHorizontal } from 'lucide-react';
import type { MonthlyRiskEvaluation } from '../types/trading';
import { formatIDR, formatMonthID } from '../utils/tradingLogic';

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
  const isExceeded = risk.status === 'EXCEEDED';
  const isApproaching = risk.status === 'APPROACHING';
  const monthLabel = formatMonthID(risk.monthStr);

  const containerStyle = isExceeded
    ? 'border-red-500/70 bg-gradient-to-br from-red-950/60 via-[#111827] to-[#111827]'
    : isApproaching
      ? 'border-orange-500/60 bg-gradient-to-br from-orange-950/50 via-[#111827] to-[#111827]'
      : 'border-emerald-500/35 bg-gradient-to-br from-emerald-950/35 via-[#111827] to-[#111827]';

  const iconBoxStyle = isExceeded
    ? 'bg-red-500/15 text-red-400 border-red-500/30'
    : isApproaching
      ? 'bg-orange-500/15 text-orange-400 border-orange-500/30'
      : 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30';

  const barColor = isExceeded
    ? 'bg-red-500'
    : isApproaching
      ? 'bg-gradient-to-r from-amber-500 to-orange-500'
      : 'bg-emerald-500';

  const statusLabel = isExceeded
    ? `Bahaya · Batas Loss ${monthLabel} Terlampaui`
    : isApproaching
      ? `Peringatan · Mendekati Batas Loss ${monthLabel}`
      : `Status Risiko ${monthLabel} · Aman`;

  const statusTextClass = isExceeded
    ? 'text-red-300'
    : isApproaching
      ? 'text-orange-300'
      : 'text-emerald-300';

  const headline = isExceeded
    ? `STOP TRADING! Batas Loss ${monthLabel} Sudah Terlampaui`
    : isApproaching
      ? `Hati-hati! Kerugian ${monthLabel} Hampir Menyentuh Batas Maksimal`
      : risk.netPnL > 0
        ? `Performa Positif — Net Profit ${monthLabel} ${formatIDR(risk.netPnL, true)}`
        : `Kerugian ${monthLabel} Masih Dalam Batas Aman`;

  const description = isExceeded
    ? `Kerugian bulan ${monthLabel} sudah mencapai ${formatIDR(risk.usedLoss)} (${risk.pctUsed.toFixed(1)}% dari batas ${formatIDR(risk.limit)}). Tutup platform trading Anda hingga bulan depan untuk menjaga modal.`
    : isApproaching
      ? `Anda sudah menggunakan ${risk.pctUsed.toFixed(1)}% dari batas loss ${monthLabel} (${formatIDR(risk.usedLoss)} dari ${formatIDR(risk.limit)}). Sisa toleransi hanya ${formatIDR(risk.remaining)}. Kecilkan lot atau berhenti trading sementara!`
      : `Anda masih memiliki sisa toleransi loss sebesar ${formatIDR(risk.remaining)} untuk bulan ${monthLabel}. Tetap patuhi trading plan XAUUSD Anda.`;

  const clampedPct = Math.min(100, Math.max(0, risk.pctUsed));

  return (
    <section
      aria-label="Status Proteksi Batas Loss Bulanan"
      data-testid="risk-banner"
      data-risk-status={risk.status}
      className={`rounded-xl border p-5 transition-colors duration-200 ${containerStyle}`}
    >
      <div className="flex flex-col gap-4 xl:flex-row xl:items-start xl:justify-between">
        <div className="flex items-start gap-3.5 min-w-0 xl:max-w-[440px]">
          <div
            className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border ${iconBoxStyle}`}
            aria-hidden="true"
          >
            {isExceeded ? (
              <ShieldAlert className="h-5 w-5" />
            ) : isApproaching ? (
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
                  risk.remaining === 0
                    ? 'text-red-400'
                    : isApproaching
                      ? 'text-amber-300'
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
          className="h-2.5 w-full overflow-hidden rounded-md bg-slate-950/80 border border-slate-800"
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
            Terpakai: {risk.pctUsed.toFixed(1)}% · Ambang Peringatan: {risk.warningThresholdPct}%
          </span>
        </div>

        <div
          data-testid="risk-discipline-quote"
          className={`mt-3 rounded-lg border px-3.5 py-2.5 text-xs font-medium leading-relaxed ${
            isExceeded
              ? 'border-red-500/35 bg-red-950/40 text-red-200'
              : isApproaching
                ? 'border-orange-500/35 bg-orange-950/35 text-orange-200'
                : 'border-emerald-500/25 bg-emerald-950/25 text-emerald-200'
          }`}
        >
          <span className="font-bold text-amber-300">Pengingat Disiplin:</span>{' '}
          Jaga risiko Anda — ingat, cari uang itu susah. Tetap disiplin mengikuti trading plan, batasi lot, dan berhenti sejenak jika emosi mulai tidak tenang.
        </div>
      </div>
    </section>
  );
}
