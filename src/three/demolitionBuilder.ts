import * as THREE from 'three';
import { BASE_ELEV_REF } from '../data/roadProjectData';
import { sampleRoadGeometry } from '../data/roadMarkingsData';
import type { DemolitionItem } from '../data/demolitionData';

export interface DemolitionSceneAssets {
  root: THREE.Group;
  clickables: THREE.Object3D[];
  dispose: () => void;
}

/** Procedural diagonal demolition hatch texture (SRGBColorSpace, zero external files) */
function createDemolitionHatchTexture(
  bgColor: string,
  stripeColor: string,
  crossHatch: boolean,
  maxAniso: number
): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = bgColor;
    ctx.fillRect(0, 0, size, size);

    ctx.strokeStyle = stripeColor;
    ctx.lineWidth = crossHatch ? 10 : 18;
    const step = 42;
    for (let i = -size; i < size * 2; i += step) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + size, size);
      ctx.stroke();
      if (crossHatch) {
        ctx.beginPath();
        ctx.moveTo(i + size, 0);
        ctx.lineTo(i, size);
        ctx.stroke();
      }
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.anisotropy = Math.min(8, maxAniso);
  return tex;
}

/** Build a terrain-following extruded rectangular/trapezoidal prism along road alignment */
function buildCorridorPrismGeometry(
  startCh: number,
  endCh: number,
  uInner: number,
  uOuter: number,
  yBottomOffset: number,
  height: number,
  vExag: number,
  stepMeters = 4,
  topTaper = 0
): THREE.BufferGeometry {
  const len = Math.max(1.0, endCh - startCh);
  const segs = Math.max(1, Math.ceil(len / stepMeters));

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  // 4 profile vertices per station: 0=bottomInner, 1=bottomOuter, 2=topOuter, 3=topInner
  const uMid = (uInner + uOuter) * 0.5;
  const halfW = Math.abs(uOuter - uInner) * 0.5;
  const sign = uOuter >= uInner ? 1 : -1;

  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const ch = startCh + len * t;
    const s = sampleRoadGeometry(ch);
    const vCoord = (ch - startCh) / 3.0;

    const uClamp = Math.max(-7.5, Math.min(7.5, uMid));
    const groundY = (s.surfaceElevAtOffset(uClamp) - BASE_ELEV_REF) * vExag;
    const y0 = groundY + yBottomOffset;
    const y1 = y0 + height;

    const uBI = uMid - sign * halfW;
    const uBO = uMid + sign * halfW;
    const uTO = uMid + sign * Math.max(0.08, halfW - topTaper);
    const uTI = uMid - sign * Math.max(0.08, halfW - topTaper * 0.35);

    const pts: Array<[number, number, number, number]> = [
      [s.localX + s.rightDirX * uBI, y0, s.localZ + s.rightDirZ * uBI, 0],
      [s.localX + s.rightDirX * uBO, y0, s.localZ + s.rightDirZ * uBO, 0.33],
      [s.localX + s.rightDirX * uTO, y1, s.localZ + s.rightDirZ * uTO, 0.66],
      [s.localX + s.rightDirX * uTI, y1, s.localZ + s.rightDirZ * uTI, 1.0],
    ];

    for (const [x, y, z, uCoord] of pts) {
      positions.push(x, y, z);
      uvs.push(uCoord, vCoord);
    }
  }

  for (let i = 0; i < segs; i++) {
    const a = i * 4;
    const b = (i + 1) * 4;
    // 4 side quads (bottom, outer, top, inner)
    for (let f = 0; f < 4; f++) {
      const fNext = (f + 1) % 4;
      const v0 = a + f;
      const v1 = a + fNext;
      const v2 = b + f;
      const v3 = b + fNext;
      indices.push(v0, v1, v2, v1, v3, v2);
    }
  }

  // Start cap & end cap
  indices.push(0, 2, 1, 0, 3, 2);
  const last = segs * 4;
  indices.push(last + 0, last + 1, last + 2, last + 0, last + 2, last + 3);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/** Build a composite 3D demolition structure (tin house, shed, or permanent house) */
function createDemolitionStructure(
  item: DemolitionItem,
  vExag: number,
  isSelected: boolean,
  mats: {
    tinWall: THREE.MeshStandardMaterial;
    tinRoof: THREE.MeshStandardMaterial;
    shedRoof: THREE.MeshStandardMaterial;
    houseWall: THREE.MeshStandardMaterial;
    postSteel: THREE.MeshStandardMaterial;
    pad: THREE.MeshBasicMaterial;
    selectedMat: THREE.MeshStandardMaterial;
    edgeLine: THREE.LineBasicMaterial;
    edgeSelected: THREE.LineBasicMaterial;
  },
  geosToDispose: THREE.BufferGeometry[],
  clickables: THREE.Object3D[]
): THREE.Group {
  const group = new THREE.Group();
  const len = Math.max(2.6, item.endCh - item.startCh);
  const depth = item.depthM;
  const h = item.heightM;

  const yBase = (item.baseElev - BASE_ELEV_REF) * vExag + 0.04;
  group.position.set(item.localX, yBase, item.localZ);
  group.rotation.y = item.yaw;

  const markClickable = (mesh: THREE.Mesh) => {
    mesh.layers.enable(1);
    mesh.userData.demolitionId = item.id;
    clickables.push(mesh);
  };

  // 1. Ground hazard footprint pad (polygonOffset prevents Z-fighting)
  const padGeo = new THREE.PlaneGeometry(depth + 0.45, len + 0.45);
  padGeo.rotateX(-Math.PI / 2);
  geosToDispose.push(padGeo);
  const padMesh = new THREE.Mesh(padGeo, mats.pad);
  padMesh.position.y = 0.04;
  group.add(padMesh);

  if (item.subKind === 'shed') {
    // Composite shed: 4-6 vertical posts + pitched roof canopy + perimeter fascia + wireframe
    const cols = len > 9 ? 3 : 2;
    const postGeo = new THREE.CylinderGeometry(0.08, 0.09, h, 8);
    geosToDispose.push(postGeo);
    for (let r = 0; r < 2; r++) {
      const px = (r === 0 ? -0.44 : 0.44) * depth;
      for (let c = 0; c < cols; c++) {
        const tz = -0.45 + (c / (cols - 1)) * 0.9;
        const post = new THREE.Mesh(postGeo, mats.postSteel);
        post.position.set(px, h * 0.5, tz * len);
        group.add(post);
      }
    }

    const roofGeo = new THREE.BoxGeometry(depth + 0.35, 0.18, len + 0.25);
    geosToDispose.push(roofGeo);
    const roof = new THREE.Mesh(roofGeo, isSelected ? mats.selectedMat : mats.shedRoof);
    roof.position.y = h + 0.08;
    roof.rotation.z = item.side === 'left' ? -0.1 : 0.1;
    markClickable(roof);
    group.add(roof);

    const roofEdges = new THREE.EdgesGeometry(roofGeo);
    geosToDispose.push(roofEdges);
    const wire = new THREE.LineSegments(roofEdges, isSelected ? mats.edgeSelected : mats.edgeLine);
    wire.position.copy(roof.position);
    wire.rotation.copy(roof.rotation);
    group.add(wire);

    // Translucent volume hit-box for easy clicking
    const bodyGeo = new THREE.BoxGeometry(depth, h, len);
    geosToDispose.push(bodyGeo);
    const bodyEdges = new THREE.EdgesGeometry(bodyGeo);
    geosToDispose.push(bodyEdges);
    const cage = new THREE.LineSegments(bodyEdges, isSelected ? mats.edgeSelected : mats.edgeLine);
    cage.position.y = h * 0.5;
    group.add(cage);
  } else if (item.subKind === 'permanent_house') {
    // Permanent masonry/RC structure demolition volume with parapet & roof X-mark
    const bodyGeo = new THREE.BoxGeometry(depth, h, len);
    geosToDispose.push(bodyGeo);
    const body = new THREE.Mesh(bodyGeo, isSelected ? mats.selectedMat : mats.houseWall);
    body.position.y = h * 0.5;
    markClickable(body);
    group.add(body);

    const parapetGeo = new THREE.BoxGeometry(depth + 0.22, 0.42, len + 0.22);
    geosToDispose.push(parapetGeo);
    const parapet = new THREE.Mesh(parapetGeo, mats.tinRoof);
    parapet.position.y = h + 0.21;
    group.add(parapet);

    const edgeGeo = new THREE.EdgesGeometry(bodyGeo);
    geosToDispose.push(edgeGeo);
    const wire = new THREE.LineSegments(edgeGeo, isSelected ? mats.edgeSelected : mats.edgeLine);
    wire.position.copy(body.position);
    group.add(wire);
  } else {
    // Tin house (鐵皮屋): main volume + pitched corrugated roof + steel ridge beam + wireframe
    const wallH = h * 0.82;
    const bodyGeo = new THREE.BoxGeometry(depth, wallH, len);
    geosToDispose.push(bodyGeo);
    const body = new THREE.Mesh(bodyGeo, isSelected ? mats.selectedMat : mats.tinWall);
    body.position.y = wallH * 0.5;
    markClickable(body);
    group.add(body);

    // Pitched tin roof using 2 sloped panels
    const panelW = depth * 0.58;
    const panelGeo = new THREE.BoxGeometry(panelW, 0.14, len + 0.3);
    geosToDispose.push(panelGeo);
    const roofL = new THREE.Mesh(panelGeo, mats.tinRoof);
    roofL.position.set(-depth * 0.25, wallH + 0.26, 0);
    roofL.rotation.z = 0.28;
    group.add(roofL);

    const roofR = new THREE.Mesh(panelGeo, mats.tinRoof);
    roofR.position.set(depth * 0.25, wallH + 0.26, 0);
    roofR.rotation.z = -0.28;
    group.add(roofR);

    const edgeGeo = new THREE.EdgesGeometry(bodyGeo);
    geosToDispose.push(edgeGeo);
    const wire = new THREE.LineSegments(edgeGeo, isSelected ? mats.edgeSelected : mats.edgeLine);
    wire.position.copy(body.position);
    group.add(wire);
  }

  // Rooftop crisp 3D red "X" demolition symbol above structure
  const xSpan = Math.min(2.2, Math.max(1.2, Math.min(len, depth) * 0.72));
  const barGeo = new THREE.BoxGeometry(xSpan, 0.1, 0.16);
  geosToDispose.push(barGeo);
  const bar1 = new THREE.Mesh(barGeo, mats.tinRoof);
  bar1.position.y = h + 0.65;
  bar1.rotation.y = Math.PI / 4;
  group.add(bar1);
  const bar2 = new THREE.Mesh(barGeo, mats.tinRoof);
  bar2.position.y = h + 0.65;
  bar2.rotation.y = -Math.PI / 4;
  group.add(bar2);

  return group;
}

/** Build composite 3D tree-to-be-removed marker (trunk + multi-lobe crown + red X ring) */
function createDemolitionTreeGroup(
  item: DemolitionItem,
  vExag: number,
  isSelected: boolean,
  mats: {
    trunk: THREE.MeshStandardMaterial;
    foliage: THREE.MeshStandardMaterial;
    ring: THREE.MeshBasicMaterial;
    selectedMat: THREE.MeshStandardMaterial;
    crimsonSolid: THREE.MeshStandardMaterial;
  },
  geosToDispose: THREE.BufferGeometry[],
  clickables: THREE.Object3D[]
): THREE.Group {
  const group = new THREE.Group();
  const count = Math.max(1, Math.round(item.quantity));

  const trunkGeo = new THREE.CylinderGeometry(0.14, 0.24, 2.2, 8);
  const crownGeo1 = new THREE.IcosahedronGeometry(1.15, 1);
  const crownGeo2 = new THREE.IcosahedronGeometry(0.85, 1);
  const ringGeo = new THREE.RingGeometry(1.0, 1.32, 24);
  ringGeo.rotateX(-Math.PI / 2);
  const xBarGeo = new THREE.BoxGeometry(1.4, 0.12, 0.16);
  geosToDispose.push(trunkGeo, crownGeo1, crownGeo2, ringGeo, xBarGeo);

  for (let i = 0; i < count; i++) {
    const t = count === 1 ? 0.5 : i / (count - 1);
    const ch = item.startCh + (item.endCh - item.startCh) * t;
    const s = sampleRoadGeometry(ch);
    const x = s.localX + s.rightDirX * item.lateralOffset;
    const z = s.localZ + s.rightDirZ * item.lateralOffset;
    const y = (s.surfaceElevAtOffset(Math.max(-7.5, Math.min(7.5, item.lateralOffset))) - BASE_ELEV_REF) * vExag;

    const tree = new THREE.Group();
    tree.position.set(x, y, z);

    const trunk = new THREE.Mesh(trunkGeo, mats.trunk);
    trunk.position.y = 1.1;
    tree.add(trunk);

    const c1 = new THREE.Mesh(crownGeo1, isSelected ? mats.selectedMat : mats.foliage);
    c1.position.set(0, 2.85, 0);
    c1.layers.enable(1);
    c1.userData.demolitionId = item.id;
    clickables.push(c1);
    tree.add(c1);

    const c2 = new THREE.Mesh(crownGeo2, isSelected ? mats.selectedMat : mats.foliage);
    c2.position.set(0.52, 3.35, -0.35);
    tree.add(c2);

    const ring = new THREE.Mesh(ringGeo, mats.ring);
    ring.position.y = 0.08;
    tree.add(ring);

    const xb1 = new THREE.Mesh(xBarGeo, mats.crimsonSolid);
    xb1.position.y = 4.4;
    xb1.rotation.y = Math.PI / 4;
    tree.add(xb1);

    const xb2 = new THREE.Mesh(xBarGeo, mats.crimsonSolid);
    xb2.position.y = 4.4;
    xb2.rotation.y = -Math.PI / 4;
    tree.add(xb2);

    group.add(tree);
  }

  return group;
}

/** Build composite 3D Bus Stop Shelter (relocate/remove) or Traffic Signal Pole (交通局代辦) */
function createDemolitionUtilityGroup(
  item: DemolitionItem,
  vExag: number,
  isSelected: boolean,
  mats: {
    busRelocate: THREE.MeshStandardMaterial;
    busRemove: THREE.MeshStandardMaterial;
    signalPole: THREE.MeshStandardMaterial;
    signalAccent: THREE.MeshStandardMaterial;
    postSteel: THREE.MeshStandardMaterial;
    selectedMat: THREE.MeshStandardMaterial;
    ringPurple: THREE.MeshBasicMaterial;
    ringAmber: THREE.MeshBasicMaterial;
  },
  geosToDispose: THREE.BufferGeometry[],
  clickables: THREE.Object3D[]
): THREE.Group {
  const group = new THREE.Group();

  if (item.subKind === 'bus_relocate' || item.subKind === 'bus_remove') {
    const isReloc = item.subKind === 'bus_relocate';
    const mat = isSelected ? mats.selectedMat : isReloc ? mats.busRelocate : mats.busRemove;
    const y = (item.baseElev - BASE_ELEV_REF) * vExag + 0.04;
    group.position.set(item.localX, y, item.localZ);
    group.rotation.y = item.yaw;

    const canopyGeo = new THREE.BoxGeometry(1.75, 0.16, 4.2);
    const colGeo = new THREE.CylinderGeometry(0.07, 0.07, 2.55, 8);
    const backGeo = new THREE.BoxGeometry(0.08, 1.85, 3.9);
    const benchGeo = new THREE.BoxGeometry(0.45, 0.12, 2.8);
    const ringGeo = new THREE.RingGeometry(1.8, 2.2, 24);
    ringGeo.rotateX(-Math.PI / 2);
    geosToDispose.push(canopyGeo, colGeo, backGeo, benchGeo, ringGeo);

    const canopy = new THREE.Mesh(canopyGeo, mat);
    canopy.position.y = 2.6;
    canopy.layers.enable(1);
    canopy.userData.demolitionId = item.id;
    clickables.push(canopy);
    group.add(canopy);

    for (const cz of [-1.75, 1.75]) {
      const col = new THREE.Mesh(colGeo, mats.postSteel);
      col.position.set(-0.62, 1.28, cz);
      group.add(col);
    }

    const back = new THREE.Mesh(backGeo, mat);
    back.position.set(-0.66, 1.3, 0);
    back.layers.enable(1);
    back.userData.demolitionId = item.id;
    clickables.push(back);
    group.add(back);

    const bench = new THREE.Mesh(benchGeo, mats.postSteel);
    bench.position.set(-0.28, 0.52, 0);
    group.add(bench);

    const ring = new THREE.Mesh(ringGeo, mats.ringAmber);
    ring.position.y = 0.06;
    group.add(ring);

    return group;
  }

  // Traffic signal removal poles (交通局代辦，非屬本工程範圍)
  const poleSpecs: Array<{ ch: number; u: number; armDir: number }> =
    item.quantity >= 3
      ? [
          { ch: item.startCh, u: -6.9, armDir: 1 },
          { ch: item.endCh, u: 7.0, armDir: -1 },
          { ch: item.endCh - 1.5, u: -7.1, armDir: 1 },
        ]
      : [
          { ch: item.startCh, u: 6.9, armDir: -1 },
          { ch: item.endCh, u: -6.9, armDir: 1 },
        ];

  const shaftGeo = new THREE.CylinderGeometry(0.11, 0.16, 5.8, 10);
  const armGeo = new THREE.CylinderGeometry(0.08, 0.1, 3.6, 8);
  armGeo.rotateZ(Math.PI / 2);
  const headGeo = new THREE.BoxGeometry(1.15, 0.42, 0.32);
  const ringGeo = new THREE.RingGeometry(0.95, 1.32, 24);
  ringGeo.rotateX(-Math.PI / 2);
  geosToDispose.push(shaftGeo, armGeo, headGeo, ringGeo);

  for (const ps of poleSpecs) {
    const s = sampleRoadGeometry(ps.ch);
    const x = s.localX + s.rightDirX * ps.u;
    const z = s.localZ + s.rightDirZ * ps.u;
    const y = (s.surfaceElevAtOffset(Math.max(-7.5, Math.min(7.5, ps.u))) - BASE_ELEV_REF) * vExag;
    const yaw = Math.atan2(s.fwdX, s.fwdZ);

    const pole = new THREE.Group();
    pole.position.set(x, y, z);
    pole.rotation.y = yaw;

    const shaft = new THREE.Mesh(shaftGeo, isSelected ? mats.selectedMat : mats.signalPole);
    shaft.position.y = 2.9;
    shaft.layers.enable(1);
    shaft.userData.demolitionId = item.id;
    clickables.push(shaft);
    pole.add(shaft);

    const arm = new THREE.Mesh(armGeo, isSelected ? mats.selectedMat : mats.signalPole);
    arm.position.set(ps.armDir * 1.7, 5.45, 0);
    pole.add(arm);

    const head = new THREE.Mesh(headGeo, mats.signalAccent);
    head.position.set(ps.armDir * 2.5, 5.2, 0);
    head.layers.enable(1);
    head.userData.demolitionId = item.id;
    clickables.push(head);
    pole.add(head);

    const ring = new THREE.Mesh(ringGeo, mats.ringPurple);
    ring.position.y = 0.08;
    pole.add(ring);

    group.add(pole);
  }

  return group;
}

export function buildDemolitionScene(
  items: DemolitionItem[],
  renderer: THREE.WebGLRenderer,
  verticalExaggeration: number,
  selectedDemolitionId: string | null
): DemolitionSceneAssets {
  const root = new THREE.Group();
  root.name = 'DemolitionLayer_GR101_GR105';
  const clickables: THREE.Object3D[] = [];
  const geosToDispose: THREE.BufferGeometry[] = [];
  const matsToDispose: THREE.Material[] = [];
  const texToDispose: THREE.Texture[] = [];

  const maxAniso = renderer.capabilities.getMaxAnisotropy();

  // Procedural high-clarity BIM demolition hatch textures (SRGBColorSpace)
  const structureTex = createDemolitionHatchTexture('#dc2626', '#fef2f2', true, maxAniso);
  const wallTex = createDemolitionHatchTexture('#ea580c', '#ffedd5', false, maxAniso);
  const drainageTex = createDemolitionHatchTexture('#0284c7', '#ef4444', false, maxAniso);
  texToDispose.push(structureTex, wallTex, drainageTex);

  const tinWallMat = new THREE.MeshStandardMaterial({
    map: structureTex,
    color: 0xf87171,
    roughness: 0.48,
    metalness: 0.25,
    transparent: true,
    opacity: 0.74,
    depthWrite: false,
  });
  const tinRoofMat = new THREE.MeshStandardMaterial({
    color: 0xb91c1c,
    roughness: 0.42,
    metalness: 0.35,
  });
  const shedRoofMat = new THREE.MeshStandardMaterial({
    map: structureTex,
    color: 0xfb7185,
    roughness: 0.45,
    metalness: 0.2,
    transparent: true,
    opacity: 0.78,
  });
  const houseWallMat = new THREE.MeshStandardMaterial({
    map: structureTex,
    color: 0xef4444,
    roughness: 0.72,
    metalness: 0.08,
    transparent: true,
    opacity: 0.82,
  });
  const wallPrismMat = new THREE.MeshStandardMaterial({
    map: wallTex,
    color: 0xf97316,
    roughness: 0.68,
    metalness: 0.1,
    transparent: true,
    opacity: 0.82,
  });
  const revetPrismMat = new THREE.MeshStandardMaterial({
    map: wallTex,
    color: 0xd97706,
    roughness: 0.82,
    metalness: 0.05,
    transparent: true,
    opacity: 0.8,
  });
  const ditchPrismMat = new THREE.MeshStandardMaterial({
    map: drainageTex,
    color: 0x38bdf8,
    roughness: 0.55,
    metalness: 0.15,
    transparent: true,
    opacity: 0.82,
  });
  const rcpPipeMat = new THREE.MeshStandardMaterial({
    map: drainageTex,
    color: 0x0ea5e9,
    roughness: 0.45,
    metalness: 0.22,
  });
  const postSteelMat = new THREE.MeshStandardMaterial({
    color: 0x991b1b,
    roughness: 0.35,
    metalness: 0.65,
  });
  const trunkMat = new THREE.MeshStandardMaterial({
    color: 0x78350f,
    roughness: 0.88,
    metalness: 0.02,
  });
  const foliageMat = new THREE.MeshStandardMaterial({
    color: 0x22c55e,
    emissive: 0x991b1b,
    emissiveIntensity: 0.26,
    roughness: 0.75,
    metalness: 0.0,
    transparent: true,
    opacity: 0.78,
  });
  const busRelocateMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    roughness: 0.42,
    metalness: 0.25,
    transparent: true,
    opacity: 0.85,
  });
  const busRemoveMat = new THREE.MeshStandardMaterial({
    color: 0xe11d48,
    roughness: 0.45,
    metalness: 0.2,
    transparent: true,
    opacity: 0.85,
  });
  const signalPoleMat = new THREE.MeshStandardMaterial({
    color: 0x9333ea,
    roughness: 0.38,
    metalness: 0.45,
  });
  const signalAccentMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    emissive: 0xa855f7,
    emissiveIntensity: 0.35,
    roughness: 0.3,
    metalness: 0.2,
  });
  const selectedMat = new THREE.MeshStandardMaterial({
    color: 0xfef08a,
    emissive: 0xdc2626,
    emissiveIntensity: 0.55,
    roughness: 0.3,
    metalness: 0.15,
  });
  const padMat = new THREE.MeshBasicMaterial({
    color: 0xef4444,
    transparent: true,
    opacity: 0.28,
    side: THREE.DoubleSide,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const ringRedMat = new THREE.MeshBasicMaterial({
    color: 0xef4444,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const ringPurpleMat = new THREE.MeshBasicMaterial({
    color: 0xa855f7,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const ringAmberMat = new THREE.MeshBasicMaterial({
    color: 0xf59e0b,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const edgeLineMat = new THREE.LineBasicMaterial({ color: 0xfecaca });
  const edgeOrangeMat = new THREE.LineBasicMaterial({ color: 0xfed7aa });
  const edgeCyanMat = new THREE.LineBasicMaterial({ color: 0xbae6fd });
  const edgeSelectedMat = new THREE.LineBasicMaterial({ color: 0xfef08a });

  matsToDispose.push(
    tinWallMat,
    tinRoofMat,
    shedRoofMat,
    houseWallMat,
    wallPrismMat,
    revetPrismMat,
    ditchPrismMat,
    rcpPipeMat,
    postSteelMat,
    trunkMat,
    foliageMat,
    busRelocateMat,
    busRemoveMat,
    signalPoleMat,
    signalAccentMat,
    selectedMat,
    padMat,
    ringRedMat,
    ringPurpleMat,
    ringAmberMat,
    edgeLineMat,
    edgeOrangeMat,
    edgeCyanMat,
    edgeSelectedMat
  );

  for (const item of items) {
    const isSelected = item.id === selectedDemolitionId;

    if (
      item.subKind === 'tin_house' ||
      item.subKind === 'shed' ||
      item.subKind === 'permanent_house'
    ) {
      const structGroup = createDemolitionStructure(
        item,
        verticalExaggeration,
        isSelected,
        {
          tinWall: tinWallMat,
          tinRoof: tinRoofMat,
          shedRoof: shedRoofMat,
          houseWall: houseWallMat,
          postSteel: postSteelMat,
          pad: padMat,
          selectedMat,
          edgeLine: edgeLineMat,
          edgeSelected: edgeSelectedMat,
        },
        geosToDispose,
        clickables
      );
      root.add(structGroup);
      continue;
    }

    if (item.subKind === 'tree') {
      const treeGroup = createDemolitionTreeGroup(
        item,
        verticalExaggeration,
        isSelected,
        {
          trunk: trunkMat,
          foliage: foliageMat,
          ring: ringRedMat,
          selectedMat,
          crimsonSolid: tinRoofMat,
        },
        geosToDispose,
        clickables
      );
      root.add(treeGroup);
      continue;
    }

    if (
      item.subKind === 'bus_relocate' ||
      item.subKind === 'bus_remove' ||
      item.subKind === 'traffic_signal'
    ) {
      const utilGroup = createDemolitionUtilityGroup(
        item,
        verticalExaggeration,
        isSelected,
        {
          busRelocate: busRelocateMat,
          busRemove: busRemoveMat,
          signalPole: signalPoleMat,
          signalAccent: signalAccentMat,
          postSteel: postSteelMat,
          selectedMat,
          ringPurple: ringPurpleMat,
          ringAmber: ringAmberMat,
        },
        geosToDispose,
        clickables
      );
      root.add(utilGroup);
      continue;
    }

    if (item.subKind === 'gate') {
      // Composite double-leaf metal gate with demolition X bars
      const y = (item.baseElev - BASE_ELEV_REF) * verticalExaggeration + 0.04;
      const g = new THREE.Group();
      g.position.set(item.localX, y, item.localZ);
      g.rotation.y = item.yaw;

      const pillarGeo = new THREE.BoxGeometry(0.45, 2.35, 0.45);
      const leafGeo = new THREE.BoxGeometry(0.14, 1.95, 4.2);
      geosToDispose.push(pillarGeo, leafGeo);

      const p1 = new THREE.Mesh(pillarGeo, matsToDispose[4]);
      p1.position.set(0, 1.18, -2.25);
      const p2 = new THREE.Mesh(pillarGeo, matsToDispose[4]);
      p2.position.set(0, 1.18, 2.25);
      const leaf = new THREE.Mesh(leafGeo, isSelected ? selectedMat : tinRoofMat);
      leaf.position.set(0, 1.05, 0);
      leaf.layers.enable(1);
      leaf.userData.demolitionId = item.id;
      clickables.push(leaf);

      g.add(p1, p2, leaf);
      root.add(g);
      continue;
    }

    if (item.subKind === 'rcp_pipe') {
      // Cylindrical RCP concrete pipe along corridor alignment with demolition rings
      const segCount = Math.max(4, Math.ceil((item.endCh - item.startCh) / 3));
      const pts: THREE.Vector3[] = [];
      for (let i = 0; i <= segCount; i++) {
        const ch = item.startCh + ((item.endCh - item.startCh) * i) / segCount;
        const s = sampleRoadGeometry(ch);
        const x = s.localX + s.rightDirX * item.lateralOffset;
        const z = s.localZ + s.rightDirZ * item.lateralOffset;
        const y =
          (s.surfaceElevAtOffset(Math.max(-7.5, Math.min(7.5, item.lateralOffset))) - BASE_ELEV_REF) *
            verticalExaggeration +
          0.36;
        pts.push(new THREE.Vector3(x, y, z));
      }
      const curve = new THREE.CatmullRomCurve3(pts);
      const tubeGeo = new THREE.TubeGeometry(curve, segCount * 2, 0.34, 10, false);
      geosToDispose.push(tubeGeo);
      const pipeMesh = new THREE.Mesh(tubeGeo, isSelected ? selectedMat : rcpPipeMat);
      pipeMesh.layers.enable(1);
      pipeMesh.userData.demolitionId = item.id;
      clickables.push(pipeMesh);
      root.add(pipeMesh);
      continue;
    }

    // Continuous linear demolition prisms: ditch, fence_wall, retaining_wall, revetment
    const halfD = item.depthM * 0.5;
    const uIn = item.lateralOffset - halfD;
    const uOut = item.lateralOffset + halfD;
    const isDrain = item.subKind === 'ditch';
    const isRevet = item.subKind === 'revetment';
    const taper = isRevet ? 0.24 : item.subKind === 'retaining_wall' ? 0.14 : 0;

    const prismGeo = buildCorridorPrismGeometry(
      item.startCh,
      item.endCh,
      uIn,
      uOut,
      isDrain ? 0.05 : 0.02,
      item.heightM,
      verticalExaggeration,
      4,
      taper
    );
    geosToDispose.push(prismGeo);

    const meshMat = isSelected
      ? selectedMat
      : isDrain
        ? ditchPrismMat
        : isRevet
          ? revetPrismMat
          : wallPrismMat;

    const prismMesh = new THREE.Mesh(prismGeo, meshMat);
    prismMesh.layers.enable(1);
    prismMesh.userData.demolitionId = item.id;
    clickables.push(prismMesh);
    root.add(prismMesh);

    const edgeGeo = new THREE.EdgesGeometry(prismGeo, 24);
    geosToDispose.push(edgeGeo);
    const edgeMat = isSelected
      ? edgeSelectedMat
      : isDrain
        ? edgeCyanMat
        : edgeOrangeMat;
    const wire = new THREE.LineSegments(edgeGeo, edgeMat);
    root.add(wire);
  }

  return {
    root,
    clickables,
    dispose: () => {
      geosToDispose.forEach((g) => g.dispose());
      matsToDispose.forEach((m) => m.dispose());
      texToDispose.forEach((t) => t.dispose());
    },
  };
}
