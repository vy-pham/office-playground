import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useRef } from 'react';
import { Plane, Raycaster, Vector2, Vector3 } from 'three';
import { camera, goTo, input, player } from './input';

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
export function CameraRig() {
  const { camera: cam, gl } = useThree();
  const look = useRef(new Vector3(player.x, 1, player.z));
  const desired = useRef(new Vector3());
  const focus = useRef(new Vector3());

  useEffect(() => {
    const el = gl.domElement;
    const ray = new Raycaster();
    const hit = new Vector3();
    let press: { id: number; x: number; y: number; at: number } | null = null;
    let turning: { id: number; x: number; y: number } | null = null;

    /** Where on the ground the pointer is, or null when it points at the sky. */
    const groundAt = (clientX: number, clientY: number) => {
      const r = el.getBoundingClientRect();
      const ndc = new Vector2(
        ((clientX - r.left) / r.width) * 2 - 1,
        -((clientY - r.top) / r.height) * 2 + 1,
      );
      ray.setFromCamera(ndc, cam);
      return ray.ray.intersectPlane(GROUND, hit) ? { x: hit.x, z: hit.z } : null;
    };

    const onDown = (e: PointerEvent) => {
      if (!input.enabled) return;
      if (e.button === 2) {
        turning = { id: e.pointerId, x: e.clientX, y: e.clientY };
        el.setPointerCapture(e.pointerId);
        el.style.cursor = 'grabbing';
      } else if (e.button === 0) {
        press = { id: e.pointerId, x: e.clientX, y: e.clientY, at: performance.now() };
      }
    };
    const onMove = (e: PointerEvent) => {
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
    const onUp = (e: PointerEvent) => {
      if (turning?.id === e.pointerId) {
        turning = null;
        el.style.cursor = '';
      }
      if (press?.id === e.pointerId) {
        const tap =
          Math.hypot(e.clientX - press.x, e.clientY - press.y) < TAP_SLOP &&
          performance.now() - press.at < TAP_MS;
        press = null;
        const target = tap ? groundAt(e.clientX, e.clientY) : null;
        if (target) goTo(target);
      }
    };
    const onCancel = (e: PointerEvent) => {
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
  }, [gl, cam]);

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
