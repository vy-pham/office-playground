import { FISH, type FishSpec, POND_WATER } from '@playground/shared';
import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import type { Group, Mesh, MeshBasicMaterial } from 'three';
import { nowSeconds } from './fx';
import { feedStarted, usePresence } from './presence';
import { Flat } from './props/Scenery';

/**
 * Fish in the lotus pond. Each one follows a smooth path computed from the wall clock, so
 * every screen shows the same fish in (nearly) the same place without any network
 * traffic. Food thrown on the water (a server event everyone receives) draws them in.
 */

const SURFACE = 0.235;
const CENTRE = {
  x: (POND_WATER.minX + POND_WATER.maxX) / 2,
  z: (POND_WATER.minZ + POND_WATER.maxZ) / 2,
};
const HALF = {
  x: (POND_WATER.maxX - POND_WATER.minX) / 2 - 0.6,
  z: (POND_WATER.maxZ - POND_WATER.minZ) / 2 - 0.6,
};

const SPECIES = {
  koi: { body: '#f4efe6', patch: '#e8742c', speed: 1, delay: 0.8, surfaceEvery: 16 },
  red: { body: '#d6452e', patch: '#f4efe6', speed: 1.1, delay: 0.6, surfaceEvery: 14 },
  gold: { body: '#e9b949', patch: '#f6dc8a', speed: 1, delay: 0.7, surfaceEvery: 18 },
  goldfish: { body: '#f08a24', patch: '#ffc06a', speed: 1.7, delay: 0.2, surfaceEvery: 11 },
  carp: { body: '#2d2f33', patch: '#5b4a33', speed: 0.7, delay: 3, surfaceEvery: 45 },
} as const;

/** Wall-clock seconds: the same on every screen (give or take clock drift). */
const shared = () => Date.now() / 1000;

/** Where a fish idles at time `t`: a lazy figure-of-eight around the pond. */
function wander(f: FishSpec, t: number) {
  const s = f.seed;
  const u = t * SPECIES[f.species].speed;
  const ax = 0.06 + 0.017 * (s % 3);
  const az = 0.08 + 0.013 * (s % 4);
  return {
    x:
      CENTRE.x +
      HALF.x * (0.75 * Math.sin(u * ax + s * 1.3) + 0.25 * Math.sin(u * ax * 2.7 + s * 0.7)),
    z: CENTRE.z + HALF.z * (0.75 * Math.sin(u * az + s * 2.1) + 0.25 * Math.cos(u * az * 3.1 + s)),
  };
}

// ── Ripples (shared pool) ─────────────────────────────────────────────────────

const RIPPLES = 18;
const RIPPLE_SECONDS = 1.5;
const ripples = Array.from({ length: RIPPLES }, () => ({ x: 0, z: 0, start: -99, size: 1 }));
let nextRipple = 0;

function ripple(x: number, z: number, size = 1) {
  const r = ripples[nextRipple % RIPPLES];
  nextRipple += 1;
  if (r) Object.assign(r, { x, z, start: nowSeconds(), size });
}

export function PondLife() {
  const feeds = usePresence((s) => s.feeds).filter((f) => f.kind === 'fish');
  return (
    <>
      {FISH.map((f) => (
        <Fish key={f.id} spec={f} />
      ))}
      {feeds.map((f) => (
        <FishFood key={f.id} id={f.id} x={f.x} z={f.z} />
      ))}
      <Ripples />
    </>
  );
}

function Ripples() {
  const meshes = useRef<Array<Mesh | null>>([]);
  useFrame(() => {
    const now = nowSeconds();
    ripples.forEach((r, i) => {
      const m = meshes.current[i];
      if (!m) return;
      const e = (now - r.start) / RIPPLE_SECONDS;
      m.visible = e >= 0 && e < 1;
      if (!m.visible) return;
      const scale = (0.15 + e * 0.75) * r.size;
      m.position.set(r.x, SURFACE + 0.012, r.z);
      m.scale.set(scale, scale, scale);
      (m.material as MeshBasicMaterial).opacity = 0.55 * (1 - e);
    });
  });
  return (
    <>
      {ripples.map((_, i) => (
        <mesh
          // biome-ignore lint/suspicious/noArrayIndexKey: a fixed pool
          key={i}
          rotation={[-Math.PI / 2, 0, 0]}
          visible={false}
          ref={(m) => {
            meshes.current[i] = m;
          }}
        >
          <ringGeometry args={[0.85, 1, 24]} />
          <meshBasicMaterial color="#e9f3ee" transparent opacity={0.5} depthWrite={false} />
        </mesh>
      ))}
    </>
  );
}

// ── A fish ────────────────────────────────────────────────────────────────────

function Fish({ spec }: { spec: FishSpec }) {
  const look = SPECIES[spec.species];
  const root = useRef<Group>(null);
  const tail = useRef<Group>(null);
  const state = useRef({ x: 0, z: 0, facing: 0, pull: 0, surfaced: -1, nibbled: -1, ready: false });
  const fancy = spec.species === 'goldfish';

  useFrame((_, delta) => {
    const g = root.current;
    if (!g) return;
    const dt = Math.min(delta, 0.1);
    const t = shared();
    const s = state.current;
    const idle = wander(spec, t);

    // Food on the water nearby? Swim over and circle it (the carp is shy and comes last).
    const now = nowSeconds();
    const feeds = usePresence.getState().feeds.filter((f) => f.kind === 'fish');
    const food = feeds.at(-1);
    const age = food ? now - (feedStarted.get(food.id) ?? now) : 0;
    const wantsFood = !!food && age > look.delay;
    s.pull = Math.min(1, Math.max(0, s.pull + (wantsFood ? 0.4 : -0.3) * dt));
    const k = s.pull * s.pull * (3 - 2 * s.pull);
    let tx = idle.x;
    let tz = idle.z;
    if (food && k > 0) {
      const dir = spec.seed % 2 === 0 ? 1 : -1;
      const angle = spec.seed * 1.7 + t * 0.7 * dir;
      const r = 0.25 + 0.12 * (spec.seed % 3);
      tx = idle.x + (food.x + Math.cos(angle) * r - idle.x) * k;
      tz = idle.z + (food.z + Math.sin(angle) * r - idle.z) * k;
    }

    if (!s.ready) {
      Object.assign(s, { x: tx, z: tz, ready: true });
    }
    // Swim towards the target (not teleport), turning to face where it goes.
    const px = s.x;
    const pz = s.z;
    const follow = 1 - Math.exp(-dt * 3);
    s.x += (tx - s.x) * follow;
    s.z += (tz - s.z) * follow;
    const vx = (s.x - px) / Math.max(dt, 1e-3);
    const vz = (s.z - pz) / Math.max(dt, 1e-3);
    const speed = Math.hypot(vx, vz);
    if (speed > 0.02) {
      const want = Math.atan2(vx, vz);
      s.facing +=
        Math.atan2(Math.sin(want - s.facing), Math.cos(want - s.facing)) * Math.min(1, dt * 4);
    }

    // Depth: cruising below; now and then a slow rise to the surface (a ripple when it
    // breaks it); while feeding, quick nibbles at the food.
    let y = (spec.species === 'carp' ? 0.07 : 0.11) + 0.035 * Math.sin(t * 0.4 + spec.seed);
    let tilt = 0;
    const period = look.surfaceEvery + ((spec.seed * 5.3) % 9);
    const phase = t + spec.seed * 3.1;
    const cycle = Math.floor(phase / period);
    const e = phase - cycle * period;
    const window = 1.8;
    if (e < window && k < 0.5) {
      const up = Math.sin((e / window) * Math.PI);
      y += (SURFACE - 0.03 - y) * up;
      tilt = -0.35 * up;
      if (e > window / 2 && s.surfaced !== cycle) {
        s.surfaced = cycle;
        ripple(
          s.x + Math.sin(s.facing) * spec.size * 0.4,
          s.z + Math.cos(s.facing) * spec.size * 0.4,
          0.7,
        );
      }
    }
    if (k > 0.5) {
      const nibble = Math.max(0, Math.sin(t * 5 + spec.seed * 2)) ** 3;
      y += (SURFACE - 0.035 - y) * (0.6 + 0.4 * nibble) * k;
      tilt = -0.3 * nibble * k;
      const bite = Math.floor((t + spec.seed) / 1.4);
      if (nibble > 0.9 && s.nibbled !== bite) {
        s.nibbled = bite;
        ripple(
          s.x + Math.sin(s.facing) * spec.size * 0.45,
          s.z + Math.cos(s.facing) * spec.size * 0.45,
          0.45,
        );
      }
    }

    g.position.set(s.x, y, s.z);
    g.rotation.set(tilt, s.facing, 0);
    if (tail.current) {
      const beat = 4 + Math.min(speed, 1.5) * 8;
      tail.current.rotation.y = Math.sin(t * beat + spec.seed) * (fancy ? 0.5 : 0.35);
    }
  });

  const L = spec.size;
  return (
    <group ref={root}>
      <group scale={[L, L, L]}>
        <mesh scale={[0.34, 0.3, 1]}>
          <sphereGeometry args={[0.5, 10, 8]} />
          <Flat color={look.body} />
        </mesh>
        {/* Colour patches on the back. */}
        <mesh position={[0.02, 0.06, 0.12]} scale={[0.26, 0.2, 0.36]}>
          <sphereGeometry args={[0.5, 8, 6]} />
          <Flat color={look.patch} />
        </mesh>
        <mesh position={[-0.03, 0.05, -0.18]} scale={[0.22, 0.18, 0.26]}>
          <sphereGeometry args={[0.5, 8, 6]} />
          <Flat color={look.patch} />
        </mesh>
        {[-1, 1].map((side) => (
          <group key={side}>
            <mesh position={[side * 0.13, 0.04, 0.33]}>
              <sphereGeometry args={[0.035, 6, 4]} />
              <Flat color="#141414" />
            </mesh>
            <mesh
              position={[side * 0.17, -0.06, 0.12]}
              rotation={[0, side * 0.6, side * 0.5]}
              scale={[0.6, 0.08, 1]}
            >
              <coneGeometry args={[0.1, 0.22, 3]} />
              <Flat color={look.body} />
            </mesh>
          </group>
        ))}
        <mesh position={[0, 0.17, -0.02]} rotation={[-0.5, 0, 0]} scale={[0.06, 1, 1]}>
          <coneGeometry args={[0.12, 0.2, 3]} />
          <Flat color={look.patch} />
        </mesh>
        <group ref={tail} position={[0, 0, -0.46]}>
          <mesh
            position={[0, 0, -0.14 * (fancy ? 1.5 : 1)]}
            rotation={[-Math.PI / 2, 0, 0]}
            scale={[fancy ? 2.2 : 1.6, 0.12, fancy ? 1.6 : 1.1]}
          >
            <coneGeometry args={[0.12, 0.28, 4]} />
            <Flat color={fancy ? look.patch : look.body} />
          </mesh>
        </group>
      </group>
    </group>
  );
}

// ── Food on the water ─────────────────────────────────────────────────────────

const PELLETS = 22;
const FOOD_SECONDS = 20;

/** Pellets floating where the food landed, bobbing and getting fewer as they are eaten. */
function FishFood({ id, x, z }: { id: string; x: number; z: number }) {
  const meshes = useRef<Array<Mesh | null>>([]);
  const splashed = useRef(false);
  const spots = useMemo(
    () =>
      Array.from({ length: PELLETS }, (_, i) => {
        const a = i * 2.399;
        const r = 0.05 + Math.sqrt(i / PELLETS) * 0.45;
        return { x: Math.cos(a) * r, z: Math.sin(a) * r, phase: i * 0.7 };
      }),
    [],
  );
  useFrame(() => {
    const age = nowSeconds() - (feedStarted.get(id) ?? nowSeconds());
    if (!splashed.current) {
      splashed.current = true;
      ripple(x, z, 1.2);
      ripple(x + 0.3, z - 0.2, 0.8);
      ripple(x - 0.25, z + 0.2, 0.7);
    }
    // Eaten bit by bit after the fish arrive.
    const left = Math.max(0, Math.min(1, 1 - (age - 2) / (FOOD_SECONDS - 3)));
    spots.forEach((p, i) => {
      const m = meshes.current[i];
      if (!m) return;
      m.visible = i < Math.ceil(PELLETS * left);
      m.position.set(
        x + p.x + Math.sin(age * 0.6 + p.phase) * 0.03,
        SURFACE + 0.012 + Math.sin(age * 2 + p.phase) * 0.004,
        z + p.z + Math.cos(age * 0.5 + p.phase) * 0.03,
      );
    });
  });
  return (
    <>
      {spots.map((p, i) => (
        <mesh
          key={`${p.x},${p.z}`}
          ref={(m) => {
            meshes.current[i] = m;
          }}
        >
          <sphereGeometry args={[0.032, 5, 4]} />
          <Flat color={i % 3 === 0 ? '#a8673a' : '#c98a4a'} />
        </mesh>
      ))}
    </>
  );
}
