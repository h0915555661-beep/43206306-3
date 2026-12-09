import {
  ROAD_ORIGIN_TWD97,
  ROAD_STATIONS,
  getSurfaceElevationAtOffset,
  type RoadStation,
} from './roadProjectData';
import { twd97ToWgs84 } from '../utils/twd97';
import { nudgeChainageOutOfCrossRoadGap } from './crossRoadsData';

export type LightingCabinetId = 'L5' | 'L6' | 'L7' | 'L8' | 'L9';

export interface StreetLightItem {
  id: string;
  /** Engineering lamp label (e.g., "L6-1 #2") */
  label: string;
  cabinetId: LightingCabinetId;
  /** Circuit designation from Sheets E-2-03 ~ E-2-06 (e.g., "L6-1") */
  circuitId: string;
  /** Sequence number within circuit (1..4) */
  circuitSeq: number;
  /** Roadway side: left = East (-6.95m sidewalk), right = West (+6.95m curb/ditch top) */
  side: 'left' | 'right';
  /** Station chainage in meters */
  chainage: number;
  chainageLabel: string;
  roadSegment: '中華南路二段' | '楊新路四段';
  /** Signed lateral offset from road centerline (m, -Left / +Right) */
  lateralOffset: number;
  /** Pole spec per Sheet E-2-02 */
  poleSpec: 'SF8.0M';
  poleHeight: number; // 8.0m
  armReach: number; // 2.0m
  wattage: number; // 97W LED
  conduitSpec: string;
  wireSpec: string;
  /** Local Three.js coordinates (m) */
  localX: number;
  localZ: number;
  /** Base elevation (m TWVD2001) on sidewalk/ditch pedestal */
  baseElev: number;
  /** Unit vector in local XZ pointing inward from pole toward road centerline */
  inwardX: number;
  inwardZ: number;
  /** TWD97 TM2 coordinates (EPSG:3826) */
  twd97E: number;
  twd97N: number;
  /** WGS84 coordinates */
  lat: number;
  lon: number;
  /** Sheet reference */
  sheetRef: 'E-1-01' | 'E-1-02';
}

export interface LightingCabinetItem {
  id: string;
  cabinetId: LightingCabinetId;
  label: string;
  status: 'existing' | 'new';
  side: 'left' | 'right';
  chainage: number;
  chainageLabel: string;
  lateralOffset: number;
  voltageSpec: string;
  mainBreaker: string;
  totalLoadKva: number;
  totalCurrentA: number;
  circuitCount: number;
  poleCount: number;
  cabinetSpec: string;
  localX: number;
  localZ: number;
  baseElev: number;
  inwardX: number;
  inwardZ: number;
  twd97E: number;
  twd97N: number;
  lat: number;
  lon: number;
  sheetRef: string;
}

export const LIGHTING_PDF_PATH = '/assets/aistudio/__1_a7298f72.pdf';

function formatChainage(ch: number): string {
  const km = Math.floor(ch / 1000);
  const m = ch % 1000;
  return `${km}k+${m.toFixed(0).padStart(3, '0')}`;
}

interface AlignmentSample {
  localX: number;
  localZ: number;
  rightDirX: number;
  rightDirZ: number;
  station: RoadStation;
  designElev: number;
  surfaceElevAtOffset: (offsetRight: number) => number;
  roadSegment: '中華南路二段' | '楊新路四段';
}

function sampleRoadAtChainage(chainage: number): AlignmentSample {
  const list = ROAD_STATIONS;
  let i = 0;
  for (; i < list.length - 2; i++) {
    if (chainage <= list[i + 1].chainage) break;
  }
  const a = list[i];
  const b = list[i + 1];
  const t = Math.max(
    0,
    Math.min(1, (chainage - a.chainage) / Math.max(0.01, b.chainage - a.chainage))
  );

  const localX = a.localX + (b.localX - a.localX) * t;
  const localZ = a.localZ + (b.localZ - a.localZ) * t;
  const rdx = a.rightDirX + (b.rightDirX - a.rightDirX) * t;
  const rdz = a.rightDirZ + (b.rightDirZ - a.rightDirZ) * t;
  const rLen = Math.hypot(rdx, rdz) || 1;
  const designElev = a.designElev + (b.designElev - a.designElev) * t;

  return {
    localX,
    localZ,
    rightDirX: rdx / rLen,
    rightDirZ: rdz / rLen,
    station: t < 0.5 ? a : b,
    designElev,
    surfaceElevAtOffset: (offsetRight: number) => {
      const ea = getSurfaceElevationAtOffset(a, offsetRight);
      const eb = getSurfaceElevationAtOffset(b, offsetRight);
      return ea + (eb - ea) * t;
    },
    roadSegment: chainage >= 2248 ? '楊新路四段' : '中華南路二段',
  };
}

/**
 * Circuit schedule transcribed directly from Sheets E-2-03 ~ E-2-06 and Plans E-1-01 ~ E-1-02:
 * - L5 (existing cabinet, Section 1): L5-4 (4 left) + L5-2 (4 right) = 8 poles
 * - L6 (new cabinet): L6-1 (4L), L6-2 (4L), L6-3 (4R), L6-4 (4R) = 16 poles
 * - L7 (new cabinet): L7-1 (4L), L7-2 (4L), L7-3 (4R), L7-4 (4R) = 16 poles (spans clear of Bridge #3)
 * - L8 (new cabinet): L8-1 (4L), L8-2 (4L), L8-3 (4R), L8-4 (4R) = 16 poles (spans clear of Bridge #4)
 * - L9 (new cabinet): L9-1 (3L), L9-2 (3R) = 6 poles
 * Total = 8 + 16 + 16 + 16 + 6 = 62 single-arm SF8.0M 97W LED streetlights.
 */
interface CircuitDef {
  cabinetId: LightingCabinetId;
  circuitId: string;
  side: 'left' | 'right';
  chainages: number[];
}

const CIRCUIT_SCHEDULE: CircuitDef[] = [
  // L5 (Existing cabinet at 1k+628) -> 8 poles
  { cabinetId: 'L5', circuitId: 'L5-4', side: 'left', chainages: [1642, 1685, 1728, 1772] },
  { cabinetId: 'L5', circuitId: 'L5-2', side: 'right', chainages: [1664, 1706, 1750, 1794] },

  // L6 (New cabinet at 1k+935) -> 16 poles
  { cabinetId: 'L6', circuitId: 'L6-1', side: 'left', chainages: [1816, 1858, 1896, 1932] },
  { cabinetId: 'L6', circuitId: 'L6-2', side: 'left', chainages: [1966, 2004, 2044, 2084] },
  { cabinetId: 'L6', circuitId: 'L6-3', side: 'right', chainages: [1836, 1878, 1916, 1952] },
  { cabinetId: 'L6', circuitId: 'L6-4', side: 'right', chainages: [1986, 2024, 2064, 2104] },

  // L7 (New cabinet at 2k+262, clear of Bridge #3 at 2k+239.06 ~ 2k+247.66) -> 16 poles
  { cabinetId: 'L7', circuitId: 'L7-1', side: 'left', chainages: [2124, 2162, 2198, 2232] },
  { cabinetId: 'L7', circuitId: 'L7-2', side: 'left', chainages: [2258, 2298, 2340, 2382] },
  { cabinetId: 'L7', circuitId: 'L7-3', side: 'right', chainages: [2142, 2180, 2216, 2254] },
  { cabinetId: 'L7', circuitId: 'L7-4', side: 'right', chainages: [2280, 2320, 2362, 2404] },

  // L8 (New cabinet at 2k+625, clear of Bridge #4 at 2k+728.94 ~ 2k+737.63) -> 16 poles
  { cabinetId: 'L8', circuitId: 'L8-1', side: 'left', chainages: [2424, 2466, 2508, 2550] },
  { cabinetId: 'L8', circuitId: 'L8-2', side: 'left', chainages: [2592, 2634, 2676, 2718] },
  { cabinetId: 'L8', circuitId: 'L8-3', side: 'right', chainages: [2446, 2488, 2530, 2572] },
  { cabinetId: 'L8', circuitId: 'L8-4', side: 'right', chainages: [2614, 2656, 2698, 2744] },

  // L9 (New cabinet at 2k+830) -> 6 poles
  { cabinetId: 'L9', circuitId: 'L9-1', side: 'left', chainages: [2762, 2822, 2884] },
  { cabinetId: 'L9', circuitId: 'L9-2', side: 'right', chainages: [2792, 2854, 2914] },
];

export const STREET_LIGHTS: StreetLightItem[] = CIRCUIT_SCHEDULE.flatMap((circuit) =>
  circuit.chainages.map((rawChainage, idx): StreetLightItem => {
    const chainage = nudgeChainageOutOfCrossRoadGap(rawChainage, circuit.side, 1.0);
    const sample = sampleRoadAtChainage(chainage);
    const sideSign = circuit.side === 'left' ? -1 : 1;
    // Mounted on sidewalk curb/ditch top edge (6.95m from centerline)
    const lateralOffset = sideSign * 6.95;
    const localX = sample.localX + sample.rightDirX * lateralOffset;
    const localZ = sample.localZ + sample.rightDirZ * lateralOffset;
    const baseElev = sample.surfaceElevAtOffset(lateralOffset);
    // Inward vector points strictly toward the roadway centerline so the 2.0m single arm overhangs the lane
    const inwardX = -sideSign * sample.rightDirX;
    const inwardZ = -sideSign * sample.rightDirZ;

    const twd97E = ROAD_ORIGIN_TWD97.e + localX;
    const twd97N = ROAD_ORIGIN_TWD97.n - localZ;
    const wgs = twd97ToWgs84(twd97E, twd97N);

    const seq = idx + 1;
    return {
      id: `pole-${circuit.circuitId}-${seq}`,
      label: `${circuit.circuitId} #${seq}`,
      cabinetId: circuit.cabinetId,
      circuitId: circuit.circuitId,
      circuitSeq: seq,
      side: circuit.side,
      chainage,
      chainageLabel: formatChainage(chainage),
      roadSegment: sample.roadSegment,
      lateralOffset,
      poleSpec: 'SF8.0M',
      poleHeight: 8.0,
      armReach: 2.0,
      wattage: 97,
      conduitSpec: 'Ø41mm PVC E管',
      wireSpec: '2/C XLPE 8.0mm² + 5.5mm² G',
      localX,
      localZ,
      baseElev,
      inwardX,
      inwardZ,
      twd97E,
      twd97N,
      lat: wgs.lat,
      lon: wgs.lon,
      sheetRef: chainage <= 2325 ? 'E-1-01' : 'E-1-02',
    };
  })
).sort((a, b) => a.chainage - b.chainage);

interface CabinetSeed {
  cabinetId: LightingCabinetId;
  status: 'existing' | 'new';
  side: 'left' | 'right';
  chainage: number;
  totalLoadKva: number;
  totalCurrentA: number;
  circuitCount: number;
  poleCount: number;
  sheetRef: string;
}

const CABINET_SEEDS: CabinetSeed[] = [
  {
    cabinetId: 'L5',
    status: 'existing',
    side: 'right',
    chainage: 1628,
    totalLoadKva: 0.776,
    totalCurrentA: 3.53,
    circuitCount: 2,
    poleCount: 8,
    sheetRef: 'E-2-03 (既有第一標)',
  },
  {
    cabinetId: 'L6',
    status: 'new',
    side: 'left',
    chainage: 1938,
    totalLoadKva: 1.552,
    totalCurrentA: 7.057,
    circuitCount: 4,
    poleCount: 16,
    sheetRef: 'E-2-01 / E-2-04',
  },
  {
    cabinetId: 'L7',
    status: 'new',
    side: 'left',
    chainage: 2262,
    totalLoadKva: 1.552,
    totalCurrentA: 7.057,
    circuitCount: 4,
    poleCount: 16,
    sheetRef: 'E-2-01 / E-2-05',
  },
  {
    cabinetId: 'L8',
    status: 'new',
    side: 'left',
    chainage: 2625,
    totalLoadKva: 1.552,
    totalCurrentA: 7.057,
    circuitCount: 4,
    poleCount: 16,
    sheetRef: 'E-2-01 / E-2-06',
  },
  {
    cabinetId: 'L9',
    status: 'new',
    side: 'left',
    chainage: 2830,
    totalLoadKva: 0.582,
    totalCurrentA: 2.64,
    circuitCount: 2,
    poleCount: 6,
    sheetRef: 'E-2-01 / E-2-06',
  },
];

export const LIGHTING_CABINETS: LightingCabinetItem[] = CABINET_SEEDS.map((c) => {
  const safeChainage = nudgeChainageOutOfCrossRoadGap(c.chainage, c.side, 1.4);
  const sample = sampleRoadAtChainage(safeChainage);
  const sideSign = c.side === 'left' ? -1 : 1;
  const lateralOffset = sideSign * 7.12;
  const localX = sample.localX + sample.rightDirX * lateralOffset;
  const localZ = sample.localZ + sample.rightDirZ * lateralOffset;
  const baseElev = sample.surfaceElevAtOffset(lateralOffset);
  const inwardX = -sideSign * sample.rightDirX;
  const inwardZ = -sideSign * sample.rightDirZ;

  const twd97E = ROAD_ORIGIN_TWD97.e + localX;
  const twd97N = ROAD_ORIGIN_TWD97.n - localZ;
  const wgs = twd97ToWgs84(twd97E, twd97N);

  return {
    id: `cabinet-${c.cabinetId}`,
    cabinetId: c.cabinetId,
    label: `包燈開關箱 ${c.cabinetId}${c.status === 'existing' ? ' (既有)' : ' (新設)'}`,
    status: c.status,
    side: c.side,
    chainage: c.chainage,
    chainageLabel: formatChainage(c.chainage),
    lateralOffset,
    voltageSpec: '1Ø 3W 220V',
    mainBreaker: 'NFB 2P-50/50 + ELCB 2P-20/50 100mA',
    totalLoadKva: c.totalLoadKva,
    totalCurrentA: c.totalCurrentA,
    circuitCount: c.circuitCount,
    poleCount: c.poleCount,
    cabinetSpec: 'SUS304 400×450×250mm · Ø165mm 支柱 H=1.5m',
    localX,
    localZ,
    baseElev,
    inwardX,
    inwardZ,
    twd97E,
    twd97N,
    lat: wgs.lat,
    lon: wgs.lon,
    sheetRef: c.sheetRef,
  };
});

export const LIGHTING_SUMMARY = {
  totalPoles: STREET_LIGHTS.length,
  newCabinets: LIGHTING_CABINETS.filter((c) => c.status === 'new').length,
  existingCabinets: LIGHTING_CABINETS.filter((c) => c.status === 'existing').length,
  poleSpec: 'SF8.0M (8.0m 單臂螺栓式鍍鋅鋼桿)',
  luminaireSpec: '97W LED 路燈燈具',
  totalPowerKw: Number(((STREET_LIGHTS.length * 97) / 1000).toFixed(2)),
  pdfPath: LIGHTING_PDF_PATH,
};
