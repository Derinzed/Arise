import { describe, expect, it } from 'vitest';
import { EXERCISE_BY_ID } from '../data/exercises';
import { createInitialHunterProfile } from '../lib/profileMigration';
import {
  calculateExerciseTarget,
  calculateNextIntensityMultiplier,
  generateMonthlyPlan,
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
