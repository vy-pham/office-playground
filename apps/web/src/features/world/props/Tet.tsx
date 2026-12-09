import { fireworksAt, type Prop } from '@playground/shared';
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  type Group,
  Points,
  PointsMaterial,
  SRGBColorSpace,
} from 'three';
import { player } from '../input';
import { worldNow } from '../sky/worldTime';
import { playSound } from '../sound';
import { useTet } from '../tet';
import { WORLD } from './palette';
import { Flat } from './Scenery';

type PropOf<K extends Prop['kind']> = Extract<Prop, { kind: K }>;

const RED = '#c8282a';
const GOLD = '#f2c14e';

/** Gold brush lettering on red paper, as a texture (one line, or one word a row). */
function useLettering(lines: string[], w: number, h: number, size: number) {
  const texture = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = RED;
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = GOLD;
      ctx.lineWidth = Math.max(3, w * 0.02);
      ctx.strokeRect(ctx.lineWidth, ctx.lineWidth, w - ctx.lineWidth * 2, h - ctx.lineWidth * 2);
      ctx.fillStyle = GOLD;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `italic 700 ${size}px Georgia, 'Times New Roman', serif`;
      const step = h / lines.length;
      lines.forEach((line, i) => {
        ctx.fillText(line, w / 2, step * (i + 0.5));
      });
    }
    const tex = new CanvasTexture(canvas);
    tex.colorSpace = SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
  }, [lines, w, h, size]);
  useEffect(() => () => texture.dispose(), [texture]);
  return texture;
}

function Paper({
  lines,
  width,
  height,
  px,
  size,
  position,
  rotation,
}: {
  lines: string[];
  width: number;
  height: number;
  /** Canvas pixels per metre. */
  px: number;
  size: number;
  position: [number, number, number];
  rotation?: [number, number, number];
}) {
  const map = useLettering(lines, Math.round(width * px), Math.round(height * px), size);
  return (
    <mesh position={position} rotation={rotation}>
      <planeGeometry args={[width, height]} />
      <meshStandardMaterial map={map} side={2} roughness={0.8} />
    </mesh>
  );
}

// ── Trees ────────────────────────────────────────────────────────────────────

/** Deterministic scatter so every client sees the same blossoms. */
function scatter(seed: number, n: number) {
  let a = seed;
  const rnd = () => {
    a = (a * 1664525 + 1013904223) % 4294967296;
    return a / 4294967296;
  };
  return Array.from({ length: n }, () => [rnd(), rnd(), rnd()] as const);
}

/** A potted mai (yellow, hung with red envelopes) or đào (pink) tree. Tết only. */
export function TetTree({ x, z, flower }: PropOf<'tettree'>) {
  const tet = useTet();
  const blossoms = useMemo(() => scatter(flower === 'mai' ? 7 : 11, 70), [flower]);
  const envelopes = useMemo(() => scatter(23, 9), []);
  if (!tet) return null;
  const colour = flower === 'mai' ? '#f6cf3a' : '#f29bb4';
  return (
    <group
      position={[x, 0, z]}
      userData={flower === 'mai' ? { interactable: 'lixi:0' } : undefined}
    >
      {/* Blue-and-white pot */}
      <mesh position={[0, 0.3, 0]} castShadow>
        <cylinderGeometry args={[0.42, 0.32, 0.6, 10]} />
        <Flat color="#e9eef2" />
      </mesh>
      <mesh position={[0, 0.42, 0]}>
        <cylinderGeometry args={[0.43, 0.41, 0.12, 10]} />
        <Flat color="#2f5d8a" />
      </mesh>
      {/* Trunk and branches */}
      <mesh position={[0, 0.95, 0]} rotation={[0, 0, 0.12]} castShadow>
        <cylinderGeometry args={[0.06, 0.09, 1.0, 6]} />
        <Flat color={WORLD.trunk} />
      </mesh>
      {[0, 1, 2, 3, 4].map((i) => {
        const a = (i / 5) * Math.PI * 2 + 0.4;
        return (
          <mesh
            key={i}
            position={[Math.sin(a) * 0.32, 1.55, Math.cos(a) * 0.32]}
            rotation={[Math.cos(a) * 0.7, 0, -Math.sin(a) * 0.7]}
          >
            <cylinderGeometry args={[0.025, 0.04, 0.9, 5]} />
            <Flat color={WORLD.trunk} />
          </mesh>
        );
      })}
      {blossoms.map(([u, v, w]) => {
        const a = u * Math.PI * 2;
        const r = 0.2 + v * 0.6;
        return (
          <mesh
            key={`${u}`}
            position={[Math.sin(a) * r, 1.35 + w * 0.85, Math.cos(a) * r]}
            scale={0.6 + w * 0.5}
          >
            <icosahedronGeometry args={[0.07, 0]} />
            <Flat color={colour} />
          </mesh>
        );
      })}
      {flower === 'mai' &&
        envelopes.map(([u, v, w]) => {
          const a = u * Math.PI * 2;
          const r = 0.35 + v * 0.35;
          return (
            <mesh
              key={`e${u}`}
              position={[Math.sin(a) * r, 1.3 + w * 0.6, Math.cos(a) * r]}
              rotation={[0, a, 0]}
            >
              <boxGeometry args={[0.1, 0.15, 0.015]} />
              <meshStandardMaterial color={RED} emissive={RED} emissiveIntensity={0.25} />
            </mesh>
          );
        })}
    </group>
  );
}

// ── The calligrapher ─────────────────────────────────────────────────────────

/** Ông đồ: an old scholar on a mat, writing words for the new year. Tết only. */
export function OngDo({ x, z }: PropOf<'ongdo'>) {
  const tet = useTet();
  const scrolls = useMemo(() => [['Phúc'], ['Lộc'], ['Thọ']], []);
  if (!tet) return null;
  return (
    <group position={[x, 0, z]} userData={{ interactable: 'ongdo:0' }}>
      {/* Mat */}
      <mesh position={[0, 0.01, 0]} receiveShadow>
        <boxGeometry args={[1.8, 0.02, 1.3]} />
        <Flat color="#d8b36a" />
      </mesh>
      {/* Low writing table with paper, ink and brush */}
      <mesh position={[0, 0.3, 0.25]} castShadow>
        <boxGeometry args={[1.0, 0.06, 0.45]} />
        <Flat color={WORLD.woodDark} />
      </mesh>
      {[-0.42, 0.42].map((dx) => (
        <mesh key={dx} position={[dx, 0.14, 0.25]}>
          <boxGeometry args={[0.06, 0.28, 0.38]} />
          <Flat color={WORLD.woodDark} />
        </mesh>
      ))}
      <mesh position={[0, 0.335, 0.27]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[0.36, 0.3]} />
        <Flat color={RED} />
      </mesh>
      <mesh position={[0.36, 0.36, 0.25]}>
        <cylinderGeometry args={[0.05, 0.05, 0.05, 8]} />
        <Flat color="#1b1b1b" />
      </mesh>
      <mesh position={[0.2, 0.42, 0.22]} rotation={[0.3, 0, 0.5]}>
        <cylinderGeometry args={[0.012, 0.012, 0.22, 5]} />
        <Flat color="#a77b45" />
      </mesh>
      {/* The scholar, sitting cross-legged behind the table, facing south */}
      <group position={[0, 0, -0.25]}>
        <mesh position={[0, 0.14, 0]} scale={[1.3, 0.5, 1]}>
          <sphereGeometry args={[0.32, 10, 8]} />
          <Flat color="#23324a" />
        </mesh>
        <mesh position={[0, 0.5, 0]} castShadow>
          <coneGeometry args={[0.28, 0.75, 10]} />
          <Flat color="#23324a" />
        </mesh>
        {[-1, 1].map((s) => (
          <mesh key={s} position={[s * 0.18, 0.45, 0.2]} rotation={[1.1, 0, -s * 0.3]}>
            <cylinderGeometry args={[0.06, 0.07, 0.36, 6]} />
            <Flat color="#23324a" />
          </mesh>
        ))}
        <mesh position={[0, 0.98, 0]} castShadow>
          <sphereGeometry args={[0.2, 12, 10]} />
          <Flat color="#e7c1a0" />
        </mesh>
        {/* Khăn đóng */}
        <mesh position={[0, 1.1, -0.01]}>
          <cylinderGeometry args={[0.2, 0.21, 0.13, 14]} />
          <Flat color="#141414" />
        </mesh>
        {/* White beard */}
        <mesh position={[0, 0.83, 0.13]} rotation={[0.25, 0, Math.PI]}>
          <coneGeometry args={[0.08, 0.26, 6]} />
          <Flat color="#f2efe8" />
        </mesh>
        {[-0.07, 0.07].map((dx) => (
          <mesh key={dx} position={[dx, 1.0, 0.18]}>
            <sphereGeometry args={[0.018, 6, 4]} />
            <Flat color="#2a2622" />
          </mesh>
        ))}
      </group>
      {/* Finished words hanging on a line behind him */}
      {[-0.55, 0.55].map((dx) => (
        <mesh key={dx} position={[dx * 1.25, 0.8, -0.7]}>
          <cylinderGeometry args={[0.025, 0.025, 1.6, 5]} />
          <Flat color={WORLD.woodDark} />
        </mesh>
      ))}
      <mesh position={[0, 1.55, -0.7]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.008, 0.008, 1.4, 4]} />
        <Flat color="#2a2622" />
      </mesh>
      {scrolls.map((word, i) => (
        <Paper
          key={word[0]}
          lines={word}
          width={0.3}
          height={0.5}
          px={256}
          size={52}
          position={[(i - 1) * 0.42, 1.27, -0.69]}
        />
      ))}
    </group>
  );
}

// ── Decorations ──────────────────────────────────────────────────────────────

function RedLantern({ position }: { position: [number, number, number] }) {
  return (
    <group position={position}>
      <mesh position={[0, 0.12, 0]}>
        <cylinderGeometry args={[0.004, 0.004, 0.24, 3]} />
        <Flat color="#2a2622" />
      </mesh>
      <mesh scale={[1, 0.85, 1]}>
        <sphereGeometry args={[0.2, 10, 8]} />
        <meshStandardMaterial color={RED} emissive="#ff4a2e" emissiveIntensity={0.55} />
      </mesh>
      {[0.16, -0.16].map((y) => (
        <mesh key={y} position={[0, y, 0]}>
          <cylinderGeometry args={[0.08, 0.08, 0.04, 8]} />
          <Flat color={GOLD} />
        </mesh>
      ))}
      <mesh position={[0, -0.3, 0]}>
        <coneGeometry args={[0.04, 0.18, 5]} />
        <Flat color={GOLD} />
      </mesh>
    </group>
  );
}

/** A line strung from `a` to `b` at `y`, with red lanterns hanging from it. */
function LanternString({
  a,
  b,
  y,
  n,
}: {
  a: [number, number];
  b: [number, number];
  y: number;
  n: number;
}) {
  const dx = b[0] - a[0];
  const dz = b[1] - a[1];
  const length = Math.hypot(dx, dz);
  return (
    <group>
      <group
        position={[(a[0] + b[0]) / 2, y, (a[1] + b[1]) / 2]}
        rotation={[0, Math.atan2(dx, dz), 0]}
      >
        <mesh rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.012, 0.012, length, 4]} />
          <Flat color="#7a1a14" />
        </mesh>
      </group>
      {Array.from({ length: n }, (_, i) => {
        const f = (i + 1) / (n + 1);
        return (
          <RedLantern
            // biome-ignore lint/suspicious/noArrayIndexKey: fixed positions along the line
            key={i}
            position={[a[0] + dx * f, y - 0.35, a[1] + dz * f]}
          />
        );
      })}
    </group>
  );
}

const PAVILION = { x: 0, z: -13 };

/**
 * The courtyard at Tết: câu đối on the đình's front posts and a plaque between them, red
 * lanterns over the way in and along the đình's eaves, a banner on the main gate.
 */
export function TetDecor() {
  const tet = useTet();
  const left = useMemo(() => ['Tết', 'sum', 'vầy', 'hạnh', 'phúc'], []);
  const right = useMemo(() => ['Xuân', 'an', 'khang', 'thịnh', 'vượng'], []);
  const plaque = useMemo(() => ['Chúc Mừng Năm Mới'], []);
  const banner = useMemo(() => [tet ? `Chúc Mừng Năm Mới · ${tet.name} ${tet.year}` : ''], [tet]);
  if (!tet) return null;
  const front = PAVILION.z + 1.6 + 0.19;
  return (
    <group>
      <Paper
        lines={right}
        width={0.32}
        height={1.7}
        px={160}
        size={34}
        position={[0.9, 2.15, front]}
      />
      <Paper
        lines={left}
        width={0.32}
        height={1.7}
        px={160}
        size={34}
        position={[-0.9, 2.15, front]}
      />
      <Paper
        lines={plaque}
        width={1.5}
        height={0.3}
        px={300}
        size={50}
        position={[0, 3.12, front]}
      />
      <LanternString a={[-3.4, PAVILION.z + 2.7]} b={[3.4, PAVILION.z + 2.7]} y={3.7} n={5} />
      <LanternString a={[-2.6, 9.5]} b={[2.6, 9.5]} y={2.5} n={3} />
      <LanternString a={[-2.6, 15]} b={[2.6, 15]} y={2.5} n={3} />
      <Paper
        lines={banner}
        width={4.6}
        height={0.5}
        px={260}
        size={70}
        position={[0, 2.75, 19.3]}
        rotation={[0, Math.PI, 0]}
      />
    </group>
  );
}

// ── Fireworks ────────────────────────────────────────────────────────────────

const SPARKS = 90;
const POOL = 10;

/** A soft round glow, so sparks are not drawn as squares. */
function sparkTexture(): CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 32;
  const ctx = c.getContext('2d');
  if (ctx) {
    const g = ctx.createRadialGradient(16, 16, 0, 16, 16, 16);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.35, 'rgba(255,255,255,0.8)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 32, 32);
  }
  return new CanvasTexture(c);
}
const RISE = 1.1;
const FADE = 2.4;
const COLOURS = ['#ff4d4d', '#ffd24d', '#7dff8a', '#6fc3ff', '#ff7de9', '#ffffff', '#ffa14d'];

interface Burst {
  points: Points;
  velocity: Float32Array;
  start: number;
  from: [number, number, number];
  height: number;
  boomed: boolean;
}

/**
 * Fireworks over whichever area you are in: the big show at giao thừa, a small one on the
 * first evenings of Tết (and in `?time=` previews).
 */
export function Fireworks() {
  const group = useRef<Group>(null);
  const spark = useMemo(sparkTexture, []);
  const bursts = useMemo<Burst[]>(
    () =>
      Array.from({ length: POOL }, () => {
        const geometry = new BufferGeometry();
        geometry.setAttribute('position', new BufferAttribute(new Float32Array(SPARKS * 3), 3));
        const material = new PointsMaterial({
          size: 0.35,
          map: spark,
          transparent: true,
          opacity: 0,
          depthWrite: false,
          blending: AdditiveBlending,
          fog: false,
        });
        const points = new Points(geometry, material);
        points.frustumCulled = false;
        return {
          points,
          velocity: new Float32Array(SPARKS * 3),
          start: -100,
          from: [0, 0, 0],
          height: 18,
          boomed: true,
        };
      }),
    [spark],
  );
  useEffect(
    () => () => {
      spark.dispose();
      for (const b of bursts) {
        b.points.geometry.dispose();
        (b.points.material as PointsMaterial).dispose();
      }
    },
    [bursts, spark],
  );
  const show = useRef<{ kind: 'big' | 'small' | null; checked: number; next: number }>({
    kind: null,
    checked: -10,
    next: 0,
  });

  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    const s = show.current;
    if (t - s.checked > 1) {
      s.kind = fireworksAt(worldNow());
      s.checked = t;
    }
    if (s.kind && t >= s.next) {
      const free = bursts.find((b) => t - b.start > RISE + FADE);
      if (free) launch(free, t);
      s.next = t + (s.kind === 'big' ? 0.35 + Math.random() * 0.5 : 1.2 + Math.random() * 1.5);
    }
    for (const b of bursts) animate(b, t);
  });

  return (
    <group ref={group}>
      {bursts.map((b, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: a fixed pool
        <primitive key={i} object={b.points} />
      ))}
    </group>
  );
}

function launch(b: Burst, t: number) {
  // Ahead of the player (north, where the camera looks first).
  // Low enough to burst inside the follow camera's view, which looks down at the ground.
  b.from = [player.x + (Math.random() - 0.5) * 22, 0, player.z - 3 - Math.random() * 7];
  b.height = 4.5 + Math.random() * 3;
  b.start = t;
  b.boomed = false;
  const material = b.points.material as PointsMaterial;
  material.color = new Color(COLOURS[Math.floor(Math.random() * COLOURS.length)]);
  const speed = 3.5 + Math.random() * 2.5;
  for (let i = 0; i < SPARKS; i++) {
    // Evenly over a sphere.
    const y = 1 - (2 * (i + 0.5)) / SPARKS;
    const r = Math.sqrt(1 - y * y);
    const a = i * 2.39996;
    b.velocity[i * 3] = Math.cos(a) * r * speed;
    b.velocity[i * 3 + 1] = y * speed;
    b.velocity[i * 3 + 2] = Math.sin(a) * r * speed;
  }
}

function animate(b: Burst, t: number) {
  const e = t - b.start;
  const material = b.points.material as PointsMaterial;
  const pos = b.points.geometry.getAttribute('position') as BufferAttribute;
  const arr = pos.array as Float32Array;
  if (e > RISE + FADE) {
    material.opacity = 0;
    return;
  }
  const [x, , z] = b.from;
  if (e < RISE) {
    // The rocket going up: every spark in one bright point.
    const y = b.height * (1 - (1 - e / RISE) ** 2);
    for (let i = 0; i < SPARKS; i++) arr.set([x, y, z], i * 3);
    material.opacity = 0.9;
    material.size = 0.5;
  } else {
    if (!b.boomed) {
      b.boomed = true;
      playSound('firework');
    }
    const k = e - RISE;
    // Sparks slow down (drag) and fall (gravity).
    const spread = (1 - Math.exp(-1.6 * k)) / 1.6;
    for (let i = 0; i < SPARKS; i++) {
      arr[i * 3] = x + (b.velocity[i * 3] ?? 0) * spread;
      arr[i * 3 + 1] = b.height + (b.velocity[i * 3 + 1] ?? 0) * spread - 1.2 * k * k;
      arr[i * 3 + 2] = z + (b.velocity[i * 3 + 2] ?? 0) * spread;
    }
    material.opacity = Math.max(0, 1 - k / FADE);
    material.size = 0.8;
  }
  pos.needsUpdate = true;
}
