import { describe, expect, it } from 'vitest';
import {
  formatQuestRequirementsSummary,
  getTimeRemainingUntilMidnight,
  shouldShowDailyQuestAlert,
} from '../lib/questNotifications';
import type { DailyQuestDay } from '../types/arise';

function makeTrainingDay(overrides: Partial<DailyQuestDay> = {}): DailyQuestDay {
  return {
    date: '2026-12-24',
    dayNumber: 1,
    dayOfWeek: 4,
    isOffDay: false,
    focusTitle: 'Upper Push & Conditioning',
    exercises: [
      { exerciseId: 'push-ups', target: 30, completed: 0, isCompleted: false },
      { exerciseId: 'brisk-walking', target: 2, completed: 0, isCompleted: false },
    ],
    status: 'pending',
    xpEarned: 0,
    customized: false,
    ...overrides,
  };
}

describe('System Daily Quest Notifications', () => {
  it('triggers the System popup when a new training day arrives and has not been acknowledged', () => {
    const todayDay = makeTrainingDay({ date: '2026-12-24' });
    expect(
      shouldShowDailyQuestAlert({
        todayDateKey: '2026-12-24',
        todayDay,
        lastAcknowledgedDate: null,
        monthExpired: false,
      })
    ).toBe(true);

    // Once acknowledged for today, do not re-pop on the same day
    expect(
      shouldShowDailyQuestAlert({
        todayDateKey: '2026-12-24',
        todayDay,
        lastAcknowledgedDate: '2026-12-24',
        monthExpired: false,
      })
    ).toBe(false);

    // On the following day, notify again automatically
    const tomorrowDay = makeTrainingDay({ date: '2026-12-25', dayNumber: 2 });
    expect(
      shouldShowDailyQuestAlert({
        todayDateKey: '2026-12-25',
        todayDay: tomorrowDay,
        lastAcknowledgedDate: '2026-12-24',
        monthExpired: false,
      })
    ).toBe(true);
  });

  it('suppresses quest alerts on off days, completed quests, and expired months', () => {
    expect(
      shouldShowDailyQuestAlert({
        todayDateKey: '2026-12-24',
        todayDay: makeTrainingDay({ isOffDay: true, status: 'rest', exercises: [] }),
        lastAcknowledgedDate: null,
        monthExpired: false,
      })
    ).toBe(false);

    expect(
      shouldShowDailyQuestAlert({
        todayDateKey: '2026-12-24',
        todayDay: makeTrainingDay({ status: 'completed' }),
        lastAcknowledgedDate: null,
        monthExpired: false,
      })
    ).toBe(false);

    expect(
      shouldShowDailyQuestAlert({
        todayDateKey: '2026-12-24',
        todayDay: makeTrainingDay(),
        lastAcknowledgedDate: null,
        monthExpired: true,
      })
    ).toBe(false);
  });

  it('formats daily quest requirements clearly for native device notifications', () => {
    const metricSummary = formatQuestRequirementsSummary(makeTrainingDay(), 'metric');
    expect(metricSummary).toContain('Push-Ups (30 reps)');
    expect(metricSummary).toContain('Brisk Walking (2 km)');
    expect(metricSummary).toContain('midnight');

    const imperialSummary = formatQuestRequirementsSummary(makeTrainingDay(), 'imperial');
    expect(imperialSummary).toContain('Push-Ups (30 reps)');
    expect(imperialSummary).toContain('Brisk Walking (1.2 mi)');
    expect(imperialSummary).toContain('midnight');
  });

  it('computes accurate countdown time until local midnight', () => {
    const sample = new Date(2026, 11, 24, 22, 30, 15, 0);
    const remaining = getTimeRemainingUntilMidnight(sample);
    expect(remaining.hours).toBe('01');
    expect(remaining.minutes).toBe('29');
    expect(remaining.seconds).toBe('45');
    expect(remaining.formatted).toBe('01:29:45');
  });
});
