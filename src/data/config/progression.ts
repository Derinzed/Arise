import type {
  FitnessGoalId,
  FitnessLevel,
  HunterRank,
  WeeklyFeedbackOption,
} from '../../types/arise';

export const CURRENT_SCHEMA_VERSION = 1;

export const SPECIAL_QUEST_TRIGGER_CHANCE = 0.01; // Exact 1% chance on daily quest completion

export const DAILY_QUEST_COMPLETION_BONUS_XP = 120;
export const STREAK_BONUS_XP_PER_DAY = 15;
export const MAX_STREAK_BONUS_XP = 150;

export interface RankTier {
  rank: HunterRank;
  title: string;
  minLevel: number;
  accentHex: string;
}

export const HUNTER_RANKS: RankTier[] = [
  { rank: 'E', title: 'E-Rank Awakened', minLevel: 1, accentHex: '#94A3B8' },
  { rank: 'D', title: 'D-Rank Striker', minLevel: 5, accentHex: '#38BDF8' },
  { rank: 'C', title: 'C-Rank Vanguard', minLevel: 10, accentHex: '#22D3EE' },
  { rank: 'B', title: 'B-Rank Elite', minLevel: 18, accentHex: '#60A5FA' },
  { rank: 'A', title: 'A-Rank Commander', minLevel: 30, accentHex: '#818CF8' },
  { rank: 'S', title: 'S-Rank Monarch', minLevel: 45, accentHex: '#C084FC' },
];

export interface GoalConfig {
  id: FitnessGoalId;
  label: string;
  summary: string;
  preferredCategories: Array<'bodyweight' | 'cardio' | 'weights'>;
  repMultiplier: number;
  cardioMultiplier: number;
}

export const FITNESS_GOALS: GoalConfig[] = [
  {
    id: 'build_strength',
    label: 'Build Strength',
    summary: 'Heavy bodyweight progressions and foundational weighted pulls & presses.',
    preferredCategories: ['bodyweight', 'weights', 'cardio'],
    repMultiplier: 1.05,
    cardioMultiplier: 0.85,
  },
  {
    id: 'lose_weight',
    label: 'Burn Fat & Conditioning',
    summary: 'High-output circuits paired with daily walking, jogging, and running.',
    preferredCategories: ['cardio', 'bodyweight', 'weights'],
    repMultiplier: 1.0,
    cardioMultiplier: 1.25,
  },
  {
    id: 'build_endurance',
    label: 'Build Endurance',
    summary: 'Stamina-focused running, walking volume, and sustained bodyweight reps.',
    preferredCategories: ['cardio', 'bodyweight'],
    repMultiplier: 1.15,
    cardioMultiplier: 1.3,
  },
  {
    id: 'gain_muscle',
    label: 'Gain Muscle',
    summary: 'Hypertrophy-oriented bodyweight leverage moves and dumbbell work.',
    preferredCategories: ['bodyweight', 'weights'],
    repMultiplier: 1.1,
    cardioMultiplier: 0.8,
  },
  {
    id: 'improve_mobility',
    label: 'Core & Mobility',
    summary: 'Balanced bodyweight control, lunges, planks, and brisk recovery walks.',
    preferredCategories: ['bodyweight', 'cardio'],
    repMultiplier: 0.9,
    cardioMultiplier: 0.95,
  },
  {
    id: 'general_fitness',
    label: 'Balanced Conditioning',
    summary: 'Well-rounded daily regimen of push, pull, legs, core, and cardio.',
    preferredCategories: ['bodyweight', 'cardio', 'weights'],
    repMultiplier: 1.0,
    cardioMultiplier: 1.0,
  },
];

export const FITNESS_LEVEL_CONFIG: Record<
  FitnessLevel,
  { label: string; description: string; baseMultiplier: number; maxDifficulty: number }
> = {
  beginner: {
    label: 'E-Rank Beginner',
    description: 'New to structured workouts or returning after a long break.',
    baseMultiplier: 0.72,
    maxDifficulty: 2,
  },
  novice: {
    label: 'D-Rank Novice',
    description: 'Comfortable with basic bodyweight movements and light cardio.',
    baseMultiplier: 0.95,
    maxDifficulty: 3,
  },
  intermediate: {
    label: 'C-Rank Intermediate',
    description: 'Trains regularly with solid push-up, squat, and running stamina.',
    baseMultiplier: 1.2,
    maxDifficulty: 4,
  },
  advanced: {
    label: 'B-Rank Advanced',
    description: 'High work capacity ready for intense calisthenics and 5–10km runs.',
    baseMultiplier: 1.48,
    maxDifficulty: 5,
  },
};

export const WEEKLY_FEEDBACK_CONFIG: Record<
  WeeklyFeedbackOption,
  { label: string; description: string; multiplierDelta: number }
> = {
  initial: {
    label: 'Initial Calibration',
    description: 'Baseline program derived from your hunter stats and goals.',
    multiplierDelta: 1.0,
  },
  too_easy: {
    label: 'Too Easy — Increase Intensity',
    description: 'Boost next month targets by +15% to accelerate progression.',
    multiplierDelta: 1.15,
  },
  just_right: {
    label: 'Just Right — Steady Progression',
    description: 'Apply a clean +5% progressive overload for the new month.',
    multiplierDelta: 1.05,
  },
  challenging: {
    label: 'Challenging — Hold Current Load',
    description: 'Keep targets consistent so your body consolidates strength.',
    multiplierDelta: 1.0,
  },
  too_tough: {
    label: 'Too Tough — Reduce Load',
    description: 'Dial back volume by -12% to protect recovery and consistency.',
    multiplierDelta: 0.88,
  },
};

export const DAY_OF_WEEK_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

export function xpRequiredForLevel(level: number): number {
  const safeLevel = Math.max(1, Math.floor(level));
  return Math.round(250 + (safeLevel - 1) * 140 + Math.pow(safeLevel - 1, 1.35) * 45);
}

export function getRankForLevel(level: number): RankTier {
  let current = HUNTER_RANKS[0];
  for (const tier of HUNTER_RANKS) {
    if (level >= tier.minLevel) {
      current = tier;
    }
  }
  return current;
}
