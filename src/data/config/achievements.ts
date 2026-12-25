import type { AchievementDefinition, HunterProfile } from '../../types/arise';

export const ACHIEVEMENTS_CATALOG: AchievementDefinition[] = [
  {
    id: 'first_quest',
    title: 'System Awakened',
    description: 'Complete your first personalized Daily Quest.',
    xpBonus: 75,
    category: 'quest',
  },
  {
    id: 'streak_3',
    title: 'Three-Day Discipline',
    description: 'Complete 3 scheduled training days in a row.',
    xpBonus: 120,
    category: 'streak',
  },
  {
    id: 'streak_7',
    title: 'Unbroken Week',
    description: 'Maintain a 7-day training streak without missing a scheduled quest.',
    xpBonus: 250,
    category: 'streak',
  },
  {
    id: 'streak_14',
    title: 'Shadow Momentum',
    description: 'Sustain a 14-day completed training streak.',
    xpBonus: 450,
    category: 'streak',
  },
  {
    id: 'workouts_10',
    title: 'Dungeon Clearer',
    description: 'Complete 10 total Daily Quests.',
    xpBonus: 200,
    category: 'quest',
  },
  {
    id: 'workouts_30',
    title: 'Full Month Conqueror',
    description: 'Complete 30 total Daily Quests.',
    xpBonus: 500,
    category: 'quest',
  },
  {
    id: 'level_5',
    title: 'D-Rank Promotion',
    description: 'Reach Hunter Level 5.',
    xpBonus: 180,
    category: 'level',
  },
  {
    id: 'level_10',
    title: 'C-Rank Vanguard',
    description: 'Reach Hunter Level 10.',
    xpBonus: 350,
    category: 'level',
  },
  {
    id: 'level_20',
    title: 'B-Rank Ascendant',
    description: 'Reach Hunter Level 20.',
    xpBonus: 700,
    category: 'level',
  },
  {
    id: 'gate_breaker',
    title: 'Red Gate Breaker',
    description: 'Conquer a rare 1% Special Quest.',
    xpBonus: 300,
    category: 'special',
  },
  {
    id: 'armory_collector',
    title: 'Armory Collector',
    description: 'Hold at least 6 unlocked gear items simultaneously.',
    xpBonus: 150,
    category: 'customization',
  },
];

export function evaluateUnlockedAchievements(profile: HunterProfile): AchievementDefinition[] {
  const owned = new Set(profile.unlockedAchievementIds);
  const newlyUnlocked: AchievementDefinition[] = [];

  for (const ach of ACHIEVEMENTS_CATALOG) {
    if (owned.has(ach.id)) continue;

    let met = false;
    switch (ach.id) {
      case 'first_quest':
        met = profile.workoutsCompleted >= 1;
        break;
      case 'streak_3':
        met = profile.streak >= 3 || profile.longestStreak >= 3;
        break;
      case 'streak_7':
        met = profile.streak >= 7 || profile.longestStreak >= 7;
        break;
      case 'streak_14':
        met = profile.streak >= 14 || profile.longestStreak >= 14;
        break;
      case 'workouts_10':
        met = profile.workoutsCompleted >= 10;
        break;
      case 'workouts_30':
        met = profile.workoutsCompleted >= 30;
        break;
      case 'level_5':
        met = profile.level >= 5;
        break;
      case 'level_10':
        met = profile.level >= 10;
        break;
      case 'level_20':
        met = profile.level >= 20;
        break;
      case 'gate_breaker':
        met = profile.specialQuestsCompleted >= 1;
        break;
      case 'armory_collector':
        met = profile.unlockedGearIds.length >= 6;
        break;
    }

    if (met) {
      newlyUnlocked.push(ach);
    }
  }

  return newlyUnlocked;
}
