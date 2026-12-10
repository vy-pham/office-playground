import { z } from 'zod';
import type { Character } from './character';
import type { FocusView } from './focus';
import { GameOpSchema, type GameView } from './games';
import type { StatusView } from './status';
import { type VoiceState, VoiceStateSchema } from './voice';
import type { AnimalTuple, FeedView, StickView } from './world/animals';
import { AREA_IDS, type AreaId } from './world/courtyard';
import type { CatchView, FishingView } from './world/fishing';
import { ACTION_IDS, type ActionId, type AppleView } from './world/interactions';
import type { CupView, TeapotView } from './world/tea';

/**
 * Realtime protocol: JSON messages over one WebSocket (`/ws` on the API server).
 *
 * 1. The client opens the socket and sends `hello` with its access token.
 * 2. The server answers `welcome` (everyone in the area, recent chat) or closes the socket.
 * 3. The client sends `move` while walking and `say` to chat; the server broadcasts.
 * 4. Walking through a gate, the client sends `travel`; the server moves it to that area
 *    and sends a fresh `welcome`. Each area (courtyard, tea clearing, lake shore) is its own
 *    space: people, chat, things and animals in one are not seen from another.
 *
 * Positions are client-driven but checked by the server (speed and bounds). Anything that
 * decides an outcome (seats, fish) will be server-side when it exists.
 */

/**
 * Quick reactions anyone can show: a gesture plus an emoji floating over the head.
 * Keys 1–6 in the picker (R), in this order.
 */
export const REACTIONS = ['wave', 'clap', 'heart', 'laugh', 'thumbsUp', 'party'] as const;
export type Reaction = (typeof REACTIONS)[number];
export const REACTION_EMOJI: Record<Reaction, string> = {
  wave: '👋',
  clap: '👏',
  heart: '❤️',
  laugh: '😂',
  thumbsUp: '👍',
  party: '🎉',
};
/** One reaction per this long at most (ms); more are ignored. */
export const REACTION_GAP_MS = 800;

/** How long a request to join someone in a tub or bed waits for an answer. */
export const ASK_TIMEOUT_MS = 30_000;

/** How often a walking client reports its position, and the server broadcasts moves. */
export const MOVE_INTERVAL_MS = 100;
export const CHAT_MAX_LENGTH = 200;
/** Messages kept in memory and sent to people who arrive. */
export const CHAT_HISTORY = 50;
/** Fastest anyone can move (m/s); a little above running speed. */
export const MAX_MOVE_SPEED = 7;

export const CLOSE_CODES = {
  /** Malformed or unexpected message. */
  protocol: 4000,
  /** The same account connected from somewhere else (another tab or device). */
  replaced: 4001,
  /** Too many messages. */
  flood: 4029,
  /** Missing, invalid or expired access token. */
  unauthorized: 4401,
  /** No `hello` in time. */
  helloTimeout: 4408,
  /** Not a member of that room (join it over REST first). */
  forbidden: 4403,
  /** The room does not exist (any more). */
  roomGone: 4404,
  /** The owner took you out of the room (or banned you). */
  removed: 4410,
} as const;

const coord = z.number().min(-1000).max(1000);
const PoseSchema = z.object({ x: coord, z: coord, facing: z.number().min(-100).max(100) });

export const ClientMessageSchema = z.discriminatedUnion('t', [
  z.object({
    t: z.literal('hello'),
    token: z.string().min(1).max(4096),
    /**
     * Where the client already is (after a reconnect); the area is the one this point lies
     * in. Omitted on a fresh page load.
     */
    at: PoseSchema.optional(),
    /** Which room (the main courtyard when omitted). Entry is checked against membership. */
    room: z.string().min(1).max(40).optional(),
    /** The browser's time zone (IANA), so others can see your local time. */
    tz: z.string().max(64).optional(),
  }),
  PoseSchema.extend({ t: z.literal('move'), speed: z.number().min(0).max(50) }),
  z.object({
    t: z.literal('say'),
    text: z.string().trim().min(1).max(CHAT_MAX_LENGTH),
    /** Only this area (default), or everyone in the room whatever area they are in. */
    channel: z.enum(['area', 'room']).optional(),
  }),
  /** Use something: sit on a seat, toggle a lantern, hug/kick a tree, pick up an apple. */
  z.object({
    t: z.literal('act'),
    id: z.string().min(1).max(40),
    action: z.enum(ACTION_IDS),
  }),
  /** Get up from a seat. */
  z.object({ t: z.literal('stand') }),
  /** The tab was hidden or idle for a while (or is back). */
  z.object({ t: z.literal('away'), away: z.boolean() }),
  /** Joined / left voice chat, or (un)muted the microphone. */
  z.object({ t: z.literal('voice'), state: VoiceStateSchema }),
  /** Walking through a gate into another area (you must be in the gate). */
  z.object({ t: z.literal('travel'), to: z.enum(AREA_IDS) }),
  /** Something at a game table in the play yard: sit, move, bet… */
  z.object({ t: z.literal('game'), table: z.string().min(1).max(40), op: GameOpSchema }),
  /** A quick reaction (wave, clap…) everyone around sees. */
  z.object({ t: z.literal('react'), kind: z.enum(REACTIONS) }),
  /** In a tub or bed: let someone who asked join you, or not. */
  z.object({ t: z.literal('answer'), from: z.string().min(1).max(64), yes: z.boolean() }),
]);
export type ClientMessage = z.infer<typeof ClientMessageSchema>;

export interface PlayerView {
  id: string;
  name: string;
  /** Null if the stored look is outdated; draw a default one. */
  character: Character | null;
  x: number;
  z: number;
  facing: number;
  speed: number;
  /** The seat this player sits on, if any. */
  seat: string | null;
  /** A stick or cat in their hands, a handful of seed, or a drink. */
  holding: string | null;
  /** The drink in their hands, when `holding` is one. */
  cup: CupView | null;
  /** Their line in the water, if fishing. */
  fishing: FishingView | null;
  status: StatusView;
  /** Tab hidden or idle for a while. */
  away: boolean;
  /** Their time zone (IANA), for "their local time". */
  tz: string | null;
  /** In voice chat, and whether their microphone is on. */
  voice: VoiceState;
}

/** Who hears a chat line: the people in the speaker's area, or the whole room. */
export type ChatChannel = 'area' | 'room';

export interface ChatMessage {
  id: string;
  from: string;
  name: string;
  text: string;
  /** Epoch ms. */
  at: number;
  channel: ChatChannel;
  /** Where it was said. */
  area: AreaId;
}

/** [id, x, z, facing, speed] — compact, sent ten times a second. */
export type MoveTuple = [string, number, number, number, number];

/** Shared state of the things in an area. */
export interface WorldState {
  /** Lantern id → lit. */
  lanterns: Record<string, boolean>;
  /** Apples lying on the ground. */
  apples: AppleView[];
  animals: AnimalTuple[];
  sticks: StickView[];
  /** Birdseed on the ground. */
  feeds: FeedView[];
  /** Table id → the pot of tea on it. */
  teapots: Record<string, TeapotView>;
  /** The game tables of the play yard (none elsewhere). */
  games: GameView[];
  /** The office's shared pomodoro (null in other areas). */
  focus: FocusView | null;
}

/** A one-off animation someone plays (everyone sees it), and its effect on the world. */
export interface Emote {
  t: 'emote';
  /** Who. */
  id: string;
  action: Exclude<ActionId, 'sit' | 'toggle'>;
  /** The tree, apple, stick, animal, nest, or scattered seed. */
  target: string;
  /** They turn to face the target. */
  facing: number;
  /** A kick that shook an apple loose. */
  apple?: AppleView;
  /** The fish just caught, or let go. */
  fish?: CatchView;
  /** Today's fortune (index into FORTUNES); `again` if already drawn today. */
  fortune?: { index: number; again: boolean };
  /** Tết: the red envelope's play points. */
  lixi?: number;
  /** Tết: the calligrapher's word for you (index into CHU); `again` if already given today. */
  word?: { index: number; again: boolean };
}

export type ActionError =
  | 'RATE_LIMITED'
  /** Already asking to join someone in a tub or bed: wait for the answer. */
  | 'ASKING'
  | 'SEAT_TAKEN'
  | 'CAT_ON_SEAT'
  | 'HANDS_FULL'
  | 'TOO_FAR'
  | 'GONE'
  /** The tea is still steeping, or the phin still dripping. */
  | 'NOT_READY'
  /** No tea on the table. */
  | 'POT_EMPTY'
  /** There is still tea on the table: no need for another pot. */
  | 'POT_FULL'
  /** Struck before anything bit: the fish swam off. */
  | 'TOO_EARLY'
  /** Struck too late (or not at all). */
  | 'GOT_AWAY'
  /** The bag is full: let some go first. */
  | 'BAG_FULL'
  /** Only at Tết (red envelopes: from mùng 1). */
  | 'NOT_TET'
  /** Today's red envelope was already taken. */
  | 'LIXI_TAKEN'
  /** Someone else's desk: only its owner sits there. */
  | 'DESK_TAKEN'
  /** The fish in that tank were fed a moment ago. */
  | 'FED'
  /** Game tables: wait for your turn; that move is not allowed; out of points; too late to bet. */
  | 'NOT_YOUR_TURN'
  | 'BAD_MOVE'
  | 'NO_POINTS'
  | 'BETS_CLOSED';

export type ServerMessage =
  | {
      t: 'welcome';
      room: string;
      /** The area you are in; everything else in the message is about this area. */
      area: AreaId;
      you: PlayerView;
      players: PlayerView[];
      chat: ChatMessage[];
      world: WorldState;
    }
  | { t: 'join'; player: PlayerView }
  | { t: 'update'; player: PlayerView }
  | { t: 'leave'; id: string }
  | { t: 'moves'; moves: MoveTuple[] }
  | { t: 'chat'; message: ChatMessage }
  | Emote
  | { t: 'lantern'; id: string; lit: boolean }
  /** Animals that moved or changed state since the last tick. */
  | { t: 'animals'; animals: AnimalTuple[] }
  /** All sticks (a handful); `thrown` animates one flying from where it was thrown. */
  | { t: 'sticks'; sticks: StickView[]; thrown?: { id: string; from: { x: number; z: number } } }
  /** All birdseed on the ground (scattered or eaten up). */
  | { t: 'feeds'; feeds: FeedView[] }
  /** The notice board changed: fetch the notes again. */
  | { t: 'notes' }
  /** The focus table's pomodoro moved on (started, focus ↔ break, emptied). */
  | { t: 'focus'; focus: FocusView }
  /** Someone took, decorated or gave up a desk in the office: fetch the desks again. */
  | { t: 'desks' }
  /** The owner renamed the room or changed its description: fetch it again. */
  | { t: 'roomInfo' }
  /** To the first one in a tub or bed: someone asks to join (answer with `answer`). */
  | { t: 'ask'; from: string; name: string; seat: string }
  /** To the host: that request was withdrawn, timed out or no longer fits. */
  | { t: 'askGone'; from: string }
  /** To the one asking: waiting for `name` (the first one in). */
  | { t: 'asking'; seat: string; name: string }
  /** To the one asking: the answer (`expired`: nobody answered in time, or it no longer fits). */
  | { t: 'answered'; yes: boolean; name: string; expired?: boolean }
  /**
   * Sent just before the server closes the socket, with the close code. Some proxies drop
   * the close frame itself, so the client acts on this instead.
   */
  | { t: 'bye'; code: number }
  /** A pot was brewed, poured from, emptied or cleared away. */
  | { t: 'teapot'; table: string; pot: TeapotView | null }
  /** A game table changed (a move, someone sat down, the dice). */
  | { t: 'game'; game: GameView }
  /** Someone reacted (their gesture, and the emoji over their head). */
  | { t: 'react'; id: string; kind: Reaction }
  | { t: 'error'; code: ActionError };
