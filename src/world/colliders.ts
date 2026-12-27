import * as THREE from 'three';
import { QUEST_DATA } from '../mysteries';
import { LANDMARKS, PLAYABLE_RADIUS, WATER_LEVEL, sampleTerrainHeight } from './terrain';

export interface CylinderCollider {
  id: string;
  x: number;
  z: number;
  radius: number;
}

export interface WalkablePlatform {
  id: string;
  sampleY: (x: number, z: number) => number | null;
}

export interface GrappleAnchor {
  id: string;
  label: string;
  x: number;
  y: number;
  z: number;
}

export interface WorldInteractable {
  id: string;
  label: string;
  actionVerb: string;
  position: [number, number, number];
  radius: number;
  kind:
    | 'notice'
    | 'avatar'
    | 'shop'
    | 'outfitter'
    | 'fountain'
    | 'totem'
    | 'crystal'
    | 'astrolabe-clue'
    | 'astrolabe'
    | 'astrolabe-chest'
    | 'npc-scholar'
    | 'coop-relic'
    | 'coastal';
  rewardCoins?: number;
  rewardDiamonds?: number;
  rewardXp?: number;
  loreText?: string;
  npcId?: string;
}

// ---------------------------------------------------------------------------
// Grapple Lantern Anchors (elevated brass rings across cliffs & landmarks)
// ---------------------------------------------------------------------------

export const GRAPPLE_ANCHORS: GrappleAnchor[] = [
  { id: 'grapple-quarry-north', label: 'Quarry Cliff Anchor', x: 0, y: 11.4, z: -45.5 },
  { id: 'grapple-observatory', label: 'Observatory Spire Anchor', x: -7.5, y: 14.8, z: -61.5 },
  { id: 'grapple-grove-arch', label: 'Grove Ruins Arch Anchor', x: 52, y: 9.8, z: -5 },
  { id: 'grapple-lighthouse', label: 'Headland Beacon Anchor', x: -41.5, y: 9.2, z: 24.5 },
];

// ---------------------------------------------------------------------------
// Walkable platforms (Wooden Canyon Bridge & South-West Wooden Pier)
// ---------------------------------------------------------------------------

const PIER_AX = LANDMARKS.coastPierStart.x;
const PIER_AZ = LANDMARKS.coastPierStart.z;
const PIER_BX = LANDMARKS.coastPierEnd.x;
const PIER_BZ = LANDMARKS.coastPierEnd.z;
const PIER_DX = PIER_BX - PIER_AX;
const PIER_DZ = PIER_BZ - PIER_AZ;
const PIER_LEN = Math.hypot(PIER_DX, PIER_DZ);
const PIER_UX = PIER_DX / PIER_LEN;
const PIER_UZ = PIER_DZ / PIER_LEN;

export const WALKABLE_PLATFORMS: WalkablePlatform[] = [
  {
    id: 'quarry-wooden-bridge',
    sampleY: (x, z) => {
      if (Math.abs(x) > LANDMARKS.quarryBridge.width * 0.5) return null;
      if (z > LANDMARKS.quarryBridge.startZ || z < LANDMARKS.quarryBridge.endZ) return null;
      const t =
        (LANDMARKS.quarryBridge.startZ - z) /
        (LANDMARKS.quarryBridge.startZ - LANDMARKS.quarryBridge.endZ);
      const arch = Math.sin(t * Math.PI) * 0.65;
      return 5.45 + t * 1.9 + arch;
    },
  },
  {
    id: 'sunlit-wooden-pier',
    sampleY: (x, z) => {
      const rx = x - PIER_AX;
      const rz = z - PIER_AZ;
      const along = rx * PIER_UX + rz * PIER_UZ;
      if (along < -0.5 || along > PIER_LEN + 0.6) return null;
      const perp = Math.abs(-rx * PIER_UZ + rz * PIER_UX);
      if (perp > 2.25) return null;
      return 1.25;
    },
  },
];

// ---------------------------------------------------------------------------
// Static world colliders (buildings, fountain, ruins, lighthouse, kiosks)
// ---------------------------------------------------------------------------

const staticColliders: CylinderCollider[] = [
  { id: 'nexus-fountain', x: 0, z: 0, radius: 3.55 },
  { id: 'notice-board', x: LANDMARKS.noticeBoard.x, z: LANDMARKS.noticeBoard.z, radius: 1.75 },
  { id: 'avatar-kiosk', x: LANDMARKS.avatarKiosk.x, z: LANDMARKS.avatarKiosk.z, radius: 2.35 },
  { id: 'diamond-shop', x: LANDMARKS.diamondShop.x, z: LANDMARKS.diamondShop.z, radius: 3.1 },
  { id: 'outfitter-stall', x: 11.8, z: 8.4, radius: 2.2 },
  { id: 'bench-0', x: 7.4, z: 0, radius: 1.2 },
  { id: 'bench-1', x: -7.4, z: 0, radius: 1.2 },
  { id: 'bench-2', x: 0, z: -7.4, radius: 1.2 },
  { id: 'bench-3', x: 0, z: 7.4, radius: 1.2 },
  { id: 'ruin-pillar-l', x: LANDMARKS.groveRuins.x - 3.2, z: LANDMARKS.groveRuins.z, radius: 1.05 },
  { id: 'ruin-pillar-r', x: LANDMARKS.groveRuins.x + 3.2, z: LANDMARKS.groveRuins.z, radius: 1.05 },
  { id: 'ruin-pillar-b', x: LANDMARKS.groveRuins.x, z: LANDMARKS.groveRuins.z - 4.2, radius: 1.1 },
  { id: 'coop-relic-pillar', x: QUEST_DATA.quests.twinPlates.relicPosition.x, z: QUEST_DATA.quests.twinPlates.relicPosition.z, radius: 1.05 },
  { id: 'observatory-astrolabe', x: LANDMARKS.observatory.x, z: LANDMARKS.observatory.z, radius: 2.25 },
  { id: 'coastal-lighthouse', x: LANDMARKS.lighthouse.x, z: LANDMARKS.lighthouse.z, radius: 3.35 },
];

const dynamicColliders: CylinderCollider[] = [];

export function registerDynamicColliders(list: CylinderCollider[]): void {
  dynamicColliders.length = 0;
  for (const c of list) {
    dynamicColliders.push(c);
  }
}

export function sampleWalkableHeight(x: number, z: number): { y: number; onPlatform: boolean } {
  const terrainY = sampleTerrainHeight(x, z);
  let bestY = terrainY;
  let onPlatform = false;

  for (let i = 0; i < WALKABLE_PLATFORMS.length; i++) {
    const py = WALKABLE_PLATFORMS[i].sampleY(x, z);
    if (py !== null && py >= terrainY - 0.25 && py > bestY) {
      bestY = py;
      onPlatform = true;
    }
  }
  return { y: bestY, onPlatform };
}

export function resolveWorldCollisions(
  target: THREE.Vector3,
  previous: THREE.Vector3,
  playerRadius = 0.55,
): { groundY: number; hitWaterBoundary: boolean } {
  for (let iter = 0; iter < 2; iter++) {
    const pushList = (arr: CylinderCollider[]) => {
      for (let i = 0; i < arr.length; i++) {
        const c = arr[i];
        const dx = target.x - c.x;
        const dz = target.z - c.z;
        const minDist = c.radius + playerRadius;
        const distSq = dx * dx + dz * dz;
        if (distSq < minDist * minDist) {
          const dist = Math.sqrt(distSq);
          if (dist < 0.0001) {
            target.x = c.x + minDist;
          } else {
            const push = (minDist - dist) / dist;
            target.x += dx * push;
            target.z += dz * push;
          }
        }
      }
    };
    pushList(staticColliders);
    pushList(dynamicColliders);
  }

  const r = Math.hypot(target.x, target.z);
  if (r > PLAYABLE_RADIUS) {
    const s = PLAYABLE_RADIUS / r;
    target.x *= s;
    target.z *= s;
  }

  let surface = sampleWalkableHeight(target.x, target.z);
  let hitWaterBoundary = false;

  if (!surface.onPlatform && surface.y < WATER_LEVEL - 0.32) {
    hitWaterBoundary = true;
    const surfX = sampleWalkableHeight(target.x, previous.z);
    const surfZ = sampleWalkableHeight(previous.x, target.z);
    if (surfX.onPlatform || surfX.y >= WATER_LEVEL - 0.32) {
      target.z = previous.z;
      surface = surfX;
    } else if (surfZ.onPlatform || surfZ.y >= WATER_LEVEL - 0.32) {
      target.x = previous.x;
      surface = surfZ;
    } else {
      target.x = previous.x;
      target.z = previous.z;
      surface = sampleWalkableHeight(target.x, target.z);
    }
  }

  return { groundY: surface.y, hitWaterBoundary };
}

// ---------------------------------------------------------------------------
// World Interactables Catalog (Data-Driven from /src/data/quests.json)
// ---------------------------------------------------------------------------

export function buildWorldInteractables(astrolabeActivated = false): WorldInteractable[] {
  const yAt = (x: number, z: number, offset = 0) => sampleTerrainHeight(x, z) + offset;
  const astrolabe = QUEST_DATA.quests.brokenAstrolabe;
  const keepers = QUEST_DATA.quests.keepersTrial;
  const twin = QUEST_DATA.quests.twinPlates;

  const list: WorldInteractable[] = [
    {
      id: 'nexus-fountain',
      label: 'Nexus Wishing Fountain',
      actionVerb: 'Make a Wish',
      position: [0, LANDMARKS.nexusPlaza.y + 1.2, 0],
      radius: 5.2,
      kind: 'fountain',
      rewardCoins: 15,
      rewardXp: 25,
      loreText: 'Clear spring waters shimmer with starlight. Travelers toss sun coins here before setting out.',
    },
    {
      id: 'nexus-notice-board',
      label: 'Town Notice Board & Quests',
      actionVerb: 'Read Quests',
      position: [LANDMARKS.noticeBoard.x, LANDMARKS.nexusPlaza.y + 1.4, LANDMARKS.noticeBoard.z],
      radius: 3.8,
      kind: 'notice',
    },
    {
      id: 'nexus-avatar-kiosk',
      label: 'Avatar Upgrade Kiosk',
      actionVerb: 'Customize Avatar',
      position: [LANDMARKS.avatarKiosk.x, LANDMARKS.nexusPlaza.y + 1.4, LANDMARKS.avatarKiosk.z],
      radius: 4.0,
      kind: 'avatar',
    },
    {
      id: 'nexus-diamond-shop',
      label: 'Diamond Shop Pavilion',
      actionVerb: 'Open Diamond Shop',
      position: [LANDMARKS.diamondShop.x, LANDMARKS.nexusPlaza.y + 1.4, LANDMARKS.diamondShop.z],
      radius: 4.6,
      kind: 'shop',
    },
    {
      id: 'nexus-outfitter-stall',
      label: 'Explorer Outfitter Stall',
      actionVerb: 'Browse Upgrades',
      position: [11.8, LANDMARKS.nexusPlaza.y + 1.4, 8.4],
      radius: 4.2,
      kind: 'outfitter',
    },
    // NPC Scholars (Learning Challenge)
    ...keepers.npcs.map((npc) => ({
      id: npc.id,
      label: `${npc.name} (${npc.role})`,
      actionVerb: 'Start Learning Trial',
      position: [npc.position[0], yAt(npc.position[0], npc.position[1], 1.4), npc.position[1]] as [
        number,
        number,
        number,
      ],
      radius: 3.9,
      kind: 'npc-scholar' as const,
      npcId: npc.id,
    })),
    // Solo Mystery — 3 Glowing Observatory Clues
    ...astrolabe.clues.map((clue) => ({
      id: clue.id,
      label: clue.title,
      actionVerb: 'Inspect Clue',
      position: [clue.position[0], yAt(clue.position[0], clue.position[1], 1.4), clue.position[1]] as [
        number,
        number,
        number,
      ],
      radius: 3.5,
      kind: 'astrolabe-clue' as const,
      rewardCoins: clue.rewards.coins,
      rewardDiamonds: clue.rewards.diamonds,
      rewardXp: clue.rewards.xp,
      loreText: clue.text,
    })),
    // Ancient Astrolabe Logic Puzzle
    {
      id: 'observatory-astrolabe',
      label: 'Ancient Celestial Astrolabe',
      actionVerb: 'Align Astrolabe Rings',
      position: [
        LANDMARKS.observatory.x,
        yAt(LANDMARKS.observatory.x, LANDMARKS.observatory.z, 2.0),
        LANDMARKS.observatory.z,
      ],
      radius: 4.8,
      kind: 'astrolabe',
    },
    // Co-op Twin Pressure Plates Relic (for inspecting & toggling solo AI companion)
    {
      id: 'coop-twin-plates-relic',
      label: 'Twin-Seal Sanctum Relic',
      actionVerb: 'Inspect Co-op Seal',
      position: [
        twin.relicPosition.x,
        yAt(twin.relicPosition.x, twin.relicPosition.z, 1.5),
        twin.relicPosition.z,
      ],
      radius: 3.8,
      kind: 'coop-relic',
    },
    // Whispering Grove — 3 Clue Totems
    {
      id: 'totem-moss',
      label: 'Moss-Woven Clue Totem',
      actionVerb: 'Inspect Clue Totem',
      position: [34, yAt(34, 15, 1.3), 15],
      radius: 3.4,
      kind: 'totem',
      rewardCoins: 35,
      rewardDiamonds: 5,
      rewardXp: 60,
      loreText: 'Clue: "Stand together upon the Twin Pressure Plates of the Grove to awaken the Sanctum Relic."',
    },
    {
      id: 'totem-ruin',
      label: 'Sanctum Arch Clue Totem',
      actionVerb: 'Inspect Clue Totem',
      position: [52, yAt(52, -5, 1.3), -5],
      radius: 3.6,
      kind: 'totem',
      rewardCoins: 45,
      rewardDiamonds: 8,
      rewardXp: 75,
      loreText: 'Clue: "Archivist Rowan keeps ancient riddles near the sunlit grove clearing."',
    },
    {
      id: 'totem-glade',
      label: 'Starleaf Clue Totem',
      actionVerb: 'Inspect Clue Totem',
      position: [47, yAt(47, -20, 1.3), -20],
      radius: 3.4,
      kind: 'totem',
      rewardCoins: 40,
      rewardDiamonds: 6,
      rewardXp: 70,
      loreText: 'Clue: "Crystals born on the northern ridge hum in harmony with the Astrolabe core."',
    },
    // Crystal Quarry — Mining Crystal Nodes
    {
      id: 'crystal-node-west',
      label: 'Azure Crystal Vein',
      actionVerb: 'Mine Crystal',
      position: [-12, yAt(-12, -47, 1.0), -47],
      radius: 3.6,
      kind: 'crystal',
      rewardCoins: 30,
      rewardDiamonds: 12,
      rewardXp: 65,
      loreText: 'You harvested pure resonant prism shards from the terraced quarry cliff!',
    },
    {
      id: 'crystal-node-east',
      label: 'Sunprism Crystal Vein',
      actionVerb: 'Mine Crystal',
      position: [13, yAt(13, -51, 1.0), -51],
      radius: 3.6,
      kind: 'crystal',
      rewardCoins: 30,
      rewardDiamonds: 15,
      rewardXp: 70,
      loreText: 'Radiant crystalline fragments chime brightly as you gather them.',
    },
    // Sunlit Coast — Lighthouse Secret
    {
      id: 'coastal-secret-shrine',
      label: 'Smuggler’s Tide Chest',
      actionVerb: 'Inspect Coastal Secret',
      position: [-43.5, yAt(-43.5, 31.5, 0.9), 31.5],
      radius: 3.8,
      kind: 'coastal',
      rewardCoins: 65,
      rewardDiamonds: 20,
      rewardXp: 110,
      loreText: 'Guided by the lighthouse beam, you uncovered an old navigator’s cache glittering with sea diamonds!',
    },
  ];

  if (astrolabeActivated) {
    const chest = astrolabe.hiddenChest;
    list.push({
      id: chest.id,
      label: chest.title,
      actionVerb: 'Open Hidden Chest',
      position: [chest.position[0], yAt(chest.position[0], chest.position[1], 1.1), chest.position[1]],
      radius: 3.8,
      kind: 'astrolabe-chest',
      rewardCoins: chest.rewards.coins,
      rewardDiamonds: chest.rewards.diamonds,
      rewardXp: chest.rewards.xp,
      loreText: chest.lore,
    });
  }

  return list;
}
