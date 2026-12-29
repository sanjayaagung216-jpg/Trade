import type {
  AppState,
  CalendarDayCell,
  CalendarMonthData,
  JournalFilters,
  MarketSession,
  MonthlyRiskEvaluation,
  PeriodMetrics,
  PeriodRange,
  PeriodType,
  RiskAlertLevel,
  RiskSettings,
  RiskTriggerReason,
  SubPeriodRow,
  TradeEntry,
} from '../types/trading';

export const STORAGE_KEY = 'xauusd_pro_recap_v1';

export const MONTH_NAMES_SHORT = [
  'Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun',
  'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des',
];

export const MONTH_NAMES_FULL = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
];

export const DAY_NAMES_SHORT = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];

export const DEFAULT_SETTINGS: RiskSettings = {
  monthlyLossLimit: 5000000,
  warningThresholdPct: 75,
  lossCalcMode: 'net',
  initialCapital: 25000000,
};

export const LOSS_YELLOW_THRESHOLD_PCT = 40;
export const LOSS_RED_THRESHOLD_PCT = 60;
export const WEEKLY_LOSS_YELLOW_COUNT = 3;
export const WEEKLY_LOSS_RED_COUNT = 4;

export const VALID_TRADE_SETUPS = ['Breakout', 'Supply & Demand'] as const;

export function normalizeTradeSetup(raw: unknown): 'Breakout' | 'Supply & Demand' {
  const val = String(raw || '').trim().toLowerCase();
  if (val.includes('supply') || val.includes('demand') || val.includes('snr') || val.includes('smc')) {
    return 'Supply & Demand';
  }
  return 'Breakout';
}

export function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function toLocalDateStr(d: Date): string {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

export function toLocalMonthStr(d: Date): string {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}`;
}

export function parseLocalDate(str: string): Date {
  const [y, m, d] = str.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

export function addDays(dateStr: string, delta: number): string {
  const d = parseLocalDate(dateStr);
  d.setDate(d.getDate() + delta);
  return toLocalDateStr(d);
}

export function addMonths(monthStr: string, delta: number): string {
  const [y, m] = monthStr.split('-').map(Number);
  const d = new Date(y, (m || 1) - 1 + delta, 1);
  return toLocalMonthStr(d);
}

export function getWeekBounds(dateStr: string): { start: string; end: string } {
  const d = parseLocalDate(dateStr);
  const day = d.getDay(); // 0=Sun, 1=Mon
  const diffToMon = day === 0 ? -6 : 1 - day;
  const mon = new Date(d.getFullYear(), d.getMonth(), d.getDate() + diffToMon);
  const sun = new Date(mon.getFullYear(), mon.getMonth(), mon.getDate() + 6);
  return {
    start: toLocalDateStr(mon),
    end: toLocalDateStr(sun),
  };
}

export function isTradingDay(dateStr: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return false;
  const day = parseLocalDate(dateStr).getDay();
  return day !== 0 && day !== 6;
}

export function getLatestTradingDateStr(now = new Date()): string {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const day = d.getDay();
  if (day === 6) d.setDate(d.getDate() - 1);
  else if (day === 0) d.setDate(d.getDate() - 2);
  return toLocalDateStr(d);
}

export function formatDateID(dateStr: string): string {
  if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return dateStr;
  const d = parseLocalDate(dateStr);
  return `${d.getDate()} ${MONTH_NAMES_SHORT[d.getMonth()]} ${d.getFullYear()}`;
}

export function formatMonthID(monthStr: string): string {
  if (!monthStr || !/^\d{4}-\d{2}$/.test(monthStr)) return monthStr;
  const [y, m] = monthStr.split('-').map(Number);
  return `${MONTH_NAMES_FULL[(m || 1) - 1]} ${y}`;
}

export function formatIDR(amount: number, withSign = false): string {
  const num = Math.round(Number(amount) || 0);
  const abs = Math.abs(num).toLocaleString('id-ID');
  if (num < 0) return `-Rp ${abs}`;
  if (num > 0 && withSign) return `+Rp ${abs}`;
  return `Rp ${abs}`;
}

export function formatCompactIDR(amount: number): string {
  const num = Number(amount) || 0;
  const abs = Math.abs(num);
  const sign = num < 0 ? '-' : '';
  if (abs >= 1_000_000_000) return `${sign}Rp ${(abs / 1_000_000_000).toFixed(1)}M`;
  if (abs >= 1_000_000) return `${sign}Rp ${(abs / 1_000_000).toFixed(1)}jt`;
  if (abs >= 1_000) return `${sign}Rp ${(abs / 1_000).toFixed(0)}rb`;
  return `${sign}Rp ${Math.round(abs)}`;
}

export function generateTradeId(): string {
  return `tr_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export function evaluateMonthlyRisk(
  trades: TradeEntry[],
  settings: RiskSettings,
  monthStr: string,
  referenceDateStr?: string,
): MonthlyRiskEvaluation {
  const monthTrades = sortTradesChronological(
    trades.filter((t) => t.date.startsWith(monthStr)),
  );

  const limit = Math.max(1, Number(settings.monthlyLossLimit) || 5000000);
  const warningThresholdPct = Math.min(95, Math.max(30, Number(settings.warningThresholdPct) || 75));

  let netPnL = 0;
  let grossLoss = 0;
  let grossProfit = 0;
  let runningNet = 0;
  let peakNetPnL = 0;
  let hasReachedProfit1to1 = false;
  let hasExceededProfit1to1 = false;
  let profit1to1ReachedDate: string | null = null;
  let lossesBelowProfit1to1 = 0;

  for (const t of monthTrades) {
    const val = Number(t.pnl) || 0;
    netPnL += val;
    runningNet += val;
    if (runningNet > peakNetPnL) peakNetPnL = runningNet;
    if (val < 0) grossLoss += Math.abs(val);
    if (val > 0) grossProfit += val;

    if (!hasReachedProfit1to1) {
      if (runningNet >= limit) {
        hasReachedProfit1to1 = true;
        profit1to1ReachedDate = t.date;
        if (runningNet > limit) {
          hasExceededProfit1to1 = true;
        }
      }
    } else {
      if (runningNet > limit) {
        hasExceededProfit1to1 = true;
      }
      if (val < 0 && runningNet < limit) {
        lossesBelowProfit1to1 += 1;
      }
    }
  }

  const isAboveProfit1to1Now = hasExceededProfit1to1 && netPnL > limit;
  const hasReturnedToProfit1to1 = hasExceededProfit1to1 && netPnL <= limit;

  // Determine the week to evaluate (Monday–Sunday across all trades)
  const todayStr = toLocalDateStr(new Date());
  const defaultRefDate =
    referenceDateStr ||
    (monthStr === todayStr.slice(0, 7)
      ? todayStr
      : monthTrades.length > 0
        ? monthTrades[monthTrades.length - 1].date
        : `${monthStr}-01`);
  const weekBounds = getWeekBounds(defaultRefDate);
  const weeklyLossCount = trades.filter(
    (t) =>
      t.date >= weekBounds.start &&
      t.date <= weekBounds.end &&
      (Number(t.pnl) || 0) < 0,
  ).length;

  // Check previous month total net P&L (carry-over light reminder if negative)
  const prevMonthStr = addMonths(monthStr, -1);
  let prevMonthNetPnL = 0;
  for (const t of trades) {
    if (!t.date.startsWith(prevMonthStr)) continue;
    prevMonthNetPnL += Number(t.pnl) || 0;
  }
  const prevMonthUsedLoss = prevMonthNetPnL < 0 ? Math.abs(prevMonthNetPnL) : 0;
  const prevMonthPctUsed = (prevMonthUsedLoss / limit) * 100;
  const prevMonthExceededLimit = prevMonthNetPnL < 0;

  const usedLoss =
    settings.lossCalcMode === 'gross'
      ? grossLoss
      : netPnL < 0
        ? Math.abs(netPnL)
        : 0;

  const pctUsed = (usedLoss / limit) * 100;
  const remaining = Math.max(0, limit - usedLoss);

  const triggerReasons: RiskTriggerReason[] = [];
  if (pctUsed >= 100) {
    triggerReasons.push('LOSS_EXCEEDED_100');
  } else if (pctUsed >= LOSS_RED_THRESHOLD_PCT) {
    triggerReasons.push('LOSS_60_RED');
  } else if (pctUsed >= LOSS_YELLOW_THRESHOLD_PCT) {
    triggerReasons.push('LOSS_40_YELLOW');
  } else if (pctUsed >= warningThresholdPct) {
    triggerReasons.push('CUSTOM_THRESHOLD_YELLOW');
  }

  // Profit 1:1 protection:
  // If strictly above 1:1 and still > 1:1 right now, leave it alone (other automatic limits apply).
  if (hasReachedProfit1to1 && !isAboveProfit1to1Now) {
    if (netPnL < limit && lossesBelowProfit1to1 >= 2) {
      triggerReasons.push('PROFIT_1TO1_RED');
    } else if (netPnL < limit && lossesBelowProfit1to1 === 1) {
      triggerReasons.push('PROFIT_1TO1_CAUTION');
    } else if (hasReturnedToProfit1to1) {
      triggerReasons.push('PROFIT_1TO1_RETURNED_YELLOW');
    }
  }

  // Weekly loss count rule (Mon–Sun): 3x loss -> yellow, 4x+ loss -> red
  if (weeklyLossCount >= WEEKLY_LOSS_RED_COUNT) {
    triggerReasons.push('WEEKLY_LOSS_4_RED');
  } else if (weeklyLossCount >= WEEKLY_LOSS_YELLOW_COUNT) {
    triggerReasons.push('WEEKLY_LOSS_3_YELLOW');
  }

  // Light carry-over reminder when previous month ended with negative total net P&L
  if (prevMonthExceededLimit) {
    triggerReasons.push('PREV_MONTH_LOSS_EXCEEDED_YELLOW');
  }

  const redPriority: RiskTriggerReason[] = [
    'LOSS_EXCEEDED_100',
    'LOSS_60_RED',
    'PROFIT_1TO1_RED',
    'WEEKLY_LOSS_4_RED',
  ];
  const yellowPriority: RiskTriggerReason[] = [
    'LOSS_40_YELLOW',
    'PROFIT_1TO1_CAUTION',
    'PROFIT_1TO1_RETURNED_YELLOW',
    'WEEKLY_LOSS_3_YELLOW',
    'CUSTOM_THRESHOLD_YELLOW',
    'PREV_MONTH_LOSS_EXCEEDED_YELLOW',
  ];

  let alertLevel: RiskAlertLevel = 'NONE';
  let primaryReason: RiskTriggerReason = 'SAFE';

  const matchedRed = redPriority.find((r) => triggerReasons.includes(r));
  const matchedYellow = yellowPriority.find((r) => triggerReasons.includes(r));
  if (matchedRed) {
    alertLevel = 'RED';
    primaryReason = matchedRed;
  } else if (matchedYellow) {
    alertLevel = 'YELLOW';
    primaryReason = matchedYellow;
  }

  let status: MonthlyRiskEvaluation['status'] = 'SAFE';
  if (pctUsed >= 100) {
    status = 'EXCEEDED';
  } else if (alertLevel === 'RED' || alertLevel === 'YELLOW') {
    status = 'APPROACHING';
  }

  return {
    monthStr,
    netPnL,
    grossLoss,
    grossProfit,
    usedLoss,
    limit,
    pctUsed,
    remaining,
    warningThresholdPct,
    lossCalcMode: settings.lossCalcMode,
    status,
    alertLevel,
    primaryReason,
    triggerReasons,
    hasReachedProfit1to1,
    hasExceededProfit1to1,
    hasReturnedToProfit1to1,
    isAboveProfit1to1Now,
    profit1to1Target: limit,
    profit1to1ReachedDate,
    peakNetPnL,
    lossesAfterProfit1to1: lossesBelowProfit1to1,
    lossesBelowProfit1to1,
    weeklyLossCount,
    weeklyStartDate: weekBounds.start,
    weeklyEndDate: weekBounds.end,
    prevMonthStr,
    prevMonthNetPnL,
    prevMonthUsedLoss,
    prevMonthPctUsed,
    prevMonthExceededLimit,
  };
}

export function getPeriodRange(
  period: PeriodType,
  anchorMonth: string,
  customStart: string,
  customEnd: string,
): PeriodRange {
  if (period === 'monthly') {
    const [y, m] = anchorMonth.split('-').map(Number);
    const lastDay = new Date(y, m, 0).getDate();
    return {
      type: 'monthly',
      start: `${anchorMonth}-01`,
      end: `${anchorMonth}-${pad2(lastDay)}`,
      label: `Bulanan: ${formatMonthID(anchorMonth)}`,
    };
  }
  if (period === 'custom') {
    const fallback = toLocalDateStr(new Date());
    const rawStart = customStart || fallback;
    const rawEnd = customEnd || rawStart;
    const start = rawStart <= rawEnd ? rawStart : rawEnd;
    const end = rawStart <= rawEnd ? rawEnd : rawStart;
    return {
      type: 'custom',
      start,
      end,
      label:
        start === end
          ? `Custom: ${formatDateID(start)}`
          : `Custom: ${formatDateID(start)} – ${formatDateID(end)}`,
    };
  }
  return {
    type: 'all',
    start: null,
    end: null,
    label: 'Semua Waktu (Keseluruhan)',
  };
}

export function sortTradesChronological(trades: TradeEntry[]): TradeEntry[] {
  return [...trades].sort((a, b) => {
    const ka = `${a.date} ${a.time || '00:00'}`;
    const kb = `${b.date} ${b.time || '00:00'}`;
    return ka.localeCompare(kb);
  });
}

export function filterTradesByPeriod(
  trades: TradeEntry[],
  range: PeriodRange,
): TradeEntry[] {
  const sorted = sortTradesChronological(trades);
  if (!range.start || !range.end) return sorted;
  return sorted.filter((t) => t.date >= range.start! && t.date <= range.end!);
}

export function computeMetrics(trades: TradeEntry[]): PeriodMetrics {
  let totalPnL = 0;
  let grossProfit = 0;
  let grossLoss = 0;
  let wins = 0;
  let losses = 0;
  let beps = 0;
  let totalLot = 0;
  let best: number | null = null;
  let worst: number | null = null;
  let buyCount = 0;
  let buyWin = 0;
  let sellCount = 0;
  let sellWin = 0;

  for (const t of trades) {
    const pnl = Number(t.pnl) || 0;
    const lot = Number(t.lot) || 0;
    totalPnL += pnl;
    totalLot += lot;

    if (pnl > 0) {
      wins++;
      grossProfit += pnl;
    } else if (pnl < 0) {
      losses++;
      grossLoss += Math.abs(pnl);
    } else {
      beps++;
    }

    if (best === null || pnl > best) best = pnl;
    if (worst === null || pnl < worst) worst = pnl;

    if (t.direction === 'BUY') {
      buyCount++;
      if (pnl > 0) buyWin++;
    } else {
      sellCount++;
      if (pnl > 0) sellWin++;
    }
  }

  const total = trades.length;
  const decided = wins + losses;
  const winRate = decided > 0 ? (wins / decided) * 100 : 0;
  const profitFactor =
    grossLoss > 0 ? grossProfit / grossLoss : grossProfit > 0 ? Infinity : 0;
  const avgWin = wins > 0 ? grossProfit / wins : 0;
  const avgLoss = losses > 0 ? grossLoss / losses : 0;

  return {
    total,
    wins,
    losses,
    beps,
    totalPnL,
    grossProfit,
    grossLoss,
    winRate,
    totalLot,
    profitFactor,
    avgWin,
    avgLoss,
    best: best ?? 0,
    worst: worst ?? 0,
    buyCount,
    buyWin,
    sellCount,
    sellWin,
  };
}

export interface ChartDatasetBundle {
  eqLabels: string[];
  eqValues: number[];
  equitySub: string;
  barLabels: string[];
  barValues: number[];
  barSub: string;
}

export function buildChartDatasets(
  _allTrades: TradeEntry[],
  range: PeriodRange,
  periodTrades: TradeEntry[],
  anchorMonth: string,
): ChartDatasetBundle {
  const equityTrades = periodTrades;
  const equitySub =
    range.type === 'monthly'
      ? `Akumulasi P&L sepanjang ${formatMonthID(anchorMonth)}`
      : range.type === 'custom'
        ? `Akumulasi P&L periode ${range.label.replace('Custom: ', '')}`
        : 'Akumulasi P&L keseluruhan trade';

  const eqLabels = ['Awal'];
  const eqValues = [0];
  let running = 0;
  for (const t of equityTrades) {
    running += Number(t.pnl) || 0;
    eqLabels.push(`${t.date.slice(5)} ${t.time || ''}`.trim());
    eqValues.push(running);
  }

  const barLabels: string[] = [];
  const barValues: number[] = [];
  let barSub = 'Hijau = Profit, Merah = Loss';

  if (range.type === 'monthly') {
    const [y, m] = anchorMonth.split('-').map(Number);
    const daysInMonth = new Date(y, m, 0).getDate();
    for (let day = 1; day <= daysInMonth; day++) {
      const dStr = `${anchorMonth}-${pad2(day)}`;
      if (!isTradingDay(dStr)) continue;
      const sum = periodTrades
        .filter((t) => t.date === dStr)
        .reduce((acc, t) => acc + (Number(t.pnl) || 0), 0);
      barLabels.push(String(day));
      barValues.push(sum);
    }
    barSub = `P&L harian (Senin–Jumat) sepanjang ${formatMonthID(anchorMonth)}`;
  } else if (range.type === 'custom' && range.start && range.end) {
    const startDt = parseLocalDate(range.start);
    const endDt = parseLocalDate(range.end);
    const totalDays = Math.max(
      1,
      Math.round((endDt.getTime() - startDt.getTime()) / (1000 * 60 * 60 * 24)) + 1,
    );

    if (totalDays <= 45) {
      for (let i = 0; i < totalDays; i++) {
        const dStr = addDays(range.start, i);
        if (!isTradingDay(dStr)) continue;
        const d = parseLocalDate(dStr);
        const sum = periodTrades
          .filter((t) => t.date === dStr)
          .reduce((acc, t) => acc + (Number(t.pnl) || 0), 0);
        barLabels.push(`${d.getDate()}/${d.getMonth() + 1}`);
        barValues.push(sum);
      }
      barSub = `P&L harian Senin–Jumat (${formatDateID(range.start)} – ${formatDateID(range.end)})`;
    } else {
      const monthMap = new Map<string, number>();
      for (const t of periodTrades) {
        const mKey = t.date.slice(0, 7);
        monthMap.set(mKey, (monthMap.get(mKey) || 0) + (Number(t.pnl) || 0));
      }
      for (const [mKey, val] of [...monthMap.entries()].sort((a, b) =>
        a[0].localeCompare(b[0]),
      )) {
        const [yy, mm] = mKey.split('-').map(Number);
        barLabels.push(`${MONTH_NAMES_SHORT[(mm || 1) - 1]} ${yy}`);
        barValues.push(val);
      }
      barSub = `Rekap P&L bulanan (${formatDateID(range.start)} – ${formatDateID(range.end)})`;
    }
  } else {
    const monthMap = new Map<string, number>();
    for (const t of periodTrades) {
      const mKey = t.date.slice(0, 7);
      monthMap.set(mKey, (monthMap.get(mKey) || 0) + (Number(t.pnl) || 0));
    }
    for (const [mKey, val] of [...monthMap.entries()].sort((a, b) =>
      a[0].localeCompare(b[0]),
    )) {
      const [yy, mm] = mKey.split('-').map(Number);
      barLabels.push(`${MONTH_NAMES_SHORT[(mm || 1) - 1]} ${yy}`);
      barValues.push(val);
    }
    barSub = 'Rekap P&L per bulan (Semua Waktu)';
  }

  return { eqLabels, eqValues, equitySub, barLabels, barValues, barSub };
}

export function buildSubPeriodBreakdown(
  range: PeriodRange,
  periodTrades: TradeEntry[],
  anchorMonth: string,
): { title: string; subtitle: string; colName: string; rows: SubPeriodRow[] } {
  const groups = new Map<string, TradeEntry[]>();
  let title = 'Ringkasan Sub-Periode';
  let subtitle = 'Rekap terperinci dalam rentang aktif';
  let colName = 'Sub-Periode';

  if (range.type === 'monthly') {
    title = 'Rekap Mingguan dalam Bulan Ini';
    subtitle = `Rincian minggu per minggu di ${formatMonthID(anchorMonth)}`;
    colName = 'Minggu';
    for (let w = 1; w <= 5; w++) groups.set(`Minggu ke-${w}`, []);
    for (const t of periodTrades) {
      const day = Number(t.date.slice(8, 10));
      const weekIdx = Math.min(5, Math.ceil(day / 7));
      groups.get(`Minggu ke-${weekIdx}`)!.push(t);
    }
  } else if (range.type === 'custom' && range.start && range.end) {
    if (range.start === range.end) {
      title = 'Rekap Per Sesi Market (Tanggal Dipilih)';
      subtitle = `Distribusi performa XAUUSD pada ${formatDateID(range.start)}`;
      colName = 'Sesi Market';
      for (const s of ['Asia', 'London', 'New York', 'Overlap']) {
        groups.set(s, []);
      }
      for (const t of periodTrades) {
        const key = t.session || 'New York';
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key)!.push(t);
      }
    } else {
      const startDt = parseLocalDate(range.start);
      const endDt = parseLocalDate(range.end);
      const totalDays = Math.max(
        1,
        Math.round((endDt.getTime() - startDt.getTime()) / (1000 * 60 * 60 * 24)) + 1,
      );

      if (totalDays <= 31) {
        title = 'Rekap Harian (Rentang Custom)';
        subtitle = `Rincian hari trading (Senin–Jumat) ${formatDateID(range.start)} – ${formatDateID(range.end)}`;
        colName = 'Tanggal';
        for (let i = 0; i < totalDays; i++) {
          const dStr = addDays(range.start, i);
          if (!isTradingDay(dStr)) continue;
          const d = parseLocalDate(dStr);
          groups.set(
            `${DAY_NAMES_SHORT[d.getDay()]}, ${formatDateID(dStr)}`,
            periodTrades.filter((t) => t.date === dStr),
          );
        }
      } else {
        title = 'Rekap Bulanan (Rentang Custom)';
        subtitle = `Rincian ${formatDateID(range.start)} – ${formatDateID(range.end)}`;
        colName = 'Bulan';
        const sortedDesc = [...periodTrades].sort((a, b) =>
          b.date.localeCompare(a.date),
        );
        for (const t of sortedDesc) {
          const mKey = t.date.slice(0, 7);
          if (!groups.has(mKey)) groups.set(mKey, []);
          groups.get(mKey)!.push(t);
        }
      }
    }
  } else {
    title = 'Rekap Bulanan (Semua Waktu)';
    subtitle = 'Performa trading XAUUSD dari bulan ke bulan';
    colName = 'Bulan';
    const sortedDesc = [...periodTrades].sort((a, b) =>
      b.date.localeCompare(a.date),
    );
    for (const t of sortedDesc) {
      const mKey = t.date.slice(0, 7);
      if (!groups.has(mKey)) groups.set(mKey, []);
      groups.get(mKey)!.push(t);
    }
  }

  const rows: SubPeriodRow[] = [];
  for (const [key, list] of groups.entries()) {
    const isMonthKey = /^\d{4}-\d{2}$/.test(key);
    rows.push({
      key,
      label: isMonthKey ? formatMonthID(key) : key,
      metrics: computeMetrics(list),
    });
  }

  return { title, subtitle, colName, rows };
}

export function filterJournalTrades(
  allTrades: TradeEntry[],
  periodTrades: TradeEntry[],
  filters: JournalFilters,
): TradeEntry[] {
  const base =
    filters.scope === 'all' ? [...allTrades] : [...periodTrades];
  base.sort((a, b) =>
    `${b.date} ${b.time || '00:00'}`.localeCompare(
      `${a.date} ${a.time || '00:00'}`,
    ),
  );

  const q = filters.query.trim().toLowerCase();

  return base.filter((t) => {
    if (filters.direction !== 'ALL' && t.direction !== filters.direction) {
      return false;
    }
    if (filters.session !== 'ALL' && t.session !== filters.session) {
      return false;
    }
    const pnl = Number(t.pnl) || 0;
    if (filters.result === 'PROFIT' && pnl <= 0) return false;
    if (filters.result === 'LOSS' && pnl >= 0) return false;
    if (filters.result === 'BEP' && pnl !== 0) return false;
    if (q) {
      const hay =
        `${t.setup || ''} ${t.emotion || ''} ${t.notes || ''} ${t.date} ${t.session || ''}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

export function calculateXauusdPips(trade: Pick<TradeEntry, 'direction' | 'entry' | 'exit'>): number | null {
  if (trade.entry === null || trade.exit === null || trade.entry === undefined || trade.exit === undefined) {
    return null;
  }
  const diff = trade.direction === 'BUY' ? trade.exit - trade.entry : trade.entry - trade.exit;
  return diff * 10; // 1.00 USD move on Gold = 10 pips
}

export function buildCsvContent(trades: TradeEntry[]): string {
  const headers = [
    'ID', 'Tanggal', 'Jam', 'Pair', 'Arah', 'Lot', 'Sesi',
    'Entry', 'Exit', 'PnL_IDR', 'Setup', 'Emosi', 'Catatan',
  ];
  const csvEscape = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const rows = sortTradesChronological(trades).map((t) =>
    [
      t.id,
      t.date,
      t.time || '',
      t.pair || 'XAUUSD',
      t.direction,
      t.lot,
      t.session || '',
      t.entry ?? '',
      t.exit ?? '',
      t.pnl,
      t.setup || '',
      t.emotion || '',
      t.notes || '',
    ]
      .map(csvEscape)
      .join(','),
  );
  return '\uFEFF' + [headers.join(','), ...rows].join('\n');
}

export interface ParsedBackupPayload {
  trades: TradeEntry[];
  settings?: Partial<RiskSettings>;
}

const VALID_SESSIONS = new Set<MarketSession>(['Asia', 'London', 'New York', 'Overlap']);

export function parseAndValidateImport(rawText: string): ParsedBackupPayload {
  const parsed = JSON.parse(rawText);
  if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.trades)) {
    throw new Error('Format JSON tidak valid (properti "trades" tidak ditemukan).');
  }

  const cleanTrades: TradeEntry[] = parsed.trades
    .filter((t: Record<string, unknown>) => t && typeof t.date === 'string' && /^\d{4}-\d{2}-\d{2}/.test(t.date))
    .map((t: Record<string, unknown>) => {
      const sessionRaw = String(t.session || 'New York') as MarketSession;
      return {
        id: typeof t.id === 'string' && t.id.trim() ? t.id.trim() : generateTradeId(),
        pair: 'XAUUSD',
        date: String(t.date).slice(0, 10),
        time: typeof t.time === 'string' && t.time ? t.time : '12:00',
        direction: t.direction === 'SELL' ? 'SELL' : 'BUY',
        lot: Math.max(0.01, Number(t.lot) || 0.01),
        session: VALID_SESSIONS.has(sessionRaw) ? sessionRaw : 'New York',
        entry:
          t.entry !== null && t.entry !== undefined && t.entry !== '' && !Number.isNaN(Number(t.entry))
            ? Number(t.entry)
            : null,
        exit:
          t.exit !== null && t.exit !== undefined && t.exit !== '' && !Number.isNaN(Number(t.exit))
            ? Number(t.exit)
            : null,
        pnl: Number(t.pnl) || 0,
        setup: normalizeTradeSetup(t.setup),
        emotion: typeof t.emotion === 'string' && t.emotion.trim() ? t.emotion.trim() : 'Disiplin Sesuai Plan',
        notes: typeof t.notes === 'string' ? t.notes : '',
      };
    });

  return {
    trades: cleanTrades,
    settings: parsed.settings && typeof parsed.settings === 'object' ? parsed.settings : undefined,
  };
}

export function mergeOrReplaceState(
  currentState: AppState,
  incoming: ParsedBackupPayload,
  mode: 'replace' | 'merge',
): AppState {
  if (mode === 'replace') {
    return {
      isDemoData: false,
      settings: incoming.settings
        ? {
            monthlyLossLimit: Math.max(10000, Number(incoming.settings.monthlyLossLimit) || currentState.settings.monthlyLossLimit),
            warningThresholdPct: Math.min(95, Math.max(30, Number(incoming.settings.warningThresholdPct) || 75)),
            lossCalcMode: incoming.settings.lossCalcMode === 'gross' ? 'gross' : 'net',
            initialCapital: Math.max(0, Number(incoming.settings.initialCapital) || 0),
          }
        : { ...currentState.settings },
      trades: incoming.trades,
    };
  }

  const existingIds = new Set(currentState.trades.map((t) => t.id));
  const mergedTrades = [...currentState.trades];
  for (const t of incoming.trades) {
    const nextTrade = existingIds.has(t.id) ? { ...t, id: generateTradeId() } : t;
    existingIds.add(nextTrade.id);
    mergedTrades.push(nextTrade);
  }
  return {
    ...currentState,
    isDemoData: false,
    trades: mergedTrades,
  };
}

function getMonthWeekdaysUpTo(monthStr: string, maxDay: number): string[] {
  const [y, m] = monthStr.split('-').map(Number);
  const daysInMonth = new Date(y, m || 1, 0).getDate();
  const limit = Math.min(daysInMonth, Math.max(1, maxDay));
  const result: string[] = [];
  for (let d = 1; d <= limit; d++) {
    const dateStr = `${monthStr}-${pad2(d)}`;
    if (isTradingDay(dateStr)) result.push(dateStr);
  }
  if (result.length === 0) {
    // Month starts on weekend and maxDay < 3: fall back to first weekday of month
    for (let d = 1; d <= daysInMonth; d++) {
      const dateStr = `${monthStr}-${pad2(d)}`;
      if (isTradingDay(dateStr)) {
        result.push(dateStr);
        break;
      }
    }
  }
  return result;
}

export function createDemoState(now = new Date()): AppState {
  const monthPrefix = toLocalMonthStr(now);
  const availableWeekdays = getMonthWeekdaysUpTo(monthPrefix, now.getDate());
  const pickTradingDay = (idxFromEnd: number) => {
    if (availableWeekdays.length === 0) return getLatestTradingDateStr(now);
    const pos = Math.max(0, availableWeekdays.length - 1 - idxFromEnd);
    return availableWeekdays[pos];
  };

  // Current month net PnL = -3.850.000 vs 5.000.000 limit (77% -> triggers approaching warning immediately)
  const sampleTrades: TradeEntry[] = [
    {
      id: 'demo_tr_01',
      pair: 'XAUUSD',
      date: pickTradingDay(7),
      time: '14:30',
      direction: 'BUY',
      lot: 0.05,
      session: 'London',
      entry: 2632.4,
      exit: 2641.2,
      pnl: 1150000,
      setup: 'Supply & Demand',
      emotion: 'Disiplin Sesuai Plan',
      notes: 'Sweep liquidity sesi Asia lalu retest area demand M15, TP1 & TP2 tercapai bersih.',
    },
    {
      id: 'demo_tr_02',
      pair: 'XAUUSD',
      date: pickTradingDay(6),
      time: '20:15',
      direction: 'SELL',
      lot: 0.08,
      session: 'New York',
      entry: 2655.0,
      exit: 2663.5,
      pnl: -1450000,
      setup: 'Supply & Demand',
      emotion: 'FOMO',
      notes: 'Masuk terlalu cepat sebelum candle konfirmasi M15 close saat rilis data US.',
    },
    {
      id: 'demo_tr_03',
      pair: 'XAUUSD',
      date: pickTradingDay(5),
      time: '19:45',
      direction: 'BUY',
      lot: 0.05,
      session: 'Overlap',
      entry: 2644.1,
      exit: 2652.8,
      pnl: 950000,
      setup: 'Breakout',
      emotion: 'Tenang & Sabar',
      notes: 'Break struktur H1 dan retest mulus di sesi overlap London-New York.',
    },
    {
      id: 'demo_tr_04',
      pair: 'XAUUSD',
      date: pickTradingDay(4),
      time: '21:10',
      direction: 'SELL',
      lot: 0.1,
      session: 'New York',
      entry: 2668.2,
      exit: 2679.0,
      pnl: -1950000,
      setup: 'Breakout',
      emotion: 'Revenge Trade',
      notes: 'Kesalahan overlot karena ingin cepat menutup loss sebelumnya. Evaluasi: patuhi max lot 0.05.',
    },
    {
      id: 'demo_tr_05',
      pair: 'XAUUSD',
      date: pickTradingDay(3),
      time: '10:20',
      direction: 'BUY',
      lot: 0.04,
      session: 'Asia',
      entry: 2648.0,
      exit: 2653.5,
      pnl: 550000,
      setup: 'Supply & Demand',
      emotion: 'Disiplin Sesuai Plan',
      notes: 'Bounce area demand harian, lot kecil dan eksekusi tenang.',
    },
    {
      id: 'demo_tr_06',
      pair: 'XAUUSD',
      date: pickTradingDay(2),
      time: '15:40',
      direction: 'SELL',
      lot: 0.06,
      session: 'London',
      entry: 2671.3,
      exit: 2681.5,
      pnl: -1550000,
      setup: 'Breakout',
      emotion: 'Overlot / Terlalu Agresif',
      notes: 'SL tersentuh akibat false breakout saat sesi London open.',
    },
    {
      id: 'demo_tr_07',
      pair: 'XAUUSD',
      date: pickTradingDay(1),
      time: '19:20',
      direction: 'BUY',
      lot: 0.05,
      session: 'Overlap',
      entry: 2659.0,
      exit: 2659.1,
      pnl: 0,
      setup: 'Supply & Demand',
      emotion: 'Ragu-ragu / Close Terlalu Cepat',
      notes: 'Geser SL ke BEP karena ragu menjelang pidato The Fed.',
    },
    {
      id: 'demo_tr_08',
      pair: 'XAUUSD',
      date: pickTradingDay(0),
      time: '15:10',
      direction: 'SELL',
      lot: 0.05,
      session: 'London',
      entry: 2664.4,
      exit: 2675.2,
      pnl: -1550000,
      setup: 'Supply & Demand',
      emotion: 'FOMO',
      notes: 'Entry melawan tren H4. Sisa toleransi loss bulanan tinggal sedikit, wajib disiplin!',
    },
  ];

  const prevMonth = addMonths(monthPrefix, -1);
  const prevMonthWeekdays = getMonthWeekdaysUpTo(prevMonth, 28);
  const prevTradeDate1 = prevMonthWeekdays[Math.min(9, prevMonthWeekdays.length - 1)] || `${prevMonth}-14`;
  const prevTradeDate2 = prevMonthWeekdays[Math.min(14, prevMonthWeekdays.length - 1)] || `${prevMonth}-21`;
  sampleTrades.push(
    {
      id: 'demo_tr_09',
      pair: 'XAUUSD',
      date: prevTradeDate1,
      time: '20:00',
      direction: 'BUY',
      lot: 0.05,
      session: 'New York',
      entry: 2590.0,
      exit: 2608.0,
      pnl: 2100000,
      setup: 'Breakout',
      emotion: 'Disiplin Sesuai Plan',
      notes: 'Trend following breakout solid di sesi New York.',
    },
    {
      id: 'demo_tr_10',
      pair: 'XAUUSD',
      date: prevTradeDate2,
      time: '15:30',
      direction: 'SELL',
      lot: 0.05,
      session: 'London',
      entry: 2615.5,
      exit: 2606.0,
      pnl: 1250000,
      setup: 'Supply & Demand',
      emotion: 'Tenang & Sabar',
      notes: 'Rejection clean dari supply H4.',
    },
  );

  return {
    isDemoData: true,
    settings: { ...DEFAULT_SETTINGS },
    trades: sampleTrades,
  };
}

export function buildMonthlyCalendarGrid(
  trades: TradeEntry[],
  monthStr: string,
): CalendarMonthData {
  const [year, month] = monthStr.split('-').map(Number);
  const daysInMonth = new Date(year, month || 1, 0).getDate();

  const dayMap = new Map<string, TradeEntry[]>();
  for (const t of trades) {
    if (t.date.startsWith(monthStr)) {
      const list = dayMap.get(t.date) || [];
      list.push(t);
      dayMap.set(t.date, list);
    }
  }

  const days: CalendarDayCell[] = [];
  let tradingDays = 0;
  let profitDays = 0;
  let lossDays = 0;
  let bepDays = 0;
  let totalTrades = 0;
  let totalPnL = 0;

  for (let d = 1; d <= daysInMonth; d++) {
    const date = `${monthStr}-${pad2(d)}`;
    // Exclude Saturday (6) and Sunday (0) because XAUUSD market is closed
    if (!isTradingDay(date)) continue;

    const dayTrades = sortTradesChronological(dayMap.get(date) || []);
    let netPnL = 0;
    let wins = 0;
    let losses = 0;
    let beps = 0;

    for (const t of dayTrades) {
      const val = Number(t.pnl) || 0;
      netPnL += val;
      if (val > 0) wins++;
      else if (val < 0) losses++;
      else beps++;
    }

    if (dayTrades.length > 0) {
      tradingDays++;
      if (netPnL > 0) profitDays++;
      else if (netPnL < 0) lossDays++;
      else bepDays++;
    }

    totalTrades += dayTrades.length;
    totalPnL += netPnL;

    days.push({
      date,
      dayNum: d,
      tradeCount: dayTrades.length,
      netPnL,
      wins,
      losses,
      beps,
      trades: dayTrades,
    });
  }

  // Monday=0 .. Friday=4 aligned with the first weekday of the month
  const leadingEmptyCount =
    days.length > 0 ? (parseLocalDate(days[0].date).getDay() + 6) % 7 : 0;

  return {
    monthStr,
    leadingEmptyCount,
    days,
    tradingDays,
    profitDays,
    lossDays,
    bepDays,
    totalTrades,
    totalPnL,
  };
}

