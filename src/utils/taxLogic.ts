import type {
  PtkpCode,
  TaxBracketLine,
  TaxMonthlyRow,
  TaxProfile,
  TaxReportResult,
  TradeEntry,
} from '../types/trading';
import { MONTH_NAMES_FULL, pad2 } from './tradingLogic';

export const TAX_PROFILE_STORAGE_KEY = 'xauusd_pro_tax_profile_v1';

export const DEFAULT_TAX_PROFILE: TaxProfile = {
  ptkpCode: 'TK/0',
  otherNetIncomeAnnual: 0,
  taxCreditPaid: 0,
};

export interface PtkpOption {
  code: PtkpCode;
  label: string;
  amount: number;
}

/**
 * PTKP sesuai PMK No. 101/PMK.010/2016 & UU No. 7 Tahun 2021 (UU HPP)
 */
export const PTKP_OPTIONS: PtkpOption[] = [
  { code: 'TK/0', label: 'TK/0 — Tidak Kawin, 0 Tanggungan', amount: 54_000_000 },
  { code: 'TK/1', label: 'TK/1 — Tidak Kawin, 1 Tanggungan', amount: 58_500_000 },
  { code: 'TK/2', label: 'TK/2 — Tidak Kawin, 2 Tanggungan', amount: 63_000_000 },
  { code: 'TK/3', label: 'TK/3 — Tidak Kawin, 3 Tanggungan', amount: 67_500_000 },
  { code: 'K/0', label: 'K/0 — Kawin, 0 Tanggungan', amount: 58_500_000 },
  { code: 'K/1', label: 'K/1 — Kawin, 1 Tanggungan', amount: 63_000_000 },
  { code: 'K/2', label: 'K/2 — Kawin, 2 Tanggungan', amount: 67_500_000 },
  { code: 'K/3', label: 'K/3 — Kawin, 3 Tanggungan', amount: 72_000_000 },
  { code: 'K/I/0', label: 'K/I/0 — Kawin (Penghasilan Istri Digabung), 0 Tanggungan', amount: 108_000_000 },
  { code: 'K/I/1', label: 'K/I/1 — Kawin (Penghasilan Istri Digabung), 1 Tanggungan', amount: 112_500_000 },
  { code: 'K/I/2', label: 'K/I/2 — Kawin (Penghasilan Istri Digabung), 2 Tanggungan', amount: 117_000_000 },
  { code: 'K/I/3', label: 'K/I/3 — Kawin (Penghasilan Istri Digabung), 3 Tanggungan', amount: 121_500_000 },
];

export function getPtkpOption(code: PtkpCode): PtkpOption {
  return PTKP_OPTIONS.find((opt) => opt.code === code) || PTKP_OPTIONS[0];
}

/**
 * Lapisan Tarif Progresif PPh Orang Pribadi — Pasal 17 ayat (1) huruf a UU HPP (UU No. 7 Tahun 2021)
 */
const UUHPP_BRACKETS: Array<{
  layer: number;
  label: string;
  ratePct: number;
  maxSpan: number | null;
}> = [
  { layer: 1, label: 'Lapisan 1 (Rp 0 – Rp 60 jt)', ratePct: 5, maxSpan: 60_000_000 },
  { layer: 2, label: 'Lapisan 2 (> Rp 60 jt – Rp 250 jt)', ratePct: 15, maxSpan: 190_000_000 },
  { layer: 3, label: 'Lapisan 3 (> Rp 250 jt – Rp 500 jt)', ratePct: 25, maxSpan: 250_000_000 },
  { layer: 4, label: 'Lapisan 4 (> Rp 500 jt – Rp 5 M)', ratePct: 30, maxSpan: 4_500_000_000 },
  { layer: 5, label: 'Lapisan 5 (Di atas Rp 5 Miliar)', ratePct: 35, maxSpan: null },
];

export function roundDownPkp(rawPkp: number): number {
  if (rawPkp <= 0) return 0;
  // Pasal 17 ayat (4) UU PPh: PKP dibulatkan ke bawah dalam ribuan penuh
  return Math.floor(rawPkp / 1000) * 1000;
}

export function calculateProgressivePph(pkpRounded: number): {
  brackets: TaxBracketLine[];
  totalTax: number;
} {
  let remaining = Math.max(0, pkpRounded);
  let totalTax = 0;

  const brackets: TaxBracketLine[] = UUHPP_BRACKETS.map((b) => {
    const taxableAmount =
      b.maxSpan === null ? remaining : Math.min(remaining, b.maxSpan);
    const taxAmount = Math.round((taxableAmount * b.ratePct) / 100);
    remaining = Math.max(0, remaining - taxableAmount);
    totalTax += taxAmount;
    return {
      layer: b.layer,
      label: b.label,
      ratePct: b.ratePct,
      maxSpan: b.maxSpan,
      taxableAmount,
      taxAmount,
    };
  });

  return { brackets, totalTax };
}

export function getAvailableTaxYears(
  trades: TradeEntry[],
  currentYear = new Date().getFullYear(),
): number[] {
  const yearSet = new Set<number>([currentYear]);
  for (const t of trades) {
    const y = Number(String(t.date || '').slice(0, 4));
    if (Number.isInteger(y) && y >= 2000 && y <= 2100) {
      yearSet.add(y);
    }
  }
  return [...yearSet].sort((a, b) => b - a);
}

export function calculateAnnualTaxReport(
  trades: TradeEntry[],
  year: number,
  profile: TaxProfile,
): TaxReportResult {
  const yearPrefix = `${year}-`;
  const yearTrades = trades.filter((t) => String(t.date || '').startsWith(yearPrefix));

  let tradingGrossProfit = 0;
  let tradingGrossLoss = 0;

  const monthlyBuckets = new Map<string, TradeEntry[]>();
  for (let m = 1; m <= 12; m++) {
    monthlyBuckets.set(`${year}-${pad2(m)}`, []);
  }

  for (const t of yearTrades) {
    const pnl = Number(t.pnl) || 0;
    if (pnl > 0) tradingGrossProfit += pnl;
    else if (pnl < 0) tradingGrossLoss += Math.abs(pnl);

    const mKey = t.date.slice(0, 7);
    if (monthlyBuckets.has(mKey)) {
      monthlyBuckets.get(mKey)!.push(t);
    }
  }

  const monthlyRows: TaxMonthlyRow[] = [];
  for (let m = 1; m <= 12; m++) {
    const mKey = `${year}-${pad2(m)}`;
    const list = monthlyBuckets.get(mKey) || [];
    let gp = 0;
    let gl = 0;
    for (const t of list) {
      const val = Number(t.pnl) || 0;
      if (val > 0) gp += val;
      else if (val < 0) gl += Math.abs(val);
    }
    monthlyRows.push({
      monthStr: mKey,
      monthName: MONTH_NAMES_FULL[m - 1],
      tradeCount: list.length,
      grossProfit: gp,
      grossLoss: gl,
      netPnL: gp - gl,
    });
  }

  const tradingNetPnL = tradingGrossProfit - tradingGrossLoss;
  const taxableTradingIncome = Math.max(0, tradingNetPnL);
  const otherNetIncomeAnnual = Math.max(0, Math.round(Number(profile.otherNetIncomeAnnual) || 0));
  const taxCreditPaid = Math.max(0, Math.round(Number(profile.taxCreditPaid) || 0));

  const ptkpOpt = getPtkpOption(profile.ptkpCode);
  const totalNetIncome = taxableTradingIncome + otherNetIncomeAnnual;

  const rawPkp = Math.max(0, totalNetIncome - ptkpOpt.amount);
  const pkpRounded = roundDownPkp(rawPkp);
  const { brackets, totalTax: totalTaxDue } = calculateProgressivePph(pkpRounded);

  // Incremental tax caused specifically by XAUUSD trading profit
  const pkpWithoutTrading = roundDownPkp(Math.max(0, otherNetIncomeAnnual - ptkpOpt.amount));
  const { totalTax: taxWithoutTrading } = calculateProgressivePph(pkpWithoutTrading);
  const incrementalTradingTax = Math.max(0, totalTaxDue - taxWithoutTrading);

  const taxPayable = Math.max(0, totalTaxDue - taxCreditPaid);
  const taxOverpaid = Math.max(0, taxCreditPaid - totalTaxDue);

  const effectiveRateOnNetPct =
    totalNetIncome > 0 ? (totalTaxDue / totalNetIncome) * 100 : 0;
  const effectiveRateOnTradingPct =
    taxableTradingIncome > 0 ? (incrementalTradingTax / taxableTradingIncome) * 100 : 0;

  let status: TaxReportResult['status'] = 'TAX_DUE';
  if (taxOverpaid > 0) {
    status = 'OVERPAID';
  } else if (totalNetIncome <= 0 && tradingNetPnL <= 0) {
    status = 'NO_PROFIT';
  } else if (pkpRounded <= 0 || totalTaxDue === 0) {
    status = 'BELOW_PTKP';
  } else if (taxPayable === 0) {
    status = 'BELOW_PTKP';
  }

  return {
    year,
    ptkpCode: ptkpOpt.code,
    ptkpLabel: ptkpOpt.label,
    ptkpAmount: ptkpOpt.amount,
    tradeCount: yearTrades.length,
    tradingGrossProfit,
    tradingGrossLoss,
    tradingNetPnL,
    taxableTradingIncome,
    otherNetIncomeAnnual,
    totalNetIncome,
    rawPkp,
    pkpRounded,
    brackets,
    totalTaxDue,
    incrementalTradingTax,
    taxCreditPaid,
    taxPayable,
    taxOverpaid,
    effectiveRateOnNetPct,
    effectiveRateOnTradingPct,
    monthlyInstallmentEstimate: Math.round(taxPayable / 12),
    netIncomeAfterTax: Math.max(0, totalNetIncome - totalTaxDue),
    status,
    monthlyRows,
  };
}
