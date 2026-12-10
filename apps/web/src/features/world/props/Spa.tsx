import { BED, BED_SEATS, BEDROOM_DOOR, type Prop, TUB_RADIUS, TUB_SEATS } from '@playground/shared';
import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import type { Group, Mesh } from 'three';
import { WORLD } from './palette';
import { Flat } from './Scenery';

type PropOf<K extends Prop['kind']> = Extract<Prop, { kind: K }>;

/** Colours of Khu nghỉ: pale stone, warm cedar, clear water, linen. */
export const SPA = {
  water: '#79c3d3',
  waterDeep: '#5aa9bd',
  rim: '#e9e3d4',
  tile: '#d8d1bf',
  cedar: '#b98a5e',
  cedarDark: '#8c6443',
  hotWater: '#9fd0c9',
  stoneTub: '#a9a397',
  deck: '#c9a77d',
  plank: '#b8946a',
  screen: '#efe6d2',
  floor: '#d7bf98',
  wall: '#ece2cc',
  linen: '#f6f1e6',
  pillow: '#fbf8f1',
  blankets: ['#8fb0c9', '#d9a5a0', '#a9c29a', '#d9c07e'],
  lamp: '#f6d58a',
} as const;

/** Where the water is (people standing in the pool are drawn this far down: swimming). */
export const POOL_WATER_Y = 0.04;
/** The water in a tub, and how far down people sitting in it are drawn. */
export const TUB_WATER_Y = 0.62;

/** Hồ bơi: clear water inside a pale stone rim; walk in and you swim. */
export function Pool({ x, z, w, d }: PropOf<'pool'>) {
  const rim = 0.45;
  return (
    <group position={[x, 0, z]}>
      {/* The rim: four slabs round the water. */}
      {(
        [
          [0, -(d + rim) / 2, w + rim * 2, rim],
          [0, (d + rim) / 2, w + rim * 2, rim],
          [-(w + rim) / 2, 0, rim, d],
          [(w + rim) / 2, 0, rim, d],
        ] as Array<[number, number, number, number]>
      ).map(([px, pz, sx, sz]) => (
        <mesh key={`${px},${pz}`} position={[px, 0.05, pz]} receiveShadow>
          <boxGeometry args={[sx, 0.1, sz]} />
          <Flat color={SPA.rim} />
        </mesh>
      ))}
      <mesh position={[0, POOL_WATER_Y, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[w, d]} />
        <meshStandardMaterial color={SPA.water} roughness={0.25} metalness={0.05} />
      </mesh>
      {/* Lane ropes. */}
      {[-d / 6, d / 6].map((lz) => (
        <mesh key={lz} position={[0, POOL_WATER_Y + 0.02, lz]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.03, 0.03, w - 0.2, 5]} />
          <Flat color="#e9d27a" />
        </mesh>
      ))}
      {/* A ladder at the near end. */}
      {[-0.25, 0.25].map((dx) => (
        <mesh key={dx} position={[w / 2 - 1 + dx, 0.45, -d / 2 + 0.12]}>
          <cylinderGeometry args={[0.03, 0.03, 0.9, 6]} />
          <meshStandardMaterial color="#c9ced3" metalness={0.6} roughness={0.3} />
        </mesh>
      ))}
    </group>
  );
}

/** Wisps of steam rising off hot water. */
function Steam({ radius, y }: { radius: number; y: number }) {
  const group = useRef<Group>(null);
  useFrame(({ clock }) => {
    const g = group.current;
    if (!g) return;
    const t = clock.elapsedTime;
    g.children.forEach((puff, i) => {
      const e = (t * 0.25 + i / g.children.length) % 1;
      const a = i * 2.4;
      puff.position.set(
        Math.cos(a) * radius * 0.55 + Math.sin(t + i) * 0.05,
        y + e * 0.9,
        Math.sin(a) * radius * 0.55,
      );
      puff.scale.setScalar(0.5 + e * 1.2);
      const m = (puff as Mesh).material as { opacity: number };
      m.opacity = 0.35 * (1 - e);
    });
  });
  return (
    <group ref={group}>
      {[0, 1, 2, 3, 4].map((i) => (
        <mesh key={i}>
          <sphereGeometry args={[0.12, 6, 4]} />
          <meshBasicMaterial color="#ffffff" transparent opacity={0.3} depthWrite={false} />
        </mesh>
      ))}
    </group>
  );
}

/** A hot tub: cedar for two, stone for four. Steam rises off the water. */
export function Tub({ x, z, size }: PropOf<'tub'>) {
  const r = TUB_RADIUS[size];
  const seats = TUB_SEATS.filter((s) => Math.hypot(s.x - x, s.z - z) < r).map((s) => s.id);
  const wall = size === 2 ? SPA.cedar : SPA.stoneTub;
  return (
    <group position={[x, 0, z]} userData={{ interactable: 'bench', seats }}>
      <mesh position={[0, 0.35, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[r, r * 1.02, 0.7, size === 2 ? 14 : 10, 1, true]} />
        <meshStandardMaterial color={wall} flatShading roughness={0.9} side={2} />
      </mesh>
      {/* The top of the rim. */}
      <mesh position={[0, 0.7, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[r - 0.1, r, size === 2 ? 14 : 10]} />
        <Flat color={size === 2 ? SPA.cedarDark : WORLD.stoneDark} />
      </mesh>
      {size === 2 &&
        [0.18, 0.52].map((y) => (
          <mesh key={y} position={[0, y, 0]}>
            <torusGeometry args={[r + 0.01, 0.025, 4, 16]} />
            <meshStandardMaterial color="#6d6a66" metalness={0.5} roughness={0.5} />
          </mesh>
        ))}
      <mesh position={[0, TUB_WATER_Y, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[r - 0.08, size === 2 ? 14 : 10]} />
        <meshStandardMaterial color={SPA.hotWater} roughness={0.2} />
      </mesh>
      <Steam radius={r} y={TUB_WATER_Y} />
    </group>
  );
}

/** Nhà tắm: a cedar deck with a low screen on three sides, towels on a rail. */
export function BathHouse({ minX, maxX, minZ, maxZ }: PropOf<'bathhouse'>) {
  const w = maxX - minX;
  const d = maxZ - minZ;
  const cx = (minX + maxX) / 2;
  const cz = (minZ + maxZ) / 2;
  const h = 1.15;
  return (
    <group>
      <mesh position={[cx, 0.03, cz]} receiveShadow>
        <boxGeometry args={[w, 0.06, d]} />
        <Flat color={SPA.deck} />
      </mesh>
      {Array.from({ length: Math.floor(d / 0.6) }, (_, i) => minZ + 0.3 + i * 0.6).map((pz) => (
        <mesh key={pz} position={[cx, 0.062, pz]}>
          <boxGeometry args={[w, 0.004, 0.03]} />
          <Flat color={SPA.plank} />
        </mesh>
      ))}
      {/* The screens: north, south (along x) and west (along z). */}
      {[minZ, maxZ].map((sz) => (
        <group key={sz} position={[cx, 0, sz]} userData={{ fadeable: true }}>
          <mesh position={[0, h / 2, 0]} castShadow receiveShadow>
            <boxGeometry args={[w, h, 0.16]} />
            <Flat color={SPA.screen} />
          </mesh>
          <mesh position={[0, h + 0.04, 0]}>
            <boxGeometry args={[w + 0.1, 0.08, 0.24]} />
            <Flat color={SPA.cedarDark} />
          </mesh>
        </group>
      ))}
      <group position={[minX, 0, cz]} userData={{ fadeable: true }}>
        <mesh position={[0, h / 2, 0]} castShadow receiveShadow>
          <boxGeometry args={[0.16, h, d]} />
          <Flat color={SPA.screen} />
        </mesh>
        <mesh position={[0, h + 0.04, 0]}>
          <boxGeometry args={[0.24, 0.08, d + 0.1]} />
          <Flat color={SPA.cedarDark} />
        </mesh>
      </group>
      {/* A towel rail against the west screen. */}
      <group position={[minX + 0.35, 0, cz]}>
        {[-0.7, 0.7].map((dz) => (
          <mesh key={dz} position={[0, 0.5, dz]}>
            <boxGeometry args={[0.06, 1, 0.06]} />
            <Flat color={SPA.cedarDark} />
          </mesh>
        ))}
        <mesh position={[0, 0.95, 0]}>
          <boxGeometry args={[0.05, 0.05, 1.5]} />
          <Flat color={SPA.cedarDark} />
        </mesh>
        {['#f2efe8', '#a9cbe0', '#f2b8c0'].map((c, i) => (
          <mesh key={c} position={[0.02, 0.72, -0.45 + i * 0.45]}>
            <boxGeometry args={[0.08, 0.48, 0.36]} />
            <Flat color={c} />
          </mesh>
        ))}
      </group>
    </group>
  );
}

/** A bedroom: a wooden floor, low walls with the door to the west, a number by the door. */
export function Bedroom({ minX, maxX, minZ, maxZ }: PropOf<'bedroom'>) {
  const w = maxX - minX;
  const d = maxZ - minZ;
  const cx = (minX + maxX) / 2;
  const cz = (minZ + maxZ) / 2;
  const h = 1.05;
  const door = BEDROOM_DOOR / 2;
  const side = (from: number, to: number) => ({ len: to - from, mid: (from + to) / 2 });
  const north = side(minZ, cz - door);
  const south = side(cz + door, maxZ);
  return (
    <group>
      <mesh position={[cx, 0.025, cz]} receiveShadow>
        <boxGeometry args={[w, 0.05, d]} />
        <Flat color={SPA.floor} />
      </mesh>
      {[minZ, maxZ].map((sz) => (
        <mesh
          key={sz}
          position={[cx, h / 2, sz]}
          castShadow
          receiveShadow
          userData={{ fadeable: true }}
        >
          <boxGeometry args={[w, h, 0.14]} />
          <Flat color={SPA.wall} />
        </mesh>
      ))}
      <mesh position={[maxX, h / 2, cz]} castShadow receiveShadow userData={{ fadeable: true }}>
        <boxGeometry args={[0.14, h, d]} />
        <Flat color={SPA.wall} />
      </mesh>
      {[north, south].map((s) => (
        <mesh
          key={s.mid}
          position={[minX, h / 2, s.mid]}
          castShadow
          receiveShadow
          userData={{ fadeable: true }}
        >
          <boxGeometry args={[0.14, h, s.len]} />
          <Flat color={SPA.wall} />
        </mesh>
      ))}
      {/* Door posts. */}
      {[cz - door, cz + door].map((pz) => (
        <mesh key={pz} position={[minX, h / 2 + 0.05, pz]}>
          <boxGeometry args={[0.2, h + 0.1, 0.12]} />
          <Flat color={SPA.cedarDark} />
        </mesh>
      ))}
      {/* A rug. */}
      <mesh position={[cx - 0.8, 0.055, cz]} receiveShadow>
        <boxGeometry args={[1.6, 0.01, 2.2]} />
        <Flat color="#cfb48a" />
      </mesh>
    </group>
  );
}

/** A double bed, headboard to the east; a bedside table with a lamp. */
export function Bed({ x, z }: PropOf<'bed'>) {
  const seats = BED_SEATS.filter((s) => Math.abs(s.z - z) < 1 && Math.abs(s.x - x) < 2).map(
    (s) => s.id,
  );
  const index = Math.round(Math.abs(Math.sin(z * 3.1)) * 10) % SPA.blankets.length;
  const blanket = SPA.blankets[index] ?? SPA.blankets[0];
  const L = BED.length;
  const W = BED.width;
  return (
    <group position={[x, 0, z]} userData={{ interactable: 'bench', seats }}>
      {/* Frame and legs. */}
      <mesh position={[0, 0.22, 0]} castShadow receiveShadow>
        <boxGeometry args={[L, 0.2, W]} />
        <Flat color={SPA.cedarDark} />
      </mesh>
      {/* Mattress. */}
      <mesh position={[0, 0.4, 0]} castShadow receiveShadow>
        <boxGeometry args={[L - 0.08, 0.18, W - 0.08]} />
        <Flat color={SPA.linen} />
      </mesh>
      {/* Blanket over the foot end. */}
      <mesh position={[-L * 0.17, 0.5, 0]} castShadow>
        <boxGeometry args={[L * 0.6, 0.04, W + 0.02]} />
        <Flat color={blanket} />
      </mesh>
      {/* Two pillows at the head. */}
      {[-0.4, 0.4].map((dz) => (
        <mesh key={dz} position={[L / 2 - 0.3, 0.54, dz]} castShadow>
          <boxGeometry args={[0.38, 0.12, 0.62]} />
          <Flat color={SPA.pillow} />
        </mesh>
      ))}
      {/* Headboard. */}
      <mesh position={[L / 2 + 0.03, 0.55, 0]} castShadow>
        <boxGeometry args={[0.08, 0.9, W + 0.06]} />
        <Flat color={SPA.cedar} />
      </mesh>
      {/* Bedside table and lamp. */}
      <group position={[L / 2 - 0.25, 0, -W / 2 - 0.45]}>
        <mesh position={[0, 0.25, 0]} castShadow>
          <boxGeometry args={[0.45, 0.5, 0.4]} />
          <Flat color={SPA.cedar} />
        </mesh>
        <mesh position={[0, 0.62, 0]}>
          <cylinderGeometry args={[0.04, 0.06, 0.24, 6]} />
          <Flat color={SPA.cedarDark} />
        </mesh>
        <mesh position={[0, 0.8, 0]}>
          <coneGeometry args={[0.16, 0.18, 8, 1, true]} />
          <meshStandardMaterial
            color={SPA.lamp}
            emissive={SPA.lamp}
            emissiveIntensity={0.5}
            flatShading
            side={2}
          />
        </mesh>
      </group>
    </group>
  );
}

/** Rings spreading on the water round someone swimming (`on` is read every frame). */
export function SwimRipple({ on }: { on: { current: boolean } }) {
  const group = useRef<Group>(null);
  useFrame(({ clock }) => {
    const g = group.current;
    if (!g) return;
    g.visible = on.current;
    if (!on.current) return;
    const t = clock.elapsedTime;
    g.children.forEach((ring, i) => {
      const e = (t * 0.7 + i / 2) % 1;
      ring.scale.setScalar(0.5 + e * 1.1);
      const m = (ring as Mesh).material as { opacity: number };
      m.opacity = 0.55 * (1 - e);
    });
  });
  return (
    <group ref={group} position={[0, POOL_WATER_Y + 0.015, 0]} visible={false}>
      {[0, 1].map((i) => (
        <mesh key={i} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.38, 0.45, 20]} />
          <meshBasicMaterial color="#ffffff" transparent opacity={0.5} depthWrite={false} />
        </mesh>
      ))}
    </group>
  );
}
