import { describe, expect, it } from 'vitest';
import { getRankForLevel, xpRequiredForLevel } from '../data/config/progression';
import { createInitialHunterProfile, hydrateHunterProfile } from '../lib/profileMigration';
import { applyXpAndProgression, evaluateMissedWorkouts } from '../lib/progressionEngine';
import { generateMonthlyPlan } from '../lib/workoutGenerator';

describe('Progression, Level-Up Rewards, Missed-Day Penalty & Data Safety (Unit)', () => {
  it('awards XP, levels up, unlocks milestone gear, and records active level-up rewards', () => {
    const profile = createInitialHunterProfile('u1', 'sung_jw');
    const xpToLvl2 = xpRequiredForLevel(1);

    const res = applyXpAndProgression(profile, xpToLvl2 + 10, '2026-05-01');
    expect(res.leveledUp).toBe(true);
    expect(res.profile.level).toBe(2);
    expect(res.levelsGained).toContain(2);
    expect(res.profile.unlockedGearIds).toContain('weapon_steel_fang');
    expect(res.profile.levelUpRewards.some((r) => r.level === 2 && r.active)).toBe(true);
    expect(getRankForLevel(5).rank).toBe('D');
  });

  it('removes level-up rewards and unequips revoked gear when a scheduled workout day is missed', () => {
    let profile = createInitialHunterProfile('u2', 'disciplined');
    const xpToLvl2 = xpRequiredForLevel(1);
    profile = applyXpAndProgression(profile, xpToLvl2 + 5, '2026-05-01').profile;

    // Equip the Level 2 gear unlocked by leveling up
    profile = {
      ...profile,
      streak: 3,
      avatar: { ...profile.avatar, weaponId: 'weapon_steel_fang' },
    };

    const strBeforePenalty = profile.stats.str;
    expect(profile.unlockedGearIds).toContain('weapon_steel_fang');

    // Generate plan starting 2026-05-01 with NO off days; leave 2026-05-01 pending and evaluate on 2026-05-02
    const plan = generateMonthlyPlan({
      profile,
      startDate: '2026-05-01',
      offDays: [],
      monthNumber: 1,
    });

    const penaltyRes = evaluateMissedWorkouts(profile, plan, '2026-05-02');
    expect(penaltyRes.penaltyTriggered).toBe(true);
    expect(penaltyRes.missedDates).toEqual(['2026-05-01']);
    expect(penaltyRes.profile.streak).toBe(0);
    // Level 2 gear reward removed & unequipped back to starter wraps
    expect(penaltyRes.profile.unlockedGearIds).not.toContain('weapon_steel_fang');
    expect(penaltyRes.profile.revokedGearIds).toContain('weapon_steel_fang');
    expect(penaltyRes.profile.avatar.weaponId).toBe('weapon_wooden_practice');
    // Level 2 bonus stat removed
    expect(penaltyRes.profile.stats.str).toBe(strBeforePenalty - 1);
    expect(penaltyRes.profile.levelUpRewards[0].active).toBe(false);
    expect(penaltyRes.profile.lastPenaltyNotice).not.toBeNull();
  });

  it('does NOT trigger penalties on scheduled off days', () => {
    let profile = createInitialHunterProfile('u3', 'rest_day_hunter');
    profile = applyXpAndProgression(profile, xpRequiredForLevel(1), '2026-05-02').profile;

    // 2026-05-03 is a Sunday (dayOfWeek === 0)
    const plan = generateMonthlyPlan({
      profile,
      startDate: '2026-05-03',
      offDays: [0],
      monthNumber: 1,
    });
    expect(plan.days[0].isOffDay).toBe(true);

    const evalRes = evaluateMissedWorkouts(profile, plan, '2026-05-04');
    expect(evalRes.penaltyTriggered).toBe(false);
    expect(evalRes.profile.unlockedGearIds).toContain('weapon_steel_fang');
  });

  it('hydrates older persisted user documents without ever overwriting existing user progress', () => {
    const existingStoredData = {
      uid: 'u_legacy',
      username: 'veteran_hunter',
      level: 14,
      xp: 420,
      totalXp: 19500,
      workoutsCompleted: 47,
      unlockedGearIds: ['armor_shadow_breastplate'],
      stats: { str: 38, agi: 29, vit: 31, end: 35 },
    };

    const hydrated = hydrateHunterProfile(existingStoredData);
    expect(hydrated.level).toBe(14);
    expect(hydrated.totalXp).toBe(19500);
    expect(hydrated.workoutsCompleted).toBe(47);
    expect(hydrated.stats.str).toBe(38);
    expect(hydrated.unlockedGearIds).toContain('armor_shadow_breastplate');
    expect(hydrated.avatar.bodyType).toBe('athletic'); // filled from additive default
  });
});
