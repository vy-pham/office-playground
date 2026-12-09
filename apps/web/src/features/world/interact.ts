import {
  ACTIONS,
  type ActionId,
  appleThing,
  approachPoint,
  BREAD,
  FISH_FOOD,
  type Interactable,
  inReach,
  interactableById,
  isDrink,
  isTetThing,
  nearestInteractable,
  SEEDS,
} from '@playground/shared';
import { openFishing } from './fishingUi';
import { goTo, player, route } from './input';
import { animals, apples, act as send, standUp, sticks } from './presence';
import { tetNow } from './tet';
import { openGame, openUtil } from './utilUi';

/** Sends an action; reading a board or the clock only opens a panel here. */
function act(id: string, action: ActionId) {
  if (action === 'readBoard') openFishing('board');
  else if (action === 'readNotes') openUtil('notes');
  else if (action === 'readClock') openUtil('clock');
  else if (action === 'play') openGame(id);
  else send(id, action);
}

/**
 * Things that come and go or move: apples and sticks on the ground, the dog, cats that
 * nobody is carrying. (Static things are in the shared layout.)
 */
export function* dynamicThings(): Generator<Interactable> {
  for (const a of apples.values()) yield appleThing(a);
  for (const s of sticks.values()) {
    if (!s.heldBy) yield { id: s.id, kind: 'stick', x: s.x, z: s.z, r: 0 };
  }
  for (const [id, a] of animals) {
    if (id.startsWith('dog:')) yield { id, kind: 'dog', x: a.x, z: a.z, r: 0 };
    else if (id.startsWith('cat:') && a.state !== 'carried') {
      yield { id, kind: 'cat', x: a.x, z: a.z, r: 0 };
    }
  }
}

/** A thing by id: static (seats, lanterns, trees) or one that comes and goes. */
export function thingById(id: string): Interactable | undefined {
  const apple = apples.get(id);
  if (apple) return appleThing(apple);
  if (sticks.has(id) || animals.has(id)) {
    for (const t of dynamicThings()) if (t.id === id) return t;
    return undefined;
  }
  return interactableById(id);
}

/**
 * The thing last clicked or chosen. While it is within reach the prompt stays on it, so
 * a stick or an apple lying at the foot of the tree you walked up to does not take over.
 */
export const picked: { id: string | null } = { id: null };

/** What the prompt is about at `p`: the picked thing if in reach, else the nearest one. */
export function focusAt(p: { x: number; z: number }): Interactable | null {
  const wanted = picked.id ? thingById(picked.id) : undefined;
  if (wanted && inReach(p, wanted)) return wanted;
  // Out of season the Tết things are not there at all.
  const tet = tetNow();
  return nearestInteractable(p, dynamicThings(), (t) => !tet && isTetThing(t.kind));
}

/** What the local player can do with what is in their hands. */
export const heldAction = (): ActionId | null =>
  isDrink(player.holding)
    ? 'drink'
    : player.holding === SEEDS
      ? 'throwSeeds'
      : player.holding === FISH_FOOD
        ? 'throwFishFood'
        : player.holding === BREAD
          ? 'throwBread'
          : player.holding?.startsWith('stick:')
            ? 'throwStick'
            : player.holding?.startsWith('cat:')
              ? 'putCat'
              : null;

/**
 * Use a thing: right away if it is within reach, otherwise walk over and do it on arrival.
 * Without an `action`, things with one obvious action do it (sit, toggle, pick up, pet);
 * trees and cats are just walked up to (the prompt then offers the choices).
 */
export function interactWith(id: string, action?: ActionId) {
  const thing = thingById(id);
  if (!thing) return;
  picked.id = id;
  if (player.seat === id) {
    standUp();
    return;
  }
  const chosen =
    action ?? (thing.kind === 'tree' || thing.kind === 'cat' ? undefined : ACTIONS[thing.kind][0]);
  // From a bench at the table you can pour without getting up.
  const seatedOk = !player.seat || chosen === 'pourTea';
  if (seatedOk && chosen && inReach(player, thing)) {
    act(id, chosen);
    return;
  }
  // Seated: Player stands up first, then follows this route.
  if (goTo(approachPoint(thing, player)) && chosen) route.onArrive = { id, action: chosen };
}

/** Throw the stick / put the cat down / take a sip. */
export function actOnHeld() {
  const action = heldAction();
  if (action && player.holding) act(player.holding, action);
}

/** Set the drink aside without finishing it. */
export function putDownDrink() {
  if (isDrink(player.holding)) act(player.holding, 'dropCup');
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
  w.__playground = { ...w.__playground, interactWith, actOnHeld, putDownDrink };
}
