import {
  ACTIONS,
  type ActionId,
  approachPoint,
  type Interactable,
  inReach,
  interactableById,
} from '@playground/shared';
import { goTo, player, route } from './input';
import { act, apples, standUp } from './presence';

/** A thing by id: static (seats, lanterns, trees) or an apple on the ground. */
export function thingById(id: string): Interactable | undefined {
  const apple = apples.get(id);
  if (apple) return { id, kind: 'apple', x: apple.x, z: apple.z, r: 0 };
  return interactableById(id);
}

/**
 * Use a thing: right away if it is within reach, otherwise walk over and do it on arrival.
 * Without an `action`, seats/lanterns/apples do their only action and trees are just
 * walked up to (the prompt then offers hug, pick a leaf, kick).
 */
export function interactWith(id: string, action?: ActionId) {
  const thing = thingById(id);
  if (!thing) return;
  if (player.seat === id) {
    standUp();
    return;
  }
  const chosen = action ?? (thing.kind === 'tree' ? undefined : ACTIONS[thing.kind][0]);
  if (!player.seat && chosen && inReach(player, thing)) {
    act(id, chosen);
    return;
  }
  // Seated: Player stands up first, then follows this route.
  if (goTo(approachPoint(thing, player)) && chosen) route.onArrive = { id, action: chosen };
}

/** Arrived (or gave up) at the end of a route: do what the click asked for, if close enough. */
export function arrive(
  then: { id: string; action: ActionId } | null,
  at: { x: number; z: number },
) {
  if (!then) return;
  const thing = thingById(then.id);
  if (thing && inReach(at, thing, 0.3)) act(then.id, then.action);
}

if (import.meta.env.DEV) {
  const w = window as unknown as { __playground?: Record<string, unknown> };
  w.__playground = { ...w.__playground, interactWith };
}
