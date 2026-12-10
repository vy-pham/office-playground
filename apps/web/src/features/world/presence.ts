import {
  type ActionError,
  type ActionId,
  type AnimalState,
  type AnimalTuple,
  type AppleView,
  type AreaId,
  type CatchView,
  CHAT_HISTORY,
  CHU,
  type ChatChannel,
  type ChatMessage,
  CLOSE_CODES,
  type CupView,
  type FeedView,
  type FishingView,
  FORTUNES,
  type FocusView,
  formatWeight,
  type GameOp,
  type GameView,
  MOVE_INTERVAL_MS,
  type PlayerView,
  type Reaction,
  type ServerMessage,
  type StatusKind,
  type StickView,
  type TeapotView,
  type VoiceState,
} from '@playground/shared';
import { create } from 'zustand';
import { API_URL } from '../../lib/config';
import { api, useSession } from '../../stores/session';
import { ACTION_POSE, type EmoteKind, REACTION_POSE } from '../character/poses';
import { loadRoomInfo } from '../rooms/roomInfo';
import { useRoute } from '../rooms/route';
import { answered, asked, askGone, asking, clearAsks } from './asks';
import { fishLocale, fishName, fortuneLevelName } from './fishNames';
import { nowSeconds, pourFrom, shakeTree } from './fx';
import { cancelRoute, player } from './input';
import { removeAnchor } from './labels';
import { playSound } from './sound';

/**
 * The live connection to the area we are in (courtyard, tea clearing or lake shore): who
 * else is here, where they are, and chat. Going through a gate swaps all of it.
 *
 * Positions change ten times a second, so they live in the plain `remotes` map read by the
 * frame loop. The zustand store only holds what the UI lists (names, looks, chat).
 */

export type PresenceStatus =
  | 'connecting'
  | 'online'
  | 'reconnecting'
  | 'replaced'
  /** The room was deleted, or we may not enter it. */
  | 'roomGone'
  /** The owner took us out of the room. */
  | 'removed'
  | 'offline';

export interface Bubble {
  id: string;
  text: string;
}

interface PresenceState {
  status: PresenceStatus;
  selfId: string | null;
  /** The area we are in. */
  area: AreaId;
  /** Walking through a gate to this area, waiting for the server to let us in. */
  travelling: AreaId | null;
  /** Everyone else, by id. */
  players: Record<string, PlayerView>;
  chat: ChatMessage[];
  /** Speech bubble over each head, by player id (self included). */
  bubbles: Record<string, Bubble>;
  /** The reaction floating over each head right now, by player id (self included). */
  reactions: Record<string, { n: number; kind: Reaction }>;
  /** Chat messages that arrived while the chat panel was closed. */
  unread: number;
  chatOpen: boolean;
  /** Where our next line goes: this area, or the whole room. */
  chatChannel: ChatChannel;
  /** See (and get notified about) room-wide lines; off keeps the chat to this area. */
  showRoomChat: boolean;
  /** Last send was refused for going too fast. */
  slowDown: boolean;
  /** Apples on the ground (for rendering; positions do not change). */
  apples: AppleState[];
  /** A short message about something you just did (or could not do). */
  toast: { key: ToastKey; n: number } | null;
  /** Lantern id → lit, for the UI (the scene reads `lanterns`). */
  lit: Record<string, boolean>;
  /** Every stick (a handful), for rendering. */
  sticks: StickView[];
  /** Seat id → the cat curled up on it, for the action prompt. */
  catSeats: Record<string, string>;
  /** Birdseed on the ground. */
  feeds: FeedView[];
  /** We are shown as away (tab hidden or idle). */
  selfAway: boolean;
  /** In voice chat (and with the microphone on)? Others see it on our name tag. */
  selfVoice: VoiceState;
  /** Table id → the pot of tea on it. */
  teapots: Record<string, TeapotView>;
  /** Game tables in this area (the play yard), by id. */
  games: Record<string, GameView>;
  /** The office's shared pomodoro (null elsewhere). */
  focus: FocusView | null;
  /** What is in our hands (for the prompt: sips left, a phin still dripping). */
  cup: CupView | null;
  /** Our line in the water. */
  fishing: FishingView | null;
  /** The fish we just caught (shown for a moment), and a counter that changes whenever the
   * bag does (so an open bag reloads). */
  caught: { fish: CatchView; n: number } | null;
  bagVersion: number;
  /** Today's fortune, just drawn (shown until closed). */
  fortune: { index: number; again: boolean; n: number } | null;
  /** Tết: the red envelope just opened, or the word the calligrapher just wrote. */
  tetCard:
    | { kind: 'lixi'; points: number; n: number }
    | { kind: 'word'; index: number; again: boolean; n: number }
    | null;
  /** Changes whenever the room's notice board does. */
  notesVersion: number;
  /** Changes whenever someone takes, decorates or gives up a desk in the office. */
  desksVersion: number;
}

export type ToastKey =
  | ActionError
  | 'leaf'
  | 'apple'
  | 'appleFell'
  | 'noApple'
  | 'stick'
  | 'petDog'
  | 'cat'
  | 'shoo'
  | 'seeds'
  | 'scattered'
  | 'fishFood'
  | 'fishFed'
  | 'focusDone'
  | 'brewTea'
  | 'pourTea'
  | 'brewCoffee'
  | 'cupDone'
  | 'cast'
  | 'released'
  | 'tankFed'
  | 'bread'
  | 'breadThrown';

export interface AppleState extends AppleView {
  /** When it started falling (s); 0 = already on the ground when we arrived. */
  fellAt: number;
}

export interface Remote {
  x: number;
  z: number;
  facing: number;
  speed: number;
  seat: string | null;
  holding: string | null;
  cup: CupView | null;
  fishing: FishingView | null;
  /** The fish shown off after a catch (or let go). */
  fish: CatchView | null;
  emote: { kind: EmoteKind; start: number } | null;
  status: StatusKind;
  away: boolean;
}

/** Where the server says an animal is; the scene eases towards it. */
export interface AnimalTarget {
  x: number;
  y: number;
  z: number;
  facing: number;
  state: AnimalState;
  link: string;
}

const CHANNEL_KEY = 'playground.chatChannel';
const ROOM_CHAT_KEY = 'playground.roomChat';
const stored = (key: string) =>
  typeof localStorage === 'undefined' ? null : localStorage.getItem(key);

/** Chat lines to show: room-wide ones only while they are switched on. */
export const visibleChat = (s: { chat: ChatMessage[]; showRoomChat: boolean }) =>
  s.showRoomChat ? s.chat : s.chat.filter((m) => m.channel !== 'room');

export const usePresence = create<PresenceState>(() => ({
  status: 'offline',
  selfId: null,
  area: 'courtyard',
  travelling: null,
  players: {},
  chat: [],
  bubbles: {},
  reactions: {},
  unread: 0,
  chatOpen: false,
  chatChannel: stored(CHANNEL_KEY) === 'room' ? 'room' : 'area',
  showRoomChat: stored(ROOM_CHAT_KEY) !== '0',
  slowDown: false,
  apples: [],
  toast: null,
  lit: {},
  sticks: [],
  catSeats: {},
  feeds: [],
  selfAway: false,
  selfVoice: 'off',
  teapots: {},
  games: {},
  focus: null,
  cup: null,
  fishing: null,
  caught: null,
  bagVersion: 0,
  fortune: null,
  tetCard: null,
  notesVersion: 0,
  desksVersion: 0,
}));

/** When each patch of seed was scattered (s), so it can fade in. */
export const feedStarted = new Map<string, number>();

/** Animal id → latest state from the server. */
export const animals = new Map<string, AnimalTarget>();
/** Sticks by id, for reach checks. */
export const sticks = new Map<string, StickView>();
/** Sticks in the air: where they were thrown from, and when (s). */
export const thrownSticks = new Map<string, { from: { x: number; z: number }; start: number }>();

/** Lantern id → lit (read by the sky every frame). */
export const lanterns = new Map<string, boolean>();
/** Apples by id, for reach checks. */
export const apples = new Map<string, AppleState>();

/** Where each remote player should be (from the server); RemotePlayer eases towards it. */
export const remotes = new Map<string, Remote>();

const remoteFrom = (p: PlayerView): Remote => ({
  x: p.x,
  z: p.z,
  facing: p.facing,
  speed: p.speed,
  seat: p.seat,
  holding: p.holding,
  cup: p.cup,
  fishing: p.fishing,
  fish: null,
  emote: null,
  status: p.status.kind,
  away: p.away,
});

function setAnimals(list: AnimalTuple[]) {
  for (const [id, x, y, z, facing, state, link] of list) {
    animals.set(id, { x, y, z, facing, state, link });
  }
  const catSeats: Record<string, string> = {};
  for (const [id, a] of animals) {
    if (a.state === 'lie' && a.link.startsWith('seat:')) catSeats[a.link] = id;
  }
  const before = usePresence.getState().catSeats;
  const same =
    Object.keys(before).length === Object.keys(catSeats).length &&
    Object.entries(catSeats).every(([k, v]) => before[k] === v);
  if (!same) usePresence.setState({ catSeats });
}

function setSticks(list: StickView[]) {
  sticks.clear();
  for (const s of list) sticks.set(s.id, s);
  usePresence.setState({ sticks: list });
}

let socket: WebSocket | null = null;
let running = false;
let roomId = 'main';
/**
 * Bumped by every connect/disconnect. An open() still waiting for a token when the room
 * changes (or StrictMode remounts) sees a newer generation and gives up, so two sockets
 * never race for the same account.
 */
let generation = 0;
let attempt = 0;
let retryTimer: ReturnType<typeof setTimeout> | undefined;
/** Welcomed at least once since the page loaded: a reconnect keeps our current position. */
let welcomed = false;

const bubbleTimers = new Map<string, ReturnType<typeof setTimeout>>();

function socketUrl(): string {
  const url = new URL(`${API_URL.replace(/\/$/, '')}/ws`, window.location.href);
  url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
  return url.toString();
}

/** Connects (and keeps reconnecting) until the returned function is called. */
export function connectPresence(room: string): () => void {
  roomId = room;
  running = true;
  generation += 1;
  attempt = 0;
  welcomed = false;
  void open();
  return () => {
    running = false;
    generation += 1;
    clearTimeout(retryTimer);
    socket?.close(1000);
    socket = null;
    reset('offline');
  };
}

/** After "opened somewhere else": take the avatar back to this tab. */
export function reclaimPresence() {
  if (!running) return;
  attempt = 0;
  generation += 1;
  void open();
}

function reset(status: PresenceStatus) {
  clearAsks();
  for (const id of remotes.keys()) removeAnchor(`p:${id}`);
  remotes.clear();
  clearTimeout(travelTimer);
  usePresence.setState({ status, players: {}, travelling: null });
}

async function open() {
  clearTimeout(retryTimer);
  const mine = generation;
  usePresence.setState({ status: welcomed ? 'reconnecting' : 'connecting' });
  const token = await api.validAccessToken();
  if (!running || mine !== generation) return;
  if (!token) {
    // Signed out (the app leaves the world) or offline: try again later.
    retry();
    return;
  }

  const ws = new WebSocket(socketUrl());
  socket = ws;
  ws.onopen = () => {
    const at = welcomed ? { x: player.x, z: player.z, facing: player.facing } : undefined;
    ws.send(JSON.stringify({ t: 'hello', token, at, room: roomId, tz: localTimeZone() }));
  };
  ws.onmessage = (e) => {
    if (socket !== ws) return;
    try {
      const msg = JSON.parse(e.data as string) as ServerMessage;
      if (msg.t === 'bye') {
        closed(ws, msg.code);
        ws.close();
        return;
      }
      handle(msg);
    } catch (err) {
      console.error('Bad realtime message', err);
    }
  };
  ws.onclose = (e) => closed(ws, e.code);
}

/** The socket ended (closed, or the server said bye first): show why, or try again. */
function closed(ws: WebSocket, code: number) {
  if (socket !== ws) return;
  socket = null;
  if (!running) return;
  if (code === CLOSE_CODES.replaced) {
    reset('replaced');
    return;
  }
  if (code === CLOSE_CODES.removed) {
    reset('removed');
    return;
  }
  if (code === CLOSE_CODES.roomGone || code === CLOSE_CODES.forbidden) {
    reset('roomGone');
    return;
  }
  reset('reconnecting');
  retry();
}

function retry() {
  if (!running) return;
  // 1 s, 2 s, 4 s … up to 15 s, with jitter so a server restart is not stampeded.
  const delay = Math.min(15_000, 1000 * 2 ** attempt) * (0.75 + Math.random() * 0.5);
  attempt += 1;
  retryTimer = setTimeout(() => void open(), delay);
}

function handle(msg: ServerMessage) {
  switch (msg.t) {
    case 'welcome': {
      attempt = 0;
      const you = msg.you;
      const moved = msg.area !== player.area;
      // First arrival: go where the server placed us (it spreads people out and remembers
      // where we were). On a reconnect it echoes our own position back. Through a gate:
      // just inside the next area.
      if (!welcomed || moved || Math.hypot(you.x - player.x, you.z - player.z) > 0.5) {
        player.teleport = { x: you.x, z: you.z, facing: you.facing };
      }
      if (moved) {
        clearAsks();
        // A new place: nothing of the old one carries over.
        cancelRoute();
        player.area = msg.area;
        player.emote = null;
        for (const id of remotes.keys()) removeAnchor(`p:${id}`);
        feedStarted.clear();
        thrownSticks.clear();
        for (const t of bubbleTimers.values()) clearTimeout(t);
        bubbleTimers.clear();
        for (const t of reactionTimers.values()) clearTimeout(t);
        reactionTimers.clear();
        usePresence.setState({ bubbles: {}, reactions: {}, unread: 0, caught: null });
      }
      clearTimeout(travelTimer);
      welcomed = true;
      sent.x = Number.NaN;
      player.seat = you.seat;
      player.holding = you.holding;
      player.cup = you.cup;
      player.fishing = you.fishing;
      player.standing = false;
      remotes.clear();
      animals.clear();
      setAnimals(msg.world.animals);
      setSticks(msg.world.sticks);
      // Food already down when we arrive has been there a while: the fish are at it.
      for (const f of msg.world.feeds) feedStarted.set(f.id, nowSeconds() - 5);
      usePresence.setState({ feeds: msg.world.feeds });
      const players: Record<string, PlayerView> = {};
      for (const p of msg.players) {
        players[p.id] = p;
        remotes.set(p.id, remoteFrom(p));
      }
      lanterns.clear();
      for (const [id, lit] of Object.entries(msg.world.lanterns)) lanterns.set(id, lit);
      apples.clear();
      for (const a of msg.world.apples) apples.set(a.id, { ...a, fellAt: 0 });
      if (usePresence.getState().selfAway) {
        // Still away after a reconnect: say so once we are in.
        queueMicrotask(() => socket?.send(JSON.stringify({ t: 'away', away: true })));
      }
      const voice = usePresence.getState().selfVoice;
      if (voice !== 'off')
        queueMicrotask(() => socket?.send(JSON.stringify({ t: 'voice', state: voice })));
      usePresence.setState({
        status: 'online',
        selfId: you.id,
        area: msg.area,
        travelling: null,
        players,
        chat: msg.chat,
        apples: [...apples.values()],
        lit: msg.world.lanterns,
        teapots: msg.world.teapots,
        games: Object.fromEntries(msg.world.games.map((g) => [g.id, g])),
        focus: msg.world.focus,
        cup: you.cup,
        fishing: you.fishing,
      });
      return;
    }
    case 'join':
    case 'update': {
      const p = msg.player;
      if (p.id === usePresence.getState().selfId) {
        // Sat down or got up: the server moved us onto the seat or beside it.
        if (p.seat !== player.seat) {
          player.seat = p.seat;
          player.standing = false;
          player.emote = null;
          player.teleport = { x: p.x, z: p.z, facing: p.facing };
        }
        // The last sip: say how good it was.
        if (player.cup && !p.cup && player.emote?.kind === 'sip') toast('cupDone');
        player.holding = p.holding;
        player.cup = p.cup;
        player.fishing = p.fishing;
        if (JSON.stringify(usePresence.getState().fishing) !== JSON.stringify(p.fishing)) {
          usePresence.setState({ fishing: p.fishing });
        }
        if (JSON.stringify(usePresence.getState().cup) !== JSON.stringify(p.cup)) {
          usePresence.setState({ cup: p.cup });
        }
        // Our status as the server sees it (a timer may have run out).
        const user = useSession.getState().user;
        if (user && JSON.stringify(user.status) !== JSON.stringify(p.status)) {
          if (user.status.kind === 'focus' && user.status.until && p.status.kind === 'working') {
            toast('focusDone');
          }
          useSession.getState().setUser({ ...user, status: p.status });
        }
        return;
      }
      const r = remotes.get(p.id);
      if (!r) remotes.set(p.id, remoteFrom(p));
      else {
        if (r.seat !== p.seat)
          Object.assign(r, { x: p.x, z: p.z, facing: p.facing, seat: p.seat, emote: null });
        r.holding = p.holding;
        r.cup = p.cup;
        r.fishing = p.fishing;
        r.status = p.status.kind;
        r.away = p.away;
      }
      usePresence.setState((s) => ({ players: { ...s.players, [p.id]: p } }));
      return;
    }
    case 'emote': {
      const self = msg.id === usePresence.getState().selfId;
      const kind = ACTION_POSE[msg.action];
      const emote = kind ? { kind, start: nowSeconds() } : null;
      if (self) {
        player.emote = emote;
        player.fish = msg.fish ?? null;
        // Seated (letting a fish go from the bench), the bench decides which way we face.
        if (!player.seat) player.faceTo = msg.facing;
      } else {
        const r = remotes.get(msg.id);
        if (r) Object.assign(r, { emote, facing: msg.facing, speed: 0, fish: msg.fish ?? null });
      }
      if (msg.action === 'strike' && msg.fish) {
        if (self) {
          usePresence.setState((s) => ({
            caught: { fish: msg.fish as CatchView, n: (s.caught?.n ?? 0) + 1 },
            bagVersion: s.bagVersion + 1,
          }));
        } else {
          const name = usePresence.getState().players[msg.id]?.name ?? '';
          showBubble({
            id: `catch:${msg.fish.id}`,
            from: msg.id,
            name,
            text: `🎣 ${fishName(msg.fish.species)} · ${formatWeight(msg.fish.weightG, fishLocale())}`,
            at: Date.now(),
          });
        }
      }
      if (self && msg.action === 'release') {
        toast('released');
        usePresence.setState((s) => ({ bagVersion: s.bagVersion + 1 }));
      }
      if (self && msg.action === 'cast') toast('cast');
      if (msg.action === 'drawFortune' && msg.fortune) {
        const fortune = msg.fortune;
        playSound('sticks');
        if (self) {
          usePresence.setState((s) => ({
            fortune: { ...fortune, n: (s.fortune?.n ?? 0) + 1 },
          }));
        } else {
          const name = usePresence.getState().players[msg.id]?.name ?? '';
          showBubble({
            id: `fortune:${msg.id}:${Date.now()}`,
            from: msg.id,
            name,
            text: `🎋 ${fortuneLevelName(FORTUNES[fortune.index]?.level ?? 'good', fishLocale())}`,
            at: Date.now(),
          });
        }
      }
      if (msg.action === 'takeLixi' && msg.lixi !== undefined) {
        const points = msg.lixi;
        if (self) {
          usePresence.setState((s) => ({
            tetCard: { kind: 'lixi', points, n: (s.tetCard?.n ?? 0) + 1 },
          }));
        } else {
          showBubble({
            id: `lixi:${msg.id}:${Date.now()}`,
            from: msg.id,
            name: usePresence.getState().players[msg.id]?.name ?? '',
            text: `🧧 +${points}`,
            at: Date.now(),
          });
        }
      }
      if (msg.action === 'askWord' && msg.word) {
        const word = msg.word;
        if (self) {
          usePresence.setState((s) => ({
            tetCard: { kind: 'word', ...word, n: (s.tetCard?.n ?? 0) + 1 },
          }));
        } else {
          showBubble({
            id: `word:${msg.id}:${Date.now()}`,
            from: msg.id,
            name: usePresence.getState().players[msg.id]?.name ?? '',
            text: `🖌️ ${CHU[word.index] ?? ''}`,
            at: Date.now(),
          });
        }
      }
      if (msg.action === 'kick') {
        shakeTree(msg.target);
        if (msg.apple) apples.set(msg.apple.id, { ...msg.apple, fellAt: nowSeconds() });
        if (self) toast(msg.apple ? 'appleFell' : 'noApple');
      }
      if (msg.action === 'pickApple') {
        apples.delete(msg.target);
        if (self) toast('apple');
      }
      if (msg.action === 'pickLeaf' && self) toast('leaf');
      if (self && msg.action === 'pickStick') toast('stick');
      if (self && msg.action === 'petDog') toast('petDog');
      if (self && msg.action === 'pickCat') toast('cat');
      if (self && msg.action === 'shooCat') toast('shoo');
      if (self && msg.action === 'takeSeeds') toast('seeds');
      if (self && msg.action === 'throwSeeds') toast('scattered');
      if (self && msg.action === 'takeFishFood') toast('fishFood');
      if (self && msg.action === 'throwFishFood') toast('fishFed');
      if (self && msg.action === 'feedAquarium') toast('tankFed');
      if (self && msg.action === 'takeBread') toast('bread');
      if (self && msg.action === 'throwBread') toast('breadThrown');
      if (self && msg.action === 'brewTea') toast('brewTea');
      if (self && msg.action === 'pourTea') toast('pourTea');
      if (self && msg.action === 'brewCoffee') toast('brewCoffee');
      if (msg.action === 'pourTea') pourFrom(msg.target);
      usePresence.setState({ apples: [...apples.values()] });
      return;
    }
    case 'react': {
      const emote = { kind: REACTION_POSE[msg.kind], start: nowSeconds() };
      if (msg.id === usePresence.getState().selfId) {
        // Walking, the gesture is skipped (the emoji still shows); seated it plays.
        if (!player.emote) player.emote = emote;
      } else {
        const r = remotes.get(msg.id);
        if (r && !r.emote) r.emote = emote;
      }
      showReaction(msg.id, msg.kind);
      return;
    }
    case 'animals':
      setAnimals(msg.animals);
      return;
    case 'feeds':
      for (const f of msg.feeds) if (!feedStarted.has(f.id)) feedStarted.set(f.id, nowSeconds());
      usePresence.setState({ feeds: msg.feeds });
      return;
    case 'sticks':
      if (msg.thrown)
        thrownSticks.set(msg.thrown.id, { from: msg.thrown.from, start: nowSeconds() });
      setSticks(msg.sticks);
      return;
    case 'game':
      usePresence.setState((s) => ({ games: { ...s.games, [msg.game.id]: msg.game } }));
      return;
    case 'teapot':
      usePresence.setState((s) => {
        const { [msg.table]: _, ...rest } = s.teapots;
        return { teapots: msg.pot ? { ...rest, [msg.table]: msg.pot } : rest };
      });
      return;
    case 'notes':
      usePresence.setState((s) => ({ notesVersion: s.notesVersion + 1 }));
      return;
    case 'focus':
      usePresence.setState({ focus: msg.focus });
      return;
    case 'desks':
      usePresence.setState((s) => ({ desksVersion: s.desksVersion + 1 }));
      return;
    case 'ask':
      asked({ from: msg.from, name: msg.name, seat: msg.seat });
      return;
    case 'askGone':
      askGone(msg.from);
      return;
    case 'asking':
      asking(msg.seat, msg.name);
      return;
    case 'answered':
      answered(msg.yes, msg.name, !!msg.expired);
      return;
    case 'roomInfo':
      void loadRoomInfo(useRoute.getState().room);
      return;
    case 'lantern':
      lanterns.set(msg.id, msg.lit);
      usePresence.setState((s) => ({ lit: { ...s.lit, [msg.id]: msg.lit } }));
      return;
    case 'leave': {
      remotes.delete(msg.id);
      removeAnchor(`p:${msg.id}`);
      usePresence.setState((s) => {
        const { [msg.id]: _, ...players } = s.players;
        const { [msg.id]: __, ...bubbles } = s.bubbles;
        const { [msg.id]: ___, ...reactions } = s.reactions;
        return { players, bubbles, reactions };
      });
      return;
    }
    case 'moves': {
      for (const [id, x, z, facing, speed] of msg.moves) {
        const r = remotes.get(id);
        if (r) Object.assign(r, { x, z, facing, speed });
      }
      return;
    }
    case 'chat': {
      const m = msg.message;
      // Focusing: messages still arrive, but no unread badge nags you.
      const focusing = useSession.getState().user?.status.kind === 'focus';
      const hidden = m.channel === 'room' && !usePresence.getState().showRoomChat;
      usePresence.setState((s) => ({
        chat: [...s.chat.slice(-(CHAT_HISTORY - 1)), m],
        unread: s.chatOpen || m.from === s.selfId || focusing || hidden ? s.unread : s.unread + 1,
      }));
      // Room-wide lines from other areas have nobody here to float over.
      if (!hidden && m.area === usePresence.getState().area) showBubble(m);
      return;
    }
    case 'error': {
      // Turned back at the gate (we were not quite in it): stay here.
      if (usePresence.getState().travelling) {
        clearTimeout(travelTimer);
        usePresence.setState({ travelling: null });
      }
      if (msg.code === 'RATE_LIMITED') {
        usePresence.setState({ slowDown: true });
        setTimeout(() => usePresence.setState({ slowDown: false }), 3000);
      } else {
        toast(msg.code);
      }
      return;
    }
  }
}

const reactionTimers = new Map<string, ReturnType<typeof setTimeout>>();
let reactionCount = 0;
/** How long a reaction floats over someone's head (ms). */
export const REACTION_SHOW_MS = 2200;

function showReaction(from: string, kind: Reaction) {
  const n = ++reactionCount;
  usePresence.setState((s) => ({ reactions: { ...s.reactions, [from]: { n, kind } } }));
  clearTimeout(reactionTimers.get(from));
  reactionTimers.set(
    from,
    setTimeout(() => {
      usePresence.setState((s) => {
        if (s.reactions[from]?.n !== n) return s;
        const { [from]: _, ...reactions } = s.reactions;
        return { reactions };
      });
    }, REACTION_SHOW_MS),
  );
}

/** React (wave, clap…): everyone in the area sees the gesture and the emoji. */
export function react(kind: Reaction) {
  if (!online()) return;
  socket?.send(JSON.stringify({ t: 'react', kind }));
}

/** A bubble stays long enough to read: 4 s plus a little per character, at most 10 s. */
function showBubble(m: Pick<ChatMessage, 'id' | 'from' | 'name' | 'text' | 'at'>) {
  usePresence.setState((s) => ({
    bubbles: { ...s.bubbles, [m.from]: { id: m.id, text: m.text } },
  }));
  clearTimeout(bubbleTimers.get(m.from));
  const ms = Math.min(10_000, 4000 + m.text.length * 60);
  bubbleTimers.set(
    m.from,
    setTimeout(() => {
      usePresence.setState((s) => {
        if (s.bubbles[m.from]?.id !== m.id) return s;
        const { [m.from]: _, ...bubbles } = s.bubbles;
        return { bubbles };
      });
    }, ms),
  );
}

/** Sends a chat message. False if not connected. */
export function say(text: string): boolean {
  const clean = text.trim();
  if (!clean || socket?.readyState !== WebSocket.OPEN || usePresence.getState().status !== 'online')
    return false;
  const { chatChannel, showRoomChat } = usePresence.getState();
  const channel = showRoomChat ? chatChannel : 'area';
  socket.send(JSON.stringify({ t: 'say', text: clean, channel }));
  return true;
}

/** Pick where the next lines go. */
export function setChatChannel(channel: ChatChannel) {
  localStorage.setItem(CHANNEL_KEY, channel);
  usePresence.setState({ chatChannel: channel });
}

/** Show or hide room-wide chat (hidden: only this area's lines, and say them here). */
export function setShowRoomChat(show: boolean) {
  localStorage.setItem(ROOM_CHAT_KEY, show ? '1' : '0');
  usePresence.setState({ showRoomChat: show });
}

let toastTimer: ReturnType<typeof setTimeout> | undefined;
let toastSeq = 0;

function toast(key: ToastKey) {
  toastSeq += 1;
  usePresence.setState({ toast: { key, n: toastSeq } });
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => usePresence.setState({ toast: null }), 2800);
}

const online = () =>
  socket?.readyState === WebSocket.OPEN && usePresence.getState().status === 'online';

/** Tab hidden or idle: tell the room (sent again after a reconnect). */
export function setAway(away: boolean) {
  if (usePresence.getState().selfAway === away) return;
  usePresence.setState({ selfAway: away });
  if (online()) socket?.send(JSON.stringify({ t: 'away', away }));
}

/** Joined / left voice, or (un)muted: tell the room (sent again after a reconnect). */
export function setVoiceState(state: VoiceState) {
  if (usePresence.getState().selfVoice === state) return;
  usePresence.setState({ selfVoice: state });
  if (online()) socket?.send(JSON.stringify({ t: 'voice', state }));
}

let travelTimer: ReturnType<typeof setTimeout> | undefined;

/**
 * Walked into a gate: ask to go through. Our latest position goes first, so the server
 * sees us in the gate. The scene swaps when its welcome for the next area arrives.
 */
export function travel(to: AreaId) {
  if (!online() || usePresence.getState().travelling) return;
  usePresence.setState({ travelling: to });
  socket?.send(
    JSON.stringify({ t: 'move', x: player.x, z: player.z, facing: player.facing, speed: 0 }),
  );
  socket?.send(JSON.stringify({ t: 'travel', to }));
  Object.assign(sent, { x: player.x, z: player.z, facing: player.facing, speed: 0 });
  // No answer (a dropped connection reconnects us where we are): give up waiting.
  clearTimeout(travelTimer);
  travelTimer = setTimeout(() => usePresence.setState({ travelling: null }), 5000);
}

/** Use something (the server checks range and answers for everyone). */
export function act(id: string, action: ActionId) {
  if (!online()) return;
  socket?.send(JSON.stringify({ t: 'act', id, action }));
}

/** Something at a game table: sit, move, bet… (the server checks it and tells everyone). */
export function gameOp(table: string, op: GameOp) {
  if (!online()) return;
  socket?.send(JSON.stringify({ t: 'game', table, op }));
}

/** Get up from the seat (once; the server's update moves us beside the bench). */
/** Let someone who asked join us in our tub or bed, or not. */
export function answerAsk(from: string, yes: boolean) {
  askGone(from);
  if (online()) socket?.send(JSON.stringify({ t: 'answer', from, yes }));
}

export function standUp() {
  if (!online() || !player.seat || player.standing) return;
  player.standing = true;
  socket?.send(JSON.stringify({ t: 'stand' }));
}

export function setChatOpen(open: boolean) {
  usePresence.setState(open ? { chatOpen: true, unread: 0 } : { chatOpen: false });
}

const sent = { x: Number.NaN, z: 0, facing: 0, speed: 0, at: 0 };

/**
 * Called every frame by the local Player: reports the position at most every
 * MOVE_INTERVAL_MS while it changes, and once more when the character stops.
 */
export function reportPose(x: number, z: number, angle: number, speed: number, now: number) {
  if (socket?.readyState !== WebSocket.OPEN || usePresence.getState().status !== 'online') return;
  const facing = Math.atan2(Math.sin(angle), Math.cos(angle));
  const turned = Math.abs(
    Math.atan2(Math.sin(facing - sent.facing), Math.cos(facing - sent.facing)),
  );
  const moved =
    Math.abs(x - sent.x) > 0.02 ||
    Math.abs(z - sent.z) > 0.02 ||
    turned > 0.05 ||
    Number.isNaN(sent.x);
  const stopped = speed < 0.05 && sent.speed >= 0.05;
  if (!moved && !stopped) return;
  if (!stopped && now - sent.at < MOVE_INTERVAL_MS) return;
  const s = speed < 0.05 ? 0 : speed;
  socket.send(JSON.stringify({ t: 'move', x, z, facing, speed: s }));
  Object.assign(sent, { x, z, facing, speed: s, at: now });
}

if (import.meta.env.DEV) {
  const w = window as unknown as { __playground?: Record<string, unknown> };
  w.__playground = {
    animals,
    sticks,
    ...w.__playground,
    presence: usePresence,
    setAway,
    remotes,
    say,
    act,
    travel,
    lanterns,
    apples,
  };
}

import.meta.hot?.accept(() => window.location.reload());

/** This browser's time zone (IANA), so others can see what time it is here. */
export function localTimeZone(): string | undefined {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || undefined;
  } catch {
    return undefined;
  }
}
