import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { createProceduralStandardMaterial } from '../../engine';
import { LANDMARKS, sampleTerrainHeight } from '../terrain';

export interface WhisperingGroveProps {
  discoveredIds: string[];
}

const TOTEM_COORDS: Array<{ id: string; x: number; z: number }> = [
  { id: 'totem-moss', x: 34, z: 15 },
  { id: 'totem-ruin', x: 52, z: -5 },
  { id: 'totem-glade', x: 47, z: -20 },
];

/**
 * Whispering Grove (East):
 * - Weathered mossy stone ruins with arched gateway, fluted pillars, and fallen lintels
 * - 3 hidden Clue Totems with hovering selective-bloom rune shards
 * - Trail signpost guiding explorers from Nexus Square
 */
export function WhisperingGrove({ discoveredIds }: WhisperingGroveProps) {
  const shardRefs = useRef<Array<THREE.Mesh | null>>([]);

  const materials = useMemo(() => {
    const mossy = createProceduralStandardMaterial('mossyRock', { repeat: [2, 2] });
    const plaster = createProceduralStandardMaterial('plasteredStone', { repeat: [2, 2] });
    const timber = createProceduralStandardMaterial('weatheredTimber', { repeat: [2, 1] });
    const runeIdle = new THREE.MeshStandardMaterial({
      color: '#9cffd0',
      emissive: new THREE.Color('#2de69c'),
      emissiveIntensity: 1.85,
      roughness: 0.2,
      toneMapped: false,
    });
    const runeFound = new THREE.MeshStandardMaterial({
      color: '#fff1a6',
      emissive: new THREE.Color('#ffbe42'),
      emissiveIntensity: 2.35,
      roughness: 0.15,
      toneMapped: false,
    });
    return { mossy, plaster, timber, runeIdle, runeFound };
  }, []);

  useEffect(() => {
    return () => {
      materials.mossy.dispose();
      materials.plaster.dispose();
      materials.timber.dispose();
      materials.runeIdle.dispose();
      materials.runeFound.dispose();
    };
  }, [materials]);

  useFrame((state, delta) => {
    const t = state.clock.elapsedTime;
    for (let i = 0; i < shardRefs.current.length; i++) {
      const m = shardRefs.current[i];
      if (!m) continue;
      m.rotation.y += delta * 1.15;
      m.position.y = 2.45 + Math.sin(t * 2.4 + i * 1.7) * 0.14;
    }
  });

  const ruinsY = useMemo(
    () => sampleTerrainHeight(LANDMARKS.groveRuins.x, LANDMARKS.groveRuins.z),
    [],
  );

  const signpostY = useMemo(() => sampleTerrainHeight(21, 2.2), []);

  return (
    <group name="whispering-grove">
      {/* Wooden trail signpost at eastern exit of Nexus Square */}
      <group position={[21, signpostY, 2.2]} rotation={[0, -0.35, 0]}>
        <mesh position={[0, 1.15, 0]} material={materials.timber} castShadow receiveShadow>
          <cylinderGeometry args={[0.1, 0.13, 2.4, 6]} />
        </mesh>
        <mesh position={[0.42, 1.85, 0]} material={materials.timber} castShadow>
          <boxGeometry args={[1.15, 0.26, 0.09]} />
        </mesh>
        <mesh position={[0, 2.45, 0]} material={materials.runeIdle}>
          <octahedronGeometry args={[0.12, 0]} />
        </mesh>
      </group>

      {/* ================== ANCIENT STONE RUINS ================== */}
      <group position={[LANDMARKS.groveRuins.x, ruinsY, LANDMARKS.groveRuins.z]}>
        {/* Sunken mossy flagstone circle */}
        <mesh position={[0, 0.08, 0]} material={materials.mossy} receiveShadow>
          <cylinderGeometry args={[6.2, 6.6, 0.24, 14]} />
        </mesh>

        {/* Left & Right fluted archway columns */}
        <group position={[-3.2, 0, 0]}>
          <mesh position={[0, 0.45, 0]} material={materials.plaster} castShadow receiveShadow>
            <boxGeometry args={[1.45, 0.9, 1.45]} />
          </mesh>
          <mesh position={[0, 2.75, 0]} material={materials.mossy} castShadow receiveShadow>
            <cylinderGeometry args={[0.52, 0.62, 3.9, 8]} />
          </mesh>
          <mesh position={[0, 4.82, 0]} material={materials.plaster} castShadow receiveShadow>
            <boxGeometry args={[1.38, 0.36, 1.38]} />
          </mesh>
        </group>

        <group position={[3.2, 0, 0]}>
          <mesh position={[0, 0.45, 0]} material={materials.plaster} castShadow receiveShadow>
            <boxGeometry args={[1.45, 0.9, 1.45]} />
          </mesh>
          <mesh position={[0, 2.75, 0]} material={materials.mossy} castShadow receiveShadow>
            <cylinderGeometry args={[0.52, 0.62, 3.9, 8]} />
          </mesh>
          <mesh position={[0, 4.82, 0]} material={materials.plaster} castShadow receiveShadow>
            <boxGeometry args={[1.38, 0.36, 1.38]} />
          </mesh>
        </group>

        {/* Carved stone arch lintel */}
        <mesh position={[0, 4.95, 0]} material={materials.mossy} castShadow receiveShadow>
          <torusGeometry args={[3.2, 0.46, 8, 22, Math.PI]} />
        </mesh>

        {/* Broken back sanctuary pillar + fallen lintel */}
        <group position={[0, 0, -4.2]}>
          <mesh position={[0, 1.5, 0]} material={materials.mossy} castShadow receiveShadow>
            <cylinderGeometry args={[0.56, 0.68, 3.2, 8]} />
          </mesh>
        </group>
        <mesh
          position={[4.8, 0.42, 3.2]}
          rotation={[0.14, 0.65, Math.PI / 2 - 0.12]}
          material={materials.mossy}
          castShadow
          receiveShadow
        >
          <cylinderGeometry args={[0.42, 0.46, 2.9, 8]} />
        </mesh>
      </group>

      {/* ================== 3 HIDDEN CLUE TOTEMS ================== */}
      {TOTEM_COORDS.map((totem, index) => {
        const ty = sampleTerrainHeight(totem.x, totem.z);
        const found = discoveredIds.includes(totem.id);
        return (
          <group key={totem.id} position={[totem.x, ty, totem.z]}>
            {/* Grounded mossy plinth */}
            <mesh position={[0, 0.25, 0]} material={materials.mossy} castShadow receiveShadow>
              <cylinderGeometry args={[0.85, 1.08, 0.55, 6]} />
            </mesh>
            {/* Tapered carved rune monolith */}
            <mesh position={[0, 1.25, 0]} material={materials.plaster} castShadow receiveShadow>
              <cylinderGeometry args={[0.38, 0.62, 1.65, 6]} />
            </mesh>
            {/* Glowing rune collar */}
            <mesh position={[0, 1.35, 0]} material={found ? materials.runeFound : materials.runeIdle}>
              <torusGeometry args={[0.5, 0.045, 8, 18]} />
            </mesh>
            {/* Hovering selective-bloom crystal clue */}
            <mesh
              ref={(el) => {
                shardRefs.current[index] = el;
              }}
              position={[0, 2.45, 0]}
              material={found ? materials.runeFound : materials.runeIdle}
            >
              <octahedronGeometry args={[0.34, 0]} />
            </mesh>
          </group>
        );
      })}
    </group>
  );
}
