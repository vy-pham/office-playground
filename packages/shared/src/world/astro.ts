/**
 * Where the sun and moon are in the sky for a time and place, plus sunrise/sunset and the
 * moon's phase. Standard low-precision formulas (Astronomy Answers / "SunCalc" style),
 * accurate to a fraction of a degree and about a minute: plenty for lighting a garden.
 *
 * Angles are radians. Azimuth is measured from south, positive towards the west.
 */

const PI = Math.PI;
const RAD = PI / 180;
const DAY_MS = 86_400_000;
const J1970 = 2440588;
const J2000 = 2451545;
const OBLIQUITY = RAD * 23.4397;

const toJulian = (date: Date) => date.valueOf() / DAY_MS - 0.5 + J1970;
const fromJulian = (j: number) => new Date((j + 0.5 - J1970) * DAY_MS);
const toDays = (date: Date) => toJulian(date) - J2000;

const rightAscension = (l: number, b: number) =>
  Math.atan2(Math.sin(l) * Math.cos(OBLIQUITY) - Math.tan(b) * Math.sin(OBLIQUITY), Math.cos(l));
const declination = (l: number, b: number) =>
  Math.asin(Math.sin(b) * Math.cos(OBLIQUITY) + Math.cos(b) * Math.sin(OBLIQUITY) * Math.sin(l));
const azimuthOf = (H: number, phi: number, dec: number) =>
  Math.atan2(Math.sin(H), Math.cos(H) * Math.sin(phi) - Math.tan(dec) * Math.cos(phi));
const altitudeOf = (H: number, phi: number, dec: number) =>
  Math.asin(Math.sin(phi) * Math.sin(dec) + Math.cos(phi) * Math.cos(dec) * Math.cos(H));
const siderealTime = (d: number, lw: number) => RAD * (280.16 + 360.9856235 * d) - lw;

/** Bending of light near the horizon (makes bodies appear slightly higher). */
function refraction(h: number) {
  const hh = Math.max(h, 0);
  return 0.0002967 / Math.tan(hh + 0.00312536 / (hh + 0.08901179));
}

const solarMeanAnomaly = (d: number) => RAD * (357.5291 + 0.98560028 * d);
function eclipticLongitude(M: number) {
  const C = RAD * (1.9148 * Math.sin(M) + 0.02 * Math.sin(2 * M) + 0.0003 * Math.sin(3 * M));
  const perihelion = RAD * 102.9372;
  return M + C + perihelion + PI;
}
function sunCoords(d: number) {
  const L = eclipticLongitude(solarMeanAnomaly(d));
  return { dec: declination(L, 0), ra: rightAscension(L, 0) };
}

export interface SkyPosition {
  /** From south, positive towards west. */
  azimuth: number;
  /** Above the horizon; negative below it. */
  altitude: number;
}

export function sunPosition(date: Date, lat: number, lng: number): SkyPosition {
  const lw = RAD * -lng;
  const phi = RAD * lat;
  const d = toDays(date);
  const c = sunCoords(d);
  const H = siderealTime(d, lw) - c.ra;
  return { azimuth: azimuthOf(H, phi, c.dec), altitude: altitudeOf(H, phi, c.dec) };
}

// ── Sunrise and sunset ───────────────────────────────────────────────────────

const J0 = 0.0009;
const julianCycle = (d: number, lw: number) => Math.round(d - J0 - lw / (2 * PI));
const approxTransit = (Ht: number, lw: number, n: number) => J0 + (Ht + lw) / (2 * PI) + n;
const solarTransitJ = (ds: number, M: number, L: number) =>
  J2000 + ds + 0.0053 * Math.sin(M) - 0.0069 * Math.sin(2 * L);
const hourAngle = (h: number, phi: number, dec: number) =>
  Math.acos((Math.sin(h) - Math.sin(phi) * Math.sin(dec)) / (Math.cos(phi) * Math.cos(dec)));

export interface SunTimes {
  sunrise: Date;
  sunset: Date;
  solarNoon: Date;
  /** Civil twilight: the sky starts to brighten / is fully dark (sun 6° below). */
  dawn: Date;
  dusk: Date;
}

/** Sun events on the day around `date` (no polar day/night handling: not needed here). */
export function sunTimes(date: Date, lat: number, lng: number): SunTimes {
  const lw = RAD * -lng;
  const phi = RAD * lat;
  const d = toDays(date);
  const n = julianCycle(d, lw);
  const ds = approxTransit(0, lw, n);
  const M = solarMeanAnomaly(ds);
  const L = eclipticLongitude(M);
  const dec = declination(L, 0);
  const noon = solarTransitJ(ds, M, L);
  const setAt = (angle: number) => {
    const w = hourAngle(angle * RAD, phi, dec);
    return solarTransitJ(approxTransit(w, lw, n), M, L);
  };
  const set = setAt(-0.833);
  const dusk = setAt(-6);
  return {
    solarNoon: fromJulian(noon),
    sunrise: fromJulian(noon - (set - noon)),
    sunset: fromJulian(set),
    dawn: fromJulian(noon - (dusk - noon)),
    dusk: fromJulian(dusk),
  };
}

// ── Moon ─────────────────────────────────────────────────────────────────────

function moonCoords(d: number) {
  const L = RAD * (218.316 + 13.176396 * d);
  const M = RAD * (134.963 + 13.064993 * d);
  const F = RAD * (93.272 + 13.22935 * d);
  const l = L + RAD * 6.289 * Math.sin(M);
  const b = RAD * 5.128 * Math.sin(F);
  return { ra: rightAscension(l, b), dec: declination(l, b), dist: 385001 - 20905 * Math.cos(M) };
}

export function moonPosition(
  date: Date,
  lat: number,
  lng: number,
): SkyPosition & { distance: number } {
  const lw = RAD * -lng;
  const phi = RAD * lat;
  const d = toDays(date);
  const c = moonCoords(d);
  const H = siderealTime(d, lw) - c.ra;
  const h = altitudeOf(H, phi, c.dec);
  return {
    azimuth: azimuthOf(H, phi, c.dec),
    altitude: h + refraction(h),
    distance: c.dist,
  };
}

export interface MoonIllumination {
  /** Lit part of the disc, 0 (new) to 1 (full). */
  fraction: number;
  /** 0 new → 0.25 first quarter → 0.5 full → 0.75 last quarter → 1 new. */
  phase: number;
}

export function moonIllumination(date: Date): MoonIllumination {
  const d = toDays(date);
  const s = sunCoords(d);
  const m = moonCoords(d);
  const SUN_DIST = 149598000;
  const phi = Math.acos(
    Math.sin(s.dec) * Math.sin(m.dec) + Math.cos(s.dec) * Math.cos(m.dec) * Math.cos(s.ra - m.ra),
  );
  const inc = Math.atan2(SUN_DIST * Math.sin(phi), m.dist - SUN_DIST * Math.cos(phi));
  const angle = Math.atan2(
    Math.cos(s.dec) * Math.sin(s.ra - m.ra),
    Math.sin(s.dec) * Math.cos(m.dec) - Math.cos(s.dec) * Math.sin(m.dec) * Math.cos(s.ra - m.ra),
  );
  return {
    fraction: (1 + Math.cos(inc)) / 2,
    phase: 0.5 + (0.5 * inc * (angle < 0 ? -1 : 1)) / PI,
  };
}

export type MoonPhaseName =
  | 'new'
  | 'waxingCrescent'
  | 'firstQuarter'
  | 'waxingGibbous'
  | 'full'
  | 'waningGibbous'
  | 'lastQuarter'
  | 'waningCrescent';

const PHASE_NAMES: MoonPhaseName[] = [
  'new',
  'waxingCrescent',
  'firstQuarter',
  'waxingGibbous',
  'full',
  'waningGibbous',
  'lastQuarter',
  'waningCrescent',
];

export function moonPhaseName(phase: number): MoonPhaseName {
  return PHASE_NAMES[Math.round(phase * 8) % 8] as MoonPhaseName;
}

/**
 * Unit vector towards a sky position in world space, where north is −z, east is +x and
 * up is +y (the courtyard's convention).
 */
export function skyDirection(p: SkyPosition): { x: number; y: number; z: number } {
  const c = Math.cos(p.altitude);
  return { x: -Math.sin(p.azimuth) * c, y: Math.sin(p.altitude), z: Math.cos(p.azimuth) * c };
}
