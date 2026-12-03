import { z } from 'zod';

/**
 * A character's look. Colours are stored as palette indexes (not hex) so palettes can be
 * retuned later without migrating saved characters, and so the server can validate them.
 */

export const SKIN_TONES = [
  '#f3e1cf',
  '#ecd0b6',
  '#e2b998',
  '#d4a27c',
  '#c18a62',
  '#a5714c',
  '#80553a',
  '#5e3d2a',
] as const;

export const HAIR_COLORS = [
  '#2a1f1a', // black
  '#4a3226', // dark brown
  '#6e4a33', // brown
  '#8c4a2f', // auburn
  '#d9b36c', // blonde
  '#b9b4aa', // grey
  '#e4a0b0', // pink
  '#55688f', // blue
] as const;

export const OUTFIT_COLORS = [
  '#7c8f5a', // sage
  '#3c4a6b', // navy
  '#e9e4d4', // cream
  '#a8452f', // lantern red
  '#d1a23c', // mustard
  '#6d4a6b', // plum
  '#3f7a74', // teal
  '#3a3d40', // charcoal
] as const;

export const EYES = ['round', 'smiling', 'sleepy'] as const;
export const BROWS = ['soft', 'straight', 'arched'] as const;
export const MOUTHS = ['slight', 'broad', 'calm'] as const;
export const FACIAL_HAIR = ['none', 'moustache', 'beard'] as const;
export const HAIR_STYLES = ['short', 'bun', 'long', 'bob', 'spiky', 'bald'] as const;
export const OUTFITS = ['coat', 'sweater', 'robe'] as const;
export const ACCESSORIES = ['none', 'headphones', 'glasses', 'hat', 'flower'] as const;

const paletteIndex = (palette: readonly string[]) =>
  z
    .number()
    .int()
    .min(0)
    .max(palette.length - 1);

export const CharacterSchema = z.object({
  skin: paletteIndex(SKIN_TONES),
  eyes: z.enum(EYES),
  brows: z.enum(BROWS),
  mouth: z.enum(MOUTHS),
  facialHair: z.enum(FACIAL_HAIR),
  hairStyle: z.enum(HAIR_STYLES),
  hairColor: paletteIndex(HAIR_COLORS),
  outfit: z.enum(OUTFITS),
  outfitColor: paletteIndex(OUTFIT_COLORS),
  accessory: z.enum(ACCESSORIES),
});
export type Character = z.infer<typeof CharacterSchema>;

export const SaveCharacterBodySchema = z.object({ character: CharacterSchema });

export const DEFAULT_CHARACTER: Character = {
  skin: 1,
  eyes: 'smiling',
  brows: 'soft',
  mouth: 'slight',
  facialHair: 'none',
  hairStyle: 'short',
  hairColor: 0,
  outfit: 'coat',
  outfitColor: 0,
  accessory: 'none',
};

/** `random` returns a number in [0, 1); injectable for tests. */
export function randomCharacter(random: () => number = Math.random): Character {
  const pick = <T>(list: readonly T[]): T => list[Math.floor(random() * list.length)] as T;
  const index = (list: readonly unknown[]) => Math.floor(random() * list.length);
  return {
    skin: index(SKIN_TONES),
    eyes: pick(EYES),
    brows: pick(BROWS),
    mouth: pick(MOUTHS),
    // Facial hair and accessories are less common, so "none" is weighted up.
    facialHair: random() < 0.6 ? 'none' : pick(FACIAL_HAIR),
    hairStyle: pick(HAIR_STYLES),
    // Natural colours most of the time.
    hairColor: random() < 0.8 ? Math.floor(random() * 6) : index(HAIR_COLORS),
    outfit: pick(OUTFITS),
    outfitColor: index(OUTFIT_COLORS),
    accessory: random() < 0.4 ? 'none' : pick(ACCESSORIES),
  };
}
