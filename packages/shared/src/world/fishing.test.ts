import { describe, expect, it } from 'vitest';
import { isFree } from './collision';
import { COURTYARD, LAKE, PLAYER_RADIUS } from './courtyard';
import {
  bobberAt,
  distanceToLake,
  FISH_INFO,
  FISH_KINDS,
  formatWeight,
  nearWater,
  pickFish,
  weighFish,
} from './fishing';
import { approachPoint, FISH_BOARDS, FISHING_SPOTS, inReach } from './interactions';
import { buildNavGrid, findPath } from './pathfinding';

const grid = buildNavGrid(COURTYARD, PLAYER_RADIUS);
const spawn = { x: 0, z: 12 };

/** Seeded numbers for repeatable draws. */
function seeded(seed: number) {
  let a = seed;
  return () => {
    a = (a * 1664525 + 1013904223) % 4294967296;
    return a / 4294967296;
  };
}

describe('the lotus lake', () => {
  it('every fishing spot and the board can be walked to through the lotus gate', () => {
    expect(FISHING_SPOTS).toHaveLength(4);
    for (const thing of [...FISHING_SPOTS, ...FISH_BOARDS]) {
      const path = findPath(grid, spawn, approachPoint(thing, spawn));
      expect(path, thing.id).not.toBeNull();
      const end = path?.at(-1) ?? spawn;
      expect(inReach(end, thing, 0.2), thing.id).toBe(true);
      // Into the lake area only through the gate (x = −20.3, z between −2.6 and 0.6).
      const crossing = path?.find((p, i) => i > 0 && p.x < -20.3 && (path[i - 1]?.x ?? 0) >= -20.3);
      if (crossing) expect(crossing.z > -2.6 && crossing.z < 0.6).toBe(true);
    }
  });

  it('spots stand on dry ground and cast out over open water', () => {
    for (const spot of FISHING_SPOTS) {
      expect(isFree(spot, PLAYER_RADIUS, COURTYARD), spot.id).toBe(true);
      const bobber = bobberAt(spot);
      expect(distanceToLake(bobber), spot.id).toBe(0);
      expect(nearWater(spot)).toBe(true);
    }
  });

  it('the pier is walkable out to its end', () => {
    const end = { x: LAKE.x + LAKE.w / 2 - LAKE.pier.length + 0.6, z: LAKE.pier.z };
    expect(isFree(end, PLAYER_RADIUS, COURTYARD)).toBe(true);
    expect(isFree({ x: end.x - 1.2, z: end.z }, PLAYER_RADIUS, COURTYARD)).toBe(false);
    expect(isFree({ x: end.x + 2, z: end.z - 1.2 }, PLAYER_RADIUS, COURTYARD)).toBe(false);
  });

  it('common fish are common and the golden carp is rare; weights stay in range', () => {
    const random = seeded(7);
    const counts = Object.fromEntries(FISH_KINDS.map((k) => [k, 0])) as Record<string, number>;
    for (let i = 0; i < 20_000; i++) {
      const kind = pickFish(random);
      counts[kind] = (counts[kind] ?? 0) + 1;
      const g = weighFish(kind, random);
      expect(g).toBeGreaterThanOrEqual(FISH_INFO[kind].minG);
      expect(g).toBeLessThanOrEqual(FISH_INFO[kind].maxG);
    }
    expect(counts.ro).toBeGreaterThan(4000);
    expect(counts.chepVang).toBeGreaterThan(20);
    expect(counts.chepVang).toBeLessThan(200);
  });

  it('formats weights', () => {
    expect(formatWeight(450)).toBe('450 g');
    expect(formatWeight(2340)).toBe('2,3 kg');
    expect(formatWeight(2340, 'en')).toBe('2.3 kg');
    expect(formatWeight(12_400)).toBe('12 kg');
  });
});
