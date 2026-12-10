import {
  ACTIONS,
  type ActionId,
  AREA_EXITS,
  AREA_IDS,
  AREA_WORLDS,
  type AreaId,
  approachPoint,
  areaAt,
  buildNavGrid,
  type ClientMessage,
  DEFAULT_STATUS,
  type Exit,
  findPath,
  type Interactable,
  isWalkable,
  type NavGrid,
  PLAYER_RADIUS,
  REACTIONS,
  randomCharacter,
  STATIC_THINGS,
  STATUS_KINDS,
  type StatusView,
  seatGroup,
  type Vec2,
} from '@playground/shared';
import type { WebSocket } from 'ws';
import type { Client, Room } from './room';

/**
 * Pretend colleagues: a few bots that live in a room, walk about, sit on benches, hug
 * trees, draw fortunes, wave and say the odd line, and wander from area to area. They go
 * through the same Room code as people (moves, actions, chat), so the server checks them
 * like anyone else; they just have no socket.
 */

export interface BotHost {
  /** An area of a room (created on first use). */
  room(id: string, area: AreaId): Room;
  /** Through a gate into the next area, as a person would. */
  travel(client: Client, to: AreaId): void;
}

const NAMES = [
  'An',
  'Bình',
  'Chi',
  'Dũng',
  'Giang',
  'Hà',
  'Khoa',
  'Linh',
  'Mai',
  'Minh',
  'Nam',
  'Phúc',
  'Quân',
  'Thảo',
  'Trang',
  'Tú',
  'Vy',
  'Yến',
];

const LINES = [
  'Chào cả nhà 👋',
  'Hôm nay trời đẹp ghê',
  'Ai đi cà phê không?',
  'Xong task rồi, đi dạo chút',
  'Cây này to thật',
  'Có ai thấy con mèo đâu không?',
  'Họp xong mệt quá 😅',
  'Chiều nay deploy nhé',
  'Uống trà không mọi người?',
  'Code review giúp mình với',
  'Ngồi đây mát ghê',
  'Cuối tuần đi đâu chơi không?',
  'Bug này lạ thật 🤔',
  'Nghỉ tay chút đã',
  'Lại gần hồ sen xem cá đi',
];

const NOTES = ['Đang code', 'Viết tài liệu', 'Review PR', 'Họp team', 'Cà phê', null, null];

/** Things a bot may use, and how often each is picked against the others. */
const USES: Partial<Record<Interactable['kind'], Array<[ActionId, number]>>> = {
  seat: [['sit', 5]],
  tree: [
    ['hug', 1],
    ['pickLeaf', 1],
    ['kick', 0.4],
  ],
  altar: [['drawFortune', 0.6]],
};

const WALK = 2.6;
const STROLL = 1.5;
const STEP_S = 0.1;
/** At least this long between two bot lines in the chat. */
const CHAT_GAP_MS = 90_000;

type Plan =
  | { kind: 'wander' }
  | { kind: 'use'; thing: Interactable; action: ActionId }
  | { kind: 'gate'; exit: Exit };

interface Bot {
  client: Client;
  path: Vec2[];
  plan: Plan | null;
  speed: number;
  /** Doing nothing (looking around, finishing a gesture) until then. */
  idleUntil: number;
  /** Getting up from the seat then. */
  standAt: number;
  /** Sent a stop after walking. */
  stopped: boolean;
}

/** A small, fast, seeded generator (tests pass one in for repeatable runs). */
export function seeded(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return ((s >>> 0) % 1_000_000) / 1_000_000;
  };
}

const grids = new Map<AreaId, NavGrid>();
function gridOf(area: AreaId): NavGrid {
  let g = grids.get(area);
  if (!g) {
    g = buildNavGrid(AREA_WORLDS[area], PLAYER_RADIUS);
    grids.set(area, g);
  }
  return g;
}

/** Things worth walking to, per area (desks belong to people; the focus table runs a timer). */
const THINGS: Record<AreaId, Interactable[]> = Object.fromEntries(
  AREA_IDS.map((area) => [
    area,
    STATIC_THINGS.filter(
      (t) =>
        areaAt(t) === area &&
        USES[t.kind] &&
        !t.id.startsWith('chair:') &&
        !t.id.startsWith('fchair:') &&
        // Tubs and beds are for people who ask the ones already in.
        !seatGroup(t.id),
    ),
  ]),
) as Record<AreaId, Interactable[]>;

const SOCKET = { readyState: 3, OPEN: 1 } as unknown as WebSocket;

export class BotCrowd {
  private readonly bots: Bot[] = [];
  /** When a bot last said something (all of them together: a line every minute or two). */
  private lastLineAt = 0;

  constructor(
    private readonly host: BotHost,
    private readonly roomId: string,
    private readonly now: () => number = Date.now,
    private readonly random: () => number = Math.random,
  ) {}

  /** Puts `count` bots into the room, spread over its areas (most in the courtyard). */
  start(count: number) {
    const names = [...NAMES].sort(() => this.random() - 0.5);
    for (let i = 0; i < count; i++) {
      const area: AreaId = i < Math.ceil(count / 2) ? 'courtyard' : this.pick(AREA_IDS);
      const room = this.host.room(this.roomId, area);
      const spot = this.freeSpot(area) ?? { x: 0, z: 0 };
      const now = this.now();
      const client: Client = {
        ws: SOCKET,
        room,
        view: {
          id: `bot:${i + 1}`,
          name: `${names[i % names.length]} 🤖`,
          character: randomCharacter(this.random),
          x: 0,
          z: 0,
          facing: 0,
          speed: 0,
          seat: null,
          holding: null,
          cup: null,
          fishing: null,
          status: this.status(),
          away: false,
          voice: 'off',
          tz: 'Asia/Ho_Chi_Minh',
        },
        dirty: false,
        lastMoveAt: now,
        chatTimes: [],
        window: { start: now, count: 0 },
        alive: true,
        lastActionAt: 0,
      };
      room.enter(client, { ...spot, facing: this.random() * Math.PI * 2 }, undefined);
      this.bots.push({
        client,
        path: [],
        plan: null,
        speed: WALK,
        idleUntil: now + this.random() * 4000,
        standAt: 0,
        stopped: true,
      });
    }
  }

  /** Everyone leaves (server shutting down). */
  stop() {
    for (const b of this.bots) b.client.room.leave(b.client);
    this.bots.length = 0;
  }

  get clients(): Client[] {
    return this.bots.map((b) => b.client);
  }

  /** One step for every bot (call every MOVE_INTERVAL_MS). */
  tick() {
    const now = this.now();
    for (const bot of this.bots) this.step(bot, now);
  }

  private send(bot: Bot, msg: ClientMessage) {
    bot.client.room.onMessage(bot.client, msg, this.now());
  }

  private step(bot: Bot, now: number) {
    const v = bot.client.view;
    if (v.seat) {
      if (now >= bot.standAt) {
        this.send(bot, { t: 'stand' });
        bot.idleUntil = now + 800;
      } else if (this.random() < 0.0005) this.chatter(bot);
      return;
    }
    if (bot.path.length > 0) return this.walk(bot);
    if (!bot.stopped) {
      this.send(bot, { t: 'move', x: v.x, z: v.z, facing: v.facing, speed: 0 });
      bot.stopped = true;
    }
    if (bot.plan) return this.arrive(bot, bot.plan, now);
    if (now < bot.idleUntil) {
      if (this.random() < 0.0005) this.chatter(bot);
      return;
    }
    this.decide(bot, now);
  }

  private walk(bot: Bot) {
    const v = bot.client.view;
    const target = bot.path[0] as Vec2;
    const dx = target.x - v.x;
    const dz = target.z - v.z;
    const d = Math.hypot(dx, dz);
    const step = bot.speed * STEP_S;
    const facing = Math.atan2(dx, dz);
    if (d <= step) {
      bot.path.shift();
      this.send(bot, { t: 'move', x: target.x, z: target.z, facing, speed: bot.speed });
    } else {
      this.send(bot, {
        t: 'move',
        x: v.x + (dx / d) * step,
        z: v.z + (dz / d) * step,
        facing,
        speed: bot.speed,
      });
    }
    bot.stopped = false;
  }

  private arrive(bot: Bot, plan: Plan, now: number) {
    bot.plan = null;
    const v = bot.client.view;
    if (plan.kind === 'use') {
      v.facing = Math.atan2(plan.thing.x - v.x, plan.thing.z - v.z);
      this.send(bot, { t: 'act', id: plan.thing.id, action: plan.action });
      if (v.seat) {
        bot.standAt = now + 20_000 + this.random() * 70_000;
      } else {
        bot.idleUntil = now + 2500 + this.random() * 3000;
      }
      return;
    }
    if (plan.kind === 'gate') {
      this.host.travel(bot.client, plan.exit.to);
      bot.idleUntil = now + 1000 + this.random() * 2000;
      return;
    }
    bot.idleUntil = now + 3000 + this.random() * 12_000;
  }

  private decide(bot: Bot, now: number) {
    const roll = this.random();
    const area = bot.client.room.area;
    if (roll < 0.12) {
      this.send(bot, { t: 'react', kind: this.pick(REACTIONS) });
      bot.idleUntil = now + 2000 + this.random() * 3000;
      return;
    }
    if (roll < 0.16) {
      this.chatter(bot);
      bot.idleUntil = now + 2000 + this.random() * 4000;
      return;
    }
    // Leave the area now and then (more often from the small ones).
    const exits = AREA_EXITS[area];
    if (roll < (area === 'courtyard' ? 0.22 : 0.3) && exits.length > 0) {
      const exit = this.pick(exits);
      const into = exit.rot === 0 ? { x: exit.x, z: exit.edge } : { x: exit.edge, z: exit.z };
      if (this.goTo(bot, into, true)) {
        bot.plan = { kind: 'gate', exit };
        return;
      }
    }
    const things = THINGS[area];
    if (roll < 0.65 && things.length > 0) {
      const options = things.flatMap((thing) =>
        (USES[thing.kind] ?? [])
          .filter(([action]) => ACTIONS[thing.kind].includes(action))
          .map(([action, weight]) => ({ thing, action, weight })),
      );
      const choice = this.weighted(options);
      // Only seats nobody (and no cat) is on.
      if (
        choice &&
        !(choice.action === 'sit' && bot.client.room.things.seats.has(choice.thing.id))
      ) {
        const at = approachPoint(choice.thing, bot.client.view);
        if (this.goTo(bot, at)) {
          bot.plan = { kind: 'use', thing: choice.thing, action: choice.action };
          return;
        }
      }
    }
    const spot = this.freeSpot(area);
    if (spot && this.goTo(bot, spot)) bot.plan = { kind: 'wander' };
    else bot.idleUntil = now + 2000;
  }

  /** Plans a route; false if there is none. */
  private goTo(bot: Bot, to: Vec2, exact = false): boolean {
    const v = bot.client.view;
    const path = findPath(gridOf(bot.client.room.area), v, to);
    if (!path || path.length === 0) return false;
    // The gate line itself is just past the walkable grid: finish the last metre by hand.
    if (exact) path.push(to);
    bot.path = path;
    bot.speed = this.random() < 0.7 ? WALK : STROLL;
    return true;
  }

  private chatter(bot: Bot) {
    const now = this.now();
    if (now - this.lastLineAt < CHAT_GAP_MS) return;
    this.lastLineAt = now;
    this.send(bot, { t: 'say', text: this.pick(LINES), channel: 'area' });
  }

  private status(): StatusView {
    const kind = this.pick(STATUS_KINDS);
    if (kind === 'working' && this.random() < 0.5) return DEFAULT_STATUS;
    return { kind, note: this.pick(NOTES), until: null };
  }

  private freeSpot(area: AreaId): Vec2 | null {
    const b = AREA_WORLDS[area].bounds;
    const g = gridOf(area);
    for (let i = 0; i < 40; i++) {
      const p = {
        x: b.minX + 1 + this.random() * (b.maxX - b.minX - 2),
        z: b.minZ + 1 + this.random() * (b.maxZ - b.minZ - 2),
      };
      if (areaAt(p) === area && isWalkable(g, p)) return p;
    }
    return null;
  }

  private pick<T>(list: readonly T[]): T {
    return list[Math.floor(this.random() * list.length)] as T;
  }

  private weighted<T extends { weight: number }>(options: T[]): T | null {
    const total = options.reduce((n, o) => n + o.weight, 0);
    let r = this.random() * total;
    for (const o of options) {
      r -= o.weight;
      if (r <= 0) return o;
    }
    return options.at(-1) ?? null;
  }
}
