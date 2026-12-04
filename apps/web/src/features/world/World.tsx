import type { Character, UserView } from '@playground/shared';
import { Canvas } from '@react-three/fiber';
import { Suspense, useEffect, useState } from 'react';
import { CharacterEditor } from '../character/lazy';
import { Animals } from './Animals';
import { Apples, FallingLeaves } from './Apples';
import { bindAway } from './away';
import { CameraRig } from './CameraRig';
import { Courtyard } from './Courtyard';
import { DestinationMarker } from './DestinationMarker';
import { PondLife } from './Fish';
import { FishingLines } from './FishingLines';
import { Hud } from './Hud';
import { bindKeyboard, input } from './input';
import { LabelProjector } from './labels';
import { Occlusion } from './Occlusion';
import { Player } from './Player';
import { connectPresence } from './presence';
import { WORLD } from './props/palette';
import { RemotePlayers } from './RemotePlayers';
import { Sky } from './sky/Sky';
import { WorldLabels } from './WorldLabels';

/** The main courtyard: 3D scene, your character, and the HUD on top. */
export default function World({
  room,
  user,
  character,
}: {
  room: string;
  user: UserView;
  character: Character;
}) {
  const [editing, setEditing] = useState(false);

  useEffect(() => bindKeyboard(), []);
  useEffect(() => bindAway(), []);
  useEffect(() => connectPresence(room), [room]);
  useEffect(() => {
    input.enabled = !editing;
  }, [editing]);

  return (
    <div className="fixed inset-0 bg-[#dfe7d3]">
      <Canvas
        // PCF: three removed the soft variant R3F asks for by default.
        shadows="percentage"
        dpr={[1, 1.75]}
        camera={{ fov: 40, near: 0.1, far: 200, position: [0, 9, 25] }}
        gl={{ antialias: true }}
      >
        <color attach="background" args={[WORLD.sky]} />
        {/* Colours of both are driven by <Sky> from the real time of day. */}
        <fog attach="fog" args={[WORLD.sky, 30, 64]} />
        <Sky />
        <Courtyard />
        <DestinationMarker />
        <Player character={character} />
        <RemotePlayers />
        <Apples />
        <Animals />
        <PondLife />
        <FishingLines />
        <FallingLeaves />
        <CameraRig />
        <Occlusion />
        <LabelProjector />
      </Canvas>

      <WorldLabels selfName={user.displayName ?? ''} />
      <Hud room={room} user={user} character={character} onEditCharacter={() => setEditing(true)} />

      {editing && (
        <Suspense fallback={null}>
          <CharacterEditor mode="edit" initial={character} onClose={() => setEditing(false)} />
        </Suspense>
      )}
    </div>
  );
}
