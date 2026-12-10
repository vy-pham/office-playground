import {
  AREA_WORLDS,
  BREAD,
  type Character,
  exitAt,
  FISH_FOOD,
  FISH_INFO,
  interactableById,
  isDrink,
  moveCircle,
  nearbyGate,
  PLAYER_RADIUS,
  SEEDS,
  type Vec2,
} from '@playground/shared';
import { useFrame } from '@react-three/fiber';
import { useEffect, useRef } from 'react';
import type { Group, Mesh } from 'three';
import { useSession } from '../../stores/session';
import { CharacterModel, type CharacterMotion } from '../character/CharacterModel';
import { EMOTE_SECONDS } from '../character/poses';
import { bodyPose, easeBody } from './body';
import { nowSeconds } from './fx';
import { camera, cancelRoute, goTo, player, readMove, route, useWorldUi } from './input';
import { arrive, focusAt } from './interact';
import { setAnchor } from './labels';
import { reportPose, standUp, travel, usePresence } from './presence';
import { SwimRipple } from './props/Spa';
import { setRendered } from './rendered';

const WALK_SPEED = 3.2;
const RUN_SPEED = 6;
/** How quickly velocity follows input (1/s): snappy but not instant. */
const ACCEL = 12;
const TURN = 12;

/** Waypoint counts as reached within this distance; the final one a little tighter. */
const WAYPOINT_REACHED = 0.3;
const ARRIVED = 0.12;
/** Long routes are run, short ones walked. */
const RUN_IF_FURTHER_THAN = 12;
/** Give up on a route if the character makes no headway for this long (s). */
const STUCK_AFTER = 0.8;

/** Closest the character has come to the current target, and for how long it has not improved. */
const progress = { target: null as unknown, best: Number.POSITIVE_INFINITY, since: 0 };

/** Ends the route and does whatever was clicked, if anything. */
function finishRoute(s: Vec2) {
  const then = route.onArrive;
  cancelRoute();
  arrive(then, s);
}

/** Direction (unit vector, or zero when done) towards the next click-to-move waypoint. */
function followRoute(s: { x: number; z: number }, dt: number) {
  if (progress.target !== route.target) {
    progress.target = route.target;
    progress.best = Number.POSITIVE_INFINITY;
    progress.since = 0;
  }
  let wp = route.points[route.index];
  while (wp) {
    const last = route.index === route.points.length - 1;
    const d = Math.hypot(wp.x - s.x, wp.z - s.z);
    if (d > (last ? ARRIVED : WAYPOINT_REACHED)) break;
    route.index += 1;
    wp = route.points[route.index];
  }
  if (!wp || !route.target) {
    finishRoute(s);
    return { x: 0, z: 0, run: false };
  }

  // Distance still to walk along the route (not as the crow flies: detours around the
  // pond move away from the target for a while, and that is not being stuck).
  let left = Math.hypot(wp.x - s.x, wp.z - s.z);
  for (let i = route.index + 1; i < route.points.length; i++) {
    const a = route.points[i - 1] as Vec2;
    const b = route.points[i] as Vec2;
    left += Math.hypot(b.x - a.x, b.z - a.z);
  }
  if (left < progress.best - 0.05) {
    progress.best = left;
    progress.since = 0;
  } else {
    progress.since += dt;
    if (progress.since > STUCK_AFTER) {
      finishRoute(s);
      return { x: 0, z: 0, run: false };
    }
  }

  const dx = wp.x - s.x;
  const dz = wp.z - s.z;
  const d = Math.hypot(dx, dz);
  // Ease off over the last metre so it stops on the spot instead of overshooting.
  const ease = route.index === route.points.length - 1 ? Math.min(1, d / 1) : 1;
  return { x: (dx / d) * ease, z: (dz / d) * ease, run: left > RUN_IF_FURTHER_THAN };
}

/** What kind of thing is in the hands, for the character's pose. */
export const carryOf = (holding: string | null) =>
  isDrink(holding)
    ? holding
    : holding === SEEDS
      ? 'seeds'
      : holding === FISH_FOOD
        ? 'fishfood'
        : holding === BREAD
          ? 'bread'
          : holding?.startsWith('stick:')
            ? 'stick'
            : holding?.startsWith('cat:')
              ? 'cat'
              : null;

const turnTowards = (from: number, to: number, k: number) => {
  const diff = Math.atan2(Math.sin(to - from), Math.cos(to - from));
  return from + diff * k;
};

/**
 * The local player's character: reads input, moves with collisions, faces where it goes,
 * sits on benches and plays actions the server confirmed.
 */
export function Player({ character }: { character: Character }) {
  const group = useRef<Group>(null);
  const motion = useRef<CharacterMotion>({ speed: 0 });
  const inner = useRef<Group>(null);
  const swimming = useRef(false);
  const state = useRef({ x: player.x, z: player.z, vx: 0, vz: 0, facing: player.facing });

  // castShadow does not inherit: switch it on for every mesh of the (re)built character.
  // biome-ignore lint/correctness/useExhaustiveDependencies: rerun when the look changes
  useEffect(() => {
    group.current?.traverse((o) => {
      if ((o as Mesh).isMesh) o.castShadow = true;
    });
  }, [character]);

  useFrame((_, rawDelta) => {
    // Long frames (tab switch) would teleport; cap the step.
    const dt = Math.min(rawDelta, 0.1);
    const s = state.current;
    if (player.teleport) {
      Object.assign(s, player.teleport, { vx: 0, vz: 0 });
      player.teleport = null;
      player.x = s.x;
      player.z = s.z;
      // Clicked somewhere before the server placed us (or while seated): plan again from
      // the new spot, keeping what to do on arrival.
      const target = route.target;
      const then = route.onArrive;
      if (player.seat || !target || !goTo(target)) cancelRoute();
      else route.onArrive = then;
    }
    const move = readMove();
    // Going through a gate: stand still until the next area is ready.
    const travelling = !!usePresence.getState().travelling;
    if (travelling) {
      move.x = 0;
      move.z = 0;
      if (route.target) cancelRoute();
    }

    // Camera-relative input → world direction.
    const cos = Math.cos(camera.yaw);
    const sin = Math.sin(camera.yaw);
    let wx = move.x * cos + move.z * sin;
    let wz = -move.x * sin + move.z * cos;
    let top = move.run ? RUN_SPEED : WALK_SPEED;
    const wantsToMove = Math.hypot(wx, wz) > 0.1;

    if (player.seat) {
      // Seated: stay on the bench. Walking or clicking somewhere gets up first.
      if (wantsToMove || route.target) standUp();
      wx = 0;
      wz = 0;
      s.vx = 0;
      s.vz = 0;
    } else if (wantsToMove) {
      // Keys or the stick take over from a click-to-move route.
      if (route.target) cancelRoute();
    } else if (route.target) {
      const steer = followRoute(s, dt);
      wx = steer.x;
      wz = steer.z;
      top = steer.run ? RUN_SPEED : WALK_SPEED;
    }
    const moving = Math.hypot(wx, wz) > 0.1;

    let moved = 0;
    if (!player.seat) {
      const k = Math.min(1, dt * ACCEL);
      s.vx += (wx * top - s.vx) * k;
      s.vz += (wz * top - s.vz) * k;
      if (Math.abs(s.vx) < 0.01 && Math.abs(s.vz) < 0.01) {
        s.vx = 0;
        s.vz = 0;
      }
      const next = moveCircle(
        { x: s.x, z: s.z },
        { x: s.vx * dt, z: s.vz * dt },
        PLAYER_RADIUS,
        AREA_WORLDS[player.area],
      );
      moved = Math.hypot(next.x - s.x, next.z - s.z);
      s.x = next.x;
      s.z = next.z;
    }
    player.x = s.x;
    player.z = s.z;
    const body = bodyPose(player.area, player.seat, s);
    easeBody(inner.current, body, dt);
    swimming.current = body.wet && !player.seat;
    setAnchor('self', s.x, body.label, s.z);
    // Speed actually achieved (zero when pushing against a wall), drives the walk cycle.
    motion.current.speed = dt > 0 ? moved / dt : 0;

    // Moving cancels an action in progress; otherwise it plays out.
    if (moving) {
      player.emote = null;
      player.faceTo = null;
    }
    const emote = player.emote;
    if (emote && nowSeconds() - emote.start > EMOTE_SECONDS[emote.kind]) player.emote = null;
    motion.current.action = player.emote;
    motion.current.sitting = body.sitting;
    motion.current.sleeping = body.sleeping;
    motion.current.carry = carryOf(player.holding);
    motion.current.dripping = !!player.cup && Date.now() < player.cup.readyAt;
    motion.current.fishing = !!player.fishing;
    motion.current.bite = !!player.fishing && Date.now() >= player.fishing.biteAt;
    motion.current.fishColor = player.fish ? FISH_INFO[player.fish.species].color : null;
    motion.current.mood =
      body.wet || body.lying
        ? null
        : usePresence.getState().selfAway
          ? 'away'
          : (useSession.getState().user?.status.kind ?? null);

    if (moving) {
      s.facing = turnTowards(s.facing, Math.atan2(wx, wz), Math.min(1, dt * TURN));
    } else if (player.faceTo !== null) {
      s.facing = turnTowards(s.facing, player.faceTo, Math.min(1, dt * TURN));
      if (
        Math.abs(
          Math.atan2(Math.sin(player.faceTo - s.facing), Math.cos(player.faceTo - s.facing)),
        ) < 0.01
      )
        player.faceTo = null;
    }
    player.facing = s.facing;
    setRendered(usePresence.getState().selfId, s.x, s.z, s.facing);

    if (group.current) {
      group.current.position.set(s.x, 0, s.z);
      group.current.rotation.y = s.facing;
    }
    if (!player.seat) reportPose(s.x, s.z, s.facing, motion.current.speed, performance.now());

    // Walked into an open gate: on to the next area.
    if (!travelling && !player.seat && !player.teleport) {
      const exit = exitAt(player.area, s);
      if (exit) travel(exit.to);
    }

    const ui = useWorldUi.getState();
    const gate = nearbyGate(s, 3, player.area);
    // Hands full: the prompt is about what you hold (throw it, put it down).
    const near = player.seat ? interactableById(player.seat) : player.holding ? null : focusAt(s);
    const focus = near ? { id: near.id, kind: near.kind } : null;
    if (
      gate !== ui.nearGate ||
      focus?.id !== ui.focus?.id ||
      ui.seated !== !!player.seat ||
      ui.holding !== player.holding
    ) {
      useWorldUi.setState({
        nearGate: gate,
        focus,
        seated: !!player.seat,
        holding: player.holding,
      });
    }
  });

  return (
    <group ref={group} position={[player.x, 0, player.z]}>
      <group ref={inner}>
        <CharacterModel character={character} motion={motion} />
      </group>
      <SwimRipple on={swimming} />
    </group>
  );
}
