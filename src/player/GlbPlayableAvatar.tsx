import { useRef, useState, type MutableRefObject } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { NormalizedGlbModel } from '../engine';
import type { AvatarAnimDriver } from './PlayerAvatar';
import type { EmoteId } from './avatarTypes';

export interface GlbPlayableAvatarProps {
  model: 'lelaki-batik.glb' | 'wanita-kebaya.glb';
  driverRef: MutableRefObject<AvatarAnimDriver>;
}

function mapDriverToClip(speed: number, grounded: boolean, emote: EmoteId): string {
  if (!grounded) return 'run';
  if (emote === 'sit') return 'sit';
  if (emote === 'wave' || emote === 'follow') return 'wave_goodbye_01';
  if (emote === 'dance' || emote === 'spin') return 'joget';
  if (emote === 'cheer' || emote === 'clue') return 'silat';
  if (emote === 'clap' || emote === 'think') return 'salam';
  if (emote === 'levitate') return 'duduk-bersila';
  if (speed > 7.5) return 'run';
  if (speed > 0.35) return 'walk';
  return 'idle';
}

/**
 * Playable rigged `.glb` avatar wrapper (Batik Traveler / Kebaya Traveler)
 * syncing movement speed, emotes, and deployable Glider Wings to the 11 embedded animations.
 */
export function GlbPlayableAvatar({ model, driverRef }: GlbPlayableAvatarProps) {
  const [clipName, setClipName] = useState('idle');
  const lastClipRef = useRef('idle');
  const rootRef = useRef<THREE.Group>(null);
  const gliderRef = useRef<THREE.Group>(null);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const d = driverRef.current;

    const nextClip = mapDriverToClip(d.speed, d.grounded, d.emote);
    if (nextClip !== lastClipRef.current) {
      lastClipRef.current = nextClip;
      setClipName(nextClip);
    }

    if (rootRef.current) {
      const hoverY =
        d.emote === 'levitate' ? 0.52 + Math.sin(state.clock.elapsedTime * 2.8) * 0.12 : 0;
      rootRef.current.position.y = THREE.MathUtils.lerp(rootRef.current.position.y, hoverY, dt * 10);
    }

    if (gliderRef.current) {
      const targetScale = d.gliding ? 1.0 : 0.0001;
      const next = THREE.MathUtils.lerp(gliderRef.current.scale.x, targetScale, dt * 14);
      gliderRef.current.scale.set(next, next, next);
      gliderRef.current.visible = next > 0.02;
    }
  });

  return (
    <group ref={rootRef} name="playable-glb-avatar">
      <NormalizedGlbModel
        model={model}
        targetHeight={1.82}
        rotation={[0, Math.PI, 0]}
        animationName={clipName}
      />

      {/* Deployable Glider Wings when airborne & gliding */}
      <group ref={gliderRef} position={[0, 1.72, 0.08]} scale={0.0001} visible={false}>
        <mesh position={[-0.82, 0.12, 0]} rotation={[0.12, 0.1, 0.18]}>
          <boxGeometry args={[1.45, 0.06, 0.56]} />
          <meshStandardMaterial
            color="#8cf6ff"
            emissive="#2bd8ff"
            emissiveIntensity={2.0}
            toneMapped={false}
          />
        </mesh>
        <mesh position={[0.82, 0.12, 0]} rotation={[0.12, -0.1, -0.18]}>
          <boxGeometry args={[1.45, 0.06, 0.56]} />
          <meshStandardMaterial
            color="#8cf6ff"
            emissive="#2bd8ff"
            emissiveIntensity={2.0}
            toneMapped={false}
          />
        </mesh>
        <mesh position={[0, 0.02, 0]}>
          <boxGeometry args={[1.9, 0.07, 0.09]} />
          <meshStandardMaterial color="#e6c169" roughness={0.34} metalness={0.72} />
        </mesh>
      </group>
    </group>
  );
}
