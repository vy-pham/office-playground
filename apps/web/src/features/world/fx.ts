/**
 * Short-lived visual effects started by network events and played by the scene: trees
 * shaking after a kick, leaves drifting down. Times are performance.now() / 1000.
 */

export const SHAKE_SECONDS = 1.4;
export const LEAF_FALL_SECONDS = 3;

export const fx = {
  /** Tree id → when its shake started. */
  shakes: new Map<string, number>(),
  /** Leaves falling from a tree. */
  leafBursts: [] as Array<{ tree: string; start: number; seed: number }>,
  /** Table id → when someone last poured from its teapot (it tips over the cup). */
  pours: new Map<string, number>(),
};

export const POUR_SECONDS = 1.5;

export function pourFrom(table: string) {
  fx.pours.set(table, nowSeconds());
}

export const nowSeconds = () => performance.now() / 1000;

export function shakeTree(tree: string) {
  const start = nowSeconds();
  fx.shakes.set(tree, start);
  fx.leafBursts = fx.leafBursts.filter((b) => start - b.start < LEAF_FALL_SECONDS);
  fx.leafBursts.push({ tree, start, seed: Math.random() });
}
