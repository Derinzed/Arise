import {
  DEFAULT_EQUIPPED_COMBAT_IDS,
  DEFAULT_EQUIPPED_EXPLORATION_IDS,
} from '../data/config/abilities';
import { CURRENT_SCHEMA_VERSION } from '../data/config/progression';
import type { AvatarConfig, DungeonProgress, HunterProfile } from '../types/arise';

export const DEFAULT_DUNGEON_PROGRESS: DungeonProgress = {
  gold: 0,
  highestGateCleared: 0,
  totalMonstersSlain: 0,
  totalRuns: 0,
  healthPotions: 2,
  greaterHealthPotions: 0,
  staminaPotions: 1,
  ownedShopItemIds: [],
  equippedShopWeaponId: '',
  equippedShopArmorId: '',
  equippedAccessoryId: '',
  equippedExplorationAbilityIds: [...DEFAULT_EQUIPPED_EXPLORATION_IDS],
  equippedCombatAbilityIds: [...DEFAULT_EQUIPPED_COMBAT_IDS],
};

export const DEFAULT_AVATAR_CONFIG: AvatarConfig = {
  bodyType: 'athletic',
  hairStyle: 'sharp',
  hairColor: '#0F172A',
  eyeGlow: '#38BDF8',
  auraColor: '#0EA5E9',
  armorId: 'armor_initiate_tunic',
  weaponId: 'weapon_wooden_practice',
  cloakId: 'cloak_none',
  title: 'Newly Awakened',
  skinTone: '#F2CFAF',
  eyeStyle: 'sharp',
  faceMark: 'none',
  headwear: 'none',
  auraStyle: 'ring',
};

export const STARTER_GEAR_IDS = [
  'armor_initiate_tunic',
  'weapon_wooden_practice',
  'cloak_none',
  'title_awakened',
];

export function createInitialHunterProfile(uid: string, username: string): HunterProfile {
  return {
    uid,
    username,
    schemaVersion: CURRENT_SCHEMA_VERSION,
    onboardingComplete: false,
    gender: 'prefer-not-to-say',
    weightKg: 72,
    heightCm: 175,
    age: 24,
    unitSystem: 'imperial',
    fitnessLevel: 'beginner',
    equipmentType: 'full_gym',
    goals: ['general_fitness'],
    offDays: [0, 3], // Default Sun & Wed off days (user selects before generating month)
    level: 1,
    xp: 0,
    totalXp: 0,
    streak: 0,
    longestStreak: 0,
    workoutsCompleted: 0,
    specialQuestsCompleted: 0,
    stats: {
      str: 10,
      agi: 10,
      vit: 10,
      end: 10,
    },
    avatar: { ...DEFAULT_AVATAR_CONFIG },
    unlockedGearIds: [...STARTER_GEAR_IDS],
    revokedGearIds: [],
    unlockedAchievementIds: [],
    levelUpRewards: [],
    lastEvaluatedDate: '',
    activePlanId: '',
    activeSpecialQuest: null,
    lastPenaltyNotice: null,
    dungeon: { ...DEFAULT_DUNGEON_PROGRESS, ownedShopItemIds: [] },
  };
}

/**
 * Non-overwriting additive hydration: preserves ALL persisted user fields and
 * only fills newly added schema defaults for forward compatibility across deployments.
 */
export function hydrateHunterProfile(raw: Partial<HunterProfile> & { uid: string; username: string }): HunterProfile {
  const defaults = createInitialHunterProfile(raw.uid, raw.username);
  return {
    ...defaults,
    ...raw,
    equipmentType: raw.equipmentType ?? defaults.equipmentType,
    schemaVersion: Math.max(raw.schemaVersion ?? 1, CURRENT_SCHEMA_VERSION),
    stats: {
      ...defaults.stats,
      ...(raw.stats ?? {}),
    },
    avatar: {
      ...defaults.avatar,
      ...(raw.avatar ?? {}),
    },
    goals: Array.isArray(raw.goals) && raw.goals.length > 0 ? raw.goals : defaults.goals,
    offDays: Array.isArray(raw.offDays) ? raw.offDays : defaults.offDays,
    unlockedGearIds: Array.isArray(raw.unlockedGearIds)
      ? Array.from(new Set([...STARTER_GEAR_IDS, ...raw.unlockedGearIds]))
      : defaults.unlockedGearIds,
    revokedGearIds: Array.isArray(raw.revokedGearIds) ? raw.revokedGearIds : [],
    unlockedAchievementIds: Array.isArray(raw.unlockedAchievementIds) ? raw.unlockedAchievementIds : [],
    levelUpRewards: Array.isArray(raw.levelUpRewards) ? raw.levelUpRewards : [],
    activeSpecialQuest: raw.activeSpecialQuest ?? null,
    lastPenaltyNotice: raw.lastPenaltyNotice ?? null,
    dungeon: {
      ...DEFAULT_DUNGEON_PROGRESS,
      ...(raw.dungeon ?? {}),
      ownedShopItemIds: Array.isArray(raw.dungeon?.ownedShopItemIds)
        ? raw.dungeon.ownedShopItemIds
        : [],
      equippedExplorationAbilityIds: Array.isArray(raw.dungeon?.equippedExplorationAbilityIds)
        ? raw.dungeon.equippedExplorationAbilityIds
        : [...DEFAULT_EQUIPPED_EXPLORATION_IDS],
      equippedCombatAbilityIds: Array.isArray(raw.dungeon?.equippedCombatAbilityIds)
        ? raw.dungeon.equippedCombatAbilityIds
        : [...DEFAULT_EQUIPPED_COMBAT_IDS],
      ...(raw.dungeon?.currentStamina
        ? {
            currentStamina: {
              str: raw.dungeon.currentStamina.str,
              agi: raw.dungeon.currentStamina.agi,
              vit: raw.dungeon.currentStamina.vit,
              end: raw.dungeon.currentStamina.end,
            },
          }
        : {}),
    },
  };
}
