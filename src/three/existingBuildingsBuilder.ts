import * as THREE from 'three';
import { BASE_ELEV_REF } from '../data/roadProjectData';
import type { BuildingSignTheme, ExistingBuilding } from '../data/existingBuildingsData';

export type BuildingVisualStyle = 'realistic' | 'massing';

export interface ExistingBuildingsAssets {
  root: THREE.Group;
  clickables: THREE.Object3D[];
  dispose: () => void;
}

/**
 * Procedural Taiwanese Street-View Townhouse Facade (1F rolling steel shutters / arcade columns +
 * upper-floor 二丁掛 ceramic tile cladding, aluminum sliding windows & security grilles).
 */
function makeTownhouseFacadeTexture(
  baseColor: string,
  maxAniso: number
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = baseColor;
  ctx.fillRect(0, 0, 256, 256);

  // Subtle horizontal exterior ceramic tile joints (二丁掛磁磚)
  ctx.strokeStyle = 'rgba(71, 85, 105, 0.14)';
  ctx.lineWidth = 1;
  for (let y = 0; y < 176; y += 12) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(256, y);
    ctx.stroke();
  }

  // Upper floors (2F & 3F windows + aluminum frames + security grilles)
  const upperRows = 2;
  const cols = 4;
  for (let r = 0; r < upperRows; r++) {
    const ry = r * 86;
    ctx.fillStyle = 'rgba(15, 23, 42, 0.08)';
    ctx.fillRect(0, ry, 256, 7);

    for (let c = 0; c < cols; c++) {
      const wx = 12 + c * 62;
      const wy = ry + 18;
      ctx.fillStyle = '#475569';
      ctx.fillRect(wx - 2, wy - 2, 38, 46);
      const grad = ctx.createLinearGradient(wx, wy, wx, wy + 42);
      grad.addColorStop(0, '#64748b');
      grad.addColorStop(1, '#334155');
      ctx.fillStyle = grad;
      ctx.fillRect(wx, wy, 34, 42);
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(wx + 16, wy, 2, 42);
      ctx.fillStyle = 'rgba(226, 232, 240, 0.35)';
      ctx.fillRect(wx, wy + 28, 34, 2);
      ctx.fillRect(wx, wy + 36, 34, 2);
    }
  }

  // Ground floor (1F Taiwanese arcade columns + corrugated rolling steel shutters 鐵捲門)
  const gfY = 174;
  ctx.fillStyle = '#64748b';
  ctx.fillRect(0, gfY, 256, 8);

  for (let c = 0; c < 2; c++) {
    const bx = 14 + c * 124;
    ctx.fillStyle = '#475569';
    ctx.fillRect(bx, gfY + 12, 98, 70);
    ctx.fillStyle = '#94a3b8';
    for (let sy = gfY + 15; sy < 254; sy += 6) {
      ctx.fillRect(bx + 3, sy, 92, 3);
    }
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    ctx.fillRect(bx - 8, gfY + 8, 6, 74);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = maxAniso;
  return tex;
}

/** Modern 5R Taoyuan Residential Community Facade (金滿意社區 warm-beige & slate tiled grid) */
function makeApartmentFacadeTexture(maxAniso: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#ebe3d5';
  ctx.fillRect(0, 0, 256, 512);

  // Dark granite base plinth
  ctx.fillStyle = '#475569';
  ctx.fillRect(0, 428, 256, 84);
  ctx.fillStyle = '#94a3b8';
  ctx.fillRect(24, 444, 88, 68);
  ctx.fillRect(144, 444, 88, 68);

  // 5 floor bands with recessed balcony glass railings
  for (let f = 0; f < 5; f++) {
    const fy = 18 + f * 82;
    ctx.fillStyle = '#b69f84';
    ctx.fillRect(0, fy, 256, 10);

    for (let c = 0; c < 3; c++) {
      const wx = 14 + c * 82;
      ctx.fillStyle = '#334155';
      ctx.fillRect(wx, fy + 16, 62, 48);
      ctx.fillStyle = '#7c93ad';
      ctx.fillRect(wx + 3, fy + 19, 26, 42);
      ctx.fillRect(wx + 33, fy + 19, 26, 42);
      ctx.fillStyle = 'rgba(226, 232, 240, 0.72)';
      ctx.fillRect(wx - 2, fy + 46, 66, 20);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = maxAniso;
  return tex;
}

function makeFactoryFacadeTexture(maxAniso: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#cbd5e1';
  ctx.fillRect(0, 0, 256, 256);

  for (let x = 0; x < 256; x += 8) {
    ctx.fillStyle = x % 16 === 0 ? 'rgba(51, 65, 85, 0.14)' : 'rgba(255, 255, 255, 0.25)';
    ctx.fillRect(x, 0, 4, 256);
  }

  ctx.fillStyle = '#334155';
  ctx.fillRect(0, 42, 256, 28);
  ctx.fillStyle = '#93c5fd';
  for (let x = 10; x < 250; x += 40) {
    ctx.fillRect(x, 46, 30, 20);
  }

  ctx.fillStyle = '#94a3b8';
  ctx.fillRect(0, 208, 256, 48);
  ctx.fillStyle = '#475569';
  ctx.fillRect(72, 134, 112, 122);
  ctx.fillStyle = '#64748b';
  for (let sy = 142; sy < 254; sy += 10) {
    ctx.fillRect(76, sy, 104, 4);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = maxAniso;
  return tex;
}

/** Procedural Street-View Storefront Signboard Texture (萊爾富 Hi-Life / 玄明宮 / 昇達橡膠 / 街屋店招) */
function createStoreSignTexture(
  text: string,
  theme: BuildingSignTheme,
  maxAniso: number
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 112;
  const ctx = canvas.getContext('2d')!;

  if (theme === 'hilife') {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, 512, 112);
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(0, 0, 512, 22);
    ctx.fillStyle = '#1d4ed8';
    ctx.fillRect(0, 90, 512, 22);
    ctx.fillStyle = '#dc2626';
    ctx.font = 'bold 48px "Noto Sans TC", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 256, 57);
  } else if (theme === 'temple') {
    ctx.fillStyle = '#991b1b';
    ctx.fillRect(0, 0, 512, 112);
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 8;
    ctx.strokeRect(6, 6, 500, 100);
    ctx.fillStyle = '#fde047';
    ctx.font = 'bold 52px "Noto Sans TC", serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 256, 58);
  } else if (theme === 'community') {
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(0, 0, 512, 112);
    ctx.strokeStyle = '#d4af37';
    ctx.lineWidth = 6;
    ctx.strokeRect(6, 6, 500, 100);
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 48px "Noto Sans TC", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 256, 58);
  } else if (theme === 'factory') {
    ctx.fillStyle = '#1e3a5f';
    ctx.fillRect(0, 0, 512, 112);
    ctx.strokeStyle = '#93c5fd';
    ctx.lineWidth = 5;
    ctx.strokeRect(5, 5, 502, 102);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 46px "Noto Sans TC", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 256, 58);
  } else {
    ctx.fillStyle = '#0f5132';
    ctx.fillRect(0, 0, 512, 112);
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 5;
    ctx.strokeRect(5, 5, 502, 102);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 40px "Noto Sans TC", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 256, 58);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, maxAniso);
  return tex;
}

/**
 * Scales a polygon radially inward/outward around its centroid by a uniform meter delta
 * (used for pond embankment rims, water basins, and building roof parapets).
 */
function offsetPolygonRadial(
  pts: Array<{ x: number; z: number }>,
  deltaMeters: number
): Array<{ x: number; z: number }> {
  let cx = 0;
  let cz = 0;
  for (const p of pts) {
    cx += p.x;
    cz += p.z;
  }
  cx /= pts.length;
  cz /= pts.length;

  return pts.map((p) => {
    const dx = p.x - cx;
    const dz = p.z - cz;
    const dist = Math.hypot(dx, dz) || 1;
    const newDist = Math.max(1.2, dist + deltaMeters);
    const scale = newDist / dist;
    return { x: cx + dx * scale, z: cz + dz * scale };
  });
}

/**
 * Extrudes an exact satellite/orthophoto polygon in local XZ coordinates (meters)
 * and normalizes side-wall UVs so 1F shutters sit at y=0 and upper windows repeat cleanly per 9.5m.
 * Material group 0 = top/bottom caps (roof), group 1 = vertical facades (walls).
 */
function makeExtrudedPolygonGeometry(
  footprintLocal: Array<{ x: number; z: number }>,
  height: number,
  tileRepeatWidth = 9.5
): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  footprintLocal.forEach((pt, idx) => {
    if (idx === 0) shape.moveTo(pt.x, -pt.z);
    else shape.lineTo(pt.x, -pt.z);
  });
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: height,
    bevelEnabled: false,
  });
  geo.rotateX(-Math.PI / 2);

  // Normalize side-wall UVs (group 1) to clean architectural proportions:
  // U = horizontal world meters / tileRepeatWidth, V = vertical height / total height [0..1]
  const posAttr = geo.attributes.position;
  const uvAttr = geo.attributes.uv;
  const wallGroup = geo.groups[1];
  if (wallGroup && posAttr && uvAttr) {
    const end = wallGroup.start + wallGroup.count;
    const safeH = Math.max(0.5, height);
    for (let i = wallGroup.start; i < end; i++) {
      const y = posAttr.getY(i);
      const uRaw = uvAttr.getX(i);
      const vRaw = uvAttr.getY(i);
      // In ExtrudeGeometry side walls, one axis is edge length (meters) and the other is depth (0..height).
      // Use actual Y directly for vertical V [0..1], and the non-depth UV axis for horizontal U!
      const isDepthOnU = Math.abs(uRaw - y) < Math.abs(vRaw - y);
      const horizMeters = isDepthOnU ? vRaw : uRaw;
      uvAttr.setXY(i, horizMeters / tileRepeatWidth, Math.max(0, Math.min(1, y / safeH)));
    }
    uvAttr.needsUpdate = true;
  }

  geo.computeVertexNormals();
  return geo;
}

/**
 * Finds the polygon edge facing closest to the roadway centerline so storefront signboards
 * mount flush onto the actual street-facing wall of any arbitrary or rotated polygon.
 */
function findStreetFacingEdge(
  b: ExistingBuilding
): { midX: number; midZ: number; length: number; outNx: number; outNz: number; yawY: number } | null {
  const pts = b.footprintLocal;
  if (pts.length < 3) return null;

  // Approximate direction from building center toward road centerline
  const roadDirX = b.streetFaceSign * Math.cos(b.yawRad);
  const roadDirZ = -b.streetFaceSign * Math.sin(b.yawRad);

  let bestScore = -Infinity;
  let best: { midX: number; midZ: number; length: number; outNx: number; outNz: number; yawY: number } | null =
    null;

  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const c = pts[(i + 1) % pts.length];
    const ex = c.x - a.x;
    const ez = c.z - a.z;
    const len = Math.hypot(ex, ez);
    if (len < 3.5) continue;

    // For CCW in (x, -z) (which is CW in (x, z)), outward normal in (x, z) is (-ez, ex) / len
    let nx = -ez / len;
    let nz = ex / len;
    const midX = (a.x + c.x) / 2;
    const midZ = (a.z + c.z) / 2;
    // Ensure normal points outward away from building centroid
    if (nx * (midX - b.localX) + nz * (midZ - b.localZ) < 0) {
      nx = -nx;
      nz = -nz;
    }

    const align = nx * roadDirX + nz * roadDirZ;
    if (align < 0.35) continue;
    const score = align * 10 + Math.min(len, 18) * 0.35;
    if (score > bestScore) {
      bestScore = score;
      best = {
        midX,
        midZ,
        length: len,
        outNx: nx,
        outNz: nz,
        yawY: Math.atan2(nx, nz),
      };
    }
  }

  return best;
}

/**
 * Builds composite 3D Taiwanese existing buildings, storefronts & Taoyuan ponds
 * using exact satellite/orthophoto/OSM polygon footprints aligned 1:1 with Google Earth KML.
 */
export function buildExistingBuildingsScene(
  buildings: ExistingBuilding[],
  renderer: THREE.WebGLRenderer,
  vExag: number,
  style: BuildingVisualStyle,
  selectedBuildingId: string | null
): ExistingBuildingsAssets {
  const maxAniso = renderer.capabilities.getMaxAnisotropy();

  const facadeWarmTex = makeTownhouseFacadeTexture('#e7ddd0', maxAniso);
  const facadeCoolTex = makeTownhouseFacadeTexture('#dfe5ec', maxAniso);
  const facadePinkTex = makeTownhouseFacadeTexture('#e6d5ce', maxAniso);
  const apartmentTex = makeApartmentFacadeTexture(maxAniso);
  const factoryTex = makeFactoryFacadeTexture(maxAniso);

  const mats = {
    warmFacade: new THREE.MeshStandardMaterial({
      map: facadeWarmTex,
      roughness: 0.78,
      metalness: 0.05,
    }),
    coolFacade: new THREE.MeshStandardMaterial({
      map: facadeCoolTex,
      roughness: 0.78,
      metalness: 0.05,
    }),
    pinkFacade: new THREE.MeshStandardMaterial({
      map: facadePinkTex,
      roughness: 0.8,
      metalness: 0.04,
    }),
    apartmentFacade: new THREE.MeshStandardMaterial({
      map: apartmentTex,
      roughness: 0.74,
      metalness: 0.06,
    }),
    factoryWall: new THREE.MeshStandardMaterial({
      map: factoryTex,
      roughness: 0.58,
      metalness: 0.32,
    }),
    factoryRoof: new THREE.MeshStandardMaterial({
      color: 0x47657d,
      roughness: 0.52,
      metalness: 0.38,
    }),
    concreteRoof: new THREE.MeshStandardMaterial({
      color: 0xc2cbd4,
      roughness: 0.88,
      metalness: 0.04,
    }),
    rooftopIron: new THREE.MeshStandardMaterial({
      color: 0x4d7764,
      roughness: 0.55,
      metalness: 0.35,
    }),
    waterTank: new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      roughness: 0.25,
      metalness: 0.85,
    }),
    templeWall: new THREE.MeshStandardMaterial({
      color: 0xe7d6c1,
      roughness: 0.75,
      metalness: 0.05,
    }),
    templeRoof: new THREE.MeshStandardMaterial({
      color: 0xc2410c,
      roughness: 0.45,
      metalness: 0.16,
    }),
    pondBank: new THREE.MeshStandardMaterial({
      color: 0x8ea47a,
      roughness: 0.92,
      metalness: 0.02,
    }),
    pondWater: new THREE.MeshPhysicalMaterial({
      color: 0x2b7a9b,
      roughness: 0.14,
      metalness: 0.08,
      clearcoat: 0.85,
      clearcoatRoughness: 0.12,
      transparent: true,
      opacity: 0.9,
    }),
    massingBody: new THREE.MeshStandardMaterial({
      color: 0xf1f5f9,
      roughness: 0.82,
      metalness: 0.04,
      transparent: true,
      opacity: 0.76,
    }),
    massingRoof: new THREE.MeshStandardMaterial({
      color: 0xdbe3ec,
      roughness: 0.8,
      metalness: 0.05,
      transparent: true,
      opacity: 0.84,
    }),
    edgeNormal: new THREE.LineBasicMaterial({
      color: 0x475569,
      transparent: true,
      opacity: 0.28,
    }),
    edgeSelected: new THREE.LineBasicMaterial({
      color: 0x1d4ed8,
      transparent: false,
      opacity: 1.0,
    }),
  };

  const root = new THREE.Group();
  const clickables: THREE.Object3D[] = [];
  const disposableGeos: THREE.BufferGeometry[] = [];
  const disposableMats: THREE.Material[] = [];
  const disposableTextures: THREE.Texture[] = [];
  const isMassing = style === 'massing';

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    disposableGeos.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    disposableMats.push(m);
    return m;
  };
  const trackTex = <T extends THREE.Texture>(t: T): T => {
    disposableTextures.push(t);
    return t;
  };

  const registerClickable = (mesh: THREE.Mesh, buildingId: string) => {
    mesh.userData.buildingId = buildingId;
    mesh.layers.enable(1);
    clickables.push(mesh);
  };

  const attachPolygonStoreSign = (
    parent: THREE.Group,
    b: ExistingBuilding,
    baseY: number
  ) => {
    if (!b.storeSign || isMassing) return;
    const edge = findStreetFacingEdge(b);
    if (!edge) return;

    const signW = Math.min(edge.length * 0.82, b.kind === 'factory' ? 11.5 : 9.8);
    const signH =
      b.kind === 'factory'
        ? 1.9
        : b.kind === 'apartment'
          ? 1.85
          : b.signTheme === 'hilife'
            ? 1.35
            : b.kind === 'shed'
              ? 0.85
              : 1.2;

    const signY =
      b.kind === 'apartment'
        ? baseY + b.height - 1.6
        : b.kind === 'factory'
          ? baseY + b.height - 1.4
          : b.kind === 'temple'
            ? baseY + b.height * 0.62
            : b.kind === 'shed'
              ? baseY + b.height - 0.65
              : baseY + Math.min(3.85, b.height - 1.1);

    const tex = trackTex(createStoreSignTexture(b.storeSign, b.signTheme ?? 'shop', maxAniso));
    const mat = trackMat(
      new THREE.MeshStandardMaterial({
        map: tex,
        roughness: 0.4,
        metalness: 0.08,
      })
    );
    const planeGeo = trackGeo(new THREE.PlaneGeometry(signW, signH));
    const signMesh = new THREE.Mesh(planeGeo, mat);
    signMesh.position.set(
      edge.midX + edge.outNx * 0.16,
      signY,
      edge.midZ + edge.outNz * 0.16
    );
    signMesh.rotation.y = edge.yawY;
    parent.add(signMesh);
  };

  buildings.forEach((b, idx) => {
    if (b.footprintLocal.length < 3) return;
    const group = new THREE.Group();
    const isSel = b.id === selectedBuildingId;
    const baseY = (b.baseElev - BASE_ELEV_REF) * vExag - 0.15;

    // 1. EXACT-POLYGON TAOYUAN IRRIGATION POND (桃園特色埤塘)
    if (b.kind === 'pond') {
      const bankPts = offsetPolygonRadial(b.footprintLocal, 1.3);
      const waterPts = offsetPolygonRadial(b.footprintLocal, -0.7);

      const bankGeo = trackGeo(makeExtrudedPolygonGeometry(bankPts, 0.55));
      const bank = new THREE.Mesh(bankGeo, mats.pondBank);
      bank.position.y = baseY;
      bank.receiveShadow = true;
      registerClickable(bank, b.id);
      group.add(bank);

      const rimGeo = trackGeo(makeExtrudedPolygonGeometry(b.footprintLocal, 0.64));
      const rim = new THREE.Mesh(rimGeo, mats.concreteRoof);
      rim.position.y = baseY;
      group.add(rim);

      const waterGeo = trackGeo(makeExtrudedPolygonGeometry(waterPts, 0.72));
      const water = new THREE.Mesh(waterGeo, mats.pondWater);
      water.position.y = baseY;
      water.userData.buildingId = b.id;
      group.add(water);

      if (isSel) {
        const selEdges = new THREE.LineSegments(
          trackGeo(new THREE.EdgesGeometry(bankGeo, 25)),
          mats.edgeSelected
        );
        selEdges.position.y = baseY;
        group.add(selEdges);
      }

      root.add(group);
      return;
    }

    // 2. EXACT-POLYGON SATELLITE-ALIGNED BUILDINGS (1:1 Match with Google Earth KML!)
    const tileRepeat = b.kind === 'factory' ? 12.0 : b.kind === 'apartment' ? 10.5 : 9.0;
    const wallMat = isMassing
      ? mats.massingBody
      : b.kind === 'factory'
        ? mats.factoryWall
        : b.kind === 'temple'
          ? mats.templeWall
          : b.kind === 'apartment'
            ? mats.apartmentFacade
            : idx % 3 === 0
              ? mats.warmFacade
              : idx % 3 === 1
                ? mats.coolFacade
                : mats.pinkFacade;

    const roofMat = isMassing
      ? mats.massingRoof
      : b.kind === 'factory'
        ? mats.factoryRoof
        : b.kind === 'temple'
          ? mats.templeRoof
          : mats.concreteRoof;

    const bodyH = b.kind === 'temple' ? b.height * 0.74 : b.height;
    const extrudeGeo = trackGeo(makeExtrudedPolygonGeometry(b.footprintLocal, bodyH, tileRepeat));
    const mesh = new THREE.Mesh(extrudeGeo, [roofMat, wallMat]);
    mesh.position.y = baseY;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    registerClickable(mesh, b.id);
    group.add(mesh);

    // Architectural roof crown / parapet / pitched cap matching real-world Taiwanese typology
    if (b.kind === 'temple') {
      // Double-tier terracotta temple roof crown (桃園玄明宮)
      const lowerEavePts = offsetPolygonRadial(b.footprintLocal, 0.7);
      const lowerRoofGeo = trackGeo(makeExtrudedPolygonGeometry(lowerEavePts, 0.95));
      const lowerRoof = new THREE.Mesh(lowerRoofGeo, roofMat);
      lowerRoof.position.y = baseY + bodyH - 0.1;
      lowerRoof.castShadow = true;
      registerClickable(lowerRoof, b.id);
      group.add(lowerRoof);

      const upperPts = offsetPolygonRadial(b.footprintLocal, -2.4);
      const upperRoofGeo = trackGeo(makeExtrudedPolygonGeometry(upperPts, b.height * 0.22));
      const upperRoof = new THREE.Mesh(upperRoofGeo, roofMat);
      upperRoof.position.y = baseY + bodyH + 0.8;
      upperRoof.castShadow = true;
      group.add(upperRoof);
    } else if (b.kind === 'factory') {
      // Slightly overhanging steel roof cap + ridge skylight strip
      const capPts = offsetPolygonRadial(b.footprintLocal, 0.35);
      const capGeo = trackGeo(makeExtrudedPolygonGeometry(capPts, 0.5));
      const cap = new THREE.Mesh(capGeo, roofMat);
      cap.position.y = baseY + bodyH;
      cap.castShadow = true;
      group.add(cap);
    } else if (b.kind === 'apartment') {
      // Parapet slab + elevator penthouse
      const parPts = offsetPolygonRadial(b.footprintLocal, 0.2);
      const parGeo = trackGeo(makeExtrudedPolygonGeometry(parPts, 0.55));
      const par = new THREE.Mesh(parGeo, isMassing ? mats.massingRoof : mats.concreteRoof);
      par.position.y = baseY + bodyH;
      group.add(par);

      const pentGeo = trackGeo(new THREE.BoxGeometry(5.2, 2.6, 5.2));
      const pent = new THREE.Mesh(pentGeo, isMassing ? mats.massingRoof : mats.concreteRoof);
      pent.position.set(b.localX, baseY + bodyH + 1.6, b.localZ);
      pent.rotation.y = b.yawRad;
      pent.castShadow = true;
      group.add(pent);
    } else if (b.kind === 'townhouse') {
      // Rooftop parapet slab + signature Taiwanese stainless water tank
      const parPts = offsetPolygonRadial(b.footprintLocal, 0.15);
      const parGeo = trackGeo(makeExtrudedPolygonGeometry(parPts, 0.45));
      const par = new THREE.Mesh(parGeo, isMassing ? mats.massingRoof : mats.concreteRoof);
      par.position.y = baseY + bodyH;
      group.add(par);

      if (!isMassing && b.floors >= 2) {
        const tankGeo = trackGeo(new THREE.CylinderGeometry(0.55, 0.55, 1.35, 10));
        const tank = new THREE.Mesh(tankGeo, mats.waterTank);
        tank.position.set(b.localX, baseY + bodyH + 1.1, b.localZ);
        group.add(tank);
      }
    }

    // Street-facing storefront / landmark signboard mounted directly on the road-facing polygon wall
    attachPolygonStoreSign(group, b, baseY);

    // Crisp architectural wireframe outline
    const edges = new THREE.LineSegments(
      trackGeo(new THREE.EdgesGeometry(extrudeGeo, 25)),
      isSel ? mats.edgeSelected : mats.edgeNormal
    );
    edges.position.y = baseY;
    group.add(edges);

    root.add(group);
  });

  const dispose = () => {
    disposableGeos.forEach((g) => g.dispose());
    disposableMats.forEach((m) => m.dispose());
    disposableTextures.forEach((t) => t.dispose());
    Object.values(mats).forEach((m) => m.dispose());
    facadeWarmTex.dispose();
    facadeCoolTex.dispose();
    facadePinkTex.dispose();
    apartmentTex.dispose();
    factoryTex.dispose();
  };

  return { root, clickables, dispose };
}
