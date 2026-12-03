import { MeshStandardMaterial } from 'three';
import { WORLD } from '../props/palette';

/**
 * Shared by every lantern so night can brighten them all with one number (see <Sky>).
 * Marked so occlusion fading leaves it alone: fading it would dim every lantern at once.
 */
export const lanternGlow = new MeshStandardMaterial({
  color: WORLD.lantern,
  emissive: WORLD.lantern,
  emissiveIntensity: 0.4,
  flatShading: true,
  roughness: 0.9,
});
lanternGlow.userData.noFade = true;
