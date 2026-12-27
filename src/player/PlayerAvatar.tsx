import { useEffect, useMemo, useRef, type MutableRefObject } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import type { AvatarCustomization, EmoteId } from './avatarTypes';
import { GlbPlayableAvatar } from './GlbPlayableAvatar';

export interface AvatarAnimDriver {
  speed: number;
  grounded: boolean;
  gliding: boolean;
  verticalVel: number;
  emote: EmoteId;
  emoteTime: number;
  interactTimer: number;
  worldX: number;
  worldY: number;
  worldZ: number;
}

export interface PlayerAvatarProps {
  customization: AvatarCustomization;
  capeStyle?: 'classic' | 'celestial' | 'emerald';
  hasSprintBoots?: boolean;
  driverRef: MutableRefObject<AvatarAnimDriver>;
}

/**
 * Renders either the customizable stylized Skyfarer avatar or a rigged Malaysian `.glb`
 * traveler (`lelaki-batik.glb` / `wanita-kebaya.glb`) with live synced animations.
 */
export function PlayerAvatar(props: PlayerAvatarProps) {
  const style = props.customization.modelStyle ?? 'stylized';
  if (style === 'batik' || style === 'kebaya') {
    return (
      <GlbPlayableAvatar
        model={style === 'batik' ? 'lelaki-batik.glb' : 'wanita-kebaya.glb'}
        driverRef={props.driverRef}
      />
    );
  }
  return <StylizedPlayerAvatar {...props} />;
}

function StylizedPlayerAvatar({
  customization,
  capeStyle = 'classic',
  hasSprintBoots = false,
  driverRef,
}: PlayerAvatarProps) {
  const rootBodyRef = useRef<THREE.Group>(null);
  const headRef = useRef<THREE.Group>(null);
  const leftArmRef = useRef<THREE.Group>(null);
  const rightArmRef = useRef<THREE.Group>(null);
  const leftLegRef = useRef<THREE.Group>(null);
  const rightLegRef = useRef<THREE.Group>(null);
  const capeSeg1Ref = useRef<THREE.Group>(null);
  const capeSeg2Ref = useRef<THREE.Group>(null);
  const gliderGroupRef = useRef<THREE.Group>(null);

  const stridePhase = useRef(0);

  const materials = useMemo(() => {
    const outfit = new THREE.MeshStandardMaterial({
      color: customization.outfitColor,
      roughness: 0.72,
      metalness: 0.04,
    });
    const cape = new THREE.MeshStandardMaterial({
      color: customization.capeColor,
      roughness: 0.76,
      metalness: 0.03,
      side: THREE.DoubleSide,
    });
    const skin = new THREE.MeshStandardMaterial({
      color: customization.skinTone,
      roughness: 0.68,
      metalness: 0.02,
    });
    const darkLeather = new THREE.MeshStandardMaterial({
      color: '#3c2e28',
      roughness: 0.78,
      metalness: 0.08,
    });
    const trimGold = new THREE.MeshStandardMaterial({
      color: '#e6c169',
      roughness: 0.34,
      metalness: 0.72,
    });
    const hair = new THREE.MeshStandardMaterial({
      color: '#2e2736',
      roughness: 0.82,
    });
    const eye = new THREE.MeshStandardMaterial({
      color: '#1b1d26',
      roughness: 0.2,
    });
    const straw = new THREE.MeshStandardMaterial({
      color: '#e8c97d',
      roughness: 0.86,
    });
    const crownGlow = new THREE.MeshStandardMaterial({
      color: '#8cf6ff',
      emissive: new THREE.Color('#2bd8ff'),
      emissiveIntensity: 2.0,
      toneMapped: false,
    });
    return {
      outfit,
      cape,
      skin,
      darkLeather,
      trimGold,
      hair,
      eye,
      straw,
      crownGlow,
    };
  }, []);

  // Update dynamic colors when customization changes without rebuilding materials
  useEffect(() => {
    materials.outfit.color.set(customization.outfitColor);
    materials.cape.color.set(customization.capeColor);
    materials.skin.color.set(customization.skinTone);
  }, [customization, materials]);

  useEffect(() => {
    return () => {
      materials.outfit.dispose();
      materials.cape.dispose();
      materials.skin.dispose();
      materials.darkLeather.dispose();
      materials.trimGold.dispose();
      materials.hair.dispose();
      materials.eye.dispose();
      materials.straw.dispose();
      materials.crownGlow.dispose();
    };
  }, [materials]);

  useFrame((state, delta) => {
    const d = driverRef.current;
    const t = state.clock.elapsedTime;
    const dt = Math.min(delta, 0.05);

    const speedNorm = THREE.MathUtils.clamp(d.speed / 8.5, 0, 1.3);
    const isMoving = d.speed > 0.2;

    if (isMoving && d.grounded) {
      stridePhase.current += dt * (4.2 + d.speed * 1.15);
    } else {
      stridePhase.current += dt * 1.4;
    }

    const s = stridePhase.current;
    const swing = isMoving && d.grounded ? Math.sin(s) * (0.45 + speedNorm * 0.42) : 0;
    const bounce = isMoving && d.grounded ? Math.abs(Math.sin(s)) * (0.05 + speedNorm * 0.07) : Math.sin(t * 2.2) * 0.02;

    // Body root posture
    if (rootBodyRef.current) {
      let targetY = bounce;
      let targetTiltX = isMoving ? speedNorm * 0.14 : 0;
      let targetSpinY = 0;

      if (!d.grounded) {
        targetY = d.gliding ? 0.14 : 0.08;
        targetTiltX = d.gliding
          ? 0.24
          : THREE.MathUtils.clamp(-d.verticalVel * 0.025, -0.22, 0.25);
      } else if (d.emote === 'levitate') {
        targetY = 0.52 + Math.sin(t * 2.8) * 0.12;
        targetSpinY = t * 0.55;
      } else if (d.emote === 'sit') {
        targetY = -0.28;
        targetTiltX = -0.06;
      } else if (d.emote === 'dance') {
        targetY = Math.abs(Math.sin(t * 7.5)) * 0.16;
        targetSpinY = Math.sin(t * 3.8) * 0.32;
      } else if (d.emote === 'spin') {
        targetSpinY = d.emoteTime * Math.PI * 3.2;
        targetY = Math.sin(Math.min(d.emoteTime, 1) * Math.PI) * 0.24;
      } else if (d.emote === 'cheer' || d.emote === 'clue') {
        targetY = Math.abs(Math.sin(t * 8.5)) * 0.18;
      }

      rootBodyRef.current.position.y = THREE.MathUtils.lerp(rootBodyRef.current.position.y, targetY, dt * 14);
      rootBodyRef.current.rotation.x = THREE.MathUtils.lerp(rootBodyRef.current.rotation.x, targetTiltX, dt * 10);
      rootBodyRef.current.rotation.y =
        d.emote === 'spin' || d.emote === 'levitate'
          ? targetSpinY
          : THREE.MathUtils.lerp(rootBodyRef.current.rotation.y, targetSpinY, dt * 10);
    }

    // Glider Wings unfurl smoothly while gliding
    if (gliderGroupRef.current) {
      const targetScale = d.gliding ? 1.0 : 0.0001;
      const cur = gliderGroupRef.current.scale.x;
      const next = THREE.MathUtils.lerp(cur, targetScale, dt * 14);
      gliderGroupRef.current.scale.set(next, next, next);
      gliderGroupRef.current.visible = next > 0.02;
    }

    // Articulated Legs
    if (leftLegRef.current && rightLegRef.current) {
      const targetLeftX = !d.grounded
        ? -0.35
        : d.emote === 'sit'
          ? -1.25
          : d.emote === 'levitate'
            ? -0.22
            : swing;
      const targetRightX = !d.grounded
        ? 0.42
        : d.emote === 'sit'
          ? -1.25
          : d.emote === 'levitate'
            ? 0.22
            : -swing;
      leftLegRef.current.rotation.x = THREE.MathUtils.lerp(leftLegRef.current.rotation.x, targetLeftX, dt * 14);
      rightLegRef.current.rotation.x = THREE.MathUtils.lerp(rightLegRef.current.rotation.x, targetRightX, dt * 14);
    }

    // Articulated Arms (locomotion + interact reach + full social emote set)
    if (leftArmRef.current && rightArmRef.current) {
      let lX = -swing * 0.85;
      let rX = swing * 0.85;
      let lZ = 0.12;
      let rZ = -0.12;

      if (d.gliding) {
        lX = -2.2;
        rX = -2.2;
        lZ = 0.65;
        rZ = -0.65;
      } else if (!d.grounded) {
        lX = -0.45;
        rX = -0.45;
        lZ = 0.55;
        rZ = -0.55;
      } else if (d.interactTimer > 0) {
        rX = -1.15;
        rZ = -0.25;
      } else if (d.emote === 'levitate') {
        lX = -0.35;
        rX = -0.35;
        lZ = 0.85 + Math.sin(t * 2.5) * 0.08;
        rZ = -0.85 - Math.sin(t * 2.5) * 0.08;
      } else if (d.emote === 'wave' || d.emote === 'follow') {
        rX = -2.55;
        rZ = -0.35 + Math.sin(t * 11.0) * 0.35;
      } else if (d.emote === 'clap') {
        lX = -1.35;
        rX = -1.35;
        const clapOsc = Math.abs(Math.sin(t * 12.0));
        lZ = -0.38 + clapOsc * 0.34;
        rZ = 0.38 - clapOsc * 0.34;
      } else if (d.emote === 'think') {
        rX = -1.95;
        rZ = 0.25;
        lX = -0.55;
        lZ = -0.2;
      } else if (d.emote === 'sit') {
        lX = -0.65;
        rX = -0.65;
        lZ = 0.22;
        rZ = -0.22;
      } else if (d.emote === 'cheer' || d.emote === 'clue') {
        lX = -2.7;
        rX = -2.7;
        lZ = 0.28 + Math.sin(t * 9.0) * 0.16;
        rZ = -0.28 - Math.sin(t * 9.0) * 0.16;
      } else if (d.emote === 'dance') {
        lX = Math.sin(t * 7.5) * 0.9 - 0.8;
        rX = -Math.sin(t * 7.5) * 0.9 - 0.8;
        lZ = 0.45;
        rZ = -0.45;
      }

      leftArmRef.current.rotation.x = THREE.MathUtils.lerp(leftArmRef.current.rotation.x, lX, dt * 13);
      rightArmRef.current.rotation.x = THREE.MathUtils.lerp(rightArmRef.current.rotation.x, rX, dt * 13);
      leftArmRef.current.rotation.z = THREE.MathUtils.lerp(leftArmRef.current.rotation.z, lZ, dt * 13);
      rightArmRef.current.rotation.z = THREE.MathUtils.lerp(rightArmRef.current.rotation.z, rZ, dt * 13);
    }

    // Head subtle look & breathing bob
    if (headRef.current) {
      headRef.current.rotation.y = Math.sin(t * 0.9) * (isMoving ? 0.04 : 0.12);
      headRef.current.rotation.x = !d.grounded ? -0.12 : Math.sin(t * 2.2) * 0.03;
    }

    // Physics-swaying 2-segment Cape / Scarf
    if (capeSeg1Ref.current && capeSeg2Ref.current) {
      const windWave = Math.sin(t * 3.8 + d.worldX * 0.3) * 0.12;
      const runBillow = 0.22 + speedNorm * 0.62 + (!d.grounded ? 0.35 : 0);
      capeSeg1Ref.current.rotation.x = THREE.MathUtils.lerp(
        capeSeg1Ref.current.rotation.x,
        runBillow + windWave,
        dt * 9,
      );
      capeSeg2Ref.current.rotation.x = THREE.MathUtils.lerp(
        capeSeg2Ref.current.rotation.x,
        0.18 + speedNorm * 0.38 + Math.sin(t * 5.2 - 0.9) * (0.14 + speedNorm * 0.14),
        dt * 11,
      );
    }
  });

  return (
    <group ref={rootBodyRef} name="stylized-player-avatar">
        {/* ================== TORSO & TUNIC ================== */}
        <mesh position={[0, 0.98, 0]} material={materials.outfit} castShadow receiveShadow>
          <capsuleGeometry args={[0.25, 0.42, 8, 14]} />
        </mesh>
        {/* Flared tunic skirt */}
        <mesh position={[0, 0.72, 0]} material={materials.outfit} castShadow receiveShadow>
          <cylinderGeometry args={[0.23, 0.32, 0.34, 12]} />
        </mesh>
        {/* Leather belt & golden clasp */}
        <mesh position={[0, 0.84, 0]} material={materials.darkLeather} castShadow>
          <cylinderGeometry args={[0.265, 0.275, 0.09, 12]} />
        </mesh>
        <mesh position={[0, 0.84, -0.26]} material={materials.trimGold}>
          <boxGeometry args={[0.12, 0.1, 0.05]} />
        </mesh>
        {/* Cozy neck scarf collar */}
        <mesh position={[0, 1.32, 0]} rotation={[Math.PI / 2, 0, 0]} material={materials.cape} castShadow>
          <torusGeometry args={[0.21, 0.075, 8, 16]} />
        </mesh>

        {/* ================== DEPLOYABLE GLIDER WINGS ================== */}
        <group ref={gliderGroupRef} position={[0, 1.68, 0.08]} scale={0.0001} visible={false}>
          <mesh position={[-0.82, 0.12, 0]} rotation={[0.12, 0.1, 0.18]} material={materials.crownGlow}>
            <boxGeometry args={[1.45, 0.06, 0.56]} />
          </mesh>
          <mesh position={[0.82, 0.12, 0]} rotation={[0.12, -0.1, -0.18]} material={materials.crownGlow}>
            <boxGeometry args={[1.45, 0.06, 0.56]} />
          </mesh>
          <mesh position={[0, 0.02, 0]} material={materials.trimGold}>
            <boxGeometry args={[1.9, 0.07, 0.09]} />
          </mesh>
        </group>

        {/* ================== MULTI-SEGMENT PHYSICS CAPE ================== */}
        <group ref={capeSeg1Ref} position={[0, 1.3, 0.18]}>
          <mesh position={[0, -0.26, 0.04]} material={materials.cape} castShadow>
            <boxGeometry args={[0.52, 0.52, 0.045]} />
          </mesh>
          <group ref={capeSeg2Ref} position={[0, -0.5, 0.04]}>
            <mesh position={[0, -0.24, 0]} material={materials.cape} castShadow>
              <boxGeometry args={[0.62, 0.48, 0.038]} />
            </mesh>
            {/* Cape Style Accent Trim */}
            <mesh
              position={[0, -0.47, 0]}
              material={capeStyle === 'celestial' ? materials.crownGlow : materials.trimGold}
            >
              <boxGeometry args={[0.64, capeStyle === 'emerald' ? 0.08 : 0.055, 0.045]} />
            </mesh>
            {capeStyle === 'celestial' && (
              <mesh position={[0, -0.2, 0.03]} material={materials.crownGlow}>
                <octahedronGeometry args={[0.075, 0]} />
              </mesh>
            )}
          </group>
        </group>

        {/* ================== HEAD, EYES, HAIR & HAT ================== */}
        <group ref={headRef} position={[0, 1.56, 0]}>
          <mesh material={materials.skin} castShadow receiveShadow>
            <sphereGeometry args={[0.24, 16, 14]} />
          </mesh>
          {/* Stylized Hair Cap */}
          <mesh position={[0, 0.05, 0.03]} material={materials.hair} castShadow>
            <sphereGeometry args={[0.248, 14, 12, 0, Math.PI * 2, 0, Math.PI * 0.62]} />
          </mesh>
          {/* Expressive Eyes (facing -Z forward) */}
          <mesh position={[-0.085, 0.02, -0.215]} material={materials.eye}>
            <sphereGeometry args={[0.032, 8, 8]} />
          </mesh>
          <mesh position={[0.085, 0.02, -0.215]} material={materials.eye}>
            <sphereGeometry args={[0.032, 8, 8]} />
          </mesh>

          {/* Customizable Hats */}
          {customization.hat === 'explorer' && (
            <group position={[0, 0.17, 0]}>
              <mesh material={materials.cape} castShadow>
                <cylinderGeometry args={[0.21, 0.25, 0.16, 12]} />
              </mesh>
              <mesh position={[0, -0.05, -0.04]} material={materials.darkLeather} castShadow>
                <cylinderGeometry args={[0.34, 0.36, 0.04, 14]} />
              </mesh>
              <mesh position={[0.2, 0.06, 0.02]} rotation={[0, 0, -0.35]} material={materials.trimGold}>
                <coneGeometry args={[0.045, 0.22, 6]} />
              </mesh>
            </group>
          )}

          {customization.hat === 'wizard' && (
            <group position={[0, 0.16, 0]}>
              <mesh position={[0, -0.02, 0]} material={materials.outfit} castShadow>
                <cylinderGeometry args={[0.42, 0.44, 0.04, 16]} />
              </mesh>
              <mesh position={[0, 0.26, 0.04]} rotation={[0.18, 0, 0]} material={materials.outfit} castShadow>
                <coneGeometry args={[0.24, 0.58, 12]} />
              </mesh>
              <mesh position={[0, 0.03, 0]} material={materials.trimGold}>
                <cylinderGeometry args={[0.23, 0.24, 0.06, 12]} />
              </mesh>
            </group>
          )}

          {customization.hat === 'crown' && (
            <group position={[0, 0.2, 0]}>
              <mesh rotation={[Math.PI / 2, 0, 0]} material={materials.trimGold} castShadow>
                <torusGeometry args={[0.2, 0.032, 8, 18]} />
              </mesh>
              <mesh position={[0, 0.08, -0.19]} material={materials.crownGlow}>
                <octahedronGeometry args={[0.085, 0]} />
              </mesh>
            </group>
          )}

          {customization.hat === 'sunhat' && (
            <group position={[0, 0.16, 0]}>
              <mesh position={[0, -0.02, 0]} material={materials.straw} castShadow>
                <cylinderGeometry args={[0.44, 0.48, 0.045, 16]} />
              </mesh>
              <mesh position={[0, 0.08, 0]} material={materials.straw} castShadow>
                <cylinderGeometry args={[0.2, 0.25, 0.18, 14]} />
              </mesh>
              <mesh position={[0, 0.02, 0]} material={materials.cape}>
                <cylinderGeometry args={[0.255, 0.255, 0.055, 14]} />
              </mesh>
            </group>
          )}
        </group>

        {/* ================== ARTICULATED ARMS ================== */}
        <group ref={leftArmRef} position={[-0.33, 1.24, 0]}>
          <mesh position={[0, -0.22, 0]} material={materials.outfit} castShadow>
            <capsuleGeometry args={[0.085, 0.28, 6, 10]} />
          </mesh>
          <mesh position={[0, -0.44, 0]} material={materials.skin} castShadow>
            <sphereGeometry args={[0.075, 10, 10]} />
          </mesh>
        </group>

        <group ref={rightArmRef} position={[0.33, 1.24, 0]}>
          <mesh position={[0, -0.22, 0]} material={materials.outfit} castShadow>
            <capsuleGeometry args={[0.085, 0.28, 6, 10]} />
          </mesh>
          <mesh position={[0, -0.44, 0]} material={materials.skin} castShadow>
            <sphereGeometry args={[0.075, 10, 10]} />
          </mesh>
        </group>

        {/* ================== ARTICULATED LEGS & BOOTS ================== */}
        <group ref={leftLegRef} position={[-0.13, 0.56, 0]}>
          <mesh position={[0, -0.24, 0]} material={materials.darkLeather} castShadow>
            <capsuleGeometry args={[0.09, 0.28, 6, 10]} />
          </mesh>
          <mesh position={[0, -0.48, -0.04]} material={materials.darkLeather} castShadow>
            <boxGeometry args={[0.16, 0.14, 0.24]} />
          </mesh>
          {hasSprintBoots && (
            <mesh position={[0, -0.39, 0]} material={materials.trimGold}>
              <cylinderGeometry args={[0.105, 0.105, 0.07, 10]} />
            </mesh>
          )}
        </group>

        <group ref={rightLegRef} position={[0.13, 0.56, 0]}>
          <mesh position={[0, -0.24, 0]} material={materials.darkLeather} castShadow>
            <capsuleGeometry args={[0.09, 0.28, 6, 10]} />
          </mesh>
          <mesh position={[0, -0.48, -0.04]} material={materials.darkLeather} castShadow>
            <boxGeometry args={[0.16, 0.14, 0.24]} />
          </mesh>
          {hasSprintBoots && (
            <mesh position={[0, -0.39, 0]} material={materials.trimGold}>
              <cylinderGeometry args={[0.105, 0.105, 0.07, 10]} />
            </mesh>
          )}
        </group>
      </group>
  );
}
