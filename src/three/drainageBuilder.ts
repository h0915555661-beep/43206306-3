import * as THREE from 'three';
import { BASE_ELEV_REF } from '../data/roadProjectData';
import { sampleRoadGeometry } from '../data/roadMarkingsData';
import {
  DRAINAGE_CATCH_BASINS,
  DRAINAGE_CROSS_PIPES,
  DRAINAGE_INSPECTABLES,
  DRAINAGE_RUNS,
  type DrainageCatchBasinSpec,
  type DrainageCrossPipeSpec,
  type DrainageRunSpec,
} from '../data/drainageData';

function sampleOffsetPoint(ch: number, offsetRight: number) {
  const g = sampleRoadGeometry(ch);
  return {
    x: g.localX + g.rightDirX * offsetRight,
    z: g.localZ + g.rightDirZ * offsetRight,
    elev: g.surfaceElevAtOffset(offsetRight),
    fwdX: g.fwdX,
    fwdZ: g.fwdZ,
  };
}

export interface DrainageSceneAssets {
  root: THREE.Group;
  clickables: THREE.Object3D[];
  setSelectedId: (id: string | null) => void;
  dispose: () => void;
}

function createGalvanizedGrateTexture(fine: boolean, maxAniso: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  // Dark void interior beneath grate
  ctx.fillStyle = '#182230';
  ctx.fillRect(0, 0, 256, 256);

  // Steel frame border
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 14;
  ctx.strokeRect(7, 7, 242, 242);

  // Bearing bars (longitudinal / transverse galvanized steel SS400)
  const step = fine ? 12 : 22;
  ctx.fillStyle = '#b6c2cf';
  for (let x = 14; x < 242; x += step) {
    ctx.fillRect(x, 12, fine ? 5 : 7, 232);
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(x, 12, 2, 232);
    ctx.fillStyle = '#b6c2cf';
  }

  // Twisted cross rods (@10cm)
  ctx.fillStyle = '#94a3b8';
  for (let y = 32; y < 236; y += 44) {
    ctx.fillRect(12, y, 232, 5);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = Math.min(8, maxAniso);
  return tex;
}

function createCosmeticCoverTexture(maxAniso: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  // Precast recessed architectural sidewalk cover (化妝蓋板 W50)
  ctx.fillStyle = '#cbd5e1';
  ctx.fillRect(0, 0, 256, 256);

  // Stainless steel frame rim
  ctx.strokeStyle = '#64748b';
  ctx.lineWidth = 12;
  ctx.strokeRect(8, 8, 240, 240);

  // Recessed tile grid inside cosmetic cover
  ctx.fillStyle = '#d8dee6';
  ctx.fillRect(20, 20, 216, 216);
  ctx.strokeStyle = '#94a3b8';
  ctx.lineWidth = 3;
  for (let i = 74; i < 220; i += 54) {
    ctx.beginPath();
    ctx.moveTo(20, i);
    ctx.lineTo(236, i);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(i, 20);
    ctx.lineTo(i, 236);
    ctx.stroke();
  }

  // Lifting keyholes
  ctx.fillStyle = '#334155';
  ctx.fillRect(118, 28, 20, 8);
  ctx.fillRect(118, 220, 20, 8);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, maxAniso);
  return tex;
}

function createConcreteChannelTexture(tint: string, maxAniso: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = tint;
  ctx.fillRect(0, 0, 256, 256);

  // Subtle aggregate & formwork grain
  for (let i = 0; i < 1600; i++) {
    const x = (i * 73) % 256;
    const y = (i * 131) % 256;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.08)' : 'rgba(15,23,42,0.07)';
    ctx.fillRect(x, y, 2, 2);
  }

  // Expansion joint lines
  ctx.strokeStyle = 'rgba(51,65,85,0.28)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(0, 128);
  ctx.lineTo(256, 128);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = Math.min(8, maxAniso);
  return tex;
}

/**
 * Builds a lofted 3D concrete prism along road chainage [startCh, endCh] at lateral band [uMin, uMax]
 * with vertical offsets [topOffset, botOffset] relative to the road edge elevation.
 */
function buildLoftedSpanBox(
  startCh: number,
  endCh: number,
  uMin: number,
  uMax: number,
  topOffset: number,
  botOffset: number,
  vExag: number,
  stepM = 2.5
): THREE.BufferGeometry {
  const span = Math.max(0.5, endCh - startCh);
  const segs = Math.max(2, Math.ceil(span / stepM));
  const rings: number[][] = [];
  const uMid = (uMin + uMax) * 0.5;

  for (let i = 0; i <= segs; i++) {
    const ch = startCh + (span * i) / segs;
    const sMid = sampleOffsetPoint(ch, uMid);
    const sMin = sampleOffsetPoint(ch, uMin);
    const sMax = sampleOffsetPoint(ch, uMax);

    const baseY = (sMid.elev - BASE_ELEV_REF) * vExag;
    const yTop = baseY + topOffset * vExag;
    const yBot = baseY + botOffset * vExag;

    rings.push([
      sMin.x, yTop, sMin.z, // 0: top-left
      sMax.x, yTop, sMax.z, // 1: top-right
      sMax.x, yBot, sMax.z, // 2: bot-right
      sMin.x, yBot, sMin.z, // 3: bot-left
    ]);
  }

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const pushQuad = (a: number[], b: number[], c: number[], d: number[], lenU: number, lenV: number) => {
    const base = positions.length / 3;
    positions.push(...a, ...b, ...c, ...d);
    uvs.push(0, 0, lenU, 0, lenU, lenV, 0, lenV);
    indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
  };

  for (let i = 0; i < rings.length - 1; i++) {
    const r0 = rings[i];
    const r1 = rings[i + 1];
    const p00 = [r0[0], r0[1], r0[2]];
    const p01 = [r0[3], r0[4], r0[5]];
    const p02 = [r0[6], r0[7], r0[8]];
    const p03 = [r0[9], r0[10], r0[11]];

    const p10 = [r1[0], r1[1], r1[2]];
    const p11 = [r1[3], r1[4], r1[5]];
    const p12 = [r1[6], r1[7], r1[8]];
    const p13 = [r1[9], r1[10], r1[11]];

    const segLen = Math.hypot(p10[0] - p00[0], p10[2] - p00[2]);
    // Top face
    pushQuad(p00, p10, p11, p01, segLen * 0.25, 1);
    // Right wall
    pushQuad(p01, p11, p12, p02, segLen * 0.25, 1);
    // Bottom face
    pushQuad(p02, p12, p13, p03, segLen * 0.25, 1);
    // Left wall
    pushQuad(p03, p13, p10, p00, segLen * 0.25, 1);
  }

  // Start & end caps
  const first = rings[0];
  pushQuad(
    [first[3], first[4], first[5]],
    [first[0], first[1], first[2]],
    [first[9], first[10], first[11]],
    [first[6], first[7], first[8]],
    1,
    1
  );
  const last = rings[rings.length - 1];
  pushQuad(
    [last[0], last[1], last[2]],
    [last[3], last[4], last[5]],
    [last[6], last[7], last[8]],
    [last[9], last[10], last[11]],
    1,
    1
  );

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

export function buildDrainageScene(
  renderer: THREE.WebGLRenderer,
  vExag: number
): DrainageSceneAssets {
  const root = new THREE.Group();
  root.name = 'DrainageEngineeringBIM';
  const clickables: THREE.Object3D[] = [];
  const disposablesGeo: THREE.BufferGeometry[] = [];
  const disposablesMat: THREE.Material[] = [];
  const disposablesTex: THREE.Texture[] = [];

  const maxAniso = renderer.capabilities.getMaxAnisotropy();
  const grateFineTex = createGalvanizedGrateTexture(true, maxAniso);
  const grateStdTex = createGalvanizedGrateTexture(false, maxAniso);
  const cosmeticTex = createCosmeticCoverTexture(maxAniso);
  const ditchConcTex = createConcreteChannelTexture('#9aa6b4', maxAniso);
  const irrConcTex = createConcreteChannelTexture('#7d9ba8', maxAniso);
  const coWallTex = createConcreteChannelTexture('#8592a6', maxAniso);
  disposablesTex.push(grateFineTex, grateStdTex, cosmeticTex, ditchConcTex, irrConcTex, coWallTex);

  const mats = {
    ditchW70: new THREE.MeshStandardMaterial({
      map: ditchConcTex,
      color: 0xd8e1ea,
      roughness: 0.84,
      metalness: 0.05,
    }),
    ditchW60: new THREE.MeshStandardMaterial({
      map: ditchConcTex,
      color: 0xcfd9e4,
      roughness: 0.85,
      metalness: 0.05,
    }),
    ditchCoWall: new THREE.MeshStandardMaterial({
      map: coWallTex,
      color: 0xbac7d8,
      roughness: 0.86,
      metalness: 0.08,
    }),
    irrigationWall: new THREE.MeshStandardMaterial({
      map: irrConcTex,
      color: 0xa7ccd4,
      roughness: 0.82,
      metalness: 0.06,
    }),
    irrigationWater: new THREE.MeshStandardMaterial({
      color: 0x0ea5e9,
      roughness: 0.2,
      metalness: 0.15,
      transparent: true,
      opacity: 0.72,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    }),
    alleyCulvertSlab: new THREE.MeshStandardMaterial({
      map: ditchConcTex,
      color: 0xb7c2cf,
      roughness: 0.88,
      metalness: 0.05,
    }),
    grateFine: new THREE.MeshStandardMaterial({
      map: grateFineTex,
      roughness: 0.42,
      metalness: 0.68,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    }),
    grateStd: new THREE.MeshStandardMaterial({
      map: grateStdTex,
      roughness: 0.45,
      metalness: 0.65,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    }),
    cosmeticCover: new THREE.MeshStandardMaterial({
      map: cosmeticTex,
      roughness: 0.72,
      metalness: 0.18,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    }),
    dropInletGrate: new THREE.MeshStandardMaterial({
      map: grateStdTex,
      color: 0xe2e8f0,
      roughness: 0.35,
      metalness: 0.75,
      polygonOffset: true,
      polygonOffsetFactor: -3,
    }),
    rcpPipe: new THREE.MeshStandardMaterial({
      color: 0xd97706,
      roughness: 0.58,
      metalness: 0.12,
    }),
    rcpBedding: new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      roughness: 0.85,
      metalness: 0.05,
      transparent: true,
      opacity: 0.85,
    }),
    bridgeSteelPipe: new THREE.MeshStandardMaterial({
      color: 0x334155,
      roughness: 0.34,
      metalness: 0.82,
    }),
    steelFlange: new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      roughness: 0.35,
      metalness: 0.85,
    }),
    flumeConcrete: new THREE.MeshStandardMaterial({
      map: irrConcTex,
      color: 0xcbe2e8,
      roughness: 0.78,
      metalness: 0.06,
    }),
    catchBasinWall: new THREE.MeshStandardMaterial({
      color: 0x64748b,
      roughness: 0.8,
      metalness: 0.1,
    }),
    catchBasinDeepWall: new THREE.MeshStandardMaterial({
      color: 0x0f766e,
      roughness: 0.72,
      metalness: 0.14,
    }),
    catchBasinRim: new THREE.MeshStandardMaterial({
      color: 0x0284c7,
      roughness: 0.4,
      metalness: 0.45,
    }),
  };
  Object.values(mats).forEach((m) => disposablesMat.push(m));

  // Collect instanced grate / cosmetic cover / drop-inlet transforms for high FPS
  const fineGrateMatrices: THREE.Matrix4[] = [];
  const stdGrateMatrices: THREE.Matrix4[] = [];
  const cosmeticMatrices: THREE.Matrix4[] = [];
  const dropInletMatrices: THREE.Matrix4[] = [];
  const dummy = new THREE.Object3D();

  // Map from inspectable id -> bounding box info for instant highlight frame
  const highlightBounds = new Map<
    string,
    { x: number; y: number; z: number; sx: number; sy: number; sz: number; yaw: number }
  >();

  // 1. LONGITUDINAL DITCHES, IRRIGATION CHANNELS, CO-CONSTRUCTION WALLS & ALLEY BOX CULVERTS
  const addRun = (run: DrainageRunSpec) => {
    const halfOuter = run.outerWidthM * 0.5;
    const uMin = run.lateralOffset - halfOuter;
    const uMax = run.lateralOffset + halfOuter;
    const topOff = run.coverStyle === 'box_slab' ? -0.02 : -0.03;
    const botOff = topOff - run.depthM;

    const mainGeo = buildLoftedSpanBox(
      run.startCh,
      run.endCh,
      uMin,
      uMax,
      topOff,
      botOff,
      vExag,
      2.5
    );
    disposablesGeo.push(mainGeo);

    const mat =
      run.category === 'irrigation'
        ? mats.irrigationWall
        : run.category === 'ditch_co'
          ? mats.ditchCoWall
          : run.category === 'culvert_alley'
            ? mats.alleyCulvertSlab
            : run.category === 'ditch_w70'
              ? mats.ditchW70
              : mats.ditchW60;

    const mesh = new THREE.Mesh(mainGeo, mat);
    mesh.receiveShadow = true;
    mesh.castShadow = run.hasEmbankmentCo;
    mesh.layers.enable(1);
    mesh.userData.drainageId = run.id;
    root.add(mesh);
    clickables.push(mesh);

    // Register highlight bounds at midpoint
    const midSample = sampleOffsetPoint(run.midCh, run.lateralOffset);
    const yaw = Math.atan2(midSample.fwdX, midSample.fwdZ);
    highlightBounds.set(run.id, {
      x: midSample.x,
      y: (midSample.elev - BASE_ELEV_REF) * vExag + 0.15,
      z: midSample.z,
      sx: run.outerWidthM + 0.35,
      sy: Math.max(0.6, run.depthM * vExag * 0.7),
      sz: Math.min(24, Math.max(4, run.endCh - run.startCh)),
      yaw,
    });

    // Stepped embankment retaining foundation (路堤基礎 TYPE.2 共構) per D-3-02
    if (run.hasEmbankmentCo) {
      const fMin = run.side === 'left' ? uMin - 0.55 : uMin - 0.15;
      const fMax = run.side === 'left' ? uMax + 0.15 : uMax + 0.55;
      const footingGeo = buildLoftedSpanBox(
        run.startCh,
        run.endCh,
        fMin,
        fMax,
        botOff + 0.15,
        botOff - 0.55,
        vExag,
        2.5
      );
      disposablesGeo.push(footingGeo);
      const footingMesh = new THREE.Mesh(footingGeo, mats.ditchCoWall);
      footingMesh.receiveShadow = true;
      root.add(footingMesh);
    }

    // Visible flowing water channel ribbon along top of irrigation ditches
    if (run.category === 'irrigation') {
      const halfInner = run.innerWidthM * 0.45;
      const waterGeo = buildLoftedSpanBox(
        run.startCh,
        run.endCh,
        run.lateralOffset - halfInner,
        run.lateralOffset + halfInner,
        topOff + 0.025,
        topOff - 0.04,
        vExag,
        2.5
      );
      disposablesGeo.push(waterGeo);
      root.add(new THREE.Mesh(waterGeo, mats.irrigationWater));
    }

    // Instanced grates (W50@5m), cosmetic covers (W50@5m/10m), and curbside 直落式集水井 (@5m)
    if (run.coverStyle !== 'box_slab') {
      const interval = run.coverStyle === 'cosmetic_10m' ? 10 : 5;
      for (let ch = run.startCh + 2.5; ch < run.endCh - 1.5; ch += interval) {
        const s = sampleOffsetPoint(ch, run.lateralOffset);
        const segYaw = Math.atan2(s.fwdX, s.fwdZ);
        const ySurf = (s.elev - BASE_ELEV_REF) * vExag + 0.02;

        dummy.position.set(s.x, ySurf, s.z);
        dummy.rotation.set(0, segYaw, 0);
        dummy.scale.set(run.innerWidthM, 1, 1.0);
        dummy.updateMatrix();

        if (run.coverStyle === 'grate_fine_5m') {
          fineGrateMatrices.push(dummy.matrix.clone());
        } else if (run.coverStyle === 'grate_std_5m') {
          stdGrateMatrices.push(dummy.matrix.clone());
        } else {
          cosmeticMatrices.push(dummy.matrix.clone());
        }

        // Curbside 直落式集水井 (D-3-13: L65×W15cm galvanized grate at curb edge @5m)
        if (run.coverStyle === 'cosmetic_5m_drop') {
          const curbU = run.side === 'left' ? -5.58 : 6.18;
          const sc = sampleOffsetPoint(ch, curbU);
          dummy.position.set(sc.x, (sc.elev - BASE_ELEV_REF) * vExag + 0.03, sc.z);
          dummy.rotation.set(0, segYaw, 0);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          dropInletMatrices.push(dummy.matrix.clone());
        }
      }
    }
  };

  DRAINAGE_RUNS.forEach(addRun);

  // Build InstancedMeshes for grates & covers
  const addInstancedCovers = (
    matrices: THREE.Matrix4[],
    geo: THREE.BufferGeometry,
    mat: THREE.Material
  ) => {
    if (matrices.length === 0) return;
    disposablesGeo.push(geo);
    const inst = new THREE.InstancedMesh(geo, mat, matrices.length);
    matrices.forEach((m, idx) => inst.setMatrixAt(idx, m));
    inst.instanceMatrix.needsUpdate = true;
    inst.computeBoundingSphere();
    root.add(inst);
  };

  addInstancedCovers(fineGrateMatrices, new THREE.BoxGeometry(1.0, 0.05, 0.95), mats.grateFine);
  addInstancedCovers(stdGrateMatrices, new THREE.BoxGeometry(1.0, 0.05, 0.95), mats.grateStd);
  addInstancedCovers(cosmeticMatrices, new THREE.BoxGeometry(1.0, 0.06, 0.95), mats.cosmeticCover);
  addInstancedCovers(
    dropInletMatrices,
    new THREE.BoxGeometry(0.22, 0.06, 0.72),
    mats.dropInletGrate
  );

  // 2. UNDERGROUND CROSS-ROADWAY D=600mm RCP PIPES (D-2-01) & BRIDGE D=600mm STEEL PIPES / FLUME (D-3-14)
  const addCrossOrBridgePipe = (pipe: DrainageCrossPipeSpec) => {
    const segs = 12;
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const ch = pipe.startCh + (pipe.endCh - pipe.startCh) * t;
      const u = pipe.startLateralOffset + (pipe.endLateralOffset - pipe.startLateralOffset) * t;
      const s = sampleOffsetPoint(ch, u);
      const slopeDrop = (pipe.slopePct / 100) * pipe.cadLengthM * t;
      const y = (s.elev - BASE_ELEV_REF - pipe.invertDepthM - slopeDrop) * vExag;
      pts.push(new THREE.Vector3(s.x, y, s.z));
    }

    const midPt = pts[Math.floor(pts.length / 2)];
    const startPt = pts[0];
    const endPt = pts[pts.length - 1];
    const pipeYaw = Math.atan2(endPt.x - startPt.x, endPt.z - startPt.z);

    if (pipe.kind === 'bridge_flume') {
      // 三號橋灌溉溝渡槽 (D-3-14): RC aqueduct W=0.90m, H=1.25m, L=14.45m + flowing water + 7 top ribs!
      const halfW = (pipe.flumeW ?? 0.9) * 0.5;
      const uCenter = pipe.startLateralOffset;
      const wallThick = 0.2;

      // Left & right aqueduct walls
      const leftWallGeo = buildLoftedSpanBox(
        pipe.startCh,
        pipe.endCh,
        uCenter - halfW,
        uCenter - halfW + wallThick,
        0.12,
        -1.12,
        vExag,
        1.5
      );
      const rightWallGeo = buildLoftedSpanBox(
        pipe.startCh,
        pipe.endCh,
        uCenter + halfW - wallThick,
        uCenter + halfW,
        0.12,
        -1.12,
        vExag,
        1.5
      );
      // Bottom structural slab (t=30cm)
      const botSlabGeo = buildLoftedSpanBox(
        pipe.startCh,
        pipe.endCh,
        uCenter - halfW,
        uCenter + halfW,
        -0.82,
        -1.15,
        vExag,
        1.5
      );
      // Approach & exit top slabs (進橋板 2.8m & 出橋板 4.65m)
      const entrySlabGeo = buildLoftedSpanBox(
        pipe.startCh,
        pipe.startCh + 2.8,
        uCenter - halfW,
        uCenter + halfW,
        0.16,
        -0.06,
        vExag,
        1.4
      );
      const exitSlabGeo = buildLoftedSpanBox(
        pipe.endCh - 4.65,
        pipe.endCh,
        uCenter - halfW,
        uCenter + halfW,
        0.16,
        -0.06,
        vExag,
        1.5
      );
      // Flowing irrigation water inside flume
      const flumeWaterGeo = buildLoftedSpanBox(
        pipe.startCh,
        pipe.endCh,
        uCenter - halfW + wallThick,
        uCenter + halfW - wallThick,
        -0.18,
        -0.8,
        vExag,
        1.5
      );

      disposablesGeo.push(
        leftWallGeo,
        rightWallGeo,
        botSlabGeo,
        entrySlabGeo,
        exitSlabGeo,
        flumeWaterGeo
      );

      const flumeGroup = new THREE.Group();
      const leftWallMesh = new THREE.Mesh(leftWallGeo, mats.flumeConcrete);
      leftWallMesh.layers.enable(1);
      leftWallMesh.userData.drainageId = pipe.id;
      clickables.push(leftWallMesh);

      const rightWallMesh = new THREE.Mesh(rightWallGeo, mats.flumeConcrete);
      rightWallMesh.layers.enable(1);
      rightWallMesh.userData.drainageId = pipe.id;
      clickables.push(rightWallMesh);

      const waterMesh = new THREE.Mesh(flumeWaterGeo, mats.irrigationWater);
      waterMesh.layers.enable(1);
      waterMesh.userData.drainageId = pipe.id;
      clickables.push(waterMesh);

      flumeGroup.add(
        leftWallMesh,
        rightWallMesh,
        new THREE.Mesh(botSlabGeo, mats.flumeConcrete),
        new THREE.Mesh(entrySlabGeo, mats.flumeConcrete),
        new THREE.Mesh(exitSlabGeo, mats.flumeConcrete),
        waterMesh
      );

      // 7 transverse top stiffening ribs (60cm spacing, 20cm wide per D-3-14)
      const ribGeo = new THREE.BoxGeometry(pipe.flumeW ?? 0.9, 0.2 * vExag, 0.22);
      disposablesGeo.push(ribGeo);
      for (let i = 0; i < 8; i++) {
        const ch = pipe.startCh + 3.2 + i * 0.82;
        if (ch >= pipe.endCh - 4.7) break;
        const s = sampleOffsetPoint(ch, uCenter);
        const rib = new THREE.Mesh(ribGeo, mats.flumeConcrete);
        rib.position.set(s.x, (s.elev - BASE_ELEV_REF + 0.05) * vExag, s.z);
        rib.rotation.y = Math.atan2(s.fwdX, s.fwdZ);
        flumeGroup.add(rib);
      }

      root.add(flumeGroup);

      const midS = sampleOffsetPoint(pipe.midCh, uCenter);
      highlightBounds.set(pipe.id, {
        x: midS.x,
        y: (midS.elev - BASE_ELEV_REF - 0.35) * vExag,
        z: midS.z,
        sx: 1.35,
        sy: 1.5 * vExag,
        sz: pipe.cadLengthM + 0.6,
        yaw: pipeYaw,
      });
      return;
    }

    // Cylindrical D=600mm RCP Class-III Cross Pipe or Bridge Steel Pipe
    const curve = new THREE.CatmullRomCurve3(pts);
    const radius = pipe.diameterM * 0.55; // Outer diameter ~66cm for D=600mm pipe
    const tubeGeo = new THREE.TubeGeometry(curve, 18, radius, 14, false);
    disposablesGeo.push(tubeGeo);

    const pipeMat = pipe.kind === 'rcp_cross' ? mats.rcpPipe : mats.bridgeSteelPipe;
    const tubeMesh = new THREE.Mesh(tubeGeo, pipeMat);
    tubeMesh.castShadow = true;
    tubeMesh.layers.enable(1);
    tubeMesh.userData.drainageId = pipe.id;
    root.add(tubeMesh);
    clickables.push(tubeMesh);

    if (pipe.kind === 'rcp_cross') {
      // Concrete B-type bedding cradle (B型混凝土包覆) under cross-roadway RCP pipe
      const cradleGeo = new THREE.BoxGeometry(
        radius * 2.5,
        radius * 1.4,
        startPt.distanceTo(endPt)
      );
      disposablesGeo.push(cradleGeo);
      const cradle = new THREE.Mesh(cradleGeo, mats.rcpBedding);
      cradle.position.set(midPt.x, midPt.y - radius * 0.55, midPt.z);
      cradle.rotation.y = pipeYaw;
      root.add(cradle);
    } else {
      // Bridge steel pipe flanged joints & support hanger brackets
      const flangeGeo = new THREE.CylinderGeometry(radius * 1.24, radius * 1.24, 0.12, 16);
      flangeGeo.rotateX(Math.PI / 2);
      disposablesGeo.push(flangeGeo);
      for (const fIdx of [2, 6, 10]) {
        const fp = pts[fIdx];
        const fl = new THREE.Mesh(flangeGeo, mats.steelFlange);
        fl.position.copy(fp);
        fl.rotation.y = pipeYaw;
        root.add(fl);
      }
    }

    highlightBounds.set(pipe.id, {
      x: midPt.x,
      y: midPt.y,
      z: midPt.z,
      sx: radius * 3.2,
      sy: radius * 3.2,
      sz: startPt.distanceTo(endPt) + 0.6,
      yaw: pipeYaw,
    });
  };

  DRAINAGE_CROSS_PIPES.forEach(addCrossOrBridgePipe);

  // 3. ENGINEERED 3D CATCH BASINS (集水井 Type.1 / 2 / 4 / 8 / 9 / 10 / 13 / 14)
  const addCatchBasin = (basin: DrainageCatchBasinSpec) => {
    const s = sampleOffsetPoint(basin.chainage, basin.lateralOffset);
    const yaw = Math.atan2(s.fwdX, s.fwdZ);
    const topY = (s.elev - BASE_ELEV_REF + 0.04) * vExag;
    const hScaled = basin.totalH * vExag;

    const group = new THREE.Group();
    group.position.set(s.x, topY, s.z);
    group.rotation.y = yaw;

    const isDeep = basin.basinType === 'Type.4' || basin.basinType === 'Type.13';
    const bodyGeo = new THREE.BoxGeometry(basin.outerW, hScaled, basin.outerL);
    disposablesGeo.push(bodyGeo);
    const bodyMesh = new THREE.Mesh(
      bodyGeo,
      isDeep ? mats.catchBasinDeepWall : mats.catchBasinWall
    );
    bodyMesh.position.y = -hScaled * 0.5;
    bodyMesh.castShadow = true;
    bodyMesh.receiveShadow = true;
    bodyMesh.layers.enable(1);
    bodyMesh.userData.drainageId = basin.id;
    group.add(bodyMesh);
    clickables.push(bodyMesh);

    // Top galvanized manhole grate cover (W60 / W80)
    const grateW = Math.min(basin.outerW * 0.72, 0.9);
    const grateL = Math.min(basin.outerL * 0.72, 0.85);
    const topGrateGeo = new THREE.BoxGeometry(grateW, 0.08, grateL);
    disposablesGeo.push(topGrateGeo);
    const topGrateMesh = new THREE.Mesh(
      topGrateGeo,
      basin.basinType === 'Type.14' ? mats.grateFine : mats.grateStd
    );
    topGrateMesh.position.y = 0.04;
    topGrateMesh.layers.enable(1);
    topGrateMesh.userData.drainageId = basin.id;
    group.add(topGrateMesh);
    clickables.push(topGrateMesh);

    // Subtle BIM collar frame at surface so catch basin locations read crisply in 3D review
    const rimGeo = new THREE.BoxGeometry(basin.outerW + 0.08, 0.07, basin.outerL + 0.08);
    disposablesGeo.push(rimGeo);
    const rimMesh = new THREE.Mesh(rimGeo, mats.catchBasinRim);
    rimMesh.position.y = 0.01;
    group.add(rimMesh);

    // Type.14 dual-chamber central divider rib visible at top
    if (basin.basinType === 'Type.14') {
      const divGeo = new THREE.BoxGeometry(0.18, 0.1, basin.outerL * 0.9);
      disposablesGeo.push(divGeo);
      const divMesh = new THREE.Mesh(divGeo, mats.flumeConcrete);
      divMesh.position.y = 0.05;
      group.add(divMesh);
    }

    root.add(group);

    highlightBounds.set(basin.id, {
      x: s.x,
      y: topY - hScaled * 0.35,
      z: s.z,
      sx: basin.outerW + 0.4,
      sy: hScaled + 0.5,
      sz: basin.outerL + 0.4,
      yaw,
    });
  };

  DRAINAGE_CATCH_BASINS.forEach(addCatchBasin);

  // 4. INSTANT SELECTION HIGHLIGHT RIG (0ms toggle without rebuilding scene geometry!)
  const highlightGroup = new THREE.Group();
  highlightGroup.visible = false;

  const wireBoxGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1));
  const wireMat = new THREE.LineBasicMaterial({ color: 0x06b6d4 });
  const highlightWire = new THREE.LineSegments(wireBoxGeo, wireMat);
  highlightGroup.add(highlightWire);

  const beaconGeo = new THREE.ConeGeometry(0.65, 1.8, 4);
  beaconGeo.rotateX(Math.PI);
  const beaconMat = new THREE.MeshStandardMaterial({
    color: 0x06b6d4,
    emissive: 0x0891b2,
    emissiveIntensity: 0.55,
    roughness: 0.25,
    metalness: 0.3,
  });
  const beaconMesh = new THREE.Mesh(beaconGeo, beaconMat);
  highlightGroup.add(beaconMesh);

  disposablesGeo.push(wireBoxGeo, beaconGeo);
  disposablesMat.push(wireMat, beaconMat);
  root.add(highlightGroup);

  const setSelectedId = (id: string | null) => {
    if (!id) {
      highlightGroup.visible = false;
      return;
    }
    const b = highlightBounds.get(id);
    if (!b) {
      const item = DRAINAGE_INSPECTABLES.find((i) => i.id === id);
      if (!item) {
        highlightGroup.visible = false;
        return;
      }
      const y = (item.baseElev - BASE_ELEV_REF) * vExag;
      highlightGroup.position.set(item.localX, y, item.localZ);
      highlightGroup.rotation.set(0, 0, 0);
      highlightWire.scale.set(2, 2, 2);
      beaconMesh.position.set(0, 3.2, 0);
      highlightGroup.visible = true;
      return;
    }
    highlightGroup.position.set(b.x, b.y, b.z);
    highlightGroup.rotation.set(0, b.yaw, 0);
    highlightWire.scale.set(b.sx, b.sy, b.sz);
    beaconMesh.position.set(0, b.sy * 0.5 + 2.2, 0);
    highlightGroup.visible = true;
  };

  const dispose = () => {
    disposablesGeo.forEach((g) => g.dispose());
    disposablesMat.forEach((m) => m.dispose());
    disposablesTex.forEach((t) => t.dispose());
  };

  return {
    root,
    clickables,
    setSelectedId,
    dispose,
  };
}
