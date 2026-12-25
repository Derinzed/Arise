import { describe, expect, it } from 'vitest';
import { createInitialHunterProfile } from '../lib/profileMigration';
import {
  completeSpecialQuest,
  failSpecialQuestWithoutPenalty,
  rollSpecialQuest,
} from '../lib/specialQuestEngine';

describe('1% Special Quest Engine (Unit)', () => {
  it('triggers strictly at < 1% probability (0.01 boundary)', () => {
    expect(rollSpecialQuest('2026-05-01', () => 0.0099)).not.toBeNull();
    expect(rollSpecialQuest('2026-05-01', () => 0.0)).not.toBeNull();
    expect(rollSpecialQuest('2026-05-01', () => 0.01)).toBeNull();
    expect(rollSpecialQuest('2026-05-01', () => 0.5)).toBeNull();
    expect(rollSpecialQuest('2026-05-01', () => 0.99, true)).not.toBeNull();
  });

  it('heavily rewards hunter on Special Quest completion (XP, stats, relic gear, achievement)', () => {
    const base = createInitialHunterProfile('u_sq', 'gate_breaker');
    const sq = rollSpecialQuest('2026-05-01', () => 0.001)!;
    const withQuest = { ...base, activeSpecialQuest: sq };

    const result = completeSpecialQuest(withQuest, '2026-05-01');
    expect(result.profile.specialQuestsCompleted).toBe(1);
    expect(result.profile.totalXp).toBeGreaterThanOrEqual(sq.xpReward);
    expect(result.profile.level).toBeGreaterThan(base.level);
    expect(result.profile.stats.str).toBeGreaterThan(base.stats.str);
    expect(result.profile.unlockedGearIds).toContain('weapon_red_gate_relic');
    expect(result.profile.unlockedAchievementIds).toContain('gate_breaker');
    expect(result.profile.activeSpecialQuest?.status).toBe('completed');
  });

  it('incurs ZERO penalty when a Special Quest is failed or skipped', () => {
    const base = {
      ...createInitialHunterProfile('u_sq_fail', 'cautious_hunter'),
      level: 4,
      xp: 120,
      totalXp: 1500,
      streak: 6,
      unlockedGearIds: ['armor_initiate_tunic', 'weapon_steel_fang'],
    };
    const sq = rollSpecialQuest('2026-05-01', () => 0.002)!;
    const withQuest = { ...base, activeSpecialQuest: sq };

    const afterFail = failSpecialQuestWithoutPenalty(withQuest);
    expect(afterFail.activeSpecialQuest?.status).toBe('failed');
    expect(afterFail.level).toBe(base.level);
    expect(afterFail.xp).toBe(base.xp);
    expect(afterFail.totalXp).toBe(base.totalXp);
    expect(afterFail.streak).toBe(base.streak);
    expect(afterFail.stats).toEqual(base.stats);
    expect(afterFail.unlockedGearIds).toEqual(base.unlockedGearIds);
    expect(afterFail.revokedGearIds).toEqual([]);
  });
});
