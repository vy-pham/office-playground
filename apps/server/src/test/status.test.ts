import {
  type AuthResponse,
  DEFAULT_CHARACTER,
  type ServerMessage,
  type UserView,
} from '@playground/shared';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import WebSocket from 'ws';
import { startTestApp } from './helpers';

let t: Awaited<ReturnType<typeof startTestApp>>;
let url: string;
let ana: AuthResponse;
const sockets: WebSocket[] = [];

const setStatus = (auth: AuthResponse, body: object) =>
  request(t.app).put('/me/status').set('authorization', `Bearer ${auth.accessToken}`).send(body);
const me = async (auth: AuthResponse) =>
  (await request(t.app).get('/me').set('authorization', `Bearer ${auth.accessToken}`).expect(200))
    .body as UserView;

const person = async (email: string, name: string) => {
  const auth = await t.signIn(email);
  const authed = (r: request.Test) => r.set('authorization', `Bearer ${auth.accessToken}`);
  await authed(request(t.app).patch('/me')).send({ displayName: name }).expect(200);
  await authed(request(t.app).put('/me/character'))
    .send({ character: DEFAULT_CHARACTER })
    .expect(200);
  return auth;
};

/** A socket in the main courtyard that collects every message. */
async function online(auth: AuthResponse) {
  const ws = new WebSocket(url);
  sockets.push(ws);
  const inbox: ServerMessage[] = [];
  ws.on('message', (d) => inbox.push(JSON.parse(d.toString()) as ServerMessage));
  await new Promise((r) => ws.on('open', r));
  ws.send(JSON.stringify({ t: 'hello', token: auth.accessToken }));
  const next = async <T extends ServerMessage['t']>(type: T) => {
    for (let i = 0; i < 40; i++) {
      const i2 = inbox.findIndex((m) => m.t === type);
      if (i2 >= 0) return inbox.splice(0, i2 + 1).at(-1) as Extract<ServerMessage, { t: T }>;
      await new Promise((r) => setTimeout(r, 50));
    }
    throw new Error(`no ${type}`);
  };
  return { ws, next };
}

beforeEach(async () => {
  t = await startTestApp();
  url = await t.listen();
  ana = await person('ana@example.com', 'Ana');
});

afterEach(async () => {
  for (const s of sockets.splice(0)) s.terminate();
  await t.close();
});

describe('status', () => {
  it('starts as working', async () => {
    expect(ana.user.status).toEqual({ kind: 'working', note: null, until: null });
  });

  it('sets a timed status with a note, which ends by itself', async () => {
    const res = await setStatus(ana, { kind: 'focus', note: ' Review PR ', minutes: 25 }).expect(
      200,
    );
    expect((res.body as UserView).status).toEqual({
      kind: 'focus',
      note: 'Review PR',
      until: '2026-12-03T09:25:00.000Z',
    });
    expect((await me(ana)).status.kind).toBe('focus');

    t.advance(26 * 60);
    expect((await me(ana)).status).toEqual({ kind: 'working', note: null, until: null });
  });

  it('keeps an untimed status, and "working" never has a timer', async () => {
    await setStatus(ana, { kind: 'meeting' }).expect(200);
    t.advance(5 * 60 * 60);
    expect((await me(ana)).status.kind).toBe('meeting');
    const res = await setStatus(ana, { kind: 'working', minutes: 30 }).expect(200);
    expect((res.body as UserView).status.until).toBeNull();
  });

  it('rejects unknown kinds and over-long notes', async () => {
    await setStatus(ana, { kind: 'sleeping' }).expect(400);
    await setStatus(ana, { kind: 'focus', note: 'x'.repeat(61) }).expect(400);
    await setStatus(ana, { kind: 'focus', note: '<b>hi</b>' }).expect(400);
  });

  it('shows status changes, expiry and being away to everyone in the room', async () => {
    const binh = await person('binh@example.com', 'Bình');
    const a = await online(ana);
    await a.next('welcome');
    const b = await online(binh);
    expect((await b.next('welcome')).players[0]?.status.kind).toBe('working');

    await setStatus(ana, { kind: 'break', note: 'Đi pha trà', minutes: 15 }).expect(200);
    expect((await b.next('update')).player.status).toMatchObject({
      kind: 'break',
      note: 'Đi pha trà',
    });

    t.advance(16 * 60);
    t.app.realtime.expireStatuses();
    expect((await b.next('update')).player.status.kind).toBe('working');

    a.ws.send(JSON.stringify({ t: 'away', away: true }));
    expect((await b.next('update')).player.away).toBe(true);
    a.ws.send(JSON.stringify({ t: 'away', away: false }));
    expect((await b.next('update')).player.away).toBe(false);
  });
});
