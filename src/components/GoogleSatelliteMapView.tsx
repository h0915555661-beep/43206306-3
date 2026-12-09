import { useEffect, useMemo, useRef, useState } from 'react';
import {
  APIProvider,
  AdvancedMarker,
  Map as GoogleMap,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import type { RoadStation } from '../data/roadProjectData';
import type { GoogleOrthoMode } from '../three/googleOrthoTerrainBuilder';

interface GoogleSatelliteMapViewProps {
  stations: RoadStation[];
  activeStationIndex: number;
  orthoMode: GoogleOrthoMode;
  onSelectStation: (idx: number, flyTo?: boolean) => void;
}

interface MapsClickEventLike {
  latLng?: { lat: () => number; lng: () => number } | null;
}

/** Imperative Polyline overlay for the 1.3 km roadway centerline + Bridge #3/#4 spans */
function CorridorPolylineLayer({
  stations,
  onClickLatLng,
}: {
  stations: RoadStation[];
  onClickLatLng: (lat: number, lng: number) => void;
}) {
  const map = useMap();
  const mapsLib = useMapsLibrary('maps');
  const lineRef = useRef<{ setMap: (m: null) => void } | null>(null);
  const onClickRef = useRef(onClickLatLng);
  onClickRef.current = onClickLatLng;

  const pathCoords = useMemo(
    () => stations.map((s) => ({ lat: s.lat, lng: s.lon })),
    [stations]
  );

  useEffect(() => {
    if (!map || !mapsLib) return;

    const line = new mapsLib.Polyline({
      path: pathCoords,
      geodesic: true,
      strokeColor: '#38bdf8',
      strokeOpacity: 0.92,
      strokeWeight: 4,
      clickable: true,
      map,
    });
    lineRef.current = line;

    const mapClickListener = map.addListener('click', (e: MapsClickEventLike) => {
      if (e.latLng) {
        onClickRef.current(e.latLng.lat(), e.latLng.lng());
      }
    });
    const lineClickListener = line.addListener('click', (e: MapsClickEventLike) => {
      if (e.latLng) {
        onClickRef.current(e.latLng.lat(), e.latLng.lng());
      }
    });

    return () => {
      mapClickListener.remove();
      lineClickListener.remove();
      line.setMap(null);
      lineRef.current = null;
    };
  }, [map, mapsLib, pathCoords]);

  return null;
}

/** Smoothly pans the interactive Google satellite map whenever the user scrubs stations */
function ActiveStationPanSync({ lat, lng }: { lat: number; lng: number }) {
  const map = useMap();
  const lastKeyRef = useRef<string>('');

  useEffect(() => {
    if (!map) return;
    const key = `${lat.toFixed(6)},${lng.toFixed(6)}`;
    if (lastKeyRef.current === key) return;
    lastKeyRef.current = key;
    map.panTo({ lat, lng });
  }, [map, lat, lng]);

  return null;
}

export function GoogleSatelliteMapView({
  stations,
  activeStationIndex,
  orthoMode,
  onSelectStation,
}: GoogleSatelliteMapViewProps) {
  const apiKey = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined)?.trim() || '';
  const activeStation = stations[activeStationIndex] ?? stations[0];
  const [mapType, setMapType] = useState<'satellite' | 'hybrid'>(orthoMode);

  useEffect(() => {
    setMapType(orthoMode);
  }, [orthoMode]);

  const bridge3Station = useMemo(() => stations.find((s) => s.isBridge3), [stations]);
  const bridge4Station = useMemo(() => stations.find((s) => s.isBridge4), [stations]);

  const handleSelectNearestByLatLng = (lat: number, lng: number) => {
    let bestIdx = 0;
    let bestD2 = Infinity;
    for (let i = 0; i < stations.length; i++) {
      const d2 = (stations[i].lat - lat) ** 2 + (stations[i].lon - lng) ** 2;
      if (d2 < bestD2) {
        bestD2 = d2;
        bestIdx = i;
      }
    }
    onSelectStation(bestIdx, true);
  };

  if (!apiKey) {
    return (
      <div className="flex h-[240px] w-full items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-xs text-slate-500">
        尚未設定 Google Maps API 金鑰，請先於 AI Studio 啟用 Google Maps Platform。
      </div>
    );
  }

  return (
    <div className="relative h-[240px] w-full overflow-hidden rounded-lg border border-slate-200 bg-slate-900">
      <APIProvider apiKey={apiKey} language="zh-TW" region="TW">
        <GoogleMap
          style={{ width: '100%', height: '100%' }}
          defaultCenter={{ lat: activeStation.lat, lng: activeStation.lon }}
          defaultZoom={17}
          mapId="DEMO_MAP_ID"
          mapTypeId={mapType}
          gestureHandling="greedy"
          streetViewControl={false}
          fullscreenControl={false}
          mapTypeControl={false}
          internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
        >
          <CorridorPolylineLayer
            stations={stations}
            onClickLatLng={handleSelectNearestByLatLng}
          />
          <ActiveStationPanSync lat={activeStation.lat} lng={activeStation.lon} />

          {/* Active Station Marker */}
          <AdvancedMarker position={{ lat: activeStation.lat, lng: activeStation.lon }}>
            <div className="rounded bg-blue-700 px-1.5 py-0.5 text-[10px] font-mono-tabular font-semibold text-white shadow ring-2 ring-white">
              {activeStation.label}
            </div>
          </AdvancedMarker>

          {bridge3Station && (
            <AdvancedMarker position={{ lat: bridge3Station.lat, lng: bridge3Station.lon }}>
              <div className="rounded bg-slate-900/90 px-1.5 py-0.5 text-[10px] font-medium text-sky-300 shadow border border-sky-400/60">
                三號橋
              </div>
            </AdvancedMarker>
          )}

          {bridge4Station && (
            <AdvancedMarker position={{ lat: bridge4Station.lat, lng: bridge4Station.lon }}>
              <div className="rounded bg-slate-900/90 px-1.5 py-0.5 text-[10px] font-medium text-sky-300 shadow border border-sky-400/60">
                四號橋
              </div>
            </AdvancedMarker>
          )}
        </GoogleMap>
      </APIProvider>

      {/* Compact Satellite / Hybrid Toggle Overlay */}
      <div className="absolute right-2.5 top-2.5 z-10 flex items-center gap-1 rounded-md border border-slate-700/80 bg-slate-900/90 p-0.5 text-[11px]">
        <button
          type="button"
          onClick={() => setMapType('satellite')}
          className={`rounded px-2 py-0.5 font-medium transition-colors ${
            mapType === 'satellite' ? 'bg-blue-600 text-white' : 'text-slate-300 hover:text-white'
          }`}
        >
          純衛星
        </button>
        <button
          type="button"
          onClick={() => setMapType('hybrid')}
          className={`rounded px-2 py-0.5 font-medium transition-colors ${
            mapType === 'hybrid' ? 'bg-blue-600 text-white' : 'text-slate-300 hover:text-white'
          }`}
        >
          混合含路名
        </button>
      </div>
    </div>
  );
}
