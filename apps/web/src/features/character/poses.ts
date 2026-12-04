/**
 * One-off character animations as functions of time: each returns limb angles to add on
 * top of the walking/sitting pose. Angles in radians; arm/leg x < 0 swings forward,
 * arm z turns the arm inwards (left +, right −), lean > 0 tips the body forward.
 */

export type EmoteKind = 'hug' | 'pickLeaf' | 'kick' | 'pickApple';

/** How long each plays (s). */
export const EMOTE_SECONDS: Record<EmoteKind, number> = {
  hug: 3,
  pickLeaf: 4.5,
  kick: 0.9,
  pickApple: 3.2,
};

export interface Pose {
  legL: number;
  legR: number;
  /** [x, z] */
  armL: [number, number];
  armR: [number, number];
  rootY: number;
  rootZ: number;
  lean: number;
  holding: 'leaf' | 'apple' | null;
  appleScale: number;
}

export const REST_POSE: Pose = {
  legL: 0,
  legR: 0,
  armL: [0, 0],
  armR: [0, 0],
  rootY: 0,
  rootZ: 0,
  lean: 0,
  holding: null,
  appleScale: 1,
};

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const smooth = (a: number, b: number, x: number) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
/** 0 → 1 over [a, b], holds, 1 → 0 over [c, d]. */
const bell = (a: number, b: number, c: number, d: number, x: number) =>
  smooth(a, b, x) * (1 - smooth(c, d, x));

export function poseAt(kind: EmoteKind, e: number): Pose {
  const total = EMOTE_SECONDS[kind];
  if (e < 0 || e > total) return REST_POSE;

  switch (kind) {
    case 'hug': {
      // Step in, wrap both arms around the trunk, sway a little, let go.
      const k = bell(0, 0.35, total - 0.4, total, e);
      const sway = Math.sin(e * 3) * 0.04 * k;
      return {
        ...REST_POSE,
        armL: [-1.45 * k, 0.6 * k],
        armR: [-1.45 * k, -0.6 * k],
        rootZ: 0.3 * k,
        lean: 0.1 * k + sway,
      };
    }
    case 'pickLeaf': {
      // Bend down and pick it up, then hold it up to look at it.
      const bend = bell(0.05, 0.45, 0.7, 1.05, e);
      const raise = bell(0.9, 1.3, total - 0.5, total, e);
      const wave = Math.sin(e * 4) * 0.12 * raise;
      return {
        ...REST_POSE,
        // Held up beside the face (out to the side, so the leaf is not hidden by the head).
        armR: [-0.9 * bend + (-2.1 + wave) * raise, 0.5 * raise],
        armL: [-0.3 * bend, 0],
        rootY: -0.12 * bend,
        lean: 0.35 * bend,
        holding: e > 0.5 && e < total - 0.3 ? 'leaf' : null,
      };
    }
    case 'kick': {
      // Wind up, swing the leg through, put it back down; arms out for balance.
      const leg =
        e < 0.25
          ? 0.6 * smooth(0, 0.25, e)
          : e < 0.45
            ? 0.6 - 2 * smooth(0.25, 0.45, e)
            : -1.4 * (1 - smooth(0.45, 0.9, e));
      const k = bell(0, 0.2, 0.6, 0.9, e);
      return {
        ...REST_POSE,
        legR: leg,
        armL: [-0.5 * k, -0.6 * k],
        armR: [-0.5 * k, 0.6 * k],
        lean: -0.12 * k,
      };
    }
    case 'pickApple': {
      // Pick it up, then eat it: hand to mouth, chewing, the apple getting smaller.
      const bend = bell(0.05, 0.35, 0.5, 0.75, e);
      const eat = bell(0.7, 1.0, total - 0.35, total, e);
      const chew = Math.sin(e * 14) * 0.08 * smooth(1.0, 1.2, e) * eat;
      return {
        ...REST_POSE,
        // In front of the mouth, not inside the head.
        armR: [-0.9 * bend + (-2.05 + chew) * eat, -0.3 * eat],
        rootY: -0.1 * bend,
        lean: 0.3 * bend,
        holding: e > 0.3 && e < total - 0.25 ? 'apple' : null,
        appleScale: 1 - 0.55 * smooth(1.2, total - 0.4, e),
      };
    }
  }
}
