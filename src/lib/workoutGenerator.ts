import {
  FITNESS_GOALS,
  FITNESS_LEVEL_CONFIG,
  WEEKLY_FEEDBACK_CONFIG,
} from '../data/config/progression';
import { EXERCISE_BY_ID, EXERCISE_LIBRARY } from '../data/exercises';
import type {
  DailyQuestDay,
  DailyQuestExercise,
  ExerciseDefinition,
  FitnessGoalId,
  HunterProfile,
  MonthlyPlan,
  WeeklyFeedbackOption,
} from '../types/arise';
import { addDaysToDateKey, getDayOfWeekFromDateKey } from './dateUtils';

export interface MonthlyPlanGenerationInput {
  profile: Pick<
    HunterProfile,
    'uid' | 'gender' | 'weightKg' | 'heightCm' | 'age' | 'fitnessLevel' | 'goals' | 'level'
  >;
  startDate: string; // YYYY-MM-DD
  offDays: number[]; // 0..6
  monthNumber: number;
  previousIntensityMultiplier?: number;
  weeklyFeedback?: WeeklyFeedbackOption;
  feedbackNote?: string;
  daysCount?: number; // Default 30
}

const FOCUS_ROTATION = [
  { title: 'Upper Push & Conditioning', tags: ['Chest', 'Shoulders', 'Triceps'], includeCardio: true },
  { title: 'Lower Body & Core Forge', tags: ['Quadriceps', 'Glutes', 'Core'], includeCardio: true },
  { title: 'Pull, Back & Stamina', tags: ['Lats', 'Back', 'Mid Back', 'Cardiovascular'], includeCardio: true },
  { title: 'Full Body Gate Circuit', tags: ['Full Body', 'Core', 'Chest', 'Quadriceps'], includeCardio: true },
] as const;

export function computeBiometricScalingFactor(profile: MonthlyPlanGenerationInput['profile']): number {
  const levelCfg = FITNESS_LEVEL_CONFIG[profile.fitnessLevel] ?? FITNESS_LEVEL_CONFIG.beginner;
  let factor = levelCfg.baseMultiplier;

  // Age adjustment: gentle recovery scaling for older or very young hunters
  if (profile.age >= 55) {
    factor *= 0.85;
  } else if (profile.age >= 42) {
    factor *= 0.93;
  } else if (profile.age <= 17) {
    factor *= 0.9;
  }

  // BMI-informed joint load protection for bodyweight & running volume
  const heightM = Math.max(1.2, profile.heightCm / 100);
  const bmi = profile.weightKg / (heightM * heightM);
  if (bmi >= 32) {
    factor *= 0.84;
  } else if (bmi >= 28) {
    factor *= 0.92;
  }

  // Subtle biological baseline calibration while keeping progression fair for all genders
  if (profile.gender === 'female') {
    factor *= 0.94;
  }

  return Math.max(0.55, Math.min(2.0, Number(factor.toFixed(3))));
}

export function computeGoalMultipliers(goals: FitnessGoalId[]): {
  repMultiplier: number;
  cardioMultiplier: number;
} {
  const matched = FITNESS_GOALS.filter((g) => goals.includes(g.id));
  if (matched.length === 0) {
    return { repMultiplier: 1.0, cardioMultiplier: 1.0 };
  }
  const repMultiplier =
    matched.reduce((sum, g) => sum + g.repMultiplier, 0) / matched.length;
  const cardioMultiplier =
    matched.reduce((sum, g) => sum + g.cardioMultiplier, 0) / matched.length;
  return {
    repMultiplier: Number(repMultiplier.toFixed(2)),
    cardioMultiplier: Number(cardioMultiplier.toFixed(2)),
  };
}

export function calculateExerciseTarget(
  exercise: ExerciseDefinition,
  profile: MonthlyPlanGenerationInput['profile'],
  intensityMultiplier: number
): number {
  const bioFactor = computeBiometricScalingFactor(profile);
  const { repMultiplier, cardioMultiplier } = computeGoalMultipliers(profile.goals);
  const categoryMult = exercise.category === 'cardio' ? cardioMultiplier : repMultiplier;
  const levelGrowth = (Math.max(1, profile.level) - 1) * exercise.scalingPerLevel;

  const raw = (exercise.baseTarget + levelGrowth) * bioFactor * categoryMult * intensityMultiplier;
  const clamped = Math.max(exercise.minTarget, Math.min(exercise.maxTarget, raw));

  if (exercise.metricType === 'km') {
    return Math.round(clamped * 2) / 2; // clean 0.5 km steps
  }
  if (exercise.metricType === 'seconds') {
    return Math.max(15, Math.round(clamped / 5) * 5); // clean 5s steps
  }
  return Math.max(1, Math.round(clamped));
}

function pickCardioExercise(
  maxDifficulty: number,
  goals: FitnessGoalId[],
  dayIndex: number
): ExerciseDefinition {
  const cardios = EXERCISE_LIBRARY.filter(
    (ex) => ex.category === 'cardio' && ex.difficulty <= Math.max(2, maxDifficulty)
  );
  if (cardios.length === 0) {
    return EXERCISE_BY_ID['brisk-walking'] ?? EXERCISE_LIBRARY[0];
  }
  const wantsEndurance = goals.includes('build_endurance') || goals.includes('lose_weight');
  if (wantsEndurance && maxDifficulty >= 4 && dayIndex % 2 === 1) {
    const run = cardios.find((c) => c.id === 'distance-running');
    if (run) return run;
  }
  return cardios[dayIndex % cardios.length];
}

function selectDayExercises(
  profile: MonthlyPlanGenerationInput['profile'],
  trainingDayIndex: number,
  intensityMultiplier: number
): { focusTitle: string; exercises: DailyQuestExercise[] } {
  const levelCfg = FITNESS_LEVEL_CONFIG[profile.fitnessLevel] ?? FITNESS_LEVEL_CONFIG.beginner;
  const effectiveMaxDiff = Math.min(5, levelCfg.maxDifficulty + Math.floor((profile.level - 1) / 5));
  const focus = FOCUS_ROTATION[trainingDayIndex % FOCUS_ROTATION.length];

  const wantsWeights =
    profile.goals.includes('build_strength') || profile.goals.includes('gain_muscle');

  const bodyweightPool = EXERCISE_LIBRARY.filter(
    (ex) => ex.category === 'bodyweight' && ex.difficulty <= effectiveMaxDiff
  );
  const weightPool = EXERCISE_LIBRARY.filter(
    (ex) => ex.category === 'weights' && ex.difficulty <= Math.max(3, effectiveMaxDiff)
  );

  // Score bodyweight exercises by focus muscle match + goal tag match
  const scoredBodyweight = [...bodyweightPool].sort((a, b) => {
    const score = (ex: ExerciseDefinition) => {
      let s = 0;
      if (ex.muscleGroups.some((m) => (focus.tags as readonly string[]).some((t) => m.includes(t)))) {
        s += 4;
      }
      if (ex.goalTags.some((gt) => profile.goals.includes(gt))) {
        s += 2;
      }
      return s;
    };
    return score(b) - score(a);
  });

  const chosen: ExerciseDefinition[] = [];
  const chosenIds = new Set<string>();

  const addUnique = (ex?: ExerciseDefinition) => {
    if (ex && !chosenIds.has(ex.id)) {
      chosen.push(ex);
      chosenIds.add(ex.id);
    }
  };

  // Pick 2-3 bodyweight exercises (bodyweight-focused!)
  const offset = trainingDayIndex % Math.max(1, Math.min(3, scoredBodyweight.length));
  for (let i = 0; i < scoredBodyweight.length && chosen.length < 3; i++) {
    addUnique(scoredBodyweight[(i + offset) % scoredBodyweight.length]);
  }

  // Optionally include 1 weighted exercise for strength/muscle days or every other training day
  if (weightPool.length > 0 && (wantsWeights || trainingDayIndex % 2 === 0)) {
    const weightedPick = weightPool[trainingDayIndex % weightPool.length];
    addUnique(weightedPick);
  }

  // Always include 1 walking/jogging/running cardio movement
  addUnique(pickCardioExercise(effectiveMaxDiff, profile.goals, trainingDayIndex));

  // Ensure at least 1 exercise even if library were tiny
  if (chosen.length === 0 && EXERCISE_LIBRARY.length > 0) {
    addUnique(EXERCISE_LIBRARY[0]);
  }

  const exercises: DailyQuestExercise[] = chosen.map((ex) => ({
    exerciseId: ex.id,
    target: calculateExerciseTarget(ex, profile, intensityMultiplier),
    completed: 0,
    isCompleted: false,
  }));

  return {
    focusTitle: focus.title,
    exercises,
  };
}

export function calculateNextIntensityMultiplier(
  previousMultiplier = 1.0,
  feedback: WeeklyFeedbackOption = 'initial'
): number {
  const delta = WEEKLY_FEEDBACK_CONFIG[feedback]?.multiplierDelta ?? 1.0;
  return Number(Math.max(0.65, Math.min(2.2, previousMultiplier * delta)).toFixed(2));
}

export function generateMonthlyPlan(input: MonthlyPlanGenerationInput): MonthlyPlan {
  const daysCount = Math.max(7, Math.min(31, input.daysCount ?? 30));
  const sanitizedOffDays = Array.from(
    new Set(input.offDays.filter((d) => Number.isInteger(d) && d >= 0 && d <= 6))
  ).slice(0, 4); // max 4 off days/week so user always trains at least 3 days/week

  const feedback = input.weeklyFeedback ?? 'initial';
  const intensityMultiplier = calculateNextIntensityMultiplier(
    input.previousIntensityMultiplier ?? 1.0,
    feedback
  );

  const days: DailyQuestDay[] = [];
  let trainingIndex = 0;

  for (let i = 0; i < daysCount; i++) {
    const date = addDaysToDateKey(input.startDate, i);
    const dayOfWeek = getDayOfWeekFromDateKey(date);
    const isOffDay = sanitizedOffDays.includes(dayOfWeek);

    if (isOffDay) {
      days.push({
        date,
        dayNumber: i + 1,
        dayOfWeek,
        isOffDay: true,
        focusTitle: 'Scheduled Recovery Day',
        exercises: [],
        status: 'rest',
        xpEarned: 0,
        customized: false,
      });
    } else {
      const { focusTitle, exercises } = selectDayExercises(
        input.profile,
        trainingIndex,
        intensityMultiplier
      );
      trainingIndex += 1;
      days.push({
        date,
        dayNumber: i + 1,
        dayOfWeek,
        isOffDay: false,
        focusTitle,
        exercises,
        status: 'pending',
        xpEarned: 0,
        customized: false,
      });
    }
  }

  const endDate = addDaysToDateKey(input.startDate, daysCount - 1);
  const planId = `month_${input.monthNumber}_${input.startDate.replace(/-/g, '')}`;

  return {
    id: planId,
    hunterId: input.profile.uid,
    monthNumber: input.monthNumber,
    startDate: input.startDate,
    endDate,
    offDays: sanitizedOffDays,
    intensityMultiplier,
    weeklyFeedback: feedback,
    feedbackNote: (input.feedbackNote ?? '').trim().slice(0, 300),
    status: 'active',
    days,
  };
}

/**
 * Allows the user to customize a training day's quest using registered exercises.
 * Strictly enforces that at least 1 valid exercise must remain in the day's quest.
 */
export function modifyDayQuestExercises(
  day: DailyQuestDay,
  nextExercises: DailyQuestExercise[]
): DailyQuestDay {
  if (day.isOffDay) {
    throw new Error('Cannot modify exercises on a scheduled recovery off-day.');
  }

  const validExercises = nextExercises.filter(
    (item) => Boolean(EXERCISE_BY_ID[item.exerciseId]) && item.target > 0
  );

  if (validExercises.length === 0) {
    throw new Error('Daily quest cannot be empty. At least one exercise must remain.');
  }

  const normalized = validExercises.map((item) => {
    const def = EXERCISE_BY_ID[item.exerciseId];
    const clampedTarget = Math.max(def.minTarget, Math.min(def.maxTarget, item.target));
    const clampedCompleted = Math.max(0, Math.min(clampedTarget, item.completed));
    return {
      exerciseId: item.exerciseId,
      target: clampedTarget,
      completed: clampedCompleted,
      isCompleted: clampedCompleted >= clampedTarget,
    };
  });

  const allDone = normalized.every((ex) => ex.isCompleted);

  return {
    ...day,
    exercises: normalized,
    customized: true,
    status: allDone ? 'completed' : 'pending',
  };
}
