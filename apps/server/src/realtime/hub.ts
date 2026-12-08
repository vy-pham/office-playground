import type { Server } from 'node:http';
import {
  type ChatMessage,
  CLOSE_CODES,
  type ClientMessage,
  ClientMessageSchema,
  cleanTimeZone,
  currentStatus,
  MAIN_ROOM,
  MOVE_INTERVAL_MS,
  type PlayerView,
  type UserView,
} from '@playground/shared';
import { type RawData, type WebSocket, WebSocketServer } from 'ws';
import type { TokenService } from '../modules/auth/token.service';
import type { FishStore } from './fishing';
import { type Client, Room } from './room';

/** Seconds to send `hello` after connecting. */
const HELLO_TIMEOUT_MS = 5_000;
/** Dead connections (laptop lid closed) are dropped after missing one ping. */
const HEARTBEAT_MS = 30_000;
/** Any message type: more than this per second closes the socket. */
const MAX_MESSAGES_PER_SECOND = 40;

export interface RealtimeDeps {
  tokens: TokenService;
  loadUser: (userId: string) => Promise<UserView | null>;
  /** May this user enter this room? (Rooms other than the main courtyard need membership.) */
  canEnter: (userId: string, roomId: string) => Promise<'ok' | 'forbidden' | 'missing'>;
  now?: () => number;
  random?: () => number;
  /** Where caught fish are kept. */
  fishing?: FishStore;
  /** The app clock, for timed statuses (tests move it by hand). */
  clock?: () => Date;
  /** Every chat line said in any room. */
  onChat?: (roomId: string, message: ChatMessage) => void;
}

/**
 * WebSocket connections: authenticates them, checks they may enter the room they ask for,
 * and hands them to that room. One connection per account across all rooms: connecting
 * again (another tab, phone, another room) replaces the older connection.
 */
export class RealtimeHub {
  /** By user id. */
  private readonly clients = new Map<string, Client>();
  private readonly rooms = new Map<string, Room>();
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
      setInterval(() => {
        for (const room of this.rooms.values()) room.tick();
      }, MOVE_INTERVAL_MS),
      setInterval(() => this.heartbeat(), HEARTBEAT_MS),
      setInterval(() => this.expireStatuses(), 5_000),
    );
  }

  close() {
    for (const t of this.timers) clearInterval(t);
    this.timers = [];
    for (const c of this.clients.values()) c.ws.terminate();
    this.clients.clear();
    this.wss?.close();
  }

  /** The room by id, created on first use. Rooms keep their chat and things while the server runs. */
  room(id: string): Room {
    let room = this.rooms.get(id);
    if (!room) {
      const onChat = this.deps.onChat;
      room = new Room(
        id,
        this.now,
        this.deps.random,
        this.deps.fishing,
        onChat && ((message) => onChat(id, message)),
      );
      this.rooms.set(id, room);
    }
    return room;
  }

  /** Is this person connected (in any room)? */
  isOnline(userId: string): boolean {
    return this.clients.has(userId);
  }

  /** People in a room right now. */
  onlineIn(roomId: string): number {
    return this.rooms.get(roomId)?.clients.size ?? 0;
  }

  /** Everyone in a room. */
  online(roomId = MAIN_ROOM): PlayerView[] {
    return this.rooms.get(roomId)?.online ?? [];
  }

  /** A room's notice board changed. */
  notesChanged(roomId: string) {
    this.rooms.get(roomId)?.notesChanged();
  }

  /** The room was deleted: send everyone in it away and forget it. */
  closeRoom(roomId: string) {
    const room = this.rooms.get(roomId);
    if (!room) return;
    for (const c of room.clients.values()) c.ws.close(CLOSE_CODES.roomGone, 'room deleted');
    this.rooms.delete(roomId);
  }

  /** The profile or look changed (REST API): show it to everyone in their room. */
  async userChanged(userId: string) {
    const client = this.clients.get(userId);
    if (!client) return;
    const user = await this.deps.loadUser(userId);
    if (!user || this.clients.get(userId) !== client) return;
    client.view.name = user.displayName ?? '';
    client.view.character = user.character;
    client.view.status = user.status;
    client.room.updated(client);
  }

  /** Timed statuses that ran out go back to "working" for everyone to see. */
  expireStatuses() {
    const now = this.deps.clock?.() ?? new Date(this.now());
    for (const c of this.clients.values()) {
      const next = currentStatus(c.view.status, now);
      if (next !== c.view.status) {
        c.view.status = next;
        c.room.updated(c);
      }
    }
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
    hello: Extract<ClientMessage, { t: 'hello' }>,
  ): Promise<Client | null> {
    const roomId = hello.room ?? MAIN_ROOM;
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
    const entry = await this.deps.canEnter(user.id, roomId);
    if (entry !== 'ok') {
      ws.close(entry === 'missing' ? CLOSE_CODES.roomGone : CLOSE_CODES.forbidden, entry);
      return null;
    }
    if (ws.readyState !== ws.OPEN) return null;

    const room = this.room(roomId);
    const previous = this.clients.get(user.id);
    if (previous) {
      this.clients.delete(user.id);
      // Same room: the new connection takes the avatar over quietly. Another room: the old
      // one leaves its room normally.
      if (previous.room === room) previous.ws.close(CLOSE_CODES.replaced, 'replaced');
      else {
        previous.room.leave(previous);
        previous.ws.close(CLOSE_CODES.replaced, 'replaced');
      }
    }

    const now = this.now();
    const client: Client = {
      ws,
      room,
      view: {
        id: user.id,
        name: user.displayName ?? '',
        character: user.character,
        x: 0,
        z: 0,
        facing: 0,
        speed: 0,
        seat: null,
        holding: null,
        cup: null,
        fishing: null,
        status: user.status,
        away: false,
        voice: 'off',
        tz: cleanTimeZone(hello.tz),
      },
      dirty: false,
      lastMoveAt: now,
      chatTimes: [],
      window: { start: now, count: 0 },
      alive: true,
      lastActionAt: 0,
    };
    ws.on('pong', () => {
      client.alive = true;
    });
    this.clients.set(user.id, client);
    room.enter(client, hello.at, previous?.room === room ? previous : undefined);
    return client;
  }

  private leave(client: Client) {
    if (this.clients.get(client.view.id) === client) this.clients.delete(client.view.id);
    client.room.leave(client);
  }

  private onMessage(client: Client, msg: ClientMessage) {
    const now = this.now();
    if (now - client.window.start >= 1000) client.window = { start: now, count: 0 };
    if (++client.window.count > MAX_MESSAGES_PER_SECOND) {
      client.ws.close(CLOSE_CODES.flood, 'too many messages');
      return;
    }
    client.room.onMessage(client, msg, now);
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
}

function parseMessage(data: RawData): ClientMessage | null {
  try {
    const parsed = ClientMessageSchema.safeParse(JSON.parse(data.toString()));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}
