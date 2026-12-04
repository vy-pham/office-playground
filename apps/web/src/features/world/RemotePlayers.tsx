import { type Character, DEFAULT_CHARACTER, FISH_INFO } from '@playground/shared';
import { useFrame } from '@react-three/fiber';
import { useEffect, useRef } from 'react';
import type { Group, Mesh } from 'three';
import { CharacterModel, type CharacterMotion } from '../character/CharacterModel';
import { EMOTE_SECONDS } from '../character/poses';
import { nowSeconds } from './fx';
import { setAnchor } from './labels';
import { carryOf } from './Player';
import { remotes, usePresence } from './presence';
import { setRendered } from './rendered';

/** Everyone else in the courtyard. */
export function RemotePlayers() {
  const players = usePresence((s) => s.players);
  return (
    <>
      {Object.values(players).map((p) => (
        <RemotePlayer key={p.id} id={p.id} character={p.character ?? DEFAULT_CHARACTER} />
      ))}
    </>
  );
}

/** Updates arrive ten times a second; ease towards them so movement looks continuous. */
const FOLLOW = 12;
/** Further behind than this (lag spike, reconnect): jump instead of gliding across. */
const SNAP_DISTANCE = 6;

function RemotePlayer({ id, character }: { id: string; character: Character }) {
  const group = useRef<Group>(null);
  const motion = useRef<CharacterMotion>({ speed: 0 });
  const shown = useRef<{ x: number; z: number; facing: number } | null>(null);

  // biome-ignore lint/correctness/useExhaustiveDependencies: rerun when the look changes
  useEffect(() => {
    group.current?.traverse((o) => {
      if ((o as Mesh).isMesh) o.castShadow = true;
    });
  }, [character]);

  useFrame((_, rawDelta) => {
    const target = remotes.get(id);
    if (!target || !group.current) return;
    const dt = Math.min(rawDelta, 0.1);
    let s = shown.current;
    if (!s || Math.hypot(target.x - s.x, target.z - s.z) > SNAP_DISTANCE) {
      s = { ...target };
      shown.current = s;
    }
    const k = 1 - Math.exp(-dt * FOLLOW);
    s.x += (target.x - s.x) * k;
    s.z += (target.z - s.z) * k;
    const turn = Math.atan2(Math.sin(target.facing - s.facing), Math.cos(target.facing - s.facing));
    s.facing += turn * k;

    // Walk cycle from the reported speed, fading out as the last few centimetres close.
    // Sliding onto a seat is not walking.
    const gap = Math.hypot(target.x - s.x, target.z - s.z);
    motion.current.speed = target.seat
      ? 0
      : target.speed > 0
        ? target.speed
        : gap > 0.05
          ? gap * FOLLOW
          : 0;
    motion.current.sitting = !!target.seat;
    const emote = target.emote;
    if (emote && (target.speed > 0 || nowSeconds() - emote.start > EMOTE_SECONDS[emote.kind])) {
      target.emote = null;
    }
    motion.current.action = target.emote;
    motion.current.carry = carryOf(target.holding);
    motion.current.dripping = !!target.cup && Date.now() < target.cup.readyAt;
    motion.current.fishing = !!target.fishing;
    motion.current.bite = !!target.fishing && Date.now() >= target.fishing.biteAt;
    motion.current.fishColor = target.fish ? FISH_INFO[target.fish.species].color : null;
    motion.current.mood = target.away ? 'away' : target.status;
    setRendered(id, s.x, s.z, s.facing);

    group.current.position.set(s.x, 0, s.z);
    group.current.rotation.y = s.facing;
    setAnchor(`p:${id}`, s.x, target.seat ? 1.85 : 2.1, s.z);
  });

  return (
    <group ref={group}>
      <CharacterModel character={character} motion={motion} />
    </group>
  );
}
