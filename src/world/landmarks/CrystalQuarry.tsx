import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { createProceduralStandardMaterial } from '../../engine';
import { LANDMARKS, sampleTerrainHeight } from '../terrain';

export interface CrystalQuarryProps {
  astrolabeActivated: boolean;
  minedIds: string[];
}

const CRYSTAL_CLUSTERS = [
  { id: 'crystal-node-west', x: -12, z: -47, color: '#5be8ff', emissive: '#1cc8ff' },
  { id: 'crystal-node-east', x: 13, z: -51, color: '#ffcf75', emissive: '#ff9c38' },
  { id: 'decor-crystal-a', x: -16, z: -36, color: '#7be8ff', emissive: '#29baff' },
  { id: 'decor-crystal-b', x: 16, z: -37, color: '#9cf5ff', emissive: '#35d2ff' },
  { id: 'decor-crystal-c', x: -15, z: -61, color: '#c49eff', emissive: '#9359ff' },
  { id: 'decor-crystal-d', x: 15, z: -62, color: '#75f0ff', emissive: '#28c7ff' },
];

/**
 * Crystal Quarry & Observatory (North):
 * - Arched walkable wooden canyon bridge with posts, struts, and hanging lanterns
 * - Reflective mining crystal clusters with selective Bloom
 * - Elevated carved stone Observatory Dais & Ancient Rotating Astrolabe
 */
export function CrystalQuarry({ astrolabeActivated, minedIds }: CrystalQuarryProps) {
  const outerRingRef = useRef<THREE.Mesh>(null);
  const midRingRef = useRef<THREE.Mesh>(null);
  const innerRingRef = useRef<THREE.Mesh>(null);
  const coreOrbRef = useRef<THREE.Mesh>(null);

  const materials = useMemo(() => {
    const timber = createProceduralStandardMaterial('weatheredTimber', { repeat: [3, 2] });
    const plaster = createProceduralStandardMaterial('plasteredStone', { repeat: [4, 4] });
    const mossy = createProceduralStandardMaterial('mossyRock', { repeat: [3, 3] });
    const brass = new THREE.MeshStandardMaterial({
      color: '#dfba65',
      roughness: 0.24,
      metalness: 0.86,
    });
    const lanternGlow = new THREE.MeshStandardMaterial({
      color: '#ffe299',
      emissive: new THREE.Color('#ffaa3b'),
      emissiveIntensity: 2.1,
      toneMapped: false,
    });
    const coreIdle = new THREE.MeshStandardMaterial({
      color: '#8cf4ff',
      emissive: new THREE.Color('#2bd6ff'),
      emissiveIntensity: 2.2,
      roughness: 0.1,
      toneMapped: false,
    });
    const coreActive = new THREE.MeshStandardMaterial({
      color: '#fff2aa',
      emissive: new THREE.Color('#ffbd3b'),
      emissiveIntensity: 2.8,
      roughness: 0.08,
      toneMapped: false,
    });

    const crystalMats = CRYSTAL_CLUSTERS.map(
      (c) =>
        new THREE.MeshPhysicalMaterial({
          color: c.color,
          emissive: new THREE.Color(c.emissive),
          emissiveIntensity: 1.55,
          roughness: 0.12,
          metalness: 0.15,
          clearcoat: 1.0,
          clearcoatRoughness: 0.08,
          toneMapped: false,
        }),
    );

    return { timber, plaster, mossy, brass, lanternGlow, coreIdle, coreActive, crystalMats };
  }, []);

  useEffect(() => {
    return () => {
      materials.timber.dispose();
      materials.plaster.dispose();
      materials.mossy.dispose();
      materials.brass.dispose();
      materials.lanternGlow.dispose();
      materials.coreIdle.dispose();
      materials.coreActive.dispose();
      materials.crystalMats.forEach((m) => m.dispose());
    };
  }, [materials]);

  useFrame((state, delta) => {
    const speed = astrolabeActivated ? 2.4 : 0.65;
    if (outerRingRef.current) outerRingRef.current.rotation.y += delta * 0.45 * speed;
    if (midRingRef.current) {
      midRingRef.current.rotation.x += delta * 0.55 * speed;
      midRingRef.current.rotation.z += delta * 0.25 * speed;
    }
    if (innerRingRef.current) {
      innerRingRef.current.rotation.y -= delta * 0.8 * speed;
      innerRingRef.current.rotation.x += delta * 0.35 * speed;
    }
    if (coreOrbRef.current) {
      const pulse = 1 + Math.sin(state.clock.elapsedTime * (astrolabeActivated ? 4.5 : 2.0)) * 0.08;
      coreOrbRef.current.scale.setScalar(pulse);
    }
  });

  // Precompute arched bridge plank transforms matching WALKABLE_PLATFORMS exact equation
  const bridgePlanks = useMemo(() => {
    const count = 20;
    const planks: Array<{ z: number; y: number; slopeX: number }> = [];
    const zStart = LANDMARKS.quarryBridge.startZ;
    const zEnd = LANDMARKS.quarryBridge.endZ;
    for (let i = 0; i <= count; i++) {
      const t = i / count;
      const z = zStart + (zEnd - zStart) * t;
      const y = 5.45 + t * 1.9 + Math.sin(t * Math.PI) * 0.65;
      const dyDt = 1.9 + Math.cos(t * Math.PI) * Math.PI * 0.65;
      const dzDt = zEnd - zStart;
      const slopeX = Math.atan2(dyDt, -dzDt);
      planks.push({ z, y, slopeX });
    }
    return planks;
  }, []);

  const obsY = useMemo(
    () => sampleTerrainHeight(LANDMARKS.observatory.x, LANDMARKS.observatory.z),
    [],
  );

  return (
    <group name="crystal-quarry">
      {/* ================== ARCHED WOODEN CANYON BRIDGE ================== */}
      <group name="quarry-wooden-bridge">
        {bridgePlanks.map((p, idx) => (
          <group key={idx} position={[0, p.y, p.z]}>
            {/* Plank deck */}
            <mesh rotation={[p.slopeX, 0, 0]} position={[0, -0.09, 0]} material={materials.timber} castShadow receiveShadow>
              <boxGeometry args={[LANDMARKS.quarryBridge.width, 0.18, 0.68]} />
            </mesh>
            {/* Side railing posts every 4 planks */}
            {idx % 4 === 0 && (
              <>
                <mesh position={[-2.05, 0.62, 0]} material={materials.timber} castShadow>
                  <cylinderGeometry args={[0.1, 0.12, 1.45, 6]} />
                </mesh>
                <mesh position={[2.05, 0.62, 0]} material={materials.timber} castShadow>
                  <cylinderGeometry args={[0.1, 0.12, 1.45, 6]} />
                </mesh>
                {/* Support pilings descending into ravine */}
                <mesh position={[-1.85, -2.5, 0]} material={materials.timber} castShadow>
                  <cylinderGeometry args={[0.18, 0.24, 5.2, 6]} />
                </mesh>
                <mesh position={[1.85, -2.5, 0]} material={materials.timber} castShadow>
                  <cylinderGeometry args={[0.18, 0.24, 5.2, 6]} />
                </mesh>
                {(idx === 0 || idx === bridgePlanks.length - 1) && (
                  <>
                    <mesh position={[-2.05, 1.45, 0]} material={materials.lanternGlow}>
                      <octahedronGeometry args={[0.16, 0]} />
                    </mesh>
                    <mesh position={[2.05, 1.45, 0]} material={materials.lanternGlow}>
                      <octahedronGeometry args={[0.16, 0]} />
                    </mesh>
                  </>
                )}
              </>
            )}
          </group>
        ))}
      </group>

      {/* ================== REFLECTIVE MINING CRYSTALS ================== */}
      {CRYSTAL_CLUSTERS.map((cluster, idx) => {
        const cy = sampleTerrainHeight(cluster.x, cluster.z);
        const mined = minedIds.includes(cluster.id);
        const scale = mined ? 0.65 : 1.0;
        const mat = materials.crystalMats[idx];
        return (
          <group key={cluster.id} position={[cluster.x, cy - 0.15, cluster.z]} scale={scale}>
            {/* Rocky base socket */}
            <mesh position={[0, 0.35, 0]} material={materials.mossy} castShadow receiveShadow>
              <dodecahedronGeometry args={[1.35, 0]} />
            </mesh>
            {/* Clustered hexagonal crystal spires */}
            <mesh position={[0, 1.55, 0]} rotation={[0.08, 0.3, -0.06]} material={mat} castShadow>
              <cylinderGeometry args={[0.12, 0.56, 2.75, 6]} />
            </mesh>
            <mesh position={[0.72, 1.12, 0.35]} rotation={[0.28, 0.9, -0.34]} material={mat} castShadow>
              <cylinderGeometry args={[0.09, 0.38, 1.95, 6]} />
            </mesh>
            <mesh position={[-0.65, 1.05, -0.32]} rotation={[-0.25, 1.4, 0.38]} material={mat} castShadow>
              <cylinderGeometry args={[0.08, 0.35, 1.85, 6]} />
            </mesh>
            <mesh position={[0.18, 0.9, -0.68]} rotation={[-0.4, 0.2, -0.15]} material={mat} castShadow>
              <cylinderGeometry args={[0.07, 0.3, 1.45, 6]} />
            </mesh>
          </group>
        );
      })}

      {/* ================== ANCIENT OBSERVATORY & ASTROLABE ================== */}
      <group name="ancient-astrolabe" position={[LANDMARKS.observatory.x, obsY, LANDMARKS.observatory.z]}>
        {/* Tiered circular carved observatory dais */}
        <mesh position={[0, 0.28, 0]} material={materials.plaster} castShadow receiveShadow>
          <cylinderGeometry args={[7.8, 8.3, 0.56, 24]} />
        </mesh>
        <mesh position={[0, 0.65, 0]} material={materials.mossy} castShadow receiveShadow>
          <cylinderGeometry args={[5.4, 5.8, 0.32, 16]} />
        </mesh>
        {/* Inlaid gilded meridian ring */}
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.83, 0]} material={materials.brass}>
          <ringGeometry args={[4.4, 4.75, 32]} />
        </mesh>

        {/* 6 Perimeter stone obelisks framing the observatory */}
        {[0, 1, 2, 3, 4, 5].map((i) => {
          const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
          return (
            <group key={i} position={[Math.cos(a) * 6.8, 0.55, Math.sin(a) * 6.8]}>
              <mesh position={[0, 1.35, 0]} material={materials.plaster} castShadow receiveShadow>
                <cylinderGeometry args={[0.26, 0.48, 2.7, 6]} />
              </mesh>
              <mesh position={[0, 2.88, 0]} material={astrolabeActivated ? materials.coreActive : materials.coreIdle}>
                <octahedronGeometry args={[0.22, 0]} />
              </mesh>
            </group>
          );
        })}

        {/* Central astrolabe cradle pedestal */}
        <mesh position={[0, 1.45, 0]} material={materials.plaster} castShadow receiveShadow>
          <cylinderGeometry args={[1.05, 1.48, 1.55, 8]} />
        </mesh>

        {/* Rotating gilded gimbal rings */}
        <group position={[0, 4.45, 0]}>
          <mesh ref={outerRingRef} material={materials.brass} castShadow>
            <torusGeometry args={[2.55, 0.14, 10, 40]} />
          </mesh>
          <mesh ref={midRingRef} material={materials.brass} castShadow>
            <torusGeometry args={[1.95, 0.11, 10, 36]} />
          </mesh>
          <mesh ref={innerRingRef} material={materials.brass} castShadow>
            <torusGeometry args={[1.35, 0.09, 10, 32]} />
          </mesh>
          {/* Radiant selective-bloom celestial core */}
          <mesh
            ref={coreOrbRef}
            material={astrolabeActivated ? materials.coreActive : materials.coreIdle}
          >
            <icosahedronGeometry args={[0.58, 2]} />
          </mesh>
          <pointLight
            color={astrolabeActivated ? '#ffca63' : '#5be8ff'}
            intensity={astrolabeActivated ? 9 : 5}
            distance={18}
            decay={2}
          />
        </group>
      </group>
    </group>
  );
}
