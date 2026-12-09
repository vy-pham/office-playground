import type { AreaId } from '@playground/shared';
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useRef } from 'react';
import { type Material, type Mesh, type Object3D, Raycaster, Vector3 } from 'three';
import { player } from './input';

const FADED = 0.28;
const SPEED = 8;

/**
 * Fades scenery that stands between the camera and the player, so trees and roofs never
 * hide your character. Scenery opts in with `userData.fadeable = true` on its root group.
 */
export function Occlusion({ area }: { area: AreaId }) {
  const { scene, camera } = useThree();
  const roots = useRef<Object3D[]>([]);
  const opacity = useRef(new Map<Object3D, number>());
  const ray = useRef(new Raycaster());
  const target = useRef(new Vector3());
  const dir = useRef(new Vector3());

  const sinceScan = useRef(0);
  const scan = () => {
    const found: Object3D[] = [];
    scene.traverse((o) => {
      if (o.userData.fadeable) found.push(o);
    });
    roots.current = found;
    sinceScan.current = 0;
    for (const o of opacity.current.keys()) if (!found.includes(o)) opacity.current.delete(o);
  };

  // Each area mounts its own scenery, so look again whenever the area changes.
  // biome-ignore lint/correctness/useExhaustiveDependencies: area is the trigger.
  useEffect(scan, [scene, area]);

  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 0.1);
    // Scenery can also mount a little later (lazy models), so rescan now and then.
    sinceScan.current += dt;
    if (sinceScan.current > 2) scan();
    const hit = new Set<Object3D>();
    // Two rays (chest and head) so a canopy covering only the head still fades.
    for (const height of [0.8, 1.6]) {
      target.current.set(player.x, height, player.z);
      dir.current.subVectors(target.current, camera.position);
      const distance = dir.current.length();
      ray.current.set(camera.position, dir.current.normalize());
      ray.current.far = distance - 0.5;
      for (const i of ray.current.intersectObjects(roots.current, true)) {
        let o: Object3D | null = i.object;
        while (o && !o.userData.fadeable) o = o.parent;
        if (o) hit.add(o);
      }
    }

    for (const root of roots.current) {
      const current = opacity.current.get(root) ?? 1;
      const goal = hit.has(root) ? FADED : 1;
      if (current === goal) continue;
      const next =
        Math.abs(goal - current) < 0.01
          ? goal
          : current + (goal - current) * Math.min(1, dt * SPEED);
      opacity.current.set(root, next);
      root.traverse((o) => {
        const mesh = o as Mesh;
        if (!mesh.isMesh) return;
        const m = mesh.material as Material;
        // Shared materials (lantern glow) would fade every copy at once.
        if (m.userData.noFade) return;
        const transparent = next < 1;
        if (m.transparent !== transparent) {
          m.transparent = transparent;
          m.depthWrite = !transparent;
          m.needsUpdate = true;
        }
        m.opacity = next;
      });
    }
  });

  return null;
}
