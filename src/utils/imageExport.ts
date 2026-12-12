import type { TradeEntry } from '../types/trading';
import {
  buildMonthlyCalendarGrid,
  formatCompactIDR,
  formatDateID,
  formatIDR,
  formatMonthID,
  toLocalDateStr,
} from './tradingLogic';

export interface CalendarImageExportParams {
  trades: TradeEntry[];
  monthStr: string;
}

const WEEKDAY_HEADERS = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum'];

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

/**
 * Exports ONLY the "Kalender Rekap Bulanan (P&L Harian)" section as a crisp
 * PNG image sized for clean viewing on mobile phones and sharing.
 */
export async function exportTradingRecapImage({
  trades,
  monthStr,
}: CalendarImageExportParams): Promise<string> {
  const calendar = buildMonthlyCalendarGrid(trades, monthStr);
  const todayStr = toLocalDateStr(new Date());

  const cols = 5;
  const totalCells = calendar.leadingEmptyCount + calendar.days.length;
  const rowsCount = Math.ceil(totalCells / cols);

  const width = 1160;
  const outerPad = 36;
  const cardPad = 36;
  const cardW = width - outerPad * 2;
  const gridW = cardW - cardPad * 2;
  const gap = 14;
  const cellW = (gridW - gap * (cols - 1)) / cols;
  const cellH = 124;

  const headerH = 130;
  const weekdayHeaderH = 38;
  const gridH = rowsCount * cellH + (rowsCount - 1) * gap;
  const footerH = 54;
  const cardH = cardPad + headerH + weekdayHeaderH + gridH + footerH;
  const totalHeight = outerPad * 2 + cardH;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = totalHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context tidak tersedia.');
  }

  // Page Background
  ctx.fillStyle = '#090d16';
  ctx.fillRect(0, 0, width, totalHeight);

  // Outer Calendar Card
  drawRoundedRect(ctx, outerPad, outerPad, cardW, cardH, 20);
  ctx.fillStyle = '#111827';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#1e293b';
  ctx.stroke();

  const innerX = outerPad + cardPad;
  const innerY = outerPad + cardPad;

  // Brand badge + Header Title
  drawRoundedRect(ctx, innerX, innerY, 54, 54, 12);
  ctx.fillStyle = '#f59e0b';
  ctx.fill();
  ctx.fillStyle = '#090d16';
  ctx.font = '800 18px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('XAU', innerX + 27, innerY + 34);

  ctx.textAlign = 'left';
  ctx.fillStyle = '#f8fafc';
  ctx.font = '800 28px system-ui, -apple-system, sans-serif';
  ctx.fillText('Kalender Rekap Bulanan (P&L Harian)', innerX + 70, innerY + 26);

  ctx.fillStyle = '#94a3b8';
  ctx.font = '500 17px system-ui, -apple-system, sans-serif';
  ctx.fillText(
    'XAUUSD · IDR · Kalender Trading Senin–Jumat · Ringkasan profit & loss harian',
    innerX + 70,
    innerY + 52,
  );

  // Month Badge & Summary Bar
  const summaryY = innerY + 82;
  ctx.font = '700 22px system-ui, -apple-system, sans-serif';
  ctx.fillStyle = '#fcd34d';
  ctx.fillText(formatMonthID(monthStr), innerX, summaryY + 22);

  // Right-aligned stats: Profit: Xh · Loss: Yh · Net: ...
  ctx.textAlign = 'right';
  const netStr = formatIDR(calendar.totalPnL, calendar.totalPnL > 0);
  const netColor =
    calendar.totalPnL > 0
      ? '#34d399'
      : calendar.totalPnL < 0
        ? '#f87171'
        : '#e2e8f0';

  let cursorX = innerX + gridW;
  ctx.font = '800 19px system-ui, -apple-system, sans-serif';
  ctx.fillStyle = netColor;
  ctx.fillText(netStr, cursorX, summaryY + 22);
  cursorX -= ctx.measureText(netStr).width + 6;

  ctx.font = '500 18px system-ui, -apple-system, sans-serif';
  ctx.fillStyle = '#94a3b8';
  const netPrefix = `· Net: `;
  ctx.fillText(netPrefix, cursorX, summaryY + 22);
  cursorX -= ctx.measureText(netPrefix).width + 10;

  const lossCountStr = `${calendar.lossDays}h`;
  ctx.font = '700 18px system-ui, -apple-system, sans-serif';
  ctx.fillStyle = '#f87171';
  ctx.fillText(lossCountStr, cursorX, summaryY + 22);
  cursorX -= ctx.measureText(lossCountStr).width + 6;

  ctx.font = '500 18px system-ui, -apple-system, sans-serif';
  ctx.fillStyle = '#94a3b8';
  const lossPrefix = `· Loss: `;
  ctx.fillText(lossPrefix, cursorX, summaryY + 22);
  cursorX -= ctx.measureText(lossPrefix).width + 10;

  const profitCountStr = `${calendar.profitDays}h`;
  ctx.font = '700 18px system-ui, -apple-system, sans-serif';
  ctx.fillStyle = '#34d399';
  ctx.fillText(profitCountStr, cursorX, summaryY + 22);
  cursorX -= ctx.measureText(profitCountStr).width + 6;

  ctx.font = '500 18px system-ui, -apple-system, sans-serif';
  ctx.fillStyle = '#94a3b8';
  ctx.fillText('Profit: ', cursorX, summaryY + 22);

  // Divider line
  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(innerX, innerY + headerH - 12);
  ctx.lineTo(innerX + gridW, innerY + headerH - 12);
  ctx.stroke();

  // Weekday Headers
  const weekRowY = innerY + headerH + 14;
  ctx.textAlign = 'center';
  ctx.fillStyle = '#94a3b8';
  ctx.font = '700 16px system-ui, -apple-system, sans-serif';
  WEEKDAY_HEADERS.forEach((dayName, col) => {
    const cx = innerX + col * (cellW + gap) + cellW / 2;
    ctx.fillText(dayName, cx, weekRowY);
  });

  // Calendar Cells
  const gridStartY = innerY + headerH + weekdayHeaderH;

  // 1) Leading empty slots
  for (let idx = 0; idx < calendar.leadingEmptyCount; idx++) {
    const col = idx % cols;
    const row = Math.floor(idx / cols);
    const x = innerX + col * (cellW + gap);
    const y = gridStartY + row * (cellH + gap);

    drawRoundedRect(ctx, x, y, cellW, cellH, 12);
    ctx.fillStyle = 'rgba(11, 16, 27, 0.55)';
    ctx.fill();
    ctx.lineWidth = 1.25;
    ctx.strokeStyle = 'rgba(30, 41, 59, 0.45)';
    ctx.stroke();
  }

  // 2) Month day cells
  calendar.days.forEach((cell, dayIdx) => {
    const slotIdx = calendar.leadingEmptyCount + dayIdx;
    const col = slotIdx % cols;
    const row = Math.floor(slotIdx / cols);
    const x = innerX + col * (cellW + gap);
    const y = gridStartY + row * (cellH + gap);

    const hasTrades = cell.tradeCount > 0;
    const isProfit = hasTrades && cell.netPnL > 0;
    const isLoss = hasTrades && cell.netPnL < 0;
    const isBep = hasTrades && cell.netPnL === 0;
    const isToday = cell.date === todayStr;

    const fill = isProfit
      ? 'rgba(16, 185, 129, 0.12)'
      : isLoss
        ? 'rgba(239, 68, 68, 0.12)'
        : isBep
          ? 'rgba(245, 158, 11, 0.12)'
          : '#0d1320';

    const border = isProfit
      ? 'rgba(16, 185, 129, 0.50)'
      : isLoss
        ? 'rgba(239, 68, 68, 0.50)'
        : isBep
          ? 'rgba(245, 158, 11, 0.50)'
          : '#1e293b';

    drawRoundedRect(ctx, x, y, cellW, cellH, 12);
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.lineWidth = isToday ? 2 : 1.5;
    ctx.strokeStyle = isToday ? '#f59e0b' : border;
    ctx.stroke();

    // Day Number
    ctx.textAlign = 'left';
    ctx.fillStyle = isToday ? '#fbbf24' : '#94a3b8';
    ctx.font = isToday
      ? '800 18px system-ui, -apple-system, sans-serif'
      : '700 17px system-ui, -apple-system, sans-serif';
    ctx.fillText(String(cell.dayNum), x + 13, y + 28);

    if (isToday) {
      ctx.textAlign = 'right';
      ctx.fillStyle = '#fbbf24';
      ctx.font = '700 12px system-ui, -apple-system, sans-serif';
      ctx.fillText('Hari ini', x + cellW - 12, y + 26);
    }

    if (hasTrades) {
      const pnlColor = isProfit
        ? '#34d399'
        : isLoss
          ? '#f87171'
          : '#fcd34d';

      const fullText = formatIDR(cell.netPnL, cell.netPnL > 0);
      const compactText =
        (cell.netPnL > 0 ? '+' : '') + formatCompactIDR(cell.netPnL);

      ctx.textAlign = 'left';
      ctx.fillStyle = pnlColor;
      ctx.font = '800 16px system-ui, -apple-system, sans-serif';
      const displayText =
        ctx.measureText(fullText).width <= cellW - 22 ? fullText : compactText;
      ctx.fillText(displayText, x + 13, y + 80);

      ctx.fillStyle = '#cbd5e1';
      ctx.font = '600 15px system-ui, -apple-system, sans-serif';
      ctx.fillText(`${cell.tradeCount}x`, x + 13, y + 105);
    } else {
      ctx.textAlign = 'left';
      ctx.fillStyle = '#475569';
      ctx.font = '600 18px system-ui, -apple-system, sans-serif';
      ctx.fillText('-', x + 13, y + 98);
    }
  });

  // Card Footer
  const footerY = gridStartY + gridH + 34;
  ctx.textAlign = 'left';
  ctx.fillStyle = '#64748b';
  ctx.font = '500 15px system-ui, -apple-system, sans-serif';
  ctx.fillText(
    `Total ${calendar.totalTrades} Eksekusi pada ${calendar.tradingDays} Hari Trading`,
    innerX,
    footerY,
  );

  ctx.textAlign = 'right';
  ctx.fillText(
    `Dicetak: ${formatDateID(todayStr)} · XAUUSD Pro Recap`,
    innerX + gridW,
    footerY,
  );

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, 'image/png', 1.0),
  );
  if (!blob) {
    throw new Error('Gagal membuat file gambar PNG.');
  }

  const fileName = `Kalender-XAUUSD-${monthStr}.png`;
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.click();
  URL.revokeObjectURL(url);
  return fileName;
}
