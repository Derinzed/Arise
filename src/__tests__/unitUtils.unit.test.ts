import { describe, expect, it } from 'vitest';
import {
  applyDisplayProgressDelta,
  fromDisplayTarget,
  getExerciseEditorStep,
  getExerciseStepSize,
  getExerciseUnitLabel,
  toDisplayCompleted,
  toDisplayTarget,
} from '../lib/unitUtils';

describe('Distance Unit Conversion & Quest Display Helpers', () => {
  it('switches distance unit label to mi for imperial and keeps km for metric while leaving non-distance units unchanged', () => {
    expect(getExerciseUnitLabel({ metricType: 'km', unitLabel: 'km' }, 'imperial')).toBe('mi');
    expect(getExerciseUnitLabel({ metricType: 'km', unitLabel: 'km' }, 'metric')).toBe('km');
    expect(getExerciseUnitLabel({ metricType: 'reps', unitLabel: 'reps' }, 'imperial')).toBe('reps');
    expect(getExerciseUnitLabel({ metricType: 'seconds', unitLabel: 'sec' }, 'imperial')).toBe('sec');
  });

  it('converts canonical km targets to clean 1-decimal miles when imperial and preserves km when metric', () => {
    expect(toDisplayTarget(2, 'km', 'imperial')).toBe(1.2);
    expect(toDisplayTarget(3, 'km', 'imperial')).toBe(1.9);
    expect(toDisplayTarget(5, 'km', 'imperial')).toBe(3.1);
    expect(toDisplayTarget(10, 'km', 'imperial')).toBe(6.2);

    expect(toDisplayTarget(2, 'km', 'metric')).toBe(2);
    expect(toDisplayTarget(2.5, 'km', 'metric')).toBe(2.5);
    expect(toDisplayTarget(30, 'reps', 'imperial')).toBe(30);
  });

  it('round-trips Quest Editor mile edits cleanly through canonical km storage', () => {
    for (const miles of [0.6, 1.0, 1.2, 1.5, 2.0, 3.1, 6.2]) {
      const canonicalKm = fromDisplayTarget(miles, 'km', 'imperial');
      expect(toDisplayTarget(canonicalKm, 'km', 'imperial')).toBe(miles);
    }
  });

  it('steps imperial distance progress in 0.25 mi increments and snaps cleanly to completion', () => {
    const storedTargetKm = 2; // 1.2 mi display target
    const step = getExerciseStepSize('km', 'imperial');
    expect(step).toBe(0.25);

    let storedCompleted = 0;
    storedCompleted = applyDisplayProgressDelta(storedCompleted, storedTargetKm, step, 'km', 'imperial');
    expect(toDisplayCompleted(storedCompleted, storedTargetKm, 'km', 'imperial')).toBe(0.25);

    storedCompleted = applyDisplayProgressDelta(storedCompleted, storedTargetKm, step, 'km', 'imperial');
    expect(toDisplayCompleted(storedCompleted, storedTargetKm, 'km', 'imperial')).toBe(0.5);

    // Subtracting a step moves back cleanly to 0.25 mi
    storedCompleted = applyDisplayProgressDelta(storedCompleted, storedTargetKm, -step, 'km', 'imperial');
    expect(toDisplayCompleted(storedCompleted, storedTargetKm, 'km', 'imperial')).toBe(0.25);

    // Logging remaining displayed distance (0.95 mi) snaps canonical value exactly to storedTargetKm
    storedCompleted = applyDisplayProgressDelta(storedCompleted, storedTargetKm, 0.95, 'km', 'imperial');
    expect(storedCompleted).toBe(storedTargetKm);
    expect(toDisplayCompleted(storedCompleted, storedTargetKm, 'km', 'imperial')).toBe(1.2);
  });

  it('uses metric 0.5 km steps and editor steps appropriately', () => {
    expect(getExerciseStepSize('km', 'metric')).toBe(0.5);
    expect(getExerciseEditorStep('km', 'imperial')).toBe(0.1);
    expect(getExerciseEditorStep('km', 'metric')).toBe(0.5);

    const next = applyDisplayProgressDelta(1.5, 2, 0.5, 'km', 'metric');
    expect(next).toBe(2);
    expect(toDisplayCompleted(next, 2, 'km', 'metric')).toBe(2);
  });
});
