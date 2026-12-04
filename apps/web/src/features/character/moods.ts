import { HAND_AT_CHEST, HAND_TO_MOUTH } from './poses';

/**
 * Idle animations that match someone's status, played while they stand still or sit:
 * checking the phone (working), typing on a laptop with headphones on (focus), talking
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
};

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** The pose for `mood` at time `t` (seconds, any running clock). */
export function moodPose(mood: Mood, t: number, sitting: boolean): MoodPose {
  switch (mood) {
    case 'working': {
      // Phone held at the chest, forearm level, thumb tapping, eyes on the screen.
      const tap = Math.sin(t * 9) * 0.04 * (Math.sin(t * 0.7) > -0.2 ? 1 : 0);
      return {
        ...NONE,
        armR: [-0.4, -0.3],
        elbowR: -1.4 + tap,
        armL: [-0.15, 0.08],
        elbowL: -0.25,
        head: [0.3, 0],
        phone: true,
      };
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
