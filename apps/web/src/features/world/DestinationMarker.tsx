import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import type { Group, Mesh, MeshBasicMaterial } from 'three';
import { route } from './input';

/** A soft pulsing ring where you clicked; disappears when you arrive or take the keys. */
export function DestinationMarker() {
  const group = useRef<Group>(null);
  const ring = useRef<Mesh>(null);
  const placed = useRef<unknown>(null);
  const born = useRef(0);

  useFrame(({ clock }) => {
    const g = group.current;
    const target = route.target;
    if (!g) return;
    g.visible = target !== null;
    if (!target) return;
    const t = clock.elapsedTime;
    if (placed.current !== target) {
      placed.current = target;
      born.current = t;
      g.position.set(target.x, 0.06, target.z);
    }
    // Drops in from slightly larger, then breathes gently.
    const age = t - born.current;
    const intro = Math.max(0, 1 - age / 0.25);
    const pulse = 1 + Math.sin(age * 5) * 0.06;
    g.scale.setScalar(pulse + intro * 0.6);
    if (ring.current) {
      (ring.current.material as MeshBasicMaterial).opacity = 0.85 - intro * 0.5;
    }
  });

  return (
    <group ref={group} visible={false}>
      <mesh ref={ring} rotation={[-Math.PI / 2, 0, 0]}>
        {/* Dark ring with a light core reads on both grass and pale paving. */}
        <ringGeometry args={[0.3, 0.44, 32]} />
        <meshBasicMaterial color="#1c231f" transparent depthWrite={false} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.005, 0]}>
        <circleGeometry args={[0.3, 32]} />
        <meshBasicMaterial color="#fbf7ea" transparent opacity={0.55} depthWrite={false} />
      </mesh>
    </group>
  );
}
