import cors from 'cors';
import { sql } from 'drizzle-orm';
import express, { type RequestHandler } from 'express';
import { rateLimit } from 'express-rate-limit';
import helmet from 'helmet';
import type { Env } from './config/env';
import type { Db } from './db/client';
import { type Clock, systemClock } from './lib/clock';
import { authenticate, errorHandler, notFound } from './lib/http';
import type { Mailer } from './mail/mailer';
import { authRoutes } from './modules/auth/auth.routes';
import { AuthService } from './modules/auth/auth.service';
import { TokenService } from './modules/auth/token.service';
import { desksRoutes } from './modules/desks/desks.routes';
import { DesksService } from './modules/desks/desks.service';
import { fishingRoutes } from './modules/fishing/fishing.routes';
import { FishingService } from './modules/fishing/fishing.service';
import { notesRoutes } from './modules/notes/notes.routes';
import { NotesService } from './modules/notes/notes.service';
import { sendersFromEnv } from './modules/push/from-env';
import { pushRoutes } from './modules/push/push.routes';
import { type PushSenders, PushService } from './modules/push/push.service';
import { roomsRoutes } from './modules/rooms/rooms.routes';
import { RoomsService } from './modules/rooms/rooms.service';
import { loadUserView } from './modules/users/user-view';
import { usersRoutes } from './modules/users/users.routes';
import { voiceRoutes } from './modules/voice/voice.routes';
import { VoiceService } from './modules/voice/voice.service';
import { RealtimeHub } from './realtime/hub';

export interface AppDeps {
  env: Env;
  db: Db;
  mailer: Mailer;
  clock?: Clock;
  /** Per-IP rate limiting (tests turn it off). */
  rateLimit?: boolean;
  /** Push senders; by default from the environment (FCM / APNs), none in development. */
  push?: PushSenders;
}

export function createApp({
  env,
  db,
  mailer,
  clock = systemClock,
  rateLimit: limit = true,
  push: pushSenders = sendersFromEnv(env),
}: AppDeps) {
  const app = express();
  app.disable('x-powered-by');
  if (env.TRUST_PROXY) app.set('trust proxy', env.TRUST_PROXY);

  app.use(helmet());
  app.use(cors({ origin: env.CORS_ORIGINS, maxAge: 600 }));
  app.use(express.json({ limit: '16kb' }));

  const tokens = new TokenService(env.JWT_SECRET);
  const auth = new AuthService({
    db,
    tokens,
    mailer,
    clock,
    secret: env.JWT_SECRET,
    appName: env.APP_NAME,
    allowedDomains: env.ALLOWED_EMAIL_DOMAINS,
  });
  const authLimiter: RequestHandler = limit
    ? rateLimit({
        windowMs: 60_000,
        limit: 20,
        standardHeaders: 'draft-8',
        legacyHeaders: false,
        handler: (_req, res) => {
          res.status(429).json({ code: 'RATE_LIMITED', message: 'Too many requests' });
        },
      })
    : (_req, _res, next) => next();

  app.get('/health', async (_req, res) => {
    await db.execute(sql`select 1`);
    res.json({ ok: true });
  });
  app.use(authRoutes(auth, authLimiter));
  // The hub asks the rooms service who may enter; the service asks the hub who is online.
  let rooms: RoomsService | null = null;
  const canEnter = async (userId: string, roomId: string) =>
    rooms ? rooms.canEnter(userId, roomId) : ('missing' as const);
  // Pushes happen after the reply; a failure there must not reach the request.
  const quietly = (work: Promise<void>) =>
    void work.catch((err) => console.error('[push]', err instanceof Error ? err.message : err));
  const push = new PushService({
    db,
    clock,
    senders: pushSenders,
    isOnline: (id) => realtime.isOnline(id),
    canEnter,
    log: env.NODE_ENV === 'development' ? (line) => console.log(line) : undefined,
  });
  const fishing = new FishingService({ db, clock });
  const realtime = new RealtimeHub({
    fishing,
    clock,
    tokens,
    loadUser: (id) => loadUserView(db, id, clock()),
    canEnter,
    onChat: (roomId, m) => quietly(push.chatSaid(roomId, m.from, m.name, m.text)),
    deskOwner: (roomId, deskId) => desks.ownerOf(roomId, deskId),
  });
  rooms = new RoomsService({
    db,
    clock,
    online: (id) => realtime.onlineIn(id),
    isIn: (userId, roomId) => realtime.areaOf(userId, roomId) !== null,
    kick: (userId, roomId) => realtime.kick(userId, roomId),
    changed: (roomId) => realtime.roomChanged(roomId),
    closeRoom: (id) => {
      realtime.closeRoom(id);
      void notes.clearRoom(id);
      void desks.clearRoom(id);
    },
  });
  const notes = new NotesService({
    db,
    clock,
    canEnter,
    changed: (roomId) => realtime.notesChanged(roomId),
    pinned: (roomId, userId, text) => quietly(push.notePinned(roomId, userId, text)),
  });
  app.use(fishingRoutes(fishing, authenticate(tokens)));
  app.use(notesRoutes(notes, authenticate(tokens)));
  const desks = new DesksService({
    db,
    clock,
    canEnter,
    seatOf: (userId, roomId) => realtime.seatOf(userId, roomId),
    changed: (roomId) => realtime.desksChanged(roomId),
  });
  app.use(desksRoutes(desks, authenticate(tokens)));
  app.use(pushRoutes(push, authenticate(tokens)));
  const voice = new VoiceService({
    config:
      env.LIVEKIT_URL && env.LIVEKIT_API_KEY && env.LIVEKIT_API_SECRET
        ? {
            url: env.LIVEKIT_URL,
            apiKey: env.LIVEKIT_API_KEY,
            apiSecret: env.LIVEKIT_API_SECRET,
            roomPrefix: env.LIVEKIT_ROOM_PREFIX,
          }
        : null,
    canEnter,
    displayName: async (id) => (await loadUserView(db, id, clock()))?.displayName ?? null,
    areaOf: (id, roomId) => realtime.areaOf(id, roomId),
  });
  app.use(voiceRoutes(voice, authenticate(tokens)));
  app.use(roomsRoutes(rooms, authenticate(tokens), authLimiter));
  app.use(
    usersRoutes(db, authenticate(tokens), clock, (userId) => void realtime.userChanged(userId)),
  );

  app.use(notFound);
  app.use(errorHandler);
  // Call `realtime.attach(httpServer)` once listening to accept WebSocket connections.
  return Object.assign(app, { realtime });
}
