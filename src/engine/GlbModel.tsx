import { useEffect, useRef, useState, type ReactNode } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { loadNormalizedModel, type LoadedAsset } from './assetLoader';

export interface NormalizedGlbModelProps {
  /** Filename inside /public/models/, e.g. 'pokok-kelapa.glb' */
  model: string;
  /** Target world height in meters (feet grounded automatically at y = 0). */
  targetHeight?: number;
  position?: [number, number, number];
  rotation?: [number, number, number];
  scale?: number | [number, number, number];
  /** Optional animation clip name (or substring) to play & crossfade smoothly. */
  animationName?: string;
  animationSpeed?: number;
  /** Optional fallback geometry shown while loading or if asset fails to fetch. */
  fallback?: ReactNode;
}

/**
 * Drop-in R3F component powered by `src/engine/assetLoader.ts`.
 * Automatically loads, clones, normalizes height, sets shadows, grounds feet at y = 0,
 * plays & crossfades embedded glTF skeletal animations, and disposes cleanly on unmount.
 */
export function NormalizedGlbModel({
  model,
  targetHeight,
  position,
  rotation,
  scale = 1,
  animationName,
  animationSpeed = 1,
  fallback = null,
}: NormalizedGlbModelProps) {
  const [asset, setAsset] = useState<LoadedAsset | null>(null);
  const mixerRef = useRef<THREE.AnimationMixer | null>(null);
  const currentActionRef = useRef<THREE.AnimationAction | null>(null);

  useEffect(() => {
    let cancelled = false;
    let loaded: LoadedAsset | null = null;

    loadNormalizedModel(model, { targetHeight })
      .then((res) => {
        if (cancelled) {
          res.dispose();
          return;
        }
        loaded = res;
        if (res.animations.length > 0) {
          mixerRef.current = new THREE.AnimationMixer(res.scene);
        } else {
          mixerRef.current = null;
        }
        currentActionRef.current = null;
        setAsset(res);
      })
      .catch(() => {
        if (!cancelled) setAsset(null);
      });

    return () => {
      cancelled = true;
      currentActionRef.current?.stop();
      currentActionRef.current = null;
      mixerRef.current?.stopAllAction();
      mixerRef.current = null;
      loaded?.dispose();
    };
  }, [model, targetHeight]);

  // Switch & crossfade animation clips whenever `animationName` changes
  useEffect(() => {
    if (!asset || !mixerRef.current || asset.animations.length === 0) return;

    const mixer = mixerRef.current;
    const requested = animationName?.toLowerCase();
    let clip: THREE.AnimationClip | undefined;

    if (requested) {
      clip =
        asset.animations.find((c) => c.name.toLowerCase() === requested) ??
        asset.animations.find((c) => c.name.toLowerCase().includes(requested));
    }
    if (!clip) {
      clip =
        asset.animations.find((c) => c.name.toLowerCase().includes('idle')) ??
        asset.animations[0];
    }

    if (!clip) return;
    const nextAction = mixer.clipAction(clip);
    nextAction.timeScale = animationSpeed;

    if (currentActionRef.current && currentActionRef.current !== nextAction) {
      nextAction.reset().fadeIn(0.24).play();
      currentActionRef.current.fadeOut(0.24);
    } else {
      nextAction.reset().play();
    }
    currentActionRef.current = nextAction;
  }, [asset, animationName, animationSpeed]);

  useFrame((_, delta) => {
    if (mixerRef.current) {
      mixerRef.current.update(Math.min(delta, 0.05));
    }
  });

  if (!asset) {
    return fallback ? (
      <group position={position} rotation={rotation} scale={scale}>
        {fallback}
      </group>
    ) : null;
  }

  return (
    <group position={position} rotation={rotation} scale={scale}>
      <primitive object={asset.scene} />
    </group>
  );
}
