import type { Character } from '@playground/shared';
import { ContactShadows, OrbitControls } from '@react-three/drei';
import { Canvas } from '@react-three/fiber';
import { CharacterModel } from './CharacterModel';

/** The character on a stone pedestal. Drag to turn it around. */
export function CharacterPreview({
  character,
  interactive = true,
  className,
}: {
  character: Character;
  interactive?: boolean;
  className?: string;
}) {
  return (
    <Canvas
      className={className}
      dpr={[1, 2]}
      // Far enough back to frame the whole figure and pedestal in a portrait panel.
      camera={{ position: [1.9, 1.75, 4.6], fov: 30 }}
      gl={{ antialias: true, alpha: true }}
    >
      <hemisphereLight args={['#f4f1e4', '#4a5a40', 1.4]} />
      <directionalLight position={[2.5, 4, 3]} intensity={1.6} />
      <directionalLight position={[-3, 2, -2]} intensity={0.35} color="#cfe0ff" />

      <group position={[0, -0.05, 0]}>
        {/* The pedestal's top surface is at y = 0.01. */}
        <group position={[0, 0.01, 0]}>
          <CharacterModel character={character} />
        </group>
        <Pedestal />
        <ContactShadows position={[0, 0.012, 0]} opacity={0.35} scale={2.2} blur={2.4} far={1.5} />
      </group>

      <OrbitControls
        target={[0, 0.78, 0]}
        enabled={interactive}
        enablePan={false}
        enableZoom={false}
        rotateSpeed={1}
        minPolarAngle={1.05}
        maxPolarAngle={1.45}
      />
    </Canvas>
  );
}

function Pedestal() {
  return (
    <group>
      <mesh position={[0, -0.06, 0]}>
        <cylinderGeometry args={[0.95, 1.02, 0.12, 40]} />
        <meshStandardMaterial color="#c9ceb2" roughness={0.95} />
      </mesh>
      <mesh position={[0, -0.005, 0]}>
        <cylinderGeometry args={[0.82, 0.86, 0.03, 40]} />
        <meshStandardMaterial color="#e3e5d2" roughness={0.95} />
      </mesh>
    </group>
  );
}
