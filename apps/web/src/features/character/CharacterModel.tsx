import { type Character, HAIR_COLORS, OUTFIT_COLORS, SKIN_TONES } from '@playground/shared';
import { useFrame } from '@react-three/fiber';
import { type RefObject, useEffect, useMemo, useRef } from 'react';
import {
  CanvasTexture,
  Color,
  DoubleSide,
  type Group,
  type MeshStandardMaterial,
  Quaternion,
  SRGBColorSpace,
  Vector3,
} from 'three';
import { drawFace, FACE_CANVAS } from './faceTexture';
import { type Mood, moodPose } from './moods';
import { type EmoteKind, HAND_AT_CHEST, poseAt, REST_POSE } from './poses';

/**
 * A chibi character built from primitives, so every option is just a prop and no model
 * files need loading. About 1.6 units tall, feet at y = 0, facing +z.
 * Reused by the editor preview now and by the world later.
 */

const HEAD_Y = 1.2;
/** Standing still this long (s) with free hands before the exercise routine starts. */
const STILL_BEFORE_EXERCISE = 4;
const HEAD_R = 0.36;
const HAIR_R = 0.375;

// The face is drawn on a patch of sphere in front of the head: 120° wide, 60°→140° down.
const FACE_PHI = { start: Math.PI / 6, length: (2 * Math.PI) / 3 };
const FACE_THETA = { start: Math.PI / 3, length: (4 * Math.PI) / 9 };

const INK = '#2b211c';
const STRAW = '#d9c48f';

const shade = (hex: string, amount: number) =>
  `#${new Color(hex).lerp(new Color(amount > 0 ? '#ffffff' : '#000000'), Math.abs(amount)).getHexString()}`;

function Mat({ color, flat = true }: { color: string; flat?: boolean }) {
  return <meshStandardMaterial color={color} flatShading={flat} roughness={0.85} />;
}

/** Live movement info, read every frame (a ref, so walking never re-renders React). */
export interface CharacterMotion {
  /** Ground speed in m/s. */
  speed: number;
  /** On a bench. */
  sitting?: boolean;
  /** Lying in bed: eyes closed. */
  sleeping?: boolean;
  /** A one-off animation (hug, kick…), timed from `start` (performance.now() / 1000). */
  action?: { kind: EmoteKind; start: number } | null;
  /** In the hands: a stick (held at the side), a cat (in both arms), a drink (at the chest). */
  carry?: 'stick' | 'cat' | 'seeds' | 'fishfood' | 'bread' | 'tea' | 'coffee' | null;
  /** The phin on the coffee is still dripping. */
  dripping?: boolean;
  /** Holding a rod out over the water; `bite` while the bobber is dipping. */
  fishing?: boolean;
  bite?: boolean;
  /** Colour of the fish shown in the hands (after a catch, or letting one go). */
  fishColor?: string | null;
  /** Status animation played while standing still or sitting (laptop, tea…). */
  mood?: Mood | null;
}

type Limbs = {
  /** Hips and knees, shoulders and elbows (left, right). */
  legs: Array<Group | null>;
  knees: Array<Group | null>;
  arms: Array<Group | null>;
  elbows: Array<Group | null>;
  leaf: Group | null;
  apple: Group | null;
  stick: Group | null;
  seeds: Group | null;
  fishfood: Group | null;
  bread: Group | null;
  phone: Group | null;
  cup: Group | null;
  steam: Group | null;
  coffee: Group | null;
  phin: Group | null;
  drips: Group | null;
  rod: Group | null;
  fish: Group | null;
  laptop: Group | null;
  headphones: Group | null;
  headset: Group | null;
};

export function CharacterModel({
  character,
  animate = true,
  motion,
}: {
  character: Character;
  animate?: boolean;
  motion?: RefObject<CharacterMotion>;
}) {
  const root = useRef<Group>(null);
  const body = useRef<Group>(null);
  const limbs = useRef<Limbs>({
    legs: [null, null],
    knees: [null, null],
    arms: [null, null],
    elbows: [null, null],
    leaf: null,
    apple: null,
    stick: null,
    seeds: null,
    fishfood: null,
    bread: null,
    phone: null,
    cup: null,
    steam: null,
    coffee: null,
    phin: null,
    drips: null,
    rod: null,
    fish: null,
    laptop: null,
    headphones: null,
    headset: null,
  });
  const head = useRef<Group>(null);
  /** How far into the status animation (0 = walking normally, 1 = fully in it). */
  const moodBlend = useRef(0);
  /** Seconds stood still with free hands (exercise only starts after a little while). */
  const stillFor = useRef(0);
  /** Where in the exercise routine this character is: not everyone in step. */
  const routineOffset = useMemo(() => {
    let h = 0;
    for (const ch of JSON.stringify(character)) h = (h * 31 + ch.charCodeAt(0)) | 0;
    return (Math.abs(h) % 360) / 10;
  }, [character]);
  const stride = useRef({ phase: 0, amount: 0 });
  const sit = useRef(0);
  const faceMat = useRef<MeshStandardMaterial>(null);
  const blink = useRef({ next: 2.5, until: 0 });

  const skin = SKIN_TONES[character.skin] ?? SKIN_TONES[0];
  const hair = HAIR_COLORS[character.hairColor] ?? HAIR_COLORS[0];
  const outfit = OUTFIT_COLORS[character.outfitColor] ?? OUTFIT_COLORS[0];

  const { open, closed } = useFaceTextures(character);

  useFrame(({ clock }, delta) => {
    if (!animate) return;
    const t = clock.elapsedTime;
    // Walk cycle: limbs swing with distance travelled, easing in and out of the pose.
    const speed = motion?.current?.speed ?? 0;
    const w = stride.current;
    const target = Math.min(speed / 4, 1);
    w.amount += (target - w.amount) * Math.min(1, delta * 10);
    w.phase += delta * (3 + speed * 1.6);
    const swing = Math.sin(w.phase) * 0.75 * w.amount;
    const [legL, legR] = limbs.current.legs;
    const [armL, armR] = limbs.current.arms;

    // Sitting blends in over a few frames: legs forward, hands on the lap, body up on the seat.
    const m = motion?.current;
    sit.current += ((m?.sitting ? 1 : 0) - sit.current) * Math.min(1, delta * 8);
    const s = sit.current;
    const action = m?.action;
    const pose = action ? poseAt(action.kind, performance.now() / 1000 - action.start) : REST_POSE;

    // Hips: swing when walking; seated, thighs level on the seat.
    if (legL) legL.rotation.x = mix(swing, -1.5, s) + pose.legL;
    if (legR) legR.rotation.x = mix(-swing, -1.5, s) + pose.legR;
    // Knees: bend as each foot comes forward off the ground; seated, shins hang down.
    const [kneeL, kneeR] = limbs.current.knees;
    const lift = (phase: number) => Math.max(0, Math.sin(phase)) * 0.8 * w.amount;
    if (kneeL) kneeL.rotation.x = mix(lift(w.phase + 0.6), 1.45, s) + pose.kneeL;
    if (kneeR) kneeR.rotation.x = mix(lift(w.phase + Math.PI + 0.6), 1.45, s) + pose.kneeR;
    // Status animation: only standing still or sitting, hands free, nothing else playing.
    const still = speed < 0.15 && !action && !m?.carry && !m?.fishing;
    stillFor.current = still ? stillFor.current + delta : 0;
    // Working and standing: wait a few seconds before starting to exercise.
    const settled = m?.mood !== 'working' || s > 0.5 || stillFor.current > STILL_BEFORE_EXERCISE;
    moodBlend.current +=
      ((m?.mood && still && settled ? 1 : 0) - moodBlend.current) * Math.min(1, delta * 4);
    const k = moodBlend.current;
    const mood =
      m?.mood && k > 0.01
        ? moodPose(m.mood, m.mood === 'working' ? stillFor.current + routineOffset : t, s > 0.5)
        : null;
    // Exercise moves the legs and the whole body too.
    const bodyK = mood ? k : 0;
    if (legL && mood) legL.rotation.x += mood.legL * bodyK;
    if (legR && mood) legR.rotation.x += mood.legR * bodyK;
    if (kneeL && mood) kneeL.rotation.x += mood.kneeL * bodyK;
    if (kneeR && mood) kneeR.rotation.x += mood.kneeR * bodyK;
    const shown = (on: boolean | undefined) => !!mood && !!on && k > 0.5;

    // A cat is cradled in both arms (elbows bent), which then do not swing.
    const cat = m?.carry === 'cat' && !action;
    // Rod held out in both hands, twitching when something bites.
    const rodOut = !!m?.fishing && !action;
    const tug = m?.bite ? Math.sin(t * 22) * 0.08 : Math.sin(t * 1.3) * 0.02;
    // A drink is held at the chest in the right hand; a sip lifts it from there.
    const drink = m?.carry === 'tea' || m?.carry === 'coffee';
    const [elbowL, elbowR] = limbs.current.elbows;
    // Relaxed elbows: a slight bend, more while walking; on the lap when seated.
    const relaxed = -0.12 - 0.3 * w.amount;
    if (armL) {
      if (cat) armL.rotation.set(-0.7, 0, 0.5);
      else if (rodOut) armL.rotation.set(-0.85 + tug, 0, 0.4);
      else {
        const x = mix(-swing * 0.8, -0.35, s) + pose.armL[0];
        armL.rotation.set(
          mood ? mix(x, mood.armL[0], k) : x,
          0,
          mood ? mix(pose.armL[1], mood.armL[1], k) : pose.armL[1],
        );
      }
    }
    if (elbowL) {
      const x = cat ? -0.95 : rodOut ? -0.75 : mix(relaxed, -0.7, s) + pose.elbowL;
      elbowL.rotation.x = mood && !cat ? mix(x, mood.elbowL, k) : x;
    }
    if (armR) {
      if (cat) armR.rotation.set(-0.7, 0, -0.5);
      else if (rodOut) armR.rotation.set(-0.95 + tug, 0, -0.1);
      else if (drink) {
        armR.rotation.set(
          HAND_AT_CHEST.arm[0] + pose.armR[0],
          0,
          HAND_AT_CHEST.arm[1] + pose.armR[1],
        );
      } else {
        const x = mix(swing * 0.8, -0.35, s) + pose.armR[0];
        armR.rotation.set(
          mood ? mix(x, mood.armR[0], k) : x,
          0,
          mood ? mix(pose.armR[1], mood.armR[1], k) : pose.armR[1],
        );
      }
    }
    if (elbowR) {
      const x = cat
        ? -0.95
        : rodOut
          ? -0.5
          : drink
            ? HAND_AT_CHEST.elbow + pose.elbowR
            : mix(relaxed, -0.7, s) + pose.elbowR;
      elbowR.rotation.x = mood && !cat ? mix(x, mood.elbowR, k) : x;
    }
    // Things in the right hand that must stay upright however the arm bends (a cup), or
    // face the eyes (a phone): undo the shoulder + elbow pitch.
    const handPitch = (armR?.rotation.x ?? 0) + (elbowR?.rotation.x ?? 0);
    if (head.current) {
      head.current.rotation.x = mood ? mood.head[0] * k : 0;
      head.current.rotation.z = mood ? mood.head[1] * k : 0;
    }
    const L = limbs.current;
    if (L.phone) {
      L.phone.visible = shown(mood?.phone);
      L.phone.rotation.x = -handPitch + 1.07;
    }
    const tea = m?.carry === 'tea';
    // Raised past halfway to the lips: no steam in the face.
    const sipping = action?.kind === 'sip' && pose.armR[0] < -0.5;
    if (L.cup) {
      L.cup.visible = tea || shown(mood?.cup);
      L.cup.rotation.x = -handPitch;
    }
    if (L.steam) {
      L.steam.visible = tea ? !sipping : shown(mood?.cup) && !mood?.sipping;
      L.steam.children.forEach((puff, i) => {
        const e = (t * 0.6 + i / 3) % 1;
        puff.position.set(Math.sin(t * 2 + i) * 0.015, 0.06 + e * 0.16, 0);
        puff.scale.setScalar(0.6 + e * 0.8);
      });
    }
    if (L.coffee) {
      L.coffee.visible = m?.carry === 'coffee';
      L.coffee.rotation.x = -handPitch;
    }
    if (L.phin) L.phin.visible = !!m?.dripping;
    if (L.drips) {
      // Drops falling from the phin into the glass.
      L.drips.children.forEach((drop, i) => {
        const e = (t * 1.4 + i / 2) % 1;
        drop.position.y = 0.1 - e * 0.07;
        drop.visible = !!m?.dripping;
      });
    }
    if (L.rod) {
      L.rod.visible = rodOut || pose.holding === 'rod';
      // The rod points ahead and up whatever the arm does.
      L.rod.rotation.x = -handPitch + 1.0;
    }
    if (L.fish) {
      L.fish.visible = pose.holding === 'fish' && !!m?.fishColor;
      L.fish.rotation.x = -handPitch;
      L.fish.rotation.z = Math.sin(t * 14) * 0.25;
      if (m?.fishColor) {
        for (const child of L.fish.children) {
          const mat = (child as unknown as { material?: MeshStandardMaterial }).material;
          if (mat?.userData.tint) mat.color.set(m.fishColor);
        }
      }
    }
    if (L.laptop) {
      L.laptop.visible = shown(mood?.laptop);
      // On the forearm when standing, on the lap when sitting.
      L.laptop.position.set(0, s > 0.5 ? 0.5 : 0.72, s > 0.5 ? 0.3 : 0.31);
    }
    // Focus puts headphones on (unless the character already wears some).
    if (L.headphones)
      L.headphones.visible = shown(mood?.headphones) && character.accessory !== 'headphones';
    if (L.headset) L.headset.visible = shown(mood?.headset);
    if (limbs.current.seeds) limbs.current.seeds.visible = m?.carry === 'seeds';
    if (limbs.current.fishfood) limbs.current.fishfood.visible = m?.carry === 'fishfood';
    if (limbs.current.bread) limbs.current.bread.visible = m?.carry === 'bread';
    if (limbs.current.stick) {
      limbs.current.stick.visible = m?.carry === 'stick' || pose.holding === 'stick';
    }
    if (limbs.current.leaf) limbs.current.leaf.visible = pose.holding === 'leaf';
    if (limbs.current.apple) {
      limbs.current.apple.visible = pose.holding === 'apple';
      limbs.current.apple.scale.setScalar(pose.appleScale);
    }

    if (root.current) {
      const idle = Math.sin(t * 1.6) * 0.008;
      const bounce = Math.abs(Math.sin(w.phase)) * 0.05 * w.amount;
      const moved = mood ? moodBlend.current : 0;
      root.current.position.y =
        idle * (1 - w.amount) + bounce + s * 0.1 + pose.rootY + (mood?.rootY ?? 0) * moved;
      root.current.position.z = pose.rootZ;
      root.current.rotation.x = pose.lean + (mood?.lean ?? 0) * moved;
    }
    if (body.current) body.current.scale.y = 1 + Math.sin(t * 1.6) * 0.012 * (1 - w.amount);
    // Blink every few seconds.
    const b = blink.current;
    if (t > b.next) {
      b.until = t + 0.12;
      b.next = t + 2.5 + Math.random() * 3;
    }
    const map = t < b.until || m?.sleeping ? closed : open;
    if (faceMat.current && faceMat.current.map !== map) {
      faceMat.current.map = map;
      faceMat.current.needsUpdate = true;
    }
  });

  return (
    <group ref={root}>
      <group ref={body}>
        <Outfit kind={character.outfit} color={outfit} limbs={limbs} />
        <Arms skin={skin} sleeve={outfit} limbs={limbs} />
        <Laptop limbs={limbs} />
        <mesh position={[0, 0.9, 0]}>
          <cylinderGeometry args={[0.08, 0.09, 0.12, 10]} />
          <Mat color={skin} flat={false} />
        </mesh>
      </group>

      <group ref={head} position={[0, HEAD_Y, 0]}>
        <mesh>
          <sphereGeometry args={[HEAD_R, 32, 24]} />
          <Mat color={skin} flat={false} />
        </mesh>
        <mesh>
          <sphereGeometry
            args={[
              HEAD_R * 1.008,
              32,
              20,
              FACE_PHI.start,
              FACE_PHI.length,
              FACE_THETA.start,
              FACE_THETA.length,
            ]}
          />
          <meshStandardMaterial
            ref={faceMat}
            map={open}
            transparent
            alphaTest={0.05}
            roughness={0.9}
            polygonOffset
            polygonOffsetFactor={-2}
          />
        </mesh>
        <Hair style={character.hairStyle} color={hair} underHat={character.accessory === 'hat'} />
        <Accessory kind={character.accessory} />
        <StatusHeadwear limbs={limbs} />
      </group>
    </group>
  );
}

function useFaceTextures(c: Character) {
  const { eyes, brows, mouth, facialHair, hairColor } = c;
  // biome-ignore lint/correctness/useExhaustiveDependencies: redraw only when face fields change
  const textures = useMemo(() => {
    const make = (blink: boolean) => {
      const canvas = document.createElement('canvas');
      canvas.width = FACE_CANVAS.width;
      canvas.height = FACE_CANVAS.height;
      const ctx = canvas.getContext('2d');
      if (ctx) drawFace(ctx, c, { blink });
      const texture = new CanvasTexture(canvas);
      texture.colorSpace = SRGBColorSpace;
      texture.anisotropy = 4;
      return texture;
    };
    return { open: make(false), closed: make(true) };
  }, [eyes, brows, mouth, facialHair, hairColor]);

  useEffect(
    () => () => {
      textures.open.dispose();
      textures.closed.dispose();
    },
    [textures],
  );
  return textures;
}

function Outfit({
  kind,
  color,
  limbs,
}: {
  kind: Character['outfit'];
  color: string;
  limbs: RefObject<Limbs>;
}) {
  const trousers = shade(color, -0.4);
  // Each leg pivots at the hip.
  const legs = (
    <>
      {[-1, 1].map((side, i) => (
        <group
          key={side}
          position={[side * 0.1, 0.4, 0]}
          ref={(g) => {
            limbs.current.legs[i] = g;
          }}
        >
          {/* Thigh, then the shin hinged at the knee. */}
          <mesh position={[0, -0.1, 0]}>
            <capsuleGeometry args={[0.1, 0.06, 4, 10]} />
            <Mat color={trousers} />
          </mesh>
          <group
            position={[0, -0.2, 0]}
            ref={(g) => {
              limbs.current.knees[i] = g;
            }}
          >
            <mesh position={[0, -0.1, 0]}>
              <capsuleGeometry args={[0.095, 0.06, 4, 10]} />
              <Mat color={trousers} />
            </mesh>
          </group>
        </group>
      ))}
    </>
  );

  if (kind === 'robe') {
    return (
      <>
        <mesh position={[0, 0.47, 0]}>
          <cylinderGeometry args={[0.2, 0.36, 0.85, 12]} />
          <Mat color={color} />
        </mesh>
        <mesh position={[0, 0.68, 0]}>
          <cylinderGeometry args={[0.258, 0.266, 0.07, 12]} />
          <Mat color={shade(color, 0.45)} />
        </mesh>
      </>
    );
  }

  if (kind === 'sweater') {
    return (
      <>
        {legs}
        <mesh position={[0, 0.64, 0]}>
          <cylinderGeometry args={[0.22, 0.27, 0.48, 12]} />
          <Mat color={color} />
        </mesh>
        <mesh position={[0, 0.56, 0]}>
          <cylinderGeometry args={[0.25, 0.257, 0.07, 12]} />
          <Mat color={shade(color, 0.5)} />
        </mesh>
        <mesh position={[0, 0.88, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.13, 0.04, 6, 14]} />
          <Mat color={shade(color, -0.15)} />
        </mesh>
      </>
    );
  }

  // Coat: flared, with a placket and buttons down the front.
  const bottom = 0.355;
  const height = 0.55;
  const radiusAt = (y: number) => 0.32 - ((y - bottom) / height) * 0.12;
  return (
    <>
      {legs}
      <mesh position={[0, bottom + height / 2, 0]}>
        <cylinderGeometry args={[0.2, 0.32, height, 12]} />
        <Mat color={color} />
      </mesh>
      <mesh position={[-0.05, 0.62, radiusAt(0.62) - 0.005]} rotation={[-0.215, 0, 0]}>
        <boxGeometry args={[0.045, 0.52, 0.02]} />
        <Mat color={shade(color, -0.3)} />
      </mesh>
      {[0.5, 0.64, 0.78].map((y) => (
        <mesh key={y} position={[0.035, y, radiusAt(y) + 0.004]}>
          <sphereGeometry args={[0.018, 8, 6]} />
          <Mat color="#efe6cf" flat={false} />
        </mesh>
      ))}
    </>
  );
}

function Arms({ skin, sleeve, limbs }: { skin: string; sleeve: string; limbs: RefObject<Limbs> }) {
  return (
    <>
      {/* Each arm pivots at the shoulder. */}
      {[-1, 1].map((side, i) => (
        <group
          key={side}
          position={[side * 0.235, 0.84, 0]}
          ref={(g) => {
            limbs.current.arms[i] = g;
          }}
        >
          {/* Upper arm, then the forearm and hand hinged at the elbow. */}
          <mesh position={[side * 0.015, -0.085, 0]} rotation={[0, 0, side * 0.18]}>
            <capsuleGeometry args={[0.07, 0.08, 4, 10]} />
            <Mat color={sleeve} />
          </mesh>
          <group
            position={[side * 0.03, -0.17, 0]}
            ref={(g) => {
              limbs.current.elbows[i] = g;
            }}
          >
            <mesh position={[side * 0.012, -0.065, 0]} rotation={[0, 0, side * 0.18]}>
              <capsuleGeometry args={[0.066, 0.07, 4, 10]} />
              <Mat color={sleeve} />
            </mesh>
            <mesh position={[side * 0.025, -0.15, 0.01]}>
              <sphereGeometry args={[0.064, 12, 10]} />
              <Mat color={skin} flat={false} />
            </mesh>
            {/* Held things were placed relative to the shoulder; shift them to the elbow. */}
            {side === 1 && (
              <group position={[-0.03, 0.17, 0]}>
                <HeldItems limbs={limbs} />
              </group>
            )}
          </group>
        </group>
      ))}
    </>
  );
}

const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** An open laptop in front of the chest (or on the lap), screen glowing. */
function Laptop({ limbs }: { limbs: RefObject<Limbs> }) {
  return (
    <group
      visible={false}
      ref={(g) => {
        limbs.current.laptop = g;
      }}
    >
      <mesh>
        <boxGeometry args={[0.34, 0.022, 0.24]} />
        <Mat color="#4a4f55" />
      </mesh>
      <mesh position={[0, 0.013, 0.01]}>
        <boxGeometry args={[0.3, 0.004, 0.13]} />
        <Mat color="#2c3034" />
      </mesh>
      {/* The lid, hinged at the far edge and tilted back towards the person. */}
      <group position={[0, 0.01, 0.12]} rotation={[0.35, 0, 0]}>
        <mesh position={[0, 0.11, 0]}>
          <boxGeometry args={[0.34, 0.22, 0.014]} />
          <Mat color="#4a4f55" />
        </mesh>
        <mesh position={[0, 0.11, -0.009]}>
          <boxGeometry args={[0.3, 0.18, 0.002]} />
          <meshStandardMaterial color="#a9d8ff" emissive="#7fc3ff" emissiveIntensity={0.9} />
        </mesh>
      </group>
    </group>
  );
}

/** Headphones for focus and a headset with a mic for meetings. */
function StatusHeadwear({ limbs }: { limbs: RefObject<Limbs> }) {
  return (
    <>
      <group
        visible={false}
        ref={(g) => {
          limbs.current.headphones = g;
        }}
      >
        <mesh>
          <torusGeometry args={[0.405, 0.028, 8, 28, Math.PI]} />
          <Mat color="#2c3034" />
        </mesh>
        {[-1, 1].map((side) => (
          <mesh key={side} position={[side * 0.39, -0.03, 0]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.115, 0.115, 0.09, 14]} />
            <Mat color="#3e6fb0" />
          </mesh>
        ))}
      </group>
      <group
        visible={false}
        ref={(g) => {
          limbs.current.headset = g;
        }}
      >
        <mesh rotation={[0, 0, 0.15]}>
          <torusGeometry args={[0.39, 0.016, 6, 24, Math.PI]} />
          <Mat color="#2c3034" />
        </mesh>
        <mesh position={[-0.38, -0.04, 0]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.08, 0.08, 0.06, 12]} />
          <Mat color="#2c3034" />
        </mesh>
        {/* Mic boom along the cheek to the mouth. */}
        <mesh position={[-0.33, -0.16, 0.17]} rotation={[0.9, 0.5, 0]}>
          <cylinderGeometry args={[0.01, 0.01, 0.3, 5]} />
          <Mat color="#2c3034" />
        </mesh>
        <mesh position={[-0.22, -0.25, 0.3]}>
          <sphereGeometry args={[0.025, 6, 5]} />
          <Mat color="#b5452f" />
        </mesh>
      </group>
    </>
  );
}

/** A leaf and an apple in the hand, shown by the pose that needs them. */
function HeldItems({ limbs }: { limbs: RefObject<Limbs> }) {
  return (
    <>
      <group
        position={[0.06, -0.4, 0.05]}
        visible={false}
        ref={(g) => {
          limbs.current.leaf = g;
        }}
      >
        <mesh rotation={[0.3, 0, 0.5]} scale={[1, 1.6, 0.25]}>
          <sphereGeometry args={[0.07, 8, 6]} />
          <Mat color="#d98b2b" />
        </mesh>
        <mesh position={[-0.03, -0.1, 0]} rotation={[0, 0, 0.5]}>
          <cylinderGeometry args={[0.006, 0.006, 0.08, 4]} />
          <Mat color="#6b4a2b" />
        </mesh>
      </group>
      <group
        position={[0.06, -0.4, 0.04]}
        rotation={[1.1, 0, 0]}
        visible={false}
        ref={(g) => {
          limbs.current.stick = g;
        }}
      >
        <mesh>
          <cylinderGeometry args={[0.022, 0.028, 0.62, 5]} />
          <Mat color="#7a5533" />
        </mesh>
        <mesh position={[0.04, 0.12, 0]} rotation={[0, 0, -0.7]}>
          <cylinderGeometry args={[0.01, 0.012, 0.14, 4]} />
          <Mat color="#7a5533" />
        </mesh>
      </group>
      <group
        position={[0.06, -0.42, 0.05]}
        rotation={[0, 0, 0.35]}
        visible={false}
        ref={(g) => {
          limbs.current.bread = g;
        }}
      >
        {/* A short bánh mì, a little torn at one end. */}
        <mesh rotation={[0, 0, Math.PI / 2]} scale={[1, 1, 0.8]}>
          <capsuleGeometry args={[0.035, 0.13, 4, 8]} />
          <Mat color="#d69a52" />
        </mesh>
        <mesh position={[0.085, 0, 0]} scale={[0.6, 1, 0.8]}>
          <sphereGeometry args={[0.03, 6, 5]} />
          <Mat color="#f1dcb2" />
        </mesh>
      </group>
      <group
        position={[0.06, -0.42, 0.05]}
        visible={false}
        ref={(g) => {
          limbs.current.fishfood = g;
        }}
      >
        <mesh scale={[1, 0.85, 1]}>
          <sphereGeometry args={[0.07, 8, 6]} />
          <Mat color="#b9523a" />
        </mesh>
        <mesh position={[0, 0.065, 0]}>
          <coneGeometry args={[0.032, 0.055, 6]} />
          <Mat color="#9b4330" />
        </mesh>
      </group>
      <group
        position={[0.06, -0.42, 0.05]}
        visible={false}
        ref={(g) => {
          limbs.current.seeds = g;
        }}
      >
        {/* A little cloth pouch of birdseed, tied at the top. */}
        <mesh scale={[1, 0.85, 1]}>
          <sphereGeometry args={[0.075, 8, 6]} />
          <Mat color="#d8c39a" />
        </mesh>
        <mesh position={[0, 0.07, 0]}>
          <coneGeometry args={[0.035, 0.06, 6]} />
          <Mat color="#b89a63" />
        </mesh>
      </group>
      <group
        position={[0.05, -0.4, 0.06]}
        rotation={[-0.6, 0, 0]}
        visible={false}
        ref={(g) => {
          limbs.current.phone = g;
        }}
      >
        <mesh>
          <boxGeometry args={[0.075, 0.14, 0.014]} />
          <Mat color="#23262a" />
        </mesh>
        <mesh position={[0, 0, -0.008]}>
          <boxGeometry args={[0.064, 0.122, 0.002]} />
          <meshStandardMaterial color="#cfe8ff" emissive="#9fd0ff" emissiveIntensity={0.8} />
        </mesh>
      </group>
      <group
        position={[0.05, -0.38, 0.07]}
        visible={false}
        ref={(g) => {
          limbs.current.cup = g;
        }}
      >
        {/* A small tea bowl (chén trà) with tea in it, and steam. */}
        <mesh position={[0, 0.03, 0]}>
          <cylinderGeometry args={[0.055, 0.04, 0.06, 12]} />
          <Mat color="#f1ece2" flat={false} />
        </mesh>
        <mesh position={[0, 0.058, 0]}>
          <cylinderGeometry args={[0.048, 0.048, 0.004, 12]} />
          <Mat color="#b98a3e" />
        </mesh>
        <group
          ref={(g) => {
            limbs.current.steam = g;
          }}
        >
          {[0, 1, 2].map((i) => (
            <mesh key={i}>
              <sphereGeometry args={[0.018, 6, 5]} />
              <meshBasicMaterial color="#ffffff" transparent opacity={0.45} depthWrite={false} />
            </mesh>
          ))}
        </group>
      </group>
      <group
        position={[0.05, -0.4, 0.07]}
        visible={false}
        ref={(g) => {
          limbs.current.coffee = g;
        }}
      >
        {/* A small glass of black coffee; a phin filter sits on top while it drips. */}
        <mesh position={[0, 0.045, 0]}>
          <cylinderGeometry args={[0.042, 0.036, 0.09, 10]} />
          <meshStandardMaterial color="#e8f0ef" transparent opacity={0.45} roughness={0.2} />
        </mesh>
        <mesh position={[0, 0.03, 0]}>
          <cylinderGeometry args={[0.036, 0.033, 0.055, 10]} />
          <Mat color="#3b2417" />
        </mesh>
        <group
          ref={(g) => {
            limbs.current.phin = g;
          }}
        >
          <mesh position={[0, 0.094, 0]}>
            <cylinderGeometry args={[0.058, 0.058, 0.006, 12]} />
            <Mat color="#b9bcbf" flat={false} />
          </mesh>
          <mesh position={[0, 0.13, 0]}>
            <cylinderGeometry args={[0.04, 0.034, 0.07, 12]} />
            <Mat color="#c9ccce" flat={false} />
          </mesh>
          <mesh position={[0, 0.17, 0]}>
            <cylinderGeometry args={[0.044, 0.044, 0.01, 12]} />
            <Mat color="#a9acaf" flat={false} />
          </mesh>
        </group>
        <group
          ref={(g) => {
            limbs.current.drips = g;
          }}
        >
          {[0, 1].map((i) => (
            <mesh key={i}>
              <sphereGeometry args={[0.006, 5, 4]} />
              <Mat color="#2a170e" />
            </mesh>
          ))}
        </group>
      </group>
      <group
        position={[0.04, -0.4, 0.05]}
        visible={false}
        ref={(g) => {
          limbs.current.rod = g;
        }}
      >
        {/* A bamboo rod with a reel, its butt in the hand. */}
        <mesh position={[0, 0.75, 0]}>
          <cylinderGeometry args={[0.008, 0.016, 1.7, 5]} />
          <Mat color="#b99555" />
        </mesh>
        <mesh position={[0, 0.12, 0.03]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.035, 0.035, 0.03, 10]} />
          <Mat color="#3a3f44" />
        </mesh>
      </group>
      <group
        position={[0.06, -0.42, 0.08]}
        visible={false}
        ref={(g) => {
          limbs.current.fish = g;
        }}
      >
        {/* A fish lying across the hands, side on; tinted per species. */}
        <mesh scale={[1, 0.42, 0.22]}>
          <sphereGeometry args={[0.15, 10, 8]} />
          <meshStandardMaterial color="#a8874f" flatShading userData={{ tint: true }} />
        </mesh>
        <mesh position={[-0.17, 0, 0]} rotation={[0, 0, Math.PI / 2]} scale={[1, 1, 0.3]}>
          <coneGeometry args={[0.07, 0.09, 4]} />
          <meshStandardMaterial color="#a8874f" flatShading userData={{ tint: true }} />
        </mesh>
        <mesh position={[0.1, 0.02, 0.03]}>
          <sphereGeometry args={[0.012, 5, 4]} />
          <Mat color="#1d1a17" />
        </mesh>
      </group>
      <group
        position={[0.06, -0.39, 0.06]}
        visible={false}
        ref={(g) => {
          limbs.current.apple = g;
        }}
      >
        <mesh>
          <sphereGeometry args={[0.075, 12, 10]} />
          <Mat color="#c8352b" flat={false} />
        </mesh>
        <mesh position={[0, 0.08, 0]}>
          <cylinderGeometry args={[0.006, 0.006, 0.04, 4]} />
          <Mat color="#5a3b22" />
        </mesh>
      </group>
    </>
  );
}

/** Points on the scalp for the spiky style: [theta, phi] pairs. */
const SPIKES: Array<[number, number]> = [
  [0.15, 0],
  [0.55, Math.PI / 2],
  [0.6, Math.PI / 2 + 0.8],
  [0.6, Math.PI / 2 - 0.8],
  [0.65, Math.PI],
  [0.6, -Math.PI / 2 + 0.7],
  [0.6, -Math.PI / 2 - 0.7],
  [0.8, -Math.PI / 2],
];

function Hair({
  style,
  color,
  underHat,
}: {
  style: Character['hairStyle'];
  color: string;
  underHat: boolean;
}) {
  const spikes = useMemo(
    () =>
      SPIKES.map(([theta, phi]) => {
        // Same convention as SphereGeometry: x = -cos(phi) sin(theta), z = sin(phi) sin(theta).
        const dir = new Vector3(
          -Math.cos(phi) * Math.sin(theta),
          Math.cos(theta),
          Math.sin(phi) * Math.sin(theta),
        );
        const q = new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), dir);
        return { position: dir.clone().multiplyScalar(HAIR_R + 0.05), quaternion: q };
      }),
    [],
  );

  if (style === 'bald') return null;
  const mat = <meshStandardMaterial color={color} flatShading roughness={0.8} side={DoubleSide} />;
  const fringe = style !== 'spiky';
  const backTheta = { short: 1.75, bun: 1.9, long: 1.95, bob: 2.1, spiky: 1.6 }[style];

  return (
    <group scale={style === 'bob' ? [1.07, 1, 1.04] : 1}>
      {/* Top */}
      <mesh>
        <sphereGeometry args={[HAIR_R, 20, 10, 0, Math.PI * 2, 0, 1.15]} />
        {mat}
      </mesh>
      {/* Back and sides, stopping just outside the face */}
      <mesh>
        <sphereGeometry
          args={[HAIR_R - 0.002, 20, 14, Math.PI - 0.4, Math.PI + 0.8, 0, backTheta]}
        />
        {mat}
      </mesh>
      {fringe && (
        <mesh>
          <sphereGeometry
            args={[HAIR_R + 0.004, 20, 6, FACE_PHI.start - 0.1, FACE_PHI.length + 0.2, 0.5, 0.78]}
          />
          {mat}
        </mesh>
      )}
      {style === 'long' && (
        <mesh position={[0, -0.33, -0.06]}>
          <cylinderGeometry
            args={[0.34, 0.37, 0.62, 14, 1, true, Math.PI / 2 + 0.2, Math.PI - 0.4]}
          />
          {mat}
        </mesh>
      )}
      {style === 'bun' && !underHat && (
        <mesh position={[0, 0.34, -0.14]}>
          <sphereGeometry args={[0.15, 12, 10]} />
          {mat}
        </mesh>
      )}
      {style === 'spiky' &&
        !underHat &&
        spikes.map((s) => (
          <mesh
            key={`${s.position.x}-${s.position.z}`}
            position={s.position}
            quaternion={s.quaternion}
          >
            <coneGeometry args={[0.09, 0.2, 5]} />
            {mat}
          </mesh>
        ))}
    </group>
  );
}

function Accessory({ kind }: { kind: Character['accessory'] }) {
  switch (kind) {
    case 'headphones':
      return (
        <group>
          <mesh>
            <torusGeometry args={[0.405, 0.028, 8, 28, Math.PI]} />
            <Mat color="#3a3d40" />
          </mesh>
          {[-1, 1].map((side) => (
            <mesh key={side} position={[side * 0.39, -0.03, 0]} rotation={[0, 0, Math.PI / 2]}>
              <cylinderGeometry args={[0.115, 0.115, 0.09, 14]} />
              <Mat color="#b5452f" />
            </mesh>
          ))}
        </group>
      );
    case 'glasses':
      return (
        <group>
          {[-1, 1].map((side) => (
            <mesh key={side} position={[side * 0.104, -0.05, 0.368]} rotation={[0, side * 0.27, 0]}>
              <torusGeometry args={[0.072, 0.012, 6, 20]} />
              <Mat color={INK} flat={false} />
            </mesh>
          ))}
          <mesh position={[0, -0.04, 0.382]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.01, 0.01, 0.07, 6]} />
            <Mat color={INK} flat={false} />
          </mesh>
        </group>
      );
    case 'hat':
      // Nón lá: a wide, shallow cone.
      return (
        <group position={[0, 0.36, 0]}>
          <mesh>
            <coneGeometry args={[0.64, 0.34, 20, 1]} />
            <Mat color={STRAW} />
          </mesh>
          {/* Torus is built upright (XY plane); lay the rim flat. */}
          <mesh position={[0, -0.165, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.63, 0.012, 4, 32]} />
            <Mat color={shade(STRAW, -0.2)} />
          </mesh>
        </group>
      );
    case 'flower':
      return (
        <group position={[0.27, 0.23, 0.16]} rotation={[0, 0.9, 0.3]}>
          {[0, 1, 2, 3, 4].map((i) => {
            const a = (i / 5) * Math.PI * 2;
            return (
              <mesh key={i} position={[Math.cos(a) * 0.05, Math.sin(a) * 0.05, 0]}>
                <sphereGeometry args={[0.04, 8, 6]} />
                <Mat color="#eab3bf" />
              </mesh>
            );
          })}
          <mesh position={[0, 0, 0.02]}>
            <sphereGeometry args={[0.03, 8, 6]} />
            <Mat color="#e6c45a" />
          </mesh>
        </group>
      );
    default:
      return null;
  }
}
