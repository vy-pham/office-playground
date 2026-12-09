import {
  CARO_SIZE,
  GAME_TABLES,
  GANH_SIZE,
  type GameView,
  ganhNeighbours,
  type Prop,
} from '@playground/shared';
import { usePresence } from '../presence';
import { WORLD } from './palette';
import { Flat } from './Scenery';

type PropOf<K extends Prop['kind']> = Extract<Prop, { kind: K }>;

const TOP_Y = 0.42;
const RED = '#c2412d';
const BLUE = '#2f6fa8';

/**
 * A low wooden table in the play yard with its game on top, showing the live board (pieces,
 * marks, stones), with a straw cushion on each side for the two players.
 */
export function GameTable({ x, z, game }: PropOf<'gametable'>) {
  const id = GAME_TABLES.find((t) => t.x === x && t.z === z)?.id;
  const view = usePresence((s) => (id ? s.games[id] : undefined));
  const big = game === 'baucua';
  const [w, d] = big ? [2, 1.4] : [1.4, 0.9];
  return (
    <group position={[x, 0, z]} userData={{ interactable: id }}>
      <mesh position={[0, TOP_Y - 0.04, 0]} castShadow receiveShadow>
        <boxGeometry args={[w, 0.08, d]} />
        <Flat color={WORLD.wood} />
      </mesh>
      {[-1, 1].flatMap((sx) =>
        [-1, 1].map((sz) => (
          <mesh
            key={`${sx}${sz}`}
            position={[sx * (w / 2 - 0.1), (TOP_Y - 0.08) / 2, sz * (d / 2 - 0.1)]}
            castShadow
          >
            <boxGeometry args={[0.1, TOP_Y - 0.08, 0.1]} />
            <Flat color={WORLD.woodDark} />
          </mesh>
        )),
      )}
      {!big &&
        [-1, 1].map((side) => (
          <mesh key={side} position={[0, 0.06, side * (d / 2 + 0.45)]} receiveShadow>
            <cylinderGeometry args={[0.32, 0.34, 0.12, 10]} />
            <Flat color="#c9a45c" />
          </mesh>
        ))}
      <group position={[0, TOP_Y, 0]}>
        {game === 'caro' && <CaroTop view={view} />}
        {game === 'ganh' && <GanhTop view={view} />}
        {game === 'oanquan' && <OanQuanTop view={view} />}
        {game === 'baucua' && <BauCuaTop view={view} />}
      </group>
    </group>
  );
}

function CaroTop({ view }: { view?: GameView }) {
  const s = 1.1;
  const step = s / CARO_SIZE;
  const cells = view?.game === 'caro' ? view.state.cells : [];
  return (
    <>
      <mesh position={[0, 0.005, 0]}>
        <boxGeometry args={[s + 0.04, 0.01, s * 0.62 + 0.04]} />
        <Flat color="#efe3c2" />
      </mesh>
      {/* Drawn squashed in z: the board is square, the table is not. */}
      <group scale={[1, 1, 0.62]}>
        {Array.from({ length: CARO_SIZE + 1 }, (_, i) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: grid lines
          <group key={i}>
            <mesh position={[-s / 2 + i * step, 0.012, 0]}>
              <boxGeometry args={[0.004, 0.002, s]} />
              <Flat color="#8d7b5a" />
            </mesh>
            <mesh position={[0, 0.012, -s / 2 + i * step]}>
              <boxGeometry args={[s, 0.002, 0.004]} />
              <Flat color="#8d7b5a" />
            </mesh>
          </group>
        ))}
        {cells.map((c, i) =>
          c < 0 ? null : (
            <mesh
              // biome-ignore lint/suspicious/noArrayIndexKey: board cells
              key={i}
              position={[
                -s / 2 + ((i % CARO_SIZE) + 0.5) * step,
                0.016,
                -s / 2 + (Math.floor(i / CARO_SIZE) + 0.5) * step,
              ]}
            >
              <cylinderGeometry args={[step * 0.38, step * 0.38, 0.008, 8]} />
              <Flat color={c === 0 ? RED : BLUE} />
            </mesh>
          ),
        )}
      </group>
    </>
  );
}

function GanhTop({ view }: { view?: GameView }) {
  const s = 0.72;
  const step = s / (GANH_SIZE - 1);
  const pos = (p: number) =>
    [-s / 2 + (p % GANH_SIZE) * step, -s / 2 + Math.floor(p / GANH_SIZE) * step] as const;
  const cells = view?.game === 'ganh' ? view.state.cells : [];
  const lines: Array<[number, number]> = [];
  for (let p = 0; p < GANH_SIZE * GANH_SIZE; p++) {
    for (const q of ganhNeighbours(p)) if (q > p) lines.push([p, q]);
  }
  return (
    <>
      <mesh position={[0, 0.005, 0]}>
        <boxGeometry args={[s + 0.14, 0.01, s + 0.14]} />
        <Flat color="#e8d6a8" />
      </mesh>
      {lines.map(([p, q]) => {
        const [x1, z1] = pos(p);
        const [x2, z2] = pos(q);
        const len = Math.hypot(x2 - x1, z2 - z1);
        return (
          <mesh
            key={`${p}-${q}`}
            position={[(x1 + x2) / 2, 0.012, (z1 + z2) / 2]}
            rotation={[0, -Math.atan2(z2 - z1, x2 - x1), 0]}
          >
            <boxGeometry args={[len, 0.002, 0.006]} />
            <Flat color="#7d6847" />
          </mesh>
        );
      })}
      {cells.map((c, p) => {
        if (c < 0) return null;
        const [px, pz] = pos(p);
        return (
          // biome-ignore lint/suspicious/noArrayIndexKey: board points
          <mesh key={p} position={[px, 0.03, pz]} castShadow>
            <cylinderGeometry args={[0.05, 0.055, 0.04, 10]} />
            <Flat color={c === 0 ? RED : BLUE} />
          </mesh>
        );
      })}
    </>
  );
}

/** Cell centres of the ô ăn quan board: mandarin half-moons at the ends, two rows between. */
function oqCell(i: number): [number, number] {
  const w = 0.19;
  if (i === 0) return [-3 * w, 0];
  if (i === 6) return [3 * w, 0];
  if (i <= 5) return [(i - 3) * w, w / 2];
  return [(9 - i) * w, -w / 2];
}

function OanQuanTop({ view }: { view?: GameView }) {
  const st = view?.game === 'oanquan' ? view.state : null;
  return (
    <>
      <mesh position={[0, 0.005, 0]}>
        <boxGeometry args={[1.3, 0.01, 0.5]} />
        <Flat color="#d8c49a" />
      </mesh>
      {Array.from({ length: 12 }, (_, i) => {
        const [cx, cz] = oqCell(i);
        const quan = i === 0 || i === 6;
        const n = st?.cells[i] ?? (quan ? 0 : 5);
        const bigStone = st ? (i === 0 ? st.big[0] : i === 6 ? st.big[1] : false) : quan;
        return (
          // biome-ignore lint/suspicious/noArrayIndexKey: board cells
          <group key={i} position={[cx, 0.012, cz]}>
            <mesh>
              {quan ? (
                <cylinderGeometry args={[0.17, 0.17, 0.004, 14, 1, false, 0, Math.PI]} />
              ) : (
                <boxGeometry args={[0.17, 0.004, 0.17]} />
              )}
              <Flat color="#b59a68" />
            </mesh>
            {bigStone && (
              <mesh position={[i === 0 ? -0.06 : 0.06, 0.03, 0]}>
                <sphereGeometry args={[0.035, 8, 6]} />
                <Flat color="#5c564e" />
              </mesh>
            )}
            {Array.from({ length: Math.min(n, 14) }, (_, k) => (
              <mesh
                // biome-ignore lint/suspicious/noArrayIndexKey: stones
                key={k}
                position={[
                  Math.cos(k * 2.4) * 0.018 * Math.sqrt(k + 1),
                  0.012 + Math.floor(k / 7) * 0.012,
                  Math.sin(k * 2.4) * 0.018 * Math.sqrt(k + 1),
                ]}
              >
                <sphereGeometry args={[0.012, 5, 4]} />
                <Flat color="#e9e2d2" />
              </mesh>
            ))}
          </group>
        );
      })}
    </>
  );
}

const FACE_COLORS = ['#e08a2c', '#8fae4a', '#d35b3d', '#4f86b8', '#b8433a', '#e39a8a'];

function BauCuaTop({ view }: { view?: GameView }) {
  const bc = view?.game === 'baucua' ? view : null;
  const shaking = bc?.phase === 'shaking';
  return (
    <>
      {FACE_COLORS.map((color, i) => (
        <mesh key={color} position={[-0.5 + (i % 3) * 0.5, 0.006, -0.25 + Math.floor(i / 3) * 0.5]}>
          <boxGeometry args={[0.44, 0.01, 0.44]} />
          <Flat color={color} />
        </mesh>
      ))}
      {/* The plate and the bowl over it (lifted when the dice show). */}
      <group position={[0, 0, 0.62]}>
        <mesh position={[0, 0.01, 0]}>
          <cylinderGeometry args={[0.2, 0.2, 0.02, 14]} />
          <Flat color="#efe8da" />
        </mesh>
        <mesh
          position={[shaking ? 0.02 : 0, bc?.phase === 'result' ? 0.3 : 0.08, 0]}
          rotation={[Math.PI, 0, shaking ? 0.15 : 0]}
        >
          <sphereGeometry args={[0.17, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2]} />
          <Flat color="#7a4b33" />
        </mesh>
      </group>
    </>
  );
}
