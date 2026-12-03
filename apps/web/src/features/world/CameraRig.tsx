import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useRef } from 'react';
import { Vector3 } from 'three';
import { camera, input, player } from './input';

/** Looking down at roughly 38°, like the reference shots. */
const PITCH = 0.66;
const FOLLOW = 6;
const YAW_SPEED = 1.8;

/**
 * Third-person camera orbiting the player. Q/E or dragging turn it, the wheel zooms.
 * Movement is relative to the camera, so "up" always walks away from the viewer.
 */
export function CameraRig() {
  const { camera: cam, gl } = useThree();
  const look = useRef(new Vector3(player.x, 1, player.z));
  const desired = useRef(new Vector3());
  const focus = useRef(new Vector3());

  useEffect(() => {
    const el = gl.domElement;
    let dragging: { x: number; id: number } | null = null;
    const onDown = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return; // touch uses the joystick; two-finger later
      dragging = { x: e.clientX, id: e.pointerId };
      el.setPointerCapture(e.pointerId);
    };
    const onMove = (e: PointerEvent) => {
      if (!dragging || e.pointerId !== dragging.id) return;
      camera.yaw -= (e.clientX - dragging.x) * 0.006;
      dragging.x = e.clientX;
    };
    const onUp = (e: PointerEvent) => {
      if (dragging?.id === e.pointerId) dragging = null;
    };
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
    el.addEventListener('pointercancel', onUp);
    el.addEventListener('wheel', onWheel, { passive: false });
    el.style.cursor = 'grab';
    return () => {
      el.removeEventListener('pointerdown', onDown);
      el.removeEventListener('pointermove', onMove);
      el.removeEventListener('pointerup', onUp);
      el.removeEventListener('pointercancel', onUp);
      el.removeEventListener('wheel', onWheel);
    };
  }, [gl]);

  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 0.1);
    if (input.enabled) {
      if (input.keys.has('KeyQ')) camera.yaw += YAW_SPEED * dt;
      if (input.keys.has('KeyE')) camera.yaw -= YAW_SPEED * dt;
    }
    const horizontal = Math.cos(PITCH) * camera.distance;
    desired.current.set(
      player.x + Math.sin(camera.yaw) * horizontal,
      1 + Math.sin(PITCH) * camera.distance,
      player.z + Math.cos(camera.yaw) * horizontal,
    );
    const k = 1 - Math.exp(-FOLLOW * dt);
    cam.position.lerp(desired.current, k);
    look.current.lerp(focus.current.set(player.x, 1, player.z), k);
    cam.lookAt(look.current);
  });

  return null;
}
