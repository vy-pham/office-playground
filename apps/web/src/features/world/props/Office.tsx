import {
  DESK_CHAIRS,
  type DeskDecor,
  FOCUS_CHAIRS,
  MEETING_CHAIRS,
  type Prop,
} from '@playground/shared';
import { useEffect, useMemo } from 'react';
import { SRGBColorSpace, VideoTexture } from 'three';
import { useDesks } from '../desks';
import { usePresence } from '../presence';
import { useVoice } from '../voice';
import { WORLD } from './palette';
import { Flat } from './Scenery';

type PropOf<K extends Prop['kind']> = Extract<Prop, { kind: K }>;

const OFFICE = {
  floor: '#d2b48c',
  plank: '#c3a47a',
  desk: '#e9dcc3',
  deskLeg: '#6b5444',
  chair: '#3f5b6b',
  chairDark: '#2f4552',
  screen: '#1f2a33',
  glow: '#9cc9e8',
  brass: '#c9a55a',
  pot: '#c2724f',
  leaf: '#5f8a4f',
} as const;

/** Where things stand on a desk (left, right, front right), in the desk's own frame. */
const DECOR_SLOTS: Array<[number, number]> = [
  [-0.56, -0.12],
  [0.56, -0.12],
  [0.5, 0.2],
];
/** The desktop's height. */
const TOP = 0.74;

/** A work desk with a screen and keyboard, its chair, and what its owner put on it. */
export function Desk({ x, z }: PropOf<'desk'>) {
  const index = DESK_CHAIRS.findIndex((c) => c.x === x && Math.abs(c.z - z) < 1);
  const chair = DESK_CHAIRS[index];
  const desk = useDesks((s) => s.desks[`desk:${index}`]);
  return (
    <group position={[x, 0, z]} userData={chair ? { interactable: chair.id } : undefined}>
      {/* Desktop and legs */}
      <mesh position={[0, TOP - 0.03, 0]} castShadow receiveShadow>
        <boxGeometry args={[1.5, 0.06, 0.76]} />
        <Flat color={OFFICE.desk} />
      </mesh>
      {[-0.68, 0.68].map((dx) => (
        <mesh key={dx} position={[dx, (TOP - 0.06) / 2, 0]} castShadow>
          <boxGeometry args={[0.06, TOP - 0.06, 0.66]} />
          <Flat color={OFFICE.deskLeg} />
        </mesh>
      ))}
      {/* A modesty panel at the back */}
      <mesh position={[0, 0.42, -0.34]}>
        <boxGeometry args={[1.3, 0.44, 0.03]} />
        <Flat color={OFFICE.deskLeg} />
      </mesh>
      {/* Screen on a stand, facing the chair */}
      <mesh position={[0, TOP + 0.08, -0.2]}>
        <boxGeometry args={[0.08, 0.16, 0.06]} />
        <Flat color={OFFICE.screen} />
      </mesh>
      <mesh position={[0, TOP + 0.32, -0.2]} castShadow>
        <boxGeometry args={[0.66, 0.38, 0.04]} />
        <Flat color={OFFICE.screen} />
      </mesh>
      <mesh position={[0, TOP + 0.32, -0.177]}>
        <planeGeometry args={[0.6, 0.32]} />
        <meshStandardMaterial
          color={OFFICE.glow}
          emissive={OFFICE.glow}
          emissiveIntensity={desk ? 0.55 : 0.15}
        />
      </mesh>
      {/* Keyboard */}
      <mesh position={[0, TOP + 0.012, 0.12]}>
        <boxGeometry args={[0.44, 0.025, 0.14]} />
        <Flat color="#d9d4ca" />
      </mesh>
      {/* Nameplate on the front edge: brass when the desk is someone's */}
      <mesh position={[0, TOP + 0.04, 0.33]} rotation={[-0.5, 0, 0]}>
        <boxGeometry args={[0.32, 0.08, 0.02]} />
        <Flat color={desk ? OFFICE.brass : WORLD.stone} />
      </mesh>
      {desk?.decor.map((item, i) => {
        const [dx, dz] = DECOR_SLOTS[i] ?? [0, 0];
        return (
          <group key={item} position={[dx, TOP, dz]} scale={1.4}>
            <DecorItem item={item} />
          </group>
        );
      })}
      <Chair z={chair ? chair.z - z : 0.75} />
    </group>
  );
}

/** An office chair, its back to the south (you sit facing the desk). */
function Chair({ z }: { z: number }) {
  return (
    <group position={[0, 0, z]}>
      <mesh position={[0, 0.44, 0]} castShadow>
        <boxGeometry args={[0.5, 0.08, 0.48]} />
        <Flat color={OFFICE.chair} />
      </mesh>
      <mesh position={[0, 0.72, 0.24]} castShadow>
        <boxGeometry args={[0.48, 0.5, 0.07]} />
        <Flat color={OFFICE.chair} />
      </mesh>
      <mesh position={[0, 0.22, 0]}>
        <cylinderGeometry args={[0.035, 0.035, 0.38, 6]} />
        <Flat color={OFFICE.chairDark} />
      </mesh>
      {[0, 1, 2, 3, 4].map((i) => {
        const a = (i / 5) * Math.PI * 2;
        return (
          <mesh
            key={i}
            position={[Math.sin(a) * 0.17, 0.04, Math.cos(a) * 0.17]}
            rotation={[0, a, 0]}
          >
            <boxGeometry args={[0.05, 0.04, 0.34]} />
            <Flat color={OFFICE.chairDark} />
          </mesh>
        );
      })}
    </group>
  );
}

/** One of the things you can put on your desk, standing on the desktop. */
function DecorItem({ item }: { item: DeskDecor }) {
  switch (item) {
    case 'plant':
      return (
        <group>
          <Pot />
          {[0, 1, 2, 3].map((i) => (
            <mesh
              key={i}
              position={[Math.sin(i * 1.6) * 0.04, 0.2, Math.cos(i * 1.6) * 0.04]}
              rotation={[Math.sin(i * 1.6) * 0.5, 0, Math.cos(i * 1.6) * 0.5]}
            >
              <coneGeometry args={[0.05, 0.2, 4]} />
              <Flat color={OFFICE.leaf} />
            </mesh>
          ))}
        </group>
      );
    case 'cactus':
      return (
        <group>
          <Pot />
          <mesh position={[0, 0.17, 0]}>
            <capsuleGeometry args={[0.04, 0.1, 3, 6]} />
            <Flat color="#6f9a55" />
          </mesh>
          <mesh position={[0.05, 0.19, 0]} rotation={[0, 0, -0.6]}>
            <capsuleGeometry args={[0.02, 0.04, 2, 5]} />
            <Flat color="#6f9a55" />
          </mesh>
        </group>
      );
    case 'mug':
      return (
        <group>
          <mesh position={[0, 0.05, 0]}>
            <cylinderGeometry args={[0.045, 0.04, 0.1, 8]} />
            <Flat color="#f4efe6" />
          </mesh>
          <mesh position={[0.05, 0.05, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.025, 0.008, 4, 8]} />
            <Flat color="#f4efe6" />
          </mesh>
          <mesh position={[0, 0.095, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <circleGeometry args={[0.038, 8]} />
            <Flat color="#5b3a26" />
          </mesh>
        </group>
      );
    case 'frame':
      return (
        <group rotation={[-0.25, 0.3, 0]} position={[0, 0.09, 0]}>
          <mesh>
            <boxGeometry args={[0.16, 0.2, 0.02]} />
            <Flat color={WORLD.wood} />
          </mesh>
          <mesh position={[0, 0, 0.011]}>
            <planeGeometry args={[0.12, 0.16]} />
            <Flat color={WORLD.notes[3]} />
          </mesh>
          <mesh position={[0, -0.03, 0.012]}>
            <circleGeometry args={[0.035, 6]} />
            <Flat color={WORLD.lotus} />
          </mesh>
        </group>
      );
    case 'lamp':
      return (
        <group>
          <mesh position={[0, 0.01, 0]}>
            <cylinderGeometry args={[0.06, 0.07, 0.02, 8]} />
            <Flat color="#2a2622" />
          </mesh>
          <mesh position={[0, 0.16, 0]} rotation={[0, 0, 0.2]}>
            <cylinderGeometry args={[0.01, 0.01, 0.3, 4]} />
            <Flat color="#2a2622" />
          </mesh>
          <mesh position={[-0.04, 0.3, 0]} rotation={[0, 0, -0.5]}>
            <coneGeometry args={[0.07, 0.1, 8, 1, true]} />
            <Flat color={WORLD.lacquer} />
          </mesh>
          <mesh position={[-0.02, 0.27, 0]}>
            <sphereGeometry args={[0.025, 6, 4]} />
            <meshStandardMaterial
              color={WORLD.lantern}
              emissive={WORLD.lantern}
              emissiveIntensity={1.2}
            />
          </mesh>
        </group>
      );
    case 'books':
      return (
        <group>
          {['#8f4a3c', '#3f5b6b', '#c9a55a'].map((c, i) => (
            <mesh key={c} position={[0, 0.022 + i * 0.045, 0]} rotation={[0, i * 0.25, 0]}>
              <boxGeometry args={[0.2, 0.04, 0.14]} />
              <Flat color={c} />
            </mesh>
          ))}
        </group>
      );
    case 'duck':
      return (
        <group rotation={[0, 0.6, 0]}>
          <mesh position={[0, 0.05, 0]} scale={[1, 0.8, 1.2]}>
            <sphereGeometry args={[0.055, 8, 6]} />
            <Flat color="#f2cf4a" />
          </mesh>
          <mesh position={[0, 0.12, 0.035]}>
            <sphereGeometry args={[0.035, 8, 6]} />
            <Flat color="#f2cf4a" />
          </mesh>
          <mesh position={[0, 0.115, 0.075]} rotation={[Math.PI / 2, 0, 0]}>
            <coneGeometry args={[0.015, 0.03, 4]} />
            <Flat color="#e0893a" />
          </mesh>
        </group>
      );
    case 'globe':
      return (
        <group>
          <mesh position={[0, 0.01, 0]}>
            <cylinderGeometry args={[0.05, 0.06, 0.02, 8]} />
            <Flat color={WORLD.woodDark} />
          </mesh>
          <mesh position={[0, 0.06, 0]}>
            <cylinderGeometry args={[0.008, 0.008, 0.08, 4]} />
            <Flat color={OFFICE.brass} />
          </mesh>
          <mesh position={[0, 0.15, 0]} rotation={[0, 0, 0.4]}>
            <icosahedronGeometry args={[0.075, 1]} />
            <Flat color="#5d93b8" />
          </mesh>
          <mesh position={[0.02, 0.17, 0.05]}>
            <sphereGeometry args={[0.035, 5, 4]} />
            <Flat color={OFFICE.leaf} />
          </mesh>
        </group>
      );
  }
}

function Pot() {
  return (
    <mesh position={[0, 0.045, 0]}>
      <cylinderGeometry args={[0.055, 0.04, 0.09, 8]} />
      <Flat color={OFFICE.pot} />
    </mesh>
  );
}

/** Wooden floorboards under the desks. */
export function Floor({ minX, maxX, minZ, maxZ }: PropOf<'floor'>) {
  const w = maxX - minX;
  const d = maxZ - minZ;
  const planks = Math.floor(d / 0.6);
  return (
    <group position={[(minX + maxX) / 2, 0, (minZ + maxZ) / 2]}>
      <mesh position={[0, 0.03, 0]} receiveShadow>
        <boxGeometry args={[w, 0.06, d]} />
        <Flat color={OFFICE.floor} />
      </mesh>
      {Array.from({ length: planks }, (_, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: fixed list of seams
        <mesh key={i} position={[0, 0.061, -d / 2 + (i + 1) * 0.6]} receiveShadow>
          <boxGeometry args={[w, 0.002, 0.03]} />
          <Flat color={OFFICE.plank} />
        </mesh>
      ))}
    </group>
  );
}

/** The long table everyone works at together, with a tomato timer in the middle. */
export function FocusTable({ x, z }: PropOf<'focustable'>) {
  const phase = usePresence((s) => s.focus?.phase ?? 'idle');
  const tomato = phase === 'break' ? '#7fb069' : phase === 'focus' ? '#d9483b' : '#b9a99a';
  return (
    <group position={[x, 0, z]}>
      <mesh position={[0, TOP - 0.03, 0]} castShadow receiveShadow>
        <boxGeometry args={[3.4, 0.06, 1.0]} />
        <Flat color={WORLD.wood} />
      </mesh>
      {[-1.55, 1.55].map((dx) => (
        <mesh key={dx} position={[dx, (TOP - 0.06) / 2, 0]} castShadow>
          <boxGeometry args={[0.08, TOP - 0.06, 0.86]} />
          <Flat color={WORLD.woodDark} />
        </mesh>
      ))}
      {/* Laptops at each place */}
      {FOCUS_CHAIRS.map((c) => {
        const side = c.z < z ? -1 : 1;
        return (
          <group
            key={c.id}
            position={[c.x - x, TOP, side * 0.28]}
            rotation={[0, side < 0 ? Math.PI : 0, 0]}
          >
            <mesh position={[0, 0.01, 0]}>
              <boxGeometry args={[0.34, 0.02, 0.24]} />
              <Flat color="#cfd3d6" />
            </mesh>
            <mesh position={[0, 0.12, -0.12]} rotation={[-0.25, 0, 0]}>
              <boxGeometry args={[0.34, 0.22, 0.015]} />
              <Flat color="#cfd3d6" />
            </mesh>
          </group>
        );
      })}
      {/* The tomato: red while focusing, green on a break */}
      <group position={[0, TOP, 0]}>
        <mesh position={[0, 0.11, 0]} scale={[1, 0.85, 1]} castShadow>
          <sphereGeometry args={[0.13, 10, 8]} />
          <meshStandardMaterial
            color={tomato}
            flatShading
            emissive={tomato}
            emissiveIntensity={phase === 'idle' ? 0 : 0.35}
          />
        </mesh>
        <mesh position={[0, 0.22, 0]}>
          <coneGeometry args={[0.06, 0.05, 5]} />
          <Flat color={OFFICE.leaf} />
        </mesh>
      </group>
      {FOCUS_CHAIRS.map((c) => (
        <group
          key={c.id}
          position={[c.x - x, 0, c.z - z]}
          rotation={[0, c.z < z ? Math.PI : 0, 0]}
          userData={{ interactable: c.id }}
        >
          <Chair z={0} />
        </group>
      ))}
    </group>
  );
}

/** The meeting table: long side along z, four chairs down each side facing it. */
export function MeetingTable({ x, z }: PropOf<'meetingtable'>) {
  return (
    <group position={[x, 0, z]}>
      <mesh position={[0, TOP - 0.03, 0]} castShadow receiveShadow>
        <boxGeometry args={[1.2, 0.06, 3.4]} />
        <Flat color="#efe8da" />
      </mesh>
      {[-1.2, 1.2].map((dz) => (
        <mesh key={dz} position={[0, (TOP - 0.06) / 2, dz]} castShadow>
          <boxGeometry args={[0.7, TOP - 0.06, 0.1]} />
          <Flat color={OFFICE.deskLeg} />
        </mesh>
      ))}
      {/* A speakerphone in the middle */}
      <mesh position={[0, TOP + 0.02, 0]}>
        <cylinderGeometry args={[0.12, 0.14, 0.04, 3]} />
        <Flat color="#2a2622" />
      </mesh>
      {MEETING_CHAIRS.map((c) => (
        <group
          key={c.id}
          position={[c.x - x, 0, c.z - z]}
          // The chair's back away from the table.
          rotation={[0, c.x < x ? -Math.PI / 2 : Math.PI / 2, 0]}
          userData={{ interactable: c.id }}
        >
          <Chair z={0} />
        </group>
      ))}
    </group>
  );
}

/** The meeting room's wall screen: dark, or the screen someone is sharing. */
export function WallScreen({ x, z, w }: PropOf<'screen'>) {
  const shared = useVoice((s) => s.screen);
  const h = (w * 9) / 16;
  const texture = useMemo(() => {
    if (!shared) return null;
    const tex = new VideoTexture(shared.video);
    tex.colorSpace = SRGBColorSpace;
    return tex;
  }, [shared]);
  useEffect(() => () => texture?.dispose(), [texture]);
  return (
    <group position={[x, 0, z]}>
      {[-w / 2 + 0.15, w / 2 - 0.15].map((dx) => (
        <mesh key={dx} position={[dx, 0.5, -0.05]} castShadow>
          <boxGeometry args={[0.08, 1, 0.08]} />
          <Flat color="#2a2622" />
        </mesh>
      ))}
      <mesh position={[0, 0.95 + h / 2, -0.06]} castShadow>
        <boxGeometry args={[w + 0.1, h + 0.1, 0.08]} />
        <Flat color="#1d2226" />
      </mesh>
      <mesh position={[0, 0.95 + h / 2, -0.015]}>
        <planeGeometry args={[w, h]} />
        {texture ? (
          <meshBasicMaterial map={texture} toneMapped={false} />
        ) : (
          <meshStandardMaterial color={OFFICE.screen} emissive="#24323d" emissiveIntensity={0.4} />
        )}
      </mesh>
    </group>
  );
}

/** A soft carpet under the meeting room. */
export function Carpet({ minX, maxX, minZ, maxZ }: PropOf<'carpet'>) {
  return (
    <mesh position={[(minX + maxX) / 2, 0.02, (minZ + maxZ) / 2]} receiveShadow>
      <boxGeometry args={[maxX - minX, 0.04, maxZ - minZ]} />
      <Flat color="#8fa3a8" />
    </mesh>
  );
}
