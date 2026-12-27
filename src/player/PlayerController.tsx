import { useEffect, useMemo, useRef, type MutableRefObject } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { createEmptyInputState, playerInput } from './input';
import { PlayerAvatar, type AvatarAnimDriver } from './PlayerAvatar';
import type { AvatarCustomization, EmoteId, PlayerTelemetry } from './avatarTypes';
import type { CapeStyleId, UpgradeId } from '../economy';
import {
  GRAPPLE_ANCHORS,
  LANDMARKS,
  resolveWorldCollisions,
  sampleWalkableHeight,
  type GrappleAnchor,
  type WorldInteractable,
} from '../world';

export interface PlayerControllerProps {
  customization: AvatarCustomization;
  capeStyle: CapeStyleId;
  unlockedUpgrades: UpgradeId[];
  interactables: WorldInteractable[];
  activeEmote: EmoteId;
  onClearEmote: () => void;
  onNearestInteractableChange: (item: WorldInteractable | null) => void;
  onNearestGrappleChange?: (anchor: GrappleAnchor | null) => void;
  onTriggerInteract: (item: WorldInteractable) => void;
  onNetworkTick?: (state: {
    x: number;
    y: number;
    z: number;
    yaw: number;
    speed: number;
    grounded: boolean;
    gliding: boolean;
  }) => void;
  telemetryRef: MutableRefObject<PlayerTelemetry>;
  modalOpen: boolean;
}

const INPUT_SCRATCH = createEmptyInputState();
const POS_NEXT = new THREE.Vector3();
const CAM_TARGET = new THREE.Vector3();
const CAM_DESIRED = new THREE.Vector3();
const CAM_MID = new THREE.Vector3();
const TRAIL_COUNT = 20;
const TRAIL_DUMMY = new THREE.Object3D();

function wrapAngleDelta(delta: number): number {
  let a = delta;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

/**
 * Smooth third-person character controller + spring-damped anti-clip orbit camera:
 * - Spawns directly inside Nexus Square facing the fountain & northern Observatory
 * - Supports Exploration Upgrades: Glider Wings, Windstride Sprint Boots, Grappling Lantern
 * - Collides cleanly against terrain height, walkable bridges/pier, buildings, rocks, trees, and water
 */
export function PlayerController({
  customization,
  capeStyle,
  unlockedUpgrades,
  interactables,
  activeEmote,
  onClearEmote,
  onNearestInteractableChange,
  onNearestGrappleChange,
  onTriggerInteract,
  onNetworkTick,
  telemetryRef,
  modalOpen,
}: PlayerControllerProps) {
  const { camera } = useThree();
  const playerGroupRef = useRef<THREE.Group>(null);
  const trailRef = useRef<THREE.InstancedMesh>(null);
  const netTickTimerRef = useRef(0);

  const hasGlider = unlockedUpgrades.includes('glider-wings');
  const hasSprintBoots = unlockedUpgrades.includes('sprint-boots');
  const hasGrapple = unlockedUpgrades.includes('grappling-lantern');

  // Physics & movement state
  const positionRef = useRef(new THREE.Vector3(0, LANDMARKS.nexusPlaza.y, 11.2));
  const velocityRef = useRef(new THREE.Vector3(0, 0, 0));
  const facingYawRef = useRef(0);
  const groundedRef = useRef(true);
  const coyoteTimerRef = useRef(0);
  const prevJumpRef = useRef(false);
  const prevInteractRef = useRef(false);
  const prevGrappleRef = useRef(false);

  // Grapple flight state
  const grappleTargetRef = useRef<THREE.Vector3 | null>(null);
  const nearestGrappleIdRef = useRef<string | null>(null);
  const nearestGrappleObjRef = useRef<GrappleAnchor | null>(null);

  // Spring-damped orbit camera state
  const targetCamYawRef = useRef(0);
  const targetCamPitchRef = useRef(0.32);
  const targetCamDistRef = useRef(7.6);
  const camYawRef = useRef(0);
  const camPitchRef = useRef(0.32);
  const camDistRef = useRef(7.6);
  const camPosRef = useRef(new THREE.Vector3(0, LANDMARKS.nexusPlaza.y + 4.4, 18.6));

  // Emote & interaction tracking
  const emoteTimeRef = useRef(0);
  const prevEmoteRef = useRef<EmoteId>('none');
  const nearestIdRef = useRef<string | null>(null);
  const nearestObjRef = useRef<WorldInteractable | null>(null);

  const animDriverRef = useRef<AvatarAnimDriver>({
    speed: 0,
    grounded: true,
    gliding: false,
    verticalVel: 0,
    emote: 'none',
    emoteTime: 0,
    interactTimer: 0,
    worldX: 0,
    worldY: LANDMARKS.nexusPlaza.y,
    worldZ: 11.2,
  });

  // World-space trail ring buffer
  const trailHistory = useRef<Array<{ x: number; y: number; z: number; life: number }>>(
    Array.from({ length: TRAIL_COUNT }, () => ({ x: 0, y: -100, z: 0, life: 0 })),
  );
  const trailCursor = useRef(0);
  const trailSpawnTimer = useRef(0);

  const trailAssets = useMemo(() => {
    const geom = new THREE.OctahedronGeometry(0.11, 0);
    const mat = new THREE.MeshStandardMaterial({
      color: '#fff3b0',
      emissive: new THREE.Color('#ffc94d'),
      emissiveIntensity: 1.95,
      transparent: true,
      opacity: 0.85,
      toneMapped: false,
    });
    return { geom, mat };
  }, []);

  useEffect(() => {
    if (customization.trail === 'stardust') {
      trailAssets.mat.color.set('#fff3b0');
      trailAssets.mat.emissive.set('#ffc94d');
    } else if (customization.trail === 'petals') {
      trailAssets.mat.color.set('#ffc4d8');
      trailAssets.mat.emissive.set('#ff6ea6');
    } else if (customization.trail === 'aqua') {
      trailAssets.mat.color.set('#a8f7ff');
      trailAssets.mat.emissive.set('#2bd6ff');
    }
  }, [customization.trail, trailAssets]);

  useEffect(() => {
    return () => {
      trailAssets.geom.dispose();
      trailAssets.mat.dispose();
    };
  }, [trailAssets]);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const t = state.clock.elapsedTime;
    const input = playerInput.sample(INPUT_SCRATCH);

    // 1. Update orbit camera target angles & zoom
    if (!modalOpen) {
      targetCamYawRef.current -= input.lookDeltaX * 0.0058;
      targetCamPitchRef.current = THREE.MathUtils.clamp(
        targetCamPitchRef.current + input.lookDeltaY * 0.0046,
        -0.12,
        1.12,
      );
      targetCamDistRef.current = THREE.MathUtils.clamp(
        targetCamDistRef.current + input.zoomDelta,
        4.6,
        14.0,
      );
    }

    const camSpring = 1 - Math.exp(-12 * dt);
    camYawRef.current += (targetCamYawRef.current - camYawRef.current) * camSpring;
    camPitchRef.current += (targetCamPitchRef.current - camPitchRef.current) * camSpring;
    camDistRef.current += (targetCamDistRef.current - camDistRef.current) * camSpring;

    // 2. Character movement, upgrades (Glider / Sprint Boots / Grappling Lantern)
    const pos = positionRef.current;
    const vel = velocityRef.current;

    const moveX = modalOpen ? 0 : input.moveX;
    const moveY = modalOpen ? 0 : input.moveY;
    const moveMag = Math.hypot(moveX, moveY);

    if (moveMag > 0.08 && activeEmote !== 'none') {
      onClearEmote();
    }

    // Nearest Grapple Anchor check
    let closestAnchor: GrappleAnchor | null = null;
    if (hasGrapple) {
      let bestDistSq = 24 * 24;
      for (let i = 0; i < GRAPPLE_ANCHORS.length; i++) {
        const a = GRAPPLE_ANCHORS[i];
        const dx = pos.x - a.x;
        const dy = pos.y - a.y;
        const dz = pos.z - a.z;
        const dSq = dx * dx + dy * dy + dz * dz;
        if (dSq < bestDistSq && dSq > 4.5) {
          bestDistSq = dSq;
          closestAnchor = a;
        }
      }
    }
    const nextAnchorId = closestAnchor ? closestAnchor.id : null;
    if (nextAnchorId !== nearestGrappleIdRef.current) {
      nearestGrappleIdRef.current = nextAnchorId;
      nearestGrappleObjRef.current = closestAnchor;
      onNearestGrappleChange?.(closestAnchor);
    }

    const grappleJustPressed = !modalOpen && hasGrapple && input.grapplePressed && !prevGrappleRef.current;
    prevGrappleRef.current = input.grapplePressed;
    if (grappleJustPressed && nearestGrappleObjRef.current) {
      const a = nearestGrappleObjRef.current;
      grappleTargetRef.current = new THREE.Vector3(a.x, a.y + 0.5, a.z);
      groundedRef.current = false;
      vel.set(0, 4, 0);
    }

    let isGliding = false;

    if (grappleTargetRef.current) {
      // Smooth zip toward grapple anchor
      const gt = grappleTargetRef.current;
      const dist = pos.distanceTo(gt);
      if (dist < 1.3) {
        pos.copy(gt);
        vel.set(0, 3.2, 0);
        grappleTargetRef.current = null;
      } else {
        pos.lerp(gt, 1 - Math.exp(-8.5 * dt));
      }
    } else {
      const sprintSpeed = hasSprintBoots ? 13.0 : 9.6;
      const maxSpeed = input.sprintPressed ? sprintSpeed : 6.4;
      const camSin = Math.sin(camYawRef.current);
      const camCos = Math.cos(camYawRef.current);

      const desiredVx = (-camSin * moveY + camCos * moveX) * maxSpeed;
      const desiredVz = (-camCos * moveY - camSin * moveX) * maxSpeed;

      const accel = groundedRef.current ? 13 : 6.0;
      const blend = 1 - Math.exp(-accel * dt);
      vel.x += (desiredVx - vel.x) * blend;
      vel.z += (desiredVz - vel.z) * blend;

      if (moveMag > 0.1) {
        const targetYaw = Math.atan2(-vel.x, -vel.z);
        facingYawRef.current +=
          wrapAngleDelta(targetYaw - facingYawRef.current) * (1 - Math.exp(-13 * dt));
      }

      if (groundedRef.current) {
        coyoteTimerRef.current = 0.13;
      } else {
        coyoteTimerRef.current = Math.max(0, coyoteTimerRef.current - dt);
      }

      const jumpJustPressed = !modalOpen && input.jumpPressed && !prevJumpRef.current;
      prevJumpRef.current = input.jumpPressed;

      if (jumpJustPressed && coyoteTimerRef.current > 0) {
        vel.y = hasSprintBoots ? 9.4 : 8.8;
        groundedRef.current = false;
        coyoteTimerRef.current = 0;
      }

      // Glider Wings: hold Space while descending in midair!
      isGliding = hasGlider && !groundedRef.current && input.jumpPressed && vel.y < -0.5;
      if (isGliding) {
        vel.y = Math.max(vel.y - 6.5 * dt, -2.1);
        // Gentle forward glide boost
        if (moveMag > 0.1) {
          vel.x += (-camSin * moveY + camCos * moveX) * 4.0 * dt;
          vel.z += (-camCos * moveY - camSin * moveX) * 4.0 * dt;
        }
      } else {
        vel.y -= 23.0 * dt;
      }

      POS_NEXT.copy(pos);
      POS_NEXT.x += vel.x * dt;
      POS_NEXT.z += vel.z * dt;
      POS_NEXT.y += vel.y * dt;

      const { groundY } = resolveWorldCollisions(POS_NEXT, pos, 0.52);

      if (POS_NEXT.y <= groundY) {
        POS_NEXT.y = groundY;
        vel.y = 0;
        groundedRef.current = true;
      } else if (groundedRef.current && POS_NEXT.y - groundY < 0.35 && vel.y <= 0) {
        POS_NEXT.y = groundY;
        vel.y = 0;
        groundedRef.current = true;
      } else {
        groundedRef.current = false;
      }

      pos.copy(POS_NEXT);
    }

    const horizSpeed = Math.hypot(vel.x, vel.z);

    if (playerGroupRef.current) {
      playerGroupRef.current.position.copy(pos);
      playerGroupRef.current.rotation.y = facingYawRef.current;
    }

    // 4. Emote timer & interact edge detection
    if (activeEmote !== prevEmoteRef.current) {
      prevEmoteRef.current = activeEmote;
      emoteTimeRef.current = 0;
    }
    if (activeEmote !== 'none') {
      emoteTimeRef.current += dt;
      const maxEmoteDuration =
        activeEmote === 'sit' ? 60 : activeEmote === 'levitate' ? 4.5 : 3.0;
      if (emoteTimeRef.current > maxEmoteDuration) {
        onClearEmote();
      }
    }

    let closest: WorldInteractable | null = null;
    let closestDistSq = Infinity;
    for (let i = 0; i < interactables.length; i++) {
      const item = interactables[i];
      const dx = pos.x - item.position[0];
      const dz = pos.z - item.position[2];
      const dSq = dx * dx + dz * dz;
      if (dSq < item.radius * item.radius && dSq < closestDistSq) {
        closestDistSq = dSq;
        closest = item;
      }
    }

    const nextNearestId = closest ? closest.id : null;
    if (nextNearestId !== nearestIdRef.current) {
      nearestIdRef.current = nextNearestId;
      nearestObjRef.current = closest;
      onNearestInteractableChange(closest);
    }

    const interactJustPressed = !modalOpen && input.interactPressed && !prevInteractRef.current;
    prevInteractRef.current = input.interactPressed;
    if (interactJustPressed && nearestObjRef.current) {
      animDriverRef.current.interactTimer = 0.45;
      onTriggerInteract(nearestObjRef.current);
    }

    const driver = animDriverRef.current;
    driver.speed = horizSpeed;
    driver.grounded = groundedRef.current;
    driver.gliding = isGliding;
    driver.verticalVel = vel.y;
    driver.emote = activeEmote;
    driver.emoteTime = emoteTimeRef.current;
    driver.interactTimer = Math.max(0, driver.interactTimer - dt);
    driver.worldX = pos.x;
    driver.worldY = pos.y;
    driver.worldZ = pos.z;

    // 5. Update world-space movement trail
    if (trailRef.current) {
      const showTrail = customization.trail !== 'none';
      trailRef.current.visible = showTrail;
      if (showTrail) {
        trailSpawnTimer.current += dt;
        if ((horizSpeed > 0.65 || isGliding) && trailSpawnTimer.current > 0.05) {
          trailSpawnTimer.current = 0;
          const slot = trailHistory.current[trailCursor.current];
          slot.x = pos.x + Math.sin(t * 17) * 0.2;
          slot.y = pos.y + 0.42 + Math.cos(t * 13) * 0.1;
          slot.z = pos.z + Math.cos(t * 19) * 0.2;
          slot.life = 1.0;
          trailCursor.current = (trailCursor.current + 1) % TRAIL_COUNT;
        }

        for (let i = 0; i < TRAIL_COUNT; i++) {
          const p = trailHistory.current[i];
          p.life = Math.max(0, p.life - dt * 1.5);
          p.y += dt * 0.3;
          TRAIL_DUMMY.position.set(p.x, p.y, p.z);
          TRAIL_DUMMY.rotation.set(t * 2 + i, t * 1.6, 0);
          TRAIL_DUMMY.scale.setScalar(p.life > 0.02 ? p.life : 0.0001);
          TRAIL_DUMMY.updateMatrix();
          trailRef.current.setMatrixAt(i, TRAIL_DUMMY.matrix);
        }
        trailRef.current.instanceMatrix.needsUpdate = true;
      }
    }

    // 6. Spring-damped Orbit Camera with Anti-Clip Underground Prevention
    CAM_TARGET.set(pos.x, pos.y + 1.55, pos.z);
    const horizDist = Math.cos(camPitchRef.current) * camDistRef.current;
    const vertOffset = Math.sin(camPitchRef.current) * camDistRef.current;

    CAM_DESIRED.set(
      CAM_TARGET.x + Math.sin(camYawRef.current) * horizDist,
      CAM_TARGET.y + vertOffset,
      CAM_TARGET.z + Math.cos(camYawRef.current) * horizDist,
    );

    const camGround = sampleWalkableHeight(CAM_DESIRED.x, CAM_DESIRED.z).y;
    CAM_MID.lerpVectors(CAM_TARGET, CAM_DESIRED, 0.55);
    const midGround = sampleWalkableHeight(CAM_MID.x, CAM_MID.z).y;
    const minSafeY = Math.max(camGround + 0.75, midGround + 0.45, 0.65);
    if (CAM_DESIRED.y < minSafeY) {
      CAM_DESIRED.y = minSafeY;
    }

    const posSpring = 1 - Math.exp(-10.5 * dt);
    camPosRef.current.lerp(CAM_DESIRED, posSpring);
    camera.position.copy(camPosRef.current);
    camera.lookAt(CAM_TARGET);

    // 7. Publish telemetry for Compass / Minimap & QuestEntities
    telemetryRef.current.x = pos.x;
    telemetryRef.current.y = pos.y;
    telemetryRef.current.z = pos.z;
    telemetryRef.current.yaw = facingYawRef.current;
    telemetryRef.current.cameraYaw = camYawRef.current;
    telemetryRef.current.speed = horizSpeed;
    telemetryRef.current.grounded = groundedRef.current;

    // 8. Throttled ~12.5 Hz (80ms) multiplayer state broadcast
    if (onNetworkTick) {
      netTickTimerRef.current += dt;
      if (netTickTimerRef.current >= 0.08) {
        netTickTimerRef.current = 0;
        onNetworkTick({
          x: pos.x,
          y: pos.y,
          z: pos.z,
          yaw: facingYawRef.current,
          speed: horizSpeed,
          grounded: groundedRef.current,
          gliding: isGliding,
        });
      }
    }
  });

  return (
    <>
      <group
        ref={playerGroupRef}
        name="local-player"
        position={[0, LANDMARKS.nexusPlaza.y, 11.2]}
      >
        <PlayerAvatar
          customization={customization}
          capeStyle={capeStyle}
          hasSprintBoots={hasSprintBoots}
          driverRef={animDriverRef}
        />
      </group>
      <instancedMesh
        ref={trailRef}
        args={[trailAssets.geom, trailAssets.mat, TRAIL_COUNT]}
        visible={false}
        frustumCulled={false}
      />
    </>
  );
}
