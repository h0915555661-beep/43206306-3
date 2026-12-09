import {
  ROAD_ORIGIN_TWD97,
  ROAD_STATIONS,
  getSurfaceElevationAtOffset,
  type RoadStation,
} from './roadProjectData';
import { twd97ToWgs84 } from '../utils/twd97';

export type CrossRoadHierarchy = 'arterial' | 'continuation' | 'connector' | 'alley' | 'farm';

export interface CrossRoadPoint {
  x: number;
  z: number;
  elev: number;
  lon: number;
  lat: number;
}

export interface CrossRoadBranch {
  id: string;
  name: string;
  hierarchy: CrossRoadHierarchy;
  /** Chainage along main road where this branch connects (or 1625 / 2925.5 for terminal continuations) */
  anchorChainage: number;
  /** Side of main road ('left' = East, 'right' = West, 'terminal' = North/South end arterial/continuation) */
  side: 'left' | 'right' | 'terminal';
  /** Carriageway AC pavement width (m) */
  width: number;
  /** Curb-return mouth flare extra half-width at junction entrance (m) */
  flareExtra: number;
  /** Length of the flared entrance apron along the branch (m) */
  flareLength: number;
  /** Whether to paint a center yellow line or dashed white lane lines */
  laneMarking: 'double_yellow' | 'dashed_white' | 'edge_only';
  /** Whether to carve an opening in the main corridor's sidewalk & guardrail */
  carveMainSidewalk: boolean;
  /** Main road sidewalk gap half-span along chainage (m) */
  sidewalkGapHalfSpan: number;
  /** Exact Google Maps / OpenStreetMap aligned centerline points (local XZ meters + elevation + WGS84) */
  points: CrossRoadPoint[];
  /** Approximate branch length in meters */
  lengthMeters: number;
  /** Real-world OSM Way ID reference */
  osmWayId: number;
  /** Number of 3.0m zebra crosswalk bars placed on the main road sidewalk line per Plans (1)–(10) (0 = none) */
  crosswalkBars: number;
  /** Side-road 40cm stop bar width (m) right outside main road ROW per Plans (1)–(10) (0 = none) */
  stopBarWidth: number;
  /** Whether to paint the white 「停」 legend behind the stop bar per Plans (1)–(10) */
  hasStopLegend: boolean;
}

interface CrossRoadSeed {
  id: string;
  name: string;
  hierarchy: CrossRoadHierarchy;
  anchorChainage: number;
  side: 'left' | 'right' | 'terminal';
  width: number;
  flareExtra: number;
  flareLength: number;
  laneMarking: 'double_yellow' | 'dashed_white' | 'edge_only';
  carveMainSidewalk: boolean;
  sidewalkGapHalfSpan: number;
  osmWayId: number;
  /** Polyline coordinates [localX, localZ] in meters relative to ROAD_ORIGIN_TWD97 (+X East, -Z North) */
  coords: Array<[number, number]>;
  /** Optional constant elevation override (otherwise sampled from anchorChainage edge elevation) */
  baseElevOverride?: number;
  /** Gentle drainage slope along branch outward (m per meter, e.g. -0.004) */
  outwardGrade?: number;
  /** Exact CAD Plans (1)–(10) zebra bar count (⑮ 3m*N) placed on main road sidewalk line */
  crosswalkBars?: number;
  /** Exact CAD Plans (1)–(10) side-road stop bar width (④ Xm) */
  stopBarWidth?: number;
  /** Exact CAD Plans (1)–(10) side-road 「停」 legend (⑪) */
  hasStopLegend?: boolean;
}

function sampleMainRoadElev(chainage: number, side: 'left' | 'right' | 'terminal'): number {
  const list = ROAD_STATIONS;
  let i = 0;
  for (; i < list.length - 2; i++) {
    if (chainage <= list[i + 1].chainage) break;
  }
  const a: RoadStation = list[i];
  const b: RoadStation = list[i + 1];
  const t = Math.max(
    0,
    Math.min(1, (chainage - a.chainage) / Math.max(0.01, b.chainage - a.chainage))
  );
  const offset = side === 'left' ? -5.8 : side === 'right' ? 6.4 : 0;
  const ea = getSurfaceElevationAtOffset(a, offset);
  const eb = getSurfaceElevationAtOffset(b, offset);
  return ea + (eb - ea) * t;
}

function localToWgs84(x: number, z: number): { lon: number; lat: number } {
  const e = ROAD_ORIGIN_TWD97.e + x;
  const n = ROAD_ORIGIN_TWD97.n - z;
  return twd97ToWgs84(e, n);
}

/**
 * Resample a polyline with short sub-segments near the entrance so curb-return flares
 * curve smoothly into the main roadway AC pavement.
 */
function densifyForFlare(
  raw: Array<[number, number]>,
  flareLength: number
): Array<[number, number]> {
  if (raw.length < 2) return raw;
  const result: Array<[number, number]> = [raw[0]];
  let accum = 0;

  for (let i = 0; i < raw.length - 1; i++) {
    const [x0, z0] = raw[i];
    const [x1, z1] = raw[i + 1];
    const segLen = Math.hypot(x1 - x0, z1 - z0);
    if (segLen < 0.05) continue;

    // Fine subdivision inside flareLength + modest subdivision beyond so terrain/UVs stay smooth
    const targetStep = accum < flareLength + 4 ? 2.5 : 16;
    const steps = Math.max(1, Math.ceil(segLen / targetStep));
    for (let s = 1; s <= steps; s++) {
      const f = s / steps;
      const dist = accum + segLen * f;
      // Avoid excess points far past flare
      if (steps > 1 && dist > flareLength + 8 && s < steps && segLen / steps < 10) {
        continue;
      }
      result.push([x0 + (x1 - x0) * f, z0 + (z1 - z0) * f]);
    }
    accum += segLen;
  }
  return result;
}

/**
 * Real-world intersecting side streets, alleys, agricultural lanes, and terminal arterials
 * transcribed directly from OpenStreetMap / Google Maps vector alignment (EPSG:3826 TWD97 local meters)
 * and cross-verified against the 1/500 CAD Site Plans (Sheets 1–10).
 */
const CROSS_ROAD_SEEDS: CrossRoadSeed[] = [
  // === 北端銜接段 (1k+625 起點往北 · 第一標既有中華南路二段與 221巷 / 234巷) ===
  {
    id: 'cr-north-main',
    name: '中華南路二段 (北端第一標既有銜接段)',
    hierarchy: 'continuation',
    anchorChainage: 1625,
    side: 'terminal',
    width: 12.2,
    flareExtra: 0,
    flareLength: 0,
    laneMarking: 'double_yellow',
    carveMainSidewalk: false,
    sidewalkGapHalfSpan: 0,
    osmWayId: 200560011,
    coords: [
      [-153.851, -619.706],
      [-155.85, -632.3],
      [-157.93, -650.84],
      [-160.65, -658.48],
      [-173.8, -685.22],
    ],
    baseElevOverride: 95.5,
    outwardGrade: -0.008,
  },
  {
    id: 'cr-221',
    name: '中華南路二段221巷',
    hierarchy: 'alley',
    anchorChainage: 1625,
    side: 'terminal',
    width: 5.5,
    flareExtra: 2.2,
    flareLength: 10,
    laneMarking: 'edge_only',
    carveMainSidewalk: false,
    sidewalkGapHalfSpan: 0,
    osmWayId: 520994422,
    coords: [
      [-157.93, -650.84],
      [-130.85, -658.96],
      [-118.1, -664.2],
    ],
    baseElevOverride: 95.25,
    outwardGrade: -0.003,
  },
  {
    id: 'cr-234',
    name: '中華南路二段234巷',
    hierarchy: 'alley',
    anchorChainage: 1629.5,
    side: 'right',
    width: 5.4,
    flareExtra: 0,
    flareLength: 0,
    laneMarking: 'edge_only',
    carveMainSidewalk: true,
    sidewalkGapHalfSpan: 4.5,
    osmWayId: 824102400,
    coords: [
      [-153.1, -620.8],
      [-167.63, -615.27],
      [-174.52, -606.51],
      [-187.36, -593.46],
      [-208.23, -573.27],
      [-216.5, -566.4],
    ],
    outwardGrade: -0.004,
    crosswalkBars: 7,
    stopBarWidth: 3.5,
    hasStopLegend: false,
  },

  // === 中華南路二段西側連排住宅巷道 (1k+732 ~ 1k+937) ===
  {
    id: 'cr-278',
    name: '中華南路二段278巷',
    hierarchy: 'alley',
    anchorChainage: 1732.3,
    side: 'right',
    width: 4.6,
    flareExtra: 0,
    flareLength: 0,
    laneMarking: 'edge_only',
    carveMainSidewalk: true,
    sidewalkGapHalfSpan: 4.4,
    osmWayId: 759992242,
    coords: [
      [-137.53, -513.61],
      [-195.62, -506.76],
      [-200.46, -507.79],
      [-202.27, -519.21],
    ],
    outwardGrade: -0.003,
    crosswalkBars: 6,
    stopBarWidth: 2.2,
    hasStopLegend: true,
  },
  {
    id: 'cr-290',
    name: '中華南路二段290巷',
    hierarchy: 'alley',
    anchorChainage: 1763.3,
    side: 'right',
    width: 4.4,
    flareExtra: 0,
    flareLength: 0,
    laneMarking: 'edge_only',
    carveMainSidewalk: true,
    sidewalkGapHalfSpan: 4.2,
    osmWayId: 824102399,
    coords: [
      [-133.33, -482.91],
      [-173.8, -475.9],
      [-171.48, -452.08],
    ],
    outwardGrade: -0.003,
    crosswalkBars: 6,
    stopBarWidth: 2.0,
    hasStopLegend: true,
  },
  {
    id: 'cr-304',
    name: '中華南路二段304巷',
    hierarchy: 'alley',
    anchorChainage: 1799.2,
    side: 'right',
    width: 4.4,
    flareExtra: 0,
    flareLength: 0,
    laneMarking: 'edge_only',
    carveMainSidewalk: true,
    sidewalkGapHalfSpan: 4.2,
    osmWayId: 759992243,
    coords: [
      [-128.57, -447.35],
      [-167.3, -441.43],
      [-174.5, -443.6],
    ],
    outwardGrade: -0.003,
    crosswalkBars: 6,
    stopBarWidth: 2.0,
    hasStopLegend: true,
  },
  {
    id: 'cr-316',
    name: '中華南路二段316巷',
    hierarchy: 'alley',
    anchorChainage: 1832.4,
    side: 'right',
    width: 4.4,
    flareExtra: 0,
    flareLength: 0,
    laneMarking: 'edge_only',
    carveMainSidewalk: true,
    sidewalkGapHalfSpan: 4.2,
    osmWayId: 520994411,
    coords: [
      [-123.75, -414.5],
      [-197.92, -403.39],
    ],
    outwardGrade: -0.003,
    crosswalkBars: 6,
    stopBarWidth: 2.0,
    hasStopLegend: true,
  },
  {
    id: 'cr-328',
    name: '中華南路二段328巷',
    hierarchy: 'alley',
    anchorChainage: 1867.1,
    side: 'right',
    width: 5.8,
    flareExtra: 0,
    flareLength: 0,
    laneMarking: 'edge_only',
    carveMainSidewalk: true,
    sidewalkGapHalfSpan: 5.2,
    osmWayId: 520994420,
    coords: [
      [-119.59, -380.04],
      [-193.91, -369.95],
    ],
    outwardGrade: -0.003,
    crosswalkBars: 8,
    stopBarWidth: 4.2,
    hasStopLegend: true,
  },
  {
    id: 'cr-340',
    name: '中華南路二段340巷',
    hierarchy: 'alley',
    anchorChainage: 1904.5,
    side: 'right',
    width: 5.2,
    flareExtra: 0,
    flareLength: 0,
    laneMarking: 'edge_only',
    carveMainSidewalk: true,
    sidewalkGapHalfSpan: 4.8,
    osmWayId: 520994419,
    coords: [
      [-115.73, -342.84],
      [-183.35, -333.9],
      [-192.0, -332.7],
    ],
    outwardGrade: -0.003,
    crosswalkBars: 7,
    stopBarWidth: 3.1,
    hasStopLegend: true,
  },

  // === 1k+937 十字路口 (西側 352巷 + 東側 355巷) ===
  {
    id: 'cr-352',
    name: '中華南路二段352巷',
    hierarchy: 'alley',
    anchorChainage: 1936.8,
    side: 'right',
    width: 5.0,
    flareExtra: 0,
    flareLength: 0,
    laneMarking: 'edge_only',
    carveMainSidewalk: true,
    sidewalkGapHalfSpan: 4.6,
    osmWayId: 520994417,
    coords: [
      [-110.8, -310.87],
      [-148.24, -305.27],
      [-179.27, -302.12],
      [-188.5, -300.7],
    ],
    outwardGrade: -0.003,
    crosswalkBars: 7,
    stopBarWidth: 2.6,
    hasStopLegend: true,
  },
  {
    id: 'cr-355',
    name: '中華南路二段355巷',
    hierarchy: 'connector',
    anchorChainage: 1936.8,
    side: 'left',
    width: 5.4,
    flareExtra: 0,
    flareLength: 0,
    laneMarking: 'edge_only',
    carveMainSidewalk: true,
    sidewalkGapHalfSpan: 5.0,
    osmWayId: 760009440,
    coords: [
      [-110.8, -310.87],
      [-101.35, -312.83],
      [-43.87, -349.4],
      [-48.5, -355.5],
    ],
    outwardGrade: -0.003,
    crosswalkBars: 7,
    stopBarWidth: 2.8,
    hasStopLegend: true,
  },

  // === 2k+032 ~ 2k+121 (392巷、東側農路、430巷十字路口) ===
  {
    id: 'cr-392',
    name: '中華南路二段392巷',
    hierarchy: 'alley',
    anchorChainage: 2032.4,
    side: 'right',
    width: 5.0,
    flareExtra: 0,
    flareLength: 0,
    laneMarking: 'edge_only',
    carveMainSidewalk: true,
    sidewalkGapHalfSpan: 4.6,
    osmWayId: 520994421,
    coords: [
      [-97.72, -216.2],
      [-132.63, -209.73],
      [-138.04, -212.96],
      [-140.21, -218.35],
    ],
    outwardGrade: -0.003,
    crosswalkBars: 7,
    stopBarWidth: 2.6,
    hasStopLegend: true,
  },
  {
    id: 'cr-2054-e',
    name: '2k+054 東側連絡農路',
    hierarchy: 'farm',
    anchorChainage: 2053.6,
    side: 'left',
    width: 4.4,
    flareExtra: 0,
    flareLength: 0,
    laneMarking: 'edge_only',
    carveMainSidewalk: true,
    sidewalkGapHalfSpan: 4.2,
    osmWayId: 520994397,
    coords: [
      [-94.62, -195.23],
      [-88.85, -197.76],
      [-83.75, -202.58],
      [-70.94, -222.0],
      [-57.81, -234.78],
    ],
    outwardGrade: -0.004,
    crosswalkBars: 6,
    stopBarWidth: 0,
    hasStopLegend: false,
  },
  {
    id: 'cr-2094-e',
    name: '2k+094 東側社區連絡道',
    hierarchy: 'farm',
    anchorChainage: 2093.8,
    side: 'left',
    width: 4.4,
    flareExtra: 0,
    flareLength: 0,
    laneMarking: 'edge_only',
    carveMainSidewalk: true,
    sidewalkGapHalfSpan: 4.2,
    osmWayId: 1072567025,
    coords: [
      [-90.42, -155.25],
      [-30.34, -180.07],
    ],
    outwardGrade: -0.004,
    crosswalkBars: 0,
    stopBarWidth: 0,
    hasStopLegend: false,
  },
  {
    id: 'cr-430-w',
    name: '中華南路二段430巷',
    hierarchy: 'connector',
    anchorChainage: 2121.1,
    side: 'right',
    width: 5.2,
    flareExtra: 0,
    flareLength: 0,
    laneMarking: 'edge_only',
    carveMainSidewalk: true,
    sidewalkGapHalfSpan: 4.8,
    osmWayId: 520994404,
    coords: [
      [-85.76, -128.28],
      [-95.12, -128.84],
      [-106.46, -132.7],
      [-115.05, -134.89],
      [-136.04, -138.37],
      [-158.61, -144.86],
    ],
    outwardGrade: -0.003,
    crosswalkBars: 7,
    stopBarWidth: 2.6,
    hasStopLegend: false,
  },
  {
    id: 'cr-430-e',
    name: '中華南路二段425巷 (430巷對向)',
    hierarchy: 'alley',
    anchorChainage: 2121.1,
    side: 'left',
    width: 4.6,
    flareExtra: 0,
    flareLength: 0,
    laneMarking: 'edge_only',
    carveMainSidewalk: true,
    sidewalkGapHalfSpan: 4.4,
    osmWayId: 520994404,
    coords: [
      [-85.76, -128.28],
      [-60.85, -126.29],
      [-47.25, -122.24],
    ],
    outwardGrade: -0.003,
    crosswalkBars: 0,
    stopBarWidth: 0,
    hasStopLegend: false,
  },

  // === 三號橋北端路口 (西側 480巷 + 東側 圳禾路) ===
  {
    id: 'cr-480',
    name: '中華南路二段480巷',
    hierarchy: 'connector',
    anchorChainage: 2229.2,
    side: 'right',
    width: 6.0,
    flareExtra: 0,
    flareLength: 0,
    laneMarking: 'edge_only',
    carveMainSidewalk: true,
    sidewalkGapHalfSpan: 5.5,
    osmWayId: 760009439,
    coords: [
      [-51.37, -26.02],
      [-77.33, -10.31],
      [-86.09, -2.28],
      [-95.12, 8.13],
      [-105.12, 24.26],
    ],
    outwardGrade: -0.004,
    crosswalkBars: 8,
    stopBarWidth: 4.2,
    hasStopLegend: true,
  },
  {
    id: 'cr-zhenhe',
    name: '圳禾路 (桃園大圳北側岸邊道路)',
    hierarchy: 'connector',
    anchorChainage: 2234.8,
    side: 'left',
    width: 4.6,
    flareExtra: 0,
    flareLength: 0,
    laneMarking: 'edge_only',
    carveMainSidewalk: true,
    sidewalkGapHalfSpan: 3.6,
    osmWayId: 318480299,
    coords: [
      [-49.3, -21.2],
      [-37.9, -24.4],
      [-9.6, -35.4],
      [7.2, -43.0],
      [19.1, -49.2],
      [37.2, -60.5],
    ],
    outwardGrade: -0.003,
    crosswalkBars: 6,
    stopBarWidth: 2.2,
    hasStopLegend: true,
  },

  // === 楊新路四段 (三號橋南 ~ 四號橋南) ===
  {
    id: 'cr-580',
    name: '楊新路四段580巷',
    hierarchy: 'alley',
    anchorChainage: 2346.5,
    side: 'left',
    width: 4.4,
    flareExtra: 0,
    flareLength: 0,
    laneMarking: 'edge_only',
    carveMainSidewalk: true,
    sidewalkGapHalfSpan: 4.2,
    osmWayId: 1092048110,
    coords: [
      [-10.33, 83.91],
      [20.01, 70.21],
      [55.48, 100.61],
    ],
    outwardGrade: -0.003,
    crosswalkBars: 6,
    stopBarWidth: 2.0,
    hasStopLegend: true,
  },
  {
    id: 'cr-2474-e',
    name: '2k+471 東側埤塘農路',
    hierarchy: 'farm',
    anchorChainage: 2470.5,
    side: 'left',
    width: 3.8,
    flareExtra: 0,
    flareLength: 0,
    laneMarking: 'edge_only',
    carveMainSidewalk: true,
    sidewalkGapHalfSpan: 3.6,
    osmWayId: 1072567024,
    coords: [
      [33.6, 199.8],
      [55.5, 193.5],
      [69.0, 192.5],
      [84.0, 198.5],
      [96.5, 211.0],
    ],
    outwardGrade: -0.003,
    crosswalkBars: 0,
    stopBarWidth: 0,
    hasStopLegend: false,
  },
  {
    id: 'cr-478-e',
    name: '楊新路四段478巷',
    hierarchy: 'connector',
    anchorChainage: 2565.0,
    side: 'left',
    width: 6.0,
    flareExtra: 0,
    flareLength: 0,
    laneMarking: 'edge_only',
    carveMainSidewalk: true,
    sidewalkGapHalfSpan: 5.4,
    osmWayId: 760009437,
    coords: [
      [67.05, 288.19],
      [128.82, 257.12],
      [143.08, 250.2],
    ],
    outwardGrade: -0.003,
    crosswalkBars: 8,
    stopBarWidth: 3.6,
    hasStopLegend: true,
  },
  {
    id: 'cr-478-w',
    name: '2k+571 西側對向社區路',
    hierarchy: 'connector',
    anchorChainage: 2571.3,
    side: 'right',
    width: 4.6,
    flareExtra: 0,
    flareLength: 0,
    laneMarking: 'edge_only',
    carveMainSidewalk: true,
    sidewalkGapHalfSpan: 4.5,
    osmWayId: 760009436,
    coords: [
      [69.27, 294.12],
      [42.57, 311.74],
      [32.13, 312.44],
      [14.33, 296.36],
      [6.76, 292.35],
    ],
    outwardGrade: -0.003,
    crosswalkBars: 6,
    stopBarWidth: 2.2,
    hasStopLegend: true,
  },
  {
    id: 'cr-435',
    name: '楊新路四段435巷',
    hierarchy: 'connector',
    anchorChainage: 2763.5,
    side: 'right',
    width: 5.6,
    flareExtra: 0,
    flareLength: 0,
    laneMarking: 'edge_only',
    carveMainSidewalk: true,
    sidewalkGapHalfSpan: 5.0,
    osmWayId: 760009435,
    coords: [
      [138.21, 473.52],
      [56.45, 509.61],
      [46.5, 508.0],
    ],
    outwardGrade: -0.004,
    crosswalkBars: 7,
    stopBarWidth: 3.0,
    hasStopLegend: true,
  },

  // === 南端工程終點大型路口 (2k+925.50 · 台31線 高鐵南路七段 雙向分隔主幹道 + 楊新路四段南延) ===
  // 2k+925.50 (195.07, 625.20) aligns flush with the north edge of 台31線 north carriageway (center 197.48, 630.48)
  {
    id: 'cr-thsr-n-east',
    name: '台31線 高鐵南路七段 (北側車道 · 往東/青埔)',
    hierarchy: 'arterial',
    anchorChainage: 2925.5,
    side: 'terminal',
    width: 11.6,
    flareExtra: 0,
    flareLength: 0,
    laneMarking: 'dashed_white',
    carveMainSidewalk: true,
    sidewalkGapHalfSpan: 2.5,
    osmWayId: 372163118,
    coords: [
      [197.48, 630.48],
      [319.8, 573.3],
    ],
    baseElevOverride: 105.58,
    outwardGrade: -0.0015,
  },
  {
    id: 'cr-thsr-n-west',
    name: '台31線 高鐵南路七段 (北側車道 · 往西/富岡)',
    hierarchy: 'arterial',
    anchorChainage: 2925.5,
    side: 'terminal',
    width: 11.6,
    flareExtra: 0,
    flareLength: 0,
    laneMarking: 'dashed_white',
    carveMainSidewalk: true,
    sidewalkGapHalfSpan: 2.5,
    osmWayId: 518088562,
    coords: [
      [197.48, 630.48],
      [75.8, 688.1],
    ],
    baseElevOverride: 105.58,
    outwardGrade: -0.0015,
  },
  {
    id: 'cr-thsr-s-east',
    name: '台31線 高鐵南路七段 (南側車道 · 往東/青埔)',
    hierarchy: 'arterial',
    anchorChainage: 2925.5,
    side: 'terminal',
    width: 11.6,
    flareExtra: 0,
    flareLength: 0,
    laneMarking: 'dashed_white',
    carveMainSidewalk: false,
    sidewalkGapHalfSpan: 0,
    osmWayId: 518088561,
    coords: [
      [206.5, 652.0],
      [328.0, 591.1],
    ],
    baseElevOverride: 105.54,
    outwardGrade: -0.0015,
  },
  {
    id: 'cr-thsr-s-west',
    name: '台31線 高鐵南路七段 (南側車道 · 往西/富岡)',
    hierarchy: 'arterial',
    anchorChainage: 2925.5,
    side: 'terminal',
    width: 11.6,
    flareExtra: 0,
    flareLength: 0,
    laneMarking: 'dashed_white',
    carveMainSidewalk: false,
    sidewalkGapHalfSpan: 0,
    osmWayId: 318347397,
    coords: [
      [206.5, 652.0],
      [118.1, 692.7],
      [85.5, 708.7],
    ],
    baseElevOverride: 105.54,
    outwardGrade: -0.0015,
  },
  {
    id: 'cr-south-main',
    name: '楊新路四段 (南端跨高鐵南路延續段)',
    hierarchy: 'continuation',
    anchorChainage: 2925.5,
    side: 'terminal',
    width: 12.2,
    flareExtra: 2.2,
    flareLength: 6,
    laneMarking: 'double_yellow',
    carveMainSidewalk: false,
    sidewalkGapHalfSpan: 0,
    osmWayId: 760009493,
    coords: [
      [195.069, 625.202],
      [197.48, 630.48],
      [206.5, 652.0],
      [213.08, 671.67],
      [224.32, 705.44],
    ],
    baseElevOverride: 105.6,
    outwardGrade: -0.002,
  },
];

export const CROSS_ROAD_BRANCHES: CrossRoadBranch[] = CROSS_ROAD_SEEDS.map((seed) => {
  const baseElev =
    seed.baseElevOverride ?? sampleMainRoadElev(seed.anchorChainage, seed.side);
  const grade = seed.outwardGrade ?? -0.003;
  const dense = densifyForFlare(seed.coords, seed.flareLength);

  let accum = 0;
  const points: CrossRoadPoint[] = dense.map(([x, z], idx) => {
    if (idx > 0) {
      accum += Math.hypot(x - dense[idx - 1][0], z - dense[idx - 1][1]);
    }
    const elev = baseElev + accum * grade;
    const wgs = localToWgs84(x, z);
    return { x, z, elev, lon: wgs.lon, lat: wgs.lat };
  });

  return {
    id: seed.id,
    name: seed.name,
    hierarchy: seed.hierarchy,
    anchorChainage: seed.anchorChainage,
    side: seed.side,
    width: seed.width,
    flareExtra: seed.flareExtra,
    flareLength: seed.flareLength,
    laneMarking: seed.laneMarking,
    carveMainSidewalk: seed.carveMainSidewalk,
    sidewalkGapHalfSpan: seed.sidewalkGapHalfSpan,
    points,
    lengthMeters: Math.round(accum),
    osmWayId: seed.osmWayId,
    crosswalkBars: seed.crosswalkBars ?? 0,
    stopBarWidth: seed.stopBarWidth ?? 0,
    hasStopLegend: seed.hasStopLegend ?? false,
  };
});

/**
 * Checks whether a given chainage & side ('left' | 'right') falls inside a cross-road opening
 * so sidewalks & aluminum guardrails leave clean openings for intersecting alleys/roads.
 */
export function isChainageInCrossRoadGap(
  chainage: number,
  side: 'left' | 'right'
): boolean {
  for (const br of CROSS_ROAD_BRANCHES) {
    if (!br.carveMainSidewalk) continue;
    if (br.side !== side && br.side !== 'terminal') continue;
    if (Math.abs(chainage - br.anchorChainage) <= br.sidewalkGapHalfSpan) {
      return true;
    }
  }
  return false;
}

/**
 * Returns sorted [startCh, endCh] exclusion intervals along the main corridor where intersecting
 * side roads & crosswalks open up (used to cleanly break red curb lines, white edge lines, etc.).
 */
export function getCrossRoadGapIntervals(
  side: 'left' | 'right',
  extraMargin = 0
): Array<[number, number]> {
  const intervals: Array<[number, number]> = [];
  for (const br of CROSS_ROAD_BRANCHES) {
    if (!br.carveMainSidewalk) continue;
    if (br.side !== side && br.side !== 'terminal') continue;
    intervals.push([
      br.anchorChainage - br.sidewalkGapHalfSpan - extraMargin,
      br.anchorChainage + br.sidewalkGapHalfSpan + extraMargin,
    ]);
  }
  intervals.sort((a, b) => a[0] - b[0]);
  return intervals;
}

/**
 * Nudges a roadside fixture (streetlight, cabinet, or traffic sign) out of any intersecting
 * side-road mouth or crosswalk onto the nearest clear sidewalk corner.
 */
export function nudgeChainageOutOfCrossRoadGap(
  chainage: number,
  side: 'left' | 'right',
  extraClearance = 1.0
): number {
  let ch = chainage;
  for (const br of CROSS_ROAD_BRANCHES) {
    if (!br.carveMainSidewalk) continue;
    if (br.side !== side && br.side !== 'terminal') continue;
    const minClear = br.anchorChainage - br.sidewalkGapHalfSpan - extraClearance;
    const maxClear = br.anchorChainage + br.sidewalkGapHalfSpan + extraClearance;
    if (ch > minClear && ch < maxClear) {
      ch = ch < br.anchorChainage ? minClear : maxClear;
    }
  }
  return Math.max(1626, Math.min(2924, ch));
}

export const CROSS_ROADS_SUMMARY = {
  branchCount: CROSS_ROAD_BRANCHES.length,
  totalLengthMeters: CROSS_ROAD_BRANCHES.reduce((acc, b) => acc + b.lengthMeters, 0),
};
