import { z } from 'zod';
import type { Bounds } from './world/collision';
import { COURTYARD_YARD, LAKE_AREA, TEA_AREA } from './world/courtyard';

/**
 * Voice chat (LiveKit). Each playground room is one LiveKit room; who you hear is decided
 * here, from where people stand:
 *  - the courtyard, the tea clearing and the lake shore are separate areas: you only hear
 *    people in your own area (someone on the path between areas hears by distance alone);
 *  - within reach, the closer the louder: full volume up to `VOICE_NEAR` metres, silent
 *    from `VOICE_FAR`.
 */

/** Off: not in voice. Muted: listening only. On: talking too. */
export const VOICE_STATES = ['off', 'muted', 'on'] as const;
export type VoiceState = (typeof VOICE_STATES)[number];
export const VoiceStateSchema = z.enum(VOICE_STATES);

export const VOICE_NEAR = 3;
export const VOICE_FAR = 14;

export type VoiceArea = 'courtyard' | 'tea' | 'lake';

const AREAS: Array<[VoiceArea, Bounds]> = [
  ['courtyard', COURTYARD_YARD],
  ['tea', TEA_AREA],
  ['lake', LAKE_AREA],
];

/** The area a point is in; null on the paths between them. */
export function voiceArea(p: { x: number; z: number }): VoiceArea | null {
  for (const [area, b] of AREAS) {
    if (p.x >= b.minX && p.x <= b.maxX && p.z >= b.minZ && p.z <= b.maxZ) return area;
  }
  return null;
}

/** How loud `b` sounds to `a`, 0 … 1. */
export function voiceGain(a: { x: number; z: number }, b: { x: number; z: number }): number {
  const areaA = voiceArea(a);
  const areaB = voiceArea(b);
  if (areaA && areaB && areaA !== areaB) return 0;
  const d = Math.hypot(a.x - b.x, a.z - b.z);
  if (d <= VOICE_NEAR) return 1;
  if (d >= VOICE_FAR) return 0;
  const f = (VOICE_FAR - d) / (VOICE_FAR - VOICE_NEAR);
  return f * f;
}

/** `GET /voice`: is voice set up on this server? */
export interface VoiceConfigResponse {
  enabled: boolean;
}

/** `POST /rooms/:id/voice-token`: how to join the room's voice channel. */
export interface VoiceTokenResponse {
  /** LiveKit server, `wss://…`. */
  url: string;
  token: string;
  /** The LiveKit room name. */
  room: string;
}
