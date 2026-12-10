import {
  AREA_WORLDS,
  ASK_TIMEOUT_MS,
  BED_SEATS,
  DEFAULT_STATUS,
  isFree,
  PLAYER_RADIUS,
  type SeatSpot,
  type ServerMessage,
  seatPose,
  TUB_SEATS,
} from '@playground/shared';
import { describe, expect, it } from 'vitest';
import type { WebSocket } from 'ws';
import { type Client, Room } from '../realtime/room';

/** Khu nghỉ on a clock we move by hand; people come in standing where we say. */
function setUp() {
  let now = Date.parse('2026-12-10T10:00:00Z');
  const room = new Room('main', 'spa', () => now);
  const inboxes = new Map<string, ServerMessage[]>();
  const join = (id: string, name: string, at: { x: number; z: number }) => {
    const inbox: ServerMessage[] = [];
    inboxes.set(id, inbox);
    const ws = {
      OPEN: 1,
      readyState: 1,
      send: (d: string) => inbox.push(JSON.parse(d) as ServerMessage),
    } as unknown as WebSocket;
    const client: Client = {
      ws,
      room,
      view: {
        id,
        name,
        character: null,
        x: 0,
        z: 0,
        facing: 0,
        speed: 0,
        seat: null,
        holding: null,
        cup: null,
        fishing: null,
        status: DEFAULT_STATUS,
        away: false,
        voice: 'off',
        tz: 'UTC',
      },
      dirty: false,
      lastMoveAt: now,
      chatTimes: [],
      window: { start: now, count: 0 },
      alive: true,
      lastActionAt: 0,
    };
    room.enter(client, { ...at, facing: 0 }, undefined);
    inbox.length = 0;
    return client;
  };
  /** Gets into (or asks to join) `seat`, standing where you step in from. */
  const sit = (c: Client, seat: SeatSpot) => {
    now += 1_000;
    const at = seatPose(seat, c.view).stand;
    c.view.x = at.x;
    c.view.z = at.z;
    room.onMessage(c, { t: 'act', id: seat.id, action: 'sit' }, now);
  };
  const said = (c: Client) => (inboxes.get(c.view.id) ?? []).filter((m) => m.t !== 'update');
  const clear = () => {
    for (const inbox of inboxes.values()) inbox.length = 0;
  };
  return {
    room,
    join,
    sit,
    said,
    clear,
    later: (ms: number) => {
      now += ms;
      room.tick();
    },
  };
}

const tub = TUB_SEATS.filter((s) => s.id.startsWith('bath:0:'));
const bed = BED_SEATS.filter((s) => s.id.startsWith('bed:2:'));

describe('khu nghỉ: tubs and beds', () => {
  it('places to step out to are clear of walls and furniture', () => {
    for (const seat of [...TUB_SEATS, ...BED_SEATS]) {
      expect(isFree(seat.stand as { x: number; z: number }, PLAYER_RADIUS, AREA_WORLDS.spa)).toBe(
        true,
      );
    }
  });

  it('an empty tub: straight in; then others ask the first one in', () => {
    const s = setUp();
    const ana = s.join('a', 'Ana', { x: 0, z: 25 });
    const binh = s.join('b', 'Bình', { x: 0, z: 25 });
    s.sit(ana, tub[0] as SeatSpot);
    expect(ana.view.seat).toBe('bath:0:0');

    s.clear();
    s.sit(binh, tub[1] as SeatSpot);
    expect(binh.view.seat).toBeNull();
    expect(s.said(ana)).toEqual([{ t: 'ask', from: 'b', name: 'Bình', seat: 'bath:0:1' }]);
    expect(s.said(binh)).toEqual([{ t: 'asking', seat: 'bath:0:1', name: 'Ana' }]);

    // Asking again while waiting is refused; then Ana says yes.
    s.clear();
    s.sit(binh, tub[1] as SeatSpot);
    expect(s.said(binh)).toEqual([{ t: 'error', code: 'ASKING' }]);
    s.room.onMessage(ana, { t: 'answer', from: 'b', yes: true }, 0);
    expect(binh.view.seat).toBe('bath:0:1');
    expect(s.said(binh).at(-1)).toEqual({ t: 'answered', yes: true, name: 'Ana' });
  });

  it('a no keeps them out; only the first one in can answer', () => {
    const s = setUp();
    const ana = s.join('a', 'Ana', { x: 15, z: 37 });
    const binh = s.join('b', 'Bình', { x: 15, z: 37 });
    const chi = s.join('c', 'Chi', { x: 15, z: 37 });
    s.sit(ana, bed[0] as SeatSpot);
    s.sit(binh, bed[1] as SeatSpot);
    s.room.onMessage(chi, { t: 'answer', from: 'b', yes: true }, 0);
    expect(binh.view.seat).toBeNull();
    s.room.onMessage(ana, { t: 'answer', from: 'b', yes: false }, 0);
    expect(binh.view.seat).toBeNull();
    expect(s.said(binh).at(-1)).toEqual({ t: 'answered', yes: false, name: 'Ana' });
    // Asking again is fine after a no.
    s.clear();
    s.sit(binh, bed[1] as SeatSpot);
    expect(s.said(ana)).toHaveLength(1);
  });

  it('unanswered requests run out; the host getting out calls them off', () => {
    const s = setUp();
    const ana = s.join('a', 'Ana', { x: 0, z: 25 });
    const binh = s.join('b', 'Bình', { x: 0, z: 25 });
    s.sit(ana, tub[0] as SeatSpot);
    s.sit(binh, tub[1] as SeatSpot);
    s.clear();
    s.later(ASK_TIMEOUT_MS + 1);
    expect(s.said(binh)).toEqual([{ t: 'answered', yes: false, name: 'Ana', expired: true }]);
    expect(s.said(ana)).toEqual([{ t: 'askGone', from: 'b' }]);

    s.sit(binh, tub[1] as SeatSpot);
    s.clear();
    s.room.onMessage(ana, { t: 'stand' }, 0);
    expect(s.said(binh)).toEqual([{ t: 'answered', yes: false, name: 'Ana', expired: true }]);
    // The tub is empty now: straight in.
    s.sit(binh, tub[1] as SeatSpot);
    expect(binh.view.seat).toBe('bath:0:1');
  });

  it('a full tub turns people away; when the first one leaves, the next decides', () => {
    const s = setUp();
    const [ana, binh, chi] = [
      s.join('a', 'Ana', { x: 0, z: 25 }),
      s.join('b', 'Bình', { x: 0, z: 25 }),
      s.join('c', 'Chi', { x: 0, z: 25 }),
    ] as [Client, Client, Client];
    s.sit(ana, tub[0] as SeatSpot);
    s.sit(binh, tub[1] as SeatSpot);
    s.room.onMessage(ana, { t: 'answer', from: 'b', yes: true }, 0);
    s.clear();
    s.sit(chi, tub[0] as SeatSpot);
    expect(s.said(chi)).toEqual([{ t: 'error', code: 'SEAT_TAKEN' }]);

    s.room.leave(ana);
    s.clear();
    s.sit(chi, tub[0] as SeatSpot);
    expect(s.said(binh)).toEqual([{ t: 'ask', from: 'c', name: 'Chi', seat: 'bath:0:0' }]);
  });
});
