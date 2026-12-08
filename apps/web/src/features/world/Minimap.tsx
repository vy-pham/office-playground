import {
  COURTYARD_BOUNDS,
  COURTYARD_PATHS,
  COURTYARD_PLAZA,
  COURTYARD_PROPS,
  COURTYARD_YARD,
  LAKE_AREA,
  PROP_OBSTACLES,
  TEA_AREA,
} from '@playground/shared';
import { useEffect, useRef } from 'react';
import { Glass } from '../../components/ui';
import { useT } from '../../i18n';
import { goTo, player } from './input';
import { remotes } from './presence';
import { WORLD } from './props/palette';
import { toggleMap, useUtilUi } from './utilUi';

/** Pixels per metre. */
const SCALE = 4.2;
const B = COURTYARD_BOUNDS;
const W = Math.round((B.maxX - B.minX) * SCALE);
const H = Math.round((B.maxZ - B.minZ) * SCALE);
/** North (−z) is up, as the camera first looks. */
const px = (x: number) => (x - B.minX) * SCALE;
const py = (z: number) => (z - B.minZ) * SCALE;

/** The ground, drawn once: forest, the three areas, paths, water and what stands about. */
function drawGround(
  ctx: CanvasRenderingContext2D,
  labels: Record<'yard' | 'tea' | 'lake', string>,
) {
  ctx.fillStyle = '#6f8a5c';
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = WORLD.grass;
  for (const a of [COURTYARD_YARD, TEA_AREA, LAKE_AREA]) {
    ctx.fillRect(px(a.minX), py(a.minZ), (a.maxX - a.minX) * SCALE, (a.maxZ - a.minZ) * SCALE);
  }
  ctx.fillStyle = WORLD.stone;
  const P = COURTYARD_PLAZA;
  ctx.fillRect(px(P.minX), py(P.minZ), (P.maxX - P.minX) * SCALE, (P.maxZ - P.minZ) * SCALE);
  ctx.strokeStyle = WORLD.path;
  ctx.lineCap = 'round';
  for (const p of COURTYARD_PATHS) {
    ctx.lineWidth = p.width * SCALE;
    ctx.beginPath();
    ctx.moveTo(px(p.a.x), py(p.a.z));
    ctx.lineTo(px(p.b.x), py(p.b.z));
    ctx.stroke();
  }
  ctx.fillStyle = 'rgba(92, 64, 44, 0.75)';
  for (const o of PROP_OBSTACLES) {
    if (o.kind === 'box') {
      ctx.fillRect(px(o.minX), py(o.minZ), (o.maxX - o.minX) * SCALE, (o.maxZ - o.minZ) * SCALE);
    } else {
      ctx.beginPath();
      ctx.arc(px(o.x), py(o.z), Math.max(1.5, o.r * SCALE), 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.fillStyle = WORLD.water;
  for (const p of COURTYARD_PROPS) {
    if (p.kind === 'pond' || p.kind === 'lake') {
      ctx.fillRect(px(p.x - p.w / 2), py(p.z - p.d / 2), p.w * SCALE, p.d * SCALE);
    }
  }
  ctx.font = '600 11px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.fillStyle = '#2a2622';
  const label = (text: string, x: number, z: number) => {
    ctx.strokeText(text, px(x), py(z));
    ctx.fillText(text, px(x), py(z));
  };
  label(labels.yard, 0, 8);
  label(labels.tea, (TEA_AREA.minX + TEA_AREA.maxX) / 2, TEA_AREA.minZ + 2.5);
  label(labels.lake, (LAKE_AREA.minX + LAKE_AREA.maxX) / 2, LAKE_AREA.maxZ - 1.5);
}

/** A small map of the grounds: everyone as a dot, you as an arrow. Click to walk there. */
export function Minimap() {
  const t = useT();
  const open = useUtilUi((s) => s.map);
  const ground = useRef<HTMLCanvasElement>(null);
  const dots = useRef<HTMLCanvasElement>(null);
  const yard = t('map.courtyard');
  const tea = t('map.tea');
  const lake = t('map.lake');

  useEffect(() => {
    const ctx = ground.current?.getContext('2d');
    if (open && ctx) drawGround(ctx, { yard, tea, lake });
  }, [open, yard, tea, lake]);

  useEffect(() => {
    if (!open) return;
    let frame = 0;
    const draw = () => {
      frame = requestAnimationFrame(draw);
      const ctx = dots.current?.getContext('2d');
      if (!ctx) return;
      ctx.clearRect(0, 0, W, H);
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = '#fff';
      ctx.fillStyle = '#3d6fa8';
      for (const r of remotes.values()) {
        ctx.beginPath();
        ctx.arc(px(r.x), py(r.z), 4, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      // You: an arrow pointing the way you face (facing 0 = +z = down the map).
      ctx.save();
      ctx.translate(px(player.x), py(player.z));
      ctx.rotate(-player.facing);
      ctx.fillStyle = '#c2412d';
      ctx.beginPath();
      ctx.moveTo(0, 7);
      ctx.lineTo(5, -5);
      ctx.lineTo(0, -2.5);
      ctx.lineTo(-5, -5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    };
    draw();
    return () => cancelAnimationFrame(frame);
  }, [open]);

  if (!open) return null;
  return (
    <Glass className="pointer-events-auto animate-rise p-2">
      <div className="flex items-center gap-2 px-1 pb-1.5">
        <span className="font-semibold text-sm">🗺️ {t('map.title')}</span>
        <span className="hidden text-muted-dark text-xs sm:inline">{t('map.hint')}</span>
        <button
          type="button"
          onClick={toggleMap}
          aria-label={t('util.close')}
          className="ml-auto flex size-7 items-center justify-center rounded-full text-muted-dark hover:bg-ink/5"
        >
          ✕
        </button>
      </div>
      <div
        className="relative cursor-crosshair overflow-hidden rounded-xl"
        style={{ width: W, maxWidth: '70vw', aspectRatio: `${W} / ${H}` }}
      >
        <canvas ref={ground} width={W} height={H} className="absolute inset-0 h-auto w-full" />
        <canvas
          ref={dots}
          width={W}
          height={H}
          className="absolute inset-0 h-auto w-full"
          onClick={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            const k = W / rect.width;
            goTo({
              x: B.minX + ((e.clientX - rect.left) * k) / SCALE,
              z: B.minZ + ((e.clientY - rect.top) * k) / SCALE,
            });
          }}
        />
      </div>
    </Glass>
  );
}
