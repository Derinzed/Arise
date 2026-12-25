import type {
  EquipmentType,
  FitnessGoalId,
  FitnessLevel,
  HunterRank,
  PhysiqueFrameTier,
  PhysiqueRankBand,
  WeeklyFeedbackOption,
} from '../../types/arise';

export interface EquipmentOptionConfig {
  id: EquipmentType;
  label: string;
  summary: string;
}

export const EQUIPMENT_OPTIONS: EquipmentOptionConfig[] = [
  {
    id: 'bodyweight_only',
    label: 'Bodyweight Only',
    summary: 'Zero equipment needed. Floor calisthenics, core work, and walking/running cardio only.',
  },
  {
    id: 'pull_up_bar',
    label: 'Bodyweight + Pull-Up Bar',
    summary: 'All bodyweight moves plus Pull-Ups and Inverted Rows (no dumbbells or gym weights).',
  },
  {
    id: 'dumbbells',
    label: 'Bodyweight + Dumbbells',
    summary: 'Bodyweight moves paired with Dumbbell Squats, Rows, and Overhead Presses.',
  },
  {
    id: 'full_gym',
    label: 'Full Gym / All Equipment',
    summary: 'Complete exercise library including bodyweight, pull-up bar, and weighted dumbbell work.',
  },
];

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

export const RANK_ORDER: Record<HunterRank, number> = {
  E: 0,
  D: 1,
  C: 2,
  B: 3,
  A: 4,
  S: 5,
};

export const FITNESS_LEVEL_TO_RANK: Record<FitnessLevel, HunterRank> = {
  beginner: 'E',
  novice: 'D',
  intermediate: 'C',
  advanced: 'B',
};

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
    id: 'physical_appearance',
    label: 'Physical Appearance & Aesthetics',
    summary:
      'Adapts to your height, weight, and current Hunter Rank to sculpt the best physique for your build.',
    preferredCategories: ['bodyweight', 'weights', 'cardio'],
    repMultiplier: 1.08,
    cardioMultiplier: 1.0,
  },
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

export interface PhysiqueStrategyRule {
  label: string;
  focusSummary: string;
  priorityBodyweightIds: string[];
  priorityWeightIds: string[];
  priorityCardioIds: string[];
  includeWeightEveryDay: boolean;
  repMultiplier: number;
  cardioMultiplier: number;
}

/**
 * Data-driven physical appearance matrix keyed by BMI-derived frame tier and Hunter Rank band.
 * - lean_build (BMI < 20.5): Build visible shoulder width, chest, back, and leg fullness with light cardio.
 * - athletic_sculpt (20.5 <= BMI < 26.5): Classic V-taper, defined arms/shoulders, tight core, lean conditioning.
 * - lean_cut (BMI >= 26.5): High-output fat loss & posture/muscle preservation tailored to joint load and rank.
 */
export const PHYSIQUE_STRATEGY_TABLE: Record<
  PhysiqueFrameTier,
  Record<PhysiqueRankBand, PhysiqueStrategyRule>
> = {
  lean_build: {
    foundation: {
      label: 'Frame Building · Foundation',
      focusSummary:
        'Targets upper-body width, chest fullness, and leg mass with accessible compound moves and low-burn recovery walks to preserve calories for muscle growth.',
      priorityBodyweightIds: [
        'push-ups',
        'inverted-rows',
        'bodyweight-squats',
        'incline-push-ups',
        'plank-hold',
        'walking-lunges',
      ],
      priorityWeightIds: ['dumbbell-overhead-press', 'dumbbell-rows', 'dumbbell-goblet-squats'],
      priorityCardioIds: ['brisk-walking'],
      includeWeightEveryDay: true,
      repMultiplier: 1.08,
      cardioMultiplier: 0.7,
    },
    intermediate: {
      label: 'Lean Mass & Shoulder Width',
      focusSummary:
        'Emphasizes deltoid, upper-chest, back, and quad hypertrophy using pike push-ups, rows, and weighted presses while keeping cardio minimal for growth.',
      priorityBodyweightIds: [
        'pike-push-ups',
        'push-ups',
        'inverted-rows',
        'bodyweight-squats',
        'walking-lunges',
        'sit-ups',
      ],
      priorityWeightIds: ['dumbbell-overhead-press', 'dumbbell-rows', 'dumbbell-goblet-squats'],
      priorityCardioIds: ['brisk-walking', 'jogging'],
      includeWeightEveryDay: true,
      repMultiplier: 1.14,
      cardioMultiplier: 0.72,
    },
    elite: {
      label: 'Sovereign Hypertrophy & V-Taper',
      focusSummary:
        'High-tension calisthenics (pull-ups, diamond & pike push-ups) paired with heavy dumbbell compounds to carve broad shoulders, thick lats, and defined arms.',
      priorityBodyweightIds: [
        'pull-ups',
        'pike-push-ups',
        'diamond-push-ups',
        'push-ups',
        'inverted-rows',
        'walking-lunges',
      ],
      priorityWeightIds: ['dumbbell-overhead-press', 'dumbbell-rows', 'dumbbell-goblet-squats'],
      priorityCardioIds: ['brisk-walking', 'jogging'],
      includeWeightEveryDay: true,
      repMultiplier: 1.2,
      cardioMultiplier: 0.75,
    },
  },
  athletic_sculpt: {
    foundation: {
      label: 'Posture & Core Definition',
      focusSummary:
        'Builds crisp athletic symmetry—chest, upper back posture, tight abs, and toned legs—balanced with steady fat-burning cardio.',
      priorityBodyweightIds: [
        'push-ups',
        'inverted-rows',
        'plank-hold',
        'sit-ups',
        'walking-lunges',
        'bodyweight-squats',
      ],
      priorityWeightIds: ['dumbbell-rows', 'dumbbell-overhead-press', 'dumbbell-goblet-squats'],
      priorityCardioIds: ['brisk-walking', 'jogging'],
      includeWeightEveryDay: false,
      repMultiplier: 1.05,
      cardioMultiplier: 1.02,
    },
    intermediate: {
      label: 'V-Taper & Sculpted Core',
      focusSummary:
        'Balances shoulder/lat width, defined triceps, and athletic abdominal conditioning with steady jogging to keep body fat crisp.',
      priorityBodyweightIds: [
        'pike-push-ups',
        'push-ups',
        'inverted-rows',
        'mountain-climbers',
        'sit-ups',
        'walking-lunges',
        'plank-hold',
      ],
      priorityWeightIds: ['dumbbell-overhead-press', 'dumbbell-rows', 'dumbbell-goblet-squats'],
      priorityCardioIds: ['jogging', 'brisk-walking'],
      includeWeightEveryDay: true,
      repMultiplier: 1.1,
      cardioMultiplier: 1.06,
    },
    elite: {
      label: 'Razor-Sharp Athletic Physique',
      focusSummary:
        'Combines strict pull-ups, diamond & pike push-ups, and core burners with weighted sculptors and running for maximum definition and leanness.',
      priorityBodyweightIds: [
        'pull-ups',
        'diamond-push-ups',
        'pike-push-ups',
        'mountain-climbers',
        'sit-ups',
        'walking-lunges',
        'burpees',
      ],
      priorityWeightIds: ['dumbbell-overhead-press', 'dumbbell-rows', 'dumbbell-goblet-squats'],
      priorityCardioIds: ['jogging', 'distance-running'],
      includeWeightEveryDay: true,
      repMultiplier: 1.15,
      cardioMultiplier: 1.1,
    },
  },
  lean_cut: {
    foundation: {
      label: 'Lean-Down & Joint-Safe Tone',
      focusSummary:
        'Prioritizes steady fat loss and lean muscle preservation with joint-friendly full-body strength, posture rows, core bracing, and brisk walking.',
      priorityBodyweightIds: [
        'incline-push-ups',
        'bodyweight-squats',
        'inverted-rows',
        'plank-hold',
        'walking-lunges',
        'push-ups',
      ],
      priorityWeightIds: ['dumbbell-goblet-squats', 'dumbbell-rows', 'dumbbell-overhead-press'],
      priorityCardioIds: ['brisk-walking'],
      includeWeightEveryDay: false,
      repMultiplier: 0.98,
      cardioMultiplier: 1.22,
    },
    intermediate: {
      label: 'Metabolic Recomp & Definition',
      focusSummary:
        'Accelerates fat loss while preserving upper-body shape and leg strength through metabolic core circuits, rows, squats, and brisk walking/jogging.',
      priorityBodyweightIds: [
        'mountain-climbers',
        'push-ups',
        'walking-lunges',
        'inverted-rows',
        'bodyweight-squats',
        'plank-hold',
        'sit-ups',
      ],
      priorityWeightIds: ['dumbbell-rows', 'dumbbell-goblet-squats', 'dumbbell-overhead-press'],
      priorityCardioIds: ['brisk-walking', 'jogging'],
      includeWeightEveryDay: true,
      repMultiplier: 1.02,
      cardioMultiplier: 1.28,
    },
    elite: {
      label: 'High-Output Cut & Conditioning',
      focusSummary:
        'High-calorie-burn circuits (burpees, mountain climbers, lunges) paired with pull-ups and dumbbell strength work to shed fat rapidly without losing shape.',
      priorityBodyweightIds: [
        'burpees',
        'mountain-climbers',
        'pull-ups',
        'push-ups',
        'walking-lunges',
        'pike-push-ups',
        'plank-hold',
      ],
      priorityWeightIds: ['dumbbell-goblet-squats', 'dumbbell-rows', 'dumbbell-overhead-press'],
      priorityCardioIds: ['jogging', 'distance-running', 'brisk-walking'],
      includeWeightEveryDay: true,
      repMultiplier: 1.06,
      cardioMultiplier: 1.32,
    },
  },
};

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
