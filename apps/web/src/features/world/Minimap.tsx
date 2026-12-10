import {
  AREA_BOUNDS,
  AREA_EXITS,
  type AreaId,
  areaAt,
  COURTYARD_PATHS,
  COURTYARD_PLAZA,
  COURTYARD_PROPS,
  GAMES_AREA,
  GARDEN_BOUNDS,
  LAKE_AREA,
  OFFICE_AREA,
  POOL,
  PROP_OBSTACLES,
  SPA_AREA,
  TEA_AREA,
  type Vec2,
} from '@playground/shared';
import { useEffect, useRef } from 'react';
import { Glass } from '../../components/ui';
import { useT } from '../../i18n';
import { goTo, player } from './input';
import { remotes, usePresence } from './presence';
import { WORLD } from './props/palette';
import { toggleMap, useUtilUi } from './utilUi';

/** Pixels per metre. */
const SCALE = 4.2;
const B = GARDEN_BOUNDS;
const W = Math.round((B.maxX - B.minX) * SCALE);
const H = Math.round((B.maxZ - B.minZ) * SCALE);
/** North (−z) is up, as the camera first looks. */
const px = (x: number) => (x - B.minX) * SCALE;
const py = (z: number) => (z - B.minZ) * SCALE;

/**
 * Clicked on the map: walk there if it is in this area; somewhere else, walk to the gate
 * that leads that way (through it is the next area).
 */
function goToward(p: Vec2) {
  const there = areaAt(p);
  if (!there || there === player.area) {
    goTo(p);
    return;
  }
  const exits = AREA_EXITS[player.area];
  const exit = exits.find((e) => e.to === there) ?? exits.find((e) => e.to === 'courtyard');
  if (!exit) return;
  // Just inside the gate, up against the edge: walking there takes you through.
  const b = AREA_BOUNDS[player.area];
  const inset = (edge: number, min: number) => (edge === min ? edge + 0.3 : edge - 0.3);
  goTo(
    exit.rot === 0
      ? { x: exit.x, z: inset(exit.edge, b.minZ) }
      : { x: inset(exit.edge, b.minX), z: exit.z },
  );
}

/** The ground, drawn once: forest, the three areas, paths, water and what stands about. */
function drawGround(
  ctx: CanvasRenderingContext2D,
  labels: Record<'yard' | 'tea' | 'lake' | 'games' | 'office' | 'spa', string>,
  here: AreaId,
) {
  ctx.fillStyle = '#6f8a5c';
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = WORLD.grass;
  for (const a of Object.values(AREA_BOUNDS)) {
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
  ctx.fillStyle = '#79c3d3';
  ctx.fillRect(px(POOL.x - POOL.w / 2), py(POOL.z - POOL.d / 2), POOL.w * SCALE, POOL.d * SCALE);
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
  label(labels.games, (GAMES_AREA.minX + GAMES_AREA.maxX) / 2, GAMES_AREA.minZ + 2.5);
  label(labels.office, (OFFICE_AREA.minX + OFFICE_AREA.maxX) / 2, OFFICE_AREA.maxZ - 1.5);
  label(labels.spa, (SPA_AREA.minX + SPA_AREA.maxX) / 2, SPA_AREA.maxZ - 1.5);
  // The other areas are greyed out: you only see who is where you are.
  ctx.fillStyle = 'rgba(40, 46, 42, 0.35)';
  for (const [id, a] of Object.entries(AREA_BOUNDS)) {
    if (id === here) continue;
    ctx.fillRect(px(a.minX), py(a.minZ), (a.maxX - a.minX) * SCALE, (a.maxZ - a.minZ) * SCALE);
  }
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
  const games = t('map.games');
  const office = t('map.office');
  const spa = t('map.spa');
  const area = usePresence((s) => s.area);

  useEffect(() => {
    const ctx = ground.current?.getContext('2d');
    if (!open || !ctx) return;
    ctx.clearRect(0, 0, W, H);
    drawGround(ctx, { yard, tea, lake, games, office, spa }, area);
  }, [open, yard, tea, lake, games, office, spa, area]);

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
            goToward({
              x: B.minX + ((e.clientX - rect.left) * k) / SCALE,
              z: B.minZ + ((e.clientY - rect.top) * k) / SCALE,
            });
          }}
        />
      </div>
    </Glass>
  );
}
