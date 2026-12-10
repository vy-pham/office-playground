import type { Server } from 'node:http';
import {
  AREA_IDS,
  type AreaId,
  areaAt,
  CHAT_HISTORY,
  type ChatMessage,
  CLOSE_CODES,
  type ClientMessage,
  ClientMessageSchema,
  cleanTimeZone,
  currentStatus,
  exitAt,
  MAIN_ROOM,
  MOVE_INTERVAL_MS,
  type PlayerView,
  type ServerMessage,
  type UserView,
} from '@playground/shared';
import { type RawData, type WebSocket, WebSocketServer } from 'ws';
import type { TokenService } from '../modules/auth/token.service';
import { BotCrowd } from './bots';
import type { FishStore } from './fishing';
import { type Client, Room, type RoomChannel } from './room';

/** Seconds to send `hello` after connecting. */
const HELLO_TIMEOUT_MS = 5_000;
/** Dead connections (laptop lid closed) are dropped after missing one ping. */
const HEARTBEAT_MS = 30_000;
/** Any message type: more than this per second closes the socket. */
const MAX_MESSAGES_PER_SECOND = 40;
/** A reload within this long comes back to the area you were in. */
const REMEMBER_AREA_MS = 30 * 60_000;
/** Positions lag a little behind the client: how far from a gate's opening still counts. */
const GATE_SLACK = 0.5;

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
  /** Who owns a desk in a room's office (only they sit at it). */
  deskOwner?: (roomId: string, deskId: string) => string | undefined;
}

/**
 * Closes a socket with a code. The code goes first as a `bye` message too: some proxies (the
 * one in front of production) drop the close frame, and the client would hang on a dead socket.
 */
function shut(ws: WebSocket, code: number, reason: string) {
  if (ws.readyState === ws.OPEN)
    ws.send(JSON.stringify({ t: 'bye', code } satisfies ServerMessage));
  ws.close(code, reason);
}

/**
 * WebSocket connections: authenticates them, checks they may enter the room they ask for,
 * and hands them to the right area of that room. One connection per account across all
 * rooms: connecting again (another tab, phone, another room) replaces the older one.
 * Walking through a gate moves the connection from one area to the next.
 */
export class RealtimeHub {
  /** By user id. */
  private readonly clients = new Map<string, Client>();
  /** By `roomId/area`. */
  private readonly rooms = new Map<string, Room>();
  /** Room-wide chat, shared by the areas of each room. */
  private readonly lobbies = new Map<string, RoomChannel>();
  /** The area each person was last in, per room (so a reload comes back there). */
  private readonly lastArea = new Map<string, { area: AreaId; at: number }>();
  private wss: WebSocketServer | null = null;
  private timers: NodeJS.Timeout[] = [];
  private bots: BotCrowd | null = null;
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
        this.bots?.tick();
        for (const room of this.rooms.values()) room.tick();
      }, MOVE_INTERVAL_MS),
      setInterval(() => this.heartbeat(), HEARTBEAT_MS),
      setInterval(() => this.expireStatuses(), 5_000),
    );
  }

  /**
   * Puts `count` pretend colleagues into a room (the main one by default), who walk about
   * and use things like people do. Ticked with the rooms once attached.
   */
  startBots(count: number, roomId = MAIN_ROOM): BotCrowd | null {
    if (count <= 0) return null;
    this.bots?.stop();
    this.bots = new BotCrowd(
      { room: (id, area) => this.room(id, area), travel: (client, to) => this.travel(client, to) },
      roomId,
      this.now,
      this.deps.random,
    );
    this.bots.start(count);
    return this.bots;
  }

  close() {
    this.bots?.stop();
    this.bots = null;
    for (const t of this.timers) clearInterval(t);
    this.timers = [];
    for (const c of this.clients.values()) c.ws.terminate();
    this.clients.clear();
    this.wss?.close();
  }

  /**
   * An area of a room, created on first use. Areas keep their chat and things while the
   * server runs.
   */
  room(id: string, area: AreaId = 'courtyard'): Room {
    const key = `${id}/${area}`;
    let room = this.rooms.get(key);
    if (!room) {
      const onChat = this.deps.onChat;
      room = new Room(
        id,
        area,
        this.now,
        this.deps.random,
        this.deps.fishing,
        onChat && ((message) => onChat(id, message)),
        this.lobby(id),
        (desk) => this.deps.deskOwner?.(id, desk),
        (who, points) => {
          const yard = this.room(id, 'games');
          for (const game of yard.games.gift(who, points)) yard.gameChanged(game);
        },
      );
      this.rooms.set(key, room);
    }
    return room;
  }

  /** The room-wide chat channel of a room: heard in all of its areas. */
  private lobby(id: string): RoomChannel {
    let lobby = this.lobbies.get(id);
    if (!lobby) {
      const history: ChatMessage[] = [];
      lobby = {
        history,
        post: (message) => {
          history.push(message);
          if (history.length > CHAT_HISTORY) history.splice(0, history.length - CHAT_HISTORY);
          for (const room of this.areasOf(id)) room.deliver(message);
          this.deps.onChat?.(id, message);
        },
      };
      this.lobbies.set(id, lobby);
    }
    return lobby;
  }

  /** The areas of a room that exist so far. */
  private areasOf(roomId: string): Room[] {
    return AREA_IDS.flatMap((area) => this.rooms.get(`${roomId}/${area}`) ?? []);
  }

  /** Is this person connected (in any room)? */
  isOnline(userId: string): boolean {
    return this.clients.has(userId);
  }

  /** The area this person is in, if they are connected to this room. */
  areaOf(userId: string, roomId: string): AreaId | null {
    const client = this.clients.get(userId);
    return client && client.room.id === roomId ? client.room.area : null;
  }

  /** People in a room right now (all its areas). */
  onlineIn(roomId: string): number {
    return this.areasOf(roomId).reduce((n, r) => n + r.clients.size, 0);
  }

  /** Everyone in a room (all its areas). */
  online(roomId = MAIN_ROOM): PlayerView[] {
    return this.areasOf(roomId).flatMap((r) => r.online);
  }

  /** A room's notice board changed. */
  notesChanged(roomId: string) {
    for (const r of this.areasOf(roomId)) r.notesChanged();
  }

  /** Someone took, decorated or gave up a desk in a room's office. */
  desksChanged(roomId: string) {
    // Only the office shows desks; anyone walking in fetches them then.
    this.rooms.get(`${roomId}/office`)?.desksChanged();
  }

  /** The seat this person sits on, if they are in this room. */
  seatOf(userId: string, roomId: string): string | null {
    const client = this.clients.get(userId);
    return client && client.room.id === roomId ? client.view.seat : null;
  }

  /** The room was deleted: send everyone in it away and forget it. */
  closeRoom(roomId: string) {
    for (const room of this.areasOf(roomId)) {
      for (const c of room.clients.values()) shut(c.ws, CLOSE_CODES.roomGone, 'room deleted');
      this.rooms.delete(`${roomId}/${room.area}`);
    }
    this.lobbies.delete(roomId);
  }

  /** The owner took this person out of the room (or banned them): send them away now. */
  kick(userId: string, roomId: string) {
    const client = this.clients.get(userId);
    if (client && client.room.id === roomId) shut(client.ws, CLOSE_CODES.removed, 'removed');
  }

  /** The room's name or description changed: everyone in it fetches it again. */
  roomChanged(roomId: string) {
    for (const r of this.areasOf(roomId)) r.broadcast({ t: 'roomInfo' });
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
      () => shut(ws, CLOSE_CODES.helloTimeout, 'hello timeout'),
      HELLO_TIMEOUT_MS,
    );

    ws.on('message', async (data) => {
      const msg = parseMessage(data);
      if (!msg) {
        shut(ws, CLOSE_CODES.protocol, 'bad message');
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
      shut(ws, CLOSE_CODES.unauthorized, 'unauthorized');
      return null;
    }
    const entry = await this.deps.canEnter(user.id, roomId);
    if (entry !== 'ok') {
      shut(ws, entry === 'missing' ? CLOSE_CODES.roomGone : CLOSE_CODES.forbidden, entry);
      return null;
    }
    if (ws.readyState !== ws.OPEN) return null;

    // A reconnecting client says where it is; a reload goes back to the last area.
    const remembered = this.lastArea.get(`${user.id}/${roomId}`);
    const area =
      (hello.at && areaAt(hello.at)) ||
      (remembered && this.now() - remembered.at < REMEMBER_AREA_MS ? remembered.area : null) ||
      'courtyard';
    const room = this.room(roomId, area);
    const previous = this.clients.get(user.id);
    if (previous) {
      this.clients.delete(user.id);
      // Same room: the new connection takes the avatar over quietly. Another room: the old
      // one leaves its room normally.
      if (previous.room === room) shut(previous.ws, CLOSE_CODES.replaced, 'replaced');
      else {
        previous.room.leave(previous);
        shut(previous.ws, CLOSE_CODES.replaced, 'replaced');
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
    if (this.clients.get(client.view.id) === client) {
      this.clients.delete(client.view.id);
      this.lastArea.set(`${client.view.id}/${client.room.id}`, {
        area: client.room.area,
        at: this.now(),
      });
    }
    client.room.leave(client);
  }

  /** Through a gate: leave this area, arrive in the next one (which sends a fresh welcome). */
  private travel(client: Client, to: AreaId) {
    const from = client.room;
    const v = client.view;
    const exit = exitAt(from.area, v, GATE_SLACK);
    if (!exit || exit.to !== to || v.seat || v.fishing) {
      from.send(client, { t: 'error', code: 'TOO_FAR' });
      return;
    }
    from.leave(client, true);
    const next = this.room(from.id, to);
    client.room = next;
    next.enter(client, exit.arrive, undefined, true);
  }

  private onMessage(client: Client, msg: ClientMessage) {
    const now = this.now();
    if (now - client.window.start >= 1000) client.window = { start: now, count: 0 };
    if (++client.window.count > MAX_MESSAGES_PER_SECOND) {
      shut(client.ws, CLOSE_CODES.flood, 'too many messages');
      return;
    }
    if (msg.t === 'travel') this.travel(client, msg.to);
    else client.room.onMessage(client, msg, now);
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
