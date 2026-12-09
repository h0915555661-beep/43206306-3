import { useMemo, useState } from 'react';
import {
  ArrowRight,
  CheckSquare,
  Construction,
  FileImage,
  HardHat,
  Layers,
  Square,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  ALL_TRAFFIC_SEGMENT_IDS,
  BRIDGE_DETOUR_SPECS,
  CONSTRUCTION_STAGE_META,
  TRAFFIC_CAD_SHEETS,
  TRAFFIC_MAINTENANCE_SEGMENTS,
  type ConstructionStageId,
  type StageWorkSubZone,
  type TrafficCadSheetItem,
  type TrafficSegmentId,
} from '../data/constructionPhasingData';

interface ConstructionPhasingModalProps {
  open: boolean;
  stage: ConstructionStageId;
  enabledSegments: Record<TrafficSegmentId, boolean>;
  onChangeStage: (stage: ConstructionStageId) => void;
  onToggleSegment: (id: TrafficSegmentId) => void;
  onSetAllSegments: (enabled: boolean) => void;
  onFocusSegment: (segId: TrafficSegmentId, targetStage?: ConstructionStageId) => void;
  onClose: () => void;
}

/** Crisp 2-Stage Cross-Section Blueprint SVG (mirroring CAD Sheets M-3 Cross Sections) */
function TwoStageCrossSectionSvg({
  subZone,
  stageLabel,
  accentColor,
  isActive,
  onSelect,
}: {
  subZone: StageWorkSubZone;
  stageLabel: string;
  accentColor: string;
  isActive: boolean;
  onSelect: () => void;
}) {
  // Map lateral offset u ∈ [-9.5, +9.5] to SVG X ∈ [24, 516]
  const uToX = (u: number) => 270 + u * 24.5;
  const roadY = 122;
  const xRowL = uToX(-7.5);
  const xRowR = uToX(7.5);
  const xWork0 = uToX(subZone.workUStart);
  const xWork1 = uToX(subZone.workUEnd);
  const xLane0 = uToX(Math.max(-7.5, subZone.laneUStart));
  const xLane1 = uToX(Math.min(7.5, subZone.laneUEnd));
  const isBridgeFull = subZone.fenceSide === 'both';
  const fenceU = subZone.fenceSide === 'right' ? subZone.workUEnd : subZone.workUStart;
  const xFence = uToX(fenceU);
  const xBarrier = uToX(subZone.fenceSide === 'right' ? fenceU + 0.42 : fenceU - 0.42);

  return (
    <button
      type="button"
      onClick={onSelect}
      className={`w-full rounded-lg border p-2.5 text-left transition-colors ${
        isActive
          ? 'border-amber-500/80 bg-[#0b1528]'
          : 'border-slate-800 bg-[#070d19] hover:border-slate-700'
      }`}
    >
      <div className="mb-1.5 flex items-center justify-between gap-2 text-xs">
        <span className="font-semibold text-white">{stageLabel}</span>
        <span className="font-mono-tabular text-[11px]" style={{ color: accentColor }}>
          {isActive ? '目前 3D 顯示中' : '點擊切換 3D 至此階段'}
        </span>
      </div>

      <svg
        viewBox="0 0 540 172"
        className="h-[156px] w-full"
        role="img"
        aria-label={`${stageLabel} 橫斷面交維示意圖`}
      >
        <defs>
          <pattern
            id={`hatch-${stageLabel.replace(/\s+/g, '')}`}
            width="10"
            height="10"
            patternUnits="userSpaceOnUse"
            patternTransform="rotate(45)"
          >
            <line x1="0" y1="0" x2="0" y2="10" stroke={accentColor} strokeWidth="2.2" opacity="0.72" />
          </pattern>
        </defs>

        {/* Ground & Road Surface */}
        <rect x="0" y={roadY} width="540" height="50" fill="#0f172a" />
        <line x1="12" y1={roadY} x2="528" y2={roadY} stroke="#64748b" strokeWidth="1.2" />

        {/* ROW Boundary Lines (-7.5m / +7.5m) */}
        <line x1={xRowL} y1="14" x2={xRowL} y2="156" stroke="#475569" strokeWidth="1" strokeDasharray="5 3" />
        <line x1={xRowR} y1="14" x2={xRowR} y2="156" stroke="#475569" strokeWidth="1" strokeDasharray="5 3" />
        <text x={xRowL - 4} y="24" textAnchor="end" fill="#94a3b8" fontSize="9">
          左側(東)路權
        </text>
        <text x={xRowR + 4} y="24" textAnchor="start" fill="#94a3b8" fontSize="9">
          右側(西)路權
        </text>

        {/* Road Centerline CL */}
        <line x1="270" y1="28" x2="270" y2="146" stroke="#38bdf8" strokeWidth="0.9" strokeDasharray="6 3" />
        <text x="270" y="23" textAnchor="middle" fill="#38bdf8" fontSize="9" fontFamily="monospace">
          CL (W=15.0m)
        </text>

        {/* Left & Right U-Ditches beneath surface */}
        <rect x={uToX(-7.1)} y={roadY} width="18" height="22" fill="#1e293b" stroke="#64748b" strokeWidth="1" />
        <rect x={uToX(6.35)} y={roadY} width="18" height="22" fill="#1e293b" stroke="#64748b" strokeWidth="1" />

        {/* Fenced Construction Work Zone Hatch */}
        <rect
          x={Math.min(xWork0, xWork1)}
          y="48"
          width={Math.abs(xWork1 - xWork0)}
          height={roadY - 48}
          fill={`url(#hatch-${stageLabel.replace(/\s+/g, '')})`}
          stroke={accentColor}
          strokeWidth="1.2"
        />
        <text
          x={(xWork0 + xWork1) / 2}
          y="82"
          textAnchor="middle"
          fill="#ffffff"
          fontSize="10.5"
          fontWeight="700"
        >
          施工圍設範圍
        </text>

        {/* Stage-2 Underground Cable Duct Trench Box */}
        {subZone.hasCableDuctWork && (
          <g>
            <rect
              x={
                subZone.fenceSide === 'right'
                  ? uToX(subZone.workUStart + 1.5)
                  : subZone.fenceSide === 'left'
                    ? uToX(subZone.workUEnd - 4.3)
                    : uToX(-4.6)
              }
              y={roadY + 3}
              width="66"
              height="34"
              rx="2"
              fill="#172554"
              stroke="#38bdf8"
              strokeWidth="1.1"
              strokeDasharray="3 2"
            />
            <text
              x={
                (subZone.fenceSide === 'right'
                  ? uToX(subZone.workUStart + 1.5)
                  : subZone.fenceSide === 'left'
                    ? uToX(subZone.workUEnd - 4.3)
                    : uToX(-4.6)) + 33
              }
              y={roadY + 18}
              textAnchor="middle"
              fill="#7dd3fc"
              fontSize="8.5"
              fontWeight="600"
            >
              纜線共同管溝
            </text>
            <text
              x={
                (subZone.fenceSide === 'right'
                  ? uToX(subZone.workUStart + 1.5)
                  : subZone.fenceSide === 'left'
                    ? uToX(subZone.workUEnd - 4.3)
                    : uToX(-4.6)) + 33
              }
              y={roadY + 30}
              textAnchor="middle"
              fill="#93c5fd"
              fontSize="8"
              fontFamily="monospace"
            >
              開挖埋設+CLSM
            </text>
          </g>
        )}

        {/* Temporary Steel Cover Plate protecting Stage-1 ditch */}
        {subZone.steelPlate && (
          <g>
            <rect
              x={uToX(subZone.steelPlate.uStart)}
              y={roadY - 5}
              width={Math.abs(uToX(subZone.steelPlate.uEnd) - uToX(subZone.steelPlate.uStart))}
              height="5"
              fill="#facc15"
            />
            <text
              x={uToX((subZone.steelPlate.uStart + subZone.steelPlate.uEnd) / 2)}
              y={roadY + 36}
              textAnchor="middle"
              fill="#fde047"
              fontSize="8.5"
              fontWeight="600"
            >
              花紋鋼板保護溝蓋
            </text>
          </g>
        )}

        {/* Type-A Construction Fence (H=2.4m) + Precast Jersey Barrier */}
        {!isBridgeFull && (
          <g>
            <line x1={xFence} y1={roadY} x2={xFence} y2={roadY - 52} stroke="#14b8a6" strokeWidth="3" />
            <polygon
              points={`${xBarrier - 7},${roadY} ${xBarrier - 3},${roadY - 19} ${xBarrier + 3},${roadY - 19} ${xBarrier + 7},${roadY}`}
              fill="#cbd5e1"
              stroke="#475569"
              strokeWidth="0.9"
            />
            <text
              x={xFence + (subZone.fenceSide === 'right' ? 6 : -6)}
              y={roadY - 55}
              textAnchor={subZone.fenceSide === 'right' ? 'start' : 'end'}
              fill="#2dd4bf"
              fontSize="8.5"
            >
              甲種圍籬+紐澤西護欄
            </text>
          </g>
        )}

        {/* Open Two-Way Traffic Lane Dimension & Directional Chevrons */}
        {isBridgeFull ? (
          <g>
            <rect
              x={xRowR + 8}
              y="62"
              width="72"
              height={roadY - 62}
              fill="rgba(56,189,248,0.16)"
              stroke="#38bdf8"
              strokeWidth="1.2"
              strokeDasharray="4 2"
            />
            <text x={xRowR + 44} y="88" textAnchor="middle" fill="#38bdf8" fontSize="9.5" fontWeight="700">
              西側鋼便橋
            </text>
            <text x={xRowR + 44} y="102" textAnchor="middle" fill="#7dd3fc" fontSize="8.5" fontFamily="monospace">
              7.0m 改道
            </text>
          </g>
        ) : (
          <g>
            <line x1={xLane0} y1="42" x2={xLane1} y2="42" stroke="#38bdf8" strokeWidth="1.1" />
            <text
              x={(xLane0 + xLane1) / 2}
              y="37"
              textAnchor="middle"
              fill="#38bdf8"
              fontSize="9.5"
              fontWeight="600"
            >
              交維雙向車道 (≥5.4m)
            </text>
            {/* Southbound & Northbound arrows */}
            <text x={xLane0 + (xLane1 - xLane0) * 0.3} y="88" textAnchor="middle" fill="#7dd3fc" fontSize="16">
              ↓
            </text>
            <text x={xLane0 + (xLane1 - xLane0) * 0.7} y="88" textAnchor="middle" fill="#7dd3fc" fontSize="16">
              ↑
            </text>
          </g>
        )}
      </svg>
    </button>
  );
}

export function ConstructionPhasingModal({
  open,
  stage,
  enabledSegments,
  onChangeStage,
  onToggleSegment,
  onSetAllSegments,
  onFocusSegment,
  onClose,
}: ConstructionPhasingModalProps) {
  const [selectedSegId, setSelectedSegId] = useState<TrafficSegmentId>('seg1');
  const [viewMode, setViewMode] = useState<'overview' | 'cad'>('overview');
  const [cadCategory, setCadCategory] = useState<'全部' | TrafficCadSheetItem['category']>('全部');
  const [activeCadId, setActiveCadId] = useState<string>(TRAFFIC_CAD_SHEETS[0].id);
  const [zoomed, setZoomed] = useState(false);

  const selectedSeg = useMemo(
    () =>
      TRAFFIC_MAINTENANCE_SEGMENTS.find((s) => s.id === selectedSegId) ??
      TRAFFIC_MAINTENANCE_SEGMENTS[0],
    [selectedSegId]
  );

  const filteredCadSheets = useMemo(() => {
    if (cadCategory === '全部') return TRAFFIC_CAD_SHEETS;
    return TRAFFIC_CAD_SHEETS.filter((s) => s.category === cadCategory);
  }, [cadCategory]);

  const activeCadSheet =
    TRAFFIC_CAD_SHEETS.find((s) => s.id === activeCadId) ??
    filteredCadSheets[0] ??
    TRAFFIC_CAD_SHEETS[0];

  const enabledCount = ALL_TRAFFIC_SEGMENT_IDS.filter((id) => enabledSegments[id]).length;

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="phasing-modal-title"
      onClick={onClose}
    >
      <div
        className="flex h-[min(92vh,880px)] w-[min(1380px,97vw)] flex-col overflow-hidden rounded-xl border border-slate-800 bg-[#0a101d] text-slate-100 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Engineering Header */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800/90 bg-[#0d1526] px-5 py-3.5">
          <div className="flex items-start gap-3 min-w-0">
            <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-orange-500/35 bg-orange-500/15 text-orange-400">
              <Construction className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="font-mono-tabular text-xs font-bold tracking-wide text-amber-400">
                  M-3-01~13 / M-4-01~02
                </span>
                <span className="text-slate-600" aria-hidden="true">·</span>
                <h2
                  id="phasing-modal-title"
                  className="text-sm sm:text-base font-bold tracking-tight text-white truncate"
                >
                  兩階段半半施工與交通維持配置總覽 (路段 1～6・三號／四號橋臨時鋼便橋)
                </h2>
              </div>
              <p className="mt-0.5 text-xs text-slate-400 font-mono-tabular truncate">
                原則採半半施工維持 ≥5.4m 雙向通車 · 甲種圍籬 H=2.4m · 預鑄紐澤西護欄 · 臨時花紋鋼板保護新設溝蓋板
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setViewMode((m) => (m === 'overview' ? 'cad' : 'overview'))}
              className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-3.5 py-2 text-xs font-bold text-slate-950 hover:bg-amber-400 transition-colors whitespace-nowrap"
            >
              <FileImage className="h-3.5 w-3.5" />
              {viewMode === 'overview'
                ? `檢視原始交維設計圖說 (${TRAFFIC_CAD_SHEETS.length}張)`
                : '返回兩階段工項與斷面檢核'}
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="關閉分階段施工面板"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-800 hover:text-white transition-colors"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        {viewMode === 'cad' ? (
          <div className="flex min-h-0 flex-1">
            <aside className="flex w-72 shrink-0 flex-col border-r border-slate-800 bg-[#0d1526]">
              <div className="flex flex-wrap gap-1 border-b border-slate-800 p-2.5">
                {(['全部', '總覽與橫斷面', '平面交維圖', '橋梁鋼便橋'] as const).map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCadCategory(cat)}
                    className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                      cadCategory === cat
                        ? 'bg-sky-600 text-white'
                        : 'text-slate-400 hover:bg-slate-800 hover:text-slate-200'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
              <div className="flex-1 overflow-y-auto p-2 space-y-1">
                {filteredCadSheets.map((sheet) => {
                  const active = sheet.id === activeCadSheet.id;
                  return (
                    <button
                      key={sheet.id}
                      type="button"
                      onClick={() => setActiveCadId(sheet.id)}
                      className={`w-full rounded-lg border px-2.5 py-2 text-left transition-colors ${
                        active
                          ? 'border-amber-500/70 bg-amber-950/30 text-amber-300'
                          : 'border-slate-800/80 bg-[#080d18] text-slate-300 hover:border-slate-700'
                      }`}
                    >
                      <div className="text-xs font-medium leading-snug">{sheet.title}</div>
                      <div className="mt-0.5 font-mono-tabular text-[11px] text-slate-500">
                        {sheet.range}
                      </div>
                    </button>
                  );
                })}
              </div>
            </aside>

            <div className="flex min-w-0 flex-1 flex-col bg-[#070c17]">
              <div className="flex items-center justify-between border-b border-slate-800 px-4 py-2 text-xs">
                <span className="font-medium text-slate-200 truncate">
                  {activeCadSheet.title} ({activeCadSheet.range})
                </span>
                <button
                  type="button"
                  onClick={() => setZoomed((z) => !z)}
                  className="inline-flex items-center gap-1.5 rounded-md border border-slate-700 bg-slate-900 px-2.5 py-1 text-xs text-slate-200 hover:border-slate-500"
                >
                  {zoomed ? <ZoomOut className="h-3.5 w-3.5" /> : <ZoomIn className="h-3.5 w-3.5" />}
                  {zoomed ? '符合視窗' : '放大檢視'}
                </button>
              </div>
              <div className="flex-1 overflow-auto p-4">
                <img
                  src={activeCadSheet.src}
                  alt={activeCadSheet.title}
                  referrerPolicy="no-referrer"
                  className={`mx-auto rounded border border-slate-700 bg-white ${
                    zoomed ? 'w-[175%] max-w-none' : 'max-h-full max-w-full object-contain'
                  }`}
                />
              </div>
            </div>
          </div>
        ) : (
          <div className="grid min-h-0 flex-1 grid-cols-1 gap-4 overflow-y-auto p-4 lg:grid-cols-[1.15fr_1fr] lg:overflow-hidden">
            {/* LEFT COLUMN: 2-Stage Cross-Section Comparison + Detailed Work Scope for Selected Segment */}
            <div className="flex min-h-0 flex-col gap-3.5">
              <div className="flex min-h-0 flex-1 flex-col rounded-xl border border-slate-800/90 bg-[#0d1526] p-4 overflow-y-auto">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-white">
                      {selectedSeg.code}：{selectedSeg.name}
                    </h3>
                    <div className="mt-0.5 font-mono-tabular text-xs text-slate-400">
                      里程 {selectedSeg.chainageRange} · 纜線管路位置：{selectedSeg.cableDuctSide} · {selectedSeg.sheetRefs}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      onFocusSegment(selectedSeg.id, stage === 'completed' ? 'stage1' : stage)
                    }
                    className="inline-flex items-center gap-1 rounded-md bg-sky-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-sky-400 transition-colors whitespace-nowrap"
                  >
                    3D 聚焦此路段
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>

                {/* Stage 1 & Stage 2 Side-by-Side / Stacked Cross-Section Blueprints */}
                <div className="space-y-2.5">
                  <TwoStageCrossSectionSvg
                    subZone={selectedSeg.stage1.subZones[0]}
                    stageLabel={`第1階段半半施工 · ${selectedSeg.stage1.sideLabel} (${selectedSeg.stage1.workWidthLabel})`}
                    accentColor="#f59e0b"
                    isActive={stage === 'stage1'}
                    onSelect={() => onChangeStage('stage1')}
                  />
                  <TwoStageCrossSectionSvg
                    subZone={selectedSeg.stage2.subZones[0]}
                    stageLabel={`第2階段半半施工 · ${selectedSeg.stage2.sideLabel} (${selectedSeg.stage2.workWidthLabel})`}
                    accentColor="#f97316"
                    isActive={stage === 'stage2'}
                    onSelect={() => onChangeStage('stage2')}
                  />
                </div>

                {/* Stage 1 vs Stage 2 Explicit Task Breakdown */}
                <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <div className="rounded-lg border border-amber-500/30 bg-[#080e1a] p-3">
                    <div className="text-xs font-bold text-amber-400">
                      第1階段做什麼 ({selectedSeg.stage1.sideLabel})
                    </div>
                    <ul className="mt-1.5 space-y-1 text-[11px] leading-relaxed text-slate-300">
                      {selectedSeg.stage1.tasks.map((t, i) => (
                        <li key={i}>• {t}</li>
                      ))}
                    </ul>
                    <div className="mt-2 border-t border-slate-800 pt-1.5 font-mono-tabular text-[11px] text-sky-300">
                      {selectedSeg.stage1.openLaneLabel}
                    </div>
                  </div>

                  <div className="rounded-lg border border-orange-500/35 bg-[#080e1a] p-3">
                    <div className="text-xs font-bold text-orange-400">
                      第2階段做什麼 ({selectedSeg.stage2.sideLabel})
                    </div>
                    <ul className="mt-1.5 space-y-1 text-[11px] leading-relaxed text-slate-300">
                      {selectedSeg.stage2.tasks.map((t, i) => (
                        <li key={i}>• {t}</li>
                      ))}
                    </ul>
                    <div className="mt-2 border-t border-slate-800 pt-1.5 font-mono-tabular text-[11px] text-sky-300">
                      {selectedSeg.stage2.openLaneLabel}
                    </div>
                  </div>
                </div>
              </div>

              {/* Bottom 4-Column Construction Metrics */}
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                <div className="rounded-lg border border-slate-800/90 bg-[#0d1526] px-3.5 py-2.5">
                  <div className="text-[11px] text-slate-400">目前 3D 施工階段</div>
                  <div className="mt-0.5 text-sm font-bold text-amber-400">
                    {CONSTRUCTION_STAGE_META[stage].shortLabel}
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-500 font-mono-tabular">
                    已勾選 {enabledCount} / 6 路段
                  </div>
                </div>
                <div className="rounded-lg border border-slate-800/90 bg-[#0d1526] px-3.5 py-2.5">
                  <div className="text-[11px] text-slate-400">交維車道淨寬</div>
                  <div className="mt-0.5 font-mono-tabular text-sm font-bold text-sky-400">
                    ≥ 5.40 m
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-500">全線維持雙向通行</div>
                </div>
                <div className="rounded-lg border border-slate-800/90 bg-[#0d1526] px-3.5 py-2.5">
                  <div className="text-[11px] text-slate-400">保護溝蓋花紋鋼板</div>
                  <div className="mt-0.5 font-mono-tabular text-sm font-bold text-emerald-400">
                    921 m²
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-500">502+157+30+60+172 m²</div>
                </div>
                <div className="rounded-lg border border-slate-800/90 bg-[#0d1526] px-3.5 py-2.5">
                  <div className="text-[11px] text-slate-400">橋梁臨時鋼便橋</div>
                  <div className="mt-0.5 font-mono-tabular text-sm font-bold text-white">
                    2 座 (6.5×6m)
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-500">三號橋・四號橋西側改道</div>
                </div>
              </div>
            </div>

            {/* RIGHT COLUMN: Stage Switcher + Checkable 6 Roadway Segments & Bridge Detours */}
            <div className="flex min-h-[420px] flex-col rounded-xl border border-slate-800/90 bg-[#0d1526] p-4 lg:min-h-0">
              <div className="mb-3 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs sm:text-sm font-semibold text-sky-300">
                  <Layers className="h-4 w-4 text-sky-400" />
                  <span>切換施工階段與勾選顯示路段 (路段 1～6)</span>
                </div>
                <div className="flex items-center gap-2 text-[11px]">
                  <button
                    type="button"
                    onClick={() => onSetAllSegments(true)}
                    className="text-sky-400 hover:text-sky-300"
                  >
                    全選
                  </button>
                  <span className="text-slate-600">/</span>
                  <button
                    type="button"
                    onClick={() => onSetAllSegments(false)}
                    className="text-slate-400 hover:text-slate-200"
                  >
                    清除
                  </button>
                </div>
              </div>

              {/* 4-Stage Segmented Control */}
              <div className="mb-3 grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                {(
                  [
                    ['completed', '完工狀態'],
                    ['stage1', '第1階段施工'],
                    ['stage2', '第2階段施工'],
                    ['bridge_detour', '橋梁鋼便橋'],
                  ] as const
                ).map(([sId, label]) => {
                  const active = stage === sId;
                  return (
                    <button
                      key={sId}
                      type="button"
                      onClick={() => onChangeStage(sId)}
                      className={`rounded-lg border px-2 py-2 text-xs font-bold transition-colors whitespace-nowrap ${
                        active
                          ? sId === 'stage1'
                            ? 'border-amber-500 bg-amber-950/70 text-amber-300'
                            : sId === 'stage2'
                              ? 'border-orange-500 bg-orange-950/70 text-orange-300'
                              : sId === 'bridge_detour'
                                ? 'border-rose-500 bg-rose-950/70 text-rose-300'
                                : 'border-sky-500 bg-sky-950/70 text-sky-300'
                          : 'border-slate-800 bg-[#080d18] text-slate-400 hover:border-slate-700 hover:text-slate-200'
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>

              <div className="mb-3 rounded-lg border border-slate-800 bg-[#080e1a] px-3 py-2 text-xs text-slate-300">
                <span className="font-semibold text-amber-400">
                  {CONSTRUCTION_STAGE_META[stage].label}：
                </span>
                {CONSTRUCTION_STAGE_META[stage].description}
              </div>

              {/* Checkable Roadway Segments List */}
              <div className="min-h-0 flex-1 overflow-y-auto pr-1 space-y-2">
                {stage === 'bridge_detour'
                  ? BRIDGE_DETOUR_SPECS.map((b) => {
                      const checked = enabledSegments[b.segmentId];
                      return (
                        <div
                          key={b.id}
                          className={`rounded-lg border p-3 transition-colors ${
                            checked
                              ? 'border-rose-500/60 bg-rose-950/20'
                              : 'border-slate-800 bg-[#080d18] opacity-65'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <button
                              type="button"
                              onClick={() => onToggleSegment(b.segmentId)}
                              className="flex items-start gap-2 text-left min-w-0"
                            >
                              {checked ? (
                                <CheckSquare className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
                              ) : (
                                <Square className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" />
                              )}
                              <div>
                                <div className="text-xs font-bold text-white">{b.name}</div>
                                <div className="mt-0.5 font-mono-tabular text-[11px] text-amber-400">
                                  {b.canalName} · {b.sheetRef}
                                </div>
                              </div>
                            </button>
                            <button
                              type="button"
                              onClick={() => onFocusSegment(b.segmentId, 'bridge_detour')}
                              className="inline-flex shrink-0 items-center gap-1 rounded-md bg-sky-500/15 px-2 py-1 text-[11px] font-semibold text-sky-300 hover:bg-sky-500/25"
                            >
                              3D 定位
                              <ArrowRight className="h-3 w-3" />
                            </button>
                          </div>
                          <ul className="mt-2 space-y-0.5 pl-6 text-[11px] text-slate-300">
                            {b.tasks.map((t, idx) => (
                              <li key={idx}>• {t}</li>
                            ))}
                          </ul>
                        </div>
                      );
                    })
                  : TRAFFIC_MAINTENANCE_SEGMENTS.map((seg) => {
                      const checked = enabledSegments[seg.id];
                      const isSelected = seg.id === selectedSegId;
                      const activePlan = stage === 'stage2' ? seg.stage2 : seg.stage1;
                      return (
                        <div
                          key={seg.id}
                          onClick={() => setSelectedSegId(seg.id)}
                          className={`cursor-pointer rounded-lg border p-3 transition-colors ${
                            isSelected
                              ? 'border-sky-500/75 bg-[#0e192e]'
                              : checked
                                ? 'border-slate-800 bg-[#080d18] hover:border-slate-700'
                                : 'border-slate-800/60 bg-[#070b14] opacity-55 hover:opacity-80'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex items-start gap-2.5 min-w-0">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onToggleSegment(seg.id);
                                }}
                                aria-label={`勾選顯示 ${seg.code}`}
                                className="mt-0.5 shrink-0 text-amber-400 hover:text-amber-300"
                              >
                                {checked ? (
                                  <CheckSquare className="h-4 w-4" />
                                ) : (
                                  <Square className="h-4 w-4 text-slate-500" />
                                )}
                              </button>
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="font-mono-tabular text-xs font-bold text-amber-400">
                                    {seg.code}
                                  </span>
                                  <span className="font-mono-tabular text-xs font-semibold text-white">
                                    {seg.chainageRange}
                                  </span>
                                  <span className="text-[11px] text-sky-400">
                                    {activePlan.sideLabel}
                                  </span>
                                </div>
                                <div className="mt-1 text-[11px] text-slate-300 leading-relaxed">
                                  {activePlan.summary}
                                </div>
                                <div className="mt-1 flex flex-wrap items-center gap-2 font-mono-tabular text-[10.5px] text-slate-400">
                                  <span className="inline-flex items-center gap-1 text-emerald-400">
                                    <HardHat className="h-3 w-3" />
                                    {activePlan.fenceSummary}
                                  </span>
                                  <span>·</span>
                                  <span>{seg.sheetRefs}</span>
                                </div>
                              </div>
                            </div>

                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onFocusSegment(seg.id, stage === 'completed' ? 'stage1' : stage);
                              }}
                              className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-sky-400 hover:text-sky-300 whitespace-nowrap"
                            >
                              3D 定位
                              <ArrowRight className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
