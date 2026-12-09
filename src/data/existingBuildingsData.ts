import {
  ROAD_ORIGIN_TWD97,
  ROAD_ORIGIN_WGS84,
  ROAD_STATIONS,
  type RoadStation,
} from './roadProjectData';
import { twd97ToWgs84 } from '../utils/twd97';

export type BuildingKind = 'townhouse' | 'apartment' | 'factory' | 'temple' | 'shed' | 'pond';

export type BuildingSignTheme = 'hilife' | 'community' | 'factory' | 'temple' | 'shop';

export interface ExistingBuilding {
  id: string;
  name: string;
  kind: BuildingKind;
  side: 'left' | 'right'; // left = East (-offset), right = West (+offset)
  chainage: number;
  /** Signed lateral distance from road centerline to building center (m, -Left / +Right) */
  lateralOffset: number;
  /** Length parallel to road (m) */
  lengthAlongRoad: number;
  /** Depth perpendicular to road (m) */
  depthFromRoad: number;
  floors: number;
  height: number; // meters
  /** Optional street-facing commercial/landmark signboard text (from Google Street View & 1/500 survey) */
  storeSign?: string;
  /** Optional signboard color theme */
  signTheme?: BuildingSignTheme;
  /** Whether the building has a front steel-sheet carport (前院車庫) shown on site survey */
  hasFrontCarport?: boolean;
  /** True when the building should extrude its exact satellite/orthophoto polygon footprint in 3D & KML */
  useExactPolygon?: boolean;
  /** Computed local Three.js center position */
  localX: number;
  localZ: number;
  /** Ground base elevation (m) */
  baseElev: number;
  /** Alignment yaw angle in radians (so building fronts align naturally with the road) */
  yawRad: number;
  /** +1 or -1 in building local X pointing toward the roadway centerline */
  streetFaceSign: 1 | -1;
  /** Center WGS84 coordinates */
  lat: number;
  lon: number;
  /** Exact polygon footprint in local XZ meters (used for 3D extrusion, 2D Plan & KML) */
  footprintLocal: Array<{ x: number; z: number }>;
  /** Exact polygon footprint in WGS84 (lon, lat), CCW-normalized for Google Earth KML */
  footprintWgs84: Array<{ lon: number; lat: number }>;
  source: 'survey' | 'osm';
}

export const BUILDING_KIND_LABELS: Record<BuildingKind, string> = {
  townhouse: '透天住宅 / 街屋',
  apartment: '集合住宅社區',
  factory: '鋼構 / 鐵皮廠房',
  temple: '傳統廟宇',
  shed: '農舍 / 警衛室 / 附屬建築',
  pond: '桃園灌溉埤塘',
};

function localXZToWgs84(x: number, z: number): { lon: number; lat: number } {
  const e = ROAD_ORIGIN_TWD97.e + x;
  const n = ROAD_ORIGIN_TWD97.n - z;
  return twd97ToWgs84(e, n);
}

/** Project any local XZ point onto the nearest road segment to derive exact chainage, offset & elevation */
function projectPointToRoad(x: number, z: number): {
  chainage: number;
  offset: number;
  groundElev: number;
  rightDirX: number;
  rightDirZ: number;
  fwdX: number;
  fwdZ: number;
  roadX: number;
  roadZ: number;
} {
  let bestDist2 = Infinity;
  let bestChainage = ROAD_STATIONS[0].chainage;
  let bestOffset = 0;
  let bestElev = ROAD_STATIONS[0].groundElev;
  let bestRx = ROAD_STATIONS[0].rightDirX;
  let bestRz = ROAD_STATIONS[0].rightDirZ;
  let bestFx = 0;
  let bestFz = 1;
  let bestPx = ROAD_STATIONS[0].localX;
  let bestPz = ROAD_STATIONS[0].localZ;

  for (let i = 0; i < ROAD_STATIONS.length - 1; i++) {
    const a: RoadStation = ROAD_STATIONS[i];
    const b: RoadStation = ROAD_STATIONS[i + 1];
    const dx = b.localX - a.localX;
    const dz = b.localZ - a.localZ;
    const len2 = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1, ((x - a.localX) * dx + (z - a.localZ) * dz) / len2));
    const px = a.localX + dx * t;
    const pz = a.localZ + dz * t;
    const d2 = (x - px) ** 2 + (z - pz) ** 2;
    if (d2 < bestDist2) {
      bestDist2 = d2;
      bestChainage = a.chainage + (b.chainage - a.chainage) * t;
      bestElev = a.groundElev + (b.groundElev - a.groundElev) * t;
      const rx = a.rightDirX + (b.rightDirX - a.rightDirX) * t;
      const rz = a.rightDirZ + (b.rightDirZ - a.rightDirZ) * t;
      const rLen = Math.hypot(rx, rz) || 1;
      const fLen = Math.hypot(dx, dz) || 1;
      bestRx = rx / rLen;
      bestRz = rz / rLen;
      bestFx = dx / fLen;
      bestFz = dz / fLen;
      bestPx = px;
      bestPz = pz;
      bestOffset = (x - px) * bestRx + (z - pz) * bestRz;
    }
  }

  return {
    chainage: bestChainage,
    offset: bestOffset,
    groundElev: bestElev,
    rightDirX: bestRx,
    rightDirZ: bestRz,
    fwdX: bestFx,
    fwdZ: bestFz,
    roadX: bestPx,
    roadZ: bestPz,
  };
}

/**
 * Normalizes a local (x, z) ring to counter-clockwise in (E, N) = (x, -z) geodetic space
 * so both Three.js ExtrudeGeometry and Google Earth KML <Polygon> always have upward/outward normals.
 */
function ensureCcwGeodetic(pts: Array<{ x: number; z: number }>): Array<{ x: number; z: number }> {
  let signedArea2 = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    const ax = a.x;
    const ay = -a.z;
    const bx = b.x;
    const by = -b.z;
    signedArea2 += ax * by - bx * ay;
  }
  return signedArea2 < 0 ? [...pts].reverse() : pts;
}

interface BuildingExtraOpts {
  customHeight?: number;
  storeSign?: string;
  signTheme?: BuildingSignTheme;
  hasFrontCarport?: boolean;
}

/**
 * Builds an ExistingBuilding directly from an exact satellite/orthophoto/OSM polygon footprint
 * in local TWD97 meters ([x, z][]), ensuring 1:1 sub-meter alignment with Google Earth & 3D view.
 */
function makeSatelliteBuilding(
  id: string,
  name: string,
  kind: BuildingKind,
  floors: number,
  rawPts: Array<[number, number]>,
  extra?: BuildingExtraOpts
): ExistingBuilding {
  const footprintLocal = ensureCcwGeodetic(rawPts.map(([x, z]) => ({ x, z })));
  const n = footprintLocal.length;

  let cx = 0;
  let cz = 0;
  for (const p of footprintLocal) {
    cx += p.x;
    cz += p.z;
  }
  cx /= n;
  cz /= n;

  const proj = projectPointToRoad(cx, cz);
  const side: 'left' | 'right' = proj.offset < 0 ? 'left' : 'right';
  const yawRad = Math.atan2(proj.fwdX, proj.fwdZ);

  // Measure projected length along road & depth perpendicular to road from actual vertices
  let minAlong = Infinity;
  let maxAlong = -Infinity;
  let minCross = Infinity;
  let maxCross = -Infinity;
  for (const p of footprintLocal) {
    const dx = p.x - cx;
    const dz = p.z - cz;
    const along = dx * proj.fwdX + dz * proj.fwdZ;
    const cross = dx * proj.rightDirX + dz * proj.rightDirZ;
    if (along < minAlong) minAlong = along;
    if (along > maxAlong) maxAlong = along;
    if (cross < minCross) minCross = cross;
    if (cross > maxCross) maxCross = cross;
  }

  const lengthAlongRoad = Math.max(3, Number((maxAlong - minAlong).toFixed(1)));
  const depthFromRoad = Math.max(3, Number((maxCross - minCross).toFixed(1)));

  const localPlusX_x = Math.cos(yawRad);
  const localPlusX_z = -Math.sin(yawRad);
  const toRoadX = proj.roadX - cx;
  const toRoadZ = proj.roadZ - cz;
  const streetFaceSign: 1 | -1 = localPlusX_x * toRoadX + localPlusX_z * toRoadZ >= 0 ? 1 : -1;

  const defaultHeight =
    kind === 'pond'
      ? 0.6
      : kind === 'factory'
        ? Math.max(6.4, floors * 4.2)
        : kind === 'temple'
          ? 8.8
          : kind === 'shed'
            ? 3.4
            : floors * 3.25 + 0.75;

  const height = extra?.customHeight ?? defaultHeight;
  const centerWgs = localXZToWgs84(cx, cz);
  const footprintWgs84 = footprintLocal.map((pt) => localXZToWgs84(pt.x, pt.z));

  return {
    id,
    name,
    kind,
    side,
    chainage: Number(proj.chainage.toFixed(1)),
    lateralOffset: Number(proj.offset.toFixed(2)),
    lengthAlongRoad,
    depthFromRoad,
    floors,
    height,
    storeSign: extra?.storeSign,
    signTheme: extra?.signTheme,
    hasFrontCarport: extra?.hasFrontCarport,
    useExactPolygon: true,
    localX: cx,
    localZ: cz,
    baseElev: proj.groundElev,
    yawRad,
    streetFaceSign,
    lat: centerWgs.lat,
    lon: centerWgs.lon,
    footprintLocal,
    footprintWgs84,
    source: 'survey',
  };
}

/**
 * Satellite-locked real-world roadside existing buildings, storefronts & Taoyuan irrigation ponds along
 * 桃園市新屋區中華南路二段 ～ 楊梅區楊新路四段 (1k+625.00 ~ 2k+925.50).
 *
 * Every polygon footprint is directly extracted & calibrated against:
 * 1. Overture Maps (2026-11-18) satellite-traced building polygons (Google Open Buildings + OSM)
 * 2. OpenStreetMap exact irrigation pond polygons (桃園灌溉埤塘)
 * 3. Taiwan NLSC 2024 Orthophoto (國土測繪中心正射影像) & Google Earth satellite imagery
 * 4. 1/500 Site Survey Plans (1)–(10) house numbers, floor counts (1R–5R) & storefront landmarks
 *
 * Vertices intruding inside the widened ±7.5m ROW are cleanly trimmed at ±8.3m so no existing
 * facade clips into the new 15m widened sidewalk or pavement.
 */
export const SURVEYED_EXISTING_BUILDINGS: ExistingBuilding[] = [
  // =========================================================================
  // Section 1: 1k+625 ~ 1k+760 中華南路二段北段
  // =========================================================================
  makeSatelliteBuilding('sat-ov-3', '中華南路二段 237號 透天住宅 (2R)', 'townhouse', 2, [[-116.36, -622.32], [-115.81, -618.55], [-131.52, -617.46], [-131.53, -621.77]]),
  makeSatelliteBuilding('sat-1644-l', '中華南路二段 241-243號 連棟透天 (2R)', 'townhouse', 2, [[-120.8, -610.58], [-142.06, -607.34], [-140.48, -596.46], [-119.22, -599.69]]),
  makeSatelliteBuilding('sat-1656-r', '中華南路二段 250號 透天住宅 (2R)', 'townhouse', 2, [[-159.57, -595.68], [-173.92, -593.65], [-171.34, -575.83], [-156.98, -577.87]]),
  makeSatelliteBuilding('sat-ov-4', '中華南路二段 250號後方民宅 (2R)', 'townhouse', 2, [[-193.24, -579.7], [-182.95, -580.24], [-181.86, -567.85], [-192.15, -566.77]]),
  makeSatelliteBuilding('sat-ov-5', '中華南路二段 249-255號 連棟透天 (2R)', 'townhouse', 2, [[-113.08, -592.7], [-109.81, -569], [-134.73, -565.74], [-138, -589.44]]),
  makeSatelliteBuilding('sat-ov-7', '中華南路二段 256-260號 連棟透天 (3R)', 'townhouse', 3, [[-177.51, -550.08], [-179.15, -566.78], [-158.57, -569.49], [-156.38, -552.79]]),
  makeSatelliteBuilding('sat-ov-8', '中華南路二段 264號後方廠房 (2M)', 'factory', 2, [[-186.72, -547.38], [-183.44, -519.37], [-192.11, -518.28], [-195.38, -546.29]], { customHeight: 7 }),
  makeSatelliteBuilding('sat-1707-r', '中華南路二段 262-266號 連棟透天 (2R)', 'townhouse', 2, [[-153.72, -547.03], [-174.03, -544.2], [-171.26, -524.39], [-150.96, -527.23]]),
  makeSatelliteBuilding('sat-ov-10', '中華南路二段 268號 臨路建物 (2R)', 'townhouse', 2, [[-160.15, -523.16], [-159.6, -515.62], [-169.35, -515.07], [-169.36, -522.61]]),
  makeSatelliteBuilding('sat-ov-11', '中華南路二段 280號 街屋（安泰水電 2R）', 'townhouse', 2, [[-147.67, -502.16], [-162.3, -500.53], [-163.39, -506.46], [-148.76, -508.63]], { storeSign: '安泰水電', signTheme: 'shop' }),
  makeSatelliteBuilding('sat-ov-12', '中華南路二段 278巷後方透天 (2R)', 'townhouse', 2, [[-169.89, -505.91], [-169.34, -495.68], [-181.79, -494.05], [-182.34, -504.83]]),
  makeSatelliteBuilding('sat-ov-13', '中華南路二段 279號 透天住宅 (2R)', 'townhouse', 2, [[-110.28, -490.88], [-111.92, -506.5], [-97.3, -508.13], [-95.66, -492.51]]),
  makeSatelliteBuilding('sat-ov-14', '中華南路二段 282-288號 街屋（錦俠汽車美容 2R）', 'townhouse', 2, [[-147.67, -500.55], [-146.03, -483.85], [-158.49, -482.76], [-160.13, -498.92]], { storeSign: '錦俠汽車美容', signTheme: 'shop' }),
  makeSatelliteBuilding('sat-ov-15', '中華南路二段 286號後方透天 (2R)', 'townhouse', 2, [[-165, -491.37], [-163.91, -482.76], [-172.57, -482.21], [-173.12, -490.83]]),

  // =========================================================================
  // Section 2: 1k+760 ~ 1k+940 中華南路二段商圈（金滿意社區／萊爾富／百麗谷／連排街屋）
  // =========================================================================
  makeSatelliteBuilding('sat-ov-16', '中華南路二段 292-296號（汽車保修／百麗谷 3R）', 'townhouse', 3, [[-143.32, -477.92], [-142.22, -467.69], [-156.85, -466.6], [-157.94, -476.83]], { storeSign: '百麗谷 · 汽車保修', signTheme: 'shop' }),
  makeSatelliteBuilding('sat-ov-17', '金滿意社區 臨路棟 (5R)', 'apartment', 5, [[-109.18, -466.64], [-117.31, -472.56], [-112.98, -478.49], [-104.85, -472.57]], { customHeight: 16.5 }),
  makeSatelliteBuilding('sat-ov-18', '金滿意社區 警衛室 (1R)', 'shed', 1, [[-110.8, -466.1], [-112.43, -463.41], [-119.47, -468.25], [-117.85, -470.94]], { customHeight: 3.4, storeSign: '社區大門', signTheme: 'community' }),
  makeSatelliteBuilding('sat-ov-19', '中華南路二段 292-302號後方連棟住宅 (3R)', 'townhouse', 3, [[-165.5, -443.97], [-170.94, -475.21], [-160.65, -476.83], [-155.21, -445.59]]),
  makeSatelliteBuilding('sat-ov-20', '中華南路二段 304巷口後方住宅 (3R)', 'townhouse', 3, [[-172.54, -443.42], [-180.66, -442.88], [-181.76, -458.5], [-173.64, -459.04]]),
  makeSatelliteBuilding('sat-ov-21', '中華南路二段 298-302號（萊爾富便利商店 2R）', 'townhouse', 2, [[-142.22, -463.38], [-140.04, -448.84], [-152.5, -446.67], [-154.68, -461.21]], { storeSign: '萊爾富 Hi-Life', signTheme: 'hilife' }),
  makeSatelliteBuilding('sat-ov-22', '金滿意社區 主棟（5R 電梯集合住宅）', 'apartment', 5, [[-70.16, -444.05], [-104.83, -453.18], [-100.51, -468.8], [-82.09, -463.97], [-84.79, -454.27], [-69.08, -449.98]], { customHeight: 17.5, storeSign: '金滿意社區', signTheme: 'community' }),
  makeSatelliteBuilding('sat-ov-24', '中華南路二段 306-314號 連棟街屋（中藥行／檳榔攤 3R）', 'townhouse', 3, [[-135.68, -421.37], [-148.14, -418.66], [-151.95, -439.13], [-139.49, -441.83]], { storeSign: '中藥行 · 檳榔攤', signTheme: 'shop' }),
  makeSatelliteBuilding('sat-ov-25', '金滿意社區 南棟（5R 電梯集合住宅）', 'apartment', 5, [[-73.4, -431.66], [-106.44, -428.93], [-107.53, -441.86], [-73.95, -444.05]], { customHeight: 17.5 }),
  makeSatelliteBuilding('sat-1817-r-rear', '中華南路二段 304巷後方連棟透天 (3R)', 'townhouse', 3, [[-154.14, -436.98], [-175.94, -433.98], [-173.08, -413.18], [-151.29, -416.17]]),
  makeSatelliteBuilding('sat-ov-26', '中華南路二段 316巷西段連棟透天 (3R)', 'townhouse', 3, [[-166, -403.56], [-165.45, -394.94], [-194.7, -392.22], [-195.25, -400.84]]),
  makeSatelliteBuilding('sat-ov-27', '中華南路二段 316巷中段透天 (3R)', 'townhouse', 3, [[-151.37, -397.11], [-163.83, -396.02], [-164.92, -404.1], [-152.46, -405.73]]),
  makeSatelliteBuilding('sat-ov-28', '中華南路二段 318-322號 街屋（檳榔攤／餐飲 3R）', 'townhouse', 3, [[-146.49, -394.96], [-148.13, -405.19], [-134.59, -407.36], [-132.95, -397.13]], { storeSign: '檳榔攤 · 餐飲', signTheme: 'shop' }),
  makeSatelliteBuilding('sat-1850-l-wh', '中華南路二段 285-291號 大型斜向鐵皮廠房 (2M)', 'factory', 2, [[-73.76, -416.92], [-86.31, -425.13], [-112.58, -384.96], [-100.03, -376.75]], { customHeight: 8.2 }),
  makeSatelliteBuilding('sat-ov-30', '中華南路二段 324-326號 連棟街屋 (3R)', 'townhouse', 3, [[-195.24, -387.38], [-147.58, -394.96], [-147.03, -390.65], [-131.33, -393.36], [-129.69, -384.2], [-193.06, -373.91]]),
  makeSatelliteBuilding('sat-ov-31', '中華南路二段 328-340巷後方連棟透天 (3R)', 'townhouse', 3, [[-146.46, -356.17], [-146.46, -357.25], [-165.96, -354.54], [-167.6, -366.39], [-143.76, -369.11], [-140.49, -343.25], [-189.24, -336.74], [-191.97, -359.9], [-179.51, -361.53], [-178.96, -357.22], [-177.88, -357.22], [-178.97, -364.76], [-170.85, -365.85], [-169.21, -353.46]]),
  makeSatelliteBuilding('sat-ov-32', '中華南路二段 330-338號 連棟透天 (3R)', 'townhouse', 3, [[-129.14, -371.81], [-125.32, -344.88], [-137.78, -342.71], [-141.6, -370.18]]),
  makeSatelliteBuilding('sat-ov-33', '中華南路二段 340巷中段透天 (3R)', 'townhouse', 3, [[-138.85, -323.32], [-144.81, -323.31], [-144.82, -335.7], [-138.86, -335.71]]),
  makeSatelliteBuilding('sat-ov-34', '中華南路二段 340巷西段連棟透天 (3R)', 'townhouse', 3, [[-178.94, -330.29], [-147.53, -334.62], [-145.89, -322.24], [-176.76, -317.9]]),
  makeSatelliteBuilding('sat-ov-35', '中華南路二段 342-346號 連棟透天 (3R)', 'townhouse', 3, [[-123.15, -336.8], [-122.06, -324.41], [-135.06, -323.32], [-135.61, -336.25]]),
  makeSatelliteBuilding('sat-ov-36', '中華南路二段 352巷北側後方透天 (3R)', 'townhouse', 3, [[-136.13, -312.01], [-172.42, -306.59], [-173.51, -315.21], [-137.22, -320.09]]),
  makeSatelliteBuilding('sat-ov-37', '中華南路二段 348-350號 連棟透天 (3R)', 'townhouse', 3, [[-133.97, -318.47], [-122.59, -320.1], [-121.5, -313.1], [-132.88, -310.93]]),

  // =========================================================================
  // Section 3: 1k+940 ~ 2k+120 桃園玄明宮／東側埤塘／405號廠房／昇達橡膠工業／順發農機行
  // =========================================================================
  makeSatelliteBuilding('sat-ov-38', '桃園玄明宮（中華南路二段 354-3號）', 'temple', 2, [[-126.37, -296.39], [-126.37, -301.78], [-117.62, -302.13], [-114.46, -279.49], [-131.77, -278.07], [-133.95, -294.23]], { customHeight: 8.8, storeSign: '桃園玄明宮', signTheme: 'temple' }),
  makeSatelliteBuilding('sat-1963-l-pond', '桃園農田水利埤塘（1k+963 東側）', 'pond', 0, [[-70.98, -306.6], [-100.2, -294.83], [-90.86, -271.64], [-61.64, -283.41]], { customHeight: 0.6 }),
  makeSatelliteBuilding('sat-ov-39', '中華南路二段 354-3號後方民宅 (2R)', 'townhouse', 2, [[-146.93, -268.36], [-167.51, -264.57], [-169.14, -274.81], [-148.56, -278.6]]),
  makeSatelliteBuilding('sat-ov-41', '中華南路二段 368-372號後方住宅 (3R)', 'townhouse', 3, [[-131.76, -273.76], [-128.5, -256.53], [-138.79, -254.36], [-142.05, -272.14]]),
  makeSatelliteBuilding('sat-ov-42', '中華南路二段 372號西側住宅 (2R)', 'townhouse', 2, [[-156.12, -247.35], [-159.38, -261.35], [-146.92, -264.59], [-143.66, -250.05]]),
  makeSatelliteBuilding('sat-ov-43', '中華南路二段 368-372號 透天住宅 (3R)', 'townhouse', 3, [[-120.38, -263.54], [-114.42, -264.08], [-113.87, -255.46], [-120.37, -255.46]]),
  makeSatelliteBuilding('sat-ov-44', '中華南路二段 405號 大型鋼構廠房 (2M)', 'factory', 2, [[-88.4, -244.71], [-95.03, -259.92], [-58.09, -279.22], [-50.5, -264.14]], { customHeight: 8.6 }),
  makeSatelliteBuilding('sat-ov-46', '中華南路二段 376號後方建物 (2R)', 'townhouse', 2, [[-129.03, -249.52], [-127.94, -241.44], [-137.69, -239.82], [-138.78, -248.44]]),
  makeSatelliteBuilding('sat-2014-r', '中華南路二段 376號 鋼構廠房 (2M)', 'factory', 2, [[-111.78, -247.09], [-126.67, -245.22], [-123.14, -217.45], [-108.26, -219.32]], { customHeight: 7.6 }),
  makeSatelliteBuilding('sat-2031-l-sd', '昇達橡膠工業 北棟廠房 (2M)', 'factory', 2, [[-31.8, -244.09], [-50.65, -232.74], [-35.17, -207.04], [-16.33, -218.38]], { customHeight: 8.8, storeSign: '昇達橡膠', signTheme: 'factory' }),
  makeSatelliteBuilding('sat-2048-r', '中華南路二段 396-402號 街屋（順發農機行 3R）', 'townhouse', 3, [[-106.69, -210.46], [-123.06, -208.43], [-120.36, -186.6], [-103.99, -188.62]], { storeSign: '順發農機行', signTheme: 'shop' }),
  makeSatelliteBuilding('sat-2070-r', '中華南路二段 404-410號 店面（友介房地產 2R）', 'townhouse', 2, [[-103.74, -186.64], [-118.13, -184.86], [-115.92, -167], [-101.53, -168.78]], { storeSign: '友介房地產', signTheme: 'shop' }),
  makeSatelliteBuilding('sat-2090-l-sd', '昇達橡膠工業 411號 主廠房 (2M)', 'factory', 2, [[-5.14, -194.59], [-47.98, -168.8], [-31.47, -141.39], [11.37, -167.17]], { customHeight: 9.4, storeSign: '昇達橡膠 411號', signTheme: 'factory' }),
  makeSatelliteBuilding('sat-2099-l-sdoff', '昇達橡膠工業 臨路辦公樓 (2R)', 'townhouse', 2, [[-68.45, -158.28], [-80.32, -156.52], [-78.96, -146.62], [-67.09, -148.37]]),

  // =========================================================================
  // Section 4: 2k+108 ~ 2k+320 三號橋（桃園大圳）前後聚落
  // =========================================================================
  makeSatelliteBuilding('sat-2114-l', '中華南路二段 421-425號 連棟透天 (3R)', 'townhouse', 3, [[-56.55, -147.19], [-78.16, -143.1], [-76.23, -132.28], [-54.61, -136.36]]),
  makeSatelliteBuilding('sat-2136-l', '中華南路二段 433-435號 連棟透天 (3R)', 'townhouse', 3, [[-54.89, -128.04], [-74.27, -123.11], [-70.83, -109.53], [-51.45, -114.47]]),
  makeSatelliteBuilding('sat-2149-l', '中華南路二段 437號 透天住宅 (3R)', 'townhouse', 3, [[-51.34, -114.59], [-70.53, -108.96], [-67.69, -99.37], [-48.5, -105]]),
  makeSatelliteBuilding('sat-2161-r', '中華南路二段 446-452號 連棟透天 (3R)', 'townhouse', 3, [[-87.03, -93.34], [-102.22, -88.33], [-97.66, -75.09], [-82.46, -80.11]]),
  makeSatelliteBuilding('sat-2161-l', '中華南路二段 445號 嘉澤出所 (2R)', 'townhouse', 2, [[-52.2, -102.77], [-67.39, -97.73], [-63.8, -87.33], [-48.62, -92.37]], { storeSign: '嘉澤出所 445號', signTheme: 'shop' }),
  makeSatelliteBuilding('sat-2182-l', '中華南路二段 451-457號 連棟透天 (3R)', 'townhouse', 3, [[-46.19, -85.51], [-61.23, -80.05], [-56.8, -67.83], [-41.76, -73.28]]),
  makeSatelliteBuilding('sat-2199-l', '中華南路二段 459-461號 連棟透天 (3R)', 'townhouse', 3, [[-40.4, -69.52], [-55.44, -64.07], [-50.67, -50.91], [-35.62, -56.36]]),
  makeSatelliteBuilding('sat-2213-r', '中華南路二段 472-478號 連棟透天 (3R)', 'townhouse', 3, [[-70.36, -48.02], [-87.75, -41.72], [-80.25, -21.03], [-62.86, -27.34]]),
  makeSatelliteBuilding('sat-2221-l', '中華南路二段 463-473號 連棟街屋 (3R)', 'townhouse', 3, [[-33.62, -50.76], [-49.12, -45.11], [-42.92, -28.21], [-27.42, -33.86]]),
  // 2k+250 ~ 2k+282 West (Right) south of Bridge #3 is open vacant farmland (M-4-01 臨時施工便道 A=190m² & Plan 5) — no building
  makeSatelliteBuilding('sat-2264-l', '楊新路四段 616-620號 連棟透天 (3R)', 'townhouse', 3, [[-19.15, -11.57], [-34.6, -5.78], [-27.58, 12.94], [-12.13, 7.15]]),
  makeSatelliteBuilding('sat-2284-l', '楊新路四段 614號 寬屋頂住宅 (2R)', 'townhouse', 2, [[-9.9, 7.39], [-26.76, 13.71], [-20.8, 29.62], [-3.94, 23.31]]),
  makeSatelliteBuilding('sat-2293-r', '楊新路四段 595號 連棟農宅 (2R)', 'townhouse', 2, [[-40.81, 31.78], [-63.75, 40.38], [-59.54, 51.62], [-36.6, 43.02]]),
  makeSatelliteBuilding('sat-2310-l', '楊新路四段 592號 連棟農宅 (2R)', 'townhouse', 2, [[2.96, 30.33], [-18.11, 38.23], [-11.79, 55.08], [9.28, 47.19]]),

  // =========================================================================
  // Section 5: 2k+320 ~ 2k+925.50 楊新路四段開闊農田、仁北大型埤塘與台31線終點前建物
  // =========================================================================
  makeSatelliteBuilding('osm-pond-2506', '新屋仁北大型灌溉埤塘（2k+506 東側）', 'pond', 0, [[48.56, 205.16], [75.19, 274.06], [116.86, 251.73], [102.25, 228.43], [86.2, 212.0], [75.0, 202.5], [63.5, 201.0], [54.8, 200.8]], { customHeight: 0.6 }),
  makeSatelliteBuilding('sat-2627-r', '楊新路四段 農舍住宅 (2R)', 'townhouse', 2, [[60.8, 349.28], [47.69, 354.18], [52.59, 367.29], [65.71, 362.39]]),
  makeSatelliteBuilding('sat-2752-r', '楊新路四段 437號 農舍倉庫 (1M)', 'factory', 1, [[116.88, 463.92], [100.96, 469.87], [104.46, 479.24], [120.38, 473.29]], { customHeight: 5.6 }),
  makeSatelliteBuilding('sat-ov-51', '楊新路四段 431號 鋼構廠房', 'factory', 2, [[138.69, 504.46], [99.17, 527.66], [86.69, 505.59], [126.21, 482.92]], { customHeight: 8.6, storeSign: '431號 廠房', signTheme: 'factory' }),
  // 2k+898 ~ 2k+918 East (Left) is a private open parking lot (私人停車場) — no building
];

/**
 * High-precision local tangent projection from WGS84 (lat, lon) back to local Three.js XZ meters
 * calibrated directly against our exact TWD97->WGS84 forward transform at the corridor origin.
 */
const _originPlus100E = twd97ToWgs84(ROAD_ORIGIN_TWD97.e + 100, ROAD_ORIGIN_TWD97.n);
const _originPlus100N = twd97ToWgs84(ROAD_ORIGIN_TWD97.e, ROAD_ORIGIN_TWD97.n + 100);
const METERS_PER_DEG_LON = 100 / (_originPlus100E.lon - ROAD_ORIGIN_WGS84.lon);
const METERS_PER_DEG_LAT = 100 / (_originPlus100N.lat - ROAD_ORIGIN_WGS84.lat);

function wgs84ToLocalXZ(lat: number, lon: number): { x: number; z: number } {
  const x = (lon - ROAD_ORIGIN_WGS84.lon) * METERS_PER_DEG_LON;
  const z = -(lat - ROAD_ORIGIN_WGS84.lat) * METERS_PER_DEG_LAT;
  return { x, z };
}

interface OverpassElement {
  type: 'node' | 'way';
  id: number;
  lat?: number;
  lon?: number;
  nodes?: number[];
  tags?: Record<string, string>;
}

/**
 * Fetches live satellite-traced existing building footprints along the corridor from
 * OpenStreetMap Overpass API (same real-world footprint geometry aligned with Google Earth).
 */
export async function fetchOsmBuildingsAlongRoad(): Promise<ExistingBuilding[]> {
  let minLat = Infinity;
  let maxLat = -Infinity;
  let minLon = Infinity;
  let maxLon = -Infinity;
  for (const s of ROAD_STATIONS) {
    if (s.lat < minLat) minLat = s.lat;
    if (s.lat > maxLat) maxLat = s.lat;
    if (s.lon < minLon) minLon = s.lon;
    if (s.lon > maxLon) maxLon = s.lon;
  }

  const params = new URLSearchParams({
    south: (minLat - 0.0018).toFixed(6),
    west: (minLon - 0.0022).toFixed(6),
    north: (maxLat + 0.0018).toFixed(6),
    east: (maxLon + 0.0022).toFixed(6),
  });

  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), 16000);

  try {
    const res = await fetch(`/api/osm/buildings?${params.toString()}`, {
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error(`Overpass proxy HTTP ${res.status}`);
    }
    const json = (await res.json()) as { elements?: OverpassElement[] };
    const elements = json.elements ?? [];

    const nodeMap = new Map<number, { lat: number; lon: number }>();
    for (const el of elements) {
      if (el.type === 'node' && el.lat !== undefined && el.lon !== undefined) {
        nodeMap.set(el.id, { lat: el.lat, lon: el.lon });
      }
    }

    const result: ExistingBuilding[] = [];
    for (const el of elements) {
      if (el.type !== 'way' || !el.nodes || el.nodes.length < 4) continue;

      const ptsWgs: Array<{ lon: number; lat: number }> = [];
      for (const nid of el.nodes) {
        const nd = nodeMap.get(nid);
        if (nd) ptsWgs.push({ lon: nd.lon, lat: nd.lat });
      }
      if (ptsWgs.length < 4) continue;
      if (
        ptsWgs.length > 3 &&
        ptsWgs[0].lon === ptsWgs[ptsWgs.length - 1].lon &&
        ptsWgs[0].lat === ptsWgs[ptsWgs.length - 1].lat
      ) {
        ptsWgs.pop();
      }
      if (ptsWgs.length < 3) continue;

      const ptsLocal = ensureCcwGeodetic(ptsWgs.map((p) => wgs84ToLocalXZ(p.lat, p.lon)));
      let cx = 0;
      let cz = 0;
      let minX = Infinity;
      let maxX = -Infinity;
      let minZ = Infinity;
      let maxZ = -Infinity;
      for (const p of ptsLocal) {
        cx += p.x;
        cz += p.z;
        if (p.x < minX) minX = p.x;
        if (p.x > maxX) maxX = p.x;
        if (p.z < minZ) minZ = p.z;
        if (p.z > maxZ) maxZ = p.z;
      }
      cx /= ptsLocal.length;
      cz /= ptsLocal.length;

      let bestStation = ROAD_STATIONS[0];
      let bestDist = Infinity;
      for (const st of ROAD_STATIONS) {
        const d = Math.hypot(cx - st.localX, cz - st.localZ);
        if (d < bestDist) {
          bestDist = d;
          bestStation = st;
        }
      }

      if (bestDist > 160 || bestDist < 7.5) continue;

      const relX = cx - bestStation.localX;
      const relZ = cz - bestStation.localZ;
      const signedOffset = relX * bestStation.rightDirX + relZ * bestStation.rightDirZ;
      const side: 'left' | 'right' = signedOffset < 0 ? 'left' : 'right';

      const tags = el.tags ?? {};
      const bTag = (tags.building ?? 'yes').toLowerCase();
      let kind: BuildingKind = 'townhouse';
      if (bTag === 'industrial' || bTag === 'warehouse' || bTag === 'factory') {
        kind = 'factory';
      } else if (bTag === 'apartments' || bTag === 'residential') {
        kind = Number(tags['building:levels'] ?? 0) >= 5 ? 'apartment' : 'townhouse';
      } else if (bTag === 'temple' || bTag === 'shrine') {
        kind = 'temple';
      } else if (bTag === 'shed' || bTag === 'garage' || bTag === 'greenhouse') {
        kind = 'shed';
      }

      const parsedLevels = Number(tags['building:levels']);
      const floors =
        Number.isFinite(parsedLevels) && parsedLevels > 0
          ? Math.min(12, Math.round(parsedLevels))
          : kind === 'factory'
            ? 2
            : kind === 'shed'
              ? 1
              : 3;

      const parsedHeight = Number(String(tags.height ?? '').replace(/[^\d.]/g, ''));
      const height =
        Number.isFinite(parsedHeight) && parsedHeight >= 2.5
          ? parsedHeight
          : kind === 'factory'
            ? 7.8
            : kind === 'shed'
              ? 4.0
              : floors * 3.3 + 0.8;

      const centerWgs = localXZToWgs84(cx, cz);
      const name =
        tags.name || tags['addr:housenumber']
          ? `${tags['addr:street'] ?? '鄰路既有建物'} ${tags['addr:housenumber'] ?? tags.name ?? ''}`.trim()
          : `OSM 實景建物 #${String(el.id).slice(-5)}`;

      result.push({
        id: `osm-${el.id}`,
        name,
        kind,
        side,
        chainage: bestStation.chainage,
        lateralOffset: signedOffset,
        lengthAlongRoad: Math.max(4, maxZ - minZ),
        depthFromRoad: Math.max(4, maxX - minX),
        floors,
        height,
        useExactPolygon: true,
        localX: cx,
        localZ: cz,
        baseElev: bestStation.groundElev,
        yawRad: 0,
        streetFaceSign: 1,
        lat: centerWgs.lat,
        lon: centerWgs.lon,
        footprintLocal: ptsLocal,
        footprintWgs84: ptsLocal.map((p) => localXZToWgs84(p.x, p.z)),
        source: 'osm',
      });
    }

    return result;
  } finally {
    window.clearTimeout(timeoutId);
  }
}
