import type { ActionId, Reaction } from '@playground/shared';

/**
 * One-off character animations as functions of time: each returns joint angles to add on
 * top of the walking/sitting pose. Angles in radians.
 *
 * - arm [x, z]: at the shoulder; x < 0 swings the arm forward/up, z turns it inwards
 *   (left +, right −).
 * - elbow: x < 0 folds the forearm forward/up.
 * - leg: at the hip; x < 0 swings the thigh forward.
 * - knee: x > 0 folds the shin back.
 * - lean > 0 tips the body forward.
 *
 * The chibi's arms are short next to its big head: to bring a hand to the mouth the upper
 * arm goes forward to about level and the elbow folds up.
 */

export type EmoteKind =
  | 'hug'
  | 'pickLeaf'
  | 'kick'
  | 'pickApple'
  /** A quick bend to pick something up or put it down. */
  | 'bend'
  | 'throw'
  | 'pet'
  | 'shoo'
  /** Sweeping a handful of seed out in front. */
  | 'scatter'
  /** Working at a counter: both hands forward, the right one pouring from a kettle. */
  | 'brew'
  /** Reaching for the teapot and pouring a cup. */
  | 'pour'
  /** A sip from the cup in the right hand (added on top of holding it at the chest). */
  | 'sip'
  /** Rod back over the shoulder, then flicked forward. */
  | 'cast'
  /** Yank the rod up, then hold the fish up to look at it. */
  | 'strike'
  /** Crouch at the water and let the fish slip out of the hands. */
  | 'release'
  /** A little bow with the cup of fortune sticks held out, shaken until one falls. */
  | 'shake'
  // Reactions (anyone, any time):
  /** Hand up high, waving hello. */
  | 'greet'
  /** Clapping in front of the chest. */
  | 'clap'
  /** Both arms curved over the head into a heart. */
  | 'heart'
  /** Hands on the belly, rocking back with laughter. */
  | 'laugh'
  /** Arm out in front, thumb up. */
  | 'thumbsUp'
  /** Both arms flung up, a little hop. */
  | 'cheer';

/** How long each plays (s). */
export const EMOTE_SECONDS: Record<EmoteKind, number> = {
  hug: 3,
  pickLeaf: 4.5,
  kick: 0.9,
  pickApple: 3.2,
  bend: 0.8,
  throw: 0.7,
  pet: 1.8,
  shoo: 1.1,
  scatter: 0.9,
  brew: 2.2,
  pour: 1.5,
  sip: 2,
  cast: 1.1,
  strike: 3.4,
  release: 1.6,
  shake: 2.2,
  greet: 1.8,
  clap: 1.6,
  heart: 1.8,
  laugh: 1.8,
  thumbsUp: 1.4,
  cheer: 1.6,
};

/** Which animation an action plays. */
export const ACTION_POSE: Partial<Record<ActionId, EmoteKind>> = {
  hug: 'hug',
  pickLeaf: 'pickLeaf',
  kick: 'kick',
  pickApple: 'pickApple',
  pickStick: 'bend',
  throwStick: 'throw',
  petDog: 'pet',
  pickCat: 'bend',
  putCat: 'bend',
  shooCat: 'shoo',
  takeSeeds: 'bend',
  throwSeeds: 'scatter',
  takeFishFood: 'bend',
  throwFishFood: 'scatter',
  feedAquarium: 'scatter',
  takeBread: 'bend',
  throwBread: 'throw',
  brewTea: 'brew',
  brewCoffee: 'brew',
  pourTea: 'pour',
  drink: 'sip',
  cast: 'cast',
  strike: 'strike',
  release: 'release',
  drawFortune: 'shake',
  takeLixi: 'pickLeaf',
  askWord: 'bend',
};

export interface Pose {
  legL: number;
  legR: number;
  kneeL: number;
  kneeR: number;
  /** [x, z] */
  armL: [number, number];
  armR: [number, number];
  elbowL: number;
  elbowR: number;
  rootY: number;
  rootZ: number;
  lean: number;
  holding: 'leaf' | 'apple' | 'stick' | 'rod' | 'fish' | null;
  appleScale: number;
}

export const REST_POSE: Pose = {
  legL: 0,
  legR: 0,
  kneeL: 0,
  kneeR: 0,
  armL: [0, 0],
  armR: [0, 0],
  elbowL: 0,
  elbowR: 0,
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

/** Bending down to the ground: hips back, knees bent, one hand reaching down. */
const crouch = (k: number): Partial<Pose> => ({
  armR: [-0.7 * k, 0],
  elbowR: -0.2 * k,
  armL: [-0.35 * k, 0],
  elbowL: -0.4 * k,
  legL: -0.35 * k,
  legR: -0.35 * k,
  kneeL: 0.7 * k,
  kneeR: 0.7 * k,
  rootY: -0.1 * k,
  lean: 0.32 * k,
});

/** Hand up at the mouth (eating, drinking): upper arm level and forward, elbow folded. */
export const HAND_TO_MOUTH = { arm: [-1.5, -0.5] as [number, number], elbow: -1.0 };
/** Holding something at the chest: upper arm down, forearm level. */
export const HAND_AT_CHEST = { arm: [-0.5, -0.25] as [number, number], elbow: -1.2 };

export function poseAt(kind: EmoteKind, e: number): Pose {
  const total = EMOTE_SECONDS[kind];
  if (e < 0 || e > total) return REST_POSE;

  switch (kind) {
    case 'hug': {
      // Step in and wrap both arms around the trunk, elbows rounded; sway a little.
      const k = bell(0, 0.35, total - 0.4, total, e);
      const sway = Math.sin(e * 3) * 0.04 * k;
      return {
        ...REST_POSE,
        armL: [-1.3 * k, 0.55 * k],
        armR: [-1.3 * k, -0.55 * k],
        elbowL: -0.6 * k,
        elbowR: -0.6 * k,
        rootZ: 0.3 * k,
        lean: 0.1 * k + sway,
      };
    }
    case 'pickLeaf': {
      // Crouch and pick it up, then stand and hold it up beside the face to look at it.
      const bend = bell(0.05, 0.45, 0.7, 1.05, e);
      const raise = bell(0.9, 1.3, total - 0.5, total, e);
      const turn = Math.sin(e * 4) * 0.12 * raise;
      const c = crouch(bend);
      return {
        ...REST_POSE,
        ...c,
        armR: [(c.armR?.[0] ?? 0) - 1.3 * raise, 0.35 * raise],
        elbowR: (c.elbowR ?? 0) + (-1.3 + turn) * raise,
        holding: e > 0.5 && e < total - 0.3 ? 'leaf' : null,
      };
    }
    case 'kick': {
      // Knee up (wind-up), snap the shin through, put the foot back down; arms out.
      const lift = e < 0.25 ? smooth(0, 0.25, e) : 1 - smooth(0.25, 0.5, e);
      const swingThrough = e < 0.25 ? 0 : bell(0.25, 0.42, 0.5, 0.9, e);
      const k = bell(0, 0.2, 0.6, 0.9, e);
      return {
        ...REST_POSE,
        legR: -0.6 * lift - 0.9 * swingThrough,
        kneeR: 1.3 * lift,
        armL: [-0.5 * k, -0.6 * k],
        armR: [-0.5 * k, 0.6 * k],
        elbowL: -0.3 * k,
        elbowR: -0.3 * k,
        lean: -0.12 * k,
      };
    }
    case 'bend': {
      return { ...REST_POSE, ...crouch(bell(0, 0.3, 0.45, total, e)) };
    }
    case 'throw': {
      // Arm cocked behind the head (elbow bent), then whipped forward and straightened.
      const back = smooth(0, 0.2, e) * (1 - smooth(0.2, 0.35, e));
      const forward = smooth(0.2, 0.35, e) * (1 - smooth(0.45, total, e));
      return {
        ...REST_POSE,
        armR: [-2.7 * back - 1.3 * forward, 0],
        elbowR: -1.2 * back - 0.1 * forward,
        armL: [-0.4 * forward, 0],
        elbowL: -0.5 * forward,
        lean: -0.1 * back + 0.15 * forward,
        holding: e < 0.3 ? 'stick' : null,
      };
    }
    case 'pet': {
      // Crouch a little and pat: the forearm pats from the elbow.
      const k = bell(0, 0.3, total - 0.3, total, e);
      const pat = Math.sin(e * 12) * 0.25 * k;
      return {
        ...REST_POSE,
        armR: [-0.9 * k, -0.1 * k],
        elbowR: (-0.3 + pat) * k,
        legL: -0.2 * k,
        legR: -0.2 * k,
        kneeL: 0.4 * k,
        kneeR: 0.4 * k,
        rootY: -0.06 * k,
        lean: 0.3 * k,
      };
    }
    case 'shoo': {
      // Both hands flap forwards from the elbows: "go on, off you go".
      const k = bell(0, 0.15, total - 0.2, total, e);
      const flap = Math.sin(e * 16) * 0.45 * k;
      return {
        ...REST_POSE,
        armL: [-0.9 * k, 0],
        armR: [-0.9 * k, 0],
        elbowL: (-0.6 + flap) * k,
        elbowR: (-0.6 - flap) * k,
        lean: 0.05 * k,
      };
    }
    case 'scatter': {
      // A low underarm sweep, the hand opening at the front.
      const k = bell(0, 0.15, 0.6, total, e);
      const sweep = smooth(0.1, 0.45, e);
      return {
        ...REST_POSE,
        armR: [(0.5 - 1.7 * sweep) * k, -0.3 * k],
        elbowR: -0.5 * (1 - sweep) * k,
        lean: 0.12 * k,
      };
    }
    case 'pickApple': {
      // Crouch to pick it up, then eat it: hand to the mouth, chewing, apple getting smaller.
      const bend = bell(0.05, 0.35, 0.5, 0.75, e);
      const eat = bell(0.7, 1.0, total - 0.35, total, e);
      const chew = Math.sin(e * 14) * 0.08 * smooth(1.0, 1.2, e) * eat;
      const c = crouch(bend);
      return {
        ...REST_POSE,
        ...c,
        armR: [(c.armR?.[0] ?? 0) + HAND_TO_MOUTH.arm[0] * eat, HAND_TO_MOUTH.arm[1] * eat],
        elbowR: (c.elbowR ?? 0) + (HAND_TO_MOUTH.elbow + chew) * eat,
        holding: e > 0.3 && e < total - 0.25 ? 'apple' : null,
        appleScale: 1 - 0.55 * smooth(1.2, total - 0.4, e),
      };
    }
    case 'brew': {
      // Hands on the counter; the right one tips a kettle back and forth over the pot.
      const k = bell(0, 0.35, total - 0.4, total, e);
      const tip = Math.sin(e * 3.2) * 0.18 * smooth(0.4, 0.7, e) * k;
      return {
        ...REST_POSE,
        armR: [-1.05 * k, -0.2 * k],
        elbowR: (-0.55 + tip) * k,
        armL: [-0.8 * k, 0.15 * k],
        elbowL: -0.7 * k,
        lean: 0.12 * k,
      };
    }
    case 'pour': {
      // Reach out for the pot, tip it towards the cup, bring the hand back.
      const k = bell(0, 0.35, total - 0.35, total, e);
      const tip = bell(0.45, 0.65, 0.95, 1.1, e) * 0.35;
      return {
        ...REST_POSE,
        armR: [-1.2 * k, -0.15 * k],
        elbowR: (-0.3 - tip) * k,
        armL: [-0.6 * k, 0.2 * k],
        elbowL: -0.8 * k,
        lean: 0.15 * k,
      };
    }
    case 'sip': {
      // From the chest up to the lips and back: the difference between the two holds.
      const k = bell(0, 0.45, total - 0.55, total, e);
      return {
        ...REST_POSE,
        armR: [
          (HAND_TO_MOUTH.arm[0] - HAND_AT_CHEST.arm[0]) * k,
          (HAND_TO_MOUTH.arm[1] - HAND_AT_CHEST.arm[1]) * k,
        ],
        elbowR: (HAND_TO_MOUTH.elbow - HAND_AT_CHEST.elbow) * k,
      };
    }
    case 'cast': {
      // Both hands on the rod: back over the right shoulder, then forward and out.
      const back = bell(0, 0.3, 0.4, 0.55, e);
      const out = bell(0.45, 0.65, total - 0.25, total, e);
      return {
        ...REST_POSE,
        armR: [-2.2 * back - 0.9 * out, -0.15 * out],
        elbowR: -1.0 * back - 0.5 * out,
        armL: [-1.6 * back - 0.8 * out, 0.35 * out],
        elbowL: -1.1 * back - 0.7 * out,
        lean: -0.08 * back + 0.12 * out,
        holding: 'rod',
      };
    }
    case 'strike': {
      // A sharp pull up and back, then the fish held up in both hands in front of the face.
      const yank = bell(0, 0.12, 0.35, 0.6, e);
      const show = bell(0.55, 0.85, total - 0.35, total, e);
      const wiggle = Math.sin(e * 18) * 0.06 * show;
      return {
        ...REST_POSE,
        armR: [-1.9 * yank - 1.25 * show, -0.1 * yank - 0.3 * show],
        elbowR: -0.6 * yank + (-0.9 + wiggle) * show,
        armL: [-1.6 * yank - 1.25 * show, 0.3 * yank + 0.3 * show],
        elbowL: -0.7 * yank + (-0.9 - wiggle) * show,
        lean: -0.15 * yank,
        holding: e < 0.55 ? 'rod' : 'fish',
      };
    }
    case 'release': {
      // Crouch at the edge, hands low and forward, then they open.
      const k = bell(0, 0.35, total - 0.35, total, e);
      const c = crouch(k);
      return {
        ...REST_POSE,
        ...c,
        armR: [-1.0 * k, -0.2 * k],
        elbowR: -0.4 * k,
        armL: [-1.0 * k, 0.2 * k],
        elbowL: -0.4 * k,
        holding: e < 0.95 ? 'fish' : null,
      };
    }
    case 'shake': {
      // Both hands forward around the cup, a slight bow, and a quick rattle.
      const k = bell(0, 0.3, total - 0.35, total, e);
      const rattle = Math.sin(e * 26) * 0.18 * k * (e < total - 0.5 ? 1 : 0);
      return {
        ...REST_POSE,
        armR: [-1.05 * k + rattle, -0.35 * k],
        elbowR: -0.55 * k,
        armL: [-1.05 * k + rattle, 0.35 * k],
        elbowL: -0.55 * k,
        lean: 0.22 * k + rattle * 0.25,
      };
    }
    case 'greet': {
      // Right arm raised out to the side (clear of the big head), waving from the elbow.
      const k = bell(0, 0.25, total - 0.3, total, e);
      return {
        ...REST_POSE,
        armR: [-1.7 * k, 1.05 * k],
        elbowR: (-0.6 + Math.sin(e * 14) * 0.45) * k,
      };
    }
    case 'clap': {
      // Hands meet in front of the chest a few times a second.
      const k = bell(0, 0.2, total - 0.25, total, e);
      const shut = Math.abs(Math.sin(e * 11));
      return {
        ...REST_POSE,
        armL: [-1.2 * k, (0.15 + 0.35 * shut) * k],
        armR: [-1.2 * k, -(0.15 + 0.35 * shut) * k],
        elbowL: -0.55 * k,
        elbowR: -0.55 * k,
      };
    }
    case 'heart': {
      // Both hands up in front of the face, fingertips touching in a heart.
      const k = bell(0, 0.3, total - 0.35, total, e);
      const sway = Math.sin(e * 4) * 0.05 * k;
      return {
        ...REST_POSE,
        armL: [-1.55 * k, 0.5 * k],
        armR: [-1.55 * k, -0.5 * k],
        elbowL: -1.15 * k,
        elbowR: -1.15 * k,
        rootZ: sway,
      };
    }
    case 'laugh': {
      const k = bell(0, 0.2, total - 0.3, total, e);
      const shake = Math.sin(e * 22) * 0.05 * k;
      return {
        ...REST_POSE,
        armL: [-0.45 * k, 0.4 * k],
        armR: [-0.45 * k, -0.4 * k],
        elbowL: -1.15 * k,
        elbowR: -1.15 * k,
        lean: -0.14 * k + shake,
        rootY: Math.abs(Math.sin(e * 11)) * 0.02 * k,
      };
    }
    case 'thumbsUp': {
      const k = bell(0, 0.2, total - 0.3, total, e);
      return {
        ...REST_POSE,
        armR: [-1.35 * k, -0.25 * k],
        elbowR: -0.75 * k,
        lean: -0.04 * k,
      };
    }
    case 'cheer': {
      // Arms up in a V and a couple of little hops.
      const k = bell(0, 0.2, total - 0.3, total, e);
      const hop = Math.abs(Math.sin(e * 7.5));
      return {
        ...REST_POSE,
        armL: [-2.3 * k, -1.0 * k],
        armR: [-2.3 * k, 1.0 * k],
        elbowL: -0.2 * k,
        elbowR: -0.2 * k,
        legL: -0.25 * hop * k,
        legR: -0.25 * hop * k,
        kneeL: 0.5 * hop * k,
        kneeR: 0.5 * hop * k,
        rootY: 0.1 * hop * k,
      };
    }
  }
}

/** The gesture each reaction plays. */
export const REACTION_POSE: Record<Reaction, EmoteKind> = {
  wave: 'greet',
  clap: 'clap',
  heart: 'heart',
  laugh: 'laugh',
  thumbsUp: 'thumbsUp',
  party: 'cheer',
};
