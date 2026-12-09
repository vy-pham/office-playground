import {
  distanceToWater,
  FISH_FOOD,
  FISH_FOOD_SACKS,
  NESTS,
  type PlayerView,
  SEATS,
  SEEDS,
  STICK_SPOTS,
} from '@playground/shared';
import { beforeEach, describe, expect, it } from 'vitest';
import { AnimalSim } from '../realtime/animals';

/** Deterministic randomness and a clock the test moves. */
function seeded(seed: number) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

let clock: number;
let seats: Map<string, string>;
let sim: AnimalSim;

const person = (id: string, x: number, z: number, facing = 0): PlayerView => ({
  id,
  name: id,
  character: null,
  x,
  z,
  facing,
  speed: 0,
  seat: null,
  holding: null,
  cup: null,
  fishing: null,
  status: { kind: 'working', note: null, until: null },
  away: false,
  voice: 'off',
  tz: null,
});

/** Runs the simulation for `seconds` of game time, ten ticks a second. */
function run(players: PlayerView[], seconds: number, until?: () => boolean) {
  for (let i = 0; i < seconds * 10; i++) {
    clock += 100;
    sim.tick({ players });
    if (until?.()) return true;
  }
  return false;
}

const animal = (id: string) => {
  const a = sim.animals.find((x) => x.spec.id === id);
  if (!a) throw new Error(id);
  return a;
};
const dist = (a: { x: number; z: number }, b: { x: number; z: number }) =>
  Math.hypot(a.x - b.x, a.z - b.z);

beforeEach(() => {
  clock = 1_000_000;
  seats = new Map();
  sim = new AnimalSim(() => clock, seeded(7), seats);
});

describe('dog', () => {
  it('runs over to the nearest person and stays close', () => {
    const me = person('p1', -2, 15);
    expect(run([me], 15, () => dist(animal('dog:0'), me) < 2.4)).toBe(true);
  });

  it('fetches a thrown stick and brings it back to the thrower', () => {
    const spot = STICK_SPOTS[0] as { x: number; z: number };
    const me = person('p1', spot.x + 0.5, spot.z, Math.PI / 2);
    expect(sim.pickStick(me, 'stick:0')).toBeNull();
    expect(me.holding).toBe('stick:0');

    const thrown = sim.throwStick(me);
    expect(typeof thrown).toBe('object');
    expect(me.holding).toBeNull();
    const stick = sim.sticks.get('stick:0');
    expect(dist(stick ?? me, me)).toBeGreaterThan(3);

    // The dog gets it, carries it back and drops it at our feet.
    expect(run([me], 30, () => stick?.heldBy === 'dog:0')).toBe(true);
    expect(run([me], 30, () => stick?.heldBy === null)).toBe(true);
    expect(dist(stick ?? { x: 99, z: 99 }, me)).toBeLessThan(2);
    expect(animal('dog:0').state).toBe('happy');
  });

  it('can be petted', () => {
    const dog = animal('dog:0');
    const me = person('p1', dog.x + 1, dog.z);
    expect(sim.petDog(me, 'dog:0')).toBeNull();
    run([me], 0.2);
    expect(dog.state).toBe('happy');
    expect(sim.petDog(person('far', dog.x + 9, dog.z), 'dog:0')).toBe('TOO_FAR');
  });
});

describe('cats', () => {
  /** Waits until some cat has curled up on a seat (nobody around). */
  const catOnSeat = () => {
    expect(run([], 600, () => [...seats.values()].some((v) => v.startsWith('cat:')))).toBe(true);
    const [seatId, catId] = [...seats.entries()].find(([, v]) => v.startsWith('cat:')) as [
      string,
      string,
    ];
    return { seat: SEATS.find((s) => s.id === seatId) as (typeof SEATS)[number], catId };
  };

  it('nap on free seats', () => {
    const { catId } = catOnSeat();
    expect(animal(catId).state).toBe('lie');
  });

  it('can be picked up off a seat, carried, and put down elsewhere', () => {
    const { seat, catId } = catOnSeat();
    const me = person('p1', seat.x + seat.normal.x * 0.8, seat.z + seat.normal.z * 0.8);
    expect(sim.pickCat(me, catId)).toBeNull();
    expect(seats.has(seat.id)).toBe(false);
    expect(me.holding).toBe(catId);

    me.x += 3;
    run([me], 0.3);
    expect(animal(catId)).toMatchObject({ state: 'carried', link: 'p1', x: me.x, z: me.z });

    expect(sim.putCat(me)).toBeNull();
    expect(me.holding).toBeNull();
    run([me], 0.2);
    expect(animal(catId).state).not.toBe('carried');
  });

  it('run off when shooed and keep away from seats for a while', () => {
    const { seat, catId } = catOnSeat();
    const me = person('p1', seat.x + seat.normal.x * 0.8, seat.z + seat.normal.z * 0.8);
    const cat = animal(catId);
    expect(sim.shooCat(me, catId)).toBeNull();
    expect(seats.has(seat.id)).toBe(false);
    run([me], 3);
    expect(dist(cat, me)).toBeGreaterThan(3);
    run([me], 15);
    expect([...seats.values()]).not.toContain(catId);
  });

  it('wriggle free after being carried a long time, leaving the arms empty', () => {
    const cat = animal('cat:1');
    const me = person('p1', cat.x + 0.8, cat.z);
    expect(sim.pickCat(me, 'cat:1')).toBeNull();
    // The tick that lets it go reports whose hands changed, so everyone is told.
    let reported: PlayerView[] = [];
    for (let i = 0; i < 350 && reported.length === 0; i++) {
      clock += 100;
      reported = sim.tick({ players: [me] }).players;
    }
    expect(reported).toEqual([me]);
    expect(me.holding).toBeNull();
    expect(cat.state).not.toBe('carried');
    // And the person can pick something else up straight away.
    const stick = STICK_SPOTS[0] as { x: number; z: number };
    Object.assign(me, { x: stick.x + 0.5, z: stick.z });
    expect(sim.pickStick(me, 'stick:0')).toBeNull();
  });
});

describe('fish food', () => {
  it('is taken from the sack and thrown onto the water from the edge of the pond', () => {
    const sack = FISH_FOOD_SACKS[0] as { x: number; z: number };
    const me = person('p1', sack.x + 0.8, sack.z + 0.3, Math.PI);
    expect(sim.takeFishFood(me, 'fishfood:0')).toBeNull();
    expect(me.holding).toBe(FISH_FOOD);

    // Too far from the water: refused, still in hand.
    const away = { ...me, z: me.z + 5 };
    expect(sim.throwFishFood(away)).toBe('TOO_FAR');

    const feed = sim.throwFishFood(me);
    if (typeof feed === 'string') throw new Error(feed);
    expect(feed.kind).toBe('fish');
    expect(distanceToWater(feed)).toBe(0);
    expect(me.holding).toBeNull();
  });

  it('does not bring the birds down to the water', () => {
    const sack = FISH_FOOD_SACKS[0] as { x: number; z: number };
    const me = person('p1', sack.x + 0.8, sack.z + 0.3, Math.PI);
    sim.takeFishFood(me, 'fishfood:0');
    const feed = sim.throwFishFood(me);
    if (typeof feed === 'string') throw new Error(feed);
    run([], 10);
    const birds = sim.animals.filter((a) => a.spec.kind === 'bird');
    expect(birds.some((b) => dist(b, feed) < 1)).toBe(false);
  });
});

describe('birds', () => {
  it('come down to peck at seed scattered from the nest, then leave when it is gone', () => {
    const nest = NESTS[0] as { x: number; z: number };
    const me = person('p1', nest.x + 0.9, nest.z, -Math.PI / 2);
    expect(sim.takeSeeds(person('far', 0, 0), 'nest:0')).toBe('TOO_FAR');
    expect(sim.takeSeeds(me, 'nest:0')).toBeNull();
    expect(me.holding).toBe(SEEDS);
    expect(sim.takeSeeds(me, 'nest:0')).toBe('HANDS_FULL');

    const feed = sim.throwSeeds(me);
    if (typeof feed === 'string') throw new Error(feed);
    expect(me.holding).toBeNull();
    expect(dist(feed, me)).toBeGreaterThan(1.5);

    const birds = sim.animals.filter((a) => a.spec.kind === 'bird');
    const eating = () => birds.filter((b) => b.state === 'peck' && dist(b, feed) < 1).length;
    expect(run([me], 15, () => eating() >= 3)).toBe(true);
    // Brave while eating: someone standing a couple of metres away does not scare them.
    run([{ ...me, speed: 0 }], 3);
    expect(eating()).toBeGreaterThanOrEqual(3);
    // After it is eaten up they go back to their perches.
    run([], 40);
    expect(eating()).toBe(0);
    expect(sim.feeds.size).toBe(0);
  });

  it('fly off when someone walks up, and land somewhere else', () => {
    const bird = animal('bird:0');
    const perch = { x: bird.x, z: bird.z };
    const walker = { ...person('p1', perch.x + 1, perch.z), speed: 3 };
    run([walker], 0.2);
    expect(bird.state).toBe('fly');
    expect(run([], 20, () => bird.state !== 'fly')).toBe(true);
    expect(dist(bird, perch)).toBeGreaterThan(3);
  });

  it('never perch on a seat someone is sitting on', () => {
    for (const s of SEATS) seats.set(s.id, 'someone');
    run([], 300);
    for (const b of sim.animals.filter((a) => a.spec.kind === 'bird')) {
      expect(b.perch?.seat).toBeUndefined();
    }
  });
});

describe('ducks and the tea house cat', () => {
  it('swim round the pier to bread thrown on the other side, and dabble at it', () => {
    sim = new AnimalSim(() => clock, seeded(3), seats, 'lake');
    expect(sim.animals.map((a) => a.spec.id)).toEqual(['duck:0', 'duck:1', 'duck:2']);
    const me = { ...person('p1', -23.3, 2.4, -Math.PI / 2), holding: 'bread' };
    const bread = sim.throwBread(me);
    if (typeof bread === 'string') throw new Error(bread);
    expect(bread.kind).toBe('ducks');
    expect(me.holding).toBeNull();
    const ducks = sim.animals;
    expect(run([], 18, () => ducks.every((d) => d.state === 'peck'))).toBe(true);
    for (const d of ducks) expect(dist(d, bread)).toBeLessThan(0.6);
  });

  it('bread is only for throwing from near the water', () => {
    sim = new AnimalSim(() => clock, seeded(3), seats, 'lake');
    const me = { ...person('p1', -22, 9.5), holding: 'bread' };
    expect(sim.throwBread(me)).toBe('TOO_FAR');
  });

  it('the tea house cat naps on the benches at the table, not in the courtyard', () => {
    sim = new AnimalSim(() => clock, seeded(5), seats, 'tea');
    expect(sim.animals.map((a) => a.spec.id)).toEqual(['cat:2']);
    expect(run([], 600, () => [...seats.values()].includes('cat:2'))).toBe(true);
    const seat = [...seats.entries()].find(([, v]) => v === 'cat:2')?.[0];
    expect(SEATS.find((s) => s.id === seat)?.fixed).toBe(true);
  });
});
