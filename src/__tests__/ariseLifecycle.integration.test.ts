import { describe, expect, it } from 'vitest';
import { createInitialHunterProfile } from '../lib/profileMigration';
import {
  applyXpAndProgression,
  calculateDailyQuestXpAndStats,
  evaluateMissedWorkouts,
} from '../lib/progressionEngine';
import {
  completeSpecialQuest,
  failSpecialQuestWithoutPenalty,
  rollSpecialQuest,
} from '../lib/specialQuestEngine';
import { generateMonthlyPlan, modifyDayQuestExercises } from '../lib/workoutGenerator';
import type { HunterProfile } from '../types/arise';

describe('Arise End-to-End Hunter Lifecycle (Integration)', () => {
  it('runs onboarding -> Month 1 -> quest edit -> completion -> level-up -> 1% special quest -> missed-day penalty -> weekly check-in -> Month 2', () => {
    // 1. Account creation & onboarding calibration
    let profile: HunterProfile = {
      ...createInitialHunterProfile('uid_integration', 'shadow_tester'),
      onboardingComplete: true,
      gender: 'male',
      weightKg: 78,
      heightCm: 179,
      age: 26,
      fitnessLevel: 'novice',
      goals: ['build_strength', 'lose_weight'],
      offDays: [0, 3], // Sun & Wed
    };

    // 2. Generate Month 1 starting Monday 2026-06-01
    let month1 = generateMonthlyPlan({
      profile,
      startDate: '2026-06-01',
      offDays: profile.offDays,
      monthNumber: 1,
      weeklyFeedback: 'initial',
    });
    expect(month1.days).toHaveLength(30);
    expect(month1.days[0].isOffDay).toBe(false); // Monday

    // 3. Customize Day 1 quest & confirm emptying is blocked
    expect(() => modifyDayQuestExercises(month1.days[0], [])).toThrow();
    const customDay1 = modifyDayQuestExercises(month1.days[0], [
      ...month1.days[0].exercises,
      { exerciseId: 'plank-hold', target: 60, completed: 0, isCompleted: false },
    ]);
    month1 = {
      ...month1,
      days: month1.days.map((d, idx) => (idx === 0 ? customDay1 : d)),
    };
    expect(month1.days[0].customized).toBe(true);

    // 4. Complete Day 1 quest -> earn XP, first_quest achievement, and level up to Level 2
    const completedDay1 = {
      ...month1.days[0],
      exercises: month1.days[0].exercises.map((ex) => ({
        ...ex,
        completed: ex.target,
        isCompleted: true,
      })),
      status: 'completed' as const,
    };
    const { xp, statGains } = calculateDailyQuestXpAndStats(completedDay1, 1);
    const prog1 = applyXpAndProgression(
      { ...profile, streak: 1, longestStreak: 1, workoutsCompleted: 1 },
      xp,
      '2026-06-01',
      statGains
    );
    profile = prog1.profile;
    month1 = {
      ...month1,
      days: month1.days.map((d, idx) => (idx === 0 ? { ...completedDay1, xpEarned: xp } : d)),
    };

    expect(profile.level).toBeGreaterThanOrEqual(2);
    expect(profile.unlockedAchievementIds).toContain('first_quest');
    expect(profile.unlockedGearIds).toContain('weapon_steel_fang');

    // 5. Trigger 1% Special Quest and verify zero-penalty skip first, then re-trigger & conquer
    const failedSq = rollSpecialQuest('2026-06-01', () => 0.005)!;
    const preFailStats = { ...profile.stats };
    const preFailLevel = profile.level;
    profile = failSpecialQuestWithoutPenalty({ ...profile, activeSpecialQuest: failedSq });
    expect(profile.stats).toEqual(preFailStats);
    expect(profile.level).toBe(preFailLevel);

    const wonSq = rollSpecialQuest('2026-06-01', () => 0.001)!;
    const sqResult = completeSpecialQuest({ ...profile, activeSpecialQuest: wonSq }, '2026-06-01');
    profile = sqResult.profile;
    expect(profile.specialQuestsCompleted).toBe(1);
    expect(profile.unlockedGearIds).toContain('weapon_red_gate_relic');
    expect(profile.unlockedAchievementIds).toContain('gate_breaker');

    // 6. Miss Day 2 (Tuesday 2026-06-02) and verify penalty revokes latest level-up reward on Wednesday 2026-06-03
    const activeRewardsBeforeMiss = profile.levelUpRewards.filter((r) => r.active).length;
    const penaltyCheck = evaluateMissedWorkouts(profile, month1, '2026-06-03');
    profile = penaltyCheck.profile;
    month1 = penaltyCheck.plan;

    expect(penaltyCheck.penaltyTriggered).toBe(true);
    expect(penaltyCheck.missedDates).toEqual(['2026-06-02']);
    expect(profile.streak).toBe(0);
    expect(profile.levelUpRewards.filter((r) => r.active).length).toBe(activeRewardsBeforeMiss - 1);

    // 7. Weekly check-in ("too_easy") + pick new off days -> generate Month 2
    const month2 = generateMonthlyPlan({
      profile,
      startDate: '2026-07-01',
      offDays: [6, 0], // Sat & Sun
      monthNumber: 2,
      previousIntensityMultiplier: month1.intensityMultiplier,
      weeklyFeedback: 'too_easy',
      feedbackNote: 'Ready for heavier volume next month',
    });

    expect(month2.monthNumber).toBe(2);
    expect(month2.intensityMultiplier).toBeGreaterThan(month1.intensityMultiplier);
    expect(month2.offDays).toEqual([6, 0]);
    expect(month2.weeklyFeedback).toBe('too_easy');
  });
});
