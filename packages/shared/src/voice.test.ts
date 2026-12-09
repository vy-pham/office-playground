import { describe, expect, it } from 'vitest';
import { VOICE_FAR, VOICE_NEAR, voiceGain } from './voice';

describe('voice', () => {
  it('fades with distance', () => {
    const a = { x: 0, z: 0 };
    expect(voiceGain(a, { x: VOICE_NEAR, z: 0 })).toBe(1);
    expect(voiceGain(a, { x: VOICE_FAR, z: 0 })).toBe(0);
    const mid = voiceGain(a, { x: (VOICE_NEAR + VOICE_FAR) / 2, z: 0 });
    expect(mid).toBeGreaterThan(0);
    expect(mid).toBeLessThan(0.5);
  });
});
