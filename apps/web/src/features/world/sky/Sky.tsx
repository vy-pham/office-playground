import { type AreaId, areaAt, LANTERNS } from '@playground/shared';
import { useFrame, useThree } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import {
  AdditiveBlending,
  BufferGeometry,
  type Color,
  type DirectionalLight,
  Float32BufferAttribute,
  type Fog,
  type Group,
  type HemisphereLight,
  type Mesh,
  Object3D,
  type PointLight,
  type PointsMaterial,
  ShaderMaterial,
  Vector3,
} from 'three';
import { player } from '../input';
import { lanterns as lanternState } from '../presence';
import { lanternGlow, lanternWindows } from './lanternGlow';
import { sky, updateSky } from './skyState';

const WINDOW_LIT = '#f4c96b';
const WINDOW_DARK = '#4a423a';

/** Sun and moon are drawn this far from the player (inside the camera's far plane). */
const SKY_DISTANCE = 150;
/** The key light sits this far from the player along the sun/moon direction. */
const LIGHT_DISTANCE = 45;
/** Shadow-casting light never goes flatter than this (very low light makes huge shadows). */
const MIN_LIGHT_ELEVATION = 0.16;

/**
 * Real-time sky: background and fog colour, ambient light, the sun or moon as the
 * shadow-casting light, visible sun/moon/stars, and lanterns that light up at night.
 */
export function Sky({ area }: { area: AreaId }) {
  // Only the lanterns of this area light up (the others are not in the scene).
  const here = useMemo(() => LANTERNS.filter((l) => areaAt(l) === area), [area]);
  const { scene } = useThree();
  const key = useRef<DirectionalLight>(null);
  const hemi = useRef<HemisphereLight>(null);
  const sunDisc = useRef<Group>(null);
  const moonDisc = useRef<Mesh>(null);
  const starsMat = useRef<PointsMaterial>(null);
  const stars = useRef<Group>(null);
  const lamps = useRef<Array<PointLight | null>>([]);
  const target = useMemo(() => new Object3D(), []);
  const dir = useRef(new Vector3());

  const moonMaterial = useMemo(
    () =>
      new ShaderMaterial({
        // The lit half faces the sun, so the phase comes out right on its own.
        uniforms: { sunDir: { value: new Vector3(0, 1, 0) } },
        vertexShader: /* glsl */ `
          varying vec3 vNormal;
          void main() {
            vNormal = normalize(mat3(modelMatrix) * normal);
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }`,
        fragmentShader: /* glsl */ `
          uniform vec3 sunDir;
          varying vec3 vNormal;
          void main() {
            float lit = smoothstep(-0.08, 0.12, dot(normalize(vNormal), sunDir));
            vec3 dark = vec3(0.16, 0.19, 0.27);
            vec3 bright = vec3(0.96, 0.95, 0.88);
            gl_FragColor = vec4(mix(dark, bright, lit), 1.0);
          }`,
        fog: false,
      }),
    [],
  );

  const starGeometry = useMemo(() => {
    const positions: number[] = [];
    // Deterministic sprinkle over the upper hemisphere.
    let seed = 7;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    };
    for (let i = 0; i < 600; i++) {
      const y = 0.08 + rand() * 0.92;
      const a = rand() * Math.PI * 2;
      const r = Math.sqrt(1 - y * y);
      positions.push(Math.cos(a) * r * 160, y * 160, Math.sin(a) * r * 160);
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(positions, 3));
    return g;
  }, []);

  useFrame(() => {
    updateSky();
    (scene.background as Color | null)?.copy(sky.background);
    (scene.fog as Fog | null)?.color.copy(sky.background);

    if (hemi.current) {
      hemi.current.color.copy(sky.hemiSky);
      hemi.current.groundColor.copy(sky.hemiGround);
      hemi.current.intensity = sky.hemiIntensity;
    }

    // Key light: follows the player so shadows stay sharp wherever you walk.
    const k = sky.key;
    dir.current.set(k.x, Math.max(k.y, MIN_LIGHT_ELEVATION), k.z).normalize();
    target.position.set(player.x, 0, player.z);
    target.updateMatrixWorld();
    if (key.current) {
      key.current.position.set(
        player.x + dir.current.x * LIGHT_DISTANCE,
        dir.current.y * LIGHT_DISTANCE,
        player.z + dir.current.z * LIGHT_DISTANCE,
      );
      key.current.intensity = k.intensity;
      key.current.color.copy(k.color);
    }

    const at = (v: { x: number; y: number; z: number }, obj: Object3D | null) =>
      obj?.position.set(
        player.x + v.x * SKY_DISTANCE,
        v.y * SKY_DISTANCE,
        player.z + v.z * SKY_DISTANCE,
      );
    if (sunDisc.current) {
      sunDisc.current.visible = sky.sun.y > -0.05;
      at(sky.sun, sunDisc.current);
    }
    if (moonDisc.current) {
      moonDisc.current.visible = sky.moon.y > -0.05;
      at(sky.moon, moonDisc.current);
      (moonMaterial.uniforms.sunDir as { value: Vector3 }).value.set(
        sky.sun.x,
        sky.sun.y,
        sky.sun.z,
      );
    }
    if (stars.current) stars.current.position.set(player.x, 0, player.z);
    if (starsMat.current) {
      starsMat.current.opacity = Math.max(0, (sky.night - 0.5) * 2);
      starsMat.current.visible = sky.night > 0.5;
    }

    lanternGlow.emissiveIntensity = 0.35 + 2.2 * sky.night;
    // Stone lanterns can be switched off: a dark window and no light.
    here.forEach((l, i) => {
      const lit = lanternState.get(l.id) ?? true;
      const window = lanternWindows.get(l.id);
      if (window) {
        window.emissiveIntensity = lit ? 0.35 + 2.2 * sky.night : 0;
        window.color.set(lit ? WINDOW_LIT : WINDOW_DARK);
      }
      const lamp = lamps.current[i];
      if (lamp) lamp.intensity = lit ? 5 * sky.night : 0;
    });
  });

  return (
    <>
      <hemisphereLight ref={hemi} args={['#f6f3e6', '#7d8f68', 1.25]} />
      <primitive object={target} />
      <directionalLight
        ref={key}
        target={target}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-28}
        shadow-camera-right={28}
        shadow-camera-top={28}
        shadow-camera-bottom={-28}
        shadow-camera-near={5}
        shadow-camera-far={110}
        shadow-bias={-0.0006}
        shadow-normalBias={0.03}
      />

      <group ref={sunDisc}>
        <mesh>
          {/* Drawn larger than life (about 4°) so they read at a glance. */}
          <sphereGeometry args={[8, 24, 16]} />
          <meshBasicMaterial color="#fff2c2" fog={false} />
        </mesh>
        <mesh>
          <sphereGeometry args={[14, 24, 16]} />
          <meshBasicMaterial
            color="#ffd98a"
            transparent
            opacity={0.25}
            blending={AdditiveBlending}
            depthWrite={false}
            fog={false}
          />
        </mesh>
      </group>
      <mesh ref={moonDisc} material={moonMaterial}>
        <sphereGeometry args={[7, 32, 24]} />
      </mesh>

      <group ref={stars}>
        <points geometry={starGeometry}>
          <pointsMaterial
            ref={starsMat}
            color="#f3f1ff"
            size={2}
            sizeAttenuation={false}
            transparent
            depthWrite={false}
            fog={false}
          />
        </points>
      </group>

      {here.map((l, i) => (
        <pointLight
          key={l.id}
          ref={(p) => {
            lamps.current[i] = p;
          }}
          position={[l.x, 1.1, l.z]}
          color="#ffc673"
          intensity={0}
          distance={8}
          decay={1.4}
        />
      ))}
    </>
  );
}
