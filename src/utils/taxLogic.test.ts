import test from 'node:test';
import assert from 'node:assert/strict';
import type { TradeEntry } from '../types/trading';
import {
  calculateAnnualTaxReport,
  calculateProgressivePph,
  getAvailableTaxYears,
  roundDownPkp,
} from './taxLogic';

function makeYearTrade(id: string, date: string, pnl: number): TradeEntry {
  return {
    id,
    pair: 'XAUUSD',
    date,
    time: '15:00',
    direction: pnl >= 0 ? 'BUY' : 'SELL',
    lot: 0.05,
    session: 'London',
    entry: 2650,
    exit: 2660,
    pnl,
    setup: 'Breakout',
    emotion: 'Disiplin Sesuai Plan',
    notes: '',
  };
}

test('roundDownPkp rounds down to nearest thousand per Pasal 17 ayat (4) UU PPh', () => {
  assert.equal(roundDownPkp(0), 0);
  assert.equal(roundDownPkp(-100000), 0);
  assert.equal(roundDownPkp(12_345_678), 12_345_000);
  assert.equal(roundDownPkp(60_000_999), 60_000_000);
});

test('calculateProgressivePph applies UU HPP 5% / 15% / 25% / 30% / 35% layers accurately', () => {
  // PKP = 100.000.000 -> 60jt * 5% (3jt) + 40jt * 15% (6jt) = 9.000.000
  const r1 = calculateProgressivePph(100_000_000);
  assert.equal(r1.totalTax, 9_000_000);
  assert.equal(r1.brackets[0].taxAmount, 3_000_000);
  assert.equal(r1.brackets[1].taxAmount, 6_000_000);
  assert.equal(r1.brackets[2].taxAmount, 0);

  // PKP = 600.000.000 ->
  // L1: 60jt * 5% = 3.000.000
  // L2: 190jt * 15% = 28.500.000
  // L3: 250jt * 25% = 62.500.000
  // L4: 100jt * 30% = 30.000.000
  // Total = 124.000.000
  const r2 = calculateProgressivePph(600_000_000);
  assert.equal(r2.totalTax, 124_000_000);
});

test('calculateAnnualTaxReport offsets losses within same year and respects PTKP & tax credits', () => {
  const trades: TradeEntry[] = [
    makeYearTrade('1', '2026-02-10', 180_000_000),
    makeYearTrade('2', '2026-05-14', -30_000_000), // Net trading = 150.000.000
    makeYearTrade('3', '2025-11-20', 90_000_000), // Previous year must not leak into 2026
  ];

  // TK/0 (PTKP 54.000.000) -> PKP = 150jt - 54jt = 96.000.000
  // PPh: 60jt*5% (3jt) + 36jt*15% (5.4jt) = 8.400.000
  const report = calculateAnnualTaxReport(trades, 2026, {
    ptkpCode: 'TK/0',
    otherNetIncomeAnnual: 0,
    taxCreditPaid: 1_000_000,
  });

  assert.equal(report.tradeCount, 2);
  assert.equal(report.tradingGrossProfit, 180_000_000);
  assert.equal(report.tradingGrossLoss, 30_000_000);
  assert.equal(report.tradingNetPnL, 150_000_000);
  assert.equal(report.pkpRounded, 96_000_000);
  assert.equal(report.totalTaxDue, 8_400_000);
  assert.equal(report.taxPayable, 7_400_000);
  assert.equal(report.status, 'TAX_DUE');
  assert.equal(report.monthlyRows[1].netPnL, 180_000_000); // Feb
  assert.equal(report.monthlyRows[4].netPnL, -30_000_000); // Mei

  // Net trading loss year -> taxableTradingIncome = 0, status = NO_PROFIT
  const lossReport = calculateAnnualTaxReport(
    [makeYearTrade('4', '2026-08-05', -5_000_000)],
    2026,
    { ptkpCode: 'TK/0', otherNetIncomeAnnual: 0, taxCreditPaid: 0 },
  );
  assert.equal(lossReport.taxableTradingIncome, 0);
  assert.equal(lossReport.totalTaxDue, 0);
  assert.equal(lossReport.taxPayable, 0);
  assert.equal(lossReport.status, 'NO_PROFIT');

  // Below PTKP -> status = BELOW_PTKP, taxPayable = 0
  const belowPtkp = calculateAnnualTaxReport(
    [makeYearTrade('5', '2026-09-10', 40_000_000)],
    2026,
    { ptkpCode: 'K/1', otherNetIncomeAnnual: 0, taxCreditPaid: 0 },
  );
  assert.equal(belowPtkp.pkpRounded, 0);
  assert.equal(belowPtkp.taxPayable, 0);
  assert.equal(belowPtkp.status, 'BELOW_PTKP');
});

test('getAvailableTaxYears returns unique sorted years including currentYear', () => {
  const years = getAvailableTaxYears(
    [
      makeYearTrade('1', '2024-03-01', 1000000),
      makeYearTrade('2', '2026-12-01', 1000000),
    ],
    2026,
  );
  assert.deepEqual(years, [2026, 2024]);
});
