import { type AuthResponse, DEFAULT_CHARACTER } from '@playground/shared';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import WebSocket from 'ws';
import { pushTokens } from '../db/schema';
import { FakePushSender, startTestApp } from './helpers';

let t: Awaited<ReturnType<typeof startTestApp>>;
let url: string;
let android: FakePushSender;
let ios: FakePushSender;
let ana: AuthResponse;
let binh: AuthResponse;
let chi: AuthResponse;
const sockets: WebSocket[] = [];

const TOKEN_B = 'fcm-token-binh-0001';
const TOKEN_C = 'a'.repeat(64);

const as = (auth: AuthResponse) => ({
  put: (path: string, body: unknown) =>
    request(t.app)
      .put(path)
      .set('authorization', `Bearer ${auth.accessToken}`)
      .send(body as object),
  post: (path: string, body: unknown = {}) =>
    request(t.app)
      .post(path)
      .set('authorization', `Bearer ${auth.accessToken}`)
      .send(body as object),
  delete: (path: string, body: unknown) =>
    request(t.app)
      .delete(path)
      .set('authorization', `Bearer ${auth.accessToken}`)
      .send(body as object),
});

const named = async (email: string, name: string, locale: 'vi' | 'en' = 'vi') => {
  const auth = await t.signIn(email);
  await request(t.app)
    .patch('/me')
    .set('authorization', `Bearer ${auth.accessToken}`)
    .send({ displayName: name, locale })
    .expect(200);
  await as(auth).put('/me/character', { character: DEFAULT_CHARACTER }).expect(200);
  return auth;
};

/** Connects to the playground and waits until welcomed. */
const enter = async (auth: AuthResponse, room?: string) => {
  const ws = new WebSocket(url);
  sockets.push(ws);
  await new Promise((resolve) => ws.once('open', resolve));
  const welcomed = new Promise<void>((resolve) =>
    ws.on('message', (d) => {
      if ((JSON.parse(d.toString()) as { t: string }).t === 'welcome') resolve();
    }),
  );
  ws.send(JSON.stringify({ t: 'hello', token: auth.accessToken, ...(room ? { room } : {}) }));
  await welcomed;
  return ws;
};

/** Pushes are sent after the fact; give them a moment. */
const settle = async (sender: FakePushSender, count: number) => {
  for (let i = 0; i < 50 && sender.sent.length < count; i++) {
    await new Promise((r) => setTimeout(r, 20));
  }
  await new Promise((r) => setTimeout(r, 30));
};

beforeEach(async () => {
  android = new FakePushSender();
  ios = new FakePushSender();
  t = await startTestApp({}, { push: { android, ios } });
  url = await t.listen();
  ana = await named('ana@example.com', 'Ana');
  binh = await named('binh@example.com', 'Bình Trần');
  chi = await named('chi@example.com', 'Chi', 'en');
  await as(binh).put('/me/push-token', { token: TOKEN_B, platform: 'android' }).expect(204);
  await as(chi).put('/me/push-token', { token: TOKEN_C, platform: 'ios' }).expect(204);
});

afterEach(async () => {
  for (const ws of sockets.splice(0)) ws.terminate();
  await t.close();
});

describe('push notifications', () => {
  it('registers and removes device tokens', async () => {
    await as(ana).put('/me/push-token', { token: 'x', platform: 'android' }).expect(400);
    await as(ana).put('/me/push-token', { token: TOKEN_B, platform: 'web' }).expect(400);
    await request(t.app)
      .put('/me/push-token')
      .send({ token: TOKEN_B, platform: 'ios' })
      .expect(401);
    // Someone else's token cannot be removed; the same device signing in moves it over.
    await as(ana).delete('/me/push-token', { token: TOKEN_B }).expect(204);
    expect(await t.database.db.select().from(pushTokens)).toHaveLength(2);
    await as(ana).put('/me/push-token', { token: TOKEN_B, platform: 'android' }).expect(204);
    const rows = await t.database.db.select().from(pushTokens);
    expect(rows.find((r) => r.token === TOKEN_B)?.userId).toBe(ana.user.id);
    await as(ana).delete('/me/push-token', { token: TOKEN_B }).expect(204);
    expect(await t.database.db.select().from(pushTokens)).toHaveLength(1);
  });

  it('pushes an @mention to people who are away, in their language', async () => {
    const a = await enter(ana);
    a.send(JSON.stringify({ t: 'say', text: 'Trà xong rồi @binh tran và @CHI ơi' }));
    await settle(android, 1);
    await settle(ios, 1);
    expect(android.sent).toEqual([
      {
        token: TOKEN_B,
        message: {
          title: 'Ana nhắc đến bạn · Sân chính',
          body: 'Trà xong rồi @binh tran và @CHI ơi',
          data: { kind: 'mention', room: 'main' },
        },
      },
    ]);
    expect(ios.sent[0]?.message.title).toBe('Ana mentioned you · Courtyard');
  });

  it('does not push to people in the playground, unmentioned, or too often', async () => {
    const a = await enter(ana);
    await enter(chi);
    a.send(JSON.stringify({ t: 'say', text: '@Chi hi' }));
    a.send(JSON.stringify({ t: 'say', text: 'email chi@example.com, @Bình Trầnxyz' }));
    a.send(JSON.stringify({ t: 'say', text: '@Bình Trần một' }));
    a.send(JSON.stringify({ t: 'say', text: '@Bình Trần hai' }));
    await settle(android, 2);
    expect(ios.sent).toEqual([]);
    expect(android.sent.map((s) => s.message.body)).toEqual(['@Bình Trần một']);
  });

  it('only pushes mentions in a private room to its members', async () => {
    await as(ana).post('/rooms', { id: 'team', password: 'secret' }).expect(201);
    await as(chi).post('/rooms/team/join', { password: 'secret' }).expect(200);
    const a = await enter(ana, 'team');
    a.send(JSON.stringify({ t: 'say', text: '@Chi @Bình Trần review nhé' }));
    await settle(ios, 1);
    expect(ios.sent.map((s) => s.message.title)).toEqual(['Ana mentioned you · Room team']);
    expect(android.sent).toEqual([]);
  });

  it('pushes new notes in a private room to members who are away', async () => {
    await as(ana).post('/rooms', { id: 'team', password: 'secret' }).expect(201);
    await as(binh).post('/rooms/team/join', { password: 'secret' }).expect(200);
    await as(ana).post('/rooms/team/notes', { text: 'Demo lúc 4h' }).expect(201);
    await as(ana).post('/rooms/main/notes', { text: 'Ở sân chính thì không push' }).expect(201);
    await settle(android, 1);
    expect(android.sent.map((s) => s.message)).toEqual([
      {
        title: 'Giấy mới trên bảng ghim · Phòng team',
        body: 'Ana: Demo lúc 4h',
        data: { kind: 'note', room: 'team' },
      },
    ]);
    expect(ios.sent).toEqual([]);
  });

  it('forgets tokens the push service says are gone', async () => {
    android.result = 'gone';
    const a = await enter(ana);
    a.send(JSON.stringify({ t: 'say', text: '@Bình Trần?' }));
    await settle(android, 1);
    const rows = await t.database.db.select().from(pushTokens);
    expect(rows.map((r) => r.token)).toEqual([TOKEN_C]);
  });
});
