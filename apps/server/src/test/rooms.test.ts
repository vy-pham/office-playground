import {
  type AuthResponse,
  CLOSE_CODES,
  DEFAULT_CHARACTER,
  type RoomsResponse,
  type ServerMessage,
} from '@playground/shared';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import WebSocket from 'ws';
import { startTestApp } from './helpers';

let t: Awaited<ReturnType<typeof startTestApp>>;
let url: string;
let owner: AuthResponse;
let guest: AuthResponse;
const sockets: WebSocket[] = [];

const as = (auth: AuthResponse) => ({
  get: (path: string) =>
    request(t.app).get(path).set('authorization', `Bearer ${auth.accessToken}`),
  post: (path: string, body: object = {}) =>
    request(t.app).post(path).set('authorization', `Bearer ${auth.accessToken}`).send(body),
  delete: (path: string) =>
    request(t.app).delete(path).set('authorization', `Bearer ${auth.accessToken}`),
});

const person = async (email: string, name: string) => {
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

/** Opens a socket to `room`; resolves with the first message or the close code. */
function enter(auth: AuthResponse, room?: string) {
  const ws = new WebSocket(url);
  sockets.push(ws);
  const messages: ServerMessage[] = [];
  const closed = new Promise<number>((resolve) => ws.on('close', (code) => resolve(code)));
  const first = new Promise<ServerMessage | number>((resolve) => {
    ws.on('message', (d) => {
      const m = JSON.parse(d.toString()) as ServerMessage;
      messages.push(m);
      resolve(m);
    });
    void closed.then(resolve);
  });
  ws.on('open', () => ws.send(JSON.stringify({ t: 'hello', token: auth.accessToken, room })));
  return { ws, first, closed, messages };
}

beforeEach(async () => {
  t = await startTestApp();
  url = await t.listen();
  owner = await person('owner@example.com', 'Chủ phòng');
  guest = await person('guest@example.com', 'Khách');
});

afterEach(async () => {
  for (const s of sockets.splice(0)) s.terminate();
  await t.close();
});

describe('rooms', () => {
  it('creates a room the owner is in, and rejects taken or bad ids', async () => {
    const res = await as(owner)
      .post('/rooms', { id: 'Team-Design', password: 'tra-sen' })
      .expect(201);
    expect(res.body.room).toMatchObject({ id: 'team-design', owner: true, member: true });
    expect(res.body.invite).toMatch(/^[A-Za-z0-9_-]{20,}$/);

    await as(guest).post('/rooms', { id: 'team-design', password: 'xxxx' }).expect(409);
    await as(guest).post('/rooms', { id: 'main', password: 'xxxx' }).expect(400);
    await as(guest).post('/rooms', { id: 'a b', password: 'xxxx' }).expect(400);
    await as(guest).post('/rooms', { id: 'ok-id', password: '123' }).expect(400);
  });

  it('lists rooms for everyone; entering from the list needs the password once', async () => {
    await as(owner).post('/rooms', { id: 'team', password: 'secret' }).expect(201);
    const list = (await as(guest).get('/rooms').expect(200)).body as RoomsResponse;
    expect(list.rooms).toEqual([
      expect.objectContaining({ id: 'team', ownerName: 'Chủ phòng', owner: false, member: false }),
    ]);

    expect((await as(guest).post('/rooms/team/join').expect(403)).body.code).toBe(
      'PASSWORD_REQUIRED',
    );
    expect(
      (await as(guest).post('/rooms/team/join', { password: 'nope' }).expect(403)).body.code,
    ).toBe('WRONG_PASSWORD');
    const ok = await as(guest).post('/rooms/team/join', { password: 'secret' }).expect(200);
    expect(ok.body.room.member).toBe(true);
    // A member comes back without the password.
    await as(guest).post('/rooms/team/join').expect(200);
  });

  it('lets anyone with the invite link in without the password', async () => {
    const { invite } = (await as(owner).post('/rooms', { id: 'team', password: 'secret' })).body;
    await as(guest).post('/rooms/team/join', { invite: 'wrong-code' }).expect(403);
    await as(guest).post('/rooms/team/join', { invite }).expect(200);
    // Members can share the link too.
    expect((await as(guest).get('/rooms/team/invite').expect(200)).body.invite).toBe(invite);
  });

  it('hides the invite from non-members and slows down password guessing', async () => {
    await as(owner).post('/rooms', { id: 'team', password: 'secret' }).expect(201);
    await as(guest).get('/rooms/team/invite').expect(403);
    for (let i = 0; i < 5; i++) await as(guest).post('/rooms/team/join', { password: `x${i}xx` });
    const res = await as(guest).post('/rooms/team/join', { password: 'secret' }).expect(429);
    expect(res.body.code).toBe('RATE_LIMITED');
  });

  it('answers 404 for a room that does not exist', async () => {
    await as(guest).post('/rooms/nowhere/join', { password: 'xxxx' }).expect(404);
  });

  it('only lets members into a room over the socket, and keeps rooms apart', async () => {
    await as(owner).post('/rooms', { id: 'team', password: 'secret' }).expect(201);
    expect(await enter(guest, 'team').first).toBe(CLOSE_CODES.forbidden);
    expect(await enter(guest, 'nowhere').first).toBe(CLOSE_CODES.roomGone);

    const inRoom = enter(owner, 'team');
    expect(await inRoom.first).toMatchObject({ t: 'welcome', room: 'team' });
    const inMain = enter(guest);
    expect(await inMain.first).toMatchObject({ t: 'welcome', room: 'main', players: [] });

    const list = (await as(guest).get('/rooms').expect(200)).body as RoomsResponse;
    expect(list.mainOnline).toBe(1);
    expect(list.rooms[0]?.online).toBe(1);

    // Chat in the room does not reach the main courtyard.
    inRoom.ws.send(JSON.stringify({ t: 'say', text: 'chỉ trong phòng' }));
    await new Promise((r) => setTimeout(r, 200));
    expect(inRoom.messages.some((m) => m.t === 'chat')).toBe(true);
    expect(inMain.messages.some((m) => m.t === 'chat')).toBe(false);
  });

  it('deleting a room is for the owner, and sends everyone in it away', async () => {
    const { invite } = (await as(owner).post('/rooms', { id: 'team', password: 'secret' })).body;
    await as(guest).post('/rooms/team/join', { invite }).expect(200);
    const inside = enter(guest, 'team');
    await inside.first;

    await as(guest).delete('/rooms/team').expect(403);
    await as(owner).delete('/rooms/team').expect(204);
    expect(await inside.closed).toBe(CLOSE_CODES.roomGone);
    expect(((await as(guest).get('/rooms')).body as RoomsResponse).rooms).toEqual([]);
  });

  it('limits how many rooms one person can own', async () => {
    for (let i = 0; i < 10; i++) {
      await as(owner)
        .post('/rooms', { id: `room-${i}`, password: 'secret' })
        .expect(201);
    }
    const res = await as(owner).post('/rooms', { id: 'room-10', password: 'secret' }).expect(400);
    expect(res.body.code).toBe('ROOM_LIMIT');
  });
});
