import { twd97ToWgs84 } from '../utils/twd97';

export type StationTag = 'START' | 'ST' | 'BC' | 'MC' | 'EC' | 'BRIDGE3' | 'BRIDGE4' | 'EP' | '';

export interface RoadStation {
  /** Station chainage in meters (e.g., 1625.00 for 1k+625.00) */
  chainage: number;
  /** Formatted label (e.g., "1k+625.00") */
  label: string;
  tag: StationTag;
  roadSegment: '中華南路二段' | '楊新路四段';
  /** TWD97 TM2 coordinates (EPSG:3826) */
  leftE: number;
  leftN: number;
  rightE: number;
  rightN: number;
  centerE: number;
  centerN: number;
  /** WGS84 geodetic center coordinates */
  lat: number;
  lon: number;
  /** Local Three.js meters (+X = East, -Z = North, relative to project origin) */
  localX: number;
  localZ: number;
  /** Unit normal pointing from Centerline toward Right ROW in local XZ plane */
  rightDirX: number;
  rightDirZ: number;
  /** Half width of right-of-way (7.5m -> total W=15.0m) */
  halfWidth: number;
  /** Design centerline pavement elevation (m) */
  designElev: number;
  /** Existing ground centerline elevation (m) */
  groundElev: number;
  /** Design - Ground (+ fill, - cut) in meters */
  cutFill: number;
  /** Cross-slope percent (+ rises toward edge, - falls toward edge) */
  leftSlopePct: number;
  rightSlopePct: number;
  /** Typical cross-section earthwork & pavement areas (m²) */
  cutArea: number;
  fillArea: number;
  clsmArea: number;
  recycledAcArea: number;
  /** Structural feature flags */
  isBridge3: boolean;
  isBridge4: boolean;
  hasRetainingWallLeft: boolean;
  hasRetainingWallRight: boolean;
  hasGuardrailLeft: boolean;
  hasGuardrailRight: boolean;
  hasIrrigationLeft: boolean;
  hasIrrigationRight: boolean;
}

export interface CadSheetRef {
  id: string;
  title: string;
  category: '座標與超高' | '平面與縱斷面' | '橫斷面圖' | '排水工程' | '標線與標誌' | '拆除工程';
  range: string;
  src: string;
}

export const CAD_REFERENCE_SHEETS: CadSheetRef[] = [
  { id: 'coord', title: '路權樁位座標表 (TWD97)', category: '座標與超高', range: '1k+625 ~ 2k+925.50', src: '/assets/aistudio/image_6e12ae35.png' },
  { id: 'super', title: '超高佈設圖 (1)(2)', category: '座標與超高', range: '1k+541 ~ 2k+200', src: '/assets/aistudio/image_4df8bfcf.png' },
  { id: 'plan1', title: '道路工程平面與縱斷面圖 (1)', category: '平面與縱斷面', range: '1k+625 ~ 1k+760', src: '/assets/aistudio/image_96b36087.png' },
  { id: 'plan2', title: '道路工程平面與縱斷面圖 (2)', category: '平面與縱斷面', range: '1k+760 ~ 1k+900', src: '/assets/aistudio/image_6bd55ed8.png' },
  { id: 'plan3', title: '道路工程平面與縱斷面圖 (3)', category: '平面與縱斷面', range: '1k+900 ~ 2k+040', src: '/assets/aistudio/image_686195c4.png' },
  { id: 'plan4', title: '道路工程平面與縱斷面圖 (4)', category: '平面與縱斷面', range: '2k+040 ~ 2k+180', src: '/assets/aistudio/image_6f3ddda5.png' },
  { id: 'plan5', title: '道路工程平面與縱斷面圖 (5) · 三號橋', category: '平面與縱斷面', range: '2k+180 ~ 2k+320', src: '/assets/aistudio/image_d3ac500e.png' },
  { id: 'plan6', title: '道路工程平面與縱斷面圖 (6)', category: '平面與縱斷面', range: '2k+320 ~ 2k+460', src: '/assets/aistudio/image_4760fc47.png' },
  { id: 'plan7', title: '道路工程平面與縱斷面圖 (7)', category: '平面與縱斷面', range: '2k+460 ~ 2k+600', src: '/assets/aistudio/image_4e4282bc.png' },
  { id: 'plan8', title: '道路工程平面與縱斷面圖 (8) · 四號橋', category: '平面與縱斷面', range: '2k+600 ~ 2k+740', src: '/assets/aistudio/image_da1ae440.png' },
  { id: 'plan9', title: '道路工程平面與縱斷面圖 (9)', category: '平面與縱斷面', range: '2k+740 ~ 2k+880', src: '/assets/aistudio/image_114cba60.png' },
  { id: 'plan10', title: '道路工程平面與縱斷面圖 (10) · 終點', category: '平面與縱斷面', range: '2k+880 ~ 2k+925.50', src: '/assets/aistudio/image_325973cd.png' },
  { id: 'xs1', title: '橫斷面圖 (1)', category: '橫斷面圖', range: '1k+625 ~ 1k+726.84', src: '/assets/aistudio/image_84d42b76.png' },
  { id: 'xs2', title: '橫斷面圖 (2)', category: '橫斷面圖', range: '1k+748.54 ~ 1k+840', src: '/assets/aistudio/image_33c81d20.png' },
  { id: 'xs3', title: '橫斷面圖 (3)', category: '橫斷面圖', range: '1k+857.11 ~ 1k+940', src: '/assets/aistudio/image_0d096836.png' },
  { id: 'xs4', title: '橫斷面圖 (4)', category: '橫斷面圖', range: '1k+960 ~ 2k+040', src: '/assets/aistudio/image_d3497d86.png' },
  { id: 'xs5', title: '橫斷面圖 (5) · 超高段', category: '橫斷面圖', range: '2k+060 ~ 2k+160', src: '/assets/aistudio/image_1bcc368c.png' },
  { id: 'xs6', title: '橫斷面圖 (6) · 三號橋前', category: '橫斷面圖', range: '2k+171.44 ~ 2k+238.91', src: '/assets/aistudio/image_a8ddc619.png' },
  { id: 'xs7', title: '橫斷面圖 (7) · 三號橋', category: '橫斷面圖', range: '2k+240 ~ 2k+320', src: '/assets/aistudio/image_84c842b8.png' },
  { id: 'xs8', title: '橫斷面圖 (8)', category: '橫斷面圖', range: '2k+340 ~ 2k+438.73', src: '/assets/aistudio/image_736b5a4a.png' },
  { id: 'xs9', title: '橫斷面圖 (9)', category: '橫斷面圖', range: '2k+460 ~ 2k+549.70', src: '/assets/aistudio/image_e5cc847e.png' },
  { id: 'xs10', title: '橫斷面圖 (10)', category: '橫斷面圖', range: '2k+560 ~ 2k+680', src: '/assets/aistudio/image_db45f379.png' },
  { id: 'xs11', title: '橫斷面圖 (11) · 四號橋', category: '橫斷面圖', range: '2k+700 ~ 2k+760', src: '/assets/aistudio/image_3a25312c.png' },
  { id: 'xs12', title: '橫斷面圖 (12)', category: '橫斷面圖', range: '2k+780 ~ 2k+900', src: '/assets/aistudio/image_5e690695.png' },
  { id: 'xs13', title: '橫斷面圖 (13) · 工程終點', category: '橫斷面圖', range: '2k+909.47 ~ 2k+925.51', src: '/assets/aistudio/image_fecc1664.png' },
  { id: 'd101', title: 'D-1-01 排水工程平面圖 (1)(2)', category: '排水工程', range: '1k+625 ~ 1k+900', src: '/assets/drainage_sheets/page_01.jpg' },
  { id: 'd102', title: 'D-1-02 排水工程平面圖 (3)(4)', category: '排水工程', range: '1k+900 ~ 2k+180', src: '/assets/drainage_sheets/page_02.jpg' },
  { id: 'd103', title: 'D-1-03 排水工程平面圖 (5)(6)', category: '排水工程', range: '2k+180 ~ 2k+460', src: '/assets/drainage_sheets/page_03.jpg' },
  { id: 'd104', title: 'D-1-04 排水工程平面圖 (7)(8)', category: '排水工程', range: '2k+460 ~ 2k+742', src: '/assets/drainage_sheets/page_04.jpg' },
  { id: 'd105', title: 'D-1-05 排水工程平面圖 (9)(10)', category: '排水工程', range: '2k+742 ~ 2k+925.50', src: '/assets/drainage_sheets/page_05.jpg' },
  { id: 'd201', title: 'D-2-01 橫交路面排水平面圖及橫斷面圖', category: '排水工程', range: '2k+018 / 2k+105 / 2k+285', src: '/assets/drainage_sheets/page_06.jpg' },
  { id: 'd301', title: 'D-3-01 側溝(W60)及灌溉溝(W60)詳圖 (1)', category: '排水工程', range: 'TYPE.1 L=945.2m · TYPE.2 L=196.4m', src: '/assets/drainage_sheets/page_07.jpg' },
  { id: 'd302', title: 'D-3-02 側溝(W60)及灌溉溝(W60)詳圖 (2)', category: '排水工程', range: 'TYPE.3 L=837.5m · 路堤共構 141.6m', src: '/assets/drainage_sheets/page_08.jpg' },
  { id: 'd303', title: 'D-3-03 側溝(W70)詳圖', category: '排水工程', range: 'TYPE.1 L=364.0m · TYPE.2 L=457.4m', src: '/assets/drainage_sheets/page_09.jpg' },
  { id: 'd304', title: 'D-3-04 暗溝(W60)及暗溝(W70)詳圖', category: '排水工程', range: 'W60 166.3m · W70 153.9m', src: '/assets/drainage_sheets/page_10.jpg' },
  { id: 'd305', title: 'D-3-05 集水井(Type.1)詳圖', category: '排水工程', range: 'W60×L60 · h=140cm', src: '/assets/drainage_sheets/page_11.jpg' },
  { id: 'd306', title: 'D-3-06 集水井(Type.2)詳圖', category: '排水工程', range: 'W80×L60 · h=150cm', src: '/assets/drainage_sheets/page_12.jpg' },
  { id: 'd307', title: 'D-3-07 集水井(Type.4)詳圖', category: '排水工程', range: 'W60×L80 · h=255cm 橫交深井', src: '/assets/drainage_sheets/page_13.jpg' },
  { id: 'd308', title: 'D-3-08 集水井(Type.8)詳圖', category: '排水工程', range: 'W160×L80 · h=150cm', src: '/assets/drainage_sheets/page_14.jpg' },
  { id: 'd309', title: 'D-3-09 集水井(Type.9)詳圖', category: '排水工程', range: 'W70×L70 · h=145cm', src: '/assets/drainage_sheets/page_15.jpg' },
  { id: 'd310', title: 'D-3-10 集水井(Type.10)詳圖', category: '排水工程', range: 'W220×L60 · h=150cm', src: '/assets/drainage_sheets/page_16.jpg' },
  { id: 'd311', title: 'D-3-11 集水井(Type.13)詳圖', category: '排水工程', range: 'W260×L80 · h=255cm 橋梁深井', src: '/assets/drainage_sheets/page_17.jpg' },
  { id: 'd312', title: 'D-3-12 集水井(Type.14)詳圖', category: '排水工程', range: 'W160×L60 · h=150cm 三號橋雙室井', src: '/assets/drainage_sheets/page_18.jpg' },
  { id: 'd313', title: 'D-3-13 直落式集水井與格柵蓋鈑詳圖', category: '排水工程', range: 'L65×W15×H30 @5m · SS400格柵', src: '/assets/drainage_sheets/page_19.jpg' },
  { id: 'd314', title: 'D-3-14 灌溉溝跨三號橋渡槽詳圖', category: '排水工程', range: '2k+235~2k+250 · W50×H75 L=14.45m', src: '/assets/drainage_sheets/page_20.jpg' },
  { id: 't101', title: 'T-1-01 交通工程平面圖 (1)(2)', category: '標線與標誌', range: '1k+625 ~ 1k+900', src: '/assets/markings_sheets/page_01.jpg' },
  { id: 't102', title: 'T-1-02 交通工程平面圖 (3)(4)', category: '標線與標誌', range: '1k+900 ~ 2k+180', src: '/assets/markings_sheets/page_02.jpg' },
  { id: 't103', title: 'T-1-03 交通工程平面圖 (5)(6)', category: '標線與標誌', range: '2k+180 ~ 2k+460', src: '/assets/markings_sheets/page_03.jpg' },
  { id: 't104', title: 'T-1-04 交通工程平面圖 (7)(8)', category: '標線與標誌', range: '2k+460 ~ 2k+742', src: '/assets/markings_sheets/page_04.jpg' },
  { id: 't105', title: 'T-1-05 交通工程平面圖 (9)(10)', category: '標線與標誌', range: '2k+742 ~ 2k+925.50', src: '/assets/markings_sheets/page_05.jpg' },
  { id: 't201', title: 'T-2-01 標線參考圖 (一)', category: '標線與標誌', range: '線型 / 減速 / 槽化 / 機車停等區', src: '/assets/markings_sheets/page_06.jpg' },
  { id: 't202', title: 'T-2-02 標線參考圖 (二)', category: '標線與標誌', range: '指向線 / 網狀線 / 岔路 / 行穿線', src: '/assets/markings_sheets/page_07.jpg' },
  { id: 't203', title: 'T-2-03 標線參考圖 (三)', category: '標線與標誌', range: '公車停靠區 / 標線人行道 / 停車格', src: '/assets/markings_sheets/page_08.jpg' },
  { id: 't204', title: 'T-2-04 標誌參考圖 (一)', category: '標線與標誌', range: '警告標誌 / 禁制標誌 / 速限 50', src: '/assets/markings_sheets/page_09.jpg' },
  { id: 't205', title: 'T-2-05 標誌參考圖 (二)', category: '標線與標誌', range: '通學區 / 輔2安全方向導引牌', src: '/assets/markings_sheets/page_10.jpg' },
  { id: 't206', title: 'T-2-06 標誌參考圖 (三)', category: '標線與標誌', range: '單雙管柱鋁板標誌與脫離結口', src: '/assets/markings_sheets/page_11.jpg' },
  { id: 't207', title: 'T-2-07 回復型警示桿與巷道路名牌', category: '標線與標誌', range: '交通桿 / 反光導標 / 路名牌', src: '/assets/markings_sheets/page_12.jpg' },
  { id: 't208', title: 'T-2-08 D80 不鏽鋼反射鏡參考圖', category: '標線與標誌', range: 'Ø80cm SUS304 球面反射鏡', src: '/assets/markings_sheets/page_13.jpg' },
  { id: 'gr101', title: 'GR-1-01 拆除工程平面圖 (1)(2)', category: '拆除工程', range: '1k+625 ~ 1k+900', src: '/assets/demolition_sheets/page_01.jpg' },
  { id: 'gr102', title: 'GR-1-02 拆除工程平面圖 (3)(4)', category: '拆除工程', range: '1k+900 ~ 2k+180', src: '/assets/demolition_sheets/page_02.jpg' },
  { id: 'gr103', title: 'GR-1-03 拆除工程平面圖 (5)(6)', category: '拆除工程', range: '2k+180 ~ 2k+460', src: '/assets/demolition_sheets/page_03.jpg' },
  { id: 'gr104', title: 'GR-1-04 拆除工程平面圖 (7)(8)', category: '拆除工程', range: '2k+460 ~ 2k+742', src: '/assets/demolition_sheets/page_04.jpg' },
  { id: 'gr105', title: 'GR-1-05 拆除工程平面圖 (9)(10)', category: '拆除工程', range: '2k+742 ~ 2k+925.50', src: '/assets/demolition_sheets/page_05.jpg' },
];

// Raw TWD97 Right-of-Way coordinate table transcribed directly from 路權樁位座標表
// [chainage, label, tag, leftE, leftN, rightE, rightN]
const RAW_COORDS: Array<[number, string, StationTag, number, number, number, number]> = [
  [1625.00, '1k+625.00', 'START', 261893.512, 2760721.134, 261878.786, 2760718.278],
  [1640.00, '1k+640.00', '', 261896.104, 2760706.080, 261881.283, 2760703.768],
  [1659.30, '1k+659.30', 'ST', 261898.891, 2760686.865, 261884.035, 2760684.792],
  [1660.00, '1k+660.00', '', 261898.988, 2760686.167, 261884.132, 2760684.094],
  [1680.00, '1k+680.00', '', 261901.753, 2760666.359, 261886.897, 2760664.286],
  [1700.00, '1k+700.00', '', 261904.517, 2760646.551, 261889.661, 2760644.478],
  [1720.00, '1k+720.00', '', 261907.281, 2760626.743, 261892.425, 2760624.670],
  [1726.84, '1k+726.84', 'BC', 261908.227, 2760619.967, 261893.371, 2760617.894],
  [1740.00, '1k+740.00', '', 261910.042, 2760606.930, 261895.184, 2760604.866],
  [1748.54, '1k+748.54', 'MC', 261911.215, 2760598.468, 261896.357, 2760596.411],
  [1760.00, '1k+760.00', '', 261912.784, 2760587.111, 261897.925, 2760585.063],
  [1770.24, '1k+770.24', 'EC', 261914.180, 2760576.967, 261899.319, 2760574.926],
  [1780.00, '1k+780.00', '', 261915.508, 2760567.294, 261900.648, 2760565.253],
  [1800.00, '1k+800.00', '', 261918.230, 2760547.480, 261903.369, 2760545.439],
  [1820.00, '1k+820.00', '', 261920.951, 2760527.666, 261906.090, 2760525.625],
  [1840.00, '1k+840.00', '', 261923.672, 2760507.852, 261908.812, 2760505.811],
  [1857.11, '1k+857.11', 'BC', 261926.000, 2760490.901, 261911.140, 2760488.860],
  [1860.00, '1k+860.00', '', 261926.393, 2760488.039, 261911.533, 2760485.996],
  [1877.29, '1k+877.29', 'MC', 261928.755, 2760470.918, 261913.896, 2760468.862],
  [1880.00, '1k+880.00', '', 261929.126, 2760468.234, 261914.268, 2760466.176],
  [1897.47, '1k+897.47', 'EC', 261931.530, 2760450.938, 261916.673, 2760448.867],
  [1900.00, '1k+900.00', '', 261931.879, 2760448.431, 261917.023, 2760446.360],
  [1920.00, '1k+920.00', '', 261934.640, 2760428.622, 261919.784, 2760426.551],
  [1940.00, '1k+940.00', '', 261937.401, 2760408.814, 261922.545, 2760406.743],
  [1960.00, '1k+960.00', '', 261940.163, 2760389.005, 261925.306, 2760386.934],
  [1973.12, '1k+973.12', 'BC', 261941.974, 2760376.009, 261927.118, 2760373.938],
  [1980.00, '1k+980.00', '', 261942.918, 2760369.179, 261928.057, 2760367.142],
  [1996.28, '1k+996.28', 'MC', 261945.090, 2760353.008, 261930.218, 2760351.051],
  [2000.00, '2k+000.00', '', 261945.575, 2760349.306, 261930.700, 2760347.368],
  [2019.43, '2k+019.43', 'EC', 261948.028, 2760329.983, 261933.142, 2760328.142],
  [2020.00, '2k+020.00', '', 261948.098, 2760329.417, 261933.212, 2760327.575],
  [2040.00, '2k+040.00', '', 261950.554, 2760309.568, 261935.667, 2760307.726],
  [2060.00, '2k+060.00', '', 261953.009, 2760289.719, 261938.122, 2760287.878],
  [2080.00, '2k+080.00', '', 261955.464, 2760269.870, 261940.577, 2760268.029],
  [2090.51, '2k+090.51', 'BC', 261956.754, 2760259.442, 261941.867, 2760257.601],
  [2100.00, '2k+100.00', '', 261958.016, 2760250.234, 261943.183, 2760248.001],
  [2120.00, '2k+120.00', '', 261961.468, 2760230.960, 261946.782, 2760227.906],
  [2130.97, '2k+130.97', 'MC', 261963.815, 2760220.476, 261949.229, 2760216.977],
  [2140.00, '2k+140.00', '', 261965.985, 2760211.907, 261951.491, 2760208.043],
  [2160.00, '2k+160.00', '', 261971.552, 2760193.134, 261957.296, 2760188.472],
  [2171.44, '2k+171.44', 'EC', 261975.202, 2760182.548, 261961.101, 2760177.435],
  [2180.00, '2k+180.00', '', 261978.121, 2760174.498, 261964.020, 2760169.384],
  [2200.00, '2k+200.00', '', 261984.939, 2760155.696, 261970.838, 2760150.582],
  [2213.79, '2k+213.79', 'BC', 261989.640, 2760142.733, 261975.538, 2760137.620],
  [2220.00, '2k+220.00', '', 261991.758, 2760136.908, 261977.665, 2760131.770],
  [2232.93, '2k+232.93', 'MC', 261996.198, 2760124.797, 261982.124, 2760119.609],
  [2240.00, '2k+240.00', 'BRIDGE3', 261998.646, 2760118.176, 261984.582, 2760112.960],
  [2247.51, '2k+247.51', 'BRIDGE3', 262001.260, 2760111.150, 261987.210, 2760105.905],
  [2252.06, '2k+252.06', 'EC', 262002.851, 2760106.896, 261988.805, 2760101.633],
  [2260.00, '2k+260.00', '', 262005.636, 2760099.464, 261991.589, 2760094.200],
  [2280.00, '2k+280.00', '', 262012.653, 2760080.735, 261998.607, 2760075.472],
  [2300.00, '2k+300.00', '', 262019.671, 2760062.007, 262005.624, 2760056.744],
  [2320.00, '2k+320.00', '', 262026.688, 2760043.278, 262012.642, 2760038.015],
  [2340.00, '2k+340.00', '', 262033.705, 2760024.550, 262019.659, 2760019.287],
  [2360.00, '2k+360.00', '', 262040.723, 2760005.821, 262026.677, 2760000.558],
  [2380.00, '2k+380.00', '', 262047.740, 2759987.093, 262033.694, 2759981.830],
  [2400.00, '2k+400.00', '', 262054.758, 2759968.364, 262040.711, 2759963.101],
  [2407.59, '2k+407.59', 'BC', 262057.423, 2759961.253, 262043.376, 2759955.990],
  [2420.00, '2k+420.00', '', 262061.788, 2759949.674, 262047.764, 2759944.353],
  [2438.73, '2k+438.73', 'MC', 262068.469, 2759932.231, 262054.478, 2759926.822],
  [2440.00, '2k+440.00', '', 262068.928, 2759931.045, 262054.939, 2759925.631],
  [2460.00, '2k+460.00', '', 262076.191, 2759912.464, 262062.239, 2759906.957],
  [2469.86, '2k+469.86', 'EC', 262079.816, 2759903.326, 262065.882, 2759897.772],
  [2480.00, '2k+480.00', '', 262083.571, 2759893.902, 262069.637, 2759888.349],
  [2500.00, '2k+500.00', '', 262090.976, 2759875.324, 262077.042, 2759869.770],
  [2520.00, '2k+520.00', '', 262098.380, 2759856.745, 262084.446, 2759851.191],
  [2528.24, '2k+528.24', 'BC', 262101.430, 2759849.094, 262087.496, 2759843.541],
  [2540.00, '2k+540.00', '', 262105.769, 2759838.112, 262091.803, 2759832.641],
  [2549.70, '2k+549.70', 'MC', 262109.297, 2759829.043, 262095.304, 2759823.639],
  [2560.00, '2k+560.00', '', 262112.998, 2759819.384, 262098.977, 2759814.053],
  [2571.15, '2k+571.15', 'EC', 262116.948, 2759808.908, 262102.898, 2759803.655],
  [2580.00, '2k+580.00', '', 262120.046, 2759800.622, 262105.996, 2759795.369],
  [2600.00, '2k+600.00', '', 262127.050, 2759781.889, 262113.000, 2759776.636],
  [2620.00, '2k+620.00', '', 262134.055, 2759763.156, 262120.005, 2759757.902],
  [2640.00, '2k+640.00', '', 262141.059, 2759744.422, 262127.009, 2759739.169],
  [2660.00, '2k+660.00', '', 262148.063, 2759725.689, 262134.013, 2759720.436],
  [2680.00, '2k+680.00', '', 262155.067, 2759706.955, 262141.017, 2759701.702],
  [2700.00, '2k+700.00', '', 262162.072, 2759688.222, 262148.021, 2759682.969],
  [2720.00, '2k+720.00', '', 262169.076, 2759669.489, 262155.026, 2759664.235],
  [2728.94, '2k+728.94', 'BRIDGE4', 262172.207, 2759661.115, 262158.157, 2759655.862],
  [2737.63, '2k+737.63', 'BRIDGE4', 262175.250, 2759652.976, 262161.200, 2759647.723],
  [2740.00, '2k+740.00', '', 262176.080, 2759650.755, 262162.030, 2759645.502],
  [2760.00, '2k+760.00', '', 262183.084, 2759632.022, 262169.034, 2759626.769],
  [2780.00, '2k+780.00', '', 262190.088, 2759613.288, 262176.038, 2759608.035],
  [2800.00, '2k+800.00', '', 262197.093, 2759594.555, 262183.043, 2759589.302],
  [2820.00, '2k+820.00', '', 262204.097, 2759575.821, 262190.047, 2759570.568],
  [2840.00, '2k+840.00', '', 262211.101, 2759557.088, 262197.051, 2759551.835],
  [2860.00, '2k+860.00', '', 262218.105, 2759538.355, 262204.055, 2759533.101],
  [2880.00, '2k+880.00', '', 262225.110, 2759519.621, 262211.060, 2759514.368],
  [2894.68, '2k+894.68', 'BC', 262230.251, 2759505.871, 262216.201, 2759500.618],
  [2900.00, '2k+900.00', '', 262232.112, 2759500.989, 262218.129, 2759495.558],
  [2909.47, '2k+909.47', 'MC', 262235.578, 2759492.355, 262221.722, 2759486.609],
  [2920.00, '2k+920.00', '', 262239.658, 2759482.856, 262225.951, 2759476.764],
  [2924.27, '2k+924.27', 'EC', 262241.379, 2759479.035, 262227.735, 2759472.804],
  [2925.50, '2k+925.50', 'EP', 262241.891, 2759477.914, 262228.247, 2759471.682],
];

// Longitudinal profile knots transcribed directly from 縱斷面圖 (1)–(10)
// [chainage, designElev, groundElev]
const PROFILE_KNOTS: Array<[number, number, number]> = [
  [1625.00, 95.50, 95.50],
  [1640.00, 95.66, 95.65],
  [1660.00, 95.82, 95.80],
  [1680.00, 95.98, 95.97],
  [1700.00, 96.14, 96.13],
  [1705.00, 96.18, 96.14],
  [1720.00, 96.31, 96.29],
  [1740.00, 96.48, 96.47],
  [1760.00, 96.65, 96.69],
  [1780.00, 96.83, 96.82],
  [1800.00, 97.00, 97.03],
  [1820.00, 97.17, 97.20],
  [1840.00, 97.34, 97.37],
  [1860.00, 97.51, 97.51],
  [1880.00, 97.69, 97.67],
  [1900.00, 97.86, 97.84],
  [1920.00, 98.03, 98.04],
  [1940.00, 98.24, 98.21],
  [1960.00, 98.45, 98.46],
  [1980.00, 98.66, 98.66],
  [2000.00, 98.87, 98.88],
  [2020.00, 99.08, 99.05],
  [2040.00, 99.29, 99.29],
  [2060.00, 99.50, 99.50],
  [2080.00, 99.71, 99.71],
  [2100.00, 99.91, 99.95],
  [2120.00, 100.12, 100.12],
  [2140.00, 100.37, 100.38],
  [2160.00, 100.62, 100.64],
  [2175.00, 100.81, 100.74],
  [2180.00, 100.87, 100.74],
  [2190.00, 100.97, 100.77],
  [2200.00, 101.04, 100.83],
  [2220.00, 101.14, 100.89],
  [2240.00, 101.22, 101.07],
  [2243.36, 101.23, 101.08],
  [2249.30, 101.23, 101.06],
  [2260.00, 101.22, 101.05],
  [2280.00, 101.21, 101.21],
  [2300.00, 101.30, 101.34],
  [2320.00, 101.42, 101.46],
  [2340.00, 101.54, 101.56],
  [2360.00, 101.66, 101.65],
  [2380.00, 101.78, 101.75],
  [2400.00, 101.90, 101.90],
  [2420.00, 102.02, 102.02],
  [2440.00, 102.14, 102.15],
  [2460.00, 102.26, 102.27],
  [2480.00, 102.38, 102.38],
  [2500.00, 102.50, 102.46],
  [2520.00, 102.62, 102.58],
  [2540.00, 102.74, 102.69],
  [2560.00, 102.86, 102.82],
  [2580.00, 102.98, 102.95],
  [2600.00, 103.10, 103.11],
  [2620.00, 103.26, 103.24],
  [2640.00, 103.55, 103.42],
  [2660.00, 103.88, 103.47],
  [2680.00, 104.22, 103.67],
  [2690.20, 104.42, 103.67],
  [2700.00, 104.64, 103.80],
  [2720.00, 105.15, 103.89],
  [2733.24, 105.30, 104.10],
  [2740.00, 105.26, 104.06],
  [2760.00, 104.78, 104.18],
  [2780.00, 104.37, 104.30],
  [2788.72, 104.32, 104.33],
  [2800.00, 104.38, 104.40],
  [2820.00, 104.52, 104.50],
  [2840.00, 104.67, 104.67],
  [2860.00, 104.81, 104.80],
  [2880.00, 104.95, 104.95],
  [2900.00, 105.12, 105.16],
  [2905.00, 105.19, 105.16],
  [2920.00, 105.49, 105.47],
  [2925.50, 105.62, 105.62],
];

// Typical cross-section earthwork areas [chainage, cutCA, fillBA, clsm, recycledAC]
const EARTHWORK_KNOTS: Array<[number, number, number, number, number]> = [
  [1625, 11.93, 1.17, 2.43, 2.40],
  [1660, 10.89, 1.17, 1.48, 2.38],
  [1720, 10.38, 2.05, 1.41, 2.25],
  [1780, 9.76, 0.73, 3.48, 0.50],
  [1840, 12.50, 2.13, 1.66, 2.49],
  [1920, 12.43, 1.69, 1.41, 2.34],
  [2000, 11.45, 1.14, 2.76, 2.34],
  [2080, 12.15, 1.21, 2.31, 2.42],
  [2140, 8.40, 1.61, 0.79, 2.32],
  [2200, 12.87, 3.56, 1.60, 4.55],
  [2260, 11.00, 2.94, 0.87, 3.46],
  [2340, 9.60, 2.53, 2.56, 1.36],
  [2420, 13.97, 4.44, 2.18, 3.22],
  [2500, 10.43, 4.61, 0.44, 3.19],
  [2580, 15.24, 3.83, 4.40, 2.95],
  [2660, 12.22, 6.65, 0.06, 5.15],
  [2720, 9.29, 11.99, 0.06, 5.15],
  [2760, 10.54, 4.21, 2.50, 5.15],
  [2820, 9.71, 2.32, 4.84, 0.50],
  [2880, 7.56, 2.19, 0.06, 2.10],
  [2920, 2.86, 0.95, 0.00, 0.40],
];

function lerpTable(
  chainage: number,
  knots: Array<[number, ...number[]]>,
  colIdx: number
): number {
  if (chainage <= knots[0][0]) return knots[0][colIdx];
  const last = knots[knots.length - 1];
  if (chainage >= last[0]) return last[colIdx];
  for (let i = 0; i < knots.length - 1; i++) {
    const a = knots[i];
    const b = knots[i + 1];
    if (chainage >= a[0] && chainage <= b[0]) {
      const t = (chainage - a[0]) / Math.max(0.0001, b[0] - a[0]);
      return a[colIdx] + (b[colIdx] - a[colIdx]) * t;
    }
  }
  return last[colIdx];
}

/** Evaluates exact superelevation slopes from 超高佈設圖 (1) & (2) */
function evaluateSuperelevation(chainage: number): { left: number; right: number } {
  // Transition 1 near 1k+625
  if (chainage < 1639.43) {
    if (chainage <= 1628.10) {
      const t = (chainage - 1625.0) / (1628.1 - 1625.0);
      return { left: 0.55 * (1 - t), right: -2.0 };
    }
    const t = (chainage - 1628.1) / (1639.43 - 1628.1);
    return { left: -2.0 * t, right: -2.0 };
  }

  // Curve 2 Superelevation (2k+070.40 ~ 2k+191.54, full ±2.60%)
  if (chainage >= 2070.4 && chainage <= 2191.54) {
    let right = -2.0;
    let left = -2.0;
    if (chainage <= 2095.17) {
      const t = (chainage - 2070.4) / (2095.17 - 2070.4);
      right = -2.0 + 4.6 * t;
      left = chainage >= 2091.94 ? -2.0 - 0.6 * ((chainage - 2091.94) / 3.23) : -2.0;
    } else if (chainage <= 2166.77) {
      right = 2.6;
      left = -2.6;
    } else {
      const t = (chainage - 2166.77) / (2191.54 - 2166.77);
      right = 2.6 - 4.6 * t;
      left = chainage <= 2170.0 ? -2.6 + 0.6 * ((chainage - 2166.77) / 3.23) : -2.0;
    }
    return { left, right };
  }

  // 2k+171.44 ~ 2k+235 slight -2.50% left crown per Cross Section (6)
  if (chainage > 2191.54 && chainage <= 2235) {
    return { left: -2.5, right: -2.0 };
  }

  // Final tie-in transition to 台31線 (Cross Section 13)
  if (chainage >= 2920) {
    return { left: -1.0, right: -1.35 };
  }

  return { left: -2.0, right: -2.0 };
}

// Compute project midpoint in TWD97 so local Three.js scene centers around (0, 0)
const ORIGIN_E = 262040.0;
const ORIGIN_N = 2760100.0;
export const BASE_ELEV_REF = 95.0; // Base elevation reference in Three.js Y = (elev - BASE_ELEV_REF)

export const ROAD_ORIGIN_TWD97 = { e: ORIGIN_E, n: ORIGIN_N };
export const ROAD_ORIGIN_WGS84 = twd97ToWgs84(ORIGIN_E, ORIGIN_N);

/**
 * Exact 鋁合金欄杆 (Aluminum Guardrail) spans transcribed from CAD Plan Sheets (1)–(10).
 * Installed ONLY along embankment retaining foundations (路堤基礎), irrigation ponds (埤塘),
 * and open drop-off segments — NEVER in front of residential shopfronts, driveways, or alleys.
 */
export const GUARDRAIL_SPANS_LEFT: Array<[number, number]> = [
  [1686, 1710], // Plan 1: L=24m (路堤基礎 TYPE.1 H100)
  [1718, 1736], // Plan 1: L=18m (路堤基礎 TYPE.1 H100)
  [1818, 1928], // Plan 2-3: L=110m (農地/埤塘外側，避開金滿意社區與355巷)
  [1960, 1989], // Plan 3: L=29m (空地邊坡)
  [2058, 2084], // Plan 4: L=26m (2k+054農路南側邊坡)
  [2282, 2296], // Plan 5: L=14m (三號橋南空地段)
  [2325, 2338], // Plan 6: L=13m (580巷北側)
  [2355, 2466], // Plan 6: L=111m (路堤基礎 TYPE.1 H100 農田段)
  [2482, 2556], // Plan 7: L=74m (埤塘邊坡至478巷北)
  [2596, 2726], // Plan 8: L=130m (路堤基礎 TYPE.1 H150 至四號橋北)
  [2742, 2834], // Plan 9: L=92m (四號橋南路堤基礎 H100)
  [2844, 2867], // Plan 9: L=23m (下田坡道南側)
];

export const GUARDRAIL_SPANS_RIGHT: Array<[number, number]> = [
  [2006, 2013], // Plan 3: L=7m (短段護欄)
  [2130, 2198], // Plan 4-5: L=76m (路堤基礎 TYPE.1 H100，止於472號與480巷北側)
  [2252, 2278], // Plan 5: L=26m (三號橋南側路堤)
  [2294, 2552], // Plan 5-7: L=272m (路堤基礎 TYPE.1 H100/H150 農田與埤塘外側，避開2k+282車道)
  [2792, 2914], // Plan 9-10: L=122m (435巷南側農田路堤至終點前)
];

export function isChainageInGuardrailSpan(
  chainage: number,
  side: 'left' | 'right'
): boolean {
  const spans = side === 'left' ? GUARDRAIL_SPANS_LEFT : GUARDRAIL_SPANS_RIGHT;
  for (const [start, end] of spans) {
    if (chainage >= start && chainage <= end) return true;
  }
  return false;
}

export const ROAD_STATIONS: RoadStation[] = RAW_COORDS.map(
  ([chainage, label, tag, leftE, leftN, rightE, rightN]) => {
    const centerE = (leftE + rightE) / 2;
    const centerN = (leftN + rightN) / 2;
    const wgs = twd97ToWgs84(centerE, centerN);

    // Local ENU in Three.js (+X East, -Z North)
    const localX = centerE - ORIGIN_E;
    const localZ = -(centerN - ORIGIN_N);

    // Vector from center to right ROW edge in local XZ
    const rx = rightE - centerE;
    const rz = -(rightN - centerN);
    const rLen = Math.hypot(rx, rz) || 7.5;

    const designElev = lerpTable(chainage, PROFILE_KNOTS, 1);
    const groundElev = lerpTable(chainage, PROFILE_KNOTS, 2);
    const cutFill = Number((designElev - groundElev).toFixed(2));
    const slope = evaluateSuperelevation(chainage);

    const cutArea = lerpTable(chainage, EARTHWORK_KNOTS, 1);
    const fillArea = lerpTable(chainage, EARTHWORK_KNOTS, 2);
    const clsmArea = lerpTable(chainage, EARTHWORK_KNOTS, 3);
    const recycledAcArea = lerpTable(chainage, EARTHWORK_KNOTS, 4);

    const isBridge3 = chainage >= 2239.0 && chainage <= 2248.0;
    const isBridge4 = chainage >= 2728.5 && chainage <= 2738.0;

    return {
      chainage,
      label,
      tag,
      roadSegment: chainage < 2250 ? '中華南路二段' : '楊新路四段',
      leftE,
      leftN,
      rightE,
      rightN,
      centerE,
      centerN,
      lat: wgs.lat,
      lon: wgs.lon,
      localX,
      localZ,
      rightDirX: rx / rLen,
      rightDirZ: rz / rLen,
      halfWidth: 7.5,
      designElev,
      groundElev,
      cutFill,
      leftSlopePct: slope.left,
      rightSlopePct: slope.right,
      cutArea,
      fillArea,
      clsmArea,
      recycledAcArea,
      isBridge3,
      isBridge4,
      hasRetainingWallLeft: chainage >= 2360 && chainage <= 2840 && !isBridge4,
      hasRetainingWallRight: chainage >= 2180 && chainage <= 2760 && !isBridge3 && !isBridge4,
      hasGuardrailLeft: isChainageInGuardrailSpan(chainage, 'left'),
      hasGuardrailRight: isChainageInGuardrailSpan(chainage, 'right'),
      hasIrrigationLeft: chainage <= 2140 || (chainage >= 2250 && chainage <= 2340),
      hasIrrigationRight: chainage >= 1860 && chainage <= 2120,
    };
  }
);

/** Computes total project earthwork & roadway BIM quantities along the 1,300.50m corridor */
export function computeRoadProjectSummary(stations: RoadStation[]) {
  let totalLength = 0;
  let totalCutVol = 0;
  let totalFillVol = 0;
  let totalClsmVol = 0;
  let totalAcArea = 0;
  let minElev = Infinity;
  let maxElev = -Infinity;

  for (let i = 0; i < stations.length; i++) {
    const s = stations[i];
    minElev = Math.min(minElev, s.designElev);
    maxElev = Math.max(maxElev, s.designElev);
    if (i > 0) {
      const prev = stations[i - 1];
      const segLen = s.chainage - prev.chainage;
      totalLength += segLen;
      totalCutVol += ((prev.cutArea + s.cutArea) / 2) * segLen;
      totalFillVol += ((prev.fillArea + s.fillArea) / 2) * segLen;
      totalClsmVol += ((prev.clsmArea + s.clsmArea) / 2) * segLen;
      totalAcArea += 12.1 * segLen; // Average carriageway width ~12.1m
    }
  }

  return {
    totalLength,
    stationCount: stations.length,
    totalCutVol,
    totalFillVol,
    totalClsmVol,
    totalAcArea,
    minElev,
    maxElev,
    bridgeCount: 2,
  };
}

export const ROAD_PROJECT_SUMMARY = computeRoadProjectSummary(ROAD_STATIONS);

/** Helper to evaluate road surface elevation at signed lateral offset (m, +Right, -Left) */
export function getSurfaceElevationAtOffset(station: RoadStation, offsetRight: number): number {
  const absOff = Math.abs(offsetRight);
  const slopePct = offsetRight >= 0 ? station.rightSlopePct : station.leftSlopePct;
  // Carriageway extends ~5.8m left and ~6.2m right; sidewalks raised by +0.15m
  const carriagewayElev = station.designElev + (slopePct / 100) * Math.min(absOff, 6.2);
  if (offsetRight < -5.8) {
    return carriagewayElev + 0.15;
  }
  if (offsetRight > 6.4) {
    return carriagewayElev + 0.12;
  }
  return carriagewayElev;
}
