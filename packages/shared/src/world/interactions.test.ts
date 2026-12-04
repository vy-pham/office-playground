import { describe, expect, it } from 'vitest';
import { isFree } from './collision';
import { COURTYARD, PLAYER_RADIUS, TEA_AREA } from './courtyard';
import {
  appleThing,
  approachPoint,
  COFFEE_BARS,
  FISH_FOOD_SACKS,
  inReach,
  LANTERNS,
  NESTS,
  nearestInteractable,
  SEATS,
  seatPose,
  standPoint,
  TEA_STOVES,
  TEA_TABLES,
  TREES,
} from './interactions';
import { buildNavGrid, findPath } from './pathfinding';

const grid = buildNavGrid(COURTYARD, PLAYER_RADIUS);
const spawn = { x: 0, z: 12 };

describe('interactions', () => {
  it('has two seats per bench, every lantern, and the trees inside the walls', () => {
    // Four benches in the yard, two at the tea table, one by the lake.
    expect(SEATS).toHaveLength(14);
    expect(LANTERNS).toHaveLength(12);
    expect(TREES).toHaveLength(10);
  });

  it('every seat can be sat on from both sides and left onto free ground', () => {
    for (const seat of SEATS) {
      for (const side of [1, -1]) {
        const from = { x: seat.x + seat.normal.x * side * 2, z: seat.z + seat.normal.z * side * 2 };
        const pose = seatPose(seat, from);
        if (!isFree(pose.stand, PLAYER_RADIUS, COURTYARD)) continue; // that side is blocked
        expect(inReach(pose.stand, seat)).toBe(true);
        const back = standPoint(seat, pose.facing);
        expect(back.x).toBeCloseTo(pose.stand.x);
        expect(back.z).toBeCloseTo(pose.stand.z);
      }
      // At least one side must work.
      const usable = [1, -1].some((side) =>
        isFree(
          seatPose(seat, { x: seat.x + seat.normal.x * side, z: seat.z + seat.normal.z * side })
            .stand,
          PLAYER_RADIUS,
          COURTYARD,
        ),
      );
      expect(usable, seat.id).toBe(true);
    }
  });

  it('every lantern, tree and nest can be walked up to from the spawn, ending within reach', () => {
    for (const thing of [...LANTERNS, ...TREES, ...NESTS, ...FISH_FOOD_SACKS]) {
      const path = findPath(grid, spawn, approachPoint(thing, spawn));
      expect(path, thing.id).not.toBeNull();
      const end = path?.at(-1) ?? spawn;
      expect(inReach(end, thing, 0.2), thing.id).toBe(true);
    }
  });

  it('walks through the tea gate to the stove, the coffee bar and the table', () => {
    for (const thing of [...TEA_STOVES, ...COFFEE_BARS, ...TEA_TABLES]) {
      const path = findPath(grid, spawn, approachPoint(thing, spawn));
      expect(path, thing.id).not.toBeNull();
      const end = path?.at(-1) ?? spawn;
      expect(inReach(end, thing, 0.2), thing.id).toBe(true);
      // Through the tea gate, not over the wall.
      expect(path?.some((p) => p.z < -19 && Math.abs(p.x + 12) > 2.5 && p.z > -21.5)).toBe(false);
    }
  });

  it('the forest around the clearing is closed: no way to the study gate or beyond', () => {
    // Routes to closed-off places stop short at the nearest walkable spot.
    for (const target of [
      { x: 12, z: -24 },
      { x: 0, z: -26 },
    ]) {
      const end = findPath(grid, spawn, target)?.at(-1);
      expect(!end || Math.hypot(end.x - target.x, end.z - target.z) > 2).toBe(true);
    }
    expect(isFree({ x: -12, z: -24 }, PLAYER_RADIUS, COURTYARD)).toBe(true);
  });

  it('people at the tea table sit facing it and get up behind their bench', () => {
    const table = TEA_TABLES[0];
    if (!table) throw new Error('no tea table');
    const atTable = SEATS.filter((s) => s.fixed);
    expect(atTable).toHaveLength(4);
    for (const seat of atTable) {
      expect(seat.z > TEA_AREA.minZ && seat.z < TEA_AREA.maxZ).toBe(true);
      // Whichever side you come from, you face the table.
      for (const side of [1, -1]) {
        const pose = seatPose(seat, { x: seat.x, z: seat.z + side * 2 });
        const toTable = Math.atan2(table.x - seat.x, table.z - seat.z);
        expect(Math.cos(pose.facing - toTable)).toBeGreaterThan(0.8);
        // Getting up puts you behind the bench, away from the table, on free ground.
        expect(Math.abs(pose.stand.z - table.z)).toBeGreaterThan(Math.abs(seat.z - table.z));
        expect(isFree(pose.stand, PLAYER_RADIUS, COURTYARD), seat.id).toBe(true);
        expect(findPath(grid, spawn, pose.stand), seat.id).not.toBeNull();
      }
      // The teapot can be reached from the seat.
      expect(inReach(seatPose(seat, seat).stand, table) || inReach(seat, table)).toBe(true);
      expect(inReach(seat, table)).toBe(true);
    }
  });

  it('picks the nearest thing in reach, preferring an apple at the foot of a tree', () => {
    const tree = TREES[0];
    if (!tree) throw new Error('no trees');
    const near = { x: tree.x + tree.r + 0.6, z: tree.z };
    expect(nearestInteractable(near)?.id).toBe(tree.id);
    const apple = appleThing({ id: 'apple:1', tree: tree.id, x: near.x + 0.3, z: near.z });
    expect(nearestInteractable(near, [apple])?.id).toBe('apple:1');
    expect(nearestInteractable({ x: 0, z: 12 })).toBeNull();
  });
});
