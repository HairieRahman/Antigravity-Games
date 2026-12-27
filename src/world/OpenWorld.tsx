import { useRef, type MutableRefObject } from 'react';
import * as THREE from 'three';
import { Atmosphere } from './Atmosphere';
import { TerrainMesh } from './TerrainMesh';
import { FoliageAndRocks } from './FoliageAndRocks';
import { AmbientParticles } from './AmbientParticles';
import { NexusSquare } from './landmarks/NexusSquare';
import { WhisperingGrove } from './landmarks/WhisperingGrove';
import { CrystalQuarry } from './landmarks/CrystalQuarry';
import { SunlitCoast } from './landmarks/SunlitCoast';
import { QuestEntities } from './landmarks/QuestEntities';
import { SocialProps, type DeployedSocialItem } from './SocialProps';
import { PlayerPings } from './PlayerPings';
import { RemotePlayers, type PingBeacon, type RemotePlayerSnapshot } from '../multiplayer';
import type { PersistedQuestProgress, PetId } from '../economy';
import type { PlayerTelemetry } from '../player';

export interface OpenWorldProps {
  timeOfDay: number;
  questProgress: PersistedQuestProgress;
  telemetryRef: MutableRefObject<PlayerTelemetry>;
  remotePeers: RemotePlayerSnapshot[];
  remotePeersRef: MutableRefObject<RemotePlayerSnapshot[]>;
  pings: PingBeacon[];
  aiCompanionActive: boolean;
  magnifyingBeaconsVisible: boolean;
  deployedSocial: DeployedSocialItem[];
  equippedPet: PetId;
  onTwinPlatesSolved: () => void;
  onCoopStatusChange?: (status: { alpha: boolean; beta: boolean; progress: number }) => void;
}

export function OpenWorld({
  timeOfDay,
  questProgress,
  telemetryRef,
  remotePeers,
  remotePeersRef,
  pings,
  aiCompanionActive,
  magnifyingBeaconsVisible,
  deployedSocial,
  equippedPet,
  onTwinPlatesSolved,
  onCoopStatusChange,
}: OpenWorldProps) {
  const sunDirectionRef = useRef(new THREE.Vector3(0.45, 0.62, 0.64).normalize());
  const fogColorRef = useRef(new THREE.Color('#b9ddf2'));

  return (
    <group name="ready-all-players-open-world">
      <Atmosphere
        timeOfDay={timeOfDay}
        fogDensity={0.0062}
        sunDirectionRef={sunDirectionRef}
        fogColorRef={fogColorRef}
      />
      <TerrainMesh />
      <NexusSquare />
      <WhisperingGrove discoveredIds={questProgress.discoveredIds} />
      <CrystalQuarry
        astrolabeActivated={questProgress.astrolabeActivated}
        minedIds={questProgress.minedIds}
      />
      <SunlitCoast
        secretFound={questProgress.coastalSecretFound}
        sunDirection={sunDirectionRef.current}
        fogColor={fogColorRef.current}
      />
      <QuestEntities
        questProgress={questProgress}
        telemetryRef={telemetryRef}
        remotePeersRef={remotePeersRef}
        aiCompanionActive={aiCompanionActive}
        magnifyingBeaconsVisible={magnifyingBeaconsVisible}
        onTwinPlatesSolved={onTwinPlatesSolved}
        onCoopStatusChange={onCoopStatusChange}
      />
      <SocialProps
        deployedItems={deployedSocial}
        equippedPet={equippedPet}
        telemetryRef={telemetryRef}
      />
      <RemotePlayers peers={remotePeers} />
      <PlayerPings pings={pings} />
      <FoliageAndRocks />
      <AmbientParticles />
    </group>
  );
}
