import {
  type ActionId,
  AREA_WORLDS,
  type AreaId,
  buildNavGrid,
  type CatchView,
  COURTYARD_SPAWN,
  type CupView,
  type FishingView,
  findPath,
  type GateId,
  type InteractableKind,
  type NavGrid,
  PLAYER_RADIUS,
  type Vec2,
} from '@playground/shared';
import { create } from 'zustand';
import type { EmoteKind } from '../character/poses';

/**
 * Per-frame state lives in plain mutable objects (read in useFrame, never re-renders React).
 * Things the HUD shows go through the small zustand store at the bottom.
 */

/** Movement intent from the keyboard and the on-screen joystick. */
export const input = {
  keys: new Set<string>(),
  /** Joystick vector, x right / z down, length ≤ 1. */
  stick: { x: 0, z: 0 },
  /** False while a dialog is open, so typing does not walk the character. */
  enabled: true,
};

/** Camera orbit around the player. */
export const camera = {
  yaw: 0,
  /** Look-down angle (rad). Lower it with a right-drag to see the sky. */
  pitch: 0.66,
  minPitch: 0.08,
  maxPitch: 1.2,
  distance: 13,
  minDistance: 7,
  maxDistance: 20,
};

/** Where the player is now (written by Player, read by the camera). */
export const player = {
  /** The area we are in (as the server says); the scene, walls and paths are its. */
  area: 'courtyard' as AreaId,
  x: COURTYARD_SPAWN.x as number,
  z: COURTYARD_SPAWN.z as number,
  facing: COURTYARD_SPAWN.facing as number,
  /** Set to move the player instantly (e.g. the server's starting place); Player applies it. */
  teleport: null as { x: number; z: number; facing: number } | null,
  /** The seat we sit on (as the server says). */
  seat: null as string | null,
  /** Asked the server to stand up, waiting for the answer. */
  standing: false,
  /** Playing a one-off animation (hug, kick…). */
  emote: null as { kind: EmoteKind; start: number } | null,
  /** Turn to this facing (the target of an action). */
  faceTo: null as number | null,
  /** A stick or cat in our hands (as the server says). */
  holding: null as string | null,
  /** The drink in our hands, if `holding` is one. */
  cup: null as CupView | null,
  /** Our line in the water, if fishing. */
  fishing: null as FishingView | null,
  /** The fish shown off in our hand (just caught or let go). */
  fish: null as CatchView | null,
};

/** Click-to-move: the waypoints still ahead, and where the click landed. */
export const route = {
  points: [] as Vec2[],
  index: 0,
  target: null as Vec2 | null,
  /** Something to do on arrival (clicked a bench: sit on it). */
  onArrive: null as { id: string; action: ActionId } | null,
};

const grids = new Map<AreaId, NavGrid>();
/** Built on first use per area (a few ms), then reused: the layout never changes. */
const navGrid = () => {
  let grid = grids.get(player.area);
  if (!grid) {
    grid = buildNavGrid(AREA_WORLDS[player.area], PLAYER_RADIUS);
    grids.set(player.area, grid);
  }
  return grid;
};

/** Walk to `to` along a path around obstacles. False when there is no way there. */
export function goTo(to: Vec2): boolean {
  const path = findPath(navGrid(), player, to);
  if (!path || path.length === 0) return false;
  route.points = path;
  route.index = 0;
  route.target = path[path.length - 1] as Vec2;
  route.onArrive = null;
  return true;
}

export function cancelRoute() {
  route.points = [];
  route.index = 0;
  route.target = null;
  route.onArrive = null;
}

const MOVE_KEYS: Record<string, [number, number]> = {
  KeyW: [0, -1],
  ArrowUp: [0, -1],
  KeyS: [0, 1],
  ArrowDown: [0, 1],
  KeyA: [-1, 0],
  ArrowLeft: [-1, 0],
  KeyD: [1, 0],
  ArrowRight: [1, 0],
};

/**
 * Some setups report an empty or odd `code` (Vietnamese input methods, remote desktops),
 * so fall back to the legacy key codes.
 */
const KEY_CODES: Record<number, string> = {
  87: 'KeyW',
  65: 'KeyA',
  83: 'KeyS',
  68: 'KeyD',
  81: 'KeyQ',
  69: 'KeyE',
  16: 'ShiftLeft',
  37: 'ArrowLeft',
  38: 'ArrowUp',
  39: 'ArrowRight',
  40: 'ArrowDown',
};

const WATCHED = (code: string) =>
  code in MOVE_KEYS || code.startsWith('Shift') || code === 'KeyQ' || code === 'KeyE';

const codeOf = (e: KeyboardEvent): string | null => {
  if (WATCHED(e.code)) return e.code;
  return KEY_CODES[e.keyCode] ?? null;
};

/** Movement in camera space: x right, z towards the camera. Length ≤ 1. */
export function readMove(): { x: number; z: number; run: boolean } {
  if (!input.enabled) return { x: 0, z: 0, run: false };
  let x = input.stick.x;
  let z = input.stick.z;
  for (const code of input.keys) {
    const dir = MOVE_KEYS[code];
    if (dir) {
      x += dir[0];
      z += dir[1];
    }
  }
  const length = Math.hypot(x, z);
  if (length > 1) {
    x /= length;
    z /= length;
  }
  const run =
    input.keys.has('ShiftLeft') ||
    input.keys.has('ShiftRight') ||
    Math.hypot(input.stick.x, input.stick.z) > 0.95;
  return { x, z, run };
}

const isTyping = (target: EventTarget | null) =>
  target instanceof HTMLElement &&
  (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName));

/** Keyboard listeners for the world. Returns a cleanup function. */
export function bindKeyboard(): () => void {
  const down = (e: KeyboardEvent) => {
    if (isTyping(e.target) || e.metaKey || e.ctrlKey || e.altKey) return;
    const code = codeOf(e);
    if (!code) return;
    input.keys.add(code);
    if (code.startsWith('Arrow')) e.preventDefault();
  };
  const up = (e: KeyboardEvent) => {
    const code = codeOf(e);
    if (code) input.keys.delete(code);
  };
  // Releasing a key in another window would leave it "held".
  const clear = () => input.keys.clear();
  window.addEventListener('keydown', down);
  window.addEventListener('keyup', up);
  window.addEventListener('blur', clear);
  document.addEventListener('visibilitychange', clear);
  return () => {
    window.removeEventListener('keydown', down);
    window.removeEventListener('keyup', up);
    window.removeEventListener('blur', clear);
    document.removeEventListener('visibilitychange', clear);
    clear();
  };
}

/** What the HUD needs to know about the world. */
export const useWorldUi = create<{
  nearGate: GateId | null;
  /** The thing within reach that the action prompt is about. */
  focus: { id: string; kind: InteractableKind } | null;
  seated: boolean;
  /** What is in our hands (stick or cat id). */
  holding: string | null;
}>(() => ({ nearGate: null, focus: null, seated: false, holding: null }));

if (import.meta.env.DEV) {
  // Lets browser automation read where the player is.
  const w = window as unknown as { __playground?: Record<string, unknown> };
  w.__playground = { ...w.__playground, player, camera, input, route, goTo };
}

// This module holds live state that listeners and the frame loop share. Hot-swapping it
// would leave the keyboard writing to the old copy, so reload the page instead.
import.meta.hot?.accept(() => window.location.reload());
