import { type AreaId, MAIN_ROOM, type VoiceTokenResponse } from '@playground/shared';
import { SignJWT } from 'jose';
import { AppError } from '../../lib/errors';

export interface VoiceConfig {
  /** LiveKit server for clients, `wss://…`. */
  url: string;
  apiKey: string;
  apiSecret: string;
  /** LiveKit room names are `<prefix><playground room id>.<area>`. */
  roomPrefix: string;
}

export interface VoiceDeps {
  config: VoiceConfig | null;
  canEnter: (userId: string, roomId: string) => Promise<'ok' | 'forbidden' | 'missing'>;
  displayName: (userId: string) => Promise<string | null>;
  /** The area the person is in right now (null if not connected to that room). */
  areaOf: (userId: string, roomId: string) => AreaId | null;
}

/** A voice token lasts this long; clients get a new one when they reconnect. */
export const VOICE_TOKEN_TTL_SECONDS = 2 * 60 * 60;

/**
 * Hands out LiveKit access tokens: you may join the voice channel of the area you are in,
 * in a room you may enter, with your user id as identity. Each area is its own LiveKit
 * room, so nobody hears across areas. Publishing is limited to the microphone (and, in the
 * office, a shared screen for the meeting room).
 */
export class VoiceService {
  constructor(private readonly deps: VoiceDeps) {}

  get enabled() {
    return this.deps.config !== null;
  }

  async token(userId: string, roomId: string): Promise<VoiceTokenResponse> {
    const { config } = this.deps;
    if (!config) throw new AppError('UNAVAILABLE', 'Voice is not set up');
    const entry = await this.deps.canEnter(userId, roomId);
    if (entry === 'missing') throw new AppError('NOT_FOUND', 'No such room');
    if (entry === 'forbidden') throw new AppError('FORBIDDEN', 'Not a member');
    const area = this.deps.areaOf(userId, roomId);
    if (!area) throw new AppError('FORBIDDEN', 'Not in the room');
    const name = (await this.deps.displayName(userId)) ?? '';
    const room = `${config.roomPrefix}${roomId || MAIN_ROOM}.${area}`;
    const now = Math.floor(Date.now() / 1000);
    const token = await new SignJWT({
      name,
      video: {
        room,
        roomJoin: true,
        canSubscribe: true,
        canPublish: true,
        canPublishData: false,
        // The office has a meeting room: there you may also share your screen.
        canPublishSources:
          area === 'office' ? ['microphone', 'screen_share', 'screen_share_audio'] : ['microphone'],
        canUpdateOwnMetadata: false,
      },
    })
      .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
      .setIssuer(config.apiKey)
      .setSubject(userId)
      .setJti(`${userId}-${now}`)
      .setNotBefore(now - 10)
      .setIssuedAt(now)
      .setExpirationTime(now + VOICE_TOKEN_TTL_SECONDS)
      .sign(new TextEncoder().encode(config.apiSecret));
    return { url: config.url, token, room, area };
  }
}
