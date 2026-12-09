import { z } from 'zod';
import { DESK_SPOTS } from './world/courtyard';

/**
 * Bàn làm việc: the personal desks in the office. Anyone may take a free desk (one per
 * person in each room); it then carries their name, and they can put a few things on it.
 * Only the owner sits at an owned desk. The owner (or the room's owner) can give it up.
 */

export const DESK_IDS = DESK_SPOTS.map((_, i) => `desk:${i}`);

/** Things you can put on your desk. */
export const DESK_DECOR = [
  'plant',
  'cactus',
  'mug',
  'frame',
  'lamp',
  'books',
  'duck',
  'globe',
] as const;
export type DeskDecor = (typeof DESK_DECOR)[number];
/** At most this many on one desk. */
export const DESK_DECOR_MAX = 3;

export const DeskIdSchema = z.string().refine((id) => DESK_IDS.includes(id), 'No such desk');

export const SetDeskDecorBodySchema = z.object({
  decor: z
    .array(z.enum(DESK_DECOR))
    .max(DESK_DECOR_MAX)
    .refine((items) => new Set(items).size === items.length, 'Each thing once'),
});
export type SetDeskDecorBody = z.input<typeof SetDeskDecorBodySchema>;

export interface DeskView {
  /** `desk:<n>`. */
  id: string;
  ownerId: string;
  ownerName: string;
  decor: DeskDecor[];
}

export interface DesksResponse {
  /** Only desks that someone has taken. */
  desks: DeskView[];
}
