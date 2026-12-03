/**
 * A quiet low-poly garden behind the sign-in screens: hills, a few faceted trees in
 * moss, blossom and ginkgo tones. Pure SVG so it costs nothing to load.
 */

type Tree = { x: number; y: number; s: number; tone: 'moss' | 'sage' | 'blossom' | 'ginkgo' };

const TONES = {
  moss: ['#6f8a5c', '#5f7a4f', '#809c6b'],
  sage: ['#9bb086', '#8aa077', '#adc19a'],
  blossom: ['#eab3bf', '#df9dab', '#f3c6cf'],
  ginkgo: ['#ead07a', '#ddbd57', '#f1dc96'],
} as const;

const TREES: Tree[] = [
  { x: 70, y: 610, s: 1.25, tone: 'moss' },
  { x: 175, y: 640, s: 0.9, tone: 'blossom' },
  { x: 260, y: 600, s: 1.1, tone: 'sage' },
  { x: 1180, y: 605, s: 1.3, tone: 'moss' },
  { x: 1300, y: 630, s: 1, tone: 'ginkgo' },
  { x: 1385, y: 600, s: 1.2, tone: 'sage' },
  { x: 1080, y: 650, s: 0.8, tone: 'blossom' },
  { x: 360, y: 655, s: 0.75, tone: 'ginkgo' },
];

function LowPolyTree({ x, y, s, tone }: Tree) {
  const [a, b, c] = TONES[tone];
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <path d="M-6 0 L-4 -60 L4 -60 L6 0 Z" fill="#7a5b45" />
      <path d="M0 -150 L-55 -75 L-35 -40 Z" fill={a} />
      <path d="M0 -150 L-35 -40 L30 -45 Z" fill={b} />
      <path d="M0 -150 L30 -45 L55 -80 Z" fill={c} />
      <path d="M-35 -40 L0 -25 L30 -45 Z" fill={b} />
    </g>
  );
}

export function Backdrop() {
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 overflow-hidden">
      <div className="absolute inset-0 bg-gradient-to-b from-[#e7ebdc] via-[#d3dbc2] to-sage" />
      <svg
        aria-hidden
        className="absolute bottom-0 left-1/2 h-[75vh] min-w-[1440px] -translate-x-1/2"
        viewBox="0 0 1440 720"
        preserveAspectRatio="xMidYMax slice"
      >
        <path d="M0 520 Q 360 430 720 500 T 1440 480 L1440 720 L0 720 Z" fill="#bccaa5" />
        <path d="M0 600 Q 400 540 760 590 T 1440 570 L1440 720 L0 720 Z" fill="#aebd95" />
        {TREES.map((t) => (
          <LowPolyTree key={`${t.x}-${t.y}`} {...t} />
        ))}
        <path d="M0 670 Q 500 640 900 665 T 1440 655 L1440 720 L0 720 Z" fill="#9fb086" />
      </svg>
    </div>
  );
}
