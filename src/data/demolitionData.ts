import { sampleRoadGeometry } from './roadMarkingsData';

export const DEMOLITION_PDF_PATH = '/assets/aistudio/_____a0d990a4.pdf';

export type DemolitionCategory =
  | 'structure'
  | 'wall_revetment'
  | 'drainage'
  | 'tree'
  | 'utility';

export type DemolitionSubKind =
  | 'tin_house'
  | 'shed'
  | 'permanent_house'
  | 'fence_wall'
  | 'gate'
  | 'retaining_wall'
  | 'revetment'
  | 'ditch'
  | 'rcp_pipe'
  | 'tree'
  | 'bus_relocate'
  | 'bus_remove'
  | 'traffic_signal';

export interface DemolitionCadSheet {
  id: string;
  code: 'GR-1-01' | 'GR-1-02' | 'GR-1-03' | 'GR-1-04' | 'GR-1-05';
  title: string;
  pageLabel: string;
  range: string;
  startCh: number;
  endCh: number;
  src: string;
}

export const DEMOLITION_CAD_SHEETS: DemolitionCadSheet[] = [
  {
    id: 'gr101',
    code: 'GR-1-01',
    title: 'GR-1-01 拆除工程平面圖 (1)(2)',
    pageLabel: '24 / 226',
    range: '1k+625 ~ 1k+900',
    startCh: 1625,
    endCh: 1900,
    src: '/assets/demolition_sheets/page_01.jpg',
  },
  {
    id: 'gr102',
    code: 'GR-1-02',
    title: 'GR-1-02 拆除工程平面圖 (3)(4)',
    pageLabel: '25 / 226',
    range: '1k+900 ~ 2k+180',
    startCh: 1900,
    endCh: 2180,
    src: '/assets/demolition_sheets/page_02.jpg',
  },
  {
    id: 'gr103',
    code: 'GR-1-03',
    title: 'GR-1-03 拆除工程平面圖 (5)(6)',
    pageLabel: '26 / 226',
    range: '2k+180 ~ 2k+460',
    startCh: 2180,
    endCh: 2460,
    src: '/assets/demolition_sheets/page_03.jpg',
  },
  {
    id: 'gr104',
    code: 'GR-1-04',
    title: 'GR-1-04 拆除工程平面圖 (7)(8)',
    pageLabel: '27 / 226',
    range: '2k+460 ~ 2k+742',
    startCh: 2460,
    endCh: 2742,
    src: '/assets/demolition_sheets/page_04.jpg',
  },
  {
    id: 'gr105',
    code: 'GR-1-05',
    title: 'GR-1-05 拆除工程平面圖 (9)(10)',
    pageLabel: '28 / 226',
    range: '2k+742 ~ 2k+925.50',
    startCh: 2742,
    endCh: 2925.5,
    src: '/assets/demolition_sheets/page_05.jpg',
  },
];

export const DEMOLITION_CATEGORY_META: Record<
  DemolitionCategory,
  {
    label: string;
    shortLabel: string;
    colorHex: string;
    badgeBg: string;
    badgeText: string;
  }
> = {
  structure: {
    label: '地上構造物拆除 (鐵皮屋 / 棚架 / 房舍)',
    shortLabel: '建築與棚架',
    colorHex: '#dc2626',
    badgeBg: 'bg-red-500/15 border-red-500/40',
    badgeText: 'text-red-300',
  },
  wall_revetment: {
    label: '擋土牆 / 駁坎 / 圍牆大門拆除',
    shortLabel: '擋土牆/駁坎/圍牆',
    colorHex: '#ea580c',
    badgeBg: 'bg-orange-500/15 border-orange-500/40',
    badgeText: 'text-orange-300',
  },
  drainage: {
    label: '既有排水溝與 RCP 管拆除',
    shortLabel: '排水溝與RCP管',
    colorHex: '#0284c7',
    badgeBg: 'bg-sky-500/15 border-sky-500/40',
    badgeText: 'text-sky-300',
  },
  tree: {
    label: '既有喬木移除',
    shortLabel: '既有喬木',
    colorHex: '#16a34a',
    badgeBg: 'bg-emerald-500/15 border-emerald-500/40',
    badgeText: 'text-emerald-300',
  },
  utility: {
    label: '公車站遷移拆除 / 號誌桿移除',
    shortLabel: '公車站/號誌桿',
    colorHex: '#9333ea',
    badgeBg: 'bg-purple-500/15 border-purple-500/40',
    badgeText: 'text-purple-300',
  },
};

export const DEMOLITION_SUBKIND_LABELS: Record<DemolitionSubKind, string> = {
  tin_house: '既有鐵皮屋拆除',
  shed: '既有棚架拆除',
  permanent_house: '既有房舍(永久性構造物)拆除',
  fence_wall: '既有圍牆拆除',
  gate: '既有大門拆除',
  retaining_wall: '既有擋土牆拆除',
  revetment: '既有駁坎拆除',
  ditch: '既有排水溝拆除',
  rcp_pipe: '既有 RCP 管拆除',
  tree: '既有喬木移除',
  bus_relocate: '既有公車站遷移',
  bus_remove: '廢棄公車站拆除',
  traffic_signal: '既有號誌桿移除',
};

export interface DemolitionItem {
  id: string;
  code: string;
  category: DemolitionCategory;
  subKind: DemolitionSubKind;
  title: string;
  side: 'left' | 'right' | 'both';
  startCh: number;
  endCh: number;
  midCh: number;
  chainageLabel: string;
  roadSegment: '中華南路二段' | '楊新路四段';
  /** Signed lateral offset from centerline (m; negative = Left/East, positive = Right/West) */
  lateralOffset: number;
  /** Footprint depth perpendicular to road (m) for structures/walls/ditches */
  depthM: number;
  /** Height (m) for 3D BIM representation */
  heightM: number;
  quantity: number;
  unit: 'm²' | 'm' | '株' | '樘' | '處';
  quantityText: string;
  sheetRef: 'GR-1-01' | 'GR-1-02' | 'GR-1-03' | 'GR-1-04' | 'GR-1-05';
  planIndex: number;
  /** True for 交通局代辦，非屬本工程範圍 */
  excludedFromContract?: boolean;
  note: string;
  /** Computed local Three.js coordinates for camera focus & inspection */
  localX: number;
  localZ: number;
  baseElev: number;
  yaw: number;
}

interface RawDemolitionSpec {
  id: string;
  code: string;
  category: DemolitionCategory;
  subKind: DemolitionSubKind;
  title: string;
  side: 'left' | 'right' | 'both';
  startCh: number;
  endCh: number;
  lateralOffset: number;
  depthM: number;
  heightM: number;
  quantity: number;
  unit: 'm²' | 'm' | '株' | '樘' | '處';
  quantityText: string;
  sheetRef: 'GR-1-01' | 'GR-1-02' | 'GR-1-03' | 'GR-1-04' | 'GR-1-05';
  planIndex: number;
  excludedFromContract?: boolean;
  note: string;
}

function formatCh(ch: number): string {
  const km = Math.floor(ch / 1000);
  const rem = ch - km * 1000;
  const fixed = rem.toFixed(0).padStart(3, '0');
  return `${km}k+${fixed}`;
}

function formatRange(startCh: number, endCh: number): string {
  if (Math.abs(endCh - startCh) < 3) return formatCh((startCh + endCh) * 0.5);
  return `${formatCh(startCh)}~${formatCh(endCh)}`;
}

const RAW_DEMOLITION_SPECS: RawDemolitionSpec[] = [
  // ===================== GR-1-01: Plan (1)(2) 1k+625 ~ 1k+900 =====================
  {
    id: 'dem-tree-01',
    code: 'GR-T01',
    category: 'tree',
    subKind: 'tree',
    title: '既有喬木移除（2 株）',
    side: 'left',
    startCh: 1692,
    endCh: 1699,
    lateralOffset: -7.7,
    depthM: 2.2,
    heightM: 4.8,
    quantity: 2,
    unit: '株',
    quantityText: '計 2 株',
    sheetRef: 'GR-1-01',
    planIndex: 1,
    note: '道路左側（東）路權界線拓寬範圍內既有喬木，計 2 株移除',
  },
  {
    id: 'dem-tree-02',
    code: 'GR-T02',
    category: 'tree',
    subKind: 'tree',
    title: '既有喬木移除（2 株）',
    side: 'right',
    startCh: 1742,
    endCh: 1749,
    lateralOffset: 7.5,
    depthM: 2.2,
    heightM: 4.6,
    quantity: 2,
    unit: '株',
    quantityText: '計 2 株',
    sheetRef: 'GR-1-01',
    planIndex: 1,
    note: '道路右側（西）拓寬範圍內既有喬木，計 2 株移除',
  },
  {
    id: 'dem-ditch-01',
    code: 'GR-D01',
    category: 'drainage',
    subKind: 'ditch',
    title: '拆除既有排水溝（L=98.6m）',
    side: 'left',
    startCh: 1735,
    endCh: 1833.6,
    lateralOffset: -6.7,
    depthM: 0.75,
    heightM: 0.55,
    quantity: 98.6,
    unit: 'm',
    quantityText: 'L = 98.6 m',
    sheetRef: 'GR-1-01',
    planIndex: 1,
    note: '跨接平面圖 (1)(2) 左側既設混凝土排水溝拆除打除，配合新設人行道與 U 型側溝',
  },
  {
    id: 'dem-bus-01',
    code: 'GR-U01',
    category: 'utility',
    subKind: 'bus_relocate',
    title: '既有公車站遷移（285 號前）',
    side: 'left',
    startCh: 1843,
    endCh: 1848,
    lateralOffset: -6.9,
    depthM: 1.8,
    heightM: 2.8,
    quantity: 1,
    unit: '處',
    quantityText: '1 處遷移',
    sheetRef: 'GR-1-01',
    planIndex: 2,
    note: '中華南路二段 285 號前既有公車站牌/候車設施配合路寬拓寬辦理遷移',
  },
  {
    id: 'dem-bus-02',
    code: 'GR-U02',
    category: 'utility',
    subKind: 'bus_remove',
    title: '廢棄公車站拆除（291 號前）',
    side: 'left',
    startCh: 1856,
    endCh: 1861,
    lateralOffset: -6.9,
    depthM: 2.0,
    heightM: 2.7,
    quantity: 1,
    unit: '處',
    quantityText: '1 處拆除',
    sheetRef: 'GR-1-01',
    planIndex: 2,
    note: '中華南路二段 291 號前廢棄舊式公車候車亭拆除清運',
  },
  {
    id: 'dem-sig-01',
    code: 'GR-U03',
    category: 'utility',
    subKind: 'traffic_signal',
    title: '既有號誌桿移除（328 巷口 · 交通局代辦）',
    side: 'both',
    startCh: 1864,
    endCh: 1872,
    lateralOffset: 6.9,
    depthM: 1.2,
    heightM: 6.0,
    quantity: 1,
    unit: '處',
    quantityText: '1 處（2 桿）',
    sheetRef: 'GR-1-01',
    planIndex: 2,
    excludedFromContract: true,
    note: '328 巷口兩側既有交通號誌桿移除（交通局代辦，非屬本工程範圍）',
  },

  // ===================== GR-1-02: Plan (3)(4) 1k+900 ~ 2k+180 =====================
  {
    id: 'dem-tin-01',
    code: 'GR-S01',
    category: 'structure',
    subKind: 'tin_house',
    title: '拆除既有鐵皮屋（A=16.9m²）',
    side: 'left',
    startCh: 1974.5,
    endCh: 1981.0,
    lateralOffset: -7.5,
    depthM: 2.6,
    heightM: 3.4,
    quantity: 16.9,
    unit: 'm²',
    quantityText: 'A = 16.9 m²',
    sheetRef: 'GR-1-02',
    planIndex: 3,
    note: '中華南路二段 405 號前抵觸路權線之既有鐵皮屋局部拆除',
  },
  {
    id: 'dem-wall-01',
    code: 'GR-W01',
    category: 'wall_revetment',
    subKind: 'fence_wall',
    title: '拆除既有圍牆（L=43.5m）',
    side: 'left',
    startCh: 1985,
    endCh: 2028.5,
    lateralOffset: -7.25,
    depthM: 0.45,
    heightM: 2.1,
    quantity: 43.5,
    unit: 'm',
    quantityText: 'L = 43.5 m',
    sheetRef: 'GR-1-02',
    planIndex: 3,
    note: '左側（東）路權拓寬範圍既有磚造/RC 圍牆拆除',
  },
  {
    id: 'dem-gate-01',
    code: 'GR-W02',
    category: 'wall_revetment',
    subKind: 'gate',
    title: '拆除既有大門（計 1 樘）',
    side: 'left',
    startCh: 1992,
    endCh: 1997,
    lateralOffset: -7.25,
    depthM: 0.55,
    heightM: 2.3,
    quantity: 1,
    unit: '樘',
    quantityText: '計 1 樘',
    sheetRef: 'GR-1-02',
    planIndex: 3,
    note: '併同 1k+985~2k+028 圍牆段拆除既設鐵捲/鐵柵大門 1 樘',
  },
  {
    id: 'dem-rcp-01',
    code: 'GR-P01',
    category: 'drainage',
    subKind: 'rcp_pipe',
    title: '拆除既有 RCP 管（L=13.35m）',
    side: 'left',
    startCh: 1988,
    endCh: 2001.35,
    lateralOffset: -6.3,
    depthM: 0.7,
    heightM: 0.7,
    quantity: 13.35,
    unit: 'm',
    quantityText: 'L = 13.35 m',
    sheetRef: 'GR-1-02',
    planIndex: 3,
    note: '左側大門出入口下既設鋼筋混凝土排水管（RCP）挖除',
  },
  {
    id: 'dem-tin-02',
    code: 'GR-S02',
    category: 'structure',
    subKind: 'tin_house',
    title: '拆除既有鐵皮屋（A=24.9m²）',
    side: 'right',
    startCh: 1988,
    endCh: 1997.5,
    lateralOffset: 7.45,
    depthM: 2.65,
    heightM: 3.5,
    quantity: 24.9,
    unit: 'm²',
    quantityText: 'A = 24.9 m²',
    sheetRef: 'GR-1-02',
    planIndex: 3,
    note: '道路右側（西）拓寬範圍既有鐵皮屋構造物拆除',
  },
  {
    id: 'dem-ditch-02',
    code: 'GR-D02',
    category: 'drainage',
    subKind: 'ditch',
    title: '拆除既有排水溝（L=31.3m）',
    side: 'left',
    startCh: 2015,
    endCh: 2046.3,
    lateralOffset: -6.65,
    depthM: 0.75,
    heightM: 0.55,
    quantity: 31.3,
    unit: 'm',
    quantityText: 'L = 31.3 m',
    sheetRef: 'GR-1-02',
    planIndex: 3,
    note: '左側既設排水溝拆除（跨接平面圖 (3)(4) 接續線）',
  },
  {
    id: 'dem-shed-01',
    code: 'GR-S03',
    category: 'structure',
    subKind: 'shed',
    title: '拆除既有棚架（A=6.8+11=17.9m²）',
    side: 'right',
    startCh: 2044,
    endCh: 2054,
    lateralOffset: 7.35,
    depthM: 2.2,
    heightM: 3.1,
    quantity: 17.9,
    unit: 'm²',
    quantityText: 'A = 17.9 m² (6.8+11)',
    sheetRef: 'GR-1-02',
    planIndex: 4,
    note: '道路右側（西）兩處相連既有遮雨棚架拆除，合計 17.9m²',
  },
  {
    id: 'dem-ditch-03',
    code: 'GR-D03',
    category: 'drainage',
    subKind: 'ditch',
    title: '拆除既有排水溝（L=41.41m）',
    side: 'right',
    startCh: 2060,
    endCh: 2101.41,
    lateralOffset: 6.65,
    depthM: 0.75,
    heightM: 0.55,
    quantity: 41.41,
    unit: 'm',
    quantityText: 'L = 41.41 m',
    sheetRef: 'GR-1-02',
    planIndex: 4,
    note: '道路右側（西）超高緩和段既有排水溝拆除',
  },
  {
    id: 'dem-rcp-02',
    code: 'GR-P02',
    category: 'drainage',
    subKind: 'rcp_pipe',
    title: '拆除既有 RCP 管（L=13.32m）',
    side: 'right',
    startCh: 2085,
    endCh: 2098.32,
    lateralOffset: 6.2,
    depthM: 0.7,
    heightM: 0.7,
    quantity: 13.32,
    unit: 'm',
    quantityText: 'L = 13.32 m',
    sheetRef: 'GR-1-02',
    planIndex: 4,
    note: '右側既有暗管 RCP 管線挖除清運',
  },
  {
    id: 'dem-ditch-04',
    code: 'GR-D04',
    category: 'drainage',
    subKind: 'ditch',
    title: '拆除既有排水溝（L=15.08m）',
    side: 'left',
    startCh: 2108,
    endCh: 2123.08,
    lateralOffset: -6.65,
    depthM: 0.75,
    heightM: 0.55,
    quantity: 15.08,
    unit: 'm',
    quantityText: 'L = 15.08 m',
    sheetRef: 'GR-1-02',
    planIndex: 4,
    note: '421~425 號前左側既有排水溝拆除',
  },
  {
    id: 'dem-shed-02',
    code: 'GR-S04',
    category: 'structure',
    subKind: 'shed',
    title: '拆除既有棚架（A=35.1m²）',
    side: 'left',
    startCh: 2125,
    endCh: 2139,
    lateralOffset: -7.5,
    depthM: 2.55,
    heightM: 3.2,
    quantity: 35.1,
    unit: 'm²',
    quantityText: 'A = 35.1 m²',
    sheetRef: 'GR-1-02',
    planIndex: 4,
    note: '超高彎道內側（左/東）既有大面積雨遮棚架拆除',
  },
  {
    id: 'dem-tin-03',
    code: 'GR-S05',
    category: 'structure',
    subKind: 'tin_house',
    title: '拆除既有鐵皮屋（A=11.4m²）',
    side: 'right',
    startCh: 2128,
    endCh: 2134.5,
    lateralOffset: 7.3,
    depthM: 2.1,
    heightM: 3.3,
    quantity: 11.4,
    unit: 'm²',
    quantityText: 'A = 11.4 m²',
    sheetRef: 'GR-1-02',
    planIndex: 4,
    note: '超高彎道外側（右/西）抵觸路權既有鐵皮屋拆除',
  },
  {
    id: 'dem-tree-03',
    code: 'GR-T03',
    category: 'tree',
    subKind: 'tree',
    title: '既有喬木移除（1 株）',
    side: 'left',
    startCh: 2151,
    endCh: 2153,
    lateralOffset: -7.6,
    depthM: 2.0,
    heightM: 4.5,
    quantity: 1,
    unit: '株',
    quantityText: '計 1 株',
    sheetRef: 'GR-1-02',
    planIndex: 4,
    note: '2k+152 左側（東）既有喬木 1 株移除',
  },
  {
    id: 'dem-tree-04',
    code: 'GR-T04',
    category: 'tree',
    subKind: 'tree',
    title: '既有喬木移除（1 株）',
    side: 'right',
    startCh: 2173,
    endCh: 2175,
    lateralOffset: 7.5,
    depthM: 2.0,
    heightM: 4.5,
    quantity: 1,
    unit: '株',
    quantityText: '計 1 株',
    sheetRef: 'GR-1-02',
    planIndex: 4,
    note: '2k+174 右側（西）既有喬木 1 株移除',
  },
  {
    id: 'dem-tin-04',
    code: 'GR-S06',
    category: 'structure',
    subKind: 'tin_house',
    title: '拆除既有鐵皮屋（A=6.7m²）',
    side: 'left',
    startCh: 2176,
    endCh: 2180.5,
    lateralOffset: -7.35,
    depthM: 1.8,
    heightM: 3.1,
    quantity: 6.7,
    unit: 'm²',
    quantityText: 'A = 6.7 m²',
    sheetRef: 'GR-1-02',
    planIndex: 4,
    note: '跨接平面圖 (4)(5) 左側既有小型鐵皮屋拆除',
  },

  // ===================== GR-1-03: Plan (5)(6) 2k+180 ~ 2k+460 =====================
  {
    id: 'dem-tree-05',
    code: 'GR-T05',
    category: 'tree',
    subKind: 'tree',
    title: '既有喬木移除（1 株）',
    side: 'left',
    startCh: 2181,
    endCh: 2183,
    lateralOffset: -7.8,
    depthM: 2.0,
    heightM: 4.6,
    quantity: 1,
    unit: '株',
    quantityText: '計 1 株',
    sheetRef: 'GR-1-03',
    planIndex: 5,
    note: '2k+182 左側（東）既有喬木 1 株移除',
  },
  {
    id: 'dem-shed-03',
    code: 'GR-S07',
    category: 'structure',
    subKind: 'shed',
    title: '拆除既有棚架（A=36.6m² · 472~478 號前）',
    side: 'right',
    startCh: 2201,
    endCh: 2218,
    lateralOffset: 7.35,
    depthM: 2.35,
    heightM: 3.2,
    quantity: 36.6,
    unit: 'm²',
    quantityText: 'A = 36.6 m²',
    sheetRef: 'GR-1-03',
    planIndex: 5,
    note: '中華南路二段 472~478 號前右側棚架拆除（全線單筆最大棚架）',
  },
  {
    id: 'dem-house-01',
    code: 'GR-S08',
    category: 'structure',
    subKind: 'permanent_house',
    title: '拆除既有房舍(永久性構造物 · A=10.8m²)',
    side: 'right',
    startCh: 2208,
    endCh: 2214.5,
    lateralOffset: 8.15,
    depthM: 2.2,
    heightM: 4.0,
    quantity: 10.8,
    unit: 'm²',
    quantityText: 'A = 10.8 m²',
    sheetRef: 'GR-1-03',
    planIndex: 5,
    note: '472 號前抵觸拓寬路權之既有 RC/磚造永久性房舍局部拆除與立面修補',
  },
  {
    id: 'dem-sig-02',
    code: 'GR-U04',
    category: 'utility',
    subKind: 'traffic_signal',
    title: '既有號誌桿移除（三號橋北口/480 巷 · 交通局代辦）',
    side: 'both',
    startCh: 2228,
    endCh: 2233,
    lateralOffset: 6.9,
    depthM: 1.2,
    heightM: 6.0,
    quantity: 1,
    unit: '處',
    quantityText: '1 處（2 桿）',
    sheetRef: 'GR-1-03',
    planIndex: 5,
    excludedFromContract: true,
    note: '480 巷 / 圳禾路三號橋北側路口既有號誌桿移除（交通局代辦，非屬本工程範圍）',
  },
  {
    id: 'dem-tree-06',
    code: 'GR-T06',
    category: 'tree',
    subKind: 'tree',
    title: '既有喬木移除（2 株）',
    side: 'right',
    startCh: 2233,
    endCh: 2238,
    lateralOffset: 7.7,
    depthM: 2.2,
    heightM: 4.8,
    quantity: 2,
    unit: '株',
    quantityText: '計 2 株',
    sheetRef: 'GR-1-03',
    planIndex: 5,
    note: '三號橋北橋台西側既有喬木 2 株移除',
  },
  {
    id: 'dem-ditch-05',
    code: 'GR-D05',
    category: 'drainage',
    subKind: 'ditch',
    title: '拆除既有排水溝（L=16.5+61=77.5m）',
    side: 'left',
    startCh: 2244,
    endCh: 2321.5,
    lateralOffset: -6.65,
    depthM: 0.75,
    heightM: 0.55,
    quantity: 77.5,
    unit: 'm',
    quantityText: 'L = 77.5 m (16.5+61)',
    sheetRef: 'GR-1-03',
    planIndex: 5,
    note: '三號橋南側起向左（東）既有排水溝兩段合計 77.5m 拆除',
  },
  {
    id: 'dem-ditch-06',
    code: 'GR-D06',
    category: 'drainage',
    subKind: 'ditch',
    title: '拆除既有排水溝（L=40.1m）',
    side: 'right',
    startCh: 2260,
    endCh: 2300.1,
    lateralOffset: 6.65,
    depthM: 0.75,
    heightM: 0.55,
    quantity: 40.1,
    unit: 'm',
    quantityText: 'L = 40.1 m',
    sheetRef: 'GR-1-03',
    planIndex: 5,
    note: '楊新路四段北側右（西）側既有排水溝拆除',
  },
  {
    id: 'dem-rcp-03',
    code: 'GR-P03',
    category: 'drainage',
    subKind: 'rcp_pipe',
    title: '拆除既有 RCP 管（L=13.5m）',
    side: 'right',
    startCh: 2268,
    endCh: 2281.5,
    lateralOffset: 6.2,
    depthM: 0.7,
    heightM: 0.7,
    quantity: 13.5,
    unit: 'm',
    quantityText: 'L = 13.5 m',
    sheetRef: 'GR-1-03',
    planIndex: 5,
    note: '2k+275 右側既設出入口下 RCP 排水管挖除',
  },
  {
    id: 'dem-tin-05',
    code: 'GR-S09',
    category: 'structure',
    subKind: 'tin_house',
    title: '拆除既有鐵皮屋（A=10.8m²）',
    side: 'right',
    startCh: 2276,
    endCh: 2282.5,
    lateralOffset: 7.45,
    depthM: 2.1,
    heightM: 3.2,
    quantity: 10.8,
    unit: 'm²',
    quantityText: 'A = 10.8 m²',
    sheetRef: 'GR-1-03',
    planIndex: 5,
    note: '楊新路四段 2k+280 右側（西）既有鐵皮屋構造物拆除',
  },
  {
    id: 'dem-shed-04',
    code: 'GR-S10',
    category: 'structure',
    subKind: 'shed',
    title: '拆除既有棚架（A=6.3m²）',
    side: 'left',
    startCh: 2315,
    endCh: 2320,
    lateralOffset: -7.35,
    depthM: 1.8,
    heightM: 3.0,
    quantity: 6.3,
    unit: 'm²',
    quantityText: 'A = 6.3 m²',
    sheetRef: 'GR-1-03',
    planIndex: 5,
    note: '跨接平面圖 (5)(6) 左側既有小型棚架拆除',
  },
  {
    id: 'dem-revet-01',
    code: 'GR-R01',
    category: 'wall_revetment',
    subKind: 'revetment',
    title: '拆除既有駁坎（L=33.0m）',
    side: 'right',
    startCh: 2388,
    endCh: 2421,
    lateralOffset: 7.15,
    depthM: 0.85,
    heightM: 1.4,
    quantity: 33.0,
    unit: 'm',
    quantityText: 'L = 33.0 m',
    sheetRef: 'GR-1-03',
    planIndex: 6,
    note: '農田與路堤交界處右側（西）既有砌石/混凝土駁坎拆除',
  },
  {
    id: 'dem-revet-02',
    code: 'GR-R02',
    category: 'wall_revetment',
    subKind: 'revetment',
    title: '拆除既有駁坎（L=27.5m）',
    side: 'right',
    startCh: 2445,
    endCh: 2472.5,
    lateralOffset: 7.15,
    depthM: 0.85,
    heightM: 1.4,
    quantity: 27.5,
    unit: 'm',
    quantityText: 'L = 27.5 m',
    sheetRef: 'GR-1-03',
    planIndex: 6,
    note: '跨接平面圖 (6)(7) 右側既有駁坎拆除，配合新設路堤擋土牆',
  },

  // ===================== GR-1-04: Plan (7)(8) 2k+460 ~ 2k+742 =====================
  {
    id: 'dem-revet-03',
    code: 'GR-R03',
    category: 'wall_revetment',
    subKind: 'revetment',
    title: '拆除既有駁坎（L=70.1m）',
    side: 'left',
    startCh: 2480,
    endCh: 2550.1,
    lateralOffset: -7.15,
    depthM: 0.85,
    heightM: 1.45,
    quantity: 70.1,
    unit: 'm',
    quantityText: 'L = 70.1 m',
    sheetRef: 'GR-1-04',
    planIndex: 7,
    note: '左側（東）農田邊坡既有連續駁坎 70.1m 拆除',
  },
  {
    id: 'dem-retwall-01',
    code: 'GR-W03',
    category: 'wall_revetment',
    subKind: 'retaining_wall',
    title: '拆除既有擋土牆（L=97.6m）',
    side: 'right',
    startCh: 2478,
    endCh: 2575.6,
    lateralOffset: 7.15,
    depthM: 0.7,
    heightM: 1.85,
    quantity: 97.6,
    unit: 'm',
    quantityText: 'L = 97.6 m',
    sheetRef: 'GR-1-04',
    planIndex: 7,
    note: '右側（西）埤塘及農田段既有混凝土擋土牆 97.6m 拆除',
  },
  {
    id: 'dem-revet-04',
    code: 'GR-R04',
    category: 'wall_revetment',
    subKind: 'revetment',
    title: '拆除既有駁坎（L=8.1m）',
    side: 'left',
    startCh: 2556,
    endCh: 2564.1,
    lateralOffset: -7.15,
    depthM: 0.85,
    heightM: 1.35,
    quantity: 8.1,
    unit: 'm',
    quantityText: 'L = 8.1 m',
    sheetRef: 'GR-1-04',
    planIndex: 7,
    note: '2k+560 左側短段既有駁坎拆除',
  },
  {
    id: 'dem-revet-05',
    code: 'GR-R05',
    category: 'wall_revetment',
    subKind: 'revetment',
    title: '拆除既有駁坎（L=18.5m）',
    side: 'left',
    startCh: 2578,
    endCh: 2596.5,
    lateralOffset: -7.15,
    depthM: 0.85,
    heightM: 1.35,
    quantity: 18.5,
    unit: 'm',
    quantityText: 'L = 18.5 m',
    sheetRef: 'GR-1-04',
    planIndex: 7,
    note: '2k+580~2k+597 左側既有駁坎拆除',
  },
  {
    id: 'dem-ditch-07',
    code: 'GR-D07',
    category: 'drainage',
    subKind: 'ditch',
    title: '拆除既有排水溝（L=122.7m）',
    side: 'right',
    startCh: 2574,
    endCh: 2696.7,
    lateralOffset: 6.65,
    depthM: 0.75,
    heightM: 0.55,
    quantity: 122.7,
    unit: 'm',
    quantityText: 'L = 122.7 m',
    sheetRef: 'GR-1-04',
    planIndex: 7,
    note: '跨接平面圖 (7)(8) 右側長距離既設排水溝 122.7m 拆除',
  },
  {
    id: 'dem-retwall-02',
    code: 'GR-W04',
    category: 'wall_revetment',
    subKind: 'retaining_wall',
    title: '拆除既有擋土牆（L=75.6m）',
    side: 'right',
    startCh: 2618,
    endCh: 2693.6,
    lateralOffset: 7.25,
    depthM: 0.7,
    heightM: 1.8,
    quantity: 75.6,
    unit: 'm',
    quantityText: 'L = 75.6 m',
    sheetRef: 'GR-1-04',
    planIndex: 8,
    note: '四號橋北側路段右（西）側既有擋土牆 75.6m 拆除',
  },
  {
    id: 'dem-revet-06',
    code: 'GR-R06',
    category: 'wall_revetment',
    subKind: 'revetment',
    title: '拆除既有駁坎（L=8.1m）',
    side: 'left',
    startCh: 2636,
    endCh: 2644.1,
    lateralOffset: -7.15,
    depthM: 0.85,
    heightM: 1.35,
    quantity: 8.1,
    unit: 'm',
    quantityText: 'L = 8.1 m',
    sheetRef: 'GR-1-04',
    planIndex: 8,
    note: '2k+640 左側短段既有駁坎拆除',
  },
  {
    id: 'dem-revet-07',
    code: 'GR-R07',
    category: 'wall_revetment',
    subKind: 'revetment',
    title: '拆除既有駁坎（L=22.0m）',
    side: 'left',
    startCh: 2698,
    endCh: 2720,
    lateralOffset: -7.15,
    depthM: 0.85,
    heightM: 1.4,
    quantity: 22.0,
    unit: 'm',
    quantityText: 'L = 22.0 m',
    sheetRef: 'GR-1-04',
    planIndex: 8,
    note: '四號橋北引道左側既有駁坎 22.0m 拆除',
  },
  {
    id: 'dem-ditch-08',
    code: 'GR-D08',
    category: 'drainage',
    subKind: 'ditch',
    title: '拆除既有排水溝（L=23.2m）',
    side: 'right',
    startCh: 2698,
    endCh: 2721.2,
    lateralOffset: 6.65,
    depthM: 0.75,
    heightM: 0.55,
    quantity: 23.2,
    unit: 'm',
    quantityText: 'L = 23.2 m',
    sheetRef: 'GR-1-04',
    planIndex: 8,
    note: '四號橋北引道右側既有排水溝 23.2m 拆除',
  },

  // ===================== GR-1-05: Plan (9)(10) 2k+742 ~ 2k+925.50 =====================
  {
    id: 'dem-retwall-03',
    code: 'GR-W05',
    category: 'wall_revetment',
    subKind: 'retaining_wall',
    title: '拆除既有擋土牆（L=91.1m）',
    side: 'left',
    startCh: 2760,
    endCh: 2851.1,
    lateralOffset: -7.15,
    depthM: 0.7,
    heightM: 1.8,
    quantity: 91.1,
    unit: 'm',
    quantityText: 'L = 91.1 m',
    sheetRef: 'GR-1-05',
    planIndex: 9,
    note: '四號橋南側至 2k+851 左（東）側既有擋土牆 91.1m 拆除',
  },
  {
    id: 'dem-ditch-09',
    code: 'GR-D09',
    category: 'drainage',
    subKind: 'ditch',
    title: '拆除既有排水溝（L=31.8m）',
    side: 'right',
    startCh: 2842,
    endCh: 2873.8,
    lateralOffset: 6.65,
    depthM: 0.75,
    heightM: 0.55,
    quantity: 31.8,
    unit: 'm',
    quantityText: 'L = 31.8 m',
    sheetRef: 'GR-1-05',
    planIndex: 9,
    note: '楊新路四段南段右側既有排水溝 31.8m 拆除',
  },
  {
    id: 'dem-revet-08',
    code: 'GR-R08',
    category: 'wall_revetment',
    subKind: 'revetment',
    title: '拆除既有駁坎（L=58.8m）',
    side: 'right',
    startCh: 2864,
    endCh: 2922.8,
    lateralOffset: 7.2,
    depthM: 0.85,
    heightM: 1.45,
    quantity: 58.8,
    unit: 'm',
    quantityText: 'L = 58.8 m',
    sheetRef: 'GR-1-05',
    planIndex: 9,
    note: '跨接平面圖 (9)(10) 終點高鐵南路七段路口前右側駁坎 58.8m 拆除',
  },
  {
    id: 'dem-sig-03',
    code: 'GR-U05',
    category: 'utility',
    subKind: 'traffic_signal',
    title: '既有號誌桿移除，計 3 處（高鐵南路七段口 · 交通局代辦）',
    side: 'both',
    startCh: 2917,
    endCh: 2924,
    lateralOffset: 7.1,
    depthM: 1.2,
    heightM: 6.2,
    quantity: 3,
    unit: '處',
    quantityText: '計 3 處',
    sheetRef: 'GR-1-05',
    planIndex: 10,
    excludedFromContract: true,
    note: '2k+925.50 終點高鐵南路七段路口計 3 處既有號誌桿移除（交通局代辦，非屬本工程範圍）',
  },
];

export const DEMOLITION_ITEMS: DemolitionItem[] = RAW_DEMOLITION_SPECS.map((spec) => {
  const midCh = (spec.startCh + spec.endCh) * 0.5;
  const s = sampleRoadGeometry(midCh);
  const localX = s.localX + s.rightDirX * spec.lateralOffset;
  const localZ = s.localZ + s.rightDirZ * spec.lateralOffset;
  const baseElev = s.surfaceElevAtOffset(Math.max(-7.5, Math.min(7.5, spec.lateralOffset)));
  const yaw = Math.atan2(s.fwdX, s.fwdZ);

  return {
    ...spec,
    midCh,
    chainageLabel: formatRange(spec.startCh, spec.endCh),
    roadSegment: midCh < 2250 ? '中華南路二段' : '楊新路四段',
    localX,
    localZ,
    baseElev,
    yaw,
  };
});

export interface DemolitionQuantitySummary {
  totalItems: number;
  tinHouseArea: number;
  tinHouseCount: number;
  shedArea: number;
  shedCount: number;
  permanentHouseArea: number;
  permanentHouseCount: number;
  totalStructureArea: number;
  ditchLength: number;
  ditchCount: number;
  rcpLength: number;
  rcpCount: number;
  retainingWallLength: number;
  retainingWallCount: number;
  revetmentLength: number;
  revetmentCount: number;
  fenceWallLength: number;
  gateCount: number;
  treeCount: number;
  busCount: number;
  signalExcludedLocations: number;
}

function sumBy(items: DemolitionItem[], subKind: DemolitionSubKind): { sum: number; count: number } {
  const matched = items.filter((i) => i.subKind === subKind);
  return {
    sum: Number(matched.reduce((acc, i) => acc + i.quantity, 0).toFixed(2)),
    count: matched.length,
  };
}

export const DEMOLITION_SUMMARY: DemolitionQuantitySummary = (() => {
  const tin = sumBy(DEMOLITION_ITEMS, 'tin_house');
  const shed = sumBy(DEMOLITION_ITEMS, 'shed');
  const house = sumBy(DEMOLITION_ITEMS, 'permanent_house');
  const ditch = sumBy(DEMOLITION_ITEMS, 'ditch');
  const rcp = sumBy(DEMOLITION_ITEMS, 'rcp_pipe');
  const retWall = sumBy(DEMOLITION_ITEMS, 'retaining_wall');
  const revet = sumBy(DEMOLITION_ITEMS, 'revetment');
  const fence = sumBy(DEMOLITION_ITEMS, 'fence_wall');
  const gate = sumBy(DEMOLITION_ITEMS, 'gate');
  const tree = sumBy(DEMOLITION_ITEMS, 'tree');
  const busRel = sumBy(DEMOLITION_ITEMS, 'bus_relocate');
  const busRem = sumBy(DEMOLITION_ITEMS, 'bus_remove');
  const sig = sumBy(DEMOLITION_ITEMS, 'traffic_signal');

  return {
    totalItems: DEMOLITION_ITEMS.length,
    tinHouseArea: tin.sum,
    tinHouseCount: tin.count,
    shedArea: shed.sum,
    shedCount: shed.count,
    permanentHouseArea: house.sum,
    permanentHouseCount: house.count,
    totalStructureArea: Number((tin.sum + shed.sum + house.sum).toFixed(1)),
    ditchLength: ditch.sum,
    ditchCount: ditch.count,
    rcpLength: rcp.sum,
    rcpCount: rcp.count,
    retainingWallLength: retWall.sum,
    retainingWallCount: retWall.count,
    revetmentLength: revet.sum,
    revetmentCount: revet.count,
    fenceWallLength: fence.sum,
    gateCount: gate.sum,
    treeCount: tree.sum,
    busCount: busRel.sum + busRem.sum,
    signalExcludedLocations: sig.sum,
  };
})();
