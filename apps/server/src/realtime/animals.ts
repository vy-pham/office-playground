import {
  type ActionError,
  type AnimalSpec,
  type AnimalState,
  type AnimalTuple,
  AREA_WORLDS,
  type AreaId,
  animalsIn,
  areaAt,
  BREAD,
  buildNavGrid,
  type CollisionWorld,
  clampToLakeWater,
  clampToWater,
  distanceToLakeWater,
  distanceToWater,
  type FeedView,
  FISH_FOOD,
  findPath,
  type Interactable,
  inReach,
  interactableById,
  isFree,
  LAKE_PIER,
  type NavGrid,
  nearestWalkable,
  onLakeWater,
  PERCHES,
  type Perch,
  PLAYER_RADIUS,
  type PlayerView,
  SEATS,
  SEEDS,
  type SeatSpot,
  STICK_SPOTS,
  type StickView,
  seatPose,
  standPoint,
  type Vec2,
} from '@playground/shared';

/** Positions lag a little behind the client; allow this much extra reach (m). */
const REACH_SLACK = 0.8;

const DOG = { walk: 2.2, run: 5.2, followRange: 10, keepAway: 1.5 };
const CAT = { walk: 0.9, run: 3.6 };
const BIRD = { speed: 6, scareRadius: 2.2 };
const DUCK = { paddle: 0.45, hurry: 0.95, gap: 0.55 };
/** A carried cat wriggles free after this long. */
const CARRY_MS = 30_000;
/** How far a stick flies. */
const THROW_DISTANCE = 6.5;
/** A thrown stick is in the air this long. */
const STICK_FLIGHT_MS = 700;
/** Scattered food lasts this long, and at most this many patches of each kind at once. */
const FEED_MS: Record<FeedView['kind'], number> = {
  birds: 25_000,
  fish: 20_000,
  tank: 12_000,
  ducks: 20_000,
};
const MAX_FEEDS = 3;
/** Fish food can be thrown from this close to the water, and lands this far out. */
const POND_THROW_REACH = 2.5;
const POND_THROW_DISTANCE = 2.2;
/** How far ahead seed is scattered. */
const SCATTER_DISTANCE = 3;
/** Bread can be tossed from this close to the lake, and lands this far out. */
const LAKE_THROW_REACH = 2.5;
const LAKE_THROW_DISTANCE = 2.5;

/** One walking grid per area, built on first use (the layout never changes). */
const grids = new Map<AreaId, NavGrid>();
const gridOf = (area: AreaId) => {
  let grid = grids.get(area);
  if (!grid) {
    grid = buildNavGrid(AREA_WORLDS[area], PLAYER_RADIUS);
    grids.set(area, grid);
  }
  return grid;
};

const round = (n: number) => Math.round(n * 100) / 100;
const dist = (a: Vec2, b: Vec2) => Math.hypot(a.x - b.x, a.z - b.z);

interface Stick extends StickView {
  /** In the air until then (dogs wait for it to land). */
  landsAt: number;
}

interface Animal {
  spec: AnimalSpec;
  x: number;
  y: number;
  z: number;
  facing: number;
  state: AnimalState;
  link: string;
  /** Walking route and speed. */
  path: Vec2[];
  speed: number;
  /** What it is up to, and until when. */
  task: string;
  until: number;
  /** Dog: the stick it is after or carrying, and who threw it. */
  stick: string | null;
  fetchFor: string | null;
  repathAt: number;
  /** Cat: no seats before this time (after being shooed or put down). */
  seatsAfter: number;
  /** Bird: where it sits or is flying to, and the flight. */
  perch: Perch | null;
  flight: { from: { x: number; y: number; z: number }; start: number; duration: number } | null;
  /** The last tuple sent, to send only changes. */
  sent: string;
}

export interface SimContext {
  players: PlayerView[];
}

/**
 * The animals of one area (and, in the courtyard, the sticks), simulated on the server ten
 * times a second while someone is there. Seats are shared with people: a cat lying on one
 * holds it in the same map (`seat id → occupant id`).
 */
export class AnimalSim {
  readonly animals: Animal[];
  private readonly world: CollisionWorld;
  private readonly grid: () => NavGrid;
  /** The seats of this area (cats nap on them). */
  private readonly areaSeats: SeatSpot[];
  readonly sticks = new Map<string, Stick>();
  readonly feeds = new Map<string, FeedView & { until: number }>();
  private feedSeq = 0;
  /** People whose hands changed during a tick (a cat wriggled free). */
  private handsChanged: PlayerView[] = [];
  private last: number;

  constructor(
    private readonly now: () => number,
    private readonly random: () => number,
    private readonly seats: Map<string, string>,
    readonly area: AreaId = 'courtyard',
  ) {
    this.last = now();
    this.world = AREA_WORLDS[area];
    this.grid = () => gridOf(area);
    this.areaSeats = SEATS.filter((s) => areaAt(s) === area);
    STICK_SPOTS.forEach((s, i) => {
      if (areaAt(s) !== area) return;
      this.sticks.set(`stick:${i}`, { id: `stick:${i}`, x: s.x, z: s.z, heldBy: null, landsAt: 0 });
    });
    const perches = [...PERCHES].filter((p) => !p.seat).sort(() => random() - 0.5);
    this.animals = animalsIn(area).map((spec) => {
      const a: Animal = {
        spec,
        x: spec.x,
        y: 0,
        z: spec.z,
        facing: random() * Math.PI * 2,
        state: 'idle',
        link: '',
        path: [],
        speed: 0,
        task: 'wander',
        until: this.now() + random() * 3000,
        stick: null,
        fetchFor: null,
        repathAt: 0,
        seatsAfter: 0,
        perch: null,
        flight: null,
        sent: '',
      };
      if (spec.kind === 'bird') this.land(a, perches.pop() ?? (PERCHES[0] as Perch));
      return a;
    });
  }

  // ── State out ────────────────────────────────────────────────────────────────

  private tuple(a: Animal): AnimalTuple {
    return [a.spec.id, round(a.x), round(a.y), round(a.z), round(a.facing), a.state, a.link];
  }

  /** Every animal (for a welcome). */
  all(): AnimalTuple[] {
    return this.animals.map((a) => this.tuple(a));
  }

  feedViews(): FeedView[] {
    return [...this.feeds.values()].map(({ until: _, ...f }) => f);
  }

  stickViews(): StickView[] {
    return [...this.sticks.values()].map(({ landsAt: _, ...s }) => s);
  }

  /** Something usable by id (a stick on the ground, the dog, a cat not in anyone's arms). */
  thing(id: string): Interactable | null {
    const stick = this.sticks.get(id);
    if (stick) return { id, kind: 'stick', x: stick.x, z: stick.z, r: 0 };
    const a = this.animals.find((x) => x.spec.id === id);
    if (!a || (a.spec.kind !== 'dog' && a.spec.kind !== 'cat')) return null;
    return { id, kind: a.spec.kind, x: a.x, z: a.z, r: 0 };
  }

  // ── Simulation ───────────────────────────────────────────────────────────────

  /**
   * Advances everything. Returns the animals that changed, whether sticks or birdseed
   * changed, and people whose hands were emptied (so their avatar can be updated).
   */
  tick(ctx: SimContext): {
    animals: AnimalTuple[];
    sticks: boolean;
    feeds: boolean;
    players: PlayerView[];
  } {
    const now = this.now();
    const dt = Math.min(0.25, (now - this.last) / 1000);
    this.last = now;
    let sticksChanged = false;
    let feedsChanged = false;
    for (const [id, f] of this.feeds) {
      if (now > f.until) {
        this.feeds.delete(id);
        feedsChanged = true;
      }
    }
    for (const a of this.animals) {
      if (a.spec.kind === 'dog') sticksChanged = this.dog(a, ctx, now, dt) || sticksChanged;
      else if (a.spec.kind === 'cat') this.cat(a, ctx, now, dt);
      else if (a.spec.kind === 'duck') this.duck(a, now, dt);
      else this.bird(a, ctx, now, dt);
    }
    const players = this.handsChanged;
    this.handsChanged = [];
    const changed: AnimalTuple[] = [];
    for (const a of this.animals) {
      const t = this.tuple(a);
      const key = t.join('|');
      if (key !== a.sent) {
        a.sent = key;
        changed.push(t);
      }
    }
    return { animals: changed, sticks: sticksChanged, feeds: feedsChanged, players };
  }

  /** Walks the current route; true once it has arrived (or has no route). */
  private step(a: Animal, dt: number): boolean {
    let budget = a.speed * dt;
    while (budget > 0 && a.path.length > 0) {
      const next = a.path[0] as Vec2;
      const d = dist(a, next);
      if (d > 0.01) a.facing = Math.atan2(next.x - a.x, next.z - a.z);
      if (d <= budget) {
        a.x = next.x;
        a.z = next.z;
        budget -= d;
        a.path.shift();
      } else {
        a.x += ((next.x - a.x) / d) * budget;
        a.z += ((next.z - a.z) / d) * budget;
        budget = 0;
      }
    }
    return a.path.length === 0;
  }

  private walkTo(a: Animal, to: Vec2, speed: number): boolean {
    const path = findPath(this.grid(), a, to);
    if (!path || path.length === 0) {
      a.path = [];
      return false;
    }
    a.path = path;
    a.speed = speed;
    return true;
  }

  private randomSpot(around: Vec2, radius: number): Vec2 | null {
    for (let i = 0; i < 10; i++) {
      const angle = this.random() * Math.PI * 2;
      const r = radius * (0.3 + this.random() * 0.7);
      const p = { x: around.x + Math.cos(angle) * r, z: around.z + Math.sin(angle) * r };
      if (isFree(p, PLAYER_RADIUS, this.world)) return p;
    }
    return null;
  }

  private nearestPlayer(a: Animal, players: PlayerView[], range: number) {
    let best: PlayerView | null = null;
    let bestD = range;
    for (const p of players) {
      const d = dist(a, p);
      if (d < bestD) {
        best = p;
        bestD = d;
      }
    }
    return best ? { player: best, d: bestD } : null;
  }

  /** The stick lands where it fell (in front of the dog's nose). */
  private dropStick(a: Animal) {
    const stick = a.stick ? this.sticks.get(a.stick) : undefined;
    a.stick = null;
    if (!stick) return;
    const front = { x: a.x + Math.sin(a.facing) * 0.45, z: a.z + Math.cos(a.facing) * 0.45 };
    const spot = isFree(front, 0.2, this.world) ? front : { x: a.x, z: a.z };
    Object.assign(stick, { x: round(spot.x), z: round(spot.z), heldBy: null });
  }

  /**
   * Dog: fetches thrown sticks back to the thrower, follows the nearest person, otherwise
   * wanders, sits, and now and then carries a stick around on its own.
   */
  private dog(a: Animal, ctx: SimContext, now: number, dt: number): boolean {
    const moving = (speed: number) => (speed >= DOG.run ? 'run' : 'walk');
    switch (a.task) {
      case 'fetch': {
        const stick = a.stick ? this.sticks.get(a.stick) : undefined;
        if (!stick || (stick.heldBy && stick.heldBy !== a.spec.id)) {
          a.task = 'wander';
          a.stick = null;
          return false;
        }
        if (now < stick.landsAt) {
          a.state = 'idle';
          a.facing = Math.atan2(stick.x - a.x, stick.z - a.z);
          return false;
        }
        if (a.path.length === 0 && dist(a, stick) > 0.5 && !this.walkTo(a, stick, DOG.run)) {
          a.task = 'wander';
          return false;
        }
        a.state = 'run';
        if (this.step(a, dt) || dist(a, stick) < 0.5) {
          stick.heldBy = a.spec.id;
          a.task = a.fetchFor ? 'return' : 'carry';
          a.until = now + 8000;
          a.path = [];
          return true;
        }
        return false;
      }
      case 'return': {
        const player = ctx.players.find((p) => p.id === a.fetchFor);
        if (!player) {
          a.task = 'carry';
          a.until = now + 5000;
          return false;
        }
        if (dist(a, player) < 1.3) {
          a.facing = Math.atan2(player.x - a.x, player.z - a.z);
          this.dropStick(a);
          a.path = [];
          a.fetchFor = null;
          a.task = 'happy';
          a.until = now + 2500;
          a.state = 'happy';
          return true;
        }
        if (now > a.repathAt || a.path.length === 0) {
          a.repathAt = now + 600;
          this.walkTo(a, player, DOG.run);
        }
        a.state = 'run';
        this.step(a, dt);
        return false;
      }
      case 'carry': {
        // Playing with a stick on its own: trot about, then drop it.
        if (now > a.until) {
          this.dropStick(a);
          a.task = 'wander';
          a.until = now + 2000;
          a.state = 'sit';
          return true;
        }
        if (a.path.length === 0) {
          const spot = this.randomSpot(a, 5);
          if (spot) this.walkTo(a, spot, DOG.walk);
        }
        a.state = a.path.length > 0 ? 'walk' : 'idle';
        this.step(a, dt);
        return false;
      }
      case 'happy': {
        a.state = 'happy';
        if (now > a.until) {
          a.task = 'wander';
          a.until = now + 1000;
        }
        return false;
      }
      default: {
        const near = this.nearestPlayer(a, ctx.players, DOG.followRange);
        if (near) {
          const { player, d } = near;
          if (d > DOG.keepAway + 0.8) {
            if (now > a.repathAt || a.path.length === 0) {
              a.repathAt = now + 500;
              const back = {
                x: player.x + ((a.x - player.x) / d) * DOG.keepAway,
                z: player.z + ((a.z - player.z) / d) * DOG.keepAway,
              };
              const target = nearestWalkable(this.grid(), back) ?? back;
              this.walkTo(a, target, d > 5 ? DOG.run : DOG.walk);
            }
            a.state = moving(a.speed);
            this.step(a, dt);
          } else {
            a.path = [];
            a.facing = Math.atan2(player.x - a.x, player.z - a.z);
            a.state = a.state === 'walk' || a.state === 'run' ? 'idle' : a.state;
            if (a.state === 'idle' && this.random() < dt / 1.5) a.state = 'sit';
          }
          return false;
        }
        // Alone: wander; sometimes pick up a stick lying nearby.
        if (a.path.length > 0) {
          a.state = 'walk';
          if (this.step(a, dt)) {
            a.until = now + 2000 + this.random() * 4000;
            a.state = this.random() < 0.5 ? 'sit' : 'idle';
          }
          return false;
        }
        if (now < a.until) return false;
        const stick = [...this.sticks.values()].find((s) => !s.heldBy && dist(a, s) < 5);
        if (stick && this.random() < 0.3) {
          a.task = 'fetch';
          a.stick = stick.id;
          a.fetchFor = null;
          this.walkTo(a, stick, DOG.walk);
          return false;
        }
        const spot = this.randomSpot(a, 7);
        if (spot) this.walkTo(a, spot, DOG.walk);
        a.until = now + 1000;
        return false;
      }
    }
  }

  /** Cat: ambles about and naps on free seats; can be carried, put down or shooed. */
  private cat(a: Animal, ctx: SimContext, now: number, dt: number) {
    switch (a.task) {
      case 'carried': {
        const carrier = ctx.players.find((p) => p.id === a.link);
        if (!carrier) {
          a.task = 'wander';
          a.link = '';
          a.state = 'idle';
          a.y = 0;
          return;
        }
        a.x = carrier.x;
        a.z = carrier.z;
        a.facing = carrier.facing;
        a.y = 0;
        a.state = 'carried';
        if (now > a.until) {
          // Wriggles free: the carrier's arms are empty again (and everyone must see that).
          this.release(a, carrier, 'escape');
          carrier.holding = null;
          this.handsChanged.push(carrier);
        }
        return;
      }
      case 'onSeat': {
        a.state = 'lie';
        if (now > a.until) {
          const seat = interactableById(a.link) as SeatSpot | undefined;
          this.seats.delete(a.link);
          // Lying across the seat: the side it faces is a quarter turn back.
          if (seat) Object.assign(a, standPoint(seat, a.facing - Math.PI / 2));
          a.link = '';
          a.y = 0;
          a.task = 'wander';
          a.until = now + 3000;
          a.seatsAfter = now + 20_000;
          a.state = 'idle';
        }
        return;
      }
      case 'toSeat': {
        const seatId = a.link;
        if (this.seats.has(seatId)) {
          a.task = 'wander';
          a.link = '';
          a.path = [];
          return;
        }
        a.state = 'walk';
        if (this.step(a, dt)) {
          const seat = interactableById(seatId) as SeatSpot | undefined;
          if (!seat || this.seats.has(seatId) || dist(a, seatPose(seat, a).stand) > 0.6) {
            a.task = 'wander';
            a.link = '';
            return;
          }
          // Hop up and curl up.
          this.seats.set(seatId, a.spec.id);
          const pose = seatPose(seat, a);
          Object.assign(a, { x: pose.x, z: pose.z, facing: pose.facing + Math.PI / 2, y: 0.49 });
          a.task = 'onSeat';
          a.until = now + 40_000 + this.random() * 80_000;
          a.state = 'lie';
        } else a.link = seatId;
        return;
      }
      case 'flee': {
        a.state = 'run';
        if (this.step(a, dt)) {
          a.task = 'wander';
          a.until = now + 3000;
          a.state = 'sit';
        }
        return;
      }
      default: {
        if (a.path.length > 0) {
          a.state = 'walk';
          if (this.step(a, dt)) {
            a.until = now + 3000 + this.random() * 6000;
            a.state = this.random() < 0.4 ? 'lie' : 'sit';
          }
          return;
        }
        if (now < a.until) return;
        if (now > a.seatsAfter && this.random() < 0.6) {
          const free = this.areaSeats
            .filter((s) => !this.seats.has(s.id))
            .sort((s, t) => dist(a, s) - dist(a, t));
          const seat = free[Math.floor(this.random() * Math.min(3, free.length))];
          if (seat && this.walkTo(a, seatPose(seat, a).stand, CAT.walk)) {
            a.task = 'toSeat';
            a.link = seat.id;
            return;
          }
        }
        const spot = this.randomSpot(a, 5);
        if (spot) this.walkTo(a, spot, CAT.walk);
        a.until = now + 1000;
      }
    }
  }

  /** Puts a cat down beside its carrier: gently (put down) or with a leap (escape). */
  private release(a: Animal, carrier: PlayerView, how: 'put' | 'escape') {
    const now = this.now();
    const front = {
      x: carrier.x + Math.sin(carrier.facing) * 0.7,
      z: carrier.z + Math.cos(carrier.facing) * 0.7,
    };
    const spot = isFree(front, 0.25, this.world)
      ? front
      : (nearestWalkable(this.grid(), carrier) ?? carrier);
    Object.assign(a, { x: spot.x, z: spot.z, y: 0, link: '', path: [] });
    a.seatsAfter = now + 15_000;
    if (how === 'escape') {
      a.task = 'flee';
      a.state = 'run';
      const away = this.randomSpot(spot, 6);
      if (!away || !this.walkTo(a, away, CAT.run)) a.task = 'wander';
    } else {
      a.task = 'wander';
      a.until = now + 3000;
      a.state = 'sit';
    }
  }

  /**
   * Birds: sit on a perch, take off when someone comes close or when bored, fly to another.
   * Scattered seed draws them down to peck, and while eating they are much braver.
   */
  private bird(a: Animal, ctx: SimContext, now: number, dt: number) {
    if (a.flight && a.perch) {
      const p = Math.min(1, (now - a.flight.start) / a.flight.duration);
      const from = a.flight.from;
      const to = a.perch;
      const peak = 1.5 + dist(from, to) * 0.15;
      a.x = from.x + (to.x - from.x) * p;
      a.z = from.z + (to.z - from.z) * p;
      a.y = from.y + (to.y - from.y) * p + Math.sin(p * Math.PI) * peak;
      a.facing = Math.atan2(to.x - from.x, to.z - from.z);
      a.state = 'fly';
      if (p >= 1) this.land(a, to);
      return;
    }
    const perch = a.perch;
    if (!perch) return;
    const feedId = perch.id.startsWith('feed:') ? perch.id.split(':')[1] : null;
    if (feedId) {
      const feed = this.feeds.get(feedId);
      const startled =
        ctx.players.some((pl) => dist(pl, perch) < 0.9) ||
        this.animals.some(
          (o) => o.spec.kind === 'dog' && o.state === 'run' && dist(o, perch) < 1.5,
        );
      if (!feed || startled) {
        this.takeOff(a, now, startled ? perch : null);
        return;
      }
      a.state = 'peck';
      return;
    }
    // Seed on the ground: most birds come down for it within a second or two.
    const seed = [...this.feeds.values()].filter((f) => f.kind === 'birds');
    if (seed.length > 0 && this.random() < dt * 0.8) {
      const feeds = seed;
      const feed = feeds[Math.floor(this.random() * feeds.length)] as FeedView;
      const angle = this.random() * Math.PI * 2;
      const r = 0.25 + this.random() * 0.55;
      this.flyTo(a, now, {
        id: `feed:${feed.id}:${a.spec.id}`,
        x: feed.x + Math.cos(angle) * r,
        y: 0,
        z: feed.z + Math.sin(angle) * r,
      });
      return;
    }
    // Startled by people walking up, or by the dog running past.
    const threat =
      ctx.players.find(
        (pl) => dist(pl, perch) < BIRD.scareRadius && (pl.speed > 0.3 || dist(pl, perch) < 1.4),
      ) ??
      this.animals.find(
        (o) =>
          o.spec.kind === 'dog' &&
          (o.state === 'run' || o.state === 'walk') &&
          dist(o, perch) < 2.5,
      );
    const seatTaken = perch.seat ? this.seats.has(perch.seat) : false;
    if (threat || seatTaken || now > a.until) {
      this.takeOff(a, now, threat ?? null);
      return;
    }
    a.state = perch.y === 0 ? 'peck' : 'perch';
  }

  private land(a: Animal, perch: Perch) {
    a.perch = perch;
    a.flight = null;
    Object.assign(a, { x: perch.x, y: perch.y, z: perch.z });
    a.state = perch.y === 0 ? 'peck' : 'perch';
    a.until = this.now() + 6000 + this.random() * 14_000;
  }

  private takeOff(a: Animal, now: number, threat: Vec2 | null) {
    const taken = new Set(this.animals.filter((o) => o !== a && o.perch).map((o) => o.perch?.id));
    const options = PERCHES.filter(
      (p) =>
        p.id !== a.perch?.id &&
        !taken.has(p.id) &&
        !(p.seat && this.seats.has(p.seat)) &&
        (!threat || dist(p, threat) > 7),
    );
    const next = options[Math.floor(this.random() * options.length)];
    if (!next) {
      a.until = now + 3000;
      return;
    }
    this.flyTo(a, now, next);
  }

  private flyTo(a: Animal, now: number, next: Perch) {
    a.flight = {
      from: { x: a.x, y: a.y, z: a.z },
      start: now,
      duration: 600 + (dist(a, next) / BIRD.speed) * 1000,
    };
    a.perch = next;
    a.state = 'fly';
  }

  /**
   * Ducks: the mother paddles about the lake, now and then resting, with the ducklings in a
   * line behind her. Bread on the water brings them all over to dabble at it.
   */
  private duck(a: Animal, now: number, dt: number) {
    const ducks = this.animals.filter((o) => o.spec.kind === 'duck');
    const mother = ducks[0] as Animal;
    const bread = [...this.feeds.values()].filter((f) => f.kind === 'ducks');
    if (bread.length > 0) {
      const crumb = bread.sort((p, q) => dist(a, p) - dist(a, q))[0] as FeedView;
      // Round the crumbs, each at its own place.
      const k = ducks.indexOf(a);
      const angle = (k / ducks.length) * Math.PI * 2;
      const spot = clampToLakeWater({
        x: crumb.x + Math.cos(angle) * 0.35,
        z: crumb.z + Math.sin(angle) * 0.35,
      });
      if (this.paddle(a, spot, DUCK.hurry, dt)) {
        a.facing = Math.atan2(crumb.x - a.x, crumb.z - a.z);
        a.state = 'peck';
      } else a.state = 'swim';
      return;
    }
    if (a === mother) {
      if (a.path.length === 0) {
        a.state = 'idle';
        if (now < a.until) return;
        const to = this.waterSpot(a, 5);
        if (to) a.path = [to];
        a.until = now + 3000 + this.random() * 7000;
        return;
      }
      a.state = 'swim';
      if (this.paddle(a, a.path[0] as Vec2, DUCK.paddle, dt)) a.path = [];
      return;
    }
    // A duckling: its place in the line behind the one in front.
    const ahead = ducks[ducks.indexOf(a) - 1] ?? mother;
    const slot = {
      x: ahead.x - Math.sin(ahead.facing) * DUCK.gap,
      z: ahead.z - Math.cos(ahead.facing) * DUCK.gap,
    };
    const target = onLakeWater(slot, 0.3) ? slot : { x: ahead.x, z: ahead.z };
    const far = dist(a, target);
    if (far < 0.12) {
      a.state = mother.state === 'swim' ? 'swim' : 'idle';
      return;
    }
    a.state = 'swim';
    this.paddle(a, target, Math.min(DUCK.hurry, DUCK.paddle + far * 0.8), dt);
  }

  /**
   * Swims towards `to`, going round the end of the pier when it is in the way: to the
   * corner on `to`'s side if that is a clear swim, else first to the corner on this side.
   * True once there.
   */
  private paddle(a: Animal, to: Vec2, speed: number, dt: number): boolean {
    let goal = to;
    if (!this.clearWater(a, to)) {
      const pz = (LAKE_PIER.minZ + LAKE_PIER.maxZ) / 2;
      const north = { x: LAKE_PIER.minX - 0.9, z: LAKE_PIER.minZ - 0.7 };
      const south = { x: LAKE_PIER.minX - 0.9, z: LAKE_PIER.maxZ + 0.7 };
      const [far, near] = to.z < pz ? [north, south] : [south, north];
      goal = this.clearWater(a, far) ? far : near;
    }
    const d = dist(a, goal);
    if (d > 0.01) {
      const step = Math.min(d, speed * dt);
      const next = { x: a.x + ((goal.x - a.x) / d) * step, z: a.z + ((goal.z - a.z) / d) * step };
      a.facing = Math.atan2(goal.x - a.x, goal.z - a.z);
      if (onLakeWater(next, 0.25)) {
        a.x = next.x;
        a.z = next.z;
      }
    }
    return goal === to && dist(a, to) < 0.08;
  }

  /** A straight swim from `a` to `b` stays on open water. */
  private clearWater(a: Vec2, b: Vec2): boolean {
    const n = Math.ceil(dist(a, b) / 0.3);
    for (let i = 1; i <= n; i++) {
      const t = i / n;
      if (!onLakeWater({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t }, 0.25)) return false;
    }
    return true;
  }

  private waterSpot(around: Vec2, radius: number): Vec2 | null {
    for (let i = 0; i < 12; i++) {
      const angle = this.random() * Math.PI * 2;
      const r = radius * (0.3 + this.random() * 0.7);
      const p = { x: around.x + Math.cos(angle) * r, z: around.z + Math.sin(angle) * r };
      if (onLakeWater(p, 0.8) && this.clearWater(around, p)) return p;
    }
    return null;
  }

  // ── What people do ───────────────────────────────────────────────────────────

  private reach(player: PlayerView, id: string): Interactable | ActionError {
    const thing = this.thing(id);
    if (!thing) return 'GONE';
    return inReach(player, thing, REACH_SLACK) ? thing : 'TOO_FAR';
  }

  pickStick(player: PlayerView, id: string): ActionError | null {
    if (player.holding) return 'HANDS_FULL';
    const stick = this.sticks.get(id);
    if (!stick || stick.heldBy || this.now() < stick.landsAt) return 'GONE';
    const r = this.reach(player, id);
    if (typeof r === 'string') return r;
    stick.heldBy = player.id;
    player.holding = id;
    return null;
  }

  /** Throws the held stick ahead; the nearest free dog runs after it. */
  throwStick(player: PlayerView): { id: string; from: Vec2 } | ActionError {
    const stick = player.holding ? this.sticks.get(player.holding) : undefined;
    if (!stick) return 'GONE';
    const dir = { x: Math.sin(player.facing), z: Math.cos(player.facing) };
    let landing = { x: player.x, z: player.z };
    for (let d = THROW_DISTANCE; d >= 1; d -= 0.5) {
      const p = { x: player.x + dir.x * d, z: player.z + dir.z * d };
      if (isFree(p, 0.3, this.world)) {
        landing = p;
        break;
      }
    }
    Object.assign(stick, {
      x: round(landing.x),
      z: round(landing.z),
      heldBy: null,
      landsAt: this.now() + STICK_FLIGHT_MS,
    });
    player.holding = null;
    const dog = this.animals
      .filter((a) => a.spec.kind === 'dog' && !a.stick)
      .sort((a, b) => dist(a, landing) - dist(b, landing))[0];
    if (dog && dist(dog, landing) < 20) {
      dog.task = 'fetch';
      dog.stick = stick.id;
      dog.fetchFor = player.id;
      dog.path = [];
    }
    return { id: stick.id, from: { x: player.x, z: player.z } };
  }

  petDog(player: PlayerView, id: string): ActionError | null {
    const r = this.reach(player, id);
    if (typeof r === 'string') return r;
    const dog = this.animals.find((a) => a.spec.id === id && a.spec.kind === 'dog');
    if (!dog) return 'GONE';
    if (dog.task === 'fetch' || dog.task === 'return') return null;
    dog.path = [];
    dog.task = 'happy';
    dog.until = this.now() + 2500;
    dog.state = 'happy';
    dog.facing = Math.atan2(player.x - dog.x, player.z - dog.z);
    return null;
  }

  private catFor(player: PlayerView, id: string): Animal | ActionError {
    const cat = this.animals.find((a) => a.spec.id === id && a.spec.kind === 'cat');
    if (!cat || cat.task === 'carried') return 'GONE';
    const r = this.reach(player, id);
    return typeof r === 'string' ? r : cat;
  }

  /** Off the seat (if on one), back on the ground. */
  private unseat(cat: Animal) {
    if (cat.task !== 'onSeat') return;
    const seat = interactableById(cat.link) as SeatSpot | undefined;
    this.seats.delete(cat.link);
    if (seat) Object.assign(cat, standPoint(seat, cat.facing - Math.PI / 2));
    cat.link = '';
    cat.y = 0;
  }

  pickCat(player: PlayerView, id: string): ActionError | null {
    if (player.holding) return 'HANDS_FULL';
    const cat = this.catFor(player, id);
    if (typeof cat === 'string') return cat;
    this.unseat(cat);
    if (cat.task === 'toSeat') cat.link = '';
    Object.assign(cat, { task: 'carried', link: player.id, path: [], state: 'carried' });
    cat.until = this.now() + CARRY_MS;
    player.holding = id;
    return null;
  }

  shooCat(player: PlayerView, id: string): ActionError | null {
    const cat = this.catFor(player, id);
    if (typeof cat === 'string') return cat;
    // Away from the person, measured before it jumps off the seat (it lands at their feet).
    const d = dist(cat, player);
    const dir =
      d > 0.2
        ? { x: (cat.x - player.x) / d, z: (cat.z - player.z) / d }
        : { x: Math.sin(player.facing), z: Math.cos(player.facing) };
    const from = { x: cat.x, z: cat.z };
    this.unseat(cat);
    const away = { x: from.x + dir.x * 7, z: from.z + dir.z * 7 };
    const target = nearestWalkable(this.grid(), away) ?? this.randomSpot(cat, 6);
    cat.seatsAfter = this.now() + 25_000;
    cat.link = '';
    if (target && this.walkTo(cat, target, CAT.run)) cat.task = 'flee';
    else cat.task = 'wander';
    return null;
  }

  putCat(player: PlayerView): ActionError | null {
    const cat = this.animals.find((a) => a.spec.id === player.holding && a.spec.kind === 'cat');
    if (!cat) return 'GONE';
    player.holding = null;
    this.release(cat, player, 'put');
    return null;
  }

  /** At the nest: a handful of birdseed (hands must be free). */
  takeSeeds(player: PlayerView, nestId: string): ActionError | null {
    if (player.holding) return 'HANDS_FULL';
    const nest = interactableById(nestId);
    if (nest?.kind !== 'nest') return 'GONE';
    if (!inReach(player, nest, REACH_SLACK)) return 'TOO_FAR';
    player.holding = SEEDS;
    return null;
  }

  /** Scatters the seed a few steps ahead; the birds come down for it. */
  throwSeeds(player: PlayerView): FeedView | ActionError {
    if (player.holding !== SEEDS) return 'GONE';
    const dir = { x: Math.sin(player.facing), z: Math.cos(player.facing) };
    let spot = { x: player.x, z: player.z };
    for (let d = SCATTER_DISTANCE; d >= 1; d -= 0.5) {
      const p = { x: player.x + dir.x * d, z: player.z + dir.z * d };
      if (isFree(p, 0.4, this.world)) {
        spot = p;
        break;
      }
    }
    player.holding = null;
    return this.addFeed('birds', spot);
  }

  /** At the sack by the pond: a handful of fish food. */
  takeFishFood(player: PlayerView, sackId: string): ActionError | null {
    if (player.holding) return 'HANDS_FULL';
    const sack = interactableById(sackId);
    if (sack?.kind !== 'fishfood') return 'GONE';
    if (!inReach(player, sack, REACH_SLACK)) return 'TOO_FAR';
    player.holding = FISH_FOOD;
    return null;
  }

  /** Throws fish food onto the water in front (you have to be at the pond's edge). */
  throwFishFood(player: PlayerView): FeedView | ActionError {
    if (player.holding !== FISH_FOOD) return 'GONE';
    if (distanceToWater(player) > POND_THROW_REACH) return 'TOO_FAR';
    const ahead = {
      x: player.x + Math.sin(player.facing) * POND_THROW_DISTANCE,
      z: player.z + Math.cos(player.facing) * POND_THROW_DISTANCE,
    };
    player.holding = null;
    return this.addFeed('fish', clampToWater(ahead));
  }

  /** A pinch of flakes into a tank: its fish come up to the surface for them. */
  feedAquarium(player: PlayerView, tankId: string): FeedView | ActionError {
    const tank = interactableById(tankId);
    if (tank?.kind !== 'aquarium') return 'GONE';
    if (!inReach(player, tank, REACH_SLACK)) return 'TOO_FAR';
    const fed = [...this.feeds.values()].some(
      (f) => f.kind === 'tank' && f.x === round(tank.x) && f.z === round(tank.z),
    );
    if (fed) return 'FED';
    return this.addFeed('tank', tank);
  }

  /** At the basket by the lake: a piece of bread (hands must be free). */
  takeBread(player: PlayerView, bagId: string): ActionError | null {
    if (player.holding) return 'HANDS_FULL';
    const bag = interactableById(bagId);
    if (bag?.kind !== 'breadbag') return 'GONE';
    if (!inReach(player, bag, REACH_SLACK)) return 'TOO_FAR';
    player.holding = BREAD;
    return null;
  }

  /** Tosses the bread onto the lake in front (from the shore or the pier). */
  throwBread(player: PlayerView): FeedView | ActionError {
    if (player.holding !== BREAD) return 'GONE';
    if (distanceToLakeWater(player) > LAKE_THROW_REACH) return 'TOO_FAR';
    const ahead = {
      x: player.x + Math.sin(player.facing) * LAKE_THROW_DISTANCE,
      z: player.z + Math.cos(player.facing) * LAKE_THROW_DISTANCE,
    };
    player.holding = null;
    return this.addFeed('ducks', clampToLakeWater(ahead));
  }

  private addFeed(kind: FeedView['kind'], spot: Vec2): FeedView {
    const same = [...this.feeds.values()].filter((f) => f.kind === kind);
    if (same.length >= MAX_FEEDS) {
      const oldest = same.sort((a, b) => a.until - b.until)[0];
      if (oldest) this.feeds.delete(oldest.id);
    }
    this.feedSeq += 1;
    const feed: FeedView = { id: `f${this.feedSeq}`, kind, x: round(spot.x), z: round(spot.z) };
    this.feeds.set(feed.id, { ...feed, until: this.now() + FEED_MS[kind] });
    return feed;
  }

  /** Someone left: whatever they held falls to the ground. */
  dropAll(player: PlayerView) {
    const stick = player.holding ? this.sticks.get(player.holding) : undefined;
    if (stick) Object.assign(stick, { x: round(player.x), z: round(player.z), heldBy: null });
    const cat = this.animals.find((a) => a.link === player.id && a.task === 'carried');
    if (cat) this.release(cat, player, 'escape');
    player.holding = null;
  }
}
