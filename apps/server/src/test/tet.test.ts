import {
  approachPoint,
  CALLIGRAPHERS,
  CHU,
  DEFAULT_STATUS,
  type Interactable,
  LIXI_POINTS,
  LIXI_TREES,
  type ServerMessage,
} from '@playground/shared';
import { describe, expect, it } from 'vitest';
import type { WebSocket } from 'ws';
import { type Client, Room } from '../realtime/room';

/** A courtyard room on a clock we move by hand, with one person standing at `at`. */
function setUp(start: string, at: Interactable) {
  let now = Date.parse(start);
  const gifts: Array<{ id: string; points: number }> = [];
  const room = new Room(
    'main',
    'courtyard',
    () => now,
    () => 0.99,
    undefined,
    undefined,
    undefined,
    undefined,
    (who, points) => gifts.push({ id: who.id, points }),
  );
  const inbox: ServerMessage[] = [];
  const ws = {
    OPEN: 1,
    readyState: 1,
    send: (d: string) => inbox.push(JSON.parse(d) as ServerMessage),
  } as unknown as WebSocket;
  const spot = approachPoint(at, { x: at.x, z: at.z + 3 });
  const client: Client = {
    ws,
    room,
    view: {
      id: 'u1',
      name: 'Ana',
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
      tz: 'Asia/Ho_Chi_Minh',
    },
    dirty: false,
    lastMoveAt: now,
    chatTimes: [],
    window: { start: now, count: 0 },
    alive: true,
    lastActionAt: 0,
  };
  room.enter(client, { ...spot, facing: 0 }, undefined);
  const act = (action: 'takeLixi' | 'askWord') => {
    now += 5_000;
    inbox.length = 0;
    room.onMessage(client, { t: 'act', id: at.id, action }, now);
    return inbox.at(-1);
  };
  return { act, gifts, later: (ms: number) => (now += ms) };
}

const tree = LIXI_TREES[0] as Interactable;
const ongdo = CALLIGRAPHERS[0] as Interactable;

describe('tết in the courtyard', () => {
  it('a red envelope a day from mùng 1, into the bầu cua points', () => {
    const before = setUp('2027-02-05T10:00:00+07:00', tree);
    expect(before.act('takeLixi')).toEqual({ t: 'error', code: 'NOT_TET' });

    const t = setUp('2027-02-06T09:00:00+07:00', tree);
    const got = t.act('takeLixi');
    expect(got).toMatchObject({ t: 'emote', action: 'takeLixi', lixi: LIXI_POINTS.at(-1) });
    expect(t.gifts).toEqual([{ id: 'u1', points: LIXI_POINTS.at(-1) }]);
    expect(t.act('takeLixi')).toEqual({ t: 'error', code: 'LIXI_TAKEN' });
    t.later(24 * 3600_000);
    expect(t.act('takeLixi')).toMatchObject({ action: 'takeLixi' });

    const after = setUp('2027-02-16T09:00:00+07:00', tree);
    expect(after.act('takeLixi')).toEqual({ t: 'error', code: 'NOT_TET' });
  });

  it('the calligrapher writes one word a day, all season', () => {
    const off = setUp('2026-12-09T09:00:00+07:00', ongdo);
    expect(off.act('askWord')).toEqual({ t: 'error', code: 'NOT_TET' });

    const t = setUp('2027-02-01T09:00:00+07:00', ongdo);
    const first = t.act('askWord') as Extract<ServerMessage, { t: 'emote' }>;
    expect(first.word?.again).toBe(false);
    expect(first.word?.index).toBeLessThan(CHU.length);
    const again = t.act('askWord') as Extract<ServerMessage, { t: 'emote' }>;
    expect(again.word).toEqual({ index: first.word?.index, again: true });
  });
});
