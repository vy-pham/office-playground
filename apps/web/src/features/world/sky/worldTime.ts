/**
 * The world's clock: real time by default. For previews, the URL can shift or speed it up:
 *   ?time=18:30           today at 18:30 (local time), then runs normally
 *   ?time=2026-12-24T22:00
 *   ?speed=600            ten minutes of sky per real second
 */

const params = new URLSearchParams(typeof location === 'undefined' ? '' : location.search);

function parseStart(value: string | null): number | null {
  if (!value) return null;
  const hm = /^(\d{1,2}):(\d{2})$/.exec(value);
  if (hm) {
    const d = new Date();
    d.setHours(Number(hm[1]), Number(hm[2]), 0, 0);
    return d.valueOf();
  }
  const t = Date.parse(value);
  return Number.isNaN(t) ? null : t;
}

const realStart = Date.now();
const worldStart = parseStart(params.get('time')) ?? realStart;
const speed = Math.min(100_000, Math.max(0, Number(params.get('speed') ?? '1') || 1));

/** True when the URL changed time, so the HUD can say the sky is not live. */
export const timeIsOverridden = worldStart !== realStart || speed !== 1;

export function worldNow(): Date {
  return new Date(worldStart + (Date.now() - realStart) * speed);
}

/**
 * Where the shared sky is computed for. Everyone sees the same sky (it is one office),
 * so this is a single place, not each viewer's location. Default: Ho Chi Minh City.
 */
export const WORLD_LOCATION = {
  lat: Number(import.meta.env.VITE_WORLD_LATITUDE ?? '10.7769'),
  lng: Number(import.meta.env.VITE_WORLD_LONGITUDE ?? '106.7009'),
};
