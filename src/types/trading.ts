export type TradeDirection = 'BUY' | 'SELL';
export type MarketSession = 'Asia' | 'London' | 'New York' | 'Overlap';
export type TradeSetup = 'Breakout' | 'Supply & Demand';
export type PeriodType = 'monthly' | 'custom' | 'all';
export type LossCalcMode = 'net' | 'gross';
export type RiskStatus = 'SAFE' | 'APPROACHING' | 'EXCEEDED';
export type RiskAlertLevel = 'NONE' | 'YELLOW' | 'RED';
export type RiskTriggerReason =
  | 'SAFE'
  | 'CUSTOM_THRESHOLD_YELLOW'
  | 'PREV_MONTH_LOSS_EXCEEDED_YELLOW'
  | 'WEEKLY_LOSS_3_YELLOW'
  | 'PROFIT_1TO1_RETURNED_YELLOW'
  | 'PROFIT_1TO1_CAUTION'
  | 'LOSS_40_YELLOW'
  | 'WEEKLY_LOSS_4_RED'
  | 'PROFIT_1TO1_RED'
  | 'LOSS_60_RED'
  | 'LOSS_EXCEEDED_100';
export type TradeOutcome = 'PROFIT' | 'LOSS' | 'BEP';

export interface TradeEntry {
  id: string;
  pair: 'XAUUSD';
  date: string; // YYYY-MM-DD (local date)
  time: string; // HH:mm
  direction: TradeDirection;
  lot: number;
  session: MarketSession;
  entry: number | null;
  exit: number | null;
  pnl: number; // IDR (positive = profit, negative = loss, 0 = BEP)
  setup: string;
  emotion: string;
  notes: string;
}

export interface RiskSettings {
  monthlyLossLimit: number; // IDR
  warningThresholdPct: number; // 30..95 (%)
  lossCalcMode: LossCalcMode;
  initialCapital: number; // optional IDR for ROI calculation
}

export interface AppState {
  isDemoData: boolean;
  settings: RiskSettings;
  trades: TradeEntry[];
}

export interface MonthlyRiskEvaluation {
  monthStr: string;
  netPnL: number;
  grossLoss: number;
  grossProfit: number;
  usedLoss: number;
  limit: number;
  pctUsed: number;
  remaining: number;
  warningThresholdPct: number;
  lossCalcMode: LossCalcMode;
  status: RiskStatus;
  alertLevel: RiskAlertLevel;
  primaryReason: RiskTriggerReason;
  triggerReasons: RiskTriggerReason[];
  hasReachedProfit1to1: boolean;
  hasExceededProfit1to1: boolean;
  hasReturnedToProfit1to1: boolean;
  isAboveProfit1to1Now: boolean;
  profit1to1Target: number;
  profit1to1ReachedDate: string | null;
  peakNetPnL: number;
  lossesAfterProfit1to1: number;
  lossesBelowProfit1to1: number;
  weeklyLossCount: number;
  weeklyStartDate: string;
  weeklyEndDate: string;
  prevMonthStr: string;
  prevMonthNetPnL: number;
  prevMonthUsedLoss: number;
  prevMonthPctUsed: number;
  prevMonthExceededLimit: boolean;
}

export interface PeriodRange {
  type: PeriodType;
  start: string | null;
  end: string | null;
  label: string;
}

export interface PeriodMetrics {
  total: number;
  wins: number;
  losses: number;
  beps: number;
  totalPnL: number;
  grossProfit: number;
  grossLoss: number;
  winRate: number;
  totalLot: number;
  profitFactor: number;
  avgWin: number;
  avgLoss: number;
  best: number;
  worst: number;
  buyCount: number;
  buyWin: number;
  sellCount: number;
  sellWin: number;
}

export interface SubPeriodRow {
  key: string;
  label: string;
  metrics: PeriodMetrics;
}

export interface JournalFilters {
  scope: 'period' | 'all';
  direction: 'ALL' | TradeDirection;
  result: 'ALL' | TradeOutcome;
  session: 'ALL' | MarketSession;
  query: string;
}

export interface CalendarDayCell {
  date: string; // YYYY-MM-DD
  dayNum: number;
  tradeCount: number;
  netPnL: number;
  wins: number;
  losses: number;
  beps: number;
  trades: TradeEntry[];
}

export interface CalendarMonthData {
  monthStr: string;
  leadingEmptyCount: number; // 0 (Sen) .. 4 (Jum)
  days: CalendarDayCell[];
  tradingDays: number;
  profitDays: number;
  lossDays: number;
  bepDays: number;
  totalTrades: number;
  totalPnL: number;
}

export type PtkpCode =
  | 'TK/0'
  | 'TK/1'
  | 'TK/2'
  | 'TK/3'
  | 'K/0'
  | 'K/1'
  | 'K/2'
  | 'K/3'
  | 'K/I/0'
  | 'K/I/1'
  | 'K/I/2'
  | 'K/I/3';

export interface TaxProfile {
  ptkpCode: PtkpCode;
  otherNetIncomeAnnual: number; // Penghasilan neto non-trading setahun (IDR)
  taxCreditPaid: number; // Kredit pajak / PPh sudah dipotong pihak lain (IDR)
}

export interface TaxBracketLine {
  layer: number;
  label: string;
  ratePct: number;
  maxSpan: number | null; // null = unlimited
  taxableAmount: number;
  taxAmount: number;
}

export interface TaxMonthlyRow {
  monthStr: string;
  monthName: string;
  tradeCount: number;
  grossProfit: number;
  grossLoss: number;
  netPnL: number;
}

export interface TaxReportResult {
  year: number;
  ptkpCode: PtkpCode;
  ptkpLabel: string;
  ptkpAmount: number;
  tradeCount: number;
  tradingGrossProfit: number;
  tradingGrossLoss: number;
  tradingNetPnL: number;
  taxableTradingIncome: number;
  otherNetIncomeAnnual: number;
  totalNetIncome: number;
  rawPkp: number;
  pkpRounded: number;
  brackets: TaxBracketLine[];
  totalTaxDue: number;
  incrementalTradingTax: number;
  taxCreditPaid: number;
  taxPayable: number;
  taxOverpaid: number;
  effectiveRateOnNetPct: number;
  effectiveRateOnTradingPct: number;
  monthlyInstallmentEstimate: number;
  netIncomeAfterTax: number;
  status: 'NO_PROFIT' | 'BELOW_PTKP' | 'TAX_DUE' | 'OVERPAID';
  monthlyRows: TaxMonthlyRow[];
}

