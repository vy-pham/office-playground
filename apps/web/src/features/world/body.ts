import { type AreaId, inPool, seatKind } from '@playground/shared';
import type { Group } from 'three';
import { TUB_WATER_Y } from './props/Spa';

/**
 * How a person is shown beyond walking and sitting: lying in bed, up to the shoulders in a
 * hot tub, or swimming in the pool. Worked out from where they are, so everyone sees the
 * same without the server saying so.
 */
export interface BodyPose {
  /** The whole body is drawn this far up (or down, into water). */
  y: number;
  /** On their back (rotated about the feet, head away from where they face). */
  lying: boolean;
  /** Sitting pose (a bench, a tub). */
  sitting: boolean;
  /** Eyes closed. */
  sleeping: boolean;
  /** In water: no status animations (laptop, tea…). */
  wet: boolean;
  /** Height of the name label. */
  label: number;
}

const STANDING: BodyPose = {
  y: 0,
  lying: false,
  sitting: false,
  sleeping: false,
  wet: false,
  label: 2.1,
};

/** A tub's water reaches the chest of someone sitting in it. */
const IN_TUB = TUB_WATER_Y - 0.72;
/** Swimming: only the head and shoulders above the water. */
const SWIMMING = -1.02;
/** On the mattress (lying on your back: the body is ~0.15 m deep). */
const ON_BED = 0.62;

export function bodyPose(
  area: AreaId,
  seat: string | null | undefined,
  at: { x: number; z: number },
): BodyPose {
  switch (seatKind(seat)) {
    case 'bed':
      return { ...STANDING, y: ON_BED, lying: true, sleeping: true, label: 1.35 };
    case 'bath':
      return { ...STANDING, y: IN_TUB, sitting: true, wet: true, label: 1.75 };
    case 'seat':
      return { ...STANDING, sitting: true, label: 1.85 };
  }
  if (area === 'spa' && inPool(at, 0.15)) {
    return { ...STANDING, y: SWIMMING, wet: true, label: 1.2 };
  }
  return STANDING;
}

/** Eases the drawn body (`inner`, inside the group placed at the feet) towards a pose. */
export function easeBody(inner: Group | null, pose: BodyPose, dt: number) {
  if (!inner) return;
  const k = 1 - Math.exp(-dt * 9);
  inner.position.y += (pose.y - inner.position.y) * k;
  const tilt = pose.lying ? -Math.PI / 2 : 0;
  inner.rotation.x += (tilt - inner.rotation.x) * k;
}
