/**
 * Idle animations that match someone's status, played while they stand still or sit:
 * checking the phone (working), typing on a laptop with headphones on (focus), talking
 * with a headset and hands (meeting), sipping tea (break), dozing off (away).
 *
 * Angles follow poses.ts: arm/leg x < 0 swings forward, arm z turns the arm inwards
 * (left +, right −); head x > 0 looks down.
 */

export type Mood = 'working' | 'focus' | 'meeting' | 'break' | 'away';

export interface MoodPose {
  /** [x, z] for each arm. */
  armL: [number, number];
  armR: [number, number];
  /** [x, z] head tilt. */
  head: [number, number];
  phone: boolean;
  laptop: boolean;
  cup: boolean;
  headphones: boolean;
  headset: boolean;
  /** Cup raised to the lips (for the steam to hide). */
  sipping: boolean;
}

const NONE: MoodPose = {
  armL: [0, 0],
  armR: [0, 0],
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

/** The pose for `mood` at time `t` (seconds, any running clock). */
export function moodPose(mood: Mood, t: number, sitting: boolean): MoodPose {
  switch (mood) {
    case 'working': {
      // Phone in the right hand at chest height, thumb tapping, eyes on the screen.
      const tap = Math.sin(t * 9) * 0.03 * (Math.sin(t * 0.7) > -0.2 ? 1 : 0);
      return {
        ...NONE,
        armR: [-1.35 + tap, -0.35],
        armL: [-0.2, 0.08],
        head: [0.28, 0],
        phone: true,
      };
    }
    case 'focus': {
      // Laptop on the left forearm (or the lap), right hand typing fast.
      const type = Math.sin(t * 15) * 0.05;
      const typeL = Math.sin(t * 13 + 1) * 0.04;
      return {
        ...NONE,
        armL: sitting ? [-0.85 + typeL, 0.35] : [-1.25, 0.45],
        armR: sitting ? [-0.85 + type, -0.35] : [-1.12 + type, -0.42],
        head: [0.3 + Math.sin(t * 2.1) * 0.02, 0],
        laptop: true,
        headphones: true,
      };
    }
    case 'meeting': {
      // Talking with the hands, nodding along.
      return {
        ...NONE,
        armR: [-0.75 + Math.sin(t * 2.3) * 0.3, -0.1 + Math.sin(t * 1.7) * 0.25],
        armL: [-0.5 + Math.sin(t * 1.9 + 1) * 0.25, Math.sin(t * 2.1) * 0.15],
        head: [Math.sin(t * 3) * 0.08, Math.sin(t * 1.3) * 0.06],
        headset: true,
      };
    }
    case 'break': {
      // A cup of tea: held at the chest, a slow sip every few seconds.
      const cycle = t % 6;
      const sip = smooth(0, 0.5, cycle) * (1 - smooth(1.4, 1.9, cycle));
      return {
        ...NONE,
        armR: [-1.0 - 1.05 * sip, -0.25 - 0.05 * sip],
        armL: [-0.15, 0.05],
        head: [-0.12 * sip, 0],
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
        head: [0.45 + Math.sin(t * 0.8) * 0.06, Math.sin(t * 0.5) * 0.1],
      };
    }
  }
}
