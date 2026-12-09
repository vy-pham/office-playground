import { type AuthResponse, DEFAULT_CHARACTER } from '@playground/shared';
import { decodeJwt, jwtVerify } from 'jose';
import request from 'supertest';
import { afterEach, describe, expect, it } from 'vitest';
import WebSocket from 'ws';
import { startTestApp } from './helpers';

const LIVEKIT = {
  LIVEKIT_URL: 'wss://voice.example.com',
  LIVEKIT_API_KEY: 'APIkey123',
  // Made up for the test (and long enough for HS256).
  LIVEKIT_API_SECRET: 'x'.repeat(40),
};

let t: Awaited<ReturnType<typeof startTestApp>>;
const sockets: WebSocket[] = [];

afterEach(async () => {
  for (const ws of sockets.splice(0)) ws.terminate();
  await t.close();
});

const as = (auth: AuthResponse) => ({
  get: (path: string) =>
    request(t.app).get(path).set('authorization', `Bearer ${auth.accessToken}`),
  post: (path: string, body: object = {}) =>
    request(t.app).post(path).set('authorization', `Bearer ${auth.accessToken}`).send(body),
});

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

/** Connects to a room's realtime socket (at a point, to pick the area) and waits for the welcome. */
async function enter(
  url: string,
  auth: AuthResponse,
  room?: string,
  at?: { x: number; z: number },
) {
  const ws = new WebSocket(url);
  sockets.push(ws);
  const inbox: Array<{ t: string; area?: string }> = [];
  ws.on('message', (d) => inbox.push(JSON.parse(d.toString())));
  await new Promise((r) => ws.once('open', r));
  ws.send(
    JSON.stringify({
      t: 'hello',
      token: auth.accessToken,
      ...(room ? { room } : {}),
      ...(at ? { at: { ...at, facing: 0 } } : {}),
    }),
  );
  for (let i = 0; i < 100 && !inbox.some((m) => m.t === 'welcome'); i++) {
    await new Promise((r) => setTimeout(r, 20));
  }
  return { ws, welcome: inbox.find((m) => m.t === 'welcome') };
}

describe('voice', () => {
  it('is off without a LiveKit server', async () => {
    t = await startTestApp();
    const ana = await named('ana@example.com', 'Ana');
    expect((await as(ana).get('/voice').expect(200)).body).toEqual({ enabled: false });
    const res = await as(ana).post('/rooms/main/voice-token').expect(503);
    expect(res.body.code).toBe('UNAVAILABLE');
  });

  it('gives members a microphone-only token for the channel of the area they are in', async () => {
    t = await startTestApp(LIVEKIT);
    const url = await t.listen();
    const ana = await named('ana@example.com', 'Ana');
    const binh = await named('binh@example.com', 'Bình');
    expect((await as(ana).get('/voice').expect(200)).body).toEqual({ enabled: true });
    await request(t.app).post('/rooms/main/voice-token').expect(401);
    // Not in the room (no realtime connection): no token.
    await as(ana).post('/rooms/main/voice-token').expect(403);

    const inMain = await enter(url, ana);
    expect(inMain.welcome?.area).toBe('courtyard');
    const res = await as(ana).post('/rooms/main/voice-token').expect(200);
    expect(res.body).toMatchObject({
      url: LIVEKIT.LIVEKIT_URL,
      room: 'playground-main.courtyard',
      area: 'courtyard',
    });
    const { payload } = await jwtVerify(
      res.body.token,
      new TextEncoder().encode(LIVEKIT.LIVEKIT_API_SECRET),
    );
    expect(payload).toMatchObject({
      iss: LIVEKIT.LIVEKIT_API_KEY,
      sub: ana.user.id,
      name: 'Ana',
      video: {
        room: 'playground-main.courtyard',
        roomJoin: true,
        canPublish: true,
        canSubscribe: true,
        canPublishData: false,
        canPublishSources: ['microphone'],
      },
    });
    expect((payload.exp ?? 0) - (payload.iat ?? 0)).toBe(2 * 60 * 60);

    // A private room: members only.
    await as(ana).post('/rooms', { id: 'team', password: 'secret' }).expect(201);
    await as(binh).post('/rooms/team/voice-token').expect(403);
    await as(binh).post('/rooms/nope/voice-token').expect(404);
    await as(binh).post('/rooms/team/join', { password: 'secret' }).expect(200);
    // In the team room's tea clearing: that area's channel.
    const inTeam = await enter(url, binh, 'team', { x: -12, z: -24 });
    expect(inTeam.welcome?.area).toBe('tea');
    const team = await as(binh).post('/rooms/team/voice-token').expect(200);
    expect(decodeJwt(team.body.token)).toMatchObject({
      sub: binh.user.id,
      video: { room: 'playground-team.tea' },
    });

    // In the office (meeting room): the screen may be shared too.
    const inOffice = await enter(url, ana, 'team', { x: 26, z: -1 });
    expect(inOffice.welcome?.area).toBe('office');
    const office = await as(ana).post('/rooms/team/voice-token').expect(200);
    expect(decodeJwt(office.body.token)).toMatchObject({
      video: {
        room: 'playground-team.office',
        canPublishSources: ['microphone', 'screen_share', 'screen_share_audio'],
      },
    });
  });

  it('shows who is in voice to the room', async () => {
    t = await startTestApp(LIVEKIT);
    const url = await t.listen();
    const ana = await named('ana@example.com', 'Ana');
    const binh = await named('binh@example.com', 'Bình');
    const open = async (auth: AuthResponse) => {
      const ws = new WebSocket(url);
      sockets.push(ws);
      const inbox: Array<{ t: string; player?: { id: string; voice: string } }> = [];
      ws.on('message', (d) => inbox.push(JSON.parse(d.toString())));
      await new Promise((r) => ws.once('open', r));
      ws.send(JSON.stringify({ t: 'hello', token: auth.accessToken }));
      const until = async (pred: () => boolean) => {
        for (let i = 0; i < 100 && !pred(); i++) await new Promise((r) => setTimeout(r, 20));
        expect(pred()).toBe(true);
      };
      await until(() => inbox.some((m) => m.t === 'welcome'));
      return { ws, inbox, until };
    };
    const a = await open(ana);
    const b = await open(binh);
    a.ws.send(JSON.stringify({ t: 'voice', state: 'on' }));
    await b.until(() =>
      b.inbox.some(
        (m) => m.t === 'update' && m.player?.id === ana.user.id && m.player.voice === 'on',
      ),
    );
    a.ws.send(JSON.stringify({ t: 'voice', state: 'loud' }));
    await a.until(() => a.ws.readyState === WebSocket.CLOSED);
  });
});
