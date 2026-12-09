import { HAND_AT_CHEST, HAND_TO_MOUTH } from './poses';

/**
 * Idle animations that match someone's status, played while they stand still or sit:
 * a little exercise routine (working: wave, squats, high knees, push-ups), typing on a laptop with headphones on (focus), talking
 * with a headset and hands (meeting), sipping tea (break), dozing off (away).
 *
 * Joint conventions as in poses.ts (arm/elbow x < 0 forward/up, head x > 0 looks down).
 */

export type Mood = 'working' | 'focus' | 'meeting' | 'break' | 'away';

export interface MoodPose {
  /** [x, z] for each shoulder. */
  armL: [number, number];
  armR: [number, number];
  elbowL: number;
  elbowR: number;
  /** [x, z] head tilt. */
  head: [number, number];
  phone: boolean;
  laptop: boolean;
  cup: boolean;
  headphones: boolean;
  headset: boolean;
  /** Cup raised to the lips (the steam hides). */
  sipping: boolean;
  /** Added to the legs and body (exercise): hips, knees, height, forward tilt. */
  legL: number;
  legR: number;
  kneeL: number;
  kneeR: number;
  rootY: number;
  lean: number;
}

const NONE: MoodPose = {
  armL: [0, 0],
  armR: [0, 0],
  elbowL: 0,
  elbowR: 0,
  head: [0, 0],
  phone: false,
  laptop: false,
  cup: false,
  headphones: false,
  headset: false,
  sipping: false,
  legL: 0,
  legR: 0,
  kneeL: 0,
  kneeR: 0,
  rootY: 0,
  lean: 0,
};

/** Seconds each exercise lasts, easing in and out at the ends. */
const ROUTINE_SECONDS = 9;
const EXERCISES = ['wave', 'squat', 'highKnees', 'pushUp'] as const;
type Exercise = (typeof EXERCISES)[number];

/** Arms hanging, everything else still: what an exercise eases from and back to. */
const scale = (p: MoodPose, k: number): MoodPose => ({
  ...p,
  armL: [p.armL[0] * k, p.armL[1] * k],
  armR: [p.armR[0] * k, p.armR[1] * k],
  elbowL: p.elbowL * k,
  elbowR: p.elbowR * k,
  head: [p.head[0] * k, p.head[1] * k],
  legL: p.legL * k,
  legR: p.legR * k,
  kneeL: p.kneeL * k,
  kneeR: p.kneeR * k,
  rootY: p.rootY * k,
  lean: p.lean * k,
});

function exercise(kind: Exercise, t: number): MoodPose {
  switch (kind) {
    case 'wave': {
      // Right hand up high, waving from the elbow.
      const w = Math.sin(t * 7);
      return {
        ...NONE,
        armR: [-2.5, 0.35],
        elbowR: -0.35 + w * 0.35,
        head: [-0.12, Math.sin(t * 0.9) * 0.08],
      };
    }
    case 'squat': {
      // Down and up every two seconds, arms out in front for balance.
      const d = (1 - Math.cos(t * Math.PI)) / 2;
      return {
        ...NONE,
        armL: [-1.45 * (0.4 + 0.6 * d), 0.1],
        armR: [-1.45 * (0.4 + 0.6 * d), -0.1],
        legL: -1.25 * d,
        legR: -1.25 * d,
        kneeL: 1.9 * d,
        kneeR: 1.9 * d,
        rootY: -0.16 * d,
        lean: 0.3 * d,
      };
    }
    case 'highKnees': {
      // Running on the spot, thighs up to level, arms pumping the other way.
      const p = t * 9;
      const up = (x: number) => Math.max(0, Math.sin(x));
      return {
        ...NONE,
        legL: -1.35 * up(p),
        legR: -1.35 * up(p + Math.PI),
        kneeL: 1.6 * up(p),
        kneeR: 1.6 * up(p + Math.PI),
        armL: [-0.9 * up(p + Math.PI) + 0.25, 0.05],
        armR: [-0.9 * up(p) + 0.25, -0.05],
        elbowL: -1.3,
        elbowR: -1.3,
        rootY: Math.abs(Math.sin(p)) * 0.04,
        lean: 0.06,
      };
    }
    case 'pushUp': {
      // Tipped over onto straight arms (pivoting at the feet), then lowering.
      const d = (1 - Math.cos(t * Math.PI * 1.2)) / 2;
      const lean = 1.02 + 0.16 * d;
      return {
        ...NONE,
        lean,
        // Arms straight down to the ground whatever the tilt, bending as the body drops.
        armL: [-lean + 0.15 + 0.35 * d, 0.12],
        armR: [-lean + 0.15 + 0.35 * d, -0.12],
        elbowL: -0.7 * d,
        elbowR: -0.7 * d,
        head: [-0.35, 0],
      };
    }
  }
}

/** The routine for standing about with free hands: each exercise in turn, with a breather. */
function routine(t: number): MoodPose {
  const slot = Math.floor(t / ROUTINE_SECONDS);
  const e = t - slot * ROUTINE_SECONDS;
  const kind = EXERCISES[slot % EXERCISES.length] as Exercise;
  // Ease in over a second, hold, ease out, and rest a moment before the next one.
  const k = smooth(0, 1, e) * (1 - smooth(ROUTINE_SECONDS - 2.2, ROUTINE_SECONDS - 1.2, e));
  return scale(exercise(kind, e), k);
}

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** The pose for `mood` at time `t` (seconds, any running clock). */
export function moodPose(mood: Mood, t: number, sitting: boolean): MoodPose {
  switch (mood) {
    case 'working': {
      // Seated: hands on the lap, looking around. Standing: a bit of exercise.
      if (sitting) {
        return {
          ...NONE,
          armL: [-0.35, 0.05],
          armR: [-0.35, -0.05],
          elbowL: -0.7,
          elbowR: -0.7,
          head: [Math.sin(t * 0.4) * 0.05, Math.sin(t * 0.3) * 0.25],
        };
      }
      return routine(t);
    }
    case 'focus': {
      // Laptop on the left forearm (or the lap); both hands typing from the elbows.
      const type = Math.sin(t * 15) * 0.06;
      const typeL = Math.sin(t * 13 + 1) * 0.05;
      return {
        ...NONE,
        armL: sitting ? [-0.45, 0.3] : [-0.3, 0.35],
        armR: sitting ? [-0.45, -0.3] : [-0.35, -0.4],
        elbowL: sitting ? -0.9 + typeL : -1.3,
        elbowR: sitting ? -0.9 + type : -1.25 + type,
        head: [0.3 + Math.sin(t * 2.1) * 0.02, 0],
        laptop: true,
        headphones: true,
      };
    }
    case 'meeting': {
      // Talking with the hands in front, nodding along.
      return {
        ...NONE,
        armR: [-0.45 + Math.sin(t * 2.3) * 0.2, -0.15 + Math.sin(t * 1.7) * 0.2],
        elbowR: -1.1 + Math.sin(t * 2.9) * 0.35,
        armL: [-0.35 + Math.sin(t * 1.9 + 1) * 0.15, 0.1 + Math.sin(t * 2.1) * 0.12],
        elbowL: -1.0 + Math.sin(t * 2.4 + 2) * 0.3,
        head: [Math.sin(t * 3) * 0.08, Math.sin(t * 1.3) * 0.06],
        headset: true,
      };
    }
    case 'break': {
      // A cup of tea held at the chest; a slow sip every few seconds.
      const cycle = t % 6;
      const sip = smooth(0, 0.5, cycle) * (1 - smooth(1.4, 1.9, cycle));
      return {
        ...NONE,
        armR: [
          mix(HAND_AT_CHEST.arm[0], HAND_TO_MOUTH.arm[0], sip),
          mix(HAND_AT_CHEST.arm[1], HAND_TO_MOUTH.arm[1], sip),
        ],
        elbowR: mix(HAND_AT_CHEST.elbow, HAND_TO_MOUTH.elbow, sip),
        armL: [-0.15, 0.05],
        elbowL: -0.3,
        head: [-0.1 * sip, 0],
        cup: true,
        sipping: sip > 0.5,
      };
    }
    case 'away': {
      // Dozing: head drops and sways, arms hang loose.
      return {
        ...NONE,
        armL: [0.05, 0],
        armR: [0.05, 0],
        elbowL: -0.1,
        elbowR: -0.1,
        head: [0.45 + Math.sin(t * 0.8) * 0.06, Math.sin(t * 0.5) * 0.1],
      };
    }
  }
}
