import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import {
  NormalizedGlbModel,
  createOceanWaterMaterial,
  createProceduralStandardMaterial,
} from '../../engine';
import { LANDMARKS, WATER_LEVEL, sampleTerrainHeight } from '../terrain';

export interface SunlitCoastProps {
  secretFound: boolean;
  sunDirection?: THREE.Vector3;
  fogColor?: THREE.Color;
}

/**
 * Sunlit Coast & Lighthouse Dock (South / South-West):
 * - Depth-aware animated stylized ocean shader with shore foam
 * - Walkable wooden pier extending into the bay with pilings & harbor lanterns
 * - 2 moored bobbing sailboats with curved hulls & sails
 * - Iconic coastal Lighthouse with rotating warm selective-bloom beacon + coastal secret cache
 */
export function SunlitCoast({ secretFound, sunDirection, fogColor }: SunlitCoastProps) {
  const oceanMatRef = useRef<THREE.ShaderMaterial | null>(null);
  const beaconRef = useRef<THREE.Group>(null);
  const boatARef = useRef<THREE.Group>(null);
  const boatBRef = useRef<THREE.Group>(null);

  const assets = useMemo(() => {
    const timber = createProceduralStandardMaterial('weatheredTimber', { repeat: [3, 2] });
    const plaster = createProceduralStandardMaterial('plasteredStone', { repeat: [3, 3] });
    const roof = createProceduralStandardMaterial('roofTiles', { repeat: [3, 2] });
    const mossy = createProceduralStandardMaterial('mossyRock', { repeat: [2, 2] });

    const redStripe = new THREE.MeshStandardMaterial({
      color: '#c95342',
      roughness: 0.72,
      metalness: 0.04,
    });
    const sailCanvas = new THREE.MeshStandardMaterial({
      color: '#f5ebd6',
      roughness: 0.85,
      side: THREE.DoubleSide,
    });
    const darkIron = new THREE.MeshStandardMaterial({
      color: '#2c3542',
      roughness: 0.42,
      metalness: 0.72,
    });
    const brass = new THREE.MeshStandardMaterial({
      color: '#e0b963',
      roughness: 0.28,
      metalness: 0.82,
    });
    const beaconGlow = new THREE.MeshStandardMaterial({
      color: '#fff4be',
      emissive: new THREE.Color('#ffbe47'),
      emissiveIntensity: 3.1,
      toneMapped: false,
    });
    const beaconBeamMat = new THREE.MeshStandardMaterial({
      color: '#ffe599',
      emissive: new THREE.Color('#ffca5c'),
      emissiveIntensity: 1.45,
      transparent: true,
      opacity: 0.14,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false,
    });
    const chestGlow = new THREE.MeshStandardMaterial({
      color: '#7bf6ff',
      emissive: new THREE.Color('#2cd8ff'),
      emissiveIntensity: 2.1,
      toneMapped: false,
    });

    // Depth-aware ocean mesh (280m x 280m subdivided for accurate shore foam wrapping!)
    const oceanGeom = new THREE.PlaneGeometry(280, 280, 140, 140);
    oceanGeom.rotateX(-Math.PI / 2);
    const pos = oceanGeom.attributes.position as THREE.BufferAttribute;
    const depths = new Float32Array(pos.count);
    for (let i = 0; i < pos.count; i++) {
      const wx = pos.getX(i);
      const wz = pos.getZ(i);
      const terrainH = sampleTerrainHeight(wx, wz);
      depths[i] = Math.max(WATER_LEVEL - terrainH, -0.5);
    }
    oceanGeom.setAttribute('aDepth', new THREE.BufferAttribute(depths, 1));
    const oceanMat = createOceanWaterMaterial();

    // Stylized curved boat hull via LatheGeometry halved or sculpted ExtrudeGeometry
    const hullShape = new THREE.Shape();
    hullShape.moveTo(0, 1.9);
    hullShape.quadraticCurveTo(0.95, 0.9, 0.85, -1.2);
    hullShape.quadraticCurveTo(0.4, -1.75, 0, -1.75);
    hullShape.quadraticCurveTo(-0.4, -1.75, -0.85, -1.2);
    hullShape.quadraticCurveTo(-0.95, 0.9, 0, 1.9);
    const hullGeom = new THREE.ExtrudeGeometry(hullShape, {
      depth: 0.65,
      bevelEnabled: true,
      bevelThickness: 0.14,
      bevelSize: 0.12,
      bevelSegments: 2,
    });
    hullGeom.rotateX(Math.PI / 2);

    return {
      timber,
      plaster,
      roof,
      mossy,
      redStripe,
      sailCanvas,
      darkIron,
      brass,
      beaconGlow,
      beaconBeamMat,
      chestGlow,
      oceanGeom,
      oceanMat,
      hullGeom,
    };
  }, []);

  oceanMatRef.current = assets.oceanMat;

  useEffect(() => {
    return () => {
      assets.timber.dispose();
      assets.plaster.dispose();
      assets.roof.dispose();
      assets.mossy.dispose();
      assets.redStripe.dispose();
      assets.sailCanvas.dispose();
      assets.darkIron.dispose();
      assets.brass.dispose();
      assets.beaconGlow.dispose();
      assets.beaconBeamMat.dispose();
      assets.chestGlow.dispose();
      assets.oceanGeom.dispose();
      assets.oceanMat.dispose();
      assets.hullGeom.dispose();
    };
  }, [assets]);

  useFrame((state, delta) => {
    const t = state.clock.elapsedTime;
    if (oceanMatRef.current) {
      oceanMatRef.current.uniforms.uTime.value = t;
      if (sunDirection) {
        (oceanMatRef.current.uniforms.uSunDirection.value as THREE.Vector3).copy(sunDirection);
      }
      if (fogColor) {
        (oceanMatRef.current.uniforms.uFogColor.value as THREE.Color).copy(fogColor);
        (oceanMatRef.current.uniforms.uSkyColor.value as THREE.Color).copy(fogColor);
      }
    }
    if (beaconRef.current) {
      beaconRef.current.rotation.y += delta * 0.72;
    }
    if (boatARef.current) {
      boatARef.current.position.y = WATER_LEVEL + 0.14 + Math.sin(t * 1.45) * 0.1;
      boatARef.current.rotation.z = Math.sin(t * 1.1) * 0.06;
      boatARef.current.rotation.x = Math.cos(t * 0.9) * 0.04;
    }
    if (boatBRef.current) {
      boatBRef.current.position.y = WATER_LEVEL + 0.14 + Math.sin(t * 1.3 + 1.8) * 0.11;
      boatBRef.current.rotation.z = Math.sin(t * 1.0 + 1.2) * 0.065;
      boatBRef.current.rotation.x = Math.cos(t * 0.85 + 0.8) * 0.04;
    }
  });

  // Compute Wooden Pier geometry along LANDMARKS.coastPierStart -> coastPierEnd
  const pierData = useMemo(() => {
    const ax = LANDMARKS.coastPierStart.x;
    const az = LANDMARKS.coastPierStart.z;
    const bx = LANDMARKS.coastPierEnd.x;
    const bz = LANDMARKS.coastPierEnd.z;
    const dx = bx - ax;
    const dz = bz - az;
    const len = Math.hypot(dx, dz);
    const angle = Math.atan2(dx, dz);
    const midX = (ax + bx) * 0.5;
    const midZ = (az + bz) * 0.5;
    const pilings: number[] = [];
    for (let zOff = -len * 0.45; zOff <= len * 0.48; zOff += 4.2) {
      pilings.push(zOff);
    }
    return { midX, midZ, len, angle, pilings };
  }, []);

  const lighthouseY = useMemo(
    () => sampleTerrainHeight(LANDMARKS.lighthouse.x, LANDMARKS.lighthouse.z),
    [],
  );
  const secretY = useMemo(() => sampleTerrainHeight(-43.5, 31.5), []);

  return (
    <group name="sunlit-coast">
      {/* ================== ANIMATED STYLIZED OCEAN ================== */}
      <mesh
        name="stylized-ocean"
        geometry={assets.oceanGeom}
        material={assets.oceanMat}
        position={[0, WATER_LEVEL, 0]}
        renderOrder={1}
      />

      {/* ================== WALKABLE WOODEN PIER ================== */}
      <group
        name="sunlit-wooden-pier"
        position={[pierData.midX, 1.25, pierData.midZ]}
        rotation={[0, pierData.angle, 0]}
      >
        {/* Main weathered timber deck */}
        <mesh position={[0, -0.1, 0]} material={assets.timber} castShadow receiveShadow>
          <boxGeometry args={[4.1, 0.22, pierData.len + 0.8]} />
        </mesh>
        {/* Side timber trim runners */}
        <mesh position={[-1.95, 0.04, 0]} material={assets.timber} castShadow>
          <boxGeometry args={[0.18, 0.16, pierData.len + 0.8]} />
        </mesh>
        <mesh position={[1.95, 0.04, 0]} material={assets.timber} castShadow>
          <boxGeometry args={[0.18, 0.16, pierData.len + 0.8]} />
        </mesh>
        {/* Grounded wooden pilings & mooring bollards */}
        {pierData.pilings.map((zOff, i) => (
          <group key={i} position={[0, 0, zOff]}>
            <mesh position={[-1.78, -2.0, 0]} material={assets.timber} castShadow>
              <cylinderGeometry args={[0.2, 0.24, 4.8, 7]} />
            </mesh>
            <mesh position={[1.78, -2.0, 0]} material={assets.timber} castShadow>
              <cylinderGeometry args={[0.2, 0.24, 4.8, 7]} />
            </mesh>
            {i === pierData.pilings.length - 1 && (
              <>
                <mesh position={[-1.78, 1.15, 0]} material={assets.timber} castShadow>
                  <cylinderGeometry args={[0.12, 0.15, 2.3, 6]} />
                </mesh>
                <mesh position={[-1.78, 2.38, 0]} material={assets.beaconGlow}>
                  <octahedronGeometry args={[0.2, 0]} />
                </mesh>
              </>
            )}
          </group>
        ))}
      </group>

      {/* ================== MOORED BOBBING PERAHU NELAYAN BOATS (2) ================== */}
      <group ref={boatARef} position={[-25.5, WATER_LEVEL + 0.14, 51.5]} rotation={[0, 0.65, 0]}>
        <NormalizedGlbModel
          model="perahu-nelayan.glb"
          targetHeight={1.55}
          position={[0, -0.26, 0]}
          fallback={
            <>
              <mesh geometry={assets.hullGeom} material={assets.timber} castShadow receiveShadow />
              <mesh position={[0, 1.85, 0]} material={assets.timber} castShadow>
                <cylinderGeometry args={[0.06, 0.09, 3.6, 6]} />
              </mesh>
              <mesh position={[0.55, 2.05, 0]} rotation={[0, 0.25, 0]} material={assets.sailCanvas} castShadow>
                <planeGeometry args={[1.35, 2.25]} />
              </mesh>
            </>
          }
        />
      </group>

      <group ref={boatBRef} position={[-35.8, WATER_LEVEL + 0.14, 46.8]} rotation={[0, -0.5, 0]}>
        <NormalizedGlbModel
          model="perahu-nelayan.glb"
          targetHeight={1.42}
          position={[0, -0.24, 0]}
          fallback={
            <>
              <mesh geometry={assets.hullGeom} material={assets.timber} castShadow receiveShadow />
              <mesh position={[0, 1.55, 0]} material={assets.timber} castShadow>
                <cylinderGeometry args={[0.055, 0.08, 3.0, 6]} />
              </mesh>
              <mesh position={[-0.48, 1.75, 0]} rotation={[0, -0.22, 0]} material={assets.sailCanvas} castShadow>
                <planeGeometry args={[1.15, 1.9]} />
              </mesh>
            </>
          }
        />
      </group>

      {/* ================== TROPICAL COCONUT PALMS (POKOK KELAPA .GLB) ================== */}
      {[
        { x: -12.5, z: 34.5, h: 8.6, rot: 0.4 },
        { x: -22.5, z: 33.0, h: 7.8, rot: 2.1 },
        { x: -5.5, z: 38.5, h: 9.1, rot: 1.3 },
        { x: 4.5, z: 39.2, h: 8.2, rot: 3.8 },
        { x: -33.5, z: 29.8, h: 7.6, rot: 4.9 },
        { x: -41.0, z: 20.5, h: 8.4, rot: 0.9 },
      ].map((palm, idx) => (
        <NormalizedGlbModel
          key={`palm-${idx}`}
          model="pokok-kelapa.glb"
          targetHeight={palm.h}
          position={[palm.x, sampleTerrainHeight(palm.x, palm.z) - 0.18, palm.z]}
          rotation={[0, palm.rot, 0]}
        />
      ))}

      {/* ================== COASTAL LIGHTHOUSE ================== */}
      <group name="coastal-lighthouse" position={[LANDMARKS.lighthouse.x, lighthouseY, LANDMARKS.lighthouse.z]}>
        {/* Grounded stone headland plinth */}
        <mesh position={[0, 0.5, 0]} material={assets.mossy} castShadow receiveShadow>
          <cylinderGeometry args={[3.45, 4.15, 1.8, 12]} />
        </mesh>
        {/* Banded tapered lighthouse shaft */}
        <mesh position={[0, 3.2, 0]} material={assets.plaster} castShadow receiveShadow>
          <cylinderGeometry args={[2.35, 2.85, 4.0, 14]} />
        </mesh>
        <mesh position={[0, 6.9, 0]} material={assets.redStripe} castShadow receiveShadow>
          <cylinderGeometry args={[1.95, 2.35, 3.5, 14]} />
        </mesh>
        <mesh position={[0, 10.2, 0]} material={assets.plaster} castShadow receiveShadow>
          <cylinderGeometry args={[1.62, 1.95, 3.2, 14]} />
        </mesh>
        {/* Arched doorway & timber door */}
        <mesh position={[2.45, 2.1, 0]} rotation={[0, Math.PI / 2, 0]} material={assets.timber} castShadow>
          <boxGeometry args={[1.05, 1.9, 0.45]} />
        </mesh>
        <mesh position={[2.45, 3.05, 0]} rotation={[0, Math.PI / 2, 0]} material={assets.plaster} castShadow>
          <cylinderGeometry args={[0.56, 0.56, 0.5, 10]} />
        </mesh>
        {/* Cantilevered gallery walkway & railing */}
        <mesh position={[0, 11.95, 0]} material={assets.darkIron} castShadow receiveShadow>
          <cylinderGeometry args={[2.28, 1.72, 0.42, 14]} />
        </mesh>
        <mesh position={[0, 12.6, 0]} rotation={[Math.PI / 2, 0, 0]} material={assets.darkIron}>
          <torusGeometry args={[2.16, 0.06, 6, 20]} />
        </mesh>
        {/* Lantern room & terracotta dome cap */}
        <mesh position={[0, 13.05, 0]} material={assets.beaconGlow}>
          <cylinderGeometry args={[1.15, 1.15, 1.65, 12]} />
        </mesh>
        <mesh position={[0, 14.35, 0]} material={assets.roof} castShadow>
          <coneGeometry args={[1.85, 1.45, 12]} />
        </mesh>
        <mesh position={[0, 15.25, 0]} material={assets.brass}>
          <sphereGeometry args={[0.24, 10, 10]} />
        </mesh>

        {/* Rotating warm beacon light beam */}
        <group ref={beaconRef} position={[0, 13.05, 0]}>
          <mesh position={[0, -0.5, 11]} rotation={[Math.PI / 2 + 0.08, 0, 0]} material={assets.beaconBeamMat}>
            <coneGeometry args={[3.8, 22, 16, 1, true]} />
          </mesh>
          <mesh position={[0, -0.5, -11]} rotation={[-Math.PI / 2 - 0.08, 0, 0]} material={assets.beaconBeamMat}>
            <coneGeometry args={[3.8, 22, 16, 1, true]} />
          </mesh>
        </group>
      </group>

      {/* ================== COASTAL SECRET CHEST ================== */}
      <group position={[-43.5, secretY, 31.5]} rotation={[0, 0.7, 0]}>
        <mesh position={[0, 0.36, 0]} material={assets.timber} castShadow receiveShadow>
          <boxGeometry args={[1.25, 0.68, 0.82]} />
        </mesh>
        <mesh
          position={[0, 0.72, secretFound ? -0.22 : 0]}
          rotation={[secretFound ? -0.85 : 0, 0, Math.PI / 2]}
          material={assets.timber}
          castShadow
        >
          <cylinderGeometry args={[0.41, 0.41, 1.25, 8, 1, false, 0, Math.PI]} />
        </mesh>
        <mesh position={[0, 0.42, 0.43]} material={assets.brass}>
          <boxGeometry args={[0.22, 0.24, 0.06]} />
        </mesh>
        <mesh position={[0, secretFound ? 1.25 : 0.95, 0]} material={assets.chestGlow}>
          <octahedronGeometry args={[0.2, 0]} />
        </mesh>
      </group>
    </group>
  );
}
