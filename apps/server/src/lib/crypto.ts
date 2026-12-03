import { createHash, createHmac, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';

export const sha256 = (value: string) => createHash('sha256').update(value).digest('hex');

export const hmac = (secret: string, value: string) =>
  createHmac('sha256', secret).update(value).digest('hex');

/** 256 bits, URL-safe. */
export const newOpaqueToken = () => randomBytes(32).toString('base64url');

/** Uniformly random numeric code, zero-padded (e.g. "042917"). */
export const newNumericCode = (length: number) =>
  String(randomInt(0, 10 ** length)).padStart(length, '0');

export function safeEqualHex(a: string, b: string): boolean {
  const ba = Buffer.from(a, 'hex');
  const bb = Buffer.from(b, 'hex');
  return ba.length === bb.length && timingSafeEqual(ba, bb);
}
