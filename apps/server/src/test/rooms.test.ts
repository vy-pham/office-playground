import {
  type AuthResponse,
  CLOSE_CODES,
  DEFAULT_CHARACTER,
  type RoomMembersResponse,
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
  patch: (path: string, body: object = {}) =>
    request(t.app).patch(path).set('authorization', `Bearer ${auth.accessToken}`).send(body),
  put: (path: string, body: object = {}) =>
    request(t.app).put(path).set('authorization', `Bearer ${auth.accessToken}`).send(body),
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

/** Opens a socket to `room`; `first` is the first message, or the close code on a refusal. */
function enter(auth: AuthResponse, room?: string) {
  const ws = new WebSocket(url);
  sockets.push(ws);
  const messages: ServerMessage[] = [];
  const closed = new Promise<number>((resolve) => ws.on('close', (code) => resolve(code)));
  const first = new Promise<ServerMessage | number>((resolve) => {
    ws.on('message', (d) => {
      const m = JSON.parse(d.toString()) as ServerMessage;
      messages.push(m);
      // A refusal says its close code first (`bye`), then closes.
      resolve(m.t === 'bye' ? m.code : m);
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

describe('room owner tools', () => {
  const setUp = async () => {
    const { invite } = (await as(owner).post('/rooms', { id: 'team', password: 'secret' })).body;
    await as(guest).post('/rooms/team/join', { invite }).expect(200);
    return invite as string;
  };

  it('names and describes the room; everyone in it hears about it; only the owner may', async () => {
    await setUp();
    const inside = enter(guest, 'team');
    await inside.first;
    await as(guest).patch('/rooms/team', { name: 'Nhóm Thiết kế' }).expect(403);
    const res = await as(owner)
      .patch('/rooms/team', { name: '  Nhóm Thiết kế ', description: 'Họp 9h sáng thứ Hai' })
      .expect(200);
    expect(res.body.room).toMatchObject({
      name: 'Nhóm Thiết kế',
      description: 'Họp 9h sáng thứ Hai',
    });
    await new Promise((r) => setTimeout(r, 100));
    expect(inside.messages.some((m) => m.t === 'roomInfo')).toBe(true);
    const listed = ((await as(guest).get('/rooms')).body as RoomsResponse).rooms[0];
    expect(listed).toMatchObject({ id: 'team', name: 'Nhóm Thiết kế' });
    // An empty name clears it; too long is refused.
    await as(owner).patch('/rooms/team', { name: '' }).expect(200);
    expect(((await as(owner).get('/rooms')).body as RoomsResponse).rooms[0]?.name).toBeNull();
    await as(owner)
      .patch('/rooms/team', { name: 'x'.repeat(41) })
      .expect(400);
  });

  it('changes the password: members stay in, newcomers need the new one', async () => {
    await setUp();
    const third = await person('third@example.com', 'Người thứ ba');
    await as(guest).put('/rooms/team/password', { password: 'moi-moi' }).expect(403);
    await as(owner).put('/rooms/team/password', { password: 'moi-moi' }).expect(204);
    await as(guest).post('/rooms/team/join').expect(200);
    const old = await as(third).post('/rooms/team/join', { password: 'secret' }).expect(403);
    expect(old.body.code).toBe('WRONG_PASSWORD');
    await as(third).post('/rooms/team/join', { password: 'moi-moi' }).expect(200);
  });

  it('a new invite link stops the old one working', async () => {
    const oldInvite = await setUp();
    const third = await person('third@example.com', 'Người thứ ba');
    await as(guest).post('/rooms/team/invite').expect(403);
    const { invite } = (await as(owner).post('/rooms/team/invite').expect(200)).body;
    expect(invite).not.toBe(oldInvite);
    expect((await as(owner).get('/rooms/team/invite')).body.invite).toBe(invite);
    const stale = await as(third).post('/rooms/team/join', { invite: oldInvite }).expect(403);
    expect(stale.body.code).toBe('PASSWORD_REQUIRED');
    await as(third).post('/rooms/team/join', { invite }).expect(200);
  });

  it('lists members with who is in; taking someone out sends them away until they come back', async () => {
    const invite = await setUp();
    const inside = enter(guest, 'team');
    await inside.first;
    await as(guest).get('/rooms/team/members').expect(403);
    const list = (await as(owner).get('/rooms/team/members').expect(200))
      .body as RoomMembersResponse;
    expect(list.members.map((m) => [m.name, m.owner, m.online])).toEqual([
      ['Chủ phòng', true, false],
      ['Khách', false, true],
    ]);
    expect(list.banned).toEqual([]);

    await as(owner).delete(`/rooms/team/members/${owner.user.id}`).expect(403);
    await as(owner).delete(`/rooms/team/members/${guest.user.id}`).expect(204);
    expect(await inside.closed).toBe(CLOSE_CODES.removed);
    const after = (await as(owner).get('/rooms/team/members')).body as RoomMembersResponse;
    expect(after.members.map((m) => m.name)).toEqual(['Chủ phòng']);
    // No longer a member: the socket is refused until they come back with the link.
    expect(await enter(guest, 'team').closed).toBe(CLOSE_CODES.forbidden);
    await as(guest).post('/rooms/team/join', { invite }).expect(200);
  });

  it('a banned person is sent away and kept out, even with the link or password, until unbanned', async () => {
    const invite = await setUp();
    const inside = enter(guest, 'team');
    await inside.first;
    await as(owner).put(`/rooms/team/bans/${guest.user.id}`).expect(204);
    expect(await inside.closed).toBe(CLOSE_CODES.removed);

    const byLink = await as(guest).post('/rooms/team/join', { invite }).expect(403);
    expect(byLink.body.code).toBe('BANNED');
    await as(guest).post('/rooms/team/join', { password: 'secret' }).expect(403);
    expect(await enter(guest, 'team').closed).toBe(CLOSE_CODES.forbidden);
    const list = (await as(owner).get('/rooms/team/members')).body as RoomMembersResponse;
    expect(list.banned.map((b) => b.name)).toEqual(['Khách']);

    await as(owner).delete(`/rooms/team/bans/${guest.user.id}`).expect(204);
    await as(guest).post('/rooms/team/join', { invite }).expect(200);
    expect(
      ((await as(owner).get('/rooms/team/members')).body as RoomMembersResponse).banned,
    ).toEqual([]);
  });
});
