import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Compass,
  Download,
  FileText,
  Lightbulb,
  MapPin,
  Moon,
  Sun,
  X,
} from 'lucide-react';
import {
  LIGHTING_PDF_PATH,
  LIGHTING_SUMMARY,
  type LightingCabinetId,
  type LightingCabinetItem,
  type StreetLightItem,
} from '../data/streetLightsData';
import type { LightingSceneMode } from '../three/streetLightsBuilder';

interface StreetLightsModalProps {
  open: boolean;
  streetLights: StreetLightItem[];
  lightingCabinets: LightingCabinetItem[];
  initialCabinetId?: LightingCabinetId;
  selectedLightId: string | null;
  lightingMode: LightingSceneMode;
  onChangeLightingMode: (mode: LightingSceneMode) => void;
  onFocusPole: (pole: StreetLightItem) => void;
  onFocusCabinet: (cabinet: LightingCabinetItem) => void;
  onClose: () => void;
}

export function StreetLightsModal({
  open,
  streetLights,
  lightingCabinets,
  initialCabinetId,
  selectedLightId,
  lightingMode,
  onChangeLightingMode,
  onFocusPole,
  onFocusCabinet,
  onClose,
}: StreetLightsModalProps) {
  const defaultCabId: LightingCabinetId = initialCabinetId ?? lightingCabinets[1]?.cabinetId ?? 'L6';
  const [activeCabinetId, setActiveCabinetId] = useState<LightingCabinetId>(defaultCabId);
  const [hoveredPoleId, setHoveredPoleId] = useState<string | null>(null);
  const [showPdfView, setShowPdfView] = useState(false);

  useEffect(() => {
    if (open) {
      if (initialCabinetId) {
        setActiveCabinetId(initialCabinetId);
      }
      setShowPdfView(false);
    }
  }, [open, initialCabinetId]);

  // Sync active cabinet when user clicks a specific pole/cabinet from the 3D scene and opens modal
  const effectiveCabinetId = useMemo<LightingCabinetId>(() => {
    if (lightingCabinets.some((c) => c.cabinetId === activeCabinetId)) {
      return activeCabinetId;
    }
    return defaultCabId;
  }, [activeCabinetId, lightingCabinets, defaultCabId]);

  const activeCabinet = useMemo(
    () => lightingCabinets.find((c) => c.cabinetId === effectiveCabinetId) ?? lightingCabinets[0],
    [lightingCabinets, effectiveCabinetId]
  );

  const cabinetPoles = useMemo(
    () =>
      streetLights
        .filter((p) => p.cabinetId === effectiveCabinetId)
        .sort((a, b) => {
          if (a.circuitId !== b.circuitId) return a.circuitId.localeCompare(b.circuitId);
          return a.circuitSeq - b.circuitSeq;
        }),
    [streetLights, effectiveCabinetId]
  );

  const circuitSummaries = useMemo(() => {
    const map = new Map<
      string,
      { circuitId: string; side: 'left' | 'right'; poles: StreetLightItem[] }
    >();
    for (const p of cabinetPoles) {
      const existing = map.get(p.circuitId);
      if (existing) {
        existing.poles.push(p);
      } else {
        map.set(p.circuitId, { circuitId: p.circuitId, side: p.side, poles: [p] });
      }
    }
    return Array.from(map.values()).map((entry) => {
      const sortedByCh = [...entry.poles].sort((a, b) => a.chainage - b.chainage);
      const firstCh = sortedByCh[0]?.chainageLabel ?? '';
      const lastCh = sortedByCh[sortedByCh.length - 1]?.chainageLabel ?? '';
      return {
        circuitId: entry.circuitId,
        count: entry.poles.length,
        sideLabel: entry.side === 'left' ? '左側(東) 人行道照明' : '右側(西) 側溝側照明',
        rangeLabel: firstCh === lastCh ? firstCh : `${firstCh}~${lastCh}`,
      };
    });
  }, [cabinetPoles]);

  const previewPole = useMemo(() => {
    if (hoveredPoleId) {
      const found = cabinetPoles.find((p) => p.id === hoveredPoleId);
      if (found) return found;
    }
    if (selectedLightId) {
      const found = streetLights.find((p) => p.id === selectedLightId);
      if (found) return found;
    }
    return cabinetPoles[0] ?? streetLights[0];
  }, [hoveredPoleId, selectedLightId, cabinetPoles, streetLights]);

  if (!open || !activeCabinet) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="streetlights-modal-title"
      onClick={onClose}
    >
      <div
        className="flex h-[min(92vh,880px)] w-[min(1380px,97vw)] flex-col overflow-hidden rounded-xl border border-slate-800 bg-[#0a101d] text-slate-100 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Engineering Title Bar */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800/90 bg-[#0d1526] px-5 py-3.5">
          <div className="flex items-start gap-3 min-w-0">
            <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-amber-500/30 bg-amber-500/10 text-amber-400">
              <Lightbulb className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="font-mono-tabular text-xs font-bold tracking-wide text-amber-400">
                  E-2-02 / E-1-01~E-2-07
                </span>
                <span className="text-slate-600" aria-hidden="true">·</span>
                <h2
                  id="streetlights-modal-title"
                  className="text-sm sm:text-base font-bold tracking-tight text-white truncate"
                >
                  中華南路二段～楊新路四段新設路燈形式詳圖與全線 {streetLights.length} 點位迴路總表
                </h2>
              </div>
              <p className="mt-0.5 text-xs text-slate-400 font-mono-tabular truncate">
                CNS-2473 G3039 SS400 結構用鋼管 · 熱浸鍍鋅 ≥500g/m² · 單臂螺栓式 SF8.0M (H=8.0m / W=2.0m) · 97W LED
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <div className="hidden sm:flex items-center gap-1 rounded-lg border border-slate-800 bg-[#080d18] p-0.5">
              <button
                type="button"
                onClick={() => onChangeLightingMode('day')}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                  lightingMode === 'day'
                    ? 'bg-slate-800 text-sky-300'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Sun className="h-3 w-3" />
                日間
              </button>
              <button
                type="button"
                onClick={() => onChangeLightingMode('night')}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                  lightingMode === 'night'
                    ? 'bg-amber-500/20 text-amber-300'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Moon className="h-3 w-3" />
                夜間點燈
              </button>
            </div>

            <button
              type="button"
              onClick={() => setShowPdfView((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-3.5 py-2 text-xs font-bold text-slate-950 hover:bg-amber-400 transition-colors whitespace-nowrap"
            >
              <FileText className="h-3.5 w-3.5" />
              {showPdfView ? '返回路燈詳圖與迴路表' : '檢視 E-1-01~E-2-07 原始圖紙 PDF'}
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label="關閉路燈系統面板"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-800 hover:text-white transition-colors"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Body: Embedded PDF Viewer OR 2-Column CAD Detail + Circuit Schedule */}
        {showPdfView ? (
          <div className="flex min-h-0 flex-1 flex-col bg-[#070c17]">
            <div className="flex items-center justify-between border-b border-slate-800 px-5 py-2 text-xs text-slate-400">
              <span className="font-mono-tabular">
                照明工程原始設計圖說 (E-1-01 ~ E-2-07) · 桃園市新屋區中華南路二段～楊新路四段
              </span>
              <a
                href={LIGHTING_PDF_PATH}
                download="照明工程圖說_E-1-01_E-2-07.pdf"
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-700 bg-slate-900 px-3 py-1 text-xs font-medium text-amber-400 hover:border-amber-500/60 hover:text-amber-300 transition-colors whitespace-nowrap"
              >
                <Download className="h-3.5 w-3.5" />
                下載 PDF 原始檔
              </a>
            </div>
            <iframe
              src={LIGHTING_PDF_PATH}
              title="照明工程原始設計圖說 E-1-01~E-2-07"
              className="h-full w-full flex-1 border-0 bg-white"
            />
          </div>
        ) : (
          <div className="grid min-h-0 flex-1 grid-cols-1 gap-4 overflow-y-auto p-4 lg:grid-cols-[1.24fr_1fr] lg:overflow-hidden">
            {/* LEFT COLUMN: Blueprint Elevation SVG + Base Plate + Nameplate + 4 Spec Cards */}
            <div className="flex min-h-0 flex-col gap-3.5">
              {/* Main Blueprint Card */}
              <div className="flex min-h-0 flex-1 flex-col rounded-xl border border-slate-800/90 bg-[#0d1526] p-4">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-xs sm:text-sm font-semibold text-slate-100">
                    1. 路燈桿立面、基礎與側溝共構詳圖 (依 E-2-02 尺寸繪製)
                  </h3>
                  <span className="font-mono-tabular text-xs font-medium text-amber-400">
                    單位：mm (H=8000 × W=2000)
                  </span>
                </div>

                {/* Dark Blueprint Drawing Area */}
                <div className="relative flex min-h-[360px] flex-1 flex-col gap-3 rounded-lg border border-slate-800/80 bg-[#070d19] p-3 sm:flex-row sm:items-stretch">
                  {/* Left: Full Technical Elevation SVG */}
                  <div className="flex-1 min-w-0 flex items-center justify-center">
                    <svg
                      viewBox="0 0 380 430"
                      className="h-full max-h-[430px] w-full"
                      role="img"
                      aria-label="SF8.0M 單臂路燈立面與基礎共構詳圖"
                    >
                      <defs>
                        {/* Subtle CAD Blueprint Grid */}
                        <pattern id="cadGrid" width="24" height="24" patternUnits="userSpaceOnUse">
                          <path
                            d="M 24 0 L 0 0 0 24"
                            fill="none"
                            stroke="#132038"
                            strokeWidth="0.6"
                          />
                        </pattern>
                        {/* Warm LED Photometric Cone */}
                        <linearGradient id="ledConeGrad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="#fbbf24" stopOpacity="0.40" />
                          <stop offset="45%" stopColor="#f59e0b" stopOpacity="0.14" />
                          <stop offset="100%" stopColor="#f59e0b" stopOpacity="0.01" />
                        </linearGradient>
                        {/* Galvanized Steel Pole Metallic Gradient */}
                        <linearGradient id="poleSteel" x1="0" y1="0" x2="1" y2="0">
                          <stop offset="0%" stopColor="#94a3b8" />
                          <stop offset="42%" stopColor="#f1f5f9" />
                          <stop offset="100%" stopColor="#64748b" />
                        </linearGradient>
                        {/* CNS-4345 Yellow-Black Hazard Stripe Pattern */}
                        <pattern
                          id="hazardBand"
                          width="8"
                          height="8"
                          patternUnits="userSpaceOnUse"
                          patternTransform="rotate(45)"
                        >
                          <rect width="4" height="8" fill="#facc15" />
                          <rect x="4" width="4" height="8" fill="#0f172a" />
                        </pattern>
                      </defs>

                      <rect width="380" height="430" fill="url(#cadGrid)" />

                      {/* Warm LED Light Beam Cone (visible stronger in night mode) */}
                      <polygon
                        points="178,61 215,61 258,334 142,334"
                        fill="url(#ledConeGrad)"
                        opacity={lightingMode === 'night' ? 1 : 0.72}
                      />

                      {/* Top Horizontal Dimension: W1 = 2000 mm */}
                      <line x1="94" y1="28" x2="196" y2="28" stroke="#64748b" strokeWidth="0.9" />
                      <line x1="94" y1="22" x2="94" y2="66" stroke="#334155" strokeWidth="0.7" strokeDasharray="3 2" />
                      <line x1="196" y1="22" x2="196" y2="54" stroke="#334155" strokeWidth="0.7" strokeDasharray="3 2" />
                      <path d="M 94 28 L 100 25.5 L 100 30.5 Z" fill="#94a3b8" />
                      <path d="M 196 28 L 190 25.5 L 190 30.5 Z" fill="#94a3b8" />
                      <text x="145" y="23" textAnchor="middle" fill="#fbbf24" fontSize="10.5" fontFamily="monospace" fontWeight="600">
                        W1 = 2000 mm
                      </text>

                      {/* Left Vertical Dimension: H = 8000 mm */}
                      <line x1="36" y1="57" x2="36" y2="334" stroke="#64748b" strokeWidth="0.9" />
                      <line x1="30" y1="57" x2="92" y2="57" stroke="#334155" strokeWidth="0.7" strokeDasharray="3 2" />
                      <line x1="30" y1="334" x2="72" y2="334" stroke="#334155" strokeWidth="0.7" strokeDasharray="3 2" />
                      <path d="M 36 57 L 33.5 63 L 38.5 63 Z" fill="#94a3b8" />
                      <path d="M 36 334 L 33.5 328 L 38.5 328 Z" fill="#94a3b8" />
                      <text
                        x="25"
                        y="198"
                        textAnchor="middle"
                        fill="#e2e8f0"
                        fontSize="10.5"
                        fontFamily="monospace"
                        fontWeight="600"
                        transform="rotate(-90 25 198)"
                      >
                        H = 8000 mm
                      </text>

                      {/* Curved Single Arm (R=1.0m, Ø68mm) */}
                      <path
                        d="M 94 110 C 96 76, 122 57, 178 57"
                        fill="none"
                        stroke="url(#poleSteel)"
                        strokeWidth="5.2"
                        strokeLinecap="round"
                      />

                      {/* 97W LED Cobra-Head Luminaire */}
                      <path
                        d="M 176 53 L 214 53 C 219 53, 221 56, 220 59 L 176 60 Z"
                        fill="#475569"
                        stroke="#94a3b8"
                        strokeWidth="0.9"
                      />
                      <rect x="180" y="59" width="35" height="3.2" rx="1" fill="#fde047" />
                      <text x="225" y="55" fill="#fbbf24" fontSize="10.5" fontWeight="600">
                        97W LED 燈具 (≥140lm/W)
                      </text>
                      <text x="225" y="68" fill="#94a3b8" fontSize="9" fontFamily="monospace">
                        CNS 15233 · IP66 · 4000K
                      </text>

                      {/* Tapered Galvanized Steel Shaft (Ø102mm top -> Ø178mm base) */}
                      <polygon
                        points="91.2,70 96.8,70 100.4,328 87.6,328"
                        fill="url(#poleSteel)"
                        stroke="#cbd5e1"
                        strokeWidth="0.6"
                      />
                      {/* Pole Top Finial Cap */}
                      <ellipse cx="94" cy="70" rx="3.2" ry="1.8" fill="#cbd5e1" />

                      {/* CNS-4345 Yellow-Black Reflective Band (800mm @ H5=1200mm) */}
                      <polygon
                        points="89.5,246 98.5,246 99.1,274 88.9,274"
                        fill="url(#hazardBand)"
                        stroke="#facc15"
                        strokeWidth="0.5"
                      />

                      {/* Municipal Nameplate at G.L.+1700mm */}
                      <rect x="89" y="279" width="10" height="4.5" rx="0.6" fill="#38bdf8" />

                      {/* Waterproof Handhole / Breaker Door at G.L.+1200mm */}
                      <rect
                        x="90.8"
                        y="292"
                        width="6.4"
                        height="16"
                        rx="1"
                        fill="#1e293b"
                        stroke="#94a3b8"
                        strokeWidth="0.8"
                      />

                      {/* Base Flange Plate + Ribs */}
                      <polygon points="84,328 104,328 107,334 81,334" fill="#cbd5e1" stroke="#64748b" strokeWidth="0.7" />

                      {/* Ground Line G.L. & Side U-Ditch */}
                      <line x1="48" y1="334" x2="146" y2="334" stroke="#38bdf8" strokeWidth="1.2" />
                      <line x1="176" y1="334" x2="298" y2="334" stroke="#38bdf8" strokeWidth="1.2" />
                      {/* Adjacent Concrete U-Ditch Cross Section */}
                      <path
                        d="M 146 334 L 146 376 L 176 376 L 176 334"
                        fill="none"
                        stroke="#38bdf8"
                        strokeWidth="1.4"
                      />
                      <path
                        d="M 151 334 L 151 370 L 171 370 L 171 334"
                        fill="#0f172a"
                        stroke="#64748b"
                        strokeWidth="0.9"
                      />
                      <text x="161" y="388" textAnchor="middle" fill="#7dd3fc" fontSize="9.2">
                        U型側溝
                      </text>
                      <text x="202" y="329" fill="#38bdf8" fontSize="9.5" fontFamily="monospace" fontWeight="600">
                        地面線 G.L.
                      </text>

                      {/* RC Concrete Foundation Pedestal (460x460 top / 700x700 footing) */}
                      <rect
                        x="72"
                        y="334"
                        width="44"
                        height="44"
                        fill="#334155"
                        stroke="#94a3b8"
                        strokeWidth="1.1"
                      />
                      <rect
                        x="60"
                        y="378"
                        width="68"
                        height="20"
                        fill="#1e293b"
                        stroke="#94a3b8"
                        strokeWidth="1.1"
                      />
                      {/* Ø41mm PVC E-Conduit swept elbow into pedestal */}
                      <path
                        d="M 94 334 L 94 358 Q 94 366 106 366 L 145 366"
                        fill="none"
                        stroke="#f59e0b"
                        strokeWidth="2"
                        strokeDasharray="4 2"
                      />
                      <text x="94" y="414" textAnchor="middle" fill="#cbd5e1" fontSize="9.5" fontFamily="monospace">
                        側溝共構基礎 (460×460 / 700×700)
                      </text>

                      {/* Callout Leader Lines */}
                      {/* Shaft spec */}
                      <line x1="97" y1="168" x2="152" y2="168" stroke="#64748b" strokeWidth="0.8" />
                      <circle cx="97" cy="168" r="2" fill="#e2e8f0" />
                      <text x="157" y="171" fill="#e2e8f0" fontSize="10" fontFamily="monospace">
                        T=4.0mm 圓錐鋼管 (Ø102→178)
                      </text>

                      {/* Hazard sticker */}
                      <line x1="99" y1="260" x2="152" y2="255" stroke="#ca8a04" strokeWidth="0.8" />
                      <circle cx="99" cy="260" r="2" fill="#facc15" />
                      <text x="157" y="258" fill="#fbbf24" fontSize="10">
                        黃黑反光貼紙 800mm (CNS-4345)
                      </text>

                      {/* Municipal nameplate */}
                      <line x1="100" y1="281" x2="152" y2="281" stroke="#0284c7" strokeWidth="0.8" />
                      <circle cx="100" cy="281" r="2" fill="#38bdf8" />
                      <text x="157" y="284" fill="#7dd3fc" fontSize="9.8" fontFamily="monospace">
                        G.L.+1700mm 路燈名牌 (190×35mm)
                      </text>

                      {/* Waterproof breaker door */}
                      <line x1="98" y1="300" x2="152" y2="305" stroke="#64748b" strokeWidth="0.8" />
                      <circle cx="98" cy="300" r="2" fill="#cbd5e1" />
                      <text x="157" y="308" fill="#cbd5e1" fontSize="9.8" fontFamily="monospace">
                        G.L.+1200mm 防水檢修蓋 (2P-15A)
                      </text>

                      {/* Conduit label */}
                      <text x="195" y="368" fill="#fbbf24" fontSize="9" fontFamily="monospace">
                        Ø41mm PVC E管引入
                      </text>
                    </svg>
                  </div>

                  {/* Right Sub-Column inside Blueprint Box: Base Plate Plan + Nameplate Format */}
                  <div className="flex w-full shrink-0 flex-col justify-between gap-3 sm:w-[248px]">
                    {/* Base Plate Plan Detail */}
                    <div className="rounded-lg border border-slate-800 bg-[#0d1629] p-3">
                      <div className="text-xs font-semibold text-slate-200">
                        燈桿底板平面詳圖 (340×340×20mm)
                      </div>
                      <div className="my-2 flex justify-center">
                        <svg
                          viewBox="0 0 140 118"
                          className="h-[112px] w-[140px]"
                          role="img"
                          aria-label="燈桿底板平面詳圖"
                        >
                          {/* Centerlines */}
                          <line x1="16" y1="59" x2="124" y2="59" stroke="#1e3a5f" strokeWidth="0.8" strokeDasharray="4 3" />
                          <line x1="70" y1="8" x2="70" y2="110" stroke="#1e3a5f" strokeWidth="0.8" strokeDasharray="4 3" />
                          {/* Steel Flange Square */}
                          <rect
                            x="26"
                            y="15"
                            width="88"
                            height="88"
                            rx="2"
                            fill="#0a1222"
                            stroke="#64748b"
                            strokeWidth="1.5"
                          />
                          {/* Bolt Circle Dashed Guide */}
                          <rect
                            x="41"
                            y="30"
                            width="58"
                            height="58"
                            fill="none"
                            stroke="#1e3a5f"
                            strokeWidth="0.8"
                            strokeDasharray="2 2"
                          />
                          {/* Central Tapered Pole Shaft Ring */}
                          <circle
                            cx="70"
                            cy="59"
                            r="20"
                            fill="#111c33"
                            stroke="#fbbf24"
                            strokeWidth="1.6"
                          />
                          <circle
                            cx="70"
                            cy="59"
                            r="14"
                            fill="none"
                            stroke="#475569"
                            strokeWidth="0.8"
                            strokeDasharray="3 2"
                          />
                          {/* 4 Corner M22 Anchor Bolts */}
                          {[
                            [41, 30],
                            [99, 30],
                            [41, 88],
                            [99, 88],
                          ].map(([cx, cy], idx) => (
                            <g key={idx}>
                              <circle cx={cx} cy={cy} r="5.5" fill="#0f2942" stroke="#38bdf8" strokeWidth="1.4" />
                              <circle cx={cx} cy={cy} r="2" fill="#38bdf8" />
                            </g>
                          ))}
                        </svg>
                      </div>
                      <div className="text-center font-mono-tabular text-[11px] text-slate-400">
                        4-Ø25mm / M22 錨栓 (孔距 240mm)
                      </div>
                    </div>

                    {/* Municipal Nameplate & Design Notes Card */}
                    <div className="flex-1 rounded-lg border border-slate-800 bg-[#0d1629] p-3">
                      <div className="mb-2 text-xs font-semibold text-slate-200">
                        路燈名牌格式 (190×35mm 鋁板)
                      </div>
                      <div className="overflow-hidden rounded border border-slate-700/80 text-[11px]">
                        <div className="border-b border-slate-700/80 bg-slate-900/80 px-2 py-1 text-center text-slate-300">
                          管理單位：桃園市新屋區公所
                        </div>
                        <div className="grid grid-cols-2 divide-x divide-slate-700/80 border-b border-slate-700/80">
                          <div className="px-2 py-1 font-mono-tabular text-amber-400">
                            規格 {previewPole?.poleSpec ?? 'SF8.0M'}
                          </div>
                          <div className="px-2 py-1 font-mono-tabular font-semibold text-sky-300 truncate">
                            編號 {previewPole?.label ?? 'L6-1 #1'}
                          </div>
                        </div>
                        <div className="grid grid-cols-2 divide-x divide-slate-700/80 text-slate-400">
                          <div className="px-2 py-1">工程標別</div>
                          <div className="px-2 py-1 font-mono-tabular">第二標 · {previewPole?.sheetRef ?? 'E-1-01'}</div>
                        </div>
                      </div>

                      <div className="mt-2.5 space-y-1 text-[11px] leading-relaxed">
                        <div className="font-semibold text-emerald-400">
                          設計與施工要點 (E-2-01~E-2-07)：
                        </div>
                        <p className="text-slate-400">
                          1. 全線採單臂螺栓式鍍鋅鋼桿，自動避讓各支線路口與三、四號橋結構。
                        </p>
                        <p className="text-slate-400">
                          2. 管線採 Ø41mm PVC E管埋設，配線 2/C XLPE 8.0mm² + 5.5mm² G。
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Bottom 4-Column Spec Summary Cards */}
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                <div className="rounded-lg border border-slate-800/90 bg-[#0d1526] px-3.5 py-2.5">
                  <div className="text-[11px] text-slate-400">燈桿高度 / 伸臂</div>
                  <div className="mt-0.5 font-mono-tabular text-base font-bold text-white">
                    8.0m / 2.0m
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-500 font-mono-tabular">
                    SS400 圓錐鋼管 T=4.0mm
                  </div>
                </div>

                <div className="rounded-lg border border-slate-800/90 bg-[#0d1526] px-3.5 py-2.5">
                  <div className="text-[11px] text-slate-400">LED 燈具光效</div>
                  <div className="mt-0.5 font-mono-tabular text-base font-bold text-amber-400">
                    97W · ≥140lm/W
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-500 font-mono-tabular">
                    全線 {LIGHTING_SUMMARY.totalPoles} 座 · 總功 {LIGHTING_SUMMARY.totalPowerKw} kW
                  </div>
                </div>

                <div className="rounded-lg border border-slate-800/90 bg-[#0d1526] px-3.5 py-2.5">
                  <div className="text-[11px] text-slate-400">基礎主要形式</div>
                  <div className="mt-0.5 text-base font-bold text-emerald-400">
                    側溝共構基礎
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-500 font-mono-tabular">
                    頂座 460×460mm · E管引入
                  </div>
                </div>

                <div className="rounded-lg border border-slate-800/90 bg-[#0d1526] px-3.5 py-2.5">
                  <div className="text-[11px] text-slate-400">耐風與防護等級</div>
                  <div className="mt-0.5 font-mono-tabular text-base font-bold text-sky-400">
                    17級風 · IP66
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-500 font-mono-tabular">
                    CNS 15233 · 1Ø3W 220V
                  </div>
                </div>
              </div>
            </div>

            {/* RIGHT COLUMN: Switchboard Cabinet Tabs (L5~L9) + Circuit Overview + Scrollable Pole List */}
            <div className="flex min-h-[420px] flex-col rounded-xl border border-slate-800/90 bg-[#0d1526] p-4 lg:min-h-0">
              {/* Right Panel Header */}
              <div className="mb-3 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs sm:text-sm font-semibold text-sky-300">
                  <Compass className="h-4 w-4 text-sky-400" />
                  <span>包燈開關箱 (L5~L9) 與全線 {streetLights.length} 盞路燈點位</span>
                </div>
                <span className="text-[11px] text-slate-400 whitespace-nowrap">
                  點選點位 3D 立即聚焦
                </span>
              </div>

              {/* Cabinet Segmented Tab Bar (L5 ~ L9) */}
              <div className="mb-3 grid grid-cols-5 gap-1.5">
                {lightingCabinets.map((cab) => {
                  const isActive = cab.cabinetId === effectiveCabinetId;
                  return (
                    <button
                      key={cab.id}
                      type="button"
                      onClick={() => {
                        setActiveCabinetId(cab.cabinetId);
                        setHoveredPoleId(null);
                      }}
                      className={`rounded-lg border px-2 py-2 text-center font-mono-tabular text-xs font-bold transition-colors whitespace-nowrap ${
                        isActive
                          ? 'border-sky-500/80 bg-sky-950/80 text-sky-300 shadow-sm'
                          : 'border-slate-800 bg-[#080d18] text-slate-400 hover:border-slate-700 hover:text-slate-200'
                      }`}
                    >
                      {cab.cabinetId}
                      <span className="ml-1 text-[10px] font-normal opacity-75">
                        ({cab.poleCount})
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Active Cabinet Summary Box */}
              <div className="mb-3 rounded-lg border border-slate-800 bg-[#080e1a] p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2 min-w-0">
                    <span className="font-mono-tabular text-sm font-bold text-white">
                      &quot;{activeCabinet.cabinetId}&quot; 路燈開關箱
                    </span>
                    <span className="font-mono-tabular text-xs text-slate-400">
                      ({activeCabinet.chainageLabel}{' '}
                      {activeCabinet.side === 'left' ? '左側(東)' : '右側(西)'} ·{' '}
                      {activeCabinet.status === 'existing' ? '既有' : '新設'})
                    </span>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <span className="font-mono-tabular text-[11px] text-slate-400">
                      {activeCabinet.sheetRef}
                    </span>
                    <button
                      type="button"
                      onClick={() => onFocusCabinet(activeCabinet)}
                      className="inline-flex items-center gap-1 rounded-md bg-sky-500 px-2.5 py-1 text-xs font-semibold text-slate-950 hover:bg-sky-400 transition-colors whitespace-nowrap"
                    >
                      <MapPin className="h-3 w-3" />
                      定位開關箱
                    </button>
                  </div>
                </div>

                <div className="mt-1.5 font-mono-tabular text-[11px] text-slate-400">
                  {activeCabinet.voltageSpec} · {activeCabinet.mainBreaker} · 負載{' '}
                  {activeCabinet.totalLoadKva.toFixed(3)} kVA ({activeCabinet.totalCurrentA.toFixed(2)} A)
                </div>

                <div className="mt-2 space-y-1 border-t border-slate-800/80 pt-2 text-[11px] text-slate-300">
                  {circuitSummaries.map((cs) => (
                    <div key={cs.circuitId} className="flex items-center gap-1.5 font-mono-tabular">
                      <span className="text-sky-400">•</span>
                      <span className="font-semibold text-slate-200">{cs.circuitId}</span>
                      <span className="text-slate-400">({cs.count}盞)：</span>
                      <span className="text-slate-300">{cs.rangeLabel}</span>
                      <span className="text-slate-500">{cs.sideLabel}</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Scrollable Streetlight Pole List */}
              <div className="min-h-0 flex-1 overflow-y-auto pr-1 space-y-1.5">
                {cabinetPoles.map((pole) => {
                  const isSelected = pole.id === selectedLightId;
                  return (
                    <button
                      key={pole.id}
                      type="button"
                      onMouseEnter={() => setHoveredPoleId(pole.id)}
                      onFocus={() => setHoveredPoleId(pole.id)}
                      onClick={() => onFocusPole(pole)}
                      className={`group flex w-full items-center justify-between gap-3 rounded-lg border px-3 py-2.5 text-left transition-colors ${
                        isSelected
                          ? 'border-amber-500/70 bg-amber-950/30'
                          : 'border-slate-800/85 bg-[#080d18] hover:border-sky-500/60 hover:bg-[#0e192e]'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono-tabular text-xs font-bold text-amber-400">
                            {pole.label}
                          </span>
                          <span className="font-mono-tabular text-xs font-semibold text-white">
                            {pole.chainageLabel}
                          </span>
                          <span
                            className={`text-[11px] font-medium ${
                              pole.side === 'left' ? 'text-sky-400' : 'text-indigo-300'
                            }`}
                          >
                            {pole.side === 'left' ? '左側(東)' : '右側(西)'}
                          </span>
                          <span className="hidden sm:inline text-[11px] text-slate-500">
                            {pole.roadSegment}
                          </span>
                        </div>
                        <div className="mt-0.5 text-[11px] text-slate-400 font-mono-tabular truncate">
                          側溝共構基礎 ({pole.poleSpec} · {pole.wattage}W LED) · {pole.conduitSpec} · {pole.sheetRef}
                        </div>
                      </div>

                      <span className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-sky-400 group-hover:text-sky-300 whitespace-nowrap">
                        3D 定位
                        <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                      </span>
                    </button>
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
