import * as THREE from 'three';
import { BASE_ELEV_REF } from '../data/roadProjectData';
import {
  CROSS_ROAD_BRANCHES,
  getCrossRoadGapIntervals,
  type CrossRoadBranch,
} from '../data/crossRoadsData';
import {
  CENTER_CHANNELIZATION_SPANS,
  DOUBLE_YELLOW_SPANS,
  FLEXIBLE_BOLLARD_RUNS,
  GREEN_WALKWAY_SPANS,
  MAIN_ROAD_CROSSWALKS,
  MOTO_PARKING_BAYS,
  PAVEMENT_SYMBOLS,
  RED_CURB_SPANS,
  SPEED_REDUCTION_RUNS,
  WHITE_CORNER_CHANNEL_SPANS,
  sampleRoadGeometry,
  type PavementSymbolItem,
  type TrafficSignItem,
  type TrafficSignKind,
} from '../data/roadMarkingsData';

export interface RoadMarkingsAssets {
  root: THREE.Group;
  clickables: THREE.Object3D[];
  dispose: () => void;
}

/** Build a terrain-following flat ribbon mesh with arbitrary smooth lateral taper uLeft(t), uRight(t) */
function buildTaperedSurfaceRibbonGeometry(
  startCh: number,
  endCh: number,
  uLeftAt: (t: number) => number,
  uRightAt: (t: number) => number,
  yLift: number,
  vExag: number,
  stepMeters = 2,
  uvMetersPerTile = 4,
  flushCarriageway = false
): THREE.BufferGeometry {
  const len = Math.max(0.5, endCh - startCh);
  const segs = Math.max(1, Math.ceil(len / stepMeters));
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const ch = startCh + len * t;
    const s = sampleRoadGeometry(ch);
    const v = (ch - startCh) / uvMetersPerTile;
    const uL = uLeftAt(t);
    const uR = uRightAt(t);
    const uElevL = flushCarriageway ? Math.max(-5.75, Math.min(6.35, uL)) : uL;
    const uElevR = flushCarriageway ? Math.max(-5.75, Math.min(6.35, uR)) : uR;

    const xL = s.localX + s.rightDirX * uL;
    const zL = s.localZ + s.rightDirZ * uL;
    const yL = (s.surfaceElevAtOffset(uElevL) - BASE_ELEV_REF) * vExag + yLift;

    const xR = s.localX + s.rightDirX * uR;
    const zR = s.localZ + s.rightDirZ * uR;
    const yR = (s.surfaceElevAtOffset(uElevR) - BASE_ELEV_REF) * vExag + yLift;

    positions.push(xL, yL, zL, xR, yR, zR);
    uvs.push(0, v, 1, v);
  }

  for (let i = 0; i < segs; i++) {
    const i0 = i * 2;
    const i1 = i0 + 1;
    const i2 = i0 + 2;
    const i3 = i0 + 3;
    indices.push(i0, i1, i2, i1, i3, i2);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/** Build a terrain-following flat ribbon mesh hugging the exact superelevated AC surface */
function buildSurfaceRibbonGeometry(
  startCh: number,
  endCh: number,
  uLeft: number,
  uRight: number,
  yLift: number,
  vExag: number,
  stepMeters = 4,
  uvMetersPerTile = 4,
  flushCarriageway = false
): THREE.BufferGeometry {
  return buildTaperedSurfaceRibbonGeometry(
    startCh,
    endCh,
    () => uLeft,
    () => uRight,
    yLift,
    vExag,
    stepMeters,
    uvMetersPerTile,
    flushCarriageway
  );
}

/** Subtracts exclusion intervals (intersections & crosswalks) from a [startCh, endCh] span */
function splitSpanExcludingIntervals(
  startCh: number,
  endCh: number,
  exclusions: Array<[number, number]>,
  minLen = 1.0
): Array<[number, number]> {
  let parts: Array<[number, number]> = [[startCh, endCh]];
  for (const [exStart, exEnd] of exclusions) {
    const next: Array<[number, number]> = [];
    for (const [a, b] of parts) {
      if (exEnd <= a || exStart >= b) {
        next.push([a, b]);
      } else {
        if (exStart > a) next.push([a, exStart]);
        if (exEnd < b) next.push([exEnd, b]);
      }
    }
    parts = next;
  }
  return parts.filter(([a, b]) => b - a >= minLen);
}

/** Samples exact world point, tangent, elevation, and flared half-width at distance `targetDist` along a cross-road branch */
function sampleBranchAtDist(
  branch: CrossRoadBranch,
  targetDist: number
): { x: number; z: number; elev: number; fx: number; fz: number; rx: number; rz: number; halfW: number } | null {
  const pts = branch.points;
  if (pts.length < 2) return null;
  let accum = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    const segLen = Math.hypot(b.x - a.x, b.z - a.z);
    if (segLen < 0.01) continue;
    if (accum + segLen >= targetDist || i === pts.length - 2) {
      const t = Math.max(0, Math.min(1, (targetDist - accum) / segLen));
      const fx = (b.x - a.x) / segLen;
      const fz = (b.z - a.z) / segLen;
      const rx = -fz;
      const rz = fx;
      let flare = 0;
      if (branch.flareExtra > 0 && branch.flareLength > 0) {
        const flareStart = branch.side === 'terminal' ? 4.0 : 5.2;
        if (targetDist <= flareStart) {
          flare = branch.flareExtra;
        } else if (targetDist < flareStart + branch.flareLength) {
          const ft = (targetDist - flareStart) / branch.flareLength;
          flare = branch.flareExtra * (1 - ft) * (1 - ft);
        }
      }
      return {
        x: a.x + (b.x - a.x) * t,
        z: a.z + (b.z - a.z) * t,
        elev: a.elev + (b.elev - a.elev) * t,
        fx,
        fz,
        rx,
        rz,
        halfW: branch.width / 2 + flare,
      };
    }
    accum += segLen;
  }
  return null;
}

/** Procedural ⑦ Yellow Hatched Channelization Texture (槽化線 - 黃) */
function createChannelizationTexture(renderer: THREE.WebGLRenderer): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 512);

  // Outer 15cm yellow solid borders
  ctx.fillStyle = '#facc15';
  ctx.fillRect(8, 0, 26, 512);
  ctx.fillRect(222, 0, 26, 512);

  // 45° diagonal yellow hatching stripes (20cm stripe / 30cm gap ratio)
  ctx.save();
  ctx.beginPath();
  ctx.rect(34, 0, 188, 512);
  ctx.clip();
  ctx.fillStyle = '#facc15';
  for (let y = -256; y < 768; y += 92) {
    ctx.beginPath();
    ctx.moveTo(24, y);
    ctx.lineTo(232, y + 145);
    ctx.lineTo(232, y + 185);
    ctx.lineTo(24, y + 40);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  return tex;
}

/** Procedural ⑧ Green Cold-Plastic Anti-Skid Marked Sidewalk Texture (標線型人行道) */
function createGreenWalkwayTexture(renderer: THREE.WebGLRenderer): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  // Rich anti-skid Taoyuan green walkway resin
  ctx.fillStyle = '#1b8a4b';
  ctx.fillRect(0, 0, 256, 512);

  // Subtle aggregate texture speckle
  for (let i = 0; i < 2400; i++) {
    const x = (i * 73) % 256;
    const y = (i * 151) % 512;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.07)';
    ctx.fillRect(x, y, 2, 2);
  }

  // 10cm white thermoplastic borders on both inner & outer edges
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, 16, 512);
  ctx.fillRect(240, 0, 16, 512);

  // Painted white pedestrian icon + "人行道" legend (Sheet T-2-03)
  ctx.save();
  ctx.fillStyle = 'rgba(248, 250, 252, 0.92)';
  ctx.font = 'bold 46px "Noto Sans TC", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('人', 128, 120);
  ctx.fillText('行', 128, 178);
  ctx.fillText('道', 128, 236);

  // Simplified adult + child white walking icon
  ctx.beginPath();
  ctx.arc(114, 330, 11, 0, Math.PI * 2);
  ctx.arc(146, 352, 8, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillRect(104, 344, 20, 34);
  ctx.fillRect(106, 378, 7, 26);
  ctx.fillRect(117, 378, 7, 26);
  ctx.fillRect(139, 362, 14, 24);
  ctx.fillRect(140, 386, 5, 18);
  ctx.fillRect(147, 386, 5, 18);
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  return tex;
}

/** Procedural Motorcycle Parking Bays Texture (機車停車格 — angled 10cm white bay dividers per Plans 1–9) */
function createMotoParkingTexture(renderer: THREE.WebGLRenderer): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 128);

  // Outer longitudinal white borders
  ctx.fillStyle = 'rgba(248, 250, 252, 0.95)';
  ctx.fillRect(0, 0, 14, 128);
  ctx.fillRect(242, 0, 14, 128);

  // Diagonal stall divider matching CAD angled motorcycle bay markings
  ctx.strokeStyle = 'rgba(248, 250, 252, 0.95)';
  ctx.lineWidth = 14;
  ctx.beginPath();
  ctx.moveTo(8, 20);
  ctx.lineTo(248, 108);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  return tex;
}

/** Procedural ⑦ White Corner Channelization Texture (白色槽化線 — 45° diagonal white stripes + solid border) */
function createWhiteChannelTexture(renderer: THREE.WebGLRenderer): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 512);

  // Solid 15cm white perimeter borders
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(6, 0, 24, 512);
  ctx.fillRect(226, 0, 24, 512);

  // 45° diagonal white hatching stripes
  ctx.save();
  ctx.beginPath();
  ctx.rect(30, 0, 196, 512);
  ctx.clip();
  ctx.fillStyle = '#f8fafc';
  for (let y = -256; y < 768; y += 84) {
    ctx.beginPath();
    ctx.moveTo(20, y);
    ctx.lineTo(236, y + 145);
    ctx.lineTo(236, y + 184);
    ctx.lineTo(20, y + 39);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  return tex;
}

/** Procedural ⑩ Broken White Crossing Guide Line Texture (0.5m white dash / 0.5m gap per Plans 1–10) */
function createBrokenGuideTexture(renderer: THREE.WebGLRenderer): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 64, 128);
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(6, 0, 52, 64);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
  return tex;
}

/** Procedural ⑪ Side-Road White "停" Pavement Legend Texture */
function createSideStopLegendTexture(renderer: THREE.WebGLRenderer): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 256);
  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 190px "Noto Sans TC", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('停', 128, 134);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
  return tex;
}

/** Procedural ② Double Yellow Centerline Texture */
function createDoubleYellowTexture(renderer: THREE.WebGLRenderer): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 128, 128);
  ctx.fillStyle = '#facc15';
  ctx.fillRect(16, 0, 34, 128);
  ctx.fillRect(78, 0, 34, 128);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
  return tex;
}

/** Procedural ② Double White Solid Lane Barrier Texture (雙白實線 禁止變換車道線 24.9m*2) */
function createDoubleWhiteTexture(renderer: THREE.WebGLRenderer): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 128, 128);
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(14, 0, 36, 128);
  ctx.fillRect(78, 0, 36, 128);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  return tex;
}

/** Procedural ⑳ Bicycle Crossing Lane Texture (自行車道 14.8m 雙白線 + 自行車圖示) */
function createBikeCrossingTexture(renderer: THREE.WebGLRenderer): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 1024, 256);

  // Two parallel 15cm white boundary lines along the crossing corridor
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 8, 1024, 22);
  ctx.fillRect(0, 226, 1024, 22);

  // Draw two clean white bicycle icons matching T-1-05 Plan (10)
  const drawBikeIcon = (cx: number, cy: number) => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.strokeStyle = '#f8fafc';
    ctx.fillStyle = '#f8fafc';
    ctx.lineWidth = 10;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    // Rear & front wheels
    ctx.beginPath();
    ctx.arc(-44, 24, 26, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(44, 24, 26, 0, Math.PI * 2);
    ctx.stroke();
    // Diamond frame
    ctx.beginPath();
    ctx.moveTo(-44, 24);
    ctx.lineTo(-4, 24);
    ctx.lineTo(26, -18);
    ctx.lineTo(-22, -18);
    ctx.closePath();
    ctx.stroke();
    // Fork + handlebar
    ctx.beginPath();
    ctx.moveTo(44, 24);
    ctx.lineTo(22, -34);
    ctx.lineTo(42, -38);
    ctx.stroke();
    // Seat post + saddle
    ctx.beginPath();
    ctx.moveTo(-4, 24);
    ctx.lineTo(-26, -34);
    ctx.moveTo(-40, -34);
    ctx.lineTo(-12, -34);
    ctx.stroke();
    ctx.restore();
  };

  drawBikeIcon(210, 128);
  drawBikeIcon(814, 128);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  return tex;
}

/** Procedural ㉑ Dashed Lane Line Texture (4m white / 6m gap) */
function createDashedLaneTexture(renderer: THREE.WebGLRenderer): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 64, 256);
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(8, 0, 48, 102);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
  return tex;
}

/** Procedural Pavement Symbol Texture (arrows, T/+ junctions, "50", bus bay, moto waiting zone, yellow grid) */
function createPavementSymbolTexture(
  kind: PavementSymbolItem['kind'],
  renderer: THREE.WebGLRenderer
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 512);

  ctx.fillStyle = '#f8fafc';
  ctx.strokeStyle = '#f8fafc';

  if (kind === 'arrow_straight') {
    // 5m straight thermoplastic arrow pointing toward -Y (top of canvas)
    ctx.beginPath();
    ctx.moveTo(128, 28);
    ctx.lineTo(186, 210);
    ctx.lineTo(150, 194);
    ctx.lineTo(150, 484);
    ctx.lineTo(106, 484);
    ctx.lineTo(106, 194);
    ctx.lineTo(70, 210);
    ctx.closePath();
    ctx.fill();
  } else if (kind === 'arrow_left') {
    // Curved left-turn arrow (pointing left)
    ctx.fillRect(142, 230, 44, 254);
    ctx.beginPath();
    ctx.moveTo(46, 146);
    ctx.lineTo(132, 72);
    ctx.lineTo(126, 122);
    ctx.quadraticCurveTo(186, 128, 186, 235);
    ctx.lineTo(142, 235);
    ctx.quadraticCurveTo(142, 168, 122, 168);
    ctx.lineTo(132, 218);
    ctx.closePath();
    ctx.fill();
  } else if (kind === 'arrow_right') {
    // Curved right-turn arrow (exact mirror of arrow_left, pointing right)
    ctx.fillRect(70, 230, 44, 254);
    ctx.beginPath();
    ctx.moveTo(210, 146);
    ctx.lineTo(124, 72);
    ctx.lineTo(130, 122);
    ctx.quadraticCurveTo(70, 128, 70, 235);
    ctx.lineTo(114, 235);
    ctx.quadraticCurveTo(114, 168, 134, 168);
    ctx.lineTo(124, 218);
    ctx.closePath();
    ctx.fill();
  } else if (kind === 'arrow_all') {
    // 3-way straight + left + right arrow (Plan 9: 2k+830 ⑫ 計1個)
    ctx.beginPath();
    ctx.moveTo(128, 28);
    ctx.lineTo(176, 180);
    ctx.lineTo(146, 168);
    ctx.lineTo(146, 484);
    ctx.lineTo(110, 484);
    ctx.lineTo(110, 168);
    ctx.lineTo(80, 180);
    ctx.closePath();
    ctx.fill();
    // Left branch
    ctx.beginPath();
    ctx.moveTo(18, 240);
    ctx.lineTo(78, 184);
    ctx.lineTo(74, 222);
    ctx.lineTo(114, 246);
    ctx.lineTo(114, 284);
    ctx.lineTo(74, 260);
    ctx.lineTo(78, 296);
    ctx.closePath();
    ctx.fill();
    // Right branch
    ctx.beginPath();
    ctx.moveTo(238, 240);
    ctx.lineTo(178, 184);
    ctx.lineTo(182, 222);
    ctx.lineTo(142, 246);
    ctx.lineTo(142, 284);
    ctx.lineTo(182, 260);
    ctx.lineTo(178, 296);
    ctx.closePath();
    ctx.fill();
  } else if (kind === 'arrow_straight_left') {
    // Straight shaft + left branch (mirror of arrow_straight_right)
    ctx.beginPath();
    ctx.moveTo(158, 28);
    ctx.lineTo(208, 185);
    ctx.lineTo(178, 174);
    ctx.lineTo(178, 484);
    ctx.lineTo(138, 484);
    ctx.lineTo(138, 174);
    ctx.lineTo(108, 185);
    ctx.closePath();
    ctx.fill();
    // Left turn branch
    ctx.beginPath();
    ctx.moveTo(34, 240);
    ctx.lineTo(98, 180);
    ctx.lineTo(94, 220);
    ctx.lineTo(142, 245);
    ctx.lineTo(142, 286);
    ctx.lineTo(94, 260);
    ctx.lineTo(98, 300);
    ctx.closePath();
    ctx.fill();
  } else if (kind === 'arrow_straight_right') {
    // Straight shaft + right branch
    ctx.beginPath();
    ctx.moveTo(98, 28);
    ctx.lineTo(148, 185);
    ctx.lineTo(118, 174);
    ctx.lineTo(118, 484);
    ctx.lineTo(78, 484);
    ctx.lineTo(78, 174);
    ctx.lineTo(48, 185);
    ctx.closePath();
    ctx.fill();
    // Right turn branch
    ctx.beginPath();
    ctx.moveTo(222, 240);
    ctx.lineTo(158, 180);
    ctx.lineTo(162, 220);
    ctx.lineTo(114, 245);
    ctx.lineTo(114, 286);
    ctx.lineTo(162, 260);
    ctx.lineTo(158, 300);
    ctx.closePath();
    ctx.fill();
  } else if (kind === 'junction_cross') {
    ctx.fillRect(102, 76, 52, 360);
    ctx.fillRect(28, 230, 200, 52);
  } else if (kind === 'junction_T_right') {
    ctx.fillRect(88, 76, 52, 360);
    ctx.fillRect(112, 230, 120, 52);
  } else if (kind === 'junction_T_left') {
    ctx.fillRect(116, 76, 52, 360);
    ctx.fillRect(24, 230, 120, 52);
  } else if (kind === 'legend_50') {
    ctx.font = 'bold 170px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.save();
    ctx.scale(0.85, 1.85);
    ctx.fillText('50', 150, 140);
    ctx.restore();
  } else if (kind === 'legend_bus') {
    // 公車停靠區 (Sheet T-2-03)
    ctx.lineWidth = 14;
    ctx.strokeRect(20, 20, 216, 472);
    ctx.font = 'bold 74px "Noto Sans TC", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ['公', '車', '停', '靠', '區'].forEach((ch, idx) => {
      ctx.fillText(ch, 128, 84 + idx * 86);
    });
  } else if (kind === 'moto_wait_zone' || kind === 'moto_wait_zone_wide') {
    // ⑨ 機慢車停等區 (Sheet T-2-01 & Plan 10): rear 20cm transverse line + side borders meeting ④ stop line cleanly
    ctx.lineWidth = 14;
    ctx.strokeStyle = '#f8fafc';
    ctx.fillStyle = '#f8fafc';
    // Side borders & bottom (rear) line; top edge sits flush against the continuous ④ 7.3m stop bar
    ctx.fillRect(6, 0, 12, 512);
    ctx.fillRect(238, 0, 12, 512);
    ctx.fillRect(6, 490, 244, 22);

    // Helper: Taiwan standard vertical top-down scooter/motorcycle silhouette facing top (-Y)
    const drawScooter = (cx: number, cy: number, s: number) => {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(s, s);
      // Front wheel + fender
      ctx.fillRect(-10, -110, 20, 44);
      // Handlebar
      ctx.fillRect(-46, -72, 92, 16);
      // Front shield & body
      ctx.beginPath();
      ctx.ellipse(0, -18, 28, 42, 0, 0, Math.PI * 2);
      ctx.fill();
      // Seat + rear body
      ctx.beginPath();
      ctx.ellipse(0, 42, 24, 52, 0, 0, Math.PI * 2);
      ctx.fill();
      // Rear wheel
      ctx.fillRect(-11, 82, 22, 34);
      ctx.restore();
    };

    const drawBicycle = (cx: number, cy: number, s: number) => {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(s, s);
      ctx.lineWidth = 14;
      ctx.strokeStyle = '#f8fafc';
      // Front & rear tires (vertical)
      ctx.fillRect(-7, -108, 14, 58);
      ctx.fillRect(-7, 46, 14, 58);
      // Frame spine + handlebar + pedals
      ctx.fillRect(-6, -60, 12, 118);
      ctx.fillRect(-40, -64, 80, 12);
      ctx.fillRect(-26, 4, 52, 10);
      // Saddle
      ctx.beginPath();
      ctx.ellipse(0, 34, 15, 22, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    };

    if (kind === 'moto_wait_zone') {
      // 2.8m Left-turn lane: centered motorcycle icon
      drawScooter(128, 250, 1.05);
    } else {
      // 4.4m Straight/Right lane: motorcycle (left) + bicycle (right) per Plan 10!
      drawScooter(84, 250, 0.92);
      drawBicycle(178, 255, 0.92);
    }
  } else if (kind === 'left_turn_box') {
    // ㉓ 機車左轉待轉區 (Sheet T-2-02 & Plan 10: aspect-matched 3.5m × 2.1m box with dual hook arrows ↰ ↰)
    canvas.width = 512;
    canvas.height = 320;
    ctx.clearRect(0, 0, 512, 320);
    ctx.lineWidth = 18;
    ctx.strokeStyle = '#f8fafc';
    ctx.fillStyle = '#f8fafc';
    ctx.strokeRect(16, 16, 480, 288);

    // Two crisp curved left-turn hook arrows (tail from North/-fwd curving toward East/-rightDir)
    for (const cx of [176, 352]) {
      ctx.save();
      ctx.translate(cx, 160);
      ctx.fillRect(0, -10, 24, 94);
      ctx.beginPath();
      ctx.moveTo(-88, -42);
      ctx.lineTo(-24, -92);
      ctx.lineTo(-28, -56);
      ctx.quadraticCurveTo(24, -52, 24, -6);
      ctx.lineTo(0, -6);
      ctx.quadraticCurveTo(0, -32, -28, -32);
      ctx.lineTo(-24, -2);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  } else if (kind === 'yellow_grid') {
    // ⑬ 黃色網狀線 (Sheet T-2-02)
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 16;
    ctx.strokeRect(12, 12, 232, 488);
    ctx.lineWidth = 10;
    for (let y = -256; y < 768; y += 84) {
      ctx.beginPath();
      ctx.moveTo(12, y);
      ctx.lineTo(244, y + 232);
      ctx.moveTo(244, y);
      ctx.lineTo(12, y + 232);
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  return tex;
}

/** Procedural Traffic Sign Face Texture (Sheets T-2-04 ~ T-2-07) */
function createTrafficSignTexture(
  kind: TrafficSignKind,
  label: string,
  renderer: THREE.WebGLRenderer
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 256);

  const drawWarningTriangle = (drawIcon: () => void) => {
    ctx.beginPath();
    ctx.moveTo(128, 16);
    ctx.lineTo(242, 224);
    ctx.lineTo(14, 224);
    ctx.closePath();
    ctx.fillStyle = '#dc2626';
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(128, 48);
    ctx.lineTo(212, 206);
    ctx.lineTo(44, 206);
    ctx.closePath();
    ctx.fillStyle = '#ffffff';
    ctx.fill();

    ctx.fillStyle = '#111827';
    ctx.strokeStyle = '#111827';
    drawIcon();
  };

  if (kind === 'speed_50') {
    ctx.beginPath();
    ctx.arc(128, 128, 118, 0, Math.PI * 2);
    ctx.fillStyle = '#dc2626';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(128, 128, 92, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.fillStyle = '#111827';
    ctx.font = 'bold 104px "JetBrains Mono", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('50', 128, 134);
  } else if (kind === 'warn_slow') {
    drawWarningTriangle(() => {
      ctx.font = 'bold 92px "Noto Sans TC", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('慢', 128, 158);
    });
  } else if (kind === 'warn_pedestrian') {
    drawWarningTriangle(() => {
      ctx.beginPath();
      ctx.arc(128, 110, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.lineWidth = 12;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(128, 126);
      ctx.lineTo(124, 164);
      ctx.moveTo(104, 146);
      ctx.lineTo(148, 140);
      ctx.moveTo(124, 164);
      ctx.lineTo(106, 194);
      ctx.moveTo(124, 164);
      ctx.lineTo(148, 194);
      ctx.stroke();
    });
  } else if (kind === 'warn_right_junction' || kind === 'warn_left_junction' || kind === 'warn_cross_junction') {
    drawWarningTriangle(() => {
      ctx.fillRect(118, 96, 20, 96);
      if (kind === 'warn_right_junction') {
        ctx.fillRect(132, 136, 44, 18);
      } else if (kind === 'warn_left_junction') {
        ctx.fillRect(80, 136, 44, 18);
      } else {
        ctx.fillRect(82, 136, 92, 18);
      }
    });
  } else if (kind === 'warn_right_curve' || kind === 'warn_left_curve') {
    drawWarningTriangle(() => {
      ctx.lineWidth = 18;
      ctx.lineCap = 'round';
      ctx.beginPath();
      if (kind === 'warn_right_curve') {
        ctx.moveTo(108, 192);
        ctx.lineTo(108, 142);
        ctx.quadraticCurveTo(108, 112, 148, 108);
      } else {
        ctx.moveTo(148, 192);
        ctx.lineTo(148, 142);
        ctx.quadraticCurveTo(148, 112, 108, 108);
      }
      ctx.stroke();
    });
  } else if (kind === 'chevron_guide') {
    // 輔2 螢光黃底黑箭頭
    ctx.fillStyle = '#facc15';
    ctx.fillRect(0, 0, 256, 256);
    ctx.fillStyle = '#111827';
    ctx.beginPath();
    ctx.moveTo(180, 16);
    ctx.lineTo(96, 128);
    ctx.lineTo(180, 240);
    ctx.lineTo(116, 240);
    ctx.lineTo(32, 128);
    ctx.lineTo(116, 16);
    ctx.closePath();
    ctx.fill();
  } else if (kind === 'alley_nameplate') {
    // Taoyuan green alley nameplate (Sheet T-2-07)
    ctx.fillStyle = '#0f6b3a';
    ctx.fillRect(0, 48, 256, 160);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 8;
    ctx.strokeRect(8, 56, 240, 144);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 28px "Noto Sans TC", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const shortName = label.replace('中華南路', '').replace('楊新路', '');
    ctx.fillText(shortName, 128, 114);
    ctx.font = '18px sans-serif';
    ctx.fillText('Taoyuan City', 128, 162);
  } else if (kind === 'direction_board') {
    // 指21/22/23 Large Green Direction Board
    ctx.fillStyle = '#0d6e3c';
    ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 10;
    ctx.strokeRect(10, 10, 236, 236);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 34px "Noto Sans TC", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('↑ 高鐵南路', 128, 78);
    ctx.fillText('← 新屋  楊梅 →', 128, 146);
    ctx.font = 'bold 24px "JetBrains Mono", sans-serif';
    ctx.fillText('桃79 / 台31', 128, 206);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
  return tex;
}

/** Procedural Yellow-Black Reflective Post Band for D80 Mirrors & Traffic Signs */
function createSignHazardTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#facc15';
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillStyle = '#18181b';
  for (let i = -128; i < 256; i += 40) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 20, 0);
    ctx.lineTo(i + 20 - 128, 128);
    ctx.lineTo(i - 128, 128);
    ctx.closePath();
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

/**
 * Builds the complete 3D Traffic Engineering Design Markings & Signs layer from Sheets T-1-01 ~ T-2-08:
 * - White edge lines (①), Yellow hatched channelization median (⑦), Double yellow (②), Dashed lane (㉑)
 * - Green anti-skid marked sidewalks (⑧/⑰/㉒), Red no-stopping lines (③), Motorcycle parking bays
 * - Visual speed reduction bars (⑥), Zebra crossings (⑮) + Stop lines (④), Arrows/Legends/Grids (⑨⑪⑫⑬⑲㉓)
 * - Instanced flexible bollards (回復型警示桿), D80 stainless convex mirrors, & 3D Traffic Signs!
 */
export function buildRoadMarkingsScene(
  signs: TrafficSignItem[],
  renderer: THREE.WebGLRenderer,
  vExag: number,
  selectedSignId: string | null
): RoadMarkingsAssets {
  const root = new THREE.Group();
  root.name = 'TrafficDesignMarkings_T101_T208';

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];
  const clickables: THREE.Object3D[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };
  const trackTex = <T extends THREE.Texture>(t: T): T => {
    textures.push(t);
    return t;
  };

  // Shared surface-hugging marking materials (polygonOffset eliminates Z-fighting cleanly!)
  const makeMarkingMat = (opts: THREE.MeshStandardMaterialParameters) =>
    trackMat(
      new THREE.MeshStandardMaterial({
        roughness: 0.62,
        metalness: 0.04,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
        ...opts,
      })
    );

  const whiteSolidMat = makeMarkingMat({ color: 0xf8fafc });
  const yellowSolidMat = makeMarkingMat({ color: 0xfacc15 });
  const redCurbMat = makeMarkingMat({ color: 0xdc2626 });

  const channelTex = trackTex(createChannelizationTexture(renderer));
  const channelMat = makeMarkingMat({
    map: channelTex,
    transparent: true,
    alphaTest: 0.12,
  });

  const whiteChannelTex = trackTex(createWhiteChannelTexture(renderer));
  const whiteChannelMat = makeMarkingMat({
    map: whiteChannelTex,
    transparent: true,
    alphaTest: 0.12,
  });

  const brokenGuideTex = trackTex(createBrokenGuideTexture(renderer));
  const brokenGuideMat = makeMarkingMat({
    map: brokenGuideTex,
    transparent: true,
    alphaTest: 0.15,
  });

  const sideStopLegendTex = trackTex(createSideStopLegendTexture(renderer));
  const sideStopLegendMat = makeMarkingMat({
    map: sideStopLegendTex,
    transparent: true,
    alphaTest: 0.12,
  });

  const doubleYellowTex = trackTex(createDoubleYellowTexture(renderer));
  const doubleYellowMat = makeMarkingMat({
    map: doubleYellowTex,
    transparent: true,
    alphaTest: 0.15,
  });

  const doubleWhiteTex = trackTex(createDoubleWhiteTexture(renderer));
  const doubleWhiteMat = makeMarkingMat({
    map: doubleWhiteTex,
    transparent: true,
    alphaTest: 0.15,
  });

  const bikeCrossingTex = trackTex(createBikeCrossingTexture(renderer));
  const bikeCrossingMat = makeMarkingMat({
    map: bikeCrossingTex,
    transparent: true,
    alphaTest: 0.12,
  });

  const dashedLaneTex = trackTex(createDashedLaneTexture(renderer));
  const dashedLaneMat = makeMarkingMat({
    map: dashedLaneTex,
    transparent: true,
    alphaTest: 0.15,
  });

  const greenWalkTex = trackTex(createGreenWalkwayTexture(renderer));
  const greenWalkMat = makeMarkingMat({
    map: greenWalkTex,
    roughness: 0.82,
  });

  const motoBayTex = trackTex(createMotoParkingTexture(renderer));
  const motoBayMat = makeMarkingMat({
    map: motoBayTex,
    transparent: true,
    alphaTest: 0.15,
  });

  // Compute exact intersection, crosswalk, yellow-grid & bus-bay exclusion zones per Plans (1)–(10)
  const leftRoadGaps = getCrossRoadGapIntervals('left', 0.25);
  const rightRoadGaps = getCrossRoadGapIntervals('right', 0.25);

  const leftEdgeGaps: Array<[number, number]> = [
    ...leftRoadGaps,
    [1787.5, 1792.5], // 1k+790 金滿意社區行穿線
    [1797.5, 1808.5], // 1k+803 黃色網狀線
    [1842.0, 1858.0], // 1k+850 東側公車停靠區
    [2175.0, 2191.0], // 2k+183 東側公車停靠區
    [2516.0, 2532.0], // 2k+524 東側公車停靠區
    [2759.0, 2768.0], // 2k+764 黃色網狀線
    [2915.0, 2925.5], // 工程終點路口
  ];
  const rightEdgeGaps: Array<[number, number]> = [
    ...rightRoadGaps,
    [1787.5, 1792.5], // 1k+790 金滿意社區行穿線
    [1797.5, 1808.5], // 1k+803 黃色網狀線
    [1842.0, 1858.0], // 1k+850 西側公車停靠區
    [2182.0, 2198.0], // 2k+190 西側公車停靠區
    [2526.0, 2542.0], // 2k+534 西側公車停靠區
    [2759.0, 2768.0], // 2k+764 黃色網狀線
    [2915.0, 2925.5], // 工程終點路口
  ];
  const leftGreenGaps: Array<[number, number]> = [...leftRoadGaps, [2919.5, 2925.5]];
  const rightGreenGaps: Array<[number, number]> = [...rightRoadGaps, [2919.5, 2925.5]];
  const leftRedGaps: Array<[number, number]> = [
    ...getCrossRoadGapIntervals('left', 0.6),
    [1787.5, 1792.5], // Strictly break red curb at 1k+790 crosswalk
    [2914.0, 2925.5],
  ];
  const rightRedGaps: Array<[number, number]> = [
    ...getCrossRoadGapIntervals('right', 0.6),
    [1787.5, 1792.5], // Strictly break red curb at 1k+790 crosswalk
    [2914.0, 2925.5],
  ];

  // 1. ① 15cm White Road Edge Lines (路面邊線): straight ±3.85m along typical corridor,
  //    then smooth diagonal widening on Plan 9–10 (2k+824~2k+864) per T-1-05 (① 138.5m / ① 132.3m)!
  for (const [sCh, eCh] of splitSpanExcludingIntervals(1625, 2824, leftEdgeGaps, 1.5)) {
    const geo = trackGeo(buildSurfaceRibbonGeometry(sCh, eCh, -3.92, -3.77, 0.019, vExag, 4, 10));
    root.add(new THREE.Mesh(geo, whiteSolidMat));
  }
  // Left (East) smooth diagonal taper: 2k+824 (-3.85m) -> 2k+864 (-5.50m), then straight -5.50m to 2k+914
  {
    const leftTaperGeo = trackGeo(
      buildTaperedSurfaceRibbonGeometry(
        2824,
        2864,
        (t) => -3.85 - 1.65 * t - 0.075,
        (t) => -3.85 - 1.65 * t + 0.075,
        0.019,
        vExag,
        2,
        10
      )
    );
    root.add(new THREE.Mesh(leftTaperGeo, whiteSolidMat));
    const leftSouthGeo = trackGeo(
      buildSurfaceRibbonGeometry(2864, 2914.0, -5.575, -5.425, 0.019, vExag, 2, 10)
    );
    root.add(new THREE.Mesh(leftSouthGeo, whiteSolidMat));
  }

  for (const [sCh, eCh] of splitSpanExcludingIntervals(1625, 2834, rightEdgeGaps, 1.5)) {
    const geo = trackGeo(buildSurfaceRibbonGeometry(sCh, eCh, 3.77, 3.92, 0.019, vExag, 4, 10));
    root.add(new THREE.Mesh(geo, whiteSolidMat));
  }
  // Right (West) smooth diagonal taper: 2k+834 (+3.85m) -> 2k+864 (+4.98m, meeting ⑧ green walkway edge!)
  {
    const rightTaperGeo = trackGeo(
      buildTaperedSurfaceRibbonGeometry(
        2834,
        2864,
        (t) => 3.85 + 1.13 * t - 0.075,
        (t) => 3.85 + 1.13 * t + 0.075,
        0.019,
        vExag,
        2,
        10
      )
    );
    root.add(new THREE.Mesh(rightTaperGeo, whiteSolidMat));
  }

  // 1B. ⑩ 0.5m*N Broken White Crossing Guide Lines (路口穿越虛線) across every intersecting side-road opening
  for (const [gStart, gEnd] of getCrossRoadGapIntervals('left', 0.15)) {
    if (gEnd - gStart < 1.5 || gStart >= 2912) continue;
    const geo = trackGeo(
      buildSurfaceRibbonGeometry(gStart, gEnd, -3.92, -3.77, 0.02, vExag, 2, 1.0)
    );
    root.add(new THREE.Mesh(geo, brokenGuideMat));
  }
  for (const [gStart, gEnd] of getCrossRoadGapIntervals('right', 0.15)) {
    if (gEnd - gStart < 1.5 || gStart >= 2912) continue;
    const geo = trackGeo(
      buildSurfaceRibbonGeometry(gStart, gEnd, 3.77, 3.92, 0.02, vExag, 2, 1.0)
    );
    root.add(new THREE.Mesh(geo, brokenGuideMat));
  }

  // 2. ⑦ Center Yellow Hatched Channelization Median (槽化線 - 黃, exact 0.76m width between 3.5m lanes)
  for (const span of CENTER_CHANNELIZATION_SPANS) {
    const geo = trackGeo(
      buildSurfaceRibbonGeometry(span.startCh, span.endCh, -0.38, 0.38, 0.022, vExag, 4, 1.8)
    );
    root.add(new THREE.Mesh(geo, channelMat));
  }
  // Plan 9 smooth 40m tapered transition of ⑦ yellow hatched median (2k+824 [-0.38,+0.38] -> 2k+864 [-2.18,-1.86])
  // seamlessly connecting vertex-to-vertex into ② 49.3m*2-黃 Double Yellow Centerline!
  {
    const medianTaperGeo = trackGeo(
      buildTaperedSurfaceRibbonGeometry(
        2824,
        2864,
        (t) => -0.38 + (-2.18 - -0.38) * t,
        (t) => 0.38 + (-1.86 - 0.38) * t,
        0.022,
        vExag,
        2,
        1.8
      )
    );
    root.add(new THREE.Mesh(medianTaperGeo, channelMat));
  }

  // 2B. ⑦ White Corner Channelization Islands & Bulb-Outs (白色槽化線) framing right-side alley mouths
  for (const wc of WHITE_CORNER_CHANNEL_SPANS) {
    const gaps = wc.side === 'left' ? leftGreenGaps : rightGreenGaps;
    for (const [sCh, eCh] of splitSpanExcludingIntervals(wc.startCh, wc.endCh, gaps, 1.5)) {
      const geo = trackGeo(
        buildSurfaceRibbonGeometry(sCh, eCh, wc.uInner, wc.uOuter, 0.021, vExag, 2.5, 1.6)
      );
      root.add(new THREE.Mesh(geo, whiteChannelMat));
    }
  }

  // 3. Plan 9–10 South Approach (T-1-05):
  //    - ⑩ 0.5m*28 Diagonal Broken Guide Line (2k+836 u=+0.28 -> 2k+864 u=+0.76)
  //    - ② 49.3m*2-黃 Double Yellow Centerline (2k+864 ~ 2k+913.8 @ u=-2.02m)
  //    - ㉑ 4m*3 Dashed Lane Divider (2k+864 ~ 2k+888.5 @ u=+0.76m)
  //    - ② 24.9m*2 Double White Solid Barrier (2k+888.5 ~ 2k+913.8 @ u=+0.76m)
  //    - ⑩ 0.5m*12 Intersection Guide Line (2k+914.2 ~ 2k+925.5 @ u=-2.02m)
  {
    const laneOpenGuideGeo = trackGeo(
      buildTaperedSurfaceRibbonGeometry(
        2836,
        2864,
        (t) => 0.28 + (0.76 - 0.28) * t - 0.075,
        (t) => 0.28 + (0.76 - 0.28) * t + 0.075,
        0.022,
        vExag,
        1.5,
        1.0
      )
    );
    root.add(new THREE.Mesh(laneOpenGuideGeo, brokenGuideMat));
  }

  for (const span of DOUBLE_YELLOW_SPANS) {
    const dyGeo = trackGeo(
      buildSurfaceRibbonGeometry(span.startCh, span.endCh, -2.18, -1.86, 0.022, vExag, 2, 2)
    );
    root.add(new THREE.Mesh(dyGeo, doubleYellowMat));

    const splitCh = 2888.5;
    // ㉑ 4m*3 dashed white lane divider (2k+864 ~ 2k+888.5 @ u = +0.76m)
    const dashGeo = trackGeo(
      buildSurfaceRibbonGeometry(span.startCh, splitCh, 0.685, 0.835, 0.022, vExag, 2, 10)
    );
    root.add(new THREE.Mesh(dashGeo, dashedLaneMat));

    // ② 24.9m*2 double white solid lane barrier approaching intersection (2k+888.5 ~ 2k+913.8 @ u = +0.76m)
    const doubleWhiteBarrierGeo = trackGeo(
      buildSurfaceRibbonGeometry(splitCh, span.endCh, 0.61, 0.91, 0.022, vExag, 2, 4)
    );
    root.add(new THREE.Mesh(doubleWhiteBarrierGeo, doubleWhiteMat));

    // ⑩ 0.5m*12 dotted intersection continuation guide line beyond stop bar (2k+914.2 ~ 2k+925.5 @ u = -2.02m)
    const intGuideGeo = trackGeo(
      buildSurfaceRibbonGeometry(2914.2, 2925.5, -2.10, -1.94, 0.023, vExag, 1.5, 1.0)
    );
    root.add(new THREE.Mesh(intGuideGeo, brokenGuideMat));
  }

  // 4. ⑧ Green Cold-Plastic Anti-Skid Marked Pedestrian Walkways (標線型人行道), cleanly clipped at side-road mouths
  for (const gw of GREEN_WALKWAY_SPANS) {
    const gaps = gw.side === 'left' ? leftGreenGaps : rightGreenGaps;
    for (const [sCh, eCh] of splitSpanExcludingIntervals(gw.startCh, gw.endCh, gaps, 1.5)) {
      const geo = trackGeo(
        buildSurfaceRibbonGeometry(sCh, eCh, gw.uInner, gw.uOuter, 0.016, vExag, 4, 10)
      );
      root.add(new THREE.Mesh(geo, greenWalkMat));
    }
  }

  // 5. ③ 10cm Red No-Stopping Curb Lines (禁止臨時停車線 - 紅) — strictly NEVER drawn across crosswalks or intersection mouths
  for (const rc of RED_CURB_SPANS) {
    const gaps = rc.side === 'left' ? leftRedGaps : rightRedGaps;
    for (const [sCh, eCh] of splitSpanExcludingIntervals(rc.startCh, rc.endCh, gaps, 1.2)) {
      const geo = trackGeo(
        buildSurfaceRibbonGeometry(sCh, eCh, rc.uOffset - 0.06, rc.uOffset + 0.06, 0.024, vExag, 3, 6)
      );
      root.add(new THREE.Mesh(geo, redCurbMat));
    }
  }

  // 6. 機車停車格 (Motorcycle Parking Bays seated cleanly in shoulders between ① edge line and curb/walkway)
  for (const bay of MOTO_PARKING_BAYS) {
    const slotLen = Math.max(0.95, (bay.endCh - bay.startCh) / Math.max(1, bay.slotCount));
    const geo = trackGeo(
      buildSurfaceRibbonGeometry(
        bay.startCh,
        bay.endCh,
        bay.uCenter - 0.52,
        bay.uCenter + 0.52,
        0.021,
        vExag,
        3,
        slotLen
      )
    );
    root.add(new THREE.Mesh(geo, motoBayMat));
  }

  // 7. ⑥ Visual Speed Reduction Bars (視覺化減速標線) hugging exact 3.5m lane inner & outer borders (±1.48m from lane CL)
  const speedBarMatrices: THREE.Matrix4[] = [];
  const dummy = new THREE.Object3D();
  for (const run of SPEED_REDUCTION_RUNS) {
    for (let ch = run.startCh; ch <= run.endCh; ch += run.step) {
      const s = sampleRoadGeometry(ch);
      const yaw = Math.atan2(s.fwdX, s.fwdZ);
      for (const sideOff of [-1.48, 1.48]) {
        const u = run.laneU + sideOff;
        const x = s.localX + s.rightDirX * u;
        const z = s.localZ + s.rightDirZ * u;
        const y = (s.surfaceElevAtOffset(u) - BASE_ELEV_REF) * vExag + 0.025;
        dummy.position.set(x, y, z);
        dummy.rotation.set(0, yaw, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        speedBarMatrices.push(dummy.matrix.clone());
      }
    }
  }
  if (speedBarMatrices.length > 0) {
    const barGeo = trackGeo(new THREE.BoxGeometry(0.26, 0.012, 0.65));
    const barInst = new THREE.InstancedMesh(barGeo, whiteSolidMat, speedBarMatrices.length);
    speedBarMatrices.forEach((m, idx) => barInst.setMatrixAt(idx, m));
    barInst.instanceMatrix.needsUpdate = true;
    barInst.computeBoundingSphere();
    root.add(barInst);
  }

  // 8. ⑮ Zebra Crossings (枕木紋行人穿越道線), ④ 40cm Stop Lines, ⑯ Yellow Advance Lines & ⑪ Side-Road 「停」 Legends
  const zebraMatrices: THREE.Matrix4[] = [];
  const stopLineMatrices: THREE.Matrix4[] = [];
  const yellowAdvanceMatrices: THREE.Matrix4[] = [];
  const stopLegendGeo = trackGeo(new THREE.PlaneGeometry(1.45, 1.85));
  stopLegendGeo.rotateX(-Math.PI / 2);

  // 8A. Side-road intersection zebra crossings placed ON THE MAIN ROAD (主線上) flush with
  // the main road sidewalk / green walkway per CAD Plans (1)–(10), plus ⑪ 「停」 behind stop bar
  for (const branch of CROSS_ROAD_BRANCHES) {
    if (!branch.carveMainSidewalk) continue;
    if (branch.side !== 'left' && branch.side !== 'right') continue;
    if (branch.points.length < 2) continue;

    const mainS = sampleRoadGeometry(branch.anchorChainage);
    const p0 = branch.points[0];
    const p1 = branch.points[1];
    const segLen = Math.hypot(p1.x - p0.x, p1.z - p0.z) || 1;
    const bFx = (p1.x - p0.x) / segLen;
    const bFz = (p1.z - p0.z) / segLen;
    const dirLat = bFx * mainS.rightDirX + bFz * mainS.rightDirZ;
    const dirAlong = bFx * mainS.fwdX + bFz * mainS.fwdZ;
    const absDirLat = Math.max(0.45, Math.abs(dirLat));

    if (branch.crosswalkBars > 0) {
      // Strictly inside the main road between ⑩ broken white line (±3.92m) and ±7.50m ROW,
      // directly bridging the left raised sidewalk (-5.8~-7.5m) or right green walkway (+5.05~+6.35m)
      const uLeft = branch.side === 'left' ? -7.15 : 4.2;
      const uRight = branch.side === 'left' ? -4.2 : 7.15;
      const uMid = (uLeft + uRight) / 2;

      const chMin = Math.max(1625.4, branch.anchorChainage - branch.sidewalkGapHalfSpan + 0.45);
      const chMax = Math.min(2925.0, branch.anchorChainage + branch.sidewalkGapHalfSpan - 0.45);
      const chShift = Math.max(
        -1.6,
        Math.min(1.6, (uMid / (dirLat || (branch.side === 'left' ? -1 : 1))) * dirAlong)
      );
      const count = branch.crosswalkBars;
      const availSpan = Math.max(1.2, chMax - chMin);
      // Taiwan standard 40cm bar + 40cm gap = 0.80m pitch, filling the full carriageway opening cleanly
      const barSpacing = count > 1 ? Math.min(0.82, availSpan / (count - 1)) : 0.8;
      const halfSpan = ((count - 1) * barSpacing) / 2;
      const crossCenterCh = Math.max(
        chMin + halfSpan,
        Math.min(chMax - halfSpan, branch.anchorChainage + chShift)
      );

      for (let k = 0; k < count; k++) {
        const barCh = crossCenterCh + (k - (count - 1) / 2) * barSpacing;
        const barGeo = trackGeo(
          buildSurfaceRibbonGeometry(barCh - 0.2, barCh + 0.2, uLeft, uRight, 0.032, vExag, 1, 1, true)
        );
        root.add(new THREE.Mesh(barGeo, whiteSolidMat));
      }
    }

    // ⑪ White 「停」 legend placed cleanly 2.0m behind the synced stop bar, oriented right-side-up for exiting drivers
    if (branch.hasStopLegend) {
      let totalDist = 0;
      for (let i = 0; i < branch.points.length - 1; i++) {
        totalDist += Math.hypot(
          branch.points[i + 1].x - branch.points[i].x,
          branch.points[i + 1].z - branch.points[i].z
        );
      }
      const joinDist = Math.min(
        totalDist - 2.0,
        Math.max(8.8, (7.8 + (branch.width / 2) * 0.55) / absDirLat)
      );
      const stopDist = Math.min(totalDist - 1.2, Math.max(joinDist + 0.15, 9.1 / absDirLat));
      const stopLegendSample = sampleBranchAtDist(branch, Math.min(totalDist - 1.0, stopDist + 2.0));
      if (stopLegendSample) {
        const legMesh = new THREE.Mesh(stopLegendGeo, sideStopLegendMat);
        legMesh.position.set(
          stopLegendSample.x,
          (stopLegendSample.elev - BASE_ELEV_REF) * vExag + 0.016,
          stopLegendSample.z
        );
        // PlaneGeometry rotated -PI/2 around X has canvas-top at local -Z;
        // rotation.y = atan2(fx, fz) points local -Z toward (-fx, -fz) = toward the main road!
        legMesh.rotation.y = Math.atan2(stopLegendSample.fx, stopLegendSample.fz);
        root.add(legMesh);
      }
    }
  }

  // 8B. Main-road full ⑮ 3m*9 zebra crosswalks (1k+790 金滿意社區 & 2k+917.5 高鐵南路七段) + ④ Stop Lines + ⑯ Yellow Advance Lines + ⑳ 14.8m Bike Crossing
  for (const mcw of MAIN_ROAD_CROSSWALKS) {
    const s = sampleRoadGeometry(mcw.chainage);
    const yaw = Math.atan2(s.fwdX, s.fwdZ);
    const uMin = mcw.id === 'mcw-jinmanyi' ? -4.1 : -5.15;
    const uMax = mcw.id === 'mcw-jinmanyi' ? 4.3 : 4.65;
    const count = Math.max(2, mcw.barCount);

    for (let k = 0; k < count; k++) {
      const u = uMin + ((uMax - uMin) * k) / (count - 1);
      const x = s.localX + s.rightDirX * u;
      const z = s.localZ + s.rightDirZ * u;
      const y = (s.surfaceElevAtOffset(u) - BASE_ELEV_REF) * vExag + 0.026;
      dummy.position.set(x, y, z);
      dummy.rotation.set(0, yaw, 0);
      dummy.scale.set(0.45, 1, mcw.barLength);
      dummy.updateMatrix();
      zebraMatrices.push(dummy.matrix.clone());
    }

    // ④ 40cm White Stop Bar
    const stopS = sampleRoadGeometry(mcw.stopLineCh);
    const stopYaw = Math.atan2(stopS.fwdX, stopS.fwdZ);
    const suCenter = (mcw.stopLineUStart + mcw.stopLineUEnd) / 2;
    const suWidth = Math.abs(mcw.stopLineUEnd - mcw.stopLineUStart);
    dummy.position.set(
      stopS.localX + stopS.rightDirX * suCenter,
      (stopS.surfaceElevAtOffset(suCenter) - BASE_ELEV_REF) * vExag + 0.028,
      stopS.localZ + stopS.rightDirZ * suCenter
    );
    dummy.rotation.set(0, stopYaw, 0);
    dummy.scale.set(suWidth, 1, 0.42);
    dummy.updateMatrix();
    stopLineMatrices.push(dummy.matrix.clone());

    // ⑳ 14.8m Bicycle Crossing Lane parallel to south edge of 2k+917.5 crosswalk (Plan 10)
    if (mcw.id === 'mcw-thsr') {
      const bikeGeo = trackGeo(
        buildSurfaceRibbonGeometry(2919.85, 2921.35, -5.6, 5.6, 0.026, vExag, 1.5, 1.5, true)
      );
      root.add(new THREE.Mesh(bikeGeo, bikeCrossingMat));
    }

    // ⑯ 10m*2-黃 Flanking yellow advance lines across main carriageway (1k+790 金滿意社區前)
    if (mcw.hasYellowAdvanceLines) {
      for (const chDelta of [-1.85, 1.85]) {
        const ys = sampleRoadGeometry(mcw.chainage + chDelta);
        const yYaw = Math.atan2(ys.fwdX, ys.fwdZ);
        const yCenterU = (uMin + uMax) / 2;
        const ySpan = uMax - uMin + 0.9;
        dummy.position.set(
          ys.localX + ys.rightDirX * yCenterU,
          (ys.surfaceElevAtOffset(yCenterU) - BASE_ELEV_REF) * vExag + 0.026,
          ys.localZ + ys.rightDirZ * yCenterU
        );
        dummy.rotation.set(0, yYaw, 0);
        dummy.scale.set(ySpan, 1, 0.16);
        dummy.updateMatrix();
        yellowAdvanceMatrices.push(dummy.matrix.clone());
      }
    }
  }

  if (zebraMatrices.length > 0) {
    const unitBox = trackGeo(new THREE.BoxGeometry(1, 0.012, 1));
    const zebraInst = new THREE.InstancedMesh(unitBox, whiteSolidMat, zebraMatrices.length);
    zebraMatrices.forEach((m, idx) => zebraInst.setMatrixAt(idx, m));
    zebraInst.instanceMatrix.needsUpdate = true;
    zebraInst.computeBoundingSphere();
    root.add(zebraInst);
  }
  if (stopLineMatrices.length > 0) {
    const unitBox = trackGeo(new THREE.BoxGeometry(1, 0.012, 1));
    const stopInst = new THREE.InstancedMesh(unitBox, whiteSolidMat, stopLineMatrices.length);
    stopLineMatrices.forEach((m, idx) => stopInst.setMatrixAt(idx, m));
    stopInst.instanceMatrix.needsUpdate = true;
    stopInst.computeBoundingSphere();
    root.add(stopInst);
  }
  if (yellowAdvanceMatrices.length > 0) {
    const unitBox = trackGeo(new THREE.BoxGeometry(1, 0.012, 1));
    const yAdvInst = new THREE.InstancedMesh(unitBox, yellowSolidMat, yellowAdvanceMatrices.length);
    yellowAdvanceMatrices.forEach((m, idx) => yAdvInst.setMatrixAt(idx, m));
    yAdvInst.instanceMatrix.needsUpdate = true;
    yAdvInst.computeBoundingSphere();
    root.add(yAdvInst);
  }

  // 9. ⑫ Arrows, ⑲ Centerline Junction T/+ Symbols, ⑱ Bus Bays, ⑨ Moto Zones, ⑬ Yellow Grids
  const symbolMatCache = new Map<PavementSymbolItem['kind'], THREE.MeshStandardMaterial>();
  for (const sym of PAVEMENT_SYMBOLS) {
    let mat = symbolMatCache.get(sym.kind);
    if (!mat) {
      const tex = trackTex(createPavementSymbolTexture(sym.kind, renderer));
      mat = makeMarkingMat({
        map: tex,
        transparent: true,
        alphaTest: 0.1,
      });
      symbolMatCache.set(sym.kind, mat);
    }

    const s = sampleRoadGeometry(sym.chainage);
    const w = sym.width ?? (sym.kind.startsWith('junction_') ? 1.8 : 1.7);
    const l = sym.length ?? (sym.kind.startsWith('junction_') ? 1.8 : sym.kind === 'legend_50' ? 3.2 : 4.8);
    const planeGeo = trackGeo(new THREE.PlaneGeometry(w, l));
    planeGeo.rotateX(-Math.PI / 2);

    const mesh = new THREE.Mesh(planeGeo, mat);
    const x = s.localX + s.rightDirX * sym.uOffset;
    const z = s.localZ + s.rightDirZ * sym.uOffset;
    const y = (s.surfaceElevAtOffset(sym.uOffset) - BASE_ELEV_REF) * vExag + (sym.kind === 'yellow_grid' ? 0.024 : 0.028);
    mesh.position.set(x, y, z);

    // Orient along road tangent (dirSign = +1 faces increasing chainage, -1 faces decreasing chainage)
    const roadYaw = Math.atan2(s.fwdX, s.fwdZ);
    mesh.rotation.y = sym.dirSign === 1 ? roadYaw + Math.PI : roadYaw;
    root.add(mesh);
  }

  // 10. 回復型警示桿 (Flexible Yellow/Orange Reflective Bollards @ 1m spacing, Sheet T-2-07)
  const bollardPositions: Array<{ x: number; y: number; z: number }> = [];
  for (const run of FLEXIBLE_BOLLARD_RUNS) {
    const count = Math.max(2, run.count);
    const uEnd = run.endUOffset ?? run.uOffset;
    for (let i = 0; i < count; i++) {
      const t = i / (count - 1);
      const ch = run.startCh + (run.endCh - run.startCh) * t;
      // Smooth curved arc outward when endUOffset differs (e.g. SW intersection corner radius)
      const u = run.uOffset + (uEnd - run.uOffset) * (t * t);
      const s = sampleRoadGeometry(ch);
      const x = s.localX + s.rightDirX * u;
      const z = s.localZ + s.rightDirZ * u;
      const uElev = Math.max(-5.75, Math.min(6.35, u));
      const y = (s.surfaceElevAtOffset(uElev) - BASE_ELEV_REF) * vExag;
      bollardPositions.push({ x, y, z });
    }
  }
  if (bollardPositions.length > 0) {
    const bollardPostGeo = trackGeo(new THREE.CylinderGeometry(0.042, 0.046, 0.75, 8));
    const bollardBaseGeo = trackGeo(new THREE.CylinderGeometry(0.1, 0.11, 0.04, 8));
    const bollardBandGeo = trackGeo(new THREE.CylinderGeometry(0.045, 0.045, 0.12, 8));

    const bollardMat = trackMat(
      new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.4, metalness: 0.08 })
    );
    const bollardBaseMat = trackMat(
      new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.75 })
    );
    const bollardReflMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        emissive: 0xe2e8f0,
        emissiveIntensity: 0.35,
        roughness: 0.25,
      })
    );

    const postInst = new THREE.InstancedMesh(bollardPostGeo, bollardMat, bollardPositions.length);
    const baseInst = new THREE.InstancedMesh(bollardBaseGeo, bollardBaseMat, bollardPositions.length);
    const bandInst = new THREE.InstancedMesh(bollardBandGeo, bollardReflMat, bollardPositions.length);

    bollardPositions.forEach((p, idx) => {
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);

      dummy.position.set(p.x, p.y + 0.38, p.z);
      dummy.updateMatrix();
      postInst.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(p.x, p.y + 0.02, p.z);
      dummy.updateMatrix();
      baseInst.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(p.x, p.y + 0.56, p.z);
      dummy.updateMatrix();
      bandInst.setMatrixAt(idx, dummy.matrix);
    });

    [postInst, baseInst, bandInst].forEach((inst) => {
      inst.instanceMatrix.needsUpdate = true;
      inst.computeBoundingSphere();
      root.add(inst);
    });
  }

  // 11. 3D Traffic Signs, D80 Stainless Convex Mirrors & Taoyuan Alley Nameplates (Clickable on Layer 1)
  const postMetalMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xbcc6d0, roughness: 0.32, metalness: 0.74 })
  );
  const selectedMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x2563eb,
      emissive: 0x1d4ed8,
      emissiveIntensity: 0.4,
      roughness: 0.3,
    })
  );
  const hazardTex = trackTex(createSignHazardTexture());
  const hazardMat = trackMat(
    new THREE.MeshStandardMaterial({ map: hazardTex, roughness: 0.45 })
  );
  const mirrorGlassMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      metalness: 0.95,
      roughness: 0.06,
    })
  );
  const mirrorHoodMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.42, metalness: 0.15 })
  );
  const signBackMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.5, metalness: 0.4 })
  );
  const hitProxyMat = trackMat(new THREE.MeshBasicMaterial({ visible: false }));
  const selectRingMat = trackMat(
    new THREE.MeshBasicMaterial({ color: 0x2563eb, side: THREE.DoubleSide })
  );

  const stdPostGeo = trackGeo(new THREE.CylinderGeometry(0.038, 0.038, 2.75, 8));
  const stdBandGeo = trackGeo(new THREE.CylinderGeometry(0.041, 0.041, 0.75, 8, 1, true));
  const mirrorDiscGeo = trackGeo(new THREE.CylinderGeometry(0.41, 0.41, 0.07, 16));
  mirrorDiscGeo.rotateX(Math.PI / 2);
  const mirrorRimGeo = trackGeo(new THREE.TorusGeometry(0.42, 0.04, 8, 20));
  const signPlateGeo = trackGeo(new THREE.BoxGeometry(0.88, 0.88, 0.03));
  const alleyPlateGeo = trackGeo(new THREE.BoxGeometry(0.95, 0.42, 0.03));
  const dirBoardGeo = trackGeo(new THREE.BoxGeometry(2.1, 1.45, 0.06));
  const dirPostGeo = trackGeo(new THREE.CylinderGeometry(0.055, 0.055, 4.1, 8));
  const hitCylGeo = trackGeo(new THREE.CylinderGeometry(0.65, 0.65, 3.6, 8));
  const selectRingGeo = trackGeo(new THREE.RingGeometry(0.32, 0.52, 20));
  selectRingGeo.rotateX(-Math.PI / 2);

  // Cache standard non-unique sign face materials
  const genericSignFaceCache = new Map<string, THREE.MeshStandardMaterial>();

  for (const sign of signs) {
    const isSelected = sign.id === selectedSignId;
    const g = new THREE.Group();
    g.name = sign.id;

    const baseY = (sign.baseElev - BASE_ELEV_REF) * vExag;
    g.position.set(sign.localX, baseY, sign.localZ);

    const roadYaw = Math.atan2(sign.fwdX, sign.fwdZ);
    // Orient front face (+Z in local sign space) toward approaching vehicles or alley opening
    if (sign.faceDirSign === 1) {
      g.rotation.y = roadYaw + Math.PI;
    } else if (sign.faceDirSign === -1) {
      g.rotation.y = roadYaw;
    } else {
      // Convex mirrors angled 45° across intersection corner
      g.rotation.y = roadYaw + (sign.side === 'left' ? -Math.PI * 0.35 : Math.PI * 0.35);
    }

    const metalMat = isSelected ? selectedMat : postMetalMat;

    if (sign.kind === 'mirror_D80') {
      const post = new THREE.Mesh(stdPostGeo, metalMat);
      post.position.y = 1.38;
      post.castShadow = true;
      g.add(post);

      const band = new THREE.Mesh(stdBandGeo, hazardMat);
      band.position.y = 1.25;
      g.add(band);

      const disc = new THREE.Mesh(mirrorDiscGeo, mirrorGlassMat);
      disc.position.set(0, 2.75, 0.06);
      g.add(disc);

      const rim = new THREE.Mesh(mirrorRimGeo, mirrorHoodMat);
      rim.position.set(0, 2.75, 0.08);
      g.add(rim);
    } else if (sign.kind === 'direction_board') {
      // Twin galvanized steel posts + large green direction board (指21/22/23)
      const pL = new THREE.Mesh(dirPostGeo, metalMat);
      pL.position.set(-0.62, 2.05, 0);
      pL.castShadow = true;
      g.add(pL);

      const pR = new THREE.Mesh(dirPostGeo, metalMat);
      pR.position.set(0.62, 2.05, 0);
      pR.castShadow = true;
      g.add(pR);

      const key = `${sign.kind}`;
      let faceMat = genericSignFaceCache.get(key);
      if (!faceMat) {
        const tex = trackTex(createTrafficSignTexture(sign.kind, sign.label, renderer));
        faceMat = trackMat(new THREE.MeshStandardMaterial({ map: tex, roughness: 0.42 }));
        genericSignFaceCache.set(key, faceMat);
      }

      const board = new THREE.Mesh(dirBoardGeo, [
        signBackMat,
        signBackMat,
        signBackMat,
        signBackMat,
        faceMat,
        signBackMat,
      ]);
      board.position.set(0, 3.45, 0.06);
      board.castShadow = true;
      g.add(board);
    } else {
      // Standard single-post traffic sign or Taoyuan alley nameplate
      const post = new THREE.Mesh(stdPostGeo, metalMat);
      post.position.y = 1.38;
      post.castShadow = true;
      g.add(post);

      const band = new THREE.Mesh(stdBandGeo, hazardMat);
      band.position.y = 1.15;
      g.add(band);

      const cacheKey = sign.kind === 'alley_nameplate' ? `${sign.kind}:${sign.label}` : sign.kind;
      let faceMat = genericSignFaceCache.get(cacheKey);
      if (!faceMat) {
        const tex = trackTex(createTrafficSignTexture(sign.kind, sign.label, renderer));
        faceMat = trackMat(
          new THREE.MeshStandardMaterial({
            map: tex,
            transparent: sign.kind !== 'alley_nameplate' && sign.kind !== 'chevron_guide',
            alphaTest: 0.15,
            roughness: 0.38,
          })
        );
        genericSignFaceCache.set(cacheKey, faceMat);
      }

      const isAlley = sign.kind === 'alley_nameplate';
      const plate = new THREE.Mesh(
        isAlley ? alleyPlateGeo : signPlateGeo,
        isAlley
          ? [signBackMat, signBackMat, signBackMat, signBackMat, faceMat, faceMat]
          : [signBackMat, signBackMat, signBackMat, signBackMat, faceMat, signBackMat]
      );
      plate.position.set(0, isAlley ? 2.55 : 2.65, 0.05);
      plate.castShadow = true;
      g.add(plate);
    }

    if (isSelected) {
      const ring = new THREE.Mesh(selectRingGeo, selectRingMat);
      ring.position.y = 0.08;
      g.add(ring);
    }

    const hit = new THREE.Mesh(hitCylGeo, hitProxyMat);
    hit.position.y = 1.8;
    hit.layers.set(1);
    hit.userData.signId = sign.id;
    g.add(hit);
    clickables.push(hit);

    root.add(g);
  }

  return {
    root,
    clickables,
    dispose: () => {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      textures.forEach((t) => t.dispose());
    },
  };
}
