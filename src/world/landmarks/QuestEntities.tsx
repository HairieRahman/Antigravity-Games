import { useEffect, useMemo, useRef, type MutableRefObject } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { NormalizedGlbModel, createProceduralStandardMaterial } from '../../engine';
import { QUEST_DATA } from '../../mysteries';
import type { PersistedQuestProgress } from '../../economy';
import type { PlayerTelemetry } from '../../player';
import type { RemotePlayerSnapshot } from '../../multiplayer';
import { GRAPPLE_ANCHORS } from '../colliders';
import { sampleTerrainHeight } from '../terrain';

export interface QuestEntitiesProps {
  questProgress: PersistedQuestProgress;
  telemetryRef: MutableRefObject<PlayerTelemetry>;
  remotePeersRef: MutableRefObject<RemotePlayerSnapshot[]>;
  aiCompanionActive: boolean;
  magnifyingBeaconsVisible: boolean;
  onTwinPlatesSolved: () => void;
  onCoopStatusChange?: (status: { alpha: boolean; beta: boolean; progress: number }) => void;
}

const COMP_TARGET = new THREE.Vector3();

/**
 * Renders all interactive 3D quest & exploration entities across the open world:
 * - Stylized NPC Scholars (Keeper Lyra in Nexus Square, Archivist Rowan in Whispering Grove)
 * - 3 Glowing Environmental Clues around the Northern Observatory + unsealable Hidden Chest
 * - Co-op Twin Pressure Plates of Whispering Grove + glowing Sanctum Relic + AI Companion helper ("Pip")
 * - 4 Golden Grapple Lantern Anchor Rings
 * - Magnifying Relic skyward clue beacons for undiscovered secrets
 */
export function QuestEntities({
  questProgress,
  telemetryRef,
  remotePeersRef,
  aiCompanionActive,
  magnifyingBeaconsVisible,
  onTwinPlatesSolved,
  onCoopStatusChange,
}: QuestEntitiesProps) {
  const npcLanternRefs = useRef<Array<THREE.Mesh | null>>([]);
  const clueRingRefs = useRef<Array<THREE.Mesh | null>>([]);
  const plateAlphaRef = useRef<THREE.Mesh>(null);
  const plateBetaRef = useRef<THREE.Mesh>(null);
  const relicCoreRef = useRef<THREE.Mesh>(null);
  const companionGroupRef = useRef<THREE.Group>(null);
  const companionPosRef = useRef(new THREE.Vector3(3.5, 4.6, 10.5));
  const holdTimerRef = useRef(0);
  const solvedFiredRef = useRef(questProgress.twinPlatesSolved);
  const lastBroadcastRef = useRef({ alpha: false, beta: false, progress: 0 });

  useEffect(() => {
    solvedFiredRef.current = questProgress.twinPlatesSolved;
  }, [questProgress.twinPlatesSolved]);

  const assets = useMemo(() => {
    const plaster = createProceduralStandardMaterial('plasteredStone', { repeat: [2, 2] });
    const mossy = createProceduralStandardMaterial('mossyRock', { repeat: [2, 2] });
    const timber = createProceduralStandardMaterial('weatheredTimber', { repeat: [2, 2] });
    const brass = new THREE.MeshStandardMaterial({
      color: '#e5bf66',
      roughness: 0.28,
      metalness: 0.82,
    });
    const robeLyra = new THREE.MeshStandardMaterial({ color: '#395a8f', roughness: 0.78 });
    const robeRowan = new THREE.MeshStandardMaterial({ color: '#356b52', roughness: 0.78 });
    const cloakTrim = new THREE.MeshStandardMaterial({ color: '#e8c474', roughness: 0.55 });
    const skin = new THREE.MeshStandardMaterial({ color: '#f0c8a4', roughness: 0.68 });
    const parchment = new THREE.MeshStandardMaterial({ color: '#f5e7c8', roughness: 0.88 });

    const clueGlowIdle = new THREE.MeshStandardMaterial({
      color: '#8cf4ff',
      emissive: new THREE.Color('#2cd4ff'),
      emissiveIntensity: 2.1,
      toneMapped: false,
    });
    const clueGlowDone = new THREE.MeshStandardMaterial({
      color: '#fff1a6',
      emissive: new THREE.Color('#ffbe40'),
      emissiveIntensity: 2.3,
      toneMapped: false,
    });
    const plateIdleMat = new THREE.MeshStandardMaterial({
      color: '#7ab3a8',
      emissive: new THREE.Color('#1f695b'),
      emissiveIntensity: 0.65,
      roughness: 0.5,
    });
    const plateActiveMat = new THREE.MeshStandardMaterial({
      color: '#a8ffcf',
      emissive: new THREE.Color('#2ef293'),
      emissiveIntensity: 2.4,
      toneMapped: false,
    });
    const companionGlow = new THREE.MeshStandardMaterial({
      color: '#fff4be',
      emissive: new THREE.Color('#ffbd4a'),
      emissiveIntensity: 2.3,
      toneMapped: false,
    });
    const companionCloak = new THREE.MeshStandardMaterial({
      color: '#52c2b8',
      roughness: 0.72,
    });
    const beaconBeamMat = new THREE.MeshStandardMaterial({
      color: '#9cf6ff',
      emissive: new THREE.Color('#42dcff'),
      emissiveIntensity: 1.5,
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false,
    });

    return {
      plaster,
      mossy,
      timber,
      brass,
      robeLyra,
      robeRowan,
      cloakTrim,
      skin,
      parchment,
      clueGlowIdle,
      clueGlowDone,
      plateIdleMat,
      plateActiveMat,
      companionGlow,
      companionCloak,
      beaconBeamMat,
    };
  }, []);

  useEffect(() => {
    return () => {
      Object.values(assets).forEach((m) => m.dispose());
    };
  }, [assets]);

  const twin = QUEST_DATA.quests.twinPlates;
  const plateAlphaY = useMemo(
    () => sampleTerrainHeight(twin.plateAlpha.x, twin.plateAlpha.z),
    [twin],
  );
  const plateBetaY = useMemo(
    () => sampleTerrainHeight(twin.plateBeta.x, twin.plateBeta.z),
    [twin],
  );
  const relicY = useMemo(
    () => sampleTerrainHeight(twin.relicPosition.x, twin.relicPosition.z),
    [twin],
  );
  const hiddenChestPos = QUEST_DATA.quests.brokenAstrolabe.hiddenChest.position;
  const hiddenChestY = useMemo(
    () => sampleTerrainHeight(hiddenChestPos[0], hiddenChestPos[1]),
    [hiddenChestPos],
  );

  // Undiscovered beacon targets for Magnifying Relic
  const beaconTargets = useMemo(() => {
    const list: Array<{ id: string; x: number; y: number; z: number }> = [];
    for (const c of QUEST_DATA.quests.brokenAstrolabe.clues) {
      if (!questProgress.astrolabeClueIds.includes(c.id)) {
        list.push({ id: c.id, x: c.position[0], y: sampleTerrainHeight(c.position[0], c.position[1]), z: c.position[1] });
      }
    }
    if (questProgress.astrolabeActivated && !questProgress.astrolabeChestOpened) {
      list.push({ id: 'astrolabe-hidden-chest', x: hiddenChestPos[0], y: hiddenChestY, z: hiddenChestPos[1] });
    }
    if (!questProgress.twinPlatesSolved) {
      list.push({ id: 'twin-plates', x: twin.relicPosition.x, y: relicY, z: twin.relicPosition.z });
    }
    if (!questProgress.coastalSecretFound) {
      list.push({ id: 'coastal-secret', x: -43.5, y: sampleTerrainHeight(-43.5, 31.5), z: 31.5 });
    }
    return list;
  }, [questProgress, hiddenChestPos, hiddenChestY, twin, relicY]);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const t = state.clock.elapsedTime;
    const player = telemetryRef.current;

    // Gentle hover on scholar lanterns & astrolabe clue rings
    for (let i = 0; i < npcLanternRefs.current.length; i++) {
      const m = npcLanternRefs.current[i];
      if (!m) continue;
      m.position.y = 2.05 + Math.sin(t * 2.3 + i * 1.4) * 0.1;
      m.rotation.y += dt * 0.9;
    }
    for (let i = 0; i < clueRingRefs.current.length; i++) {
      const m = clueRingRefs.current[i];
      if (!m) continue;
      m.rotation.y += dt * 1.1;
      m.rotation.x = Math.sin(t * 1.6 + i) * 0.25;
    }
    if (relicCoreRef.current) {
      relicCoreRef.current.rotation.y += dt * (questProgress.twinPlatesSolved ? 1.8 : 0.65);
      relicCoreRef.current.position.y = 2.35 + Math.sin(t * 2.4) * 0.12;
    }

    // AI Companion ("Pip the Lantern Guide") steering
    const compPos = companionPosRef.current;
    let compOnAlpha = false;
    let compOnBeta = false;

    const playerDistAlpha = Math.hypot(player.x - twin.plateAlpha.x, player.z - twin.plateAlpha.z);
    const playerDistBeta = Math.hypot(player.x - twin.plateBeta.x, player.z - twin.plateBeta.z);
    const playerOnAlpha = playerDistAlpha < twin.plateAlpha.radius;
    const playerOnBeta = playerDistBeta < twin.plateBeta.radius;

    if (aiCompanionActive) {
      const nearTwinPlates =
        Math.hypot(player.x - twin.relicPosition.x, player.z - twin.relicPosition.z) < 16;

      if (nearTwinPlates && !questProgress.twinPlatesSolved) {
        // Automatically fly to the opposite pressure plate from the player!
        if (playerOnBeta) {
          COMP_TARGET.set(twin.plateAlpha.x, plateAlphaY + 0.9, twin.plateAlpha.z);
        } else {
          COMP_TARGET.set(twin.plateBeta.x, plateBetaY + 0.9, twin.plateBeta.z);
        }
      } else {
        // Follow cheerfully beside/behind the player
        const followX = player.x + Math.cos(player.yaw) * 1.9 + Math.sin(player.yaw) * 1.4;
        const followZ = player.z - Math.sin(player.yaw) * 1.9 + Math.cos(player.yaw) * 1.4;
        COMP_TARGET.set(followX, player.y + 1.45, followZ);
      }

      const distToTarget = compPos.distanceTo(COMP_TARGET);
      if (distToTarget > 26) {
        // Snap smoothly if player teleported or ran far ahead
        compPos.copy(COMP_TARGET);
      } else {
        compPos.lerp(COMP_TARGET, 1 - Math.exp(-4.8 * dt));
      }

      if (companionGroupRef.current) {
        companionGroupRef.current.position.set(
          compPos.x,
          compPos.y + Math.sin(t * 3.4) * 0.14,
          compPos.z,
        );
        companionGroupRef.current.rotation.y = Math.atan2(
          player.x - compPos.x,
          player.z - compPos.z,
        );
      }

      compOnAlpha = Math.hypot(compPos.x - twin.plateAlpha.x, compPos.z - twin.plateAlpha.z) < twin.plateAlpha.radius + 0.35;
      compOnBeta = Math.hypot(compPos.x - twin.plateBeta.x, compPos.z - twin.plateBeta.z) < twin.plateBeta.radius + 0.35;
    }

    // Check live remote peers standing on either Twin Pressure Plate
    let remoteOnAlpha = false;
    let remoteOnBeta = false;
    const peers = remotePeersRef.current;
    for (let i = 0; i < peers.length; i++) {
      const peer = peers[i];
      if (Math.hypot(peer.x - twin.plateAlpha.x, peer.z - twin.plateAlpha.z) < twin.plateAlpha.radius + 0.3) {
        remoteOnAlpha = true;
      }
      if (Math.hypot(peer.x - twin.plateBeta.x, peer.z - twin.plateBeta.z) < twin.plateBeta.radius + 0.3) {
        remoteOnBeta = true;
      }
    }

    // Co-op Twin Pressure Plates synchronized check (Local + Remote Peers + optional Pip AI)
    const alphaPressed = questProgress.twinPlatesSolved || playerOnAlpha || compOnAlpha || remoteOnAlpha;
    const betaPressed = questProgress.twinPlatesSolved || playerOnBeta || compOnBeta || remoteOnBeta;

    if (plateAlphaRef.current) {
      plateAlphaRef.current.position.y = THREE.MathUtils.lerp(
        plateAlphaRef.current.position.y,
        alphaPressed ? 0.06 : 0.2,
        dt * 12,
      );
      plateAlphaRef.current.material = alphaPressed ? assets.plateActiveMat : assets.plateIdleMat;
    }
    if (plateBetaRef.current) {
      plateBetaRef.current.position.y = THREE.MathUtils.lerp(
        plateBetaRef.current.position.y,
        betaPressed ? 0.06 : 0.2,
        dt * 12,
      );
      plateBetaRef.current.material = betaPressed ? assets.plateActiveMat : assets.plateIdleMat;
    }

    if (!solvedFiredRef.current) {
      if (alphaPressed && betaPressed) {
        holdTimerRef.current += dt;
        if (holdTimerRef.current >= twin.holdDurationSeconds) {
          solvedFiredRef.current = true;
          onTwinPlatesSolved();
        }
      } else {
        holdTimerRef.current = Math.max(0, holdTimerRef.current - dt * 1.5);
      }

      const progress = Math.min(1, holdTimerRef.current / twin.holdDurationSeconds);
      const last = lastBroadcastRef.current;
      if (
        onCoopStatusChange &&
        (last.alpha !== alphaPressed ||
          last.beta !== betaPressed ||
          Math.abs(last.progress - progress) > 0.08)
      ) {
        last.alpha = alphaPressed;
        last.beta = betaPressed;
        last.progress = progress;
        onCoopStatusChange({ alpha: alphaPressed, beta: betaPressed, progress });
      }
    }
  });

  return (
    <group name="world-quest-entities">
      {/* ================== ANIMATED NPC SCHOLARS (WANITA KEBAYA & LELAKI BATIK .GLB) ================== */}
      {QUEST_DATA.quests.keepersTrial.npcs.map((npc, idx) => {
        const ny = sampleTerrainHeight(npc.position[0], npc.position[1]);
        const robeMat = idx === 0 ? assets.robeLyra : assets.robeRowan;
        const rotY = idx === 0 ? -Math.PI * 0.72 : -Math.PI * 0.45;
        const glbModel = idx === 0 ? 'wanita-kebaya.glb' : 'lelaki-batik.glb';
        const glbAnim = idx === 0 ? 'idle' : 'salam';
        return (
          <group key={npc.id} name={npc.id} position={[npc.position[0], ny, npc.position[1]]} rotation={[0, rotY, 0]}>
            {/* Grounded stone mat */}
            <mesh position={[0, 0.05, 0]} material={assets.plaster} receiveShadow>
              <cylinderGeometry args={[1.05, 1.18, 0.1, 10]} />
            </mesh>
            {/* Rigged Animated Malaysian Scholar GLB (with instant stylized fallback while loading) */}
            <NormalizedGlbModel
              model={glbModel}
              targetHeight={idx === 0 ? 1.78 : 1.84}
              position={[0, 0.08, 0]}
              rotation={[0, Math.PI, 0]}
              animationName={glbAnim}
              fallback={
                <>
                  <mesh position={[0, 0.65, 0]} material={robeMat} castShadow receiveShadow>
                    <cylinderGeometry args={[0.26, 0.46, 1.25, 12]} />
                  </mesh>
                  <mesh position={[0, 1.15, 0]} material={assets.cloakTrim} castShadow>
                    <torusGeometry args={[0.26, 0.065, 8, 16]} />
                  </mesh>
                  <mesh position={[0, 1.5, 0]} material={assets.skin} castShadow>
                    <sphereGeometry args={[0.21, 14, 12]} />
                  </mesh>
                  <mesh position={[0, 1.58, 0.04]} material={robeMat} castShadow>
                    <sphereGeometry args={[0.24, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.62]} />
                  </mesh>
                  <mesh position={[0.32, 1.02, -0.18]} rotation={[0.4, 0, 0.3]} material={assets.parchment} castShadow>
                    <cylinderGeometry args={[0.055, 0.055, 0.44, 8]} />
                  </mesh>
                </>
              }
            />
            {/* Floating Selective-Bloom Scholar Lantern */}
            <mesh
              ref={(el) => {
                npcLanternRefs.current[idx] = el;
              }}
              position={[-0.58, 2.05, -0.1]}
              material={assets.companionGlow}
            >
              <octahedronGeometry args={[0.17, 0]} />
            </mesh>
          </group>
        );
      })}

      {/* ================== ANIMATED KANCIL WILDLIFE ROAMING WHISPERING GROVE ================== */}
      <RoamingKancil centerX={38} centerZ={7} radiusX={6.5} radiusZ={4.8} speed={0.28} phase={0} />
      <RoamingKancil centerX={49} centerZ={-13} radiusX={5.2} radiusZ={6.0} speed={0.24} phase={2.6} />

      {/* ================== 3 ENVIRONMENTAL CLUES AROUND OBSERVATORY ================== */}
      {QUEST_DATA.quests.brokenAstrolabe.clues.map((clue, idx) => {
        const cy = sampleTerrainHeight(clue.position[0], clue.position[1]);
        const found = questProgress.astrolabeClueIds.includes(clue.id);
        return (
          <group key={clue.id} position={[clue.position[0], cy, clue.position[1]]}>
            <mesh position={[0, 0.35, 0]} material={assets.mossy} castShadow receiveShadow>
              <cylinderGeometry args={[0.55, 0.78, 0.72, 6]} />
            </mesh>
            <mesh position={[0, 1.12, 0]} material={assets.plaster} castShadow receiveShadow>
              <cylinderGeometry args={[0.32, 0.46, 0.95, 6]} />
            </mesh>
            <mesh
              ref={(el) => {
                clueRingRefs.current[idx] = el;
              }}
              position={[0, 1.98, 0]}
              material={found ? assets.clueGlowDone : assets.clueGlowIdle}
            >
              <torusGeometry args={[0.36, 0.055, 8, 20]} />
            </mesh>
            <mesh position={[0, 1.98, 0]} material={found ? assets.clueGlowDone : assets.clueGlowIdle}>
              <octahedronGeometry args={[0.18, 0]} />
            </mesh>
          </group>
        );
      })}

      {/* ================== HIDDEN OBSERVATORY CHEST (UNSEALS AFTER ASTROLABE PUZZLE) ================== */}
      {questProgress.astrolabeActivated && (
        <group position={[hiddenChestPos[0], hiddenChestY, hiddenChestPos[1]]} rotation={[0, -0.6, 0]}>
          <mesh position={[0, 0.16, 0]} material={assets.plaster} castShadow receiveShadow>
            <cylinderGeometry args={[1.15, 1.32, 0.32, 8]} />
          </mesh>
          <mesh position={[0, 0.62, 0]} material={assets.timber} castShadow receiveShadow>
            <boxGeometry args={[1.25, 0.65, 0.8]} />
          </mesh>
          <mesh
            position={[0, 0.96, questProgress.astrolabeChestOpened ? -0.22 : 0]}
            rotation={[questProgress.astrolabeChestOpened ? -0.85 : 0, 0, Math.PI / 2]}
            material={assets.brass}
            castShadow
          >
            <cylinderGeometry args={[0.4, 0.4, 1.26, 8, 1, false, 0, Math.PI]} />
          </mesh>
          {!questProgress.astrolabeChestOpened && (
            <mesh position={[0, 1.55, 0]} material={assets.clueGlowDone}>
              <octahedronGeometry args={[0.25, 0]} />
            </mesh>
          )}
        </group>
      )}

      {/* ================== CO-OP TWIN PRESSURE PLATES OF WHISPERING GROVE ================== */}
      <group name="coop-twin-plates">
        {/* Plate Alpha */}
        <group position={[twin.plateAlpha.x, plateAlphaY, twin.plateAlpha.z]}>
          <mesh position={[0, 0.08, 0]} material={assets.mossy} receiveShadow>
            <cylinderGeometry args={[2.05, 2.25, 0.22, 8]} />
          </mesh>
          <mesh ref={plateAlphaRef} position={[0, 0.2, 0]} material={assets.plateIdleMat} receiveShadow>
            <cylinderGeometry args={[1.55, 1.65, 0.18, 8]} />
          </mesh>
        </group>

        {/* Plate Beta */}
        <group position={[twin.plateBeta.x, plateBetaY, twin.plateBeta.z]}>
          <mesh position={[0, 0.08, 0]} material={assets.mossy} receiveShadow>
            <cylinderGeometry args={[2.05, 2.25, 0.22, 8]} />
          </mesh>
          <mesh ref={plateBetaRef} position={[0, 0.2, 0]} material={assets.plateIdleMat} receiveShadow>
            <cylinderGeometry args={[1.55, 1.65, 0.18, 8]} />
          </mesh>
        </group>

        {/* Central Twin-Seal Sanctum Relic & Synchronized Co-op Gate */}
        <group position={[twin.relicPosition.x, relicY, twin.relicPosition.z]}>
          <mesh position={[0, 0.35, 0]} material={assets.plaster} castShadow receiveShadow>
            <cylinderGeometry args={[0.8, 1.05, 0.7, 8]} />
          </mesh>
          <mesh position={[0, 1.25, 0]} material={assets.mossy} castShadow receiveShadow>
            <cylinderGeometry args={[0.45, 0.65, 1.2, 6]} />
          </mesh>
          <mesh
            ref={relicCoreRef}
            position={[0, 2.35, 0]}
            material={questProgress.twinPlatesSolved ? assets.clueGlowDone : assets.plateActiveMat}
          >
            <icosahedronGeometry args={[0.38, 0]} />
          </mesh>

          {/* Glowing Co-op Sanctum Gate Archway (ignites for everyone in the room!) */}
          <group position={[0, 0, -3.4]}>
            <mesh position={[-2.1, 1.9, 0]} material={assets.mossy} castShadow receiveShadow>
              <cylinderGeometry args={[0.38, 0.48, 3.8, 8]} />
            </mesh>
            <mesh position={[2.1, 1.9, 0]} material={assets.mossy} castShadow receiveShadow>
              <cylinderGeometry args={[0.38, 0.48, 3.8, 8]} />
            </mesh>
            <mesh position={[0, 3.8, 0]} material={assets.plaster} castShadow>
              <torusGeometry args={[2.1, 0.36, 8, 22, Math.PI]} />
            </mesh>
            {questProgress.twinPlatesSolved && (
              <>
                <mesh position={[0, 2.0, 0]} material={assets.beaconBeamMat}>
                  <planeGeometry args={[3.6, 3.9]} />
                </mesh>
                <mesh position={[0, 3.8, 0]} material={assets.plateActiveMat}>
                  <torusGeometry args={[2.1, 0.12, 8, 24, Math.PI]} />
                </mesh>
                <pointLight position={[0, 2.4, 0]} color="#52ffaa" intensity={7} distance={15} decay={2} />
              </>
            )}
          </group>
        </group>
      </group>

      {/* ================== AI COMPANION HELPER ("PIP THE LANTERN GUIDE") ================== */}
      {aiCompanionActive && (
        <group ref={companionGroupRef} name="ai-companion-pip">
          <mesh position={[0, 0, 0]} material={assets.companionCloak} castShadow>
            <coneGeometry args={[0.34, 0.72, 10]} />
          </mesh>
          <mesh position={[0, 0.44, 0]} material={assets.companionGlow}>
            <sphereGeometry args={[0.2, 12, 10]} />
          </mesh>
          <mesh position={[0, 0.3, 0]} rotation={[Math.PI / 2, 0, 0]} material={assets.cloakTrim}>
            <torusGeometry args={[0.22, 0.05, 6, 14]} />
          </mesh>
          <pointLight color="#ffca63" intensity={3.2} distance={8} decay={2} />
        </group>
      )}

      {/* ================== 4 GOLDEN GRAPPLE LANTERN ANCHOR RINGS ================== */}
      {GRAPPLE_ANCHORS.map((anchor) => (
        <group key={anchor.id} position={[anchor.x, anchor.y, anchor.z]}>
          <mesh material={assets.brass} castShadow>
            <torusGeometry args={[0.62, 0.09, 8, 20]} />
          </mesh>
          <mesh material={assets.clueGlowIdle}>
            <octahedronGeometry args={[0.22, 0]} />
          </mesh>
        </group>
      ))}

      {/* ================== MAGNIFYING RELIC SKYWARD CLUE BEACONS ================== */}
      {magnifyingBeaconsVisible &&
        beaconTargets.map((b) => (
          <mesh key={b.id} position={[b.x, b.y + 9.5, b.z]} material={assets.beaconBeamMat}>
            <cylinderGeometry args={[0.16, 0.55, 18, 10, 1, true]} />
          </mesh>
        ))}
    </group>
  );
}

interface RoamingKancilProps {
  centerX: number;
  centerZ: number;
  radiusX: number;
  radiusZ: number;
  speed: number;
  phase: number;
}

/**
 * Animated Malaysian mouse-deer (`kancil.glb`) strolling smoothly along a meadow loop
 * in Whispering Grove with terrain height grounding.
 */
function RoamingKancil({
  centerX,
  centerZ,
  radiusX,
  radiusZ,
  speed,
  phase,
}: RoamingKancilProps) {
  const groupRef = useRef<THREE.Group>(null);

  useFrame((state) => {
    if (!groupRef.current) return;
    const a = state.clock.elapsedTime * speed + phase;
    const x = centerX + Math.cos(a) * radiusX;
    const z = centerZ + Math.sin(a) * radiusZ;
    const dx = -Math.sin(a) * radiusX;
    const dz = Math.cos(a) * radiusZ;
    const y = sampleTerrainHeight(x, z);

    groupRef.current.position.set(x, y, z);
    groupRef.current.rotation.y = Math.atan2(dx, dz);
  });

  return (
    <group ref={groupRef} name="roaming-kancil">
      <NormalizedGlbModel model="kancil.glb" targetHeight={0.85} animationName="walk" />
    </group>
  );
}
