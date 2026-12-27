import type { AvatarCustomization, EmoteId, HatId, TrailId } from '../player';

export type CapeStyleId = 'classic' | 'celestial' | 'emerald';
export type UpgradeId = 'glider-wings' | 'sprint-boots' | 'grappling-lantern' | 'magnifying-relic';
export type SocialCollectibleId = 'campfire' | 'portable-bench' | 'pet-lumi-fox' | 'pet-star-wisp';
export type PetId = 'none' | 'pet-lumi-fox' | 'pet-star-wisp';
export type StoreCategory = 'cosmetics' | 'upgrades' | 'social';

export interface CurrencyWallet {
  diamonds: number;
  sunCoins: number;
}

export interface LoreBadge {
  id: string;
  title: string;
  icon: string;
  description: string;
  earnedAt: string;
}

export interface ShopCatalogItem {
  id: string;
  name: string;
  category: StoreCategory;
  subType: 'hat' | 'cape' | 'trail' | 'emote' | 'upgrade' | 'deployable' | 'pet';
  value: string;
  diamondCost: number;
  coinCost: number;
  description: string;
  rarity: 'common' | 'rare' | 'mythic';
}

export interface PersistedQuestProgress {
  discoveredIds: string[];
  minedIds: string[];
  astrolabeClueIds: string[];
  astrolabeActivated: boolean;
  astrolabeChestOpened: boolean;
  completedTriviaTiers: string[];
  twinPlatesSolved: boolean;
  coastalSecretFound: boolean;
}

export interface PlayerProgressionSnapshot {
  version: number;
  playerId: string;
  playerName: string;
  wallet: CurrencyWallet;
  xp: number;
  level: number;
  unlockedHats: HatId[];
  unlockedCapes: CapeStyleId[];
  unlockedTrails: TrailId[];
  unlockedEmotes: EmoteId[];
  unlockedUpgrades: UpgradeId[];
  unlockedSocial: SocialCollectibleId[];
  equippedPet: PetId;
  equippedCapeStyle: CapeStyleId;
  magnifyingRelicActive: boolean;
  customization: AvatarCustomization;
  badges: LoreBadge[];
  quests: PersistedQuestProgress;
}

/**
 * Abstract persistence boundary so Phase 4 can swap localStorage for a cloud database
 * (Firestore, Postgres, Supabase, etc.) without touching gameplay or UI code.
 */
export interface EconomyService {
  load(): PlayerProgressionSnapshot;
  save(snapshot: PlayerProgressionSnapshot): void;
  reset(): PlayerProgressionSnapshot;
}

export const XP_PER_LEVEL = 120;
const STORAGE_KEY = 'ready_all_players_progression_v2';

export const STORE_CATALOG: ShopCatalogItem[] = [
  // ---- Avatar Cosmetics ----
  {
    id: 'hat-sunhat',
    name: 'Coastal Sunhat',
    category: 'cosmetics',
    subType: 'hat',
    value: 'sunhat',
    diamondCost: 10,
    coinCost: 40,
    description: 'Hand-woven straw hat prized along the Sunlit Coast.',
    rarity: 'common',
  },
  {
    id: 'hat-wizard',
    name: 'Starweaver Hat',
    category: 'cosmetics',
    subType: 'hat',
    value: 'wizard',
    diamondCost: 20,
    coinCost: 0,
    description: 'Pointed observatory brim trimmed with gilded thread.',
    rarity: 'rare',
  },
  {
    id: 'hat-crown',
    name: 'Crystal Circlet',
    category: 'cosmetics',
    subType: 'hat',
    value: 'crown',
    diamondCost: 35,
    coinCost: 0,
    description: 'Radiant quarry prism set into a hammered gold crown.',
    rarity: 'mythic',
  },
  {
    id: 'cape-celestial',
    name: 'Celestial Star Cape',
    category: 'cosmetics',
    subType: 'cape',
    value: 'celestial',
    diamondCost: 18,
    coinCost: 0,
    description: 'Deep twilight cloak woven with luminous starry trim.',
    rarity: 'rare',
  },
  {
    id: 'cape-emerald',
    name: 'Grove Warden Mantle',
    category: 'cosmetics',
    subType: 'cape',
    value: 'emerald',
    diamondCost: 14,
    coinCost: 45,
    description: 'Moss-green traveler mantle blessed by the Whispering Grove.',
    rarity: 'common',
  },
  {
    id: 'trail-petals',
    name: 'Grove Petals Aura',
    category: 'cosmetics',
    subType: 'trail',
    value: 'petals',
    diamondCost: 15,
    coinCost: 0,
    description: 'Drifting blossom sparks trailing behind your stride.',
    rarity: 'rare',
  },
  {
    id: 'trail-aqua',
    name: 'Tidefoam Spark Aura',
    category: 'cosmetics',
    subType: 'trail',
    value: 'aqua',
    diamondCost: 25,
    coinCost: 0,
    description: 'Luminous cerulean sea-spray shimmer.',
    rarity: 'mythic',
  },
  {
    id: 'emote-levitate',
    name: 'Starlight Levitate',
    category: 'cosmetics',
    subType: 'emote',
    value: 'levitate',
    diamondCost: 22,
    coinCost: 0,
    description: 'Hover serenely above the ground in a starlit meditation pose.',
    rarity: 'mythic',
  },

  // ---- Exploration Upgrades ----
  {
    id: 'upgrade-glider',
    name: 'Glider Wings',
    category: 'upgrades',
    subType: 'upgrade',
    value: 'glider-wings',
    diamondCost: 20,
    coinCost: 50,
    description: 'Hold Space while airborne to unfurl luminous wings and glide across valleys!',
    rarity: 'rare',
  },
  {
    id: 'upgrade-boots',
    name: 'Windstride Sprint Boots',
    category: 'upgrades',
    subType: 'upgrade',
    value: 'sprint-boots',
    diamondCost: 16,
    coinCost: 40,
    description: 'Boosts Shift sprint speed by +35% with gilded wind soles.',
    rarity: 'common',
  },
  {
    id: 'upgrade-grapple',
    name: 'Grappling Lantern',
    category: 'upgrades',
    subType: 'upgrade',
    value: 'grappling-lantern',
    diamondCost: 24,
    coinCost: 0,
    description: 'Press F (or Grapple button) near golden Grapple Rings to zip across cliffs!',
    rarity: 'rare',
  },
  {
    id: 'upgrade-magnifying',
    name: 'Magnifying Relic',
    category: 'upgrades',
    subType: 'upgrade',
    value: 'magnifying-relic',
    diamondCost: 18,
    coinCost: 30,
    description: 'Projects luminous skyward beacons over nearby hidden clues, totems, and chests.',
    rarity: 'rare',
  },

  // ---- Social Collectibles ----
  {
    id: 'social-campfire',
    name: 'Cozy Campfire',
    category: 'social',
    subType: 'deployable',
    value: 'campfire',
    diamondCost: 12,
    coinCost: 35,
    description: 'Place a crackling stone-ring campfire anywhere to gather with friends.',
    rarity: 'common',
  },
  {
    id: 'social-bench',
    name: 'Portable Timber Bench',
    category: 'social',
    subType: 'deployable',
    value: 'portable-bench',
    diamondCost: 10,
    coinCost: 30,
    description: 'Set down a carved plaza bench overlooking any scenic ridge or beach.',
    rarity: 'common',
  },
  {
    id: 'social-pet-fox',
    name: 'Lumi Fox Companion',
    category: 'social',
    subType: 'pet',
    value: 'pet-lumi-fox',
    diamondCost: 30,
    coinCost: 0,
    description: 'A playful stylized lantern-tailed fox that trots happily beside you!',
    rarity: 'mythic',
  },
  {
    id: 'social-pet-wisp',
    name: 'Starlight Wisp Pet',
    category: 'social',
    subType: 'pet',
    value: 'pet-star-wisp',
    diamondCost: 22,
    coinCost: 0,
    description: 'A glowing celestial spirit orb that orbits cheerfully over your shoulder.',
    rarity: 'rare',
  },
];

export function createDefaultProgressionSnapshot(): PlayerProgressionSnapshot {
  return {
    version: 2,
    playerId: `skyfarer_${Math.floor(Math.random() * 90000 + 10000)}`,
    playerName: 'Skyfarer',
    wallet: {
      diamonds: 30,
      sunCoins: 75,
    },
    xp: 35,
    level: 1,
    unlockedHats: ['none', 'explorer'],
    unlockedCapes: ['classic'],
    unlockedTrails: ['none', 'stardust'],
    unlockedEmotes: ['wave', 'cheer', 'dance', 'spin'],
    unlockedUpgrades: [],
    unlockedSocial: [],
    equippedPet: 'none',
    equippedCapeStyle: 'classic',
    magnifyingRelicActive: true,
    customization: {
      outfitColor: '#2e6f9e',
      capeColor: '#e0644c',
      skinTone: '#f2c9a6',
      hat: 'explorer',
      trail: 'stardust',
    },
    badges: [],
    quests: {
      discoveredIds: [],
      minedIds: [],
      astrolabeClueIds: [],
      astrolabeActivated: false,
      astrolabeChestOpened: false,
      completedTriviaTiers: [],
      twinPlatesSolved: false,
      coastalSecretFound: false,
    },
  };
}

export class LocalStorageEconomyService implements EconomyService {
  load(): PlayerProgressionSnapshot {
    const fallback = createDefaultProgressionSnapshot();
    if (typeof window === 'undefined') return fallback;
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return fallback;
      const parsed = JSON.parse(raw) as Partial<PlayerProgressionSnapshot>;
      if (!parsed || typeof parsed !== 'object') return fallback;
      return {
        ...fallback,
        ...parsed,
        wallet: { ...fallback.wallet, ...(parsed.wallet ?? {}) },
        customization: { ...fallback.customization, ...(parsed.customization ?? {}) },
        quests: { ...fallback.quests, ...(parsed.quests ?? {}) },
        unlockedHats: parsed.unlockedHats ?? fallback.unlockedHats,
        unlockedCapes: parsed.unlockedCapes ?? fallback.unlockedCapes,
        unlockedTrails: parsed.unlockedTrails ?? fallback.unlockedTrails,
        unlockedEmotes: parsed.unlockedEmotes ?? fallback.unlockedEmotes,
        unlockedUpgrades: parsed.unlockedUpgrades ?? fallback.unlockedUpgrades,
        unlockedSocial: parsed.unlockedSocial ?? fallback.unlockedSocial,
        badges: parsed.badges ?? fallback.badges,
      };
    } catch {
      return fallback;
    }
  }

  save(snapshot: PlayerProgressionSnapshot): void {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(snapshot));
    } catch {
      // Ignore quota / privacy mode errors gracefully
    }
  }

  reset(): PlayerProgressionSnapshot {
    const fresh = createDefaultProgressionSnapshot();
    this.save(fresh);
    return fresh;
  }
}

export const defaultEconomyService: EconomyService = new LocalStorageEconomyService();

export function applyProgressionRewards(
  prev: PlayerProgressionSnapshot,
  coins = 0,
  diamonds = 0,
  xpGain = 0,
  badge?: Omit<LoreBadge, 'earnedAt'>,
): PlayerProgressionSnapshot {
  const totalXp = prev.xp + xpGain;
  const levelGain = Math.floor(totalXp / XP_PER_LEVEL);
  const alreadyHasBadge = badge ? prev.badges.some((b) => b.id === badge.id) : true;
  const nextBadges =
    badge && !alreadyHasBadge
      ? [...prev.badges, { ...badge, earnedAt: new Date().toISOString() }]
      : prev.badges;

  return {
    ...prev,
    wallet: {
      diamonds: prev.wallet.diamonds + diamonds,
      sunCoins: prev.wallet.sunCoins + coins,
    },
    xp: totalXp % XP_PER_LEVEL,
    level: prev.level + levelGain,
    badges: nextBadges,
  };
}
