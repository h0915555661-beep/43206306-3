import {
  ROAD_ORIGIN_TWD97,
  ROAD_STATIONS,
  getSurfaceElevationAtOffset,
  type RoadStation,
} from './roadProjectData';
import { twd97ToWgs84 } from '../utils/twd97';
import { nudgeChainageOutOfCrossRoadGap } from './crossRoadsData';

export const MARKINGS_PDF_PATH = '/assets/aistudio/_____a11a79b2.pdf';

export interface ChainageSpan {
  id: string;
  startCh: number;
  endCh: number;
  label?: string;
}

export interface AlleyJunctionDef {
  id: string;
  name: string;
  chainage: number;
  /** Which side the alley enters from: 'left' = East, 'right' = West, 'both' = 4-way */
  side: 'left' | 'right' | 'both';
  width: number; // opening width along main road (m)
  hasZebraOnAlley: boolean;
  hasYellowGrid?: boolean;
  sheetRef: string;
}

export interface GreenWalkwaySpan {
  id: string;
  side: 'left' | 'right';
  startCh: number;
  endCh: number;
  uInner: number; // lateral offset closer to CL (m)
  uOuter: number; // lateral offset closer to curb/edge (m)
  label: string;
}

export interface WhiteCornerChannelSpan {
  id: string;
  side: 'left' | 'right';
  startCh: number;
  endCh: number;
  uInner: number;
  uOuter: number;
}

export interface RedCurbSpan {
  id: string;
  side: 'left' | 'right';
  startCh: number;
  endCh: number;
  uOffset: number;
}

export interface MotoParkingBay {
  id: string;
  side: 'left' | 'right';
  startCh: number;
  endCh: number;
  slotCount: number;
  uCenter: number;
}

export interface MainRoadCrosswalkDef {
  id: string;
  chainage: number;
  barCount: number;
  barLength: number; // m along road (e.g. 3.0m)
  stopLineCh: number;
  stopLineUStart: number;
  stopLineUEnd: number;
  hasYellowAdvanceLines?: boolean; // ⑯ 10m*2-黃 (e.g. 1k+790 金滿意社區前)
  label: string;
}

export interface PavementSymbolItem {
  id: string;
  kind:
    | 'arrow_straight'
    | 'arrow_left'
    | 'arrow_right'
    | 'arrow_all'
    | 'arrow_straight_left'
    | 'arrow_straight_right'
    | 'junction_T_left'
    | 'junction_T_right'
    | 'junction_cross'
    | 'legend_50'
    | 'legend_bus'
    | 'moto_wait_zone'
    | 'moto_wait_zone_wide'
    | 'left_turn_box'
    | 'yellow_grid';
  chainage: number;
  /** Signed lateral offset from CL (m, -Left / +Right) */
  uOffset: number;
  /** Direction of traffic: +1 = increasing chainage (Southbound), -1 = decreasing chainage (Northbound) */
  dirSign: 1 | -1;
  width?: number;
  length?: number;
  label: string;
}

export interface FlexibleBollardRun {
  id: string;
  startCh: number;
  endCh: number;
  uOffset: number;
  /** Optional ending lateral offset for curved corner bollard arcs */
  endUOffset?: number;
  count: number;
  sheetRef: string;
}

export type TrafficSignKind =
  | 'mirror_D80'
  | 'alley_nameplate'
  | 'warn_right_curve'
  | 'warn_left_curve'
  | 'warn_right_junction'
  | 'warn_left_junction'
  | 'warn_cross_junction'
  | 'warn_slow'
  | 'warn_pedestrian'
  | 'speed_50'
  | 'chevron_guide'
  | 'direction_board';

export interface TrafficSignItem {
  id: string;
  kind: TrafficSignKind;
  code: string;
  label: string;
  detail: string;
  side: 'left' | 'right';
  chainage: number;
  chainageLabel: string;
  lateralOffset: number;
  /** Facing traffic direction: +1 = faces approaching Northbound, -1 = faces approaching Southbound, 0 = angled to alley */
  faceDirSign: 1 | -1 | 0;
  localX: number;
  localZ: number;
  baseElev: number;
  fwdX: number;
  fwdZ: number;
  rightDirX: number;
  rightDirZ: number;
  twd97E: number;
  twd97N: number;
  lat: number;
  lon: number;
  sheetRef: string;
}

export const TRAFFIC_SIGN_KIND_LABELS: Record<TrafficSignKind, string> = {
  mirror_D80: 'D80 不鏽鋼反射鏡組',
  alley_nameplate: '巷道路名標誌牌',
  warn_right_curve: '警1 右彎警告標誌',
  warn_left_curve: '警2 左彎警告標誌',
  warn_right_junction: '警13 右岔路警告標誌',
  warn_left_junction: '警14 左岔路警告標誌',
  warn_cross_junction: '警11 岔路警告標誌',
  warn_slow: '警49 慢行警告標誌',
  warn_pedestrian: '警34 當心行人標誌',
  speed_50: '限5 最高速限 50 標誌',
  chevron_guide: '輔2 安全方向導引標誌',
  direction_board: '指21/22/23 地名方向指示牌',
};

function formatChainage(ch: number): string {
  const km = Math.floor(ch / 1000);
  const m = ch % 1000;
  return `${km}k+${m.toFixed(0).padStart(3, '0')}`;
}

export function sampleRoadGeometry(chainage: number): {
  localX: number;
  localZ: number;
  rightDirX: number;
  rightDirZ: number;
  fwdX: number;
  fwdZ: number;
  designElev: number;
  surfaceElevAtOffset: (offsetRight: number) => number;
  station: RoadStation;
} {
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
  const fx = b.localX - a.localX;
  const fz = b.localZ - a.localZ;
  const fLen = Math.hypot(fx, fz) || 1;

  return {
    localX,
    localZ,
    rightDirX: rdx / rLen,
    rightDirZ: rdz / rLen,
    fwdX: fx / fLen,
    fwdZ: fz / fLen,
    designElev: a.designElev + (b.designElev - a.designElev) * t,
    surfaceElevAtOffset: (offsetRight: number) => {
      const ea = getSurfaceElevationAtOffset(a, offsetRight);
      const eb = getSurfaceElevationAtOffset(b, offsetRight);
      return ea + (eb - ea) * t;
    },
    station: t < 0.5 ? a : b,
  };
}

/**
 * Side-alley & major intersection locations transcribed directly from Traffic Engineering Plans (1)–(10)
 * (T-1-01 ~ T-1-05, 1k+625 ~ 2k+925.50).
 */
export const ALLEY_JUNCTIONS: AlleyJunctionDef[] = [
  { id: 'j-234', name: '中華南路二段234巷', chainage: 1628, side: 'right', width: 12, hasZebraOnAlley: true, sheetRef: 'T-1-01' },
  { id: 'j-278', name: '中華南路二段278巷', chainage: 1732.3, side: 'right', width: 11, hasZebraOnAlley: true, sheetRef: 'T-1-01' },
  { id: 'j-290', name: '中華南路二段290巷', chainage: 1763.3, side: 'right', width: 9, hasZebraOnAlley: true, sheetRef: 'T-1-01' },
  { id: 'j-304', name: '中華南路二段304巷 / 金滿意社區', chainage: 1799.2, side: 'right', width: 9, hasZebraOnAlley: true, hasYellowGrid: true, sheetRef: 'T-1-01' },
  { id: 'j-316', name: '中華南路二段316巷', chainage: 1832.4, side: 'right', width: 9, hasZebraOnAlley: true, sheetRef: 'T-1-01' },
  { id: 'j-328', name: '中華南路二段328巷', chainage: 1867.1, side: 'right', width: 10, hasZebraOnAlley: true, sheetRef: 'T-1-01' },
  { id: 'j-340', name: '中華南路二段340巷', chainage: 1904.5, side: 'right', width: 10, hasZebraOnAlley: true, sheetRef: 'T-1-02' },
  { id: 'j-355', name: '中華南路二段355巷 / 352巷', chainage: 1936.8, side: 'both', width: 13, hasZebraOnAlley: true, sheetRef: 'T-1-02' },
  { id: 'j-392', name: '中華南路二段392巷', chainage: 2032.4, side: 'right', width: 12, hasZebraOnAlley: true, sheetRef: 'T-1-02' },
  { id: 'j-430', name: '中華南路二段430巷 / 425巷', chainage: 2121.1, side: 'both', width: 14, hasZebraOnAlley: true, sheetRef: 'T-1-02' },
  { id: 'j-480', name: '中華南路二段480巷 / 圳禾路', chainage: 2231, side: 'both', width: 13, hasZebraOnAlley: true, sheetRef: 'T-1-03' },
  { id: 'j-580', name: '楊新路四段580巷', chainage: 2346.5, side: 'left', width: 10, hasZebraOnAlley: true, sheetRef: 'T-1-03' },
  { id: 'j-478', name: '楊新路四段478巷', chainage: 2568, side: 'both', width: 13, hasZebraOnAlley: true, sheetRef: 'T-1-04' },
  { id: 'j-435', name: '楊新路四段435巷', chainage: 2763.5, side: 'right', width: 11, hasZebraOnAlley: true, hasYellowGrid: true, sheetRef: 'T-1-05' },
  { id: 'j-end', name: '高鐵南路七段路口 (工程終點)', chainage: 2919.5, side: 'both', width: 14, hasZebraOnAlley: true, sheetRef: 'T-1-05' },
];

/**
 * ⑮ Full Main-Road Zebra Crossings (枕木紋行人穿越道線 3m*9) transcribed from Plans (2) & (10):
 * 1) 1k+790 金滿意社區 / 萊爾富前 (with ⑯ 10m*2-黃 advance yellow lines + ④ 4m stop bar)
 * 2) 2k+919.5 台31線 高鐵南路七段路口 (with ④ 7.3m full stop bar + ⑨ 計2處 moto waiting zones)
 */
export const MAIN_ROAD_CROSSWALKS: MainRoadCrosswalkDef[] = [
  {
    id: 'mcw-jinmanyi',
    chainage: 1790.0,
    barCount: 11,
    barLength: 3.0,
    stopLineCh: 1785.6,
    stopLineUStart: 0.35,
    stopLineUEnd: 3.85,
    hasYellowAdvanceLines: true,
    label: '⑮ 3m*9 行穿線 (1k+790 金滿意社區 / 萊爾富前)',
  },
  {
    id: 'mcw-thsr',
    chainage: 2917.5,
    barCount: 9,
    barLength: 3.0,
    stopLineCh: 2913.8,
    stopLineUStart: -2.02,
    stopLineUEnd: 5.05,
    hasYellowAdvanceLines: false,
    label: '⑮ 3m*9 行穿線 + ④ 7.3m 停止線 (2k+917.5 台31線高鐵南路七段口)',
  },
];

/**
 * ⑦ Center Yellow Hatched Channelization Median Spans (槽化線 - 黃)
 * Transcribed directly from Plans (1)–(9) (breaking cleanly at every junction, 1k+790 crosswalk, and yellow grids).
 */
export const CENTER_CHANNELIZATION_SPANS: ChainageSpan[] = [
  { id: 'ch-1', startCh: 1636, endCh: 1724, label: 'Plan 1: ⑦ 198.9m+64.9m-黃 (1k+636~1k+724)' },
  { id: 'ch-2', startCh: 1740, endCh: 1756, label: 'Plan 1: ⑦ 37.1m+12m-黃 (1k+740~1k+756)' },
  { id: 'ch-3', startCh: 1770, endCh: 1786, label: 'Plan 2: ⑦ 42.5m+13.9m-黃 (1k+770~1k+786)' },
  { id: 'ch-4', startCh: 1811, endCh: 1825, label: 'Plan 2: ⑦ 27.8m+8.8m-黃 (1k+811~1k+825)' },
  { id: 'ch-5', startCh: 1839, endCh: 1859, label: 'Plan 2: ⑦ 46.5m+15.2m-黃 (1k+839~1k+859)' },
  { id: 'ch-6', startCh: 1875, endCh: 1897, label: 'Plan 2: ⑦ 45.9m+32.5m-黃 (1k+875~1k+897)' },
  { id: 'ch-7', startCh: 1912, endCh: 1929, label: 'Plan 3: ⑦ 43.6m+13.4m-黃 (1k+912~1k+929)' },
  { id: 'ch-8', startCh: 1945, endCh: 2024, label: 'Plan 3: ⑦ 168.4m+84.4m-黃 (1k+945~2k+024)' },
  { id: 'ch-9', startCh: 2041, endCh: 2048, label: 'Plan 4: ⑦ 16.6m+5m-黃 (2k+041~2k+048)' },
  { id: 'ch-10', startCh: 2062, endCh: 2113, label: 'Plan 4: ⑦ 111.8m+56.1m-黃 (2k+062~2k+113)' },
  { id: 'ch-11', startCh: 2130, endCh: 2221, label: 'Plan 4-5: ⑦ 192.8m+97.3m-黃 (2k+130~2k+221)' },
  { id: 'ch-12', startCh: 2241, endCh: 2337, label: 'Plan 5-6: ⑦ 195.2m+97.9m-黃 (含三號橋)' },
  { id: 'ch-13', startCh: 2354, endCh: 2556, label: 'Plan 6-7: ⑦ 408.2m+205.9m-黃 (2k+354~2k+556)' },
  { id: 'ch-14', startCh: 2578, endCh: 2756, label: 'Plan 7-8: ⑦ 358.8m+97.3m-黃 (含四號橋)' },
  { id: 'ch-15', startCh: 2772, endCh: 2824, label: 'Plan 9: ⑦ 188m+101m-黃 槽化線直線段 (2k+772~2k+824，續接漸變至2k+864)' },
];

/**
 * ② Double Yellow Centerline (分向限制線 - 黃, 49.3m*2-黃) & South Terminal Left-Turn Pocket (Plan 9–10)
 * Shifted cleanly to u = -2.02m via 40m tapered ⑦ median (2k+824~2k+864), yielding exact CAD cross-section:
 * 3.6m Northbound (-5.58 ~ -2.02) + 2.8m Left-Turn (-2.02 ~ +0.76) + 4.4m Straight/Right (+0.76 ~ +5.05).
 */
export const DOUBLE_YELLOW_SPANS: ChainageSpan[] = [
  { id: 'dy-south', startCh: 2864, endCh: 2913.8, label: 'Plan 9-10: ② 49.3m*2-黃 雙黃分向限制線 (2k+864~2k+913.8)' },
];

/**
 * ⑧ Green Cold-Plastic Anti-Skid Marked Pedestrian Walkways (冷塑型彩色標線-綠 / 標線型人行道)
 * Runs continuously along West (right) outer carriageway (+5.05m ~ +6.35m) between alley mouths,
 * plus short left-side bridge walkway tie-ins at Bridge #3 (⑧ 10.8m) and Bridge #4 (⑧ 17.7m).
 */
export const GREEN_WALKWAY_SPANS: GreenWalkwaySpan[] = [
  { id: 'gw-1', side: 'right', startCh: 1635, endCh: 1725, uInner: 5.05, uOuter: 6.35, label: 'Plan 1: ⑧ 103.6m 標線型人行道' },
  { id: 'gw-2', side: 'right', startCh: 1739, endCh: 1758, uInner: 5.05, uOuter: 6.35, label: 'Plan 1: ⑧ 26.5m 標線型人行道' },
  { id: 'gw-3', side: 'right', startCh: 1769, endCh: 1793, uInner: 5.05, uOuter: 6.35, label: 'Plan 2: ⑧ 32.7m 標線型人行道' },
  { id: 'gw-4', side: 'right', startCh: 1805, endCh: 1827, uInner: 5.05, uOuter: 6.35, label: 'Plan 2: ⑧ 27.9m 標線型人行道' },
  { id: 'gw-5', side: 'right', startCh: 1838, endCh: 1861, uInner: 5.05, uOuter: 6.35, label: 'Plan 2: ⑧ 28.8m 標線型人行道' },
  { id: 'gw-6', side: 'right', startCh: 1873, endCh: 1898, uInner: 5.05, uOuter: 6.35, label: 'Plan 2: ⑧ 26.5m 標線型人行道' },
  { id: 'gw-7', side: 'right', startCh: 1910, endCh: 1930, uInner: 5.05, uOuter: 6.35, label: 'Plan 3: ⑧ 27.2m 標線型人行道' },
  { id: 'gw-8', side: 'right', startCh: 1943, endCh: 2025, uInner: 5.05, uOuter: 6.35, label: 'Plan 3: ⑧ 90.5m 標線型人行道' },
  { id: 'gw-9', side: 'right', startCh: 2039, endCh: 2114, uInner: 5.05, uOuter: 6.35, label: 'Plan 4: ⑧ 80.7m 標線型人行道' },
  { id: 'gw-10', side: 'right', startCh: 2128, endCh: 2222, uInner: 5.05, uOuter: 6.35, label: 'Plan 4-5: ⑧ 103.4m 標線型人行道' },
  { id: 'gw-11', side: 'right', startCh: 2236, endCh: 2564, uInner: 5.05, uOuter: 6.35, label: 'Plan 5-7: ⑧ 336.2m 標線型人行道 (含三號橋)' },
  { id: 'gw-12', side: 'right', startCh: 2578, endCh: 2756, uInner: 5.05, uOuter: 6.35, label: 'Plan 7-8: ⑧ 186.1m 標線型人行道 (含四號橋)' },
  { id: 'gw-13', side: 'right', startCh: 2771, endCh: 2919.5, uInner: 5.05, uOuter: 6.35, label: 'Plan 9-10: ⑧ 153.7m 標線型人行道' },
  // Left-side green walkway across Bridge #3 (Plan 5: ⑧ 10.8m) & Bridge #4 (Plan 8: ⑧ 17.7m)
  { id: 'gw-14', side: 'left', startCh: 2239, endCh: 2250, uInner: -4.55, uOuter: -5.65, label: 'Plan 5: ⑧ 10.8m 三號橋左側綠鋪面' },
  { id: 'gw-15', side: 'left', startCh: 2726, endCh: 2744, uInner: -4.55, uOuter: -5.65, label: 'Plan 8: ⑧ 17.7m 四號橋左側綠鋪面' },
];

/**
 * ⑦ White Corner Channelization Islands (白色槽化線) framing right-side alley mouths & bulb-outs
 * Transcribed directly from Plans (1)–(9) (e.g., ⑦ 9.6m+16.1m, ⑦ 9.4m+15.6m, ⑦ 10.1m+21.5m, ⑦ 9.6m+11.7m, ⑦ 12.8m+26.2m).
 */
export const WHITE_CORNER_CHANNEL_SPANS: WhiteCornerChannelSpan[] = [
  // Plan 1: 234巷, 278巷, 290巷 corners
  { id: 'wc-1', side: 'right', startCh: 1635, endCh: 1642, uInner: 3.9, uOuter: 5.02 },
  { id: 'wc-2', side: 'right', startCh: 1718, endCh: 1726, uInner: 3.9, uOuter: 5.02 },
  { id: 'wc-3', side: 'right', startCh: 1739, endCh: 1746, uInner: 3.9, uOuter: 5.02 },
  { id: 'wc-4', side: 'right', startCh: 1752, endCh: 1757, uInner: 3.9, uOuter: 5.02 },
  // Plan 2: 290巷, 304巷, 316巷, 328巷, 340巷 corners (matching close-up image!)
  { id: 'wc-5', side: 'right', startCh: 1769, endCh: 1775, uInner: 3.9, uOuter: 5.02 },
  { id: 'wc-6', side: 'right', startCh: 1788, endCh: 1793, uInner: 3.9, uOuter: 5.02 },
  { id: 'wc-7', side: 'right', startCh: 1805, endCh: 1811, uInner: 3.9, uOuter: 5.02 },
  { id: 'wc-8', side: 'right', startCh: 1821, endCh: 1826, uInner: 3.9, uOuter: 5.02 },
  { id: 'wc-9', side: 'right', startCh: 1838, endCh: 1844, uInner: 3.9, uOuter: 5.02 },
  { id: 'wc-10', side: 'right', startCh: 1855, endCh: 1861, uInner: 3.9, uOuter: 5.02 },
  { id: 'wc-11', side: 'right', startCh: 1873, endCh: 1879, uInner: 3.9, uOuter: 5.02 },
  { id: 'wc-12', side: 'right', startCh: 1892, endCh: 1898, uInner: 3.9, uOuter: 5.02 },
  // Plan 3: 340巷, 352巷, 392巷 corners
  { id: 'wc-13', side: 'right', startCh: 1911, endCh: 1917, uInner: 3.9, uOuter: 5.02 },
  { id: 'wc-14', side: 'right', startCh: 1924, endCh: 1930, uInner: 3.9, uOuter: 5.02 },
  { id: 'wc-15', side: 'right', startCh: 1943, endCh: 1951, uInner: 3.9, uOuter: 5.02 },
  { id: 'wc-16', side: 'right', startCh: 2018, endCh: 2025, uInner: 3.9, uOuter: 5.02 },
  { id: 'wc-17', side: 'right', startCh: 2039, endCh: 2046, uInner: 3.9, uOuter: 5.02 },
  // Plan 4: 430巷 corners
  { id: 'wc-18', side: 'right', startCh: 2106, endCh: 2114, uInner: 3.9, uOuter: 5.02 },
  { id: 'wc-19', side: 'right', startCh: 2128, endCh: 2140, uInner: 3.9, uOuter: 5.02 },
  // Plan 5: 480巷 corners + 2k+318 bulb-out (⑦ 9.6m+11.7m)
  { id: 'wc-20', side: 'right', startCh: 2212, endCh: 2222, uInner: 3.9, uOuter: 5.02 },
  { id: 'wc-21', side: 'right', startCh: 2236, endCh: 2241, uInner: 3.9, uOuter: 5.02 },
  { id: 'wc-22', side: 'right', startCh: 2313, endCh: 2324, uInner: 3.9, uOuter: 5.02 },
  // Plan 7-8: 478巷對向 corners + 2k+656 bulb-out (⑦ 9.3m+10.3m)
  { id: 'wc-23', side: 'right', startCh: 2553, endCh: 2564, uInner: 3.9, uOuter: 5.02 },
  { id: 'wc-24', side: 'right', startCh: 2578, endCh: 2588, uInner: 3.9, uOuter: 5.02 },
  { id: 'wc-25', side: 'right', startCh: 2652, endCh: 2663, uInner: 3.9, uOuter: 5.02 },
  // Plan 9: 435巷 corners (⑦ 12.8m+26.2m & ⑦ 12.8m+28.3m)
  { id: 'wc-26', side: 'right', startCh: 2748, endCh: 2756, uInner: 3.9, uOuter: 5.02 },
  { id: 'wc-27', side: 'right', startCh: 2771, endCh: 2782, uInner: 3.9, uOuter: 5.02 },
];

/**
 * ③ 10cm Red No-Stopping Curb Lines (禁止臨時停車線 - 紅) transcribed strictly from Plans (1)–(10).
 * Automatically clipped out of all crosswalks and side-road openings in roadMarkingsBuilder.ts.
 */
export const RED_CURB_SPANS: RedCurbSpan[] = [
  // Plan 1
  { id: 'rc-1', side: 'left', startCh: 1628, endCh: 1666, uOffset: -5.62 }, // ③ 38m-紅
  { id: 'rc-2', side: 'left', startCh: 1707, endCh: 1726, uOffset: -5.62 }, // ③ 108.1m-紅 segment
  { id: 'rc-3', side: 'right', startCh: 1718, endCh: 1725, uOffset: 4.96 }, // ③ 9.3m-紅
  { id: 'rc-4', side: 'right', startCh: 1740, endCh: 1748, uOffset: 4.96 }, // ③ 10.2m-紅
  { id: 'rc-5', side: 'right', startCh: 1751, endCh: 1757, uOffset: 4.96 }, // ③ 10m-紅
  // Plan 2 (stops strictly before & after 1k+790 crosswalk!)
  { id: 'rc-6', side: 'left', startCh: 1760, endCh: 1787, uOffset: -5.62 },
  { id: 'rc-7', side: 'left', startCh: 1793, endCh: 1812, uOffset: -5.62 },
  { id: 'rc-8', side: 'right', startCh: 1769, endCh: 1776, uOffset: 4.96 }, // ③ 10.2m-紅
  { id: 'rc-9', side: 'right', startCh: 1786, endCh: 1793, uOffset: 4.96 }, // ③ 19.9m-紅 (stop before 304巷)
  { id: 'rc-10', side: 'right', startCh: 1805, endCh: 1812, uOffset: 4.96 }, // ③ 9.2m-紅
  { id: 'rc-11', side: 'right', startCh: 1821, endCh: 1826, uOffset: 4.96 }, // ③ 9.5m-紅
  { id: 'rc-12', side: 'right', startCh: 1838, endCh: 1846, uOffset: 4.96 }, // ③ 11.3m-紅
  { id: 'rc-13', side: 'right', startCh: 1854, endCh: 1861, uOffset: 4.96 }, // ③ 12m-紅
  { id: 'rc-14', side: 'right', startCh: 1874, endCh: 1881, uOffset: 4.96 }, // ③ 10.3m-紅
  { id: 'rc-15', side: 'left', startCh: 1884, endCh: 1901, uOffset: -5.62 }, // ③ 17m-紅
  { id: 'rc-16', side: 'right', startCh: 1892, endCh: 1898, uOffset: 4.96 }, // ③ 9.8m-紅
  // Plan 3
  { id: 'rc-17', side: 'right', startCh: 1911, endCh: 1919, uOffset: 4.96 }, // ③ 11.5m-紅
  { id: 'rc-18', side: 'left', startCh: 1922, endCh: 1930, uOffset: -5.62 }, // ③ 9.6m-紅
  { id: 'rc-19', side: 'right', startCh: 1923, endCh: 1930, uOffset: 4.96 }, // ③ 10m-紅
  { id: 'rc-20', side: 'left', startCh: 1944, endCh: 1954, uOffset: -5.62 }, // ③ 10.6m-紅
  { id: 'rc-21', side: 'right', startCh: 1944, endCh: 1952, uOffset: 4.96 }, // ③ 10.8m-紅
  { id: 'rc-22', side: 'right', startCh: 2018, endCh: 2025, uOffset: 4.96 }, // ③ 10.2m-紅
  { id: 'rc-23', side: 'left', startCh: 2016, endCh: 2042, uOffset: -5.62 }, // ③ 26.7m-紅
  // Plan 4
  { id: 'rc-24', side: 'right', startCh: 2040, endCh: 2064, uOffset: 4.96 }, // ③ 34.9m-紅
  { id: 'rc-25', side: 'left', startCh: 2059, endCh: 2068, uOffset: -5.62 }, // ③ 16.3m-紅
  { id: 'rc-26', side: 'left', startCh: 2107, endCh: 2115, uOffset: -5.62 }, // ③ 9m-紅
  { id: 'rc-27', side: 'right', startCh: 2107, endCh: 2114, uOffset: 4.96 }, // ③ 8.7m-紅
  { id: 'rc-28', side: 'left', startCh: 2128, endCh: 2136, uOffset: -5.62 }, // ③ 8.5m-紅
  { id: 'rc-29', side: 'right', startCh: 2129, endCh: 2140, uOffset: 4.96 }, // ③ 12.9m-紅
  // Plan 5
  { id: 'rc-30', side: 'left', startCh: 2212, endCh: 2231, uOffset: -5.62 }, // ③ 24.9m-紅 (stops before 圳禾路)
  { id: 'rc-31', side: 'right', startCh: 2212, endCh: 2222, uOffset: 4.96 }, // ③ 10.1m-紅
  { id: 'rc-32', side: 'right', startCh: 2236, endCh: 2243, uOffset: 4.96 }, // ③ 8.4m-紅
  { id: 'rc-33', side: 'left', startCh: 2250, endCh: 2263, uOffset: -5.62 }, // ③ 13.8m-紅
  // Plan 6
  { id: 'rc-34', side: 'left', startCh: 2328, endCh: 2340, uOffset: -5.62 }, // ③ 13.3m-紅
  { id: 'rc-35', side: 'left', startCh: 2353, endCh: 2365, uOffset: -5.62 }, // ③ 12.7m-紅
  { id: 'rc-36', side: 'right', startCh: 2336, endCh: 2356, uOffset: 4.96 }, // ③ 20.5m-紅
  // Plan 7
  { id: 'rc-37', side: 'left', startCh: 2542, endCh: 2557, uOffset: -5.62 }, // ③ 16.2m-紅
  { id: 'rc-38', side: 'right', startCh: 2548, endCh: 2563, uOffset: 4.96 }, // ③ 15.5m-紅
  { id: 'rc-39', side: 'left', startCh: 2573, endCh: 2590, uOffset: -5.62 }, // ③ 17.6m-紅
  { id: 'rc-40', side: 'right', startCh: 2578, endCh: 2592, uOffset: 4.96 }, // ③ 16.3m-紅
  // Plan 9-10
  { id: 'rc-41', side: 'left', startCh: 2748, endCh: 2763, uOffset: -5.62 }, // ③ 16.1m-紅
  { id: 'rc-42', side: 'right', startCh: 2742, endCh: 2756, uOffset: 4.96 }, // ③ 27.3m-紅
  { id: 'rc-43', side: 'right', startCh: 2771, endCh: 2784, uOffset: 4.96 }, // ③ 14.7m-紅
  { id: 'rc-44', side: 'left', startCh: 2902.0, endCh: 2913.8, uOffset: -5.70 }, // ③ 11.8m-紅 (沿東側緣石)
  { id: 'rc-45', side: 'right', startCh: 2900.5, endCh: 2913.8, uOffset: 4.96 }, // ③ 13.3m-紅 (沿西側標線人行道內緣)
];

/**
 * 機車停車格 (Motorcycle Parking Bays) transcribed 1-for-1 from Plans (1)–(9),
 * seated neatly in the shoulders between ① white edge line (±3.85m) and curb/green walkway!
 */
export const MOTO_PARKING_BAYS: MotoParkingBay[] = [
  // Plan 1
  { id: 'mp-1', side: 'right', startCh: 1644, endCh: 1658, slotCount: 14, uCenter: 4.46 },
  { id: 'mp-2', side: 'left', startCh: 1692, endCh: 1706, slotCount: 14, uCenter: -4.75 },
  { id: 'mp-3', side: 'right', startCh: 1708, endCh: 1718, slotCount: 10, uCenter: 4.46 },
  // Plan 3
  { id: 'mp-4', side: 'right', startCh: 1954, endCh: 1958, slotCount: 3, uCenter: 4.46 },
  { id: 'mp-5', side: 'left', startCh: 1978, endCh: 1998, slotCount: 20, uCenter: -4.75 },
  { id: 'mp-6', side: 'right', startCh: 2004, endCh: 2013, slotCount: 9, uCenter: 4.46 },
  // Plan 4
  { id: 'mp-7', side: 'left', startCh: 2068, endCh: 2078, slotCount: 10, uCenter: -4.75 },
  { id: 'mp-8', side: 'right', startCh: 2088, endCh: 2098, slotCount: 10, uCenter: 4.46 },
  { id: 'mp-9', side: 'left', startCh: 2150, endCh: 2158, slotCount: 7, uCenter: -4.75 },
  // Plan 5
  { id: 'mp-10', side: 'right', startCh: 2274, endCh: 2279, slotCount: 5, uCenter: 4.46 },
  { id: 'mp-11', side: 'left', startCh: 2290, endCh: 2300, slotCount: 10, uCenter: -4.75 },
  { id: 'mp-12', side: 'right', startCh: 2299, endCh: 2309, slotCount: 10, uCenter: 4.46 },
  // Plan 6 (both sides 50 slots)
  { id: 'mp-13', side: 'left', startCh: 2374, endCh: 2426, slotCount: 50, uCenter: -4.75 },
  { id: 'mp-14', side: 'right', startCh: 2374, endCh: 2426, slotCount: 50, uCenter: 4.46 },
  // Plan 7
  { id: 'mp-15', side: 'left', startCh: 2484, endCh: 2494, slotCount: 10, uCenter: -4.75 },
  { id: 'mp-16', side: 'right', startCh: 2484, endCh: 2494, slotCount: 10, uCenter: 4.46 },
  { id: 'mp-17', side: 'left', startCh: 2592, endCh: 2602, slotCount: 10, uCenter: -4.75 },
  { id: 'mp-18', side: 'right', startCh: 2592, endCh: 2602, slotCount: 10, uCenter: 4.46 },
  // Plan 8
  { id: 'mp-19', side: 'left', startCh: 2612, endCh: 2622, slotCount: 10, uCenter: -4.75 },
  { id: 'mp-20', side: 'right', startCh: 2612, endCh: 2622, slotCount: 10, uCenter: 4.46 },
  { id: 'mp-21', side: 'left', startCh: 2628, endCh: 2648, slotCount: 20, uCenter: -4.75 },
  { id: 'mp-22', side: 'right', startCh: 2628, endCh: 2648, slotCount: 20, uCenter: 4.46 },
  { id: 'mp-23', side: 'left', startCh: 2668, endCh: 2688, slotCount: 20, uCenter: -4.75 },
  { id: 'mp-24', side: 'right', startCh: 2668, endCh: 2688, slotCount: 20, uCenter: 4.46 },
  // Plan 9
  { id: 'mp-25', side: 'left', startCh: 2804, endCh: 2824, slotCount: 20, uCenter: -4.75 },
  { id: 'mp-26', side: 'right', startCh: 2804, endCh: 2824, slotCount: 20, uCenter: 4.46 },
];

/**
 * ⑥ Visual Speed Reduction Bars (視覺化減速標線) transcribed strictly from Plans (1)–(9) callouts (⑥ 計N個).
 * Painted along both edges of the target 3.5m lane (±0.6m & ±3.6m from CL).
 */
export const SPEED_REDUCTION_RUNS: Array<{
  id: string;
  startCh: number;
  endCh: number;
  laneU: number;
  step: number;
}> = [
  // Plan 1: ⑥ 計44個 (left 1k+636~1k+680), ⑥ 計36個 (right 1k+685~1k+721)
  { id: 'sr-1', startCh: 1636, endCh: 1680, laneU: -2.1, step: 2.0 },
  { id: 'sr-2', startCh: 1685, endCh: 1721, laneU: 2.1, step: 2.0 },
  // Plan 2: ⑥ 計10個 (right 1k+769~1k+779), ⑥ 計8個 (left 1k+817~1k+825)
  { id: 'sr-3', startCh: 1769, endCh: 1779, laneU: 2.1, step: 2.2 },
  { id: 'sr-4', startCh: 1817, endCh: 1825, laneU: -2.1, step: 2.2 },
  // Plan 3: ⑥ 計14個 (left 1k+950~1k+964), ⑥ 計22個 (right 2k+000~2k+022)
  { id: 'sr-5', startCh: 1950, endCh: 1964, laneU: -2.1, step: 2.1 },
  { id: 'sr-6', startCh: 2000, endCh: 2022, laneU: 2.1, step: 2.0 },
  // Plan 4: ⑥ 計14個 (left 2k+068~2k+082), ⑥ 計14個 (right 2k+096~2k+110), ⑥ 計34個 (left 2k+136~2k+170)
  { id: 'sr-7', startCh: 2068, endCh: 2082, laneU: -2.1, step: 2.1 },
  { id: 'sr-8', startCh: 2096, endCh: 2110, laneU: 2.1, step: 2.1 },
  { id: 'sr-9', startCh: 2136, endCh: 2170, laneU: -2.1, step: 2.0 },
  // Plan 5: ⑥ 計20個 (right 2k+198~2k+218), ⑥ 計24個 (left 2k+250~2k+274)
  { id: 'sr-10', startCh: 2198, endCh: 2218, laneU: 2.1, step: 2.0 },
  { id: 'sr-11', startCh: 2250, endCh: 2274, laneU: -2.1, step: 2.0 },
  // Plan 6: ⑥ 計40個 (left 2k+360~2k+400)
  { id: 'sr-12', startCh: 2360, endCh: 2400, laneU: -2.1, step: 2.0 },
  // Plan 7: ⑥ 計50個 (right 2k+468~2k+518), ⑥ 計40個 (left 2k+582~2k+622)
  { id: 'sr-13', startCh: 2468, endCh: 2518, laneU: 2.1, step: 2.0 },
  { id: 'sr-14', startCh: 2582, endCh: 2622, laneU: -2.1, step: 2.0 },
  // Plan 8: ⑥ 計44個 (right 2k+710~2k+754, crossing Bridge #4)
  { id: 'sr-15', startCh: 2710, endCh: 2754, laneU: 2.1, step: 2.0 },
  // Plan 9: ⑥ 計44個 (left 2k+774~2k+818)
  { id: 'sr-16', startCh: 2774, endCh: 2818, laneU: -2.1, step: 2.0 },
];

/**
 * ⑫ Directional Arrows (straight, straight-left, straight-right, left),
 * ⑲ Centerline T/+ Junction Symbols (u = 0 inside junction openings!),
 * ⑬ Full-Carriageway Yellow Grids (1k+803 金滿意社區大門 & 2k+764 四段435巷口),
 * ⑱ 6 Bus Stop Bays (3 pairs on Plans 2, 4–5, 7),
 * ⑨ Dual Motorcycle Waiting Zones & ㉓ Hook-Turn Box (Plan 10).
 */
export const PAVEMENT_SYMBOLS: PavementSymbolItem[] = [
  // === Plan 1 (1k+625 ~ 1k+760) ===
  { id: 'sym-1628-j', kind: 'junction_T_right', chainage: 1628, uOffset: 0, dirSign: 1, label: '⑲ 234巷岔路標線' },
  { id: 'sym-1635-n', kind: 'arrow_straight_left', chainage: 1635, uOffset: -2.1, dirSign: -1, label: '⑫ 北向直行左轉 (234巷前)' },
  { id: 'sym-1725-s', kind: 'arrow_straight_right', chainage: 1724, uOffset: 2.1, dirSign: 1, label: '⑫ 南向直行右轉 (278巷前)' },
  { id: 'sym-1732-j', kind: 'junction_T_right', chainage: 1732.3, uOffset: 0, dirSign: 1, label: '⑲ 278巷岔路標線' },
  { id: 'sym-1741-n', kind: 'arrow_straight_left', chainage: 1742, uOffset: -2.1, dirSign: -1, label: '⑫ 北向直行左轉 (278巷前)' },
  { id: 'sym-1754-s', kind: 'arrow_straight_right', chainage: 1754, uOffset: 2.1, dirSign: 1, label: '⑫ 南向直行右轉 (290巷前)' },
  { id: 'sym-1763-j', kind: 'junction_T_right', chainage: 1763.3, uOffset: 0, dirSign: 1, label: '⑲ 290巷岔路標線' },

  // === Plan 2 (1k+760 ~ 1k+900, 金滿意社區 / 304巷 / 公車停靠區) ===
  { id: 'sym-1772-n', kind: 'arrow_straight_left', chainage: 1772, uOffset: -2.1, dirSign: -1, label: '⑫ 北向直行左轉 (290巷前)' },
  { id: 'sym-1782-s', kind: 'arrow_straight_right', chainage: 1782, uOffset: 2.1, dirSign: 1, label: '⑫ 南向直行右轉 (1k+790 行穿線前)' },
  { id: 'sym-1803-grid', kind: 'yellow_grid', chainage: 1803, uOffset: 0, dirSign: 1, width: 7.5, length: 10.5, label: '⑬ 41.7m+135.2m-黃 網狀線 (金滿意社區大門/304巷口)' },
  { id: 'sym-1814-n', kind: 'arrow_straight_left', chainage: 1814, uOffset: -2.1, dirSign: -1, label: '⑫ 北向直行左轉 (304巷前)' },
  { id: 'sym-1823-s', kind: 'arrow_straight_right', chainage: 1823, uOffset: 2.1, dirSign: 1, label: '⑫ 南向直行右轉 (316巷前)' },
  { id: 'sym-1832-j', kind: 'junction_T_right', chainage: 1832.4, uOffset: 0, dirSign: 1, label: '⑲ 316巷岔路標線' },
  { id: 'sym-1848-busL', kind: 'legend_bus', chainage: 1850, uOffset: -4.75, dirSign: -1, width: 1.85, length: 15.0, label: '⑱ 公車停靠區 (1k+850 東側)' },
  { id: 'sym-1848-busR', kind: 'legend_bus', chainage: 1850, uOffset: 4.45, dirSign: 1, width: 1.5, length: 15.0, label: '⑱ 公車停靠區 (1k+850 西側)' },
  { id: 'sym-1858-s', kind: 'arrow_straight_right', chainage: 1858, uOffset: 2.1, dirSign: 1, label: '⑫ 南向直行右轉 (328巷前)' },
  { id: 'sym-1867-j', kind: 'junction_T_right', chainage: 1867.1, uOffset: 0, dirSign: 1, label: '⑲ 328巷岔路標線' },
  { id: 'sym-1877-n', kind: 'arrow_straight_left', chainage: 1877, uOffset: -2.1, dirSign: -1, label: '⑫ 北向直行左轉 (328巷前)' },
  { id: 'sym-1895-s', kind: 'arrow_straight_right', chainage: 1895, uOffset: 2.1, dirSign: 1, label: '⑫ 南向直行右轉 (340巷前)' },
  { id: 'sym-1904-j', kind: 'junction_T_right', chainage: 1904.5, uOffset: 0, dirSign: 1, label: '⑲ 340巷岔路標線' },

  // === Plan 3 (1k+900 ~ 2k+040, 355/352巷十字路口 / 392巷) ===
  { id: 'sym-1914-n', kind: 'arrow_straight_left', chainage: 1914, uOffset: -2.1, dirSign: -1, label: '⑫ 北向直行左轉 (340巷前)' },
  { id: 'sym-1927-s', kind: 'arrow_straight_right', chainage: 1927, uOffset: 2.1, dirSign: 1, label: '⑫ 南向直行右轉 (355/352巷前)' },
  { id: 'sym-1937-j', kind: 'junction_cross', chainage: 1936.8, uOffset: 0, dirSign: 1, label: '⑲ 355/352巷十字岔路標線' },
  { id: 'sym-1946-n', kind: 'arrow_straight_left', chainage: 1946, uOffset: -2.1, dirSign: -1, label: '⑫ 北向直行左轉 (355/352巷前)' },
  { id: 'sym-2023-s', kind: 'arrow_straight_right', chainage: 2023, uOffset: 2.1, dirSign: 1, label: '⑫ 南向直行右轉 (392巷前)' },
  { id: 'sym-2032-j', kind: 'junction_T_right', chainage: 2032.4, uOffset: 0, dirSign: 1, label: '⑲ 392巷岔路標線' },

  // === Plan 4 (2k+040 ~ 2k+180, 2k+054農路 / 430巷 / 公車停靠區) ===
  { id: 'sym-2043-n', kind: 'arrow_straight_left', chainage: 2043, uOffset: -2.1, dirSign: -1, label: '⑫ 北向直行左轉 (392巷前)' },
  { id: 'sym-2053-j', kind: 'junction_T_left', chainage: 2053.6, uOffset: 0, dirSign: 1, label: '⑲ 2k+054東側農路岔路標線' },
  { id: 'sym-2062-n', kind: 'arrow_straight_right', chainage: 2062, uOffset: -2.1, dirSign: -1, label: '⑫ 北向直行右轉 (2k+054農路前)' },
  { id: 'sym-2111-s', kind: 'arrow_straight_right', chainage: 2111, uOffset: 2.1, dirSign: 1, label: '⑫ 南向直行右轉 (430巷前)' },
  { id: 'sym-2121-j', kind: 'junction_cross', chainage: 2121.1, uOffset: 0, dirSign: 1, label: '⑲ 430/425巷十字岔路標線' },
  { id: 'sym-2131-n', kind: 'arrow_straight_left', chainage: 2131, uOffset: -2.1, dirSign: -1, label: '⑫ 北向直行左轉 (430巷前)' },
  { id: 'sym-2185-busL', kind: 'legend_bus', chainage: 2183, uOffset: -4.75, dirSign: -1, width: 1.85, length: 15.0, label: '⑱ 公車停靠區 (2k+183 東側)' },
  { id: 'sym-2190-busR', kind: 'legend_bus', chainage: 2190, uOffset: 4.45, dirSign: 1, width: 1.5, length: 15.0, label: '⑱ 公車停靠區 (2k+190 西側)' },

  // === Plan 5–6 (2k+180 ~ 2k+460, 480巷 / 三號橋 / 580巷) ===
  { id: 'sym-2219-s', kind: 'arrow_straight_right', chainage: 2219, uOffset: 2.1, dirSign: 1, label: '⑫ 南向直行右轉 (480巷前)' },
  { id: 'sym-2249-n', kind: 'arrow_straight_right', chainage: 2249, uOffset: -2.1, dirSign: -1, label: '⑫ 北向直行右轉 (三號橋南)' },
  { id: 'sym-2337-s', kind: 'arrow_straight_left', chainage: 2337, uOffset: 2.1, dirSign: 1, label: '⑫ 南向直行左轉 (580巷前)' },
  { id: 'sym-2346-j', kind: 'junction_T_left', chainage: 2346.5, uOffset: 0, dirSign: 1, label: '⑲ 580巷岔路標線' },
  { id: 'sym-2356-n', kind: 'arrow_straight_right', chainage: 2356, uOffset: -2.1, dirSign: -1, label: '⑫ 北向直行右轉 (580巷前)' },

  // === Plan 7–8 (2k+460 ~ 2k+740, 公車停靠區 / 478巷 / 四號橋) ===
  { id: 'sym-2524-busL', kind: 'legend_bus', chainage: 2524, uOffset: -4.75, dirSign: -1, width: 1.85, length: 15.0, label: '⑱ 公車停靠區 (2k+524 東側)' },
  { id: 'sym-2534-busR', kind: 'legend_bus', chainage: 2534, uOffset: 4.45, dirSign: 1, width: 1.5, length: 15.0, label: '⑱ 公車停靠區 (2k+534 西側)' },
  { id: 'sym-2555-s', kind: 'arrow_straight_left', chainage: 2555, uOffset: 2.1, dirSign: 1, label: '⑫ 南向直行左轉 (478巷前)' },
  { id: 'sym-2565-j1', kind: 'junction_T_left', chainage: 2565.0, uOffset: 0, dirSign: 1, label: '⑲ 478巷岔路標線' },
  { id: 'sym-2571-j2', kind: 'junction_T_right', chainage: 2571.3, uOffset: 0, dirSign: 1, label: '⑲ 2k+571西側岔路標線' },
  { id: 'sym-2582-n', kind: 'arrow_straight_right', chainage: 2582, uOffset: -2.1, dirSign: -1, label: '⑫ 北向直行右轉 (478巷前)' },

  // === Plan 9–10 (2k+740 ~ 2k+925.5, 435巷網狀線 & 台31線高鐵南路七段口 — 依 T-1-05 平面圖(9)(10)精準配置) ===
  { id: 'sym-2753-s', kind: 'arrow_straight_right', chainage: 2753, uOffset: 2.1, dirSign: 1, label: '⑫ 南向直行右轉 (435巷前)' },
  { id: 'sym-2764-grid', kind: 'yellow_grid', chainage: 2763.5, uOffset: 0, dirSign: 1, width: 7.5, length: 8.4, label: '⑬ 27.3m+45.2m-黃 網狀線 (435巷口)' },
  { id: 'sym-2774-n', kind: 'arrow_straight_left', chainage: 2774, uOffset: -2.1, dirSign: -1, label: '⑫ 北向直行左轉 (435巷前)' },
  // Plan 9: ⑫ 計1個 (3-way arrow at 2k+830 right before ⑩ 0.5m*28 lane split)
  { id: 'sym-2830-s', kind: 'arrow_all', chainage: 2830, uOffset: 2.1, dirSign: 1, width: 2.35, length: 4.8, label: '⑫ 計1個 三向指向線 (2k+830 車道展開前)' },
  // Exact T-1-05 cross-section (2k+860 ~ 2k+914): 3.6m Northbound (-5.58~-2.02) | 2.8m Left-Turn (-2.02~+0.76) | 4.4m Straight/Right (+0.76~+5.05)
  // Row 0 (2k+861, Plan 9 entry of dual southbound lanes): ↰ + ↑ + ↱
  { id: 'sym-2861-l', kind: 'arrow_left', chainage: 2861, uOffset: -0.63, dirSign: 1, width: 1.55, length: 4.6, label: '⑫ 左轉專用道指向線 (2k+861)' },
  { id: 'sym-2861-s', kind: 'arrow_straight', chainage: 2861, uOffset: 2.05, dirSign: 1, width: 1.45, length: 4.6, label: '⑫ 直行指向線 (2k+861)' },
  { id: 'sym-2861-r', kind: 'arrow_right', chainage: 2861, uOffset: 3.65, dirSign: 1, width: 1.55, length: 4.6, label: '⑫ 右轉指向線 (2k+861)' },
  // Row 1 & Row 2 (2k+891 & 2k+904.5, Plan 10 inside Match Line: ⑫ 計6個 = 2 rows × [↰, ↑, ↱])
  { id: 'sym-2891-l', kind: 'arrow_left', chainage: 2891, uOffset: -0.63, dirSign: 1, width: 1.55, length: 4.6, label: '⑫ 左轉專用道指向線 #1 (2k+891)' },
  { id: 'sym-2891-s', kind: 'arrow_straight', chainage: 2891, uOffset: 2.05, dirSign: 1, width: 1.45, length: 4.6, label: '⑫ 直行指向線 #1 (2k+891)' },
  { id: 'sym-2891-r', kind: 'arrow_right', chainage: 2891, uOffset: 3.65, dirSign: 1, width: 1.55, length: 4.6, label: '⑫ 右轉指向線 #1 (2k+891)' },
  { id: 'sym-2904-l', kind: 'arrow_left', chainage: 2904.5, uOffset: -0.63, dirSign: 1, width: 1.55, length: 4.6, label: '⑫ 左轉專用道指向線 #2 (2k+904.5)' },
  { id: 'sym-2904-s', kind: 'arrow_straight', chainage: 2904.5, uOffset: 2.05, dirSign: 1, width: 1.45, length: 4.6, label: '⑫ 直行指向線 #2 (2k+904.5)' },
  { id: 'sym-2904-r', kind: 'arrow_right', chainage: 2904.5, uOffset: 3.65, dirSign: 1, width: 1.55, length: 4.6, label: '⑫ 右轉指向線 #2 (2k+904.5)' },
  // Plan 10 Northbound exiting lane (3.5m): NO directional arrows — only ⑪ 計1個 white "50" speed legend at 2k+911.5!
  { id: 'sym-2911-50', kind: 'legend_50', chainage: 2911.5, uOffset: -3.80, dirSign: -1, width: 1.6, length: 3.1, label: '⑪ 計1個 速限 50 標字 (北向車道 2k+911.5)' },
  // Dual ⑨ 計2處 Motorcycle Waiting Zones flush behind ④ 7.3m stop line (2k+908.8 ~ 2k+913.8)
  { id: 'sym-2911-mw1', kind: 'moto_wait_zone', chainage: 2911.3, uOffset: -0.63, dirSign: 1, width: 2.52, length: 5.0, label: '⑨ 機慢車停等區 (2.8m 左轉專用道)' },
  { id: 'sym-2911-mw2', kind: 'moto_wait_zone_wide', chainage: 2911.3, uOffset: 2.90, dirSign: 1, width: 4.02, length: 5.0, label: '⑨ 機慢車停等區 (4.4m 直行右轉道)' },
  // ㉓ 計1處 Motorcycle Left-Turn Hook-Turn Box on West/Southbound side outside bike lane & crosswalk (2k+923.6)
  { id: 'sym-2923-ltb', kind: 'left_turn_box', chainage: 2923.6, uOffset: 2.90, dirSign: 1, width: 3.5, length: 2.1, label: '㉓ 計1處 機車左轉待轉區 (高鐵南路七段口西側)' },
];

/**
 * 回復型警示桿 (Flexible Yellow/Orange Reflective Bollards @ 1m spacing, Sheet T-2-07)
 * Placed along the right-side white corner channelization islands & bulb-outs strictly per Plans (1)–(10)!
 */
export const FLEXIBLE_BOLLARD_RUNS: FlexibleBollardRun[] = [
  { id: 'fb-1', startCh: 1636, endCh: 1641, uOffset: 4.55, count: 6, sheetRef: 'T-1-01 (計6支)' },
  { id: 'fb-2', startCh: 1718, endCh: 1725, uOffset: 4.55, count: 8, sheetRef: 'T-1-01 (計18支)' },
  { id: 'fb-3', startCh: 1740, endCh: 1746, uOffset: 4.55, count: 7, sheetRef: 'T-1-01' },
  { id: 'fb-4', startCh: 1855, endCh: 1861, uOffset: 4.55, count: 7, sheetRef: 'T-1-01 (計33支)' },
  { id: 'fb-5', startCh: 1874, endCh: 1880, uOffset: 4.55, count: 7, sheetRef: 'T-1-01' },
  { id: 'fb-6', startCh: 1943, endCh: 1951, uOffset: 4.55, count: 9, sheetRef: 'T-1-02 (計20支)' },
  { id: 'fb-7', startCh: 2129, endCh: 2140, uOffset: 4.55, count: 12, sheetRef: 'T-1-02 (計14支)' },
  { id: 'fb-8', startCh: 2214, endCh: 2221, uOffset: 4.55, count: 8, sheetRef: 'T-1-03 (計8支)' },
  { id: 'fb-9', startCh: 2314, endCh: 2321, uOffset: 4.55, count: 8, sheetRef: 'T-1-03 (計8支)' },
  { id: 'fb-10', startCh: 2554, endCh: 2563, uOffset: 4.55, count: 10, sheetRef: 'T-1-04 (計10支)' },
  { id: 'fb-11', startCh: 2653, endCh: 2660, uOffset: 4.55, count: 8, sheetRef: 'T-1-04 (計8支)' },
  { id: 'fb-12', startCh: 2772, endCh: 2781, uOffset: 4.55, count: 10, sheetRef: 'T-1-05 (計10支)' },
  { id: 'fb-13', startCh: 2921.6, endCh: 2924.8, uOffset: 5.95, endUOffset: 7.75, count: 5, sheetRef: 'T-1-05 (西南轉角緣石 計5支)' },
];

interface SignSeed {
  id: string;
  kind: TrafficSignKind;
  code: string;
  label: string;
  detail: string;
  side: 'left' | 'right';
  chainage: number;
  faceDirSign: 1 | -1 | 0;
  sheetRef: string;
}

const SIGN_SEEDS: SignSeed[] = [
  // D80 Stainless Convex Mirrors (D80不鏽鋼反射鏡組, Sheet T-2-08)
  { id: 'sign-m1', kind: 'mirror_D80', code: 'D80', label: 'D80 不鏽鋼反射鏡 (278巷口)', detail: 'Ø80cm SUS304 球面鏡 R=3000mm · 橙色帽簷 · Ø76mm 鍍鋅柱', side: 'left', chainage: 1734, faceDirSign: 0, sheetRef: 'T-1-01 / T-2-08' },
  { id: 'sign-m2', kind: 'mirror_D80', code: 'D80', label: 'D80 不鏽鋼反射鏡 (290巷口)', detail: 'Ø80cm SUS304 球面鏡 R=3000mm · 橙色帽簷 · Ø76mm 鍍鋅柱', side: 'left', chainage: 1764, faceDirSign: 0, sheetRef: 'T-1-01 / T-2-08' },
  { id: 'sign-m3', kind: 'mirror_D80', code: 'D80', label: 'D80 不鏽鋼反射鏡 (金滿意社區口)', detail: 'Ø80cm SUS304 球面鏡 · 雙面組設', side: 'left', chainage: 1802, faceDirSign: 0, sheetRef: 'T-1-01 / T-2-08' },
  { id: 'sign-m4', kind: 'mirror_D80', code: 'D80', label: 'D80 不鏽鋼反射鏡 (316巷口)', detail: 'Ø80cm SUS304 球面鏡 · 雙面組設', side: 'left', chainage: 1835, faceDirSign: 0, sheetRef: 'T-1-01 / T-2-08' },
  { id: 'sign-m5', kind: 'mirror_D80', code: 'D80', label: 'D80 不鏽鋼反射鏡 (328巷口)', detail: 'Ø80cm SUS304 球面鏡 · 雙面組設', side: 'left', chainage: 1868, faceDirSign: 0, sheetRef: 'T-1-01 / T-2-08' },
  { id: 'sign-m6', kind: 'mirror_D80', code: 'D80', label: 'D80 不鏽鋼反射鏡 (340巷口)', detail: 'Ø80cm SUS304 球面鏡 · 雙面組設', side: 'left', chainage: 1906, faceDirSign: 0, sheetRef: 'T-1-02 / T-2-08' },
  { id: 'sign-m7', kind: 'mirror_D80', code: 'D80', label: 'D80 不鏽鋼反射鏡 (392巷口)', detail: 'Ø80cm SUS304 球面鏡 · 雙面組設', side: 'left', chainage: 2031, faceDirSign: 0, sheetRef: 'T-1-02 / T-2-08' },
  { id: 'sign-m8', kind: 'mirror_D80', code: 'D80', label: 'D80 不鏽鋼反射鏡 (三號橋北480巷口)', detail: 'Ø80cm SUS304 球面鏡 · 雙面組設', side: 'left', chainage: 2226, faceDirSign: 0, sheetRef: 'T-1-03 / T-2-08' },
  { id: 'sign-m9', kind: 'mirror_D80', code: 'D80', label: 'D80 不鏽鋼反射鏡 (三號橋南側)', detail: 'Ø80cm SUS304 球面鏡 · 雙面組設', side: 'right', chainage: 2249, faceDirSign: 0, sheetRef: 'T-1-03 / T-2-08' },
  { id: 'sign-m10', kind: 'mirror_D80', code: 'D80', label: 'D80 不鏽鋼反射鏡 (478巷口北)', detail: 'Ø80cm SUS304 球面鏡 · 雙面組設', side: 'left', chainage: 2574, faceDirSign: 0, sheetRef: 'T-1-04 / T-2-08' },
  { id: 'sign-m11', kind: 'mirror_D80', code: 'D80', label: 'D80 不鏽鋼反射鏡 (478巷口南)', detail: 'Ø80cm SUS304 球面鏡 · 雙面組設', side: 'right', chainage: 2562, faceDirSign: 0, sheetRef: 'T-1-04 / T-2-08' },
  { id: 'sign-m12', kind: 'mirror_D80', code: 'D80', label: 'D80 不鏽鋼反射鏡 (435巷口)', detail: 'Ø80cm SUS304 球面鏡 · 雙面組設', side: 'left', chainage: 2768, faceDirSign: 0, sheetRef: 'T-1-05 / T-2-08' },

  // Alley Nameplates (巷道路名牌, Taoyuan Green Street Sign, Sheet T-2-07)
  { id: 'sign-an1', kind: 'alley_nameplate', code: '路名牌', label: '中華南路二段234巷', detail: '桃園市綠底白字雙面巷道路名標誌牌 (含桿與基礎)', side: 'right', chainage: 1636, faceDirSign: 1, sheetRef: 'T-1-01 / T-2-07' },
  { id: 'sign-an2', kind: 'alley_nameplate', code: '路名牌', label: '中華南路二段278巷', detail: '桃園市綠底白字雙面巷道路名標誌牌 (含桿與基礎)', side: 'right', chainage: 1725, faceDirSign: 1, sheetRef: 'T-1-01 / T-2-07' },
  { id: 'sign-an3', kind: 'alley_nameplate', code: '路名牌', label: '中華南路二段304巷', detail: '桃園市綠底白字雙面巷道路名標誌牌 (含桿與基礎)', side: 'right', chainage: 1793, faceDirSign: 1, sheetRef: 'T-1-01 / T-2-07' },
  { id: 'sign-an4', kind: 'alley_nameplate', code: '路名牌', label: '中華南路二段316巷', detail: '桃園市綠底白字雙面巷道路名標誌牌 (含桿與基礎)', side: 'right', chainage: 1826, faceDirSign: 1, sheetRef: 'T-1-01 / T-2-07' },
  { id: 'sign-an5', kind: 'alley_nameplate', code: '路名牌', label: '中華南路二段340巷', detail: '桃園市綠底白字雙面巷道路名標誌牌 (含桿與基礎)', side: 'right', chainage: 1898, faceDirSign: 1, sheetRef: 'T-1-01 / T-2-07' },
  { id: 'sign-an6', kind: 'alley_nameplate', code: '路名牌', label: '中華南路二段355巷', detail: '桃園市綠底白字雙面巷道路名標誌牌 (含桿與基礎)', side: 'left', chainage: 1930, faceDirSign: -1, sheetRef: 'T-1-02 / T-2-07' },
  { id: 'sign-an7', kind: 'alley_nameplate', code: '路名牌', label: '中華南路二段392巷', detail: '桃園市綠底白字雙面巷道路名標誌牌 (含桿與基礎)', side: 'right', chainage: 2025, faceDirSign: 1, sheetRef: 'T-1-02 / T-2-07' },
  { id: 'sign-an8', kind: 'alley_nameplate', code: '路名牌', label: '中華南路二段430巷', detail: '桃園市綠底白字雙面巷道路名標誌牌 (含桿與基礎)', side: 'right', chainage: 2113, faceDirSign: 1, sheetRef: 'T-1-02 / T-2-07' },
  { id: 'sign-an9', kind: 'alley_nameplate', code: '路名牌', label: '圳禾路', detail: '桃園市綠底白字雙面巷道路名標誌牌 (含桿與基礎)', side: 'left', chainage: 2230, faceDirSign: -1, sheetRef: 'T-1-03 / T-2-07' },
  { id: 'sign-an10', kind: 'alley_nameplate', code: '路名牌', label: '楊新路四段580巷', detail: '桃園市綠底白字雙面巷道路名標誌牌 (含桿與基礎)', side: 'left', chainage: 2354, faceDirSign: -1, sheetRef: 'T-1-03 / T-2-07' },
  { id: 'sign-an11', kind: 'alley_nameplate', code: '路名牌', label: '楊新路四段478巷', detail: '桃園市綠底白字雙面巷道路名標誌牌 (含桿與基礎)', side: 'left', chainage: 2557, faceDirSign: -1, sheetRef: 'T-1-04 / T-2-07' },
  { id: 'sign-an12', kind: 'alley_nameplate', code: '路名牌', label: '楊新路四段435巷', detail: '桃園市綠底白字雙面巷道路名標誌牌 (含桿與基礎)', side: 'right', chainage: 2755, faceDirSign: 1, sheetRef: 'T-1-05 / T-2-07' },

  // Warning, Speed Limit & Direction Signs (Sheets T-2-04 ~ T-2-06)
  { id: 'sign-w1', kind: 'speed_50', code: '限5', label: '最高速限 50 標誌 (起點南向)', detail: 'Ø65cm 圓形紅邊白底 50 · D2.5" 鍍鋅鋼管 H≥2.1m', side: 'right', chainage: 1650, faceDirSign: 1, sheetRef: 'T-1-01 / T-2-04' },
  { id: 'sign-w2', kind: 'warn_pedestrian', code: '警34', label: '當心行人警告標誌 (1k+770 南向)', detail: '90cm 正三角形紅邊白底 · 含「當心行人」附牌', side: 'right', chainage: 1770, faceDirSign: 1, sheetRef: 'T-1-01 / T-2-04' },
  { id: 'sign-w3', kind: 'warn_pedestrian', code: '警34', label: '當心行人警告標誌 (1k+828 北向)', detail: '90cm 正三角形紅邊白底 · 含「當心行人」附牌', side: 'left', chainage: 1828, faceDirSign: -1, sheetRef: 'T-1-01 / T-2-04' },
  { id: 'sign-w4', kind: 'warn_right_junction', code: '警13', label: '右岔路警告標誌 (1k+738)', detail: '90cm 正三角形紅邊 · 前有岔路附牌', side: 'left', chainage: 1738, faceDirSign: -1, sheetRef: 'T-1-01 / T-2-04' },
  { id: 'sign-w5', kind: 'warn_cross_junction', code: '警11', label: '岔路警告標誌 (2k+085)', detail: '90cm 正三角形紅邊 · 十字路口警告', side: 'right', chainage: 2085, faceDirSign: 1, sheetRef: 'T-1-02 / T-2-04' },
  { id: 'sign-w6', kind: 'warn_cross_junction', code: '警11', label: '岔路警告標誌 (2k+152)', detail: '90cm 正三角形紅邊 · 十字路口警告', side: 'left', chainage: 2152, faceDirSign: -1, sheetRef: 'T-1-02 / T-2-04' },
  { id: 'sign-w7', kind: 'chevron_guide', code: '輔2', label: '安全方向導引標誌 (R=360彎道 #1)', detail: '60×75cm 螢光黃黑箭頭導引牌 · 彎道外側導引', side: 'left', chainage: 2108, faceDirSign: -1, sheetRef: 'T-1-02 / T-2-05' },
  { id: 'sign-w8', kind: 'chevron_guide', code: '輔2', label: '安全方向導引標誌 (R=360彎道 #2)', detail: '60×75cm 螢光黃黑箭頭導引牌 · 彎道外側導引', side: 'left', chainage: 2138, faceDirSign: -1, sheetRef: 'T-1-02 / T-2-05' },
  { id: 'sign-w9', kind: 'warn_right_curve', code: '警1', label: '右彎警告標誌 (2k+006)', detail: '90cm 正三角形紅邊 · 彎道預告', side: 'right', chainage: 2006, faceDirSign: 1, sheetRef: 'T-1-02 / T-2-04' },
  { id: 'sign-w10', kind: 'warn_left_junction', code: '警14', label: '左岔路警告標誌 (三號橋南 2k+312)', detail: '90cm 正三角形紅邊 · 前有岔路', side: 'left', chainage: 2312, faceDirSign: -1, sheetRef: 'T-1-03 / T-2-04' },
  { id: 'sign-w11', kind: 'direction_board', code: '指21', label: '地名方向指示標誌牌 (指21 東側)', detail: '雙管柱大型綠底地名指示牌 · 原位保留以緣石包覆', side: 'left', chainage: 2442, faceDirSign: -1, sheetRef: 'T-1-03 / T-2-06' },
  { id: 'sign-w12', kind: 'warn_left_junction', code: '警14', label: '左岔路警告標誌 (2k+458)', detail: '90cm 正三角形紅邊 · 配合道路拓寬靠外側遷移', side: 'right', chainage: 2458, faceDirSign: 1, sheetRef: 'T-1-04 / T-2-04' },
  { id: 'sign-w13', kind: 'direction_board', code: '指23', label: '地名里程指示標誌牌 (指23 北向)', detail: '雙管柱綠底里程指示牌 · 原位保留', side: 'left', chainage: 2494, faceDirSign: -1, sheetRef: 'T-1-04 / T-2-06' },
  { id: 'sign-w14', kind: 'direction_board', code: '指23', label: '地名里程指示標誌牌 (指23 南向)', detail: '雙管柱綠底里程指示牌 · 原位保留', side: 'right', chainage: 2546, faceDirSign: 1, sheetRef: 'T-1-04 / T-2-06' },
  { id: 'sign-w15', kind: 'warn_cross_junction', code: '警11', label: '岔路警告標誌 (478巷北向 2k+592)', detail: '90cm 正三角形紅邊 · 十字路口警告', side: 'left', chainage: 2592, faceDirSign: -1, sheetRef: 'T-1-04 / T-2-04' },
  { id: 'sign-w16', kind: 'warn_right_junction', code: '警13', label: '右岔路警告標誌 (四號橋北 2k+722)', detail: '90cm 正三角形紅邊 · 前有岔路', side: 'right', chainage: 2722, faceDirSign: 1, sheetRef: 'T-1-04 / T-2-04' },
  { id: 'sign-w17', kind: 'warn_left_junction', code: '警14', label: '左岔路警告標誌 (2k+796)', detail: '90cm 正三角形紅邊 · 前有岔路', side: 'left', chainage: 2796, faceDirSign: -1, sheetRef: 'T-1-05 / T-2-04' },
  { id: 'sign-w18', kind: 'direction_board', code: '指22', label: '地名方向指示標誌牌 (指22 終點前)', detail: '大型綠底地名指示牌 (往高鐵南路七段 / 楊梅 / 新屋)', side: 'right', chainage: 2888, faceDirSign: 1, sheetRef: 'T-1-05 / T-2-06' },
  { id: 'sign-w19', kind: 'warn_slow', code: '警49', label: '慢行警告標誌 (2k+895 北向)', detail: '90cm 正三角形紅邊「慢」字標誌', side: 'left', chainage: 2895, faceDirSign: -1, sheetRef: 'T-1-05 / T-2-04' },
];

export const TRAFFIC_SIGNS: TrafficSignItem[] = SIGN_SEEDS.map((seed): TrafficSignItem => {
  const safeChainage = nudgeChainageOutOfCrossRoadGap(seed.chainage, seed.side, 0.9);
  const s = sampleRoadGeometry(safeChainage);
  const sideSign = seed.side === 'left' ? -1 : 1;
  const lateralOffset = sideSign * (seed.kind === 'direction_board' ? 7.05 : 6.72);
  const localX = s.localX + s.rightDirX * lateralOffset;
  const localZ = s.localZ + s.rightDirZ * lateralOffset;
  const baseElev = s.surfaceElevAtOffset(lateralOffset);
  const twd97E = ROAD_ORIGIN_TWD97.e + localX;
  const twd97N = ROAD_ORIGIN_TWD97.n - localZ;
  const wgs = twd97ToWgs84(twd97E, twd97N);

  return {
    ...seed,
    chainage: safeChainage,
    chainageLabel: formatChainage(safeChainage),
    lateralOffset,
    localX,
    localZ,
    baseElev,
    fwdX: s.fwdX,
    fwdZ: s.fwdZ,
    rightDirX: s.rightDirX,
    rightDirZ: s.rightDirZ,
    twd97E,
    twd97N,
    lat: wgs.lat,
    lon: wgs.lon,
  };
});

export const MARKINGS_SUMMARY = {
  channelizationSpans: CENTER_CHANNELIZATION_SPANS.length,
  greenWalkwaySpans: GREEN_WALKWAY_SPANS.length,
  motoParkingSlots: MOTO_PARKING_BAYS.reduce((acc, b) => acc + b.slotCount, 0),
  flexibleBollards: FLEXIBLE_BOLLARD_RUNS.reduce((acc, r) => acc + r.count, 0),
  trafficSigns: TRAFFIC_SIGNS.length,
  zebraCrossings: ALLEY_JUNCTIONS.filter((j) => j.hasZebraOnAlley).length + MAIN_ROAD_CROSSWALKS.length,
  pdfPath: MARKINGS_PDF_PATH,
};
