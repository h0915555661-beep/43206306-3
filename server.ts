import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ATTRIBUTION_ID = 'gmp_mcp_codeassist_v1_aistudio';
const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

function getMapsApiKey(): string {
  return (process.env.VITE_GOOGLE_MAPS_API_KEY || process.env.GOOGLE_MAPS_API_KEY || '').trim();
}

// Generous ~10 km bounding box around 桃園市新屋區中華南路二段～楊新路四段 (24.946~24.962, 121.112~121.124)
const CORRIDOR_LAT_MIN = 24.85;
const CORRIDOR_LAT_MAX = 25.06;
const CORRIDOR_LNG_MIN = 121.0;
const CORRIDOR_LNG_MAX = 121.25;

function isWithinCorridorLatLng(lat: number, lng: number): boolean {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= CORRIDOR_LAT_MIN &&
    lat <= CORRIDOR_LAT_MAX &&
    lng >= CORRIDOR_LNG_MIN &&
    lng <= CORRIDOR_LNG_MAX
  );
}

function isTileWithinCorridor(z: number, x: number, y: number): boolean {
  const n = Math.pow(2, z);
  const lng = ((x + 0.5) / n) * 360 - 180;
  const latRad = Math.atan(Math.sinh(Math.PI * (1 - (2 * (y + 0.5)) / n)));
  const lat = (latRad * 180) / Math.PI;
  return isWithinCorridorLatLng(lat, lng);
}

function isAllowedSameOrigin(req: express.Request): boolean {
  const host = (req.headers['x-forwarded-host'] || req.headers.host || '').toString().split(',')[0].trim();
  const origin = req.headers.origin;
  const referer = req.headers.referer;
  if (!host) return true;
  if (origin) {
    try {
      return new URL(origin).host === host;
    } catch {
      return false;
    }
  }
  if (referer) {
    try {
      return new URL(referer).host === host;
    } catch {
      return false;
    }
  }
  return true;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '64kb' }));

  // Lightweight status check (never leaks key)
  app.get('/api/maps/ortho-config', (_req, res) => {
    res.json({ configured: getMapsApiKey().length > 0 });
  });

  // 1. Google Maps Platform Map Tiles API: Create 2D Satellite / Hybrid Session + Fetch Dynamic Viewport Copyright
  app.post('/api/maps/tile-session', async (req, res) => {
    if (!isAllowedSameOrigin(req)) {
      res.status(403).json({ error: 'FORBIDDEN_ORIGIN' });
      return;
    }
    const apiKey = getMapsApiKey();
    if (!apiKey) {
      res.status(503).json({ error: 'GOOGLE_MAPS_KEY_MISSING' });
      return;
    }

    const mode = req.body?.mode === 'hybrid' ? 'hybrid' : 'satellite';
    const zoom = Math.max(14, Math.min(19, Number(req.body?.zoom) || 17));
    const north = Math.min(CORRIDOR_LAT_MAX, Math.max(CORRIDOR_LAT_MIN, Number(req.body?.north) || 24.962));
    const south = Math.min(CORRIDOR_LAT_MAX, Math.max(CORRIDOR_LAT_MIN, Number(req.body?.south) || 24.946));
    const east = Math.min(CORRIDOR_LNG_MAX, Math.max(CORRIDOR_LNG_MIN, Number(req.body?.east) || 121.124));
    const west = Math.min(CORRIDOR_LNG_MAX, Math.max(CORRIDOR_LNG_MIN, Number(req.body?.west) || 121.112));

    const payload: Record<string, unknown> = {
      mapType: 'satellite',
      language: 'zh-TW',
      region: 'TW',
      scale: 'scaleFactor2x',
      highDpi: true,
    };
    if (mode === 'hybrid') {
      payload.layerTypes = ['layerRoadmap'];
    }

    try {
      const sessRes = await fetch(
        `https://tile.googleapis.com/v1/createSession?key=${encodeURIComponent(apiKey)}`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Goog-Maps-Solution-ID': ATTRIBUTION_ID,
          },
          body: JSON.stringify(payload),
        }
      );

      if (!sessRes.ok) {
        res.status(sessRes.status).json({
          error: 'MAP_TILES_SESSION_FAILED',
          status: sessRes.status,
        });
        return;
      }

      const sessData = (await sessRes.json()) as {
        session: string;
        expiry?: string;
        tileWidth?: number;
        tileHeight?: number;
      };

      // Fetch official dynamic copyright attribution via Map Tiles Viewport endpoint
      let copyright = 'Map data © Google';
      try {
        const vpParams = new URLSearchParams({
          session: sessData.session,
          key: apiKey,
          zoom: String(zoom),
          north: north.toFixed(6),
          south: south.toFixed(6),
          east: east.toFixed(6),
          west: west.toFixed(6),
        });
        const vpRes = await fetch(`https://tile.googleapis.com/tile/v1/viewport?${vpParams.toString()}`, {
          headers: { 'X-Goog-Maps-Solution-ID': ATTRIBUTION_ID },
        });
        if (vpRes.ok) {
          const vpJson = (await vpRes.json()) as { copyright?: string };
          if (vpJson.copyright) {
            copyright = vpJson.copyright;
          }
        }
      } catch {
        // Keep default attribution if viewport info request fails transiently
      }

      res.json({
        session: sessData.session,
        expiry: sessData.expiry,
        tileWidth: sessData.tileWidth ?? 512,
        tileHeight: sessData.tileHeight ?? 512,
        copyright,
      });
    } catch (err) {
      res.status(502).json({
        error: 'MAP_TILES_NETWORK_ERROR',
        detail: err instanceof Error ? err.message : 'Unknown error',
      });
    }
  });

  // 2. Google Maps Platform Map Tiles API: Stream individual 2D Satellite / Hybrid Tile (same-origin + corridor-scoped)
  app.get('/api/maps/tile/:z/:x/:y', async (req, res) => {
    if (!isAllowedSameOrigin(req)) {
      res.status(403).end();
      return;
    }
    const apiKey = getMapsApiKey();
    if (!apiKey) {
      res.status(503).end();
      return;
    }

    const z = Number.parseInt(req.params.z, 10);
    const x = Number.parseInt(req.params.x, 10);
    const y = Number.parseInt(req.params.y, 10);
    const session = typeof req.query.session === 'string' ? req.query.session.trim() : '';

    if (
      !session ||
      !Number.isInteger(z) ||
      !Number.isInteger(x) ||
      !Number.isInteger(y) ||
      z < 12 ||
      z > 20 ||
      x < 0 ||
      y < 0 ||
      !isTileWithinCorridor(z, x, y)
    ) {
      res.status(400).json({ error: 'INVALID_TILE_PARAMS' });
      return;
    }

    try {
      const tileUrl = `https://tile.googleapis.com/v1/2dtiles/${z}/${x}/${y}?session=${encodeURIComponent(
        session
      )}&key=${encodeURIComponent(apiKey)}`;
      const upstream = await fetch(tileUrl, {
        headers: { 'X-Goog-Maps-Solution-ID': ATTRIBUTION_ID },
      });

      if (!upstream.ok) {
        res.status(upstream.status).end();
        return;
      }

      const contentType = upstream.headers.get('content-type') || 'image/jpeg';
      const cacheControl = upstream.headers.get('cache-control');
      const buf = Buffer.from(await upstream.arrayBuffer());
      res.setHeader('Content-Type', contentType);
      if (cacheControl) {
        res.setHeader('Cache-Control', cacheControl);
      }
      res.send(buf);
    } catch {
      res.status(502).end();
    }
  });

  // 3. Google Maps Static API Fallback (same-origin + corridor-scoped)
  app.get('/api/maps/static-ortho', async (req, res) => {
    if (!isAllowedSameOrigin(req)) {
      res.status(403).json({ error: 'FORBIDDEN_ORIGIN' });
      return;
    }
    const apiKey = getMapsApiKey();
    if (!apiKey) {
      res.status(503).json({ error: 'GOOGLE_MAPS_KEY_MISSING' });
      return;
    }

    const lat = Number(req.query.lat);
    const lng = Number(req.query.lng);
    const zoom = Math.max(14, Math.min(18, Number.parseInt(String(req.query.zoom ?? '16'), 10)));
    const maptype = req.query.maptype === 'hybrid' ? 'hybrid' : 'satellite';

    if (!isWithinCorridorLatLng(lat, lng)) {
      res.status(400).json({ error: 'INVALID_COORDS' });
      return;
    }

    try {
      const params = new URLSearchParams({
        center: `${lat.toFixed(6)},${lng.toFixed(6)}`,
        zoom: String(zoom),
        size: '640x640',
        scale: '2',
        maptype,
        format: 'jpg',
        language: 'zh-TW',
        region: 'TW',
        solution_id: ATTRIBUTION_ID,
        key: apiKey,
      });

      const upstream = await fetch(
        `https://maps.googleapis.com/maps/api/staticmap?${params.toString()}`
      );

      if (!upstream.ok) {
        res.status(upstream.status).json({
          error: 'STATIC_MAP_FAILED',
          status: upstream.status,
        });
        return;
      }

      const contentType = upstream.headers.get('content-type') || 'image/jpeg';
      const buf = Buffer.from(await upstream.arrayBuffer());
      res.setHeader('Content-Type', contentType);
      res.send(buf);
    } catch {
      res.status(502).end();
    }
  });

  // 4. Taiwan NLSC WMTS High-Resolution Orthophoto Proxy (Official TWD97 PHOTO2 / PHOTO_MIX, CORS-safe for WebGL)
  app.get('/api/ortho/nlsc/:mode/:z/:x/:y', async (req, res) => {
    const mode = req.params.mode === 'hybrid' ? 'PHOTO_MIX' : 'PHOTO2';
    const z = Number.parseInt(req.params.z, 10);
    const x = Number.parseInt(req.params.x, 10);
    const y = Number.parseInt(req.params.y, 10);

    if (
      !Number.isInteger(z) ||
      !Number.isInteger(x) ||
      !Number.isInteger(y) ||
      z < 12 ||
      z > 19 ||
      x < 0 ||
      y < 0 ||
      !isTileWithinCorridor(z, x, y)
    ) {
      res.status(400).json({ error: 'INVALID_TILE_PARAMS' });
      return;
    }

    try {
      // NLSC WMTS GoogleMapsCompatible uses {TileMatrix}/{TileRow=y}/{TileCol=x}
      const tileUrl = `https://wmts.nlsc.gov.tw/wmts/${mode}/default/GoogleMapsCompatible/${z}/${y}/${x}`;
      const upstream = await fetch(tileUrl, {
        headers: { 'User-Agent': 'GeoBIM-Studio/1.0' },
      });
      if (!upstream.ok) {
        res.status(upstream.status).end();
        return;
      }
      const contentType = upstream.headers.get('content-type') || 'image/jpeg';
      const buf = Buffer.from(await upstream.arrayBuffer());
      res.setHeader('Content-Type', contentType);
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.send(buf);
    } catch {
      res.status(502).end();
    }
  });

  // 5. Esri World Imagery Backup Proxy (corridor-scoped)
  app.get('/api/ortho/esri/:z/:x/:y', async (req, res) => {
    const z = Number.parseInt(req.params.z, 10);
    const x = Number.parseInt(req.params.x, 10);
    const y = Number.parseInt(req.params.y, 10);

    if (
      !Number.isInteger(z) ||
      !Number.isInteger(x) ||
      !Number.isInteger(y) ||
      z < 12 ||
      z > 19 ||
      x < 0 ||
      y < 0 ||
      !isTileWithinCorridor(z, x, y)
    ) {
      res.status(400).json({ error: 'INVALID_TILE_PARAMS' });
      return;
    }

    try {
      const tileUrl = `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${y}/${x}`;
      const upstream = await fetch(tileUrl, {
        headers: { 'User-Agent': 'GeoBIM-Studio/1.0' },
      });
      if (!upstream.ok) {
        res.status(upstream.status).end();
        return;
      }
      const contentType = upstream.headers.get('content-type') || 'image/jpeg';
      const buf = Buffer.from(await upstream.arrayBuffer());
      res.setHeader('Content-Type', contentType);
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.send(buf);
    } catch {
      res.status(502).end();
    }
  });

  // 6. OpenStreetMap Overpass Building Footprints Proxy (Multi-mirror fallback, corridor-scoped)
  app.get('/api/osm/buildings', async (req, res) => {
    const south = Number(req.query.south);
    const west = Number(req.query.west);
    const north = Number(req.query.north);
    const east = Number(req.query.east);

    if (
      !isWithinCorridorLatLng(south, west) ||
      !isWithinCorridorLatLng(north, east) ||
      north <= south ||
      east <= west ||
      north - south > 0.08 ||
      east - west > 0.08
    ) {
      res.status(400).json({ error: 'INVALID_BBOX' });
      return;
    }

    const bbox = `${south.toFixed(6)},${west.toFixed(6)},${north.toFixed(6)},${east.toFixed(6)}`;
    const query = `[out:json][timeout:15];(way["building"](${bbox}););out body;>;out skel qt;`;
    const mirrors = [
      'https://overpass.openstreetmap.fr/api/interpreter',
      'https://overpass-api.de/api/interpreter',
      'https://overpass.kumi.systems/api/interpreter',
    ];

    for (const mirrorUrl of mirrors) {
      try {
        const upstream = await fetch(mirrorUrl, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8',
            'User-Agent': 'GeoBIM-Studio/1.0',
          },
          body: `data=${encodeURIComponent(query)}`,
          signal: AbortSignal.timeout(9000),
        });
        if (!upstream.ok) continue;
        const text = await upstream.text();
        if (!text.trim().startsWith('{')) continue;
        const json = JSON.parse(text) as { elements?: unknown[] };
        if (Array.isArray(json.elements)) {
          res.json({
            mirror: new URL(mirrorUrl).hostname,
            elements: json.elements,
          });
          return;
        }
      } catch {
        // Try next mirror
      }
    }

    res.status(502).json({ error: 'OSM_OVERPASS_UNAVAILABLE' });
  });

  // Mount Vite middleware in dev, or serve prebuilt dist/ in production
  const distDir = path.resolve(__dirname, 'dist');
  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else if (fs.existsSync(distDir)) {
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`GeoBIM Studio server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
