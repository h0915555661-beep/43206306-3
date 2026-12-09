export type ConstructionStageId = 'completed' | 'stage1' | 'stage2' | 'bridge_detour';

export type TrafficSegmentId = 'seg1' | 'seg2' | 'seg3' | 'seg4' | 'seg5' | 'seg6';

export interface StageWorkSubZone {
  startCh: number;
  endCh: number;
  /** Signed lateral offsets (m, -Left/East, +Right/West) for the fenced construction zone */
  workUStart: number;
  workUEnd: number;
  /** Signed lateral offsets (m) for the open two-way temporary traffic carriageway */
  laneUStart: number;
  laneUEnd: number;
  /** Side of the road facing traffic where the continuous Jersey barrier + Type-A fence runs */
  fenceSide: 'left' | 'right' | 'both';
  /** Optional temporary checkered steel plate zone protecting Stage-1 new ditch covers */
  steelPlate?: {
    uStart: number;
    uEnd: number;
    areaM2: number;
    label: string;
  };
  /** Whether underground cable duct trenching happens in this sub-zone during this stage */
  hasCableDuctWork: boolean;
  /** Whether a temporary pedestrian walkway is maintained on the left (-7.5..-5.8m) */
  hasLeftWalkway?: boolean;
}

export interface StageSegmentPlan {
  sideLabel: string;
  workWidthLabel: string;
  openLaneLabel: string;
  summary: string;
  tasks: string[];
  trafficMeasures: string[];
  fenceSummary: string;
  subZones: StageWorkSubZone[];
}

export interface TrafficMaintenanceSegment {
  id: TrafficSegmentId;
  index: number;
  code: string;
  name: string;
  roadSegment: string;
  startCh: number;
  endCh: number;
  chainageRange: string;
  cableDuctSide: '右側(西)' | '右轉左側(2k+120切換)' | '左側(東)' | '居中/左側(東)';
  sheetRefs: string;
  stage1: StageSegmentPlan;
  stage2: StageSegmentPlan;
  hasBridgeDetour?: 'bridge3' | 'bridge4';
}

export interface BridgeDetourSpec {
  id: 'bridge3' | 'bridge4';
  segmentId: TrafficSegmentId;
  name: string;
  canalName: string;
  sheetRef: string;
  bridgeCenterCh: number;
  /** Enclosed main-road bridge rebuild span */
  workStartCh: number;
  workEndCh: number;
  /** Temporary detour bypass road entry/exit chainages on the West (+Right) side */
  detourStartCh: number;
  detourEndCh: number;
  /** Lateral offset (+Right/West) of temporary steel bridge centerline */
  detourPeakU: number;
  /** Single C2-continuous quintic S-curve transition parameters (zero intermediate kinks) */
  detourCurve: {
    northStartCh: number;
    northEndCh: number;
    southStartCh: number;
    southEndCh: number;
    mainU: number;
    peakU: number;
  };
  detourRoadWidth: number;
  steelBridgeLength: number;
  steelBridgeWidth: number;
  steelPlateZones: Array<{ startCh: number; endCh: number; uStart: number; uEnd: number; areaM2: number }>;
  summary: string;
  tasks: string[];
  trafficMeasures: string[];
}

export interface TrafficCadSheetItem {
  id: string;
  title: string;
  range: string;
  category: '總覽與橫斷面' | '平面交維圖' | '橋梁鋼便橋';
  src: string;
}

export const CONSTRUCTION_STAGE_META: Record<
  ConstructionStageId,
  { label: string; shortLabel: string; description: string }
> = {
  completed: {
    label: '完工設計狀態',
    shortLabel: '完工狀態',
    description: '顯示最終拓寬完工之 15.0m 道路、人行道、標線與照明設施。',
  },
  stage1: {
    label: '第1階段半半施工',
    shortLabel: '第1階段施工',
    description: '先行圍設一側施作排水側溝、擋土結構與路基拓寬，另一側維持 ≥5.4m 雙向通車。',
  },
  stage2: {
    label: '第2階段半半施工',
    shortLabel: '第2階段施工',
    description: '切換圍設纜線管路側進行共同管溝開挖埋設與側溝施作，已完工側溝鋪設花紋鋼板維持雙向通行。',
  },
  bridge_detour: {
    label: '三號・四號橋鋼便橋改道',
    shortLabel: '橋梁鋼便橋',
    description: '路權外西側搭設臨時鋼便橋 (L=6.5×W=6.0m) 與 7m 施工便道，主線封閉進行橋梁拓寬與抬升改建。',
  },
};

export const TRAFFIC_MAINTENANCE_SEGMENTS: TrafficMaintenanceSegment[] = [
  {
    id: 'seg1',
    index: 1,
    code: '交維路段 1',
    name: '中華南路二段北段 (聚落與金滿意社區)',
    roadSegment: '中華南路二段',
    startCh: 1625,
    endCh: 1940,
    chainageRange: '1k+625 ~ 1k+940',
    cableDuctSide: '右側(西)',
    sheetRefs: '圖(1)~(3) · M-3-01~03',
    stage1: {
      sideLabel: '左側(東) 施工',
      workWidthLabel: '寬 4.0~5.0m',
      openLaneLabel: '右側維持 ≥5.40m 雙向車道',
      summary: '左側(東)圍設施作新設排水側溝、人行道與路燈基礎，右側維持雙向通行。',
      tasks: [
        '施作左側(東) 拓寬排水 U 型側溝與箱涵銜接',
        '施作左側(東) 1.7m 人行道基座、緣石與路燈管路',
        '保留既有右側(西)路面供雙向車輛通行，民宅車庫前以交通錐區隔',
      ],
      trafficMeasures: [
        '甲種圍籬 H=2.4m (L=313m) + 活動式預鑄紐澤西護欄 (L=343m)',
        '路口 10m 內改設半阻隔式甲種圍籬維持轉向視距',
        '民宅及騎樓出入口設交通錐含連桿 (L=56m+62m)',
      ],
      fenceSummary: '甲種圍籬 313m · 紐澤西護欄 343m',
      subZones: [
        {
          startCh: 1625,
          endCh: 1940,
          workUStart: -7.5,
          workUEnd: -2.4,
          laneUStart: -1.8,
          laneUEnd: 4.8,
          fenceSide: 'right',
          hasCableDuctWork: false,
        },
      ],
    },
    stage2: {
      sideLabel: '右側(西) 施工',
      workWidthLabel: '寬約 6.7m',
      openLaneLabel: '左側維持 ≥5.40m 雙向車道 + 1.7m 人行道',
      summary: '右側(西)開挖埋設地下纜線共同管溝與側溝；左側新設溝蓋板鋪設臨時花紋鋼板 (502m²) 保護通車。',
      tasks: [
        '開挖埋設右側(西) 地下纜線共同管溝 (E/T 管) 並以 CLSM 回填',
        '施作右側(西) 聚落側排水側溝、既有巷口銜接與路面假修復 (再生 AC t=5cm)',
        '左側已完工之新設溝蓋板全面覆蓋臨時花紋鋼板 (A=502m²) 供交維車道通行',
      ],
      trafficMeasures: [
        '甲種圍籬 H=2.4m (L=217m+58m) + 紐澤西護欄 (L=251m+73m)',
        '左側新設溝蓋板鋪設臨時覆蓋花紋鋼板 A=502m²',
        '右側 234~352 巷口與民宅車庫設交通錐含連桿（民宅前不加警示燈）',
      ],
      fenceSummary: '甲種圍籬 275m · 紐澤西護欄 324m · 鋼板 502m²',
      subZones: [
        {
          startCh: 1625,
          endCh: 1940,
          workUStart: 0.6,
          workUEnd: 7.5,
          laneUStart: -5.6,
          laneUEnd: 0.1,
          fenceSide: 'left',
          hasCableDuctWork: true,
          hasLeftWalkway: true,
          steelPlate: {
            uStart: -6.4,
            uEnd: -5.4,
            areaM2: 502,
            label: '保護新設溝蓋板・臨時花紋鋼板 A=502m²',
          },
        },
      ],
    },
  },
  {
    id: 'seg2',
    index: 2,
    code: '交維路段 2',
    name: '中華南路二段南段 (玄明宮・昇達橡膠・警派出所彎道)',
    roadSegment: '中華南路二段',
    startCh: 1940,
    endCh: 2220,
    chainageRange: '1k+940 ~ 2k+220',
    cableDuctSide: '右轉左側(2k+120切換)',
    sheetRefs: '圖(3)~(5) · M-3-03~05',
    stage1: {
      sideLabel: '1k+940~2k+120 左側 / 2k+120~2k+220 右側',
      workWidthLabel: '寬 4.0~5.5m',
      openLaneLabel: '對側維持 ≥5.40m 雙向車道',
      summary: '配合纜線管路於 2k+120 (430巷口) 換側，北段先做左側(東)側溝與人行道，南段彎道先做右側(西)拓寬側溝。',
      tasks: [
        '1k+940~2k+120：施作左側(東) 排水側溝、人行道與路基拓寬',
        '2k+120~2k+220：切換施作右側(西) 彎道段排水側溝與超高路基拓寬',
        '430 巷與昇達橡膠出入口採半阻隔式圍籬與交通錐維持大型車出入',
      ],
      trafficMeasures: [
        '北段左側甲種圍籬 159m + 紐澤西護欄 187m',
        '南段右側甲種圍籬 84m + 紐澤西護欄 108m',
        '昇達橡膠與民宅出入口設交通錐含連桿 (L=32m+34m+23m)',
      ],
      fenceSummary: '甲種圍籬 243m · 紐澤西護欄 295m',
      subZones: [
        {
          startCh: 1940,
          endCh: 2116,
          workUStart: -7.5,
          workUEnd: -2.4,
          laneUStart: -1.8,
          laneUEnd: 4.8,
          fenceSide: 'right',
          hasCableDuctWork: false,
        },
        {
          startCh: 2124,
          endCh: 2220,
          workUStart: 2.2,
          workUEnd: 7.5,
          laneUStart: -5.2,
          laneUEnd: 1.6,
          fenceSide: 'left',
          hasCableDuctWork: false,
        },
      ],
    },
    stage2: {
      sideLabel: '1k+940~2k+120 右側 / 2k+120~2k+220 左側',
      workWidthLabel: '寬約 6.5~8.5m',
      openLaneLabel: '對側維持 ≥5.40~6.50m 雙向車道',
      summary: '全面施作地下纜線共同管溝（於 2k+120 由右側斜切過路至左側），完工側溝局部覆蓋花紋鋼板維持通行。',
      tasks: [
        '1k+940~2k+120：右側(西) 開挖埋設纜線共同管溝與側溝，左側溝蓋板覆蓋花紋鋼板 (A=157m²)',
        '2k+120~2k+220：左側(東) 警派出所前開挖埋設纜線管路、人行道與側溝',
        '2k+140~2k+160 右側新設溝蓋板鋪設臨時花紋鋼板 (A=30m²) 保護行車',
      ],
      trafficMeasures: [
        '北段右側甲種圍籬 164m + 紐澤西護欄 180m + 左側鋼板 157m²',
        '南段左側甲種圍籬 89m + 紐澤西護欄 102m + 右側鋼板 30m²',
        '2k+120 (430巷口) 採漸變導引維持雙向 5.4m 車道順接',
      ],
      fenceSummary: '甲種圍籬 253m · 紐澤西護欄 282m · 鋼板 187m²',
      subZones: [
        {
          startCh: 1940,
          endCh: 2116,
          workUStart: 0.6,
          workUEnd: 7.5,
          laneUStart: -5.6,
          laneUEnd: 0.1,
          fenceSide: 'left',
          hasCableDuctWork: true,
          hasLeftWalkway: true,
          steelPlate: {
            uStart: -6.4,
            uEnd: -5.4,
            areaM2: 157,
            label: '保護新設溝蓋板・臨時花紋鋼板 A=157m²',
          },
        },
        {
          startCh: 2124,
          endCh: 2220,
          workUStart: -7.5,
          workUEnd: -0.2,
          laneUStart: 0.4,
          laneUEnd: 6.4,
          fenceSide: 'right',
          hasCableDuctWork: true,
          steelPlate: {
            uStart: 5.7,
            uEnd: 6.7,
            areaM2: 30,
            label: '保護新設溝蓋板・臨時花紋鋼板 A=30m²',
          },
        },
      ],
    },
  },
  {
    id: 'seg3',
    index: 3,
    code: '交維路段 3',
    name: '三號橋 (桃園大圳・480巷・圳禾路口)',
    roadSegment: '中華南路二段 / 楊新路四段',
    startCh: 2220,
    endCh: 2260,
    chainageRange: '2k+220 ~ 2k+260',
    cableDuctSide: '左側(東)',
    sheetRefs: '圖(5) · M-4-01 (三號橋鋼便橋)',
    hasBridgeDetour: 'bridge3',
    stage1: {
      sideLabel: '橋梁前置拓寬完工・右側銜接施工',
      workWidthLabel: '寬 4.5~5.5m',
      openLaneLabel: '三號橋面維持 ≥9.6m 雙向通車',
      summary: '三號橋(交維路段7)依圖 M-4-01 先行以西側鋼便橋完成拓寬後，第1階段進行橋台兩端右側(西)側溝銜接。',
      tasks: [
        '三號橋拓寬改建 (全寬 14.0m × 全長 8.6m) 已於前置階段完成',
        '第1階段進行 480 巷口與橋台右側(西) 排水側溝及路肩順接',
        '保留橋面與左側(東) 寬敞車道維持雙向通行',
      ],
      trafficMeasures: [
        '480 巷口與橋台兩端設半阻隔式甲種圍籬 (L=9.6m×2) + 乙種圍籬',
        '三號橋改建前置期需啟用西側臨時鋼便橋 (切換「橋梁鋼便橋」檢視)',
      ],
      fenceSummary: '半阻隔式圍籬 19.2m · 鋼便橋前置完成',
      subZones: [
        {
          startCh: 2220,
          endCh: 2260,
          workUStart: 3.0,
          workUEnd: 7.5,
          laneUStart: -5.4,
          laneUEnd: 2.2,
          fenceSide: 'left',
          hasCableDuctWork: false,
        },
      ],
    },
    stage2: {
      sideLabel: '左側(東) 纜線過橋與人行道施工',
      workWidthLabel: '寬約 6.5~7.5m',
      openLaneLabel: '右側維持 ≥5.50~6.00m 雙向車道',
      summary: '利用已完成拓寬之三號橋右側空間維持雙向通車，左側(東)進行地下纜線附掛/過橋銜接與人行道施作。',
      tasks: [
        '施作左側(東) 纜線共同管溝過橋銜接與手孔接續',
        '施作圳禾路口及三號橋左側(東) 人行道護欄與路面鋪築',
        '右側維持 ≥5.50m 雙向車道順接路段 4',
      ],
      trafficMeasures: [
        '圳禾路口與橋端採半阻隔式甲種圍籬 (L=9.6m + 11.6m)',
        '路口維持交維引導與雙向臨時指向標線',
      ],
      fenceSummary: '半阻隔式圍籬 21.2m · 紐澤西護欄銜接',
      subZones: [
        {
          startCh: 2220,
          endCh: 2260,
          workUStart: -7.5,
          workUEnd: -0.5,
          laneUStart: 0.2,
          laneUEnd: 6.2,
          fenceSide: 'right',
          hasCableDuctWork: true,
        },
      ],
    },
  },
  {
    id: 'seg4',
    index: 4,
    code: '交維路段 4',
    name: '楊新路四段中段 (580巷・埤塘・478巷農田段)',
    roadSegment: '楊新路四段',
    startCh: 2260,
    endCh: 2650,
    chainageRange: '2k+260 ~ 2k+650',
    cableDuctSide: '左側(東)',
    sheetRefs: '圖(5)~(8) · M-3-05~08',
    stage1: {
      sideLabel: '右側(西) 施工',
      workWidthLabel: '寬 5.5m',
      openLaneLabel: '左側維持 6.35~7.45m 雙向車道',
      summary: '右側(西)農田側全線圍設施作擋土牆、排水側溝與路堤拓寬，左側維持寬裕雙向車道。',
      tasks: [
        '施作右側(西) 農田側擋土結構、排水側溝與路基填築拓寬',
        '478 巷西側路口以半阻隔式圍籬維持農用與社區車輛視距',
        '左側(東) 維持 6.35~7.45m 雙向交維車道通行',
      ],
      trafficMeasures: [
        '甲種圍籬 H=2.4m (L=295m+65m) + 活動式預鑄紐澤西護欄 (L=324m+79m)',
        '四段 478 巷口兩側設半阻隔式甲種圍籬 (L=10.6m + 9.6m) + 乙種圍籬',
      ],
      fenceSummary: '甲種圍籬 360m · 紐澤西護欄 403m',
      subZones: [
        {
          startCh: 2260,
          endCh: 2650,
          workUStart: 2.0,
          workUEnd: 7.5,
          laneUStart: -5.6,
          laneUEnd: 1.4,
          fenceSide: 'left',
          hasCableDuctWork: false,
        },
      ],
    },
    stage2: {
      sideLabel: '左側(東) 施工',
      workWidthLabel: '寬 8.0~8.2m',
      openLaneLabel: '右側維持 5.80~6.00m 雙向車道',
      summary: '左側(東)全面開挖埋設地下纜線共同管溝、埤塘段護欄與人行道，右側已完工路幅維持雙向通車。',
      tasks: [
        '開挖埋設左側(東) 地下纜線共同管溝 (E/T 管) 及人手孔結構',
        '施作左側(東) 排水側溝、埤塘側防撞護欄與 1.7m 人行道',
        '2k+260~2k+300 右側新設溝蓋板鋪設臨時覆蓋花紋鋼板 (A=60m²) 維持行車',
      ],
      trafficMeasures: [
        '甲種圍籬 H=2.4m (L=290m+92m) + 紐澤西護欄 (L=306m+170m)',
        '四段 580 巷與 478 巷口設半阻隔式甲種圍籬 (L=12.6m + 13.6m) 及交通錐',
        '2k+260~2k+300 右側臨時覆蓋花紋鋼板 A=60m²',
      ],
      fenceSummary: '甲種圍籬 382m · 紐澤西護欄 476m · 鋼板 60m²',
      subZones: [
        {
          startCh: 2260,
          endCh: 2650,
          workUStart: -7.5,
          workUEnd: 0.4,
          laneUStart: 0.9,
          laneUEnd: 6.7,
          fenceSide: 'right',
          hasCableDuctWork: true,
          steelPlate: {
            uStart: 5.8,
            uEnd: 6.8,
            areaM2: 60,
            label: '2k+260~2k+300 保護新設溝蓋板・鋼板 A=60m²',
          },
        },
      ],
    },
  },
  {
    id: 'seg5',
    index: 5,
    code: '交維路段 5',
    name: '四號橋及抬升引道段 (三七北圳幹線・435巷)',
    roadSegment: '楊新路四段',
    startCh: 2650,
    endCh: 2800,
    chainageRange: '2k+650 ~ 2k+800',
    cableDuctSide: '左側(東)',
    sheetRefs: '圖(8)~(9) · M-4-02 (四號橋鋼便橋)',
    hasBridgeDetour: 'bridge4',
    stage1: {
      sideLabel: '主線橋梁全幅封閉改建・西側鋼便橋改道',
      workWidthLabel: '全幅 15.0m 抬升改建 (+1.15m)',
      openLaneLabel: '西側臨時施工便道與鋼便橋 7.0m 雙向改道',
      summary: '四號橋較原路面抬升 1.15m，全期於右側(西)路權外搭設臨時鋼便橋與 7m 施工便道維持雙向改道。',
      tasks: [
        '於右側(西) 路權外搭設四號橋臨時鋼便橋 (L=6.5×W=6.0m) 及雙向施工便道 (W=7.0m)',
        '主線 2k+680~2k+755 封閉進行四號橋拓寬改建 (15.0m×8.7m) 與橋面抬升 +1.15m',
        '兩端進出便道處鋪設臨時覆蓋花紋鋼板 (A=105m² + 67m²) 保護排水側溝',
      ],
      trafficMeasures: [
        '西側便道兩側設活動式紐澤西護欄 (L=83m+75m+22m+17m) 與反光導標 @1m',
        '主線橋端設半阻隔式甲種圍籬 (L=5.6m+15.6m) 全面封閉橋體工區',
        '四段 435 巷口以交通錐含警示燈 (L=34m) 與臨時鋼板 (A=67m²) 維持進出',
      ],
      fenceSummary: '鋼便橋 6.5×6m · 便道護欄 197m · 鋼板 172m²',
      subZones: [
        {
          startCh: 2680,
          endCh: 2756,
          workUStart: -7.5,
          workUEnd: 7.5,
          laneUStart: 8.5,
          laneUEnd: 15.5,
          fenceSide: 'both',
          hasCableDuctWork: false,
        },
      ],
    },
    stage2: {
      sideLabel: '沿用西側鋼便橋改道・左側管路與橋面銜接',
      workWidthLabel: '左側(東) 纜線與引道全幅銜接',
      openLaneLabel: '沿用西側臨時鋼便橋 7.0m 雙向改道',
      summary: '第2階段持續沿用四號橋臨時鋼便橋與便道，施作左側(東)地下纜線過橋銜接、人行道及兩端引道鋪裝。',
      tasks: [
        '沿用第1階段西側臨時鋼便橋與便道，確保橋梁引道爬升銜接施工安全',
        '施作左側(東) 纜線共同管溝過橋接續、橋面護欄、人行道與照明管路',
        '2k+760~2k+800 銜接路段 6 進行左側管路開挖 (甲種圍籬 L=46m + 紐澤西護欄 L=46m)',
      ],
      trafficMeasures: [
        '沿用西側鋼便橋紐澤西護欄 (L=83m+17m) 與兩端臨時花紋鋼板 (A=105m² + 67m²)',
        '2k+760~2k+800 左側增設甲種圍籬 46m + 紐澤西護欄 46m',
      ],
      fenceSummary: '沿用鋼便橋與鋼板 172m² · 新增圍籬 46m',
      subZones: [
        {
          startCh: 2680,
          endCh: 2756,
          workUStart: -7.5,
          workUEnd: 7.5,
          laneUStart: 8.5,
          laneUEnd: 15.5,
          fenceSide: 'both',
          hasCableDuctWork: true,
        },
        {
          startCh: 2756,
          endCh: 2800,
          workUStart: -7.5,
          workUEnd: 0.2,
          laneUStart: 0.8,
          laneUEnd: 6.8,
          fenceSide: 'right',
          hasCableDuctWork: true,
        },
      ],
    },
  },
  {
    id: 'seg6',
    index: 6,
    code: '交維路段 6',
    name: '楊新路四段南端終點 (銜接台31線高鐵南路七段)',
    roadSegment: '楊新路四段',
    startCh: 2800,
    endCh: 2925.5,
    chainageRange: '2k+800 ~ 2k+925.5',
    cableDuctSide: '左側(東)',
    sheetRefs: '圖(10) · M-3-10',
    stage1: {
      sideLabel: '右側(西) 施工',
      workWidthLabel: '寬 5.5m',
      openLaneLabel: '左側維持 7.40~7.90m 雙向車道',
      summary: '右側(西)施作排水側溝、三車道加寬漸變段路基與高鐵南路七段路口銜接，左側維持雙向通車。',
      tasks: [
        '施作右側(西) 排水側溝、加寬左轉/直右轉車道路基與標線型人行道基底',
        '高鐵南路七段口採半阻隔式圍籬維持幹道轉向視距與交維指揮',
        '左側(東) 維持 7.40~7.90m 雙向交維車道銜接台31線',
      ],
      trafficMeasures: [
        '甲種圍籬 H=2.4m (L=112m) + 活動式預鑄紐澤西護欄 (L=125m)',
        '2k+925 終點路口設半阻隔式甲種圍籬 (L=9.6m) + 乙種圍籬 (L=3.4m)',
      ],
      fenceSummary: '甲種圍籬 112m · 紐澤西護欄 125m',
      subZones: [
        {
          startCh: 2800,
          endCh: 2924,
          workUStart: 2.0,
          workUEnd: 7.5,
          laneUStart: -5.6,
          laneUEnd: 1.4,
          fenceSide: 'left',
          hasCableDuctWork: false,
        },
      ],
    },
    stage2: {
      sideLabel: '左側(東) 施工',
      workWidthLabel: '寬 7.6m',
      openLaneLabel: '右側維持 6.20~6.40m 雙向車道',
      summary: '左側(東)開挖埋設地下纜線共同管溝、人行道與路口號誌管路，右側完工路面維持雙向通車至高鐵南路。',
      tasks: [
        '開挖埋設左側(東) 地下纜線共同管溝 (E/T 管) 及終點匯接人手孔',
        '施作左側(東) 排水側溝、人行道及台31線口行人穿越道斜坡道',
        '右側完工路幅維持 6.20~6.40m 雙向交維車道與路口交義人員引導',
      ],
      trafficMeasures: [
        '甲種圍籬 H=2.4m (L=112m) + 紐澤西護欄 (L=126m)',
        '2k+925 終點路口改設半阻隔式甲種圍籬 (L=10.6m) + 乙種圍籬 (L=3.4m)',
        '左側私人停車場與空地出入口以交通錐含連桿 (L=6m+18m) 區隔',
      ],
      fenceSummary: '甲種圍籬 112m · 紐澤西護欄 126m',
      subZones: [
        {
          startCh: 2800,
          endCh: 2924,
          workUStart: -7.5,
          workUEnd: 0.1,
          laneUStart: 0.7,
          laneUEnd: 6.8,
          fenceSide: 'right',
          hasCableDuctWork: true,
        },
      ],
    },
  },
];

export const BRIDGE_DETOUR_SPECS: BridgeDetourSpec[] = [
  {
    id: 'bridge3',
    segmentId: 'seg3',
    name: '三號橋施工中臨時鋼便橋及施工便道',
    canalName: '桃園大圳',
    sheetRef: '圖 M-4-01 (交維路段 7)',
    bridgeCenterCh: 2243.5,
    workStartCh: 2233.5,
    workEndCh: 2252.5,
    detourStartCh: 2214,
    detourEndCh: 2278,
    detourPeakU: 10.8,
    detourCurve: {
      northStartCh: 2214,
      northEndCh: 2236,
      southStartCh: 2251,
      southEndCh: 2278,
      mainU: 0.0,
      peakU: 10.8,
    },
    detourRoadWidth: 6.6,
    steelBridgeLength: 6.5,
    steelBridgeWidth: 6.0,
    steelPlateZones: [],
    summary: '於三號橋西側(右側)路權外租地搭設 6.5m×6.0m 鋼便橋與 7.0m 雙向便道，北端經 480 巷口平順繞行避開 478 號民宅，南端經空地順接主線。',
    tasks: [
      '路權外西側鋪設臨時再生瀝青混凝土便道 (t=5cm, A=18m² + 190m²)',
      '跨越桃園大圳搭設三號橋施工中臨時鋼便橋 (L=6.5m × W=6.0m)',
      '主線 2k+233~2k+252 全幅封閉進行三號橋拓寬改建 (全寬 14.0m × 全長 8.6m)',
      '圳禾路口封閉導引改道九斗橋路口 (拒3 道路封閉 + 改道告示牌)',
    ],
    trafficMeasures: [
      '橋端設半阻隔式甲種圍籬 (L=18.6m×2) + 乙種圍籬 (3.4m×2)',
      '便道外側設活動式紐澤西護欄與反光導標 @1m (L=29m) 及臨時黃標線',
      '兩端 150m/300m 設限速 30、道路施工、車輛改道標誌及義交指揮',
    ],
  },
  {
    id: 'bridge4',
    segmentId: 'seg5',
    name: '四號橋施工中臨時鋼便橋及施工便道',
    canalName: '三七北圳幹線',
    sheetRef: '圖 M-4-02 (交維路段 8)',
    bridgeCenterCh: 2733.5,
    workStartCh: 2683,
    workEndCh: 2753,
    detourStartCh: 2652,
    detourEndCh: 2782,
    detourPeakU: 10.8,
    detourCurve: {
      northStartCh: 2652,
      northEndCh: 2684,
      southStartCh: 2753,
      southEndCh: 2782,
      mainU: 0.0,
      peakU: 10.8,
    },
    detourRoadWidth: 6.8,
    steelBridgeLength: 6.5,
    steelBridgeWidth: 6.0,
    steelPlateZones: [
      { startCh: 2663, endCh: 2682, uStart: 5.2, uEnd: 8.4, areaM2: 105 },
      { startCh: 2760, endCh: 2774, uStart: 5.2, uEnd: 8.4, areaM2: 67 },
    ],
    summary: '四號橋抬升 +1.15m 改建期間（涵蓋第1與第2階段），於西側路權外搭設 6.5m×6.0m 鋼便橋與 136m 長臨時施工便道，於 435 巷口內縮順接避開 431 號廠房。',
    tasks: [
      '路權外西側鋪設臨時再生瀝青混凝土便道 (t=5cm, A=578m² + 453m²)',
      '跨越三七北圳幹線搭設四號橋施工中臨時鋼便橋 (L=6.5m × W=6.0m)',
      '兩端出入口鋪設臨時覆蓋花紋鋼板 (北端 A=105m² / 南端 A=67m²) 保護排水溝',
      '主線 2k+682~2k+756 全幅封閉進行四號橋改建 (15.0m×8.7m) 與前後路堤爬升銜接',
    ],
    trafficMeasures: [
      '便道兩側佈設活動式紐澤西護欄 (L=83m+75m+22m+17m) 與反光導標 @1m',
      '橋端設半阻隔式甲種圍籬 (L=5.6m+15.6m) + 乙種圍籬 (L=3.4m×2)',
      '四段 435 巷與民宅出入口以交通錐含警示燈 (L=34m) 維持進出動線',
    ],
  },
];

export const TRAFFIC_CAD_SHEETS: TrafficCadSheetItem[] = [
  {
    id: 'tm-overview',
    title: '纜線管路分布型態、路段1~6示意圖與半半施工總圖',
    range: '1k+625 ~ 2k+925.5',
    category: '總覽與橫斷面',
    src: '/assets/aistudio/image_359726b4.png',
  },
  {
    id: 'tm-xsec-1',
    title: '半半施工兩階段橫斷面交維配置圖 (民宅聚落側・纜線靠右)',
    range: '第1階段 / 第2階段',
    category: '總覽與橫斷面',
    src: '/assets/aistudio/image_3160d678.png',
  },
  {
    id: 'tm-xsec-2',
    title: '半半施工兩階段橫斷面交維配置圖 (農田段・纜線居中/靠左)',
    range: '第1階段 / 第2階段',
    category: '總覽與橫斷面',
    src: '/assets/aistudio/image_7788831c.png',
  },
  {
    id: 'tm-plan-1',
    title: '第1・第2階段半半施工交通維持布設示意圖 (1)',
    range: '1k+625 ~ 1k+760',
    category: '平面交維圖',
    src: '/assets/aistudio/image_63055b74.png',
  },
  {
    id: 'tm-plan-2',
    title: '第1・第2階段半半施工交通維持布設示意圖 (2)',
    range: '1k+760 ~ 1k+900',
    category: '平面交維圖',
    src: '/assets/aistudio/image_1cfc8621.png',
  },
  {
    id: 'tm-plan-3',
    title: '第1・第2階段半半施工交通維持布設示意圖 (3)',
    range: '1k+900 ~ 2k+040',
    category: '平面交維圖',
    src: '/assets/aistudio/image_38791ed0.png',
  },
  {
    id: 'tm-plan-4',
    title: '第1・第2階段半半施工交通維持布設示意圖 (4)',
    range: '2k+040 ~ 2k+180',
    category: '平面交維圖',
    src: '/assets/aistudio/image_e79e21b6.png',
  },
  {
    id: 'tm-plan-5',
    title: '第1・第2階段半半施工交通維持布設示意圖 (5) 三號橋段',
    range: '2k+180 ~ 2k+320',
    category: '平面交維圖',
    src: '/assets/aistudio/image_00d2ed45.png',
  },
  {
    id: 'tm-plan-6',
    title: '第1・第2階段半半施工交通維持布設示意圖 (6)',
    range: '2k+320 ~ 2k+460',
    category: '平面交維圖',
    src: '/assets/aistudio/image_e85f3843.png',
  },
  {
    id: 'tm-plan-7',
    title: '第1・第2階段半半施工交通維持布設示意圖 (7) 埤塘與478巷',
    range: '2k+460 ~ 2k+600',
    category: '平面交維圖',
    src: '/assets/aistudio/image_79dc79c0.png',
  },
  {
    id: 'tm-plan-8',
    title: '第1・第2階段半半施工交通維持布設示意圖 (8) 四號橋引道',
    range: '2k+600 ~ 2k+748',
    category: '平面交維圖',
    src: '/assets/aistudio/image_ff2d0d70.png',
  },
  {
    id: 'tm-plan-9',
    title: '第1・第2階段半半施工交通維持布設示意圖 (9) 四號橋與435巷',
    range: '2k+660 ~ 2k+800',
    category: '平面交維圖',
    src: '/assets/aistudio/image_247e2b67.png',
  },
  {
    id: 'tm-plan-10',
    title: '第1・第2階段半半施工交通維持布設示意圖 (10) 終點高鐵南路',
    range: '2k+800 ~ 2k+925.5',
    category: '平面交維圖',
    src: '/assets/aistudio/image_bb016f8b.png',
  },
  {
    id: 'tm-bridge-3',
    title: '三號橋施工中臨時鋼便橋及施工便道平面布設示意圖 (M-4-01)',
    range: '2k+214 ~ 2k+280',
    category: '橋梁鋼便橋',
    src: '/assets/aistudio/image_2ae6bda3.png',
  },
  {
    id: 'tm-bridge-4',
    title: '四號橋施工中臨時鋼便橋及施工便道平面布設示意圖 (M-4-02)',
    range: '2k+620 ~ 2k+820',
    category: '橋梁鋼便橋',
    src: '/assets/aistudio/image_fc0c7afc.png',
  },
];

export const ALL_TRAFFIC_SEGMENT_IDS: TrafficSegmentId[] = [
  'seg1',
  'seg2',
  'seg3',
  'seg4',
  'seg5',
  'seg6',
];

/** Helper: find active sub-zone at a specific station chainage for the 2D Cross-Section SVG overlay */
export function getActiveSubZoneAtChainage(
  chainage: number,
  stage: ConstructionStageId,
  enabledSegments: Record<TrafficSegmentId, boolean>
): { segment: TrafficMaintenanceSegment; subZone: StageWorkSubZone; plan: StageSegmentPlan } | null {
  if (stage === 'completed' || stage === 'bridge_detour') return null;
  for (const seg of TRAFFIC_MAINTENANCE_SEGMENTS) {
    if (!enabledSegments[seg.id]) continue;
    if (chainage < seg.startCh || chainage > seg.endCh) continue;
    const plan = stage === 'stage1' ? seg.stage1 : seg.stage2;
    const subZone = plan.subZones.find((z) => chainage >= z.startCh && chainage <= z.endCh);
    if (subZone) return { segment: seg, subZone, plan };
  }
  return null;
}
