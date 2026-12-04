import { type Character, HAIR_COLORS } from '@playground/shared';

/**
 * Draws the face (eyes, brows, mouth, blush, facial hair) on a transparent canvas that is
 * wrapped onto the front of the head. Coordinates are normalised to the face patch:
 * x 0..1 left→right as seen from the front, y 0..1 top→bottom.
 */

export const FACE_CANVAS = { width: 512, height: 352 } as const;

const INK = '#2b211c';
const MOUTH_INSIDE = '#6e2a24';
const TONGUE = '#e08a86';
const BLUSH = 'rgba(240, 150, 150, 0.55)';

type Ctx = CanvasRenderingContext2D;

export function drawFace(ctx: Ctx, c: Character, opts: { blink?: boolean } = {}) {
  const { width: W, height: H } = FACE_CANVAS;
  const px = (x: number) => x * W;
  const py = (y: number) => y * H;
  ctx.clearRect(0, 0, W, H);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const hair = HAIR_COLORS[c.hairColor] ?? HAIR_COLORS[0];
  const eyeY = 0.47;
  const eyeDX = 0.13;

  // Blush sits under everything else.
  ctx.fillStyle = BLUSH;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(px(0.5 + side * 0.22), py(0.62), 26, 16, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  if (c.facialHair === 'beard') drawBeard(ctx, px, py, hair);

  // Eyes
  for (const side of [-1, 1]) {
    const x = px(0.5 + side * eyeDX);
    const y = py(eyeY);
    ctx.strokeStyle = INK;
    ctx.fillStyle = INK;
    ctx.lineWidth = 9;
    if (opts.blink) {
      arc(ctx, x, y - 4, 16, 0.15 * Math.PI, 0.85 * Math.PI);
      continue;
    }
    switch (c.eyes) {
      case 'round':
        ctx.beginPath();
        ctx.ellipse(x, y, 16, 19, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(x - 5, y - 7, 5, 0, Math.PI * 2);
        ctx.fill();
        break;
      case 'smiling':
        arc(ctx, x, y + 8, 18, 1.15 * Math.PI, 1.85 * Math.PI);
        break;
      case 'sleepy':
        ctx.beginPath();
        ctx.arc(x, y - 2, 15, 0, Math.PI);
        ctx.closePath();
        ctx.fill();
        ctx.lineWidth = 7;
        line(ctx, x - 19, y - 3, x + 19, y - 3);
        break;
    }
  }

  // Brows
  // Dark hair colours tint the brows; light or playful ones would vanish, so those use ink.
  ctx.strokeStyle = c.hairColor <= 3 ? hair : INK;
  ctx.lineWidth = 8;
  for (const side of [-1, 1]) {
    const x = px(0.5 + side * eyeDX);
    const y = py(0.29);
    switch (c.brows) {
      case 'soft':
        arc(ctx, x, y + 14, 20, 1.3 * Math.PI, 1.7 * Math.PI);
        break;
      case 'straight':
        // Inner end a little lower.
        line(ctx, x - 18, y + 2, x + 18, y + 2 - side * 3);
        break;
      case 'arched':
        arc(ctx, x, y + 22, 24, 1.2 * Math.PI, 1.8 * Math.PI);
        break;
    }
  }

  if (c.facialHair === 'moustache') drawMoustache(ctx, px, py, hair);

  // Mouth
  const mx = px(0.5);
  const my = py(0.75);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 8;
  switch (c.mouth) {
    case 'slight':
      arc(ctx, mx, my - 16, 22, 0.25 * Math.PI, 0.75 * Math.PI);
      break;
    case 'calm':
      line(ctx, mx - 15, my, mx + 15, my);
      break;
    case 'broad':
      ctx.fillStyle = MOUTH_INSIDE;
      ctx.beginPath();
      ctx.moveTo(mx - 30, my - 10);
      ctx.quadraticCurveTo(mx, my - 4, mx + 30, my - 10);
      ctx.quadraticCurveTo(mx + 26, my + 30, mx, my + 32);
      ctx.quadraticCurveTo(mx - 26, my + 30, mx - 30, my - 10);
      ctx.closePath();
      ctx.fill();
      ctx.save();
      ctx.clip();
      ctx.fillStyle = TONGUE;
      ctx.beginPath();
      ctx.ellipse(mx, my + 30, 18, 12, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      ctx.lineWidth = 6;
      ctx.stroke();
      break;
  }
}

function drawMoustache(
  ctx: Ctx,
  px: (n: number) => number,
  py: (n: number) => number,
  color: string,
) {
  ctx.fillStyle = color;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(px(0.5), py(0.64));
    ctx.quadraticCurveTo(px(0.5 + side * 0.07), py(0.6), px(0.5 + side * 0.13), py(0.68));
    ctx.quadraticCurveTo(px(0.5 + side * 0.07), py(0.69), px(0.5), py(0.68));
    ctx.closePath();
    ctx.fill();
  }
}

function drawBeard(ctx: Ctx, px: (n: number) => number, py: (n: number) => number, color: string) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(px(0.22), py(0.5));
  ctx.quadraticCurveTo(px(0.26), py(0.66), px(0.36), py(0.66));
  ctx.quadraticCurveTo(px(0.5), py(0.6), px(0.64), py(0.66));
  ctx.quadraticCurveTo(px(0.74), py(0.66), px(0.78), py(0.5));
  ctx.lineTo(px(0.8), py(0.8));
  ctx.quadraticCurveTo(px(0.72), py(1.0), px(0.5), py(1.02));
  ctx.quadraticCurveTo(px(0.28), py(1.0), px(0.2), py(0.8));
  ctx.closePath();
  ctx.fill();
}

function arc(ctx: Ctx, x: number, y: number, r: number, from: number, to: number) {
  ctx.beginPath();
  ctx.arc(x, y, r, from, to);
  ctx.stroke();
}

function line(ctx: Ctx, x1: number, y1: number, x2: number, y2: number) {
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
}
