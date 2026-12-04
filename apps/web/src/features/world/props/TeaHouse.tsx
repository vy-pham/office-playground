import { type Prop, TEA_TABLES } from '@playground/shared';
import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import type { Group } from 'three';
import { fx, nowSeconds, POUR_SECONDS } from '../fx';
import { usePresence } from '../presence';
import { lanternGlow } from '../sky/lanternGlow';
import { WORLD } from './palette';
import { Flat, Roof } from './Scenery';

/**
 * Hiên trà: an open tea house in the clearing behind the tea gate. A wooden deck under a
 * tiled roof, a screen at the back with a scroll, a table with benches, a charcoal stove
 * for tea and a counter of phin filters for coffee.
 */

type PropOf<K extends Prop['kind']> = Extract<Prop, { kind: K }>;

const TEA = {
  deck: '#b08560',
  deckEdge: '#8f6646',
  post: '#6b4630',
  clay: '#a65a3a',
  coal: '#ff7a2e',
  copper: '#c27a45',
  celadon: '#a9c9b4',
  porcelain: '#f1ece2',
  steel: '#bfc3c6',
  bamboo: '#8fae5a',
  bambooDark: '#6f8f42',
  leaf: '#7fa35a',
} as const;

const POSTS: Array<[number, number]> = [
  [-4.3, 2.8],
  [4.3, 2.8],
  [-4.3, -2.8],
  [4.3, -2.8],
];

export function TeaHouse({ x, z }: PropOf<'teahouse'>) {
  return (
    <group position={[x, 0, z]}>
      {/* Deck on a stone footing, flush enough to walk onto. */}
      <mesh position={[0, 0.015, 0]} receiveShadow>
        <boxGeometry args={[9.8, 0.03, 6.6]} />
        <Flat color={WORLD.stoneDark} />
      </mesh>
      <mesh position={[0, 0.035, 0]} receiveShadow>
        <boxGeometry args={[9.2, 0.03, 6.1]} />
        <Flat color={TEA.deck} />
      </mesh>
      {[-2, -1, 0, 1, 2].map((i) => (
        <mesh key={i} position={[0, 0.052, i * 1.2]} receiveShadow>
          <boxGeometry args={[9.2, 0.004, 0.03]} />
          <Flat color={TEA.deckEdge} />
        </mesh>
      ))}

      {/* The screen at the back, with a hanging scroll and a round window. */}
      <group position={[0, 0, -2.95]} userData={{ fadeable: true }}>
        <mesh position={[0, 1.2, 0]} castShadow receiveShadow>
          <boxGeometry args={[8.6, 2.3, 0.14]} />
          <Flat color={WORLD.wall} />
        </mesh>
        <mesh position={[0, 2.38, 0]}>
          <boxGeometry args={[8.7, 0.1, 0.2]} />
          <Flat color={TEA.post} />
        </mesh>
        <mesh position={[0, 0.06, 0]}>
          <boxGeometry args={[8.7, 0.12, 0.2]} />
          <Flat color={TEA.post} />
        </mesh>
        {/* Scroll: paper on a wooden rod, a few ink strokes. */}
        <group position={[0, 1.45, 0.09]}>
          <mesh>
            <boxGeometry args={[0.62, 1.15, 0.01]} />
            <Flat color="#f5efdf" />
          </mesh>
          <mesh position={[0, 0.6, 0.01]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.02, 0.02, 0.74, 6]} />
            <Flat color={TEA.post} />
          </mesh>
          {(
            [
              [0, 0.28, 0.32, 0.04, 0.2],
              [0, 0.08, 0.05, 0.3, 0],
              [-0.06, -0.12, 0.26, 0.04, -0.3],
              [0.05, -0.3, 0.2, 0.04, 0.5],
            ] as Array<[number, number, number, number, number]>
          ).map(([px, py, w, h, r]) => (
            <mesh key={`${px},${py}`} position={[px, py, 0.008]} rotation={[0, 0, r]}>
              <boxGeometry args={[w, h, 0.004]} />
              <Flat color="#2b211c" />
            </mesh>
          ))}
          <mesh position={[0.18, -0.46, 0.008]}>
            <boxGeometry args={[0.07, 0.07, 0.004]} />
            <Flat color={WORLD.lacquer} />
          </mesh>
        </group>
        {[-2.9, 2.9].map((px) => (
          <group key={px} position={[px, 1.4, 0.08]}>
            <mesh>
              <torusGeometry args={[0.45, 0.05, 6, 20]} />
              <Flat color={TEA.post} />
            </mesh>
            <mesh>
              <circleGeometry args={[0.44, 20]} />
              <Flat color="#cfdcc0" />
            </mesh>
            {[-0.2, 0, 0.2].map((bx) => (
              <mesh key={bx} position={[bx, 0, 0.01]}>
                <boxGeometry args={[0.03, 0.86, 0.02]} />
                <Flat color={TEA.post} />
              </mesh>
            ))}
          </group>
        ))}
      </group>

      {/* Posts, beams and the roof: they fade when they hide you. */}
      <group userData={{ fadeable: true }}>
        {POSTS.map(([px, pz]) => (
          <group key={`${px},${pz}`} position={[px, 0, pz]}>
            <mesh position={[0, 0.1, 0]} castShadow>
              <boxGeometry args={[0.4, 0.2, 0.4]} />
              <Flat color={WORLD.stoneDark} />
            </mesh>
            <mesh position={[0, 1.35, 0]} castShadow>
              <cylinderGeometry args={[0.14, 0.16, 2.5, 8]} />
              <Flat color={TEA.post} />
            </mesh>
          </group>
        ))}
        {[-2.8, 2.8].map((pz) => (
          <mesh key={pz} position={[0, 2.62, pz]} castShadow>
            <boxGeometry args={[9.1, 0.18, 0.22]} />
            <Flat color={WORLD.woodDark} />
          </mesh>
        ))}
        {[-4.3, 4.3].map((px) => (
          <mesh key={px} position={[px, 2.62, 0]} castShadow>
            <boxGeometry args={[0.22, 0.18, 5.8]} />
            <Flat color={WORLD.woodDark} />
          </mesh>
        ))}
        <Roof width={12} depth={8.6} height={1.7} y={3.55} />
        <mesh position={[0, 4.45, 0]}>
          <boxGeometry args={[3.2, 0.16, 0.24]} />
          <Flat color={WORLD.roofEdge} />
        </mesh>
        {/* Red lanterns at the front corners. */}
        {[-3.9, 3.9].map((px) => (
          <group key={px} position={[px, 2.2, 2.75]}>
            <mesh position={[0, 0.25, 0]}>
              <cylinderGeometry args={[0.008, 0.008, 0.3, 4]} />
              <Flat color="#2b211c" />
            </mesh>
            <mesh scale={[1, 1.25, 1]}>
              <sphereGeometry args={[0.2, 10, 8]} />
              <meshStandardMaterial
                color="#c8402c"
                emissive="#ff6a3a"
                emissiveIntensity={0.35}
                flatShading
              />
            </mesh>
            <mesh position={[0, -0.27, 0]}>
              <cylinderGeometry args={[0.07, 0.07, 0.05, 8]} />
              <primitive object={lanternGlow} attach="material" />
            </mesh>
          </group>
        ))}
      </group>
    </group>
  );
}

/** The tea table; the pot and cups on it come from the server. */
export function TeaTable({ x, z }: PropOf<'teatable'>) {
  const id = TEA_TABLES.find((t) => t.x === x && t.z === z)?.id ?? '';
  const pot = usePresence((s) => s.teapots[id]);
  return (
    <group position={[x, 0, z]}>
      <mesh position={[0, 0.6, 0]} castShadow receiveShadow>
        <boxGeometry args={[1.8, 0.07, 0.8]} />
        <Flat color={WORLD.wood} />
      </mesh>
      {[-0.78, 0.78].flatMap((px) =>
        [-0.3, 0.3].map((pz) => (
          <mesh key={`${px},${pz}`} position={[px, 0.29, pz]} castShadow>
            <boxGeometry args={[0.08, 0.58, 0.08]} />
            <Flat color={WORLD.woodDark} />
          </mesh>
        )),
      )}
      {/* A bamboo tray in the middle. */}
      <mesh position={[0, 0.645, 0]} receiveShadow>
        <boxGeometry args={[0.7, 0.025, 0.42]} />
        <Flat color="#c9a66b" />
      </mesh>
      {pot ? (
        <>
          <Teapot table={id} ready={pot.readyAt <= Date.now()} />
          {Array.from({ length: pot.cups }, (_, i) => {
            const angle = (i / 6) * Math.PI * 2 + 0.4;
            return (
              <TeaCup
                // biome-ignore lint/suspicious/noArrayIndexKey: cups are interchangeable
                key={i}
                position={[Math.cos(angle) * 0.26, 0.66, Math.sin(angle) * 0.15]}
              />
            );
          })}
        </>
      ) : (
        // Between pots: two cups turned upside down on the tray.
        [-0.12, 0.12].map((px) => <TeaCup key={px} position={[px, 0.66, 0]} upsideDown />)
      )}
    </group>
  );
}

function TeaCup({
  position,
  upsideDown,
}: {
  position: [number, number, number];
  upsideDown?: boolean;
}) {
  return (
    <group position={position} rotation={[upsideDown ? Math.PI : 0, 0, 0]}>
      <mesh position={[0, upsideDown ? -0.025 : 0.025, 0]} castShadow>
        <cylinderGeometry args={[0.04, 0.03, 0.05, 10]} />
        <Flat color={TEA.porcelain} />
      </mesh>
    </group>
  );
}

/** A celadon teapot that steams once steeped and tips when someone pours. */
function Teapot({ table, ready }: { table: string; ready: boolean }) {
  const pot = useRef<Group>(null);
  const steam = useRef<Group>(null);
  const brewed = useRef(nowSeconds());
  useFrame(({ clock }) => {
    const now = nowSeconds();
    const t = clock.elapsedTime;
    if (pot.current) {
      // Lifted and tipped while pouring.
      const start = fx.pours.get(table);
      const e = start === undefined ? 1e9 : now - start;
      const k = e < POUR_SECONDS ? Math.sin((e / POUR_SECONDS) * Math.PI) : 0;
      pot.current.position.y = 0.66 + 0.08 * k;
      pot.current.rotation.z = -0.6 * k;
      // A little wobble as it lands on the table when brewed.
      const fresh = now - brewed.current;
      pot.current.scale.setScalar(fresh < 0.4 ? 0.6 + fresh : 1);
    }
    if (steam.current) {
      steam.current.visible = ready || e8(now - brewed.current);
      steam.current.children.forEach((puff, i) => {
        const e = (t * 0.5 + i / 3) % 1;
        puff.position.set(0.05 + Math.sin(t * 1.7 + i) * 0.02, 0.22 + e * 0.3, 0);
        puff.scale.setScalar(0.7 + e);
      });
    }
  });
  return (
    <group ref={pot} position={[0, 0.66, 0]}>
      <mesh position={[0, 0.09, 0]} scale={[1, 0.8, 1]} castShadow>
        <sphereGeometry args={[0.11, 12, 10]} />
        <meshStandardMaterial color={TEA.celadon} roughness={0.35} />
      </mesh>
      <mesh position={[0, 0.18, 0]}>
        <cylinderGeometry args={[0.05, 0.06, 0.03, 10]} />
        <meshStandardMaterial color={TEA.celadon} roughness={0.35} />
      </mesh>
      <mesh position={[0, 0.205, 0]}>
        <sphereGeometry args={[0.018, 6, 5]} />
        <Flat color={TEA.post} />
      </mesh>
      {/* Spout towards +x, handle towards −x. */}
      <mesh position={[0.13, 0.1, 0]} rotation={[0, 0, -0.9]}>
        <cylinderGeometry args={[0.012, 0.022, 0.12, 6]} />
        <meshStandardMaterial color={TEA.celadon} roughness={0.35} />
      </mesh>
      <mesh position={[-0.12, 0.1, 0]}>
        <torusGeometry args={[0.045, 0.012, 6, 12]} />
        <meshStandardMaterial color={TEA.celadon} roughness={0.35} />
      </mesh>
      <group ref={steam}>
        {[0, 1, 2].map((i) => (
          <mesh key={i}>
            <sphereGeometry args={[0.022, 6, 5]} />
            <meshBasicMaterial color="#ffffff" transparent opacity={0.4} depthWrite={false} />
          </mesh>
        ))}
      </group>
    </group>
  );
}

/** A faint wisp while steeping too (every other second). */
const e8 = (s: number) => Math.floor(s) % 2 === 0;

/** Counter shared by the stove and the coffee bar. */
function Counter({ children }: { children?: React.ReactNode }) {
  return (
    <>
      <mesh position={[0, 0.4, 0]} castShadow receiveShadow>
        <boxGeometry args={[1.6, 0.8, 0.6]} />
        <Flat color={WORLD.wood} />
      </mesh>
      <mesh position={[0, 0.815, 0]} receiveShadow>
        <boxGeometry args={[1.7, 0.03, 0.66]} />
        <Flat color={WORLD.woodDark} />
      </mesh>
      <group position={[0, 0.83, 0]}>{children}</group>
    </>
  );
}

/** Bếp trà: a clay charcoal stove with a copper kettle, a tea caddy and cups. */
export function TeaStove({ x, z }: PropOf<'teastove'>) {
  const steam = useRef<Group>(null);
  const coal = useRef<{ emissiveIntensity: number }>(null);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    if (coal.current) coal.current.emissiveIntensity = 1.2 + Math.sin(t * 2.3) * 0.3;
    steam.current?.children.forEach((puff, i) => {
      const e = (t * 0.45 + i / 3) % 1;
      puff.position.set(0.16 + e * 0.06, 0.36 + e * 0.35, Math.sin(t + i) * 0.03);
      puff.scale.setScalar(0.6 + e * 1.2);
    });
  });
  return (
    <group position={[x, 0, z]}>
      <Counter>
        <group position={[-0.25, 0, 0]}>
          <mesh position={[0, 0.1, 0]} castShadow>
            <cylinderGeometry args={[0.17, 0.2, 0.2, 10]} />
            <Flat color={TEA.clay} />
          </mesh>
          <mesh position={[0, 0.2, 0]}>
            <cylinderGeometry args={[0.13, 0.13, 0.01, 10]} />
            <meshStandardMaterial
              ref={coal}
              color="#5a2a1a"
              emissive={TEA.coal}
              emissiveIntensity={1.2}
              flatShading
            />
          </mesh>
          <mesh position={[0, 0.3, 0]} scale={[1, 0.8, 1]} castShadow>
            <sphereGeometry args={[0.13, 12, 10]} />
            <meshStandardMaterial color={TEA.copper} metalness={0.5} roughness={0.35} />
          </mesh>
          <mesh position={[0.15, 0.32, 0]} rotation={[0, 0, -0.8]}>
            <cylinderGeometry args={[0.012, 0.025, 0.14, 6]} />
            <meshStandardMaterial color={TEA.copper} metalness={0.5} roughness={0.35} />
          </mesh>
          <mesh position={[0, 0.42, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.08, 0.01, 5, 12, Math.PI]} />
            <Flat color="#2b211c" />
          </mesh>
          <group ref={steam}>
            {[0, 1, 2].map((i) => (
              <mesh key={i}>
                <sphereGeometry args={[0.025, 6, 5]} />
                <meshBasicMaterial color="#ffffff" transparent opacity={0.4} depthWrite={false} />
              </mesh>
            ))}
          </group>
        </group>
        {/* Tea caddy and a stack of cups. */}
        <mesh position={[0.25, 0.09, -0.1]} castShadow>
          <cylinderGeometry args={[0.07, 0.07, 0.18, 10]} />
          <Flat color="#3f6b4a" />
        </mesh>
        <mesh position={[0.25, 0.185, -0.1]}>
          <cylinderGeometry args={[0.072, 0.072, 0.02, 10]} />
          <Flat color={WORLD.lantern} />
        </mesh>
        {[0, 1, 2].map((i) => (
          <mesh key={i} position={[0.5, 0.025 + i * 0.035, 0.08]}>
            <cylinderGeometry args={[0.04, 0.03, 0.04, 10]} />
            <Flat color={TEA.porcelain} />
          </mesh>
        ))}
      </Counter>
    </group>
  );
}

/** Quầy cà phê: phin filters on glasses, a coffee tin, condensed milk and a kettle. */
export function CoffeeBar({ x, z }: PropOf<'coffeebar'>) {
  return (
    <group position={[x, 0, z]}>
      <Counter>
        {[-0.5, -0.3, -0.1].map((px) => (
          <group key={px} position={[px, 0, 0.05]}>
            <mesh position={[0, 0.045, 0]}>
              <cylinderGeometry args={[0.045, 0.04, 0.09, 10]} />
              <meshStandardMaterial color="#e8f0ef" transparent opacity={0.5} roughness={0.2} />
            </mesh>
            <mesh position={[0, 0.03, 0]}>
              <cylinderGeometry args={[0.038, 0.035, 0.05, 10]} />
              <Flat color="#3b2417" />
            </mesh>
            <mesh position={[0, 0.095, 0]}>
              <cylinderGeometry args={[0.06, 0.06, 0.008, 12]} />
              <meshStandardMaterial color={TEA.steel} metalness={0.6} roughness={0.3} />
            </mesh>
            <mesh position={[0, 0.135, 0]}>
              <cylinderGeometry args={[0.042, 0.036, 0.07, 12]} />
              <meshStandardMaterial color={TEA.steel} metalness={0.6} roughness={0.3} />
            </mesh>
          </group>
        ))}
        {/* Coffee tin. */}
        <mesh position={[0.2, 0.1, -0.12]} castShadow>
          <cylinderGeometry args={[0.08, 0.08, 0.2, 10]} />
          <Flat color="#7a3b26" />
        </mesh>
        <mesh position={[0.2, 0.1, -0.12]}>
          <cylinderGeometry args={[0.082, 0.082, 0.06, 10]} />
          <Flat color={WORLD.lantern} />
        </mesh>
        {/* Condensed milk. */}
        <mesh position={[0.38, 0.05, 0.1]}>
          <cylinderGeometry args={[0.04, 0.04, 0.1, 10]} />
          <Flat color="#e9eef5" />
        </mesh>
        <mesh position={[0.38, 0.05, 0.1]}>
          <cylinderGeometry args={[0.041, 0.041, 0.04, 10]} />
          <Flat color="#3a6db0" />
        </mesh>
        {/* Gooseneck kettle. */}
        <group position={[0.58, 0, -0.05]}>
          <mesh position={[0, 0.1, 0]} castShadow>
            <cylinderGeometry args={[0.08, 0.1, 0.2, 10]} />
            <meshStandardMaterial color={TEA.steel} metalness={0.6} roughness={0.3} />
          </mesh>
          <mesh position={[-0.11, 0.14, 0]} rotation={[0, 0, 0.7]}>
            <cylinderGeometry args={[0.01, 0.014, 0.2, 6]} />
            <meshStandardMaterial color={TEA.steel} metalness={0.6} roughness={0.3} />
          </mesh>
        </group>
      </Counter>
    </group>
  );
}

/** A clump of bamboo swaying a little in the breeze. */
export function Bamboo({ x, z }: PropOf<'bamboo'>) {
  const group = useRef<Group>(null);
  const seed = Math.abs(Math.sin(x * 12.9898 + z * 78.233)) * 10;
  useFrame(({ clock }) => {
    const t = clock.elapsedTime + seed;
    group.current?.children.forEach((stalk, i) => {
      stalk.rotation.z = Math.sin(t * 0.8 + i) * 0.025;
      stalk.rotation.x = Math.cos(t * 0.6 + i * 1.7) * 0.02;
    });
  });
  const stalks = Array.from({ length: 7 }, (_, i) => {
    const a = i * 2.4 + seed;
    const r = i === 0 ? 0 : 0.22 + ((i * 37) % 10) / 40;
    return { px: Math.cos(a) * r, pz: Math.sin(a) * r, h: 3.6 + ((i * 53) % 10) / 6 };
  });
  return (
    <group position={[x, 0, z]} ref={group} userData={{ fadeable: true }}>
      {stalks.map(({ px, pz, h }, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: generated once
        <group key={i} position={[px, 0, pz]}>
          <mesh position={[0, h / 2, 0]} castShadow>
            <cylinderGeometry args={[0.045, 0.055, h, 6]} />
            <Flat color={i % 2 ? TEA.bamboo : TEA.bambooDark} />
          </mesh>
          {Array.from({ length: Math.floor(h / 0.6) }, (_, k) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: joints along the stalk
            <mesh key={k} position={[0, 0.6 * (k + 1), 0]}>
              <cylinderGeometry args={[0.058, 0.058, 0.04, 6]} />
              <Flat color={TEA.bambooDark} />
            </mesh>
          ))}
          {[0, 1, 2].map((k) => (
            <mesh
              key={k}
              position={[
                Math.cos(k * 2.1 + i) * 0.3,
                h - 0.3 - k * 0.45,
                Math.sin(k * 2.1 + i) * 0.3,
              ]}
              rotation={[0.4, k * 2.1 + i, 0.9]}
              scale={[0.5, 0.12, 0.18]}
              castShadow
            >
              <sphereGeometry args={[0.6, 6, 4]} />
              <Flat color={TEA.leaf} />
            </mesh>
          ))}
        </group>
      ))}
    </group>
  );
}
