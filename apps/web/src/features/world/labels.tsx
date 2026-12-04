import { useFrame, useThree } from '@react-three/fiber';
import { type ReactNode, useCallback, useRef } from 'react';
import { Vector3 } from 'three';

/**
 * Screen-space labels for 3D things (name tags, gate signs).
 *
 * Labels are plain DOM in the HUD; a projector inside the canvas moves them every frame by
 * writing `transform` directly. No React work per frame, and no extra React roots (drei's
 * <Html> creates one per label, which StrictMode double-mounting breaks in React 19).
 */

interface Anchor {
  x: number;
  y: number;
  z: number;
  el: HTMLElement | null;
}

const anchors = new Map<string, Anchor>();

function anchor(id: string): Anchor {
  let a = anchors.get(id);
  if (!a) {
    a = { x: 0, y: 0, z: 0, el: null };
    anchors.set(id, a);
  }
  return a;
}

/** Moves a label's 3D anchor point (call from useFrame for moving things). */
export function setAnchor(id: string, x: number, y: number, z: number) {
  const a = anchor(id);
  a.x = x;
  a.y = y;
  a.z = z;
}

/** Forget an anchor whose thing is gone for good (someone left). */
export function removeAnchor(id: string) {
  anchors.delete(id);
}

/** Inside <Canvas>: projects every anchored label onto the screen. */
export function LabelProjector() {
  const { camera, size } = useThree();
  const v = useRef(new Vector3());
  useFrame(() => {
    for (const a of anchors.values()) {
      if (!a.el) continue;
      v.current.set(a.x, a.y, a.z).project(camera);
      // Behind the camera or far outside the view: hide.
      if (v.current.z > 1 || Math.abs(v.current.x) > 1.3 || Math.abs(v.current.y) > 1.3) {
        a.el.style.visibility = 'hidden';
        continue;
      }
      const px = ((v.current.x + 1) / 2) * size.width;
      const py = ((1 - v.current.y) / 2) * size.height;
      a.el.style.visibility = 'visible';
      a.el.style.transform = `translate3d(${px}px, ${py}px, 0) translate(-50%, -100%)`;
    }
  });
  // No priority argument: a positive one would switch off R3F's automatic rendering.
  // Same-priority callbacks run in mount order, so mount this after the camera rig.
  return null;
}

/** A label pinned to anchor `id`. Starts hidden until the projector places it. */
export function WorldLabel({
  id,
  position,
  children,
}: {
  id: string;
  /** Static position; omit for anchors moved with setAnchor. */
  position?: [number, number, number];
  children: ReactNode;
}) {
  if (position) setAnchor(id, ...position);
  // Only attach/detach the element; the anchor (and its position) outlives remounts.
  // StrictMode calls refs with null and then the element again.
  const ref = useCallback(
    (el: HTMLDivElement | null) => {
      if (el) anchor(id).el = el;
      else {
        const a = anchors.get(id);
        if (a) a.el = null;
      }
    },
    [id],
  );
  return (
    <div
      ref={ref}
      className="pointer-events-none absolute top-0 left-0 will-change-transform"
      style={{ visibility: 'hidden' }}
    >
      {children}
    </div>
  );
}
