import { COURTYARD_PATHS, COURTYARD_PLAZA, COURTYARD_PROPS, type Prop } from '@playground/shared';
import { memo } from 'react';
import { FishBoard, FishingSpot, Lake, Reeds } from './props/Lake';
import { WORLD } from './props/palette';
import {
  Altar,
  Bench,
  Clock,
  FishFoodSack,
  Flat,
  Gate,
  Lantern,
  Nest,
  NoticeBoard,
  Pavilion,
  Pond,
  Tree,
  Wall,
} from './props/Scenery';
import { Bamboo, CoffeeBar, TeaHouse, TeaStove, TeaTable } from './props/TeaHouse';

/** Static scenery of the main courtyard, rendered from the shared layout. */
export const Courtyard = memo(function Courtyard() {
  return (
    <group>
      <Ground />
      {COURTYARD_PROPS.map((prop, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: the layout is a constant list
        <PropView key={i} prop={prop} />
      ))}
    </group>
  );
});

function PropView({ prop }: { prop: Prop }) {
  switch (prop.kind) {
    case 'tree':
      return <Tree {...prop} />;
    case 'lantern':
      return <Lantern {...prop} />;
    case 'bench':
      return <Bench {...prop} />;
    case 'board':
      return <NoticeBoard {...prop} />;
    case 'clock':
      return <Clock {...prop} />;
    case 'gate':
      return <Gate {...prop} />;
    case 'pavilion':
      return <Pavilion {...prop} />;
    case 'pond':
      return <Pond {...prop} />;
    case 'wall':
      return <Wall {...prop} />;
    case 'nest':
      return <Nest {...prop} />;
    case 'fishfood':
      return <FishFoodSack {...prop} />;
    case 'teahouse':
      return <TeaHouse {...prop} />;
    case 'teatable':
      return <TeaTable {...prop} />;
    case 'teastove':
      return <TeaStove {...prop} />;
    case 'coffeebar':
      return <CoffeeBar {...prop} />;
    case 'bamboo':
      return <Bamboo {...prop} />;
    case 'lake':
      return <Lake {...prop} />;
    case 'fishingspot':
      return <FishingSpot {...prop} />;
    case 'fishboard':
      return <FishBoard {...prop} />;
    case 'reeds':
      return <Reeds {...prop} />;
    case 'altar':
      return <Altar {...prop} />;
  }
}

function Ground() {
  const plaza = COURTYARD_PLAZA;
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[240, 240]} />
        <meshStandardMaterial color={WORLD.grass} roughness={1} />
      </mesh>
      <mesh
        position={[(plaza.minX + plaza.maxX) / 2, 0.02, (plaza.minZ + plaza.maxZ) / 2]}
        receiveShadow
      >
        <boxGeometry args={[plaza.maxX - plaza.minX, 0.04, plaza.maxZ - plaza.minZ]} />
        <Flat color={WORLD.paving} />
      </mesh>
      {COURTYARD_PATHS.map((p) => {
        const dx = p.b.x - p.a.x;
        const dz = p.b.z - p.a.z;
        const length = Math.hypot(dx, dz);
        return (
          <mesh
            key={`${p.a.x},${p.a.z}`}
            position={[(p.a.x + p.b.x) / 2, 0.015, (p.a.z + p.b.z) / 2]}
            rotation={[0, Math.atan2(dx, dz), 0]}
            receiveShadow
          >
            <boxGeometry args={[p.width, 0.03, length]} />
            <Flat color={WORLD.path} />
          </mesh>
        );
      })}
    </group>
  );
}
