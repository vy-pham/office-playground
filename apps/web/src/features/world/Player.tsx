import {
  type Character,
  COURTYARD,
  COURTYARD_SPAWN,
  moveCircle,
  nearbyGate,
  PLAYER_RADIUS,
} from '@playground/shared';
import { useFrame } from '@react-three/fiber';
import { useEffect, useRef } from 'react';
import type { Group, Mesh } from 'three';
import { CharacterModel, type CharacterMotion } from '../character/CharacterModel';
import { camera, player, readMove, useWorldUi } from './input';
import { setAnchor } from './labels';

const WALK_SPEED = 3.2;
const RUN_SPEED = 6;
/** How quickly velocity follows input (1/s): snappy but not instant. */
const ACCEL = 12;
const TURN = 12;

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
    const move = readMove();

    // Camera-relative input → world direction.
    const cos = Math.cos(camera.yaw);
    const sin = Math.sin(camera.yaw);
    const wx = move.x * cos + move.z * sin;
    const wz = -move.x * sin + move.z * cos;
    const top = move.run ? RUN_SPEED : WALK_SPEED;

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

    const gate = nearbyGate(s);
    if (gate !== useWorldUi.getState().nearGate) useWorldUi.setState({ nearGate: gate });
  });

  return (
    <group ref={group} position={[COURTYARD_SPAWN.x, 0, COURTYARD_SPAWN.z]}>
      <CharacterModel character={character} motion={motion} />
    </group>
  );
}
