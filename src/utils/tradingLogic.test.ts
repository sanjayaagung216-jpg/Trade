import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addDays,
  addMonths,
  buildChartDatasets,
  buildCsvContent,
  buildMonthlyCalendarGrid,
  calculateXauusdPips,
  computeMetrics,
  createDemoState,
  evaluateMonthlyRisk,
  filterTradesByPeriod,
  formatCompactIDR,
  formatIDR,
  getLatestTradingDateStr,
  getPeriodRange,
  getWeekBounds,
  isTradingDay,
  mergeOrReplaceState,
  parseAndValidateImport,
} from './tradingLogic';
import type { RiskSettings, TradeEntry } from '../types/trading';

const sampleSettings: RiskSettings = {
  monthlyLossLimit: 5000000,
  warningThresholdPct: 75,
  lossCalcMode: 'net',
  initialCapital: 25000000,
};

function makeTrade(overrides: Partial<TradeEntry>): TradeEntry {
  return {
    id: 't1',
    pair: 'XAUUSD',
    date: '2026-11-10',
    time: '15:00',
    direction: 'BUY',
    lot: 0.05,
    session: 'London',
    entry: 2650,
    exit: 2660,
    pnl: 1000000,
    setup: 'SMC',
    emotion: 'Disiplin',
    notes: '',
    ...overrides,
  };
}

test('formatIDR and formatCompactIDR format Indonesian Rupiah cleanly', () => {
  assert.equal(formatIDR(1500000), 'Rp 1.500.000');
  assert.equal(formatIDR(1500000, true), '+Rp 1.500.000');
  assert.equal(formatIDR(-750000), '-Rp 750.000');
  assert.equal(formatIDR(0, true), 'Rp 0');
  assert.equal(formatCompactIDR(2500000), 'Rp 2.5jt');
  assert.equal(formatCompactIDR(-500000), '-Rp 500rb');
});

test('getWeekBounds computes Monday to Sunday accurately across month boundaries', () => {
  // 2026-11-01 is Sunday -> Monday should be 2026-10-26
  const bounds = getWeekBounds('2026-11-01');
  assert.equal(bounds.start, '2026-10-26');
  assert.equal(bounds.end, '2026-11-01');

  assert.equal(addDays('2026-11-29', 3), '2026-12-02');
  assert.equal(addMonths('2026-12', 1), '2027-01');
  assert.equal(addMonths('2026-01', -1), '2025-12');
});

test('evaluateMonthlyRisk enforces 40% yellow, 60% red, 100% exceeded, and custom threshold rules', () => {
  const baseTrades: TradeEntry[] = [
    makeTrade({ id: '1', date: '2026-11-02', pnl: 1000000 }),
    makeTrade({ id: '2', date: '2026-11-05', pnl: -2500000 }),
    makeTrade({ id: '3', date: '2026-09-20', pnl: -9000000 }), // two months prior must be ignored
  ];

  // Net loss = 1.500.000 / 5.000.000 = 30% -> SAFE (warningThresholdPct = 75)
  const netSafe = evaluateMonthlyRisk(baseTrades, sampleSettings, '2026-11');
  assert.equal(netSafe.status, 'SAFE');
  assert.equal(netSafe.alertLevel, 'NONE');
  assert.equal(netSafe.primaryReason, 'SAFE');
  assert.equal(netSafe.usedLoss, 1500000);
  assert.equal(netSafe.remaining, 3500000);

  // Custom threshold 30% triggers YELLOW at 30%
  const customWarn = evaluateMonthlyRisk(
    baseTrades,
    { ...sampleSettings, warningThresholdPct: 30 },
    '2026-11',
  );
  assert.equal(customWarn.alertLevel, 'YELLOW');
  assert.equal(customWarn.primaryReason, 'CUSTOM_THRESHOLD_YELLOW');

  // Net loss = 2.000.000 / 5.000.000 = 40% -> YELLOW (LOSS_40_YELLOW)
  const yellowTrades = [...baseTrades, makeTrade({ id: '4', date: '2026-11-08', pnl: -500000 })];
  const netYellow = evaluateMonthlyRisk(yellowTrades, sampleSettings, '2026-11');
  assert.equal(netYellow.status, 'APPROACHING');
  assert.equal(netYellow.alertLevel, 'YELLOW');
  assert.equal(netYellow.primaryReason, 'LOSS_40_YELLOW');
  assert.equal(Math.round(netYellow.pctUsed), 40);

  // Net loss = 3.000.000 / 5.000.000 = 60% -> RED (LOSS_60_RED)
  const redTrades = [...yellowTrades, makeTrade({ id: '5', date: '2026-11-10', pnl: -1000000 })];
  const netRed = evaluateMonthlyRisk(redTrades, sampleSettings, '2026-11');
  assert.equal(netRed.status, 'APPROACHING');
  assert.equal(netRed.alertLevel, 'RED');
  assert.equal(netRed.primaryReason, 'LOSS_60_RED');
  assert.equal(Math.round(netRed.pctUsed), 60);

  // Net loss = 5.000.000 / 5.000.000 = 100% -> EXCEEDED (LOSS_EXCEEDED_100)
  const exceededTrades = [...redTrades, makeTrade({ id: '6', date: '2026-11-12', pnl: -2000000 })];
  const netStop = evaluateMonthlyRisk(exceededTrades, sampleSettings, '2026-11');
  assert.equal(netStop.status, 'EXCEEDED');
  assert.equal(netStop.alertLevel, 'RED');
  assert.equal(netStop.primaryReason, 'LOSS_EXCEEDED_100');
  assert.equal(netStop.remaining, 0);

  // Gross mode counts grossLoss (2.5M + 0.5M + 1.0M = 4.0M = 80% >= 60%) ignoring the 1M win
  const grossEval = evaluateMonthlyRisk(
    redTrades,
    { ...sampleSettings, lossCalcMode: 'gross' },
    '2026-11',
  );
  assert.equal(grossEval.usedLoss, 4000000);
  assert.equal(grossEval.alertLevel, 'RED');
  assert.equal(grossEval.primaryReason, 'LOSS_60_RED');
});

test('evaluateMonthlyRisk enforces Profit 1:1 rules: >1:1 stays safe, >1:1 return to 1:1 yellow, =1:1 drop below 1x yellow / 2x red', () => {
  const settings: RiskSettings = {
    monthlyLossLimit: 2500000,
    warningThresholdPct: 30,
    lossCalcMode: 'net',
    initialCapital: 10000000,
  };

  // A) Profit strictly > 1:1 (+4.0M) and stays > 1:1 even after 2 small losses (+3.3M) -> leave alone (NONE)
  const above1to1Trades: TradeEntry[] = [
    makeTrade({ id: 'a1', date: '2026-11-02', time: '10:00', pnl: 4000000 }),
    makeTrade({ id: 'a2', date: '2026-11-04', time: '14:00', pnl: -400000 }),
    makeTrade({ id: 'a3', date: '2026-11-06', time: '15:00', pnl: -300000 }),
  ];
  const aboveEval = evaluateMonthlyRisk(above1to1Trades, settings, '2026-11', '2026-11-06');
  assert.equal(aboveEval.hasExceededProfit1to1, true);
  assert.equal(aboveEval.isAboveProfit1to1Now, true);
  assert.equal(aboveEval.hasReturnedToProfit1to1, false);
  assert.equal(aboveEval.alertLevel, 'NONE');
  assert.equal(aboveEval.primaryReason, 'SAFE');

  // B) Profit > 1:1 (+4.0M) and drops back to EXACT 1:1 (+2.5M) -> YELLOW immediately
  const returnedTo1to1Trades: TradeEntry[] = [
    makeTrade({ id: 'b1', date: '2026-11-02', time: '10:00', pnl: 4000000 }),
    makeTrade({ id: 'b2', date: '2026-11-05', time: '14:00', pnl: -1500000 }),
  ];
  const returnEval = evaluateMonthlyRisk(returnedTo1to1Trades, settings, '2026-11', '2026-11-05');
  assert.equal(returnEval.hasExceededProfit1to1, true);
  assert.equal(returnEval.hasReturnedToProfit1to1, true);
  assert.equal(returnEval.isAboveProfit1to1Now, false);
  assert.equal(returnEval.alertLevel, 'YELLOW');
  assert.equal(returnEval.primaryReason, 'PROFIT_1TO1_RETURNED_YELLOW');

  // C) Unsorted input: exact = 1:1 (+2.5M cumulative after earlier small loss) -> SAFE
  const exact1to1: TradeEntry[] = [
    makeTrade({ id: 'p2', date: '2026-11-04', time: '14:00', pnl: 2900000 }),
    makeTrade({ id: 'p1', date: '2026-11-02', time: '10:00', pnl: -400000 }), // BEFORE hitting 1:1 -> must NOT count
  ];
  const eval0 = evaluateMonthlyRisk(exact1to1, settings, '2026-11', '2026-11-04');
  assert.equal(eval0.hasReachedProfit1to1, true);
  assert.equal(eval0.hasExceededProfit1to1, false);
  assert.equal(eval0.lossesBelowProfit1to1, 0);
  assert.equal(eval0.alertLevel, 'NONE');
  assert.equal(eval0.primaryReason, 'SAFE');

  // D) Drops BELOW 1:1 with 1x loss (+2.2M) -> YELLOW caution (BEP ignored)
  const oneLossBelow: TradeEntry[] = [
    ...exact1to1,
    makeTrade({ id: 'p3', date: '2026-11-05', time: '15:00', pnl: -300000 }),
    makeTrade({ id: 'p4', date: '2026-11-06', time: '15:00', pnl: 0 }),
  ];
  const eval1 = evaluateMonthlyRisk(oneLossBelow, settings, '2026-11', '2026-11-06');
  assert.equal(eval1.lossesBelowProfit1to1, 1);
  assert.equal(eval1.alertLevel, 'YELLOW');
  assert.equal(eval1.primaryReason, 'PROFIT_1TO1_CAUTION');

  // E) Drops BELOW 1:1 with 2x loss (small win in between stays < 1:1) -> RED alert
  const twoLossBelow: TradeEntry[] = [
    ...oneLossBelow,
    makeTrade({ id: 'p5', date: '2026-11-09', time: '14:00', pnl: 150000 }), // +2.35M still < 2.5M
    makeTrade({ id: 'p6', date: '2026-11-10', time: '19:00', pnl: -250000 }), // +2.1M < 2.5M
  ];
  const eval2 = evaluateMonthlyRisk(twoLossBelow, settings, '2026-11', '2026-11-10');
  assert.equal(eval2.lossesBelowProfit1to1, 2);
  assert.equal(eval2.alertLevel, 'RED');
  assert.equal(eval2.primaryReason, 'PROFIT_1TO1_RED');
  assert.ok(eval2.netPnL > 0);
});

test('evaluateMonthlyRisk enforces weekly loss count rules (3x yellow, 4x red) across month boundary', () => {
  const settings: RiskSettings = {
    monthlyLossLimit: 10000000, // large limit so drawdown % stays < 40%
    warningThresholdPct: 75,
    lossCalcMode: 'net',
    initialCapital: 50000000,
  };

  // Week Mon 2026-11-30 .. Sun 2026-12-06
  const twoLosses: TradeEntry[] = [
    makeTrade({ id: 'w-pos', date: '2026-11-05', pnl: 500000 }), // keep Nov net P&L positive to isolate weekly rule
    makeTrade({ id: 'w0', date: '2026-11-27', pnl: -100000 }),   // previous week -> ignored
    makeTrade({ id: 'w1', date: '2026-11-30', pnl: -200000 }),   // Mon (prev month, same week!)
    makeTrade({ id: 'w2', date: '2026-12-01', pnl: 0 }),         // BEP -> ignored
    makeTrade({ id: 'w3', date: '2026-12-02', pnl: -200000 }),   // Wed
  ];
  const eval2 = evaluateMonthlyRisk(twoLosses, settings, '2026-12', '2026-12-04');
  assert.equal(eval2.weeklyLossCount, 2);
  assert.equal(eval2.weeklyStartDate, '2026-11-30');
  assert.equal(eval2.weeklyEndDate, '2026-12-06');
  assert.equal(eval2.alertLevel, 'NONE');

  // 3rd loss in same week -> YELLOW (WEEKLY_LOSS_3_YELLOW)
  const threeLosses = [...twoLosses, makeTrade({ id: 'w4', date: '2026-12-03', pnl: -200000 })];
  const eval3 = evaluateMonthlyRisk(threeLosses, settings, '2026-12', '2026-12-04');
  assert.equal(eval3.weeklyLossCount, 3);
  assert.equal(eval3.alertLevel, 'YELLOW');
  assert.equal(eval3.primaryReason, 'WEEKLY_LOSS_3_YELLOW');

  // 4th loss in same week -> RED (WEEKLY_LOSS_4_RED)
  const fourLosses = [...threeLosses, makeTrade({ id: 'w5', date: '2026-12-04', pnl: -200000 })];
  const eval4 = evaluateMonthlyRisk(fourLosses, settings, '2026-12', '2026-12-04');
  assert.equal(eval4.weeklyLossCount, 4);
  assert.equal(eval4.alertLevel, 'RED');
  assert.equal(eval4.primaryReason, 'WEEKLY_LOSS_4_RED');
});

test('evaluateMonthlyRisk shows light reminder next month whenever previous month total net P&L is negative', () => {
  const settings: RiskSettings = {
    monthlyLossLimit: 5000000,
    warningThresholdPct: 75,
    lossCalcMode: 'net',
    initialCapital: 25000000,
  };

  // Dec 2026 net PnL = -500.000 (well BELOW the 5M limit, yet still negative!) -> Jan 2027 gets light reminder
  const smallMinusTrades: TradeEntry[] = [
    makeTrade({ id: 'pm1', date: '2026-12-10', pnl: 1000000 }),
    makeTrade({ id: 'pm2', date: '2026-12-15', pnl: -1500000 }),
  ];

  // Across year boundary: prevMonthStr for 2027-01 must be 2026-12
  const janEval = evaluateMonthlyRisk(smallMinusTrades, settings, '2027-01', '2027-01-04');
  assert.equal(janEval.prevMonthStr, '2026-12');
  assert.equal(janEval.prevMonthNetPnL, -500000);
  assert.equal(janEval.prevMonthUsedLoss, 500000);
  assert.equal(janEval.prevMonthExceededLimit, true);
  assert.equal(janEval.alertLevel, 'YELLOW');
  assert.equal(janEval.primaryReason, 'PREV_MONTH_LOSS_EXCEEDED_YELLOW');

  // If current month also hits 60% loss, RED stays primary but prevMonthExceededLimit stays true
  const janRed = evaluateMonthlyRisk(
    [...smallMinusTrades, makeTrade({ id: 'jm1', date: '2027-01-04', pnl: -3000000 })],
    settings,
    '2027-01',
    '2027-01-04',
  );
  assert.equal(janRed.alertLevel, 'RED');
  assert.equal(janRed.primaryReason, 'LOSS_60_RED');
  assert.equal(janRed.prevMonthExceededLimit, true);
  assert.ok(janRed.triggerReasons.includes('PREV_MONTH_LOSS_EXCEEDED_YELLOW'));

  // Feb 2027 checks Jan 2027 (-3.000.000, still negative even though < 5M limit) -> light reminder active!
  const febEval = evaluateMonthlyRisk(
    [...smallMinusTrades, makeTrade({ id: 'jm1', date: '2027-01-04', pnl: -3000000 })],
    settings,
    '2027-02',
    '2027-02-02',
  );
  assert.equal(febEval.prevMonthNetPnL, -3000000);
  assert.equal(febEval.prevMonthExceededLimit, true);
  assert.equal(febEval.alertLevel, 'YELLOW');
  assert.equal(febEval.primaryReason, 'PREV_MONTH_LOSS_EXCEEDED_YELLOW');

  // Positive net P&L (even in gross mode with big gross losses) does NOT trigger previous-month reminder
  const positiveNetEval = evaluateMonthlyRisk(
    [
      makeTrade({ id: 'gm1', date: '2026-12-10', pnl: 7000000 }),
      makeTrade({ id: 'gm2', date: '2026-12-15', pnl: -6000000 }),
    ],
    { ...settings, lossCalcMode: 'gross' },
    '2027-01',
    '2027-01-04',
  );
  assert.equal(positiveNetEval.prevMonthNetPnL, 1000000);
  assert.equal(positiveNetEval.prevMonthExceededLimit, false);
  assert.equal(positiveNetEval.alertLevel, 'NONE');
  assert.equal(positiveNetEval.primaryReason, 'SAFE');

  // Exact BEP (0) net P&L also does NOT trigger reminder
  const bepEval = evaluateMonthlyRisk(
    [
      makeTrade({ id: 'bm1', date: '2026-12-10', pnl: 1000000 }),
      makeTrade({ id: 'bm2', date: '2026-12-15', pnl: -1000000 }),
    ],
    settings,
    '2027-01',
    '2027-01-04',
  );
  assert.equal(bepEval.prevMonthNetPnL, 0);
  assert.equal(bepEval.prevMonthExceededLimit, false);
  assert.equal(bepEval.alertLevel, 'NONE');
});

test('isTradingDay and getLatestTradingDateStr exclude Saturday and Sunday', () => {
  assert.equal(isTradingDay('2026-12-11'), true); // Friday
  assert.equal(isTradingDay('2026-12-12'), false); // Saturday
  assert.equal(isTradingDay('2026-12-13'), false); // Sunday
  assert.equal(isTradingDay('2026-12-14'), true); // Monday

  assert.equal(getLatestTradingDateStr(new Date(2026, 11, 12, 10, 0)), '2026-12-11'); // Sat -> Fri
  assert.equal(getLatestTradingDateStr(new Date(2026, 11, 13, 10, 0)), '2026-12-11'); // Sun -> Fri
  assert.equal(getLatestTradingDateStr(new Date(2026, 11, 10, 10, 0)), '2026-12-10'); // Thu -> Thu
});

test('demo state starts in RED warning state (77% >= 60%) and uses Mon-Fri trading days only', () => {
  const demoSat = createDemoState(new Date(2026, 11, 12, 9, 0)); // Saturday Dec 12, 2026
  const risk = evaluateMonthlyRisk(demoSat.trades, demoSat.settings, '2026-12');
  assert.equal(risk.status, 'APPROACHING');
  assert.equal(risk.alertLevel, 'RED');
  assert.equal(risk.primaryReason, 'LOSS_60_RED');
  assert.ok(risk.pctUsed >= 60 && risk.pctUsed < 100);
  assert.ok(demoSat.trades.every((t) => isTradingDay(t.date)));

  const demoNov = createDemoState(new Date(2026, 10, 1, 9, 0)); // Sunday Nov 1, 2026
  assert.ok(demoNov.trades.every((t) => isTradingDay(t.date)));
});

test('computeMetrics and filterTradesByPeriod compute accurate KPIs for custom and monthly ranges', () => {
  const trades: TradeEntry[] = [
    makeTrade({ id: '1', date: '2026-11-21', direction: 'BUY', lot: 0.05, pnl: 1500000 }),
    makeTrade({ id: '2', date: '2026-11-21', direction: 'SELL', lot: 0.10, pnl: -500000 }),
    makeTrade({ id: '3', date: '2026-11-21', direction: 'BUY', lot: 0.05, pnl: 0 }),
    makeTrade({ id: '4', date: '2026-11-15', direction: 'SELL', lot: 0.05, pnl: 800000 }),
  ];

  // Swapped custom dates should auto-normalize start <= end
  const customSingleRange = getPeriodRange('custom', '2026-11', '2026-11-21', '2026-11-21');
  const dayTrades = filterTradesByPeriod(trades, customSingleRange);
  assert.equal(dayTrades.length, 3);

  const customSpanRange = getPeriodRange('custom', '2026-11', '2026-11-21', '2026-11-15');
  assert.equal(customSpanRange.start, '2026-11-15');
  assert.equal(customSpanRange.end, '2026-11-21');
  assert.equal(filterTradesByPeriod(trades, customSpanRange).length, 4);

  const metrics = computeMetrics(dayTrades);
  assert.equal(metrics.totalPnL, 1000000);
  assert.equal(metrics.wins, 1);
  assert.equal(metrics.losses, 1);
  assert.equal(metrics.beps, 1);
  assert.equal(metrics.winRate, 50); // 1 win out of 2 decided (1W + 1L)
  assert.equal(metrics.profitFactor, 3); // 1.5M / 0.5M
  assert.equal(Number(metrics.totalLot.toFixed(2)), 0.2);
  assert.equal(metrics.best, 1500000);
  assert.equal(metrics.worst, -500000);
});

test('calculateXauusdPips handles BUY and SELL moves accurately', () => {
  assert.equal(calculateXauusdPips({ direction: 'BUY', entry: 2650, exit: 2662 }), 120);
  assert.equal(calculateXauusdPips({ direction: 'SELL', entry: 2660, exit: 2652.5 }), 75);
  assert.equal(calculateXauusdPips({ direction: 'BUY', entry: null, exit: 2650 }), null);
});

test('parseAndValidateImport and mergeOrReplaceState handle valid, invalid, and duplicate IDs', () => {
  assert.throws(() => parseAndValidateImport('{"foo": 123}'));

  const payload = parseAndValidateImport(
    JSON.stringify({
      settings: { monthlyLossLimit: 8000000, warningThresholdPct: 80, lossCalcMode: 'gross' },
      trades: [
        { id: 'demo_tr_01', date: '2026-11-21', direction: 'SELL', lot: 0.05, pnl: -400000, setup: 'Supply & Demand' },
      ],
    }),
  );

  assert.equal(payload.trades.length, 1);
  assert.equal(payload.trades[0].pair, 'XAUUSD');
  assert.equal(payload.trades[0].setup, 'Supply & Demand');

  const demo = createDemoState(new Date(2026, 10, 21, 9, 0));
  const merged = mergeOrReplaceState(demo, payload, 'merge');
  assert.equal(merged.trades.length, demo.trades.length + 1);
  assert.equal(new Set(merged.trades.map((t) => t.id)).size, merged.trades.length);

  const replaced = mergeOrReplaceState(demo, payload, 'replace');
  assert.equal(replaced.trades.length, 1);
  assert.equal(replaced.settings.monthlyLossLimit, 8000000);
  assert.equal(replaced.settings.lossCalcMode, 'gross');
});

test('buildChartDatasets and buildCsvContent generate weekday-only daily output', () => {
  const demo = createDemoState(new Date(2026, 10, 20, 9, 0));
  const range = getPeriodRange('monthly', '2026-11', '2026-11-01', '2026-11-20');
  const periodTrades = filterTradesByPeriod(demo.trades, range);
  const charts = buildChartDatasets(demo.trades, range, periodTrades, '2026-11');

  assert.equal(charts.barLabels.length, 21); // November 2026 has 21 Mon-Fri weekdays
  assert.ok(charts.eqValues.length > 1);

  const customRange = getPeriodRange('custom', '2026-11', '2026-11-15', '2026-11-21');
  const customTrades = filterTradesByPeriod(demo.trades, customRange);
  const customCharts = buildChartDatasets(demo.trades, customRange, customTrades, '2026-11');
  assert.equal(customCharts.barLabels.length, 5); // Mon Nov 16 .. Fri Nov 20

  const csv = buildCsvContent(demo.trades);
  assert.ok(csv.startsWith('\uFEFFID,Tanggal,Jam,Pair'));
  assert.ok(csv.includes('XAUUSD'));
});

test('buildMonthlyCalendarGrid shows Monday-Friday only and excludes Saturday & Sunday', () => {
  const trades: TradeEntry[] = [
    makeTrade({ id: 'a1', date: '2026-11-03', pnl: 1500000 }),
    makeTrade({ id: 'a2', date: '2026-11-03', pnl: 400000 }),
    makeTrade({ id: 'a3', date: '2026-11-06', pnl: -2300000 }),
    makeTrade({ id: 'a4', date: '2026-11-11', pnl: 0 }),
    makeTrade({ id: 'a5', date: '2026-10-15', pnl: 999999 }), // different month ignored
  ];

  // November 2026 starts on Sunday Nov 1 -> first trading day is Mon Nov 2 (leadingEmptyCount = 0, 21 weekdays)
  const cal = buildMonthlyCalendarGrid(trades, '2026-11');
  assert.equal(cal.leadingEmptyCount, 0);
  assert.equal(cal.days.length, 21);
  assert.ok(cal.days.every((d) => isTradingDay(d.date)));
  assert.equal(cal.tradingDays, 3);
  assert.equal(cal.profitDays, 1);
  assert.equal(cal.lossDays, 1);
  assert.equal(cal.bepDays, 1);
  assert.equal(cal.totalTrades, 4);
  assert.equal(cal.totalPnL, -400000);

  const nov2 = cal.days[0]; // 2 Nov (Mon, no trades)
  assert.equal(nov2.date, '2026-11-02');
  assert.equal(nov2.tradeCount, 0);

  const nov3 = cal.days[1]; // 3 Nov (Tue)
  assert.equal(nov3.date, '2026-11-03');
  assert.equal(nov3.tradeCount, 2);
  assert.equal(nov3.netPnL, 1900000);

  const nov6 = cal.days[4]; // 6 Nov (Fri)
  assert.equal(nov6.date, '2026-11-06');
  assert.equal(nov6.tradeCount, 1);
  assert.equal(nov6.netPnL, -2300000);

  // December 2026 starts on Tuesday Dec 1 -> 1 leading empty (Monday), 23 weekdays
  const decCal = buildMonthlyCalendarGrid([], '2026-12');
  assert.equal(decCal.leadingEmptyCount, 1);
  assert.equal(decCal.days.length, 23);
  assert.equal(decCal.days[0].date, '2026-12-01');
  assert.ok(decCal.days.every((d) => isTradingDay(d.date)));
});

