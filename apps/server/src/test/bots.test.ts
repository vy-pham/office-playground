import { AREA_IDS, areaAt, MAIN_ROOM, type ServerMessage } from '@playground/shared';
import { describe, expect, it } from 'vitest';
import type { WebSocket } from 'ws';
import { seeded } from '../realtime/bots';
import { RealtimeHub } from '../realtime/hub';
import type { Client } from '../realtime/room';

/** A hub with no sockets on a clock we move by hand; bots in the main room. */
function setUp(count: number, seed = 7) {
  let now = Date.parse('2026-12-09T03:00:00Z');
  const hub = new RealtimeHub({
    tokens: {} as never,
    loadUser: async () => null,
    canEnter: async () => 'ok',
    now: () => now,
    random: seeded(seed),
  });
  const crowd = hub.startBots(count);
  if (!crowd) throw new Error('no bots');
  const areas = () => AREA_IDS.map((a) => hub.room(MAIN_ROOM, a));
  const run = (seconds: number, each?: () => void) => {
    for (let i = 0; i < seconds * 10; i++) {
      now += 100;
      crowd.tick();
      for (const room of areas()) room.tick();
      each?.();
    }
  };
  return { hub, crowd, areas, run };
}

describe('bots', () => {
  it('join the main room as players, named as bots', () => {
    const { hub } = setUp(10);
    const players = hub.online(MAIN_ROOM);
    expect(players).toHaveLength(10);
    expect(new Set(players.map((p) => p.id)).size).toBe(10);
    for (const p of players) {
      expect(p.name).toMatch(/🤖$/);
      expect(p.character).not.toBeNull();
    }
    expect(hub.onlineIn(MAIN_ROOM)).toBe(10);
  });

  it('walk about, sit, use things and travel, staying inside their area', () => {
    const { hub, crowd, areas, run } = setUp(10);
    const start = new Map(crowd.clients.map((c) => [c.view.id, { x: c.view.x, z: c.view.z }]));
    const seen = { sat: new Set<string>(), areas: new Set<string>(), maxSpeed: 0 };
    run(20 * 60, () => {
      for (const c of crowd.clients) {
        if (c.view.seat) seen.sat.add(c.view.id);
        seen.areas.add(c.room.area);
        seen.maxSpeed = Math.max(seen.maxSpeed, c.view.speed);
        // Never outside the area they are in.
        expect(areaAt(c.view)).toBe(c.room.area);
      }
      // Never two on one seat.
      const seats = crowd.clients.flatMap((c) => (c.view.seat ? [c.view.seat] : []));
      expect(new Set(seats).size).toBe(seats.length);
    });
    expect(hub.online(MAIN_ROOM)).toHaveLength(10);
    const moved = crowd.clients.filter((c) => {
      const s = start.get(c.view.id);
      return s && Math.hypot(c.view.x - s.x, c.view.z - s.z) > 1;
    });
    expect(moved.length).toBeGreaterThanOrEqual(8);
    expect(seen.sat.size).toBeGreaterThanOrEqual(3);
    expect(seen.areas.size).toBeGreaterThanOrEqual(3);
    expect(seen.maxSpeed).toBeLessThanOrEqual(3.2);
    // Everyone is in exactly one area.
    const counted = areas().reduce((n, r) => n + r.clients.size, 0);
    expect(counted).toBe(10);
  });

  it('are seen by people: moves, gestures and the odd chat line', () => {
    const { areas, run } = setUp(10, 3);
    const inbox: ServerMessage[] = [];
    const ws = {
      OPEN: 1,
      readyState: 1,
      send: (d: string) => inbox.push(JSON.parse(d) as ServerMessage),
    } as unknown as WebSocket;
    const courtyard = areas()[0];
    if (!courtyard) throw new Error('no courtyard');
    const person: Client = {
      ws,
      room: courtyard,
      view: {
        id: 'u1',
        name: 'Người thật',
        character: null,
        x: 0,
        z: 0,
        facing: 0,
        speed: 0,
        seat: null,
        holding: null,
        cup: null,
        fishing: null,
        status: { kind: 'working', note: null, until: null },
        away: false,
        voice: 'off',
        tz: null,
      },
      dirty: false,
      lastMoveAt: 0,
      chatTimes: [],
      window: { start: 0, count: 0 },
      alive: true,
      lastActionAt: 0,
    };
    courtyard.enter(person, { x: 0, z: 12, facing: 0 }, undefined);
    run(10 * 60);
    const kinds = new Set(inbox.map((m) => m.t));
    expect(kinds.has('moves')).toBe(true);
    expect(kinds.has('react') || kinds.has('emote')).toBe(true);
    expect(inbox.some((m) => m.t === 'chat' && m.message.name.endsWith('🤖'))).toBe(true);
  });

  it('none when the count is 0', () => {
    const hub = new RealtimeHub({
      tokens: {} as never,
      loadUser: async () => null,
      canEnter: async () => 'ok',
    });
    expect(hub.startBots(0)).toBeNull();
    expect(hub.online(MAIN_ROOM)).toHaveLength(0);
  });
});
