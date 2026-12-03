import type { Character, UserView } from '@playground/shared';
import { Canvas } from '@react-three/fiber';
import { Suspense, useEffect, useState } from 'react';
import { CharacterEditor } from '../character/lazy';
import { CameraRig } from './CameraRig';
import { Courtyard } from './Courtyard';
import { DestinationMarker } from './DestinationMarker';
import { Hud } from './Hud';
import { bindKeyboard, input } from './input';
import { LabelProjector } from './labels';
import { Occlusion } from './Occlusion';
import { Player } from './Player';
import { WORLD } from './props/palette';
import { WorldLabels } from './WorldLabels';

/** The main courtyard: 3D scene, your character, and the HUD on top. */
export default function World({ user, character }: { user: UserView; character: Character }) {
  const [editing, setEditing] = useState(false);

  useEffect(() => bindKeyboard(), []);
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
        <fog attach="fog" args={[WORLD.sky, 32, 75]} />
        <hemisphereLight args={['#f6f3e6', '#7d8f68', 1.25]} />
        <directionalLight
          position={[14, 22, 10]}
          intensity={1.7}
          castShadow
          shadow-mapSize={[2048, 2048]}
          shadow-camera-left={-30}
          shadow-camera-right={30}
          shadow-camera-top={30}
          shadow-camera-bottom={-30}
          shadow-camera-near={1}
          shadow-camera-far={70}
          shadow-bias={-0.0005}
        />
        <Courtyard />
        <DestinationMarker />
        <Player character={character} />
        <CameraRig />
        <Occlusion />
        <LabelProjector />
      </Canvas>

      <WorldLabels selfName={user.displayName ?? ''} />
      <Hud user={user} onEditCharacter={() => setEditing(true)} />

      {editing && (
        <Suspense fallback={null}>
          <CharacterEditor mode="edit" initial={character} onClose={() => setEditing(false)} />
        </Suspense>
      )}
    </div>
  );
}
