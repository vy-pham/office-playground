import { LANTERNS } from '@playground/shared';
import { MeshStandardMaterial } from 'three';
import { WORLD } from '../props/palette';

const glow = () => {
  const m = new MeshStandardMaterial({
    color: WORLD.lantern,
    emissive: WORLD.lantern,
    emissiveIntensity: 0.4,
    flatShading: true,
    roughness: 0.9,
  });
  // Occlusion fading must leave it alone: the material may be shared.
  m.userData.noFade = true;
  return m;
};

/** Gate lanterns: always on, brightened at night by <Sky>. */
export const lanternGlow = glow();

/** One per stone lantern (they can be switched off one by one), by lantern id. */
export const lanternWindows = new Map(LANTERNS.map((l) => [l.id, glow()]));
