import type { ExerciseDefinition, ExerciseMetricType, UnitSystem } from '../types/arise';

export const KM_PER_MILE = 1.609344;

function roundTo(value: number, decimals: number): number {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

/**
 * Returns the unit label to display for an exercise based on the player's unit system.
 * Distance exercises (`metricType === 'km'`) display in `mi` for imperial and `km` for metric.
 */
export function getExerciseUnitLabel(
  def: Pick<ExerciseDefinition, 'metricType' | 'unitLabel'>,
  unitSystem: UnitSystem
): string {
  if (def.metricType === 'km' && unitSystem === 'imperial') {
    return 'mi';
  }
  return def.unitLabel;
}

/**
 * Converts a canonical exercise target (stored in km for distance exercises)
 * to the player's display unit system.
 */
export function toDisplayTarget(
  storedValue: number,
  metricType: ExerciseMetricType,
  unitSystem: UnitSystem
): number {
  if (metricType !== 'km') return storedValue;
  if (storedValue <= 0) return 0;
  if (unitSystem === 'imperial') {
    return Math.max(0.1, roundTo(storedValue / KM_PER_MILE, 1));
  }
  return roundTo(storedValue, 2);
}

/**
 * Converts a canonical completed amount (stored in km for distance exercises)
 * to the player's display unit system, ensuring completed items match their display target cleanly.
 */
export function toDisplayCompleted(
  storedCompleted: number,
  storedTarget: number,
  metricType: ExerciseMetricType,
  unitSystem: UnitSystem
): number {
  if (metricType !== 'km') return storedCompleted;
  if (storedCompleted <= 0) return 0;
  const displayTarget = toDisplayTarget(storedTarget, metricType, unitSystem);
  if (storedCompleted >= storedTarget) return displayTarget;
  if (unitSystem === 'imperial') {
    return Math.min(displayTarget, roundTo(storedCompleted / KM_PER_MILE, 2));
  }
  return Math.min(displayTarget, roundTo(storedCompleted, 2));
}

/**
 * Converts a user-entered display target (e.g. miles when imperial) back to the
 * canonical stored value (km for distance exercises).
 */
export function fromDisplayTarget(
  displayValue: number,
  metricType: ExerciseMetricType,
  unitSystem: UnitSystem
): number {
  if (metricType !== 'km' || unitSystem !== 'imperial') {
    return displayValue;
  }
  return Number((displayValue * KM_PER_MILE).toFixed(4));
}

/**
 * Applies a delta entered in display units (quick +/- step or custom partial log)
 * and returns the next canonical stored `completed` value.
 * Snaps cleanly to `storedTarget` when the display total reaches or exceeds the display target.
 */
export function applyDisplayProgressDelta(
  storedCompleted: number,
  storedTarget: number,
  displayDelta: number,
  metricType: ExerciseMetricType,
  unitSystem: UnitSystem
): number {
  if (metricType !== 'km' || unitSystem !== 'imperial') {
    const next = roundTo(storedCompleted + displayDelta, 2);
    if (next <= 0) return 0;
    if (next >= storedTarget) return storedTarget;
    return next;
  }

  const displayTarget = toDisplayTarget(storedTarget, metricType, unitSystem);
  const currentDisplay = toDisplayCompleted(storedCompleted, storedTarget, metricType, unitSystem);
  const nextDisplay = roundTo(currentDisplay + displayDelta, 2);
  if (nextDisplay <= 0) return 0;
  if (nextDisplay >= displayTarget) return storedTarget;
  return Math.min(storedTarget, Number((nextDisplay * KM_PER_MILE).toFixed(4)));
}

/**
 * Quick increment/decrement button size in display units.
 */
export function getExerciseStepSize(
  metricType: ExerciseMetricType,
  unitSystem: UnitSystem
): number {
  if (metricType === 'km') {
    return unitSystem === 'imperial' ? 0.25 : 0.5;
  }
  return metricType === 'seconds' ? 15 : 5;
}

/**
 * Input `step` attribute for partial progress logging inputs.
 */
export function getExerciseInputStep(metricType: ExerciseMetricType): number {
  return metricType === 'km' ? 0.1 : 1;
}

/**
 * Input `step` attribute for editing exercise targets in the Quest Editor.
 */
export function getExerciseEditorStep(
  metricType: ExerciseMetricType,
  unitSystem: UnitSystem
): number {
  if (metricType === 'km') {
    return unitSystem === 'imperial' ? 0.1 : 0.5;
  }
  return metricType === 'seconds' ? 5 : 1;
}
