import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import { PlayerAvatar, type AvatarAnimDriver } from '../player';
import { sampleWalkableHeight } from '../world/colliders';
import type { RemotePlayerSnapshot } from './types';

function wrapAngleDelta(delta: number): number {
  let a = delta;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

interface RemotePeerAvatarProps {
  peer: RemotePlayerSnapshot;
}

/**
 * Single smoothly interpolated remote player avatar (60 FPS lerp/slerp from ~12 Hz updates)
 * with floating nameplate, active emote bubble, equipped upgrades, and following pet.
 */
function RemotePeerAvatar({ peer }: RemotePeerAvatarProps) {
  const groupRef = useRef<THREE.Group>(null);
  const petRef = useRef<THREE.Group>(null);

  const smoothPos = useRef(new THREE.Vector3(peer.x, peer.y, peer.z));
  const smoothYaw = useRef(peer.yaw);
  const targetRef = useRef(peer);
  targetRef.current = peer;

  const petPos = useRef(new THREE.Vector3(peer.x - 1.4, peer.y, peer.z + 1.2));

  const driverRef = useRef<AvatarAnimDriver>({
    speed: peer.speed,
    grounded: peer.grounded,
    gliding: peer.gliding,
    verticalVel: 0,
    emote: peer.emote,
    emoteTime: 0,
    interactTimer: 0,
    worldX: peer.x,
    worldY: peer.y,
    worldZ: peer.z,
  });

  const petAssets = useMemo(() => {
    const foxFur = new THREE.MeshStandardMaterial({ color: '#e37e42', roughness: 0.78 });
    const foxGlow = new THREE.MeshStandardMaterial({
      color: '#fff1a6',
      emissive: new THREE.Color('#ffbd45'),
      emissiveIntensity: 2.1,
      toneMapped: false,
    });
    const wispCore = new THREE.MeshStandardMaterial({
      color: '#b5f8ff',
      emissive: new THREE.Color('#42deff'),
      emissiveIntensity: 2.3,
      toneMapped: false,
    });
    const brass = new THREE.MeshStandardMaterial({ color: '#e5bf66', roughness: 0.3, metalness: 0.82 });
    return { foxFur, foxGlow, wispCore, brass };
  }, []);

  useEffect(() => {
    return () => {
      Object.values(petAssets).forEach((m) => m.dispose());
    };
  }, [petAssets]);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const t = state.clock.elapsedTime;
    const target = targetRef.current;

    // 60 FPS smooth exponential position & rotation interpolation
    const alpha = 1 - Math.exp(-12.5 * dt);
    const prevX = smoothPos.current.x;
    const prevZ = smoothPos.current.z;

    const jumpDist = Math.hypot(target.x - prevX, target.z - prevZ);
    if (jumpDist > 18) {
      smoothPos.current.set(target.x, target.y, target.z);
    } else {
      smoothPos.current.x += (target.x - smoothPos.current.x) * alpha;
      smoothPos.current.y += (target.y - smoothPos.current.y) * alpha;
      smoothPos.current.z += (target.z - smoothPos.current.z) * alpha;
    }

    smoothYaw.current += wrapAngleDelta(target.yaw - smoothYaw.current) * alpha;

    if (groupRef.current) {
      groupRef.current.position.copy(smoothPos.current);
      groupRef.current.rotation.y = smoothYaw.current;
    }

    const derivedSpeed = Math.hypot(smoothPos.current.x - prevX, smoothPos.current.z - prevZ) / Math.max(dt, 0.001);
    const d = driverRef.current;
    d.speed = THREE.MathUtils.lerp(d.speed, Math.max(target.speed, derivedSpeed * 0.85), dt * 10);
    d.grounded = target.grounded;
    d.gliding = target.gliding;
    d.emote = target.emote;
    d.emoteTime = target.emote !== 'none' ? d.emoteTime + dt : 0;
    d.worldX = smoothPos.current.x;
    d.worldY = smoothPos.current.y;
    d.worldZ = smoothPos.current.z;

    // Smooth remote pet steering
    if (target.equippedPet !== 'none' && petRef.current) {
      const tx = smoothPos.current.x - Math.cos(smoothYaw.current) * 1.65;
      const tz = smoothPos.current.z + Math.sin(smoothYaw.current) * 1.65;
      const pAlpha = 1 - Math.exp(-5.5 * dt);
      petPos.current.x += (tx - petPos.current.x) * pAlpha;
      petPos.current.z += (tz - petPos.current.z) * pAlpha;

      if (target.equippedPet === 'pet-lumi-fox') {
        const gy = sampleWalkableHeight(petPos.current.x, petPos.current.z).y;
        petPos.current.y = THREE.MathUtils.lerp(petPos.current.y, gy, dt * 10);
        petRef.current.position.copy(petPos.current);
        petRef.current.rotation.y = smoothYaw.current;
      } else {
        petPos.current.y = THREE.MathUtils.lerp(
          petPos.current.y,
          smoothPos.current.y + 1.65 + Math.sin(t * 3.1) * 0.14,
          dt * 7,
        );
        petRef.current.position.copy(petPos.current);
        petRef.current.rotation.y += dt * 1.5;
      }
    }
  });

  const showBubble =
    Boolean(peer.emoteBubble) &&
    Boolean(peer.emoteTimestamp) &&
    Date.now() - (peer.emoteTimestamp ?? 0) < 4600;

  return (
    <>
      <group ref={groupRef} name={`remote-player-${peer.id}`} position={[peer.x, peer.y, peer.z]}>
        <PlayerAvatar
          customization={peer.customization}
          capeStyle={peer.capeStyle}
          hasSprintBoots={peer.hasSprintBoots}
          driverRef={driverRef}
        />

        {/* Floating Nameplate & Active Emote / Chat Bubble */}
        <Html position={[0, 2.38, 0]} center distanceFactor={14} zIndexRange={[10, 0]}>
          <div className="remote-overhead-stack">
            {showBubble && <div className="remote-emote-bubble">{peer.emoteBubble}</div>}
            <div className="remote-nameplate">
              <span className="remote-lvl">Lv.{peer.level}</span>
              <span>{peer.displayName}</span>
            </div>
          </div>
        </Html>
      </group>

      {peer.equippedPet !== 'none' && (
        <group ref={petRef} position={[peer.x - 1.4, peer.y + 0.4, peer.z + 1.2]}>
          {peer.equippedPet === 'pet-lumi-fox' ? (
            <group>
              <mesh position={[0, 0.34, 0]} rotation={[Math.PI / 2, 0, 0]} material={petAssets.foxFur} castShadow>
                <capsuleGeometry args={[0.17, 0.36, 6, 10]} />
              </mesh>
              <mesh position={[0, 0.52, 0.26]} material={petAssets.foxFur} castShadow>
                <sphereGeometry args={[0.16, 10, 10]} />
              </mesh>
              <mesh position={[0, 0.58, -0.46]} material={petAssets.foxGlow}>
                <octahedronGeometry args={[0.1, 0]} />
              </mesh>
            </group>
          ) : (
            <group>
              <mesh material={petAssets.wispCore}>
                <icosahedronGeometry args={[0.19, 1]} />
              </mesh>
              <mesh rotation={[Math.PI / 3, 0, 0]} material={petAssets.brass}>
                <torusGeometry args={[0.32, 0.024, 6, 18]} />
              </mesh>
            </group>
          )}
        </group>
      )}
    </>
  );
}

export interface RemotePlayersProps {
  peers: RemotePlayerSnapshot[];
}

export function RemotePlayers({ peers }: RemotePlayersProps) {
  return (
    <group name="remote-players">
      {peers.map((peer) => (
        <RemotePeerAvatar key={peer.id} peer={peer} />
      ))}
    </group>
  );
}
