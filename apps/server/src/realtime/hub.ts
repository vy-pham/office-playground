import type { Server } from 'node:http';
import {
  CHAT_HISTORY,
  type ChatMessage,
  CLOSE_CODES,
  ClientMessageSchema,
  COURTYARD,
  COURTYARD_SPAWN,
  clampToBounds,
  isFree,
  MAX_MOVE_SPEED,
  MOVE_INTERVAL_MS,
  type MoveTuple,
  PLAYER_RADIUS,
  type PlayerView,
  type ServerMessage,
  type UserView,
} from '@playground/shared';
import { type RawData, type WebSocket, WebSocketServer } from 'ws';
import { newOpaqueToken } from '../lib/crypto';
import type { TokenService } from '../modules/auth/token.service';

/** Seconds to send `hello` after connecting. */
const HELLO_TIMEOUT_MS = 5_000;
/** Dead connections (laptop lid closed) are dropped after missing one ping. */
const HEARTBEAT_MS = 30_000;
/** Chat: at most this many messages per window per person. */
const CHAT_BURST = 5;
const CHAT_WINDOW_MS = 10_000;
/** Any message type: more than this per second closes the socket. */
const MAX_MESSAGES_PER_SECOND = 40;
/** Where someone was is remembered this long, so a reload puts them back there. */
const REMEMBER_POSITION_MS = 30 * 60_000;

interface Client {
  ws: WebSocket;
  view: PlayerView;
  /** Moved since the last broadcast. */
  dirty: boolean;
  lastMoveAt: number;
  chatTimes: number[];
  window: { start: number; count: number };
  alive: boolean;
}

export interface RealtimeDeps {
  tokens: TokenService;
  loadUser: (userId: string) => Promise<UserView | null>;
  now?: () => number;
}

const round = (n: number) => Math.round(n * 100) / 100;
const normaliseAngle = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/**
 * Presence and chat for the courtyard, in memory. One socket per account: connecting again
 * (another tab, phone) replaces the older connection.
 */
export class RealtimeHub {
  private readonly clients = new Map<string, Client>();
  private readonly lastSeen = new Map<
    string,
    { x: number; z: number; facing: number; at: number }
  >();
  private readonly chat: ChatMessage[] = [];
  private wss: WebSocketServer | null = null;
  private timers: NodeJS.Timeout[] = [];
  private readonly now: () => number;

  constructor(private readonly deps: RealtimeDeps) {
    this.now = deps.now ?? Date.now;
  }

  /** Accepts WebSocket upgrades on `/ws` of an HTTP server. */
  attach(server: Server) {
    this.wss = new WebSocketServer({ server, path: '/ws', maxPayload: 8 * 1024 });
    this.wss.on('connection', (ws) => this.onConnection(ws));
    this.timers.push(
      setInterval(() => this.flushMoves(), MOVE_INTERVAL_MS),
      setInterval(() => this.heartbeat(), HEARTBEAT_MS),
    );
  }

  close() {
    for (const t of this.timers) clearInterval(t);
    this.timers = [];
    for (const c of this.clients.values()) c.ws.terminate();
    this.clients.clear();
    this.wss?.close();
  }

  /** Everyone currently connected. */
  get online(): PlayerView[] {
    return [...this.clients.values()].map((c) => c.view);
  }

  /** The profile or look changed (REST API): show it to everyone. */
  async userChanged(userId: string) {
    const client = this.clients.get(userId);
    if (!client) return;
    const user = await this.deps.loadUser(userId);
    if (!user || this.clients.get(userId) !== client) return;
    client.view.name = user.displayName ?? '';
    client.view.character = user.character;
    this.broadcast({ t: 'update', player: client.view });
  }

  // ── Connection lifecycle ─────────────────────────────────────────────────────

  private onConnection(ws: WebSocket) {
    let client: Client | null = null;
    let greeting = false;
    const helloTimer = setTimeout(
      () => ws.close(CLOSE_CODES.helloTimeout, 'hello timeout'),
      HELLO_TIMEOUT_MS,
    );

    ws.on('message', async (data) => {
      const msg = parseMessage(data);
      if (!msg) {
        ws.close(CLOSE_CODES.protocol, 'bad message');
        return;
      }
      if (client) {
        this.onMessage(client, msg);
        return;
      }
      // Before the welcome only one `hello` is accepted; anything else is ignored.
      if (msg.t !== 'hello' || greeting) return;
      greeting = true;
      clearTimeout(helloTimer);
      client = await this.join(ws, msg);
    });

    ws.on('close', () => {
      clearTimeout(helloTimer);
      if (client) this.leave(client);
    });
    ws.on('error', () => ws.terminate());
  }

  private async join(
    ws: WebSocket,
    hello: Extract<ReturnType<typeof parseMessage>, { t: 'hello' }>,
  ): Promise<Client | null> {
    let user: UserView | null = null;
    try {
      const { userId } = await this.deps.tokens.verifyAccess(hello.token);
      user = await this.deps.loadUser(userId);
    } catch {
      user = null;
    }
    if (!user) {
      ws.close(CLOSE_CODES.unauthorized, 'unauthorized');
      return null;
    }
    if (ws.readyState !== ws.OPEN) return null;

    const previous = this.clients.get(user.id);
    if (previous) {
      // Quietly hand the avatar over to the new connection: no leave/join flicker.
      this.clients.delete(user.id);
      previous.ws.close(CLOSE_CODES.replaced, 'replaced');
    }

    const now = this.now();
    const at = this.startingPose(user.id, hello.at, previous?.view);
    const client: Client = {
      ws,
      view: {
        id: user.id,
        name: user.displayName ?? '',
        character: user.character,
        ...at,
        speed: 0,
      },
      dirty: false,
      lastMoveAt: now,
      chatTimes: [],
      window: { start: now, count: 0 },
      alive: true,
    };
    ws.on('pong', () => {
      client.alive = true;
    });

    this.clients.set(user.id, client);
    this.send(client, {
      t: 'welcome',
      you: client.view,
      players: this.online.filter((p) => p.id !== user.id),
      chat: this.chat,
    });
    this.broadcast({ t: previous ? 'update' : 'join', player: client.view }, user.id);
    return client;
  }

  private leave(client: Client) {
    const { id, x, z, facing } = client.view;
    // A replaced connection is no longer registered; its successor keeps the avatar.
    if (this.clients.get(id) !== client) return;
    this.clients.delete(id);
    this.lastSeen.set(id, { x, z, facing, at: this.now() });
    this.broadcast({ t: 'leave', id });
  }

  /**
   * Reconnecting clients say where they are; a reload comes back to the last known place;
   * everyone else appears near the spawn point, spread out so arrivals do not stack up.
   */
  private startingPose(
    userId: string,
    claimed: { x: number; z: number; facing: number } | undefined,
    previous: PlayerView | undefined,
  ) {
    if (claimed && isFree(claimed, PLAYER_RADIUS, COURTYARD)) {
      return { x: claimed.x, z: claimed.z, facing: normaliseAngle(claimed.facing) };
    }
    if (previous) return { x: previous.x, z: previous.z, facing: previous.facing };
    const seen = this.lastSeen.get(userId);
    if (seen && this.now() - seen.at < REMEMBER_POSITION_MS) {
      return { x: seen.x, z: seen.z, facing: seen.facing };
    }
    for (let i = 0; i < 20; i++) {
      const angle = Math.random() * Math.PI * 2;
      const r = i === 0 ? 0 : 0.8 + Math.random() * 2.2;
      const p = {
        x: COURTYARD_SPAWN.x + Math.cos(angle) * r,
        z: COURTYARD_SPAWN.z + Math.sin(angle) * r,
      };
      const crowded = this.online.some((o) => Math.hypot(o.x - p.x, o.z - p.z) < 0.9);
      if (!crowded && isFree(p, PLAYER_RADIUS, COURTYARD)) {
        return { x: round(p.x), z: round(p.z), facing: COURTYARD_SPAWN.facing };
      }
    }
    return { x: COURTYARD_SPAWN.x, z: COURTYARD_SPAWN.z, facing: COURTYARD_SPAWN.facing };
  }

  // ── Messages ────────────────────────────────────────────────────────────────

  private onMessage(client: Client, msg: NonNullable<ReturnType<typeof parseMessage>>) {
    const now = this.now();
    if (now - client.window.start >= 1000) client.window = { start: now, count: 0 };
    if (++client.window.count > MAX_MESSAGES_PER_SECOND) {
      client.ws.close(CLOSE_CODES.flood, 'too many messages');
      return;
    }

    switch (msg.t) {
      case 'hello':
        return;
      case 'move':
        return this.onMove(client, msg, now);
      case 'say':
        return this.onSay(client, msg.text, now);
    }
  }

  /**
   * Trust the client's position within what walking allows: a jump further than the top
   * speed could cover is cut short, and nobody leaves the courtyard.
   */
  private onMove(
    client: Client,
    m: { x: number; z: number; facing: number; speed: number },
    now: number,
  ) {
    const v = client.view;
    const elapsed = Math.max(now - client.lastMoveAt, MOVE_INTERVAL_MS) / 1000;
    const reach = MAX_MOVE_SPEED * elapsed * 1.5 + 0.5;
    let dx = m.x - v.x;
    let dz = m.z - v.z;
    const d = Math.hypot(dx, dz);
    if (d > reach) {
      dx *= reach / d;
      dz *= reach / d;
    }
    const p = clampToBounds({ x: v.x + dx, z: v.z + dz }, PLAYER_RADIUS, COURTYARD.bounds);
    v.x = round(p.x);
    v.z = round(p.z);
    v.facing = round(normaliseAngle(m.facing));
    v.speed = round(Math.min(m.speed, MAX_MOVE_SPEED));
    client.lastMoveAt = now;
    client.dirty = true;
  }

  private onSay(client: Client, text: string, now: number) {
    client.chatTimes = client.chatTimes.filter((t) => now - t < CHAT_WINDOW_MS);
    if (client.chatTimes.length >= CHAT_BURST) {
      this.send(client, { t: 'error', code: 'RATE_LIMITED' });
      return;
    }
    client.chatTimes.push(now);
    const message: ChatMessage = {
      id: newOpaqueToken().slice(0, 16),
      from: client.view.id,
      name: client.view.name,
      text: text.replace(/\s+/g, ' '),
      at: now,
    };
    this.chat.push(message);
    if (this.chat.length > CHAT_HISTORY) this.chat.splice(0, this.chat.length - CHAT_HISTORY);
    this.broadcast({ t: 'chat', message });
  }

  // ── Broadcasting ────────────────────────────────────────────────────────────

  private flushMoves() {
    const moves: MoveTuple[] = [];
    for (const c of this.clients.values()) {
      if (!c.dirty) continue;
      c.dirty = false;
      const v = c.view;
      moves.push([v.id, v.x, v.z, v.facing, v.speed]);
    }
    if (moves.length === 0) return;
    // Everyone gets the same list, own entry included (cheap, keeps the server simple);
    // clients skip their own.
    this.broadcast({ t: 'moves', moves });
  }

  private heartbeat() {
    for (const c of this.clients.values()) {
      if (!c.alive) {
        c.ws.terminate();
        continue;
      }
      c.alive = false;
      c.ws.ping();
    }
  }

  private send(client: Client, msg: ServerMessage) {
    if (client.ws.readyState === client.ws.OPEN) client.ws.send(JSON.stringify(msg));
  }

  private broadcast(msg: ServerMessage, exceptId?: string) {
    const data = JSON.stringify(msg);
    for (const c of this.clients.values()) {
      if (c.view.id !== exceptId && c.ws.readyState === c.ws.OPEN) c.ws.send(data);
    }
  }
}

function parseMessage(data: RawData) {
  try {
    const parsed = ClientMessageSchema.safeParse(JSON.parse(data.toString()));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}
