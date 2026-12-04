import { type CollisionWorld, isFree, type Vec2 } from './collision';

/**
 * Click-to-move routing: A* on a walkability grid built from the collision world, then
 * string-pulled into a few straight segments.
 */

export interface NavGrid {
  cell: number;
  minX: number;
  minZ: number;
  cols: number;
  rows: number;
  /** 1 = a character centred in this cell touches nothing. */
  walkable: Uint8Array;
}

/**
 * `margin` is extra clearance on top of the radius, so straight lines checked against the
 * grid never clip a corner that falls between cell centres.
 */
export function buildNavGrid(
  world: CollisionWorld,
  radius: number,
  cell = 0.5,
  margin = 0.1,
): NavGrid {
  const { minX, maxX, minZ, maxZ } = world.bounds;
  const cols = Math.ceil((maxX - minX) / cell);
  const rows = Math.ceil((maxZ - minZ) / cell);
  const walkable = new Uint8Array(cols * rows);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const p = { x: minX + (c + 0.5) * cell, z: minZ + (r + 0.5) * cell };
      walkable[r * cols + c] = isFree(p, radius + margin, world) ? 1 : 0;
    }
  }
  return { cell, minX, minZ, cols, rows, walkable };
}

const cellOf = (g: NavGrid, p: Vec2) => ({
  c: Math.min(g.cols - 1, Math.max(0, Math.floor((p.x - g.minX) / g.cell))),
  r: Math.min(g.rows - 1, Math.max(0, Math.floor((p.z - g.minZ) / g.cell))),
});

const centre = (g: NavGrid, i: number): Vec2 => ({
  x: g.minX + ((i % g.cols) + 0.5) * g.cell,
  z: g.minZ + (Math.floor(i / g.cols) + 0.5) * g.cell,
});

export function isWalkable(g: NavGrid, p: Vec2): boolean {
  const { c, r } = cellOf(g, p);
  return g.walkable[r * g.cols + c] === 1;
}

/** Closest walkable cell to `p` (breadth-first, ring by ring). */
export function nearestWalkable(g: NavGrid, p: Vec2, maxRings = 40): Vec2 | null {
  if (isWalkable(g, p)) return p;
  const { c, r } = cellOf(g, p);
  let best: { p: Vec2; d: number } | null = null;
  for (let ring = 1; ring <= maxRings && !best; ring++) {
    for (let dr = -ring; dr <= ring; dr++) {
      for (let dc = -ring; dc <= ring; dc++) {
        if (Math.max(Math.abs(dr), Math.abs(dc)) !== ring) continue;
        const rr = r + dr;
        const cc = c + dc;
        if (rr < 0 || cc < 0 || rr >= g.rows || cc >= g.cols) continue;
        const i = rr * g.cols + cc;
        if (!g.walkable[i]) continue;
        const q = centre(g, i);
        const d = Math.hypot(q.x - p.x, q.z - p.z);
        if (!best || d < best.d) best = { p: q, d };
      }
    }
  }
  return best?.p ?? null;
}

/** True when every point along a→b is walkable (sampled every quarter cell). */
export function lineIsClear(g: NavGrid, a: Vec2, b: Vec2): boolean {
  const length = Math.hypot(b.x - a.x, b.z - a.z);
  const steps = Math.max(1, Math.ceil(length / (g.cell / 4)));
  for (let s = 0; s <= steps; s++) {
    const t = s / steps;
    if (!isWalkable(g, { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t })) return false;
  }
  return true;
}

/** Minimal binary heap keyed by f-score. */
class Heap {
  private items: number[] = [];
  constructor(private readonly score: Float64Array) {}
  get size() {
    return this.items.length;
  }
  private key(n: number): number {
    return this.score[this.items[n] as number] as number;
  }
  private swap(x: number, y: number) {
    const a = this.items;
    const t = a[x] as number;
    a[x] = a[y] as number;
    a[y] = t;
  }
  push(i: number) {
    this.items.push(i);
    let n = this.items.length - 1;
    while (n > 0) {
      const parent = (n - 1) >> 1;
      if (this.key(parent) <= this.key(n)) break;
      this.swap(n, parent);
      n = parent;
    }
  }
  pop(): number {
    const a = this.items;
    const top = a[0] as number;
    const last = a.pop() as number;
    if (a.length === 0) return top;
    a[0] = last;
    let n = 0;
    for (;;) {
      const l = 2 * n + 1;
      const r = l + 1;
      let m = n;
      if (l < a.length && this.key(l) < this.key(m)) m = l;
      if (r < a.length && this.key(r) < this.key(m)) m = r;
      if (m === n) break;
      this.swap(n, m);
      n = m;
    }
    return top;
  }
}

const NEIGHBOURS: Array<[number, number, number]> = [
  [1, 0, 1],
  [-1, 0, 1],
  [0, 1, 1],
  [0, -1, 1],
  [1, 1, Math.SQRT2],
  [1, -1, Math.SQRT2],
  [-1, 1, Math.SQRT2],
  [-1, -1, Math.SQRT2],
];

/**
 * Waypoints from `from` to `to` (excluding `from`), or null when unreachable.
 * A blocked destination is moved to the nearest walkable spot.
 */
export function findPath(g: NavGrid, from: Vec2, to: Vec2): Vec2[] | null {
  const goal = nearestWalkable(g, to);
  const start = nearestWalkable(g, from);
  if (!goal || !start) return null;
  if (lineIsClear(g, from, goal)) return [goal];

  const s = cellOf(g, start);
  const e = cellOf(g, goal);
  const startIdx = s.r * g.cols + s.c;
  const goalIdx = e.r * g.cols + e.c;
  const n = g.cols * g.rows;
  const gScore = new Float64Array(n).fill(Number.POSITIVE_INFINITY);
  const fScore = new Float64Array(n).fill(Number.POSITIVE_INFINITY);
  const cameFrom = new Int32Array(n).fill(-1);
  const closed = new Uint8Array(n);
  const h = (i: number) => {
    const dc = Math.abs((i % g.cols) - e.c);
    const dr = Math.abs(Math.floor(i / g.cols) - e.r);
    return dc + dr + (Math.SQRT2 - 2) * Math.min(dc, dr); // octile distance
  };
  gScore[startIdx] = 0;
  fScore[startIdx] = h(startIdx);
  const open = new Heap(fScore);
  open.push(startIdx);

  while (open.size > 0) {
    const cur = open.pop();
    if (cur === goalIdx) break;
    if (closed[cur]) continue;
    closed[cur] = 1;
    const cc = cur % g.cols;
    const cr = Math.floor(cur / g.cols);
    for (const [dc, dr, cost] of NEIGHBOURS) {
      const nc = cc + dc;
      const nr = cr + dr;
      if (nc < 0 || nr < 0 || nc >= g.cols || nr >= g.rows) continue;
      const ni = nr * g.cols + nc;
      if (!g.walkable[ni] || closed[ni]) continue;
      // No cutting corners diagonally past a blocked cell.
      if (dc && dr && (!g.walkable[cr * g.cols + nc] || !g.walkable[nr * g.cols + cc])) continue;
      const tentative = (gScore[cur] as number) + cost;
      if (tentative < (gScore[ni] as number)) {
        cameFrom[ni] = cur;
        gScore[ni] = tentative;
        fScore[ni] = tentative + h(ni);
        open.push(ni);
      }
    }
  }
  if (cameFrom[goalIdx] === -1 && goalIdx !== startIdx) return null;

  const cells: Vec2[] = [];
  for (let i = goalIdx; i !== -1; i = cameFrom[i] as number) cells.push(centre(g, i));
  cells.reverse();
  cells[cells.length - 1] = goal;

  // String-pulling: from each corner, jump to the farthest point still in a straight line.
  const out: Vec2[] = [];
  let anchor = from;
  let i = 0;
  while (i < cells.length) {
    let j = cells.length - 1;
    while (j > i && !lineIsClear(g, anchor, cells[j] as Vec2)) j--;
    const next = cells[j] as Vec2;
    out.push(next);
    anchor = next;
    i = j + 1;
  }
  return out;
}
