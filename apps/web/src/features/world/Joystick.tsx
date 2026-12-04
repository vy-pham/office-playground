import { type PointerEvent, useRef, useState } from 'react';
import { input } from './input';

const RADIUS = 52;

/** On-screen stick for touch devices. Pushing it all the way runs. */
export function Joystick({ label }: { label: string }) {
  const base = useRef<HTMLDivElement>(null);
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const active = useRef<number | null>(null);

  const update = (e: PointerEvent) => {
    const rect = base.current?.getBoundingClientRect();
    if (!rect) return;
    let dx = e.clientX - (rect.left + rect.width / 2);
    let dy = e.clientY - (rect.top + rect.height / 2);
    const d = Math.hypot(dx, dy);
    if (d > RADIUS) {
      dx = (dx / d) * RADIUS;
      dy = (dy / d) * RADIUS;
    }
    setKnob({ x: dx, y: dy });
    input.stick.x = dx / RADIUS;
    input.stick.z = dy / RADIUS;
  };

  const release = () => {
    active.current = null;
    setKnob({ x: 0, y: 0 });
    input.stick.x = 0;
    input.stick.z = 0;
  };

  return (
    <div
      ref={base}
      role="application"
      aria-label={label}
      className="pointer-events-auto relative size-36 touch-none select-none rounded-full border border-white/50 bg-paper/40 shadow-lg backdrop-blur-sm"
      onPointerDown={(e) => {
        active.current = e.pointerId;
        e.currentTarget.setPointerCapture(e.pointerId);
        update(e);
      }}
      onPointerMove={(e) => active.current === e.pointerId && update(e)}
      onPointerUp={release}
      onPointerCancel={release}
    >
      <div
        className="absolute top-1/2 left-1/2 size-16 rounded-full bg-paper/90 shadow-md"
        style={{ transform: `translate(calc(-50% + ${knob.x}px), calc(-50% + ${knob.y}px))` }}
      />
    </div>
  );
}
