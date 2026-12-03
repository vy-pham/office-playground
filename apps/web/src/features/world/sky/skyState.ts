import {
  moonIllumination,
  moonPosition,
  type SkyPosition,
  skyDirection,
  sunPosition,
} from '@playground/shared';
import { Color } from 'three';
import { WORLD_LOCATION, worldNow } from './worldTime';

/**
 * Everything the scene needs to light itself for the current world time, recomputed a few
 * times a second (the sky moves slowly; per-frame work just reads these numbers).
 */
export const sky = {
  sun: { x: 0, y: 1, z: 0 },
  moon: { x: 0, y: -1, z: 0 },
  sunAltitude: 1,
  moonAltitude: -1,
  moonFraction: 0,
  /** 0 = full day, 1 = deep night. */
  night: 0,
  background: new Color(),
  hemiSky: new Color(),
  hemiGround: new Color(),
  hemiIntensity: 1,
  key: { x: 0, y: 1, z: 0, color: new Color(), intensity: 1, isMoon: false },
};

const DEG = Math.PI / 180;

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Sky colour by sun altitude (degrees), interpolated between these stops. */
const SKY_STOPS: Array<[number, string]> = [
  [-18, '#0e1626'],
  [-10, '#1c2a44'],
  [-4, '#4a4e72'],
  [0, '#d9967e'],
  [4, '#efc79f'],
  [12, '#e6e6cf'],
  [25, '#dfe7d3'],
];

const stopColors = SKY_STOPS.map(([, c]) => new Color(c));

function colorAt(stops: Array<[number, string]>, colors: Color[], x: number, out: Color) {
  if (x <= (stops[0] as [number, string])[0]) return out.copy(colors[0] as Color);
  for (let i = 1; i < stops.length; i++) {
    const [b] = stops[i] as [number, string];
    if (x <= b) {
      const [a] = stops[i - 1] as [number, string];
      return out.copy(colors[i - 1] as Color).lerp(colors[i] as Color, (x - a) / (b - a));
    }
  }
  return out.copy(colors[colors.length - 1] as Color);
}

const SUN_LOW = new Color('#ffb27a');
const SUN_HIGH = new Color('#fff5e2');
const MOON_LIGHT = new Color('#b9c8ff');
const HEMI_DAY_SKY = new Color('#f6f3e6');
const HEMI_DAY_GROUND = new Color('#7d8f68');
const HEMI_NIGHT_SKY = new Color('#6b7db0');
const HEMI_NIGHT_GROUND = new Color('#2c3530');

function apply(sun: SkyPosition, moon: SkyPosition, fraction: number) {
  const sunDeg = sun.altitude / DEG;
  const moonDeg = moon.altitude / DEG;
  Object.assign(sky.sun, skyDirection(sun));
  Object.assign(sky.moon, skyDirection(moon));
  sky.sunAltitude = sun.altitude;
  sky.moonAltitude = moon.altitude;
  sky.moonFraction = fraction;
  sky.night = 1 - smooth(-10, 2, sunDeg);

  colorAt(SKY_STOPS, stopColors, sunDeg, sky.background);

  // Ambient light fades more slowly than the sun so dusk stays readable, and never goes
  // fully dark: it is a place to hang out, not a horror game. A bright moon adds a little.
  const day = smooth(-9, 8, sunDeg);
  const moonlight = 0.15 * fraction * smooth(0, 15, moonDeg);
  sky.hemiSky.copy(HEMI_NIGHT_SKY).lerp(HEMI_DAY_SKY, day);
  sky.hemiGround.copy(HEMI_NIGHT_GROUND).lerp(HEMI_DAY_GROUND, day);
  sky.hemiIntensity = 0.7 + 0.55 * day + moonlight;

  // One shadow-casting key light: the sun while it is up or just set, the moon at night.
  // They hand over around −4°, when both are dim, so the switch is not noticeable.
  const k = sky.key;
  if (sunDeg > -4 || moonDeg < 0) {
    Object.assign(k, sky.sun);
    k.isMoon = false;
    k.intensity = 1.9 * smooth(-3, 12, sunDeg);
    k.color.copy(SUN_LOW).lerp(SUN_HIGH, smooth(2, 25, sunDeg));
  } else {
    Object.assign(k, sky.moon);
    k.isMoon = true;
    k.intensity = (0.12 + 0.4 * fraction) * smooth(-1, 10, moonDeg);
    k.color.copy(MOON_LIGHT);
  }
}

let lastUpdate = 0;

/** Recompute from the world clock, at most every `everyMs`. */
export function updateSky(everyMs = 250) {
  const now = performance.now();
  if (now - lastUpdate < everyMs && lastUpdate !== 0) return;
  lastUpdate = now;
  const date = worldNow();
  const { lat, lng } = WORLD_LOCATION;
  apply(sunPosition(date, lat, lng), moonPosition(date, lat, lng), moonIllumination(date).fraction);
}

updateSky();

if (import.meta.env.DEV) {
  const w = window as unknown as { __playground?: Record<string, unknown> };
  w.__playground = { ...w.__playground, sky };
}
