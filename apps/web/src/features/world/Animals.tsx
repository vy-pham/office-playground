import { type AnimalSpec, type AreaId, animalsIn, type StickView } from '@playground/shared';
import { useFrame } from '@react-three/fiber';
import { type RefObject, useEffect, useRef } from 'react';
import type { Group, Mesh } from 'three';
import { nowSeconds } from './fx';
import { type AnimalTarget, animals, feedStarted, thrownSticks, usePresence } from './presence';
import { Flat } from './props/Scenery';
import { rendered } from './rendered';

/**
 * The animals of the area we are in (and sticks, seed and bread). The server says where
 * each animal is and what it is doing ten times a second; here they are eased between
 * updates and animated.
 */
export function Animals({ area }: { area: AreaId }) {
  return (
    <>
      {animalsIn(area).map((spec) =>
        spec.kind === 'dog' ? (
          <Dog key={spec.id} spec={spec} />
        ) : spec.kind === 'cat' ? (
          <Cat key={spec.id} spec={spec} />
        ) : spec.kind === 'duck' ? (
          <Duck key={spec.id} spec={spec} />
        ) : (
          <Bird key={spec.id} spec={spec} />
        ),
      )}
      <Sticks />
      <Seeds />
      <Bread />
    </>
  );
}

// ── Shared motion ──────────────────────────────────────────────────────────────

interface Shown {
  x: number;
  y: number;
  z: number;
  facing: number;
  /** Ground speed actually shown (m/s), drives the leg cycle. */
  speed: number;
}

/** Eases what is drawn towards the server's target; jumps if it is far behind. */
function ease(ref: RefObject<Shown | null>, t: AnimalTarget, dt: number, rate = 10): Shown {
  let s = ref.current;
  if (!s || Math.hypot(t.x - s.x, t.z - s.z) > 6) {
    s = { x: t.x, y: t.y, z: t.z, facing: t.facing, speed: 0 };
    ref.current = s;
    return s;
  }
  const k = 1 - Math.exp(-dt * rate);
  const px = s.x;
  const pz = s.z;
  s.x += (t.x - s.x) * k;
  s.y += (t.y - s.y) * k;
  s.z += (t.z - s.z) * k;
  s.facing += Math.atan2(Math.sin(t.facing - s.facing), Math.cos(t.facing - s.facing)) * k;
  const instant = dt > 0 ? Math.hypot(s.x - px, s.z - pz) / dt : 0;
  s.speed += (instant - s.speed) * Math.min(1, dt * 8);
  return s;
}

/** Blends `current` towards 0/1 so poses change smoothly. */
const towards = (current: number, on: boolean, dt: number, rate = 8) =>
  current + ((on ? 1 : 0) - current) * Math.min(1, dt * rate);

function useShadows(root: RefObject<Group | null>) {
  useEffect(() => {
    root.current?.traverse((o) => {
      if ((o as Mesh).isMesh) o.castShadow = true;
    });
  }, [root]);
}

// ── Dog ───────────────────────────────────────────────────────────────────────

const DOG_COLOURS = [
  { coat: '#d58a4c', light: '#f3e6d2' },
  { coat: '#efe9df', light: '#ffffff' },
];

function Dog({ spec }: { spec: AnimalSpec }) {
  const colours = (DOG_COLOURS[spec.variant % DOG_COLOURS.length] ??
    DOG_COLOURS[0]) as (typeof DOG_COLOURS)[number];
  const root = useRef<Group>(null);
  const torso = useRef<Group>(null);
  const head = useRef<Group>(null);
  const tail = useRef<Group>(null);
  const legs = useRef<Array<Group | null>>([]);
  const shown = useRef<Shown | null>(null);
  const pose = useRef({ phase: 0, sit: 0 });
  const holdsStick = usePresence((s) => s.sticks.some((st) => st.heldBy === spec.id));
  useShadows(root);

  useFrame(({ clock }, delta) => {
    const target = animals.get(spec.id);
    if (!target || !root.current) return;
    const dt = Math.min(delta, 0.1);
    const s = ease(shown, target, dt);
    const t = clock.elapsedTime;
    const p = pose.current;
    const sitting = target.state === 'sit' || target.state === 'happy';
    p.sit = towards(p.sit, sitting, dt);
    p.phase += dt * (4 + s.speed * 3.2);
    const stride = Math.min(1, s.speed / 2) * (1 - p.sit);
    const swing = Math.sin(p.phase) * 0.7 * stride;

    const happy = target.state === 'happy';
    root.current.position.set(s.x, happy ? Math.abs(Math.sin(t * 9)) * 0.05 : 0, s.z);
    root.current.rotation.y = s.facing;
    if (torso.current) {
      torso.current.rotation.x = -0.5 * p.sit;
      torso.current.position.y = 0.3 - 0.1 * p.sit + Math.abs(Math.sin(p.phase)) * 0.03 * stride;
    }
    const [fl, fr, bl, br] = legs.current;
    if (fl) fl.rotation.x = swing + 0.5 * p.sit;
    if (fr) fr.rotation.x = -swing + 0.5 * p.sit;
    if (bl) bl.rotation.x = -swing - 1.3 * p.sit;
    if (br) br.rotation.x = swing - 1.3 * p.sit;
    if (tail.current) {
      const wag = happy ? 0.8 : s.speed > 0.3 ? 0.45 : 0.25;
      const rate = happy ? 22 : s.speed > 0.3 ? 9 : 4;
      tail.current.rotation.z = Math.sin(t * rate) * wag;
    }
    if (head.current) {
      head.current.rotation.x = 0.5 * p.sit * 0.6;
      head.current.rotation.z = happy ? Math.sin(t * 4) * 0.15 : 0;
    }
  });

  const leg = (i: number, x: number, z: number) => (
    <group
      key={i}
      position={[x, 0, z]}
      ref={(g) => {
        legs.current[i] = g;
      }}
    >
      <mesh position={[0, -0.14, 0]}>
        <cylinderGeometry args={[0.045, 0.04, 0.3, 6]} />
        <Flat color={colours.coat} />
      </mesh>
      <mesh position={[0, -0.28, 0.02]}>
        <boxGeometry args={[0.08, 0.04, 0.1]} />
        <Flat color={colours.light} />
      </mesh>
    </group>
  );

  return (
    <group ref={root} userData={{ interactable: spec.id }}>
      {/* Back legs hang from the hips; the torso pivots there so the dog can sit. */}
      <group position={[0, 0.3, -0.18]}>
        {leg(2, -0.1, 0)}
        {leg(3, 0.1, 0)}
      </group>
      <group ref={torso} position={[0, 0.3, -0.18]}>
        <mesh position={[0, 0.13, 0.22]}>
          <boxGeometry args={[0.3, 0.26, 0.56]} />
          <Flat color={colours.coat} />
        </mesh>
        <mesh position={[0, 0.05, 0.3]}>
          <boxGeometry args={[0.24, 0.1, 0.4]} />
          <Flat color={colours.light} />
        </mesh>
        {leg(0, -0.1, 0.42)}
        {leg(1, 0.1, 0.42)}
        <group ref={head} position={[0, 0.32, 0.54]}>
          <mesh>
            <boxGeometry args={[0.26, 0.24, 0.26]} />
            <Flat color={colours.coat} />
          </mesh>
          <mesh position={[0, -0.05, 0.17]}>
            <boxGeometry args={[0.15, 0.11, 0.14]} />
            <Flat color={colours.light} />
          </mesh>
          <mesh position={[0, -0.01, 0.245]}>
            <sphereGeometry args={[0.028, 6, 5]} />
            <Flat color="#2b211c" />
          </mesh>
          {[-1, 1].map((side) => (
            <group key={side}>
              <mesh position={[side * 0.07, 0.04, 0.131]}>
                <sphereGeometry args={[0.022, 6, 5]} />
                <Flat color="#2b211c" />
              </mesh>
              <mesh position={[side * 0.08, 0.16, -0.02]} rotation={[0, 0, side * -0.25]}>
                <coneGeometry args={[0.055, 0.12, 4]} />
                <Flat color={colours.coat} />
              </mesh>
            </group>
          ))}
          {holdsStick && (
            <mesh position={[0, -0.09, 0.22]} rotation={[0, 0, Math.PI / 2]}>
              <cylinderGeometry args={[0.022, 0.026, 0.62, 5]} />
              <Flat color="#7a5533" />
            </mesh>
          )}
        </group>
        <group ref={tail} position={[0, 0.24, -0.04]}>
          <mesh position={[0, 0.09, -0.04]} rotation={[-0.7, 0, 0]}>
            <cylinderGeometry args={[0.035, 0.05, 0.22, 6]} />
            <Flat color={colours.coat} />
          </mesh>
          <mesh position={[0, 0.2, -0.02]}>
            <sphereGeometry args={[0.045, 6, 5]} />
            <Flat color={colours.light} />
          </mesh>
        </group>
      </group>
    </group>
  );
}

// ── Cat ───────────────────────────────────────────────────────────────────────

const CAT_COLOURS = [
  { coat: '#2f2a27', eyes: '#e8d04a' },
  { coat: '#e39a52', eyes: '#5f8f3a' },
  // The tea house cat: cream, with amber eyes.
  { coat: '#efe4d0', eyes: '#c98a2a' },
];

function Cat({ spec }: { spec: AnimalSpec }) {
  const colours = (CAT_COLOURS[spec.variant % CAT_COLOURS.length] ??
    CAT_COLOURS[0]) as (typeof CAT_COLOURS)[number];
  const root = useRef<Group>(null);
  const body = useRef<Group>(null);
  const tail = useRef<Group>(null);
  const head = useRef<Group>(null);
  const legs = useRef<Array<Group | null>>([]);
  const shown = useRef<Shown | null>(null);
  const pose = useRef({ phase: 0, lie: 0, sit: 0 });
  useShadows(root);

  useFrame(({ clock }, delta) => {
    const target = animals.get(spec.id);
    if (!target || !root.current) return;
    const dt = Math.min(delta, 0.1);
    const t = clock.elapsedTime;
    const p = pose.current;
    const carried = target.state === 'carried';
    p.lie = towards(p.lie, target.state === 'lie', dt, 5);
    p.sit = towards(p.sit, target.state === 'sit', dt, 6);

    let x: number;
    let y: number;
    let z: number;
    let facing: number;
    let speed = 0;
    const carrier = carried ? rendered.get(target.link) : undefined;
    if (carrier) {
      // In the carrier's arms, lying across them.
      x = carrier.x + Math.sin(carrier.facing) * 0.32;
      z = carrier.z + Math.cos(carrier.facing) * 0.32;
      y = 0.5;
      facing = carrier.facing + Math.PI / 2;
      shown.current = null;
    } else {
      const s = ease(shown, target, dt);
      ({ x, y, z, facing, speed } = s);
    }
    p.phase += dt * (5 + speed * 5);
    const stride = Math.min(1, speed / 1.2) * (1 - p.lie) * (1 - p.sit);
    const swing = Math.sin(p.phase) * 0.6 * stride;

    root.current.position.set(x, y, z);
    root.current.rotation.y = facing;
    if (body.current) {
      body.current.position.y = -0.13 * p.lie;
      body.current.rotation.x = -0.45 * p.sit;
    }
    const legScale = carried ? 1 : 1 - 0.8 * p.lie;
    legs.current.forEach((leg, i) => {
      if (!leg) return;
      leg.scale.y = legScale;
      const front = i < 2;
      leg.rotation.x =
        (i % 2 === 0 ? swing : -swing) * (front ? 1 : -1) + (front ? 0.45 * p.sit : 0);
    });
    if (tail.current) {
      // Up and swaying while walking, curled round when lying, hanging when carried.
      tail.current.rotation.x = carried ? -2.7 : -0.9 - 0.7 * p.lie + 0.5 * p.sit;
      tail.current.rotation.y = 1.1 * p.lie + Math.sin(t * 1.5) * 0.25 * (1 - p.lie);
    }
    if (head.current) {
      head.current.position.y = 0.22 - 0.07 * p.lie;
      head.current.rotation.x = 0.25 * p.lie;
    }
  });

  return (
    <group ref={root} userData={{ interactable: spec.id }}>
      <group ref={body} position={[0, 0, 0]}>
        {[
          [-0.06, 0.2],
          [0.06, 0.2],
          [-0.06, -0.14],
          [0.06, -0.14],
        ].map(([lx, lz], i) => (
          <group
            key={`${lx},${lz}`}
            position={[lx as number, 0.18, lz as number]}
            ref={(g) => {
              legs.current[i] = g;
            }}
          >
            <mesh position={[0, -0.09, 0]}>
              <cylinderGeometry args={[0.028, 0.025, 0.18, 5]} />
              <Flat color={colours.coat} />
            </mesh>
          </group>
        ))}
        <mesh position={[0, 0.25, 0.03]}>
          <boxGeometry args={[0.17, 0.16, 0.42]} />
          <Flat color={colours.coat} />
        </mesh>
        <group ref={head} position={[0, 0.22, 0.27]}>
          <group position={[0, 0.1, 0]}>
            <mesh>
              <icosahedronGeometry args={[0.11, 1]} />
              <Flat color={colours.coat} />
            </mesh>
            {[-1, 1].map((side) => (
              <group key={side}>
                <mesh position={[side * 0.06, 0.1, -0.01]} rotation={[0, 0, side * -0.3]}>
                  <coneGeometry args={[0.04, 0.09, 4]} />
                  <Flat color={colours.coat} />
                </mesh>
                <mesh position={[side * 0.045, 0.02, 0.095]}>
                  <sphereGeometry args={[0.019, 6, 5]} />
                  <Flat color={colours.eyes} />
                </mesh>
              </group>
            ))}
            <mesh position={[0, -0.02, 0.108]}>
              <sphereGeometry args={[0.012, 5, 4]} />
              <Flat color="#e7a1a6" />
            </mesh>
          </group>
        </group>
        <group ref={tail} position={[0, 0.3, -0.17]}>
          <mesh position={[0, 0.17, 0]}>
            <cylinderGeometry args={[0.018, 0.024, 0.34, 5]} />
            <Flat color={colours.coat} />
          </mesh>
        </group>
      </group>
    </group>
  );
}

// ── Birds ─────────────────────────────────────────────────────────────────────

const BIRD_COLOURS = [
  { body: '#8a6a4f', belly: '#d9c7a8' },
  { body: '#3e6fb0', belly: '#e4e9f0' },
  { body: '#f1ede4', belly: '#ffffff' },
];

function Bird({ spec }: { spec: AnimalSpec }) {
  const colours = (BIRD_COLOURS[spec.variant % BIRD_COLOURS.length] ??
    BIRD_COLOURS[0]) as (typeof BIRD_COLOURS)[number];
  const root = useRef<Group>(null);
  const head = useRef<Group>(null);
  const wings = useRef<Array<Group | null>>([]);
  const shown = useRef<Shown | null>(null);
  const seed = spec.id.length * 1.7 + spec.variant;
  useShadows(root);

  useFrame(({ clock }, delta) => {
    const target = animals.get(spec.id);
    if (!target || !root.current) return;
    const dt = Math.min(delta, 0.1);
    const s = ease(shown, target, dt, 12);
    const t = clock.elapsedTime + seed;
    const flying = target.state === 'fly';
    root.current.position.set(s.x, s.y, s.z);
    root.current.rotation.y = s.facing;
    root.current.rotation.x = flying ? 0.25 : 0;
    wings.current.forEach((w, i) => {
      if (!w) return;
      const side = i === 0 ? -1 : 1;
      w.rotation.z = flying ? side * (0.2 + Math.sin(t * 30) * 0.9) : side * -0.15;
    });
    if (head.current) {
      if (target.state === 'peck') {
        // Peck, peck… pause.
        const bob = Math.max(0, Math.sin(t * 7)) ** 4;
        head.current.rotation.x = bob * (Math.sin(t * 0.9) > -0.3 ? 1 : 0) * 1.1;
        head.current.rotation.y = 0;
      } else {
        head.current.rotation.x = 0;
        head.current.rotation.y = flying
          ? 0
          : Math.sin(t * 0.8) * 0.7 * (Math.sin(t * 0.37) > 0 ? 1 : 0);
      }
    }
  });

  return (
    <group ref={root}>
      <group scale={1.4}>
        <mesh position={[0, 0.08, 0]} scale={[0.85, 0.8, 1.25]}>
          <sphereGeometry args={[0.07, 8, 6]} />
          <Flat color={colours.body} />
        </mesh>
        <mesh position={[0, 0.065, 0.02]} scale={[0.75, 0.65, 1]}>
          <sphereGeometry args={[0.065, 8, 6]} />
          <Flat color={colours.belly} />
        </mesh>
        <group ref={head} position={[0, 0.14, 0.06]}>
          <mesh>
            <sphereGeometry args={[0.05, 8, 6]} />
            <Flat color={colours.body} />
          </mesh>
          <mesh position={[0, -0.005, 0.055]} rotation={[Math.PI / 2, 0, 0]}>
            <coneGeometry args={[0.016, 0.05, 4]} />
            <Flat color="#e0a234" />
          </mesh>
          {[-1, 1].map((side) => (
            <mesh key={side} position={[side * 0.032, 0.012, 0.035]}>
              <sphereGeometry args={[0.01, 4, 3]} />
              <Flat color="#1d1a18" />
            </mesh>
          ))}
        </group>
        <mesh position={[0, 0.09, -0.1]} rotation={[-0.35, 0, 0]}>
          <boxGeometry args={[0.05, 0.012, 0.09]} />
          <Flat color={colours.body} />
        </mesh>
        {[-1, 1].map((side, i) => (
          <group
            key={side}
            position={[side * 0.05, 0.1, 0]}
            ref={(g) => {
              wings.current[i] = g;
            }}
          >
            <mesh position={[side * 0.06, 0, 0]}>
              <boxGeometry args={[0.12, 0.012, 0.08]} />
              <Flat color={colours.body} />
            </mesh>
          </group>
        ))}
      </group>
    </group>
  );
}

// ── Birdseed ──────────────────────────────────────────────────────────────────

const SEED_GRAINS = Array.from({ length: 26 }, (_, i) => {
  const a = i * 2.399; // golden angle: an even, natural-looking scatter
  const r = 0.12 + Math.sqrt(i / 26) * 0.7;
  return [Math.cos(a) * r, Math.sin(a) * r] as const;
});

/** Seed scattered on the ground: a little spray of grains that lands as it appears. */
function Seeds() {
  const feeds = usePresence((s) => s.feeds);
  return (
    <>
      {feeds
        .filter((f) => f.kind === 'birds')
        .map((f) => (
          <SeedPatch key={f.id} id={f.id} x={f.x} z={f.z} />
        ))}
    </>
  );
}

function SeedPatch({ id, x, z }: { id: string; x: number; z: number }) {
  const group = useRef<Group>(null);
  useFrame(() => {
    const start = feedStarted.get(id) ?? 0;
    const k = Math.min(1, (nowSeconds() - start) / 0.5);
    group.current?.scale.set(0.3 + 0.7 * k, 1, 0.3 + 0.7 * k);
  });
  return (
    <group ref={group} position={[x, 0.02, z]}>
      {SEED_GRAINS.map(([gx, gz]) => (
        <mesh key={`${gx},${gz}`} position={[gx, 0, gz]}>
          <sphereGeometry args={[0.025, 4, 3]} />
          <Flat color={gx > 0 ? '#e6c45a' : '#c9a24a'} />
        </mesh>
      ))}
    </group>
  );
}

// ── Ducks ─────────────────────────────────────────────────────────────────────

/** Water level of the lake (the ducks sit in it). */
const LAKE_SURFACE = 0.05;

const DUCK_COLOURS = [
  // Mother: a white Vietnamese duck with an orange bill.
  { body: '#f4f1ea', wing: '#e2ddd2', bill: '#e8923a', size: 1 },
  // Ducklings: fluffy yellow.
  { body: '#f3d65a', wing: '#e8c443', bill: '#e0a040', size: 0.55 },
];

function Duck({ spec }: { spec: AnimalSpec }) {
  const c = (DUCK_COLOURS[spec.variant % DUCK_COLOURS.length] ??
    DUCK_COLOURS[0]) as (typeof DUCK_COLOURS)[number];
  const root = useRef<Group>(null);
  const head = useRef<Group>(null);
  const tail = useRef<Mesh>(null);
  const shown = useRef<Shown | null>(null);
  const dip = useRef(0);
  const phase = (spec.id.charCodeAt(spec.id.length - 1) % 7) * 0.9;

  useFrame(({ clock }, delta) => {
    const target = animals.get(spec.id);
    if (!target || !root.current) return;
    const dt = Math.min(delta, 0.1);
    const s = ease(shown, target, dt, 6);
    const t = clock.elapsedTime + phase;
    dip.current = towards(dip.current, target.state === 'peck', dt, 6);
    // Bobbing on the water; dabbling tips the tail up.
    root.current.position.set(s.x, LAKE_SURFACE + Math.sin(t * 2.2) * 0.012, s.z);
    root.current.rotation.y = s.facing;
    root.current.rotation.x = 0.35 * dip.current * (0.6 + 0.4 * Math.sin(t * 6));
    if (head.current) head.current.rotation.x = 0.9 * dip.current;
    if (tail.current)
      tail.current.rotation.x = -0.5 + Math.sin(t * 3) * 0.1 * (s.speed > 0.1 ? 1 : 0.3);
  });

  return (
    <group ref={root} scale={c.size}>
      {/* Body, sitting low in the water. */}
      <mesh position={[0, 0.06, 0]} scale={[0.75, 0.6, 1]} castShadow>
        <sphereGeometry args={[0.16, 10, 8]} />
        <Flat color={c.body} />
      </mesh>
      {[-1, 1].map((side) => (
        <mesh key={side} position={[side * 0.1, 0.09, -0.02]} scale={[0.25, 0.45, 0.8]}>
          <sphereGeometry args={[0.13, 8, 6]} />
          <Flat color={c.wing} />
        </mesh>
      ))}
      <mesh ref={tail} position={[0, 0.1, -0.15]}>
        <coneGeometry args={[0.05, 0.1, 5]} />
        <Flat color={c.wing} />
      </mesh>
      <group ref={head} position={[0, 0.14, 0.11]}>
        <mesh position={[0, 0.1, 0.03]}>
          <sphereGeometry args={[0.075, 8, 6]} />
          <Flat color={c.body} />
        </mesh>
        <mesh position={[0, 0.085, 0.12]} scale={[1, 0.45, 1]}>
          <boxGeometry args={[0.06, 0.05, 0.08]} />
          <Flat color={c.bill} />
        </mesh>
        {[-1, 1].map((side) => (
          <mesh key={side} position={[side * 0.045, 0.12, 0.07]}>
            <sphereGeometry args={[0.012, 4, 3]} />
            <Flat color="#1d1b1a" />
          </mesh>
        ))}
      </group>
    </group>
  );
}

/** Bread floating on the lake, for the ducks. */
function Bread() {
  const feeds = usePresence((s) => s.feeds);
  return (
    <>
      {feeds
        .filter((f) => f.kind === 'ducks')
        .map((f) => (
          <BreadBits key={f.id} id={f.id} x={f.x} z={f.z} />
        ))}
    </>
  );
}

const BREAD_BITS = Array.from({ length: 7 }, (_, i) => {
  const a = i * 2.4;
  const r = 0.08 + (i % 3) * 0.07;
  return [Math.cos(a) * r, Math.sin(a) * r] as const;
});

function BreadBits({ id, x, z }: { id: string; x: number; z: number }) {
  const group = useRef<Group>(null);
  useFrame(({ clock }) => {
    const start = feedStarted.get(id) ?? 0;
    const k = Math.min(1, (nowSeconds() - start) / 0.6);
    if (group.current) {
      // Lands with a little splash-in, then drifts.
      group.current.position.y = LAKE_SURFACE + 0.01 + (1 - k) * 0.4;
      group.current.rotation.y = clock.elapsedTime * 0.1;
    }
  });
  return (
    <group ref={group} position={[x, LAKE_SURFACE, z]}>
      {BREAD_BITS.map(([bx, bz]) => (
        <mesh key={`${bx},${bz}`} position={[bx, 0, bz]}>
          <boxGeometry args={[0.05, 0.02, 0.04]} />
          <Flat color="#e2b06a" />
        </mesh>
      ))}
    </group>
  );
}

// ── Sticks ────────────────────────────────────────────────────────────────────

const STICK_FLIGHT = 0.7;

/** Sticks on the ground (and flying through the air after a throw). */
function Sticks() {
  const sticks = usePresence((s) => s.sticks);
  return (
    <>
      {sticks
        .filter((s) => !s.heldBy)
        .map((s) => (
          <Stick key={s.id} stick={s} />
        ))}
    </>
  );
}

function Stick({ stick }: { stick: StickView }) {
  const group = useRef<Group>(null);
  const turn = (stick.id.length * 0.9 + stick.x) % Math.PI;
  useShadows(group);
  useFrame(() => {
    const g = group.current;
    if (!g) return;
    const thrown = thrownSticks.get(stick.id);
    const e = thrown ? nowSeconds() - thrown.start : 99;
    if (!thrown || e >= STICK_FLIGHT) {
      g.position.set(stick.x, 0.03, stick.z);
      g.rotation.set(0, turn, 0);
      return;
    }
    // An arc from the thrower's hand to where it lands, spinning end over end.
    const k = e / STICK_FLIGHT;
    g.position.set(
      thrown.from.x + (stick.x - thrown.from.x) * k,
      1.3 * (1 - k) + 0.03 * k + Math.sin(k * Math.PI) * 1.4,
      thrown.from.z + (stick.z - thrown.from.z) * k,
    );
    g.rotation.set(e * 14, turn, 0);
  });
  return (
    <group ref={group} position={[stick.x, 0.03, stick.z]} userData={{ interactable: stick.id }}>
      <mesh rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.025, 0.03, 0.66, 5]} />
        <Flat color="#7a5533" />
      </mesh>
      <mesh position={[0.1, 0.02, 0.06]} rotation={[0, -0.8, Math.PI / 2.4]}>
        <cylinderGeometry args={[0.012, 0.014, 0.16, 4]} />
        <Flat color="#7a5533" />
      </mesh>
    </group>
  );
}
