import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Download,
  Droplets,
  FileText,
  GitFork,
  Layers,
  Waves,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  DRAINAGE_CAD_SHEETS,
  DRAINAGE_CATEGORY_META,
  DRAINAGE_INSPECTABLES,
  DRAINAGE_PDF_PATH,
  DRAINAGE_SUMMARY,
  type DrainageCategory,
  type DrainageInspectableItem,
  type DrainageSheetCode,
  type DrainageSheetGroup,
} from '../data/drainageData';

interface DrainageModalProps {
  open: boolean;
  selectedDrainageId: string | null;
  initialSheetCode?: DrainageSheetCode;
  onFocusItem: (item: DrainageInspectableItem, enableXray?: boolean) => void;
  onClose: () => void;
}

type CategoryFilter = 'all' | DrainageCategory;
type SheetGroupFilter = '全部' | DrainageSheetGroup;

export function DrainageModal({
  open,
  selectedDrainageId,
  initialSheetCode,
  onFocusItem,
  onClose,
}: DrainageModalProps) {
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('all');
  const [sheetGroupFilter, setSheetGroupFilter] = useState<SheetGroupFilter>('全部');
  const [activeSheetCode, setActiveSheetCode] = useState<DrainageSheetCode>(
    initialSheetCode ?? 'D-1-01'
  );
  const [showPdfView, setShowPdfView] = useState(false);
  const [zoomed, setZoomed] = useState(false);

  useEffect(() => {
    if (open) {
      if (initialSheetCode) {
        setActiveSheetCode(initialSheetCode);
      } else if (selectedDrainageId) {
        const found = DRAINAGE_INSPECTABLES.find((i) => i.id === selectedDrainageId);
        if (found) setActiveSheetCode(found.detailSheetRef);
      }
      setShowPdfView(false);
    }
  }, [open, initialSheetCode, selectedDrainageId]);

  const visibleSheets = useMemo(() => {
    if (sheetGroupFilter === '全部') return DRAINAGE_CAD_SHEETS;
    return DRAINAGE_CAD_SHEETS.filter((s) => s.group === sheetGroupFilter);
  }, [sheetGroupFilter]);

  const activeSheet = useMemo(
    () => DRAINAGE_CAD_SHEETS.find((s) => s.code === activeSheetCode) ?? DRAINAGE_CAD_SHEETS[0],
    [activeSheetCode]
  );

  const filteredItems = useMemo(() => {
    if (categoryFilter === 'all') return DRAINAGE_INSPECTABLES;
    return DRAINAGE_INSPECTABLES.filter((item) => item.category === categoryFilter);
  }, [categoryFilter]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="drainage-modal-title"
      onClick={onClose}
    >
      <div
        className="flex h-[min(92vh,880px)] w-[min(1400px,97vw)] flex-col overflow-hidden rounded-xl border border-slate-800 bg-[#0a101d] text-slate-100 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Engineering Title Bar */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800/90 bg-[#0d1526] px-5 py-3.5">
          <div className="flex items-start gap-3 min-w-0">
            <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-sky-500/40 bg-sky-500/15 text-sky-400">
              <Droplets className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="font-mono-tabular text-xs font-bold tracking-wide text-sky-400">
                  D-1-01 ~ D-3-14 (張數 68~87/226 · 共 20 張)
                </span>
                <span className="text-slate-600" aria-hidden="true">·</span>
                <h2
                  id="drainage-modal-title"
                  className="text-sm sm:text-base font-bold tracking-tight text-white truncate"
                >
                  中華南路二段～楊新路四段排水工程設計圖說與 3D 排水系統清冊
                </h2>
              </div>
              <p className="mt-0.5 text-xs text-slate-400 font-mono-tabular truncate">
                含 W70/W60 側溝、路堤基礎 TYPE.2 共構、平行灌溉溝、巷口暗溝、橫交 D600 RCP三級管、三/四號橋過橋鋼管與渡槽、各式集水井
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <a
              href={DRAINAGE_PDF_PATH}
              download="排水工程設計圖說_D-1-01_D-3-14.pdf"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-medium text-slate-200 hover:border-sky-400/60 hover:text-white transition-colors whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5" />
              下載 PDF
            </a>
            <button
              type="button"
              onClick={() => setShowPdfView((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-sky-500 transition-colors whitespace-nowrap"
            >
              <FileText className="h-3.5 w-3.5" />
              {showPdfView ? '返回圖說與 3D 清冊' : '全螢幕檢視原始 PDF'}
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="關閉排水工程圖說面板"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-800 hover:text-white transition-colors"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Body: Embedded PDF OR Quantity KPIs + Interactive 20-Sheet Viewer & 3D Directory */}
        {showPdfView ? (
          <div className="flex min-h-0 flex-1 flex-col bg-[#070c17]">
            <iframe
              src={DRAINAGE_PDF_PATH}
              title="排水工程原始設計圖說 D-1-01~D-3-14"
              className="h-full w-full flex-1 border-0 bg-white"
            />
          </div>
        ) : (
          <div className="flex min-h-0 flex-1 flex-col gap-3.5 overflow-y-auto p-4 lg:overflow-hidden">
            {/* Top 5 Engineering Quantity KPI Cards (Exact CAD Schedules) */}
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5 shrink-0">
              <div className="rounded-lg border border-sky-500/30 bg-[#0d1526] px-3.5 py-2.5">
                <div className="flex items-center gap-1.5 text-[11px] text-sky-300">
                  <Waves className="h-3.5 w-3.5" />
                  側溝 (W70) 總長
                </div>
                <div className="mt-0.5 font-mono-tabular text-base font-bold text-white">
                  {DRAINAGE_SUMMARY.w70TotalLength.toFixed(1)} m
                </div>
                <div className="mt-0.5 text-[11px] text-slate-400 font-mono-tabular">
                  TYPE.1 {DRAINAGE_SUMMARY.w70Type1Length}m · TYPE.2 {DRAINAGE_SUMMARY.w70Type2Length}m (D-3-03)
                </div>
              </div>

              <div className="rounded-lg border border-cyan-500/30 bg-[#0d1526] px-3.5 py-2.5">
                <div className="flex items-center gap-1.5 text-[11px] text-cyan-300">
                  <Layers className="h-3.5 w-3.5" />
                  側溝/灌溉溝 (W60) 總長
                </div>
                <div className="mt-0.5 font-mono-tabular text-base font-bold text-white">
                  {DRAINAGE_SUMMARY.w60TotalLength.toFixed(1)} m
                </div>
                <div className="mt-0.5 text-[11px] text-slate-400 font-mono-tabular">
                  T1 {DRAINAGE_SUMMARY.w60Type1Length} · T2 {DRAINAGE_SUMMARY.w60Type2Length} · T3 {DRAINAGE_SUMMARY.w60Type3Length} · 共構 141.6m
                </div>
              </div>

              <div className="rounded-lg border border-slate-500/35 bg-[#0d1526] px-3.5 py-2.5">
                <div className="text-[11px] text-slate-300">巷口過路暗溝 (W60/W70)</div>
                <div className="mt-0.5 font-mono-tabular text-base font-bold text-white">
                  {DRAINAGE_SUMMARY.boxTotalLength.toFixed(1)} m
                </div>
                <div className="mt-0.5 text-[11px] text-slate-400 font-mono-tabular">
                  暗溝W60 {DRAINAGE_SUMMARY.boxW60Length}m · 暗溝W70 {DRAINAGE_SUMMARY.boxW70Length}m (D-3-04)
                </div>
              </div>

              <div className="rounded-lg border border-amber-500/30 bg-[#0d1526] px-3.5 py-2.5">
                <div className="flex items-center gap-1.5 text-[11px] text-amber-300">
                  <GitFork className="h-3.5 w-3.5" />
                  橫交 D600 RCP 三級管
                </div>
                <div className="mt-0.5 font-mono-tabular text-base font-bold text-white">
                  {DRAINAGE_SUMMARY.crossRcpMainCount} 處主線 ({DRAINAGE_SUMMARY.crossRcpTotalLength.toFixed(1)} m)
                </div>
                <div className="mt-0.5 text-[11px] text-slate-400 font-mono-tabular">
                  2k+018 · 2k+105 · 2k+285 (+2k+043) · 配 Type.4 深井
                </div>
              </div>

              <div className="rounded-lg border border-pink-500/30 bg-[#0d1526] px-3.5 py-2.5 col-span-2 sm:col-span-1">
                <div className="text-[11px] text-pink-300">過橋鋼管 & 三號橋渡槽</div>
                <div className="mt-0.5 font-mono-tabular text-base font-bold text-pink-100">
                  {DRAINAGE_SUMMARY.bridgeSteelPipeCount} 支鋼管 / 1 渡槽
                </div>
                <div className="mt-0.5 text-[11px] text-slate-400 font-mono-tabular">
                  D600 鋼管 {DRAINAGE_SUMMARY.bridgeSteelPipeTotalLength}m · 渡槽 L={DRAINAGE_SUMMARY.bridge3FlumeLength}m (D-3-14)
                </div>
              </div>
            </div>

            {/* 2-Column Workspace: Left = 20 CAD Blueprint Viewer, Right = 3D Structure Directory */}
            <div className="grid min-h-0 flex-1 grid-cols-1 gap-4 lg:grid-cols-[1.25fr_1fr]">
              {/* LEFT: Original CAD Blueprint Viewer (D-1-01 ~ D-3-14) */}
              <div className="flex min-h-[380px] flex-col rounded-xl border border-slate-800/90 bg-[#0d1526] p-3.5 lg:min-h-0">
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1">
                    {(['全部', '平面圖', '橫交與橋梁', '溝體詳圖', '集水井詳圖'] as const).map(
                      (grp) => (
                        <button
                          key={grp}
                          type="button"
                          onClick={() => {
                            setSheetGroupFilter(grp);
                            const nextList =
                              grp === '全部'
                                ? DRAINAGE_CAD_SHEETS
                                : DRAINAGE_CAD_SHEETS.filter((s) => s.group === grp);
                            if (nextList.length > 0 && !nextList.some((s) => s.code === activeSheetCode)) {
                              setActiveSheetCode(nextList[0].code);
                            }
                          }}
                          className={`rounded-md px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
                            sheetGroupFilter === grp
                              ? 'bg-sky-600 text-white'
                              : 'bg-[#080d18] text-slate-400 hover:text-slate-200'
                          }`}
                        >
                          {grp}
                        </button>
                      )
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => setZoomed((z) => !z)}
                    className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-[#080d18] px-2.5 py-1 text-xs font-medium text-slate-300 hover:border-slate-500 hover:text-white transition-colors whitespace-nowrap"
                  >
                    {zoomed ? <ZoomOut className="h-3.5 w-3.5" /> : <ZoomIn className="h-3.5 w-3.5" />}
                    {zoomed ? '符合視窗' : '放大檢視'}
                  </button>
                </div>

                {/* Sheet Code Chips */}
                <div className="mb-2 flex flex-wrap items-center gap-1">
                  {visibleSheets.map((sheet) => {
                    const isActive = sheet.code === activeSheet.code;
                    return (
                      <button
                        key={sheet.id}
                        type="button"
                        onClick={() => {
                          setActiveSheetCode(sheet.code);
                          setZoomed(false);
                        }}
                        className={`rounded border px-2 py-0.5 font-mono-tabular text-[11px] font-semibold transition-colors whitespace-nowrap ${
                          isActive
                            ? 'border-sky-400 bg-sky-950/90 text-sky-200'
                            : 'border-slate-800 bg-[#080d18] text-slate-400 hover:border-slate-700 hover:text-slate-200'
                        }`}
                      >
                        {sheet.code}
                      </button>
                    );
                  })}
                </div>

                <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400 font-mono-tabular">
                  <span className="text-slate-200 font-semibold">{activeSheet.title}</span>
                  <span>
                    {activeSheet.range} · 張數 {activeSheet.pageLabel}
                  </span>
                </div>

                <div className="min-h-0 flex-1 overflow-auto rounded-lg border border-slate-800 bg-slate-900 p-2">
                  <img
                    src={activeSheet.src}
                    alt={activeSheet.title}
                    className={`mx-auto rounded bg-white ${
                      zoomed ? 'w-[185%] max-w-none' : 'max-h-full max-w-full object-contain'
                    }`}
                  />
                </div>
              </div>

              {/* RIGHT: Filterable 3D Drainage Facilities Directory */}
              <div className="flex min-h-[400px] flex-col rounded-xl border border-slate-800/90 bg-[#0d1526] p-3.5 lg:min-h-0">
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs sm:text-sm font-semibold text-white">
                    3D 排水設施與管涵定位清冊 ({filteredItems.length}/{DRAINAGE_INSPECTABLES.length})
                  </span>
                  <span className="text-[11px] text-slate-400">點選自動飛覽定位 (橫交管啟用透視)</span>
                </div>

                {/* Category Filters */}
                <div className="mb-2.5 flex flex-wrap gap-1 border-b border-slate-800/80 pb-2">
                  <button
                    type="button"
                    onClick={() => setCategoryFilter('all')}
                    className={`rounded-md px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
                      categoryFilter === 'all'
                        ? 'bg-sky-600 text-white'
                        : 'bg-[#080d18] text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    全部設施
                  </button>
                  {(Object.keys(DRAINAGE_CATEGORY_META) as DrainageCategory[]).map((cat) => {
                    const meta = DRAINAGE_CATEGORY_META[cat];
                    const active = categoryFilter === cat;
                    return (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setCategoryFilter(cat)}
                        className={`rounded-md px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
                          active
                            ? 'bg-slate-200 text-slate-950 font-semibold'
                            : 'bg-[#080d18] text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        {meta.shortLabel}
                      </button>
                    );
                  })}
                </div>

                {/* Scrollable Item List */}
                <div className="min-h-0 flex-1 overflow-y-auto pr-1 space-y-1.5">
                  {filteredItems.map((item) => {
                    const isSelected = item.id === selectedDrainageId;
                    const meta = DRAINAGE_CATEGORY_META[item.category];
                    const isUndergroundPipe = item.category === 'cross_rcp';
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onMouseEnter={() => setActiveSheetCode(item.detailSheetRef)}
                        onClick={() => onFocusItem(item, isUndergroundPipe)}
                        className={`group flex w-full items-center justify-between gap-3 rounded-lg border px-3 py-2 text-left transition-colors ${
                          isSelected
                            ? 'border-sky-400 bg-sky-950/40'
                            : 'border-slate-800/85 bg-[#080d18] hover:border-sky-500/50 hover:bg-[#10192b]'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className={`rounded border px-1.5 py-0.5 font-mono-tabular text-[10px] font-bold ${meta.badgeBg} ${meta.badgeText}`}
                            >
                              {item.code}
                            </span>
                            <span className="font-mono-tabular text-xs font-semibold text-white">
                              {item.chainageLabel}
                            </span>
                            <span className="text-[11px] text-slate-400">
                              {item.side === 'left'
                                ? '左側(東)'
                                : item.side === 'right'
                                  ? '右側(西)'
                                  : '橫越全寬'}
                            </span>
                            <span className="font-mono-tabular text-[11px] font-semibold text-sky-300">
                              {item.specText}
                            </span>
                          </div>
                          <div className="mt-0.5 text-xs font-medium text-slate-200 truncate">
                            {item.title}
                          </div>
                          <div className="mt-0.5 text-[11px] text-slate-400 truncate">
                            平面 {item.planSheetRef} · 詳圖 {item.detailSheetRef} · {item.note}
                          </div>
                        </div>

                        <span className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-sky-400 group-hover:text-sky-300 whitespace-nowrap">
                          {isUndergroundPipe ? '透視定位' : '3D 定位'}
                          <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
