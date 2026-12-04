/**
 * Where each person is drawn this frame (after smoothing), by player id. A carried cat is
 * drawn in its carrier's arms from this, so it never lags behind them.
 */
export const rendered = new Map<string, { x: number; z: number; facing: number }>();

export function setRendered(id: string | null, x: number, z: number, facing: number) {
  if (!id) return;
  const r = rendered.get(id);
  if (r) {
    r.x = x;
    r.z = z;
    r.facing = facing;
  } else rendered.set(id, { x, z, facing });
}
