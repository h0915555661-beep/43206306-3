import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { BASE_ELEV_REF } from '../data/roadProjectData';
import { CROSS_ROAD_BRANCHES, type CrossRoadBranch } from '../data/crossRoadsData';
import { sampleRoadGeometry } from '../data/roadMarkingsData';

export interface CrossRoadsBuildResult {
  pavementMesh: THREE.Mesh;
  subbaseMesh: THREE.Mesh;
  curbsMesh: THREE.Mesh;
  markingsGroup: THREE.Group;
  hsrContextGroup: THREE.Group;
  dispose: () => void;
}

interface RibbonSample {
  x: number;
  z: number;
  y: number;
  rx: number;
  rz: number;
  dist: number;
  halfW: number;
}

/**
 * Computes mitered per-vertex right vectors and smooth bellmouth curb-return flare half-widths
 * along any cross-road polyline.
 */
function sampleCrossRoadProfile(
  branch: CrossRoadBranch,
  vExag: number
): RibbonSample[] {
  const pts = branch.points;
  const n = pts.length;
  const segDirs: Array<{ fx: number; fz: number; len: number }> = [];

  for (let i = 0; i < n - 1; i++) {
    const dx = pts[i + 1].x - pts[i].x;
    const dz = pts[i + 1].z - pts[i].z;
    const len = Math.hypot(dx, dz) || 1;
    segDirs.push({ fx: dx / len, fz: dz / len, len });
  }

  const samples: RibbonSample[] = [];
  let accum = 0;

  for (let i = 0; i < n; i++) {
    if (i > 0) accum += segDirs[i - 1].len;

    // Right vector for segment direction (fx, fz) is (-fz, fx), guaranteeing +Y upward top winding
    let rx = 0;
    let rz = 0;
    if (i === 0) {
      rx = -segDirs[0].fz;
      rz = segDirs[0].fx;
    } else if (i === n - 1) {
      rx = -segDirs[n - 2].fz;
      rz = segDirs[n - 2].fx;
    } else {
      const r0x = -segDirs[i - 1].fz;
      const r0z = segDirs[i - 1].fx;
      const r1x = -segDirs[i].fz;
      const r1z = segDirs[i].fx;
      const mx = r0x + r1x;
      const mz = r0z + r1z;
      const mLen = Math.hypot(mx, mz);
      if (mLen > 0.15) {
        rx = mx / mLen;
        rz = mz / mLen;
        // Clamp miter scale to avoid spikes on sharp rural alley bends
        const dot = Math.max(0.55, rx * r1x + rz * r1z);
        const miterScale = Math.min(1.45, 1 / dot);
        rx *= miterScale;
        rz *= miterScale;
      } else {
        rx = r1x;
        rz = r1z;
      }
    }

    // Smooth quadratic curb-return bellmouth flare near the main road edge (5.2m ~ 5.2m + flareLength)
    let flare = 0;
    if (branch.flareExtra > 0 && branch.flareLength > 0) {
      const flareStart = branch.side === 'terminal' ? 4.0 : 5.2;
      if (accum <= flareStart) {
        flare = branch.flareExtra;
      } else if (accum < flareStart + branch.flareLength) {
        const t = (accum - flareStart) / branch.flareLength;
        flare = branch.flareExtra * (1 - t) * (1 - t);
      }
    }

    const halfW = branch.width / 2 + flare;
    const y = (pts[i].elev - BASE_ELEV_REF) * vExag;
    samples.push({ x: pts[i].x, z: pts[i].z, y, rx, rz, dist: accum, halfW });
  }

  return samples;
}

/**
 * Builds a solid 3D lofted prism along a cross-road sample array between lateral offsets
 * uLeftFn(sample) and uRightFn(sample), with topDy / bottomDy vertical offsets (world units).
 */
function buildSampledPrismGeometry(
  samples: RibbonSample[],
  uLeftFn: (s: RibbonSample) => number,
  uRightFn: (s: RibbonSample) => number,
  topDy: number,
  bottomDy: number,
  uvRepeatPerMeter = 0.09,
  minDist = 0
): THREE.BufferGeometry | null {
  // Trim samples before minDist (with exact interpolation at minDist boundary)
  const trimmed: RibbonSample[] = [];
  if (minDist <= 0) {
    trimmed.push(...samples);
  } else {
    for (let i = 0; i < samples.length; i++) {
      const s = samples[i];
      if (s.dist >= minDist) {
        if (trimmed.length === 0 && i > 0 && samples[i - 1].dist < minDist) {
          const prev = samples[i - 1];
          const t = (minDist - prev.dist) / Math.max(0.001, s.dist - prev.dist);
          trimmed.push({
            x: prev.x + (s.x - prev.x) * t,
            z: prev.z + (s.z - prev.z) * t,
            y: prev.y + (s.y - prev.y) * t,
            rx: prev.rx + (s.rx - prev.rx) * t,
            rz: prev.rz + (s.rz - prev.rz) * t,
            dist: minDist,
            halfW: prev.halfW + (s.halfW - prev.halfW) * t,
          });
        }
        trimmed.push(s);
      }
    }
  }

  if (trimmed.length < 2) return null;

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const pt = (s: RibbonSample, u: number, dy: number): [number, number, number] => [
    s.x + s.rx * u,
    s.y + dy,
    s.z + s.rz * u,
  ];

  const pushStrip = (
    pA: (s: RibbonSample) => [number, number, number],
    pB: (s: RibbonSample) => [number, number, number]
  ) => {
    const baseVertex = positions.length / 3;
    const startDist = trimmed[0].dist;
    for (let i = 0; i < trimmed.length; i++) {
      const s = trimmed[i];
      const vCoord = (s.dist - startDist) * uvRepeatPerMeter;
      const a = pA(s);
      const b = pB(s);
      positions.push(a[0], a[1], a[2], b[0], b[1], b[2]);
      uvs.push(0, vCoord, 1, vCoord);
    }
    for (let i = 0; i < trimmed.length - 1; i++) {
      const i0 = baseVertex + i * 2;
      const i1 = i0 + 1;
      const i2 = i0 + 2;
      const i3 = i0 + 3;
      indices.push(i0, i1, i2, i1, i3, i2);
    }
  };

  // Top surface (+Y normal)
  pushStrip((s) => pt(s, uLeftFn(s), topDy), (s) => pt(s, uRightFn(s), topDy));
  // Left side wall
  pushStrip((s) => pt(s, uLeftFn(s), bottomDy), (s) => pt(s, uLeftFn(s), topDy));
  // Right side wall
  pushStrip((s) => pt(s, uRightFn(s), topDy), (s) => pt(s, uRightFn(s), bottomDy));

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a flat top-only surface ribbon for crisp painted road markings on extended cross-roads.
 */
function buildMarkingStripGeometry(
  samples: RibbonSample[],
  uLeftFn: (s: RibbonSample) => number,
  uRightFn: (s: RibbonSample) => number,
  yLift: number,
  minDist: number,
  maxDist = Infinity
): THREE.BufferGeometry | null {
  const segSamples: RibbonSample[] = [];
  for (let i = 0; i < samples.length; i++) {
    const s = samples[i];
    if (s.dist < minDist) continue;
    if (segSamples.length === 0 && i > 0 && samples[i - 1].dist < minDist) {
      const prev = samples[i - 1];
      const t = (minDist - prev.dist) / Math.max(0.001, s.dist - prev.dist);
      segSamples.push({
        x: prev.x + (s.x - prev.x) * t,
        z: prev.z + (s.z - prev.z) * t,
        y: prev.y + (s.y - prev.y) * t,
        rx: prev.rx + (s.rx - prev.rx) * t,
        rz: prev.rz + (s.rz - prev.rz) * t,
        dist: minDist,
        halfW: prev.halfW + (s.halfW - prev.halfW) * t,
      });
    }
    if (s.dist > maxDist) {
      if (i > 0 && samples[i - 1].dist < maxDist) {
        const prev = samples[i - 1];
        const t = (maxDist - prev.dist) / Math.max(0.001, s.dist - prev.dist);
        segSamples.push({
          x: prev.x + (s.x - prev.x) * t,
          z: prev.z + (s.z - prev.z) * t,
          y: prev.y + (s.y - prev.y) * t,
          rx: prev.rx + (s.rx - prev.rx) * t,
          rz: prev.rz + (s.rz - prev.rz) * t,
          dist: maxDist,
          halfW: prev.halfW + (s.halfW - prev.halfW) * t,
        });
      }
      break;
    }
    segSamples.push(s);
  }
  if (segSamples.length < 2) return null;

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const startD = segSamples[0].dist;

  for (let i = 0; i < segSamples.length; i++) {
    const s = segSamples[i];
    const uL = uLeftFn(s);
    const uR = uRightFn(s);
    const v = (s.dist - startD) * 0.1;
    positions.push(
      s.x + s.rx * uL,
      s.y + yLift,
      s.z + s.rz * uL,
      s.x + s.rx * uR,
      s.y + yLift,
      s.z + s.rz * uR
    );
    uvs.push(0, v, 1, v);
  }
  for (let i = 0; i < segSamples.length - 1; i++) {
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

/**
 * Builds the south-end 台31線 高鐵南路七段 central landscaped median islands + Taiwan HSR elevated viaduct
 * so the major terminal arterial intersection at 2k+925.50 matches Google Maps / Google Earth context.
 */
function buildThsrTerminalContext(
  vExag: number,
  mats: {
    concrete: THREE.Material;
    ditch: THREE.Material;
    sidewalk: THREE.Material;
  },
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T,
  trackMat: <T extends THREE.Material>(m: T) => T
): THREE.Group {
  const group = new THREE.Group();
  group.name = '台31線高鐵南路七段分隔島與高鐵高架橋';

  // Midpoint between Northbound carriageway (197.48, 630.48) and Southbound carriageway (206.5, 652.0)
  const midX = (197.48 + 206.5) / 2;
  const midZ = (630.48 + 652.0) / 2;
  const baseY = (105.56 - BASE_ELEV_REF) * vExag;

  // Direction along 高鐵南路七段 (East-Northeast vector)
  const dirX = 319.8 - 197.48;
  const dirZ = 573.3 - 630.48;
  const yaw = Math.atan2(dirX, dirZ);

  group.position.set(midX, baseY, midZ);
  group.rotation.y = yaw;

  const greenMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x4d7c4f,
      roughness: 0.92,
      metalness: 0.01,
    })
  );

  // Two landscaped median islands flanking the 楊新路四段 crossing (opening ~24m wide for cross traffic)
  const islandLen = 112;
  const islandW = 10.6;
  const curbGeo = trackGeo(new THREE.BoxGeometry(islandW, 0.28, islandLen));
  const turfGeo = trackGeo(new THREE.BoxGeometry(islandW - 0.8, 0.34, islandLen - 0.8));

  for (const sign of [-1, 1]) {
    const zCenter = sign * (12.5 + islandLen / 2);
    const curb = new THREE.Mesh(curbGeo, mats.sidewalk);
    curb.position.set(0, 0.14, zCenter);
    curb.receiveShadow = true;
    group.add(curb);

    const turf = new THREE.Mesh(turfGeo, greenMat);
    turf.position.set(0, 0.18, zCenter);
    turf.receiveShadow = true;
    group.add(turf);
  }

  // Subtle architectural Taiwan HSR Elevated Viaduct (高鐵高架橋) running down the center of 台31線
  const viaductClearH = 9.4;
  const girderGeo = trackGeo(new THREE.BoxGeometry(11.6, 2.2, 248));
  const girder = new THREE.Mesh(girderGeo, mats.concrete);
  girder.position.set(0, viaductClearH + 1.1, 0);
  girder.castShadow = true;
  girder.receiveShadow = true;
  group.add(girder);

  // Noise barrier parapets on both sides of the HSR deck
  const barrierGeo = trackGeo(new THREE.BoxGeometry(0.45, 1.45, 248));
  for (const xOff of [-5.55, 5.55]) {
    const barrier = new THREE.Mesh(barrierGeo, mats.sidewalk);
    barrier.position.set(xOff, viaductClearH + 2.75, 0);
    group.add(barrier);
  }

  // Octagonal HSR concrete piers spaced at 32m along the median (leaving clear 34m span over 楊新路四段)
  const pierPositions = [-108, -76, -44, -18, 18, 44, 76, 108];
  const pierGeo = trackGeo(new THREE.CylinderGeometry(1.55, 1.75, viaductClearH, 8));
  const capGeo = trackGeo(new THREE.BoxGeometry(7.2, 1.1, 3.2));
  for (const pz of pierPositions) {
    const pier = new THREE.Mesh(pierGeo, mats.ditch);
    pier.position.set(0, viaductClearH / 2, pz);
    pier.castShadow = true;
    group.add(pier);

    const cap = new THREE.Mesh(capGeo, mats.concrete);
    cap.position.set(0, viaductClearH - 0.3, pz);
    group.add(cap);
  }

  return group;
}

/**
 * Interpolates a RibbonSample and segment unit direction at any exact distance `targetDist` along a branch.
 */
function sampleRibbonAtDist(
  samples: RibbonSample[],
  targetDist: number
): { sample: RibbonSample; fx: number; fz: number } {
  for (let i = 0; i < samples.length - 1; i++) {
    const a = samples[i];
    const b = samples[i + 1];
    if (targetDist <= b.dist || i === samples.length - 2) {
      const seg = Math.max(0.001, b.dist - a.dist);
      const t = Math.max(0, Math.min(1, (targetDist - a.dist) / seg));
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const dLen = Math.hypot(dx, dz) || 1;
      const fx = dx / dLen;
      const fz = dz / dLen;
      return {
        sample: {
          x: a.x + dx * t,
          z: a.z + dz * t,
          y: a.y + (b.y - a.y) * t,
          rx: -fz,
          rz: fx,
          dist: targetDist,
          halfW: a.halfW + (b.halfW - a.halfW) * t,
        },
        fx,
        fz,
      };
    }
  }
  const last = samples[samples.length - 1];
  const prev = samples[Math.max(0, samples.length - 2)];
  const dLen = Math.hypot(last.x - prev.x, last.z - prev.z) || 1;
  return {
    sample: last,
    fx: (last.x - prev.x) / dLen,
    fz: (last.z - prev.z) / dLen,
  };
}

/**
 * Builds a seamless 3D cubic-Hermite bellmouth junction apron bridging from the main road AC edge
 * (exact main-road elevation & grade across the full carved sidewalk opening [chStart..chEnd])
 * directly into the side road cross-section at `joinDist` (exact shared vertices & C1 tangent),
 * plus matching subbase and curved concrete curb-return walls from the main road ROW (±7.5m) to `joinDist`.
 */
function buildSideRoadJunctionApron(
  branch: CrossRoadBranch,
  joinSample: RibbonSample,
  joinDir: { fx: number; fz: number },
  topLift: number,
  vExag: number
): {
  pavement: THREE.BufferGeometry;
  subbase: THREE.BufferGeometry;
  curbs: THREE.BufferGeometry[];
} {
  const isLeft = branch.side === 'left';
  // Tuck 0.20m inside the main road AC edge (-5.8m left / +6.4m right) so there is zero hairline crack
  const uInner = isLeft ? -5.6 : 6.2;
  const chStart = Math.max(1625.0, branch.anchorChainage - branch.sidewalkGapHalfSpan - 0.08);
  const chEnd = Math.min(2925.5, branch.anchorChainage + branch.sidewalkGapHalfSpan + 0.08);

  const mainMid = sampleRoadGeometry(branch.anchorChainage);
  const bNegX = joinSample.x - joinSample.rx * joinSample.halfW;
  const bNegZ = joinSample.z - joinSample.rz * joinSample.halfW;
  const bPosX = joinSample.x + joinSample.rx * joinSample.halfW;
  const bPosZ = joinSample.z + joinSample.rz * joinSample.halfW;

  // Match s=0 to the chStart (North) edge and s=1 to the chEnd (South) edge so the apron never twists
  const dotFwd = (bPosX - bNegX) * mainMid.fwdX + (bPosZ - bNegZ) * mainMid.fwdZ;
  const end0X = dotFwd >= 0 ? bNegX : bPosX;
  const end0Z = dotFwd >= 0 ? bNegZ : bPosZ;
  const end1X = dotFwd >= 0 ? bPosX : bNegX;
  const end1Z = dotFwd >= 0 ? bPosZ : bNegZ;

  const outSign = isLeft ? -1 : 1;
  const M = 10;
  const K = 10;

  interface GridPt {
    x: number;
    y: number;
    z: number;
    u: number;
    v: number;
    outDist: number;
  }

  const p0List: Array<{ x: number; y: number; z: number; outX: number; outZ: number }> = [];
  const p1List: Array<{ x: number; y: number; z: number }> = [];
  const y1 = joinSample.y + topLift;

  for (let j = 0; j <= K; j++) {
    const s = j / K;
    const ch = chStart + (chEnd - chStart) * s;
    const ms = sampleRoadGeometry(ch);
    const x0 = ms.localX + ms.rightDirX * uInner;
    const z0 = ms.localZ + ms.rightDirZ * uInner;
    // Match exact main-road surface elevation along grade & superelevation (-4mm micro-seat under main AC)
    const y0 = (ms.surfaceElevAtOffset(uInner) - BASE_ELEV_REF) * vExag - 0.004;
    p0List.push({
      x: x0,
      y: y0,
      z: z0,
      outX: ms.rightDirX * outSign,
      outZ: ms.rightDirZ * outSign,
    });
    p1List.push({
      x: end0X + (end1X - end0X) * s,
      y: y1,
      z: end0Z + (end1Z - end0Z) * s,
    });
  }

  const grid: GridPt[][] = [];
  for (let i = 0; i <= M; i++) {
    const t = i / M;
    const t2 = t * t;
    const t3 = t2 * t;
    const h00 = 2 * t3 - 3 * t2 + 1;
    const h10 = t3 - 2 * t2 + t;
    const h01 = -2 * t3 + 3 * t2;
    const h11 = t3 - t2;
    const yBlend = 3 * t2 - 2 * t3;

    const row: GridPt[] = [];
    for (let j = 0; j <= K; j++) {
      const s = j / K;
      const a = p0List[j];
      const b = p1List[j];
      const chord = Math.hypot(b.x - a.x, b.z - a.z);
      const edgeFactor = Math.abs(s - 0.5) * 2;
      const t0Scale = chord * (0.52 + 0.24 * edgeFactor);
      const t1Scale = chord * (0.45 + 0.14 * edgeFactor);

      const x = h00 * a.x + h10 * (a.outX * t0Scale) + h01 * b.x + h11 * (joinDir.fx * t1Scale);
      const z = h00 * a.z + h10 * (a.outZ * t0Scale) + h01 * b.z + h11 * (joinDir.fz * t1Scale);
      const y = a.y * (1 - yBlend) + b.y * yBlend;

      const relX = x - mainMid.localX;
      const relZ = z - mainMid.localZ;
      const outDist = (relX * mainMid.rightDirX + relZ * mainMid.rightDirZ) * outSign;

      row.push({ x, y, z, u: s, v: t * chord * 0.09, outDist });
    }
    grid.push(row);
  }

  // Verify +Y upward winding dynamically from center quad
  const gA = grid[0][0];
  const gB = grid[0][K];
  const gC = grid[M][0];
  const crossY = (gB.z - gA.z) * (gC.x - gA.x) - (gB.x - gA.x) * (gC.z - gA.z);
  const flipTop = crossY < 0;

  const buildApronSlab = (dyTop: number, dyBot: number): THREE.BufferGeometry => {
    const pos: number[] = [];
    const uv: number[] = [];
    const idx: number[] = [];

    // Top surface grid
    for (let i = 0; i <= M; i++) {
      for (let j = 0; j <= K; j++) {
        const p = grid[i][j];
        pos.push(p.x, p.y + dyTop, p.z);
        uv.push(p.u, p.v);
      }
    }
    const stride = K + 1;
    for (let i = 0; i < M; i++) {
      for (let j = 0; j < K; j++) {
        const a = i * stride + j;
        const b = a + 1;
        const c = (i + 1) * stride + j;
        const d = c + 1;
        if (!flipTop) idx.push(a, b, c, b, d, c);
        else idx.push(a, c, b, b, c, d);
      }
    }

    // Outer edge skirts along j=0 and j=K
    const addEdgeSkirt = (col: number, reverseWinding: boolean) => {
      const base = pos.length / 3;
      for (let i = 0; i <= M; i++) {
        const p = grid[i][col];
        pos.push(p.x, p.y + dyTop, p.z, p.x, p.y + dyBot, p.z);
        uv.push(0, p.v, 1, p.v);
      }
      for (let i = 0; i < M; i++) {
        const i0 = base + i * 2;
        if (!reverseWinding) idx.push(i0, i0 + 1, i0 + 2, i0 + 1, i0 + 3, i0 + 2);
        else idx.push(i0, i0 + 2, i0 + 1, i0 + 1, i0 + 2, i0 + 3);
      }
    };
    addEdgeSkirt(0, flipTop);
    addEdgeSkirt(K, !flipTop);

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    return geo;
  };

  // Curved concrete curb-return walls along j=0 and j=K starting cleanly outside ±7.50m main road ROW
  const curbs: THREE.BufferGeometry[] = [];
  const curbW = 0.35;
  for (const col of [0, K]) {
    const rawPts: GridPt[] = [];
    for (let i = 0; i <= M; i++) rawPts.push(grid[i][col]);

    const trimmed: GridPt[] = [];
    const rowCutoff = 7.48;
    for (let i = 0; i < rawPts.length; i++) {
      const p = rawPts[i];
      if (p.outDist >= rowCutoff) {
        if (trimmed.length === 0 && i > 0 && rawPts[i - 1].outDist < rowCutoff) {
          const prev = rawPts[i - 1];
          const f = (rowCutoff - prev.outDist) / Math.max(0.001, p.outDist - prev.outDist);
          trimmed.push({
            x: prev.x + (p.x - prev.x) * f,
            y: prev.y + (p.y - prev.y) * f,
            z: prev.z + (p.z - prev.z) * f,
            u: prev.u,
            v: prev.v + (p.v - prev.v) * f,
            outDist: rowCutoff,
          });
        }
        trimmed.push(p);
      }
    }
    if (trimmed.length < 2) continue;

    // Outward normal away from apron centerline
    const innerCol = col === 0 ? 1 : K - 1;
    const midOuter = grid[Math.floor(M / 2)][col];
    const midInner = grid[Math.floor(M / 2)][innerCol];
    const refOutX = midOuter.x - midInner.x;
    const refOutZ = midOuter.z - midInner.z;

    const curbSamples: RibbonSample[] = [];
    let cAccum = 0;
    for (let i = 0; i < trimmed.length; i++) {
      if (i > 0) {
        cAccum += Math.hypot(trimmed[i].x - trimmed[i - 1].x, trimmed[i].z - trimmed[i - 1].z);
      }
      const pPrev = trimmed[Math.max(0, i - 1)];
      const pNext = trimmed[Math.min(trimmed.length - 1, i + 1)];
      const tx = pNext.x - pPrev.x;
      const tz = pNext.z - pPrev.z;
      const tLen = Math.hypot(tx, tz) || 1;
      let nx = -tz / tLen;
      let nz = tx / tLen;
      if (nx * refOutX + nz * refOutZ < 0) {
        nx = -nx;
        nz = -nz;
      }
      curbSamples.push({
        x: trimmed[i].x,
        z: trimmed[i].z,
        y: trimmed[i].y,
        rx: nx,
        rz: nz,
        dist: cAccum,
        halfW: curbW,
      });
    }
    const cGeo = buildSampledPrismGeometry(
      curbSamples,
      () => 0,
      () => curbW,
      0.08,
      -0.35,
      0.2,
      0
    );
    if (cGeo) {
      // Ensure top faces point +Y (if outward normal was on left of tangent, reverse triangle winding)
      const normAttr = cGeo.attributes.normal;
      if (normAttr && normAttr.getY(0) < 0) {
        const indexAttr = cGeo.index;
        if (indexAttr) {
          for (let k = 0; k < indexAttr.count; k += 3) {
            const bIdx = indexAttr.getX(k + 1);
            const cIdx = indexAttr.getX(k + 2);
            indexAttr.setX(k + 1, cIdx);
            indexAttr.setX(k + 2, bIdx);
          }
          indexAttr.needsUpdate = true;
          cGeo.computeVertexNormals();
        }
      }
      curbs.push(cGeo);
    }
  }

  return {
    pavement: buildApronSlab(0, -0.22),
    subbase: buildApronSlab(-0.22, -0.85),
    curbs,
  };
}

/**
 * Builds all 28 Google Maps / OSM-aligned extended cross-roads, seamless bellmouth junction aprons,
 * curved concrete curb returns, painted lane/edge markings, and the 台31線 高鐵南路七段 terminal context.
 */
export function buildCrossRoadsScene(
  vExag: number,
  sharedMaterials: {
    asphaltSolid: THREE.MeshStandardMaterial;
    concrete: THREE.MeshStandardMaterial;
    ditch: THREE.MeshStandardMaterial;
    sidewalk: THREE.MeshStandardMaterial;
  }
): CrossRoadsBuildResult {
  const localGeos: THREE.BufferGeometry[] = [];
  const localMats: THREE.Material[] = [];
  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    localGeos.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    localMats.push(m);
    return m;
  };

  const pavementGeos: THREE.BufferGeometry[] = [];
  const subbaseGeos: THREE.BufferGeometry[] = [];
  const curbGeos: THREE.BufferGeometry[] = [];
  const whiteMarkingGeos: THREE.BufferGeometry[] = [];
  const yellowMarkingGeos: THREE.BufferGeometry[] = [];

  for (const branch of CROSS_ROAD_BRANCHES) {
    const samples = sampleCrossRoadProfile(branch, vExag);
    if (samples.length < 2) continue;

    const totalDist = samples[samples.length - 1].dist;
    const isSideRoad = branch.side === 'left' || branch.side === 'right';
    const isNorthCont = branch.id === 'cr-north-main';
    const isSouthThrough = branch.id === 'cr-south-main';

    // Asymmetric lateral bounds for north/south main-corridor continuations so they match
    // the exact main road AC (-5.8m left to +6.4m right) with 0.0mm lateral step!
    const uLeftFn = isSouthThrough
      ? (s: RibbonSample) => -(5.8 + Math.max(0, s.halfW - branch.width / 2))
      : isNorthCont
        ? () => -6.4
        : (s: RibbonSample) => -s.halfW;
    const uRightFn = isSouthThrough
      ? (s: RibbonSample) => 6.4 + Math.max(0, s.halfW - branch.width / 2)
      : isNorthCont
        ? () => 5.8
        : (s: RibbonSample) => s.halfW;

    const topLift = branch.side === 'terminal' ? -0.004 : -0.016;
    let absDirLat = 1;
    let paveStart = 0;

    if (isSideRoad && branch.carveMainSidewalk) {
      const mainS = sampleRoadGeometry(branch.anchorChainage);
      const p0 = branch.points[0];
      const p1 = branch.points[1];
      const segLen = Math.hypot(p1.x - p0.x, p1.z - p0.z) || 1;
      const bFx = (p1.x - p0.x) / segLen;
      const bFz = (p1.z - p0.z) / segLen;
      absDirLat = Math.max(0.45, Math.abs(bFx * mainS.rightDirX + bFz * mainS.rightDirZ));

      // Place apron outer join cleanly outside ±7.50m ROW on both sides of the branch
      const joinDist = Math.min(
        totalDist - 2.0,
        Math.max(8.8, (7.8 + (branch.width / 2) * 0.55) / absDirLat)
      );
      paveStart = joinDist;

      const { sample: joinSample, fx: jFx, fz: jFz } = sampleRibbonAtDist(samples, joinDist);
      const apron = buildSideRoadJunctionApron(
        branch,
        joinSample,
        { fx: jFx, fz: jFz },
        topLift,
        vExag
      );
      pavementGeos.push(apron.pavement);
      subbaseGeos.push(apron.subbase);
      curbGeos.push(...apron.curbs);
    }

    const pGeo = buildSampledPrismGeometry(
      samples,
      uLeftFn,
      uRightFn,
      topLift,
      topLift - 0.22,
      0.09,
      paveStart
    );
    if (pGeo) pavementGeos.push(pGeo);

    // Subbase / embankment skirt prevents floating edges on fill sections
    const subStart = isSideRoad ? paveStart : 0;
    const sbGeo = buildSampledPrismGeometry(
      samples,
      (s) => uLeftFn(s) - 0.45,
      (s) => uRightFn(s) + 0.45,
      topLift - 0.22,
      topLift - 0.85,
      0.04,
      subStart
    );
    if (sbGeo) subbaseGeos.push(sbGeo);

    // Concrete edge curbs / shoulder borders continuing seamlessly from apron curb returns (paveStart)
    const curbStart =
      branch.hierarchy === 'arterial'
        ? 10.5
        : isSouthThrough
          ? 36.0
          : branch.hierarchy === 'continuation'
            ? 0.5
            : paveStart;
    const curbWidth = branch.hierarchy === 'arterial' ? 0.65 : 0.35;

    const leftCurb = buildSampledPrismGeometry(
      samples,
      (s) => uLeftFn(s) - curbWidth,
      uLeftFn,
      topLift + 0.08,
      topLift - 0.35,
      0.2,
      curbStart
    );
    if (leftCurb) curbGeos.push(leftCurb);

    const rightCurb = buildSampledPrismGeometry(
      samples,
      uRightFn,
      (s) => uRightFn(s) + curbWidth,
      topLift + 0.08,
      topLift - 0.35,
      0.2,
      curbStart
    );
    if (rightCurb) curbGeos.push(rightCurb);

    // White edge lines (15cm) along both sides starting cleanly past the curved bellmouth apron
    const markStart =
      branch.hierarchy === 'arterial'
        ? 10.5
        : isSouthThrough
          ? 36.0
          : branch.hierarchy === 'continuation'
            ? 2.0
            : paveStart;

    const edgeL = buildMarkingStripGeometry(
      samples,
      (s) => uLeftFn(s) + 0.2,
      (s) => uLeftFn(s) + 0.36,
      topLift + 0.025,
      markStart
    );
    if (edgeL) whiteMarkingGeos.push(edgeL);

    const edgeR = buildMarkingStripGeometry(
      samples,
      (s) => uRightFn(s) - 0.36,
      (s) => uRightFn(s) - 0.2,
      topLift + 0.025,
      markStart
    );
    if (edgeR) whiteMarkingGeos.push(edgeR);

    // Center / lane dividers depending on road hierarchy
    if (branch.laneMarking === 'double_yellow') {
      const y1 = buildMarkingStripGeometry(
        samples,
        () => -0.22,
        () => -0.07,
        topLift + 0.028,
        markStart
      );
      const y2 = buildMarkingStripGeometry(
        samples,
        () => 0.07,
        () => 0.22,
        topLift + 0.028,
        markStart
      );
      if (y1) yellowMarkingGeos.push(y1);
      if (y2) yellowMarkingGeos.push(y2);
    } else if (branch.laneMarking === 'dashed_white') {
      // Multi-lane arterial (台31線 高鐵南路七段) has 2 dashed lane lines; connector has 1 center dash
      const laneOffsets = branch.hierarchy === 'arterial' ? [-1.85, 1.85] : [0];
      for (const uOff of laneOffsets) {
        for (let d = markStart + 3; d < totalDist - 2; d += 10) {
          const dash = buildMarkingStripGeometry(
            samples,
            () => uOff - 0.08,
            () => uOff + 0.08,
            topLift + 0.028,
            d,
            Math.min(totalDist, d + 4.2)
          );
          if (dash) whiteMarkingGeos.push(dash);
        }
      }
    }

    // ④ Stop bar (停止線, 40cm wide) placed strictly on the continuing branch prism (>= paveStart)
    // with a crisp 1.85m+ gap behind the main-road zebra crossing (never overlapping or clipping!)
    if (isSideRoad && branch.stopBarWidth > 0) {
      const stopDist = Math.min(totalDist - 1.2, Math.max(paveStart + 0.15, 9.1 / absDirLat));
      const stopHalfW = Math.min(
        branch.width * 0.44,
        Math.max(branch.stopBarWidth / 2, branch.width * 0.32)
      );
      const stopBar = buildMarkingStripGeometry(
        samples,
        () => -stopHalfW,
        () => stopHalfW,
        topLift + 0.028,
        stopDist,
        stopDist + 0.42
      );
      if (stopBar) whiteMarkingGeos.push(stopBar);
    }
  }

  const mergeOrEmpty = (geos: THREE.BufferGeometry[]): THREE.BufferGeometry => {
    if (geos.length === 0) return trackGeo(new THREE.BufferGeometry());
    const merged = mergeGeometries(geos, false);
    geos.forEach((g) => g.dispose());
    return trackGeo(merged);
  };

  const pavementGeo = mergeOrEmpty(pavementGeos);
  const pavementMesh = new THREE.Mesh(pavementGeo, sharedMaterials.asphaltSolid);
  pavementMesh.name = 'ExtendedCrossRoadsAC';
  pavementMesh.receiveShadow = true;
  pavementMesh.castShadow = true;

  const subbaseGeo = mergeOrEmpty(subbaseGeos);
  const subbaseMesh = new THREE.Mesh(subbaseGeo, sharedMaterials.ditch);
  subbaseMesh.name = 'ExtendedCrossRoadsSubbase';

  const curbsGeo = mergeOrEmpty(curbGeos);
  const curbsMesh = new THREE.Mesh(curbsGeo, sharedMaterials.sidewalk);
  curbsMesh.name = 'ExtendedCrossRoadsCurbs';
  curbsMesh.receiveShadow = true;
  curbsMesh.castShadow = true;

  const markingsGroup = new THREE.Group();
  markingsGroup.name = 'ExtendedCrossRoadsMarkings';

  const whiteMarkMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      roughness: 0.65,
      metalness: 0.02,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );
  const yellowMarkMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      roughness: 0.62,
      metalness: 0.02,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );

  const whiteMesh = new THREE.Mesh(mergeOrEmpty(whiteMarkingGeos), whiteMarkMat);
  whiteMesh.receiveShadow = true;
  markingsGroup.add(whiteMesh);

  const yellowMesh = new THREE.Mesh(mergeOrEmpty(yellowMarkingGeos), yellowMarkMat);
  yellowMesh.receiveShadow = true;
  markingsGroup.add(yellowMesh);

  const hsrContextGroup = buildThsrTerminalContext(
    vExag,
    {
      concrete: sharedMaterials.concrete,
      ditch: sharedMaterials.ditch,
      sidewalk: sharedMaterials.sidewalk,
    },
    trackGeo,
    trackMat
  );

  return {
    pavementMesh,
    subbaseMesh,
    curbsMesh,
    markingsGroup,
    hsrContextGroup,
    dispose: () => {
      localGeos.forEach((g) => g.dispose());
      localMats.forEach((m) => m.dispose());
    },
  };
}
