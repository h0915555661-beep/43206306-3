/**
 * High-precision TWD97 TM2 (EPSG:3826, Central Meridian 121°E, GRS80)
 * to WGS84 Geodetic (Latitude, Longitude) coordinate converter.
 */

const A = 6378137.0; // GRS80 semi-major axis (m)
const B = 6356752.31414; // GRS80 semi-minor axis (m)
const LON0 = (121 * Math.PI) / 180; // 121°E central meridian
const K0 = 0.9999; // TM2 scale factor
const DX = 250000.0; // False easting (m)
const DY = 0.0; // False northing (m)

const E2 = 1 - (B * B) / (A * A);
const E = Math.sqrt(E2);
const E_PRIME2 = E2 / (1 - E2);

export interface Wgs84Coord {
  lon: number;
  lat: number;
}

export function twd97ToWgs84(x: number, y: number): Wgs84Coord {
  const xAdj = x - DX;
  const yAdj = y - DY;

  const M = yAdj / K0;
  const mu =
    M /
    (A *
      (1.0 -
        Math.pow(E, 2) / 4.0 -
        (3 * Math.pow(E, 4)) / 64.0 -
        (5 * Math.pow(E, 6)) / 256.0));

  const e1 = (1.0 - Math.sqrt(1.0 - E2)) / (1.0 + Math.sqrt(1.0 - E2));

  const J1 = (3 * e1) / 2 - (27 * Math.pow(e1, 3)) / 32.0;
  const J2 = (21 * Math.pow(e1, 2)) / 16 - (55 * Math.pow(e1, 4)) / 32.0;
  const J3 = (151 * Math.pow(e1, 3)) / 96.0;
  const J4 = (1097 * Math.pow(e1, 4)) / 512.0;

  const fp =
    mu +
    J1 * Math.sin(2 * mu) +
    J2 * Math.sin(4 * mu) +
    J3 * Math.sin(6 * mu) +
    J4 * Math.sin(8 * mu);

  const C1 = E_PRIME2 * Math.pow(Math.cos(fp), 2);
  const T1 = Math.pow(Math.tan(fp), 2);
  const R1 = (A * (1 - E2)) / Math.pow(1 - E2 * Math.pow(Math.sin(fp), 2), 1.5);
  const N1 = A / Math.sqrt(1 - E2 * Math.pow(Math.sin(fp), 2));

  const D = xAdj / (N1 * K0);

  const Q1 = (N1 * Math.tan(fp)) / R1;
  const Q2 = (D * D) / 2.0;
  const Q3 =
    ((5 + 3 * T1 + 10 * C1 - 4 * C1 * C1 - 9 * E_PRIME2) * Math.pow(D, 4)) /
    24.0;
  const Q4 =
    ((61 + 90 * T1 + 298 * C1 + 45 * T1 * T1 - 3 * C1 * C1 - 252 * E_PRIME2) *
      Math.pow(D, 6)) /
    720.0;

  const latRad = fp - Q1 * (Q2 - Q3 + Q4);

  const Q5 = D;
  const Q6 = ((1 + 2 * T1 + C1) * Math.pow(D, 3)) / 6.0;
  const Q7 =
    ((5 - 2 * C1 + 28 * T1 - 3 * C1 * C1 + 8 * E_PRIME2 + 24 * T1 * T1) *
      Math.pow(D, 5)) /
    120.0;

  const lonRad = LON0 + (Q5 - Q6 + Q7) / Math.cos(fp);

  return {
    lat: (latRad * 180) / Math.PI,
    lon: (lonRad * 180) / Math.PI,
  };
}
