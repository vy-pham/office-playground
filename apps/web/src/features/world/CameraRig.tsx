import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useRef } from 'react';
import { type Object3D, Plane, Raycaster, Vector2, Vector3 } from 'three';
import { camera, goTo, input, player } from './input';
import { interactWith } from './interact';
import { usePresence } from './presence';

const FOLLOW = 6;
const YAW_SPEED = 1.8;

/** A press that moves less than this (px) and is released within TAP_MS counts as a click. */
const TAP_SLOP = 6;
const TAP_MS = 500;

const GROUND = new Plane(new Vector3(0, 1, 0), 0);

/**
 * Third-person camera orbiting the player, and the mouse controls:
 * left click (or tap) walks there, right-drag or Q/E turns the view, the wheel zooms.
 * Keyboard movement is camera-relative, so "up" always walks away from the viewer.
 */
/**
 * What usable thing is under the pointer: walks up from the mesh hit to the group marked
 * with `userData.interactable`. A bench resolves to the free seat nearest the click.
 */
function thingAt(hit: { object: Object3D; point: Vector3 } | undefined): string | null {
  let o: Object3D | null = hit?.object ?? null;
  while (o && !o.userData.interactable) o = o.parent;
  if (!o || !hit) return null;
  if (o.userData.interactable !== 'bench') return o.userData.interactable as string;
  const seats = o.userData.seats as string[];
  const taken = new Set(Object.values(usePresence.getState().players).map((p) => p.seat));
  const free = seats.filter((id) => !taken.has(id));
  const candidates = free.length > 0 ? free : seats;
  const local = o.worldToLocal(hit.point.clone());
  // Seat 0 is on the bench's −x half, seat 1 on +x (in its own frame).
  return (local.x < 0 ? candidates[0] : candidates[candidates.length - 1]) ?? null;
}

export function CameraRig() {
  const { camera: cam, gl, scene } = useThree();
  const look = useRef(new Vector3(player.x, 1, player.z));
  const desired = useRef(new Vector3());
  const focus = useRef(new Vector3());

  useEffect(() => {
    const el = gl.domElement;
    const ray = new Raycaster();
    const hit = new Vector3();
    let press: { id: number; x: number; y: number; at: number } | null = null;
    let turning: { id: number; x: number; y: number } | null = null;
    /** Fingers on the screen: one dragging turns the camera, two pinching zoom. */
    const touches = new Map<number, { x: number; y: number }>();
    let pinch: number | null = null;
    const spread = () => {
      const [a, b] = [...touches.values()];
      return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : null;
    };
    // The browser must not scroll or zoom the page under the fingers.
    el.style.touchAction = 'none';

    const aim = (clientX: number, clientY: number) => {
      const r = el.getBoundingClientRect();
      const ndc = new Vector2(
        ((clientX - r.left) / r.width) * 2 - 1,
        -((clientY - r.top) / r.height) * 2 + 1,
      );
      ray.setFromCamera(ndc, cam);
    };
    /** Where on the ground the pointer is, or null when it points at the sky. */
    const groundAt = (clientX: number, clientY: number) => {
      aim(clientX, clientY);
      return ray.ray.intersectPlane(GROUND, hit) ? { x: hit.x, z: hit.z } : null;
    };
    /** The usable thing under the pointer (nearest hit only: no clicking through walls). */
    const pick = (clientX: number, clientY: number) => {
      aim(clientX, clientY);
      const hits = ray.intersectObjects(scene.children, true).filter((h) => h.object.visible);
      return thingAt(hits[0]);
    };
    let lastHover = 0;

    const onDown = (e: PointerEvent) => {
      if (!input.enabled) return;
      if (e.pointerType === 'touch') {
        touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (touches.size === 2) {
          // A second finger: zoom, not a tap or a turn.
          press = null;
          turning = null;
          pinch = spread();
          return;
        }
      }
      if (e.button === 2) {
        turning = { id: e.pointerId, x: e.clientX, y: e.clientY };
        el.setPointerCapture(e.pointerId);
        el.style.cursor = 'grabbing';
      } else if (e.button === 0) {
        press = { id: e.pointerId, x: e.clientX, y: e.clientY, at: performance.now() };
      }
    };
    const onMove = (e: PointerEvent) => {
      if (!turning && e.pointerType === 'mouse' && performance.now() - lastHover > 80) {
        lastHover = performance.now();
        el.style.cursor = input.enabled && pick(e.clientX, e.clientY) ? 'pointer' : '';
      }
      if (e.pointerType === 'touch' && touches.has(e.pointerId)) {
        touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
        const now = spread();
        if (pinch && now) {
          camera.distance = Math.min(
            camera.maxDistance,
            Math.max(camera.minDistance, camera.distance * (pinch / now)),
          );
          pinch = now;
          return;
        }
        // One finger dragged past a tap: turn the camera with it.
        if (
          !turning &&
          press?.id === e.pointerId &&
          Math.hypot(e.clientX - press.x, e.clientY - press.y) >= TAP_SLOP
        ) {
          turning = { id: e.pointerId, x: e.clientX, y: e.clientY };
          // A drag, never a tap, even if it ends where it started.
          press = null;
        }
      }
      if (turning && e.pointerId === turning.id) {
        camera.yaw -= (e.clientX - turning.x) * 0.006;
        // Dragging up tilts the view up towards the sky.
        camera.pitch = Math.min(
          camera.maxPitch,
          Math.max(camera.minPitch, camera.pitch + (e.clientY - turning.y) * 0.004),
        );
        turning.x = e.clientX;
        turning.y = e.clientY;
      }
    };
    const lift = (e: PointerEvent) => {
      touches.delete(e.pointerId);
      if (touches.size < 2) pinch = null;
    };
    const onUp = (e: PointerEvent) => {
      lift(e);
      if (turning?.id === e.pointerId) {
        turning = null;
        el.style.cursor = '';
      }
      if (press?.id === e.pointerId) {
        const tap =
          Math.hypot(e.clientX - press.x, e.clientY - press.y) < TAP_SLOP &&
          performance.now() - press.at < TAP_MS;
        press = null;
        if (!tap) return;
        const thing = pick(e.clientX, e.clientY);
        if (thing) {
          interactWith(thing);
          return;
        }
        const target = groundAt(e.clientX, e.clientY);
        if (target) goTo(target);
      }
    };
    const onCancel = (e: PointerEvent) => {
      lift(e);
      if (turning?.id === e.pointerId) turning = null;
      if (press?.id === e.pointerId) press = null;
      el.style.cursor = '';
    };
    // Right-drag turns the camera, so the browser menu must not pop up.
    const onContextMenu = (e: MouseEvent) => e.preventDefault();
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      camera.distance = Math.min(
        camera.maxDistance,
        Math.max(camera.minDistance, camera.distance * (1 + Math.sign(e.deltaY) * 0.1)),
      );
    };
    el.addEventListener('pointerdown', onDown);
    el.addEventListener('pointermove', onMove);
    el.addEventListener('pointerup', onUp);
    el.addEventListener('pointercancel', onCancel);
    el.addEventListener('contextmenu', onContextMenu);
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => {
      el.removeEventListener('pointerdown', onDown);
      el.removeEventListener('pointermove', onMove);
      el.removeEventListener('pointerup', onUp);
      el.removeEventListener('pointercancel', onCancel);
      el.removeEventListener('contextmenu', onContextMenu);
      el.removeEventListener('wheel', onWheel);
    };
  }, [gl, cam, scene]);

  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 0.1);
    if (input.enabled) {
      if (input.keys.has('KeyQ')) camera.yaw += YAW_SPEED * dt;
      if (input.keys.has('KeyE')) camera.yaw -= YAW_SPEED * dt;
    }
    const horizontal = Math.cos(camera.pitch) * camera.distance;
    desired.current.set(
      player.x + Math.sin(camera.yaw) * horizontal,
      1 + Math.sin(camera.pitch) * camera.distance,
      player.z + Math.cos(camera.yaw) * horizontal,
    );
    const k = 1 - Math.exp(-FOLLOW * dt);
    cam.position.lerp(desired.current, k);
    look.current.lerp(focus.current.set(player.x, 1, player.z), k);
    cam.lookAt(look.current);
  });

  return null;
}
