import { AQUARIUMS, BREAD_BAGS, type Prop } from '@playground/shared';
import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import type { Group, Mesh } from 'three';
import { nowSeconds } from '../fx';
import { feedStarted, usePresence } from '../presence';
import { Flat } from './Scenery';

/**
 * Bể thủy sinh: planted aquariums in the tea house, on low wooden cabinets. The fish swim
 * on their own (from the wall clock, so every screen agrees); a pinch of flakes (a server
 * event everyone gets) brings them up to the surface to eat.
 */

type PropOf<K extends Prop['kind']> = Extract<Prop, { kind: K }>;

const CABINET = 0.72;
const GLASS = '#cfe9ee';
const WATER = '#7fc4cf';

interface FishKind {
  body: string;
  stripe?: string;
  tail: string;
  /** Body length (m). */
  size: number;
  /** Tall, flat fish (angelfish) or a long-finned betta. */
  shape: 'slim' | 'tall' | 'betta' | 'shrimp';
  speed: number;
}

const KINDS = {
  neon: {
    body: '#3b8fd6',
    stripe: '#e2463c',
    tail: '#e9eef0',
    size: 0.06,
    shape: 'slim',
    speed: 1.4,
  },
  rasbora: {
    body: '#f08c3c',
    stripe: '#3a2a2a',
    tail: '#f6b06a',
    size: 0.06,
    shape: 'slim',
    speed: 1.2,
  },
  angel: {
    body: '#e8e6dc',
    stripe: '#2b2b2b',
    tail: '#d8d4c8',
    size: 0.11,
    shape: 'tall',
    speed: 0.6,
  },
  betta: { body: '#c4243a', tail: '#8e1a5c', size: 0.08, shape: 'betta', speed: 0.5 },
  shrimp: { body: '#d63b2c', tail: '#f06a4a', size: 0.035, shape: 'shrimp', speed: 0.25 },
} satisfies Record<string, FishKind>;

/** Who lives in each tank (by the prop's `variant`). */
const STOCK: Array<Array<[keyof typeof KINDS, number]>> = [
  [
    ['neon', 9],
    ['rasbora', 4],
  ],
  [
    ['angel', 3],
    ['rasbora', 6],
  ],
  [
    ['betta', 1],
    ['shrimp', 5],
  ],
];

const hash = (i: number) => {
  const x = Math.sin(i * 91.7 + 17.3) * 43758.5453;
  return x - Math.floor(x);
};

/** Wall-clock seconds, the same on every screen. */
const shared = () => Date.now() / 1000;

export function Aquarium({ x, z, facing, w, variant }: PropOf<'aquarium'>) {
  const id = AQUARIUMS.find((a) => a.x === x && a.z === z)?.id;
  const small = w < 1.4;
  const depth = small ? 0.38 : 0.46;
  const height = small ? 0.42 : 0.55;
  const water = { w: w - 0.06, h: height - 0.08, d: depth - 0.06 };
  const bottom = CABINET + 0.02;

  const plants = useMemo(
    () =>
      Array.from({ length: small ? 5 : 9 }, (_, i) => ({
        x: (hash(i + variant * 13) - 0.5) * (water.w - 0.1),
        z: -water.d / 2 + 0.05 + hash(i + 40) * water.d * 0.45,
        h: water.h * (0.35 + hash(i + 70) * 0.55),
        colour: ['#4f8f3a', '#6aa84f', '#3d7a3a', '#8bbf5a'][i % 4] as string,
        phase: hash(i + 99) * 6,
      })),
    [small, variant, water.w, water.d, water.h],
  );

  const fish = useMemo(() => {
    const list: Array<{ kind: FishKind; seed: number }> = [];
    let n = 0;
    for (const [kind, count] of STOCK[variant % STOCK.length] ?? []) {
      for (let i = 0; i < count; i++) list.push({ kind: KINDS[kind], seed: variant * 50 + n++ });
    }
    return list;
  }, [variant]);

  const fishRefs = useRef<Array<Group | null>>([]);
  const plantRefs = useRef<Array<Mesh | null>>([]);
  const flakes = useRef<Group>(null);
  const shown = useRef<Array<{ x: number; y: number; z: number; dir: number } | null>>([]);

  // The tank's own feeding, if any: flakes at its position.
  const fed = usePresence((s) =>
    s.feeds.find((f) => f.kind === 'tank' && Math.abs(f.x - x) < 0.01 && Math.abs(f.z - z) < 0.01),
  );

  useFrame((_, delta) => {
    const t = shared();
    const dt = Math.min(delta, 0.1);
    const started = fed ? (feedStarted.get(fed.id) ?? nowSeconds()) : 0;
    const eating = fed ? nowSeconds() - started : -1;
    const top = water.h - 0.05;

    plants.forEach((p, i) => {
      const m = plantRefs.current[i];
      if (m) m.rotation.z = Math.sin(t * 0.9 + p.phase) * 0.08;
    });

    fish.forEach((f, i) => {
      const g = fishRefs.current[i];
      if (!g) return;
      const s = f.seed;
      const k = f.kind;
      const u = t * k.speed;
      const half = water.w / 2 - 0.08;
      // Wandering: a lazy loop across the tank, each fish at its own depth.
      let tx = half * Math.sin(u * (0.21 + 0.05 * hash(s)) + s * 1.7);
      let ty =
        k.shape === 'shrimp'
          ? 0.04
          : water.h * (0.25 + 0.5 * hash(s + 3)) + 0.06 * Math.sin(u * 0.7 + s);
      let tz = (water.d / 2 - 0.06) * Math.sin(u * 0.17 + s * 2.3);
      if (k.shape === 'shrimp') {
        // Shrimp potter about on the gravel and do not come up.
        tx = half * 0.9 * Math.sin(u * 0.08 + s * 3.1);
        tz = (water.d / 2 - 0.05) * Math.cos(u * 0.06 + s);
      } else if (eating >= 0 && eating < 14) {
        // Flakes on the surface: up they come, darting about under them.
        const bite = Math.sin(t * 5 + s) * 0.04;
        tx = (hash(s + 5) - 0.5) * water.w * 0.5 + bite;
        ty = top - 0.03 - hash(s + 7) * 0.05;
        tz = (hash(s + 9) - 0.5) * water.d * 0.5;
      }
      let c = shown.current[i];
      if (!c) {
        c = { x: tx, y: ty, z: tz, dir: 1 };
        shown.current[i] = c;
      }
      const ease = 1 - Math.exp(-dt * (eating >= 0 ? 3 : 1.5));
      const px = c.x;
      c.x += (tx - c.x) * ease;
      c.y += (ty - c.y) * ease;
      c.z += (tz - c.z) * ease;
      if (Math.abs(c.x - px) > 0.0005) c.dir = c.x > px ? 1 : -1;
      g.position.set(c.x, c.y, c.z);
      g.rotation.y = c.dir > 0 ? 0 : Math.PI;
      // A little wiggle as they swim.
      g.rotation.z = k.shape === 'shrimp' ? 0 : Math.sin(t * 8 + s) * 0.08;
    });

    if (flakes.current) {
      flakes.current.visible = eating >= 0 && eating < 12;
      flakes.current.position.y = top + 0.01 - Math.max(0, eating - 6) * 0.01;
    }
  });

  return (
    <group position={[x, 0, z]} rotation={[0, facing, 0]} userData={{ interactable: id }}>
      {/* Cabinet. */}
      <mesh position={[0, CABINET / 2, 0]} castShadow receiveShadow>
        <boxGeometry args={[w + 0.06, CABINET, depth + 0.1]} />
        <Flat color="#5e3f2a" />
      </mesh>
      {[-1, 1].map((side) => (
        <mesh key={side} position={[(side * w) / 4, CABINET / 2, depth / 2 + 0.055]}>
          <boxGeometry args={[w / 2 - 0.06, CABINET - 0.12, 0.01]} />
          <Flat color="#7a5538" />
        </mesh>
      ))}
      <group position={[0, bottom, 0]}>
        {/* Frame, top and bottom. */}
        <mesh position={[0, 0.015, 0]}>
          <boxGeometry args={[w, 0.03, depth]} />
          <Flat color="#2d2b29" />
        </mesh>
        <mesh position={[0, height + 0.02, 0]}>
          <boxGeometry args={[w, 0.04, depth]} />
          <Flat color="#2d2b29" />
        </mesh>
        {/* Gravel and a few stones. */}
        <mesh position={[0, 0.05, 0]}>
          <boxGeometry args={[water.w, 0.05, water.d]} />
          <Flat color="#8a7358" />
        </mesh>
        {[0, 1, 2].map((i) => (
          <mesh
            key={i}
            position={[(hash(i + variant) - 0.5) * water.w * 0.7, 0.09, -water.d * 0.15]}
            scale={[1.2, 0.7, 1]}
          >
            <dodecahedronGeometry args={[0.05 + hash(i + 20) * 0.04, 0]} />
            <Flat color="#8f9497" />
          </mesh>
        ))}
        <group position={[0, 0.07, 0]}>
          {plants.map((p, i) => (
            <mesh
              key={`${p.x},${p.z}`}
              ref={(m) => {
                plantRefs.current[i] = m;
              }}
              position={[p.x, p.h / 2, p.z]}
            >
              <coneGeometry args={[0.035, p.h, 5]} />
              <Flat color={p.colour} />
            </mesh>
          ))}
          {fish.map((f, i) => (
            <group
              key={f.seed}
              ref={(g) => {
                fishRefs.current[i] = g;
              }}
            >
              <FishBody kind={f.kind} />
            </group>
          ))}
          <group ref={flakes} visible={false}>
            {Array.from({ length: 7 }, (_, i) => (
              <mesh
                // biome-ignore lint/suspicious/noArrayIndexKey: a fixed handful
                key={i}
                position={[
                  (hash(i + 3) - 0.5) * water.w * 0.5,
                  0,
                  (hash(i + 8) - 0.5) * water.d * 0.5,
                ]}
              >
                <boxGeometry args={[0.015, 0.004, 0.015]} />
                <Flat color="#e8b45a" />
              </mesh>
            ))}
          </group>
        </group>
        {/* Water and glass. */}
        <mesh position={[0, 0.04 + water.h / 2, 0]}>
          <boxGeometry args={[water.w, water.h, water.d]} />
          <meshStandardMaterial
            color={WATER}
            transparent
            opacity={0.32}
            roughness={0.1}
            depthWrite={false}
          />
        </mesh>
        <mesh position={[0, height / 2 + 0.02, 0]}>
          <boxGeometry args={[w, height, depth]} />
          <meshStandardMaterial
            color={GLASS}
            transparent
            opacity={0.12}
            roughness={0.05}
            depthWrite={false}
          />
        </mesh>
        {/* The light along the lid. */}
        <mesh position={[0, height + 0.045, 0]}>
          <boxGeometry args={[w - 0.1, 0.012, 0.06]} />
          <meshStandardMaterial color="#f6f3dc" emissive="#f6f0c8" emissiveIntensity={0.8} />
        </mesh>
      </group>
    </group>
  );
}

/** One fish, facing +x. */
function FishBody({ kind }: { kind: FishKind }) {
  const L = kind.size;
  if (kind.shape === 'shrimp') {
    return (
      <group>
        <mesh scale={[1, 0.55, 0.55]}>
          <capsuleGeometry args={[L * 0.25, L, 3, 6]} />
          <Flat color={kind.body} />
        </mesh>
      </group>
    );
  }
  const tall = kind.shape === 'tall';
  const betta = kind.shape === 'betta';
  return (
    <group>
      <mesh scale={[1, tall ? 1.5 : 0.55, tall ? 0.3 : 0.45]}>
        <sphereGeometry args={[L / 2, 8, 6]} />
        <Flat color={kind.body} />
      </mesh>
      {kind.stripe && (
        <mesh position={[0, 0, 0]} scale={[tall ? 0.12 : 1, tall ? 1.4 : 0.18, tall ? 0.32 : 0.47]}>
          <sphereGeometry args={[L / 2 + 0.001, 8, 6]} />
          <Flat color={kind.stripe} />
        </mesh>
      )}
      {/* Tail (long and flowing on a betta). */}
      <mesh position={[-L * (betta ? 0.7 : 0.55), 0, 0]} rotation={[0, 0, Math.PI / 2]}>
        <coneGeometry args={[L * (betta ? 0.45 : 0.25), L * (betta ? 0.8 : 0.4), 4]} />
        <Flat color={kind.tail} />
      </mesh>
      {(tall || betta) && (
        <>
          <mesh position={[0, L * 0.45, 0]} rotation={[0, 0, -0.5]} scale={[1, 1, 0.2]}>
            <coneGeometry args={[L * 0.2, L * (betta ? 0.5 : 0.7), 4]} />
            <Flat color={kind.tail} />
          </mesh>
          <mesh position={[0, -L * 0.45, 0]} rotation={[0, 0, Math.PI + 0.5]} scale={[1, 1, 0.2]}>
            <coneGeometry args={[L * 0.2, L * (betta ? 0.6 : 0.7), 4]} />
            <Flat color={kind.tail} />
          </mesh>
        </>
      )}
    </group>
  );
}

/** A wicker basket of bread rolls by the lake: take one for the ducks. */
export function BreadBasket({ x, z }: PropOf<'breadbag'>) {
  const id = BREAD_BAGS.find((b) => b.x === x && b.z === z)?.id;
  return (
    <group position={[x, 0, z]} userData={{ interactable: id }}>
      <mesh position={[0, 0.14, 0]} castShadow>
        <cylinderGeometry args={[0.24, 0.18, 0.28, 10]} />
        <Flat color="#b98a4e" />
      </mesh>
      <mesh position={[0, 0.285, 0]}>
        <torusGeometry args={[0.235, 0.025, 4, 12]} />
        <Flat color="#9a6f3a" />
      </mesh>
      {[0, 1, 2].map((i) => (
        <mesh
          key={i}
          position={[Math.cos(i * 2.1) * 0.1, 0.3, Math.sin(i * 2.1) * 0.1]}
          rotation={[0.2, i * 1.3, Math.PI / 2 - 0.2]}
        >
          <capsuleGeometry args={[0.045, 0.14, 3, 6]} />
          <Flat color="#d69a52" />
        </mesh>
      ))}
      {/* The handle. */}
      <mesh position={[0, 0.3, 0]} rotation={[0, 0, 0]}>
        <torusGeometry args={[0.2, 0.015, 4, 12, Math.PI]} />
        <Flat color="#9a6f3a" />
      </mesh>
    </group>
  );
}
