import { z } from 'zod';
import type { AreaId } from './world/courtyard';

/**
 * Voice chat (LiveKit). Each area of a playground room (courtyard, tea clearing, lake
 * shore) is one LiveKit room, so you only ever hear people in your own area. Within it,
 * the closer the louder: full volume up to `VOICE_NEAR` metres, silent from `VOICE_FAR`.
 */

/** Off: not in voice. Muted: listening only. On: talking too. */
export const VOICE_STATES = ['off', 'muted', 'on'] as const;
export type VoiceState = (typeof VOICE_STATES)[number];
export const VoiceStateSchema = z.enum(VOICE_STATES);

export const VOICE_NEAR = 3;
export const VOICE_FAR = 14;

/** How loud `b` sounds to `a` (both in the same area), 0 … 1. */
export function voiceGain(a: { x: number; z: number }, b: { x: number; z: number }): number {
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

/**
 * `POST /rooms/:id/voice-token`: how to join the voice channel of the area you are in
 * (as the realtime server knows it: you must be connected).
 */
export interface VoiceTokenResponse {
  /** LiveKit server, `wss://…`. */
  url: string;
  token: string;
  /** The LiveKit room name. */
  room: string;
  area: AreaId;
}
