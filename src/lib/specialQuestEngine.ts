import { SPECIAL_QUEST_TRIGGER_CHANCE } from '../data/config/progression';
import { SPECIAL_QUEST_TEMPLATES } from '../data/config/specialQuests';
import type { ActiveSpecialQuest, HunterProfile } from '../types/arise';
import { applyXpAndProgression } from './progressionEngine';

/**
 * Rolls the exact 1% chance for a Special Quest upon completing a Daily Quest.
 * Injectable RNG enables deterministic unit tests and admin live triggers.
 */
export function rollSpecialQuest(
  dateKey: string,
  rng: () => number = Math.random,
  forceTrigger = false
): ActiveSpecialQuest | null {
  const roll = rng();
  if (!forceTrigger && roll >= SPECIAL_QUEST_TRIGGER_CHANCE) {
    return null;
  }

  const pickIndex = Math.floor(rng() * SPECIAL_QUEST_TEMPLATES.length) % SPECIAL_QUEST_TEMPLATES.length;
  const template = SPECIAL_QUEST_TEMPLATES[pickIndex];

  return {
    id: `sq_${dateKey}_${Math.floor(rng() * 100000)}`,
    templateId: template.id,
    title: template.title,
    subtitle: template.subtitle,
    description: template.description,
    exerciseId: template.exerciseId,
    targetValue: template.targetValue,
    completedValue: 0,
    xpReward: template.xpReward,
    statBonus: { ...template.statBonus },
    rewardGearId: template.rewardGearId,
    triggeredDate: dateKey,
    status: 'available',
  };
}

/**
 * Completing a Special Quest grants heavy XP, big stat increases, and exclusive gear.
 */
export function completeSpecialQuest(
  profile: HunterProfile,
  dateKey: string
): {
  profile: HunterProfile;
  leveledUp: boolean;
  levelsGained: number[];
} {
  const sq = profile.activeSpecialQuest;
  if (!sq || sq.status !== 'available') {
    return { profile, leveledUp: false, levelsGained: [] };
  }

  const unlockedGearSet = new Set(profile.unlockedGearIds);
  const revokedGearSet = new Set(profile.revokedGearIds);
  if (sq.rewardGearId) {
    unlockedGearSet.add(sq.rewardGearId);
    revokedGearSet.delete(sq.rewardGearId);
  }

  const preXpProfile: HunterProfile = {
    ...profile,
    specialQuestsCompleted: profile.specialQuestsCompleted + 1,
    unlockedGearIds: Array.from(unlockedGearSet),
    revokedGearIds: Array.from(revokedGearSet),
    activeSpecialQuest: {
      ...sq,
      completedValue: sq.targetValue,
      status: 'completed',
    },
  };

  const result = applyXpAndProgression(preXpProfile, sq.xpReward, dateKey, sq.statBonus);
  return {
    profile: result.profile,
    leveledUp: result.leveledUp,
    levelsGained: result.levelsGained,
  };
}

/**
 * Failing or declining a Special Quest MUST incur ZERO penalties:
 * XP, level, stats, streak, and unlocked level-up rewards remain 100% untouched.
 */
export function failSpecialQuestWithoutPenalty(profile: HunterProfile): HunterProfile {
  const sq = profile.activeSpecialQuest;
  if (!sq || sq.status !== 'available') {
    return profile;
  }

  return {
    ...profile,
    activeSpecialQuest: {
      ...sq,
      status: 'failed',
    },
  };
}
