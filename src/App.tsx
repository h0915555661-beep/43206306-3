import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, Download, X } from 'lucide-react';
import {
  ROAD_ORIGIN_WGS84,
  ROAD_PROJECT_SUMMARY,
  ROAD_STATIONS,
} from './data/roadProjectData';
import {
  fetchOsmBuildingsAlongRoad,
  SURVEYED_EXISTING_BUILDINGS,
  type ExistingBuilding,
} from './data/existingBuildingsData';
import {
  LIGHTING_CABINETS,
  STREET_LIGHTS,
  type LightingCabinetId,
  type LightingCabinetItem,
  type StreetLightItem,
} from './data/streetLightsData';
import { TRAFFIC_SIGNS } from './data/roadMarkingsData';
import {
  downloadTextFile,
  generateRoadKml,
  generateStationsCsv,
  type RoadCameraLookAt,
  type RoadKmlOptions,
} from './utils/roadKmlExporter';
import type { RoadDisplayMode, RoadLayerVisibility } from './three/roadCorridorBuilder';
import type { BuildingVisualStyle } from './three/existingBuildingsBuilder';
import type { LightingSceneMode } from './three/streetLightsBuilder';
import type {
  GoogleOrthoMode,
  GoogleOrthoStatus,
} from './three/googleOrthoTerrainBuilder';
import {
  ALL_TRAFFIC_SEGMENT_IDS,
  CONSTRUCTION_STAGE_META,
  TRAFFIC_MAINTENANCE_SEGMENTS,
  type ConstructionStageId,
  type TrafficSegmentId,
} from './data/constructionPhasingData';
import {
  RoadViewport,
  type RoadCameraPreset,
  type RoadViewportHandle,
} from './components/RoadViewport';
import { RoadStudioDock, type RoadDockTab } from './components/RoadStudioDock';
import { KmlPreviewModal } from './components/KmlPreviewModal';
import { CadSheetsModal } from './components/CadSheetsModal';
import { StreetLightsModal } from './components/StreetLightsModal';
import { ConstructionPhasingModal } from './components/ConstructionPhasingModal';
import { DemolitionModal } from './components/DemolitionModal';
import { DrainageModal } from './components/DrainageModal';
import {
  DEMOLITION_ITEMS,
  type DemolitionCadSheet,
  type DemolitionItem,
} from './data/demolitionData';
import {
  DRAINAGE_INSPECTABLES,
  type DrainageInspectableItem,
  type DrainageSheetCode,
} from './data/drainageData';
import {
  downloadBinaryBlob,
  type FbxExportOptions,
  type FbxExportResult,
} from './utils/roadFbxExporter';
import type {
  VideoExportOptions,
  VideoExportProgress,
  VideoExportResult,
} from './utils/roadVideoExporter';

const DEFAULT_LAYERS: RoadLayerVisibility = {
  pavement: true,
  sidewalks: true,
  drainage: true,
  utilities: true,
  bridges: true,
  terrain: true,
  chainageLabels: true,
};

const DEFAULT_KML_OPTIONS: RoadKmlOptions = {
  documentName: '中華南路二段至楊新路四段_3D道路BIM模型',
  altitudeMode: 'relativeToGround',
  includeLookAt: true,
  includeCenterlineAndStations: true,
  includePavement3D: true,
  includeDitchesAndDuct: true,
  includeBridges: true,
  includeExistingBuildings: true,
  includeStreetLights: true,
  includeMarkings: true,
  stationPinStep: 2,
};

const DEFAULT_TRAFFIC_SEGMENTS: Record<TrafficSegmentId, boolean> = {
  seg1: true,
  seg2: true,
  seg3: true,
  seg4: true,
  seg5: true,
  seg6: true,
};

const DEFAULT_FBX_OPTIONS: FbxExportOptions = {
  fileName: '中華南路二段至楊新路四段_3DBIM模型',
  upAxis: 'Z',
  includeCorridor: true,
  includeBuildings: true,
  includeStreetLights: true,
  includeMarkings: true,
  includePhasing: true,
  undoVerticalExaggeration: true,
};

const DEFAULT_VIDEO_OPTIONS: VideoExportOptions = {
  preset: 'corridor_flythrough',
  resolution: '720p',
  durationSec: 15,
  fps: 30,
  includeHudOverlay: true,
  fileName: '中華南路二段至楊新路四段_3D飛越展示',
};

const IDLE_VIDEO_PROGRESS: VideoExportProgress = {
  active: false,
  percent: 0,
  currentFrame: 0,
  totalFrames: 0,
  statusText: '',
};

export default function App() {
  // Default focus on Bridge #3 (2k+240.00) where pavement, ditches, utility duct & canal bridge all meet
  const initialBridgeIdx = useMemo(() => {
    const idx = ROAD_STATIONS.findIndex((s) => s.label === '2k+240.00');
    return idx >= 0 ? idx : 0;
  }, []);

  const [activeStationIndex, setActiveStationIndex] = useState<number>(initialBridgeIdx);
  const [activeTab, setActiveTab] = useState<RoadDockTab>('corridor');
  // Start collapsed on narrow mobile screens (<768px) so the 3D viewport is immediately unobstructed
  const [dockCollapsed, setDockCollapsed] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth < 768 : false
  );
  const [layerVisibility, setLayerVisibility] = useState<RoadLayerVisibility>(DEFAULT_LAYERS);
  const [displayMode, setDisplayMode] = useState<RoadDisplayMode>('pbr');
  const [verticalExaggeration, setVerticalExaggeration] = useState<number>(1.5);
  const [kmlOptions, setKmlOptions] = useState<RoadKmlOptions>(DEFAULT_KML_OPTIONS);
  const [kmlModalOpen, setKmlModalOpen] = useState(false);
  const [cadModalOpen, setCadModalOpen] = useState(false);
  const [streetLightsModalOpen, setStreetLightsModalOpen] = useState(false);
  const [streetLightsModalCabinet, setStreetLightsModalCabinet] = useState<LightingCabinetId>('L6');

  // Roadside existing buildings & Taoyuan ponds
  const [buildings, setBuildings] = useState<ExistingBuilding[]>(SURVEYED_EXISTING_BUILDINGS);
  const [showBuildings, setShowBuildings] = useState(true);
  const [buildingStyle, setBuildingStyle] = useState<BuildingVisualStyle>('realistic');
  const [buildingSource, setBuildingSource] = useState<'survey' | 'osm'>('survey');
  const [osmLoading, setOsmLoading] = useState(false);
  const [osmError, setOsmError] = useState<string | null>(null);
  const [selectedBuildingId, setSelectedBuildingId] = useState<string | null>(null);

  // Streetlights (62 SF8.0M single-arm 97W LED) & Switchboard Cabinets (L5 ~ L9)
  const [showStreetLights, setShowStreetLights] = useState(true);
  const [lightingMode, setLightingMode] = useState<LightingSceneMode>('day');
  const [selectedLightId, setSelectedLightId] = useState<string | null>(null);

  // Design Road Markings & Traffic Signs (Sheets T-1-01 ~ T-2-08)
  const [showMarkings, setShowMarkings] = useState(true);
  const [selectedSignId, setSelectedSignId] = useState<string | null>(null);

  // Demolition Engineering Layer (Sheets GR-1-01 ~ GR-1-05)
  const [showDemolition, setShowDemolition] = useState(true);
  const [selectedDemolitionId, setSelectedDemolitionId] = useState<string | null>(null);
  const [demolitionModalOpen, setDemolitionModalOpen] = useState(false);
  const [demolitionModalSheet, setDemolitionModalSheet] =
    useState<DemolitionCadSheet['code']>('GR-1-01');

  // Drainage Engineering Layer & Blueprint Modal (Sheets D-1-01 ~ D-3-14)
  const [selectedDrainageId, setSelectedDrainageId] = useState<string | null>(null);
  const [drainageModalOpen, setDrainageModalOpen] = useState(false);
  const [drainageModalSheet, setDrainageModalSheet] = useState<DrainageSheetCode>('D-1-01');

  // 2-Stage Half-Width Construction & Traffic Maintenance (Sheets M-3-01~13, M-4-01~02)
  const [constructionStage, setConstructionStage] = useState<ConstructionStageId>('completed');
  const [enabledTrafficSegments, setEnabledTrafficSegments] =
    useState<Record<TrafficSegmentId, boolean>>(DEFAULT_TRAFFIC_SEGMENTS);
  const [phasingModalOpen, setPhasingModalOpen] = useState(false);

  // Georeferenced Google Maps Satellite / Hybrid Orthophoto Terrain
  const [showGoogleOrtho, setShowGoogleOrtho] = useState(true);
  const [googleOrthoMode, setGoogleOrthoMode] = useState<GoogleOrthoMode>('satellite');
  const [googleOrthoOpacity, setGoogleOrthoOpacity] = useState(0.95);
  const [googleOrthoStatus, setGoogleOrthoStatus] = useState<GoogleOrthoStatus>({
    state: 'idle',
    source: null,
    copyright: '',
    tileCount: 0,
  });
  const [gmpQuotaExceeded, setGmpQuotaExceeded] = useState(false);

  // Listen for Google Maps Platform Demo Key quota exhaustion events (Tier 1 & Tier 2)
  useEffect(() => {
    const onQuotaExceeded = () => setGmpQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuotaExceeded);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuotaExceeded);
  }, []);

  // 3D Viewport imperative handle for FBX model export & MP4 video recording
  const viewportHandleRef = useRef<RoadViewportHandle>(null);
  const videoAbortRef = useRef<AbortController | null>(null);

  const [fbxOptions, setFbxOptions] = useState<FbxExportOptions>(DEFAULT_FBX_OPTIONS);
  const [fbxExporting, setFbxExporting] = useState(false);
  const [lastFbxResult, setLastFbxResult] = useState<FbxExportResult | null>(null);
  const [fbxError, setFbxError] = useState<string | null>(null);

  const [videoOptions, setVideoOptions] = useState<VideoExportOptions>(DEFAULT_VIDEO_OPTIONS);
  const [videoProgress, setVideoProgress] = useState<VideoExportProgress>(IDLE_VIDEO_PROGRESS);
  const [lastVideoResult, setLastVideoResult] = useState<VideoExportResult | null>(null);
  const [videoError, setVideoError] = useState<string | null>(null);

  const [cameraSignal, setCameraSignal] = useState<{
    preset: RoadCameraPreset;
    stationIndex?: number;
    focusPoint?: { x: number; z: number; elev: number };
    seq: number;
  } | null>({ preset: 'bridge3', seq: 1 });

  const [lookAt, setLookAt] = useState<RoadCameraLookAt>({
    latitude: ROAD_ORIGIN_WGS84.lat,
    longitude: ROAD_ORIGIN_WGS84.lon,
    altitude: 101.2,
    heading: 315,
    tilt: 58,
    range: 140,
  });

  // Keyboard shortcuts: H toggles control dock, Left/Right arrows scrub stations, Escape closes modals
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
      if (e.key === 'h' || e.key === 'H') {
        setDockCollapsed((prev) => !prev);
      } else if (e.key === 'ArrowRight') {
        setActiveStationIndex((i) => Math.min(ROAD_STATIONS.length - 1, i + 1));
      } else if (e.key === 'ArrowLeft') {
        setActiveStationIndex((i) => Math.max(0, i - 1));
      } else if (e.key === 'Escape') {
        setKmlModalOpen(false);
        setCadModalOpen(false);
        setStreetLightsModalOpen(false);
        setPhasingModalOpen(false);
        setDemolitionModalOpen(false);
        setDrainageModalOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const handleToggleLayer = useCallback((layer: keyof RoadLayerVisibility) => {
    setLayerVisibility((prev) => ({ ...prev, [layer]: !prev[layer] }));
  }, []);

  const handleSetStructureGroup = useCallback((enabled: boolean) => {
    setLayerVisibility((prev) => ({
      ...prev,
      pavement: enabled,
      sidewalks: enabled,
      drainage: enabled,
      utilities: enabled,
      bridges: enabled,
    }));
  }, []);

  const handleSetAncillaryGroup = useCallback((enabled: boolean) => {
    setShowBuildings(enabled);
    setShowStreetLights(enabled);
    setShowMarkings(enabled);
  }, []);

  const handleTriggerCamera = useCallback(
    (preset: RoadCameraPreset, stationIndex?: number) => {
      setCameraSignal((prev) => ({
        preset,
        stationIndex,
        seq: (prev?.seq ?? 0) + 1,
      }));
    },
    []
  );

  const handleSelectStation = useCallback(
    (idx: number, flyTo = false) => {
      const clamped = Math.max(0, Math.min(ROAD_STATIONS.length - 1, idx));
      setActiveStationIndex(clamped);
      if (flyTo) {
        handleTriggerCamera('station', clamped);
      }
    },
    [handleTriggerCamera]
  );

  const handleSyncOsmBuildings = useCallback(async () => {
    setOsmLoading(true);
    setOsmError(null);
    try {
      const osmBuildings = await fetchOsmBuildingsAlongRoad();
      if (osmBuildings.length === 0) {
        setOsmError('OSM 目前此路段無額外建物圖資，維持 1/500 實測建物。');
      } else {
        // Keep all surveyed buildings & ponds, and add any OSM buildings not already overlapping
        const nonOverlappingOsm = osmBuildings.filter(
          (ob) =>
            !SURVEYED_EXISTING_BUILDINGS.some(
              (sb) =>
                sb.kind !== 'pond' &&
                Math.hypot(sb.localX - ob.localX, sb.localZ - ob.localZ) < 12
            )
        );
        setBuildings([...SURVEYED_EXISTING_BUILDINGS, ...nonOverlappingOsm]);
        setBuildingSource('osm');
        setSelectedBuildingId(null);
        setOsmError(
          `已同步 OSM 圖資（取得 ${osmBuildings.length} 棟，合併新增 ${nonOverlappingOsm.length} 棟）`
        );
      }
    } catch {
      setOsmError('OSM 公開伺服器忙碌中，請稍後再試（已維持實測建物模型）。');
    } finally {
      setOsmLoading(false);
    }
  }, []);

  const handleResetSurveyBuildings = useCallback(() => {
    setBuildings(SURVEYED_EXISTING_BUILDINGS);
    setBuildingSource('survey');
    setOsmError(null);
    setSelectedBuildingId(null);
  }, []);

  const handleFocusBuilding = useCallback((b: ExistingBuilding) => {
    setCameraSignal((prev) => ({
      preset: 'station',
      focusPoint: { x: b.localX, z: b.localZ, elev: b.baseElev },
      seq: (prev?.seq ?? 0) + 1,
    }));
  }, []);

  const handleFocusLight = useCallback((pt: { x: number; z: number; elev: number }) => {
    setCameraSignal((prev) => ({
      preset: 'station',
      focusPoint: pt,
      seq: (prev?.seq ?? 0) + 1,
    }));
  }, []);

  const syncNearestStation = useCallback((chainage: number) => {
    let bestIdx = 0;
    let bestDiff = Infinity;
    for (let i = 0; i < ROAD_STATIONS.length; i++) {
      const diff = Math.abs(ROAD_STATIONS[i].chainage - chainage);
      if (diff < bestDiff) {
        bestDiff = diff;
        bestIdx = i;
      }
    }
    setActiveStationIndex(bestIdx);
  }, []);

  const handleOpenStreetLightsModal = useCallback((cabinetId?: LightingCabinetId) => {
    if (cabinetId) {
      setStreetLightsModalCabinet(cabinetId);
    }
    setStreetLightsModalOpen(true);
  }, []);

  const handleFocusPoleFromModal = useCallback(
    (pole: StreetLightItem) => {
      setShowStreetLights(true);
      setSelectedLightId(pole.id);
      syncNearestStation(pole.chainage);
      handleFocusLight({ x: pole.localX, z: pole.localZ, elev: pole.baseElev });
      setStreetLightsModalOpen(false);
    },
    [handleFocusLight, syncNearestStation]
  );

  const handleFocusCabinetFromModal = useCallback(
    (cabinet: LightingCabinetItem) => {
      setShowStreetLights(true);
      setSelectedLightId(cabinet.id);
      syncNearestStation(cabinet.chainage);
      handleFocusLight({ x: cabinet.localX, z: cabinet.localZ, elev: cabinet.baseElev });
      setStreetLightsModalOpen(false);
    },
    [handleFocusLight, syncNearestStation]
  );

  const handleOpenDemolitionModal = useCallback((sheetCode?: DemolitionCadSheet['code']) => {
    if (sheetCode) {
      setDemolitionModalSheet(sheetCode);
    }
    setDemolitionModalOpen(true);
  }, []);

  const handleFocusDemolitionItem = useCallback(
    (item: DemolitionItem) => {
      setShowDemolition(true);
      setSelectedBuildingId(null);
      setSelectedLightId(null);
      setSelectedSignId(null);
      setSelectedDrainageId(null);
      setSelectedDemolitionId(item.id);
      syncNearestStation(item.midCh);
      handleFocusLight({ x: item.localX, z: item.localZ, elev: item.baseElev });
      setDemolitionModalOpen(false);
    },
    [handleFocusLight, syncNearestStation]
  );

  const handleOpenDrainageModal = useCallback((sheetCode?: DrainageSheetCode) => {
    if (sheetCode) {
      setDrainageModalSheet(sheetCode);
    }
    setDrainageModalOpen(true);
  }, []);

  const handleFocusDrainageItem = useCallback(
    (item: DrainageInspectableItem, enableXray = false) => {
      setLayerVisibility((prev) => ({ ...prev, drainage: true }));
      if (enableXray) {
        setDisplayMode('subsurface');
      }
      setSelectedBuildingId(null);
      setSelectedLightId(null);
      setSelectedSignId(null);
      setSelectedDemolitionId(null);
      setSelectedDrainageId(item.id);
      syncNearestStation(item.midCh);
      handleFocusLight({ x: item.localX, z: item.localZ, elev: item.baseElev });
      setDrainageModalOpen(false);
    },
    [handleFocusLight, syncNearestStation]
  );

  const handleToggleTrafficSegment = useCallback((id: TrafficSegmentId) => {
    setEnabledTrafficSegments((prev) => ({ ...prev, [id]: !prev[id] }));
  }, []);

  const handleSetAllTrafficSegments = useCallback((enabled: boolean) => {
    const next = {} as Record<TrafficSegmentId, boolean>;
    ALL_TRAFFIC_SEGMENT_IDS.forEach((id) => {
      next[id] = enabled;
    });
    setEnabledTrafficSegments(next);
  }, []);

  const handleFocusTrafficSegment = useCallback(
    (segId: TrafficSegmentId, targetStage?: ConstructionStageId) => {
      setEnabledTrafficSegments((prev) => ({ ...prev, [segId]: true }));
      if (targetStage) {
        setConstructionStage(targetStage);
      } else {
        setConstructionStage((prev) => (prev === 'completed' ? 'stage1' : prev));
      }
      setPhasingModalOpen(false);

      if (segId === 'seg3') {
        const idx = ROAD_STATIONS.findIndex((s) => s.isBridge3);
        if (idx >= 0) setActiveStationIndex(idx);
        handleTriggerCamera('bridge3');
        return;
      }
      if (segId === 'seg5') {
        const idx = ROAD_STATIONS.findIndex((s) => s.isBridge4);
        if (idx >= 0) setActiveStationIndex(idx);
        handleTriggerCamera('bridge4');
        return;
      }

      const seg = TRAFFIC_MAINTENANCE_SEGMENTS.find((s) => s.id === segId);
      if (!seg) return;
      const midCh = (seg.startCh + seg.endCh) * 0.5;
      let bestIdx = 0;
      let bestDiff = Infinity;
      for (let i = 0; i < ROAD_STATIONS.length; i++) {
        const diff = Math.abs(ROAD_STATIONS[i].chainage - midCh);
        if (diff < bestDiff) {
          bestDiff = diff;
          bestIdx = i;
        }
      }
      setActiveStationIndex(bestIdx);
      handleTriggerCamera('station', bestIdx);
    },
    [handleTriggerCamera]
  );

  const selectedBuilding = useMemo(
    () => buildings.find((b) => b.id === selectedBuildingId) ?? null,
    [buildings, selectedBuildingId]
  );

  const selectedStreetLight = useMemo(
    () => STREET_LIGHTS.find((l) => l.id === selectedLightId) ?? null,
    [selectedLightId]
  );

  const selectedCabinet = useMemo(
    () => LIGHTING_CABINETS.find((c) => c.id === selectedLightId) ?? null,
    [selectedLightId]
  );

  const selectedSign = useMemo(
    () => TRAFFIC_SIGNS.find((s) => s.id === selectedSignId) ?? null,
    [selectedSignId]
  );

  const selectedDemolition = useMemo(
    () => DEMOLITION_ITEMS.find((d) => d.id === selectedDemolitionId) ?? null,
    [selectedDemolitionId]
  );

  const selectedDrainage = useMemo(
    () => DRAINAGE_INSPECTABLES.find((d) => d.id === selectedDrainageId) ?? null,
    [selectedDrainageId]
  );

  const kmlDoc = useMemo(
    () =>
      generateRoadKml(
        ROAD_STATIONS,
        lookAt,
        kmlOptions,
        buildings,
        STREET_LIGHTS,
        LIGHTING_CABINETS,
        TRAFFIC_SIGNS
      ),
    [lookAt, kmlOptions, buildings]
  );

  const kmlFilename = useMemo(() => {
    const clean = (kmlOptions.documentName || 'RoadBIM_Model')
      .trim()
      .replace(/[^a-zA-Z0-9_\u4e00-\u9fff-]+/g, '_');
    return `${clean || 'RoadBIM_Model'}.kml`;
  }, [kmlOptions.documentName]);

  const handleDownloadKml = useCallback(() => {
    downloadTextFile(
      kmlFilename,
      kmlDoc.xml,
      'application/vnd.google-earth.kml+xml;charset=utf-8'
    );
  }, [kmlFilename, kmlDoc.xml]);

  const handleCopyKml = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(kmlDoc.xml);
    } catch {
      // Ignore if clipboard blocked
    }
  }, [kmlDoc.xml]);

  const handleDownloadCsv = useCallback(() => {
    const csv = generateStationsCsv(ROAD_STATIONS);
    downloadTextFile('路權樁位與縱橫斷面座標表_TWD97_WGS84.csv', csv, 'text/csv;charset=utf-8');
  }, []);

  const handleExportFbx = useCallback(() => {
    const handle = viewportHandleRef.current;
    if (!handle) return;
    setFbxExporting(true);
    setFbxError(null);
    // Defer 1 tick so React paints loading button state before synchronous mesh baking
    window.setTimeout(() => {
      try {
        const res = handle.exportFbx(fbxOptions);
        if (res.triangleCount === 0) {
          setFbxError('目前勾選的圖層沒有可匯出的 3D 網格，請至少勾選一項可見圖層。');
        } else {
          downloadBinaryBlob(res.blob, res.filename);
          setLastFbxResult(res);
        }
      } catch (err) {
        setFbxError(err instanceof Error ? err.message : 'FBX 模型匯出失敗');
      } finally {
        setFbxExporting(false);
      }
    }, 30);
  }, [fbxOptions]);

  const handleStartVideoExport = useCallback(async () => {
    const handle = viewportHandleRef.current;
    if (!handle) return;
    videoAbortRef.current?.abort();
    const controller = new AbortController();
    videoAbortRef.current = controller;

    setVideoError(null);
    setVideoProgress({
      active: true,
      percent: 1,
      currentFrame: 0,
      totalFrames: Math.round(videoOptions.durationSec * videoOptions.fps),
      statusText: '正在初始化 MP4 編碼器與 3D 運鏡路徑...',
    });

    try {
      const result = await handle.exportVideoMp4(
        videoOptions,
        {
          projectTitle: '桃園市新屋區中華南路二段 ～ 楊新路四段道路拓寬工程（第二標）',
          stageLabel: CONSTRUCTION_STAGE_META[constructionStage].shortLabel,
          googleOrthoAttribution:
            showGoogleOrtho && googleOrthoStatus.state === 'ready'
              ? googleOrthoStatus.source === 'nlsc'
                ? `國土測繪中心 NLSC | ${googleOrthoStatus.copyright}`
                : googleOrthoStatus.source === 'esri'
                  ? `Esri World Imagery | ${googleOrthoStatus.copyright}`
                  : `Google Maps | ${googleOrthoStatus.copyright || 'Imagery © Google'}`
              : null,
        },
        setVideoProgress,
        controller.signal
      );
      downloadBinaryBlob(result.blob, result.filename);
      setLastVideoResult(result);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        setVideoError('已取消 MP4 影片錄製');
      } else {
        setVideoError(err instanceof Error ? err.message : 'MP4 影片輸出失敗');
      }
    } finally {
      setVideoProgress(IDLE_VIDEO_PROGRESS);
      if (videoAbortRef.current === controller) {
        videoAbortRef.current = null;
      }
    }
  }, [videoOptions, constructionStage, showGoogleOrtho, googleOrthoStatus]);

  const handleCancelVideoExport = useCallback(() => {
    videoAbortRef.current?.abort();
  }, []);

  const navItems: Array<{ id: RoadDockTab; label: string }> = [
    { id: 'corridor', label: '3D 道路模型' },
    { id: 'phasing', label: '分階段施工' },
    { id: 'section', label: '工程斷面圖' },
    { id: 'kml', label: '匯出與錄影' },
  ];

  const handleSelectNav = (tab: RoadDockTab) => {
    setActiveTab(tab);
    setDockCollapsed(false);
    if (tab === 'phasing' && constructionStage === 'completed') {
      setConstructionStage('stage1');
    }
  };

  return (
    <div className="relative h-[100dvh] w-screen overflow-hidden bg-[#eef2f6]">
      {/* Strict 3-Zone Top Bar Contract (Responsive: compact mobile bar, full 5-link desktop nav) */}
      <header className="fixed inset-x-0 top-0 z-30 flex h-12 md:h-14 items-center justify-between gap-4 md:gap-8 border-b border-slate-200 bg-white/97 px-4 md:px-6">
        {/* Zone 1: Single-line Brand Wordmark */}
        <span className="text-sm md:text-base font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
          GeoBIM Studio
        </span>

        {/* Zone 2: 5 Single-line Navigation Links (Desktop; mobile uses bottom sheet tab bar) */}
        <nav className="hidden md:flex items-center gap-6 text-sm font-medium">
          {navItems.slice(0, 3).map((item) => {
            const isActive =
              activeTab === item.id && !dockCollapsed && !streetLightsModalOpen && !phasingModalOpen;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelectNav(item.id)}
                className={`relative py-4 transition-colors whitespace-nowrap shrink-0 ${
                  isActive
                    ? item.id === 'phasing'
                      ? 'text-orange-600'
                      : 'text-blue-700'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {item.label}
                {isActive && (
                  <span
                    className={`absolute inset-x-0 bottom-0 h-0.5 ${
                      item.id === 'phasing' ? 'bg-orange-600' : 'bg-blue-700'
                    }`}
                  />
                )}
              </button>
            );
          })}
          <button
            type="button"
            onClick={() =>
              handleOpenStreetLightsModal(
                selectedStreetLight?.cabinetId ?? selectedCabinet?.cabinetId
              )
            }
            className={`relative py-4 transition-colors whitespace-nowrap shrink-0 ${
              streetLightsModalOpen ? 'text-amber-600' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            路燈系統
            {streetLightsModalOpen && (
              <span className="absolute inset-x-0 bottom-0 h-0.5 bg-amber-500" />
            )}
          </button>
          <button
            type="button"
            onClick={() => handleSelectNav('kml')}
            className={`relative py-4 transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'kml' && !dockCollapsed && !streetLightsModalOpen && !phasingModalOpen
                ? 'text-blue-700'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            匯出與錄影
            {activeTab === 'kml' &&
              !dockCollapsed &&
              !streetLightsModalOpen &&
              !phasingModalOpen && (
                <span className="absolute inset-x-0 bottom-0 h-0.5 bg-blue-700" />
              )}
          </button>
        </nav>

        {/* Zone 3: 1 Primary Action */}
        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={handleDownloadKml}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3 md:px-4 py-1.5 md:py-2 text-xs font-semibold text-white hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" />
            下載 KML
          </button>
        </div>
      </header>

      {/* Sticky Demo Key Quota Exceeded Warning Banner (Google Maps Platform Section 8 Case A) */}
      {gmpQuotaExceeded && (
        <div
          role="alert"
          className="fixed inset-x-0 top-12 md:top-14 z-40 flex items-center justify-between gap-3 border-b border-amber-300 bg-amber-50 px-4 md:px-5 py-2 text-xs text-amber-950 shadow-sm"
        >
          <div className="flex items-center gap-2 min-w-0">
            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
            <p className="leading-snug">
              <strong>Google Maps 示範金鑰已達每日 100 次免費配額上限。</strong>
              如需繼續檢視 Google 衛星正射底圖與互動地圖，請於 Google Cloud Console 建立並綁定您自己的計費專案與 API 金鑰（
              <a
                href="https://console.cloud.google.com/google/maps-apis/overview?utm_campaign=gmp_mcp_codeassist_v1_aistudio"
                target="_blank"
                rel="noopener noreferrer"
                className="underline font-semibold text-amber-900 hover:text-amber-700"
              >
                前往 Google Cloud Console
              </a>
              ）。
            </p>
          </div>
          <button
            type="button"
            onClick={() => setGmpQuotaExceeded(false)}
            className="rounded p-1 text-amber-700 hover:bg-amber-100 hover:text-amber-950 shrink-0"
            aria-label="關閉配額提示"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Quiet Unboxed Engineering Telemetry Strip (1 compact line on mobile, full spec on desktop) */}
      <div
        className={`pointer-events-none fixed left-3 right-3 md:left-6 md:right-auto z-20 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] md:text-xs transition-colors ${
          gmpQuotaExceeded ? 'top-[96px] md:top-[108px]' : 'top-[56px] md:top-[68px]'
        } ${
          lightingMode === 'night'
            ? 'text-slate-200 drop-shadow-[0_1px_2px_rgba(0,0,0,0.85)]'
            : showGoogleOrtho && googleOrthoStatus.state === 'ready'
              ? 'text-slate-900 drop-shadow-[0_1px_2px_rgba(255,255,255,0.95)]'
              : 'text-slate-600'
        }`}
      >
        <span
          className={`font-semibold ${
            lightingMode === 'night' ? 'text-white' : 'text-slate-900'
          }`}
        >
          中華南路二段 ～ 楊新路四段
        </span>
        <span aria-hidden="true">·</span>
        <span className="font-mono-tabular">1k+625 ~ 2k+925.50</span>
        <span className="hidden sm:inline" aria-hidden="true">·</span>
        <span className="hidden sm:inline font-mono-tabular">
          全長 {ROAD_PROJECT_SUMMARY.totalLength.toFixed(1)} m
        </span>
        <span className="hidden md:inline" aria-hidden="true">·</span>
        <span className="hidden md:inline font-mono-tabular">路寬 15.0 m</span>
        <span className="hidden lg:inline" aria-hidden="true">·</span>
        <span className="hidden lg:inline font-mono-tabular">
          總挖方 {Math.round(ROAD_PROJECT_SUMMARY.totalCutVol).toLocaleString()} m³
        </span>
        <span className="hidden lg:inline" aria-hidden="true">·</span>
        <span className="hidden lg:inline font-mono-tabular">
          高程 {ROAD_PROJECT_SUMMARY.minElev.toFixed(2)}–{ROAD_PROJECT_SUMMARY.maxElev.toFixed(2)} m
        </span>
        <span className="hidden xl:inline" aria-hidden="true">·</span>
        <span className="hidden xl:inline font-mono-tabular">既有建物 {buildings.length} 處</span>
        <span className="hidden xl:inline" aria-hidden="true">·</span>
        <span className="hidden xl:inline font-mono-tabular">
          單臂路燈 {STREET_LIGHTS.length} 座 / 標誌 {TRAFFIC_SIGNS.length} 處
        </span>
        {constructionStage !== 'completed' && (
          <>
            <span aria-hidden="true">·</span>
            <span
              className={`font-semibold ${
                lightingMode === 'night' ? 'text-orange-300' : 'text-orange-700'
              }`}
            >
              {CONSTRUCTION_STAGE_META[constructionStage].shortLabel}
            </span>
          </>
        )}
      </div>

      {/* Full-Viewport Unobstructed 3D Roadway Corridor BIM Canvas */}
      <main className="h-full w-full pt-12 md:pt-14">
        <RoadViewport
          stations={ROAD_STATIONS}
          activeStationIndex={activeStationIndex}
          layerVisibility={layerVisibility}
          showBuildings={showBuildings}
          buildings={buildings}
          buildingStyle={buildingStyle}
          selectedBuildingId={selectedBuildingId}
          showStreetLights={showStreetLights}
          streetLights={STREET_LIGHTS}
          lightingCabinets={LIGHTING_CABINETS}
          lightingMode={lightingMode}
          selectedLightId={selectedLightId}
          showMarkings={showMarkings}
          trafficSigns={TRAFFIC_SIGNS}
          selectedSignId={selectedSignId}
          showDemolition={showDemolition}
          demolitionItems={DEMOLITION_ITEMS}
          selectedDemolitionId={selectedDemolitionId}
          selectedDrainageId={selectedDrainageId}
          displayMode={displayMode}
          verticalExaggeration={verticalExaggeration}
          constructionStage={constructionStage}
          enabledTrafficSegments={enabledTrafficSegments}
          showGoogleOrtho={showGoogleOrtho}
          googleOrthoMode={googleOrthoMode}
          googleOrthoOpacity={googleOrthoOpacity}
          googleOrthoStatus={googleOrthoStatus}
          onGoogleOrthoStatusChange={setGoogleOrthoStatus}
          cameraSignal={cameraSignal}
          onSelectStationIndex={(idx) => handleSelectStation(idx, false)}
          onSelectBuilding={setSelectedBuildingId}
          onSelectLight={setSelectedLightId}
          onSelectSign={setSelectedSignId}
          onSelectDemolition={setSelectedDemolitionId}
          onSelectDrainage={setSelectedDrainageId}
          onCameraLookAtChange={setLookAt}
          viewportHandleRef={viewportHandleRef}
        />
      </main>

      {/* Unified Collapsible Bottom Studio Dock (Desktop) / Bottom Sheet (Mobile) */}
      <RoadStudioDock
        activeTab={activeTab}
        onSelectTab={handleSelectNav}
        collapsed={dockCollapsed}
        onToggleCollapse={() => setDockCollapsed((c) => !c)}
        stations={ROAD_STATIONS}
        activeStationIndex={activeStationIndex}
        onSelectStation={handleSelectStation}
        layerVisibility={layerVisibility}
        onToggleLayer={handleToggleLayer}
        onSetStructureGroup={handleSetStructureGroup}
        onSetAncillaryGroup={handleSetAncillaryGroup}
        buildings={buildings}
        showBuildings={showBuildings}
        onToggleShowBuildings={() => setShowBuildings((v) => !v)}
        buildingStyle={buildingStyle}
        onChangeBuildingStyle={setBuildingStyle}
        buildingSource={buildingSource}
        osmLoading={osmLoading}
        osmError={osmError}
        onSyncOsmBuildings={handleSyncOsmBuildings}
        onResetSurveyBuildings={handleResetSurveyBuildings}
        selectedBuilding={selectedBuilding}
        onClearSelectedBuilding={() => setSelectedBuildingId(null)}
        onFocusBuilding={handleFocusBuilding}
        streetLights={STREET_LIGHTS}
        lightingCabinets={LIGHTING_CABINETS}
        showStreetLights={showStreetLights}
        onToggleShowStreetLights={() => setShowStreetLights((v) => !v)}
        lightingMode={lightingMode}
        onChangeLightingMode={setLightingMode}
        selectedStreetLight={selectedStreetLight}
        selectedCabinet={selectedCabinet}
        onClearSelectedLight={() => setSelectedLightId(null)}
        onFocusLight={handleFocusLight}
        trafficSigns={TRAFFIC_SIGNS}
        showMarkings={showMarkings}
        onToggleShowMarkings={() => setShowMarkings((v) => !v)}
        selectedSign={selectedSign}
        onClearSelectedSign={() => setSelectedSignId(null)}
        onFocusSign={handleFocusLight}
        demolitionItems={DEMOLITION_ITEMS}
        showDemolition={showDemolition}
        onToggleShowDemolition={() => setShowDemolition((v) => !v)}
        selectedDemolition={selectedDemolition}
        onClearSelectedDemolition={() => setSelectedDemolitionId(null)}
        onFocusDemolition={handleFocusDemolitionItem}
        onOpenDemolitionModal={handleOpenDemolitionModal}
        selectedDrainage={selectedDrainage}
        onClearSelectedDrainage={() => setSelectedDrainageId(null)}
        onFocusDrainage={handleFocusDrainageItem}
        onOpenDrainageModal={handleOpenDrainageModal}
        displayMode={displayMode}
        onChangeDisplayMode={setDisplayMode}
        verticalExaggeration={verticalExaggeration}
        onChangeVerticalExaggeration={setVerticalExaggeration}
        onTriggerCamera={handleTriggerCamera}
        lookAt={lookAt}
        kmlOptions={kmlOptions}
        onChangeKmlOptions={setKmlOptions}
        kmlStats={{ placemarkCount: kmlDoc.placemarkCount, byteSize: kmlDoc.byteSize }}
        onDownloadKml={handleDownloadKml}
        onCopyKml={handleCopyKml}
        onOpenKmlPreview={() => setKmlModalOpen(true)}
        onDownloadCsv={handleDownloadCsv}
        onOpenCadSheets={() => setCadModalOpen(true)}
        onOpenStreetLightsModal={handleOpenStreetLightsModal}
        constructionStage={constructionStage}
        enabledTrafficSegments={enabledTrafficSegments}
        onChangeConstructionStage={setConstructionStage}
        onToggleTrafficSegment={handleToggleTrafficSegment}
        onSetAllTrafficSegments={handleSetAllTrafficSegments}
        onFocusTrafficSegment={handleFocusTrafficSegment}
        onOpenPhasingModal={() => setPhasingModalOpen(true)}
        showGoogleOrtho={showGoogleOrtho}
        onToggleShowGoogleOrtho={() => setShowGoogleOrtho((v) => !v)}
        googleOrthoMode={googleOrthoMode}
        onChangeGoogleOrthoMode={setGoogleOrthoMode}
        googleOrthoOpacity={googleOrthoOpacity}
        onChangeGoogleOrthoOpacity={setGoogleOrthoOpacity}
        googleOrthoStatus={googleOrthoStatus}
        fbxOptions={fbxOptions}
        onChangeFbxOptions={setFbxOptions}
        fbxExporting={fbxExporting}
        lastFbxResult={lastFbxResult}
        fbxError={fbxError}
        onExportFbx={handleExportFbx}
        videoOptions={videoOptions}
        onChangeVideoOptions={setVideoOptions}
        videoProgress={videoProgress}
        lastVideoResult={lastVideoResult}
        videoError={videoError}
        onStartVideoExport={handleStartVideoExport}
        onCancelVideoExport={handleCancelVideoExport}
      />

      {/* OGC KML 2.2 XML Inspector Modal */}
      <KmlPreviewModal
        open={kmlModalOpen}
        filename={kmlFilename}
        xml={kmlDoc.xml}
        placemarkCount={kmlDoc.placemarkCount}
        byteSize={kmlDoc.byteSize}
        onClose={() => setKmlModalOpen(false)}
        onDownload={handleDownloadKml}
      />

      {/* Original 38 Attached CAD Engineering Sheets Modal */}
      <CadSheetsModal open={cadModalOpen} onClose={() => setCadModalOpen(false)} />

      {/* Streetlight System Blueprint Detail & L5-L9 62-Pole Circuit Directory Modal */}
      <StreetLightsModal
        open={streetLightsModalOpen}
        streetLights={STREET_LIGHTS}
        lightingCabinets={LIGHTING_CABINETS}
        initialCabinetId={streetLightsModalCabinet}
        selectedLightId={selectedLightId}
        lightingMode={lightingMode}
        onChangeLightingMode={setLightingMode}
        onFocusPole={handleFocusPoleFromModal}
        onFocusCabinet={handleFocusCabinetFromModal}
        onClose={() => setStreetLightsModalOpen(false)}
      />

      {/* 2-Stage Half-Width Construction Blueprint & 15 Traffic-Maintenance CAD Sheets Modal */}
      <ConstructionPhasingModal
        open={phasingModalOpen}
        stage={constructionStage}
        enabledSegments={enabledTrafficSegments}
        onChangeStage={setConstructionStage}
        onToggleSegment={handleToggleTrafficSegment}
        onSetAllSegments={handleSetAllTrafficSegments}
        onFocusSegment={handleFocusTrafficSegment}
        onClose={() => setPhasingModalOpen(false)}
      />

      {/* Demolition Engineering CAD Sheets (GR-1-01 ~ GR-1-05) & Quantity Schedule Modal */}
      <DemolitionModal
        open={demolitionModalOpen}
        selectedDemolitionId={selectedDemolitionId}
        initialSheetCode={demolitionModalSheet}
        onFocusItem={handleFocusDemolitionItem}
        onClose={() => setDemolitionModalOpen(false)}
      />

      {/* Drainage Engineering CAD Sheets (D-1-01 ~ D-3-14) & 3D Facilities Directory Modal */}
      <DrainageModal
        open={drainageModalOpen}
        selectedDrainageId={selectedDrainageId}
        initialSheetCode={drainageModalSheet}
        onFocusItem={handleFocusDrainageItem}
        onClose={() => setDrainageModalOpen(false)}
      />
    </div>
  );
}
