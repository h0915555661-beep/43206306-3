import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { BASE_ELEV_REF } from '../data/roadProjectData';
import { sampleRoadGeometry } from '../data/roadMarkingsData';
import { getCrossRoadGapIntervals } from '../data/crossRoadsData';
import {
  BRIDGE_DETOUR_SPECS,
  TRAFFIC_MAINTENANCE_SEGMENTS,
  type BridgeDetourSpec,
  type ConstructionStageId,
  type TrafficSegmentId,
} from '../data/constructionPhasingData';

export interface ConstructionPhasingAssets {
  root: THREE.Group;
  dispose: () => void;
}

/** Splits [startCh, endCh] excluding intersection gap intervals */
function splitExcluding(
  startCh: number,
  endCh: number,
  exclusions: Array<[number, number]>,
  minLen = 1.5
): Array<[number, number]> {
  let parts: Array<[number, number]> = [[startCh, endCh]];
  for (const [exA, exB] of exclusions) {
    const next: Array<[number, number]> = [];
    for (const [a, b] of parts) {
      if (exB <= a || exA >= b) {
        next.push([a, b]);
      } else {
        if (exA > a) next.push([a, exA]);
        if (exB < b) next.push([exB, b]);
      }
    }
    parts = next;
  }
  return parts.filter(([a, b]) => b - a >= minLen);
}

/** Procedural diagonal amber-orange construction work-zone hatch texture */
function createWorkZoneHatchTexture(
  stage: 'stage1' | 'stage2' | 'bridge',
  renderer: THREE.WebGLRenderer
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  const bg =
    stage === 'stage1'
      ? 'rgba(245, 158, 11, 0.28)'
      : stage === 'stage2'
        ? 'rgba(234, 88, 12, 0.30)'
        : 'rgba(239, 68, 68, 0.30)';
  const stripe =
    stage === 'stage1'
      ? 'rgba(251, 191, 36, 0.72)'
      : stage === 'stage2'
        ? 'rgba(249, 115, 22, 0.76)'
        : 'rgba(248, 113, 113, 0.78)';

  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 256, 256);

  ctx.fillStyle = stripe;
  for (let i = -256; i < 512; i += 48) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 18, 0);
    ctx.lineTo(i + 18 - 256, 256);
    ctx.lineTo(i - 256, 256);
    ctx.closePath();
    ctx.fill();
  }

  // Solid edge borders
  ctx.fillStyle = stripe;
  ctx.fillRect(0, 0, 12, 256);
  ctx.fillRect(244, 0, 12, 256);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  return tex;
}

/** Procedural Type-A corrugated steel construction fence texture (甲種圍籬 H=2.4m) */
function createTypeAFenceTexture(renderer: THREE.WebGLRenderer): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  // Clean Taiwan municipal construction light-teal/slate steel sheeting
  ctx.fillStyle = '#d8e4ec';
  ctx.fillRect(0, 0, 256, 256);

  // Vertical corrugation ribs
  for (let x = 0; x < 256; x += 16) {
    ctx.fillStyle = 'rgba(15, 23, 42, 0.08)';
    ctx.fillRect(x, 0, 4, 210);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
    ctx.fillRect(x + 4, 0, 3, 210);
  }

  // Top & mid horizontal steel safety band (civic green/teal trim)
  ctx.fillStyle = '#0f766e';
  ctx.fillRect(0, 0, 256, 22);
  ctx.fillStyle = '#14b8a6';
  ctx.fillRect(0, 108, 256, 12);

  // Bottom 45cm yellow-black reflective hazard skirt
  ctx.fillStyle = '#facc15';
  ctx.fillRect(0, 206, 256, 50);
  ctx.fillStyle = '#18181b';
  for (let x = -64; x < 320; x += 40) {
    ctx.beginPath();
    ctx.moveTo(x, 206);
    ctx.lineTo(x + 20, 206);
    ctx.lineTo(x - 10, 256);
    ctx.lineTo(x - 30, 256);
    ctx.closePath();
    ctx.fill();
  }

  // Panel vertical seam post line
  ctx.fillStyle = '#64748b';
  ctx.fillRect(0, 0, 5, 256);
  ctx.fillRect(251, 0, 5, 256);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  return tex;
}

/** Procedural diamond-tread checkered steel cover plate texture (臨時覆蓋花紋鋼板) */
function createSteelPlateTexture(renderer: THREE.WebGLRenderer): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#475569';
  ctx.fillRect(0, 0, 256, 256);

  // Subtle metallic wear + diamond tread dots
  ctx.fillStyle = '#64748b';
  for (let y = 8; y < 256; y += 20) {
    for (let x = 8; x < 256; x += 20) {
      ctx.save();
      ctx.translate(x + ((y / 20) % 2) * 10, y);
      ctx.rotate(Math.PI / 4);
      ctx.fillRect(-5, -1.5, 10, 3);
      ctx.restore();
    }
  }

  // Plate seam border & yellow-corner safety highlight
  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 6;
  ctx.strokeRect(3, 3, 250, 250);
  ctx.fillStyle = '#facc15';
  ctx.fillRect(0, 0, 256, 8);
  ctx.fillRect(0, 248, 256, 8);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  return tex;
}

/** Procedural live traffic flow arrow texture (cyan-white directional arrow for open detour lane) */
function createFlowArrowTexture(renderer: THREE.WebGLRenderer): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 128, 256);

  ctx.fillStyle = '#38bdf8';
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 6;

  ctx.beginPath();
  ctx.moveTo(64, 18);
  ctx.lineTo(110, 112);
  ctx.lineTo(82, 102);
  ctx.lineTo(82, 238);
  ctx.lineTo(46, 238);
  ctx.lineTo(46, 102);
  ctx.lineTo(18, 112);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
  return tex;
}

/** Procedural precast Jersey barrier concrete texture with top yellow-black warning chevrons */
function createJerseyBarrierTexture(renderer: THREE.WebGLRenderer): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#cbd5e1';
  ctx.fillRect(0, 0, 256, 128);

  // Subtle concrete joint seams
  ctx.fillStyle = '#94a3b8';
  ctx.fillRect(0, 0, 4, 128);
  ctx.fillRect(126, 0, 4, 128);

  // Top yellow/black reflective safety strip
  ctx.fillStyle = '#facc15';
  ctx.fillRect(0, 0, 256, 26);
  ctx.fillStyle = '#18181b';
  for (let x = 0; x < 256; x += 48) {
    ctx.fillRect(x, 0, 22, 26);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
  return tex;
}

/** Helper to sample carriage-flush elevation so work-zone ribbons hug road surface smoothly */
function sampleFlushElev(ch: number, u: number, vExag: number): number {
  const s = sampleRoadGeometry(ch);
  const clampedU = Math.max(-5.75, Math.min(6.35, u));
  return (s.surfaceElevAtOffset(clampedU) - BASE_ELEV_REF) * vExag;
}

/** Builds a road-following flat surface ribbon between [uStart, uEnd] over [startCh, endCh] */
function buildRoadZoneRibbon(
  startCh: number,
  endCh: number,
  uStart: number,
  uEnd: number,
  yLift: number,
  vExag: number,
  stepMeters = 4,
  uvMeters = 5
): THREE.BufferGeometry {
  const len = Math.max(0.5, endCh - startCh);
  const segs = Math.max(1, Math.ceil(len / stepMeters));
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= segs; i++) {
    const ch = startCh + (len * i) / segs;
    const s = sampleRoadGeometry(ch);
    const v = (ch - startCh) / uvMeters;
    const x0 = s.localX + s.rightDirX * uStart;
    const z0 = s.localZ + s.rightDirZ * uStart;
    const y0 = sampleFlushElev(ch, uStart, vExag) + yLift;

    const x1 = s.localX + s.rightDirX * uEnd;
    const z1 = s.localZ + s.rightDirZ * uEnd;
    const y1 = sampleFlushElev(ch, uEnd, vExag) + yLift;

    positions.push(x0, y0, z0, x1, y1, z1);
    uvs.push(0, v, 1, v);
  }

  for (let i = 0; i < segs; i++) {
    const i0 = i * 2;
    indices.push(i0, i0 + 1, i0 + 2, i0 + 1, i0 + 3, i0 + 2);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/** Builds a vertical continuous Type-A fence ribbon (H=2.4m, double-sided visible) along constant lateral offset `u` */
function buildFenceWallRibbon(
  startCh: number,
  endCh: number,
  uOffset: number,
  height: number,
  vExag: number,
  stepMeters = 4
): THREE.BufferGeometry {
  const len = Math.max(0.5, endCh - startCh);
  const segs = Math.max(1, Math.ceil(len / stepMeters));
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= segs; i++) {
    const ch = startCh + (len * i) / segs;
    const s = sampleRoadGeometry(ch);
    const x = s.localX + s.rightDirX * uOffset;
    const z = s.localZ + s.rightDirZ * uOffset;
    const yBot = sampleFlushElev(ch, uOffset, vExag) + 0.04;
    const uCoord = (ch - startCh) / 2.4;

    positions.push(x, yBot, z, x, yBot + height, z);
    uvs.push(uCoord, 0, uCoord, 1);
  }

  for (let i = 0; i < segs; i++) {
    const i0 = i * 2;
    indices.push(i0, i0 + 2, i0 + 1, i0 + 1, i0 + 2, i0 + 3);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/** Builds an extruded precast trapezoidal Jersey barrier along a 3D centerline polyline */
function buildJerseyBarrierFromSamples(
  pts: Array<{ x: number; y: number; z: number; rx: number; rz: number; dist: number }>
): THREE.BufferGeometry | null {
  if (pts.length < 2) return null;
  // 4-point trapezoidal profile (bottomLeft -> topLeft -> topRight -> bottomRight)
  const profile: Array<[number, number, number]> = [
    [-0.3, 0.0, 0.0],
    [-0.11, 0.84, 0.42],
    [0.11, 0.84, 0.58],
    [0.3, 0.0, 1.0],
  ];

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let f = 0; f < profile.length - 1; f++) {
    const [uA, hA, vA] = profile[f];
    const [uB, hB, vB] = profile[f + 1];
    const base = positions.length / 3;
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      const uCoord = p.dist / 2.0;
      positions.push(
        p.x + p.rx * uA,
        p.y + hA,
        p.z + p.rz * uA,
        p.x + p.rx * uB,
        p.y + hB,
        p.z + p.rz * uB
      );
      uvs.push(uCoord, vA, uCoord, vB);
    }
    for (let i = 0; i < pts.length - 1; i++) {
      const i0 = base + i * 2;
      indices.push(i0, i0 + 1, i0 + 2, i0 + 1, i0 + 3, i0 + 2);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/** Builds a road-aligned Jersey barrier between startCh..endCh at lateral offset uOffset */
function buildRoadJerseyBarrier(
  startCh: number,
  endCh: number,
  uOffset: number,
  vExag: number,
  stepMeters = 4
): THREE.BufferGeometry | null {
  const len = Math.max(0.5, endCh - startCh);
  const segs = Math.max(1, Math.ceil(len / stepMeters));
  const pts: Array<{ x: number; y: number; z: number; rx: number; rz: number; dist: number }> = [];
  for (let i = 0; i <= segs; i++) {
    const ch = startCh + (len * i) / segs;
    const s = sampleRoadGeometry(ch);
    pts.push({
      x: s.localX + s.rightDirX * uOffset,
      y: sampleFlushElev(ch, uOffset, vExag) + 0.02,
      z: s.localZ + s.rightDirZ * uOffset,
      rx: s.rightDirX,
      rz: s.rightDirZ,
      dist: ch - startCh,
    });
  }
  return buildJerseyBarrierFromSamples(pts);
}

/**
 * Builds a complete 3D Bridge Temporary Steel Detour Bridge (L=6.5×W=6.0m) + Curved 7.0m Bypass Road
 * per Sheets M-4-01 (三號橋) and M-4-02 (四號橋).
 */
function buildBridgeDetourUnit(
  spec: BridgeDetourSpec,
  vExag: number,
  mats: {
    bypassAsphalt: THREE.Material;
    steelDeck: THREE.Material;
    steelGirder: THREE.Material;
    guardrailRed: THREE.Material;
    concrete: THREE.Material;
    barrierMat: THREE.Material;
    fenceMat: THREE.Material;
    bridgeHatchMat: THREE.Material;
    steelPlateMat: THREE.Material;
    yellowLineMat: THREE.Material;
    arrowMat: THREE.Material;
    postWhiteMat: THREE.Material;
    postRedMat: THREE.Material;
  },
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T
): THREE.Group {
  const group = new THREE.Group();
  group.name = `BridgeDetour_${spec.id}`;

  // 1. Sample silky-smooth C2 quintic S-curve detour bypass centerline (ZERO intermediate kinks/wiggles)
  const segCount = spec.id === 'bridge4' ? 128 : 96;
  const centerPts: Array<{
    ch: number;
    u: number;
    outsideBlend: number;
    x: number;
    y: number;
    z: number;
    fx: number;
    fz: number;
    rx: number;
    rz: number;
    dist: number;
  }> = [];

  const smootherstep = (t: number): number => {
    const c = Math.max(0, Math.min(1, t));
    return c * c * c * (c * (6 * c - 15) + 10);
  };

  const sampleDetourU = (ch: number): number => {
    const { northStartCh, northEndCh, southStartCh, southEndCh, mainU, peakU } = spec.detourCurve;
    if (ch <= northStartCh) return mainU;
    if (ch < northEndCh) {
      return mainU + (peakU - mainU) * smootherstep((ch - northStartCh) / (northEndCh - northStartCh));
    }
    if (ch <= southStartCh) return peakU;
    if (ch < southEndCh) {
      return peakU + (mainU - peakU) * smootherstep((ch - southStartCh) / (southEndCh - southStartCh));
    }
    return mainU;
  };

  const totalCh = spec.detourEndCh - spec.detourStartCh;
  const bridgeRefElev =
    (sampleRoadGeometry(spec.bridgeCenterCh).designElev - BASE_ELEV_REF) * vExag + 0.04;

  for (let i = 0; i <= segCount; i++) {
    const t = i / segCount;
    const ch = spec.detourStartCh + totalCh * t;
    const s = sampleRoadGeometry(ch);
    const u = sampleDetourU(ch);
    const outsideBlend = smootherstep((u - 1.2) / Math.max(1, spec.detourCurve.peakU - 1.2));
    const x = s.localX + s.rightDirX * u;
    const z = s.localZ + s.rightDirZ * u;
    // Flush (+0.015m) where overlapping existing main AC road, rising smoothly onto bypass embankment
    const roadY = (s.designElev - BASE_ELEV_REF) * vExag + 0.015;
    const y = roadY * (1 - outsideBlend * 0.4) + bridgeRefElev * (outsideBlend * 0.4);

    centerPts.push({
      ch,
      u,
      outsideBlend,
      x,
      y,
      z,
      fx: s.fwdX,
      fz: s.fwdZ,
      rx: s.rightDirX,
      rz: s.rightDirZ,
      dist: 0,
    });
  }

  // Compute exact tangents, normals & cumulative distance along the curved bypass
  let accum = 0;
  for (let i = 0; i < centerPts.length; i++) {
    if (i > 0) {
      accum += Math.hypot(centerPts[i].x - centerPts[i - 1].x, centerPts[i].z - centerPts[i - 1].z);
    }
    const prev = centerPts[Math.max(0, i - 1)];
    const next = centerPts[Math.min(centerPts.length - 1, i + 1)];
    const dx = next.x - prev.x;
    const dz = next.z - prev.z;
    const dLen = Math.hypot(dx, dz) || 1;
    centerPts[i].fx = dx / dLen;
    centerPts[i].fz = dz / dLen;
    centerPts[i].rx = -dz / dLen;
    centerPts[i].rz = dx / dLen;
    centerPts[i].dist = accum;
  }

  // 2. Curved Temporary Asphalt Detour Bypass Road Prism (再生瀝青混凝土 t=5cm, flush-blended ends)
  const halfW = spec.detourRoadWidth / 2;
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  const pushStrip = (
    pA: (p: (typeof centerPts)[0]) => [number, number, number],
    pB: (p: (typeof centerPts)[0]) => [number, number, number]
  ) => {
    const base = pos.length / 3;
    for (let i = 0; i < centerPts.length; i++) {
      const p = centerPts[i];
      const a = pA(p);
      const b = pB(p);
      pos.push(a[0], a[1], a[2], b[0], b[1], b[2]);
      uv.push(0, p.dist * 0.1, 1, p.dist * 0.1);
    }
    for (let i = 0; i < centerPts.length - 1; i++) {
      const i0 = base + i * 2;
      idx.push(i0, i0 + 1, i0 + 2, i0 + 1, i0 + 3, i0 + 2);
    }
  };
  pushStrip(
    (p) => [p.x - p.rx * halfW, p.y + 0.012 * p.outsideBlend, p.z - p.rz * halfW],
    (p) => [p.x + p.rx * halfW, p.y + 0.012 * p.outsideBlend, p.z + p.rz * halfW]
  );
  pushStrip(
    (p) => [p.x - p.rx * halfW, p.y - 0.34 * p.outsideBlend, p.z - p.rz * halfW],
    (p) => [p.x - p.rx * halfW, p.y + 0.012 * p.outsideBlend, p.z - p.rz * halfW]
  );
  pushStrip(
    (p) => [p.x + p.rx * halfW, p.y + 0.012 * p.outsideBlend, p.z + p.rz * halfW],
    (p) => [p.x + p.rx * halfW, p.y - 0.34 * p.outsideBlend, p.z + p.rz * halfW]
  );

  const bypassGeo = trackGeo(new THREE.BufferGeometry());
  bypassGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  bypassGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  bypassGeo.setIndex(idx);
  bypassGeo.computeVertexNormals();
  const bypassMesh = new THREE.Mesh(bypassGeo, mats.bypassAsphalt);
  bypassMesh.receiveShadow = true;
  group.add(bypassMesh);

  // Smooth double-yellow temporary centerline (matches main road centerline seamlessly at u = 0)
  for (const lineOff of [-0.11, 0.11]) {
    const clPos: number[] = [];
    const clIdx: number[] = [];
    for (let i = 0; i < centerPts.length; i++) {
      const p = centerPts[i];
      const ly = p.y + 0.012 * p.outsideBlend + 0.018;
      clPos.push(
        p.x + p.rx * (lineOff - 0.055),
        ly,
        p.z + p.rz * (lineOff - 0.055),
        p.x + p.rx * (lineOff + 0.055),
        ly,
        p.z + p.rz * (lineOff + 0.055)
      );
    }
    for (let i = 0; i < centerPts.length - 1; i++) {
      const i0 = i * 2;
      clIdx.push(i0, i0 + 1, i0 + 2, i0 + 1, i0 + 3, i0 + 2);
    }
    const clGeo = trackGeo(new THREE.BufferGeometry());
    clGeo.setAttribute('position', new THREE.Float32BufferAttribute(clPos, 3));
    clGeo.setIndex(clIdx);
    clGeo.computeVertexNormals();
    group.add(new THREE.Mesh(clGeo, mats.yellowLineMat));
  }

  // Crisp white solid edge lines along both sides of the curved detour bypass
  for (const edgeSign of [-1, 1]) {
    const elPos: number[] = [];
    const elIdx: number[] = [];
    const eOff = edgeSign * (halfW - 0.18);
    for (let i = 0; i < centerPts.length; i++) {
      const p = centerPts[i];
      const ly = p.y + 0.012 * p.outsideBlend + 0.018;
      elPos.push(
        p.x + p.rx * (eOff - 0.06),
        ly,
        p.z + p.rz * (eOff - 0.06),
        p.x + p.rx * (eOff + 0.06),
        ly,
        p.z + p.rz * (eOff + 0.06)
      );
    }
    for (let i = 0; i < centerPts.length - 1; i++) {
      const i0 = i * 2;
      elIdx.push(i0, i0 + 1, i0 + 2, i0 + 1, i0 + 3, i0 + 2);
    }
    const elGeo = trackGeo(new THREE.BufferGeometry());
    elGeo.setAttribute('position', new THREE.Float32BufferAttribute(elPos, 3));
    elGeo.setIndex(elIdx);
    elGeo.computeVertexNormals();
    group.add(new THREE.Mesh(elGeo, mats.postWhiteMat));
  }

  // Directional two-way flow arrows along the curved bypass
  const arrowGeo = trackGeo(new THREE.PlaneGeometry(1.3, 2.9));
  arrowGeo.rotateX(-Math.PI / 2);
  const arrowStep = spec.id === 'bridge4' ? 18 : 16;
  for (let i = 10; i < centerPts.length - 9; i += arrowStep) {
    const p = centerPts[i];
    const yaw = Math.atan2(p.fx, p.fz);
    const ay = p.y + 0.012 * p.outsideBlend + 0.026;
    // Southbound (+fwd) lane
    const m1 = new THREE.Mesh(arrowGeo, mats.arrowMat);
    m1.position.set(p.x + p.rx * 1.65, ay, p.z + p.rz * 1.65);
    m1.rotation.y = yaw + Math.PI;
    group.add(m1);
    // Northbound (-fwd) lane
    const m2 = new THREE.Mesh(arrowGeo, mats.arrowMat);
    m2.position.set(p.x - p.rx * 1.65, ay, p.z - p.rz * 1.65);
    m2.rotation.y = yaw;
    group.add(m2);
  }

  // 3. Precast Concrete Jersey Barriers strictly outside the main road edge (smooth ramp clearance)
  for (const edgeSign of [-1, 1]) {
    const minU = edgeSign === -1 ? 9.8 : 4.6;
    const edgePts = centerPts
      .filter((p) => p.u > minU)
      .map((p) => ({
        x: p.x + p.rx * (edgeSign * (halfW + 0.34)),
        y: p.y + 0.012 * p.outsideBlend,
        z: p.z + p.rz * (edgeSign * (halfW + 0.34)),
        rx: p.rx,
        rz: p.rz,
        dist: p.dist,
      }));
    const bGeo = buildJerseyBarrierFromSamples(edgePts);
    if (bGeo) {
      group.add(new THREE.Mesh(trackGeo(bGeo), mats.barrierMat));
    }
  }

  // 4. Reflective Delineator Posts (反光導標 @2.5m) along outer bypass curve + channelizing ramp edges
  const postPts = centerPts.filter((p, idxP) => p.u > 2.2 && idxP % 3 === 0);
  if (postPts.length > 0) {
    const postGeo = trackGeo(new THREE.CylinderGeometry(0.045, 0.05, 0.85, 6));
    const bandGeo = trackGeo(new THREE.CylinderGeometry(0.052, 0.052, 0.2, 6));
    const postInst = new THREE.InstancedMesh(postGeo, mats.postRedMat, postPts.length);
    const bandInst = new THREE.InstancedMesh(bandGeo, mats.postWhiteMat, postPts.length);
    const dummy = new THREE.Object3D();
    postPts.forEach((p, k) => {
      const ox = p.x + p.rx * (halfW + 0.14);
      const oz = p.z + p.rz * (halfW + 0.14);
      dummy.position.set(ox, p.y + 0.44, oz);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      postInst.setMatrixAt(k, dummy.matrix);
      dummy.position.set(ox, p.y + 0.64, oz);
      dummy.updateMatrix();
      bandInst.setMatrixAt(k, dummy.matrix);
    });
    postInst.instanceMatrix.needsUpdate = true;
    bandInst.instanceMatrix.needsUpdate = true;
    group.add(postInst, bandInst);
  }

  // 5. 3D Temporary Steel Bailey Bridge (施工中臨時鋼便橋 L=6.5m × W=6.0m) over the canal!
  const midSample = sampleRoadGeometry(spec.bridgeCenterCh);
  const bridgeGroup = new THREE.Group();
  const bx = midSample.localX + midSample.rightDirX * spec.detourPeakU;
  const bz = midSample.localZ + midSample.rightDirZ * spec.detourPeakU;
  const bYaw = Math.atan2(midSample.fwdX, midSample.fwdZ);
  bridgeGroup.position.set(bx, bridgeRefElev + 0.08, bz);
  bridgeGroup.rotation.y = bYaw;

  // Steel ribbed deck plate (exact CAD W=6.0m clear / 6.3m overall, L=8.2m spanning canal cleanly)
  const deckL = Math.max(8.0, spec.steelBridgeLength + 1.5);
  const deckW = spec.steelBridgeWidth + 0.35;
  const deckMesh = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(deckW, 0.26, deckL)), mats.steelDeck);
  deckMesh.position.y = -0.02;
  deckMesh.castShadow = true;
  deckMesh.receiveShadow = true;
  bridgeGroup.add(deckMesh);

  // 4 Longitudinal Steel H-Beam Main Girders beneath deck
  const girderGeo = trackGeo(new THREE.BoxGeometry(0.28, 0.65, deckL + 0.8));
  for (const gx of [-deckW / 2 + 0.4, -deckW / 6, deckW / 6, deckW / 2 - 0.4]) {
    const g = new THREE.Mesh(girderGeo, mats.steelGirder);
    g.position.set(gx, -0.45, 0);
    bridgeGroup.add(g);
  }

  // Twin concrete bridge abutments on both banks of the canal
  const abutGeo = trackGeo(new THREE.BoxGeometry(deckW + 0.8, 2.2, 1.3));
  for (const az of [-deckL / 2 - 0.35, deckL / 2 + 0.35]) {
    const abut = new THREE.Mesh(abutGeo, mats.concrete);
    abut.position.set(0, -1.1, az);
    bridgeGroup.add(abut);
  }

  // Heavy steel Bailey side safety guardrails (red-white high-visibility) on both sides
  const railBarGeo = trackGeo(new THREE.BoxGeometry(0.14, 0.14, deckL));
  const railPostGeo = trackGeo(new THREE.BoxGeometry(0.12, 1.15, 0.12));
  for (const sideX of [-deckW / 2 + 0.1, deckW / 2 - 0.1]) {
    for (const ry of [0.52, 1.04]) {
      const bar = new THREE.Mesh(railBarGeo, mats.guardrailRed);
      bar.position.set(sideX, ry, 0);
      bridgeGroup.add(bar);
    }
    for (let pz = -deckL / 2 + 0.4; pz <= deckL / 2 - 0.3; pz += 1.55) {
      const post = new THREE.Mesh(railPostGeo, mats.steelGirder);
      post.position.set(sideX, 0.58, pz);
      bridgeGroup.add(post);
    }
  }
  group.add(bridgeGroup);

  // 6. Enclosed Main-Road Bridge Rebuild Zone (主線橋梁全幅封閉拓寬區) + End Fences
  const enclosedHatch = trackGeo(
    buildRoadZoneRibbon(spec.workStartCh, spec.workEndCh, -7.2, 6.8, 0.08, vExag, 3, 4)
  );
  group.add(new THREE.Mesh(enclosedHatch, mats.bridgeHatchMat));

  // Transverse end fences closing North & South ends of the main bridge rebuild zone (clearing West bypass!)
  for (const endCh of [spec.workStartCh, spec.workEndCh]) {
    const s = sampleRoadGeometry(endCh);
    const y = (s.designElev - BASE_ELEV_REF) * vExag + 1.24;
    const endWall = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(14.0, 2.4, 0.16)), mats.fenceMat);
    endWall.position.set(s.localX - s.rightDirX * 0.2, y, s.localZ - s.rightDirZ * 0.2);
    endWall.rotation.y = Math.atan2(s.fwdX, s.fwdZ);
    group.add(endWall);
  }

  // 7. Temporary Checkered Steel Cover Plates sitting cleanly flush atop the ramp ditch crossing
  for (const sp of spec.steelPlateZones) {
    const spGeo = trackGeo(
      buildRoadZoneRibbon(sp.startCh, sp.endCh, sp.uStart, sp.uEnd, 0.048, vExag, 2, 2.5)
    );
    group.add(new THREE.Mesh(spGeo, mats.steelPlateMat));
  }

  return group;
}

/**
 * Builds the complete 3D Two-Stage Half-Width Construction & Traffic Maintenance layer
 * strictly matching the user's 15 official CAD sheets (M-3-01~13, M-4-01, M-4-02).
 */
export function buildConstructionPhasingScene(
  stage: ConstructionStageId,
  enabledSegments: Record<TrafficSegmentId, boolean>,
  renderer: THREE.WebGLRenderer,
  vExag: number
): ConstructionPhasingAssets {
  const root = new THREE.Group();
  root.name = `ConstructionPhasing_${stage}`;

  const localGeos: THREE.BufferGeometry[] = [];
  const localMats: THREE.Material[] = [];
  const localTexs: THREE.Texture[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    localGeos.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    localMats.push(m);
    return m;
  };
  const trackTex = <T extends THREE.Texture>(t: T): T => {
    localTexs.push(t);
    return t;
  };

  if (stage === 'completed') {
    return { root, dispose: () => {} };
  }

  // Shared Procedural Textures & Materials
  const hatchTex = trackTex(
    createWorkZoneHatchTexture(stage === 'bridge_detour' ? 'bridge' : stage, renderer)
  );
  const hatchMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: hatchTex,
      transparent: true,
      roughness: 0.78,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    })
  );

  const bridgeHatchTex = trackTex(createWorkZoneHatchTexture('bridge', renderer));
  const bridgeHatchMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: bridgeHatchTex,
      transparent: true,
      roughness: 0.78,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    })
  );

  const fenceTex = trackTex(createTypeAFenceTexture(renderer));
  const fenceMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: fenceTex,
      roughness: 0.52,
      metalness: 0.32,
      side: THREE.DoubleSide,
    })
  );

  const barrierTex = trackTex(createJerseyBarrierTexture(renderer));
  const barrierMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: barrierTex,
      roughness: 0.85,
      metalness: 0.04,
    })
  );

  const steelPlateTex = trackTex(createSteelPlateTexture(renderer));
  const steelPlateMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: steelPlateTex,
      roughness: 0.45,
      metalness: 0.65,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    })
  );

  const arrowTex = trackTex(createFlowArrowTexture(renderer));
  const arrowMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: arrowTex,
      transparent: true,
      alphaTest: 0.1,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -4,
    })
  );

  const yellowLineMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xfacc15,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    })
  );

  const trenchMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x785a3c,
      roughness: 0.95,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    })
  );
  const conduitMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x0284c7,
      roughness: 0.42,
      metalness: 0.15,
    })
  );

  const bypassAsphaltMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x3f4752,
      roughness: 0.9,
      metalness: 0.04,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );
  const steelDeckMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: steelPlateTex,
      color: 0x94a3b8,
      roughness: 0.42,
      metalness: 0.72,
    })
  );
  const steelGirderMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x334155,
      roughness: 0.48,
      metalness: 0.78,
    })
  );
  const guardrailRedMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xea580c,
      roughness: 0.42,
      metalness: 0.25,
    })
  );
  const concreteMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xcbd5e1,
      roughness: 0.88,
    })
  );
  const postRedMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.4 })
  );
  const postWhiteMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xe2e8f0,
      emissiveIntensity: 0.35,
      roughness: 0.25,
    })
  );

  // Intersection gap intervals so construction fences break cleanly at side roads
  const leftGaps = getCrossRoadGapIntervals('left', 0.35);
  const rightGaps = getCrossRoadGapIntervals('right', 0.35);

  const fenceGeos: THREE.BufferGeometry[] = [];
  const barrierGeos: THREE.BufferGeometry[] = [];
  const hatchGeos: THREE.BufferGeometry[] = [];
  const steelPlateGeos: THREE.BufferGeometry[] = [];
  const trenchGeos: THREE.BufferGeometry[] = [];
  const yellowGeos: THREE.BufferGeometry[] = [];
  const conePositions: Array<{ x: number; y: number; z: number }> = [];
  const arrowPlacements: Array<{ x: number; y: number; z: number; yaw: number }> = [];

  if (stage === 'stage1' || stage === 'stage2') {
    for (const seg of TRAFFIC_MAINTENANCE_SEGMENTS) {
      if (!enabledSegments[seg.id]) continue;

      // Segment 5 (Bridge #4) uses the full west-side steel detour bridge in BOTH Stage 1 & Stage 2!
      if (seg.hasBridgeDetour === 'bridge4') {
        const b4 = BRIDGE_DETOUR_SPECS.find((b) => b.id === 'bridge4');
        if (b4) {
          root.add(
            buildBridgeDetourUnit(
              b4,
              vExag,
              {
                bypassAsphalt: bypassAsphaltMat,
                steelDeck: steelDeckMat,
                steelGirder: steelGirderMat,
                guardrailRed: guardrailRedMat,
                concrete: concreteMat,
                barrierMat,
                fenceMat,
                bridgeHatchMat,
                steelPlateMat,
                yellowLineMat,
                arrowMat,
                postWhiteMat,
                postRedMat,
              },
              trackGeo
            )
          );
        }
      }

      const plan = stage === 'stage1' ? seg.stage1 : seg.stage2;
      for (const z of plan.subZones) {
        // Skip the enclosed Bridge #4 span itself because buildBridgeDetourUnit already rendered it
        if (z.fenceSide === 'both') continue;

        const isLeftWork = z.fenceSide === 'right'; // Fence faces right -> work zone is on left!
        const gaps = isLeftWork ? leftGaps : rightGaps;
        const spans = splitExcluding(z.startCh, z.endCh, gaps, 2.0);

        for (const [sCh, eCh] of spans) {
          // 1. Work-Zone Hatched Ground Overlay
          hatchGeos.push(
            buildRoadZoneRibbon(sCh, eCh, z.workUStart, z.workUEnd, 0.055, vExag, 4, 4.5)
          );

          // 2. Stage 2 Cable Duct Excavation Trench & Twin Conduit Banks inside the work zone!
          if (z.hasCableDuctWork) {
            const ductCenterU = isLeftWork ? z.workUStart + 2.9 : z.workUEnd - 2.9;
            trenchGeos.push(
              buildRoadZoneRibbon(sCh, eCh, ductCenterU - 0.9, ductCenterU + 0.9, 0.068, vExag, 4, 4)
            );
            // Exposed blue PVC E/T conduit pipe lines inside the trench
            const pipeSegs = Math.max(2, Math.ceil((eCh - sCh) / 6));
            for (const pOff of [-0.32, 0.32]) {
              const curvePts: THREE.Vector3[] = [];
              for (let k = 0; k <= pipeSegs; k++) {
                const ch = sCh + ((eCh - sCh) * k) / pipeSegs;
                const rs = sampleRoadGeometry(ch);
                const u = ductCenterU + pOff;
                curvePts.push(
                  new THREE.Vector3(
                    rs.localX + rs.rightDirX * u,
                    sampleFlushElev(ch, u, vExag) + 0.14,
                    rs.localZ + rs.rightDirZ * u
                  )
                );
              }
              const tube = trackGeo(
                new THREE.TubeGeometry(new THREE.CatmullRomCurve3(curvePts), pipeSegs * 2, 0.08, 6, false)
              );
              root.add(new THREE.Mesh(tube, conduitMat));
            }
          }

          // 3. Type-A Corrugated Construction Fence (H=2.4m) + Precast Concrete Jersey Barrier
          const fenceU = isLeftWork ? z.workUEnd : z.workUStart;
          const barrierU = isLeftWork ? fenceU + 0.36 : fenceU - 0.36;
          fenceGeos.push(buildFenceWallRibbon(sCh, eCh, fenceU, 2.4, vExag, 4));
          const bGeo = buildRoadJerseyBarrier(sCh, eCh, barrierU, vExag, 4);
          if (bGeo) barrierGeos.push(bGeo);

          // 4. Outer-edge traffic cones along building/driveway frontage
          const coneU = isLeftWork ? z.workUStart + 0.25 : z.workUEnd - 0.25;
          for (let ch = sCh + 2; ch <= eCh - 2; ch += 8) {
            const rs = sampleRoadGeometry(ch);
            conePositions.push({
              x: rs.localX + rs.rightDirX * coneU,
              y: sampleFlushElev(ch, coneU, vExag) + 0.02,
              z: rs.localZ + rs.rightDirZ * coneU,
            });
          }
        }

        // 5. Temporary Checkered Steel Cover Plates protecting Stage-1 new ditch covers
        if (z.steelPlate) {
          const spGaps = z.steelPlate.uStart < 0 ? leftGaps : rightGaps;
          const spEndCh =
            seg.id === 'seg4' ? Math.min(z.endCh, 2302) : z.endCh; // Seg 4 steel plate is 2k+260~2k+300
          const spStartCh =
            seg.id === 'seg2' && z.steelPlate.uStart > 0 ? 2140 : z.startCh;
          const spEnd2 =
            seg.id === 'seg2' && z.steelPlate.uStart > 0 ? 2164 : spEndCh;

          for (const [sCh, eCh] of splitExcluding(spStartCh, spEnd2, spGaps, 2.0)) {
            steelPlateGeos.push(
              buildRoadZoneRibbon(
                sCh,
                eCh,
                z.steelPlate.uStart,
                z.steelPlate.uEnd,
                0.065,
                vExag,
                4,
                2.5
              )
            );
          }
        }

        // 6. Temporary Live Two-Way Traffic Lane Centerline & Directional Flow Arrows
        const laneMidU = (z.laneUStart + z.laneUEnd) / 2;
        const laneHalf = Math.max(1.2, (z.laneUEnd - z.laneUStart) / 4);
        yellowGeos.push(
          buildRoadZoneRibbon(z.startCh, z.endCh, laneMidU - 0.09, laneMidU + 0.09, 0.058, vExag, 6, 8)
        );
        for (let ch = z.startCh + 12; ch <= z.endCh - 10; ch += 28) {
          const rs = sampleRoadGeometry(ch);
          const yaw = Math.atan2(rs.fwdX, rs.fwdZ);
          // Southbound (+fwd) arrow on right half of open lane
          const uS = laneMidU + laneHalf;
          arrowPlacements.push({
            x: rs.localX + rs.rightDirX * uS,
            y: sampleFlushElev(ch, uS, vExag) + 0.068,
            z: rs.localZ + rs.rightDirZ * uS,
            yaw: yaw + Math.PI,
          });
          // Northbound (-fwd) arrow on left half of open lane
          const uN = laneMidU - laneHalf;
          arrowPlacements.push({
            x: rs.localX + rs.rightDirX * uN,
            y: sampleFlushElev(ch, uN, vExag) + 0.068,
            z: rs.localZ + rs.rightDirZ * uN,
            yaw,
          });
        }
      }
    }
  } else if (stage === 'bridge_detour') {
    for (const spec of BRIDGE_DETOUR_SPECS) {
      if (!enabledSegments[spec.segmentId]) continue;
      root.add(
        buildBridgeDetourUnit(
          spec,
          vExag,
          {
            bypassAsphalt: bypassAsphaltMat,
            steelDeck: steelDeckMat,
            steelGirder: steelGirderMat,
            guardrailRed: guardrailRedMat,
            concrete: concreteMat,
            barrierMat,
            fenceMat,
            bridgeHatchMat,
            steelPlateMat,
            yellowLineMat,
            arrowMat,
            postWhiteMat,
            postRedMat,
          },
          trackGeo
        )
      );
    }
  }

  // Merge batched geometries into minimal draw calls
  const addMerged = (geos: THREE.BufferGeometry[], mat: THREE.Material, castShadow = false) => {
    if (geos.length === 0) return;
    const merged = mergeGeometries(geos, false);
    geos.forEach((g) => g.dispose());
    const mesh = new THREE.Mesh(trackGeo(merged), mat);
    mesh.castShadow = castShadow;
    mesh.receiveShadow = true;
    root.add(mesh);
  };

  addMerged(hatchGeos, hatchMat, false);
  addMerged(trenchGeos, trenchMat, false);
  addMerged(steelPlateGeos, steelPlateMat, false);
  addMerged(yellowGeos, yellowLineMat, false);
  addMerged(fenceGeos, fenceMat, true);
  addMerged(barrierGeos, barrierMat, true);

  // Instanced Live Traffic Flow Arrows
  if (arrowPlacements.length > 0) {
    const aGeo = trackGeo(new THREE.PlaneGeometry(1.35, 3.2));
    aGeo.rotateX(-Math.PI / 2);
    const aInst = new THREE.InstancedMesh(aGeo, arrowMat, arrowPlacements.length);
    const dummy = new THREE.Object3D();
    arrowPlacements.forEach((p, idx) => {
      dummy.position.set(p.x, p.y, p.z);
      dummy.rotation.set(0, p.yaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      aInst.setMatrixAt(idx, dummy.matrix);
    });
    aInst.instanceMatrix.needsUpdate = true;
    aInst.computeBoundingSphere();
    root.add(aInst);
  }

  // Instanced Reflective Orange-White Traffic Cones (交通錐)
  if (conePositions.length > 0) {
    const coneBodyGeo = trackGeo(new THREE.ConeGeometry(0.18, 0.7, 8));
    const coneBaseGeo = trackGeo(new THREE.BoxGeometry(0.36, 0.05, 0.36));
    const coneBandGeo = trackGeo(new THREE.CylinderGeometry(0.085, 0.125, 0.16, 8));
    const coneBaseMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.85 }));

    const bodyInst = new THREE.InstancedMesh(coneBodyGeo, postRedMat, conePositions.length);
    const baseInst = new THREE.InstancedMesh(coneBaseGeo, coneBaseMat, conePositions.length);
    const bandInst = new THREE.InstancedMesh(coneBandGeo, postWhiteMat, conePositions.length);
    const dummy = new THREE.Object3D();

    conePositions.forEach((p, idx) => {
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.position.set(p.x, p.y + 0.36, p.z);
      dummy.updateMatrix();
      bodyInst.setMatrixAt(idx, dummy.matrix);
      dummy.position.set(p.x, p.y + 0.025, p.z);
      dummy.updateMatrix();
      baseInst.setMatrixAt(idx, dummy.matrix);
      dummy.position.set(p.x, p.y + 0.44, p.z);
      dummy.updateMatrix();
      bandInst.setMatrixAt(idx, dummy.matrix);
    });

    [bodyInst, baseInst, bandInst].forEach((inst) => {
      inst.instanceMatrix.needsUpdate = true;
      inst.computeBoundingSphere();
      root.add(inst);
    });
  }

  return {
    root,
    dispose: () => {
      localGeos.forEach((g) => g.dispose());
      localMats.forEach((m) => m.dispose());
      localTexs.forEach((t) => t.dispose());
    },
  };
}
