import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import type { PingBeacon } from '../multiplayer';

export interface PlayerPingsProps {
  pings: PingBeacon[];
}

/**
 * Renders temporary glowing selective-bloom light beams dropped by players ("Ping / Beacon")
 * to guide friends toward mystery clues, totems, or meeting spots.
 */
export function PlayerPings({ pings }: PlayerPingsProps) {
  const ringRefs = useRef<Array<THREE.Mesh | null>>([]);

  const assets = useMemo(() => {
    const beamMat = new THREE.MeshStandardMaterial({
      color: '#a8f8ff',
      emissive: new THREE.Color('#3ce2ff'),
      emissiveIntensity: 1.9,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false,
    });
    const coreMat = new THREE.MeshStandardMaterial({
      color: '#fff6be',
      emissive: new THREE.Color('#ffcb4d'),
      emissiveIntensity: 2.5,
      toneMapped: false,
    });
    const ringMat = new THREE.MeshStandardMaterial({
      color: '#8cf6ff',
      emissive: new THREE.Color('#34dcff'),
      emissiveIntensity: 2.2,
      transparent: true,
      opacity: 0.85,
      toneMapped: false,
    });
    return { beamMat, coreMat, ringMat };
  }, []);

  useEffect(() => {
    return () => {
      assets.beamMat.dispose();
      assets.coreMat.dispose();
      assets.ringMat.dispose();
    };
  }, [assets]);

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    for (let i = 0; i < ringRefs.current.length; i++) {
      const m = ringRefs.current[i];
      if (!m) continue;
      const pulse = 0.8 + ((t * 1.1 + i * 0.3) % 1.0) * 1.25;
      m.scale.set(pulse, pulse, 1);
    }
  });

  return (
    <group name="player-ping-beacons">
      {pings.map((ping, idx) => (
        <group key={ping.id} position={[ping.x, ping.y, ping.z]}>
          {/* Tall luminous light beam */}
          <mesh position={[0, 11, 0]} material={assets.beamMat}>
            <cylinderGeometry args={[0.14, 0.48, 22, 12, 1, true]} />
          </mesh>
          {/* Floating beacon diamond */}
          <mesh position={[0, 2.2, 0]} material={assets.coreMat}>
            <octahedronGeometry args={[0.28, 0]} />
          </mesh>
          {/* Expanding ground rune ring */}
          <mesh
            ref={(el) => {
              ringRefs.current[idx] = el;
            }}
            rotation={[-Math.PI / 2, 0, 0]}
            position={[0, 0.14, 0]}
            material={assets.ringMat}
          >
            <ringGeometry args={[0.85, 1.05, 24]} />
          </mesh>
          <Html position={[0, 3.3, 0]} center distanceFactor={18} zIndexRange={[8, 0]}>
            <div className="ping-label-pill">
              <strong>✦ {ping.label}</strong>
              <span>{ping.senderName}</span>
            </div>
          </Html>
        </group>
      ))}
    </group>
  );
}
