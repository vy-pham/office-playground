import {
  ACTIONS,
  type ActionError,
  AREA_SPAWNS,
  AREA_WORLDS,
  type AreaId,
  ASK_TIMEOUT_MS,
  areaAt,
  BAG_SIZE,
  type CatchView,
  CHAT_HISTORY,
  CHU,
  type ChatChannel,
  type ChatMessage,
  type ClientMessage,
  type CollisionWorld,
  clampToBounds,
  dayKey,
  deskOfSeat,
  type Emote,
  FISHING_SPOTS,
  fortuneFor,
  type GameView,
  groupSeats,
  type Interactable,
  inReach,
  interactableById,
  isDrink,
  isFree,
  LIXI_POINTS,
  lixiOpen,
  MAX_MOVE_SPEED,
  MOVE_INTERVAL_MS,
  type MoveTuple,
  nearWater,
  PLAYER_RADIUS,
  type PlayerView,
  REACTION_GAP_MS,
  type SeatSpot,
  type ServerMessage,
  seatGroup,
  seatPose,
  standPoint,
  tetInfo,
} from '@playground/shared';
import type { WebSocket } from 'ws';
import { newOpaqueToken } from '../lib/crypto';
import { AnimalSim } from './animals';
import { Angling, type FishStore } from './fishing';
import { FocusTable } from './focus';
import { GameTables } from './games';
import { putDown, TeaHouse } from './tea';
import { CourtyardThings } from './things';

const ANIMAL_ACTIONS = new Set([
  'pickStick',
  'throwStick',
  'petDog',
  'pickCat',
  'shooCat',
  'putCat',
  'takeSeeds',
  'throwSeeds',
  'takeFishFood',
  'throwFishFood',
  'feedAquarium',
  'takeBread',
  'throwBread',
]);

const TEA_ACTIONS = new Set(['brewTea', 'pourTea', 'brewCoffee', 'drink', 'dropCup']);
/** What can be done sitting down (pouring from the bench at the table, drinking). */
const FISH_ACTIONS = new Set(['cast', 'strike', 'stopFishing', 'release']);
const FROM_SEAT = new Set([
  'release',
  'petDog',
  'putCat',
  'throwSeeds',
  'throwFishFood',
  'throwBread',
  'pourTea',
  'drink',
  'dropCup',
]);

/** Chat: at most this many messages per window per person. */
const CHAT_BURST = 5;
const CHAT_WINDOW_MS = 10_000;
/** Where someone was is remembered this long, so a reload puts them back there. */
const REMEMBER_POSITION_MS = 30 * 60_000;
/** Actions closer together than this are ignored (double clicks, key repeat). */
const ACTION_GAP_MS = 300;
/** Positions lag a little behind the client; allow this much extra reach (m). */
const REACH_SLACK = 0.8;
/** How close (m) to the free place someone who asked must still be when told yes. */
const ASK_REACH = 4;

export interface Client {
  ws: WebSocket;
  room: Room;
  view: PlayerView;
  /** Moved since the last broadcast. */
  dirty: boolean;
  lastMoveAt: number;
  chatTimes: number[];
  window: { start: number; count: number };
  alive: boolean;
  lastActionAt: number;
  /** Waiting on the database for a cast or a catch. */
  busy?: boolean;
  /** When they last reacted (wave, clap…). */
  lastReactAt?: number;
}

export type Pose = { x: number; z: number; facing: number };

const round = (n: number) => Math.round(n * 100) / 100;
const normaliseAngle = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/**
 * One area (courtyard, tea clearing or lake shore) of one playground room: the people in
 * it, its chat and its things. All in memory. The hub owns connections, decides who may
 * enter and moves people between areas; a room only plays the game.
 */
/** Chat heard in every area of a room. The hub keeps one per room. */
export interface RoomChannel {
  readonly history: ChatMessage[];
  post(message: ChatMessage): void;
}

export class Room {
  readonly clients = new Map<string, Client>();
  private readonly lastSeen = new Map<string, Pose & { at: number }>();
  private readonly chat: ChatMessage[] = [];
  /** Who drew a fortune on which day (YYYY-MM-DD in their time zone). */
  private readonly fortunes = new Map<string, string>();
  /** Tết: who took a red envelope, and who was given a word, on which day. */
  private readonly lixi = new Map<string, string>();
  private readonly words = new Map<string, string>();
  readonly things: CourtyardThings;
  readonly animals: AnimalSim;
  readonly tea: TeaHouse;
  readonly games: GameTables;
  readonly angling: Angling;
  /** The office's shared pomodoro (only the office has the table). */
  readonly focus: FocusTable | null;
  private readonly world: CollisionWorld;
  /** Asking to join someone in a tub or bed, by who asks: the free place and who decides. */
  private readonly asks = new Map<string, { seat: string; host: string; at: number }>();
  /** When each person got into their tub or bed (the first one in decides who joins). */
  private readonly inSince = new Map<string, number>();

  constructor(
    /** The playground room this area belongs to. */
    readonly id: string,
    readonly area: AreaId,
    private readonly now: () => number,
    private readonly random: () => number = Math.random,
    private readonly fish?: FishStore,
    /** Told about every chat line (for push notifications to people who are away). */
    private readonly onChat?: (message: ChatMessage) => void,
    /** The room-wide channel, shared by all areas of the room. */
    private readonly lobby?: RoomChannel,
    /** Who owns a desk in the office (only they sit at it). */
    private readonly deskOwner?: (deskId: string) => string | undefined,
    /** Tết: red-envelope points go to this person's bầu cua points (in the play yard). */
    private readonly giftPoints?: (who: { id: string; name: string }, points: number) => void,
  ) {
    this.world = AREA_WORLDS[area];
    this.angling = new Angling(now, random);
    this.things = new CourtyardThings(now, random, area);
    // Cats nap on the same seats people sit on.
    this.animals = new AnimalSim(now, random, this.things.seats, area);
    this.tea = new TeaHouse(now);
    this.games = new GameTables(now, random, area);
    this.focus = area === 'office' ? new FocusTable(now) : null;
  }

  /** The notice board changed (REST API): everyone fetches it again. */
  notesChanged() {
    this.broadcast({ t: 'notes' });
  }

  /** A game table changed from outside (a red envelope added bầu cua points). */
  gameChanged(game: GameView) {
    this.broadcast({ t: 'game', game });
  }

  /** A desk was taken, decorated or given up (REST API): everyone fetches them again. */
  desksChanged() {
    this.broadcast({ t: 'desks' });
  }

  get online(): PlayerView[] {
    return [...this.clients.values()].map((c) => c.view);
  }

  /**
   * Adds a connected client. `previous` is the same account's older connection in this
   * room (another tab): the avatar is handed over without a leave/join flicker. Someone
   * coming through a gate (`carrying`) keeps the drink in their hands.
   */
  enter(client: Client, claimed: Pose | undefined, previous: Client | undefined, carrying = false) {
    const id = client.view.id;
    const seated = previous?.view.seat ? previous.view : undefined;
    const at = seated
      ? { x: seated.x, z: seated.z, facing: seated.facing }
      : this.startingPose(id, claimed, previous?.view);
    const drink = carrying && isDrink(client.view.holding);
    Object.assign(client.view, at, {
      speed: 0,
      seat: seated?.seat ?? null,
      holding: previous?.view.holding ?? (drink ? client.view.holding : null),
      cup: previous?.view.cup ?? (drink ? client.view.cup : null),
      fishing: previous?.view.fishing ?? null,
    });
    client.dirty = false;
    if (previous) this.clients.delete(id);
    this.clients.set(id, client);
    this.send(client, {
      t: 'welcome',
      room: this.id,
      area: this.area,
      you: client.view,
      players: this.online.filter((p) => p.id !== id),
      chat: this.chatHistory(),
      world: {
        ...this.things.state(),
        animals: this.animals.all(),
        sticks: this.animals.stickViews(),
        feeds: this.animals.feedViews(),
        teapots: this.tea.state(),
        games: this.games.views(),
        focus: this.focus?.state() ?? null,
      },
    });
    this.broadcast({ t: previous ? 'update' : 'join', player: client.view }, id);
  }

  /** Someone left (or went through a gate: `travelling` keeps a drink in their hands). */
  leave(client: Client, travelling = false) {
    const { id, x, z, facing } = client.view;
    // A replaced connection is no longer registered; its successor keeps the avatar.
    if (this.clients.get(id) !== client) return;
    this.clients.delete(id);
    this.dropAsks(id);
    this.things.leaveSeat(id);
    // A drink is just set down; a stick or cat is dropped where they stood.
    const drink = isDrink(client.view.holding);
    if (drink && !travelling) putDown(client.view);
    this.angling.forget(id);
    client.view.fishing = null;
    if (client.view.holding && !drink) {
      this.animals.dropAll(client.view);
      this.broadcast({ t: 'sticks', sticks: this.animals.stickViews() });
    }
    // Someone who left from a seat comes back standing beside it.
    const seat = client.view.seat ? interactableById(client.view.seat) : undefined;
    const spot = seat ? standPoint(seat as SeatSpot, facing) : { x, z };
    this.lastSeen.set(id, { ...spot, facing, at: this.now() });
    client.view.seat = null;
    this.broadcast({ t: 'leave', id });
    for (const game of this.games.leave(id)) this.broadcast({ t: 'game', game });
  }

  /** The profile or look changed: show it to everyone. */
  updated(client: Client) {
    this.broadcast({ t: 'update', player: client.view });
  }

  /**
   * Reconnecting clients say where they are; a reload comes back to the last known place;
   * everyone else appears near the spawn point, spread out so arrivals do not stack up.
   */
  private startingPose(userId: string, claimed: Pose | undefined, previous?: PlayerView): Pose {
    if (claimed && areaAt(claimed) === this.area && isFree(claimed, PLAYER_RADIUS, this.world)) {
      return { x: claimed.x, z: claimed.z, facing: normaliseAngle(claimed.facing) };
    }
    if (previous) return { x: previous.x, z: previous.z, facing: previous.facing };
    const seen = this.lastSeen.get(userId);
    if (seen && this.now() - seen.at < REMEMBER_POSITION_MS) {
      return { x: seen.x, z: seen.z, facing: seen.facing };
    }
    const spawn = AREA_SPAWNS[this.area];
    for (let i = 0; i < 20; i++) {
      const angle = Math.random() * Math.PI * 2;
      const r = i === 0 ? 0 : 0.8 + Math.random() * 2.2;
      const p = { x: spawn.x + Math.cos(angle) * r, z: spawn.z + Math.sin(angle) * r };
      const crowded = this.online.some((o) => Math.hypot(o.x - p.x, o.z - p.z) < 0.9);
      if (!crowded && isFree(p, PLAYER_RADIUS, this.world)) {
        return { x: round(p.x), z: round(p.z), facing: spawn.facing };
      }
    }
    return { x: spawn.x, z: spawn.z, facing: spawn.facing };
  }

  // ── Messages ────────────────────────────────────────────────────────────────

  onMessage(client: Client, msg: ClientMessage, now: number) {
    switch (msg.t) {
      case 'hello':
      case 'travel': // handled by the hub
        return;
      case 'move':
        return this.onMove(client, msg, now);
      case 'say':
        return this.onSay(client, msg.text, msg.channel ?? 'area', now);
      case 'act':
        return this.onAct(client, msg.id, msg.action, now);
      case 'stand':
        return this.onStand(client, now);
      case 'away':
        if (client.view.away !== msg.away) {
          client.view.away = msg.away;
          this.broadcast({ t: 'update', player: client.view });
        }
        return;
      case 'game': {
        const out = this.games.act(
          { id: client.view.id, name: client.view.name },
          msg.table,
          msg.op,
        );
        if (out && 'error' in out) this.send(client, { t: 'error', code: out.error });
        else if (out) this.broadcast({ t: 'game', game: out.view });
        return;
      }
      case 'react':
        // Gestures are just for show: anyone may react, seated, fishing or walking.
        if (now - (client.lastReactAt ?? 0) < REACTION_GAP_MS) return;
        client.lastReactAt = now;
        this.broadcast({ t: 'react', id: client.view.id, kind: msg.kind });
        return;
      case 'answer':
        return this.onAnswer(client, msg.from, msg.yes);
      case 'voice':
        if (client.view.voice !== msg.state) {
          client.view.voice = msg.state;
          this.broadcast({ t: 'update', player: client.view });
        }
        return;
    }
  }

  /** Using something in the courtyard. Range and availability are checked here. */
  private onAct(
    client: Client,
    id: string,
    action: Extract<ClientMessage, { t: 'act' }>['action'],
    now: number,
  ) {
    if (now - client.lastActionAt < ACTION_GAP_MS) return;
    client.lastActionAt = now;
    // Things in other areas are out of this world.
    const fixed = interactableById(id);
    if (fixed && areaAt(fixed) !== this.area) return;
    const v = client.view;
    const fail = (code: ActionError) => this.send(client, { t: 'error', code });

    if (v.seat && action !== 'sit' && !FROM_SEAT.has(action)) return;
    // Hands on the rod: reel in before doing anything else.
    if (v.fishing && !FISH_ACTIONS.has(action)) return;
    if (ANIMAL_ACTIONS.has(action)) return this.onAnimalAct(client, id, action, fail);
    if (TEA_ACTIONS.has(action)) return this.onTeaAct(client, id, action, fail);
    if (FISH_ACTIONS.has(action)) {
      this.onFishAct(client, id, action, fail).catch((err) => {
        client.busy = false;
        console.error('fishing failed', err);
      });
      return;
    }

    if (action === 'pickApple') {
      const apple = this.things.apples.get(id);
      if (!apple) return fail('GONE');
      const thing: Interactable = { id, kind: 'apple', x: apple.x, z: apple.z, r: 0 };
      if (v.seat || !inReach(v, thing, REACH_SLACK)) return fail('TOO_FAR');
      this.things.takeApple(id);
      return this.emote(client, 'pickApple', thing);
    }

    const thing = interactableById(id);
    if (!thing || !ACTIONS[thing.kind].includes(action)) return;
    // Seated people get up first (the client sends `stand`); sitting on another seat is fine.
    if (v.seat && action !== 'sit') return;
    if (!inReach(v, thing, REACH_SLACK)) return fail('TOO_FAR');

    switch (action) {
      case 'sit': {
        // Someone is already in this tub or bed: ask them first.
        const group = seatGroup(id);
        if (group && seatGroup(v.seat) !== group) {
          const host = this.hostOf(group);
          if (host) return this.ask(client, group, host, now, fail);
        }
        const occupant = this.things.seats.get(id);
        if (occupant?.startsWith('cat:')) return fail('CAT_ON_SEAT');
        if (occupant && occupant !== v.id) return fail('SEAT_TAKEN');
        const desk = deskOfSeat(id);
        const owner = desk ? this.deskOwner?.(desk) : undefined;
        if (owner && owner !== v.id) return fail('DESK_TAKEN');
        this.sitDown(client, thing as SeatSpot);
        return;
      }
      case 'toggle':
        this.broadcast({ t: 'lantern', id, lit: this.things.toggleLantern(id) });
        return;
      case 'kick':
        return this.emote(client, 'kick', thing, this.things.shakeTree(thing));
      case 'hug':
      case 'pickLeaf':
        return this.emote(client, action, thing);
      case 'takeLixi': {
        const tet = tetInfo(this.now());
        if (!tet || !lixiOpen(tet)) return fail('NOT_TET');
        const day = `${tet.year}:${tet.day}`;
        if (this.lixi.get(v.id) === day) return fail('LIXI_TAKEN');
        this.lixi.set(v.id, day);
        const points = LIXI_POINTS[Math.floor(this.random() * LIXI_POINTS.length)] ?? 8;
        this.giftPoints?.({ id: v.id, name: v.name }, points);
        return this.emote(client, 'takeLixi', thing, undefined, undefined, undefined, {
          lixi: points,
        });
      }
      case 'askWord': {
        const tet = tetInfo(this.now());
        if (!tet) return fail('NOT_TET');
        const day = dayKey(new Date(this.now()), v.tz);
        const again = this.words.get(v.id) === day;
        this.words.set(v.id, day);
        const index = fortuneFor(`chu:${v.id}`, day) % CHU.length;
        return this.emote(client, 'askWord', thing, undefined, undefined, undefined, {
          word: { index, again },
        });
      }
      case 'drawFortune': {
        if (v.holding) return fail('HANDS_FULL');
        const day = dayKey(new Date(this.now()), v.tz);
        const again = this.fortunes.get(v.id) === day;
        this.fortunes.set(v.id, day);
        return this.emote(client, 'drawFortune', thing, undefined, undefined, {
          index: fortuneFor(v.id, day),
          again,
        });
      }
    }
  }

  /** Sticks, the dog and the cats. */
  private onAnimalAct(
    client: Client,
    id: string,
    action: Extract<ClientMessage, { t: 'act' }>['action'],
    fail: (code: ActionError) => void,
  ) {
    const v = client.view;
    const sim = this.animals;
    const target = sim.thing(id);
    const sticks = (thrown?: { id: string; from: { x: number; z: number } }) =>
      this.broadcast(
        thrown
          ? { t: 'sticks', sticks: sim.stickViews(), thrown }
          : { t: 'sticks', sticks: sim.stickViews() },
      );

    switch (action) {
      case 'pickStick': {
        const err = sim.pickStick(v, id);
        if (err) return fail(err);
        if (target) this.emote(client, 'pickStick', target);
        this.broadcast({ t: 'update', player: v });
        return sticks();
      }
      case 'throwStick': {
        const thrown = sim.throwStick(v);
        if (typeof thrown === 'string') return fail(thrown);
        const stick = sim.thing(thrown.id);
        if (stick) this.emote(client, 'throwStick', stick);
        this.broadcast({ t: 'update', player: v });
        return sticks(thrown);
      }
      case 'petDog': {
        const err = sim.petDog(v, id);
        if (err) return fail(err);
        if (target) this.emote(client, 'petDog', target);
        return;
      }
      case 'pickCat': {
        const err = sim.pickCat(v, id);
        if (err) return fail(err);
        if (target) this.emote(client, 'pickCat', target);
        this.broadcast({ t: 'update', player: v });
        return;
      }
      case 'shooCat': {
        const err = sim.shooCat(v, id);
        if (err) return fail(err);
        if (target) this.emote(client, 'shooCat', target);
        return;
      }
      case 'takeSeeds': {
        const err = sim.takeSeeds(v, id);
        if (err) return fail(err);
        const nest = interactableById(id);
        if (nest) this.emote(client, 'takeSeeds', nest);
        this.broadcast({ t: 'update', player: v });
        return;
      }
      case 'throwSeeds': {
        const feed = sim.throwSeeds(v);
        if (typeof feed === 'string') return fail(feed);
        this.emote(client, 'throwSeeds', { id: feed.id, kind: 'nest', x: feed.x, z: feed.z, r: 0 });
        this.broadcast({ t: 'update', player: v });
        this.broadcast({ t: 'feeds', feeds: sim.feedViews() });
        return;
      }
      case 'takeFishFood': {
        const err = sim.takeFishFood(v, id);
        if (err) return fail(err);
        const sack = interactableById(id);
        if (sack) this.emote(client, 'takeFishFood', sack);
        this.broadcast({ t: 'update', player: v });
        return;
      }
      case 'throwFishFood': {
        const feed = sim.throwFishFood(v);
        if (typeof feed === 'string') return fail(feed);
        this.emote(client, 'throwFishFood', {
          id: feed.id,
          kind: 'fishfood',
          x: feed.x,
          z: feed.z,
          r: 0,
        });
        this.broadcast({ t: 'update', player: v });
        this.broadcast({ t: 'feeds', feeds: sim.feedViews() });
        return;
      }
      case 'feedAquarium': {
        const feed = sim.feedAquarium(v, id);
        if (typeof feed === 'string') return fail(feed);
        const tank = interactableById(id);
        if (tank) this.emote(client, 'feedAquarium', tank);
        this.broadcast({ t: 'feeds', feeds: sim.feedViews() });
        return;
      }
      case 'takeBread': {
        const err = sim.takeBread(v, id);
        if (err) return fail(err);
        const bag = interactableById(id);
        if (bag) this.emote(client, 'takeBread', bag);
        this.broadcast({ t: 'update', player: v });
        return;
      }
      case 'throwBread': {
        const feed = sim.throwBread(v);
        if (typeof feed === 'string') return fail(feed);
        this.emote(client, 'throwBread', {
          id: feed.id,
          kind: 'breadbag',
          x: feed.x,
          z: feed.z,
          r: 0,
        });
        this.broadcast({ t: 'update', player: v });
        this.broadcast({ t: 'feeds', feeds: sim.feedViews() });
        return;
      }
      case 'putCat': {
        const cat = v.holding;
        const err = sim.putCat(v);
        if (err) return fail(err);
        const placed = cat ? sim.thing(cat) : null;
        if (placed) this.emote(client, 'putCat', placed);
        this.broadcast({ t: 'update', player: v });
        return;
      }
    }
  }

  /** The lake: cast, strike, reel in, let a fish go. */
  private async onFishAct(
    client: Client,
    id: string,
    action: Extract<ClientMessage, { t: 'act' }>['action'],
    fail: (code: ActionError) => void,
  ) {
    const v = client.view;
    const here = () => this.clients.get(v.id) === client;
    const ahead = (): Interactable => ({
      id: 'water',
      kind: 'fishingspot',
      x: v.x + Math.sin(v.facing),
      z: v.z + Math.cos(v.facing),
      r: 0,
    });
    if (client.busy) return;
    switch (action) {
      case 'cast': {
        const spot = FISHING_SPOTS.find((s) => s.id === id);
        if (!spot || v.fishing) return;
        if (v.holding) return fail('HANDS_FULL');
        if (!inReach(v, spot, REACH_SLACK)) return fail('TOO_FAR');
        if (this.fish) {
          client.busy = true;
          const n = await this.fish.bagCount(v.id);
          client.busy = false;
          if (n >= BAG_SIZE) return fail('BAG_FULL');
          if (!here() || v.fishing || v.holding || v.seat) return;
        }
        this.angling.cast(v, spot);
        const bobber = v.fishing as unknown as { x: number; z: number };
        this.emote(client, 'cast', { id: 'bobber', kind: 'fishingspot', ...bobber, r: 0 });
        this.broadcast({ t: 'update', player: v });
        return;
      }
      case 'stopFishing':
        if (!v.fishing) return;
        this.angling.stop(v);
        this.broadcast({ t: 'update', player: v });
        return;
      case 'strike': {
        if (!v.fishing) return fail('GONE');
        const got = this.angling.strike(v);
        if (typeof got === 'string') {
          fail(got);
          this.broadcast({ t: 'update', player: v });
          return;
        }
        client.busy = true;
        const fish: CatchView = this.fish
          ? await this.fish.add(v.id, got.species, got.weightG)
          : {
              id: newOpaqueToken().slice(0, 16),
              species: got.species,
              weightG: got.weightG,
              caughtAt: new Date(this.now()).toISOString(),
            };
        client.busy = false;
        this.emote(client, 'strike', ahead(), undefined, fish);
        this.broadcast({ t: 'update', player: v });
        return;
      }
      case 'release': {
        if (v.fishing || v.holding) return fail('HANDS_FULL');
        if (!nearWater(v)) return fail('TOO_FAR');
        if (!this.fish) return fail('GONE');
        client.busy = true;
        const fish = await this.fish.release(v.id, id);
        client.busy = false;
        if (!fish) return fail('GONE');
        if (here()) this.emote(client, 'release', ahead(), undefined, fish);
        return;
      }
    }
  }

  /** The tea house: brew, pour, drink, put down. */
  private onTeaAct(
    client: Client,
    id: string,
    action: Extract<ClientMessage, { t: 'act' }>['action'],
    fail: (code: ActionError) => void,
  ) {
    const v = client.view;
    const tea = this.tea;
    // What you hold needs no reach check; the stove, bar and table do.
    if (action === 'drink' || action === 'dropCup') {
      if (!isDrink(v.holding)) return fail('GONE');
      if (action === 'dropCup') putDown(v);
      else {
        const err = tea.drink(v);
        if (err) return fail(err);
        // In front of them: the sip plays without turning.
        const ahead = { x: v.x + Math.sin(v.facing), z: v.z + Math.cos(v.facing) };
        this.emote(client, 'drink', { id: 'cup', kind: 'teatable', ...ahead, r: 0 });
      }
      this.broadcast({ t: 'update', player: v });
      return;
    }
    const thing = interactableById(id);
    const wanted = { brewTea: 'teastove', brewCoffee: 'coffeebar', pourTea: 'teatable' } as const;
    if (!thing || thing.kind !== wanted[action as keyof typeof wanted]) return;
    if (!inReach(v, thing, REACH_SLACK)) return fail('TOO_FAR');

    switch (action) {
      case 'brewTea': {
        const brewed = tea.brewTea(v);
        if (typeof brewed === 'string') return fail(brewed);
        this.emote(client, 'brewTea', thing);
        this.broadcast({ t: 'teapot', table: brewed.table, pot: brewed.pot });
        return;
      }
      case 'pourTea': {
        const left = tea.pourTea(v, id);
        if (typeof left === 'string') return fail(left);
        this.emote(client, 'pourTea', thing);
        this.broadcast({ t: 'update', player: v });
        this.broadcast({ t: 'teapot', table: id, pot: left });
        return;
      }
      case 'brewCoffee': {
        const err = tea.brewCoffee(v);
        if (err) return fail(err);
        this.emote(client, 'brewCoffee', thing);
        this.broadcast({ t: 'update', player: v });
        return;
      }
    }
  }

  private emote(
    client: Client,
    action: Emote['action'],
    target: Interactable,
    apple?: Emote['apple'],
    fish?: CatchView,
    fortune?: Emote['fortune'],
    extra?: Pick<Emote, 'lixi' | 'word'>,
  ) {
    const v = client.view;
    // Seated people stay facing the way the bench lets them.
    if (!v.seat) v.facing = round(Math.atan2(target.x - v.x, target.z - v.z));
    v.speed = 0;
    const msg: Emote = { t: 'emote', id: v.id, action, target: target.id, facing: v.facing };
    if (apple) msg.apple = apple;
    if (fish) msg.fish = fish;
    if (fortune) msg.fortune = fortune;
    if (extra) Object.assign(msg, extra);
    this.broadcast(msg);
  }

  /** Onto a seat (or into a tub or bed): everyone sees them there. */
  private sitDown(client: Client, seat: SeatSpot) {
    const v = client.view;
    const was = seatGroup(v.seat);
    if (was && was !== seatGroup(seat.id)) this.dropAsks(v.id);
    this.things.leaveSeat(v.id);
    this.things.seats.set(seat.id, v.id);
    if (seatGroup(seat.id) && was !== seatGroup(seat.id)) this.inSince.set(v.id, this.now());
    const pose = seatPose(seat, v);
    Object.assign(v, { x: round(pose.x), z: round(pose.z), facing: round(pose.facing) });
    v.speed = 0;
    v.seat = seat.id;
    client.dirty = false;
    this.broadcast({ t: 'update', player: v });
  }

  /** Who is in a tub or bed, the first one in first (cats do not count). */
  private occupants(group: string): string[] {
    const ids = groupSeats(group).flatMap((s) => {
      const who = this.things.seats.get(s.id);
      return who && !who.startsWith('cat:') ? [who] : [];
    });
    return ids.sort((a, b) => (this.inSince.get(a) ?? 0) - (this.inSince.get(b) ?? 0));
  }

  /** The one who decides who joins a tub or bed: the first one in. */
  private hostOf(group: string): string | undefined {
    return this.occupants(group)[0];
  }

  private freePlace(group: string): SeatSpot | undefined {
    return groupSeats(group).find((s) => !this.things.seats.get(s.id));
  }

  /** Asks the first one in a tub or bed to let `client` join them. */
  private ask(
    client: Client,
    group: string,
    host: string,
    now: number,
    fail: (code: ActionError) => void,
  ) {
    const v = client.view;
    const place = this.freePlace(group);
    const hostClient = this.clients.get(host);
    if (!place || !hostClient) return fail('SEAT_TAKEN');
    if (this.asks.has(v.id)) return fail('ASKING');
    this.asks.set(v.id, { seat: place.id, host, at: now });
    this.send(hostClient, { t: 'ask', from: v.id, name: v.name, seat: place.id });
    this.send(client, { t: 'asking', seat: place.id, name: hostClient.view.name });
  }

  /** The first one in a tub or bed says yes or no to someone who asked. */
  private onAnswer(client: Client, from: string, yes: boolean) {
    const request = this.asks.get(from);
    if (!request || request.host !== client.view.id) return;
    this.asks.delete(from);
    const asker = this.clients.get(from);
    if (!asker) return;
    const name = client.view.name;
    if (!yes) return this.send(asker, { t: 'answered', yes: false, name });
    // Still room, the host still in, and the one asking still standing close by.
    const group = seatGroup(request.seat);
    const place = group ? this.freePlace(group) : undefined;
    const a = asker.view;
    const fits =
      !!place &&
      seatGroup(client.view.seat) === group &&
      !a.seat &&
      !a.fishing &&
      Math.hypot(a.x - place.x, a.z - place.z) < ASK_REACH;
    if (!place || !fits)
      return this.send(asker, { t: 'answered', yes: false, name, expired: true });
    this.sitDown(asker, place);
    this.send(asker, { t: 'answered', yes: true, name });
  }

  /**
   * `userId` left (or got out of their tub or bed): their own request is withdrawn, and
   * requests waiting on them as the first one in are off.
   */
  private dropAsks(userId: string) {
    this.inSince.delete(userId);
    const own = this.asks.get(userId);
    if (own) {
      this.asks.delete(userId);
      const host = this.clients.get(own.host);
      if (host) this.send(host, { t: 'askGone', from: userId });
    }
    for (const [from, request] of this.asks) {
      if (request.host !== userId) continue;
      this.asks.delete(from);
      const asker = this.clients.get(from);
      const name = this.clients.get(userId)?.view.name ?? '';
      if (asker) this.send(asker, { t: 'answered', yes: false, name, expired: true });
    }
  }

  /** Requests nobody answered in time. */
  private expireAsks(now: number) {
    for (const [from, request] of this.asks) {
      if (now - request.at < ASK_TIMEOUT_MS) continue;
      this.asks.delete(from);
      const host = this.clients.get(request.host);
      if (host) this.send(host, { t: 'askGone', from });
      const asker = this.clients.get(from);
      if (asker) {
        this.send(asker, {
          t: 'answered',
          yes: false,
          name: host?.view.name ?? '',
          expired: true,
        });
      }
    }
  }

  private onStand(client: Client, now: number) {
    const v = client.view;
    if (!v.seat) return;
    const seat = interactableById(v.seat) as SeatSpot | undefined;
    if (seatGroup(v.seat)) this.dropAsks(v.id);
    this.things.leaveSeat(v.id);
    v.seat = null;
    if (seat) {
      const p = standPoint(seat, v.facing);
      v.x = round(p.x);
      v.z = round(p.z);
    }
    client.lastMoveAt = now;
    this.broadcast({ t: 'update', player: v });
  }

  /**
   * Trust the client's position within what walking allows: a jump further than the top
   * speed could cover is cut short, and nobody leaves the area.
   */
  private onMove(
    client: Client,
    m: { x: number; z: number; facing: number; speed: number },
    now: number,
  ) {
    const v = client.view;
    // Sitting people stay put until they stand up.
    if (v.seat) return;
    const elapsed = Math.max(now - client.lastMoveAt, MOVE_INTERVAL_MS) / 1000;
    const reach = MAX_MOVE_SPEED * elapsed * 1.5 + 0.5;
    let dx = m.x - v.x;
    let dz = m.z - v.z;
    const d = Math.hypot(dx, dz);
    if (d > reach) {
      dx *= reach / d;
      dz *= reach / d;
    }
    const p = clampToBounds({ x: v.x + dx, z: v.z + dz }, PLAYER_RADIUS, this.world.bounds);
    v.x = round(p.x);
    v.z = round(p.z);
    v.facing = round(normaliseAngle(m.facing));
    v.speed = round(Math.min(m.speed, MAX_MOVE_SPEED));
    client.lastMoveAt = now;
    client.dirty = true;
    // Walking off pulls the line out of the water.
    if (v.fishing && this.angling.movedAway(v)) {
      this.angling.stop(v);
      this.broadcast({ t: 'update', player: v });
    }
  }

  /** This area's lines and the room-wide ones, oldest first. */
  private chatHistory(): ChatMessage[] {
    if (!this.lobby) return this.chat;
    return [...this.chat, ...this.lobby.history].sort((a, b) => a.at - b.at).slice(-CHAT_HISTORY);
  }

  /** A room-wide line, said here or in another area. */
  deliver(message: ChatMessage) {
    this.broadcast({ t: 'chat', message });
  }

  private onSay(client: Client, text: string, channel: ChatChannel, now: number) {
    client.chatTimes = client.chatTimes.filter((t) => now - t < CHAT_WINDOW_MS);
    if (client.chatTimes.length >= CHAT_BURST) {
      this.send(client, { t: 'error', code: 'RATE_LIMITED' });
      return;
    }
    client.chatTimes.push(now);
    const message: ChatMessage = {
      id: newOpaqueToken().slice(0, 16),
      from: client.view.id,
      name: client.view.name,
      text: text.replace(/\s+/g, ' '),
      at: now,
      channel: this.lobby ? channel : 'area',
      area: this.area,
    };
    if (message.channel === 'room' && this.lobby) {
      this.lobby.post(message);
      return;
    }
    this.chat.push(message);
    if (this.chat.length > CHAT_HISTORY) this.chat.splice(0, this.chat.length - CHAT_HISTORY);
    this.broadcast({ t: 'chat', message });
    this.onChat?.(message);
  }

  // ── Broadcasting ────────────────────────────────────────────────────────────

  /** Ten times a second: people's moves, then the animals (only while someone is here). */
  tick() {
    this.flushMoves();
    if (this.asks.size > 0) this.expireAsks(this.now());
    // Even with nobody left, so the table is reset for whoever comes next.
    const focus = this.focus?.update(this.things.seats.keys());
    if (focus) this.broadcast({ t: 'focus', focus });
    if (this.clients.size === 0) return;
    const { animals, sticks, feeds, players } = this.animals.tick({ players: this.online });
    if (animals.length > 0) this.broadcast({ t: 'animals', animals });
    if (sticks) this.broadcast({ t: 'sticks', sticks: this.animals.stickViews() });
    if (feeds) this.broadcast({ t: 'feeds', feeds: this.animals.feedViews() });
    for (const player of players) this.broadcast({ t: 'update', player });
    for (const table of this.tea.clearCold()) this.broadcast({ t: 'teapot', table, pot: null });
    for (const game of this.games.tick()) this.broadcast({ t: 'game', game });
    // Bites nobody struck at: the fish got away.
    for (const id of this.angling.missed()) {
      const c = this.clients.get(id);
      if (!c) {
        this.angling.forget(id);
        continue;
      }
      this.angling.stop(c.view);
      this.send(c, { t: 'error', code: 'GOT_AWAY' });
      this.broadcast({ t: 'update', player: c.view });
    }
  }

  flushMoves() {
    const moves: MoveTuple[] = [];
    for (const c of this.clients.values()) {
      if (!c.dirty) continue;
      c.dirty = false;
      const v = c.view;
      moves.push([v.id, v.x, v.z, v.facing, v.speed]);
    }
    if (moves.length === 0) return;
    // Everyone gets the same list, own entry included (cheap, keeps the server simple);
    // clients skip their own.
    this.broadcast({ t: 'moves', moves });
  }

  send(client: Client, msg: ServerMessage) {
    if (client.ws.readyState === client.ws.OPEN) client.ws.send(JSON.stringify(msg));
  }

  broadcast(msg: ServerMessage, exceptId?: string) {
    const data = JSON.stringify(msg);
    for (const c of this.clients.values()) {
      if (c.view.id !== exceptId && c.ws.readyState === c.ws.OPEN) c.ws.send(data);
    }
  }
}
