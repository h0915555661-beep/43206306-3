import type { RoadStation } from '../data/roadProjectData';
import { getSurfaceElevationAtOffset } from '../data/roadProjectData';
import { CROSS_ROAD_BRANCHES } from '../data/crossRoadsData';
import {
  getActiveSubZoneAtChainage,
  type ConstructionStageId,
  type TrafficSegmentId,
} from '../data/constructionPhasingData';

interface CrossSectionProps {
  station: RoadStation;
  constructionStage?: ConstructionStageId;
  enabledTrafficSegments?: Record<TrafficSegmentId, boolean>;
}

/**
 * Interactive 2D Civil Engineering Cross-Section Drawing (橫斷面圖)
 * synced live to the active station's exact elevation, superelevation, ditches, utility duct, bridge deck,
 * and optional 2-Stage Half-Width Construction Traffic Maintenance overlay.
 */
export function CrossSectionSvg({
  station,
  constructionStage = 'completed',
  enabledTrafficSegments,
}: CrossSectionProps) {
  const activePhase = enabledTrafficSegments
    ? getActiveSubZoneAtChainage(station.chainage, constructionStage, enabledTrafficSegments)
    : null;
  const vw = 760;
  const vh = 200;
  // Horizontal scale: -9.5m to +9.5m mapped into x = 50..710
  const mapX = (u: number) => 380 + u * 33;
  // Vertical scale: relative to designElev (0 = design centerline, + up, - down)
  const baseY = 74;
  const mapY = (dy: number) => baseY - dy * 34;

  const isBridge = station.isBridge3 || station.isBridge4;
  const clY = mapY(0);
  const leftEdgeDy = getSurfaceElevationAtOffset(station, -5.8) - station.designElev;
  const rightEdgeDy = getSurfaceElevationAtOffset(station, 6.4) - station.designElev;
  const leftWalkDy = leftEdgeDy + 0.15;
  const rightWalkDy = rightEdgeDy + 0.12;
  const groundDy = station.groundElev - station.designElev;

  const leftEdgeElev = station.designElev + leftEdgeDy;
  const rightEdgeElev = station.designElev + rightEdgeDy;

  return (
    <div className="w-full overflow-hidden rounded-lg border border-slate-200 bg-slate-50/70">
      <svg viewBox={`0 0 ${vw} ${vh}`} className="h-[188px] w-full select-none">
        {/* Drafting background grid */}
        <defs>
          <pattern id="xs-grid" width="33" height="17" patternUnits="userSpaceOnUse">
            <path d="M 33 0 L 0 0 0 17" fill="none" stroke="#e2e8f0" strokeWidth="0.7" />
          </pattern>
          <pattern
            id="xs-stage-hatch"
            width="9"
            height="9"
            patternUnits="userSpaceOnUse"
            patternTransform="rotate(45)"
          >
            <line x1="0" y1="0" x2="0" y2="9" stroke="#ea580c" strokeWidth="2" opacity="0.45" />
          </pattern>
        </defs>
        <rect x="0" y="0" width={vw} height={vh} fill="url(#xs-grid)" />

        {/* Right-of-Way Dimension Header (W=1500cm) */}
        <line x1={mapX(-7.5)} y1="16" x2={mapX(7.5)} y2="16" stroke="#334155" strokeWidth="1" />
        <line x1={mapX(-7.5)} y1="11" x2={mapX(-7.5)} y2="23" stroke="#334155" strokeWidth="1" />
        <line x1={mapX(7.5)} y1="11" x2={mapX(7.5)} y2="23" stroke="#334155" strokeWidth="1" />
        <rect x="302" y="7" width="156" height="17" fill="#f8fafc" />
        <text
          x="380"
          y="19"
          textAnchor="middle"
          className="fill-slate-800 text-[11px] font-semibold font-mono-tabular"
        >
          計畫道路全寬 W = 15.00m
        </text>

        {/* Centerline vertical datum axis */}
        <line
          x1={mapX(0)}
          y1="26"
          x2={mapX(0)}
          y2="188"
          stroke="#1d4ed8"
          strokeWidth="1"
          strokeDasharray="6 3 2 3"
        />
        <text x={mapX(0) + 5} y="37" className="fill-blue-700 text-[10px] font-semibold font-mono-tabular">
          CL {station.designElev.toFixed(2)}m
        </text>

        {/* Existing Ground Line (原有地面線) */}
        <line
          x1={mapX(-9.5)}
          y1={mapY(groundDy)}
          x2={mapX(9.5)}
          y2={mapY(groundDy)}
          stroke="#b45309"
          strokeWidth="1.4"
          strokeDasharray="6 4"
        />
        <text
          x={mapX(7.8)}
          y={mapY(groundDy) - 5}
          className="fill-amber-700 text-[10px] font-mono-tabular"
        >
          原地面 {station.groundElev.toFixed(2)}
        </text>

        {isBridge ? (
          /* BRIDGE DECK CROSS-SECTION (三號橋 / 四號橋) */
          <g>
            {/* Box-slab concrete bridge deck */}
            <polygon
              points={`${mapX(-7.5)},${mapY(leftWalkDy)} ${mapX(0)},${clY} ${mapX(7.5)},${mapY(rightWalkDy)} ${mapX(7.5)},${mapY(-0.95)} ${mapX(-7.5)},${mapY(-0.95)}`}
              fill="#cbd5e1"
              stroke="#334155"
              strokeWidth="1.2"
            />
            {/* AC wearing course 5cm */}
            <polyline
              points={`${mapX(-5.8)},${mapY(leftEdgeDy)} ${mapX(0)},${clY} ${mapX(6.4)},${mapY(rightEdgeDy)}`}
              fill="none"
              stroke="#1e293b"
              strokeWidth="4"
            />
            {/* Bridge Parapets */}
            <rect
              x={mapX(-7.5)}
              y={mapY(leftWalkDy + 1.0)}
              width="14"
              height="34"
              fill="#e2e8f0"
              stroke="#334155"
              strokeWidth="1.2"
            />
            <rect
              x={mapX(7.5) - 14}
              y={mapY(rightWalkDy + 1.0)}
              width="14"
              height="34"
              fill="#e2e8f0"
              stroke="#334155"
              strokeWidth="1.2"
            />
            {/* Suspended Utility Pipes beneath bridge deck */}
            <circle cx={mapX(-5.4)} cy={mapY(-1.35)} r="9" fill="#94a3b8" stroke="#334155" />
            <circle cx={mapX(-4.1)} cy={mapY(-1.35)} r="8" fill="#38bdf8" stroke="#0369a1" />
            <circle cx={mapX(4.2)} cy={mapY(-1.35)} r="10" fill="#38bdf8" stroke="#0369a1" />
            <circle cx={mapX(5.5)} cy={mapY(-1.35)} r="9" fill="#94a3b8" stroke="#334155" />
            {/* Central Duct Bank under deck */}
            <rect
              x={mapX(-1.4)}
              y={mapY(-1.45)}
              width="92"
              height="20"
              fill="#fee2e2"
              stroke="#b91c1c"
            />
            <text
              x="380"
              y={mapY(-2.35)}
              textAnchor="middle"
              className="fill-blue-800 text-[11px] font-semibold"
            >
              {station.isBridge3
                ? '三號橋橋梁斷面 (跨越桃園大圳 · 含自來水 D500/D250 與排水銜接管 D600)'
                : '四號橋橋梁斷面 (跨越仁北圳幹線 · 含翼牆與懸吊管線)'}
            </text>
          </g>
        ) : (
          /* STANDARD ROADWAY CORRIDOR CROSS-SECTION */
          <g>
            {/* CLSM Backfill Jacket around Common Utility Duct */}
            <rect
              x={mapX(-2.9)}
              y={mapY(-0.35)}
              width={(2.9 + 1.3) * 33}
              height={1.85 * 34}
              fill="#dbeafe"
              stroke="#3b82f6"
              strokeDasharray="3 2"
            />
            <text
              x={mapX(-0.8)}
              y={mapY(-0.62)}
              textAnchor="middle"
              className="fill-blue-800 text-[9px] font-semibold font-mono-tabular"
            >
              CLSM 回填
            </text>

            {/* Common Utility Duct Power Bank (4x4 conduits) */}
            <rect
              x={mapX(-2.3)}
              y={mapY(-0.85)}
              width="36"
              height="36"
              fill="#fef2f2"
              stroke="#dc2626"
              strokeWidth="1.2"
            />
            {[0, 1, 2].map((r) =>
              [0, 1, 2].map((c) => (
                <circle
                  key={`${r}-${c}`}
                  cx={mapX(-2.3) + 7 + c * 11}
                  cy={mapY(-0.85) + 7 + r * 11}
                  r="3.2"
                  fill="#ef4444"
                />
              ))
            )}

            {/* Telecom Duct Bank */}
            <rect
              x={mapX(-0.4)}
              y={mapY(-1.05)}
              width="36"
              height="28"
              fill="#fffbeb"
              stroke="#d97706"
              strokeWidth="1.2"
            />
            {[0, 1].map((r) =>
              [0, 1, 2].map((c) => (
                <circle
                  key={`t-${r}-${c}`}
                  cx={mapX(-0.4) + 7 + c * 11}
                  cy={mapY(-1.05) + 8 + r * 11}
                  r="3"
                  fill="#f59e0b"
                />
              ))
            )}

            {/* Water Main D500 */}
            <circle
              cx={mapX(2.5)}
              cy={mapY(-1.15)}
              r="9"
              fill="#e0f2fe"
              stroke="#0284c7"
              strokeWidth="1.6"
            />
            <text x={mapX(2.5)} y={mapY(-1.72)} textAnchor="middle" className="fill-sky-800 text-[9px]">
              自來水
            </text>

            {/* Cold-Recycled AC Subbase */}
            <polygon
              points={`${mapX(-5.8)},${mapY(leftEdgeDy - 0.15)} ${mapX(0)},${mapY(-0.15)} ${mapX(6.4)},${mapY(rightEdgeDy - 0.15)} ${mapX(6.4)},${mapY(rightEdgeDy - 0.42)} ${mapX(0)},${mapY(-0.42)} ${mapX(-5.8)},${mapY(leftEdgeDy - 0.42)}`}
              fill="#94a3b8"
              stroke="#475569"
              strokeWidth="0.8"
            />

            {/* AC Pavement Wearing Surface (10-15cm) */}
            <polygon
              points={`${mapX(-5.8)},${mapY(leftEdgeDy)} ${mapX(0)},${clY} ${mapX(6.4)},${mapY(rightEdgeDy)} ${mapX(6.4)},${mapY(rightEdgeDy - 0.15)} ${mapX(0)},${mapY(-0.15)} ${mapX(-5.8)},${mapY(leftEdgeDy - 0.15)}`}
              fill="#334155"
              stroke="#0f172a"
              strokeWidth="1"
            />

            {/* Left Sidewalk (1.7m) + Left Concrete Side Ditch (側溝 W70/W60) */}
            <rect
              x={mapX(-7.5)}
              y={mapY(leftWalkDy)}
              width={1.7 * 33}
              height={0.3 * 34}
              fill="#cbd5e1"
              stroke="#475569"
            />
            <rect
              x={mapX(-6.6)}
              y={mapY(leftEdgeDy - 0.05)}
              width={1.0 * 33}
              height={1.05 * 34}
              fill="#e2e8f0"
              stroke="#334155"
              strokeWidth="1.2"
            />
            <rect
              x={mapX(-6.4)}
              y={mapY(leftEdgeDy - 0.2)}
              width={0.6 * 33}
              height={0.75 * 34}
              fill="#f8fafc"
              stroke="#64748b"
            />

            {/* Right Shoulder + Right Concrete Side Ditch (側溝 W70/W60) */}
            <rect
              x={mapX(6.4)}
              y={mapY(rightWalkDy)}
              width={1.1 * 33}
              height={0.28 * 34}
              fill="#cbd5e1"
              stroke="#475569"
            />
            <rect
              x={mapX(6.4)}
              y={mapY(rightEdgeDy - 0.05)}
              width={1.0 * 33}
              height={1.05 * 34}
              fill="#e2e8f0"
              stroke="#334155"
              strokeWidth="1.2"
            />
            <rect
              x={mapX(6.6)}
              y={mapY(rightEdgeDy - 0.2)}
              width={0.6 * 33}
              height={0.75 * 34}
              fill="#f8fafc"
              stroke="#64748b"
            />

            {/* Guardrail posts if present */}
            {station.hasGuardrailLeft && (
              <line
                x1={mapX(-7.35)}
                y1={mapY(leftWalkDy)}
                x2={mapX(-7.35)}
                y2={mapY(leftWalkDy + 0.9)}
                stroke="#475569"
                strokeWidth="2.2"
              />
            )}
            {station.hasGuardrailRight && (
              <line
                x1={mapX(7.35)}
                y1={mapY(rightWalkDy)}
                x2={mapX(7.35)}
                y2={mapY(rightWalkDy + 0.9)}
                stroke="#475569"
                strokeWidth="2.2"
              />
            )}

            {/* Labels */}
            <text x={mapX(-6.1)} y={mapY(-1.45)} textAnchor="middle" className="fill-slate-600 text-[9px]">
              側溝 W70/W60
            </text>
            <text x={mapX(6.9)} y={mapY(-1.45)} textAnchor="middle" className="fill-slate-600 text-[9px]">
              側溝 TYPE.1
            </text>
            <text x={mapX(-1.3)} y={mapY(-2.45)} textAnchor="middle" className="fill-slate-700 text-[9px] font-medium">
              共同管溝 (電力 + 電信)
            </text>
          </g>
        )}

        {/* Active 2-Stage Half-Width Construction Traffic Maintenance Overlay */}
        {activePhase && (
          <g>
            {(() => {
              const z = activePhase.subZone;
              const xW0 = mapX(z.workUStart);
              const xW1 = mapX(z.workUEnd);
              const xL0 = mapX(Math.max(-7.5, z.laneUStart));
              const xL1 = mapX(Math.min(7.5, z.laneUEnd));
              const fenceU = z.fenceSide === 'right' ? z.workUEnd : z.workUStart;
              const xFence = mapX(fenceU);
              const xBar = mapX(z.fenceSide === 'right' ? fenceU + 0.42 : fenceU - 0.42);
              const topY = 26;
              return (
                <>
                  <rect
                    x={Math.min(xW0, xW1)}
                    y={topY}
                    width={Math.abs(xW1 - xW0)}
                    height={clY - topY}
                    fill="url(#xs-stage-hatch)"
                    stroke="#ea580c"
                    strokeWidth="1.2"
                  />
                  <rect
                    x={(xW0 + xW1) / 2 - 44}
                    y={topY + 11}
                    width="88"
                    height="15"
                    rx="2"
                    fill="#fff7ed"
                    stroke="#fb923c"
                    strokeWidth="0.8"
                  />
                  <text
                    x={(xW0 + xW1) / 2}
                    y={topY + 22}
                    textAnchor="middle"
                    className="fill-orange-800 text-[9px] font-bold"
                  >
                    {constructionStage === 'stage1' ? '第1階段施工區' : '第2階段施工區'}
                  </text>
                  {z.fenceSide !== 'both' && (
                    <>
                      <line x1={xFence} y1={clY} x2={xFence} y2={topY + 4} stroke="#0f766e" strokeWidth="2.8" />
                      <polygon
                        points={`${xBar - 6},${clY} ${xBar - 2.5},${clY - 16} ${xBar + 2.5},${clY - 16} ${xBar + 6},${clY}`}
                        fill="#94a3b8"
                        stroke="#334155"
                        strokeWidth="0.8"
                      />
                      <line x1={xL0} y1={topY + 8} x2={xL1} y2={topY + 8} stroke="#0284c7" strokeWidth="1.2" />
                      <text
                        x={(xL0 + xL1) / 2}
                        y={topY + 21}
                        textAnchor="middle"
                        className="fill-sky-700 text-[9px] font-semibold"
                      >
                        ↓ 交維雙向車道 (≥5.4m) ↑
                      </text>
                    </>
                  )}
                  {z.steelPlate && (
                    <rect
                      x={mapX(z.steelPlate.uStart)}
                      y={clY - 4}
                      width={Math.abs(mapX(z.steelPlate.uEnd) - mapX(z.steelPlate.uStart))}
                      height="4"
                      fill="#eab308"
                    />
                  )}
                </>
              );
            })()}
          </g>
        )}

        {/* Slope & Edge Elevation Annotations */}
        <text
          x={mapX(-2.9)}
          y={mapY(leftEdgeDy / 2) - 8}
          textAnchor="middle"
          className="fill-slate-800 text-[10px] font-semibold font-mono-tabular"
        >
          左坡 {station.leftSlopePct >= 0 ? '+' : ''}
          {station.leftSlopePct.toFixed(2)}%
        </text>
        <text
          x={mapX(3.2)}
          y={mapY(rightEdgeDy / 2) - 8}
          textAnchor="middle"
          className="fill-slate-800 text-[10px] font-semibold font-mono-tabular"
        >
          右坡 {station.rightSlopePct >= 0 ? '+' : ''}
          {station.rightSlopePct.toFixed(2)}%
        </text>
        <text
          x={mapX(-5.8)}
          y={mapY(leftEdgeDy) - 12}
          textAnchor="middle"
          className="fill-slate-600 text-[9.5px] font-mono-tabular"
        >
          {leftEdgeElev.toFixed(2)}
        </text>
        <text
          x={mapX(6.4)}
          y={mapY(rightEdgeDy) - 12}
          textAnchor="middle"
          className="fill-slate-600 text-[9.5px] font-mono-tabular"
        >
          {rightEdgeElev.toFixed(2)}
        </text>

        {/* Earthwork Summary Box (top right) */}
        <text x="640" y="146" className="fill-slate-700 text-[10px] font-mono-tabular">
          挖方 CA: {station.cutArea.toFixed(2)} m²
        </text>
        <text x="640" y="160" className="fill-slate-700 text-[10px] font-mono-tabular">
          回填 BA: {station.fillArea.toFixed(2)} m²
        </text>
        <text x="640" y="174" className="fill-slate-700 text-[10px] font-mono-tabular">
          填 CLSM: {station.clsmArea.toFixed(2)} m²
        </text>
        <text x="640" y="188" className="fill-slate-700 text-[10px] font-mono-tabular">
          再生 AC: {station.recycledAcArea.toFixed(2)} m²
        </text>
      </svg>
    </div>
  );
}

interface ProfilePlanProps {
  stations: RoadStation[];
  activeStationIndex: number;
  buildings?: Array<{
    id: string;
    name: string;
    kind: string;
    footprintLocal: Array<{ x: number; z: number }>;
  }>;
  streetLights?: Array<{
    id: string;
    label: string;
    chainageLabel: string;
    localX: number;
    localZ: number;
  }>;
  lightingCabinets?: Array<{
    id: string;
    cabinetId: string;
    label: string;
    localX: number;
    localZ: number;
  }>;
  trafficSigns?: Array<{
    id: string;
    code: string;
    label: string;
    kind: string;
    localX: number;
    localZ: number;
  }>;
  onSelectStation: (index: number, flyTo?: boolean) => void;
}

/**
 * Interactive 2D Longitudinal Profile (縱斷面圖) from 1k+625 to 2k+925.50.
 * Click anywhere to jump both the 3D viewport marker and cross-section to that station.
 */
export function LongitudinalProfileSvg({
  stations,
  activeStationIndex,
  onSelectStation,
}: ProfilePlanProps) {
  const vw = 880;
  const vh = 176;
  const padL = 44;
  const padR = 20;
  const padT = 18;
  const padB = 28;
  const plotW = vw - padL - padR;
  const plotH = vh - padT - padB;

  const minCh = stations[0].chainage;
  const maxCh = stations[stations.length - 1].chainage;
  const minEl = 94.0;
  const maxEl = 107.0;

  const sx = (ch: number) => padL + ((ch - minCh) / (maxCh - minCh)) * plotW;
  const sy = (el: number) => padT + plotH - ((el - minEl) / (maxEl - minEl)) * plotH;

  const designPath = stations
    .map((s, i) => `${i === 0 ? 'M' : 'L'} ${sx(s.chainage).toFixed(1)} ${sy(s.designElev).toFixed(1)}`)
    .join(' ');
  const groundPath = stations
    .map((s, i) => `${i === 0 ? 'M' : 'L'} ${sx(s.chainage).toFixed(1)} ${sy(s.groundElev).toFixed(1)}`)
    .join(' ');

  const active = stations[activeStationIndex] ?? stations[0];
  const ax = sx(active.chainage);
  const ay = sy(active.designElev);

  const handleSvgClick = (e: React.MouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const clickX = ((e.clientX - rect.left) / rect.width) * vw;
    const targetCh = minCh + ((clickX - padL) / plotW) * (maxCh - minCh);
    let best = 0;
    let bestD = Infinity;
    for (let i = 0; i < stations.length; i++) {
      const d = Math.abs(stations[i].chainage - targetCh);
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    onSelectStation(best, true);
  };

  return (
    <div className="w-full overflow-hidden rounded-lg border border-slate-200 bg-white">
      <svg
        viewBox={`0 0 ${vw} ${vh}`}
        onClick={handleSvgClick}
        className="h-[176px] w-full cursor-crosshair select-none"
      >
        {/* Horizontal elevation grid lines */}
        {[95, 98, 101, 104, 107].map((el) => (
          <g key={el}>
            <line
              x1={padL}
              y1={sy(el)}
              x2={vw - padR}
              y2={sy(el)}
              stroke="#e2e8f0"
              strokeWidth="1"
            />
            <text
              x={padL - 6}
              y={sy(el) + 3.5}
              textAnchor="end"
              className="fill-slate-500 text-[9.5px] font-mono-tabular"
            >
              {el}m
            </text>
          </g>
        ))}

        {/* Vertical chainage tick marks every 200m */}
        {[1625, 1800, 2000, 2200, 2400, 2600, 2800, 2925.5].map((ch) => (
          <g key={ch}>
            <line
              x1={sx(ch)}
              y1={padT}
              x2={sx(ch)}
              y2={vh - padB}
              stroke="#f1f5f9"
              strokeWidth="1"
            />
            <text
              x={sx(ch)}
              y={vh - 10}
              textAnchor="middle"
              className="fill-slate-500 text-[9.5px] font-mono-tabular"
            >
              {Math.floor(ch / 1000)}k+{String(Math.round(ch % 1000)).padStart(3, '0')}
            </text>
          </g>
        ))}

        {/* Bridge highlight zones */}
        <rect
          x={sx(2236)}
          y={padT}
          width={Math.max(8, sx(2250) - sx(2236))}
          height={plotH}
          fill="#dbeafe"
          opacity="0.7"
        />
        <text x={sx(2243)} y={padT + 11} textAnchor="middle" className="fill-blue-800 text-[9.5px] font-semibold">
          三號橋
        </text>

        <rect
          x={sx(2726)}
          y={padT}
          width={Math.max(8, sx(2740) - sx(2726))}
          height={plotH}
          fill="#dbeafe"
          opacity="0.7"
        />
        <text x={sx(2733)} y={padT + 11} textAnchor="middle" className="fill-blue-800 text-[9.5px] font-semibold">
          四號橋
        </text>

        {/* Ground & Design Profile Curves */}
        <path
          d={groundPath}
          fill="none"
          stroke="#d97706"
          strokeWidth="1.4"
          strokeDasharray="4 3"
        />
        <path d={designPath} fill="none" stroke="#1d4ed8" strokeWidth="2.2" />

        {/* Active station vertical cursor */}
        <line x1={ax} y1={padT} x2={ax} y2={vh - padB} stroke="#0f172a" strokeWidth="1" strokeDasharray="3 2" />
        <circle cx={ax} cy={ay} r="4.5" fill="#1d4ed8" stroke="#ffffff" strokeWidth="1.5" />

        {/* Legend */}
        <g transform="translate(56, 22)">
          <line x1="0" y1="5" x2="18" y2="5" stroke="#1d4ed8" strokeWidth="2.2" />
          <text x="23" y="8" className="fill-slate-700 text-[10px]">設計地面線</text>
          <line x1="88" y1="5" x2="106" y2="5" stroke="#d97706" strokeWidth="1.4" strokeDasharray="4 3" />
          <text x="111" y="8" className="fill-slate-700 text-[10px]">原有地面線</text>
        </g>
      </svg>
    </div>
  );
}

/**
 * Interactive 2D Alignment Plan View (道路平面配置圖) projected directly from TWD97 coordinates
 * and rotated cleanly along the principal corridor bearing so the full 1.3km alignment fits horizontally.
 */
export function AlignmentPlanSvg({
  stations,
  activeStationIndex,
  buildings = [],
  streetLights = [],
  lightingCabinets = [],
  trafficSigns = [],
  onSelectStation,
}: ProfilePlanProps) {
  const vw = 880;
  const vh = 176;

  // Compute principal axis from Start (1k+625) to End (2k+925.50)
  const first = stations[0];
  const last = stations[stations.length - 1];
  const dx = last.centerE - first.centerE;
  const dy = last.centerN - first.centerN;
  const totalDist = Math.hypot(dx, dy) || 1300;
  const ux = dx / totalDist;
  const uy = dy / totalDist;
  // Perpendicular unit vector
  const vx = -uy;
  const vy = ux;

  // Project every station into along-track (s) and cross-track (t) meters
  const projected = stations.map((st) => {
    const rx = st.centerE - first.centerE;
    const ry = st.centerN - first.centerN;
    return {
      s: rx * ux + ry * uy,
      t: rx * vx + ry * vy,
    };
  });

  const maxAbsT = Math.max(60, ...projected.map((p) => Math.abs(p.t)));
  const padX = 34;
  const mapX = (s: number) => padX + (s / totalDist) * (vw - padX * 2);
  const mapY = (t: number) => vh / 2 - (t / maxAbsT) * 62;

  const centerPath = projected
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${mapX(p.s).toFixed(1)} ${mapY(p.t).toFixed(1)}`)
    .join(' ');

  const crossRoadPaths = CROSS_ROAD_BRANCHES.map((br) => {
    const d = br.points
      .map((pt, idx) => {
        const rx = pt.x - first.localX;
        const ry = -(pt.z - first.localZ);
        const s = rx * ux + ry * uy;
        const t = rx * vx + ry * vy;
        return `${idx === 0 ? 'M' : 'L'} ${mapX(s).toFixed(1)} ${mapY(t).toFixed(1)}`;
      })
      .join(' ');
    const strokeWidth =
      br.hierarchy === 'arterial' || br.hierarchy === 'continuation'
        ? 9
        : br.hierarchy === 'connector'
          ? 5.5
          : br.hierarchy === 'alley'
            ? 4.2
            : 3.2;
    return { id: br.id, name: br.name, hierarchy: br.hierarchy, d, strokeWidth };
  });

  const buildingPolygons = buildings
    .filter((b) => b.footprintLocal.length >= 3)
    .map((b) => {
      const pts = b.footprintLocal
        .map((pt) => {
          const rx = pt.x - first.localX;
          const ry = -(pt.z - first.localZ);
          const s = rx * ux + ry * uy;
          const t = rx * vx + ry * vy;
          return `${mapX(s).toFixed(1)},${mapY(t).toFixed(1)}`;
        })
        .join(' ');
      return { id: b.id, name: b.name, kind: b.kind, points: pts };
    });

  const lightDots = streetLights.map((l) => {
    const rx = l.localX - first.localX;
    const ry = -(l.localZ - first.localZ);
    const s = rx * ux + ry * uy;
    const t = rx * vx + ry * vy;
    return {
      id: l.id,
      title: `路燈 ${l.label} (${l.chainageLabel})`,
      x: mapX(s),
      y: mapY(t),
    };
  });

  const cabinetDots = lightingCabinets.map((c) => {
    const rx = c.localX - first.localX;
    const ry = -(c.localZ - first.localZ);
    const s = rx * ux + ry * uy;
    const t = rx * vx + ry * vy;
    return {
      id: c.id,
      cabinetId: c.cabinetId,
      title: c.label,
      x: mapX(s),
      y: mapY(t),
    };
  });

  const signDots = trafficSigns.map((sg) => {
    const rx = sg.localX - first.localX;
    const ry = -(sg.localZ - first.localZ);
    const s = rx * ux + ry * uy;
    const t = rx * vx + ry * vy;
    return {
      id: sg.id,
      kind: sg.kind,
      title: `${sg.code} ${sg.label}`,
      x: mapX(s),
      y: mapY(t),
    };
  });

  const activeProj = projected[activeStationIndex] ?? projected[0];
  const activeStation = stations[activeStationIndex] ?? stations[0];

  const handleClick = (e: React.MouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const cx = ((e.clientX - rect.left) / rect.width) * vw;
    let best = 0;
    let bestD = Infinity;
    for (let i = 0; i < projected.length; i++) {
      const d = Math.abs(mapX(projected[i].s) - cx);
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    onSelectStation(best, true);
  };

  return (
    <div className="w-full overflow-hidden rounded-lg border border-slate-200 bg-slate-50/70">
      <svg
        viewBox={`0 0 ${vw} ${vh}`}
        onClick={handleClick}
        className="h-[176px] w-full cursor-crosshair select-none"
      >
        {/* Subtle drafting grid */}
        {[1, 2, 3, 4, 5, 6, 7].map((i) => (
          <line
            key={i}
            x1={(vw / 8) * i}
            y1="0"
            x2={(vw / 8) * i}
            y2={vh}
            stroke="#e2e8f0"
            strokeWidth="1"
          />
        ))}
        <line x1="0" y1={vh / 2} x2={vw} y2={vh / 2} stroke="#e2e8f0" strokeWidth="1" strokeDasharray="4 4" />

        {/* Existing Roadside Buildings & Irrigation Ponds Footprints */}
        <g>
          {buildingPolygons.map((b) => {
            const fill =
              b.kind === 'pond'
                ? '#bae6fd'
                : b.kind === 'factory'
                  ? '#cbd5e1'
                  : b.kind === 'temple'
                    ? '#fed7aa'
                    : '#e2e8f0';
            const stroke =
              b.kind === 'pond'
                ? '#0284c7'
                : b.kind === 'factory'
                  ? '#475569'
                  : b.kind === 'temple'
                    ? '#b45309'
                    : '#64748b';
            return (
              <polygon
                key={b.id}
                points={b.points}
                fill={fill}
                stroke={stroke}
                strokeWidth="0.7"
              >
                <title>{b.name}</title>
              </polygon>
            );
          })}
        </g>

        {/* Extended Google Maps / OSM Cross-Road Intersections & 台31線 Terminal Arterial */}
        <g>
          {crossRoadPaths.map((cr) => (
            <g key={cr.id}>
              <path
                d={cr.d}
                fill="none"
                stroke="#cbd5e1"
                strokeWidth={cr.strokeWidth + 2}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <path
                d={cr.d}
                fill="none"
                stroke="#475569"
                strokeWidth={cr.strokeWidth}
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <title>{cr.name}</title>
              </path>
            </g>
          ))}
        </g>

        {/* Road Right-of-Way Corridor Band (exaggerated visual thickness for clarity) */}
        <path
          d={centerPath}
          fill="none"
          stroke="#cbd5e1"
          strokeWidth="18"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d={centerPath}
          fill="none"
          stroke="#334155"
          strokeWidth="14"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d={centerPath}
          fill="none"
          stroke="#eab308"
          strokeWidth="1.5"
          strokeDasharray="6 4"
        />

        {/* 62 SF8.0M Single-Arm Streetlights & 5 Switchboard Cabinets (L5~L9) */}
        <g>
          {lightDots.map((l) => (
            <circle
              key={l.id}
              cx={l.x}
              cy={l.y}
              r="1.9"
              fill="#f59e0b"
              stroke="#78350f"
              strokeWidth="0.6"
            >
              <title>{l.title}</title>
            </circle>
          ))}
          {cabinetDots.map((c) => (
            <g key={c.id}>
              <rect
                x={c.x - 2.6}
                y={c.y - 2.6}
                width="5.2"
                height="5.2"
                fill="#1d4ed8"
                stroke="#ffffff"
                strokeWidth="0.8"
              >
                <title>{c.title}</title>
              </rect>
            </g>
          ))}
          {signDots.map((sg) => (
            <polygon
              key={sg.id}
              points={`${sg.x},${sg.y - 2.8} ${sg.x + 2.4},${sg.y + 1.8} ${sg.x - 2.4},${sg.y + 1.8}`}
              fill={sg.kind === 'mirror_D80' ? '#ea580c' : '#16a34a'}
              stroke="#ffffff"
              strokeWidth="0.5"
            >
              <title>{sg.title}</title>
            </polygon>
          ))}
        </g>

        {/* Key Curve & Bridge Markers */}
        {stations.map((st, idx) => {
          if (!['START', 'BRIDGE3', 'BRIDGE4', 'EP'].includes(st.tag) && st.label !== '2k+130.97') {
            return null;
          }
          const p = projected[idx];
          const px = mapX(p.s);
          const py = mapY(p.t);
          const text =
            st.tag === 'START'
              ? '起點 1k+625'
              : st.tag === 'EP'
                ? '終點 2k+925.5'
                : st.tag === 'BRIDGE3' && st.label === '2k+240.00'
                  ? '三號橋 (桃園大圳)'
                  : st.tag === 'BRIDGE4' && st.label === '2k+728.94'
                    ? '四號橋 (仁北圳)'
                    : st.label === '2k+130.97'
                      ? 'R=360 超高彎道'
                      : '';
          if (!text) return null;
          return (
            <g key={st.label}>
              <circle cx={px} cy={py} r="3.5" fill="#1e293b" stroke="#ffffff" strokeWidth="1.2" />
              <text
                x={px}
                y={py - 18}
                textAnchor="middle"
                className="fill-slate-700 text-[9.5px] font-semibold"
              >
                {text}
              </text>
            </g>
          );
        })}

        {/* Active Station Pin */}
        <circle
          cx={mapX(activeProj.s)}
          cy={mapY(activeProj.t)}
          r="6"
          fill="#1d4ed8"
          stroke="#ffffff"
          strokeWidth="2"
        />
        <text
          x={mapX(activeProj.s)}
          y={mapY(activeProj.t) + 26}
          textAnchor="middle"
          className="fill-blue-800 text-[10px] font-semibold font-mono-tabular"
        >
          {activeStation.label} ({activeStation.roadSegment})
        </text>

        {/* TWD97 North Direction Hint */}
        <text x="16" y="20" className="fill-slate-500 text-[10px] font-mono-tabular">
          TWD97 TM2 路線平面配置圖 (點選路線直接切換 3D 樁號與橫斷面)
        </text>
      </svg>
    </div>
  );
}
