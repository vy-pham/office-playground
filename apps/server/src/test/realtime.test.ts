import {
  ALTARS,
  AQUARIUMS,
  AREA_EXITS,
  type AuthResponse,
  animalsIn,
  approachPoint,
  BREAD_BAGS,
  CLOSE_CODES,
  COFFEE_BARS,
  DEFAULT_CHARACTER,
  DESK_CHAIRS,
  FISHING_SPOTS,
  FOCUS_CHAIRS,
  type Interactable,
  LANTERNS,
  SEATS,
  type SeatSpot,
  type ServerMessage,
  STICK_SPOTS,
  seatPose,
  TEA_STOVES,
  TEA_TABLES,
  TREES,
} from '@playground/shared';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import WebSocket from 'ws';
import { startTestApp } from './helpers';

type Msg<T extends ServerMessage['t']> = Extract<ServerMessage, { t: T }>;

/** A test client that queues what the server sends and waits for specific messages. */
class Peer {
  readonly ws: WebSocket;
  private readonly inbox: ServerMessage[] = [];
  private waiters: Array<() => void> = [];
  closed: Promise<{ code: number }>;

  constructor(url: string) {
    this.ws = new WebSocket(url);
    this.ws.on('message', (data) => {
      this.inbox.push(JSON.parse(data.toString()) as ServerMessage);
      for (const w of this.waiters.splice(0)) w();
    });
    this.closed = new Promise((resolve) => this.ws.on('close', (code) => resolve({ code })));
  }

  opened() {
    return new Promise<void>((resolve, reject) => {
      if (this.ws.readyState === WebSocket.OPEN) resolve();
      this.ws.once('open', () => resolve());
      this.ws.once('error', reject);
    });
  }

  send(msg: unknown) {
    this.ws.send(JSON.stringify(msg));
  }

  /** The next message of type `t` (earlier messages of other types are dropped). */
  async next<T extends ServerMessage['t']>(t: T, timeoutMs = 2000): Promise<Msg<T>> {
    const deadline = Date.now() + timeoutMs;
    for (;;) {
      const i = this.inbox.findIndex((m) => m.t === t);
      if (i >= 0) return this.inbox.splice(0, i + 1).at(-1) as Msg<T>;
      const left = deadline - Date.now();
      if (left <= 0) throw new Error(`no '${t}' message`);
      await new Promise<void>((resolve) => {
        const timer = setTimeout(resolve, left);
        this.waiters.push(() => {
          clearTimeout(timer);
          resolve();
        });
      });
    }
  }

  has(t: ServerMessage['t']) {
    return this.inbox.some((m) => m.t === t);
  }
}

let t: Awaited<ReturnType<typeof startTestApp>>;
let url: string;
let ana: AuthResponse;
let binh: AuthResponse;
const peers: Peer[] = [];

const named = async (email: string, name: string) => {
  const auth = await t.signIn(email);
  await request(t.app)
    .patch('/me')
    .set('authorization', `Bearer ${auth.accessToken}`)
    .send({ displayName: name })
    .expect(200);
  await request(t.app)
    .put('/me/character')
    .set('authorization', `Bearer ${auth.accessToken}`)
    .send({ character: DEFAULT_CHARACTER })
    .expect(200);
  return auth;
};

const connect = async (auth: AuthResponse | null, extra: Record<string, unknown> = {}) => {
  const peer = new Peer(url);
  peers.push(peer);
  await peer.opened();
  if (auth) peer.send({ t: 'hello', token: auth.accessToken, ...extra });
  return peer;
};

beforeEach(async () => {
  t = await startTestApp();
  url = await t.listen();
  ana = await named('ana@example.com', 'Ana');
  binh = await named('binh@example.com', 'Bình');
});

afterEach(async () => {
  for (const p of peers.splice(0)) p.ws.terminate();
  await t.close();
});

describe('realtime', () => {
  it('welcomes with who is here, and tells others about arrivals and departures', async () => {
    const a = await connect(ana);
    const welcomeA = await a.next('welcome');
    expect(welcomeA.you).toMatchObject({ name: 'Ana', character: DEFAULT_CHARACTER });
    expect(welcomeA.players).toEqual([]);

    const b = await connect(binh);
    const welcomeB = await b.next('welcome');
    expect(welcomeB.players.map((p) => p.name)).toEqual(['Ana']);
    expect((await a.next('join')).player.name).toBe('Bình');

    b.ws.close();
    expect((await a.next('leave')).id).toBe(welcomeB.you.id);
  });

  it('spreads arrivals out instead of stacking them on the spawn point', async () => {
    const a = await connect(ana);
    const b = await connect(binh);
    const pa = (await a.next('welcome')).you;
    const pb = (await b.next('welcome')).you;
    expect(Math.hypot(pa.x - pb.x, pa.z - pb.z)).toBeGreaterThan(0.8);
  });

  it('broadcasts moves, cutting short impossible jumps', async () => {
    const a = await connect(ana);
    const start = (await a.next('welcome')).you;
    const b = await connect(binh);
    await b.next('welcome');

    a.send({ t: 'move', x: start.x + 0.3, z: start.z, facing: 1, speed: 3 });
    let move = (await b.next('moves')).moves.find((m) => m[0] === start.id);
    expect(move).toEqual([start.id, start.x + 0.3, start.z, 1, 3]);

    // Across the courtyard in one step: not allowed.
    a.send({ t: 'move', x: -15, z: -15, facing: 0, speed: 3 });
    move = (await b.next('moves')).moves.find((m) => m[0] === start.id);
    const jumped = Math.hypot((move?.[1] ?? 0) - start.x, (move?.[2] ?? 0) - start.z);
    expect(jumped).toBeLessThan(3);
  });

  it('remembers where you were when you come back', async () => {
    const a = await connect(ana);
    const start = (await a.next('welcome')).you;
    a.send({ t: 'move', x: start.x + 1, z: start.z - 1, facing: 0, speed: 0 });
    await new Promise((r) => setTimeout(r, 50));
    a.ws.close();
    await a.closed;

    const again = await connect(ana);
    const you = (await again.next('welcome')).you;
    expect([you.x, you.z]).toEqual([start.x + 1, start.z - 1]);
  });

  it('relays chat with the sender name, and keeps recent history for newcomers', async () => {
    const a = await connect(ana);
    await a.next('welcome');
    a.send({ t: 'say', text: '  Chào   cả nhà!  ' });
    const msg = (await a.next('chat')).message;
    expect(msg).toMatchObject({ name: 'Ana', text: 'Chào cả nhà!' });

    const b = await connect(binh);
    expect((await b.next('welcome')).chat.map((m) => m.text)).toEqual(['Chào cả nhà!']);
  });

  it('rate-limits chat', async () => {
    const a = await connect(ana);
    await a.next('welcome');
    for (let i = 0; i < 6; i++) a.send({ t: 'say', text: `hi ${i}` });
    expect((await a.next('error')).code).toBe('RATE_LIMITED');
  });

  it('shows a reaction to everyone around, at most one every moment', async () => {
    const a = await connect(ana);
    const me = (await a.next('welcome')).you;
    const b = await connect(binh);
    await b.next('welcome');
    a.send({ t: 'react', kind: 'wave' });
    a.send({ t: 'react', kind: 'clap' });
    expect(await b.next('react')).toMatchObject({ id: me.id, kind: 'wave' });
    expect(await a.next('react')).toMatchObject({ id: me.id, kind: 'wave' });
    // The second one came too soon.
    await expect(b.next('react', 400)).rejects.toThrow();
  });

  it('rejects a bad token', async () => {
    const a = await connect(null);
    a.send({ t: 'hello', token: 'nope' });
    expect((await a.closed).code).toBe(CLOSE_CODES.unauthorized);
  });

  it('closes on malformed messages', async () => {
    const a = await connect(ana);
    await a.next('welcome');
    a.ws.send('{not json');
    expect((await a.closed).code).toBe(CLOSE_CODES.protocol);
  });

  it('a second connection for the same account replaces the first without a leave', async () => {
    const b = await connect(binh);
    await b.next('welcome');
    const first = await connect(ana);
    await first.next('welcome');
    await b.next('join');

    const second = await connect(ana);
    await second.next('welcome');
    // The code comes as a message too, for proxies that drop the close frame.
    expect((await first.next('bye')).code).toBe(CLOSE_CODES.replaced);
    expect((await first.closed).code).toBe(CLOSE_CODES.replaced);
    await b.next('update');
    expect(b.has('leave')).toBe(false);
  });

  it('shows a changed look or name to everyone', async () => {
    const a = await connect(ana);
    await a.next('welcome');
    const b = await connect(binh);
    await b.next('welcome');

    await request(t.app)
      .put('/me/character')
      .set('authorization', `Bearer ${binh.accessToken}`)
      .send({ character: { ...DEFAULT_CHARACTER, hairStyle: 'bun' } })
      .expect(200);
    const update = await a.next('update');
    expect(update.player.character?.hairStyle).toBe('bun');

    await request(t.app)
      .patch('/me')
      .set('authorization', `Bearer ${binh.accessToken}`)
      .send({ displayName: 'Bình An' })
      .expect(200);
    expect((await a.next('update')).player.name).toBe('Bình An');
  });
});

describe('things in the courtyard', () => {
  const seat = SEATS[0] as SeatSpot;
  const front = { x: seat.x + seat.normal.x * 0.8, z: seat.z + seat.normal.z * 0.8 };
  const at = (p: { x: number; z: number }) => ({ at: { x: p.x, z: p.z, facing: 0 } });
  const pause = (ms = 350) => new Promise((r) => setTimeout(r, ms));

  it('sits, keeps others off the seat, and stands up beside the bench', async () => {
    const a = await connect(ana, at(front));
    const me = (await a.next('welcome')).you;
    const b = await connect(binh, at({ x: front.x + 0.6, z: front.z }));
    await b.next('welcome');

    a.send({ t: 'act', id: seat.id, action: 'sit' });
    const sat = (await b.next('update')).player;
    expect(sat).toMatchObject({ id: me.id, seat: seat.id });
    expect(Math.hypot(sat.x - seat.x, sat.z - seat.z)).toBeLessThan(0.2);

    b.send({ t: 'act', id: seat.id, action: 'sit' });
    expect((await b.next('error')).code).toBe('SEAT_TAKEN');

    a.send({ t: 'stand' });
    const stood = (await b.next('update')).player;
    expect(stood.seat).toBeNull();
    expect(Math.hypot(stood.x - front.x, stood.z - front.z)).toBeLessThan(0.05);

    await pause();
    b.send({ t: 'act', id: seat.id, action: 'sit' });
    expect((await a.next('update')).player.seat).toBe(seat.id);
  });

  it('frees the seat when the sitter leaves', async () => {
    const a = await connect(ana, at(front));
    await a.next('welcome');
    a.send({ t: 'act', id: seat.id, action: 'sit' });
    await a.next('update');
    a.ws.close();
    await a.closed;
    const b = await connect(binh, at(front));
    await b.next('welcome');
    b.send({ t: 'act', id: seat.id, action: 'sit' });
    expect((await b.next('update')).player.seat).toBe(seat.id);
  });

  it('refuses things out of reach', async () => {
    const a = await connect(ana);
    await a.next('welcome');
    a.send({ t: 'act', id: seat.id, action: 'sit' });
    expect((await a.next('error')).code).toBe('TOO_FAR');
  });

  it('toggles a lantern for everyone, and newcomers see it', async () => {
    const lantern = LANTERNS[0] as Interactable;
    const a = await connect(ana, at({ x: lantern.x + 1, z: lantern.z }));
    expect((await a.next('welcome')).world.lanterns[lantern.id]).toBe(true);
    a.send({ t: 'act', id: lantern.id, action: 'toggle' });
    expect(await a.next('lantern')).toMatchObject({ id: lantern.id, lit: false });

    const b = await connect(binh);
    expect((await b.next('welcome')).world.lanterns[lantern.id]).toBe(false);
  });

  it('a kick drops an apple (then the tree needs a rest); first to pick it up eats it', async () => {
    const tree = TREES[0] as Interactable;
    const a = await connect(ana, at({ x: tree.x + tree.r + 0.6, z: tree.z }));
    const me = (await a.next('welcome')).you;
    a.send({ t: 'act', id: tree.id, action: 'kick' });
    const kick = await a.next('emote');
    expect(kick).toMatchObject({ id: me.id, action: 'kick', target: tree.id });
    const apple = kick.apple;
    if (!apple) throw new Error('no apple');
    expect(Math.hypot(apple.x - tree.x, apple.z - tree.z)).toBeLessThan(tree.r + 2);

    await pause();
    a.send({ t: 'act', id: tree.id, action: 'kick' });
    expect((await a.next('emote')).apple).toBeUndefined();

    const b = await connect(binh, at(apple));
    expect((await b.next('welcome')).world.apples.map((x) => x.id)).toEqual([apple.id]);
    b.send({ t: 'act', id: apple.id, action: 'pickApple' });
    expect(await a.next('emote')).toMatchObject({ action: 'pickApple', target: apple.id });

    await pause();
    a.send({ t: 'act', id: apple.id, action: 'pickApple' });
    expect((await a.next('error')).code).toBe('GONE');
  });

  it('shows the animals and sticks, which others see being picked up', async () => {
    const spot = STICK_SPOTS[1] as { x: number; z: number };
    const a = await connect(ana, at({ x: spot.x - 0.6, z: spot.z }));
    const welcome = await a.next('welcome');
    expect(welcome.area).toBe('courtyard');
    expect(welcome.world.animals.map((x) => x[0])).toEqual(animalsIn('courtyard').map((x) => x.id));
    expect(welcome.world.sticks).toHaveLength(STICK_SPOTS.length);
    // The animals are alive: updates keep coming.
    await a.next('animals');

    const b = await connect(binh);
    await b.next('welcome');
    a.send({ t: 'act', id: 'stick:1', action: 'pickStick' });
    expect((await b.next('update')).player.holding).toBe('stick:1');
    const sticks = await b.next('sticks');
    expect(sticks.sticks.find((s) => s.id === 'stick:1')?.heldBy).toBe(welcome.you.id);
  });

  it('hugs and picks leaves facing the tree', async () => {
    const tree = TREES[1] as Interactable;
    const a = await connect(ana, at({ x: tree.x, z: tree.z + tree.r + 0.6 }));
    await a.next('welcome');
    a.send({ t: 'act', id: tree.id, action: 'hug' });
    const hug = await a.next('emote');
    expect(hug.action).toBe('hug');
    // The tree is towards −z: facing π.
    expect(Math.abs(Math.abs(hug.facing) - Math.PI)).toBeLessThan(0.05);
    await pause();
    a.send({ t: 'act', id: tree.id, action: 'pickLeaf' });
    expect((await a.next('emote')).action).toBe('pickLeaf');
  });
});

describe('the tea house', () => {
  const at = (p: { x: number; z: number }) => ({ at: { x: p.x, z: p.z, facing: 0 } });
  const pause = (ms = 350) => new Promise((r) => setTimeout(r, ms));
  const stove = TEA_STOVES[0] as Interactable;
  const bar = COFFEE_BARS[0] as Interactable;
  const table = TEA_TABLES[0] as Interactable;
  const front = (thing: Interactable) => approachPoint(thing, { x: thing.x, z: thing.z + 5 });

  it('a pot brewed at the stove shows up on the table for everyone; it must steep first', async () => {
    const a = await connect(ana, at(front(stove)));
    await a.next('welcome');
    const b = await connect(binh, at(approachPoint(table, { x: table.x - 5, z: table.z })));
    await b.next('welcome');

    a.send({ t: 'act', id: stove.id, action: 'brewTea' });
    expect((await b.next('emote')).action).toBe('brewTea');
    const brewed = await b.next('teapot');
    expect(brewed).toMatchObject({ table: table.id, pot: { cups: 6 } });

    b.send({ t: 'act', id: table.id, action: 'pourTea' });
    expect((await b.next('error')).code).toBe('NOT_READY');
    await pause();
    a.send({ t: 'act', id: stove.id, action: 'brewTea' });
    expect((await a.next('error')).code).toBe('POT_FULL');

    // Newcomers see the pot too.
    const c = await connect(await named('chi@example.com', 'Chi'), at({ x: -12, z: -24 }));
    expect((await c.next('welcome')).world.teapots[table.id]?.cups).toBe(6);
  });

  it('pours from the bench (but brewing needs standing up)', async () => {
    const seat = SEATS.find((s) => s.fixed) as SeatSpot;
    const a = await connect(ana, at(seatPose(seat, seat).stand));
    await a.next('welcome');
    a.send({ t: 'act', id: seat.id, action: 'sit' });
    expect((await a.next('update')).player.seat).toBe(seat.id);
    await pause();
    a.send({ t: 'act', id: table.id, action: 'pourTea' });
    expect((await a.next('error')).code).toBe('POT_EMPTY');
  });

  it('a phin coffee drips in your hands; it can be put down', async () => {
    const a = await connect(ana, at(front(bar)));
    await a.next('welcome');
    const b = await connect(binh, at({ x: -12, z: -24 }));
    await b.next('welcome');

    a.send({ t: 'act', id: bar.id, action: 'brewCoffee' });
    const held = (await b.next('update')).player;
    expect(held).toMatchObject({ holding: 'coffee', cup: { kind: 'coffee', sips: 4 } });
    expect(held.cup?.readyAt).toBeGreaterThan(Date.now() + 10_000);

    await pause();
    a.send({ t: 'act', id: 'coffee', action: 'drink' });
    expect((await a.next('error')).code).toBe('NOT_READY');
    await pause();
    a.send({ t: 'act', id: 'coffee', action: 'dropCup' });
    expect((await b.next('update')).player).toMatchObject({ holding: null, cup: null });
  });

  it('refuses the stove from across the clearing', async () => {
    const a = await connect(ana, at({ x: -12, z: -23 }));
    await a.next('welcome');
    a.send({ t: 'act', id: stove.id, action: 'brewTea' });
    expect((await a.next('error')).code).toBe('TOO_FAR');
  });
});

describe('the lotus lake', () => {
  const at = (p: { x: number; z: number }) => ({ at: { x: p.x, z: p.z, facing: 0 } });
  const pause = (ms = 350) => new Promise((r) => setTimeout(r, ms));
  const spot = FISHING_SPOTS[0] as Interactable;

  it('casts from a spot (others see the bobber), and an early strike scares the fish', async () => {
    const a = await connect(ana, at(spot));
    const me = (await a.next('welcome')).you;
    const b = await connect(binh, at(FISHING_SPOTS[1] as Interactable));
    await b.next('welcome');
    a.send({ t: 'act', id: spot.id, action: 'cast' });
    expect((await b.next('emote')).action).toBe('cast');
    const cast = (await b.next('update')).player;
    expect(cast).toMatchObject({ id: me.id, fishing: { spot: spot.id } });
    expect(cast.fishing?.biteAt).toBeGreaterThan(Date.now() + 1000);

    await pause();
    a.send({ t: 'act', id: 'line', action: 'strike' });
    expect((await a.next('error')).code).toBe('TOO_EARLY');
    expect((await b.next('update')).player.fishing).toBeNull();
  });

  it('reels in when walking off, and refuses spots out of reach', async () => {
    const a = await connect(ana, at(spot));
    await a.next('welcome');
    a.send({ t: 'act', id: spot.id, action: 'cast' });
    await a.next('update');
    a.send({ t: 'move', x: spot.x + 1, z: spot.z, facing: 0, speed: 3 });
    expect((await a.next('update')).player.fishing).toBeNull();
    const other = FISHING_SPOTS[1] as Interactable;
    await pause();
    a.send({ t: 'act', id: other.id, action: 'cast' });
    expect((await a.next('error')).code).toBe('TOO_FAR');
  });

  it('a full bag must be emptied first; letting go needs the water nearby', async () => {
    const res = await request(t.app)
      .get('/fishing/bag')
      .set('authorization', `Bearer ${ana.accessToken}`)
      .expect(200);
    expect(res.body).toEqual({ fish: [], size: 20 });
    const { catches } = await import('../db/schema');
    const userId = (
      await request(t.app).get('/me').set('authorization', `Bearer ${ana.accessToken}`)
    ).body.id as string;
    const rows = await t.database.db
      .insert(catches)
      .values(Array.from({ length: 20 }, () => ({ userId, species: 'ro', weightG: 100 })))
      .returning();

    const away = await connect(ana);
    await away.next('welcome');
    away.send({ t: 'act', id: rows[0]?.id ?? '', action: 'release' });
    expect((await away.next('error')).code).toBe('TOO_FAR');
    away.ws.close();
    await away.closed;

    const a = await connect(ana, at(spot));
    await a.next('welcome');
    a.send({ t: 'act', id: spot.id, action: 'cast' });
    expect((await a.next('error')).code).toBe('BAG_FULL');
    await pause();
    a.send({ t: 'act', id: rows[0]?.id ?? '', action: 'release' });
    const let_go = await a.next('emote');
    expect(let_go).toMatchObject({ action: 'release', fish: { species: 'ro', weightG: 100 } });
    const board = await request(t.app)
      .get('/fishing/leaderboard')
      .set('authorization', `Bearer ${ana.accessToken}`)
      .expect(200);
    expect(board.body.mostThisWeek[0]).toMatchObject({ name: 'Ana', count: 20 });
  });
});

describe('utilities', () => {
  const pause = (ms = 350) => new Promise((r) => setTimeout(r, ms));

  it('draws the same fortune all day, and others see it', async () => {
    const altar = ALTARS[0] as Interactable;
    const a = await connect(ana, {
      at: { x: altar.x, z: altar.z + 0.9, facing: Math.PI },
      tz: 'Asia/Ho_Chi_Minh',
    });
    const me = (await a.next('welcome')).you;
    expect(me.tz).toBe('Asia/Ho_Chi_Minh');
    const b = await connect(binh, { tz: 'Not/AZone' });
    expect((await b.next('welcome')).you.tz).toBeNull();
    a.send({ t: 'act', id: altar.id, action: 'drawFortune' });
    const first = await b.next('emote');
    expect(first).toMatchObject({ id: me.id, action: 'drawFortune', fortune: { again: false } });
    await pause();
    a.send({ t: 'act', id: altar.id, action: 'drawFortune' });
    const second = await b.next('emote');
    expect(second.fortune).toEqual({ index: first.fortune?.index, again: true });
    // Too far from the altar.
    await pause();
    b.send({ t: 'act', id: altar.id, action: 'drawFortune' });
    expect((await b.next('error')).code).toBe('TOO_FAR');
  });

  it('pins notes on the board: everyone is told, only the author takes them down', async () => {
    const auth = (r: request.Test, who: AuthResponse) =>
      r.set('authorization', `Bearer ${who.accessToken}`);
    const b = await connect(binh);
    await b.next('welcome');
    const pinned = await auth(request(t.app).post('/rooms/main/notes'), ana)
      .send({ text: '  Họp 3h chiều  ', color: 2 })
      .expect(201);
    expect(pinned.body.notes[0]).toMatchObject({ text: 'Họp 3h chiều', color: 2, mine: true });
    await b.next('notes');
    const id = pinned.body.notes[0].id as string;

    await auth(request(t.app).post('/rooms/main/notes'), ana).send({ text: 'again' }).expect(429);
    await auth(request(t.app).post('/rooms/main/notes'), binh).send({ text: '' }).expect(400);
    const seen = await auth(request(t.app).get('/rooms/main/notes'), binh).expect(200);
    expect(seen.body.notes).toMatchObject([{ authorName: 'Ana', mine: false }]);
    await auth(request(t.app).delete(`/notes/${id}`), binh).expect(403);
    await auth(request(t.app).delete(`/notes/${id}`), ana).expect(204);
    await b.next('notes');
    await auth(request(t.app).get('/rooms/nowhere/notes'), ana).expect(404);
  });
});

describe('areas', () => {
  const at = (p: { x: number; z: number }) => ({ at: { x: p.x, z: p.z, facing: 0 } });
  const pause = (ms = 350) => new Promise((r) => setTimeout(r, ms));
  const teaGate = AREA_EXITS.courtyard.find((e) => e.to === 'tea');
  if (!teaGate) throw new Error('no tea gate');
  /** Inside the tea gate, up against the edge of the courtyard. */
  const inTeaGate = { x: teaGate.x, z: teaGate.edge + 0.4 };
  const inTea = { x: -12, z: -24 };

  it('people in different areas neither see nor hear each other', async () => {
    const a = await connect(ana);
    expect((await a.next('welcome')).area).toBe('courtyard');
    const b = await connect(binh, at(inTea));
    const welcome = await b.next('welcome');
    expect(welcome.area).toBe('tea');
    expect(welcome.players).toEqual([]);
    expect(welcome.world.animals.map((x) => x[0])).toEqual(animalsIn('tea').map((x) => x.id));
    a.send({ t: 'say', text: 'xin chào sân' });
    expect((await a.next('chat')).message.text).toBe('xin chào sân');
    await pause(300);
    expect(b.has('chat')).toBe(false);
    expect(b.has('join')).toBe(false);
  });

  it('the play yard has its game tables; moves reach everyone there', async () => {
    const yard = { x: 12, z: -25 };
    const a = await connect(ana, at(yard));
    const welcome = await a.next('welcome');
    expect(welcome.area).toBe('games');
    const caro = welcome.world.games.find((g) => g.game === 'caro');
    if (!caro) throw new Error('no caro table');
    const b = await connect(binh, at({ x: 13, z: -25 }));
    await b.next('welcome');
    a.send({ t: 'game', table: caro.id, op: { op: 'sit', side: 0 } });
    b.send({ t: 'game', table: caro.id, op: { op: 'sit', side: 1 } });
    await b.next('game');
    await b.next('game');
    b.send({ t: 'game', table: caro.id, op: { op: 'caro', cell: 0 } });
    expect((await b.next('error')).code).toBe('NOT_YOUR_TURN');
    a.send({ t: 'game', table: caro.id, op: { op: 'caro', cell: 112 } });
    const moved = (await b.next('game')).game;
    expect(moved).toMatchObject({ game: 'caro', turn: 1, moves: 1 });
    // Leaving the yard mid-game gives it to the other player.
    a.ws.close();
    const after = (await b.next('game')).game;
    expect(after).toMatchObject({ winner: 1, forfeit: true });
  });

  it('room-wide chat reaches every area and is in the history of each', async () => {
    const a = await connect(ana);
    await a.next('welcome');
    const b = await connect(binh, at(inTea));
    await b.next('welcome');
    a.send({ t: 'say', text: 'cả phòng ơi', channel: 'room' });
    const heard = (await b.next('chat')).message;
    expect(heard).toMatchObject({ text: 'cả phòng ơi', channel: 'room', area: 'courtyard' });
    expect((await a.next('chat')).message.channel).toBe('room');
    // Area chat stays in its area.
    b.send({ t: 'say', text: 'chỉ hiên trà' });
    expect((await b.next('chat')).message).toMatchObject({ channel: 'area', area: 'tea' });
    await pause(300);
    expect(a.has('chat')).toBe(false);
    // Someone arriving at the lake later still sees the room-wide line, not the tea one.
    const c = await connect(await named('chi@example.com', 'Chi'), at({ x: -26, z: -1 }));
    const welcome = await c.next('welcome');
    expect(welcome.area).toBe('lake');
    expect(welcome.chat.map((m) => m.text)).toEqual(['cả phòng ơi']);
  });

  it('walking through a gate moves you to the next area, in front of everyone there', async () => {
    const a = await connect(ana, at(inTeaGate));
    await a.next('welcome');
    const c = await connect(await named('chi@example.com', 'Chi'));
    await c.next('welcome');
    const b = await connect(binh, at(inTea));
    await b.next('welcome');

    a.send({ t: 'travel', to: 'tea' });
    const arrived = await a.next('welcome');
    expect(arrived.area).toBe('tea');
    expect(arrived.you).toMatchObject({ x: teaGate.arrive.x, z: teaGate.arrive.z });
    expect(arrived.players.map((p) => p.name)).toEqual(['Bình']);
    expect((await b.next('join')).player.name).toBe('Ana');
    expect((await c.next('leave')).id).toBe(arrived.you.id);

    // The way back is the tea clearing's own gate: not from the middle of the clearing.
    await pause();
    a.send({ t: 'travel', to: 'courtyard' });
    expect((await a.next('error')).code).toBe('TOO_FAR');
    a.send({ t: 'travel', to: 'lake' });
    expect((await a.next('error')).code).toBe('TOO_FAR');
  });

  it('a reload comes back to the area you were in; a drink goes through the gate with you', async () => {
    const bar = COFFEE_BARS[0] as Interactable;
    const a = await connect(ana, at(approachPoint(bar, { x: bar.x, z: bar.z + 5 })));
    await a.next('welcome');
    a.send({ t: 'act', id: bar.id, action: 'brewCoffee' });
    await a.next('update');
    // Walk to the gate back to the courtyard and through it.
    const back = AREA_EXITS.tea.find((e) => e.to === 'courtyard');
    if (!back) throw new Error('no way back');
    const steps = [
      { x: -10.5, z: -27.5 },
      { x: -11.5, z: -25.5 },
      { x: -12, z: -23.5 },
      { x: back.x, z: back.edge - 0.4 },
    ];
    for (const p of steps) {
      a.send({ t: 'move', x: p.x, z: p.z, facing: Math.PI, speed: 3 });
      await pause();
    }
    a.send({ t: 'travel', to: 'courtyard' });
    const out = await a.next('welcome');
    expect(out.area).toBe('courtyard');
    expect(out.you).toMatchObject({ holding: 'coffee', cup: { kind: 'coffee' } });

    a.ws.close();
    await a.closed;
    const again = await connect(ana);
    expect((await again.next('welcome')).area).toBe('courtyard');
    // Leave from the tea clearing, come back without saying where: the tea clearing.
    const b = await connect(binh, at(inTea));
    await b.next('welcome');
    b.ws.close();
    await b.closed;
    const b2 = await connect(binh);
    expect((await b2.next('welcome')).area).toBe('tea');
  });

  it('feeds the fish in a tank, once in a while', async () => {
    const tank = AQUARIUMS[0] as Interactable;
    const a = await connect(ana, at(approachPoint(tank, tank)));
    expect((await a.next('welcome')).area).toBe('tea');
    a.send({ t: 'act', id: tank.id, action: 'feedAquarium' });
    expect((await a.next('emote')).action).toBe('feedAquarium');
    const feeds = (await a.next('feeds')).feeds;
    expect(feeds).toMatchObject([{ kind: 'tank', x: tank.x, z: tank.z }]);
    await pause();
    a.send({ t: 'act', id: tank.id, action: 'feedAquarium' });
    expect((await a.next('error')).code).toBe('FED');
  });

  it('tosses bread to the ducks from the shore; things of other areas are out of reach', async () => {
    const bag = BREAD_BAGS[0] as Interactable;
    const a = await connect(ana, at(approachPoint(bag, { x: bag.x + 1, z: bag.z })));
    const welcome = await a.next('welcome');
    expect(welcome.area).toBe('lake');
    expect(welcome.world.animals.map((x) => x[0])).toEqual(['duck:0', 'duck:1', 'duck:2']);
    a.send({ t: 'act', id: bag.id, action: 'takeBread' });
    expect((await a.next('update')).player.holding).toBe('bread');
    await pause();
    // Facing west, over the water.
    a.send({ t: 'move', x: -23.2, z: 2.6, facing: -Math.PI / 2, speed: 0 });
    await pause(150);
    a.send({ t: 'act', id: 'bread', action: 'throwBread' });
    expect((await a.next('feeds')).feeds).toMatchObject([{ kind: 'ducks' }]);
    // A lantern in the courtyard: not from here (no answer at all).
    await pause();
    a.send({ t: 'act', id: (LANTERNS[0] as Interactable).id, action: 'toggle' });
    await pause(300);
    expect(a.has('lantern')).toBe(false);
  });

  it('takes a desk you sit at; then only you sit there, and you can decorate or give it up', async () => {
    const auth = (r: request.Test, who: AuthResponse) =>
      r.set('authorization', `Bearer ${who.accessToken}`);
    const chair = DESK_CHAIRS[2] as SeatSpot;
    const stand = seatPose(chair, chair).stand;
    const a = await connect(ana, at(stand));
    expect((await a.next('welcome')).area).toBe('office');
    const b = await connect(binh, at({ x: stand.x + 0.6, z: stand.z }));
    await b.next('welcome');

    // Not sitting there yet: no.
    await auth(request(t.app).put('/rooms/main/desks/desk:2'), ana).expect(403);
    a.send({ t: 'act', id: chair.id, action: 'sit' });
    expect((await a.next('update')).player.seat).toBe(chair.id);
    const claimed = await auth(request(t.app).put('/rooms/main/desks/desk:2'), ana).expect(200);
    expect(claimed.body.desks).toMatchObject([{ id: 'desk:2', ownerName: 'Ana', decor: [] }]);
    await b.next('desks');

    await auth(request(t.app).put('/rooms/main/desks/desk:2/decor'), ana)
      .send({ decor: ['plant', 'mug'] })
      .expect(200);
    await auth(request(t.app).put('/rooms/main/desks/desk:2/decor'), ana)
      .send({ decor: ['plant', 'plant'] })
      .expect(400);
    await auth(request(t.app).put('/rooms/main/desks/desk:2/decor'), binh)
      .send({ decor: ['mug'] })
      .expect(403);
    await auth(request(t.app).put('/rooms/main/desks/desk:99'), ana).expect(400);

    // Ana gets up; Bình may not sit at her desk.
    a.send({ t: 'stand' });
    await b.next('update');
    await pause();
    b.send({ t: 'act', id: chair.id, action: 'sit' });
    expect((await b.next('error')).code).toBe('DESK_TAKEN');

    await auth(request(t.app).delete('/rooms/main/desks/desk:2'), binh).expect(403);
    const freed = await auth(request(t.app).delete('/rooms/main/desks/desk:2'), ana).expect(200);
    expect(freed.body.desks).toEqual([]);
    await pause();
    b.send({ t: 'act', id: chair.id, action: 'sit' });
    expect((await b.next('update')).player.seat).toBe(chair.id);
  });

  it('the focus table starts a shared pomodoro when someone sits, and stops when empty', async () => {
    const chair = FOCUS_CHAIRS[0] as SeatSpot;
    const a = await connect(ana, at(seatPose(chair, chair).stand));
    const welcome = await a.next('welcome');
    expect(welcome.world.focus).toEqual({ phase: 'idle', endsAt: null, round: 0 });
    a.send({ t: 'act', id: chair.id, action: 'sit' });
    expect((await a.next('focus')).focus).toMatchObject({ phase: 'focus', round: 1 });
    a.send({ t: 'stand' });
    expect((await a.next('focus')).focus.phase).toBe('idle');
  });
});
