import {
  FISH_FOOD_SACKS,
  lanternIdAt,
  NESTS,
  type Prop,
  SEATS,
  treeIdAt,
} from '@playground/shared';
import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import type { Group } from 'three';
import { fx, nowSeconds, SHAKE_SECONDS } from '../fx';
import { lanternGlow, lanternWindows } from '../sky/lanternGlow';
import { worldNow } from '../sky/worldTime';
import { useNotes } from '../utilUi';
import { WORLD } from './palette';

/** Low-poly material: flat shading gives the faceted look. */
export function Flat({
  color,
  emissive,
  emissiveIntensity,
}: {
  color: string;
  emissive?: string;
  emissiveIntensity?: number;
}) {
  return (
    <meshStandardMaterial
      color={color}
      flatShading
      roughness={0.9}
      emissive={emissive}
      emissiveIntensity={emissiveIntensity}
    />
  );
}

type PropOf<K extends Prop['kind']> = Extract<Prop, { kind: K }>;

export function Tree({ x, z, variant, scale }: PropOf<'tree'>) {
  const [a, b, c] = WORLD.trees[variant % WORLD.trees.length] ?? WORLD.trees[0];
  // Lean and canopy layout vary a little per tree so the forest does not look stamped.
  const tilt = ((x * 13 + z * 7) % 10) / 100;
  const id = treeIdAt(x, z);
  const sway = useRef<Group>(null);
  useFrame(() => {
    if (!id || !sway.current) return;
    const start = fx.shakes.get(id);
    const e = start === undefined ? SHAKE_SECONDS : nowSeconds() - start;
    // A kick: a quick wobble that dies down.
    const k = e < SHAKE_SECONDS ? 1 - e / SHAKE_SECONDS : 0;
    sway.current.rotation.z = Math.sin(e * 22) * 0.07 * k;
    sway.current.rotation.x = Math.sin(e * 17 + 1) * 0.04 * k;
  });
  return (
    <group
      position={[x, 0, z]}
      scale={scale}
      rotation={[tilt, (x + z) % 6, -tilt]}
      userData={id ? { fadeable: true, interactable: id } : { fadeable: true }}
    >
      <group ref={sway}>
        <mesh position={[0, 0.8, 0]} castShadow>
          <cylinderGeometry args={[0.12, 0.2, 1.6, 6]} />
          <Flat color={WORLD.trunk} />
        </mesh>
        <mesh position={[0, 2.2, 0]} castShadow>
          <icosahedronGeometry args={[1.15, 0]} />
          <Flat color={a} />
        </mesh>
        <mesh position={[0.55, 1.85, 0.25]} castShadow>
          <icosahedronGeometry args={[0.75, 0]} />
          <Flat color={b} />
        </mesh>
        <mesh position={[-0.45, 2.75, -0.2]} castShadow>
          <icosahedronGeometry args={[0.7, 0]} />
          <Flat color={c} />
        </mesh>
        {id && <TreeApples />}
      </group>
    </group>
  );
}

/** A few apples in the canopy of the trees you can kick, as a hint. */
function TreeApples() {
  return (
    <>
      {[
        [0.7, 2.0, 0.75],
        [-0.8, 2.3, 0.5],
        [0.2, 1.9, -1.0],
        [0.95, 1.6, -0.2],
      ].map(([ax, ay, az]) => (
        <mesh key={`${ax},${az}`} position={[ax as number, ay as number, az as number]}>
          <sphereGeometry args={[0.09, 8, 6]} />
          <Flat color="#c8352b" />
        </mesh>
      ))}
    </>
  );
}

/** Tổ chim: a nest on a wooden post, with a sack of birdseed at its foot. */
export function Nest({ x, z }: PropOf<'nest'>) {
  const id = NESTS.find((n) => n.x === x && n.z === z)?.id;
  return (
    <group position={[x, 0, z]} userData={{ interactable: id }}>
      <mesh position={[0, 0.8, 0]} castShadow>
        <cylinderGeometry args={[0.06, 0.08, 1.6, 6]} />
        <Flat color={WORLD.trunk} />
      </mesh>
      <mesh position={[0, 1.58, 0]} castShadow>
        <cylinderGeometry args={[0.24, 0.24, 0.04, 8]} />
        <Flat color={WORLD.trunk} />
      </mesh>
      {/* The nest: a ring of twigs with three speckled eggs. */}
      <mesh position={[0, 1.66, 0]} rotation={[Math.PI / 2, 0, 0]} castShadow>
        <torusGeometry args={[0.16, 0.06, 5, 10]} />
        <Flat color="#8a6b45" />
      </mesh>
      <mesh position={[0, 1.62, 0]}>
        <cylinderGeometry args={[0.14, 0.1, 0.05, 8]} />
        <Flat color="#6e5235" />
      </mesh>
      {[0, 2.1, 4.2].map((a) => (
        <mesh
          key={a}
          position={[Math.cos(a) * 0.06, 1.67, Math.sin(a) * 0.06]}
          scale={[1, 1.25, 1]}
        >
          <sphereGeometry args={[0.035, 6, 5]} />
          <Flat color="#cfe1e6" />
        </mesh>
      ))}
      {/* Sack of seed leaning on the post. */}
      <group position={[0.28, 0, 0.12]}>
        <mesh position={[0, 0.17, 0]} scale={[1, 1.15, 0.9]} castShadow>
          <sphereGeometry args={[0.17, 8, 6]} />
          <Flat color="#d8c39a" />
        </mesh>
        <mesh position={[0, 0.36, 0]}>
          <coneGeometry args={[0.08, 0.1, 6]} />
          <Flat color="#b89a63" />
        </mesh>
        <mesh position={[0, 0.3, 0]} scale={[1, 0.25, 1]}>
          <sphereGeometry args={[0.1, 8, 4]} />
          <Flat color="#e6c45a" />
        </mesh>
      </group>
    </group>
  );
}

/** A sack of fish food at the pond's edge, with a little scoop. */
export function FishFoodSack({ x, z }: PropOf<'fishfood'>) {
  const id = FISH_FOOD_SACKS.find((s) => s.x === x && s.z === z)?.id;
  return (
    <group position={[x, 0, z]} userData={{ interactable: id }}>
      <mesh position={[0, 0.2, 0]} scale={[1, 1.2, 0.85]} castShadow>
        <sphereGeometry args={[0.2, 8, 6]} />
        <Flat color="#b9523a" />
      </mesh>
      <mesh position={[0, 0.42, 0]}>
        <cylinderGeometry args={[0.12, 0.16, 0.08, 8]} />
        <Flat color="#9b4330" />
      </mesh>
      <mesh position={[0, 0.465, 0]}>
        <cylinderGeometry args={[0.11, 0.11, 0.01, 8]} />
        <Flat color="#c98a4a" />
      </mesh>
      {/* A fish drawn on the sack. */}
      <mesh position={[0, 0.24, 0.17]} scale={[1, 0.5, 0.2]}>
        <sphereGeometry args={[0.06, 6, 4]} />
        <Flat color="#f3d9a8" />
      </mesh>
      <mesh position={[0.1, 0.45, 0.05]} rotation={[0.4, 0, -0.6]}>
        <cylinderGeometry args={[0.012, 0.012, 0.22, 4]} />
        <Flat color="#7a5533" />
      </mesh>
    </group>
  );
}

/** Đèn đá: a stone lantern with a warm window. */
export function Lantern({ x, z }: PropOf<'lantern'>) {
  const id = lanternIdAt(x, z);
  const window = (id && lanternWindows.get(id)) || lanternGlow;
  return (
    <group position={[x, 0, z]} userData={{ interactable: id }}>
      <mesh position={[0, 0.1, 0]} castShadow>
        <boxGeometry args={[0.5, 0.2, 0.5]} />
        <Flat color={WORLD.stoneDark} />
      </mesh>
      <mesh position={[0, 0.5, 0]} castShadow>
        <cylinderGeometry args={[0.1, 0.13, 0.6, 6]} />
        <Flat color={WORLD.stone} />
      </mesh>
      <mesh position={[0, 0.95, 0]} castShadow>
        <boxGeometry args={[0.36, 0.3, 0.36]} />
        <Flat color={WORLD.stone} />
      </mesh>
      <mesh position={[0, 0.95, 0]}>
        <boxGeometry args={[0.38, 0.16, 0.2]} />
        <primitive object={window} attach="material" />
      </mesh>
      <mesh position={[0, 1.22, 0]} rotation={[0, Math.PI / 4, 0]} castShadow>
        <coneGeometry args={[0.38, 0.26, 4]} />
        <Flat color={WORLD.stoneDark} />
      </mesh>
      <mesh position={[0, 1.4, 0]}>
        <sphereGeometry args={[0.06, 6, 4]} />
        <Flat color={WORLD.stoneDark} />
      </mesh>
    </group>
  );
}

/** Ghế đá: a stone bench. */
export function Bench({ x, z, rot }: PropOf<'bench'>) {
  const seats = SEATS.filter((s) => Math.hypot(s.x - x, s.z - z) < 0.6).map((s) => s.id);
  return (
    <group
      position={[x, 0, z]}
      rotation={[0, rot === 90 ? Math.PI / 2 : 0, 0]}
      userData={{ interactable: 'bench', seats }}
    >
      <mesh position={[0, 0.42, 0]} castShadow receiveShadow>
        <boxGeometry args={[2, 0.14, 0.6]} />
        <Flat color={WORLD.stone} />
      </mesh>
      {[-0.7, 0.7].map((dx) => (
        <mesh key={dx} position={[dx, 0.18, 0]} castShadow>
          <boxGeometry args={[0.22, 0.36, 0.45]} />
          <Flat color={WORLD.stoneDark} />
        </mesh>
      ))}
    </group>
  );
}

/** Bảng tin: a roofed notice board with pinned notes. */
export function NoticeBoard({ x, z }: PropOf<'board'>) {
  // The newest notes, pinned in these spots.
  const pinned = useNotes((s) => s.notes);
  const slots = [
    [-0.85, 1.75],
    [-0.35, 1.9],
    [0.2, 1.75],
    [0.75, 1.88],
    [-0.65, 1.3],
    [-0.05, 1.35],
    [0.55, 1.28],
  ];
  return (
    <group position={[x, 0, z]} userData={{ fadeable: true }}>
      {[-1.25, 1.25].map((dx) => (
        <mesh key={dx} position={[dx, 1.2, 0]} castShadow>
          <boxGeometry args={[0.14, 2.4, 0.14]} />
          <Flat color={WORLD.lacquer} />
        </mesh>
      ))}
      <mesh position={[0, 1.6, 0]} castShadow>
        <boxGeometry args={[2.4, 1.3, 0.1]} />
        <Flat color={WORLD.woodDark} />
      </mesh>
      <mesh position={[0, 1.6, 0.06]}>
        <boxGeometry args={[2.2, 1.1, 0.02]} />
        <Flat color={WORLD.cork} />
      </mesh>
      {pinned.slice(0, slots.length).map((note, i) => {
        const [nx, ny] = slots[i] as [number, number];
        return (
          <group key={note.id} position={[nx, ny, 0.08]} rotation={[0, 0, ((i % 3) - 1) * 0.08]}>
            <mesh>
              <boxGeometry args={[0.36, 0.34, 0.01]} />
              <Flat color={WORLD.notes[note.color % WORLD.notes.length] as string} />
            </mesh>
            <mesh position={[0, 0.13, 0.012]}>
              <sphereGeometry args={[0.025, 6, 4]} />
              <Flat color={WORLD.lacquer} />
            </mesh>
          </group>
        );
      })}
      <Roof width={3.1} depth={0.9} height={0.45} y={2.55} />
    </group>
  );
}

/** A post clock that shows the world time. */
export function Clock({ x, z }: PropOf<'clock'>) {
  const hourHand = useRef<Group>(null);
  const minuteHand = useRef<Group>(null);
  useFrame(() => {
    const now = worldNow();
    const minutes = now.getMinutes() + now.getSeconds() / 60;
    const hours = (now.getHours() % 12) + minutes / 60;
    // The face looks along +z; clockwise seen from the front is −z rotation.
    if (hourHand.current) hourHand.current.rotation.z = -(hours / 12) * Math.PI * 2;
    if (minuteHand.current) minuteHand.current.rotation.z = -(minutes / 60) * Math.PI * 2;
  });
  return (
    <group position={[x, 0, z]} userData={{ fadeable: true }}>
      <mesh position={[0, 0.9, 0]} castShadow>
        <boxGeometry args={[0.16, 1.8, 0.16]} />
        <Flat color={WORLD.woodDark} />
      </mesh>
      <mesh position={[0, 2.05, 0]} castShadow>
        <boxGeometry args={[0.6, 0.75, 0.4]} />
        <Flat color={WORLD.wood} />
      </mesh>
      <mesh position={[0, 2.08, 0.205]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.22, 0.22, 0.02, 16]} />
        <meshStandardMaterial color="#f4efe0" />
      </mesh>
      {/* Hands pivot at the centre of the face. */}
      <group ref={minuteHand} position={[0, 2.08, 0.22]}>
        <mesh position={[0, 0.08, 0]}>
          <boxGeometry args={[0.02, 0.16, 0.01]} />
          <meshStandardMaterial color="#2b211c" />
        </mesh>
      </group>
      <group ref={hourHand} position={[0, 2.08, 0.226]}>
        <mesh position={[0, 0.05, 0]}>
          <boxGeometry args={[0.028, 0.1, 0.01]} />
          <meshStandardMaterial color="#2b211c" />
        </mesh>
      </group>
      <mesh position={[0, 2.55, 0]} rotation={[0, Math.PI / 4, 0]} castShadow>
        <coneGeometry args={[0.5, 0.3, 4]} />
        <Flat color={WORLD.roof} />
      </mesh>
    </group>
  );
}

/** A hip roof: a four-sided cone stretched along x. */
export function Roof({
  width,
  depth,
  height,
  y,
}: {
  width: number;
  depth: number;
  height: number;
  y: number;
}) {
  // A 4-sided cone of radius 1 rotated 45° is a √2 × √2 square pyramid. The stretch must
  // happen after that rotation, so it goes on a parent group: on the same mesh, three.js
  // scales first and the pyramid would come out skewed.
  return (
    <group position={[0, y, 0]} scale={[width / Math.SQRT2, height, depth / Math.SQRT2]}>
      <mesh rotation={[0, Math.PI / 4, 0]} castShadow>
        <coneGeometry args={[1, 1, 4]} />
        <Flat color={WORLD.roof} />
      </mesh>
    </group>
  );
}

/** Cổng: two lacquered posts, a beam, a tiled roof and hanging lanterns. */
export function Gate({ x, z, rot, width, id }: PropOf<'gate'>) {
  const main = id === 'main';
  const h = main ? 3.6 : 3.1;
  const half = width / 2;
  return (
    <group
      position={[x, 0, z]}
      rotation={[0, rot === 90 ? Math.PI / 2 : 0, 0]}
      userData={{ fadeable: true }}
    >
      {[-half, half].map((dx) => (
        <group key={dx}>
          <mesh position={[dx, 0.12, 0]} castShadow>
            <boxGeometry args={[0.55, 0.24, 0.55]} />
            <Flat color={WORLD.stoneDark} />
          </mesh>
          <mesh position={[dx, h / 2, 0]} castShadow>
            <cylinderGeometry args={[0.17, 0.19, h, 8]} />
            <Flat color={WORLD.lacquer} />
          </mesh>
          <mesh position={[dx * 0.72, h - 0.55, 0.22]}>
            <sphereGeometry args={[0.16, 8, 6]} />
            <primitive object={lanternGlow} attach="material" />
          </mesh>
        </group>
      ))}
      <mesh position={[0, h - 0.35, 0]} castShadow>
        <boxGeometry args={[width + 0.9, 0.22, 0.3]} />
        <Flat color={WORLD.lacquer} />
      </mesh>
      <mesh position={[0, h - 0.05, 0]}>
        <boxGeometry args={[width + 0.5, 0.18, 0.5]} />
        <Flat color={WORLD.woodDark} />
      </mesh>
      <Roof width={width + 2.2} depth={1.9} height={main ? 1.1 : 0.9} y={h + (main ? 0.5 : 0.4)} />
    </group>
  );
}

/** Đình: a raised pavilion with a two-tier roof. */
export function Pavilion({ x, z }: PropOf<'pavilion'>) {
  const posts: Array<[number, number]> = [];
  for (const px of [-2.6, -0.9, 0.9, 2.6]) for (const pz of [-2, 1.6]) posts.push([px, pz]);
  return (
    <group position={[x, 0, z]} userData={{ fadeable: true }}>
      <mesh position={[0, 0.3, -0.2]} castShadow receiveShadow>
        <boxGeometry args={[7, 0.6, 5.4]} />
        <Flat color={WORLD.stone} />
      </mesh>
      <mesh position={[0, 0.62, -0.2]} receiveShadow>
        <boxGeometry args={[6.4, 0.06, 4.8]} />
        <Flat color={WORLD.wood} />
      </mesh>
      {[0, 1, 2].map((i) => (
        <mesh
          key={i}
          position={[0, 0.1 + i * 0.17, 2.55 + (2 - i) * 0.28]}
          castShadow
          receiveShadow
        >
          <boxGeometry args={[2.2, 0.2 + i * 0.17, 0.3]} />
          <Flat color={WORLD.stoneDark} />
        </mesh>
      ))}
      {posts.map(([px, pz]) => (
        <mesh key={`${px},${pz}`} position={[px, 1.95, pz]} castShadow>
          <cylinderGeometry args={[0.15, 0.17, 2.7, 8]} />
          <Flat color={WORLD.lacquer} />
        </mesh>
      ))}
      {/* Side railings between the outer posts */}
      {[-2.6, 2.6].map((rx) => (
        <mesh key={rx} position={[rx, 1.05, -0.2]}>
          <boxGeometry args={[0.08, 0.08, 3.6]} />
          <Flat color={WORLD.lacquer} />
        </mesh>
      ))}
      {/* Screen wall at the back */}
      <mesh position={[0, 1.9, -2.1]} castShadow>
        <boxGeometry args={[5.0, 2.4, 0.12]} />
        <Flat color={WORLD.wall} />
      </mesh>
      <mesh position={[0, 3.35, -0.2]}>
        <boxGeometry args={[6.6, 0.25, 4.6]} />
        <Flat color={WORLD.woodDark} />
      </mesh>
      <Roof width={9} depth={6.6} height={1.3} y={4.1} />
      <mesh position={[0, 4.75, -0.2]}>
        <boxGeometry args={[2.6, 0.5, 2]} />
        <Flat color={WORLD.lacquer} />
      </mesh>
      <group position={[0, 0, -0.2]}>
        <Roof width={4.2} depth={3.2} height={1.1} y={5.5} />
      </group>
      <mesh position={[0, 6.15, -0.2]}>
        <sphereGeometry args={[0.18, 8, 6]} />
        <Flat color={WORLD.lantern} />
      </mesh>
    </group>
  );
}

/** Hồ sen: water inside a stone rim and a low railing, dotted with lotus. */
export function Pond({ x, z, w, d }: PropOf<'pond'>) {
  const pads: Array<[number, number, number]> = [];
  for (let i = 0; i < 26; i++) {
    const px = ((i * 37) % 100) / 100 - 0.5;
    const pz = ((i * 61) % 100) / 100 - 0.5;
    pads.push([px * (w - 1.2), pz * (d - 1.2), 0.25 + ((i * 17) % 10) / 40]);
  }
  const posts: Array<[number, number]> = [];
  const hw = w / 2 + 0.25;
  const hd = d / 2 + 0.25;
  for (let px = -hw; px <= hw + 0.01; px += hw / 4) {
    posts.push([px, -hd], [px, hd]);
  }
  for (let pz = -hd + hd / 2; pz < hd; pz += hd / 2) {
    posts.push([-hw, pz], [hw, pz]);
  }
  return (
    <group position={[x, 0, z]}>
      {/* A dark floor and a stone rim, with clear water on top so the fish show through. */}
      <mesh position={[0, 0.01, 0]} receiveShadow>
        <boxGeometry args={[w, 0.02, d]} />
        <Flat color="#25392f" />
      </mesh>
      {[-1, 1].map((side) => (
        <group key={side}>
          <mesh position={[0, 0.13, side * (d / 2 + 0.175)]} receiveShadow castShadow>
            <boxGeometry args={[w + 0.7, 0.26, 0.35]} />
            <Flat color={WORLD.stone} />
          </mesh>
          <mesh position={[side * (w / 2 + 0.175), 0.13, 0]} receiveShadow castShadow>
            <boxGeometry args={[0.35, 0.26, d]} />
            <Flat color={WORLD.stone} />
          </mesh>
        </group>
      ))}
      <mesh position={[0, 0.225, 0]}>
        <boxGeometry args={[w, 0.02, d]} />
        <meshStandardMaterial
          color={WORLD.water}
          roughness={0.15}
          metalness={0.05}
          transparent
          opacity={0.38}
          depthWrite={false}
        />
      </mesh>
      {pads.map(([px, pz, r], i) => (
        <group key={`${px},${pz}`} position={[px, 0.26, pz]}>
          <mesh rotation={[0, i, 0]}>
            <cylinderGeometry args={[r, r, 0.02, 7]} />
            <Flat color={WORLD.lotusPad} />
          </mesh>
          {i % 3 === 0 && (
            <mesh position={[0, 0.1, 0]}>
              <coneGeometry args={[0.1, 0.2, 5]} />
              <Flat color={WORLD.lotus} />
            </mesh>
          )}
        </group>
      ))}
      {posts.map(([px, pz]) => (
        <mesh key={`${px},${pz}`} position={[px, 0.55, pz]} castShadow>
          <boxGeometry args={[0.12, 0.6, 0.12]} />
          <Flat color={WORLD.stone} />
        </mesh>
      ))}
      {[-hd, hd].map((pz) => (
        <mesh key={`rail-z${pz}`} position={[0, 0.75, pz]}>
          <boxGeometry args={[w + 0.5, 0.07, 0.07]} />
          <Flat color={WORLD.stone} />
        </mesh>
      ))}
      {[-hw, hw].map((px) => (
        <mesh key={`rail-x${px}`} position={[px, 0.75, 0]}>
          <boxGeometry args={[0.07, 0.07, d + 0.5]} />
          <Flat color={WORLD.stone} />
        </mesh>
      ))}
    </group>
  );
}

/** Tường bao: a plastered wall with a tiled cap. */
export function Wall({ minX, maxX, z }: PropOf<'wall'>) {
  const width = maxX - minX;
  const cx = (minX + maxX) / 2;
  return (
    <group position={[cx, 0, z]} userData={{ fadeable: true }}>
      <mesh position={[0, 0.8, 0]} castShadow receiveShadow>
        <boxGeometry args={[width, 1.6, 0.5]} />
        <Flat color={WORLD.wall} />
      </mesh>
      <mesh position={[0, 1.68, 0]} castShadow>
        <boxGeometry args={[width + 0.2, 0.16, 0.8]} />
        <Flat color={WORLD.roof} />
      </mesh>
      <mesh position={[0, 0.08, 0]}>
        <boxGeometry args={[width, 0.16, 0.56]} />
        <Flat color={WORLD.stoneDark} />
      </mesh>
    </group>
  );
}

/** The incense altar in front of the pavilion: a bowl of incense and a cup of fortune sticks. */
export function Altar({ x, z }: PropOf<'altar'>) {
  const smoke = useRef<Group>(null);
  useFrame(() => {
    const g = smoke.current;
    if (!g) return;
    const t = nowSeconds();
    g.children.forEach((puff, i) => {
      const k = (t * 0.35 + i / g.children.length) % 1;
      puff.position.set(Math.sin(t * 0.8 + i * 2) * 0.05 * k, 0.15 + k * 0.9, 0);
      puff.scale.setScalar(0.6 + k * 1.4);
      const m = (puff as unknown as { material: { opacity: number } }).material;
      m.opacity = 0.35 * (1 - k);
    });
  });
  const sticks = [
    [-0.03, 0.02, 0.06],
    [0.025, -0.02, -0.05],
    [0.0, 0.03, 0.0],
    [-0.035, -0.025, 0.09],
    [0.04, 0.01, -0.1],
    [0.015, 0.035, 0.04],
    [-0.015, -0.035, -0.04],
  ];
  return (
    <group position={[x, 0, z]} userData={{ fadeable: true }}>
      {/* Stone step and a lacquered table. */}
      <mesh position={[0, 0.06, 0]} castShadow receiveShadow>
        <boxGeometry args={[1.0, 0.12, 0.66]} />
        <Flat color={WORLD.stone} />
      </mesh>
      <mesh position={[0, 0.45, 0]} castShadow>
        <boxGeometry args={[0.78, 0.66, 0.46]} />
        <Flat color={WORLD.lacquer} />
      </mesh>
      <mesh position={[0, 0.81, 0]} castShadow>
        <boxGeometry args={[0.92, 0.07, 0.56]} />
        <Flat color={WORLD.woodDark} />
      </mesh>
      <mesh position={[0, 0.45, 0.235]}>
        <boxGeometry args={[0.5, 0.36, 0.01]} />
        <Flat color={WORLD.lantern} />
      </mesh>
      {/* Incense bowl with three sticks. */}
      <group position={[-0.18, 0.85, -0.06]}>
        <mesh position={[0, 0.07, 0]}>
          <cylinderGeometry args={[0.12, 0.09, 0.14, 8]} />
          <Flat color="#8c6a3a" />
        </mesh>
        {[-0.04, 0, 0.04].map((dx) => (
          <group key={dx} position={[dx, 0.27, 0]}>
            <mesh>
              <cylinderGeometry args={[0.006, 0.006, 0.28, 4]} />
              <Flat color="#b3503a" />
            </mesh>
            <mesh position={[0, 0.145, 0]}>
              <sphereGeometry args={[0.012, 5, 4]} />
              <Flat color="#ff9a4a" emissive="#ff7a2a" emissiveIntensity={1.2} />
            </mesh>
          </group>
        ))}
        <group ref={smoke} position={[0, 0.3, 0]}>
          {[0, 1, 2, 3].map((i) => (
            <mesh key={i}>
              <sphereGeometry args={[0.04, 6, 4]} />
              <meshBasicMaterial color="#e8e4dc" transparent opacity={0.3} depthWrite={false} />
            </mesh>
          ))}
        </group>
      </group>
      {/* The bamboo cup of fortune sticks. */}
      <group position={[0.2, 0.85, 0.04]}>
        <mesh position={[0, 0.13, 0]} castShadow>
          <cylinderGeometry args={[0.075, 0.07, 0.26, 8]} />
          <Flat color="#b8955a" />
        </mesh>
        <mesh position={[0, 0.2, 0]}>
          <cylinderGeometry args={[0.077, 0.077, 0.02, 8]} />
          <Flat color="#7f6236" />
        </mesh>
        {sticks.map(([sx, sz, tilt]) => (
          <mesh
            key={`${sx}-${sz}`}
            position={[sx as number, 0.32, sz as number]}
            rotation={[tilt as number, 0, (tilt as number) * 0.7]}
          >
            <boxGeometry args={[0.012, 0.3, 0.006]} />
            <Flat color="#d9b77a" />
          </mesh>
        ))}
      </group>
    </group>
  );
}
