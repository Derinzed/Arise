import React, { useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, Sparkles } from 'lucide-react';
import {
  DAY_OF_WEEK_LABELS,
  EQUIPMENT_OPTIONS,
  FITNESS_GOALS,
  FITNESS_LEVEL_CONFIG,
} from '../data/config/progression';
import { EXERCISE_BY_ID } from '../data/exercises';
import { getPhysiquePrescription } from '../lib/workoutGenerator';
import type {
  EquipmentType,
  FitnessGoalId,
  FitnessLevel,
  Gender,
  HunterProfile,
  UnitSystem,
} from '../types/arise';

interface Props {
  profile: HunterProfile;
  saving: boolean;
  onComplete: (data: {
    gender: Gender;
    weightKg: number;
    heightCm: number;
    age: number;
    unitSystem: UnitSystem;
    fitnessLevel: FitnessLevel;
    equipmentType: EquipmentType;
    goals: FitnessGoalId[];
    offDays: number[];
  }) => Promise<void>;
}

export const OnboardingFlow: React.FC<Props> = ({ profile, saving, onComplete }) => {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [unitSystem, setUnitSystem] = useState<UnitSystem>(profile.unitSystem || 'imperial');
  const [gender, setGender] = useState<Gender>(profile.gender || 'prefer-not-to-say');
  const [age, setAge] = useState<number>(profile.age || 24);
  const [weightInput, setWeightInput] = useState<number>(
    profile.unitSystem === 'metric' ? Math.round(profile.weightKg) : Math.round(profile.weightKg * 2.20462)
  );
  const initialTotalInches = Math.round((profile.heightCm || 175) / 2.54);
  const [heightCm, setHeightCm] = useState<number>(Math.round(profile.heightCm || 175));
  const [heightFeet, setHeightFeet] = useState<number>(Math.floor(initialTotalInches / 12));
  const [heightInches, setHeightInches] = useState<number>(initialTotalInches % 12);
  const [fitnessLevel, setFitnessLevel] = useState<FitnessLevel>(profile.fitnessLevel || 'beginner');
  const [equipmentType, setEquipmentType] = useState<EquipmentType>(
    profile.equipmentType || 'bodyweight_only'
  );
  const [goals, setGoals] = useState<FitnessGoalId[]>(
    profile.goals.length > 0 ? profile.goals : ['general_fitness']
  );
  const [offDays, setOffDays] = useState<number[]>(profile.offDays.length > 0 ? profile.offDays : [0, 3]);
  const [error, setError] = useState('');

  const physiquePreview = useMemo(() => {
    if (!goals.includes('physical_appearance')) return null;
    const computedWeightKg =
      unitSystem === 'metric' ? weightInput : Number((weightInput / 2.20462).toFixed(1));
    const computedHeightCm =
      unitSystem === 'metric'
        ? heightCm
        : Math.round((heightFeet * 12 + heightInches) * 2.54);
    if (computedWeightKg < 25 || computedHeightCm < 100) return null;
    return getPhysiquePrescription({
      weightKg: computedWeightKg,
      heightCm: computedHeightCm,
      level: profile.level,
      fitnessLevel,
      equipmentType,
    });
  }, [goals, unitSystem, weightInput, heightCm, heightFeet, heightInches, profile.level, fitnessLevel, equipmentType]);

  const handleUnitToggle = (next: UnitSystem) => {
    if (next === unitSystem) return;
    if (next === 'metric') {
      setWeightInput(Math.round(weightInput / 2.20462));
      setHeightCm(Math.round((heightFeet * 12 + heightInches) * 2.54));
    } else {
      setWeightInput(Math.round(weightInput * 2.20462));
      const totalIn = Math.round(heightCm / 2.54);
      setHeightFeet(Math.floor(totalIn / 12));
      setHeightInches(totalIn % 12);
    }
    setUnitSystem(next);
  };

  const toggleGoal = (goalId: FitnessGoalId) => {
    setGoals((prev) => {
      if (prev.includes(goalId)) {
        return prev.length > 1 ? prev.filter((g) => g !== goalId) : prev;
      }
      return [...prev, goalId].slice(0, 4);
    });
  };

  const toggleOffDay = (dayIdx: number) => {
    setOffDays((prev) => {
      if (prev.includes(dayIdx)) {
        return prev.filter((d) => d !== dayIdx);
      }
      if (prev.length >= 4) {
        return prev;
      }
      return [...prev, dayIdx].sort((a, b) => a - b);
    });
  };

  const handleFinish = async () => {
    setError('');
    const computedWeightKg =
      unitSystem === 'metric' ? weightInput : Number((weightInput / 2.20462).toFixed(1));
    const computedHeightCm =
      unitSystem === 'metric'
        ? heightCm
        : Math.round((heightFeet * 12 + heightInches) * 2.54);

    if (!Number.isFinite(age) || age < 13 || age > 100) {
      setError('Please enter an age between 13 and 100.');
      setStep(1);
      return;
    }
    if (!Number.isFinite(computedWeightKg) || computedWeightKg < 25 || computedWeightKg > 350) {
      setError('Please enter a valid weight (55–770 lbs / 25–350 kg).');
      setStep(1);
      return;
    }
    if (!Number.isFinite(computedHeightCm) || computedHeightCm < 100 || computedHeightCm > 250) {
      setError('Please enter a valid height (3\'4"–8\'2" / 100–250 cm).');
      setStep(1);
      return;
    }

    try {
      await onComplete({
        gender,
        weightKg: computedWeightKg,
        heightCm: computedHeightCm,
        age: Math.round(age),
        unitSystem,
        fitnessLevel,
        equipmentType,
        goals,
        offDays,
      });
    } catch (err) {
      setError(
        err instanceof Error
          ? 'Could not save your profile right now. Please try again.'
          : 'Could not save your profile right now.'
      );
    }
  };

  return (
    <div className="min-h-screen bg-[#060B18] text-slate-100 flex items-center justify-center p-4 sm:p-6">
      <div className="system-window system-corner w-full max-w-2xl rounded-2xl p-6 sm:p-8 space-y-6">
        {/* Header & Progress */}
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs text-sky-300 font-mono">
            <span>Hunter Calibration · {profile.username}</span>
            <span className="tabular-nums">Step {step} of 3</span>
          </div>
          <div className="h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
            <div
              className="h-full bg-sky-400 transition-all duration-300"
              style={{ width: `${(step / 3) * 100}%` }}
            />
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-white pt-1">
            {step === 1 && 'Enter Your Physical Profile'}
            {step === 2 && 'Select Fitness Goals & Rank'}
            {step === 3 && 'Choose Your Monthly Off Days'}
          </h1>
          <p className="text-sm text-slate-400">
            {step === 1 &&
              'The System uses your age, height, weight, and gender to calibrate safe, effective daily rep and cardio targets.'}
            {step === 2 &&
              'Choose up to 4 goals and your current fitness level to personalize your 30-day quest schedule.'}
            {step === 3 &&
              'Pick your scheduled rest days before generating Month 1. Off days never trigger missed-workout penalties.'}
          </p>
        </div>

        {/* Step 1: Biometrics */}
        {step === 1 && (
          <div className="space-y-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-300">Measurement Units</span>
              <div className="inline-flex rounded-lg bg-slate-900 p-1 border border-slate-800">
                <button
                  type="button"
                  onClick={() => handleUnitToggle('imperial')}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                    unitSystem === 'imperial' ? 'bg-sky-500 text-slate-950 font-semibold' : 'text-slate-400'
                  }`}
                >
                  Imperial (lbs / ft / mi)
                </button>
                <button
                  type="button"
                  onClick={() => handleUnitToggle('metric')}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                    unitSystem === 'metric' ? 'bg-sky-500 text-slate-950 font-semibold' : 'text-slate-400'
                  }`}
                >
                  Metric (kg / cm / km)
                </button>
              </div>
            </div>

            <div>
              <span className="block text-xs font-medium text-slate-300 mb-2">Gender</span>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {(
                  [
                    ['male', 'Male'],
                    ['female', 'Female'],
                    ['non-binary', 'Non-Binary'],
                    ['prefer-not-to-say', 'Prefer Not to Say'],
                  ] as const
                ).map(([value, label]) => (
                  <button
                    key={value}
                    type="button"
                    onClick={() => setGender(value)}
                    className={`min-h-[44px] px-3 py-2 rounded-lg border text-xs font-medium transition-colors ${
                      gender === value
                        ? 'border-sky-400 bg-sky-500/15 text-sky-200'
                        : 'border-slate-800 bg-slate-950/70 text-slate-400 hover:border-slate-700'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label htmlFor="ob-age" className="block text-xs font-medium text-slate-300 mb-1.5">
                  Age (years)
                </label>
                <input
                  id="ob-age"
                  type="number"
                  min={13}
                  max={100}
                  value={age}
                  onChange={(e) => setAge(Number(e.target.value))}
                  className="w-full min-h-[44px] px-3.5 rounded-lg bg-slate-950 border border-slate-700 focus:border-sky-400 focus:outline-none font-mono tabular-nums text-white"
                />
              </div>

              <div>
                <label htmlFor="ob-weight" className="block text-xs font-medium text-slate-300 mb-1.5">
                  Weight ({unitSystem === 'metric' ? 'kg' : 'lbs'})
                </label>
                <input
                  id="ob-weight"
                  type="number"
                  min={unitSystem === 'metric' ? 25 : 55}
                  max={unitSystem === 'metric' ? 350 : 770}
                  value={weightInput}
                  onChange={(e) => setWeightInput(Number(e.target.value))}
                  className="w-full min-h-[44px] px-3.5 rounded-lg bg-slate-950 border border-slate-700 focus:border-sky-400 focus:outline-none font-mono tabular-nums text-white"
                />
              </div>

              {unitSystem === 'metric' ? (
                <div>
                  <label htmlFor="ob-height-cm" className="block text-xs font-medium text-slate-300 mb-1.5">
                    Height (cm)
                  </label>
                  <input
                    id="ob-height-cm"
                    type="number"
                    min={100}
                    max={250}
                    value={heightCm}
                    onChange={(e) => setHeightCm(Number(e.target.value))}
                    className="w-full min-h-[44px] px-3.5 rounded-lg bg-slate-950 border border-slate-700 focus:border-sky-400 focus:outline-none font-mono tabular-nums text-white"
                  />
                </div>
              ) : (
                <div>
                  <span className="block text-xs font-medium text-slate-300 mb-1.5">Height (ft / in)</span>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      aria-label="Height feet"
                      type="number"
                      min={3}
                      max={8}
                      value={heightFeet}
                      onChange={(e) => setHeightFeet(Number(e.target.value))}
                      className="w-full min-h-[44px] px-3 rounded-lg bg-slate-950 border border-slate-700 focus:border-sky-400 focus:outline-none font-mono tabular-nums text-white"
                    />
                    <input
                      aria-label="Height inches"
                      type="number"
                      min={0}
                      max={11}
                      value={heightInches}
                      onChange={(e) => setHeightInches(Number(e.target.value))}
                      className="w-full min-h-[44px] px-3 rounded-lg bg-slate-950 border border-slate-700 focus:border-sky-400 focus:outline-none font-mono tabular-nums text-white"
                    />
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Step 2: Fitness Level & Goals */}
        {step === 2 && (
          <div className="space-y-5">
            <div>
              <span className="block text-xs font-medium text-slate-300 mb-2">
                Current Fitness Level
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {(Object.keys(FITNESS_LEVEL_CONFIG) as FitnessLevel[]).map((lvl) => {
                  const cfg = FITNESS_LEVEL_CONFIG[lvl];
                  const active = fitnessLevel === lvl;
                  return (
                    <button
                      key={lvl}
                      type="button"
                      onClick={() => setFitnessLevel(lvl)}
                      className={`text-left p-3.5 rounded-xl border transition-colors ${
                        active
                          ? 'border-sky-400 bg-sky-500/15'
                          : 'border-slate-800 bg-slate-950/70 hover:border-slate-700'
                      }`}
                    >
                      <p className="text-sm font-semibold text-white">{cfg.label}</p>
                      <p className="text-xs text-slate-400 mt-1">{cfg.description}</p>
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <span className="block text-xs font-medium text-slate-300 mb-2">
                Available Equipment
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {EQUIPMENT_OPTIONS.map((opt) => {
                  const active = equipmentType === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setEquipmentType(opt.id)}
                      className={`text-left p-3.5 rounded-xl border transition-colors flex items-start justify-between gap-3 ${
                        active
                          ? 'border-sky-400 bg-sky-500/15'
                          : 'border-slate-800 bg-slate-950/70 hover:border-slate-700'
                      }`}
                    >
                      <div>
                        <p className="text-sm font-semibold text-white">{opt.label}</p>
                        <p className="text-xs text-slate-400 mt-0.5">{opt.summary}</p>
                      </div>
                      {active && <Check className="w-4 h-4 text-sky-300 shrink-0 mt-0.5" />}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <span className="block text-xs font-medium text-slate-300 mb-2">
                Training Goals (select 1–4)
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {FITNESS_GOALS.map((goal) => {
                  const selected = goals.includes(goal.id);
                  return (
                    <button
                      key={goal.id}
                      type="button"
                      onClick={() => toggleGoal(goal.id)}
                      className={`text-left p-3.5 rounded-xl border transition-colors flex items-start justify-between gap-3 ${
                        selected
                          ? 'border-sky-400 bg-sky-500/15'
                          : 'border-slate-800 bg-slate-950/70 hover:border-slate-700'
                      }`}
                    >
                      <div>
                        <p className="text-sm font-semibold text-white">{goal.label}</p>
                        <p className="text-xs text-slate-400 mt-0.5">{goal.summary}</p>
                      </div>
                      {selected && <Check className="w-4 h-4 text-sky-300 shrink-0 mt-0.5" />}
                    </button>
                  );
                })}
              </div>

              {physiquePreview && (
                <div className="mt-3 rounded-xl border border-sky-400/35 bg-sky-950/25 p-4 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-mono font-semibold text-sky-300 inline-flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5" />
                      Physique Calibration · {physiquePreview.label}
                    </p>
                    <span className="text-xs font-mono text-slate-300 tabular-nums">
                      {physiquePreview.effectiveRank}-Rank · BMI {physiquePreview.bmi}
                    </span>
                  </div>
                  <p className="text-xs text-slate-300 leading-relaxed">
                    {physiquePreview.focusSummary}
                  </p>
                  <p className="text-[11px] font-mono text-sky-200/80">
                    Key Targets:{' '}
                    {[
                      ...physiquePreview.priorityBodyweightIds.slice(0, 3),
                      ...physiquePreview.priorityWeightIds.slice(0, 1),
                      ...physiquePreview.priorityCardioIds.slice(0, 1),
                    ]
                      .map((id) => EXERCISE_BY_ID[id]?.name)
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Step 3: Off Days */}
        {step === 3 && (
          <div className="space-y-5">
            <div className="grid grid-cols-7 gap-2">
              {DAY_OF_WEEK_LABELS.map((label, idx) => {
                const isOff = offDays.includes(idx);
                return (
                  <button
                    key={label}
                    type="button"
                    onClick={() => toggleOffDay(idx)}
                    className={`min-h-[60px] rounded-xl border flex flex-col items-center justify-center gap-1 transition-colors ${
                      isOff
                        ? 'border-sky-400 bg-sky-500/20 text-sky-200'
                        : 'border-slate-800 bg-slate-950/70 text-slate-300 hover:border-slate-700'
                    }`}
                  >
                    <span className="text-xs font-semibold">{label}</span>
                    <span className="text-[11px] text-slate-400">{isOff ? 'Off' : 'Train'}</span>
                  </button>
                );
              })}
            </div>

            <div className="rounded-xl border border-sky-400/20 bg-slate-950/70 p-4 text-xs text-slate-300 space-y-1.5">
              <p className="font-semibold text-sky-300">
                Selected Schedule: {7 - offDays.length} Training Days / {offDays.length} Off Days per Week
              </p>
              <p className="text-slate-400">
                Maximum 4 off days per week. Missing a scheduled training day removes recent
                level-up rewards, while scheduled off days are always protected.
              </p>
            </div>
          </div>
        )}

        {error && <p className="text-xs text-rose-300">{error}</p>}

        {/* Footer Controls */}
        <div className="flex items-center justify-between gap-3 pt-2 border-t border-slate-800">
          {step > 1 ? (
            <button
              type="button"
              onClick={() => setStep((s) => (s === 3 ? 2 : 1))}
              className="min-h-[44px] px-4 py-2 rounded-lg border border-slate-700 text-slate-300 hover:text-white text-sm font-medium inline-flex items-center gap-2"
            >
              <ArrowLeft className="w-4 h-4" />
              Back
            </button>
          ) : (
            <div />
          )}

          {step < 3 ? (
            <button
              type="button"
              onClick={() => setStep((s) => (s === 1 ? 2 : 3))}
              className="min-h-[44px] px-5 py-2 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold text-sm inline-flex items-center gap-2"
            >
              Continue
              <ArrowRight className="w-4 h-4" />
            </button>
          ) : (
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleFinish()}
              className="min-h-[44px] px-6 py-2 rounded-lg bg-sky-500 hover:bg-sky-400 disabled:opacity-50 text-slate-950 font-semibold text-sm inline-flex items-center gap-2"
            >
              {saving ? 'Generating Month 1...' : 'Generate 30-Day Quest Plan'}
              {!saving && <Check className="w-4 h-4" />}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
