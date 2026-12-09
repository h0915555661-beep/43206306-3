import { useState } from 'react';
import {
  Box,
  Check,
  ChevronDown,
  ChevronUp,
  Code2,
  Construction,
  Copy,
  Download,
  Droplets,
  FileImage,
  FileSpreadsheet,
  FileText,
  Film,
  Globe,
  Hammer,
  HardHat,
  Lightbulb,
  Loader2,
  Map as MapIcon,
  Moon,
  Navigation,
  Square,
  Sun,
  X,
} from 'lucide-react';
import type { RoadStation } from '../data/roadProjectData';
import {
  BUILDING_KIND_LABELS,
  type ExistingBuilding,
} from '../data/existingBuildingsData';
import type {
  LightingCabinetId,
  LightingCabinetItem,
  StreetLightItem,
} from '../data/streetLightsData';
import {
  TRAFFIC_SIGN_KIND_LABELS,
  type TrafficSignItem,
} from '../data/roadMarkingsData';
import {
  DEMOLITION_CATEGORY_META,
  type DemolitionCadSheet,
  type DemolitionItem,
} from '../data/demolitionData';
import {
  DRAINAGE_CATEGORY_META,
  DRAINAGE_SUMMARY,
  type DrainageInspectableItem,
  type DrainageSheetCode,
} from '../data/drainageData';
import { CAD_REFERENCE_SHEETS } from '../data/roadProjectData';
import {
  ALL_TRAFFIC_SEGMENT_IDS,
  BRIDGE_DETOUR_SPECS,
  CONSTRUCTION_STAGE_META,
  TRAFFIC_MAINTENANCE_SEGMENTS,
  getActiveSubZoneAtChainage,
  type ConstructionStageId,
  type TrafficSegmentId,
} from '../data/constructionPhasingData';
import type { BuildingVisualStyle } from '../three/existingBuildingsBuilder';
import type { LightingSceneMode } from '../three/streetLightsBuilder';
import type { RoadCameraLookAt, RoadKmlOptions } from '../utils/roadKmlExporter';
import type { RoadDisplayMode, RoadLayerVisibility } from '../three/roadCorridorBuilder';
import type { RoadCameraPreset } from './RoadViewport';
import {
  AlignmentPlanSvg,
  CrossSectionSvg,
  LongitudinalProfileSvg,
} from './EngineeringDrawingsPanel';
import { GoogleSatelliteMapView } from './GoogleSatelliteMapView';
import type {
  GoogleOrthoMode,
  GoogleOrthoStatus,
} from '../three/googleOrthoTerrainBuilder';
import type {
  FbxExportOptions,
  FbxExportResult,
} from '../utils/roadFbxExporter';
import type {
  VideoExportOptions,
  VideoExportProgress,
  VideoExportResult,
} from '../utils/roadVideoExporter';

export type RoadDockTab = 'corridor' | 'phasing' | 'section' | 'kml';

interface RoadStudioDockProps {
  activeTab: RoadDockTab;
  onSelectTab: (tab: RoadDockTab) => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
  stations: RoadStation[];
  activeStationIndex: number;
  onSelectStation: (idx: number, flyTo?: boolean) => void;
  layerVisibility: RoadLayerVisibility;
  onToggleLayer: (layer: keyof RoadLayerVisibility) => void;
  onSetStructureGroup: (enabled: boolean) => void;
  onSetAncillaryGroup: (enabled: boolean) => void;
  buildings: ExistingBuilding[];
  showBuildings: boolean;
  onToggleShowBuildings: () => void;
  buildingStyle: BuildingVisualStyle;
  onChangeBuildingStyle: (style: BuildingVisualStyle) => void;
  buildingSource: 'survey' | 'osm';
  osmLoading: boolean;
  osmError: string | null;
  onSyncOsmBuildings: () => void;
  onResetSurveyBuildings: () => void;
  selectedBuilding: ExistingBuilding | null;
  onClearSelectedBuilding: () => void;
  onFocusBuilding: (b: ExistingBuilding) => void;
  streetLights: StreetLightItem[];
  lightingCabinets: LightingCabinetItem[];
  showStreetLights: boolean;
  onToggleShowStreetLights: () => void;
  lightingMode: LightingSceneMode;
  onChangeLightingMode: (mode: LightingSceneMode) => void;
  selectedStreetLight: StreetLightItem | null;
  selectedCabinet: LightingCabinetItem | null;
  onClearSelectedLight: () => void;
  onFocusLight: (pt: { x: number; z: number; elev: number }) => void;
  trafficSigns: TrafficSignItem[];
  showMarkings: boolean;
  onToggleShowMarkings: () => void;
  selectedSign: TrafficSignItem | null;
  onClearSelectedSign: () => void;
  onFocusSign: (pt: { x: number; z: number; elev: number }) => void;
  demolitionItems: DemolitionItem[];
  showDemolition: boolean;
  onToggleShowDemolition: () => void;
  selectedDemolition: DemolitionItem | null;
  onClearSelectedDemolition: () => void;
  onFocusDemolition: (item: DemolitionItem) => void;
  onOpenDemolitionModal: (sheetCode?: DemolitionCadSheet['code']) => void;
  selectedDrainage: DrainageInspectableItem | null;
  onClearSelectedDrainage: () => void;
  onFocusDrainage: (item: DrainageInspectableItem, enableXray?: boolean) => void;
  onOpenDrainageModal: (sheetCode?: DrainageSheetCode) => void;
  displayMode: RoadDisplayMode;
  onChangeDisplayMode: (mode: RoadDisplayMode) => void;
  verticalExaggeration: number;
  onChangeVerticalExaggeration: (val: number) => void;
  onTriggerCamera: (preset: RoadCameraPreset, stationIdx?: number) => void;
  lookAt: RoadCameraLookAt;
  kmlOptions: RoadKmlOptions;
  onChangeKmlOptions: (opts: RoadKmlOptions) => void;
  kmlStats: { placemarkCount: number; byteSize: number };
  onDownloadKml: () => void;
  onCopyKml: () => Promise<void>;
  onOpenKmlPreview: () => void;
  onDownloadCsv: () => void;
  onOpenCadSheets: () => void;
  onOpenStreetLightsModal: (cabinetId?: LightingCabinetId) => void;
  constructionStage: ConstructionStageId;
  enabledTrafficSegments: Record<TrafficSegmentId, boolean>;
  onChangeConstructionStage: (stage: ConstructionStageId) => void;
  onToggleTrafficSegment: (id: TrafficSegmentId) => void;
  onSetAllTrafficSegments: (enabled: boolean) => void;
  onFocusTrafficSegment: (segId: TrafficSegmentId, targetStage?: ConstructionStageId) => void;
  onOpenPhasingModal: () => void;
  showGoogleOrtho: boolean;
  onToggleShowGoogleOrtho: () => void;
  googleOrthoMode: GoogleOrthoMode;
  onChangeGoogleOrthoMode: (mode: GoogleOrthoMode) => void;
  googleOrthoOpacity: number;
  onChangeGoogleOrthoOpacity: (val: number) => void;
  googleOrthoStatus: GoogleOrthoStatus;
  fbxOptions: FbxExportOptions;
  onChangeFbxOptions: (opts: FbxExportOptions) => void;
  fbxExporting: boolean;
  lastFbxResult: FbxExportResult | null;
  fbxError: string | null;
  onExportFbx: () => void;
  videoOptions: VideoExportOptions;
  onChangeVideoOptions: (opts: VideoExportOptions) => void;
  videoProgress: VideoExportProgress;
  lastVideoResult: VideoExportResult | null;
  videoError: string | null;
  onStartVideoExport: () => void;
  onCancelVideoExport: () => void;
}

const STRUCTURE_LAYER_LABELS: Array<{ key: keyof RoadLayerVisibility; label: string }> = [
  { key: 'pavement', label: 'AC 鋪面' },
  { key: 'sidewalks', label: '人行道與欄杆' },
  { key: 'drainage', label: '側溝與排水' },
  { key: 'utilities', label: '地下共同管溝/CLSM' },
  { key: 'bridges', label: '三號/四號橋與水圳' },
];

const CONTEXT_LAYER_LABELS: Array<{ key: keyof RoadLayerVisibility; label: string }> = [
  { key: 'terrain', label: '原有地面地形' },
  { key: 'chainageLabels', label: '里程樁號標註' },
];

export function RoadStudioDock({
  activeTab,
  onSelectTab,
  collapsed,
  onToggleCollapse,
  stations,
  activeStationIndex,
  onSelectStation,
  layerVisibility,
  onToggleLayer,
  onSetStructureGroup,
  onSetAncillaryGroup,
  buildings,
  showBuildings,
  onToggleShowBuildings,
  buildingStyle,
  onChangeBuildingStyle,
  buildingSource,
  osmLoading,
  osmError,
  onSyncOsmBuildings,
  onResetSurveyBuildings,
  selectedBuilding,
  onClearSelectedBuilding,
  onFocusBuilding,
  streetLights,
  lightingCabinets,
  showStreetLights,
  onToggleShowStreetLights,
  lightingMode,
  onChangeLightingMode,
  selectedStreetLight,
  selectedCabinet,
  onClearSelectedLight,
  onFocusLight,
  trafficSigns,
  showMarkings,
  onToggleShowMarkings,
  selectedSign,
  onClearSelectedSign,
  onFocusSign,
  demolitionItems,
  showDemolition,
  onToggleShowDemolition,
  selectedDemolition,
  onClearSelectedDemolition,
  onFocusDemolition,
  onOpenDemolitionModal,
  selectedDrainage,
  onClearSelectedDrainage,
  onFocusDrainage,
  onOpenDrainageModal,
  displayMode,
  onChangeDisplayMode,
  verticalExaggeration,
  onChangeVerticalExaggeration,
  onTriggerCamera,
  lookAt,
  kmlOptions,
  onChangeKmlOptions,
  kmlStats,
  onDownloadKml,
  onCopyKml,
  onOpenKmlPreview,
  onDownloadCsv,
  onOpenCadSheets,
  onOpenStreetLightsModal,
  constructionStage,
  enabledTrafficSegments,
  onChangeConstructionStage,
  onToggleTrafficSegment,
  onSetAllTrafficSegments,
  onFocusTrafficSegment,
  onOpenPhasingModal,
  showGoogleOrtho,
  onToggleShowGoogleOrtho,
  googleOrthoMode,
  onChangeGoogleOrthoMode,
  googleOrthoOpacity,
  onChangeGoogleOrthoOpacity,
  googleOrthoStatus,
  fbxOptions,
  onChangeFbxOptions,
  fbxExporting,
  lastFbxResult,
  fbxError,
  onExportFbx,
  videoOptions,
  onChangeVideoOptions,
  videoProgress,
  lastVideoResult,
  videoError,
  onStartVideoExport,
  onCancelVideoExport,
}: RoadStudioDockProps) {
  const [copied, setCopied] = useState(false);
  const [drawingSubView, setDrawingSubView] = useState<'section' | 'profile' | 'plan' | 'google'>(
    'section'
  );
  const [exportSubView, setExportSubView] = useState<'kml' | 'mp4' | 'fbx'>('kml');

  const activeStation = stations[activeStationIndex] ?? stations[0];
  const activeStageZone = getActiveSubZoneAtChainage(
    activeStation.chainage,
    constructionStage,
    enabledTrafficSegments
  );
  const enabledSegmentCount = ALL_TRAFFIC_SEGMENT_IDS.filter(
    (id) => enabledTrafficSegments[id]
  ).length;

  const structureActiveCount = STRUCTURE_LAYER_LABELS.filter(
    (item) => layerVisibility[item.key]
  ).length;
  const allStructureOn = structureActiveCount === STRUCTURE_LAYER_LABELS.length;
  const partialStructure =
    structureActiveCount > 0 && structureActiveCount < STRUCTURE_LAYER_LABELS.length;

  const ancillaryActiveCount =
    Number(showStreetLights) + Number(showMarkings) + Number(showBuildings);
  const allAncillaryOn = ancillaryActiveCount === 3;
  const partialAncillary = ancillaryActiveCount > 0 && ancillaryActiveCount < 3;

  const handleCopy = async () => {
    await onCopyKml();
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  // When collapsed: render a clean, always-reachable floating thumb-zone bar (<= 15% mobile height)
  if (collapsed) {
    const selectedSummary = selectedDrainage
      ? {
          accent: 'border-sky-300 bg-sky-50 text-sky-950',
          label: `${selectedDrainage.code} · ${selectedDrainage.title}`,
          sub: `${selectedDrainage.specText} · ${selectedDrainage.detailSheetRef}`,
          onSheet: () => onOpenDrainageModal(selectedDrainage.detailSheetRef),
          sheetLabel: `詳圖 ${selectedDrainage.detailSheetRef}`,
          onClear: onClearSelectedDrainage,
        }
      : selectedDemolition
        ? {
            accent: 'border-rose-300 bg-rose-50 text-rose-950',
            label: `${selectedDemolition.code} · ${selectedDemolition.title}`,
            sub: `${selectedDemolition.quantityText} · ${selectedDemolition.sheetRef}`,
            onSheet: () => onOpenDemolitionModal(selectedDemolition.sheetRef),
            sheetLabel: `圖說 ${selectedDemolition.sheetRef}`,
            onClear: onClearSelectedDemolition,
          }
        : selectedStreetLight
          ? {
              accent: 'border-amber-300 bg-amber-50 text-amber-950',
              label: `單臂路燈 ${selectedStreetLight.label}`,
              sub: `${selectedStreetLight.poleSpec} · ${selectedStreetLight.cabinetId} · ${selectedStreetLight.chainageLabel}`,
              onSheet: () => onOpenStreetLightsModal(selectedStreetLight.cabinetId),
              sheetLabel: '路燈詳圖',
              onClear: onClearSelectedLight,
            }
          : selectedCabinet
            ? {
                accent: 'border-amber-300 bg-amber-50 text-amber-950',
                label: selectedCabinet.label,
                sub: `${selectedCabinet.poleCount} 座燈具 · ${selectedCabinet.chainageLabel}`,
                onSheet: () => onOpenStreetLightsModal(selectedCabinet.cabinetId),
                sheetLabel: '迴路詳圖',
                onClear: onClearSelectedLight,
              }
            : selectedSign
              ? {
                  accent: 'border-emerald-300 bg-emerald-50 text-emerald-950',
                  label: `${selectedSign.code} · ${selectedSign.label}`,
                  sub: `${selectedSign.chainageLabel} · ${selectedSign.sheetRef}`,
                  onSheet: onOpenCadSheets,
                  sheetLabel: '標誌圖面',
                  onClear: onClearSelectedSign,
                }
              : selectedBuilding
                ? {
                    accent: 'border-blue-300 bg-blue-50 text-blue-950',
                    label: selectedBuilding.name,
                    sub: `${BUILDING_KIND_LABELS[selectedBuilding.kind]} · ${selectedBuilding.floors}F`,
                    onSheet: () => onFocusBuilding(selectedBuilding),
                    sheetLabel: '3D 聚焦',
                    onClear: onClearSelectedBuilding,
                  }
                : null;

    return (
      <div className="fixed inset-x-0 bottom-3 md:bottom-4 z-30 flex flex-col items-center gap-1.5 px-3 pb-[env(safe-area-inset-bottom)] pointer-events-none">
        {selectedSummary && (
          <div
            className={`pointer-events-auto flex max-w-[min(520px,96vw)] items-center justify-between gap-2 rounded-xl border px-3 py-1.5 text-xs shadow-md ${selectedSummary.accent}`}
          >
            <div className="min-w-0">
              <div className="font-semibold truncate">{selectedSummary.label}</div>
              <div className="font-mono-tabular text-[11px] opacity-80 truncate">
                {selectedSummary.sub}
              </div>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={selectedSummary.onSheet}
                className="rounded-md bg-white/90 px-2 py-1 text-[11px] font-semibold text-slate-900 shadow-xs hover:bg-white whitespace-nowrap"
              >
                {selectedSummary.sheetLabel}
              </button>
              <button
                type="button"
                onClick={selectedSummary.onClear}
                aria-label="取消選取"
                className="rounded-md p-1 opacity-75 hover:bg-white/70 hover:opacity-100"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}

        <div className="pointer-events-auto flex items-center gap-1.5 rounded-xl border border-slate-200/95 bg-white/97 p-1.5 shadow-lg">
          <button
            type="button"
            onClick={onToggleCollapse}
            className="inline-flex min-h-[40px] md:min-h-[34px] items-center gap-2 rounded-lg bg-blue-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-blue-800 active:scale-[0.98] transition-all whitespace-nowrap"
            title="快捷鍵 H"
          >
            <ChevronUp className="h-4 w-4" />
            <span>展開控制列</span>
            <span className="hidden md:inline font-mono-tabular text-blue-100">(H)</span>
          </button>

          <span className="h-5 w-px bg-slate-200" aria-hidden="true" />

          <button
            type="button"
            onClick={() => onTriggerCamera('station', activeStationIndex)}
            className="inline-flex min-h-[40px] md:min-h-[34px] items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 hover:text-blue-700 transition-colors whitespace-nowrap"
            title="3D 聚焦目前樁號"
          >
            <Navigation className="h-3.5 w-3.5 text-blue-700" />
            <span className="font-mono-tabular font-bold text-slate-900">
              {activeStation.label}
            </span>
          </button>

          <button
            type="button"
            onClick={() => onOpenDrainageModal(selectedDrainage?.detailSheetRef)}
            className="inline-flex min-h-[40px] md:min-h-[34px] items-center gap-1 rounded-lg border border-sky-200 bg-sky-50 px-2.5 py-1.5 text-xs font-medium text-sky-900 hover:bg-sky-100 transition-colors whitespace-nowrap"
          >
            <Droplets className="h-3.5 w-3.5 text-sky-600" />
            <span className="hidden sm:inline">排水圖說</span>
            <span className="sm:hidden">排水</span>
          </button>

          <button
            type="button"
            onClick={onOpenCadSheets}
            className="inline-flex min-h-[40px] md:min-h-[34px] items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap"
          >
            <FileText className="h-3.5 w-3.5 text-slate-600" />
            <span className="hidden sm:inline">設計圖面</span>
            <span className="sm:hidden">圖面</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-x-0 bottom-0 md:inset-x-auto md:bottom-4 md:left-1/2 z-30 flex max-h-[64dvh] md:max-h-[76dvh] w-full md:w-[min(1020px,95vw)] md:-translate-x-1/2 flex-col">
      {/* Desktop Centered Collapse Handle (always visible above card because card height is capped) */}
      <div className="pointer-events-none hidden md:flex justify-center pb-1.5 shrink-0">
        <button
          type="button"
          onClick={onToggleCollapse}
          className="pointer-events-auto inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white/95 px-3 py-1 text-xs font-medium text-slate-700 shadow-sm hover:bg-slate-50 hover:text-slate-900 transition-colors whitespace-nowrap"
          title="快捷鍵 H"
        >
          <ChevronDown className="h-3.5 w-3.5" />
          隱藏控制列 (H)
        </button>
      </div>

      {/* Main Dock / Mobile Bottom Sheet Panel (Solid surface — zero backdrop-blur over WebGL) */}
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-t-2xl md:rounded-xl border-t md:border border-slate-200/95 bg-white/98 shadow-xl pb-[env(safe-area-inset-bottom)] md:pb-0">
        {/* Mobile Pinned Sheet Header: Grab Indicator + Active Station + Guaranteed 44px Hide Button */}
        <div className="flex md:hidden shrink-0 items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-3.5 py-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className="font-mono-tabular text-xs font-bold text-blue-700 shrink-0">
              {activeStation.label}
            </span>
            <span className="text-slate-300" aria-hidden="true">·</span>
            <span className="text-xs font-medium text-slate-800 truncate">
              {activeStation.roadSegment}
            </span>
            <span className="text-slate-300" aria-hidden="true">·</span>
            <span className="font-mono-tabular text-[11px] text-slate-600 shrink-0">
              {activeStation.designElev.toFixed(2)}m
            </span>
          </div>
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label="收合控制列"
            className="inline-flex min-h-[38px] items-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white active:scale-[0.98] transition-transform whitespace-nowrap shrink-0"
          >
            <ChevronDown className="h-4 w-4" />
            隱藏控制列
          </button>
        </div>

        {/* Mobile Pinned Tab Switcher Row (replaces hidden desktop top nav links cleanly) */}
        <div className="flex md:hidden shrink-0 items-center gap-1 overflow-x-auto no-scrollbar border-b border-slate-200 bg-white px-2.5 py-1.5 text-xs">
          {(
            [
              ['corridor', '3D 模型'],
              ['phasing', '分階段施工'],
              ['section', '工程斷面'],
              ['kml', '匯出/錄影'],
            ] as const
          ).map(([tabId, label]) => {
            const isActive = activeTab === tabId;
            return (
              <button
                key={tabId}
                type="button"
                onClick={() => onSelectTab(tabId)}
                className={`min-h-[34px] rounded-md px-3 py-1 font-medium transition-colors whitespace-nowrap shrink-0 ${
                  isActive
                    ? tabId === 'phasing'
                      ? 'bg-orange-600 text-white'
                      : 'bg-blue-700 text-white'
                    : 'bg-slate-100 text-slate-700'
                }`}
              >
                {label}
              </button>
            );
          })}
          <button
            type="button"
            onClick={() =>
              onOpenStreetLightsModal(
                selectedStreetLight?.cabinetId ?? selectedCabinet?.cabinetId
              )
            }
            className="inline-flex min-h-[34px] items-center gap-1 rounded-md border border-amber-300 bg-amber-50 px-2.5 py-1 font-medium text-amber-900 whitespace-nowrap shrink-0"
          >
            <Lightbulb className="h-3.5 w-3.5 text-amber-600" />
            路燈
          </button>
        </div>

        {/* Persistent Synchronized Station Scrubber Header & Blueprint Shortcut Strip */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 md:gap-3 border-b border-slate-200 bg-slate-50 px-3.5 md:px-4 py-2 text-xs">
          <div className="hidden md:flex items-center gap-2 min-w-0">
            <span className="font-mono-tabular font-bold text-blue-700">
              {activeStation.label}
            </span>
            <span className="text-slate-400" aria-hidden="true">·</span>
            <span className="font-medium text-slate-800">{activeStation.roadSegment}</span>
            <span className="text-slate-400" aria-hidden="true">·</span>
            <span className="font-mono-tabular text-slate-600">
              設計 {activeStation.designElev.toFixed(2)}m / 原地面 {activeStation.groundElev.toFixed(2)}m
            </span>
            <span className="hidden md:inline text-slate-400" aria-hidden="true">·</span>
            <span className="hidden md:inline font-mono-tabular text-slate-600">
              挖填 {activeStation.cutFill >= 0 ? '+' : ''}
              {activeStation.cutFill.toFixed(2)}m
            </span>
            <span className="hidden lg:inline text-slate-400" aria-hidden="true">·</span>
            <span className="hidden lg:inline font-mono-tabular text-slate-500">
              TWD97 ({activeStation.centerE.toFixed(1)}, {activeStation.centerN.toFixed(1)})
            </span>
          </div>

          <div className="flex w-full md:w-auto items-center gap-1.5 md:gap-2 overflow-x-auto no-scrollbar shrink-0">
            <button
              type="button"
              onClick={() => onTriggerCamera('station', activeStationIndex)}
              className="inline-flex min-h-[34px] md:min-h-0 items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:border-blue-600 hover:text-blue-700 transition-colors whitespace-nowrap shrink-0"
            >
              <Navigation className="h-3 w-3" />
              3D 聚焦此樁號
            </button>
            <button
              type="button"
              onClick={() => onOpenDrainageModal(selectedDrainage?.detailSheetRef)}
              className={`inline-flex min-h-[34px] md:min-h-0 items-center gap-1 rounded-md border px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                layerVisibility.drainage
                  ? 'border-sky-300 bg-sky-50 text-sky-900 hover:bg-sky-100'
                  : 'border-slate-200 bg-white text-slate-700 hover:border-sky-400 hover:text-sky-800'
              }`}
            >
              <Droplets className="h-3 w-3 text-sky-600" />
              排水圖說 ({DRAINAGE_SUMMARY.sheetCount})
            </button>
            <button
              type="button"
              onClick={() => onOpenDemolitionModal(selectedDemolition?.sheetRef)}
              className={`inline-flex min-h-[34px] md:min-h-0 items-center gap-1 rounded-md border px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                showDemolition
                  ? 'border-rose-300 bg-rose-50 text-rose-900 hover:bg-rose-100'
                  : 'border-slate-200 bg-white text-slate-700 hover:border-rose-400 hover:text-rose-800'
              }`}
            >
              <Hammer className="h-3 w-3 text-rose-600" />
              拆除圖說 (5)
            </button>
            <button
              type="button"
              onClick={onOpenPhasingModal}
              className={`inline-flex min-h-[34px] md:min-h-0 items-center gap-1 rounded-md border px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                constructionStage !== 'completed'
                  ? 'border-orange-300 bg-orange-50 text-orange-900 hover:bg-orange-100'
                  : 'border-slate-200 bg-white text-slate-700 hover:border-orange-400 hover:text-orange-800'
              }`}
            >
              <HardHat className="h-3 w-3 text-orange-600" />
              兩階段交維圖說 (15)
            </button>
            <button
              type="button"
              onClick={() =>
                onOpenStreetLightsModal(
                  selectedStreetLight?.cabinetId ?? selectedCabinet?.cabinetId
                )
              }
              className="hidden md:inline-flex items-center gap-1 rounded-md border border-amber-300 bg-amber-50/90 px-2.5 py-1 text-xs font-medium text-amber-900 hover:border-amber-400 hover:bg-amber-100 transition-colors whitespace-nowrap shrink-0"
            >
              <Lightbulb className="h-3 w-3 text-amber-600" />
              路燈詳圖 ({streetLights.length})
            </button>
            <button
              type="button"
              onClick={onOpenCadSheets}
              className="inline-flex min-h-[34px] md:min-h-0 items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:border-slate-400 hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              <FileText className="h-3 w-3" />
              設計圖面 ({CAD_REFERENCE_SHEETS.length})
            </button>
          </div>
        </div>

        {/* Scrollable Inner Dock Content — prevents tall wrapped controls from ever pushing header/hide button off-screen */}
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">

        {/* Active Construction Stage Context Strip (visible whenever a construction stage is active) */}
        {constructionStage !== 'completed' && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-orange-200 bg-orange-50/85 px-4 py-1.5 text-xs">
            <div className="flex flex-wrap items-center gap-2 min-w-0 text-slate-800">
              <span className="inline-flex items-center gap-1 font-semibold text-orange-900">
                <Construction className="h-3.5 w-3.5 text-orange-600" />
                {CONSTRUCTION_STAGE_META[constructionStage].shortLabel}
              </span>
              <span className="text-orange-300" aria-hidden="true">·</span>
              {activeStageZone ? (
                <>
                  <span className="font-semibold text-slate-900">
                    {activeStageZone.segment.code} ({activeStageZone.segment.chainageRange})
                  </span>
                  <span className="text-slate-400" aria-hidden="true">·</span>
                  <span className="text-slate-700 truncate max-w-[520px]">
                    {activeStageZone.plan.sideLabel}：{activeStageZone.plan.tasks.join('、')}
                  </span>
                </>
              ) : (
                <span className="text-slate-600">
                  此樁號 {activeStation.label} 所屬交維路段目前未勾選顯示或非本階段圍設工區
                </span>
              )}
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <span className="font-mono-tabular text-[11px] text-orange-800">
                已勾選 {enabledSegmentCount}/6 路段
              </span>
              <button
                type="button"
                onClick={() => onChangeConstructionStage('completed')}
                className="rounded-md border border-orange-200 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-700 hover:border-slate-400 hover:text-slate-900 transition-colors whitespace-nowrap"
              >
                切回完工狀態
              </button>
            </div>
          </div>
        )}

        {/* Selected Existing Building Inspector Strip (appears only when user clicks a 3D building) */}
        {selectedBuilding && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-blue-200 bg-blue-50/80 px-4 py-1.5 text-xs">
            <div className="flex flex-wrap items-center gap-2 min-w-0 text-slate-700">
              <span className="font-semibold text-blue-800">{selectedBuilding.name}</span>
              <span className="text-slate-400" aria-hidden="true">·</span>
              <span>{BUILDING_KIND_LABELS[selectedBuilding.kind]}</span>
              <span className="text-slate-400" aria-hidden="true">·</span>
              <span className="font-mono-tabular">
                {selectedBuilding.kind === 'pond'
                  ? `面積約 ${Math.round(selectedBuilding.lengthAlongRoad * selectedBuilding.depthFromRoad)} m²`
                  : `${selectedBuilding.floors}F · 高度 ${selectedBuilding.height.toFixed(1)}m`}
              </span>
              <span className="text-slate-400" aria-hidden="true">·</span>
              <span className="font-mono-tabular">
                {selectedBuilding.side === 'left' ? '道路左側(東)' : '道路右側(西)'} 距中心線{' '}
                {Math.abs(selectedBuilding.lateralOffset).toFixed(1)}m
              </span>
              <span className="hidden md:inline text-slate-400" aria-hidden="true">·</span>
              <span className="hidden md:inline font-mono-tabular text-slate-500">
                基地高程 {selectedBuilding.baseElev.toFixed(2)}m
              </span>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => onFocusBuilding(selectedBuilding)}
                className="inline-flex items-center gap-1 rounded-md border border-blue-200 bg-white px-2 py-0.5 text-[11px] font-medium text-blue-700 hover:bg-blue-50 transition-colors whitespace-nowrap"
              >
                <Navigation className="h-3 w-3" />
                3D 聚焦建物
              </button>
              <button
                type="button"
                onClick={onClearSelectedBuilding}
                className="rounded-md p-1 text-slate-500 hover:bg-white hover:text-slate-800 transition-colors"
                title="取消選取"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* Selected Streetlight or Switchboard Cabinet Inspector Strip */}
        {(selectedStreetLight || selectedCabinet) && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-200 bg-amber-50/85 px-4 py-1.5 text-xs">
            {selectedStreetLight ? (
              <div className="flex flex-wrap items-center gap-2 min-w-0 text-slate-700">
                <span className="font-semibold text-amber-900">
                  單臂路燈 {selectedStreetLight.label}
                </span>
                <span className="text-slate-400" aria-hidden="true">·</span>
                <span className="font-mono-tabular">
                  {selectedStreetLight.poleSpec} (H={selectedStreetLight.poleHeight.toFixed(1)}m / 伸臂{' '}
                  {selectedStreetLight.armReach.toFixed(1)}m)
                </span>
                <span className="text-slate-400" aria-hidden="true">·</span>
                <span className="font-mono-tabular">{selectedStreetLight.wattage}W LED</span>
                <span className="text-slate-400" aria-hidden="true">·</span>
                <span className="font-mono-tabular">
                  開關箱 {selectedStreetLight.cabinetId} · {selectedStreetLight.chainageLabel}{' '}
                  {selectedStreetLight.side === 'left' ? '左側(東)' : '右側(西)'}
                </span>
                <span className="hidden lg:inline text-slate-400" aria-hidden="true">·</span>
                <span className="hidden lg:inline font-mono-tabular text-slate-500">
                  {selectedStreetLight.conduitSpec} · 圖號 {selectedStreetLight.sheetRef}
                </span>
              </div>
            ) : selectedCabinet ? (
              <div className="flex flex-wrap items-center gap-2 min-w-0 text-slate-700">
                <span className="font-semibold text-blue-900">{selectedCabinet.label}</span>
                <span className="text-slate-400" aria-hidden="true">·</span>
                <span className="font-mono-tabular">{selectedCabinet.voltageSpec}</span>
                <span className="text-slate-400" aria-hidden="true">·</span>
                <span className="font-mono-tabular">
                  {selectedCabinet.circuitCount} 迴路 / {selectedCabinet.poleCount} 座燈具 (
                  {selectedCabinet.totalLoadKva.toFixed(3)} KVA)
                </span>
                <span className="text-slate-400" aria-hidden="true">·</span>
                <span className="font-mono-tabular">
                  {selectedCabinet.chainageLabel}{' '}
                  {selectedCabinet.side === 'left' ? '左側(東)' : '右側(西)'}
                </span>
                <span className="hidden lg:inline text-slate-400" aria-hidden="true">·</span>
                <span className="hidden lg:inline font-mono-tabular text-slate-500">
                  {selectedCabinet.cabinetSpec}
                </span>
              </div>
            ) : null}

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() =>
                  onOpenStreetLightsModal(
                    selectedStreetLight?.cabinetId ?? selectedCabinet?.cabinetId
                  )
                }
                className="inline-flex items-center gap-1 rounded-md border border-amber-300 bg-amber-100/70 px-2 py-0.5 text-[11px] font-medium text-amber-950 hover:bg-amber-200/70 transition-colors whitespace-nowrap"
              >
                <Lightbulb className="h-3 w-3" />
                路燈詳圖與迴路
              </button>
              <button
                type="button"
                onClick={() => {
                  const item = selectedStreetLight ?? selectedCabinet;
                  if (item) {
                    onFocusLight({ x: item.localX, z: item.localZ, elev: item.baseElev });
                  }
                }}
                className="inline-flex items-center gap-1 rounded-md border border-amber-300 bg-white px-2 py-0.5 text-[11px] font-medium text-amber-900 hover:bg-amber-50 transition-colors whitespace-nowrap"
              >
                <Navigation className="h-3 w-3" />
                3D 聚焦設施
              </button>
              <button
                type="button"
                onClick={onClearSelectedLight}
                className="rounded-md p-1 text-slate-500 hover:bg-white hover:text-slate-800 transition-colors"
                title="取消選取"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* Selected Traffic Sign / D80 Convex Mirror / Alley Nameplate Inspector Strip */}
        {selectedSign && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-emerald-200 bg-emerald-50/85 px-4 py-1.5 text-xs">
            <div className="flex flex-wrap items-center gap-2 min-w-0 text-slate-700">
              <span className="font-semibold text-emerald-900">
                {selectedSign.code} · {selectedSign.label}
              </span>
              <span className="text-slate-400" aria-hidden="true">·</span>
              <span>{TRAFFIC_SIGN_KIND_LABELS[selectedSign.kind]}</span>
              <span className="text-slate-400" aria-hidden="true">·</span>
              <span className="font-mono-tabular">
                {selectedSign.chainageLabel}{' '}
                {selectedSign.side === 'left' ? '左側(東)' : '右側(西)'}
              </span>
              <span className="hidden lg:inline text-slate-400" aria-hidden="true">·</span>
              <span className="hidden lg:inline text-slate-600">{selectedSign.detail}</span>
              <span className="hidden xl:inline text-slate-400" aria-hidden="true">·</span>
              <span className="hidden xl:inline font-mono-tabular text-slate-500">
                圖號 {selectedSign.sheetRef}
              </span>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() =>
                  onFocusSign({
                    x: selectedSign.localX,
                    z: selectedSign.localZ,
                    elev: selectedSign.baseElev,
                  })
                }
                className="inline-flex items-center gap-1 rounded-md border border-emerald-300 bg-white px-2 py-0.5 text-[11px] font-medium text-emerald-900 hover:bg-emerald-50 transition-colors whitespace-nowrap"
              >
                <Navigation className="h-3 w-3" />
                3D 聚焦標誌
              </button>
              <button
                type="button"
                onClick={onClearSelectedSign}
                className="rounded-md p-1 text-slate-500 hover:bg-white hover:text-slate-800 transition-colors"
                title="取消選取"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* Selected Demolition Object Inspector Strip (GR-1-01 ~ GR-1-05) */}
        {selectedDemolition && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-rose-200 bg-rose-50/90 px-4 py-1.5 text-xs">
            <div className="flex flex-wrap items-center gap-2 min-w-0 text-slate-700">
              <span className="font-semibold text-rose-900">
                {selectedDemolition.code} · {selectedDemolition.title}
              </span>
              <span className="text-slate-400" aria-hidden="true">·</span>
              <span>{DEMOLITION_CATEGORY_META[selectedDemolition.category].shortLabel}</span>
              <span className="text-slate-400" aria-hidden="true">·</span>
              <span className="font-mono-tabular font-semibold text-rose-800">
                {selectedDemolition.quantityText}
              </span>
              <span className="text-slate-400" aria-hidden="true">·</span>
              <span className="font-mono-tabular">
                {selectedDemolition.chainageLabel}{' '}
                {selectedDemolition.side === 'left'
                  ? '左側(東)'
                  : selectedDemolition.side === 'right'
                    ? '右側(西)'
                    : '兩側路口'}
              </span>
              <span className="hidden lg:inline text-slate-400" aria-hidden="true">·</span>
              <span className="hidden lg:inline font-mono-tabular text-slate-500">
                圖號 {selectedDemolition.sheetRef} (平面圖 {selectedDemolition.planIndex})
              </span>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => onOpenDemolitionModal(selectedDemolition.sheetRef)}
                className="inline-flex items-center gap-1 rounded-md border border-rose-300 bg-rose-100/70 px-2 py-0.5 text-[11px] font-medium text-rose-950 hover:bg-rose-200/70 transition-colors whitespace-nowrap"
              >
                <Hammer className="h-3 w-3" />
                開啟 {selectedDemolition.sheetRef} 圖說
              </button>
              <button
                type="button"
                onClick={() => onFocusDemolition(selectedDemolition)}
                className="inline-flex items-center gap-1 rounded-md border border-rose-300 bg-white px-2 py-0.5 text-[11px] font-medium text-rose-900 hover:bg-rose-50 transition-colors whitespace-nowrap"
              >
                <Navigation className="h-3 w-3" />
                3D 聚焦拆遷物
              </button>
              <button
                type="button"
                onClick={onClearSelectedDemolition}
                className="rounded-md p-1 text-slate-500 hover:bg-white hover:text-slate-800 transition-colors"
                title="取消選取"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* Selected Drainage Structure Inspector Strip (D-1-01 ~ D-3-14) */}
        {selectedDrainage && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-sky-200 bg-sky-50/90 px-4 py-1.5 text-xs">
            <div className="flex flex-wrap items-center gap-2 min-w-0 text-slate-700">
              <span className="font-semibold text-sky-900">
                {selectedDrainage.code} · {selectedDrainage.title}
              </span>
              <span className="text-slate-400" aria-hidden="true">·</span>
              <span>{DRAINAGE_CATEGORY_META[selectedDrainage.category].shortLabel}</span>
              <span className="text-slate-400" aria-hidden="true">·</span>
              <span className="font-mono-tabular font-semibold text-sky-800">
                {selectedDrainage.specText}
              </span>
              <span className="text-slate-400" aria-hidden="true">·</span>
              <span className="font-mono-tabular">
                {selectedDrainage.chainageLabel}{' '}
                {selectedDrainage.side === 'left'
                  ? '左側(東)'
                  : selectedDrainage.side === 'right'
                    ? '右側(西)'
                    : '橫越全寬'}
              </span>
              <span className="hidden lg:inline text-slate-400" aria-hidden="true">·</span>
              <span className="hidden lg:inline font-mono-tabular text-slate-500">
                圖號 {selectedDrainage.planSheetRef} / 詳圖 {selectedDrainage.detailSheetRef}
              </span>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => onOpenDrainageModal(selectedDrainage.detailSheetRef)}
                className="inline-flex items-center gap-1 rounded-md border border-sky-300 bg-sky-100/70 px-2 py-0.5 text-[11px] font-medium text-sky-950 hover:bg-sky-200/70 transition-colors whitespace-nowrap"
              >
                <Droplets className="h-3 w-3" />
                開啟 {selectedDrainage.detailSheetRef} 詳圖
              </button>
              <button
                type="button"
                onClick={() =>
                  onFocusDrainage(selectedDrainage, selectedDrainage.category === 'cross_rcp')
                }
                className="inline-flex items-center gap-1 rounded-md border border-sky-300 bg-white px-2 py-0.5 text-[11px] font-medium text-sky-900 hover:bg-sky-50 transition-colors whitespace-nowrap"
              >
                <Navigation className="h-3 w-3" />
                3D 聚焦排水設施
              </button>
              <button
                type="button"
                onClick={onClearSelectedDrainage}
                className="rounded-md p-1 text-slate-500 hover:bg-white hover:text-slate-800 transition-colors"
                title="取消選取"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* TAB 1: 3D CORRIDOR & BIM LAYERS */}
        {activeTab === 'corridor' && (
          <div className="p-4 space-y-3.5">
            {/* Station Slider & Quick Landmarks */}
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex-1 min-w-[220px] space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-600">里程樁號切片滑桿 (1k+625 ~ 2k+925.50)</span>
                  <span className="font-mono-tabular font-semibold text-slate-900">
                    {activeStation.label} ({activeStationIndex + 1}/{stations.length})
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={stations.length - 1}
                  step={1}
                  value={activeStationIndex}
                  onChange={(e) => onSelectStation(Number(e.target.value), false)}
                  className="cad-slider w-full"
                />
              </div>

              <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1">
                <button
                  type="button"
                  onClick={() => onTriggerCamera('overview')}
                  className="rounded-md px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-white hover:text-slate-900 transition-colors whitespace-nowrap"
                >
                  全線總覽
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const idx = stations.findIndex((s) => s.label === '2k+130.97');
                    if (idx >= 0) onSelectStation(idx, true);
                  }}
                  className="rounded-md px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-white hover:text-slate-900 transition-colors whitespace-nowrap"
                >
                  超高彎道
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const idx = stations.findIndex((s) => s.isBridge3);
                    if (idx >= 0) onSelectStation(idx, false);
                    onTriggerCamera('bridge3');
                  }}
                  className="rounded-md px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-white hover:text-slate-900 transition-colors whitespace-nowrap"
                >
                  三號橋
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const idx = stations.findIndex((s) => s.isBridge4);
                    if (idx >= 0) onSelectStation(idx, false);
                    onTriggerCamera('bridge4');
                  }}
                  className="rounded-md px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-white hover:text-slate-900 transition-colors whitespace-nowrap"
                >
                  四號橋
                </button>
                <button
                  type="button"
                  onClick={() => onTriggerCamera('top')}
                  className="rounded-md px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-white hover:text-slate-900 transition-colors whitespace-nowrap"
                >
                  正射俯視
                </button>
              </div>
            </div>

            {/* Display Mode + Vertical Exaggeration + Layer Toggles */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3">
              <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
                {(
                  [
                    ['pbr', '實體路面 PBR'],
                    ['subsurface', '地下管溝透視'],
                    ['wireframe', '工程網格'],
                  ] as const
                ).map(([mode, label]) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => onChangeDisplayMode(mode)}
                    className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                      displayMode === mode
                        ? 'bg-white text-blue-700 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2 text-xs">
                <span className="text-slate-600 whitespace-nowrap">縱坡高程誇大</span>
                <input
                  type="range"
                  min={1}
                  max={4}
                  step={0.5}
                  value={verticalExaggeration}
                  onChange={(e) => onChangeVerticalExaggeration(Number(e.target.value))}
                  className="cad-slider w-24"
                />
                <span className="font-mono-tabular font-semibold text-slate-900 w-8">
                  {verticalExaggeration.toFixed(1)}×
                </span>
              </div>

              {/* Grouped Layer Controller: 結構設施 & 附屬設施 Master Switches + Context Layers */}
              <div className="w-full grid grid-cols-1 gap-2 lg:grid-cols-[1.25fr_1fr]">
                {/* Group 1: 結構設施 (路面、人行道、排水、管溝、橋樑) */}
                <div className="rounded-lg border border-blue-200/80 bg-blue-50/40 px-3 py-2">
                  <div className="mb-1.5 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold text-blue-900">結構設施</span>
                      <span className="font-mono-tabular text-[11px] text-blue-700/80">
                        {structureActiveCount}/{STRUCTURE_LAYER_LABELS.length}
                      </span>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={allStructureOn}
                      aria-label="一鍵切換所有結構設施圖層"
                      onClick={() => onSetStructureGroup(!allStructureOn)}
                      className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11px] font-medium transition-colors whitespace-nowrap ${
                        allStructureOn
                          ? 'border-blue-600 bg-blue-700 text-white hover:bg-blue-800'
                          : partialStructure
                            ? 'border-blue-400 bg-blue-100 text-blue-900 hover:bg-blue-200'
                            : 'border-slate-300 bg-white text-slate-600 hover:border-blue-400 hover:text-blue-700'
                      }`}
                    >
                      <span
                        className={`inline-block h-2 w-2 rounded-full ${
                          allStructureOn
                            ? 'bg-white'
                            : partialStructure
                              ? 'bg-blue-600'
                              : 'bg-slate-300'
                        }`}
                      />
                      {allStructureOn ? '全開 · 點擊全關' : '一鍵全開'}
                    </button>
                  </div>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-700">
                    {STRUCTURE_LAYER_LABELS.map((item) => (
                      <label key={item.key} className="inline-flex cursor-pointer items-center gap-1.5">
                        <input
                          type="checkbox"
                          checked={layerVisibility[item.key]}
                          onChange={() => onToggleLayer(item.key)}
                          className="h-3.5 w-3.5 accent-blue-700"
                        />
                        {item.label}
                      </label>
                    ))}
                  </div>
                </div>

                {/* Group 2: 附屬設施 (路燈、標誌、標線、建物) */}
                <div className="rounded-lg border border-amber-200/80 bg-amber-50/40 px-3 py-2">
                  <div className="mb-1.5 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold text-amber-950">附屬設施</span>
                      <span className="font-mono-tabular text-[11px] text-amber-800/80">
                        {ancillaryActiveCount}/3
                      </span>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={allAncillaryOn}
                      aria-label="一鍵切換所有附屬設施圖層"
                      onClick={() => onSetAncillaryGroup(!allAncillaryOn)}
                      className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11px] font-medium transition-colors whitespace-nowrap ${
                        allAncillaryOn
                          ? 'border-amber-600 bg-amber-600 text-white hover:bg-amber-700'
                          : partialAncillary
                            ? 'border-amber-400 bg-amber-100 text-amber-950 hover:bg-amber-200'
                            : 'border-slate-300 bg-white text-slate-600 hover:border-amber-500 hover:text-amber-800'
                      }`}
                    >
                      <span
                        className={`inline-block h-2 w-2 rounded-full ${
                          allAncillaryOn
                            ? 'bg-white'
                            : partialAncillary
                              ? 'bg-amber-600'
                              : 'bg-slate-300'
                        }`}
                      />
                      {allAncillaryOn ? '全開 · 點擊全關' : '一鍵全開'}
                    </button>
                  </div>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                    <label className="inline-flex cursor-pointer items-center gap-1.5 font-medium text-amber-900">
                      <input
                        type="checkbox"
                        checked={showStreetLights}
                        onChange={onToggleShowStreetLights}
                        className="h-3.5 w-3.5 accent-amber-600"
                      />
                      單臂路燈 ({streetLights.length})
                    </label>
                    <label className="inline-flex cursor-pointer items-center gap-1.5 font-medium text-emerald-800">
                      <input
                        type="checkbox"
                        checked={showMarkings}
                        onChange={onToggleShowMarkings}
                        className="h-3.5 w-3.5 accent-emerald-600"
                      />
                      標誌與標線 ({trafficSigns.length})
                    </label>
                    <label className="inline-flex cursor-pointer items-center gap-1.5 font-medium text-slate-900">
                      <input
                        type="checkbox"
                        checked={showBuildings}
                        onChange={onToggleShowBuildings}
                        className="h-3.5 w-3.5 accent-blue-700"
                      />
                      兩側建物 ({buildings.length})
                    </label>
                  </div>
                </div>
              </div>

              {/* Context & Reference Layers (Terrain, Chainage, Demolition, Google Orthophoto) */}
              <div className="flex w-full flex-wrap items-center gap-x-3.5 gap-y-1.5 text-xs text-slate-700">
                <span className="font-semibold text-slate-500">底圖與輔助：</span>
                {CONTEXT_LAYER_LABELS.map((item) => (
                  <label key={item.key} className="inline-flex cursor-pointer items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={layerVisibility[item.key]}
                      onChange={() => onToggleLayer(item.key)}
                      className="h-3.5 w-3.5 accent-blue-700"
                    />
                    {item.label}
                  </label>
                ))}
                <label className="inline-flex cursor-pointer items-center gap-1.5 font-medium text-rose-800">
                  <input
                    type="checkbox"
                    checked={showDemolition}
                    onChange={onToggleShowDemolition}
                    className="h-3.5 w-3.5 accent-rose-600"
                  />
                  拆除工程圖層 ({demolitionItems.length})
                </label>
                <label className="inline-flex cursor-pointer items-center gap-1.5 font-medium text-sky-800">
                  <input
                    type="checkbox"
                    checked={showGoogleOrtho}
                    onChange={onToggleShowGoogleOrtho}
                    className="h-3.5 w-3.5 accent-sky-600"
                  />
                  Google 衛星正射底圖
                  {showGoogleOrtho && googleOrthoStatus.state === 'loading' && (
                    <Loader2 className="h-3 w-3 animate-spin text-sky-600" />
                  )}
                </label>
              </div>
            </div>

            {/* Roadside Existing Buildings, Google Orthophoto & Nighttime Streetlight Controls */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-2.5 text-xs">
              <div className="flex flex-wrap items-center gap-2.5">
                <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-0.5">
                  <button
                    type="button"
                    onClick={() => onChangeLightingMode('day')}
                    className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                      lightingMode === 'day'
                        ? 'bg-white text-blue-700 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Sun className="h-3 w-3" />
                    日間檢視
                  </button>
                  <button
                    type="button"
                    onClick={() => onChangeLightingMode('night')}
                    className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                      lightingMode === 'night'
                        ? 'bg-slate-900 text-amber-300 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Moon className="h-3 w-3" />
                    夜間點燈
                  </button>
                </div>

                {showGoogleOrtho && (
                  <>
                    <span className="text-slate-300" aria-hidden="true">|</span>
                    <div className="flex items-center gap-1 rounded-lg bg-sky-50 border border-sky-200/70 p-0.5">
                      {(
                        [
                          ['satellite', '純衛星正射'],
                          ['hybrid', '混合含路名'],
                        ] as const
                      ).map(([m, label]) => (
                        <button
                          key={m}
                          type="button"
                          onClick={() => onChangeGoogleOrthoMode(m)}
                          className={`rounded-md px-2 py-0.5 text-xs font-medium transition-colors whitespace-nowrap ${
                            googleOrthoMode === m
                              ? 'bg-sky-700 text-white shadow-sm'
                              : 'text-sky-900/75 hover:text-sky-950'
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="text-slate-500 whitespace-nowrap">底圖透明度</span>
                      <input
                        type="range"
                        min={0.35}
                        max={1}
                        step={0.05}
                        value={googleOrthoOpacity}
                        onChange={(e) => onChangeGoogleOrthoOpacity(Number(e.target.value))}
                        className="cad-slider w-16"
                      />
                      <span className="font-mono-tabular text-[11px] text-slate-600 w-8">
                        {Math.round(googleOrthoOpacity * 100)}%
                      </span>
                    </div>
                    {googleOrthoStatus.state === 'error' && (
                      <span className="text-[11px] text-amber-700">
                        {googleOrthoStatus.errorMessage || '影像暫無法載入'}
                      </span>
                    )}
                  </>
                )}

                <span className="text-slate-300" aria-hidden="true">|</span>

                <span className="text-slate-600">建物樣式</span>
                <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-0.5">
                  {(
                    [
                      ['realistic', '擬真立面材質'],
                      ['massing', '半透明白模'],
                    ] as const
                  ).map(([s, label]) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => onChangeBuildingStyle(s)}
                      className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                        buildingStyle === s
                          ? 'bg-white text-blue-700 shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {osmError && <span className="text-[11px] text-amber-700">{osmError}</span>}
                {buildingSource === 'osm' ? (
                  <button
                    type="button"
                    onClick={onResetSurveyBuildings}
                    className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:border-slate-400 hover:text-slate-900 transition-colors whitespace-nowrap"
                  >
                    切回實測門牌建物
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={osmLoading}
                    onClick={onSyncOsmBuildings}
                    className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:border-blue-600 hover:text-blue-700 disabled:opacity-60 transition-colors whitespace-nowrap"
                  >
                    {osmLoading ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Globe className="h-3.5 w-3.5" />
                    )}
                    {osmLoading ? '同步圖資中...' : '同步 OSM 衛星建物輪廓'}
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: 2-STAGE HALF-WIDTH CONSTRUCTION & TRAFFIC MAINTENANCE CHECKLIST */}
        {activeTab === 'phasing' && (
          <div className="p-3.5 space-y-3">
            {/* Stage Switcher + Bulk Segment Toggle + Full Blueprint Modal */}
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1">
                {(
                  [
                    ['completed', '完工狀態'],
                    ['stage1', '第1階段半半施工'],
                    ['stage2', '第2階段半半施工'],
                    ['bridge_detour', '三號・四號橋鋼便橋'],
                  ] as const
                ).map(([stageId, label]) => {
                  const active = constructionStage === stageId;
                  return (
                    <button
                      key={stageId}
                      type="button"
                      onClick={() => onChangeConstructionStage(stageId)}
                      className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                        active
                          ? stageId === 'stage1'
                            ? 'bg-orange-600 text-white shadow-sm'
                            : stageId === 'stage2'
                              ? 'bg-amber-600 text-white shadow-sm'
                              : stageId === 'bridge_detour'
                                ? 'bg-sky-700 text-white shadow-sm'
                                : 'bg-white text-slate-900 shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => onSetAllTrafficSegments(enabledSegmentCount < 6)}
                  className="rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:border-slate-400 hover:text-slate-900 transition-colors whitespace-nowrap"
                >
                  {enabledSegmentCount < 6 ? '全選 6 路段' : '全部取消'}
                </button>
                <button
                  type="button"
                  onClick={onOpenPhasingModal}
                  className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3 py-1 text-xs font-medium text-amber-300 hover:bg-slate-800 transition-colors whitespace-nowrap"
                >
                  <FileImage className="h-3.5 w-3.5" />
                  兩階段斷面詳圖與 15 張交維原圖
                </button>
              </div>
            </div>

            {/* Stage Scope Explanation */}
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
              <span>{CONSTRUCTION_STAGE_META[constructionStage].description}</span>
              <span className="font-mono-tabular text-slate-500">
                勾選下方路段即可於 3D 畫面開關圍籬、紐澤西護欄、開挖管溝、鋼板與鋼便橋
              </span>
            </div>

            {/* 6 Checkable Traffic-Maintenance Segment Cards */}
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3 max-h-[210px] overflow-y-auto pr-0.5">
              {TRAFFIC_MAINTENANCE_SEGMENTS.map((seg) => {
                const checked = enabledTrafficSegments[seg.id];
                const isBridgeSeg = seg.id === 'seg3' || seg.id === 'seg5';
                const bridgeSpec =
                  seg.id === 'seg3'
                    ? BRIDGE_DETOUR_SPECS[0]
                    : seg.id === 'seg5'
                      ? BRIDGE_DETOUR_SPECS[1]
                      : null;

                let stageSideLabel = '完工通車';
                let stageWorkText = seg.stage1.summary;
                if (constructionStage === 'stage1') {
                  stageSideLabel = seg.stage1.sideLabel;
                  stageWorkText = seg.stage1.summary;
                } else if (constructionStage === 'stage2') {
                  stageSideLabel = seg.stage2.sideLabel;
                  stageWorkText = seg.stage2.summary;
                } else if (constructionStage === 'bridge_detour') {
                  stageSideLabel = bridgeSpec ? '西側臨時鋼便橋改道' : '本階段未封閉';
                  stageWorkText = bridgeSpec
                    ? `鋼便橋 ${bridgeSpec.steelBridgeLength.toFixed(1)}×${bridgeSpec.steelBridgeWidth.toFixed(1)}m + ${bridgeSpec.detourRoadWidth.toFixed(0)}m 便道，${bridgeSpec.summary}`
                    : '非橋梁改道段，維持既有雙向通行';
                } else {
                  stageSideLabel = `纜線：${seg.cableDuctSide}`;
                  stageWorkText = `第1階：${seg.stage1.summary}｜第2階：${seg.stage2.summary}`;
                }

                const steelPlateTotal = [...seg.stage1.subZones, ...seg.stage2.subZones].reduce(
                  (sum, z) => sum + (z.steelPlate?.areaM2 ?? 0),
                  0
                );
                const segLengthM = Math.round(seg.endCh - seg.startCh);
                const dimmedInDetour = constructionStage === 'bridge_detour' && !isBridgeSeg;

                return (
                  <div
                    key={seg.id}
                    className={`rounded-lg border px-2.5 py-2 transition-colors ${
                      checked && !dimmedInDetour
                        ? constructionStage === 'stage1'
                          ? 'border-orange-300 bg-orange-50/50'
                          : constructionStage === 'stage2'
                            ? 'border-amber-300 bg-amber-50/50'
                            : constructionStage === 'bridge_detour'
                              ? 'border-sky-300 bg-sky-50/60'
                              : 'border-slate-200 bg-white'
                        : 'border-slate-200/80 bg-slate-50/60 opacity-65'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <label className="flex items-start gap-2 cursor-pointer min-w-0">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => onToggleTrafficSegment(seg.id)}
                          className="mt-0.5 h-3.5 w-3.5 accent-orange-600 shrink-0"
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900">
                            <span>{seg.code}</span>
                            <span className="font-mono-tabular text-[11px] font-medium text-blue-700">
                              {seg.chainageRange}
                            </span>
                          </div>
                          <div className="text-[11px] font-medium text-orange-800 truncate">
                            {stageSideLabel}
                          </div>
                        </div>
                      </label>

                      <button
                        type="button"
                        onClick={() =>
                          onFocusTrafficSegment(
                            seg.id,
                            constructionStage === 'completed'
                              ? 'stage1'
                              : constructionStage === 'bridge_detour' && !isBridgeSeg
                                ? 'stage1'
                                : constructionStage
                          )
                        }
                        className="inline-flex items-center gap-0.5 rounded border border-slate-200 bg-white px-1.5 py-0.5 text-[11px] font-medium text-slate-700 hover:border-blue-600 hover:text-blue-700 transition-colors shrink-0 whitespace-nowrap"
                        title="飛往 3D 對應路段"
                      >
                        <Navigation className="h-2.5 w-2.5" />
                        定位
                      </button>
                    </div>

                    <p className="mt-1.5 text-[11px] leading-snug text-slate-600 line-clamp-2">
                      {stageWorkText}
                    </p>

                    <div className="mt-1.5 flex items-center justify-between gap-2 text-[10px] font-mono-tabular text-slate-500">
                      <span className="truncate">{seg.sheetRefs}</span>
                      <span className="shrink-0">
                        {steelPlateTotal > 0 ? `鋼板 ${steelPlateTotal}m² · ` : ''}
                        {segLengthM}m
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* TAB 3: SYNCHRONIZED 2D ENGINEERING DRAWINGS (橫斷面圖 / 縱斷面圖 / 平面配置圖) */}
        {activeTab === 'section' && (
          <div className="p-3.5 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
                <button
                  type="button"
                  onClick={() => setDrawingSubView('section')}
                  className={`rounded-md px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                    drawingSubView === 'section'
                      ? 'bg-white text-blue-700 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  橫斷面圖 (Cross Section)
                </button>
                <button
                  type="button"
                  onClick={() => setDrawingSubView('profile')}
                  className={`rounded-md px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                    drawingSubView === 'profile'
                      ? 'bg-white text-blue-700 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  縱斷面高程圖 (Profile)
                </button>
                <button
                  type="button"
                  onClick={() => setDrawingSubView('plan')}
                  className={`rounded-md px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                    drawingSubView === 'plan'
                      ? 'bg-white text-blue-700 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  TWD97 道路平面配置圖 (Plan)
                </button>
                <button
                  type="button"
                  onClick={() => setDrawingSubView('google')}
                  className={`inline-flex items-center gap-1 rounded-md px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                    drawingSubView === 'google'
                      ? 'bg-sky-700 text-white shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <MapIcon className="h-3 w-3" />
                  Google 衛星對照
                </button>
              </div>

              {drawingSubView === 'section' ? (
                <div className="flex flex-1 min-w-[200px] items-center justify-end gap-3">
                  <input
                    type="range"
                    min={0}
                    max={stations.length - 1}
                    step={1}
                    value={activeStationIndex}
                    onChange={(e) => onSelectStation(Number(e.target.value), false)}
                    className="cad-slider w-40 sm:w-52"
                  />
                  <span className="hidden md:inline text-xs text-slate-500 font-mono-tabular whitespace-nowrap">
                    超高 {activeStation.leftSlopePct.toFixed(2)}% / {activeStation.rightSlopePct.toFixed(2)}%
                  </span>
                </div>
              ) : (
                <span className="text-xs text-slate-500">
                  點擊圖面或衛星地圖任意處，即可同步移動 3D 道路切面與鏡頭
                </span>
              )}
            </div>

            {drawingSubView === 'section' ? (
              <CrossSectionSvg
                station={activeStation}
                constructionStage={constructionStage}
                enabledTrafficSegments={enabledTrafficSegments}
              />
            ) : drawingSubView === 'profile' ? (
              <LongitudinalProfileSvg
                stations={stations}
                activeStationIndex={activeStationIndex}
                onSelectStation={onSelectStation}
              />
            ) : drawingSubView === 'google' ? (
              <GoogleSatelliteMapView
                stations={stations}
                activeStationIndex={activeStationIndex}
                orthoMode={googleOrthoMode}
                onSelectStation={onSelectStation}
              />
            ) : (
              <AlignmentPlanSvg
                stations={stations}
                activeStationIndex={activeStationIndex}
                buildings={showBuildings ? buildings : []}
                streetLights={showStreetLights ? streetLights : []}
                lightingCabinets={showStreetLights ? lightingCabinets : []}
                trafficSigns={showMarkings ? trafficSigns : []}
                onSelectStation={onSelectStation}
              />
            )}
          </div>
        )}

        {/* TAB 4: EXPORT CENTER (OGC KML 2.2 / MP4 影片錄製 / FBX 3D 模型) */}
        {activeTab === 'kml' && (
          <div className="p-4 space-y-3.5">
            {/* Sub-format Switcher: KML | MP4 | FBX */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
                <button
                  type="button"
                  onClick={() => setExportSubView('kml')}
                  className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                    exportSubView === 'kml'
                      ? 'bg-white text-blue-700 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Globe className="h-3.5 w-3.5" />
                  KML / CSV (Google Earth)
                </button>
                <button
                  type="button"
                  onClick={() => setExportSubView('mp4')}
                  className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                    exportSubView === 'mp4'
                      ? 'bg-indigo-700 text-white shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Film className="h-3.5 w-3.5" />
                  輸出 MP4 飛越影片
                </button>
                <button
                  type="button"
                  onClick={() => setExportSubView('fbx')}
                  className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                    exportSubView === 'fbx'
                      ? 'bg-emerald-700 text-white shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Box className="h-3.5 w-3.5" />
                  轉出 FBX 3D 模型 (.fbx)
                </button>
              </div>

              <span className="text-[11px] text-slate-500">
                {exportSubView === 'kml'
                  ? 'OGC KML 2.2 · TWD97 自動轉換 WGS84'
                  : exportSubView === 'mp4'
                    ? '逐幀 H.264 MP4 編碼 · 穩定 30fps 無掉幀'
                    : 'Autodesk FBX 7.4 (公尺單位) · 適用 Navisworks / InfraWorks / 3ds Max / Blender'}
              </span>
            </div>

            {exportSubView === 'kml' && (
              <>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <label className="block space-y-1 text-xs">
                    <span className="text-slate-600">KML 檔案與圖層名稱</span>
                    <input
                      type="text"
                      value={kmlOptions.documentName}
                      onChange={(e) =>
                        onChangeKmlOptions({ ...kmlOptions, documentName: e.target.value })
                      }
                      className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                    />
                  </label>

                  <label className="block space-y-1 text-xs">
                    <span className="text-slate-600">高程輸出模式 (altitudeMode)</span>
                    <select
                      value={kmlOptions.altitudeMode}
                      onChange={(e) =>
                        onChangeKmlOptions({
                          ...kmlOptions,
                          altitudeMode: e.target.value as 'relativeToGround' | 'absolute',
                        })
                      }
                      className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                    >
                      <option value="relativeToGround">貼地相對高度 (建議於 Google Earth 檢視)</option>
                      <option value="absolute">絕對海拔高程 (95.50m ~ 105.62m TWVD)</option>
                    </select>
                  </label>

                  <div className="space-y-1 text-xs">
                    <span className="text-slate-600">目前 3D 鏡頭 WGS84 LookAt</span>
                    <div className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 font-mono-tabular text-[11px] text-slate-700 truncate">
                      {lookAt.latitude.toFixed(5)}°N, {lookAt.longitude.toFixed(5)}°E · 視距{' '}
                      {lookAt.range.toFixed(0)}m
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-2.5">
                  <div className="flex flex-wrap items-center gap-4 text-xs text-slate-700">
                    <label className="inline-flex cursor-pointer items-center gap-1.5">
                      <input
                        type="checkbox"
                        checked={kmlOptions.includeLookAt}
                        onChange={(e) =>
                          onChangeKmlOptions({ ...kmlOptions, includeLookAt: e.target.checked })
                        }
                        className="h-3.5 w-3.5 accent-blue-700"
                      />
                      寫入目前視角 &lt;LookAt&gt;
                    </label>
                    <label className="inline-flex cursor-pointer items-center gap-1.5">
                      <input
                        type="checkbox"
                        checked={kmlOptions.includeCenterlineAndStations}
                        onChange={(e) =>
                          onChangeKmlOptions({
                            ...kmlOptions,
                            includeCenterlineAndStations: e.target.checked,
                          })
                        }
                        className="h-3.5 w-3.5 accent-blue-700"
                      />
                      中心線 / 路權與樁號點
                    </label>
                    <label className="inline-flex cursor-pointer items-center gap-1.5">
                      <input
                        type="checkbox"
                        checked={kmlOptions.includePavement3D}
                        onChange={(e) =>
                          onChangeKmlOptions({
                            ...kmlOptions,
                            includePavement3D: e.target.checked,
                          })
                        }
                        className="h-3.5 w-3.5 accent-blue-700"
                      />
                      3D 鋪面與人行道
                    </label>
                    <label className="inline-flex cursor-pointer items-center gap-1.5">
                      <input
                        type="checkbox"
                        checked={kmlOptions.includeDitchesAndDuct}
                        onChange={(e) =>
                          onChangeKmlOptions({
                            ...kmlOptions,
                            includeDitchesAndDuct: e.target.checked,
                          })
                        }
                        className="h-3.5 w-3.5 accent-blue-700"
                      />
                      側溝與共同管溝
                    </label>
                    <label className="inline-flex cursor-pointer items-center gap-1.5">
                      <input
                        type="checkbox"
                        checked={kmlOptions.includeBridges}
                        onChange={(e) =>
                          onChangeKmlOptions({
                            ...kmlOptions,
                            includeBridges: e.target.checked,
                          })
                        }
                        className="h-3.5 w-3.5 accent-blue-700"
                      />
                      三號橋與四號橋
                    </label>
                    <label className="inline-flex cursor-pointer items-center gap-1.5">
                      <input
                        type="checkbox"
                        checked={kmlOptions.includeExistingBuildings}
                        onChange={(e) =>
                          onChangeKmlOptions({
                            ...kmlOptions,
                            includeExistingBuildings: e.target.checked,
                          })
                        }
                        className="h-3.5 w-3.5 accent-blue-700"
                      />
                      兩側既有建築 (3D)
                    </label>
                    <label className="inline-flex cursor-pointer items-center gap-1.5">
                      <input
                        type="checkbox"
                        checked={kmlOptions.includeStreetLights}
                        onChange={(e) =>
                          onChangeKmlOptions({
                            ...kmlOptions,
                            includeStreetLights: e.target.checked,
                          })
                        }
                        className="h-3.5 w-3.5 accent-amber-600"
                      />
                      路燈與開關箱 ({streetLights.length}座)
                    </label>
                    <label className="inline-flex cursor-pointer items-center gap-1.5">
                      <input
                        type="checkbox"
                        checked={kmlOptions.includeMarkings}
                        onChange={(e) =>
                          onChangeKmlOptions({
                            ...kmlOptions,
                            includeMarkings: e.target.checked,
                          })
                        }
                        className="h-3.5 w-3.5 accent-emerald-600"
                      />
                      設計標線與標誌
                    </label>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs text-slate-500 font-mono-tabular mr-1">
                      {kmlStats.placemarkCount} Placemarks · {(kmlStats.byteSize / 1024).toFixed(1)} KB
                    </span>

                    <button
                      type="button"
                      onClick={onDownloadCsv}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap"
                    >
                      <FileSpreadsheet className="h-3.5 w-3.5" />
                      座標 CSV
                    </button>

                    <button
                      type="button"
                      onClick={onOpenKmlPreview}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap"
                    >
                      <Code2 className="h-3.5 w-3.5" />
                      預覽 XML
                    </button>

                    <button
                      type="button"
                      onClick={handleCopy}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap"
                    >
                      {copied ? (
                        <Check className="h-3.5 w-3.5 text-emerald-600" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                      {copied ? '已複製' : '複製'}
                    </button>

                    <button
                      type="button"
                      onClick={onDownloadKml}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-blue-800 transition-colors whitespace-nowrap"
                    >
                      <Download className="h-3.5 w-3.5" />
                      下載 .kml
                    </button>
                  </div>
                </div>
              </>
            )}

            {exportSubView === 'mp4' && (
              <>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
                  <label className="block space-y-1 text-xs">
                    <span className="text-slate-600">運鏡路線模式</span>
                    <select
                      disabled={videoProgress.active}
                      value={videoOptions.preset}
                      onChange={(e) =>
                        onChangeVideoOptions({
                          ...videoOptions,
                          preset: e.target.value as VideoExportOptions['preset'],
                        })
                      }
                      className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-indigo-600 focus:outline-none disabled:opacity-60"
                    >
                      <option value="corridor_flythrough">全線空拍飛越 (1k+625 → 2k+925)</option>
                      <option value="driver_pov">道路駕駛第一視角漫遊</option>
                      <option value="bridge3_orbit">三號橋 (2k+240) 360° 環繞</option>
                      <option value="station_orbit">目前樁號 ({activeStation.label}) 環繞</option>
                    </select>
                  </label>

                  <label className="block space-y-1 text-xs">
                    <span className="text-slate-600">影片解析度</span>
                    <select
                      disabled={videoProgress.active}
                      value={videoOptions.resolution}
                      onChange={(e) =>
                        onChangeVideoOptions({
                          ...videoOptions,
                          resolution: e.target.value as VideoExportOptions['resolution'],
                        })
                      }
                      className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-indigo-600 focus:outline-none disabled:opacity-60"
                    >
                      <option value="720p">1280 × 720 (HD 720p · 較快)</option>
                      <option value="1080p">1920 × 1080 (Full HD 1080p)</option>
                    </select>
                  </label>

                  <label className="block space-y-1 text-xs">
                    <span className="text-slate-600">影片長度 (30 fps)</span>
                    <select
                      disabled={videoProgress.active}
                      value={videoOptions.durationSec}
                      onChange={(e) =>
                        onChangeVideoOptions({
                          ...videoOptions,
                          durationSec: Number(e.target.value),
                        })
                      }
                      className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-indigo-600 focus:outline-none disabled:opacity-60"
                    >
                      <option value={10}>10 秒 (300 幀 · 快速簡報)</option>
                      <option value={15}>15 秒 (450 幀 · 標準巡航)</option>
                      <option value={25}>25 秒 (750 幀 · 細部審查)</option>
                    </select>
                  </label>

                  <label className="block space-y-1 text-xs">
                    <span className="text-slate-600">輸出檔案名稱</span>
                    <input
                      type="text"
                      disabled={videoProgress.active}
                      value={videoOptions.fileName}
                      onChange={(e) =>
                        onChangeVideoOptions({ ...videoOptions, fileName: e.target.value })
                      }
                      className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-indigo-600 focus:outline-none disabled:opacity-60"
                    />
                  </label>
                </div>

                {videoProgress.active && (
                  <div className="space-y-1.5 rounded-lg border border-indigo-200 bg-indigo-50/70 px-3 py-2 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium text-indigo-900">
                        {videoProgress.statusText}
                      </span>
                      <span className="font-mono-tabular font-semibold text-indigo-700">
                        {videoProgress.percent}%
                      </span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-indigo-200">
                      <div
                        className="h-full bg-indigo-600 transition-all duration-150"
                        style={{ width: `${videoProgress.percent}%` }}
                      />
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-2.5">
                  <div className="flex flex-wrap items-center gap-4 text-xs text-slate-700">
                    <label className="inline-flex cursor-pointer items-center gap-1.5">
                      <input
                        type="checkbox"
                        disabled={videoProgress.active}
                        checked={videoOptions.includeHudOverlay}
                        onChange={(e) =>
                          onChangeVideoOptions({
                            ...videoOptions,
                            includeHudOverlay: e.target.checked,
                          })
                        }
                        className="h-3.5 w-3.5 accent-indigo-700"
                      />
                      疊加工程名稱、即時里程樁號與高程字幕
                    </label>
                    {videoError && (
                      <span className="text-[11px] font-medium text-amber-700">{videoError}</span>
                    )}
                    {!videoProgress.active && lastVideoResult && !videoError && (
                      <span className="font-mono-tabular text-[11px] text-emerald-700">
                        已輸出 {lastVideoResult.filename} ({(lastVideoResult.byteSize / 1024 / 1024).toFixed(2)} MB)
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    {videoProgress.active ? (
                      <button
                        type="button"
                        onClick={onCancelVideoExport}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-rose-300 bg-rose-50 px-3.5 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-100 transition-colors whitespace-nowrap"
                      >
                        <Square className="h-3 w-3 fill-current" />
                        取消錄製
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={onStartVideoExport}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-700 px-4 py-1.5 text-xs font-semibold text-white hover:bg-indigo-800 transition-colors whitespace-nowrap"
                      >
                        <Film className="h-3.5 w-3.5" />
                        開始錄製並下載 .mp4
                      </button>
                    )}
                  </div>
                </div>
              </>
            )}

            {exportSubView === 'fbx' && (
              <>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <label className="block space-y-1 text-xs">
                    <span className="text-slate-600">FBX 模型檔案名稱</span>
                    <input
                      type="text"
                      value={fbxOptions.fileName}
                      onChange={(e) =>
                        onChangeFbxOptions({ ...fbxOptions, fileName: e.target.value })
                      }
                      className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-emerald-600 focus:outline-none"
                    />
                  </label>

                  <label className="block space-y-1 text-xs">
                    <span className="text-slate-600">目標軟體座標軸向 (Up-Axis)</span>
                    <select
                      value={fbxOptions.upAxis}
                      onChange={(e) =>
                        onChangeFbxOptions({
                          ...fbxOptions,
                          upAxis: e.target.value as 'Y' | 'Z',
                        })
                      }
                      className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-emerald-600 focus:outline-none"
                    >
                      <option value="Z">Z-Up (Civil 3D / InfraWorks / Navisworks / 3ds Max)</option>
                      <option value="Y">Y-Up (Blender / Maya / Unity / Twinmotion)</option>
                    </select>
                  </label>

                  <div className="space-y-1 text-xs">
                    <span className="text-slate-600">模型原點與單位基準</span>
                    <div className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 font-mono-tabular text-[11px] text-slate-700 truncate">
                      1 單位 = 1.0 公尺 · 原點 2k+240 (TWD97 寫入標頭)
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-2.5">
                  <div className="flex flex-wrap items-center gap-3.5 text-xs text-slate-700">
                    <label className="inline-flex cursor-pointer items-center gap-1.5">
                      <input
                        type="checkbox"
                        checked={fbxOptions.includeCorridor}
                        onChange={(e) =>
                          onChangeFbxOptions({
                            ...fbxOptions,
                            includeCorridor: e.target.checked,
                          })
                        }
                        className="h-3.5 w-3.5 accent-emerald-700"
                      />
                      道路廊帶・橋梁・管溝
                    </label>
                    <label className="inline-flex cursor-pointer items-center gap-1.5">
                      <input
                        type="checkbox"
                        checked={fbxOptions.includeBuildings}
                        onChange={(e) =>
                          onChangeFbxOptions({
                            ...fbxOptions,
                            includeBuildings: e.target.checked,
                          })
                        }
                        className="h-3.5 w-3.5 accent-emerald-700"
                      />
                      既有建築與埤塘
                    </label>
                    <label className="inline-flex cursor-pointer items-center gap-1.5">
                      <input
                        type="checkbox"
                        checked={fbxOptions.includeStreetLights}
                        onChange={(e) =>
                          onChangeFbxOptions({
                            ...fbxOptions,
                            includeStreetLights: e.target.checked,
                          })
                        }
                        className="h-3.5 w-3.5 accent-emerald-700"
                      />
                      單臂路燈與開關箱
                    </label>
                    <label className="inline-flex cursor-pointer items-center gap-1.5">
                      <input
                        type="checkbox"
                        checked={fbxOptions.includeMarkings}
                        onChange={(e) =>
                          onChangeFbxOptions({
                            ...fbxOptions,
                            includeMarkings: e.target.checked,
                          })
                        }
                        className="h-3.5 w-3.5 accent-emerald-700"
                      />
                      標線與交通標誌
                    </label>
                    <label className="inline-flex cursor-pointer items-center gap-1.5">
                      <input
                        type="checkbox"
                        checked={fbxOptions.includePhasing}
                        onChange={(e) =>
                          onChangeFbxOptions({
                            ...fbxOptions,
                            includePhasing: e.target.checked,
                          })
                        }
                        className="h-3.5 w-3.5 accent-orange-600"
                      />
                      目前施工階段交維/便橋
                    </label>
                    <label className="inline-flex cursor-pointer items-center gap-1.5 font-medium text-slate-900">
                      <input
                        type="checkbox"
                        checked={fbxOptions.undoVerticalExaggeration}
                        onChange={(e) =>
                          onChangeFbxOptions({
                            ...fbxOptions,
                            undoVerticalExaggeration: e.target.checked,
                          })
                        }
                        className="h-3.5 w-3.5 accent-emerald-700"
                      />
                      還原真實 1:1 高程
                    </label>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {fbxError && (
                      <span className="text-[11px] font-medium text-amber-700">{fbxError}</span>
                    )}
                    {lastFbxResult && !fbxError && (
                      <span className="font-mono-tabular text-[11px] text-emerald-700">
                        {lastFbxResult.modelCount} 圖層 · {lastFbxResult.triangleCount.toLocaleString()} 三角面 ·{' '}
                        {(lastFbxResult.byteSize / 1024 / 1024).toFixed(2)} MB
                      </span>
                    )}
                    <button
                      type="button"
                      disabled={fbxExporting}
                      onClick={onExportFbx}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-4 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-60 transition-colors whitespace-nowrap"
                    >
                      {fbxExporting ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Box className="h-3.5 w-3.5" />
                      )}
                      {fbxExporting ? '正在轉出 FBX...' : '轉出並下載 .fbx'}
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>
        )}
        </div>
      </div>
    </div>
  );
}
