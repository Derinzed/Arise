import { describe, expect, it } from 'vitest';
import { EXERCISE_BY_ID } from '../data/exercises';
import { createInitialHunterProfile } from '../lib/profileMigration';
import {
  calculateExerciseTarget,
  calculateNextIntensityMultiplier,
  generateMonthlyPlan,
  getPhysiquePrescription,
  modifyDayQuestExercises,
} from '../lib/workoutGenerator';

describe('Personalized Monthly Workout Generator & Quest Guardrails (Unit)', () => {
  it('generates a 30-day plan honoring selected weekly off days', () => {
    const profile = {
      ...createInitialHunterProfile('hunter_1', 'jinwoo'),
      gender: 'male' as const,
      weightKg: 75,
      heightCm: 180,
      age: 24,
      fitnessLevel: 'novice' as const,
      goals: ['build_strength' as const, 'build_endurance' as const],
    };

    const plan = generateMonthlyPlan({
      profile,
      startDate: '2026-05-01',
      offDays: [0, 3], // Sun & Wed
      monthNumber: 1,
    });

    expect(plan.days).toHaveLength(30);
    expect(plan.offDays).toEqual([0, 3]);

    for (const day of plan.days) {
      if (day.dayOfWeek === 0 || day.dayOfWeek === 3) {
        expect(day.isOffDay).toBe(true);
        expect(day.status).toBe('rest');
        expect(day.exercises).toHaveLength(0);
      } else {
        expect(day.isOffDay).toBe(false);
        expect(day.status).toBe('pending');
        expect(day.exercises.length).toBeGreaterThanOrEqual(3);
        for (const ex of day.exercises) {
          expect(EXERCISE_BY_ID[ex.exerciseId]).toBeDefined();
          expect(ex.target).toBeGreaterThan(0);
        }
      }
    }
  });

  it('scales exercise targets higher for advanced hunters than beginners', () => {
    const pushups = EXERCISE_BY_ID['push-ups'];
    const beginner = {
      ...createInitialHunterProfile('u1', 'novice_user'),
      fitnessLevel: 'beginner' as const,
      level: 1,
    };
    const advanced = {
      ...createInitialHunterProfile('u2', 'elite_user'),
      fitnessLevel: 'advanced' as const,
      level: 10,
    };

    const beginnerTarget = calculateExerciseTarget(pushups, beginner, 1.0);
    const advancedTarget = calculateExerciseTarget(pushups, advanced, 1.0);
    expect(advancedTarget).toBeGreaterThan(beginnerTarget);
  });

  it('adjusts next month intensity based on weekly check-in feedback', () => {
    expect(calculateNextIntensityMultiplier(1.0, 'too_easy')).toBeGreaterThan(1.0);
    expect(calculateNextIntensityMultiplier(1.0, 'just_right')).toBeGreaterThan(1.0);
    expect(calculateNextIntensityMultiplier(1.0, 'challenging')).toBe(1.0);
    expect(calculateNextIntensityMultiplier(1.0, 'too_tough')).toBeLessThan(1.0);
  });

  it('adapts Physical Appearance exercises and targets to height, weight (BMI), and current rank', () => {
    // 1. Lean E-Rank hunter (BMI ~18.5): frame-building hypertrophy, light brisk walking, weighted work daily
    const leanHunter = {
      ...createInitialHunterProfile('u_lean', 'lean_hunter'),
      weightKg: 60,
      heightCm: 180,
      fitnessLevel: 'beginner' as const,
      level: 1,
      goals: ['physical_appearance' as const],
    };

    // 2. Heavier D-Rank hunter (BMI ~31.5): lean-down & joint-safe conditioning with higher cardio volume
    const cuttingHunter = {
      ...createInitialHunterProfile('u_cut', 'cut_hunter'),
      weightKg: 102,
      heightCm: 180,
      fitnessLevel: 'novice' as const,
      level: 6,
      goals: ['physical_appearance' as const],
    };

    // 3. Balanced B-Rank hunter (BMI ~23.5, level 20): elite V-taper sculpt with pull-ups / diamond push-ups
    const eliteHunter = {
      ...createInitialHunterProfile('u_elite', 'elite_hunter'),
      weightKg: 76,
      heightCm: 180,
      fitnessLevel: 'beginner' as const, // Rank comes from level 20 (B-Rank)
      level: 20,
      goals: ['physical_appearance' as const],
    };

    const leanRx = getPhysiquePrescription(leanHunter);
    const cutRx = getPhysiquePrescription(cuttingHunter);
    const eliteRx = getPhysiquePrescription(eliteHunter);

    expect(leanRx.frameTier).toBe('lean_build');
    expect(leanRx.effectiveRank).toBe('E');
    expect(leanRx.cardioMultiplier).toBeLessThan(cutRx.cardioMultiplier);
    expect(leanRx.includeWeightEveryDay).toBe(true);

    expect(cutRx.frameTier).toBe('lean_cut');
    expect(cutRx.effectiveRank).toBe('D');
    expect(cutRx.priorityCardioIds).toEqual(['brisk-walking']);

    expect(eliteRx.frameTier).toBe('athletic_sculpt');
    expect(eliteRx.effectiveRank).toBe('B');
    expect(eliteRx.rankBand).toBe('elite');
    expect(eliteRx.priorityBodyweightIds).toContain('pull-ups');
    expect(eliteRx.priorityBodyweightIds).toContain('diamond-push-ups');

    // Generate actual plans and verify chosen exercises reflect BMI + Rank
    const leanPlan = generateMonthlyPlan({
      profile: leanHunter,
      startDate: '2026-05-01',
      offDays: [0, 3],
      monthNumber: 1,
    });
    const elitePlan = generateMonthlyPlan({
      profile: eliteHunter,
      startDate: '2026-05-01',
      offDays: [0, 3],
      monthNumber: 1,
    });

    const leanTrainingDays = leanPlan.days.filter((d) => !d.isOffDay);
    const eliteTrainingDays = elitePlan.days.filter((d) => !d.isOffDay);

    // Every lean-build day includes a weighted movement and sticks to low-burn brisk walking
    expect(
      leanTrainingDays.every((d) =>
        d.exercises.some((e) => EXERCISE_BY_ID[e.exerciseId]?.category === 'weights')
      )
    ).toBe(true);
    expect(
      leanTrainingDays.every((d) => d.exercises.some((e) => e.exerciseId === 'brisk-walking'))
    ).toBe(true);

    // Elite B-Rank athletic sculpt plan unlocks high-rank physique exercises like pull-ups or diamond push-ups
    const eliteExerciseIds = new Set(
      eliteTrainingDays.flatMap((d) => d.exercises.map((e) => e.exerciseId))
    );
    expect(eliteExerciseIds.has('pull-ups')).toBe(true);
    expect(eliteExerciseIds.has('diamond-push-ups')).toBe(true);
  });

  it('allows modifying a training day quest with registered exercises and forbids emptying it', () => {
    const profile = createInitialHunterProfile('u3', 'customizer');
    const plan = generateMonthlyPlan({
      profile,
      startDate: '2026-05-01',
      offDays: [],
      monthNumber: 1,
    });
    const day1 = plan.days[0];

    // Valid modification: replace with 1 registered exercise
    const modified = modifyDayQuestExercises(day1, [
      { exerciseId: 'brisk-walking', target: 4, completed: 0, isCompleted: false },
    ]);
    expect(modified.customized).toBe(true);
    expect(modified.exercises).toHaveLength(1);
    expect(modified.exercises[0].exerciseId).toBe('brisk-walking');

    // Guardrail: attempting to remove all exercises must throw
    expect(() => modifyDayQuestExercises(day1, [])).toThrow(/cannot be empty/i);

    // Guardrail: unknown/unregistered exercise IDs only must also throw
    expect(() =>
      modifyDayQuestExercises(day1, [
        { exerciseId: 'nonexistent-move', target: 10, completed: 0, isCompleted: false },
      ])
    ).toThrow(/cannot be empty/i);
  });
});
