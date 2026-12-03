import { describe, expect, it } from 'vitest';
import {
  moonIllumination,
  moonPhaseName,
  moonPosition,
  skyDirection,
  sunPosition,
  sunTimes,
} from './astro';

// Reference values for 2013-03-05 00:00 UTC at 50.5°N 30.5°E (Kyiv), as published with
// the SunCalc library these formulas follow.
const date = new Date('2013-03-05T00:00:00Z');
const LAT = 50.5;
const LNG = 30.5;

const minutesApart = (a: Date, b: string) => Math.abs(a.valueOf() - new Date(b).valueOf()) / 60000;

describe('sun', () => {
  it('matches the reference position', () => {
    const p = sunPosition(date, LAT, LNG);
    expect(p.azimuth).toBeCloseTo(-2.5003175907168385, 6);
    expect(p.altitude).toBeCloseTo(-0.7000406838781611, 6);
  });

  it('matches the reference sunrise and sunset', () => {
    const t = sunTimes(date, LAT, LNG);
    expect(minutesApart(t.sunrise, '2013-03-05T04:34:56Z')).toBeLessThan(1);
    expect(minutesApart(t.sunset, '2013-03-05T15:46:57Z')).toBeLessThan(1);
    expect(minutesApart(t.solarNoon, '2013-03-05T10:10:57Z')).toBeLessThan(1);
    expect(t.dawn < t.sunrise && t.sunset < t.dusk).toBe(true);
  });

  it('rises in the east and sets in the west in Ho Chi Minh City', () => {
    const lat = 10.7769;
    const lng = 106.7009;
    const day = new Date('2026-12-03T05:00:00Z'); // noon local time (UTC+7)
    const t = sunTimes(day, lat, lng);
    const atRise = skyDirection(sunPosition(new Date(t.sunrise.valueOf() + 60_000), lat, lng));
    const atSet = skyDirection(sunPosition(new Date(t.sunset.valueOf() - 60_000), lat, lng));
    expect(atRise.x).toBeGreaterThan(0.8); // east
    expect(atSet.x).toBeLessThan(-0.8); // west
    // December: the sun stays south of overhead, so midday shadows point north (−z).
    const noon = skyDirection(sunPosition(t.solarNoon, lat, lng));
    expect(noon.y).toBeGreaterThan(0.8);
    expect(noon.z).toBeGreaterThan(0);
    // Local sunrise around 06:00, sunset around 17:30.
    const local = (d: Date) => ((d.getUTCHours() + 7) % 24) + d.getUTCMinutes() / 60;
    expect(local(t.sunrise)).toBeGreaterThan(5.8);
    expect(local(t.sunrise)).toBeLessThan(6.4);
    expect(local(t.sunset)).toBeGreaterThan(17.2);
    expect(local(t.sunset)).toBeLessThan(17.8);
  });
});

describe('moon', () => {
  it('matches the reference position', () => {
    const p = moonPosition(date, LAT, LNG);
    expect(p.azimuth).toBeCloseTo(-0.9783999522438226, 4);
    expect(p.altitude).toBeCloseTo(0.014551482243892251, 3);
    expect(p.distance).toBeCloseTo(364121.37256256194, 0);
  });

  it('matches the reference illumination', () => {
    const m = moonIllumination(date);
    expect(m.fraction).toBeCloseTo(0.4848068202456373, 6);
    expect(m.phase).toBeCloseTo(0.7548368838538762, 6);
    expect(moonPhaseName(m.phase)).toBe('lastQuarter');
  });

  it('names phases', () => {
    expect(moonPhaseName(0)).toBe('new');
    expect(moonPhaseName(0.5)).toBe('full');
    expect(moonPhaseName(0.99)).toBe('new');
    expect(moonPhaseName(0.25)).toBe('firstQuarter');
  });
});
