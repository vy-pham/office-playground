import type { Prop } from '@playground/shared';
import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import type { Group } from 'three';
import { WORLD } from './palette';
import { Flat } from './Scenery';

/**
 * Bên hồ sen: the big lotus lake behind the west gate. Open water at ground level with
 * stones along the edge, lotus everywhere, a wooden pier, fish shadows gliding underneath,
 * reeds, fishing spots and the anglers' board.
 */

type PropOf<K extends Prop['kind']> = Extract<Prop, { kind: K }>;

const LAKE = {
  floor: '#2a3d33',
  water: '#7fae9f',
  plank: '#a37a52',
  plankDark: '#7d5a3a',
  reed: '#7c9a4e',
  reedTop: '#6b4a2b',
} as const;

/** Repeatable pseudo-random numbers, so every client draws the same lake. */
const hash = (i: number) => {
  const x = Math.sin(i * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};

export function Lake({ x, z, w, d, pier }: PropOf<'lake'>) {
  const pads = useMemo(() => {
    const list: Array<{ px: number; pz: number; r: number; flower: boolean; rot: number }> = [];
    for (let i = 0; list.length < 46 && i < 400; i++) {
      const px = (hash(i) - 0.5) * (w - 1);
      const pz = (hash(i + 1000) - 0.5) * (d - 1);
      // Keep the pier, and the water in front of each fishing spot, clear.
      if (px > w / 2 - pier.length - 1.2 && Math.abs(pz - (pier.z - z)) < pier.width / 2 + 0.9)
        continue;
      if (Math.abs(px - (w / 2 - pier.length - 2.6)) < 1.3 && Math.abs(pz - (pier.z - z)) < 1.4)
        continue;
      list.push({ px, pz, r: 0.25 + hash(i + 2000) * 0.3, flower: hash(i + 3000) < 0.3, rot: i });
    }
    return list;
  }, [w, d, pier, z]);
  const stones = useMemo(() => {
    const list: Array<[number, number, number]> = [];
    const per = 0.9;
    for (let s = -w / 2; s <= w / 2; s += per) {
      list.push([s, -d / 2 - 0.12, hash(s * 7)], [s, d / 2 + 0.12, hash(s * 9)]);
    }
    for (let s = -d / 2; s <= d / 2; s += per) {
      list.push([-w / 2 - 0.12, s, hash(s * 11)]);
      // The east edge is broken by the pier.
      if (Math.abs(s - (pier.z - z)) > pier.width / 2 + 0.2)
        list.push([w / 2 + 0.12, s, hash(s * 13)]);
    }
    return list;
  }, [w, d, pier, z]);
  const pierStart = w / 2 + 0.3;
  const pierEnd = w / 2 - pier.length;
  const pierLength = pierStart - pierEnd;

  return (
    <group position={[x, 0, z]}>
      <mesh position={[0, 0.012, 0]} receiveShadow>
        <boxGeometry args={[w + 0.2, 0.01, d + 0.2]} />
        <Flat color={LAKE.floor} />
      </mesh>
      <LakeFish w={w} d={d} />
      <mesh position={[0, 0.04, 0]}>
        <boxGeometry args={[w, 0.01, d]} />
        <meshStandardMaterial
          color={LAKE.water}
          roughness={0.12}
          metalness={0.05}
          transparent
          opacity={0.55}
          depthWrite={false}
        />
      </mesh>
      {stones.map(([px, pz, k]) => (
        <mesh
          key={`${px},${pz}`}
          position={[px, 0.06, pz]}
          rotation={[0, k * 6, 0]}
          scale={[1 + k * 0.5, 0.5 + k * 0.4, 0.8 + k * 0.3]}
          castShadow
          receiveShadow
        >
          <dodecahedronGeometry args={[0.24, 0]} />
          <Flat color={k > 0.5 ? WORLD.stone : WORLD.stoneDark} />
        </mesh>
      ))}
      {pads.map(({ px, pz, r, flower, rot }) => (
        <group key={`${px},${pz}`} position={[px, 0.055, pz]}>
          <mesh rotation={[0, rot, 0]}>
            <cylinderGeometry args={[r, r, 0.015, 7]} />
            <Flat color={WORLD.lotusPad} />
          </mesh>
          {flower && (
            <group position={[0, 0.08, 0]}>
              {[0, 1, 2, 3, 4].map((p) => (
                <mesh
                  key={p}
                  position={[
                    Math.sin((p / 5) * Math.PI * 2) * 0.05,
                    0.03,
                    Math.cos((p / 5) * Math.PI * 2) * 0.05,
                  ]}
                  rotation={[
                    Math.cos((p / 5) * Math.PI * 2) * 0.5,
                    0,
                    -Math.sin((p / 5) * Math.PI * 2) * 0.5,
                  ]}
                >
                  <coneGeometry args={[0.05, 0.16, 4]} />
                  <Flat color={WORLD.lotus} />
                </mesh>
              ))}
              <mesh position={[0, 0.03, 0]}>
                <cylinderGeometry args={[0.035, 0.03, 0.03, 8]} />
                <Flat color="#e3c45a" />
              </mesh>
            </group>
          )}
        </group>
      ))}
      {/* The pier: planks on posts, from the east shore out over the water. */}
      <group position={[(pierStart + pierEnd) / 2, 0, pier.z - z]}>
        <mesh position={[0, 0.06, 0]} castShadow receiveShadow>
          <boxGeometry args={[pierLength, 0.05, pier.width]} />
          <Flat color={LAKE.plank} />
        </mesh>
        {Array.from({ length: Math.floor(pierLength / 0.45) }, (_, i) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: evenly spaced planks
          <mesh key={i} position={[-pierLength / 2 + 0.22 + i * 0.45, 0.088, 0]}>
            <boxGeometry args={[0.02, 0.004, pier.width]} />
            <Flat color={LAKE.plankDark} />
          </mesh>
        ))}
        {[-1, 1].flatMap((side) =>
          [-0.45, 0, 0.45].map((u) => (
            <mesh
              key={`${side},${u}`}
              position={[u * pierLength, 0.3, side * (pier.width / 2 + 0.03)]}
              castShadow
            >
              <cylinderGeometry args={[0.06, 0.07, 0.6, 6]} />
              <Flat color={LAKE.plankDark} />
            </mesh>
          )),
        )}
      </group>
    </group>
  );
}

/** Dark shapes gliding under the surface: there are fish here. */
function LakeFish({ w, d }: { w: number; d: number }) {
  const group = useRef<Group>(null);
  const fish = useMemo(
    () =>
      Array.from({ length: 9 }, (_, i) => ({
        cx: (hash(i + 50) - 0.5) * (w - 3),
        cz: (hash(i + 60) - 0.5) * (d - 3),
        r: 0.8 + hash(i + 70) * 1.6,
        speed: (0.15 + hash(i + 80) * 0.25) * (i % 2 ? 1 : -1),
        size: 0.6 + hash(i + 90) * 0.8,
        phase: hash(i + 100) * Math.PI * 2,
      })),
    [w, d],
  );
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    group.current?.children.forEach((m, i) => {
      const f = fish[i];
      if (!f) return;
      const a = f.phase + t * f.speed;
      m.position.set(f.cx + Math.cos(a) * f.r, 0.025, f.cz + Math.sin(a) * f.r);
      m.rotation.y = -a + (f.speed > 0 ? 0 : Math.PI);
    });
  });
  return (
    <group ref={group}>
      {fish.map((f, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: a fixed school
        <mesh key={i} scale={[0.12 * f.size, 0.02, 0.36 * f.size]}>
          <sphereGeometry args={[1, 8, 4]} />
          <meshBasicMaterial color="#1c2a23" transparent opacity={0.55} depthWrite={false} />
        </mesh>
      ))}
    </group>
  );
}

/** A tree stump to sit the rod rack on, a bucket and a little sign: fish here. */
export function FishingSpot({ x, z, facing }: PropOf<'fishingspot'>) {
  // Off to the side of where you stand, so it is never in the way.
  const side = { x: Math.cos(facing) * 0.75, z: -Math.sin(facing) * 0.75 };
  return (
    <group position={[x + side.x, 0, z + side.z]} rotation={[0, facing, 0]}>
      <mesh position={[0, 0.14, 0]} castShadow>
        <cylinderGeometry args={[0.16, 0.18, 0.28, 7]} />
        <Flat color={WORLD.trunk} />
      </mesh>
      <mesh position={[0, 0.285, 0]}>
        <cylinderGeometry args={[0.15, 0.15, 0.01, 7]} />
        <Flat color="#c9a66b" />
      </mesh>
      {/* A rod leaning on the stump. */}
      <mesh position={[0.05, 0.75, -0.25]} rotation={[0.5, 0, 0.1]}>
        <cylinderGeometry args={[0.008, 0.014, 1.6, 5]} />
        <Flat color="#b99555" />
      </mesh>
      {/* Bucket. */}
      <mesh position={[0.32, 0.11, 0.1]} castShadow>
        <cylinderGeometry args={[0.12, 0.1, 0.22, 10]} />
        <Flat color="#6f8796" />
      </mesh>
      <mesh position={[0.32, 0.215, 0.1]}>
        <cylinderGeometry args={[0.105, 0.105, 0.01, 10]} />
        <Flat color="#3f5e57" />
      </mesh>
    </group>
  );
}

/** Bảng câu cá: a wooden board with fish silhouettes; it opens the rankings. */
export function FishBoard({ x, z }: PropOf<'fishboard'>) {
  const fishes = [
    ['#a8874f', -0.45, 1.75, 1],
    ['#e8743b', 0.3, 1.85, 0.8],
    ['#7d8a6a', -0.2, 1.35, 0.9],
    ['#f5c542', 0.45, 1.3, 1.2],
  ] as const;
  return (
    <group position={[x, 0, z]} rotation={[0, Math.PI / 2, 0]} userData={{ fadeable: true }}>
      {[-0.85, 0.85].map((dx) => (
        <mesh key={dx} position={[dx, 1.0, 0]} castShadow>
          <boxGeometry args={[0.12, 2.0, 0.12]} />
          <Flat color={WORLD.woodDark} />
        </mesh>
      ))}
      <mesh position={[0, 1.55, 0]} castShadow receiveShadow>
        <boxGeometry args={[1.7, 1.0, 0.08]} />
        <Flat color={WORLD.cork} />
      </mesh>
      <mesh position={[0, 2.12, 0]}>
        <boxGeometry args={[1.95, 0.12, 0.3]} />
        <Flat color={WORLD.roof} />
      </mesh>
      {fishes.map(([color, fx, fy, k]) => (
        <group key={`${fx},${fy}`} position={[fx, fy, 0.05]} scale={k}>
          <mesh scale={[1, 0.45, 0.2]}>
            <sphereGeometry args={[0.16, 8, 6]} />
            <Flat color={color} />
          </mesh>
          <mesh position={[-0.18, 0, 0]} rotation={[0, 0, Math.PI / 2]} scale={[1, 1, 0.3]}>
            <coneGeometry args={[0.07, 0.09, 4]} />
            <Flat color={color} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

/** A clump of reeds with brown cattail heads at the water's edge. */
export function Reeds({ x, z }: PropOf<'reeds'>) {
  const group = useRef<Group>(null);
  const blades = useMemo(
    () =>
      Array.from({ length: 9 }, (_, i) => ({
        px: (hash(i + x) - 0.5) * 0.7,
        pz: (hash(i + z + 40) - 0.5) * 0.7,
        h: 0.8 + hash(i + 20 + x) * 0.7,
        head: i % 3 === 0,
      })),
    [x, z],
  );
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    group.current?.children.forEach((b, i) => {
      b.rotation.z = Math.sin(t * 1.1 + i + x) * 0.06;
    });
  });
  return (
    <group position={[x, 0, z]} ref={group}>
      {blades.map(({ px, pz, h, head }, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: generated once
        <group key={i} position={[px, 0, pz]}>
          <mesh position={[0, h / 2, 0]}>
            <cylinderGeometry args={[0.012, 0.02, h, 4]} />
            <Flat color={LAKE.reed} />
          </mesh>
          {head && (
            <mesh position={[0, h - 0.05, 0]}>
              <cylinderGeometry args={[0.03, 0.03, 0.16, 6]} />
              <Flat color={LAKE.reedTop} />
            </mesh>
          )}
        </group>
      ))}
    </group>
  );
}
