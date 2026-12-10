import {
  AREA_PATHS,
  AREA_PROPS,
  AREA_SCENERY,
  type AreaId,
  COURTYARD_PLAZA,
  type Prop,
} from '@playground/shared';
import { memo } from 'react';
import { Aquarium, BreadBasket } from './props/Aquarium';
import { GameTable } from './props/GameTable';
import { FishBoard, FishingSpot, Lake, Reeds } from './props/Lake';
import { Carpet, Desk, Floor, FocusTable, MeetingTable, WallScreen } from './props/Office';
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
import { BathHouse, Bed, Bedroom, Pool, Tub } from './props/Spa';
import { Bamboo, CoffeeBar, TeaHouse, TeaStove, TeaTable } from './props/TeaHouse';
import { OngDo, TetDecor, TetTree } from './props/Tet';

/** Static scenery of one area (and the forest round it), rendered from the shared layout. */
export const AreaScenery = memo(function AreaScenery({ area }: { area: AreaId }) {
  return (
    <group>
      <Ground area={area} />
      {area === 'courtyard' && <TetDecor />}
      {[...AREA_PROPS[area], ...AREA_SCENERY[area]].map((prop, i) => (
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
    case 'aquarium':
      return <Aquarium {...prop} />;
    case 'breadbag':
      return <BreadBasket {...prop} />;
    case 'gametable':
      return <GameTable {...prop} />;
    case 'desk':
      return <Desk {...prop} />;
    case 'floor':
      return <Floor {...prop} />;
    case 'focustable':
      return <FocusTable {...prop} />;
    case 'meetingtable':
      return <MeetingTable {...prop} />;
    case 'screen':
      return <WallScreen {...prop} />;
    case 'carpet':
      return <Carpet {...prop} />;
    case 'tettree':
      return <TetTree {...prop} />;
    case 'ongdo':
      return <OngDo {...prop} />;
    case 'pool':
      return <Pool {...prop} />;
    case 'tub':
      return <Tub {...prop} />;
    case 'bathhouse':
      return <BathHouse {...prop} />;
    case 'bedroom':
      return <Bedroom {...prop} />;
    case 'bed':
      return <Bed {...prop} />;
  }
}

function Ground({ area }: { area: AreaId }) {
  const plaza = COURTYARD_PLAZA;
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[240, 240]} />
        <meshStandardMaterial color={WORLD.grass} roughness={1} />
      </mesh>
      {area === 'courtyard' && (
        <mesh
          position={[(plaza.minX + plaza.maxX) / 2, 0.02, (plaza.minZ + plaza.maxZ) / 2]}
          receiveShadow
        >
          <boxGeometry args={[plaza.maxX - plaza.minX, 0.04, plaza.maxZ - plaza.minZ]} />
          <Flat color={WORLD.paving} />
        </mesh>
      )}
      {AREA_PATHS[area].map((p) => {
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
