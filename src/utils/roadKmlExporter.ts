import type { RoadStation } from '../data/roadProjectData';
import { getSurfaceElevationAtOffset } from '../data/roadProjectData';
import type { ExistingBuilding } from '../data/existingBuildingsData';
import { BUILDING_KIND_LABELS } from '../data/existingBuildingsData';
import type { LightingCabinetItem, StreetLightItem } from '../data/streetLightsData';
import {
  CENTER_CHANNELIZATION_SPANS,
  GREEN_WALKWAY_SPANS,
  RED_CURB_SPANS,
  TRAFFIC_SIGN_KIND_LABELS,
  sampleRoadGeometry,
  type TrafficSignItem,
} from '../data/roadMarkingsData';
import { ROAD_ORIGIN_TWD97 } from '../data/roadProjectData';
import { CROSS_ROAD_BRANCHES } from '../data/crossRoadsData';
import { twd97ToWgs84 } from './twd97';

export interface RoadCameraLookAt {
  latitude: number;
  longitude: number;
  altitude: number;
  heading: number;
  tilt: number;
  range: number;
}

export interface RoadKmlOptions {
  documentName: string;
  altitudeMode: 'relativeToGround' | 'absolute';
  includeLookAt: boolean;
  includeCenterlineAndStations: boolean;
  includePavement3D: boolean;
  includeDitchesAndDuct: boolean;
  includeBridges: boolean;
  includeExistingBuildings: boolean;
  includeStreetLights: boolean;
  includeMarkings: boolean;
  stationPinStep: number; // e.g., 2 = every 2nd station, 1 = all stations
}

interface Pt3 {
  lon: number;
  lat: number;
  alt: number;
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function fmt(p: Pt3): string {
  return `${p.lon.toFixed(7)},${p.lat.toFixed(7)},${p.alt.toFixed(2)}`;
}

/**
 * Projects a signed lateral offset (m, +Right, -Left) and vertical delta (m relative to design surface)
 * at a given RoadStation into exact WGS84 (lon, lat, alt) coordinates.
 */
function stationPointToWgs84(
  s: RoadStation,
  offsetRight: number,
  verticalOffsetFromDesign: number,
  altitudeMode: 'relativeToGround' | 'absolute'
): Pt3 {
  // Vector from Center to Right ROW in TWD97 (E, N)
  const dirE = (s.rightE - s.centerE) / s.halfWidth;
  const dirN = (s.rightN - s.centerN) / s.halfWidth;
  const e = s.centerE + dirE * offsetRight;
  const n = s.centerN + dirN * offsetRight;
  const wgs = twd97ToWgs84(e, n);

  const absElev = getSurfaceElevationAtOffset(s, offsetRight) + verticalOffsetFromDesign;
  const relElev = Math.max(
    0.05,
    s.designElev - s.groundElev + 0.2 + verticalOffsetFromDesign + (offsetRight < -5.8 ? 0.15 : 0)
  );

  return {
    lon: wgs.lon,
    lat: wgs.lat,
    alt: altitudeMode === 'absolute' ? absElev : relElev,
  };
}

function buildQuadRibbonPolygons(
  stations: RoadStation[],
  leftOffset: number,
  rightOffset: number,
  verticalOffset: number,
  altitudeMode: 'relativeToGround' | 'absolute',
  extrude = false
): string {
  const polys: string[] = [];
  for (let i = 0; i < stations.length - 1; i++) {
    const a = stations[i];
    const b = stations[i + 1];
    const p0 = stationPointToWgs84(a, leftOffset, verticalOffset, altitudeMode);
    const p1 = stationPointToWgs84(a, rightOffset, verticalOffset, altitudeMode);
    const p2 = stationPointToWgs84(b, rightOffset, verticalOffset, altitudeMode);
    const p3 = stationPointToWgs84(b, leftOffset, verticalOffset, altitudeMode);

    polys.push(`          <Polygon>
            ${extrude ? '<extrude>1</extrude>' : ''}
            <altitudeMode>${altitudeMode}</altitudeMode>
            <outerBoundaryIs>
              <LinearRing>
                <coordinates>${[p0, p1, p2, p3, p0].map(fmt).join(' ')}</coordinates>
              </LinearRing>
            </outerBoundaryIs>
          </Polygon>`);
  }
  return polys.join('\n');
}

function buildCrossRoadKmlPolygons(
  altitudeMode: 'relativeToGround' | 'absolute'
): string {
  const polys: string[] = [];

  for (const br of CROSS_ROAD_BRANCHES) {
    const pts = br.points;
    if (pts.length < 2) continue;

    let accum = 0;
    const leftEdge: Pt3[] = [];
    const rightEdge: Pt3[] = [];

    for (let i = 0; i < pts.length; i++) {
      if (i > 0) {
        accum += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z);
      }
      const prev = pts[Math.max(0, i - 1)];
      const next = pts[Math.min(pts.length - 1, i + 1)];
      const dx = next.x - prev.x;
      const dz = next.z - prev.z;
      const len = Math.hypot(dx, dz) || 1;
      const rx = -dz / len;
      const rz = dx / len;

      let flare = 0;
      if (br.flareExtra > 0 && br.flareLength > 0) {
        const flareStart = br.side === 'terminal' ? 4.0 : 5.2;
        if (accum <= flareStart) flare = br.flareExtra;
        else if (accum < flareStart + br.flareLength) {
          const t = (accum - flareStart) / br.flareLength;
          flare = br.flareExtra * (1 - t) * (1 - t);
        }
      }
      const halfW = br.width / 2 + flare;
      const alt = altitudeMode === 'absolute' ? pts[i].elev : 0.16;

      const lw = twd97ToWgs84(
        ROAD_ORIGIN_TWD97.e + (pts[i].x - rx * halfW),
        ROAD_ORIGIN_TWD97.n - (pts[i].z - rz * halfW)
      );
      const rw = twd97ToWgs84(
        ROAD_ORIGIN_TWD97.e + (pts[i].x + rx * halfW),
        ROAD_ORIGIN_TWD97.n - (pts[i].z + rz * halfW)
      );
      leftEdge.push({ lon: lw.lon, lat: lw.lat, alt });
      rightEdge.push({ lon: rw.lon, lat: rw.lat, alt });
    }

    const ring = [...leftEdge, ...rightEdge.reverse(), leftEdge[0]];
    polys.push(`          <Polygon>
            <altitudeMode>${altitudeMode}</altitudeMode>
            <outerBoundaryIs>
              <LinearRing>
                <coordinates>${ring.map(fmt).join(' ')}</coordinates>
              </LinearRing>
            </outerBoundaryIs>
          </Polygon>`);
  }

  return polys.join('\n');
}

export function generateRoadKml(
  stations: RoadStation[],
  lookAt: RoadCameraLookAt,
  options: RoadKmlOptions,
  buildings: ExistingBuilding[] = [],
  streetLights: StreetLightItem[] = [],
  lightingCabinets: LightingCabinetItem[] = [],
  trafficSigns: TrafficSignItem[] = []
): { xml: string; placemarkCount: number; byteSize: number } {
  const {
    documentName,
    altitudeMode,
    includeLookAt,
    includeCenterlineAndStations,
    includePavement3D,
    includeDitchesAndDuct,
    includeBridges,
    includeExistingBuildings,
    includeStreetLights,
    includeMarkings,
    stationPinStep,
  } = options;

  let placemarkCount = 0;

  const stylesXml = `    <Style id="road_centerline">
      <LineStyle><color>ff00d4ff</color><width>3</width></LineStyle>
    </Style>
    <Style id="row_boundary">
      <LineStyle><color>ff3b82f6</color><width>2</width></LineStyle>
    </Style>
    <Style id="ac_pavement">
      <LineStyle><color>ff475569</color><width>1</width></LineStyle>
      <PolyStyle><color>e0383f47</color><fill>1</fill><outline>1</outline></PolyStyle>
    </Style>
    <Style id="sidewalk_curb">
      <LineStyle><color>ff94a3b8</color><width>1</width></LineStyle>
      <PolyStyle><color>e6cbd5e1</color><fill>1</fill><outline>1</outline></PolyStyle>
    </Style>
    <Style id="drainage_ditch">
      <LineStyle><color>ffeb6325</color><width>1.2</width></LineStyle>
      <PolyStyle><color>cccca37a</color><fill>1</fill><outline>1</outline></PolyStyle>
    </Style>
    <Style id="utility_duct">
      <LineStyle><color>ff0b9ef5</color><width>2.5</width></LineStyle>
      <PolyStyle><color>b31673f9</color><fill>1</fill><outline>1</outline></PolyStyle>
    </Style>
    <Style id="bridge_struct">
      <LineStyle><color>ff1e293b</color><width>1.5</width></LineStyle>
      <PolyStyle><color>f2e2e8f0</color><fill>1</fill><outline>1</outline></PolyStyle>
    </Style>
    <Style id="station_pin">
      <IconStyle>
        <scale>0.75</scale>
        <color>ffeb6325</color>
      </IconStyle>
      <LabelStyle><scale>0.7</scale></LabelStyle>
    </Style>
    <Style id="existing_building">
      <LineStyle><color>ff475569</color><width>1</width></LineStyle>
      <PolyStyle><color>d9ccd8e3</color><fill>1</fill><outline>1</outline></PolyStyle>
    </Style>
    <Style id="existing_factory">
      <LineStyle><color>ff334155</color><width>1.2</width></LineStyle>
      <PolyStyle><color>d9d8c7b6</color><fill>1</fill><outline>1</outline></PolyStyle>
    </Style>
    <Style id="existing_temple">
      <LineStyle><color>ff0c41c2</color><width>1.2</width></LineStyle>
      <PolyStyle><color>e01e69d2</color><fill>1</fill><outline>1</outline></PolyStyle>
    </Style>
    <Style id="existing_pond">
      <LineStyle><color>ffa16903</color><width>1.2</width></LineStyle>
      <PolyStyle><color>ccf2bd38</color><fill>1</fill><outline>1</outline></PolyStyle>
    </Style>
    <Style id="streetlight_pole">
      <IconStyle>
        <scale>0.65</scale>
        <color>ff24bffb</color>
      </IconStyle>
      <LabelStyle><scale>0.65</scale></LabelStyle>
      <LineStyle><color>ff24bffb</color><width>3</width></LineStyle>
    </Style>
    <Style id="lighting_cabinet">
      <IconStyle>
        <scale>0.85</scale>
        <color>ff2563eb</color>
      </IconStyle>
      <LabelStyle><scale>0.75</scale></LabelStyle>
    </Style>
    <Style id="marking_channelization">
      <LineStyle><color>ff15ccfa</color><width>4</width></LineStyle>
      <PolyStyle><color>bf15ccfa</color><fill>1</fill><outline>1</outline></PolyStyle>
    </Style>
    <Style id="marking_green_walkway">
      <LineStyle><color>fff8fafc</color><width>1.2</width></LineStyle>
      <PolyStyle><color>e04b8a1b</color><fill>1</fill><outline>1</outline></PolyStyle>
    </Style>
    <Style id="marking_red_curb">
      <LineStyle><color>ff2626dc</color><width>3</width></LineStyle>
    </Style>
    <Style id="traffic_sign_pin">
      <IconStyle>
        <scale>0.7</scale>
        <color>ff16a34a</color>
      </IconStyle>
      <LabelStyle><scale>0.65</scale></LabelStyle>
    </Style>`;

  const lookAtXml = includeLookAt
    ? `    <LookAt>
      <longitude>${lookAt.longitude.toFixed(7)}</longitude>
      <latitude>${lookAt.latitude.toFixed(7)}</latitude>
      <altitude>${lookAt.altitude.toFixed(2)}</altitude>
      <heading>${(((lookAt.heading % 360) + 360) % 360).toFixed(2)}</heading>
      <tilt>${Math.max(0, Math.min(88, lookAt.tilt)).toFixed(2)}</tilt>
      <range>${Math.max(15, lookAt.range).toFixed(2)}</range>
      <altitudeMode>${altitudeMode}</altitudeMode>
    </LookAt>`
    : '';

  const folders: string[] = [];

  // Folder 1: Centerline, Right-of-Way Boundaries & Station Milestones
  if (includeCenterlineAndStations) {
    const centerCoords = stations
      .map((s) => fmt(stationPointToWgs84(s, 0, 0.25, altitudeMode)))
      .join(' ');
    const leftRowCoords = stations
      .map((s) => fmt(stationPointToWgs84(s, -7.5, 0.2, altitudeMode)))
      .join(' ');
    const rightRowCoords = stations
      .map((s) => fmt(stationPointToWgs84(s, 7.5, 0.2, altitudeMode)))
      .join(' ');
    placemarkCount += 3;

    const pinBlocks: string[] = [];
    for (let i = 0; i < stations.length; i++) {
      const s = stations[i];
      const isKey = s.tag !== '' || i === 0 || i === stations.length - 1;
      if (!isKey && i % Math.max(1, stationPinStep) !== 0) continue;
      placemarkCount++;
      const pt = stationPointToWgs84(s, 0, 0.3, altitudeMode);
      pinBlocks.push(`      <Placemark>
        <name>${escapeXml(s.label)}${s.tag ? ` (${s.tag})` : ''}</name>
        <styleUrl>#station_pin</styleUrl>
        <ExtendedData>
          <Data name="RoadSegment"><value>${escapeXml(s.roadSegment)}</value></Data>
          <Data name="TWD97_Center_E"><value>${s.centerE.toFixed(3)}</value></Data>
          <Data name="TWD97_Center_N"><value>${s.centerN.toFixed(3)}</value></Data>
          <Data name="DesignElevation_m"><value>${s.designElev.toFixed(2)}</value></Data>
          <Data name="GroundElevation_m"><value>${s.groundElev.toFixed(2)}</value></Data>
          <Data name="CutFill_m"><value>${s.cutFill >= 0 ? '+' : ''}${s.cutFill.toFixed(2)}</value></Data>
          <Data name="CrossSlope_L_R"><value>${s.leftSlopePct.toFixed(2)}% / ${s.rightSlopePct.toFixed(2)}%</value></Data>
          <Data name="CutArea_m2"><value>${s.cutArea.toFixed(2)}</value></Data>
          <Data name="FillArea_m2"><value>${s.fillArea.toFixed(2)}</value></Data>
          <Data name="CLSM_Area_m2"><value>${s.clsmArea.toFixed(2)}</value></Data>
        </ExtendedData>
        <Point>
          <altitudeMode>${altitudeMode}</altitudeMode>
          <coordinates>${fmt(pt)}</coordinates>
        </Point>
      </Placemark>`);
    }

    folders.push(`    <Folder>
      <name>01 · 道路中心線與路權樁位 (IfcAlignment)</name>
      <Placemark>
        <name>計畫道路中心線 (1k+625 ~ 2k+925.50)</name>
        <styleUrl>#road_centerline</styleUrl>
        <LineString>
          <tessellate>1</tessellate>
          <altitudeMode>${altitudeMode}</altitudeMode>
          <coordinates>${centerCoords}</coordinates>
        </LineString>
      </Placemark>
      <Placemark>
        <name>左側路權線 (-7.5m)</name>
        <styleUrl>#row_boundary</styleUrl>
        <LineString>
          <tessellate>1</tessellate>
          <altitudeMode>${altitudeMode}</altitudeMode>
          <coordinates>${leftRowCoords}</coordinates>
        </LineString>
      </Placemark>
      <Placemark>
        <name>右側路權線 (+7.5m)</name>
        <styleUrl>#row_boundary</styleUrl>
        <LineString>
          <tessellate>1</tessellate>
          <altitudeMode>${altitudeMode}</altitudeMode>
          <coordinates>${rightRowCoords}</coordinates>
        </LineString>
      </Placemark>
${pinBlocks.join('\n')}
    </Folder>`);
  }

  // Folder 2: 3D AC Carriageway Pavement, Extended Cross-Roads & Sidewalk Ribbons
  if (includePavement3D) {
    placemarkCount += 4;
    const acPolys = buildQuadRibbonPolygons(stations, -5.8, 6.4, 0, altitudeMode, false);
    const crossRoadPolys = buildCrossRoadKmlPolygons(altitudeMode);
    const leftWalkPolys = buildQuadRibbonPolygons(stations, -7.5, -5.8, 0.15, altitudeMode, true);
    const rightWalkPolys = buildQuadRibbonPolygons(stations, 6.4, 7.5, 0.12, altitudeMode, true);

    folders.push(`    <Folder>
      <name>02 · 3D 瀝青鋪面、延伸路口與人行道 (IfcPavement)</name>
      <Placemark>
        <name>AC 瀝青混凝土車道鋪面 (W=12.2m, 含超高坡度)</name>
        <styleUrl>#ac_pavement</styleUrl>
        <ExtendedData>
          <Data name="IfcClass"><value>IfcPavement</value></Data>
          <Data name="SurfaceMaterial"><value>AC 密級配瀝青 (10~15cm) + 冷拌再生基底</value></Data>
          <Data name="TotalLength_m"><value>1300.50</value></Data>
        </ExtendedData>
        <MultiGeometry>
${acPolys}
        </MultiGeometry>
      </Placemark>
      <Placemark>
        <name>延伸交叉路口與銜接幹道 AC 鋪面 (${CROSS_ROAD_BRANCHES.length} 條 · 依 Google Maps / OSM 實景延伸)</name>
        <styleUrl>#ac_pavement</styleUrl>
        <ExtendedData>
          <Data name="IfcClass"><value>IfcPavement</value></Data>
          <Data name="CrossRoadCount"><value>${CROSS_ROAD_BRANCHES.length}</value></Data>
          <Data name="Includes"><value>台31線高鐵南路七段雙向幹道、圳禾路、各巷道延伸段與起終點銜接段</value></Data>
        </ExtendedData>
        <MultiGeometry>
${crossRoadPolys}
        </MultiGeometry>
      </Placemark>
      <Placemark>
        <name>左側人行道與緣石 (噴花地坪 W=1.7m)</name>
        <styleUrl>#sidewalk_curb</styleUrl>
        <MultiGeometry>
${leftWalkPolys}
        </MultiGeometry>
      </Placemark>
      <Placemark>
        <name>右側路肩緣石與側溝蓋板 (W=1.1m)</name>
        <styleUrl>#sidewalk_curb</styleUrl>
        <MultiGeometry>
${rightWalkPolys}
        </MultiGeometry>
      </Placemark>
    </Folder>`);
  }

  // Folder 3: Side Drainage Ditches & Underground Common Utility Duct (共同管溝)
  if (includeDitchesAndDuct) {
    placemarkCount += 3;
    const leftDitchCoords = stations
      .map((s) => fmt(stationPointToWgs84(s, -6.2, -0.4, altitudeMode)))
      .join(' ');
    const rightDitchCoords = stations
      .map((s) => fmt(stationPointToWgs84(s, 6.8, -0.4, altitudeMode)))
      .join(' ');
    const ductPolys = buildQuadRibbonPolygons(stations, -2.8, 1.2, -0.65, altitudeMode, false);

    folders.push(`    <Folder>
      <name>03 · 側溝排水與共同管溝 (IfcDistributionSystem)</name>
      <Placemark>
        <name>地下共同管溝與 CLSM 回填帶 (電力/電信/自來水)</name>
        <styleUrl>#utility_duct</styleUrl>
        <ExtendedData>
          <Data name="IfcClass"><value>IfcCableCarrierSegment</value></Data>
          <Data name="Backfill"><value>CLSM 控制性低強度回填材料</value></Data>
          <Data name="Utilities"><value>電力管排 + 中華電信 D100x4 + 自來水 D500/D250</value></Data>
        </ExtendedData>
        <MultiGeometry>
${ductPolys}
        </MultiGeometry>
      </Placemark>
      <Placemark>
        <name>左側排水側溝中心線 (W70/W60 TYPE.2/3)</name>
        <styleUrl>#drainage_ditch</styleUrl>
        <LineString>
          <tessellate>1</tessellate>
          <altitudeMode>${altitudeMode}</altitudeMode>
          <coordinates>${leftDitchCoords}</coordinates>
        </LineString>
      </Placemark>
      <Placemark>
        <name>右側排水側溝中心線 (W70/W60 TYPE.1)</name>
        <styleUrl>#drainage_ditch</styleUrl>
        <LineString>
          <tessellate>1</tessellate>
          <altitudeMode>${altitudeMode}</altitudeMode>
          <coordinates>${rightDitchCoords}</coordinates>
        </LineString>
      </Placemark>
    </Folder>`);
  }

  // Folder 4: Bridges (三號橋 & 四號橋)
  if (includeBridges) {
    const b3Stations = stations.filter((s) => s.chainage >= 2232 && s.chainage <= 2253);
    const b4Stations = stations.filter((s) => s.chainage >= 2720 && s.chainage <= 2741);

    const bridgeItems: string[] = [];
    if (b3Stations.length >= 2) {
      placemarkCount++;
      bridgeItems.push(`      <Placemark>
        <name>三號橋 (2k+239.06 ~ 2k+247.66 · 跨越桃園大圳 L=8.6m)</name>
        <styleUrl>#bridge_struct</styleUrl>
        <ExtendedData>
          <Data name="IfcClass"><value>IfcBridge</value></Data>
          <Data name="Span_m"><value>8.60</value></Data>
          <Data name="DeckElevation_m"><value>101.23</value></Data>
          <Data name="Crossing"><value>桃園大圳</value></Data>
        </ExtendedData>
        <MultiGeometry>
${buildQuadRibbonPolygons(b3Stations, -7.5, -7.05, 0.95, altitudeMode, true)}
${buildQuadRibbonPolygons(b3Stations, 7.05, 7.5, 0.95, altitudeMode, true)}
        </MultiGeometry>
      </Placemark>`);
    }

    if (b4Stations.length >= 2) {
      placemarkCount++;
      bridgeItems.push(`      <Placemark>
        <name>四號橋 (2k+728.94 ~ 2k+737.63 · 跨越仁北圳幹線 L=8.69m)</name>
        <styleUrl>#bridge_struct</styleUrl>
        <ExtendedData>
          <Data name="IfcClass"><value>IfcBridge</value></Data>
          <Data name="Span_m"><value>8.69</value></Data>
          <Data name="DeckElevation_m"><value>105.29</value></Data>
          <Data name="Crossing"><value>仁北圳幹線</value></Data>
        </ExtendedData>
        <MultiGeometry>
${buildQuadRibbonPolygons(b4Stations, -7.5, -7.05, 0.95, altitudeMode, true)}
${buildQuadRibbonPolygons(b4Stations, 7.05, 7.5, 0.95, altitudeMode, true)}
        </MultiGeometry>
      </Placemark>`);
    }

    folders.push(`    <Folder>
      <name>04 · 橋梁結構物 (IfcBridge)</name>
${bridgeItems.join('\n')}
    </Folder>`);
  }

  // Folder 5: Existing Roadside Buildings & Taoyuan Ponds (3D Extruded Polygons)
  if (includeExistingBuildings && buildings.length > 0) {
    const buildingBlocks: string[] = [];
    for (const b of buildings) {
      if (b.footprintWgs84.length < 3) continue;
      placemarkCount++;
      const isPond = b.kind === 'pond';
      const alt = isPond
        ? altitudeMode === 'absolute'
          ? b.baseElev + 0.25
          : 0.25
        : altitudeMode === 'absolute'
          ? b.baseElev + b.height
          : b.height;
      const ring = [...b.footprintWgs84, b.footprintWgs84[0]]
        .map((p) => `${p.lon.toFixed(7)},${p.lat.toFixed(7)},${alt.toFixed(2)}`)
        .join(' ');
      const styleId = isPond
        ? '#existing_pond'
        : b.kind === 'temple'
          ? '#existing_temple'
          : b.kind === 'factory'
            ? '#existing_factory'
            : '#existing_building';
      const chLabel = `${Math.floor(b.chainage / 1000)}k+${String(Math.round(b.chainage % 1000)).padStart(3, '0')}`;

      buildingBlocks.push(`      <Placemark>
        <name>${escapeXml(b.name)}</name>
        <styleUrl>${styleId}</styleUrl>
        <ExtendedData>
          <Data name="IfcClass"><value>${isPond ? 'IfcGeographicElement' : 'IfcBuilding'}</value></Data>
          <Data name="BuildingKind"><value>${escapeXml(BUILDING_KIND_LABELS[b.kind])}</value></Data>
          <Data name="Floors"><value>${isPond ? '-' : `${b.floors}F`}</value></Data>
          <Data name="Height_m"><value>${b.height.toFixed(1)}</value></Data>
          <Data name="Side"><value>${b.side === 'left' ? '左側(東)' : '右側(西)'}</value></Data>
          <Data name="Chainage"><value>${chLabel}</value></Data>
          <Data name="DataSource"><value>${b.source === 'osm' ? 'OpenStreetMap / Google Earth' : 'Overture 衛星建物 / 2024 NLSC 正射影像 + OSM 埤塘'}</value></Data>
        </ExtendedData>
        <Polygon>
          <extrude>${isPond ? '0' : '1'}</extrude>
          <altitudeMode>${altitudeMode}</altitudeMode>
          <outerBoundaryIs>
            <LinearRing>
              <coordinates>${ring}</coordinates>
            </LinearRing>
          </outerBoundaryIs>
        </Polygon>
      </Placemark>`);
    }

    if (buildingBlocks.length > 0) {
      folders.push(`    <Folder>
      <name>05 · 道路兩側既有建築物與埤塘 (IfcBuilding)</name>
${buildingBlocks.join('\n')}
    </Folder>`);
    }
  }

  // Folder 6: Streetlights (62 SF8.0M Single-Arm 97W LED) & Switchboard Cabinets (L5 ~ L9)
  if (includeStreetLights && (streetLights.length > 0 || lightingCabinets.length > 0)) {
    const lightingBlocks: string[] = [];

    for (const pole of streetLights) {
      placemarkCount++;
      const baseAlt = altitudeMode === 'absolute' ? pole.baseElev : 0.2;
      const topAlt = altitudeMode === 'absolute' ? pole.baseElev + pole.poleHeight : pole.poleHeight + 0.2;
      // Arm tip WGS84 coordinate (2.0m inward toward road centerline)
      const armTipE = pole.twd97E + pole.inwardX * pole.armReach;
      const armTipN = pole.twd97N - pole.inwardZ * pole.armReach;
      const armTipWgs = twd97ToWgs84(armTipE, armTipN);

      const basePt: Pt3 = { lon: pole.lon, lat: pole.lat, alt: baseAlt };
      const topPt: Pt3 = { lon: pole.lon, lat: pole.lat, alt: topAlt };
      const tipPt: Pt3 = { lon: armTipWgs.lon, lat: armTipWgs.lat, alt: topAlt };

      lightingBlocks.push(`      <Placemark>
        <name>${escapeXml(`路燈 ${pole.label} (${pole.chainageLabel})`)}</name>
        <styleUrl>#streetlight_pole</styleUrl>
        <ExtendedData>
          <Data name="IfcClass"><value>IfcLightFixture</value></Data>
          <Data name="PoleSpec"><value>${pole.poleSpec} (H=${pole.poleHeight.toFixed(1)}m 單臂 W1=${pole.armReach.toFixed(1)}m)</value></Data>
          <Data name="Luminaire"><value>${pole.wattage}W LED</value></Data>
          <Data name="Cabinet"><value>${pole.cabinetId}</value></Data>
          <Data name="Circuit"><value>${pole.circuitId}</value></Data>
          <Data name="Side"><value>${pole.side === 'left' ? '左側(東)' : '右側(西)'}</value></Data>
          <Data name="Chainage"><value>${pole.chainageLabel}</value></Data>
          <Data name="Conduit"><value>${escapeXml(pole.conduitSpec)}</value></Data>
          <Data name="Wire"><value>${escapeXml(pole.wireSpec)}</value></Data>
          <Data name="TWD97_E"><value>${pole.twd97E.toFixed(3)}</value></Data>
          <Data name="TWD97_N"><value>${pole.twd97N.toFixed(3)}</value></Data>
          <Data name="SheetRef"><value>${pole.sheetRef}</value></Data>
        </ExtendedData>
        <MultiGeometry>
          <Point>
            <altitudeMode>${altitudeMode}</altitudeMode>
            <coordinates>${fmt(tipPt)}</coordinates>
          </Point>
          <LineString>
            <altitudeMode>${altitudeMode}</altitudeMode>
            <coordinates>${fmt(basePt)} ${fmt(topPt)} ${fmt(tipPt)}</coordinates>
          </LineString>
        </MultiGeometry>
      </Placemark>`);
    }

    for (const cab of lightingCabinets) {
      placemarkCount++;
      const cabAlt = altitudeMode === 'absolute' ? cab.baseElev + 1.6 : 1.6;
      const cabPt: Pt3 = { lon: cab.lon, lat: cab.lat, alt: cabAlt };

      lightingBlocks.push(`      <Placemark>
        <name>${escapeXml(`${cab.label} (${cab.chainageLabel})`)}</name>
        <styleUrl>#lighting_cabinet</styleUrl>
        <ExtendedData>
          <Data name="IfcClass"><value>IfcElectricDistributionBoard</value></Data>
          <Data name="Status"><value>${cab.status === 'new' ? '新設' : '既有第一標'}</value></Data>
          <Data name="Voltage"><value>${escapeXml(cab.voltageSpec)}</value></Data>
          <Data name="MainBreaker"><value>${escapeXml(cab.mainBreaker)}</value></Data>
          <Data name="TotalLoad_KVA"><value>${cab.totalLoadKva.toFixed(3)}</value></Data>
          <Data name="TotalCurrent_A"><value>${cab.totalCurrentA.toFixed(3)}</value></Data>
          <Data name="PoleCount"><value>${cab.poleCount}</value></Data>
          <Data name="Spec"><value>${escapeXml(cab.cabinetSpec)}</value></Data>
          <Data name="SheetRef"><value>${escapeXml(cab.sheetRef)}</value></Data>
        </ExtendedData>
        <Point>
          <extrude>1</extrude>
          <altitudeMode>${altitudeMode}</altitudeMode>
          <coordinates>${fmt(cabPt)}</coordinates>
        </Point>
      </Placemark>`);
    }

    if (lightingBlocks.length > 0) {
      folders.push(`    <Folder>
      <name>06 · 道路照明路燈與包燈開關箱 (IfcLightFixture)</name>
${lightingBlocks.join('\n')}
    </Folder>`);
    }
  }

  // Folder 7: Traffic Engineering Design Markings & Signs (Sheets T-1-01 ~ T-2-08)
  if (includeMarkings) {
    const samplePtWgs = (ch: number, u: number, lift = 0.08): Pt3 => {
      const s = sampleRoadGeometry(ch);
      const lx = s.localX + s.rightDirX * u;
      const lz = s.localZ + s.rightDirZ * u;
      const wgs = twd97ToWgs84(ROAD_ORIGIN_TWD97.e + lx, ROAD_ORIGIN_TWD97.n - lz);
      const absAlt = s.surfaceElevAtOffset(u) + lift;
      const relAlt = Math.max(0.08, s.designElev - s.station.groundElev + 0.24 + lift);
      return { lon: wgs.lon, lat: wgs.lat, alt: altitudeMode === 'absolute' ? absAlt : relAlt };
    };

    const markingBlocks: string[] = [];

    // ⑦ Yellow Center Channelization Spans
    const chanLines: string[] = [];
    for (const span of CENTER_CHANNELIZATION_SPANS) {
      const pts: Pt3[] = [];
      const steps = Math.max(2, Math.ceil((span.endCh - span.startCh) / 10));
      for (let i = 0; i <= steps; i++) {
        const ch = span.startCh + ((span.endCh - span.startCh) * i) / steps;
        pts.push(samplePtWgs(ch, 0, 0.1));
      }
      chanLines.push(`          <LineString>
            <tessellate>1</tessellate>
            <altitudeMode>${altitudeMode}</altitudeMode>
            <coordinates>${pts.map(fmt).join(' ')}</coordinates>
          </LineString>`);
    }
    placemarkCount++;
    markingBlocks.push(`      <Placemark>
        <name>⑦ 道路中央黃色槽化帶 (${CENTER_CHANNELIZATION_SPANS.length} 段)</name>
        <styleUrl>#marking_channelization</styleUrl>
        <ExtendedData>
          <Data name="MarkingCode"><value>⑦ 槽化線 (黃色熱拌聚酯反光標線)</value></Data>
          <Data name="SheetRef"><value>T-1-01 ~ T-1-05 / T-2-01</value></Data>
        </ExtendedData>
        <MultiGeometry>
${chanLines.join('\n')}
        </MultiGeometry>
      </Placemark>`);

    // ⑧ Green Anti-Skid Marked Pedestrian Walkways
    const greenPolys: string[] = [];
    for (const gw of GREEN_WALKWAY_SPANS) {
      const steps = Math.max(2, Math.ceil((gw.endCh - gw.startCh) / 14));
      const innerPts: Pt3[] = [];
      const outerPts: Pt3[] = [];
      for (let i = 0; i <= steps; i++) {
        const ch = gw.startCh + ((gw.endCh - gw.startCh) * i) / steps;
        innerPts.push(samplePtWgs(ch, gw.uInner, 0.08));
        outerPts.push(samplePtWgs(ch, gw.uOuter, 0.08));
      }
      const ring = [...innerPts, ...outerPts.reverse(), innerPts[0]];
      greenPolys.push(`          <Polygon>
            <altitudeMode>${altitudeMode}</altitudeMode>
            <outerBoundaryIs>
              <LinearRing>
                <coordinates>${ring.map(fmt).join(' ')}</coordinates>
              </LinearRing>
            </outerBoundaryIs>
          </Polygon>`);
    }
    placemarkCount++;
    markingBlocks.push(`      <Placemark>
        <name>⑧ 冷塑型彩色標線(綠) 標線型人行道 (${GREEN_WALKWAY_SPANS.length} 段)</name>
        <styleUrl>#marking_green_walkway</styleUrl>
        <ExtendedData>
          <Data name="MarkingCode"><value>⑧ 冷塑型彩色防滑標線 (綠) · BPN≥65</value></Data>
          <Data name="SheetRef"><value>T-1-01 ~ T-1-05 / T-2-03</value></Data>
        </ExtendedData>
        <MultiGeometry>
${greenPolys.join('\n')}
        </MultiGeometry>
      </Placemark>`);

    // ③ Red No-Stopping Curb Lines
    const redLines: string[] = [];
    for (const rc of RED_CURB_SPANS) {
      const pts: Pt3[] = [];
      const steps = Math.max(2, Math.ceil((rc.endCh - rc.startCh) / 8));
      for (let i = 0; i <= steps; i++) {
        const ch = rc.startCh + ((rc.endCh - rc.startCh) * i) / steps;
        pts.push(samplePtWgs(ch, rc.uOffset, 0.1));
      }
      redLines.push(`          <LineString>
            <tessellate>1</tessellate>
            <altitudeMode>${altitudeMode}</altitudeMode>
            <coordinates>${pts.map(fmt).join(' ')}</coordinates>
          </LineString>`);
    }
    placemarkCount++;
    markingBlocks.push(`      <Placemark>
        <name>③ 禁止臨時停車線 10cm 紅線 (${RED_CURB_SPANS.length} 段)</name>
        <styleUrl>#marking_red_curb</styleUrl>
        <ExtendedData>
          <Data name="MarkingCode"><value>③ 禁止臨時停車線 (紅 10cm)</value></Data>
          <Data name="SheetRef"><value>T-1-01 ~ T-1-05 / T-2-01</value></Data>
        </ExtendedData>
        <MultiGeometry>
${redLines.join('\n')}
        </MultiGeometry>
      </Placemark>`);

    // Traffic Signs, D80 Stainless Convex Mirrors & Alley Nameplates
    for (const sign of trafficSigns) {
      placemarkCount++;
      const signAlt = altitudeMode === 'absolute' ? sign.baseElev + 2.6 : 2.6;
      const pt: Pt3 = { lon: sign.lon, lat: sign.lat, alt: signAlt };
      markingBlocks.push(`      <Placemark>
        <name>${escapeXml(`${sign.code} ${sign.label}`)}</name>
        <styleUrl>#traffic_sign_pin</styleUrl>
        <ExtendedData>
          <Data name="IfcClass"><value>IfcSign</value></Data>
          <Data name="SignType"><value>${escapeXml(TRAFFIC_SIGN_KIND_LABELS[sign.kind])}</value></Data>
          <Data name="Spec"><value>${escapeXml(sign.detail)}</value></Data>
          <Data name="Chainage"><value>${sign.chainageLabel}</value></Data>
          <Data name="Side"><value>${sign.side === 'left' ? '左側(東)' : '右側(西)'}</value></Data>
          <Data name="SheetRef"><value>${escapeXml(sign.sheetRef)}</value></Data>
        </ExtendedData>
        <Point>
          <extrude>1</extrude>
          <altitudeMode>${altitudeMode}</altitudeMode>
          <coordinates>${fmt(pt)}</coordinates>
        </Point>
      </Placemark>`);
    }

    folders.push(`    <Folder>
      <name>07 · 交通設計標線與標誌設施 (IfcSign / T-1-01~T-2-08)</name>
${markingBlocks.join('\n')}
    </Folder>`);
  }

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<kml xmlns="http://www.opengis.net/kml/2.2">
  <Document>
    <name>${escapeXml(documentName)}</name>
    <open>1</open>
    <description>中華南路二段至楊新路四段道路拓寬工程 3D BIM 模型 (1k+625.00 ~ 2k+925.50, W=15.0m, L=1,300.50m) — TWD97 TM2 (EPSG:3826) 轉換至 WGS84。</description>
${lookAtXml ? `${lookAtXml}\n` : ''}${stylesXml}
${folders.join('\n')}
  </Document>
</kml>
`;

  const byteSize = new Blob([xml], { type: 'application/vnd.google-earth.kml+xml' }).size;
  return { xml, placemarkCount, byteSize };
}

export function generateStationsCsv(stations: RoadStation[]): string {
  const header = [
    '樁號',
    '標記',
    '路段',
    'TWD97_中心E',
    'TWD97_中心N',
    'WGS84_緯度',
    'WGS84_經度',
    '設計高程(m)',
    '原有地面高程(m)',
    '挖填高(m)',
    '左坡度(%)',
    '右坡度(%)',
    '挖方CA(m2)',
    '回填BA(m2)',
    'CLSM(m2)',
  ].join(',');

  const rows = stations.map((s) =>
    [
      s.label,
      s.tag,
      s.roadSegment,
      s.centerE.toFixed(3),
      s.centerN.toFixed(3),
      s.lat.toFixed(7),
      s.lon.toFixed(7),
      s.designElev.toFixed(2),
      s.groundElev.toFixed(2),
      s.cutFill.toFixed(2),
      s.leftSlopePct.toFixed(2),
      s.rightSlopePct.toFixed(2),
      s.cutArea.toFixed(2),
      s.fillArea.toFixed(2),
      s.clsmArea.toFixed(2),
    ].join(',')
  );

  return `\uFEFF${header}\n${rows.join('\n')}\n`;
}

export function downloadTextFile(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
