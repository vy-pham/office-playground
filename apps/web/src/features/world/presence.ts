import {
  CHAT_HISTORY,
  type ChatMessage,
  CLOSE_CODES,
  MOVE_INTERVAL_MS,
  type PlayerView,
  type ServerMessage,
} from '@playground/shared';
import { create } from 'zustand';
import { API_URL } from '../../lib/config';
import { api } from '../../stores/session';
import { player } from './input';
import { removeAnchor } from './labels';

/**
 * The live connection to the courtyard: who else is here, where they are, and chat.
 *
 * Positions change ten times a second, so they live in the plain `remotes` map read by the
 * frame loop. The zustand store only holds what the UI lists (names, looks, chat).
 */

export type PresenceStatus = 'connecting' | 'online' | 'reconnecting' | 'replaced' | 'offline';

export interface Bubble {
  id: string;
  text: string;
}

interface PresenceState {
  status: PresenceStatus;
  selfId: string | null;
  /** Everyone else, by id. */
  players: Record<string, PlayerView>;
  chat: ChatMessage[];
  /** Speech bubble over each head, by player id (self included). */
  bubbles: Record<string, Bubble>;
  /** Chat messages that arrived while the chat panel was closed. */
  unread: number;
  chatOpen: boolean;
  /** Last send was refused for going too fast. */
  slowDown: boolean;
}

export const usePresence = create<PresenceState>(() => ({
  status: 'offline',
  selfId: null,
  players: {},
  chat: [],
  bubbles: {},
  unread: 0,
  chatOpen: false,
  slowDown: false,
}));

/** Where each remote player should be (from the server); RemotePlayer eases towards it. */
export const remotes = new Map<string, { x: number; z: number; facing: number; speed: number }>();

let socket: WebSocket | null = null;
let running = false;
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
export function connectPresence(): () => void {
  running = true;
  attempt = 0;
  welcomed = false;
  void open();
  return () => {
    running = false;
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
  void open();
}

function reset(status: PresenceStatus) {
  for (const id of remotes.keys()) removeAnchor(`p:${id}`);
  remotes.clear();
  usePresence.setState({ status, players: {} });
}

async function open() {
  clearTimeout(retryTimer);
  usePresence.setState({ status: welcomed ? 'reconnecting' : 'connecting' });
  const token = await api.validAccessToken();
  if (!running) return;
  if (!token) {
    // Signed out (the app leaves the world) or offline: try again later.
    retry();
    return;
  }

  const ws = new WebSocket(socketUrl());
  socket = ws;
  ws.onopen = () => {
    const at = welcomed ? { x: player.x, z: player.z, facing: player.facing } : undefined;
    ws.send(JSON.stringify({ t: 'hello', token, at }));
  };
  ws.onmessage = (e) => {
    if (socket !== ws) return;
    try {
      handle(JSON.parse(e.data as string) as ServerMessage);
    } catch (err) {
      console.error('Bad realtime message', err);
    }
  };
  ws.onclose = (e) => {
    if (socket !== ws) return;
    socket = null;
    if (!running) return;
    if (e.code === CLOSE_CODES.replaced) {
      reset('replaced');
      return;
    }
    reset('reconnecting');
    retry();
  };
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
      // First arrival: go where the server placed us (it spreads people out and remembers
      // where we were). On a reconnect it echoes our own position back.
      if (!welcomed || Math.hypot(you.x - player.x, you.z - player.z) > 0.5) {
        player.teleport = { x: you.x, z: you.z, facing: you.facing };
      }
      welcomed = true;
      sent.x = Number.NaN;
      remotes.clear();
      const players: Record<string, PlayerView> = {};
      for (const p of msg.players) {
        players[p.id] = p;
        remotes.set(p.id, { x: p.x, z: p.z, facing: p.facing, speed: p.speed });
      }
      usePresence.setState({ status: 'online', selfId: you.id, players, chat: msg.chat });
      return;
    }
    case 'join':
    case 'update': {
      const p = msg.player;
      if (p.id === usePresence.getState().selfId) return;
      if (!remotes.has(p.id)) remotes.set(p.id, { x: p.x, z: p.z, facing: p.facing, speed: 0 });
      usePresence.setState((s) => ({ players: { ...s.players, [p.id]: p } }));
      return;
    }
    case 'leave': {
      remotes.delete(msg.id);
      removeAnchor(`p:${msg.id}`);
      usePresence.setState((s) => {
        const { [msg.id]: _, ...players } = s.players;
        const { [msg.id]: __, ...bubbles } = s.bubbles;
        return { players, bubbles };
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
      usePresence.setState((s) => ({
        chat: [...s.chat.slice(-(CHAT_HISTORY - 1)), m],
        unread: s.chatOpen || m.from === s.selfId ? s.unread : s.unread + 1,
      }));
      showBubble(m);
      return;
    }
    case 'error': {
      if (msg.code === 'RATE_LIMITED') {
        usePresence.setState({ slowDown: true });
        setTimeout(() => usePresence.setState({ slowDown: false }), 3000);
      }
      return;
    }
  }
}

/** A bubble stays long enough to read: 4 s plus a little per character, at most 10 s. */
function showBubble(m: ChatMessage) {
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
  socket.send(JSON.stringify({ t: 'say', text: clean }));
  return true;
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
  w.__playground = { ...w.__playground, presence: usePresence, remotes, say };
}

import.meta.hot?.accept(() => window.location.reload());
