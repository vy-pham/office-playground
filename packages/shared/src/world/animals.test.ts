import { describe, expect, it } from 'vitest';
import { ANIMALS, clampToLakeWater, LAKE_PIER, onLakeWater, PERCHES, STICK_SPOTS } from './animals';
import { isFree } from './collision';
import { AREA_WORLDS, areaAt, COURTYARD, PLAYER_RADIUS } from './courtyard';
import { buildNavGrid, findPath } from './pathfinding';

const grid = buildNavGrid(COURTYARD, PLAYER_RADIUS);
const spawn = { x: 0, z: 12 };

describe('animals', () => {
  it('dogs and cats start somewhere they can walk from', () => {
    for (const a of ANIMALS.filter((a) => a.kind === 'dog' || a.kind === 'cat')) {
      expect(areaAt(a), a.id).toBe(a.area);
      expect(isFree(a, PLAYER_RADIUS, AREA_WORLDS[a.area]), a.id).toBe(true);
    }
  });

  it('ducks start on open water, and food over the pier lands beside it', () => {
    for (const a of ANIMALS.filter((a) => a.kind === 'duck')) {
      expect(a.area).toBe('lake');
      expect(onLakeWater(a), a.id).toBe(true);
    }
    const onPier = { x: (LAKE_PIER.minX + LAKE_PIER.maxX) / 2, z: LAKE_PIER.maxZ - 0.2 };
    expect(onLakeWater(onPier)).toBe(false);
    expect(onLakeWater(clampToLakeWater(onPier))).toBe(true);
  });

  it('sticks lie where people can walk to them', () => {
    for (const s of STICK_SPOTS) {
      expect(isFree(s, PLAYER_RADIUS, COURTYARD)).toBe(true);
      expect(findPath(grid, spawn, s)).not.toBeNull();
    }
  });

  it('has perches on seats, lanterns, the railing and the ground, all distinct', () => {
    const kinds = new Set(PERCHES.map((p) => p.id.split(':')[1]));
    expect([...kinds].sort()).toEqual(['ground', 'lantern', 'nest', 'rail', 'seat']);
    expect(new Set(PERCHES.map((p) => p.id)).size).toBe(PERCHES.length);
    for (const p of PERCHES.filter((p) => p.y === 0)) {
      expect(isFree(p, PLAYER_RADIUS, COURTYARD), p.id).toBe(true);
    }
    // More perches than birds, so they can always find somewhere to go.
    expect(PERCHES.length).toBeGreaterThan(ANIMALS.filter((a) => a.kind === 'bird').length * 3);
  });
});
