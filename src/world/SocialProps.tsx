import { useEffect, useMemo, useRef, type MutableRefObject } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { createProceduralStandardMaterial } from '../engine';
import type { PetId } from '../economy';
import type { PlayerTelemetry } from '../player';
import { sampleWalkableHeight } from './colliders';

export interface DeployedSocialItem {
  id: string;
  kind: 'campfire' | 'portable-bench';
  x: number;
  y: number;
  z: number;
  yaw: number;
}

export interface SocialPropsProps {
  deployedItems: DeployedSocialItem[];
  equippedPet: PetId;
  telemetryRef: MutableRefObject<PlayerTelemetry>;
}

/**
 * Renders player-deployed social collectibles (Campfires, Portable Benches)
 * and decorative following pets (Lumi Fox & Starlight Wisp).
 */
export function SocialProps({ deployedItems, equippedPet, telemetryRef }: SocialPropsProps) {
  const petGroupRef = useRef<THREE.Group>(null);
  const petPosRef = useRef(new THREE.Vector3(-1.8, 3.4, 12.2));
  const flameRefs = useRef<Array<THREE.Mesh | null>>([]);

  const assets = useMemo(() => {
    const timber = createProceduralStandardMaterial('weatheredTimber', { repeat: [2, 2] });
    const plaster = createProceduralStandardMaterial('plasteredStone', { repeat: [2, 2] });
    const mossy = createProceduralStandardMaterial('mossyRock', { repeat: [2, 2] });
    const flameMat = new THREE.MeshStandardMaterial({
      color: '#ffd978',
      emissive: new THREE.Color('#ff7b1c'),
      emissiveIntensity: 2.5,
      toneMapped: false,
    });
    const foxFur = new THREE.MeshStandardMaterial({ color: '#e37e42', roughness: 0.78 });
    const foxCream = new THREE.MeshStandardMaterial({ color: '#fff2d9', roughness: 0.8 });
    const foxGlow = new THREE.MeshStandardMaterial({
      color: '#fff1a6',
      emissive: new THREE.Color('#ffbd45'),
      emissiveIntensity: 2.2,
      toneMapped: false,
    });
    const wispCore = new THREE.MeshStandardMaterial({
      color: '#b5f8ff',
      emissive: new THREE.Color('#42deff'),
      emissiveIntensity: 2.5,
      toneMapped: false,
    });
    const brass = new THREE.MeshStandardMaterial({ color: '#e5bf66', roughness: 0.3, metalness: 0.82 });

    return { timber, plaster, mossy, flameMat, foxFur, foxCream, foxGlow, wispCore, brass };
  }, []);

  useEffect(() => {
    return () => {
      Object.values(assets).forEach((m) => m.dispose());
    };
  }, [assets]);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const t = state.clock.elapsedTime;

    // Flickering campfire flames
    for (let i = 0; i < flameRefs.current.length; i++) {
      const f = flameRefs.current[i];
      if (!f) continue;
      const flicker = 0.88 + Math.sin(t * 11 + i * 2.1) * 0.16;
      f.scale.set(1, flicker, 1);
      f.rotation.y += dt * 1.4;
    }

    // Following Pet steering
    if (equippedPet !== 'none' && petGroupRef.current) {
      const p = telemetryRef.current;
      const targetX = p.x - Math.cos(p.yaw) * 1.75 + Math.sin(p.yaw) * 1.1;
      const targetZ = p.z + Math.sin(p.yaw) * 1.75 + Math.cos(p.yaw) * 1.1;
      const petPos = petPosRef.current;

      const dx = targetX - petPos.x;
      const dz = targetZ - petPos.z;
      const dist = Math.hypot(dx, dz);

      if (dist > 22) {
        petPos.set(targetX, p.y, targetZ);
      } else {
        const followRate = 1 - Math.exp(-5.4 * dt);
        petPos.x += dx * followRate;
        petPos.z += dz * followRate;
      }

      if (equippedPet === 'pet-lumi-fox') {
        const groundY = sampleWalkableHeight(petPos.x, petPos.z).y;
        const hop = dist > 0.35 ? Math.abs(Math.sin(t * 12)) * 0.14 : 0;
        petPos.y = THREE.MathUtils.lerp(petPos.y, groundY + hop, 1 - Math.exp(-12 * dt));
        petGroupRef.current.position.copy(petPos);
        if (dist > 0.12) {
          petGroupRef.current.rotation.y = Math.atan2(dx, dz);
        }
      } else {
        const hoverY = p.y + 1.65 + Math.sin(t * 3.1) * 0.16;
        petPos.y = THREE.MathUtils.lerp(petPos.y, hoverY, 1 - Math.exp(-7 * dt));
        petGroupRef.current.position.copy(petPos);
        petGroupRef.current.rotation.y += dt * 1.6;
      }
    }
  });

  return (
    <group name="social-collectibles">
      {/* ================== DEPLOYED CAMPFIRES & PORTABLE BENCHES ================== */}
      {deployedItems.map((item, idx) =>
        item.kind === 'campfire' ? (
          <group key={item.id} position={[item.x, item.y, item.z]}>
            {[0, 1, 2, 3, 4, 5, 6, 7].map((r) => {
              const a = (r / 8) * Math.PI * 2;
              return (
                <mesh
                  key={r}
                  position={[Math.cos(a) * 0.72, 0.14, Math.sin(a) * 0.72]}
                  material={assets.mossy}
                  castShadow
                  receiveShadow
                >
                  <dodecahedronGeometry args={[0.22, 0]} />
                </mesh>
              );
            })}
            <mesh position={[0, 0.16, 0]} rotation={[0, 0.5, Math.PI / 2]} material={assets.timber} castShadow>
              <cylinderGeometry args={[0.09, 0.1, 1.05, 6]} />
            </mesh>
            <mesh position={[0, 0.18, 0]} rotation={[0, -0.6, Math.PI / 2]} material={assets.timber} castShadow>
              <cylinderGeometry args={[0.09, 0.1, 1.05, 6]} />
            </mesh>
            <mesh
              ref={(el) => {
                flameRefs.current[idx] = el;
              }}
              position={[0, 0.45, 0]}
              material={assets.flameMat}
            >
              <coneGeometry args={[0.3, 0.72, 6]} />
            </mesh>
            <pointLight position={[0, 0.85, 0]} color="#ff9d42" intensity={5.5} distance={12} decay={2} />
          </group>
        ) : (
          <group key={item.id} position={[item.x, item.y, item.z]} rotation={[0, item.yaw, 0]}>
            <mesh position={[-0.9, 0.25, 0]} material={assets.plaster} castShadow receiveShadow>
              <cylinderGeometry args={[0.15, 0.18, 0.5, 6]} />
            </mesh>
            <mesh position={[0.9, 0.25, 0]} material={assets.plaster} castShadow receiveShadow>
              <cylinderGeometry args={[0.15, 0.18, 0.5, 6]} />
            </mesh>
            <mesh position={[0, 0.54, 0]} material={assets.timber} castShadow receiveShadow>
              <boxGeometry args={[2.25, 0.12, 0.54]} />
            </mesh>
            <mesh position={[0, 0.92, -0.24]} rotation={[-0.18, 0, 0]} material={assets.timber} castShadow>
              <boxGeometry args={[2.2, 0.34, 0.09]} />
            </mesh>
          </group>
        ),
      )}

      {/* ================== DECORATIVE FOLLOWING PET ================== */}
      {equippedPet !== 'none' && (
        <group ref={petGroupRef} name="player-pet">
          {equippedPet === 'pet-lumi-fox' ? (
            <group>
              {/* Sculpted fox body */}
              <mesh position={[0, 0.34, 0]} rotation={[Math.PI / 2, 0, 0]} material={assets.foxFur} castShadow>
                <capsuleGeometry args={[0.18, 0.38, 6, 10]} />
              </mesh>
              {/* Fox head & pointed ears */}
              <mesh position={[0, 0.52, 0.28]} material={assets.foxFur} castShadow>
                <sphereGeometry args={[0.17, 10, 10]} />
              </mesh>
              <mesh position={[0, 0.48, 0.44]} rotation={[Math.PI / 2, 0, 0]} material={assets.foxCream}>
                <coneGeometry args={[0.08, 0.18, 6]} />
              </mesh>
              <mesh position={[-0.1, 0.68, 0.24]} rotation={[0, 0, 0.22]} material={assets.foxFur}>
                <coneGeometry args={[0.06, 0.18, 5]} />
              </mesh>
              <mesh position={[0.1, 0.68, 0.24]} rotation={[0, 0, -0.22]} material={assets.foxFur}>
                <coneGeometry args={[0.06, 0.18, 5]} />
              </mesh>
              {/* Glowing lantern tail */}
              <mesh position={[0, 0.46, -0.34]} rotation={[-0.7, 0, 0]} material={assets.foxFur} castShadow>
                <capsuleGeometry args={[0.1, 0.28, 6, 8]} />
              </mesh>
              <mesh position={[0, 0.6, -0.5]} material={assets.foxGlow}>
                <octahedronGeometry args={[0.11, 0]} />
              </mesh>
            </group>
          ) : (
            <group>
              {/* Starlight Wisp Pet */}
              <mesh material={assets.wispCore}>
                <icosahedronGeometry args={[0.2, 1]} />
              </mesh>
              <mesh rotation={[Math.PI / 3, 0, 0]} material={assets.brass}>
                <torusGeometry args={[0.34, 0.025, 6, 20]} />
              </mesh>
            </group>
          )}
        </group>
      )}
    </group>
  );
}
