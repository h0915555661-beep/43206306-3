import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Building2,
  Download,
  FileText,
  Hammer,
  Layers,
  TreePine,
  Waves,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  DEMOLITION_CAD_SHEETS,
  DEMOLITION_CATEGORY_META,
  DEMOLITION_ITEMS,
  DEMOLITION_PDF_PATH,
  DEMOLITION_SUMMARY,
  type DemolitionCadSheet,
  type DemolitionCategory,
  type DemolitionItem,
} from '../data/demolitionData';

interface DemolitionModalProps {
  open: boolean;
  selectedDemolitionId: string | null;
  initialSheetCode?: DemolitionCadSheet['code'];
  onFocusItem: (item: DemolitionItem) => void;
  onClose: () => void;
}

type CategoryFilter = 'all' | DemolitionCategory;
type SheetFilter = 'all' | DemolitionCadSheet['code'];

export function DemolitionModal({
  open,
  selectedDemolitionId,
  initialSheetCode,
  onFocusItem,
  onClose,
}: DemolitionModalProps) {
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('all');
  const [sheetFilter, setSheetFilter] = useState<SheetFilter>('all');
  const [activeSheetCode, setActiveSheetCode] = useState<DemolitionCadSheet['code']>(
    initialSheetCode ?? 'GR-1-01'
  );
  const [showPdfView, setShowPdfView] = useState(false);
  const [zoomed, setZoomed] = useState(false);

  useEffect(() => {
    if (open) {
      if (initialSheetCode) {
        setActiveSheetCode(initialSheetCode);
      } else if (selectedDemolitionId) {
        const found = DEMOLITION_ITEMS.find((i) => i.id === selectedDemolitionId);
        if (found) setActiveSheetCode(found.sheetRef);
      }
      setShowPdfView(false);
    }
  }, [open, initialSheetCode, selectedDemolitionId]);

  const filteredItems = useMemo(() => {
    return DEMOLITION_ITEMS.filter((item) => {
      if (categoryFilter !== 'all' && item.category !== categoryFilter) return false;
      if (sheetFilter !== 'all' && item.sheetRef !== sheetFilter) return false;
      return true;
    });
  }, [categoryFilter, sheetFilter]);

  const activeSheet = useMemo(
    () =>
      DEMOLITION_CAD_SHEETS.find((s) => s.code === activeSheetCode) ?? DEMOLITION_CAD_SHEETS[0],
    [activeSheetCode]
  );

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="demolition-modal-title"
      onClick={onClose}
    >
      <div
        className="flex h-[min(92vh,880px)] w-[min(1380px,97vw)] flex-col overflow-hidden rounded-xl border border-slate-800 bg-[#0a101d] text-slate-100 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Engineering Title Bar */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800/90 bg-[#0d1526] px-5 py-3.5">
          <div className="flex items-start gap-3 min-w-0">
            <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-rose-500/40 bg-rose-500/15 text-rose-400">
              <Hammer className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="font-mono-tabular text-xs font-bold tracking-wide text-rose-400">
                  GR-1-01 ~ GR-1-05 (張數 24~28/226)
                </span>
                <span className="text-slate-600" aria-hidden="true">·</span>
                <h2
                  id="demolition-modal-title"
                  className="text-sm sm:text-base font-bold tracking-tight text-white truncate"
                >
                  中華南路二段～楊新路四段拆除工程平面圖說與全線 {DEMOLITION_SUMMARY.totalItems} 項拆遷清冊
                </h2>
              </div>
              <p className="mt-0.5 text-xs text-slate-400 font-mono-tabular truncate">
                里程 1k+625.00 ~ 2k+925.50 · 涵蓋鐵皮屋/棚架/房舍、圍牆大門、擋土牆/駁坎、排水溝/RCP管、喬木、公車站及交通局代辦號誌桿
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <a
              href={DEMOLITION_PDF_PATH}
              download="拆除工程平面圖說_GR-1-01_GR-1-05.pdf"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-medium text-slate-200 hover:border-rose-400/60 hover:text-white transition-colors whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5" />
              下載 PDF
            </a>
            <button
              type="button"
              onClick={() => setShowPdfView((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-rose-500 transition-colors whitespace-nowrap"
            >
              <FileText className="h-3.5 w-3.5" />
              {showPdfView ? '返回清冊與圖面檢視' : '全螢幕檢視原始 PDF'}
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="關閉拆除工程圖說面板"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-800 hover:text-white transition-colors"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Body: Embedded PDF OR Quantity Cards + Interactive Sheet & Schedule */}
        {showPdfView ? (
          <div className="flex min-h-0 flex-1 flex-col bg-[#070c17]">
            <iframe
              src={DEMOLITION_PDF_PATH}
              title="拆除工程原始設計圖說 GR-1-01~GR-1-05"
              className="h-full w-full flex-1 border-0 bg-white"
            />
          </div>
        ) : (
          <div className="flex min-h-0 flex-1 flex-col gap-3.5 overflow-y-auto p-4 lg:overflow-hidden">
            {/* Top 5 Engineering Quantity KPI Cards */}
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5 shrink-0">
              <div className="rounded-lg border border-rose-500/30 bg-[#0d1526] px-3.5 py-2.5">
                <div className="flex items-center gap-1.5 text-[11px] text-rose-300">
                  <Building2 className="h-3.5 w-3.5" />
                  地上構造物拆除
                </div>
                <div className="mt-0.5 font-mono-tabular text-base font-bold text-white">
                  {DEMOLITION_SUMMARY.totalStructureArea.toFixed(1)} m²
                </div>
                <div className="mt-0.5 text-[11px] text-slate-400 font-mono-tabular">
                  鐵皮屋 {DEMOLITION_SUMMARY.tinHouseArea} · 棚架 {DEMOLITION_SUMMARY.shedArea} · 房舍{' '}
                  {DEMOLITION_SUMMARY.permanentHouseArea}
                </div>
              </div>

              <div className="rounded-lg border border-orange-500/30 bg-[#0d1526] px-3.5 py-2.5">
                <div className="flex items-center gap-1.5 text-[11px] text-orange-300">
                  <Layers className="h-3.5 w-3.5" />
                  擋土牆 / 駁坎 / 圍牆
                </div>
                <div className="mt-0.5 font-mono-tabular text-base font-bold text-white">
                  {(
                    DEMOLITION_SUMMARY.retainingWallLength +
                    DEMOLITION_SUMMARY.revetmentLength +
                    DEMOLITION_SUMMARY.fenceWallLength
                  ).toFixed(1)}{' '}
                  m
                </div>
                <div className="mt-0.5 text-[11px] text-slate-400 font-mono-tabular">
                  擋土牆 {DEMOLITION_SUMMARY.retainingWallLength} · 駁坎 {DEMOLITION_SUMMARY.revetmentLength} · 圍牆{' '}
                  {DEMOLITION_SUMMARY.fenceWallLength}m (+1大門)
                </div>
              </div>

              <div className="rounded-lg border border-sky-500/30 bg-[#0d1526] px-3.5 py-2.5">
                <div className="flex items-center gap-1.5 text-[11px] text-sky-300">
                  <Waves className="h-3.5 w-3.5" />
                  排水溝與 RCP 管
                </div>
                <div className="mt-0.5 font-mono-tabular text-base font-bold text-white">
                  {(DEMOLITION_SUMMARY.ditchLength + DEMOLITION_SUMMARY.rcpLength).toFixed(2)} m
                </div>
                <div className="mt-0.5 text-[11px] text-slate-400 font-mono-tabular">
                  排水溝 {DEMOLITION_SUMMARY.ditchLength}m ({DEMOLITION_SUMMARY.ditchCount}段) · RCP管{' '}
                  {DEMOLITION_SUMMARY.rcpLength}m
                </div>
              </div>

              <div className="rounded-lg border border-emerald-500/30 bg-[#0d1526] px-3.5 py-2.5">
                <div className="flex items-center gap-1.5 text-[11px] text-emerald-300">
                  <TreePine className="h-3.5 w-3.5" />
                  喬木移除 / 公車站
                </div>
                <div className="mt-0.5 font-mono-tabular text-base font-bold text-white">
                  {DEMOLITION_SUMMARY.treeCount} 株 / {DEMOLITION_SUMMARY.busCount} 處
                </div>
                <div className="mt-0.5 text-[11px] text-slate-400 font-mono-tabular">
                  既有喬木 {DEMOLITION_SUMMARY.treeCount} 株 · 公車站遷移 1 + 廢棄拆除 1
                </div>
              </div>

              <div className="rounded-lg border border-purple-500/30 bg-[#0d1526] px-3.5 py-2.5 col-span-2 sm:col-span-1">
                <div className="text-[11px] text-purple-300">號誌桿移除 (交通局代辦)</div>
                <div className="mt-0.5 font-mono-tabular text-base font-bold text-purple-200">
                  3 處路口
                </div>
                <div className="mt-0.5 text-[11px] text-slate-400 font-mono-tabular">
                  328巷口 · 三號橋北口 · 高鐵南路(3處) · 非屬本工程
                </div>
              </div>
            </div>

            {/* 2-Column Interactive Workspace: Left = Original CAD Sheet (GR-1-01~05), Right = Filterable Schedule */}
            <div className="grid min-h-0 flex-1 grid-cols-1 gap-4 lg:grid-cols-[1.2fr_1fr]">
              {/* LEFT: Original CAD Blueprint Viewer (GR-1-01 ~ GR-1-05) */}
              <div className="flex min-h-[380px] flex-col rounded-xl border border-slate-800/90 bg-[#0d1526] p-3.5 lg:min-h-0">
                <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {DEMOLITION_CAD_SHEETS.map((sheet) => {
                      const isActive = sheet.code === activeSheet.code;
                      return (
                        <button
                          key={sheet.id}
                          type="button"
                          onClick={() => {
                            setActiveSheetCode(sheet.code);
                            setZoomed(false);
                          }}
                          className={`rounded-md border px-2.5 py-1 font-mono-tabular text-xs font-semibold transition-colors whitespace-nowrap ${
                            isActive
                              ? 'border-rose-500/80 bg-rose-950/80 text-rose-200'
                              : 'border-slate-800 bg-[#080d18] text-slate-400 hover:border-slate-700 hover:text-slate-200'
                          }`}
                        >
                          {sheet.code}
                        </button>
                      );
                    })}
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

                <div className="mb-2 flex items-center justify-between text-[11px] text-slate-400 font-mono-tabular">
                  <span>{activeSheet.title}</span>
                  <span>
                    里程 {activeSheet.range} · 張數 {activeSheet.pageLabel}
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

              {/* RIGHT: Filterable Demolition Engineering Item Directory */}
              <div className="flex min-h-[400px] flex-col rounded-xl border border-slate-800/90 bg-[#0d1526] p-3.5 lg:min-h-0">
                <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs sm:text-sm font-semibold text-white">
                    全線拆除項目清冊 ({filteredItems.length}/{DEMOLITION_ITEMS.length})
                  </span>
                  <span className="text-[11px] text-slate-400">點選項目 3D 飛覽定位</span>
                </div>

                {/* Category Filters */}
                <div className="mb-2 flex flex-wrap gap-1">
                  <button
                    type="button"
                    onClick={() => setCategoryFilter('all')}
                    className={`rounded-md px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
                      categoryFilter === 'all'
                        ? 'bg-rose-600 text-white'
                        : 'bg-[#080d18] text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    全部類別
                  </button>
                  {(Object.keys(DEMOLITION_CATEGORY_META) as DemolitionCategory[]).map((cat) => {
                    const meta = DEMOLITION_CATEGORY_META[cat];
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

                {/* Sheet Filters */}
                <div className="mb-2.5 flex flex-wrap items-center gap-1 border-b border-slate-800/80 pb-2 text-[11px]">
                  <span className="text-slate-500 mr-1">圖號篩選：</span>
                  {(['all', 'GR-1-01', 'GR-1-02', 'GR-1-03', 'GR-1-04', 'GR-1-05'] as const).map(
                    (sf) => (
                      <button
                        key={sf}
                        type="button"
                        onClick={() => {
                          setSheetFilter(sf);
                          if (sf !== 'all') setActiveSheetCode(sf);
                        }}
                        className={`rounded px-1.5 py-0.5 font-mono-tabular transition-colors ${
                          sheetFilter === sf
                            ? 'bg-sky-600 text-white font-semibold'
                            : 'text-slate-400 hover:bg-slate-800 hover:text-slate-200'
                        }`}
                      >
                        {sf === 'all' ? '全線' : sf}
                      </button>
                    )
                  )}
                </div>

                {/* Scrollable Item List */}
                <div className="min-h-0 flex-1 overflow-y-auto pr-1 space-y-1.5">
                  {filteredItems.map((item) => {
                    const isSelected = item.id === selectedDemolitionId;
                    const meta = DEMOLITION_CATEGORY_META[item.category];
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onMouseEnter={() => setActiveSheetCode(item.sheetRef)}
                        onClick={() => onFocusItem(item)}
                        className={`group flex w-full items-center justify-between gap-3 rounded-lg border px-3 py-2 text-left transition-colors ${
                          isSelected
                            ? 'border-rose-500/80 bg-rose-950/35'
                            : 'border-slate-800/85 bg-[#080d18] hover:border-rose-500/50 hover:bg-[#10192b]'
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
                                  : '兩側路口'}
                            </span>
                            <span className="font-mono-tabular text-[11px] font-semibold text-rose-300">
                              {item.quantityText}
                            </span>
                            {item.excludedFromContract && (
                              <span className="rounded bg-purple-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-purple-300">
                                交通局代辦
                              </span>
                            )}
                          </div>
                          <div className="mt-0.5 text-xs font-medium text-slate-200 truncate">
                            {item.title}
                          </div>
                          <div className="mt-0.5 text-[11px] text-slate-400 truncate">
                            {item.sheetRef} (平面圖 {item.planIndex}) · {item.note}
                          </div>
                        </div>

                        <span className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-rose-400 group-hover:text-rose-300 whitespace-nowrap">
                          3D 定位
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
