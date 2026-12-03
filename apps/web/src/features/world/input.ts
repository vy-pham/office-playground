import { COURTYARD_SPAWN, type GateId } from '@playground/shared';
import { create } from 'zustand';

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
  distance: 13,
  minDistance: 7,
  maxDistance: 20,
};

/** Where the player is now (written by Player, read by the camera). */
export const player = {
  x: COURTYARD_SPAWN.x as number,
  z: COURTYARD_SPAWN.z as number,
};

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
    if (
      e.code in MOVE_KEYS ||
      e.code.startsWith('Shift') ||
      e.code === 'KeyQ' ||
      e.code === 'KeyE'
    ) {
      input.keys.add(e.code);
      if (e.code.startsWith('Arrow')) e.preventDefault();
    }
  };
  const up = (e: KeyboardEvent) => input.keys.delete(e.code);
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
export const useWorldUi = create<{ nearGate: GateId | null }>(() => ({ nearGate: null }));

// Development only: lets browser automation read where the player is.
if (import.meta.env.DEV) Object.assign(window, { __playground: { player, camera, input } });
