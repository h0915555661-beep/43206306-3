import { useEffect, useImperativeHandle, useRef, useState, type Ref } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  BASE_ELEV_REF,
  ROAD_ORIGIN_TWD97,
  type RoadStation,
} from '../data/roadProjectData';
import { twd97ToWgs84 } from '../utils/twd97';
import type { RoadCameraLookAt } from '../utils/roadKmlExporter';
import {
  buildRoadCorridorScene,
  type RoadCorridorAssets,
  type RoadDisplayMode,
  type RoadLayerVisibility,
} from '../three/roadCorridorBuilder';
import type { ExistingBuilding } from '../data/existingBuildingsData';
import {
  buildExistingBuildingsScene,
  type BuildingVisualStyle,
  type ExistingBuildingsAssets,
} from '../three/existingBuildingsBuilder';

import type { LightingCabinetItem, StreetLightItem } from '../data/streetLightsData';
import {
  buildStreetLightsScene,
  type LightingSceneMode,
  type StreetLightsAssets,
} from '../three/streetLightsBuilder';
import type { TrafficSignItem } from '../data/roadMarkingsData';
import {
  buildRoadMarkingsScene,
  type RoadMarkingsAssets,
} from '../three/roadMarkingsBuilder';
import type {
  ConstructionStageId,
  TrafficSegmentId,
} from '../data/constructionPhasingData';
import {
  buildConstructionPhasingScene,
  type ConstructionPhasingAssets,
} from '../three/constructionPhasingBuilder';
import type { DemolitionItem } from '../data/demolitionData';
import {
  buildDemolitionScene,
  type DemolitionSceneAssets,
} from '../three/demolitionBuilder';
import {
  buildDrainageScene,
  type DrainageSceneAssets,
} from '../three/drainageBuilder';
import {
  buildGoogleOrthoTerrainScene,
  type GoogleOrthoAssets,
  type GoogleOrthoMode,
  type GoogleOrthoStatus,
} from '../three/googleOrthoTerrainBuilder';
import {
  exportThreeSceneToFbx,
  type FbxExportOptions,
  type FbxExportResult,
} from '../utils/roadFbxExporter';
import {
  exportRoadwayVideoMp4,
  type VideoExportOptions,
  type VideoExportProgress,
  type VideoExportResult,
  type VideoHudContext,
} from '../utils/roadVideoExporter';

export type RoadCameraPreset = 'overview' | 'station' | 'bridge3' | 'bridge4' | 'top';

export interface RoadViewportHandle {
  exportFbx: (options: FbxExportOptions) => FbxExportResult;
  exportVideoMp4: (
    options: VideoExportOptions,
    hudContext: VideoHudContext,
    onProgress: (p: VideoExportProgress) => void,
    signal: AbortSignal
  ) => Promise<VideoExportResult>;
}

interface RoadViewportProps {
  stations: RoadStation[];
  activeStationIndex: number;
  layerVisibility: RoadLayerVisibility;
  showBuildings: boolean;
  buildings: ExistingBuilding[];
  buildingStyle: BuildingVisualStyle;
  selectedBuildingId: string | null;
  showStreetLights: boolean;
  streetLights: StreetLightItem[];
  lightingCabinets: LightingCabinetItem[];
  lightingMode: LightingSceneMode;
  selectedLightId: string | null;
  showMarkings: boolean;
  trafficSigns: TrafficSignItem[];
  selectedSignId: string | null;
  showDemolition: boolean;
  demolitionItems: DemolitionItem[];
  selectedDemolitionId: string | null;
  selectedDrainageId: string | null;
  constructionStage: ConstructionStageId;
  enabledTrafficSegments: Record<TrafficSegmentId, boolean>;
  showGoogleOrtho: boolean;
  googleOrthoMode: GoogleOrthoMode;
  googleOrthoOpacity: number;
  googleOrthoStatus: GoogleOrthoStatus;
  onGoogleOrthoStatusChange: (status: GoogleOrthoStatus) => void;
  displayMode: RoadDisplayMode;
  verticalExaggeration: number;
  cameraSignal: {
    preset: RoadCameraPreset;
    stationIndex?: number;
    focusPoint?: { x: number; z: number; elev: number };
    seq: number;
  } | null;
  onSelectStationIndex: (idx: number) => void;
  onSelectBuilding: (id: string | null) => void;
  onSelectLight: (id: string | null) => void;
  onSelectSign: (id: string | null) => void;
  onSelectDemolition: (id: string | null) => void;
  onSelectDrainage: (id: string | null) => void;
  onCameraLookAtChange: (lookAt: RoadCameraLookAt) => void;
  viewportHandleRef?: Ref<RoadViewportHandle>;
}

const _offset = new THREE.Vector3();

function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export function RoadViewport({
  stations,
  activeStationIndex,
  layerVisibility,
  showBuildings,
  buildings,
  buildingStyle,
  selectedBuildingId,
  showStreetLights,
  streetLights,
  lightingCabinets,
  lightingMode,
  selectedLightId,
  showMarkings,
  trafficSigns,
  selectedSignId,
  showDemolition,
  demolitionItems,
  selectedDemolitionId,
  selectedDrainageId,
  constructionStage,
  enabledTrafficSegments,
  showGoogleOrtho,
  googleOrthoMode,
  googleOrthoOpacity,
  googleOrthoStatus,
  onGoogleOrthoStatusChange,
  displayMode,
  verticalExaggeration,
  cameraSignal,
  onSelectStationIndex,
  onSelectBuilding,
  onSelectLight,
  onSelectSign,
  onSelectDemolition,
  onSelectDrainage,
  onCameraLookAtChange,
  viewportHandleRef,
}: RoadViewportProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [contextLost, setContextLost] = useState(false);

  const callbacksRef = useRef({
    onSelectStationIndex,
    onSelectBuilding,
    onSelectLight,
    onSelectSign,
    onSelectDemolition,
    onSelectDrainage,
    onCameraLookAtChange,
    onGoogleOrthoStatusChange,
  });
  callbacksRef.current = {
    onSelectStationIndex,
    onSelectBuilding,
    onSelectLight,
    onSelectSign,
    onSelectDemolition,
    onSelectDrainage,
    onCameraLookAtChange,
    onGoogleOrthoStatusChange,
  };

  const stationsRef = useRef(stations);
  stationsRef.current = stations;

  const activeStationIndexRef = useRef(activeStationIndex);
  activeStationIndexRef.current = activeStationIndex;

  const vExagRef = useRef(verticalExaggeration);
  vExagRef.current = verticalExaggeration;

  const layerVisibilityRef = useRef(layerVisibility);
  layerVisibilityRef.current = layerVisibility;

  const showGoogleOrthoRef = useRef(showGoogleOrtho);
  showGoogleOrthoRef.current = showGoogleOrtho;

  const googleOrthoOpacityRef = useRef(googleOrthoOpacity);
  googleOrthoOpacityRef.current = googleOrthoOpacity;

  const showBuildingsRef = useRef(showBuildings);
  showBuildingsRef.current = showBuildings;

  const showStreetLightsRef = useRef(showStreetLights);
  showStreetLightsRef.current = showStreetLights;

  const showMarkingsRef = useRef(showMarkings);
  showMarkingsRef.current = showMarkings;

  const showDemolitionRef = useRef(showDemolition);
  showDemolitionRef.current = showDemolition;

  const refs = useRef<{
    scene: THREE.Scene;
    renderer: THREE.WebGLRenderer;
    camera: THREE.PerspectiveCamera;
    controls: OrbitControls;
    hemi: THREE.HemisphereLight;
    sun: THREE.DirectionalLight;
    rim: THREE.DirectionalLight;
    gridHelper: THREE.GridHelper;
    corridor: RoadCorridorAssets | null;
    drainageAssets: DrainageSceneAssets | null;
    buildingsAssets: ExistingBuildingsAssets | null;
    streetLightsAssets: StreetLightsAssets | null;
    markingsAssets: RoadMarkingsAssets | null;
    demolitionAssets: DemolitionSceneAssets | null;
    phasingAssets: ConstructionPhasingAssets | null;
    googleOrthoAssets: GoogleOrthoAssets | null;
    stationMarker: THREE.Group;
    requestRender: () => void;
    cameraAnim: { active: boolean; pos: THREE.Vector3; target: THREE.Vector3 };
  } | null>(null);

  // Initialize Three.js scene once
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareWebGL();
    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xeef2f6);
    scene.fog = new THREE.FogExp2(0xeef2f6, 0.00085);

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.8, 3200);
    // Start focused near Bridge #3 / curve section for dramatic immediate civil BIM readability
    camera.position.set(110, 88, 120);
    camera.layers.enable(0);
    camera.layers.enable(1);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.setSize(width, height);
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    // Studio RoomEnvironment for crisp aluminum & canal water reflections
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envRT.texture;
    pmrem.dispose();

    // Balanced warm daylight sun + cool sky hemisphere fill
    const hemi = new THREE.HemisphereLight(0xf0f7ff, 0xc8d2dc, 1.0);
    hemi.position.set(0, 200, 0);
    scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xfff7ea, 1.75);
    sun.position.set(220, 320, 140);
    sun.castShadow = !isSoftwareGl;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.near = 20;
    sun.shadow.camera.far = 1400;
    const d = 480;
    sun.shadow.camera.left = -d;
    sun.shadow.camera.right = d;
    sun.shadow.camera.top = d;
    sun.shadow.camera.bottom = -d;
    sun.shadow.bias = -0.0005;
    sun.shadow.normalBias = 0.04;
    scene.add(sun);

    const rim = new THREE.DirectionalLight(0xdbeafe, 0.55);
    rim.position.set(-200, 140, -240);
    scene.add(rim);

    // Subtle metric base grid far below corridor
    const gridHelper = new THREE.GridHelper(1600, 32, 0x94a3b8, 0xcbd5e1);
    gridHelper.position.set(0, -14, 0);
    (gridHelper.material as THREE.Material).transparent = true;
    (gridHelper.material as THREE.Material).opacity = 0.25;
    scene.add(gridHelper);

    // Dynamic 3D Active Station Cross-Section Slice Marker
    const stationMarker = new THREE.Group();
    const frameGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(16.2, 4.4, 0.5));
    const frameMat = new THREE.LineBasicMaterial({ color: 0x1d4ed8 });
    const frameWire = new THREE.LineSegments(frameGeo, frameMat);
    frameWire.position.y = 0.4;
    stationMarker.add(frameWire);

    const slicePlaneGeo = new THREE.PlaneGeometry(16.2, 4.4);
    const slicePlaneMat = new THREE.MeshBasicMaterial({
      color: 0x2563eb,
      transparent: true,
      opacity: 0.14,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const slicePlane = new THREE.Mesh(slicePlaneGeo, slicePlaneMat);
    slicePlane.position.y = 0.4;
    stationMarker.add(slicePlane);

    const pinGeo = new THREE.ConeGeometry(0.95, 2.6, 4);
    pinGeo.rotateX(Math.PI);
    const pinMat = new THREE.MeshStandardMaterial({
      color: 0x1d4ed8,
      roughness: 0.3,
      metalness: 0.2,
    });
    const pinMesh = new THREE.Mesh(pinGeo, pinMat);
    pinMesh.position.y = 4.2;
    stationMarker.add(pinMesh);
    scene.add(stationMarker);

    // OrbitControls
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.maxPolarAngle = Math.PI / 2 - 0.02;
    controls.minDistance = 10;
    controls.maxDistance = 1600;
    controls.target.set(-35, 10, 20);
    controls.update();

    const cameraAnim = {
      active: false,
      pos: new THREE.Vector3(),
      target: new THREE.Vector3(),
    };

    let frameId = 0;
    let renderBusy = false;
    let renderDirty = false;
    let lastTime = performance.now();
    let lastEmit = 0;

    function emitLookAt(force = false) {
      const now = performance.now();
      if (!force && now - lastEmit < 140) return;
      lastEmit = now;

      _offset.subVectors(camera.position, controls.target);
      const range = _offset.length();
      const horiz = Math.hypot(_offset.x, _offset.z);
      const tilt = THREE.MathUtils.radToDeg(Math.atan2(horiz, Math.max(0.01, _offset.y)));
      const heading =
        ((THREE.MathUtils.radToDeg(Math.atan2(-_offset.x, _offset.z)) % 360) + 360) % 360;

      // Convert OrbitControls.target back to TWD97 -> WGS84
      const targetE = ROAD_ORIGIN_TWD97.e + controls.target.x;
      const targetN = ROAD_ORIGIN_TWD97.n - controls.target.z;
      const wgs = twd97ToWgs84(targetE, targetN);
      const targetAlt = BASE_ELEV_REF + controls.target.y / Math.max(0.5, vExagRef.current);

      callbacksRef.current.onCameraLookAtChange({
        latitude: wgs.lat,
        longitude: wgs.lon,
        altitude: targetAlt,
        heading,
        tilt,
        range,
      });
    }

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      if (!sync) {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      const poll = () => {
        const state = gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function requestRender() {
      if (renderBusy) {
        renderDirty = true;
        return;
      }
      renderBusy = true;
      frameId = requestAnimationFrame(() => {
        renderDirty = false;
        const now = performance.now();
        const dt = Math.min(0.05, (now - lastTime) / 1000);
        lastTime = now;

        let keepGoing = false;

        if (cameraAnim.active) {
          camera.position.x = THREE.MathUtils.damp(camera.position.x, cameraAnim.pos.x, 6.5, dt);
          camera.position.y = THREE.MathUtils.damp(camera.position.y, cameraAnim.pos.y, 6.5, dt);
          camera.position.z = THREE.MathUtils.damp(camera.position.z, cameraAnim.pos.z, 6.5, dt);
          controls.target.x = THREE.MathUtils.damp(controls.target.x, cameraAnim.target.x, 6.5, dt);
          controls.target.y = THREE.MathUtils.damp(controls.target.y, cameraAnim.target.y, 6.5, dt);
          controls.target.z = THREE.MathUtils.damp(controls.target.z, cameraAnim.target.z, 6.5, dt);

          if (
            camera.position.distanceTo(cameraAnim.pos) < 0.2 &&
            controls.target.distanceTo(cameraAnim.target) < 0.2
          ) {
            camera.position.copy(cameraAnim.pos);
            controls.target.copy(cameraAnim.target);
            cameraAnim.active = false;
          } else {
            keepGoing = true;
          }
        }

        const moved = controls.update();
        if (moved && !isSoftwareGl) keepGoing = true;

        renderer.render(scene, camera);
        emitLookAt();

        const done = () => {
          renderBusy = false;
          if (renderDirty || keepGoing) requestRender();
        };
        if (isSoftwareGl) afterDraw(done);
        else done();
      });
    }

    controls.addEventListener('start', () => {
      cameraAnim.active = false;
    });
    controls.addEventListener('change', () => {
      requestRender();
    });

    // Click on 3D roadway to snap active cross-section station!
    const raycaster = new THREE.Raycaster();
    raycaster.layers.set(1);
    const pointer = new THREE.Vector2();
    let downX = 0;
    let downY = 0;

    const onPointerDown = (e: PointerEvent) => {
      downX = e.clientX;
      downY = e.clientY;
    };
    const onPointerUp = (e: PointerEvent) => {
      if (Math.hypot(e.clientX - downX, e.clientY - downY) > 5) return;
      const corridor = refs.current?.corridor;
      if (!corridor) return;

      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);

      // 0. Check 3D demolition volumes & markers when visible
      const demolitionAssets = refs.current?.demolitionAssets;
      if (
        showDemolitionRef.current &&
        demolitionAssets &&
        demolitionAssets.clickables.length > 0
      ) {
        const dHits = raycaster.intersectObjects(demolitionAssets.clickables, false);
        if (dHits.length > 0) {
          const demolitionId = (dHits[0].object.userData.demolitionId as string | undefined) ?? null;
          callbacksRef.current.onSelectBuilding(null);
          callbacksRef.current.onSelectLight(null);
          callbacksRef.current.onSelectSign(null);
          callbacksRef.current.onSelectDrainage(null);
          callbacksRef.current.onSelectDemolition(demolitionId);
          return;
        }
      }

      // 1. Check 3D traffic signs & D80 convex mirrors when visible
      const markingsAssets = refs.current?.markingsAssets;
      if (showMarkingsRef.current && markingsAssets && markingsAssets.clickables.length > 0) {
        const sHits = raycaster.intersectObjects(markingsAssets.clickables, false);
        if (sHits.length > 0) {
          const signId = (sHits[0].object.userData.signId as string | undefined) ?? null;
          callbacksRef.current.onSelectBuilding(null);
          callbacksRef.current.onSelectLight(null);
          callbacksRef.current.onSelectDemolition(null);
          callbacksRef.current.onSelectDrainage(null);
          callbacksRef.current.onSelectSign(signId);
          return;
        }
      }

      // 2. Check 3D streetlights & switchboard cabinets when visible
      const streetLightsAssets = refs.current?.streetLightsAssets;
      if (
        showStreetLightsRef.current &&
        streetLightsAssets &&
        streetLightsAssets.clickables.length > 0
      ) {
        const lHits = raycaster.intersectObjects(streetLightsAssets.clickables, false);
        if (lHits.length > 0) {
          const lightId = (lHits[0].object.userData.lightId as string | undefined) ?? null;
          callbacksRef.current.onSelectBuilding(null);
          callbacksRef.current.onSelectSign(null);
          callbacksRef.current.onSelectDemolition(null);
          callbacksRef.current.onSelectDrainage(null);
          callbacksRef.current.onSelectLight(lightId);
          return;
        }
      }

      // 3. Check upgraded 3D drainage structures (catch basins, cross RCP pipes, bridge pipes/flume, ditches)
      const drainageAssets = refs.current?.drainageAssets;
      if (
        layerVisibilityRef.current.drainage &&
        drainageAssets &&
        drainageAssets.clickables.length > 0
      ) {
        const drHits = raycaster.intersectObjects(drainageAssets.clickables, false);
        if (drHits.length > 0) {
          const drainageId = (drHits[0].object.userData.drainageId as string | undefined) ?? null;
          callbacksRef.current.onSelectBuilding(null);
          callbacksRef.current.onSelectLight(null);
          callbacksRef.current.onSelectSign(null);
          callbacksRef.current.onSelectDemolition(null);
          callbacksRef.current.onSelectDrainage(drainageId);
          return;
        }
      }

      // 4. Check roadside existing buildings when visible
      const buildingsAssets = refs.current?.buildingsAssets;
      if (showBuildingsRef.current && buildingsAssets && buildingsAssets.clickables.length > 0) {
        const bHits = raycaster.intersectObjects(buildingsAssets.clickables, false);
        if (bHits.length > 0) {
          const buildingId = (bHits[0].object.userData.buildingId as string | undefined) ?? null;
          callbacksRef.current.onSelectLight(null);
          callbacksRef.current.onSelectSign(null);
          callbacksRef.current.onSelectDemolition(null);
          callbacksRef.current.onSelectDrainage(null);
          callbacksRef.current.onSelectBuilding(buildingId);
          return;
        }
      }

      // 5. Otherwise check roadway pavement to snap active cross-section station
      const hits = raycaster.intersectObject(corridor.pavementMesh, false);
      if (hits.length > 0) {
        const pt = hits[0].point;
        let bestIdx = 0;
        let bestD2 = Infinity;
        const list = stationsRef.current;
        for (let i = 0; i < list.length; i++) {
          const dx = list[i].localX - pt.x;
          const dz = list[i].localZ - pt.z;
          const d2 = dx * dx + dz * dz;
          if (d2 < bestD2) {
            bestD2 = d2;
            bestIdx = i;
          }
        }
        callbacksRef.current.onSelectBuilding(null);
        callbacksRef.current.onSelectLight(null);
        callbacksRef.current.onSelectSign(null);
        callbacksRef.current.onSelectDemolition(null);
        callbacksRef.current.onSelectDrainage(null);
        callbacksRef.current.onSelectStationIndex(bestIdx);
      }
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    const onLost = (e: Event) => {
      e.preventDefault();
      setContextLost(true);
    };
    const onRestored = () => {
      setContextLost(false);
      requestRender();
    };
    renderer.domElement.addEventListener('webglcontextlost', onLost);
    renderer.domElement.addEventListener('webglcontextrestored', onRestored);

    const ro = new ResizeObserver(() => {
      const w = container.clientWidth;
      const h = container.clientHeight;
      if (w <= 0 || h <= 0) return;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      requestRender();
    });
    ro.observe(container);

    refs.current = {
      scene,
      renderer,
      camera,
      controls,
      hemi,
      sun,
      rim,
      gridHelper,
      corridor: null,
      drainageAssets: null,
      buildingsAssets: null,
      streetLightsAssets: null,
      markingsAssets: null,
      demolitionAssets: null,
      phasingAssets: null,
      googleOrthoAssets: null,
      stationMarker,
      requestRender,
      cameraAnim,
    };

    emitLookAt(true);
    requestRender();

    return () => {
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      ro.disconnect();
      controls.dispose();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('webglcontextlost', onLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onRestored);
      refs.current?.corridor?.dispose();
      refs.current?.drainageAssets?.dispose();
      refs.current?.buildingsAssets?.dispose();
      refs.current?.streetLightsAssets?.dispose();
      refs.current?.markingsAssets?.dispose();
      refs.current?.demolitionAssets?.dispose();
      refs.current?.phasingAssets?.dispose();
      refs.current?.googleOrthoAssets?.dispose();
      frameGeo.dispose();
      frameMat.dispose();
      slicePlaneGeo.dispose();
      slicePlaneMat.dispose();
      pinGeo.dispose();
      pinMat.dispose();
      gridHelper.geometry.dispose();
      (gridHelper.material as THREE.Material).dispose();
      envRT.dispose();
      renderer.dispose();
      refs.current = null;
    };
  }, []);

  // Build / Rebuild corridor meshes when vertical exaggeration changes
  useEffect(() => {
    const r = refs.current;
    if (!r) return;

    if (r.corridor) {
      r.scene.remove(r.corridor.root);
      r.corridor.dispose();
    }

    const corridor = buildRoadCorridorScene(stations, r.renderer, verticalExaggeration);
    r.scene.add(corridor.root);
    r.corridor = corridor;

    // Apply visibility & display mode immediately
    const orthoActive = Boolean(showGoogleOrthoRef.current && r.googleOrthoAssets);
    (Object.keys(layerVisibility) as Array<keyof RoadLayerVisibility>).forEach((k) => {
      corridor.layers[k].visible = k === 'terrain' ? layerVisibility[k] && !orthoActive : layerVisibility[k];
    });
    if (displayMode === 'subsurface') {
      corridor.pavementMesh.material = corridor.materials.asphaltXray;
      corridor.crossRoadPavementMesh.material = corridor.materials.asphaltXray;
      corridor.sidewalkMeshes.forEach((m) => {
        m.material = corridor.materials.concreteXray;
      });
    } else if (displayMode === 'wireframe') {
      corridor.pavementMesh.material = corridor.materials.asphaltWire;
      corridor.crossRoadPavementMesh.material = corridor.materials.asphaltWire;
    }

    r.requestRender();
  }, [stations, verticalExaggeration]);

  // Toggle BIM layer visibility & subsurface X-ray display mode without rebuilding geometry
  useEffect(() => {
    const r = refs.current;
    if (!r || !r.corridor) return;
    const { corridor } = r;

    const orthoActive = Boolean(showGoogleOrthoRef.current && r.googleOrthoAssets);
    (Object.keys(layerVisibility) as Array<keyof RoadLayerVisibility>).forEach((k) => {
      corridor.layers[k].visible = k === 'terrain' ? layerVisibility[k] && !orthoActive : layerVisibility[k];
    });
    if (r.drainageAssets) {
      r.drainageAssets.root.visible = layerVisibility.drainage;
    }

    if (displayMode === 'subsurface') {
      corridor.pavementMesh.material = corridor.materials.asphaltXray;
      corridor.crossRoadPavementMesh.material = corridor.materials.asphaltXray;
      corridor.sidewalkMeshes.forEach((m) => {
        m.material = corridor.materials.concreteXray;
      });
    } else if (displayMode === 'wireframe') {
      corridor.pavementMesh.material = corridor.materials.asphaltWire;
      corridor.crossRoadPavementMesh.material = corridor.materials.asphaltWire;
      corridor.sidewalkMeshes.forEach((m) => {
        m.material = corridor.materials.asphaltWire;
      });
    } else {
      corridor.pavementMesh.material = corridor.materials.asphaltSolid;
      corridor.crossRoadPavementMesh.material = corridor.materials.asphaltSolid;
      corridor.sidewalkMeshes.forEach((m) => {
        m.material = corridor.materials.sidewalk;
      });
    }

    r.requestRender();
  }, [layerVisibility, displayMode]);

  // Build / Rebuild CAD-Faithful 3D Drainage BIM System (Sheets D-1-01 ~ D-3-14)
  useEffect(() => {
    const r = refs.current;
    if (!r) return;

    if (r.drainageAssets) {
      r.scene.remove(r.drainageAssets.root);
      r.drainageAssets.dispose();
      r.drainageAssets = null;
    }

    const assets = buildDrainageScene(r.renderer, verticalExaggeration);
    assets.root.visible = layerVisibilityRef.current.drainage;
    assets.setSelectedId(selectedDrainageId);
    r.scene.add(assets.root);
    r.drainageAssets = assets;
    r.requestRender();
  }, [verticalExaggeration]);

  // Instant 0ms highlight update for selected 3D drainage structure
  useEffect(() => {
    const r = refs.current;
    if (!r || !r.drainageAssets) return;
    r.drainageAssets.setSelectedId(selectedDrainageId);
    r.requestRender();
  }, [selectedDrainageId]);

  // Build / Rebuild existing roadside buildings when dataset, exaggeration, style, or selection changes
  useEffect(() => {
    const r = refs.current;
    if (!r) return;

    if (r.buildingsAssets) {
      r.scene.remove(r.buildingsAssets.root);
      r.buildingsAssets.dispose();
      r.buildingsAssets = null;
    }

    const assets = buildExistingBuildingsScene(
      buildings,
      r.renderer,
      verticalExaggeration,
      buildingStyle,
      selectedBuildingId
    );
    assets.root.visible = showBuildingsRef.current;
    r.scene.add(assets.root);
    r.buildingsAssets = assets;
    r.requestRender();
  }, [buildings, verticalExaggeration, buildingStyle, selectedBuildingId]);

  // Toggle existing buildings visibility without rebuilding meshes
  useEffect(() => {
    const r = refs.current;
    if (!r || !r.buildingsAssets) return;
    r.buildingsAssets.root.visible = showBuildings;
    r.requestRender();
  }, [showBuildings]);

  // Build / Rebuild 3D street lighting system (62 SF8.0M poles + 5 cabinets + night LED pools)
  useEffect(() => {
    const r = refs.current;
    if (!r) return;

    if (r.streetLightsAssets) {
      r.scene.remove(r.streetLightsAssets.root);
      r.streetLightsAssets.dispose();
      r.streetLightsAssets = null;
    }

    const assets = buildStreetLightsScene(
      streetLights,
      lightingCabinets,
      r.renderer,
      verticalExaggeration,
      lightingMode,
      selectedLightId
    );
    assets.root.visible = showStreetLightsRef.current;
    r.scene.add(assets.root);
    r.streetLightsAssets = assets;
    r.requestRender();
  }, [streetLights, lightingCabinets, verticalExaggeration, lightingMode, selectedLightId]);

  // Toggle street lighting visibility without rebuilding geometry
  useEffect(() => {
    const r = refs.current;
    if (!r || !r.streetLightsAssets) return;
    r.streetLightsAssets.root.visible = showStreetLights;
    r.requestRender();
  }, [showStreetLights]);

  // Build / Rebuild 3D Design Markings & Traffic Signs (Sheets T-1-01 ~ T-2-08)
  useEffect(() => {
    const r = refs.current;
    if (!r) return;

    if (r.markingsAssets) {
      r.scene.remove(r.markingsAssets.root);
      r.markingsAssets.dispose();
      r.markingsAssets = null;
    }

    const assets = buildRoadMarkingsScene(
      trafficSigns,
      r.renderer,
      verticalExaggeration,
      selectedSignId
    );
    assets.root.visible = showMarkingsRef.current;
    r.scene.add(assets.root);
    r.markingsAssets = assets;
    r.requestRender();
  }, [trafficSigns, verticalExaggeration, selectedSignId]);

  // Toggle design markings & traffic signs visibility without rebuilding meshes
  useEffect(() => {
    const r = refs.current;
    if (!r || !r.markingsAssets) return;
    r.markingsAssets.root.visible = showMarkings;
    r.requestRender();
  }, [showMarkings]);

  // Build / Rebuild 3D Demolition Layer (Sheets GR-1-01 ~ GR-1-05)
  useEffect(() => {
    const r = refs.current;
    if (!r) return;

    if (r.demolitionAssets) {
      r.scene.remove(r.demolitionAssets.root);
      r.demolitionAssets.dispose();
      r.demolitionAssets = null;
    }

    const assets = buildDemolitionScene(
      demolitionItems,
      r.renderer,
      verticalExaggeration,
      selectedDemolitionId
    );
    assets.root.visible = showDemolitionRef.current;
    r.scene.add(assets.root);
    r.demolitionAssets = assets;
    r.requestRender();
  }, [demolitionItems, verticalExaggeration, selectedDemolitionId]);

  // Toggle 3D demolition layer visibility without rebuilding meshes
  useEffect(() => {
    const r = refs.current;
    if (!r || !r.demolitionAssets) return;
    r.demolitionAssets.root.visible = showDemolition;
    r.requestRender();
  }, [showDemolition]);

  // Build / Rebuild 3D Two-Stage Half-Width Construction & Traffic Maintenance Overlay
  useEffect(() => {
    const r = refs.current;
    if (!r) return;

    if (r.phasingAssets) {
      r.scene.remove(r.phasingAssets.root);
      r.phasingAssets.dispose();
      r.phasingAssets = null;
    }

    const assets = buildConstructionPhasingScene(
      constructionStage,
      enabledTrafficSegments,
      r.renderer,
      verticalExaggeration
    );
    r.scene.add(assets.root);
    r.phasingAssets = assets;
    r.requestRender();
  }, [constructionStage, enabledTrafficSegments, verticalExaggeration]);

  // Load / Toggle Georeferenced Google Maps Satellite & Hybrid 3D Orthophoto Terrain
  useEffect(() => {
    const r = refs.current;
    if (!r) return;

    if (!showGoogleOrtho) {
      if (r.googleOrthoAssets) {
        r.scene.remove(r.googleOrthoAssets.root);
        r.googleOrthoAssets.dispose();
        r.googleOrthoAssets = null;
      }
      if (r.corridor) {
        r.corridor.layers.terrain.visible = layerVisibilityRef.current.terrain;
      }
      r.gridHelper.visible = true;
      callbacksRef.current.onGoogleOrthoStatusChange({
        state: 'idle',
        source: null,
        copyright: '',
        tileCount: 0,
      });
      r.requestRender();
      return;
    }

    let cancelled = false;
    callbacksRef.current.onGoogleOrthoStatusChange({
      state: 'loading',
      source: null,
      copyright: '',
      tileCount: 0,
    });

    buildGoogleOrthoTerrainScene(
      googleOrthoMode,
      r.renderer,
      vExagRef.current,
      googleOrthoOpacityRef.current
    )
      .then(({ assets, status }) => {
        if (cancelled || !refs.current) {
          assets.dispose();
          return;
        }
        const cur = refs.current;
        if (cur.googleOrthoAssets) {
          cur.scene.remove(cur.googleOrthoAssets.root);
          cur.googleOrthoAssets.dispose();
        }
        cur.scene.add(assets.root);
        cur.googleOrthoAssets = assets;
        // Hide plain white ground mesh & base grid so real Google orthophoto shows cleanly
        if (cur.corridor) {
          cur.corridor.layers.terrain.visible = false;
        }
        cur.gridHelper.visible = false;
        callbacksRef.current.onGoogleOrthoStatusChange(status);
        cur.requestRender();
      })
      .catch((err) => {
        if (cancelled || !refs.current) return;
        const cur = refs.current;
        if (cur.corridor) {
          cur.corridor.layers.terrain.visible = layerVisibilityRef.current.terrain;
        }
        cur.gridHelper.visible = true;
        callbacksRef.current.onGoogleOrthoStatusChange({
          state: 'error',
          source: null,
          copyright: '',
          tileCount: 0,
          errorMessage: err instanceof Error ? err.message : 'Google 正射影像載入失敗',
        });
        cur.requestRender();
      });

    return () => {
      cancelled = true;
    };
  }, [showGoogleOrtho, googleOrthoMode]);

  // Update Google Orthophoto opacity without re-fetching tiles
  useEffect(() => {
    const r = refs.current;
    if (!r || !r.googleOrthoAssets) return;
    r.googleOrthoAssets.setOpacity(googleOrthoOpacity);
    r.requestRender();
  }, [googleOrthoOpacity]);

  // Update Google Orthophoto vertical exaggeration without re-fetching tiles
  useEffect(() => {
    const r = refs.current;
    if (!r || !r.googleOrthoAssets) return;
    r.googleOrthoAssets.updateVerticalExaggeration(verticalExaggeration);
    r.requestRender();
  }, [verticalExaggeration]);

  // Switch Day / Night twilight lighting atmosphere so the 62 LED lamps stand out clearly at night
  useEffect(() => {
    const r = refs.current;
    if (!r) return;

    if (lightingMode === 'night') {
      r.scene.background = new THREE.Color(0x131d2e);
      r.scene.fog = new THREE.FogExp2(0x131d2e, 0.00075);
      r.hemi.color.setHex(0x3b527a);
      r.hemi.groundColor.setHex(0x172030);
      r.hemi.intensity = 0.55;
      r.sun.color.setHex(0x93c5fd);
      r.sun.intensity = 0.42;
      r.rim.color.setHex(0x60a5fa);
      r.rim.intensity = 0.25;
      r.renderer.toneMappingExposure = 1.15;
    } else {
      r.scene.background = new THREE.Color(0xeef2f6);
      r.scene.fog = new THREE.FogExp2(0xeef2f6, 0.00085);
      r.hemi.color.setHex(0xf0f7ff);
      r.hemi.groundColor.setHex(0xc8d2dc);
      r.hemi.intensity = 1.0;
      r.sun.color.setHex(0xfff7ea);
      r.sun.intensity = 1.75;
      r.rim.color.setHex(0xdbeafe);
      r.rim.intensity = 0.55;
      r.renderer.toneMappingExposure = 1.08;
    }
    r.requestRender();
  }, [lightingMode]);

  // Position 3D Station Slice Marker on the active station
  useEffect(() => {
    const r = refs.current;
    if (!r) return;
    const s = stations[activeStationIndex] ?? stations[0];
    if (!s) return;

    const nextS = stations[Math.min(stations.length - 1, activeStationIndex + 1)];
    const prevS = stations[Math.max(0, activeStationIndex - 1)];
    const yaw = Math.atan2(nextS.localX - prevS.localX, nextS.localZ - prevS.localZ);
    const y = (s.designElev - BASE_ELEV_REF) * verticalExaggeration;

    r.stationMarker.position.set(s.localX, y, s.localZ);
    r.stationMarker.rotation.y = yaw;
    r.requestRender();
  }, [stations, activeStationIndex, verticalExaggeration]);

  // Smooth Camera Preset / Station Fly-To Transitions
  useEffect(() => {
    if (!cameraSignal) return;
    const r = refs.current;
    if (!r) return;

    const flyToStation = (idx: number, dist = 42, heightOffset = 22) => {
      const s = stations[idx] ?? stations[0];
      const y = (s.designElev - BASE_ELEV_REF) * verticalExaggeration;
      r.cameraAnim.target.set(s.localX, y + 1.0, s.localZ);
      r.cameraAnim.pos.set(s.localX + dist * 0.85, y + heightOffset, s.localZ + dist * 0.72);
      r.cameraAnim.active = true;
      r.requestRender();
    };

    switch (cameraSignal.preset) {
      case 'overview':
        r.cameraAnim.target.set(0, 8 * verticalExaggeration, 0);
        r.cameraAnim.pos.set(420, 260, 420);
        r.cameraAnim.active = true;
        r.requestRender();
        break;
      case 'top':
        r.cameraAnim.target.set(0, 8 * verticalExaggeration, 0);
        r.cameraAnim.pos.set(1, 980, 1);
        r.cameraAnim.active = true;
        r.requestRender();
        break;
      case 'bridge3': {
        const idx = stations.findIndex((s) => s.isBridge3);
        flyToStation(idx >= 0 ? idx : 45, 34, 17);
        break;
      }
      case 'bridge4': {
        const idx = stations.findIndex((s) => s.isBridge4);
        flyToStation(idx >= 0 ? idx : 78, 36, 18);
        break;
      }
      case 'station': {
        if (cameraSignal.focusPoint) {
          const { x, z, elev } = cameraSignal.focusPoint;
          const y = (elev - BASE_ELEV_REF) * verticalExaggeration;
          r.cameraAnim.target.set(x, y + 4.5, z);
          r.cameraAnim.pos.set(x + 36, y + 26, z + 34);
          r.cameraAnim.active = true;
          r.requestRender();
        } else {
          const idx = cameraSignal.stationIndex ?? activeStationIndex;
          flyToStation(idx, 36, 18);
        }
        break;
      }
    }
  }, [cameraSignal]);

  // Expose imperative FBX 7.4 3D export and H.264 MP4 flythrough video recording
  useImperativeHandle(
    viewportHandleRef,
    () => ({
      exportFbx(options: FbxExportOptions): FbxExportResult {
        const r = refs.current;
        if (!r) {
          throw new Error('3D 視埠尚未初始化');
        }
        // Strictly export only our civil BIM geometry (never Google Maps orthophoto tiles)
        const groups = [
          {
            key: 'Corridor',
            label: '道路廊帶與橋梁管溝',
            root: options.includeCorridor ? r.corridor?.root ?? null : null,
          },
          {
            key: 'Drainage',
            label: '排水工程側溝與管涵',
            root: options.includeCorridor ? r.drainageAssets?.root ?? null : null,
          },
          {
            key: 'Buildings',
            label: '既有建築與埤塘',
            root: options.includeBuildings ? r.buildingsAssets?.root ?? null : null,
          },
          {
            key: 'StreetLights',
            label: '單臂路燈與開關箱',
            root: options.includeStreetLights ? r.streetLightsAssets?.root ?? null : null,
          },
          {
            key: 'MarkingsSigns',
            label: '設計標線與標誌',
            root: options.includeMarkings ? r.markingsAssets?.root ?? null : null,
          },
          {
            key: 'ConstructionPhasing',
            label: '分階段施工交維',
            root: options.includePhasing ? r.phasingAssets?.root ?? null : null,
          },
        ];
        return exportThreeSceneToFbx(groups, options, vExagRef.current);
      },

      async exportVideoMp4(
        options: VideoExportOptions,
        hudContext: VideoHudContext,
        onProgress: (p: VideoExportProgress) => void,
        signal: AbortSignal
      ): Promise<VideoExportResult> {
        const r = refs.current;
        if (!r) {
          throw new Error('3D 視埠尚未初始化');
        }

        // Pause manual OrbitControls & hide active station slice box during cinematic recording
        const prevControlsEnabled = r.controls.enabled;
        const prevMarkerVisible = r.stationMarker.visible;
        r.cameraAnim.active = false;
        r.controls.enabled = false;
        r.stationMarker.visible = false;

        try {
          return await exportRoadwayVideoMp4(
            {
              scene: r.scene,
              camera: r.camera,
              renderer: r.renderer,
              stations: stationsRef.current,
              activeStationIndex: activeStationIndexRef.current,
              verticalExaggeration: vExagRef.current,
              hudContext,
            },
            options,
            onProgress,
            signal
          );
        } finally {
          r.stationMarker.visible = prevMarkerVisible;
          r.controls.enabled = prevControlsEnabled;
          r.controls.update();
          r.requestRender();
        }
      },
    }),
    []
  );

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#eef2f6]">
      <div ref={mountRef} className="h-full w-full cursor-grab active:cursor-grabbing" />
      {/* Accurate Imagery Source Attribution Overlay (always unobstructed when orthophoto is visible) */}
      {showGoogleOrtho && googleOrthoStatus.state === 'ready' && (
        <div
          className="pointer-events-none absolute right-4 top-3 z-20 flex items-center gap-2 rounded-md border border-slate-900/15 bg-white/92 px-2.5 py-1 text-[11px] leading-tight text-slate-800 shadow-sm"
          aria-label="Orthophoto imagery attribution"
        >
          <span className="font-semibold tracking-tight text-slate-900">
            {googleOrthoStatus.source === 'nlsc'
              ? '國土測繪中心 NLSC'
              : googleOrthoStatus.source === 'esri'
                ? 'Esri World Imagery'
                : 'Google Maps'}
          </span>
          <span className="text-slate-300" aria-hidden="true">|</span>
          <span className="max-w-[340px] truncate text-slate-600">
            {googleOrthoStatus.copyright || 'Imagery © Google'}
          </span>
        </div>
      )}
      {contextLost && (
        <div className="absolute inset-0 z-20 flex items-center justify-center bg-[#eef2f6]/95 text-slate-800">
          <div className="max-w-sm rounded-xl border border-slate-200 bg-white p-6 text-center shadow-sm">
            <p className="text-sm font-semibold text-slate-900">3D 繪圖環境暫時中斷</p>
            <p className="mt-1.5 text-xs text-slate-600">
              正在恢復 WebGL 道路模型，所有樁號與 KML 資料皆已保存。
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
