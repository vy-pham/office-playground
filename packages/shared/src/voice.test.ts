import { describe, expect, it } from 'vitest';
import { VOICE_FAR, VOICE_NEAR, voiceArea, voiceGain } from './voice';
import { COURTYARD_SPAWN, LAKE, TEA_HOUSE } from './world/courtyard';

describe('voice', () => {
  it('knows the areas', () => {
    expect(voiceArea(COURTYARD_SPAWN)).toBe('courtyard');
    expect(voiceArea(TEA_HOUSE)).toBe('tea');
    expect(voiceArea({ x: LAKE.x + 4, z: LAKE.z })).toBe('lake');
    expect(voiceArea({ x: 100, z: 100 })).toBeNull();
  });

  it('fades with distance', () => {
    const a = { x: 0, z: 0 };
    expect(voiceGain(a, { x: VOICE_NEAR, z: 0 })).toBe(1);
    const mid = voiceGain(a, { x: (VOICE_NEAR + VOICE_FAR) / 2, z: 0 });
    expect(mid).toBeGreaterThan(0);
    expect(mid).toBeLessThan(1);
    expect(voiceGain(a, { x: 0, z: VOICE_FAR })).toBe(0);
  });

  it('keeps areas apart, but not the paths between them', () => {
    // Either side of the tea gate: close, but in different areas.
    expect(voiceGain({ x: -12, z: -18 }, { x: -12, z: -22 })).toBe(0);
    expect(voiceGain({ x: -12, z: -20 }, { x: -12, z: -22 })).toBe(1);
  });
});
