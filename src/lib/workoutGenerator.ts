import {
  FITNESS_GOALS,
  FITNESS_LEVEL_CONFIG,
  FITNESS_LEVEL_TO_RANK,
  getRankForLevel,
  PHYSIQUE_STRATEGY_TABLE,
  RANK_ORDER,
  WEEKLY_FEEDBACK_CONFIG,
} from '../data/config/progression';
import { EXERCISE_BY_ID, EXERCISE_LIBRARY } from '../data/exercises';
import type {
  DailyQuestDay,
  DailyQuestExercise,
  EquipmentType,
  ExerciseDefinition,
  FitnessGoalId,
  HunterProfile,
  HunterRank,
  MonthlyPlan,
  PhysiqueFrameTier,
  PhysiquePrescription,
  PhysiqueRankBand,
  WeeklyFeedbackOption,
} from '../types/arise';
import { addDaysToDateKey, getDayOfWeekFromDateKey } from './dateUtils';

export interface MonthlyPlanGenerationInput {
  profile: Pick<
    HunterProfile,
    'uid' | 'gender' | 'weightKg' | 'heightCm' | 'age' | 'fitnessLevel' | 'goals' | 'level' | 'equipmentType'
  >;
  startDate: string; // YYYY-MM-DD
  offDays: number[]; // 0..6
  monthNumber: number;
  previousIntensityMultiplier?: number;
  weeklyFeedback?: WeeklyFeedbackOption;
  feedbackNote?: string;
  daysCount?: number; // Default 30
}

export type ExerciseEquipmentRequirement = 'none' | 'pull_up_bar' | 'dumbbells';

/**
 * Classifies what equipment an exercise requires so quest generation strictly honors
 * the player's available equipment (including Bodyweight Only).
 */
export function getExerciseRequiredEquipment(
  exercise: ExerciseDefinition
): ExerciseEquipmentRequirement {
  const eq = exercise.equipment.toLowerCase();
  if (
    exercise.category === 'weights' ||
    eq.includes('dumbbell') ||
    eq.includes('kettlebell') ||
    eq.includes('barbell')
  ) {
    return 'dumbbells';
  }
  if (
    exercise.id === 'pull-ups' ||
    exercise.id === 'inverted-rows' ||
    eq.includes('pull-up bar') ||
    eq.includes('low bar') ||
    eq.includes('rings')
  ) {
    return 'pull_up_bar';
  }
  return 'none';
}

export function isExerciseAllowedForEquipment(
  exercise: ExerciseDefinition,
  equipmentType: EquipmentType = 'full_gym'
): boolean {
  const req = getExerciseRequiredEquipment(exercise);
  if (req === 'none') return true;
  if (equipmentType === 'full_gym') return true;
  if (equipmentType === 'bodyweight_only') return false;
  if (equipmentType === 'pull_up_bar') return req === 'pull_up_bar';
  if (equipmentType === 'dumbbells') return req === 'dumbbells';
  return true;
}

const FOCUS_ROTATION = [
  { title: 'Upper Push & Conditioning', tags: ['Chest', 'Shoulders', 'Triceps'], includeCardio: true },
  { title: 'Lower Body & Core Forge', tags: ['Quadriceps', 'Glutes', 'Core'], includeCardio: true },
  { title: 'Pull, Back & Stamina', tags: ['Lats', 'Back', 'Mid Back', 'Cardiovascular'], includeCardio: true },
  { title: 'Full Body Gate Circuit', tags: ['Full Body', 'Core', 'Chest', 'Quadriceps'], includeCardio: true },
] as const;

const PHYSIQUE_FOCUS_ROTATION: Record<
  PhysiqueFrameTier,
  ReadonlyArray<{ title: string; tags: readonly string[] }>
> = {
  lean_build: [
    { title: 'Upper Width & Chest Build', tags: ['Shoulders', 'Chest', 'Triceps'] },
    { title: 'Lower Mass & Core Stability', tags: ['Quadriceps', 'Glutes', 'Core'] },
    { title: 'Back Thickness & Arms', tags: ['Lats', 'Back', 'Mid Back', 'Biceps'] },
    { title: 'Full-Body Hypertrophy Surge', tags: ['Shoulders', 'Chest', 'Quadriceps', 'Lats'] },
  ],
  athletic_sculpt: [
    { title: 'Shoulders, Chest & V-Taper', tags: ['Shoulders', 'Chest', 'Triceps'] },
    { title: 'Legs, Glutes & Core Sculpt', tags: ['Quadriceps', 'Glutes', 'Core', 'Abdominals'] },
    { title: 'Back Width & Arm Definition', tags: ['Lats', 'Back', 'Mid Back', 'Triceps'] },
    { title: 'Athletic Physique Circuit', tags: ['Core', 'Full Body', 'Shoulders', 'Quadriceps'] },
  ],
  lean_cut: [
    { title: 'Upper Tone & Fat-Burn Push', tags: ['Chest', 'Shoulders', 'Core'] },
    { title: 'Lower Burn & Core Brace', tags: ['Quadriceps', 'Glutes', 'Core'] },
    { title: 'Posture Back & Conditioning', tags: ['Back', 'Lats', 'Mid Back', 'Core'] },
    { title: 'Full-Body Lean-Down Circuit', tags: ['Full Body', 'Core', 'Cardio', 'Quadriceps'] },
  ],
};

const RANK_MAX_DIFFICULTY: Record<HunterRank, number> = {
  E: 2,
  D: 3,
  C: 3,
  B: 5,
  A: 5,
  S: 5,
};

export function computeBmi(weightKg: number, heightCm: number): number {
  const heightM = Math.max(1.2, heightCm / 100);
  return Number((weightKg / (heightM * heightM)).toFixed(1));
}

export function resolveEffectiveHunterRank(
  profile: Pick<HunterProfile, 'level' | 'fitnessLevel'>
): HunterRank {
  const levelRank = getRankForLevel(profile.level).rank;
  const startingRank = FITNESS_LEVEL_TO_RANK[profile.fitnessLevel] ?? 'E';
  return RANK_ORDER[levelRank] >= RANK_ORDER[startingRank] ? levelRank : startingRank;
}

/**
 * Computes a personalized physical appearance prescription from weight, height (BMI),
 * and the hunter's current rank (level + starting fitness rank).
 */
export function getPhysiquePrescription(
  profile: Pick<HunterProfile, 'weightKg' | 'heightCm' | 'level' | 'fitnessLevel' | 'equipmentType'>
): PhysiquePrescription {
  const bmi = computeBmi(profile.weightKg, profile.heightCm);
  const frameTier: PhysiqueFrameTier =
    bmi < 20.5 ? 'lean_build' : bmi < 26.5 ? 'athletic_sculpt' : 'lean_cut';

  const effectiveRank = resolveEffectiveHunterRank(profile);
  const rankBand: PhysiqueRankBand =
    effectiveRank === 'E' || effectiveRank === 'D'
      ? 'foundation'
      : effectiveRank === 'C'
        ? 'intermediate'
        : 'elite';

  const rule = PHYSIQUE_STRATEGY_TABLE[frameTier][rankBand];
  const eqType = profile.equipmentType ?? 'full_gym';

  const filterAllowed = (ids: string[]) =>
    ids.filter((id) => {
      const ex = EXERCISE_BY_ID[id];
      return Boolean(ex && isExerciseAllowedForEquipment(ex, eqType));
    });

  // Extra joint-impact protection for higher BMI frames before elite ranks
  const priorityCardioIds = filterAllowed(
    bmi >= 31 && rankBand !== 'elite' ? ['brisk-walking'] : [...rule.priorityCardioIds]
  );
  const priorityBodyweightIds = filterAllowed([...rule.priorityBodyweightIds]);
  const priorityWeightIds = filterAllowed([...rule.priorityWeightIds]);

  return {
    frameTier,
    rankBand,
    effectiveRank,
    bmi,
    label: rule.label,
    focusSummary: rule.focusSummary,
    priorityBodyweightIds,
    priorityWeightIds,
    priorityCardioIds: priorityCardioIds.length > 0 ? priorityCardioIds : ['brisk-walking'],
    includeWeightEveryDay: rule.includeWeightEveryDay && priorityWeightIds.length > 0,
    repMultiplier: rule.repMultiplier,
    cardioMultiplier: rule.cardioMultiplier,
  };
}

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
  const bmi = computeBmi(profile.weightKg, profile.heightCm);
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

export function computeGoalMultipliers(
  goals: FitnessGoalId[],
  profile?: Pick<HunterProfile, 'weightKg' | 'heightCm' | 'level' | 'fitnessLevel'>
): {
  repMultiplier: number;
  cardioMultiplier: number;
} {
  const matched = FITNESS_GOALS.filter((g) => goals.includes(g.id));
  if (matched.length === 0) {
    return { repMultiplier: 1.0, cardioMultiplier: 1.0 };
  }
  const physique =
    profile && goals.includes('physical_appearance')
      ? getPhysiquePrescription(profile)
      : null;

  const repMultiplier =
    matched.reduce(
      (sum, g) =>
        sum + (g.id === 'physical_appearance' && physique ? physique.repMultiplier : g.repMultiplier),
      0
    ) / matched.length;
  const cardioMultiplier =
    matched.reduce(
      (sum, g) =>
        sum +
        (g.id === 'physical_appearance' && physique ? physique.cardioMultiplier : g.cardioMultiplier),
      0
    ) / matched.length;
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
  const { repMultiplier, cardioMultiplier } = computeGoalMultipliers(profile.goals, profile);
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
  dayIndex: number,
  equipmentType: EquipmentType,
  physique?: PhysiquePrescription | null
): ExerciseDefinition {
  if (physique && physique.priorityCardioIds.length > 0) {
    const physiqueCardios = physique.priorityCardioIds
      .map((id) => EXERCISE_BY_ID[id])
      .filter(
        (ex): ex is ExerciseDefinition =>
          Boolean(ex && ex.category === 'cardio' && isExerciseAllowedForEquipment(ex, equipmentType))
      );
    if (physiqueCardios.length > 0) {
      return physiqueCardios[dayIndex % physiqueCardios.length];
    }
  }

  const cardios = EXERCISE_LIBRARY.filter(
    (ex) =>
      ex.category === 'cardio' &&
      ex.difficulty <= Math.max(2, maxDifficulty) &&
      isExerciseAllowedForEquipment(ex, equipmentType)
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
  const equipmentType: EquipmentType = profile.equipmentType ?? 'full_gym';
  const levelCfg = FITNESS_LEVEL_CONFIG[profile.fitnessLevel] ?? FITNESS_LEVEL_CONFIG.beginner;
  const effectiveRank = resolveEffectiveHunterRank(profile);
  const effectiveMaxDiff = Math.min(
    5,
    Math.max(
      levelCfg.maxDifficulty + Math.floor((profile.level - 1) / 5),
      RANK_MAX_DIFFICULTY[effectiveRank]
    )
  );

  const hasPhysiqueGoal = profile.goals.includes('physical_appearance');
  const physique = hasPhysiqueGoal ? getPhysiquePrescription(profile) : null;

  const focus = physique
    ? PHYSIQUE_FOCUS_ROTATION[physique.frameTier][
        trainingDayIndex % PHYSIQUE_FOCUS_ROTATION[physique.frameTier].length
      ]
    : FOCUS_ROTATION[trainingDayIndex % FOCUS_ROTATION.length];

  const wantsWeights =
    profile.goals.includes('build_strength') ||
    profile.goals.includes('gain_muscle') ||
    Boolean(physique?.includeWeightEveryDay);

  const bodyweightPool = EXERCISE_LIBRARY.filter(
    (ex) =>
      ex.category === 'bodyweight' &&
      ex.difficulty <= effectiveMaxDiff &&
      isExerciseAllowedForEquipment(ex, equipmentType)
  );
  const weightPool = EXERCISE_LIBRARY.filter(
    (ex) =>
      ex.category === 'weights' &&
      ex.difficulty <= Math.max(3, effectiveMaxDiff) &&
      isExerciseAllowedForEquipment(ex, equipmentType)
  );

  // Score bodyweight exercises by physique priority (when selected), focus muscle match, and goal tag match
  const scoredBodyweight = [...bodyweightPool].sort((a, b) => {
    const score = (ex: ExerciseDefinition) => {
      let s = 0;
      if (physique) {
        const priIdx = physique.priorityBodyweightIds.indexOf(ex.id);
        if (priIdx !== -1) {
          s += Math.max(3, 11 - priIdx);
        }
      }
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

  // Include 1 weighted exercise for strength/muscle/physique days or every other training day
  if (weightPool.length > 0 && (wantsWeights || trainingDayIndex % 2 === 0)) {
    const physiqueWeights = physique
      ? physique.priorityWeightIds
          .map((id) => EXERCISE_BY_ID[id])
          .filter((ex): ex is ExerciseDefinition => Boolean(ex && weightPool.some((w) => w.id === ex.id)))
      : [];
    const activeWeightPool = physiqueWeights.length > 0 ? physiqueWeights : weightPool;
    const weightedPick = activeWeightPool[trainingDayIndex % activeWeightPool.length];
    addUnique(weightedPick);
  }

  // Always include 1 walking/jogging/running cardio movement tailored to frame & rank
  addUnique(
    pickCardioExercise(effectiveMaxDiff, profile.goals, trainingDayIndex, equipmentType, physique)
  );

  // Ensure at least 1 equipment-compatible exercise even if filters are narrow
  if (chosen.length === 0) {
    const fallback = EXERCISE_LIBRARY.find((ex) => isExerciseAllowedForEquipment(ex, equipmentType));
    addUnique(fallback ?? EXERCISE_LIBRARY[0]);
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

/**
 * Regenerates the remaining days of an active monthly plan starting at todayDateKey
 * whenever equipment or profile settings change, keeping all past, completed, and missed
 * days intact. When forceEquipmentRegeneration is true (equipment changed), every remaining
 * uncompleted/non-missed day is regenerated to match the new equipment, carrying over any
 * partial progress logged today on exercises that remain in the regenerated quest.
 */
export function regenerateRemainingMonthlyPlan(
  plan: MonthlyPlan,
  updatedProfile: MonthlyPlanGenerationInput['profile'],
  offDays: number[],
  todayDateKey: string,
  options: { forceEquipmentRegeneration?: boolean } = {}
): { days: DailyQuestDay[]; offDays: number[] } {
  const refreshed = generateMonthlyPlan({
    profile: updatedProfile,
    startDate: plan.startDate,
    offDays,
    monthNumber: plan.monthNumber,
    previousIntensityMultiplier: plan.intensityMultiplier,
    weeklyFeedback: 'challenging', // holds current multiplier unchanged
    daysCount: plan.days.length,
  });

  const forceEquip = Boolean(options.forceEquipmentRegeneration);

  const mergedDays = plan.days.map((day, idx) => {
    const freshDay = refreshed.days[idx];
    const hasAnyProgress = day.exercises.some((ex) => ex.completed > 0);

    // Always preserve historical, completed, or missed days
    if (
      !freshDay ||
      day.date < todayDateKey ||
      day.status === 'completed' ||
      day.status === 'missed'
    ) {
      return day;
    }

    // If equipment did not change, also preserve manually customized or in-progress days
    if (!forceEquip && (day.customized || hasAnyProgress)) {
      return day;
    }

    // Carry over partial progress on exercises that still exist in the regenerated day
    const priorProgressById = new Map<string, number>();
    for (const ex of day.exercises) {
      if (ex.completed > 0) {
        priorProgressById.set(ex.exerciseId, ex.completed);
      }
    }

    const nextExercises = freshDay.exercises.map((ex) => {
      const carried = priorProgressById.get(ex.exerciseId) ?? 0;
      const clamped = Math.min(ex.target, carried);
      return {
        ...ex,
        completed: clamped,
        isCompleted: clamped >= ex.target,
      };
    });

    return {
      ...day,
      isOffDay: freshDay.isOffDay,
      status: freshDay.status,
      focusTitle: freshDay.focusTitle,
      exercises: nextExercises,
      customized: false,
    };
  });

  return {
    days: mergedDays,
    offDays: refreshed.offDays,
  };
}
