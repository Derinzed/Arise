import { evaluateUnlockedAchievements } from '../data/config/achievements';
import {
  GEAR_BY_ID,
  getGearUnlockedAtLevel,
  getGearUnlockedByWorkouts,
} from '../data/config/gear';
import {
  DAILY_QUEST_COMPLETION_BONUS_XP,
  MAX_STREAK_BONUS_XP,
  STREAK_BONUS_XP_PER_DAY,
  xpRequiredForLevel,
} from '../data/config/progression';
import { EXERCISE_BY_ID } from '../data/exercises';
import { DEFAULT_AVATAR_CONFIG } from './profileMigration';
import { compareDateKeys } from './dateUtils';
import type {
  DailyQuestDay,
  HunterProfile,
  HunterStats,
  LevelUpReward,
  MonthlyPlan,
  PenaltyNotice,
} from '../types/arise';

export interface XpAwardResult {
  profile: HunterProfile;
  leveledUp: boolean;
  levelsGained: number[];
  newRewards: LevelUpReward[];
  newAchievements: string[];
}

export function applyXpAndProgression(
  profile: HunterProfile,
  xpAmount: number,
  dateKey: string,
  statGains?: Partial<HunterStats>
): XpAwardResult {
  const safeXp = Math.max(0, Math.round(xpAmount));
  let level = profile.level;
  let xp = profile.xp + safeXp;
  let totalXp = profile.totalXp + safeXp;

  const stats: HunterStats = {
    str: profile.stats.str + (statGains?.str ?? 0),
    agi: profile.stats.agi + (statGains?.agi ?? 0),
    vit: profile.stats.vit + (statGains?.vit ?? 0),
    end: profile.stats.end + (statGains?.end ?? 0),
  };

  const unlockedGearSet = new Set(profile.unlockedGearIds);
  const revokedGearSet = new Set(profile.revokedGearIds);
  const levelUpRewards = [...profile.levelUpRewards];
  const levelsGained: number[] = [];
  const newRewards: LevelUpReward[] = [];

  while (xp >= xpRequiredForLevel(level)) {
    xp -= xpRequiredForLevel(level);
    level += 1;
    levelsGained.push(level);

    // Grant level-up stat bonus (+1 across core attributes)
    const levelStatBonus: Partial<HunterStats> = { str: 1, agi: 1, vit: 1, end: 1 };
    stats.str += 1;
    stats.agi += 1;
    stats.vit += 1;
    stats.end += 1;

    // Grant level-milestone gear unlocks
    const unlockedAtLevel = getGearUnlockedAtLevel(level);
    const gearIds = unlockedAtLevel.map((g) => g.id);
    for (const gid of gearIds) {
      unlockedGearSet.add(gid);
      revokedGearSet.delete(gid);
    }

    const reward: LevelUpReward = {
      id: `lvl_${level}_${dateKey}_${levelUpRewards.length + 1}`,
      level,
      earnedDate: dateKey,
      gearIds,
      statBonus: levelStatBonus,
      active: true,
    };
    levelUpRewards.push(reward);
    newRewards.push(reward);
  }

  // Grant special weapons & armor unlocked by completing Daily Exercise Quests
  for (const questGear of getGearUnlockedByWorkouts(profile.workoutsCompleted)) {
    if (!unlockedGearSet.has(questGear.id)) {
      unlockedGearSet.add(questGear.id);
      revokedGearSet.delete(questGear.id);
    }
  }

  let updatedProfile: HunterProfile = {
    ...profile,
    level,
    xp,
    totalXp,
    stats,
    unlockedGearIds: Array.from(unlockedGearSet),
    revokedGearIds: Array.from(revokedGearSet),
    levelUpRewards,
  };

  // Evaluate newly earned achievements (and award their bonus XP once without infinite recursion)
  const newlyUnlocked = evaluateUnlockedAchievements(updatedProfile);
  const newAchievementIds = newlyUnlocked.map((a) => a.id);
  if (newlyUnlocked.length > 0) {
    const bonusXp = newlyUnlocked.reduce((sum, a) => sum + a.xpBonus, 0);
    updatedProfile = {
      ...updatedProfile,
      unlockedAchievementIds: [...updatedProfile.unlockedAchievementIds, ...newAchievementIds],
      xp: updatedProfile.xp + bonusXp,
      totalXp: updatedProfile.totalXp + bonusXp,
    };
    // Process any additional level-up triggered by achievement XP
    if (updatedProfile.xp >= xpRequiredForLevel(updatedProfile.level)) {
      const followUp = applyXpAndProgression(updatedProfile, 0, dateKey);
      return {
        profile: followUp.profile,
        leveledUp: levelsGained.length > 0 || followUp.leveledUp,
        levelsGained: [...levelsGained, ...followUp.levelsGained],
        newRewards: [...newRewards, ...followUp.newRewards],
        newAchievements: [...newAchievementIds, ...followUp.newAchievements],
      };
    }
  }

  return {
    profile: updatedProfile,
    leveledUp: levelsGained.length > 0,
    levelsGained,
    newRewards,
    newAchievements: newAchievementIds,
  };
}

export function calculateDailyQuestXpAndStats(
  day: DailyQuestDay,
  currentStreak: number
): { xp: number; statGains: Partial<HunterStats> } {
  const statGains: HunterStats = { str: 0, agi: 0, vit: 0, end: 0 };
  let exerciseXp = 0;

  for (const ex of day.exercises) {
    const def = EXERCISE_BY_ID[ex.exerciseId];
    if (!def) continue;
    exerciseXp += def.xpReward;
    statGains[def.primaryStat] += 1;
  }

  const streakBonus = Math.min(MAX_STREAK_BONUS_XP, currentStreak * STREAK_BONUS_XP_PER_DAY);
  return {
    xp: exerciseXp + DAILY_QUEST_COMPLETION_BONUS_XP + streakBonus,
    statGains,
  };
}

/**
 * Enforces the System Penalty rule:
 * "Rewards from leveling up, should be removed if they fail to perform a workout that day."
 *
 * Scans scheduled training days prior to `currentDateKey` that were neither off-days nor completed.
 * For each missed training day, marks the day as 'missed', resets the active streak, and revokes
 * the hunter's most recent active level-up reward(s) (removing its bonus stats and locking/unequipping
 * any level-up gear granted by that reward).
 */
export function evaluateMissedWorkouts(
  profile: HunterProfile,
  plan: MonthlyPlan,
  currentDateKey: string
): {
  profile: HunterProfile;
  plan: MonthlyPlan;
  penaltyTriggered: boolean;
  missedDates: string[];
} {
  const missedDates: string[] = [];
  const updatedDays = plan.days.map((day) => {
    if (
      !day.isOffDay &&
      day.status === 'pending' &&
      compareDateKeys(day.date, currentDateKey) < 0
    ) {
      missedDates.push(day.date);
      return { ...day, status: 'missed' as const };
    }
    return day;
  });

  if (missedDates.length === 0) {
    return {
      profile: {
        ...profile,
        lastEvaluatedDate:
          !profile.lastEvaluatedDate || compareDateKeys(profile.lastEvaluatedDate, currentDateKey) < 0
            ? currentDateKey
            : profile.lastEvaluatedDate,
      },
      plan,
      penaltyTriggered: false,
      missedDates: [],
    };
  }

  const nextRewards = profile.levelUpRewards.map((r) => ({ ...r }));
  const unlockedSet = new Set(profile.unlockedGearIds);
  const revokedSet = new Set(profile.revokedGearIds);
  const stats = { ...profile.stats };
  const avatar = { ...profile.avatar };

  const revokedDetails: PenaltyNotice['revokedRewards'] = [];

  // Revoke active level-up rewards earned on or before the missed day (one reward per missed day,
  // prioritizing rewards earned on that day or most recently active).
  for (const missedDate of missedDates) {
    const activeIndex = [...nextRewards]
      .reverse()
      .findIndex((r) => r.active);
    if (activeIndex !== -1) {
      const realIndex = nextRewards.length - 1 - activeIndex;
      const targetReward = nextRewards[realIndex];
      targetReward.active = false;
      targetReward.revokedOnDate = missedDate;

      // Remove bonus stats granted by that level-up reward (clamped >= 1)
      stats.str = Math.max(1, stats.str - (targetReward.statBonus.str ?? 0));
      stats.agi = Math.max(1, stats.agi - (targetReward.statBonus.agi ?? 0));
      stats.vit = Math.max(1, stats.vit - (targetReward.statBonus.vit ?? 0));
      stats.end = Math.max(1, stats.end - (targetReward.statBonus.end ?? 0));

      // Lock & unequip any gear unlocked by that level-up reward
      for (const gid of targetReward.gearIds) {
        unlockedSet.delete(gid);
        revokedSet.add(gid);
        const gear = GEAR_BY_ID[gid];
        if (gear) {
          if (gear.slot === 'armor' && avatar.armorId === gid) {
            avatar.armorId = DEFAULT_AVATAR_CONFIG.armorId;
          } else if (gear.slot === 'weapon' && avatar.weaponId === gid) {
            avatar.weaponId = DEFAULT_AVATAR_CONFIG.weaponId;
          } else if (gear.slot === 'cloak' && avatar.cloakId === gid) {
            avatar.cloakId = DEFAULT_AVATAR_CONFIG.cloakId;
          } else if (gear.slot === 'title' && avatar.title === gear.name) {
            avatar.title = DEFAULT_AVATAR_CONFIG.title;
          }
        }
      }

      revokedDetails.push({
        level: targetReward.level,
        gearIds: [...targetReward.gearIds],
        statBonus: { ...targetReward.statBonus },
      });
    }
  }

  const latestMissed = missedDates[missedDates.length - 1];
  const penaltyNotice: PenaltyNotice = {
    missedDate: latestMissed,
    revokedRewards: revokedDetails,
    message:
      revokedDetails.length > 0
        ? `Daily Quest missed on ${latestMissed}. Your streak was reset and ${revokedDetails.length} level-up reward(s) were revoked by the System.`
        : `Daily Quest missed on ${latestMissed}. Your active training streak was reset to 0.`,
    createdAtIso: new Date().toISOString(),
  };

  return {
    profile: {
      ...profile,
      streak: 0,
      stats,
      avatar,
      unlockedGearIds: Array.from(unlockedSet),
      revokedGearIds: Array.from(revokedSet),
      levelUpRewards: nextRewards,
      lastEvaluatedDate: currentDateKey,
      lastPenaltyNotice: penaltyNotice,
    },
    plan: {
      ...plan,
      days: updatedDays,
    },
    penaltyTriggered: true,
    missedDates,
  };
}
