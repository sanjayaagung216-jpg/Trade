import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import type {
  MonthlyRiskEvaluation,
  PeriodMetrics,
  PeriodRange,
  TaxReportResult,
  TradeEntry,
} from '../types/trading';
import {
  formatDateID,
  formatIDR,
  formatMonthID,
  toLocalDateStr,
} from './tradingLogic';

export interface PdfExportParams {
  range: PeriodRange;
  trades: TradeEntry[];
  metrics: PeriodMetrics;
  risk: MonthlyRiskEvaluation;
  equityCanvas: HTMLCanvasElement | null;
  barCanvas: HTMLCanvasElement | null;
}

export function exportTradingRecapPDF({
  range,
  trades,
  metrics,
  risk,
  equityCanvas,
  barCanvas,
}: PdfExportParams): string {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const margin = 14;
  const contentW = pageW - margin * 2;

  // Header Bar
  doc.setFillColor(17, 24, 39);
  doc.rect(0, 0, pageW, 28, 'F');
  doc.setFillColor(245, 158, 11);
  doc.rect(0, 27, pageW, 1.5, 'F');

  doc.setTextColor(251, 191, 36);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.text('LAPORAN REKAP TRADING XAUUSD (IDR)', margin, 12);

  doc.setTextColor(203, 213, 225);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text(`Periode: ${range.label}`, margin, 19);
  doc.text(
    `Dicetak: ${formatDateID(toLocalDateStr(new Date()))}`,
    pageW - margin,
    19,
    { align: 'right' },
  );

  let y = 35;

  // Monthly Risk Guard Status Box
  const isRiskRed = risk.alertLevel === 'RED' || risk.status === 'EXCEEDED';
  const isRiskYellow = !isRiskRed && (risk.alertLevel === 'YELLOW' || risk.status === 'APPROACHING');

  const riskBg: [number, number, number] = isRiskRed
    ? [254, 226, 226]
    : isRiskYellow
      ? [254, 249, 195]
      : [220, 252, 231];
  const riskBorder: [number, number, number] = isRiskRed
    ? [220, 38, 38]
    : isRiskYellow
      ? [202, 138, 4]
      : [22, 163, 74];
  const riskLabel =
    risk.primaryReason === 'LOSS_EXCEEDED_100'
      ? 'STOP TRADING (BATAS 100% TERLAMPAUI)'
      : risk.primaryReason === 'LOSS_60_RED'
        ? 'PERINGATAN MERAH (LOSS >= 60% BATAS)'
        : risk.primaryReason === 'PROFIT_1TO1_RED'
          ? 'PERINGATAN MERAH (TURUN < 1:1 · 2x LOSS)'
          : risk.primaryReason === 'WEEKLY_LOSS_4_RED'
            ? `PERINGATAN MERAH (LOSS MINGGUAN ${risk.weeklyLossCount}x)`
            : risk.primaryReason === 'LOSS_40_YELLOW'
              ? 'PERINGATAN KUNING (LOSS >= 40% BATAS)'
              : risk.primaryReason === 'PROFIT_1TO1_CAUTION'
                ? 'PERINGATAN KUNING (TURUN < 1:1 · 1x LOSS)'
                : risk.primaryReason === 'PROFIT_1TO1_RETURNED_YELLOW'
                  ? 'PERINGATAN KUNING (PROFIT > 1:1 KEMBALI KE 1:1)'
                  : risk.primaryReason === 'WEEKLY_LOSS_3_YELLOW'
                    ? `PERINGATAN KUNING (LOSS MINGGUAN ${risk.weeklyLossCount}x)`
                    : risk.primaryReason === 'PREV_MONTH_LOSS_EXCEEDED_YELLOW'
                      ? `PERINGATAN RINGAN (BULAN ${formatMonthID(risk.prevMonthStr).toUpperCase()} MINUS)`
                      : isRiskYellow
                        ? 'PERINGATAN KUNING (MENDEKATI BATAS)'
                        : 'AMAN';

  doc.setFillColor(...riskBg);
  doc.setDrawColor(...riskBorder);
  doc.roundedRect(margin, y, contentW, 21, 2, 2, 'FD');

  doc.setTextColor(...riskBorder);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.text(
    `PROTEKSI LOSS BULAN BERJALAN (${formatMonthID(risk.monthStr)}): ${riskLabel}`,
    margin + 4,
    y + 6,
  );

  const profit1to1Summary = risk.isAboveProfit1to1Now
    ? 'Di atas 1:1'
    : risk.hasReturnedToProfit1to1 && risk.lossesBelowProfit1to1 === 0
      ? 'Kembali ke 1:1'
      : risk.hasReachedProfit1to1
        ? `${risk.netPnL < risk.limit ? `Turun < 1:1 (${risk.lossesBelowProfit1to1}x loss)` : 'Tepat 1:1'}`
        : 'Belum';

  doc.setTextColor(30, 41, 59);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
  doc.text(
    `Loss: ${formatIDR(risk.usedLoss)}/${formatIDR(risk.limit)} (${risk.pctUsed.toFixed(1)}%) | Profit 1:1: ${profit1to1Summary} | Loss Minggu Ini: ${risk.weeklyLossCount}x`,
    margin + 4,
    y + 12,
  );

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.8);
  doc.text(
    risk.prevMonthExceededLimit
      ? `Peringatan Ringan: Total P&L bersih bulan lalu (${formatMonthID(risk.prevMonthStr)}) minus (${formatIDR(risk.prevMonthNetPnL)}). Lebih berhati-hati bulan ini!`
      : 'Pengingat Disiplin: Jaga risiko Anda — ingat, cari uang itu susah. Tetap disiplin pada plan!',
    margin + 4,
    y + 17.5,
  );

  y += 26;

  // Summary KPI Grid (2 rows x 3 cols)
  const kpis = [
    { label: 'Total P&L Bersih', val: formatIDR(metrics.totalPnL, metrics.totalPnL > 0) },
    {
      label: 'Win Rate',
      val: `${metrics.winRate.toFixed(1)}% (${metrics.wins}W/${metrics.losses}L/${metrics.beps}B)`,
    },
    {
      label: 'Total Trade & Lot',
      val: `${metrics.total} Trade (${metrics.totalLot.toFixed(2)} Lot)`,
    },
    {
      label: 'Profit Factor',
      val: metrics.profitFactor === Infinity ? 'MAX' : metrics.profitFactor.toFixed(2),
    },
    {
      label: 'Trade Terbaik',
      val: formatIDR(metrics.best, metrics.best > 0),
    },
    {
      label: 'Trade Terburuk',
      val: formatIDR(metrics.worst, metrics.worst > 0),
    },
  ];

  const boxW = (contentW - 8) / 3;
  const boxH = 15;
  kpis.forEach((k, idx) => {
    const col = idx % 3;
    const row = Math.floor(idx / 3);
    const bx = margin + col * (boxW + 4);
    const by = y + row * (boxH + 3);

    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(203, 213, 225);
    doc.roundedRect(bx, by, boxW, boxH, 1.5, 1.5, 'FD');

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text(k.label, bx + 3, by + 5.5);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(15, 23, 42);
    doc.text(k.val, bx + 3, by + 11.5);
  });

  y += boxH * 2 + 10;

  // Embedded Charts (Equity & Bar side by side on dark card)
  if (equityCanvas && barCanvas) {
    const chartCardW = (contentW - 4) / 2;
    const chartCardH = 52;

    doc.setFillColor(17, 24, 39);
    doc.roundedRect(margin, y, chartCardW, chartCardH, 2, 2, 'F');
    doc.roundedRect(margin + chartCardW + 4, y, chartCardW, chartCardH, 2, 2, 'F');

    doc.setTextColor(251, 191, 36);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.text('Kurva Ekuitas / Kumulatif P&L', margin + 3, y + 5.5);
    doc.text('Grafik P&L per Periode', margin + chartCardW + 7, y + 5.5);

    try {
      const eqImg = equityCanvas.toDataURL('image/png', 1.0);
      const barImg = barCanvas.toDataURL('image/png', 1.0);
      doc.addImage(eqImg, 'PNG', margin + 2, y + 7, chartCardW - 4, chartCardH - 9);
      doc.addImage(
        barImg,
        'PNG',
        margin + chartCardW + 6,
        y + 7,
        chartCardW - 4,
        chartCardH - 9,
      );
    } catch {
      // Ignore canvas export failures if canvas is detached
    }
    y += chartCardH + 8;
  }

  // Journal Table via AutoTable
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.text(`Rincian Jurnal Log XAUUSD (${trades.length} Entri)`, margin, y);
  y += 3;

  const tableRows = [...trades]
    .sort((a, b) => `${b.date} ${b.time || ''}`.localeCompare(`${a.date} ${a.time || ''}`))
    .map((t, idx) => {
      const pnl = Number(t.pnl) || 0;
      return [
        idx + 1,
        `${t.date}\n${t.time || '-'}`,
        t.direction,
        Number(t.lot || 0).toFixed(2),
        t.session || '-',
        `${t.setup || '-'}\n(${t.emotion || '-'})`,
        formatIDR(pnl, pnl > 0),
        t.notes || '-',
      ];
    });

  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    head: [['No', 'Tanggal/Jam', 'Arah', 'Lot', 'Sesi', 'Setup & Emosi', 'P&L (Rp)', 'Catatan']],
    body: tableRows.length
      ? tableRows
      : [['-', '-', '-', '-', '-', 'Belum ada entri trade', '-', '-']],
    theme: 'grid',
    styles: {
      fontSize: 7.5,
      cellPadding: 2.2,
      overflow: 'linebreak',
      textColor: [30, 41, 59],
    },
    headStyles: {
      fillColor: [17, 24, 39],
      textColor: [251, 191, 36],
      fontStyle: 'bold',
    },
    columnStyles: {
      0: { cellWidth: 8, halign: 'center' },
      1: { cellWidth: 21 },
      2: { cellWidth: 12, halign: 'center', fontStyle: 'bold' },
      3: { cellWidth: 11, halign: 'right' },
      4: { cellWidth: 18 },
      5: { cellWidth: 34 },
      6: { cellWidth: 26, halign: 'right', fontStyle: 'bold' },
      7: { cellWidth: 'auto' },
    },
    didParseCell: (data) => {
      if (data.section === 'body' && data.column.index === 6) {
        const txt = String(data.cell.raw || '');
        if (txt.startsWith('+')) data.cell.styles.textColor = [5, 150, 105];
        else if (txt.startsWith('-')) data.cell.styles.textColor = [220, 38, 38];
      }
    },
  });

  const pageCount = doc.getNumberOfPages();
  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text(
      `XAUUSD Pro Recap · Halaman ${i} dari ${pageCount}`,
      pageW / 2,
      pageH - 8,
      { align: 'center' },
    );
  }

  const fileName = `Rekap-XAUUSD-${range.type}-${toLocalDateStr(new Date())}.pdf`;
  doc.save(fileName);
  return fileName;
}

export function exportTaxReportPDF(report: TaxReportResult): string {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const margin = 14;
  const contentW = pageW - margin * 2;

  // Header
  doc.setFillColor(17, 24, 39);
  doc.rect(0, 0, pageW, 28, 'F');
  doc.setFillColor(245, 158, 11);
  doc.rect(0, 27, pageW, 1.5, 'F');

  doc.setTextColor(251, 191, 36);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text(`LAPORAN PAJAK PPh TRADING XAUUSD — TAHUN ${report.year}`, margin, 12);

  doc.setTextColor(203, 213, 225);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text(
    `Dasar Aturan: UU No. 7 Tahun 2021 (UU HPP) & PMK No. 101/PMK.010/2016 · Status PTKP: ${report.ptkpCode}`,
    margin,
    19,
  );
  doc.text(
    `Dicetak: ${formatDateID(toLocalDateStr(new Date()))}`,
    pageW - margin,
    19,
    { align: 'right' },
  );

  let y = 34;

  // Summary Box
  const isDue = report.status === 'TAX_DUE';
  const boxBg: [number, number, number] = isDue ? [255, 247, 237] : [236, 253, 245];
  const boxBorder: [number, number, number] = isDue ? [234, 88, 12] : [5, 150, 105];

  doc.setFillColor(...boxBg);
  doc.setDrawColor(...boxBorder);
  doc.roundedRect(margin, y, contentW, 22, 2, 2, 'FD');

  doc.setTextColor(...boxBorder);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  const statusTitle =
    report.status === 'TAX_DUE'
      ? `TOTAL PPh YANG HARUS DIBAYAR (PPh PASAL 29): ${formatIDR(report.taxPayable)}`
      : report.status === 'OVERPAID'
        ? `STATUS PAJAK: LEBIH BAYAR (${formatIDR(report.taxOverpaid)})`
        : report.status === 'BELOW_PTKP'
          ? 'STATUS PAJAK: NIHIL (PENGHASILAN DI BAWAH PTKP / TERTUTUP KREDIT PAJAK)'
          : 'STATUS PAJAK: NIHIL (NET TRADING TAHUN INI RUGI / IMPAS)';
  doc.text(statusTitle, margin + 4, y + 7);

  doc.setTextColor(30, 41, 59);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text(
    `PPh Terutang Setahun: ${formatIDR(report.totalTaxDue)} | Kredit Pajak: ${formatIDR(report.taxCreditPaid)} | Tarif Efektif: ${report.effectiveRateOnNetPct.toFixed(2)}%`,
    margin + 4,
    y + 13.5,
  );
  doc.text(
    `Batas Setor & Lapor SPT Tahunan Orang Pribadi: 31 Maret ${report.year + 1} (via Coretax / DJP Online)`,
    margin + 4,
    y + 18.5,
  );

  y += 28;

  // Worksheet Table
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('1. Kertas Kerja Perhitungan Penghasilan Kena Pajak & PPh Terutang', margin, y);
  y += 3;

  const worksheetRows: Array<[string, string]> = [
    ['Total Gross Profit Trading XAUUSD', formatIDR(report.tradingGrossProfit, true)],
    ['Total Gross Loss Trading XAUUSD (Pengurang Tahun Sama)', `-${formatIDR(report.tradingGrossLoss)}`],
    ['Net Profit / Loss Trading XAUUSD', formatIDR(report.tradingNetPnL, report.tradingNetPnL > 0)],
    ['Penghasilan Neto Trading Kena Pajak (Min. Rp 0)', formatIDR(report.taxableTradingIncome)],
    ['Penghasilan Neto Non-Trading Setahun', formatIDR(report.otherNetIncomeAnnual)],
    ['Total Penghasilan Neto Setahun', formatIDR(report.totalNetIncome)],
    [`Pengurang PTKP (${report.ptkpLabel})`, `-${formatIDR(report.ptkpAmount)}`],
    ['Penghasilan Kena Pajak (PKP — Dibulatkan Ribuan Penuh)', formatIDR(report.pkpRounded)],
    ['Total PPh Terutang Setahun (Tarif Progresif Pasal 17)', formatIDR(report.totalTaxDue)],
    ['Porsi PPh dari Trading XAUUSD', formatIDR(report.incrementalTradingTax)],
    ['Kredit Pajak / PPh Sudah Dipotong Pihak Lain', `-${formatIDR(report.taxCreditPaid)}`],
    [
      report.taxOverpaid > 0
        ? 'Status PPh Lebih Bayar'
        : 'TOTAL PPh KURANG BAYAR (YANG HARUS DISETOR)',
      report.taxOverpaid > 0
        ? formatIDR(report.taxOverpaid)
        : formatIDR(report.taxPayable),
    ],
    ['Estimasi Sisihan Pajak per Bulan (12 Bulan)', formatIDR(report.monthlyInstallmentEstimate)],
    ['Total Penghasilan Bersih Setelah Pajak', formatIDR(report.netIncomeAfterTax)],
  ];

  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    head: [['Komponen Perhitungan Pajak', 'Nominal (IDR)']],
    body: worksheetRows,
    theme: 'grid',
    styles: { fontSize: 8, cellPadding: 2.2, textColor: [30, 41, 59] },
    headStyles: { fillColor: [17, 24, 39], textColor: [251, 191, 36], fontStyle: 'bold' },
    columnStyles: {
      0: { cellWidth: 'auto' },
      1: { cellWidth: 52, halign: 'right', fontStyle: 'bold' },
    },
    didParseCell: (data) => {
      if (data.section === 'body' && data.row.index === 11) {
        data.cell.styles.fillColor = [254, 243, 199];
        data.cell.styles.textColor = [146, 64, 14];
        data.cell.styles.fontStyle = 'bold';
      }
    },
  });

  const afterWorksheetY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? y + 70;
  y = afterWorksheetY + 7;

  // Progressive Brackets Table
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('2. Rincian Lapisan Tarif Progresif Pasal 17 UU HPP', margin, y);
  y += 3;

  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    head: [['Lapisan PKP', 'Tarif', 'PKP Kena Tarif', 'PPh Lapisan (Rp)']],
    body: [
      ...report.brackets.map((b) => [
        b.label,
        `${b.ratePct}%`,
        formatIDR(b.taxableAmount),
        formatIDR(b.taxAmount),
      ]),
      ['TOTAL PPh TERUTANG SETAHUN', '-', formatIDR(report.pkpRounded), formatIDR(report.totalTaxDue)],
    ],
    theme: 'grid',
    styles: { fontSize: 8, cellPadding: 2.2, textColor: [30, 41, 59] },
    headStyles: { fillColor: [17, 24, 39], textColor: [251, 191, 36], fontStyle: 'bold' },
    columnStyles: {
      0: { cellWidth: 'auto' },
      1: { cellWidth: 18, halign: 'center' },
      2: { cellWidth: 44, halign: 'right' },
      3: { cellWidth: 44, halign: 'right', fontStyle: 'bold' },
    },
  });

  // Page 2 for Monthly Breakdown & SPT Notes
  doc.addPage();
  y = 18;
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.text(`3. Rekap P&L Trading XAUUSD Bulanan — Tahun Pajak ${report.year}`, margin, y);
  y += 3;

  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    head: [['Bulan', 'Jumlah Trade', 'Gross Profit (Rp)', 'Gross Loss (Rp)', 'Net P&L (Rp)']],
    body: [
      ...report.monthlyRows.map((m) => [
        m.monthName,
        String(m.tradeCount),
        formatIDR(m.grossProfit),
        m.grossLoss > 0 ? `-${formatIDR(m.grossLoss)}` : 'Rp 0',
        formatIDR(m.netPnL, m.netPnL > 0),
      ]),
      [
        `TOTAL TAHUN ${report.year}`,
        String(report.tradeCount),
        formatIDR(report.tradingGrossProfit),
        report.tradingGrossLoss > 0 ? `-${formatIDR(report.tradingGrossLoss)}` : 'Rp 0',
        formatIDR(report.tradingNetPnL, report.tradingNetPnL > 0),
      ],
    ],
    theme: 'grid',
    styles: { fontSize: 8, cellPadding: 2.2, textColor: [30, 41, 59] },
    headStyles: { fillColor: [17, 24, 39], textColor: [251, 191, 36], fontStyle: 'bold' },
    columnStyles: {
      0: { cellWidth: 34, fontStyle: 'bold' },
      1: { cellWidth: 26, halign: 'center' },
      2: { cellWidth: 40, halign: 'right' },
      3: { cellWidth: 40, halign: 'right' },
      4: { cellWidth: 'auto', halign: 'right', fontStyle: 'bold' },
    },
  });

  const afterMonthlyY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 140;
  y = afterMonthlyY + 10;

  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(203, 213, 225);
  doc.roundedRect(margin, y, contentW, 38, 2, 2, 'FD');

  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.text('Catatan Kepatuhan Pajak & Pelaporan SPT Tahunan (Indonesia):', margin + 4, y + 7);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(51, 65, 85);
  const notes = [
    '1. Keuntungan bersih trading forex/komoditi berjangka (XAUUSD) merupakan objek PPh Orang Pribadi (worldwide income) dengan tarif progresif Pasal 17 UU HPP (5% s.d. 35%).',
    '2. Kerugian (loss) dalam tahun pajak yang sama otomatis mengompensasi gross profit sehingga pajak dihitung atas penghasilan neto tahunan.',
    `3. Pembayaran kekurangan pajak (PPh Pasal 29) dan pelaporan SPT Tahunan dilakukan secara self-assessment paling lambat 31 Maret ${report.year + 1} melalui Coretax / DJP Online.`,
    '4. Dokumen ini adalah alat bantu estimasi pembukuan pribadi. Konsultasikan dengan konsultan pajak terdaftar untuk kondisi keuangan yang kompleks.',
  ];
  let noteY = y + 13;
  notes.forEach((line) => {
    const wrapped = doc.splitTextToSize(line, contentW - 8);
    doc.text(wrapped, margin + 4, noteY);
    noteY += wrapped.length * 4 + 1.5;
  });

  const pageCount = doc.getNumberOfPages();
  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text(
      `XAUUSD Pro Recap · Laporan Pajak ${report.year} · Halaman ${i} dari ${pageCount}`,
      pageW / 2,
      pageH - 8,
      { align: 'center' },
    );
  }

  const fileName = `Laporan-Pajak-XAUUSD-${report.year}.pdf`;
  doc.save(fileName);
  return fileName;
}

