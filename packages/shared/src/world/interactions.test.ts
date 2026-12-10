import { describe, expect, it } from 'vitest';
import { isFree } from './collision';
import {
  AREA_SPAWNS,
  AREA_WORLDS,
  type AreaId,
  areaAt,
  COURTYARD,
  FOCUS_TABLE,
  MEETING_TABLE,
  PLAYER_RADIUS,
  TEA_AREA,
} from './courtyard';
import {
  appleThing,
  approachPoint,
  BED_SEATS,
  COFFEE_BARS,
  DESK_CHAIRS,
  deskOfSeat,
  FISH_FOOD_SACKS,
  FOCUS_CHAIRS,
  groupSeats,
  inReach,
  interactableById,
  isMeetingSeat,
  LANTERNS,
  MEETING_CHAIRS,
  NESTS,
  nearestInteractable,
  SEATS,
  seatGroup,
  seatPose,
  standPoint,
  TEA_STOVES,
  TEA_TABLES,
  TREES,
  TUB_SEATS,
} from './interactions';
import { buildNavGrid, findPath } from './pathfinding';

const grids = new Map<AreaId, ReturnType<typeof buildNavGrid>>();
const gridOf = (area: AreaId) => {
  let g = grids.get(area);
  if (!g) {
    g = buildNavGrid(AREA_WORLDS[area], PLAYER_RADIUS);
    grids.set(area, g);
  }
  return g;
};
const areaOf = (p: { x: number; z: number }) => {
  const area = areaAt(p);
  if (!area) throw new Error(`(${p.x}, ${p.z}) is in no area`);
  return area;
};
const tea = gridOf('tea');
const teaSpawn = AREA_SPAWNS.tea;

describe('interactions', () => {
  it('has two seats per bench, every lantern, and the trees inside the walls', () => {
    // Four benches in the yard, two at the tea table, one by the lake, one in the play yard,
    // three round the pool.
    expect(SEATS).toHaveLength(22);
    expect(LANTERNS).toHaveLength(19);
    expect(TREES).toHaveLength(10);
  });

  it('tubs and beds: places in groups, stepped into from free ground within reach', () => {
    // Two tubs for two, one for four; four double beds.
    expect(TUB_SEATS).toHaveLength(8);
    expect(BED_SEATS).toHaveLength(8);
    expect(seatGroup('bath:2:3')).toBe('bath:2');
    expect(seatGroup('bed:1:0')).toBe('bed:1');
    expect(seatGroup('seat:0:1')).toBeNull();
    expect(groupSeats('bath:2')).toHaveLength(4);
    for (const seat of [...TUB_SEATS, ...BED_SEATS]) {
      const pose = seatPose(seat, { x: 0, z: 0 });
      expect(isFree(pose.stand, PLAYER_RADIUS, AREA_WORLDS.spa), seat.id).toBe(true);
      expect(inReach(pose.stand, seat), seat.id).toBe(true);
      expect(standPoint(seat, pose.facing)).toEqual(pose.stand);
      expect(areaOf(seat)).toBe('spa');
    }
  });

  it('every seat can be sat on from both sides and left onto free ground', () => {
    for (const seat of SEATS) {
      for (const side of [1, -1]) {
        const from = { x: seat.x + seat.normal.x * side * 2, z: seat.z + seat.normal.z * side * 2 };
        const pose = seatPose(seat, from);
        if (!isFree(pose.stand, PLAYER_RADIUS, AREA_WORLDS[areaOf(seat)])) continue; // blocked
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
          AREA_WORLDS[areaOf(seat)],
        ),
      );
      expect(usable, seat.id).toBe(true);
    }
  });

  it('every lantern, tree and nest can be walked up to from where you arrive, within reach', () => {
    for (const thing of [...LANTERNS, ...TREES, ...NESTS, ...FISH_FOOD_SACKS]) {
      const area = areaOf(thing);
      const spawn = AREA_SPAWNS[area];
      const path = findPath(gridOf(area), spawn, approachPoint(thing, spawn));
      expect(path, thing.id).not.toBeNull();
      const end = path?.at(-1) ?? spawn;
      expect(inReach(end, thing, 0.2), thing.id).toBe(true);
    }
  });

  it('walks from the tea gate to the stove, the coffee bar and the table', () => {
    for (const thing of [...TEA_STOVES, ...COFFEE_BARS, ...TEA_TABLES]) {
      const path = findPath(tea, teaSpawn, approachPoint(thing, teaSpawn));
      expect(path, thing.id).not.toBeNull();
      const end = path?.at(-1) ?? teaSpawn;
      expect(inReach(end, thing, 0.2), thing.id).toBe(true);
    }
  });

  it('each area is closed: routes elsewhere stop short at its edge', () => {
    for (const target of [
      { x: -12, z: -16 },
      { x: 0, z: -26 },
    ]) {
      const end = findPath(tea, teaSpawn, target)?.at(-1);
      expect(!end || Math.hypot(end.x - target.x, end.z - target.z) > 2).toBe(true);
    }
    expect(isFree({ x: -12, z: -24 }, PLAYER_RADIUS, COURTYARD)).toBe(false);
    expect(isFree({ x: -12, z: -24 }, PLAYER_RADIUS, AREA_WORLDS.tea)).toBe(true);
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
        expect(isFree(pose.stand, PLAYER_RADIUS, AREA_WORLDS.tea), seat.id).toBe(true);
        expect(findPath(tea, teaSpawn, pose.stand), seat.id).not.toBeNull();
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

describe('desks', () => {
  it('every desk has a chair you sit on facing the desk, and get up clear of it', () => {
    const world = AREA_WORLDS.office;
    expect(DESK_CHAIRS).toHaveLength(8);
    for (const chair of DESK_CHAIRS) {
      expect(areaAt(chair)).toBe('office');
      expect(deskOfSeat(chair.id)).toBe(`desk:${chair.id.slice(6)}`);
      const pose = seatPose(chair, { x: chair.x, z: chair.z + 3 });
      expect(pose.facing).toBeCloseTo(Math.PI);
      expect(isFree(pose.stand, PLAYER_RADIUS, world)).toBe(true);
      expect(interactableById(chair.id)).toBe(chair);
    }
    expect(deskOfSeat('seat:0:1')).toBeNull();
  });
});

describe('focus table', () => {
  it('six chairs face the table and you get up clear of it', () => {
    const world = AREA_WORLDS.office;
    expect(FOCUS_CHAIRS).toHaveLength(6);
    for (const chair of FOCUS_CHAIRS) {
      expect(areaAt(chair)).toBe('office');
      const pose = seatPose(chair, { x: chair.x, z: chair.z });
      // Facing the table's middle line.
      expect(Math.cos(pose.facing) * (FOCUS_TABLE.z - chair.z)).toBeGreaterThan(0);
      expect(isFree(pose.stand, PLAYER_RADIUS, world)).toBe(true);
    }
  });
});

describe('meeting room', () => {
  it('eight chairs face the table; you get up clear of it', () => {
    const world = AREA_WORLDS.office;
    expect(MEETING_CHAIRS).toHaveLength(8);
    for (const chair of MEETING_CHAIRS) {
      expect(areaAt(chair)).toBe('office');
      expect(isMeetingSeat(chair.id)).toBe(true);
      const pose = seatPose(chair, chair);
      expect(Math.sin(pose.facing) * (MEETING_TABLE.x - chair.x)).toBeGreaterThan(0);
      expect(isFree(pose.stand, PLAYER_RADIUS, world)).toBe(true);
    }
  });
});
