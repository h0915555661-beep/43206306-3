import * as THREE from 'three';
import {
  BASE_ELEV_REF,
  ROAD_ORIGIN_TWD97,
  ROAD_ORIGIN_WGS84,
  ROAD_STATIONS,
} from '../data/roadProjectData';
import { twd97ToWgs84 } from '../utils/twd97';

export type GoogleOrthoMode = 'satellite' | 'hybrid';

export interface GoogleOrthoStatus {
  state: 'idle' | 'loading' | 'ready' | 'error';
  source: 'map-tiles' | 'static-map' | 'nlsc' | 'esri' | null;
  copyright: string;
  tileCount: number;
  errorMessage?: string;
}

export interface GoogleOrthoAssets {
  root: THREE.Group;
  setOpacity: (opacity: number) => void;
  updateVerticalExaggeration: (vExag: number) => void;
  dispose: () => void;
}

// Exact 2x2 Jacobian inverse of twd97ToWgs84 at corridor origin (eliminates TWD97 meridian convergence drift to < 2mm!)
const _originPlus100E = twd97ToWgs84(ROAD_ORIGIN_TWD97.e + 100, ROAD_ORIGIN_TWD97.n);
const _originPlus100N = twd97ToWgs84(ROAD_ORIGIN_TWD97.e, ROAD_ORIGIN_TWD97.n + 100);
const _dLonDE = (_originPlus100E.lon - ROAD_ORIGIN_WGS84.lon) / 100;
const _dLatDE = (_originPlus100E.lat - ROAD_ORIGIN_WGS84.lat) / 100;
const _dLonDN = (_originPlus100N.lon - ROAD_ORIGIN_WGS84.lon) / 100;
const _dLatDN = (_originPlus100N.lat - ROAD_ORIGIN_WGS84.lat) / 100;
const _detJ = _dLonDE * _dLatDN - _dLonDN * _dLatDE;

function wgs84ToLocalXZ(lat: number, lon: number): { x: number; z: number } {
  const dLon = lon - ROAD_ORIGIN_WGS84.lon;
  const dLat = lat - ROAD_ORIGIN_WGS84.lat;
  const dE = (dLon * _dLatDN - _dLonDN * dLat) / _detJ;
  const dN = (_dLonDE * dLat - dLon * _dLatDE) / _detJ;
  return { x: dE, z: -dN };
}

// Web Mercator <-> WGS84 exact formulas (EPSG:3857)
function lonToWorldX(lon: number, zoom: number): number {
  return ((lon + 180) / 360) * 256 * Math.pow(2, zoom);
}

function latToWorldY(lat: number, zoom: number): number {
  const rad = (lat * Math.PI) / 180;
  const merc = Math.log(Math.tan(Math.PI / 4 + rad / 2));
  return ((1 - merc / Math.PI) / 2) * 256 * Math.pow(2, zoom);
}

function worldXToLon(wx: number, zoom: number): number {
  return (wx / (256 * Math.pow(2, zoom))) * 360 - 180;
}

function worldYToLat(wy: number, zoom: number): number {
  const n = Math.PI - (2 * Math.PI * wy) / (256 * Math.pow(2, zoom));
  return (180 / Math.PI) * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n)));
}

function tileBoundsWgs84(z: number, x: number, y: number): {
  north: number;
  south: number;
  west: number;
  east: number;
} {
  return {
    west: worldXToLon(x * 256, z),
    east: worldXToLon((x + 1) * 256, z),
    north: worldYToLat(y * 256, z),
    south: worldYToLat((y + 1) * 256, z),
  };
}

/**
 * Sample corridor ground elevation & lateral distance for any local (x, z) point
 * so the Google orthophoto conforms smoothly to the surrounding Taoyuan slope while
 * dipping cleanly below the 3D roadway prism & bridges to avoid Z-fighting.
 */
function sampleOrthoGroundY(x: number, z: number, vExag: number): number {
  let bestD2 = Infinity;
  let bestElev = ROAD_STATIONS[0].groundElev;
  let bestAbsU = 999;

  for (let i = 0; i < ROAD_STATIONS.length - 1; i++) {
    const a = ROAD_STATIONS[i];
    const b = ROAD_STATIONS[i + 1];
    const dx = b.localX - a.localX;
    const dz = b.localZ - a.localZ;
    const len2 = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1, ((x - a.localX) * dx + (z - a.localZ) * dz) / len2));
    const px = a.localX + dx * t;
    const pz = a.localZ + dz * t;
    const d2 = (x - px) ** 2 + (z - pz) ** 2;
    if (d2 < bestD2) {
      bestD2 = d2;
      bestElev = a.groundElev + (b.groundElev - a.groundElev) * t;
      bestAbsU = Math.sqrt(d2);
    }
  }

  // Dip gently under the 3D widened corridor (|u| < 9.5m) so pavement, markings & ditches never Z-fight
  const roadDip = bestAbsU < 9.2 ? 0.34 : bestAbsU < 13.5 ? 0.34 * (1 - (bestAbsU - 9.2) / 4.3) : 0;
  return (bestElev - BASE_ELEV_REF) * vExag - 0.14 - roadDip;
}

/** Build a terrain-conforming georeferenced quad grid spanning exact WGS84 (N, S, W, E) bounds */
function buildGeoreferencedPatchGeometry(
  bounds: { north: number; south: number; west: number; east: number },
  segs: number,
  vExag: number
): THREE.BufferGeometry {
  const vertsX = segs + 1;
  const vertsY = segs + 1;
  const positions = new Float32Array(vertsX * vertsY * 3);
  const uvs = new Float32Array(vertsX * vertsY * 2);
  const indices: number[] = [];

  for (let iy = 0; iy < vertsY; iy++) {
    // WebGL ImageBitmap textures ignore UNPACK_FLIP_Y_WEBGL (flipY=false):
    // v=0 is row 0 (TOP = North edge of tile), v=1 is row H-1 (BOTTOM = South edge of tile).
    const ty = iy / segs; // 0 = north (v=0), 1 = south (v=1)
    const lat = bounds.north + (bounds.south - bounds.north) * ty;
    for (let ix = 0; ix < vertsX; ix++) {
      const tx = ix / segs; // 0 = west (u=0), 1 = east (u=1)
      const lon = bounds.west + (bounds.east - bounds.west) * tx;
      const { x, z } = wgs84ToLocalXZ(lat, lon);
      const y = sampleOrthoGroundY(x, z, vExag);

      const idx = iy * vertsX + ix;
      positions[idx * 3] = x;
      positions[idx * 3 + 1] = y;
      positions[idx * 3 + 2] = z;
      uvs[idx * 2] = tx;
      uvs[idx * 2 + 1] = ty;
    }
  }

  for (let iy = 0; iy < segs; iy++) {
    for (let ix = 0; ix < segs; ix++) {
      const a = iy * vertsX + ix;
      const b = a + 1;
      const c = a + vertsX;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function updatePatchVerticalExaggeration(geo: THREE.BufferGeometry, vExag: number): void {
  const posAttr = geo.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    const z = posAttr.getZ(i);
    posAttr.setY(i, sampleOrthoGroundY(x, z, vExag));
  }
  posAttr.needsUpdate = true;
  geo.computeVertexNormals();
}

/** Compute the minimal set of Web Mercator tiles covering the 1.3km corridor + surrounding buffer */
function computeCorridorTiles(
  zoom: number,
  maxDistMeters = 340
): Array<{ z: number; x: number; y: number }> {
  let minLat = Infinity;
  let maxLat = -Infinity;
  let minLon = Infinity;
  let maxLon = -Infinity;

  for (const st of ROAD_STATIONS) {
    if (st.lat < minLat) minLat = st.lat;
    if (st.lat > maxLat) maxLat = st.lat;
    if (st.lon < minLon) minLon = st.lon;
    if (st.lon > maxLon) maxLon = st.lon;
  }

  const padLat = maxDistMeters / 111000;
  const padLon = maxDistMeters / 101000;

  const minX = Math.floor(lonToWorldX(minLon - padLon, zoom) / 256);
  const maxX = Math.floor(lonToWorldX(maxLon + padLon, zoom) / 256);
  const minY = Math.floor(latToWorldY(maxLat + padLat, zoom) / 256);
  const maxY = Math.floor(latToWorldY(minLat - padLat, zoom) / 256);

  const tiles: Array<{ z: number; x: number; y: number }> = [];
  for (let x = minX; x <= maxX; x++) {
    for (let y = minY; y <= maxY; y++) {
      const b = tileBoundsWgs84(zoom, x, y);
      const midLat = (b.north + b.south) * 0.5;
      const midLon = (b.west + b.east) * 0.5;
      const { x: lx, z: lz } = wgs84ToLocalXZ(midLat, midLon);

      let minDist = Infinity;
      for (let i = 0; i < ROAD_STATIONS.length; i += 4) {
        const d = Math.hypot(lx - ROAD_STATIONS[i].localX, lz - ROAD_STATIONS[i].localZ);
        if (d < minDist) minDist = d;
      }
      if (minDist <= maxDistMeters) {
        tiles.push({ z: zoom, x, y });
      }
    }
  }
  return tiles;
}

// In-memory session cache (never persisted to disk; avoids redundant API calls when toggling layers/vExag)
interface CachedPatch {
  bounds: { north: number; south: number; west: number; east: number };
  bitmap: ImageBitmap;
}

interface CachedOrthoBundle {
  source: 'map-tiles' | 'static-map' | 'nlsc' | 'esri';
  copyright: string;
  patches: CachedPatch[];
}

const sessionOrthoCache: Partial<Record<GoogleOrthoMode, CachedOrthoBundle>> = {};
let googleMapTilesForbidden = false;

async function fetchImageBitmapWithQuotaCheck(url: string): Promise<ImageBitmap> {
  const res = await fetch(url);
  if (res.status === 429) {
    window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
    throw new Error('QUOTA_EXCEEDED');
  }
  if (!res.ok) {
    throw new Error(`HTTP_${res.status}`);
  }
  const blob = await res.blob();
  return createImageBitmap(blob);
}

async function fetchTilesInBatches(
  tileList: Array<{ z: number; x: number; y: number }>,
  urlBuilder: (t: { z: number; x: number; y: number }) => string,
  batchSize: number
): Promise<CachedPatch[]> {
  const patches: CachedPatch[] = [];
  for (let i = 0; i < tileList.length; i += batchSize) {
    const batch = tileList.slice(i, i + batchSize);
    const settled = await Promise.allSettled(
      batch.map(async (t) => {
        const bitmap = await fetchImageBitmapWithQuotaCheck(urlBuilder(t));
        return { bounds: tileBoundsWgs84(t.z, t.x, t.y), bitmap };
      })
    );
    for (const item of settled) {
      if (item.status === 'fulfilled') {
        patches.push(item.value);
      } else if (item.reason instanceof Error && item.reason.message === 'QUOTA_EXCEEDED') {
        throw item.reason;
      }
    }
  }
  return patches;
}

/**
 * Fetches live georeferenced orthophotography around the 1.3 km corridor (in-memory only):
 * 1) Priority 1: Google Maps Platform Map Tiles API (Z17 high-DPI 512px) when enabled on API key
 * 2) Priority 2: Taiwan NLSC Official Aerial Orthophoto (Z18 PHOTO2 / PHOTO_MIX, ~0.54 m/px TWD97 aligned)
 * 3) Priority 3: Esri World Imagery (Z17 global satellite backup)
 */
async function loadGoogleOrthoBundle(mode: GoogleOrthoMode): Promise<CachedOrthoBundle> {
  const cached = sessionOrthoCache[mode];
  if (cached) return cached;

  let minLat = Infinity;
  let maxLat = -Infinity;
  let minLon = Infinity;
  let maxLon = -Infinity;
  for (const st of ROAD_STATIONS) {
    if (st.lat < minLat) minLat = st.lat;
    if (st.lat > maxLat) maxLat = st.lat;
    if (st.lon < minLon) minLon = st.lon;
    if (st.lon > maxLon) maxLon = st.lon;
  }

  // 1) Try Google Maps Platform Map Tiles API (2D Satellite / Hybrid) unless previously forbidden (403)
  if (!googleMapTilesForbidden) {
    try {
      const zoom = 17;
      const sessRes = await fetch('/api/maps/tile-session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode,
          zoom,
          north: maxLat + 0.002,
          south: minLat - 0.002,
          east: maxLon + 0.002,
          west: minLon - 0.002,
        }),
      });

      if (sessRes.status === 429) {
        window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        throw new Error('QUOTA_EXCEEDED');
      }

      if (sessRes.status === 403) {
        // AI Studio Demo Key only enables Maps JS API (Map Tiles API returns 403); remember for session
        googleMapTilesForbidden = true;
      } else if (sessRes.ok) {
        const sessJson = (await sessRes.json()) as {
          session: string;
          copyright?: string;
        };
        if (sessJson.session) {
          const tileList = computeCorridorTiles(zoom, 340);
          const patches = await fetchTilesInBatches(
            tileList,
            (t) =>
              `/api/maps/tile/${t.z}/${t.x}/${t.y}?session=${encodeURIComponent(sessJson.session)}`,
            4
          );
          if (patches.length > 0) {
            const bundle: CachedOrthoBundle = {
              source: 'map-tiles',
              copyright: sessJson.copyright || 'Map data © Google',
              patches,
            };
            sessionOrthoCache[mode] = bundle;
            return bundle;
          }
        }
      }
    } catch (err) {
      if (err instanceof Error && err.message === 'QUOTA_EXCEEDED') {
        throw err;
      }
    }
  }

  // 2) Taiwan NLSC Official High-Resolution Orthophoto (Z18 PHOTO2 pure ortho / PHOTO_MIX hybrid with Taiwan road labels)
  try {
    const nlscZoom = 18;
    const tileList = computeCorridorTiles(nlscZoom, 280);
    const patches = await fetchTilesInBatches(
      tileList,
      (t) => `/api/ortho/nlsc/${mode}/${t.z}/${t.x}/${t.y}`,
      10
    );
    if (patches.length >= Math.max(4, Math.floor(tileList.length * 0.5))) {
      const bundle: CachedOrthoBundle = {
        source: 'nlsc',
        copyright:
          mode === 'hybrid'
            ? '內政部國土測繪中心 正射影像混合 (PHOTO_MIX)'
            : '內政部國土測繪中心 正射影像 (PHOTO2)',
        patches,
      };
      sessionOrthoCache[mode] = bundle;
      return bundle;
    }
  } catch {
    // Fall through to Esri World Imagery
  }

  // 3) Esri World Imagery Global Satellite Backup (Z17)
  const esriZoom = 17;
  const esriTiles = computeCorridorTiles(esriZoom, 340);
  const esriPatches = await fetchTilesInBatches(
    esriTiles,
    (t) => `/api/ortho/esri/${t.z}/${t.x}/${t.y}`,
    8
  );
  if (esriPatches.length === 0) {
    throw new Error('正射影像圖磚暫時無法載入');
  }

  const bundle: CachedOrthoBundle = {
    source: 'esri',
    copyright: 'Imagery © Esri, Maxar, Earthstar Geographics',
    patches: esriPatches,
  };
  sessionOrthoCache[mode] = bundle;
  return bundle;
}

/**
 * Builds the 3D georeferenced Google Maps Orthophoto ground mesh group for RoadViewport.
 */
export async function buildGoogleOrthoTerrainScene(
  mode: GoogleOrthoMode,
  renderer: THREE.WebGLRenderer,
  vExag: number,
  opacity: number
): Promise<{ assets: GoogleOrthoAssets; status: GoogleOrthoStatus }> {
  const bundle = await loadGoogleOrthoBundle(mode);
  const root = new THREE.Group();
  root.name = `GoogleOrthoTerrain_${mode}`;

  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.MeshStandardMaterial[] = [];
  const texs: THREE.Texture[] = [];

  const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const patchSegs = bundle.source === 'static-map' ? 48 : 16;

  for (const patch of bundle.patches) {
    const geo = buildGeoreferencedPatchGeometry(patch.bounds, patchSegs, vExag);
    const tex = new THREE.Texture(patch.bitmap);
    tex.flipY = false; // Explicit for WebGL ImageBitmap orientation (matches v=ty: 0=North, 1=South)
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = maxAniso;
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.needsUpdate = true;

    const mat = new THREE.MeshStandardMaterial({
      map: tex,
      color: 0xd8dce2,
      roughness: 1.0,
      metalness: 0.0,
      envMapIntensity: 0.15,
      transparent: opacity < 0.99,
      opacity,
      polygonOffset: true,
      polygonOffsetFactor: 2,
      polygonOffsetUnits: 2,
    });

    const mesh = new THREE.Mesh(geo, mat);
    mesh.receiveShadow = true;
    mesh.renderOrder = -1;
    root.add(mesh);

    geos.push(geo);
    mats.push(mat);
    texs.push(tex);
  }

  const assets: GoogleOrthoAssets = {
    root,
    setOpacity(nextOpacity: number) {
      for (const m of mats) {
        m.opacity = nextOpacity;
        m.transparent = nextOpacity < 0.99;
        m.needsUpdate = true;
      }
    },
    updateVerticalExaggeration(nextVExag: number) {
      for (const g of geos) {
        updatePatchVerticalExaggeration(g, nextVExag);
      }
    },
    dispose() {
      geos.forEach((g) => g.dispose());
      mats.forEach((m) => m.dispose());
      texs.forEach((t) => t.dispose());
    },
  };

  return {
    assets,
    status: {
      state: 'ready',
      source: bundle.source,
      copyright: bundle.copyright,
      tileCount: bundle.patches.length,
    },
  };
}
