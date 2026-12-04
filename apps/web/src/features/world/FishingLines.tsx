import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import {
  BufferAttribute,
  BufferGeometry,
  type Group,
  LineBasicMaterial,
  Line as ThreeLine,
} from 'three';
import { player } from './input';
import { remotes, usePresence } from './presence';
import { rendered } from './rendered';

/** At most this many lines in the water at once (more anglers just show no line). */
const POOL = 8;
const SEGMENTS = 8;

/**
 * Lines from rod tips to bobbers for everyone fishing. The bobber bobs gently, then dips
 * and splashes when a fish bites (at `biteAt`, the same moment for everyone).
 */
export function FishingLines() {
  const lines = useMemo(
    () =>
      Array.from({ length: POOL }, () => {
        const geometry = new BufferGeometry();
        geometry.setAttribute(
          'position',
          new BufferAttribute(new Float32Array((SEGMENTS + 1) * 3), 3),
        );
        const line = new ThreeLine(geometry, new LineBasicMaterial({ color: '#f4f1e8' }));
        line.frustumCulled = false;
        line.visible = false;
        return line;
      }),
    [],
  );
  const bobbers = useRef<Array<Group | null>>([]);

  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    const now = Date.now();
    const selfId = usePresence.getState().selfId;
    const fishers: Array<{ id: string; fishing: NonNullable<typeof player.fishing> }> = [];
    if (player.fishing && selfId) fishers.push({ id: selfId, fishing: player.fishing });
    for (const [id, r] of remotes) if (r.fishing) fishers.push({ id, fishing: r.fishing });

    for (let i = 0; i < POOL; i++) {
      const line = lines[i] as ThreeLine;
      const bobber = bobbers.current[i];
      const f = fishers[i];
      const at = f ? rendered.get(f.id) : undefined;
      if (!f || !at) {
        line.visible = false;
        if (bobber) bobber.visible = false;
        continue;
      }
      const bite = now >= f.fishing.biteAt;
      const seed = i * 1.7;
      // Bobbing on the ripples; tugged under while a fish is on.
      const y = bite
        ? -0.06 + Math.sin(t * 18 + seed) * 0.04
        : 0.03 + Math.sin(t * 2.2 + seed) * 0.015;
      if (bobber) {
        bobber.visible = true;
        bobber.position.set(f.fishing.x, y, f.fishing.z);
        const ring = bobber.children[1];
        if (ring) {
          ring.visible = bite;
          const e = (t * 1.8) % 1;
          ring.scale.setScalar(0.4 + e * 1.4);
          ring.position.y = -y + 0.01;
        }
      }
      // The rod tip: ahead of the hands and up.
      const tip = {
        x: at.x + Math.sin(at.facing) * 1.75,
        y: 1.72,
        z: at.z + Math.cos(at.facing) * 1.75,
      };
      const pos = line.geometry.getAttribute('position') as BufferAttribute;
      for (let k = 0; k <= SEGMENTS; k++) {
        const u = k / SEGMENTS;
        // A slack line sags; a tight one (fish on) is nearly straight.
        const sag = (bite ? 0.08 : 0.35) * Math.sin(u * Math.PI);
        pos.setXYZ(
          k,
          tip.x + (f.fishing.x - tip.x) * u,
          tip.y + (y + 0.06 - tip.y) * u - sag,
          tip.z + (f.fishing.z - tip.z) * u,
        );
      }
      pos.needsUpdate = true;
      line.visible = true;
    }
  });

  return (
    <group>
      {lines.map((line, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: a fixed pool
        <primitive key={i} object={line} />
      ))}
      {lines.map((_, i) => (
        <group
          // biome-ignore lint/suspicious/noArrayIndexKey: a fixed pool
          key={i}
          visible={false}
          ref={(g) => {
            bobbers.current[i] = g;
          }}
        >
          <group>
            <mesh position={[0, 0.03, 0]}>
              <sphereGeometry args={[0.045, 8, 6]} />
              <meshStandardMaterial color="#e0402c" />
            </mesh>
            <mesh position={[0, -0.01, 0]}>
              <sphereGeometry args={[0.04, 8, 6]} />
              <meshStandardMaterial color="#f4f1e8" />
            </mesh>
          </group>
          <mesh rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry args={[0.12, 0.16, 20]} />
            <meshBasicMaterial color="#ffffff" transparent opacity={0.6} depthWrite={false} />
          </mesh>
        </group>
      ))}
    </group>
  );
}
