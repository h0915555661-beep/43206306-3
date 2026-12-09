import * as THREE from 'three';
import {
  BASE_ELEV_REF,
  getSurfaceElevationAtOffset,
  isChainageInGuardrailSpan,
  type RoadStation,
} from '../data/roadProjectData';
import { CROSS_ROAD_BRANCHES, isChainageInCrossRoadGap } from '../data/crossRoadsData';
import { SURVEYED_EXISTING_BUILDINGS } from '../data/existingBuildingsData';
import { buildCrossRoadsScene } from './crossRoadsBuilder';

export interface RoadLayerVisibility {
  pavement: boolean;
  sidewalks: boolean;
  drainage: boolean;
  utilities: boolean;
  bridges: boolean;
  terrain: boolean;
  chainageLabels: boolean;
}

export type RoadDisplayMode = 'pbr' | 'subsurface' | 'wireframe';

export interface RoadCorridorAssets {
  root: THREE.Group;
  layers: Record<keyof RoadLayerVisibility, THREE.Group>;
  pavementMesh: THREE.Mesh;
  crossRoadPavementMesh: THREE.Mesh;
  sidewalkMeshes: THREE.Mesh[];
  materials: {
    asphaltSolid: THREE.MeshStandardMaterial;
    asphaltXray: THREE.MeshStandardMaterial;
    asphaltWire: THREE.MeshBasicMaterial;
    concrete: THREE.MeshStandardMaterial;
    concreteXray: THREE.MeshStandardMaterial;
    sidewalk: THREE.MeshStandardMaterial;
    aluminum: THREE.MeshStandardMaterial;
    ditch: THREE.MeshStandardMaterial;
    clsm: THREE.MeshStandardMaterial;
    powerDuct: THREE.MeshStandardMaterial;
    telecomDuct: THREE.MeshStandardMaterial;
    waterPipe: THREE.MeshStandardMaterial;
    terrain: THREE.MeshStandardMaterial;
    canalWater: THREE.MeshPhysicalMaterial;
    bridgeParapet: THREE.MeshStandardMaterial;
  };
  dispose: () => void;
}

function makeAsphaltTexture(maxAniso: number): THREE.CanvasTexture {
  const w = 512;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Dark weathered asphalt aggregate base
  ctx.fillStyle = '#343b44';
  ctx.fillRect(0, 0, w, h);

  // Fine mineral aggregate speckle
  for (let i = 0; i < 9500; i++) {
    const x = (i * 97 + Math.floor(i / 13) * 19) % w;
    const y = (i * 193 + Math.floor(i / 29) * 37) % h;
    const shade = 44 + ((i * 31) % 30);
    ctx.fillStyle = `rgb(${shade}, ${shade + 4}, ${shade + 9})`;
    ctx.fillRect(x, y, 2, 2);
  }

  // Subtle tire track darkening on main northbound & southbound traffic lanes
  ctx.fillStyle = 'rgba(15, 23, 42, 0.14)';
  ctx.fillRect(w * 0.2, 0, w * 0.22, h);
  ctx.fillRect(w * 0.56, 0, w * 0.22, h);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAniso;
  return tex;
}

function makeSidewalkTexture(maxAniso: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  // Spray-textured architectural paving (噴花地坪)
  ctx.fillStyle = '#d6dce3';
  ctx.fillRect(0, 0, 256, 256);

  ctx.strokeStyle = 'rgba(100, 116, 139, 0.3)';
  ctx.lineWidth = 2;
  for (let y = 0; y <= 256; y += 64) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(256, y);
    ctx.stroke();
  }
  for (let x = 0; x <= 256; x += 64) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 256);
    ctx.stroke();
  }

  for (let i = 0; i < 2200; i++) {
    const x = (i * 53) % 256;
    const y = (i * 137) % 256;
    const v = 175 + ((i * 23) % 45);
    ctx.fillStyle = `rgb(${v}, ${v + 2}, ${v + 4})`;
    ctx.fillRect(x, y, 2, 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAniso;
  return tex;
}

function makeTerrainTexture(maxAniso: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  // Soft architectural cadastral / rural Taoyuan contour terrain palette
  ctx.fillStyle = '#dde5dc';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle cadastral farmland parcel grid
  ctx.strokeStyle = 'rgba(100, 116, 139, 0.16)';
  ctx.lineWidth = 1.5;
  for (let i = 0; i <= 512; i += 64) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 512);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(512, i);
    ctx.stroke();
  }

  // Subtle field tonal patches
  ctx.fillStyle = 'rgba(134, 165, 132, 0.12)';
  ctx.fillRect(0, 0, 192, 128);
  ctx.fillRect(256, 192, 192, 192);
  ctx.fillStyle = 'rgba(148, 163, 184, 0.08)';
  ctx.fillRect(192, 64, 128, 128);
  ctx.fillRect(64, 320, 192, 128);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 24);
  tex.anisotropy = maxAniso;
  return tex;
}

/**
 * Helper: Builds a solid 4-sided rectangular prism lofted continuously along stations.
 * Uses signed lateral offsets uLeft < uRight (m, +Right, -Left) and vertical offsets relative to surface.
 */
function densifyStations(stations: RoadStation[], maxStepMeters: number): RoadStation[] {
  const out: RoadStation[] = [];
  for (let i = 0; i < stations.length - 1; i++) {
    const a = stations[i];
    const b = stations[i + 1];
    const segLen = b.chainage - a.chainage;
    const steps = Math.max(1, Math.ceil(segLen / maxStepMeters));
    for (let k = 0; k < steps; k++) {
      const t = k / steps;
      if (t === 0) {
        out.push(a);
      } else {
        const rdx = a.rightDirX + (b.rightDirX - a.rightDirX) * t;
        const rdz = a.rightDirZ + (b.rightDirZ - a.rightDirZ) * t;
        const rLen = Math.hypot(rdx, rdz) || 1;
        out.push({
          ...a,
          chainage: a.chainage + segLen * t,
          localX: a.localX + (b.localX - a.localX) * t,
          localZ: a.localZ + (b.localZ - a.localZ) * t,
          rightDirX: rdx / rLen,
          rightDirZ: rdz / rLen,
          designElev: a.designElev + (b.designElev - a.designElev) * t,
          groundElev: a.groundElev + (b.groundElev - a.groundElev) * t,
          leftSlopePct: a.leftSlopePct + (b.leftSlopePct - a.leftSlopePct) * t,
          rightSlopePct: a.rightSlopePct + (b.rightSlopePct - a.rightSlopePct) * t,
          isBridge3: a.isBridge3 && b.isBridge3,
          isBridge4: a.isBridge4 && b.isBridge4,
        });
      }
    }
  }
  if (stations.length > 0) out.push(stations[stations.length - 1]);
  return out;
}

function buildLoftedBoxCorridor(
  stations: RoadStation[],
  uLeft: number,
  uRight: number,
  topDy: number,
  bottomDy: number,
  vExag: number,
  uvRepeatPerMeter = 0.08,
  useGroundElev = false,
  skipSideGap?: 'left' | 'right',
  includeSegmentFn?: (midCh: number) => boolean,
  unscaledDy = false
): THREE.BufferGeometry {
  const n = stations.length;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const getY = (s: RoadStation, u: number, dy: number) => {
    const elev = useGroundElev ? s.groundElev : getSurfaceElevationAtOffset(s, u);
    return unscaledDy
      ? (elev - BASE_ELEV_REF) * vExag + dy
      : (elev + dy - BASE_ELEV_REF) * vExag;
  };

  const pushStrip = (
    pA: (s: RoadStation) => [number, number, number],
    pB: (s: RoadStation) => [number, number, number],
    flipWinding = false
  ) => {
    const baseVertex = positions.length / 3;
    const startChainage = stations[0].chainage;
    for (let i = 0; i < n; i++) {
      const s = stations[i];
      const vCoord = (s.chainage - startChainage) * uvRepeatPerMeter;
      const a = pA(s);
      const b = pB(s);
      positions.push(a[0], a[1], a[2], b[0], b[1], b[2]);
      uvs.push(0, vCoord, 1, vCoord);
    }
    for (let i = 0; i < n - 1; i++) {
      const midCh = (stations[i].chainage + stations[i + 1].chainage) / 2;
      if (skipSideGap && isChainageInCrossRoadGap(midCh, skipSideGap)) continue;
      if (includeSegmentFn && !includeSegmentFn(midCh)) continue;
      const i0 = baseVertex + i * 2;
      const i1 = i0 + 1;
      const i2 = i0 + 2;
      const i3 = i0 + 3;
      if (!flipWinding) {
        indices.push(i0, i1, i2, i1, i3, i2);
      } else {
        indices.push(i0, i2, i1, i1, i2, i3);
      }
    }
  };

  const pt = (s: RoadStation, u: number, dy: number): [number, number, number] => [
    s.localX + s.rightDirX * u,
    getY(s, u, dy),
    s.localZ + s.rightDirZ * u,
  ];

  // Verify natural winding on top surface:
  // Forward is roughly +Z, uLeft (-7.5) is +X (East), uRight (+7.5) is -X (West).
  // Vector (uLeft -> uRight) is -X, vector (i -> i+1) is +Z.
  // Cross(-X, +Z) = +Y (UP)! So (i0=L_i, i1=R_i, i2=L_i+1) has normal +Y!
  pushStrip((s) => pt(s, uLeft, topDy), (s) => pt(s, uRight, topDy), false);
  // Left outer wall (uLeft: top -> bottom)
  pushStrip((s) => pt(s, uLeft, bottomDy), (s) => pt(s, uLeft, topDy), false);
  // Right outer wall (uRight: top -> bottom)
  pushStrip((s) => pt(s, uRight, topDy), (s) => pt(s, uRight, bottomDy), false);
  // Bottom cap
  pushStrip((s) => pt(s, uRight, bottomDy), (s) => pt(s, uLeft, bottomDy), false);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Interpolates a single station at an exact target chainage for crisp terrain canal bank transitions.
 */
function interpolateStationAt(stations: RoadStation[], targetCh: number): RoadStation {
  if (targetCh <= stations[0].chainage) return stations[0];
  const last = stations[stations.length - 1];
  if (targetCh >= last.chainage) return last;
  let i = 0;
  for (; i < stations.length - 2; i++) {
    if (targetCh <= stations[i + 1].chainage) break;
  }
  const a = stations[i];
  const b = stations[i + 1];
  const t = (targetCh - a.chainage) / Math.max(0.001, b.chainage - a.chainage);
  const rdx = a.rightDirX + (b.rightDirX - a.rightDirX) * t;
  const rdz = a.rightDirZ + (b.rightDirZ - a.rightDirZ) * t;
  const rLen = Math.hypot(rdx, rdz) || 1;
  return {
    ...a,
    chainage: targetCh,
    localX: a.localX + (b.localX - a.localX) * t,
    localZ: a.localZ + (b.localZ - a.localZ) * t,
    rightDirX: rdx / rLen,
    rightDirZ: rdz / rLen,
    designElev: a.designElev + (b.designElev - a.designElev) * t,
    groundElev: a.groundElev + (b.groundElev - a.groundElev) * t,
    leftSlopePct: a.leftSlopePct + (b.leftSlopePct - a.leftSlopePct) * t,
    rightSlopePct: a.rightSlopePct + (b.rightSlopePct - a.rightSlopePct) * t,
    isBridge3: targetCh >= 2241.36 && targetCh <= 2245.36,
    isBridge4: targetCh >= 2730.78 && targetCh <= 2735.78,
  };
}

/** Builds a continuous lofted terrain ribbon following real existing ground elevation (widened for extended cross-roads) */
function buildTerrainRibbon(
  stations: RoadStation[],
  vExag: number
): THREE.BufferGeometry {
  // Extend ground plane slightly north of 1k+625 and south of 2k+925.50 for terminal arterials
  const first = stations[0];
  const second = stations[1];
  const last = stations[stations.length - 1];
  const prevLast = stations[stations.length - 2];

  const startFwdLen = Math.hypot(second.localX - first.localX, second.localZ - first.localZ) || 1;
  const startFwdX = (second.localX - first.localX) / startFwdLen;
  const startFwdZ = (second.localZ - first.localZ) / startFwdLen;

  const endFwdLen = Math.hypot(last.localX - prevLast.localX, last.localZ - prevLast.localZ) || 1;
  const endFwdX = (last.localX - prevLast.localX) / endFwdLen;
  const endFwdZ = (last.localZ - prevLast.localZ) / endFwdLen;

  const northExt: RoadStation = {
    ...first,
    chainage: first.chainage - 95,
    localX: first.localX - startFwdX * 95,
    localZ: first.localZ - startFwdZ * 95,
    groundElev: first.groundElev - 0.65,
    isBridge3: false,
    isBridge4: false,
  };
  const southExt: RoadStation = {
    ...last,
    chainage: last.chainage + 125,
    localX: last.localX + endFwdX * 125,
    localZ: last.localZ + endFwdZ * 125,
    groundElev: last.groundElev - 0.35,
    isBridge3: false,
    isBridge4: false,
  };

  // Inject exact canal bank breakpoints for 桃園大圳 (W=4.0m @ 2k+243.36) and 仁北圳幹線 (W=5.0m @ 2k+733.28)
  // so surrounding banks & 圳禾路 remain completely solid and level while only the canal bed dips.
  const canalBreaks = [
    2240.7, 2241.35, 2245.37, 2246.02,
    2730.1, 2730.78, 2735.78, 2736.46,
  ];
  const merged = [...stations];
  for (const ch of canalBreaks) {
    if (!merged.some((s) => Math.abs(s.chainage - ch) < 0.2)) {
      merged.push(interpolateStationAt(stations, ch));
    }
  }
  merged.sort((a, b) => a.chainage - b.chainage);

  const extStations = [northExt, ...merged, southExt];
  const offsets = [-145, -75, -34, -31.5, -8.4, 8.4, 31.5, 34, 75, 145];
  const cols = offsets.length;
  const rows = extStations.length;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const startCh = extStations[0].chainage;

  for (let i = 0; i < rows; i++) {
    const s = extStations[i];
    const vCoord = (s.chainage - startCh) / 60;
    const inCanal3 = s.chainage >= 2241.3 && s.chainage <= 2245.42;
    const inCanal4 = s.chainage >= 2730.73 && s.chainage <= 2735.83;
    for (let j = 0; j < cols; j++) {
      const u = offsets[j];
      const x = s.localX + s.rightDirX * u;
      const z = s.localZ + s.rightDirZ * u;
      // Carve terrain strictly inside the exact 4.0m / 5.0m concrete canal channels
      let canalDip = -0.38;
      if ((inCanal3 || inCanal4) && Math.abs(u) <= 32) {
        canalDip = -2.75;
      }
      const y = (s.groundElev + canalDip - BASE_ELEV_REF) * vExag;
      positions.push(x, y, z);
      uvs.push((u + 145) / 112, vCoord);
    }
  }

  for (let i = 0; i < rows - 1; i++) {
    for (let j = 0; j < cols - 1; j++) {
      const a = i * cols + j;
      const b = a + 1;
      const c = (i + 1) * cols + j;
      const d = c + 1;
      indices.push(a, b, c, b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/** Builds a detailed multi-part 3D bridge structure (deck, exact-span parapets, A1/A2 abutments, recessed concrete canal, under-deck pipes) */
function buildBridgeAssembly(
  stations: RoadStation[],
  bridgeStartChainage: number,
  bridgeEndChainage: number,
  canalWidth: number,
  vExag: number,
  mats: RoadCorridorAssets['materials'],
  label: string
): THREE.Group {
  const group = new THREE.Group();
  group.name = label;

  const midCh = (bridgeStartChainage + bridgeEndChainage) / 2;
  const closest = interpolateStationAt(stations, midCh);
  const stationA1 = interpolateStationAt(stations, bridgeStartChainage);
  const stationA2 = interpolateStationAt(stations, bridgeEndChainage);

  const fwdX = stationA2.localX - stationA1.localX;
  const fwdZ = stationA2.localZ - stationA1.localZ;
  const yaw = Math.atan2(fwdX, fwdZ);

  const exactSpan = Math.max(8.6, bridgeEndChainage - bridgeStartChainage);
  const deckLen = exactSpan + 0.4;
  const deckW = 15.6;
  const deckY = (closest.designElev - BASE_ELEV_REF) * vExag;
  const groundY = (closest.groundElev - BASE_ELEV_REF) * vExag;

  // Evaluate lowest carriageway edge elevation across A1, mid-span, and A2 so the structural concrete
  // box-slab deck always sits strictly beneath the continuous AC wearing course (paved straight across the bridge)
  const leftEdgeY = (getSurfaceElevationAtOffset(closest, -5.8) - BASE_ELEV_REF) * vExag;
  const rightEdgeY = (getSurfaceElevationAtOffset(closest, 6.4) - BASE_ELEV_REF) * vExag;
  const minAcY = Math.min(
    deckY,
    leftEdgeY,
    rightEdgeY,
    (getSurfaceElevationAtOffset(stationA1, -5.8) - BASE_ELEV_REF) * vExag,
    (getSurfaceElevationAtOffset(stationA1, 6.4) - BASE_ELEV_REF) * vExag,
    (getSurfaceElevationAtOffset(stationA2, -5.8) - BASE_ELEV_REF) * vExag,
    (getSurfaceElevationAtOffset(stationA2, 6.4) - BASE_ELEV_REF) * vExag
  );
  const slabTopY = minAcY - Math.max(0.24, 0.2 * vExag);
  const slabThickness = 0.85;

  group.position.set(closest.localX, 0, closest.localZ);
  group.rotation.y = yaw;

  // 1. Concrete Box-Slab Girder Bridge Deck (strictly beneath the continuous AC wearing course)
  const deckGeo = new THREE.BoxGeometry(deckW, slabThickness, deckLen);
  const deckMesh = new THREE.Mesh(deckGeo, mats.concrete);
  deckMesh.position.set(0, slabTopY - slabThickness / 2, 0);
  deckMesh.castShadow = true;
  deckMesh.receiveShadow = true;
  group.add(deckMesh);

  // Subtle crowned steel bridge expansion joints (伸縮縫) at A1 & A2 abutment lines hugging the AC cross-slope
  const jointHalfSpan = exactSpan / 2;
  const addCrownedJoint = (st: RoadStation, zLocal: number) => {
    const cY = (st.designElev - BASE_ELEV_REF) * vExag + 0.015;
    const lY = (getSurfaceElevationAtOffset(st, -5.8) - BASE_ELEV_REF) * vExag + 0.015;
    const rY = (getSurfaceElevationAtOffset(st, 6.4) - BASE_ELEV_REF) * vExag + 0.015;

    // Left carriageway half (local x: 0 -> +5.8 corresponds to u: 0 -> -5.8)
    const lenL = Math.hypot(5.8, lY - cY);
    const barL = new THREE.Mesh(new THREE.BoxGeometry(lenL, 0.022, 0.13), mats.aluminum);
    barL.position.set(2.9, (cY + lY) / 2, zLocal);
    barL.rotation.z = Math.atan2(lY - cY, 5.8);
    group.add(barL);

    // Right carriageway half (local x: -6.4 -> 0 corresponds to u: +6.4 -> 0)
    const lenR = Math.hypot(6.4, cY - rY);
    const barR = new THREE.Mesh(new THREE.BoxGeometry(lenR, 0.022, 0.13), mats.aluminum);
    barR.position.set(-3.2, (cY + rY) / 2, zLocal);
    barR.rotation.z = Math.atan2(cY - rY, 6.4);
    group.add(barR);
  };
  addCrownedJoint(stationA1, -jointHalfSpan);
  addCrownedJoint(stationA2, jointHalfSpan);

  // 2. Left & Right Concrete Bridge Parapets + Aluminum Handrails (exact bridge span L=8.6m / 8.69m, zero overhang)
  const parapetGeo = new THREE.BoxGeometry(0.42, 0.96, exactSpan);
  const leftParapet = new THREE.Mesh(parapetGeo, mats.bridgeParapet);
  leftParapet.position.set(deckW / 2 - 0.24, leftEdgeY + 0.48, 0);
  leftParapet.castShadow = true;
  group.add(leftParapet);

  const rightParapet = new THREE.Mesh(parapetGeo, mats.bridgeParapet);
  rightParapet.position.set(-deckW / 2 + 0.24, rightEdgeY + 0.48, 0);
  rightParapet.castShadow = true;
  group.add(rightParapet);

  // Top aluminum railing bar + support stanchions on parapets (matching exact bridge span)
  const railGeo = new THREE.BoxGeometry(0.1, 0.1, exactSpan);
  const railL = new THREE.Mesh(railGeo, mats.aluminum);
  railL.position.set(deckW / 2 - 0.24, leftEdgeY + 1.12, 0);
  group.add(railL);
  const railR = new THREE.Mesh(railGeo, mats.aluminum);
  railR.position.set(-deckW / 2 + 0.24, rightEdgeY + 1.12, 0);
  group.add(railR);

  const stanchionGeo = new THREE.BoxGeometry(0.06, 0.18, 0.06);
  const stanchionCount = 5;
  for (let i = 0; i < stanchionCount; i++) {
    const zPos = -exactSpan / 2 + 0.3 + ((exactSpan - 0.6) * i) / (stanchionCount - 1);
    const stL = new THREE.Mesh(stanchionGeo, mats.aluminum);
    stL.position.set(deckW / 2 - 0.24, leftEdgeY + 1.04, zPos);
    group.add(stL);
    const stR = new THREE.Mesh(stanchionGeo, mats.aluminum);
    stR.position.set(-deckW / 2 + 0.24, rightEdgeY + 1.04, zPos);
    group.add(stR);
  }

  // 3. A1 & A2 Concrete Bridge Abutments (tightly framing the recessed canal channel)
  const canalBedY = groundY - 2.65 * vExag;
  const abutTopY = slabTopY - slabThickness;
  const abutH = Math.max(2.2, abutTopY - canalBedY + 0.3);
  const abutGeo = new THREE.BoxGeometry(deckW + 0.2, abutH, 1.15);
  const abutZ = exactSpan / 2 - 0.58;
  const abutA1 = new THREE.Mesh(abutGeo, mats.concrete);
  abutA1.position.set(0, abutTopY - abutH / 2 + 0.05, -abutZ);
  abutA1.castShadow = true;
  group.add(abutA1);

  const abutA2 = new THREE.Mesh(abutGeo, mats.concrete);
  abutA2.position.set(0, abutTopY - abutH / 2 + 0.05, abutZ);
  abutA2.castShadow = true;
  group.add(abutA2);

  // 4. Suspended Under-Deck Utility Pipes (D600 Drainage, D500 & D250 Water Mains)
  const pipeOffsets = [-5.8, -4.6, 4.4, 5.6];
  const pipeMats = [mats.ditch, mats.waterPipe, mats.waterPipe, mats.ditch];
  pipeOffsets.forEach((px, idx) => {
    const pGeo = new THREE.CylinderGeometry(0.24, 0.24, exactSpan + 0.2, 12);
    pGeo.rotateX(Math.PI / 2);
    const pMesh = new THREE.Mesh(pGeo, pipeMats[idx]);
    pMesh.position.set(px, abutTopY - 0.36, 0);
    group.add(pMesh);
  });

  // 5. Recessed Concrete U-Channel & Flowing Irrigation Canal (桃園大圳 W=4.0m / 仁北圳幹線 W=5.0m)
  const canalLen = 64;
  const bankTopY = groundY - 0.36 * vExag; // Flush with surrounding terrain surface
  const bankH = Math.max(1.8, bankTopY - canalBedY);
  const wallThick = 0.45;

  // Concrete canal bed lining
  const bedGeo = new THREE.BoxGeometry(canalLen, 0.25, canalWidth + wallThick * 2);
  const bedMesh = new THREE.Mesh(bedGeo, mats.ditch);
  bedMesh.position.set(0, canalBedY - 0.1, 0);
  group.add(bedMesh);

  // North & South concrete canal retaining walls (flush with bank grade, zero floating beam)
  const bankGeo = new THREE.BoxGeometry(canalLen, bankH, wallThick);
  const bank1 = new THREE.Mesh(bankGeo, mats.ditch);
  bank1.position.set(0, bankTopY - bankH / 2, -(canalWidth / 2 + wallThick / 2));
  bank1.receiveShadow = true;
  group.add(bank1);

  const bank2 = new THREE.Mesh(bankGeo, mats.ditch);
  bank2.position.set(0, bankTopY - bankH / 2, canalWidth / 2 + wallThick / 2);
  bank2.receiveShadow = true;
  group.add(bank2);

  // Canal water surface cleanly recessed inside concrete channel walls
  const waterY = groundY - 1.55 * vExag;
  const canalGeo = new THREE.BoxGeometry(canalLen - 0.1, 0.28, canalWidth - 0.04);
  const canalMesh = new THREE.Mesh(canalGeo, mats.canalWater);
  canalMesh.position.set(0, waterY, 0);
  group.add(canalMesh);

  return group;
}

/** Formats crisp CAD station text (e.g. "1k+780", "2k+925.5", "2k+240 三號橋") */
function formatStationBadgeText(s: RoadStation): { text: string; accent: string; wide: boolean } {
  const cleanLabel = s.label.endsWith('.00') ? s.label.slice(0, -3) : s.label.replace(/0$/, '');
  if (Math.abs(s.chainage - 2240) < 0.5) {
    return { text: `${cleanLabel} 三號橋`, accent: '#0284c7', wide: true };
  }
  if (Math.abs(s.chainage - 2740) < 0.5) {
    return { text: `${cleanLabel} 四號橋`, accent: '#0284c7', wide: true };
  }
  if (s.chainage <= 1625.1) {
    return { text: `${cleanLabel} 起點`, accent: '#059669', wide: true };
  }
  if (s.chainage >= 2925.0) {
    return { text: `${cleanLabel} 終點`, accent: '#dc2626', wide: true };
  }
  return { text: cleanLabel, accent: '#2563eb', wide: false };
}

/** Creates a sharp rectangular CAD station sprite texture (high contrast, zero pill clutter) */
function createChainageSpriteTexture(
  text: string,
  accent: string,
  wide: boolean
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = wide ? 320 : 224;
  canvas.height = 68;
  const ctx = canvas.getContext('2d')!;

  // Solid architectural dark slate tag + hairline border
  ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
  ctx.fillRect(2, 2, canvas.width - 4, canvas.height - 4);
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.72)';
  ctx.lineWidth = 3;
  ctx.strokeRect(2, 2, canvas.width - 4, canvas.height - 4);

  // Crisp left engineering accent bar
  ctx.fillStyle = accent;
  ctx.fillRect(2, 2, 12, canvas.height - 4);

  // High-contrast bold monospace label
  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 31px "JetBrains Mono", "Noto Sans TC", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, (canvas.width + 12) / 2, canvas.height / 2 + 1);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Builds toggleable 3D chainage station labels (every 20m + Start/End/Bridges) with CAD tick markers */
function buildChainageLabelsGroup(
  stations: RoadStation[],
  vExag: number
): { group: THREE.Group; dispose: () => void } {
  const group = new THREE.Group();
  group.name = 'ChainageStationLabels';

  const textures: THREE.Texture[] = [];
  const materials: THREE.Material[] = [];
  const geometries: THREE.BufferGeometry[] = [];

  // Pick every 20m station plus exact Start & End, deduplicating within 6m
  const picked: RoadStation[] = [];
  for (let i = 0; i < stations.length; i++) {
    const s = stations[i];
    const isEndpoint = i === 0 || i === stations.length - 1;
    const isEvery20m = Math.abs(s.chainage % 20) < 0.08;
    if (!isEndpoint && !isEvery20m) continue;
    if (picked.length > 0 && Math.abs(s.chainage - picked[picked.length - 1].chainage) < 6.0) {
      if (isEndpoint) {
        picked[picked.length - 1] = s;
      }
      continue;
    }
    picked.push(s);
  }

  // Instanced blue survey tick markers pointing perpendicularly from the West ROW edge (+7.6m ~ +9.2m)
  const tickGeo = new THREE.BoxGeometry(1.6, 0.04, 0.16);
  geometries.push(tickGeo);
  const tickMat = new THREE.MeshBasicMaterial({ color: 0x2563eb });
  materials.push(tickMat);
  const tickInst = new THREE.InstancedMesh(tickGeo, tickMat, picked.length);
  const dummy = new THREE.Object3D();

  picked.forEach((s, idx) => {
    const tickU = 8.4;
    const tx = s.localX + s.rightDirX * tickU;
    const tz = s.localZ + s.rightDirZ * tickU;
    const ty = (getSurfaceElevationAtOffset(s, 6.4) - BASE_ELEV_REF) * vExag + 0.08;
    // Rotate tick so local +X aligns with rightDir (perpendicular to centerline)
    const tickYaw = Math.atan2(-s.rightDirZ, s.rightDirX);
    dummy.position.set(tx, ty, tz);
    dummy.rotation.set(0, tickYaw, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    tickInst.setMatrixAt(idx, dummy.matrix);

    const badge = formatStationBadgeText(s);
    const tex = createChainageSpriteTexture(badge.text, badge.accent, badge.wide);
    textures.push(tex);
    const spriteMat = new THREE.SpriteMaterial({
      map: tex,
      transparent: true,
      depthTest: true,
      depthWrite: false,
    });
    materials.push(spriteMat);

    const sprite = new THREE.Sprite(spriteMat);
    const labelU = 10.4;
    sprite.position.set(
      s.localX + s.rightDirX * labelU,
      ty + 2.1,
      s.localZ + s.rightDirZ * labelU
    );
    sprite.scale.set(badge.wide ? 6.8 : 4.8, 1.45, 1);
    sprite.renderOrder = 4;
    group.add(sprite);
  });

  tickInst.instanceMatrix.needsUpdate = true;
  tickInst.computeBoundingSphere();
  group.add(tickInst);

  return {
    group,
    dispose: () => {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      textures.forEach((t) => t.dispose());
    },
  };
}

export function buildRoadCorridorScene(
  stations: RoadStation[],
  renderer: THREE.WebGLRenderer,
  vExag: number
): RoadCorridorAssets {
  const maxAniso = renderer.capabilities.getMaxAnisotropy();
  const asphaltTex = makeAsphaltTexture(maxAniso);
  const sidewalkTex = makeSidewalkTexture(maxAniso);
  const terrainTex = makeTerrainTexture(maxAniso);

  const materials: RoadCorridorAssets['materials'] = {
    asphaltSolid: new THREE.MeshStandardMaterial({
      map: asphaltTex,
      roughness: 0.82,
      metalness: 0.04,
    }),
    asphaltXray: new THREE.MeshStandardMaterial({
      color: 0x64748b,
      map: asphaltTex,
      roughness: 0.45,
      metalness: 0.05,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
    }),
    asphaltWire: new THREE.MeshBasicMaterial({
      color: 0x1d4ed8,
      wireframe: true,
    }),
    concrete: new THREE.MeshStandardMaterial({
      color: 0xcbd5e1,
      roughness: 0.84,
      metalness: 0.04,
    }),
    concreteXray: new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      roughness: 0.5,
      metalness: 0.05,
      transparent: true,
      opacity: 0.25,
      depthWrite: false,
    }),
    sidewalk: new THREE.MeshStandardMaterial({
      map: sidewalkTex,
      color: 0xe2e8f0,
      roughness: 0.86,
      metalness: 0.03,
    }),
    aluminum: new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      roughness: 0.26,
      metalness: 0.85,
    }),
    ditch: new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      roughness: 0.78,
      metalness: 0.06,
    }),
    clsm: new THREE.MeshStandardMaterial({
      color: 0x93c5fd,
      roughness: 0.65,
      metalness: 0.05,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    }),
    powerDuct: new THREE.MeshStandardMaterial({
      color: 0xef4444,
      roughness: 0.42,
      metalness: 0.12,
    }),
    telecomDuct: new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      roughness: 0.42,
      metalness: 0.12,
    }),
    waterPipe: new THREE.MeshStandardMaterial({
      color: 0x0284c7,
      roughness: 0.35,
      metalness: 0.38,
    }),
    terrain: new THREE.MeshStandardMaterial({
      map: terrainTex,
      roughness: 0.94,
      metalness: 0.01,
      polygonOffset: true,
      polygonOffsetFactor: 1,
      polygonOffsetUnits: 1,
    }),
    canalWater: new THREE.MeshPhysicalMaterial({
      color: 0x38bdf8,
      roughness: 0.14,
      metalness: 0.08,
      clearcoat: 1.0,
      transparent: true,
      opacity: 0.82,
    }),
    bridgeParapet: new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      roughness: 0.72,
      metalness: 0.08,
    }),
  };

  const root = new THREE.Group();
  const layers: Record<keyof RoadLayerVisibility, THREE.Group> = {
    pavement: new THREE.Group(),
    sidewalks: new THREE.Group(),
    drainage: new THREE.Group(),
    utilities: new THREE.Group(),
    bridges: new THREE.Group(),
    terrain: new THREE.Group(),
    chainageLabels: new THREE.Group(),
  };

  Object.values(layers).forEach((g) => root.add(g));

  // 1. PAVEMENT LAYER: AC Surface + Cold-Recycled Base
  const acGeo = buildLoftedBoxCorridor(stations, -5.8, 6.4, 0, -0.18, vExag, 0.09);
  const pavementMesh = new THREE.Mesh(acGeo, materials.asphaltSolid);
  pavementMesh.receiveShadow = true;
  pavementMesh.castShadow = true;
  pavementMesh.layers.enable(1); // clickable
  pavementMesh.userData.layer = 'pavement';
  layers.pavement.add(pavementMesh);

  const subbaseGeo = buildLoftedBoxCorridor(stations, -5.8, 6.4, -0.18, -0.45, vExag, 0.04);
  const subbaseMesh = new THREE.Mesh(subbaseGeo, materials.ditch);
  layers.pavement.add(subbaseMesh);

  // 1B. EXTENDED GOOGLE MAPS / OSM CROSS-ROAD INTERSECTIONS & TERMINAL ARTERIALS
  const crossRoads = buildCrossRoadsScene(vExag, {
    asphaltSolid: materials.asphaltSolid,
    concrete: materials.concrete,
    ditch: materials.ditch,
    sidewalk: materials.sidewalk,
  });
  layers.pavement.add(crossRoads.pavementMesh);
  layers.pavement.add(crossRoads.subbaseMesh);
  layers.pavement.add(crossRoads.markingsGroup);
  layers.sidewalks.add(crossRoads.curbsMesh);
  layers.bridges.add(crossRoads.hsrContextGroup);

  // 2. SIDEWALKS & ALUMINUM GUARDRAILS (densified + exact cross-road opening boundary stations so carved
  // sidewalk ends align to the millimeter with every seamless junction bellmouth apron)
  const baseSideStations = densifyStations(stations, 2.0);
  const minCh = stations[0].chainage;
  const maxCh = stations[stations.length - 1].chainage;
  const boundaryChs: number[] = [];
  for (const br of CROSS_ROAD_BRANCHES) {
    if (!br.carveMainSidewalk || br.sidewalkGapHalfSpan <= 0) continue;
    const c0 = br.anchorChainage - br.sidewalkGapHalfSpan;
    const c1 = br.anchorChainage + br.sidewalkGapHalfSpan;
    if (c0 > minCh + 0.05 && c0 < maxCh - 0.05) boundaryChs.push(c0);
    if (c1 > minCh + 0.05 && c1 < maxCh - 0.05) boundaryChs.push(c1);
  }
  const mergedSideStations: RoadStation[] = [
    ...baseSideStations,
    ...boundaryChs.map((ch) => interpolateStationAt(stations, ch)),
  ].sort((a, b) => a.chainage - b.chainage);
  const denseSideStations: RoadStation[] = [];
  for (const st of mergedSideStations) {
    if (
      denseSideStations.length === 0 ||
      st.chainage - denseSideStations[denseSideStations.length - 1].chainage > 0.04
    ) {
      denseSideStations.push(st);
    }
  }

  const leftWalkGeo = buildLoftedBoxCorridor(
    denseSideStations,
    -7.5,
    -5.8,
    0.02,
    -0.35,
    vExag,
    0.25,
    false,
    'left'
  );
  const leftWalkMesh = new THREE.Mesh(leftWalkGeo, materials.sidewalk);
  leftWalkMesh.receiveShadow = true;
  leftWalkMesh.castShadow = true;
  layers.sidewalks.add(leftWalkMesh);

  const rightWalkGeo = buildLoftedBoxCorridor(
    denseSideStations,
    6.4,
    7.5,
    0.02,
    -0.35,
    vExag,
    0.25,
    false,
    'right'
  );
  const rightWalkMesh = new THREE.Mesh(rightWalkGeo, materials.sidewalk);
  rightWalkMesh.receiveShadow = true;
  rightWalkMesh.castShadow = true;
  layers.sidewalks.add(rightWalkMesh);

  const sidewalkMeshes = [leftWalkMesh, rightWalkMesh, crossRoads.curbsMesh];

  // Determine exact guardrail eligibility strictly along CAD embankment/pond drop-off spans,
  // excluding bridges, cross-road mouths, and close-setback residential/shopfront entrances.
  const isBlockedByFrontageBuilding = (ch: number, side: 'left' | 'right'): boolean => {
    for (const b of SURVEYED_EXISTING_BUILDINGS) {
      if (b.side !== side || b.kind === 'pond') continue;
      const frontDistFromRow = Math.abs(b.lateralOffset) - b.depthFromRoad / 2 - 7.5;
      if (frontDistFromRow <= 3.5) {
        if (Math.abs(ch - b.chainage) <= b.lengthAlongRoad / 2 + 1.5) {
          return true;
        }
      }
    }
    return false;
  };

  const shouldHaveGuardrailAt = (ch: number, side: 'left' | 'right'): boolean => {
    if (!isChainageInGuardrailSpan(ch, side)) return false;
    if ((ch >= 2238.5 && ch <= 2248.2) || (ch >= 2728.4 && ch <= 2738.2)) return false;
    if (isChainageInCrossRoadGap(ch, side)) return false;
    if (isBlockedByFrontageBuilding(ch, side)) return false;
    return true;
  };

  // Precompute active segment masks (suppressing any tiny < 3.0m stub runs) so rails & posts match 100%
  const computeFilteredGuardrailMask = (side: 'left' | 'right'): boolean[] => {
    const segCount = denseSideStations.length - 1;
    const mask = new Array<boolean>(segCount).fill(false);
    for (let i = 0; i < segCount; i++) {
      const midCh = (denseSideStations[i].chainage + denseSideStations[i + 1].chainage) / 2;
      mask[i] = shouldHaveGuardrailAt(midCh, side);
    }
    let i = 0;
    while (i < segCount) {
      if (!mask[i]) {
        i++;
        continue;
      }
      const runStart = i;
      while (i < segCount && mask[i]) i++;
      const runLen = denseSideStations[i].chainage - denseSideStations[runStart].chainage;
      if (runLen < 3.0) {
        for (let k = runStart; k < i; k++) mask[k] = false;
      }
    }
    return mask;
  };

  const railMaskL = computeFilteredGuardrailMask('left');
  const railMaskR = computeFilteredGuardrailMask('right');

  // Extract continuous guardrail runs and place vertical posts every ~2.5m (including exact start/end posts)
  const postPositions: Array<{ x: number; y: number; z: number }> = [];
  const collectGuardrailPosts = (mask: boolean[], uOffset: number) => {
    let i = 0;
    while (i < mask.length) {
      if (!mask[i]) {
        i++;
        continue;
      }
      const runStart = i;
      while (i < mask.length && mask[i]) i++;
      const runEnd = i;

      const startCh = denseSideStations[runStart].chainage;
      const endCh = denseSideStations[runEnd].chainage;
      const runLen = endCh - startCh;

      const postCount = Math.max(2, Math.round(runLen / 2.5) + 1);
      for (let p = 0; p < postCount; p++) {
        const ch = startCh + (runLen * p) / (postCount - 1);
        const st = interpolateStationAt(denseSideStations, ch);
        const y = (getSurfaceElevationAtOffset(st, uOffset) + 0.02 - BASE_ELEV_REF) * vExag;
        postPositions.push({
          x: st.localX + st.rightDirX * uOffset,
          y,
          z: st.localZ + st.rightDirZ * uOffset,
        });
      }
    }
  };

  collectGuardrailPosts(railMaskL, -7.3);
  collectGuardrailPosts(railMaskR, 7.3);

  const maskToPredicate = (mask: boolean[]) => {
    const lookup = new Map<number, boolean>();
    for (let i = 0; i < mask.length; i++) {
      const midCh = (denseSideStations[i].chainage + denseSideStations[i + 1].chainage) / 2;
      lookup.set(Math.round(midCh * 100), mask[i]);
    }
    return (midCh: number) => lookup.get(Math.round(midCh * 100)) === true;
  };

  const predL = maskToPredicate(railMaskL);
  const predR = maskToPredicate(railMaskR);

  if (postPositions.length > 0) {
    const postGeo = new THREE.BoxGeometry(0.08, 1.02, 0.08);
    const postInst = new THREE.InstancedMesh(postGeo, materials.aluminum, postPositions.length);
    const basePlateGeo = new THREE.BoxGeometry(0.15, 0.03, 0.15);
    const basePlateInst = new THREE.InstancedMesh(
      basePlateGeo,
      materials.aluminum,
      postPositions.length
    );
    const dummy = new THREE.Object3D();
    postPositions.forEach((p, idx) => {
      dummy.position.set(p.x, p.y + 0.51, p.z);
      dummy.updateMatrix();
      postInst.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(p.x, p.y + 0.015, p.z);
      dummy.updateMatrix();
      basePlateInst.setMatrixAt(idx, dummy.matrix);
    });
    postInst.instanceMatrix.needsUpdate = true;
    postInst.computeBoundingSphere();
    basePlateInst.instanceMatrix.needsUpdate = true;
    basePlateInst.computeBoundingSphere();
    layers.sidewalks.add(postInst);
    layers.sidewalks.add(basePlateInst);

    // Sidewalk top surface sits at +0.02 * vExag above raw surface elevation;
    // keep rail heights strictly unscaled (1:1 meters) so bars lock onto the 1.02m posts at every vExag!
    const walkTopOffset = 0.02 * vExag;

    // Dual-bar aluminum handrails (top cap rail + mid rail) strictly ONLY on active CAD guardrail spans
    const railTopLGeo = buildLoftedBoxCorridor(
      denseSideStations,
      -7.35,
      -7.25,
      walkTopOffset + 1.05,
      walkTopOffset + 0.97,
      vExag,
      0.1,
      false,
      undefined,
      predL,
      true
    );
    layers.sidewalks.add(new THREE.Mesh(railTopLGeo, materials.aluminum));

    const railMidLGeo = buildLoftedBoxCorridor(
      denseSideStations,
      -7.34,
      -7.26,
      walkTopOffset + 0.56,
      walkTopOffset + 0.5,
      vExag,
      0.1,
      false,
      undefined,
      predL,
      true
    );
    layers.sidewalks.add(new THREE.Mesh(railMidLGeo, materials.aluminum));

    const railTopRGeo = buildLoftedBoxCorridor(
      denseSideStations,
      7.25,
      7.35,
      walkTopOffset + 1.05,
      walkTopOffset + 0.97,
      vExag,
      0.1,
      false,
      undefined,
      predR,
      true
    );
    layers.sidewalks.add(new THREE.Mesh(railTopRGeo, materials.aluminum));

    const railMidRGeo = buildLoftedBoxCorridor(
      denseSideStations,
      7.26,
      7.34,
      walkTopOffset + 0.56,
      walkTopOffset + 0.5,
      vExag,
      0.1,
      false,
      undefined,
      predR,
      true
    );
    layers.sidewalks.add(new THREE.Mesh(railMidRGeo, materials.aluminum));
  }

  // 3. DRAINAGE DITCHES, IRRIGATION CHANNELS, CROSS RCP CULVERTS, BRIDGE PIPES & CATCH BASINS
  // Replaced generic uniform placeholders with dedicated CAD-faithful builder in src/three/drainageBuilder.ts
  // (D-1-01 ~ D-3-14), synchronized directly with layerVisibility.drainage in RoadViewport.tsx.

  // 4. UNDERGROUND COMMON UTILITY DUCT & CLSM BACKFILL (共同管溝 + 電力/電信/自來水)
  const clsmJacketGeo = buildLoftedBoxCorridor(stations, -3.1, 1.4, -0.35, -2.05, vExag, 0.04);
  const clsmMesh = new THREE.Mesh(clsmJacketGeo, materials.clsm);
  clsmMesh.renderOrder = 1;
  layers.utilities.add(clsmMesh);

  // Power multi-duct bank (4x4 red-orange conduits)
  const powerDuctGeo = buildLoftedBoxCorridor(stations, -2.4, -1.2, -0.65, -1.65, vExag, 0.08);
  layers.utilities.add(new THREE.Mesh(powerDuctGeo, materials.powerDuct));

  // Telecom duct bank (amber conduits)
  const telecomDuctGeo = buildLoftedBoxCorridor(stations, -0.7, 0.35, -0.95, -1.65, vExag, 0.08);
  layers.utilities.add(new THREE.Mesh(telecomDuctGeo, materials.telecomDuct));

  // Water Main D500 (blue pipe corridor)
  const waterMainGeo = buildLoftedBoxCorridor(stations, 2.2, 2.85, -0.85, -1.45, vExag, 0.08);
  layers.utilities.add(new THREE.Mesh(waterMainGeo, materials.waterPipe));

  // 5. BRIDGES (三號橋 桃園大圳 W=4.0m & 四號橋 仁北圳幹線 W=5.0m)
  layers.bridges.add(
    buildBridgeAssembly(stations, 2239.06, 2247.66, 4.0, vExag, materials, '三號橋 (桃園大圳)')
  );
  layers.bridges.add(
    buildBridgeAssembly(stations, 2728.94, 2737.63, 5.0, vExag, materials, '四號橋 (仁北圳幹線)')
  );

  // 6. EXISTING GROUND TERRAIN RIBBON (原有地面線地形帶)
  const terrainGeo = buildTerrainRibbon(stations, vExag);
  const terrainMesh = new THREE.Mesh(terrainGeo, materials.terrain);
  terrainMesh.receiveShadow = true;
  layers.terrain.add(terrainMesh);

  // Centerline golden-cyan engineering alignment wire slightly above pavement
  const clPts = stations.map(
    (s) =>
      new THREE.Vector3(
        s.localX,
        (s.designElev - BASE_ELEV_REF) * vExag + 0.08,
        s.localZ
      )
  );
  const clGeo = new THREE.BufferGeometry().setFromPoints(clPts);
  const clLine = new THREE.Line(
    clGeo,
    new THREE.LineBasicMaterial({ color: 0x0284c7, transparent: true, opacity: 0.7 })
  );
  layers.pavement.add(clLine);

  // 7. 3D CHAINAGE STATION LABELS (里程樁號標註 — toggleable layer)
  const chainageLabelsAssets = buildChainageLabelsGroup(stations, vExag);
  layers.chainageLabels.add(chainageLabelsAssets.group);

  const dispose = () => {
    crossRoads.dispose();
    chainageLabelsAssets.dispose();
    root.traverse((obj) => {
      if (
        obj instanceof THREE.Mesh ||
        obj instanceof THREE.Line ||
        obj instanceof THREE.InstancedMesh
      ) {
        obj.geometry.dispose();
      }
    });
    asphaltTex.dispose();
    sidewalkTex.dispose();
    terrainTex.dispose();
    Object.values(materials).forEach((m) => m.dispose());
    (clLine.material as THREE.Material).dispose();
  };

  return {
    root,
    layers,
    pavementMesh,
    crossRoadPavementMesh: crossRoads.pavementMesh,
    sidewalkMeshes,
    materials,
    dispose,
  };
}
