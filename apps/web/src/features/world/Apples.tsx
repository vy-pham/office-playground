import { interactableById } from '@playground/shared';
import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import type { Group, Mesh } from 'three';
import { fx, LEAF_FALL_SECONDS, nowSeconds } from './fx';
import { type AppleState, usePresence } from './presence';

/** Apples on the ground (anyone can pick one up), falling from the tree when just kicked. */
export function Apples() {
  const apples = usePresence((s) => s.apples);
  return (
    <>
      {apples.map((a) => (
        <Apple key={a.id} apple={a} />
      ))}
    </>
  );
}

const FALL_SECONDS = 0.7;
const REST_Y = 0.08;

function Apple({ apple }: { apple: AppleState }) {
  const group = useRef<Group>(null);
  const from = useMemo(() => {
    const tree = interactableById(apple.tree);
    if (!tree) return { x: apple.x, z: apple.z };
    // Out of the canopy, on the apple's side of the trunk.
    const dx = apple.x - tree.x;
    const dz = apple.z - tree.z;
    const d = Math.hypot(dx, dz) || 1;
    return { x: tree.x + (dx / d) * 0.6, z: tree.z + (dz / d) * 0.6 };
  }, [apple]);

  useFrame(() => {
    const g = group.current;
    if (!g) return;
    const e = apple.fellAt ? nowSeconds() - apple.fellAt : 99;
    if (e >= FALL_SECONDS + 0.5) {
      g.position.set(apple.x, REST_Y, apple.z);
      return;
    }
    // Drop from the canopy, then one small bounce.
    const t = Math.min(1, e / FALL_SECONDS);
    const y =
      e < FALL_SECONDS
        ? 2.3 + (REST_Y - 2.3) * t * t
        : REST_Y + Math.sin(((e - FALL_SECONDS) / 0.5) * Math.PI) * 0.18;
    g.position.set(from.x + (apple.x - from.x) * t, y, from.z + (apple.z - from.z) * t);
    g.rotation.z = e * 6;
  });

  return (
    <group ref={group} position={[apple.x, REST_Y, apple.z]} userData={{ interactable: apple.id }}>
      <mesh castShadow>
        <sphereGeometry args={[0.1, 12, 10]} />
        <meshStandardMaterial color="#c8352b" roughness={0.6} />
      </mesh>
      <mesh position={[0, 0.11, 0]}>
        <cylinderGeometry args={[0.008, 0.008, 0.05, 4]} />
        <meshStandardMaterial color="#5a3b22" />
      </mesh>
      <mesh position={[0.03, 0.12, 0]} rotation={[0, 0, -0.9]} scale={[1, 0.45, 0.2]}>
        <sphereGeometry args={[0.04, 6, 4]} />
        <meshStandardMaterial color="#5f7a4f" flatShading />
      </mesh>
    </group>
  );
}

const LEAVES = 30;
const PER_BURST = 10;
const LEAF_COLOURS = ['#7f9a4f', '#a7b25a', '#d9a441'];

/** Leaves drifting down from shaken trees: a fixed pool of meshes, no React work per frame. */
export function FallingLeaves() {
  const refs = useRef<Array<Mesh | null>>([]);
  useFrame(() => {
    const now = nowSeconds();
    let used = 0;
    for (const burst of fx.leafBursts) {
      const e = now - burst.start;
      if (e > LEAF_FALL_SECONDS) continue;
      const tree = interactableById(burst.tree);
      if (!tree) continue;
      for (let i = 0; i < PER_BURST && used < LEAVES; i++, used++) {
        const leaf = refs.current[used];
        if (!leaf) continue;
        // Each leaf: its own spot in the canopy, a swaying spiral down.
        const r = (burst.seed * 97 + i * 37) % 1;
        const angle = (burst.seed + i / PER_BURST) * Math.PI * 2;
        const spread = 0.4 + r * 1.1 + e * 0.25;
        const fall = Math.min(1, e / (LEAF_FALL_SECONDS * (0.7 + r * 0.3)));
        leaf.visible = true;
        leaf.position.set(
          tree.x + Math.cos(angle + e * 1.5) * spread,
          Math.max(0.03, 2.6 - fall * 2.6 + Math.sin(e * 5 + i) * 0.08),
          tree.z + Math.sin(angle + e * 1.5) * spread,
        );
        leaf.rotation.set(e * 3 + i, e * 2, Math.sin(e * 4 + i) * 0.8);
      }
    }
    for (let i = used; i < LEAVES; i++) {
      const leaf = refs.current[i];
      if (leaf) leaf.visible = false;
    }
  });
  return (
    <>
      {Array.from({ length: LEAVES }, (_, i) => (
        <mesh
          // biome-ignore lint/suspicious/noArrayIndexKey: a fixed pool
          key={i}
          visible={false}
          scale={[1, 0.12, 0.6]}
          ref={(m) => {
            refs.current[i] = m;
          }}
        >
          <sphereGeometry args={[0.09, 6, 4]} />
          <meshStandardMaterial color={LEAF_COLOURS[i % 3]} flatShading />
        </mesh>
      ))}
    </>
  );
}
