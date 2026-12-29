import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BarChart3,
  BookOpen,
  Calculator,
  Calendar,
  Database,
  Download,
  FileText,
  Image as ImageIcon,
  Menu,
  Plus,
  Shield,
  X,
} from 'lucide-react';
import { ChartsSection } from './components/ChartsSection';
import { ConfirmModal, NoteModal } from './components/ConfirmModal';
import { DataManagementSection } from './components/DataManagementSection';
import { ImportModal } from './components/ImportModal';
import { JournalSection } from './components/JournalSection';
import { MonthlyCalendarRecap } from './components/MonthlyCalendarRecap';
import { RiskBanner } from './components/RiskBanner';
import { SettingsModal } from './components/SettingsModal';
import { StopAlertModal } from './components/StopAlertModal';
import { TaxReportSection } from './components/TaxReportSection';
import { TradeModal } from './components/TradeModal';
import type {
  AppState,
  JournalFilters,
  PeriodType,
  RiskSettings,
  TaxProfile,
  TradeEntry,
} from './types/trading';
import { playStopAlertBeep } from './utils/soundAlert';
import {
  DEFAULT_TAX_PROFILE,
  TAX_PROFILE_STORAGE_KEY,
  calculateAnnualTaxReport,
} from './utils/taxLogic';
import {
  DEFAULT_SETTINGS,
  STORAGE_KEY,
  addMonths,
  buildCsvContent,
  buildSubPeriodBreakdown,
  computeMetrics,
  createDemoState,
  evaluateMonthlyRisk,
  filterTradesByPeriod,
  formatCompactIDR,
  formatIDR,
  getLatestTradingDateStr,
  getPeriodRange,
  isTradingDay,
  mergeOrReplaceState,
  type ParsedBackupPayload,
  toLocalDateStr,
  toLocalMonthStr,
} from './utils/tradingLogic';

type AppView = 'overview' | 'calendar' | 'journal' | 'data' | 'tax';

interface ToastItem {
  id: string;
  message: string;
  type: 'success' | 'warn' | 'error';
}

type ConfirmAction =
  | { kind: 'delete-trade'; trade: TradeEntry }
  | { kind: 'clear-demo' }
  | { kind: 'load-demo' }
  | { kind: 'reset-all' };

function loadInitialState(): AppState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const demo = createDemoState();
      localStorage.setItem(STORAGE_KEY, JSON.stringify(demo));
      return demo;
    }
    const parsed = JSON.parse(raw);
    const parsedTrades: TradeEntry[] = Array.isArray(parsed.trades) ? parsed.trades : [];
    const isDemo = Boolean(parsed.isDemoData);
    if (isDemo && parsedTrades.some((t) => !isTradingDay(t.date))) {
      const freshDemo = createDemoState();
      localStorage.setItem(STORAGE_KEY, JSON.stringify(freshDemo));
      return freshDemo;
    }
    return {
      isDemoData: isDemo,
      settings: {
        monthlyLossLimit:
          Number(parsed.settings?.monthlyLossLimit) ||
          DEFAULT_SETTINGS.monthlyLossLimit,
        warningThresholdPct:
          Number(parsed.settings?.warningThresholdPct) ||
          DEFAULT_SETTINGS.warningThresholdPct,
        lossCalcMode:
          parsed.settings?.lossCalcMode === 'gross' ? 'gross' : 'net',
        initialCapital: Number(parsed.settings?.initialCapital) || 0,
      },
      trades: parsedTrades,
    };
  } catch {
    return createDemoState();
  }
}

function loadInitialTaxProfile(): TaxProfile {
  try {
    const raw = localStorage.getItem(TAX_PROFILE_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_TAX_PROFILE };
    const parsed = JSON.parse(raw);
    return {
      ptkpCode: parsed.ptkpCode || DEFAULT_TAX_PROFILE.ptkpCode,
      otherNetIncomeAnnual: Math.max(0, Number(parsed.otherNetIncomeAnnual) || 0),
      taxCreditPaid: Math.max(0, Number(parsed.taxCreditPaid) || 0),
    };
  } catch {
    return { ...DEFAULT_TAX_PROFILE };
  }
}

export default function App() {
  const [state, setState] = useState<AppState>(() => loadInitialState());
  const [activeView, setActiveView] = useState<AppView>('overview');
  const [taxYear, setTaxYear] = useState<number>(() => new Date().getFullYear());
  const [taxProfile, setTaxProfile] = useState<TaxProfile>(() =>
    loadInitialTaxProfile(),
  );
  const [period, setPeriod] = useState<PeriodType>('monthly');
  const [anchorMonth, setAnchorMonth] = useState<string>(() =>
    toLocalMonthStr(new Date()),
  );
  const [customStart, setCustomStart] = useState<string>(
    () => `${toLocalMonthStr(new Date())}-01`,
  );
  const [customEnd, setCustomEnd] = useState<string>(() =>
    toLocalDateStr(new Date()),
  );
  const [donutMode, setDonutMode] = useState<'result' | 'session'>('result');
  const [filters, setFilters] = useState<JournalFilters>({
    scope: 'period',
    direction: 'ALL',
    result: 'ALL',
    session: 'ALL',
    query: '',
  });

  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [tradeModalOpen, setTradeModalOpen] = useState(false);
  const [editingTrade, setEditingTrade] = useState<TradeEntry | null>(null);
  const [customTradeDate, setCustomTradeDate] = useState<string | null>(null);
  const [settingsModalOpen, setSettingsModalOpen] = useState(false);
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [stopAlertOpen, setStopAlertOpen] = useState(false);
  const [noteTrade, setNoteTrade] = useState<TradeEntry | null>(null);
  const [confirmAction, setConfirmAction] = useState<ConfirmAction | null>(null);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const equityCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const barCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const initialBootCheckedRef = useRef(false);

  // Persist to localStorage
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore storage quota errors
    }
  }, [state]);

  useEffect(() => {
    try {
      localStorage.setItem(TAX_PROFILE_STORAGE_KEY, JSON.stringify(taxProfile));
    } catch {
      // Ignore storage quota errors
    }
  }, [taxProfile]);

  const currentMonth = toLocalMonthStr(new Date());
  const currentMonthRisk = evaluateMonthlyRisk(
    state.trades,
    state.settings,
    currentMonth,
  );
  const bannerRisk = evaluateMonthlyRisk(
    state.trades,
    state.settings,
    anchorMonth,
  );
  const range = getPeriodRange(period, anchorMonth, customStart, customEnd);
  const periodTrades = filterTradesByPeriod(state.trades, range);
  const metrics = computeMetrics(periodTrades);
  const breakdown = buildSubPeriodBreakdown(
    range,
    periodTrades,
    anchorMonth,
  );

  const addToast = (
    message: string,
    type: ToastItem['type'] = 'success',
  ) => {
    const id = `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 3400);
  };

  // On initial boot, if current month is already over limit, surface stop-trading alert
  useEffect(() => {
    if (initialBootCheckedRef.current) return;
    initialBootCheckedRef.current = true;
    if (currentMonthRisk.status === 'EXCEEDED') {
      setStopAlertOpen(true);
    }
  }, [currentMonthRisk.status]);

  const checkRiskAfterMutation = (nextTrades: TradeEntry[], nextSettings: RiskSettings) => {
    const nextRisk = evaluateMonthlyRisk(nextTrades, nextSettings, currentMonth);
    if (nextRisk.alertLevel === 'RED') {
      setStopAlertOpen(true);
      playStopAlertBeep();
    } else if (nextRisk.alertLevel === 'YELLOW') {
      const message =
        nextRisk.primaryReason === 'PROFIT_1TO1_CAUTION'
          ? 'Peringatan Kuning: Profit turun di bawah 1:1 akibat 1x loss. Hati-hati, 1x loss lagi memicu peringatan merah!'
          : nextRisk.primaryReason === 'PROFIT_1TO1_RETURNED_YELLOW'
            ? 'Peringatan Kuning: Profit Anda sempat > 1:1 lalu kembali menyentuh level 1:1. Amankan profit!'
            : nextRisk.primaryReason === 'WEEKLY_LOSS_3_YELLOW'
              ? `Peringatan Kuning: Tercatat ${nextRisk.weeklyLossCount}x loss minggu ini. 1x loss lagi memicu peringatan merah!`
              : nextRisk.primaryReason === 'LOSS_40_YELLOW'
                ? `Peringatan Kuning: Loss sudah menggerus ${nextRisk.pctUsed.toFixed(1)}% dari batas maksimal bulanan (ambang 40%).`
                : nextRisk.primaryReason === 'PREV_MONTH_LOSS_EXCEEDED_YELLOW'
                  ? `Peringatan Ringan: Total P&L bersih bulan kemarin minus (${formatIDR(nextRisk.prevMonthNetPnL)}). Disiplin & lebih berhati-hati bulan ini!`
                  : `Peringatan Kuning: Kerugian bulan ini sudah ${nextRisk.pctUsed.toFixed(1)}% dari batas maksimal!`;
      addToast(message, 'warn');
    }
  };

  const handleSaveTrade = (trade: TradeEntry, isEdit: boolean) => {
    const nextTrades = isEdit
      ? state.trades.map((t) => (t.id === trade.id ? trade : t))
      : [...state.trades, trade];

    const nextState: AppState = {
      ...state,
      isDemoData: false,
      trades: nextTrades,
    };
    setState(nextState);
    setTradeModalOpen(false);
    setEditingTrade(null);
    addToast(
      isEdit
        ? 'Jurnal trade berhasil diperbarui.'
        : 'Trade XAUUSD baru berhasil dicatat.',
      'success',
    );

    if (trade.date.startsWith(currentMonth)) {
      checkRiskAfterMutation(nextTrades, nextState.settings);
    }
  };

  const handleSaveSettings = (nextSettings: RiskSettings) => {
    const nextState: AppState = {
      ...state,
      settings: nextSettings,
    };
    setState(nextState);
    setSettingsModalOpen(false);
    addToast('Pengaturan batas loss bulanan disimpan.', 'success');
    checkRiskAfterMutation(nextState.trades, nextSettings);
  };

  const handleExportPDF = async () => {
    try {
      if (activeView === 'tax') {
        const { exportTaxReportPDF } = await import('./utils/pdfExport');
        const report = calculateAnnualTaxReport(state.trades, taxYear, taxProfile);
        const fileName = exportTaxReportPDF(report);
        addToast(`Laporan Pajak PDF (${fileName}) berhasil diekspor.`, 'success');
        return;
      }
      const { exportTradingRecapPDF } = await import('./utils/pdfExport');
      const fileName = exportTradingRecapPDF({
        range,
        trades: periodTrades,
        metrics,
        risk: period === 'monthly' ? bannerRisk : currentMonthRisk,
        equityCanvas: equityCanvasRef.current,
        barCanvas: barCanvasRef.current,
      });
      addToast(`Laporan PDF (${fileName}) berhasil diekspor.`, 'success');
    } catch {
      addToast('Gagal mengekspor PDF otomatis. Silakan coba lagi.', 'error');
    }
  };

  const handleExportTaxPDF = async () => {
    try {
      const { exportTaxReportPDF } = await import('./utils/pdfExport');
      const report = calculateAnnualTaxReport(state.trades, taxYear, taxProfile);
      const fileName = exportTaxReportPDF(report);
      addToast(`Laporan Pajak PDF (${fileName}) berhasil diekspor.`, 'success');
    } catch {
      addToast('Gagal mengekspor Laporan Pajak PDF. Silakan coba lagi.', 'error');
    }
  };

  const handleExportImage = async () => {
    try {
      const { exportTradingRecapImage } = await import('./utils/imageExport');
      const fileName = await exportTradingRecapImage({
        trades: state.trades,
        monthStr: anchorMonth,
      });
      addToast(`Gambar kalender (${fileName}) berhasil diunduh.`, 'success');
    } catch {
      addToast('Gagal membuat gambar kalender. Silakan coba lagi.', 'error');
    }
  };

  const handleExportJSON = () => {
    const exportObj = {
      app: 'XAUUSD_PRO_RECAP',
      version: 1,
      exportedAt: new Date().toISOString(),
      settings: state.settings,
      trades: state.trades,
    };
    const blob = new Blob([JSON.stringify(exportObj, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `xauusd-journal-backup-${toLocalDateStr(new Date())}.json`;
    a.click();
    URL.revokeObjectURL(url);
    addToast('File backup JSON berhasil diunduh.', 'success');
  };

  const handleExportCSV = () => {
    const csvContent = buildCsvContent(state.trades);
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `xauusd-journal-${toLocalDateStr(new Date())}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    addToast('File CSV (Excel) berhasil diekspor.', 'success');
  };

  const handleImportConfirm = (
    payload: ParsedBackupPayload,
    mode: 'replace' | 'merge',
  ) => {
    const nextState = mergeOrReplaceState(state, payload, mode);
    setState(nextState);
    setImportModalOpen(false);
    addToast(`Berhasil mengimport ${payload.trades.length} transaksi.`, 'success');
    checkRiskAfterMutation(nextState.trades, nextState.settings);
  };

  const handleExecuteConfirm = () => {
    if (!confirmAction) return;
    if (confirmAction.kind === 'delete-trade') {
      const id = confirmAction.trade.id;
      setState((prev) => ({
        ...prev,
        isDemoData: false,
        trades: prev.trades.filter((t) => t.id !== id),
      }));
      addToast('Entri jurnal trade dihapus.', 'warn');
    } else if (confirmAction.kind === 'clear-demo') {
      setState((prev) => ({ ...prev, isDemoData: false, trades: [] }));
      addToast('Jurnal dikosongkan. Siap mencatat trade asli Anda.', 'success');
    } else if (confirmAction.kind === 'load-demo') {
      const demo = createDemoState();
      setState(demo);
      addToast('Data simulasi XAUUSD berhasil dimuat.', 'success');
    } else if (confirmAction.kind === 'reset-all') {
      setState((prev) => ({ ...prev, isDemoData: false, trades: [] }));
      addToast('Semua data log trading berhasil direset.', 'warn');
    }
    setConfirmAction(null);
  };

  const handlePrevPeriod = () => {
    if (period === 'monthly') setAnchorMonth((m) => addMonths(m, -1));
  };

  const handleNextPeriod = () => {
    if (period === 'monthly') setAnchorMonth((m) => addMonths(m, 1));
  };

  const handleTodayPeriod = () => {
    const now = new Date();
    const curMonth = toLocalMonthStr(now);
    setAnchorMonth(curMonth);
    setCustomStart(`${curMonth}-01`);
    setCustomEnd(toLocalDateStr(now));
  };

  const switchView = (view: AppView) => {
    setMobileNavOpen(false);
    setActiveView(view);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const navItems: Array<{
    id: AppView;
    label: string;
    icon: typeof BarChart3;
  }> = [
    { id: 'overview', label: 'Ringkasan & Grafik', icon: BarChart3 },
    { id: 'calendar', label: 'Kalender Bulanan', icon: Calendar },
    { id: 'journal', label: 'Jurnal Log XAUUSD', icon: BookOpen },
    { id: 'data', label: 'Import & Export Data', icon: Database },
    { id: 'tax', label: 'Hitung & Laporan Pajak', icon: Calculator },
  ];

  const activeViewLabel =
    navItems.find((item) => item.id === activeView)?.label || 'Ringkasan & Grafik';

  const roiPercent =
    state.settings.initialCapital > 0
      ? (metrics.totalPnL / state.settings.initialCapital) * 100
      : null;

  const buyWR =
    metrics.buyCount > 0
      ? ((metrics.buyWin / metrics.buyCount) * 100).toFixed(0)
      : '0';
  const sellWR =
    metrics.sellCount > 0
      ? ((metrics.sellWin / metrics.sellCount) * 100).toFixed(0)
      : '0';

  const biasLabel =
    metrics.buyCount === metrics.sellCount
      ? metrics.total === 0
        ? '-'
        : 'Seimbang'
      : metrics.buyCount > metrics.sellCount
        ? 'Dominan BUY'
        : 'Dominan SELL';

  const confirmDialogProps = (() => {
    if (!confirmAction) return null;
    if (confirmAction.kind === 'delete-trade') {
      return {
        title: 'Hapus Entri Trade',
        message: `Apakah Anda yakin ingin menghapus log XAUUSD ${confirmAction.trade.direction} pada ${confirmAction.trade.date}?`,
        confirmLabel: 'Hapus Trade',
        danger: true,
      };
    }
    if (confirmAction.kind === 'clear-demo') {
      return {
        title: 'Mulai Jurnal Kosong',
        message: 'Hapus data contoh simulasi dan mulai dengan jurnal trading kosong milik Anda?',
        confirmLabel: 'Kosongkan Data',
        danger: true,
      };
    }
    if (confirmAction.kind === 'load-demo') {
      return {
        title: 'Muat Data Contoh',
        message: 'Data saat ini akan digantikan dengan data simulasi XAUUSD agar seluruh fitur grafik dan peringatan dapat diuji.',
        confirmLabel: 'Muat Data Contoh',
        danger: false,
      };
    }
    return {
      title: 'Reset Semua Data',
      message: 'Semua log trading XAUUSD akan dihapus permanen dari browser ini. Pastikan Anda sudah Backup JSON jika diperlukan.',
      confirmLabel: 'Reset Permanen',
      danger: true,
    };
  })();

  return (
    <div className="min-h-screen bg-[#090d16] text-slate-100 flex">
      {/* Desktop Sidebar */}
      <aside className="no-print hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 border-r border-slate-800/90 bg-[#0c1220]">
        <div className="flex h-16 items-center gap-3 border-b border-slate-800 px-5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-amber-500 text-xs font-extrabold text-slate-950">
            XAU
          </div>
          <span className="text-sm font-extrabold tracking-tight text-slate-50 whitespace-nowrap">
            XAUUSD Pro Recap
          </span>
        </div>

        <nav aria-label="Navigasi Utama" className="flex-1 space-y-1 px-3 py-4">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-current={isActive ? 'page' : undefined}
                onClick={() => switchView(item.id)}
                className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm font-semibold transition-colors cursor-pointer ${
                  isActive
                    ? 'bg-slate-800/90 text-slate-50 border border-slate-700/80'
                    : 'text-slate-300 hover:bg-slate-800/60 hover:text-slate-100 border border-transparent'
                }`}
              >
                <Icon
                  className={`h-4 w-4 ${isActive ? 'text-amber-400' : 'text-slate-400'}`}
                />
                {item.label}
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => setSettingsModalOpen(true)}
            className="flex w-full items-center gap-3 rounded-lg border border-transparent px-3 py-2.5 text-left text-sm font-semibold text-slate-300 hover:bg-slate-800/60 hover:text-slate-100 transition-colors cursor-pointer"
          >
            <Shield className="h-4 w-4 text-slate-400" />
            Atur Batas Loss
          </button>
        </nav>

        <div className="border-t border-slate-800 p-4 space-y-2">
          <div className="text-xs font-semibold text-slate-400">
            Aksi Cepat Laporan
          </div>
          <button
            type="button"
            onClick={handleExportPDF}
            className="flex w-full items-center justify-center gap-2 rounded-lg border border-slate-700 bg-[#1a2234] px-3 py-2 text-xs font-semibold text-slate-100 hover:border-amber-500/60 hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <FileText className="h-3.5 w-3.5 text-amber-400" />
            Ekspor Laporan PDF
          </button>
          <button
            type="button"
            onClick={handleExportImage}
            className="flex w-full items-center justify-center gap-2 rounded-lg border border-slate-700 bg-[#1a2234] px-3 py-2 text-xs font-semibold text-slate-100 hover:border-emerald-500/60 hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <ImageIcon className="h-3.5 w-3.5 text-emerald-400" />
            Gambar Kalender (HP)
          </button>
          <button
            type="button"
            onClick={handleExportJSON}
            className="flex w-full items-center justify-center gap-2 rounded-lg border border-slate-700 bg-[#111827] px-3 py-2 text-xs font-semibold text-slate-300 hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            Backup JSON
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileNavOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden bg-slate-950/80 backdrop-blur-sm"
          onClick={() => setMobileNavOpen(false)}
        >
          <div
            className="h-full w-72 border-r border-slate-800 bg-[#0c1220] p-4 flex flex-col justify-between"
            onClick={(e) => e.stopPropagation()}
          >
            <div>
              <div className="flex items-center justify-between pb-4 border-b border-slate-800">
                <span className="text-sm font-extrabold text-slate-100">
                  XAUUSD Pro Recap
                </span>
                <button
                  type="button"
                  onClick={() => setMobileNavOpen(false)}
                  aria-label="Tutup menu navigasi"
                  className="p-1 text-slate-400 hover:text-white"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              <nav aria-label="Navigasi Seluler" className="mt-4 space-y-1">
                {navItems.map((item) => {
                  const Icon = item.icon;
                  const isActive = activeView === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      aria-current={isActive ? 'page' : undefined}
                      onClick={() => switchView(item.id)}
                      className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm font-semibold transition-colors cursor-pointer ${
                        isActive
                          ? 'bg-slate-800/90 text-slate-50 border border-slate-700/80'
                          : 'text-slate-200 hover:bg-slate-800/60 border border-transparent'
                      }`}
                    >
                      <Icon
                        className={`h-4 w-4 ${isActive ? 'text-amber-400' : 'text-slate-400'}`}
                      />
                      {item.label}
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={() => {
                    setMobileNavOpen(false);
                    setSettingsModalOpen(true);
                  }}
                  className="flex w-full items-center gap-3 rounded-lg border border-transparent px-3 py-2.5 text-left text-sm font-semibold text-slate-200 hover:bg-slate-800/60 cursor-pointer"
                >
                  <Shield className="h-4 w-4 text-slate-400" />
                  Atur Batas Loss
                </button>
              </nav>
            </div>
            <div className="space-y-2 border-t border-slate-800 pt-4">
              <button
                type="button"
                onClick={() => {
                  setMobileNavOpen(false);
                  handleExportPDF();
                }}
                className="flex w-full items-center justify-center gap-2 rounded-lg border border-slate-700 bg-[#1a2234] px-3 py-2 text-xs font-semibold text-slate-100"
              >
                <FileText className="h-3.5 w-3.5 text-amber-400" />
                Ekspor PDF
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileNavOpen(false);
                  handleExportImage();
                }}
                className="flex w-full items-center justify-center gap-2 rounded-lg border border-slate-700 bg-[#1a2234] px-3 py-2 text-xs font-semibold text-slate-100"
              >
                <ImageIcon className="h-3.5 w-3.5 text-emerald-400" />
                Gambar Kalender (HP)
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        {/* Top Bar (strict single-row, clean breadcrumb + primary action) */}
        <header className="no-print sticky top-0 z-30 flex h-14 sm:h-16 items-center justify-between gap-4 border-b border-slate-800/90 bg-[#090d16]/90 backdrop-blur-md px-4 sm:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Buka menu navigasi"
              className="lg:hidden rounded-lg border border-slate-800 bg-[#111827] p-2 text-slate-300 hover:text-white cursor-pointer"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="flex items-center gap-2 text-xs sm:text-sm text-slate-400 min-w-0">
              <span className="font-bold text-slate-100 whitespace-nowrap">
                XAUUSD · IDR
              </span>
              <span aria-hidden="true">/</span>
              <span data-testid="active-view-title" className="truncate font-medium text-slate-300">
                {activeViewLabel}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {(activeView === 'overview' || activeView === 'calendar') && (
              <button
                type="button"
                onClick={handleExportImage}
                className="hidden sm:inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-[#111827] px-3 py-2 text-xs font-semibold text-slate-200 hover:border-emerald-500/60 hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <ImageIcon className="h-3.5 w-3.5 text-emerald-400" />
                Ekspor Gambar
              </button>
            )}
            <button
              type="button"
              onClick={handleExportPDF}
              className="hidden sm:inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-[#111827] px-3 py-2 text-xs font-semibold text-slate-200 hover:border-slate-500 hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FileText className="h-3.5 w-3.5 text-amber-400" />
              Ekspor PDF
            </button>
            <button
              type="button"
              onClick={() => {
                setEditingTrade(null);
                setTradeModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-3.5 py-2 text-xs font-bold text-slate-950 hover:bg-amber-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              Catat Trade
            </button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1280px] space-y-5 p-4 sm:p-6">
          {activeView === 'tax' && (
            <TaxReportSection
              trades={state.trades}
              taxYear={taxYear}
              taxProfile={taxProfile}
              onChangeTaxYear={setTaxYear}
              onChangeTaxProfile={setTaxProfile}
              onBackToDashboard={() => switchView('overview')}
              onExportTaxPDF={handleExportTaxPDF}
            />
          )}

          {activeView === 'overview' && (
            <>
              {/* 1. Main Page Monthly Loss Guard Banner */}
              <div id="overview-section" className="scroll-mt-20 space-y-4">
            <RiskBanner
              risk={bannerRisk}
              recapNetPnL={metrics.totalPnL}
              recapLabel={range.label}
              onOpenSettings={() => setSettingsModalOpen(true)}
            />

            {state.isDemoData && (
              <div className="no-print flex flex-wrap items-center justify-between gap-3 rounded-lg border border-sky-500/30 bg-sky-500/10 px-4 py-2.5 text-xs text-sky-200">
                <span>
                  <strong>Mode Data Contoh Aktif:</strong> Data awal ini adalah simulasi XAUUSD agar grafik dan peringatan batas loss langsung terlihat.
                </span>
                <button
                  type="button"
                  onClick={() => setConfirmAction({ kind: 'clear-demo' })}
                  className="rounded-md border border-red-500/40 bg-red-500/15 px-3 py-1.5 text-xs font-semibold text-red-200 hover:bg-red-500/25 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Kosongkan Data &amp; Mulai Jurnal Baru
                </button>
              </div>
            )}
          </div>

          {/* 2. Period Switcher Controls */}
          <section
            aria-label="Kontrol Periode Rekap"
            className="flex flex-col gap-3 rounded-xl border border-slate-800 bg-[#111827] p-4 lg:flex-row lg:items-center lg:justify-between"
          >
            <div
              role="tablist"
              aria-label="Pilih Periode Rekap"
              className="grid grid-cols-3 gap-1 rounded-lg border border-slate-800 bg-[#0d1320] p-1 sm:inline-flex sm:flex-wrap"
            >
              {(
                [
                  { id: 'monthly', label: 'Bulanan' },
                  { id: 'custom', label: 'Custom' },
                  { id: 'all', label: 'Semua Waktu' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={period === tab.id}
                  onClick={() => setPeriod(tab.id)}
                  className={`rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    period === tab.id
                      ? 'bg-amber-500 text-slate-950 font-bold'
                      : 'text-slate-400 hover:text-slate-100'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {period === 'monthly' && (
                <>
                  <button
                    type="button"
                    onClick={handlePrevPeriod}
                    aria-label="Bulan sebelumnya"
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-[#1a2234] px-2.5 py-1.5 text-xs font-semibold text-slate-200 hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    Prev
                  </button>
                  <input
                    type="month"
                    aria-label="Pilih bulan rekap"
                    value={anchorMonth}
                    onChange={(e) => {
                      if (e.target.value) setAnchorMonth(e.target.value);
                    }}
                    className="rounded-lg border border-slate-700 bg-[#0d1320] px-2.5 py-1.5 font-mono-num text-xs text-slate-100 focus:border-amber-500 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={handleNextPeriod}
                    aria-label="Bulan berikutnya"
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-[#1a2234] px-2.5 py-1.5 text-xs font-semibold text-slate-200 hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Next
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </>
              )}

              {period === 'custom' && (
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="date"
                    aria-label="Tanggal mulai periode custom"
                    value={customStart}
                    onChange={(e) => {
                      if (e.target.value) setCustomStart(e.target.value);
                    }}
                    className="rounded-lg border border-slate-700 bg-[#0d1320] px-2.5 py-1.5 font-mono-num text-xs text-slate-100 focus:border-amber-500 focus:outline-none"
                  />
                  <span className="text-xs text-slate-400">s/d</span>
                  <input
                    type="date"
                    aria-label="Tanggal akhir periode custom"
                    value={customEnd}
                    onChange={(e) => {
                      if (e.target.value) setCustomEnd(e.target.value);
                    }}
                    className="rounded-lg border border-slate-700 bg-[#0d1320] px-2.5 py-1.5 font-mono-num text-xs text-slate-100 focus:border-amber-500 focus:outline-none"
                  />
                </div>
              )}

              {period !== 'all' && (
                <button
                  type="button"
                  onClick={handleTodayPeriod}
                  className="rounded-lg border border-slate-700 bg-[#1a2234] px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Bulan Ini
                </button>
              )}

              <span
                data-testid="active-period-label"
                className="font-mono-num text-xs font-bold text-amber-300 px-2 py-1"
              >
                {range.label}
              </span>
            </div>
          </section>

          {/* 3. KPI Summary Grid */}
          <section
            aria-label="Ringkasan Metrik Trading"
            className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-3"
          >
            <div className="rounded-xl border border-slate-800 bg-[#111827] p-4">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-400">
                <span>Total P&amp;L Bersih</span>
                {roiPercent !== null && (
                  <span
                    className={`font-mono-num font-bold ${
                      roiPercent >= 0 ? 'text-emerald-400' : 'text-red-400'
                    }`}
                  >
                    {roiPercent >= 0 ? '+' : ''}
                    {roiPercent.toFixed(1)}% ROI
                  </span>
                )}
              </div>
              <div
                data-testid="kpi-total-pnl"
                className={`mt-1.5 font-mono-num text-2xl font-extrabold ${
                  metrics.totalPnL > 0
                    ? 'text-emerald-400'
                    : metrics.totalPnL < 0
                      ? 'text-red-400'
                      : 'text-slate-100'
                }`}
              >
                {formatIDR(metrics.totalPnL, metrics.totalPnL > 0)}
              </div>
              <div className="mt-1 font-mono-num text-xs text-slate-400">
                Profit: {formatIDR(metrics.grossProfit)} · Loss: -{formatIDR(metrics.grossLoss)}
              </div>
            </div>

            <div className="rounded-xl border border-slate-800 bg-[#111827] p-4">
              <div className="text-xs font-semibold text-slate-400">Win Rate</div>
              <div
                data-testid="kpi-win-rate"
                className={`mt-1.5 font-mono-num text-2xl font-extrabold ${
                  metrics.winRate >= 50
                    ? 'text-emerald-400'
                    : metrics.total > 0
                      ? 'text-amber-400'
                      : 'text-slate-100'
                }`}
              >
                {metrics.winRate.toFixed(1)}%
              </div>
              <div className="mt-1 font-mono-num text-xs text-slate-400">
                {metrics.wins} Win / {metrics.losses} Loss / {metrics.beps} BEP
              </div>
            </div>

            <div className="rounded-xl border border-slate-800 bg-[#111827] p-4">
              <div className="text-xs font-semibold text-slate-400">
                Total Trade &amp; Lot XAUUSD
              </div>
              <div
                data-testid="kpi-total-trades"
                className="mt-1.5 font-mono-num text-2xl font-extrabold text-slate-100"
              >
                {metrics.total} Trade
              </div>
              <div className="mt-1 font-mono-num text-xs text-slate-400">
                Total Volume: {metrics.totalLot.toFixed(2)} Lot
              </div>
            </div>

            <div className="rounded-xl border border-slate-800 bg-[#111827] p-4">
              <div className="text-xs font-semibold text-slate-400">Profit Factor</div>
              <div
                className={`mt-1.5 font-mono-num text-2xl font-extrabold ${
                  metrics.profitFactor >= 1.5
                    ? 'text-emerald-400'
                    : metrics.profitFactor >= 1
                      ? 'text-amber-400'
                      : metrics.total > 0
                        ? 'text-red-400'
                        : 'text-slate-100'
                }`}
              >
                {metrics.profitFactor === Infinity
                  ? 'MAX'
                  : metrics.profitFactor.toFixed(2)}
              </div>
              <div className="mt-1 font-mono-num text-xs text-slate-400">
                Avg Win: {formatCompactIDR(metrics.avgWin)} · Avg Loss: -{formatCompactIDR(metrics.avgLoss)}
              </div>
            </div>

            <div className="rounded-xl border border-slate-800 bg-[#111827] p-4">
              <div className="text-xs font-semibold text-slate-400">
                Trade Terbaik &amp; Terburuk
              </div>
              <div
                className={`mt-1.5 font-mono-num text-2xl font-extrabold ${
                  metrics.best > 0
                    ? 'text-emerald-400'
                    : metrics.best < 0
                      ? 'text-red-400'
                      : 'text-slate-100'
                }`}
              >
                {formatIDR(metrics.best, metrics.best > 0)}
              </div>
              <div className="mt-1 font-mono-num text-xs text-slate-400">
                Terburuk: {formatIDR(metrics.worst, metrics.worst > 0)}
              </div>
            </div>

            <div className="rounded-xl border border-slate-800 bg-[#111827] p-4">
              <div className="text-xs font-semibold text-slate-400">
                Bias Arah (BUY vs SELL)
              </div>
              <div className="mt-1.5 text-2xl font-extrabold text-slate-100">
                {biasLabel}
              </div>
              <div className="mt-1 font-mono-num text-xs text-slate-400">
                BUY: {metrics.buyCount} ({buyWR}% WR) · SELL: {metrics.sellCount} ({sellWR}% WR)
              </div>
            </div>
          </section>

          {/* 4. Interactive Charts & Breakdown */}
          <ChartsSection
            allTrades={state.trades}
            range={range}
            periodTrades={periodTrades}
            metrics={metrics}
            anchorMonth={anchorMonth}
            donutMode={donutMode}
            onChangeDonutMode={setDonutMode}
            equityCanvasRef={equityCanvasRef}
            barCanvasRef={barCanvasRef}
            breakdownTitle={breakdown.title}
            breakdownSubtitle={breakdown.subtitle}
            breakdownColName={breakdown.colName}
            breakdownRows={breakdown.rows}
          />
            </>
          )}

          {activeView === 'calendar' && (
            <MonthlyCalendarRecap
              trades={state.trades}
              monthStr={anchorMonth}
              onChangeMonth={(nextMonth) => {
                setAnchorMonth(nextMonth);
              }}
              onOpenDayRecap={(date) => {
                setPeriod('custom');
                setCustomStart(date);
                setCustomEnd(date);
                setAnchorMonth(date.slice(0, 7));
                switchView('overview');
              }}
              onAddTradeForDate={(date) => {
                setEditingTrade(null);
                setCustomTradeDate(date);
                setTradeModalOpen(true);
              }}
              onEditTrade={(trade) => {
                setEditingTrade(trade);
                setCustomTradeDate(null);
                setTradeModalOpen(true);
              }}
              onExportImage={handleExportImage}
            />
          )}

          {activeView === 'journal' && (
            <div className="space-y-4">
              {filters.scope === 'period' && (
                <section
                  aria-label="Kontrol Periode Jurnal"
                  className="flex flex-col gap-3 rounded-xl border border-slate-800 bg-[#111827] p-4 lg:flex-row lg:items-center lg:justify-between"
                >
                  <div
                    role="tablist"
                    aria-label="Pilih Periode Jurnal"
                    className="grid grid-cols-3 gap-1 rounded-lg border border-slate-800 bg-[#0d1320] p-1 sm:inline-flex sm:flex-wrap"
                  >
                    {(
                      [
                        { id: 'monthly', label: 'Bulanan' },
                        { id: 'custom', label: 'Custom' },
                        { id: 'all', label: 'Semua Waktu' },
                      ] as const
                    ).map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        role="tab"
                        aria-selected={period === tab.id}
                        onClick={() => setPeriod(tab.id)}
                        className={`rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          period === tab.id
                            ? 'bg-amber-500 text-slate-950 font-bold'
                            : 'text-slate-400 hover:text-slate-100'
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {period === 'monthly' && (
                      <>
                        <button
                          type="button"
                          onClick={handlePrevPeriod}
                          aria-label="Bulan sebelumnya"
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-[#1a2234] px-2.5 py-1.5 text-xs font-semibold text-slate-200 hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          <ArrowLeft className="h-3.5 w-3.5" />
                          Prev
                        </button>
                        <input
                          type="month"
                          aria-label="Pilih bulan jurnal"
                          value={anchorMonth}
                          onChange={(e) => {
                            if (e.target.value) setAnchorMonth(e.target.value);
                          }}
                          className="rounded-lg border border-slate-700 bg-[#0d1320] px-2.5 py-1.5 font-mono-num text-xs text-slate-100 focus:border-amber-500 focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={handleNextPeriod}
                          aria-label="Bulan berikutnya"
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-[#1a2234] px-2.5 py-1.5 text-xs font-semibold text-slate-200 hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          Next
                          <ArrowRight className="h-3.5 w-3.5" />
                        </button>
                      </>
                    )}

                    {period === 'custom' && (
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          type="date"
                          aria-label="Tanggal mulai jurnal custom"
                          value={customStart}
                          onChange={(e) => {
                            if (e.target.value) setCustomStart(e.target.value);
                          }}
                          className="rounded-lg border border-slate-700 bg-[#0d1320] px-2.5 py-1.5 font-mono-num text-xs text-slate-100 focus:border-amber-500 focus:outline-none"
                        />
                        <span className="text-xs text-slate-400">s/d</span>
                        <input
                          type="date"
                          aria-label="Tanggal akhir jurnal custom"
                          value={customEnd}
                          onChange={(e) => {
                            if (e.target.value) setCustomEnd(e.target.value);
                          }}
                          className="rounded-lg border border-slate-700 bg-[#0d1320] px-2.5 py-1.5 font-mono-num text-xs text-slate-100 focus:border-amber-500 focus:outline-none"
                        />
                      </div>
                    )}

                    {period !== 'all' && (
                      <button
                        type="button"
                        onClick={handleTodayPeriod}
                        className="rounded-lg border border-slate-700 bg-[#1a2234] px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        Bulan Ini
                      </button>
                    )}

                    <span className="font-mono-num text-xs font-bold text-amber-300 px-2 py-1">
                      {range.label}
                    </span>
                  </div>
                </section>
              )}

              <JournalSection
                allTrades={state.trades}
                periodTrades={periodTrades}
                periodLabel={range.label}
                filters={filters}
                onChangeFilters={setFilters}
                onAddTrade={() => {
                  setEditingTrade(null);
                  setTradeModalOpen(true);
                }}
                onEditTrade={(trade) => {
                  setEditingTrade(trade);
                  setTradeModalOpen(true);
                }}
                onDeleteTrade={(trade) =>
                  setConfirmAction({ kind: 'delete-trade', trade })
                }
                onViewNote={(trade) => setNoteTrade(trade)}
              />
            </div>
          )}

          {activeView === 'data' && (
            <DataManagementSection
              tradeCount={state.trades.length}
              isDemoData={state.isDemoData}
              settings={state.settings}
              activeRangeLabel={range.label}
              activeMonthStr={anchorMonth}
              taxYear={taxYear}
              onExportPDF={handleExportPDF}
              onExportImage={handleExportImage}
              onExportTaxPDF={handleExportTaxPDF}
              onExportJSON={handleExportJSON}
              onOpenImportModal={() => setImportModalOpen(true)}
              onExportCSV={handleExportCSV}
              onLoadDemo={() => setConfirmAction({ kind: 'load-demo' })}
              onResetAll={() => setConfirmAction({ kind: 'reset-all' })}
            />
          )}
        </main>
      </div>

      {/* Modals */}
      <TradeModal
        open={tradeModalOpen}
        editingTrade={editingTrade}
        defaultDate={customTradeDate || getLatestTradingDateStr()}
        isStopWarningActive={currentMonthRisk.alertLevel === 'RED'}
        riskWarningMessage={
          currentMonthRisk.primaryReason === 'PROFIT_1TO1_RED'
            ? `Profit sempat mencapai 1:1 namun turun di bawah 1:1 dengan ${currentMonthRisk.lossesBelowProfit1to1}x loss. Disarankan berhenti trading sementara untuk mengamankan profit.`
            : currentMonthRisk.primaryReason === 'WEEKLY_LOSS_4_RED'
              ? `Tercatat ${currentMonthRisk.weeklyLossCount}x loss minggu ini (batas merah 4x). Disarankan berhenti trading minggu ini untuk evaluasi.`
              : currentMonthRisk.primaryReason === 'LOSS_60_RED'
                ? `Loss bulan ini sudah menggerus ${currentMonthRisk.pctUsed.toFixed(1)}% dari batas maksimal (ambang merah 60%). Disarankan berhenti entry XAUUSD.`
                : 'Loss bulan ini sudah mencapai atau melewati batas maksimal Anda. Disarankan berhenti entry XAUUSD di bulan ini.'
        }
        onClose={() => {
          setTradeModalOpen(false);
          setEditingTrade(null);
          setCustomTradeDate(null);
        }}
        onSave={(trade, isEdit) => {
          setCustomTradeDate(null);
          handleSaveTrade(trade, isEdit);
        }}
      />

      <SettingsModal
        open={settingsModalOpen}
        settings={state.settings}
        onClose={() => setSettingsModalOpen(false)}
        onSave={handleSaveSettings}
      />

      <StopAlertModal
        open={stopAlertOpen}
        risk={currentMonthRisk}
        onClose={() => setStopAlertOpen(false)}
      />

      <ImportModal
        open={importModalOpen}
        currentSettings={state.settings}
        onClose={() => setImportModalOpen(false)}
        onConfirm={handleImportConfirm}
      />

      <NoteModal trade={noteTrade} onClose={() => setNoteTrade(null)} />

      {confirmDialogProps && (
        <ConfirmModal
          open={Boolean(confirmAction)}
          title={confirmDialogProps.title}
          message={confirmDialogProps.message}
          confirmLabel={confirmDialogProps.confirmLabel}
          danger={confirmDialogProps.danger}
          onCancel={() => setConfirmAction(null)}
          onConfirm={handleExecuteConfirm}
        />
      )}

      {/* Toast Stack */}
      <div
        aria-live="polite"
        className="no-print fixed bottom-4 left-4 right-4 z-50 flex flex-col gap-2 sm:left-auto sm:right-5 sm:bottom-5 sm:w-96"
      >
        {toasts.map((toast) => (
          <div
            key={toast.id}
            className={`rounded-lg border px-4 py-3 text-xs font-semibold shadow-xl ${
              toast.type === 'success'
                ? 'border-emerald-500/40 bg-[#111827] text-emerald-300'
                : toast.type === 'warn'
                  ? 'border-yellow-400/60 bg-[#111827] text-yellow-200'
                  : 'border-red-500/50 bg-[#111827] text-red-300'
            }`}
          >
            {toast.message}
          </div>
        ))}
      </div>
    </div>
  );
}
