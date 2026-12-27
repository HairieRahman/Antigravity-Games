import rawQuests from '../data/quests.json';

export interface RewardBundle {
  coins: number;
  diamonds: number;
  xp: number;
}

export interface QuestBadgeDef {
  id: string;
  title: string;
  icon: string;
  description: string;
}

export interface AstrolabeClueDef {
  id: string;
  title: string;
  position: [number, number];
  hint: string;
  text: string;
  answerSymbol: string;
  rewards: RewardBundle;
}

export interface AstrolabeRingOption {
  value: string;
  label: string;
}

export interface AstrolabeRingDef {
  id: string;
  label: string;
  correct: string;
  options: AstrolabeRingOption[];
}

export interface TriviaQuestionDef {
  id: string;
  prompt: string;
  choices: string[];
  correctIndex: number;
  explanation: string;
}

export interface TriviaTierDef {
  id: string;
  tierNumber: number;
  title: string;
  subject: string;
  rewards: RewardBundle;
  badge?: QuestBadgeDef;
  questions: TriviaQuestionDef[];
}

export interface ScholarNpcDef {
  id: string;
  name: string;
  role: string;
  position: [number, number];
  greeting: string;
}

export interface QuestsDatabase {
  version: string;
  theme: string;
  quests: {
    brokenAstrolabe: {
      id: string;
      title: string;
      category: string;
      region: string;
      summary: string;
      clues: AstrolabeClueDef[];
      puzzle: {
        prompt: string;
        rings: AstrolabeRingDef[];
        rewards: RewardBundle;
      };
      hiddenChest: {
        id: string;
        title: string;
        position: [number, number];
        lore: string;
        rewards: RewardBundle;
        badge: QuestBadgeDef;
      };
    };
    keepersTrial: {
      id: string;
      title: string;
      category: string;
      region: string;
      summary: string;
      npcs: ScholarNpcDef[];
      tiers: TriviaTierDef[];
    };
    twinPlates: {
      id: string;
      title: string;
      category: string;
      region: string;
      summary: string;
      plateAlpha: { x: number; z: number; radius: number };
      plateBeta: { x: number; z: number; radius: number };
      relicPosition: { x: number; z: number };
      holdDurationSeconds: number;
      lore: string;
      rewards: RewardBundle;
      badge: QuestBadgeDef;
    };
  };
}

export const QUEST_DATA = rawQuests as QuestsDatabase;

export interface MysteryEntry {
  id: string;
  region: string;
  title: string;
  hint: string;
}

export const WORLD_MYSTERIES: MysteryEntry[] = [
  {
    id: 'broken-astrolabe',
    region: 'Crystal Quarry (North)',
    title: QUEST_DATA.quests.brokenAstrolabe.title,
    hint: QUEST_DATA.quests.brokenAstrolabe.summary,
  },
  {
    id: 'keepers-trial',
    region: 'Nexus Square & Whispering Grove',
    title: QUEST_DATA.quests.keepersTrial.title,
    hint: QUEST_DATA.quests.keepersTrial.summary,
  },
  {
    id: 'twin-plates-grove',
    region: 'Whispering Grove (East)',
    title: QUEST_DATA.quests.twinPlates.title,
    hint: QUEST_DATA.quests.twinPlates.summary,
  },
  {
    id: 'totem-moss',
    region: 'Whispering Grove (East)',
    title: 'Moss-Woven Clue Totem',
    hint: 'Follow the southern woodland fork off the eastern dirt trail.',
  },
  {
    id: 'coastal-secret-shrine',
    region: 'Sunlit Coast (South-West)',
    title: 'Smuggler’s Tide Chest',
    hint: 'Follow the lighthouse beacon on the south-western headland.',
  },
];
