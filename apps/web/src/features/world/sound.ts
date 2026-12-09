import { distanceToLake, distanceToWater, sunTimes } from '@playground/shared';
import { create } from 'zustand';
import { player } from './input';
import { WORLD_LOCATION, worldNow } from './sky/worldTime';

/**
 * Background sound, made on the fly with WebAudio (no audio files): water near the ponds,
 * birds and cicadas by day, crickets at night, and a few small effects. Starts on the first
 * click or key press (browsers block sound before that). Muting is remembered.
 */

const MUTE_KEY = 'playground.muted';

export const useSound = create<{ muted: boolean }>(() => ({
  muted: typeof localStorage !== 'undefined' && localStorage.getItem(MUTE_KEY) === '1',
}));

export function toggleMute() {
  const muted = !useSound.getState().muted;
  useSound.setState({ muted });
  try {
    localStorage.setItem(MUTE_KEY, muted ? '1' : '0');
  } catch {
    // Private mode: just not remembered.
  }
  if (engine) engine.master.gain.setTargetAtTime(muted ? 0 : VOLUME, engine.ctx.currentTime, 0.2);
}

const VOLUME = 0.7;

interface Engine {
  ctx: AudioContext;
  master: GainNode;
  noise: AudioBuffer;
  water: GainNode;
  cicadas: GainNode;
  timer: ReturnType<typeof setInterval>;
}

let engine: Engine | null = null;

/** White noise, a couple of seconds, looped by the sources that use it. */
function noiseBuffer(ctx: AudioContext): AudioBuffer {
  const buffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  return buffer;
}

function loopNoise(ctx: AudioContext, buffer: AudioBuffer): AudioBufferSourceNode {
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  src.loop = true;
  src.start();
  return src;
}

function build(): Engine | null {
  const Ctx =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  const ctx = new Ctx();
  const master = ctx.createGain();
  master.gain.value = useSound.getState().muted ? 0 : VOLUME;
  master.connect(ctx.destination);
  const noise = noiseBuffer(ctx);

  // Water: low rumble with a slow wobble, louder by the lake and the pond.
  const water = ctx.createGain();
  water.gain.value = 0;
  const waterLow = ctx.createBiquadFilter();
  waterLow.type = 'lowpass';
  waterLow.frequency.value = 520;
  const wobble = ctx.createOscillator();
  const wobbleDepth = ctx.createGain();
  wobble.frequency.value = 0.13;
  wobbleDepth.gain.value = 160;
  wobble.connect(wobbleDepth).connect(waterLow.frequency);
  wobble.start();
  loopNoise(ctx, noise).connect(waterLow).connect(water).connect(master);

  // Cicadas: a high, narrow band of noise, pulsing fast.
  const cicadas = ctx.createGain();
  cicadas.gain.value = 0;
  const band = ctx.createBiquadFilter();
  band.type = 'bandpass';
  band.frequency.value = 5200;
  band.Q.value = 9;
  const pulse = ctx.createGain();
  pulse.gain.value = 0.5;
  const lfo = ctx.createOscillator();
  const lfoDepth = ctx.createGain();
  lfo.frequency.value = 14;
  lfoDepth.gain.value = 0.5;
  lfo.connect(lfoDepth).connect(pulse.gain);
  lfo.start();
  loopNoise(ctx, noise).connect(band).connect(pulse).connect(cicadas).connect(master);

  const e: Engine = { ctx, master, noise, water, cicadas, timer: 0 as never };
  e.timer = setInterval(() => update(e), 500);
  update(e);
  return e;
}

/** Day or night, near water or not: fade the layers, and now and then a bird or a cricket. */
function update(e: Engine) {
  const { ctx } = e;
  if (ctx.state !== 'running') return;
  const now = worldNow();
  const { sunrise, sunset } = sunTimes(now, WORLD_LOCATION.lat, WORLD_LOCATION.lng);
  const day = now > sunrise && now < sunset;
  const hour = now.getHours() + now.getMinutes() / 60;
  const t = ctx.currentTime;

  const wet = Math.min(distanceToLake(player), distanceToWater(player));
  e.water.gain.setTargetAtTime(0.16 * Math.max(0, 1 - wet / 12) ** 1.5, t, 0.6);
  // Cicadas sing through the hot middle of the day.
  const heat = day ? Math.max(0, 1 - Math.abs(hour - 13.5) / 4.5) : 0;
  e.cicadas.gain.setTargetAtTime(0.05 * heat * (0.6 + 0.4 * Math.sin(t / 7)), t, 1.2);

  if (day && Math.random() < 0.2) birdSong(e);
  if (!day && Math.random() < 0.55) cricket(e);
}

/** A little run of rising chirps. */
function birdSong(e: Engine) {
  const { ctx, master } = e;
  const base = 2300 + Math.random() * 1500;
  const notes = 2 + Math.floor(Math.random() * 4);
  let at = ctx.currentTime + Math.random() * 0.3;
  const pan = ctx.createStereoPanner();
  pan.pan.value = Math.random() * 1.6 - 0.8;
  pan.connect(master);
  for (let i = 0; i < notes; i++) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const len = 0.06 + Math.random() * 0.08;
    osc.frequency.setValueAtTime(base * (0.9 + Math.random() * 0.2), at);
    osc.frequency.exponentialRampToValueAtTime(base * (1.25 + Math.random() * 0.4), at + len);
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(0.035, at + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0005, at + len);
    osc.connect(gain).connect(pan);
    osc.start(at);
    osc.stop(at + len + 0.02);
    at += len + 0.04 + Math.random() * 0.1;
  }
}

/** Three quick pulses of a high tone. */
function cricket(e: Engine) {
  const { ctx, master } = e;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  const pan = ctx.createStereoPanner();
  pan.pan.value = Math.random() * 1.4 - 0.7;
  osc.frequency.value = 4300 + Math.random() * 500;
  gain.gain.value = 0;
  const start = ctx.currentTime + Math.random() * 0.4;
  for (let i = 0; i < 3; i++) {
    const at = start + i * 0.07;
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(0.012, at + 0.012);
    gain.gain.linearRampToValueAtTime(0, at + 0.04);
  }
  osc.connect(gain).connect(pan).connect(master);
  osc.start(start);
  osc.stop(start + 0.3);
}

export type SoundEffect = 'sticks' | 'pin' | 'chime' | 'firework';

/** A short effect (does nothing until sound has started). */
export function playSound(effect: SoundEffect) {
  const e = engine;
  if (!e) return;
  if (e.ctx.state !== 'running') return;
  const { ctx, master, noise } = e;
  const t = ctx.currentTime;
  if (effect === 'sticks') {
    // Bamboo sticks rattling in their cup, then one falls out.
    for (let i = 0; i < 14; i++) {
      const at = t + i * 0.07 + Math.random() * 0.03;
      tap(e, at, 1600 + Math.random() * 1400, i === 13 ? 0.12 : 0.06);
    }
    return;
  }
  if (effect === 'firework') {
    // A distant boom, then a crackle.
    const src = ctx.createBufferSource();
    src.buffer = noise;
    const low = ctx.createBiquadFilter();
    low.type = 'lowpass';
    low.frequency.value = 260;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.35, t + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.9);
    src.connect(low).connect(gain).connect(master);
    src.start(t);
    src.stop(t + 1);
    for (let i = 0; i < 10; i++)
      tap(e, t + 0.25 + Math.random() * 0.9, 3000 + Math.random() * 3000, 0.03);
    return;
  }
  if (effect === 'chime') {
    // A small bell, twice: the pomodoro moved on.
    for (const [at, freq] of [
      [t, 1318.5],
      [t + 0.22, 1046.5],
    ] as const) {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = freq;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, at);
      gain.gain.exponentialRampToValueAtTime(0.18, at + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0005, at + 1.1);
      osc.connect(gain).connect(master);
      osc.start(at);
      osc.stop(at + 1.2);
    }
    return;
  }
  // Pin: a soft thunk into cork.
  const src = ctx.createBufferSource();
  src.buffer = noise;
  const low = ctx.createBiquadFilter();
  low.type = 'lowpass';
  low.frequency.value = 900;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.25, t);
  gain.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
  src.connect(low).connect(gain).connect(master);
  src.start(t);
  src.stop(t + 0.15);
}

function tap(e: Engine, at: number, freq: number, level: number) {
  const { ctx, master, noise } = e;
  const src = ctx.createBufferSource();
  src.buffer = noise;
  const band = ctx.createBiquadFilter();
  band.type = 'bandpass';
  band.frequency.value = freq;
  band.Q.value = 6;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(level, at);
  gain.gain.exponentialRampToValueAtTime(0.0005, at + 0.05);
  src.connect(band).connect(gain).connect(master);
  src.start(at, Math.random());
  src.stop(at + 0.06);
}

/** Starts the sound on the first gesture; call once when the world opens. Returns a cleanup. */
export function bindSound(): () => void {
  const start = () => {
    if (!engine) engine = build();
    if (engine?.ctx.state === 'suspended') void engine.ctx.resume();
  };
  window.addEventListener('pointerdown', start);
  window.addEventListener('keydown', start);
  return () => {
    window.removeEventListener('pointerdown', start);
    window.removeEventListener('keydown', start);
    if (engine) {
      clearInterval(engine.timer);
      void engine.ctx.close();
      engine = null;
    }
  };
}
