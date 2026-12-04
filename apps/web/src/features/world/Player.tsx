import {
  type Character,
  COURTYARD,
  COURTYARD_SPAWN,
  moveCircle,
  nearbyGate,
  PLAYER_RADIUS,
  type Vec2,
} from '@playground/shared';
import { useFrame } from '@react-three/fiber';
import { useEffect, useRef } from 'react';
import type { Group, Mesh } from 'three';
import { CharacterModel, type CharacterMotion } from '../character/CharacterModel';
import { camera, cancelRoute, goTo, player, readMove, route, useWorldUi } from './input';
import { setAnchor } from './labels';
import { reportPose } from './presence';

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
    cancelRoute();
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
      cancelRoute();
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

/** The local player's character: reads input, moves with collisions, faces where it goes. */
export function Player({ character }: { character: Character }) {
  const group = useRef<Group>(null);
  const motion = useRef<CharacterMotion>({ speed: 0 });
  const state = useRef({
    x: COURTYARD_SPAWN.x as number,
    z: COURTYARD_SPAWN.z as number,
    vx: 0,
    vz: 0,
    facing: COURTYARD_SPAWN.facing as number,
  });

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
      // Clicked somewhere before the server placed us: plan again from the new spot.
      const target = route.target;
      if (!target || !goTo(target)) cancelRoute();
    }
    const move = readMove();

    // Camera-relative input → world direction.
    const cos = Math.cos(camera.yaw);
    const sin = Math.sin(camera.yaw);
    let wx = move.x * cos + move.z * sin;
    let wz = -move.x * sin + move.z * cos;
    let top = move.run ? RUN_SPEED : WALK_SPEED;

    if (Math.hypot(wx, wz) > 0.1) {
      // Keys or the stick take over from a click-to-move route.
      if (route.target) cancelRoute();
    } else if (route.target) {
      const steer = followRoute(s, dt);
      wx = steer.x;
      wz = steer.z;
      top = steer.run ? RUN_SPEED : WALK_SPEED;
    }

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
      COURTYARD,
    );
    const moved = Math.hypot(next.x - s.x, next.z - s.z);
    s.x = next.x;
    s.z = next.z;
    player.x = s.x;
    player.z = s.z;
    player.facing = s.facing;
    setAnchor('self', s.x, 2.1, s.z);
    // Speed actually achieved (zero when pushing against a wall), drives the walk cycle.
    motion.current.speed = dt > 0 ? moved / dt : 0;

    if (Math.hypot(wx, wz) > 0.1) {
      const target = Math.atan2(wx, wz);
      let diff = target - s.facing;
      diff = Math.atan2(Math.sin(diff), Math.cos(diff));
      s.facing += diff * Math.min(1, dt * TURN);
    }

    if (group.current) {
      group.current.position.set(s.x, 0, s.z);
      group.current.rotation.y = s.facing;
    }
    reportPose(s.x, s.z, s.facing, motion.current.speed, performance.now());

    const gate = nearbyGate(s);
    if (gate !== useWorldUi.getState().nearGate) useWorldUi.setState({ nearGate: gate });
  });

  return (
    <group ref={group} position={[COURTYARD_SPAWN.x, 0, COURTYARD_SPAWN.z]}>
      <CharacterModel character={character} motion={motion} />
    </group>
  );
}
