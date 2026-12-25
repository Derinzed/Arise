import React, { useMemo, useState } from 'react';
import { Check, Sparkles, X } from 'lucide-react';
import {
  DAY_OF_WEEK_LABELS,
  EQUIPMENT_OPTIONS,
  FITNESS_GOALS,
  WEEKLY_FEEDBACK_CONFIG,
} from '../data/config/progression';
import { getPhysiquePrescription } from '../lib/workoutGenerator';
import type {
  EquipmentType,
  FitnessGoalId,
  HunterProfile,
  WeeklyFeedbackOption,
} from '../types/arise';

interface Props {
  currentMonthNumber: number;
  defaultOffDays: number[];
  profile: HunterProfile;
  generating: boolean;
  onGenerate: (payload: {
    weeklyFeedback: WeeklyFeedbackOption;
    feedbackNote: string;
    offDays: number[];
    goals: FitnessGoalId[];
    equipmentType: EquipmentType;
  }) => Promise<void>;
  onClose: () => void;
}

const FEEDBACK_CHOICES: WeeklyFeedbackOption[] = [
  'too_easy',
  'just_right',
  'challenging',
  'too_tough',
];

export const NextMonthModal: React.FC<Props> = ({
  currentMonthNumber,
  defaultOffDays,
  profile,
  generating,
  onGenerate,
  onClose,
}) => {
  const [weeklyFeedback, setWeeklyFeedback] = useState<WeeklyFeedbackOption>('just_right');
  const [feedbackNote, setFeedbackNote] = useState('');
  const [offDays, setOffDays] = useState<number[]>(defaultOffDays);
  const [equipmentType, setEquipmentType] = useState<EquipmentType>(
    profile.equipmentType || 'full_gym'
  );
  const [goals, setGoals] = useState<FitnessGoalId[]>(
    profile.goals.length > 0 ? profile.goals : ['general_fitness']
  );

  const physiquePreview = useMemo(() => {
    if (!goals.includes('physical_appearance')) return null;
    return getPhysiquePrescription({ ...profile, equipmentType });
  }, [goals, profile, equipmentType]);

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
      if (prev.length >= 4) return prev;
      return [...prev, dayIdx].sort((a, b) => a - b);
    });
  };

  const handleConfirm = async () => {
    await onGenerate({
      weeklyFeedback,
      feedbackNote,
      offDays,
      goals,
      equipmentType,
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 backdrop-blur-sm p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="next-month-title"
    >
      <div className="system-window system-corner w-full max-w-xl rounded-2xl p-6 space-y-6 my-auto">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-mono text-sky-300">Monthly Recalibration</p>
            <h3 id="next-month-title" className="font-display text-2xl font-bold text-white mt-0.5">
              Prepare Month {currentMonthNumber + 1}
            </h3>
            <p className="text-sm text-slate-400 mt-1">
              Tell the System how your recent week of training went, confirm your goals, and select
              your off days before generating the next 30-day cycle.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close monthly check-in"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-400 hover:text-white hover:bg-slate-800/70"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Weekly Check-In Question */}
        <div className="space-y-2.5">
          <span className="block text-xs font-semibold text-slate-300">
            1. How did your recent training week feel?
          </span>
          <div className="grid grid-cols-1 gap-2">
            {FEEDBACK_CHOICES.map((key) => {
              const cfg = WEEKLY_FEEDBACK_CONFIG[key];
              const selected = weeklyFeedback === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setWeeklyFeedback(key)}
                  className={`text-left p-3.5 rounded-xl border transition-colors flex items-start justify-between gap-3 ${
                    selected
                      ? 'border-sky-400 bg-sky-500/15'
                      : 'border-slate-800 bg-slate-950/75 hover:border-slate-700'
                  }`}
                >
                  <div>
                    <p className="text-sm font-semibold text-white">{cfg.label}</p>
                    <p className="text-xs text-slate-400 mt-0.5">{cfg.description}</p>
                  </div>
                  {selected && <Check className="w-4 h-4 text-sky-300 shrink-0 mt-0.5" />}
                </button>
              );
            })}
          </div>
        </div>

        {/* Optional Note */}
        <div>
          <label htmlFor="weekly-note" className="block text-xs font-semibold text-slate-300 mb-1.5">
            Weekly Reflection Note (optional)
          </label>
          <textarea
            id="weekly-note"
            rows={2}
            maxLength={300}
            value={feedbackNote}
            onChange={(e) => setFeedbackNote(e.target.value)}
            placeholder="e.g., Push-ups felt smoother, legs felt sore after running..."
            className="w-full p-3 rounded-lg bg-slate-950 border border-slate-800 focus:border-sky-400 focus:outline-none text-sm text-white placeholder:text-slate-500 resize-none"
          />
        </div>

        {/* Training Goals */}
        <div className="space-y-2.5">
          <span className="block text-xs font-semibold text-slate-300">
            2. Training Goals for Month {currentMonthNumber + 1} (select 1–4)
          </span>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {FITNESS_GOALS.map((goal) => {
              const selected = goals.includes(goal.id);
              return (
                <button
                  key={goal.id}
                  type="button"
                  onClick={() => toggleGoal(goal.id)}
                  className={`text-left p-2.5 rounded-xl border transition-colors flex items-center justify-between gap-2 ${
                    selected
                      ? 'border-sky-400 bg-sky-500/15'
                      : 'border-slate-800 bg-slate-950/75 hover:border-slate-700'
                  }`}
                >
                  <span className="text-xs font-semibold text-white">{goal.label}</span>
                  {selected && <Check className="w-3.5 h-3.5 text-sky-300 shrink-0" />}
                </button>
              );
            })}
          </div>
          {physiquePreview && (
            <div className="rounded-xl border border-sky-400/30 bg-sky-950/25 p-3 space-y-1 text-xs">
              <p className="font-mono text-sky-300 inline-flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5" />
                Physique Protocol · {physiquePreview.label} ({physiquePreview.effectiveRank}-Rank · BMI{' '}
                {physiquePreview.bmi})
              </p>
              <p className="text-slate-300 leading-relaxed">{physiquePreview.focusSummary}</p>
            </div>
          )}
        </div>

        {/* Equipment Selection */}
        <div className="space-y-2.5">
          <span className="block text-xs font-semibold text-slate-300">
            3. Available Equipment for Month {currentMonthNumber + 1}
          </span>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {EQUIPMENT_OPTIONS.map((opt) => {
              const selected = equipmentType === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setEquipmentType(opt.id)}
                  className={`text-left p-2.5 rounded-xl border transition-colors flex items-center justify-between gap-2 ${
                    selected
                      ? 'border-sky-400 bg-sky-500/15'
                      : 'border-slate-800 bg-slate-950/75 hover:border-slate-700'
                  }`}
                >
                  <span className="text-xs font-semibold text-white">{opt.label}</span>
                  {selected && <Check className="w-3.5 h-3.5 text-sky-300 shrink-0" />}
                </button>
              );
            })}
          </div>
        </div>

        {/* Off Days Selection */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-300">
              4. Pick Off Days for Month {currentMonthNumber + 1} (up to 4/week)
            </span>
            <span className="text-xs font-mono text-sky-300">{offDays.length} off days</span>
          </div>
          <div className="grid grid-cols-7 gap-2">
            {DAY_OF_WEEK_LABELS.map((label, idx) => {
              const isOff = offDays.includes(idx);
              return (
                <button
                  key={label}
                  type="button"
                  onClick={() => toggleOffDay(idx)}
                  className={`min-h-[54px] rounded-xl border flex flex-col items-center justify-center gap-0.5 transition-colors ${
                    isOff
                      ? 'border-sky-400 bg-sky-500/20 text-sky-200'
                      : 'border-slate-800 bg-slate-950/75 text-slate-300 hover:border-slate-700'
                  }`}
                >
                  <span className="text-xs font-semibold">{label}</span>
                  <span className="text-[10px] text-slate-400">{isOff ? 'Off' : 'Train'}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex items-center justify-end gap-3 pt-2 border-t border-slate-800">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] px-4 py-2 rounded-lg border border-slate-700 text-slate-300 hover:text-white text-sm font-medium"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={generating}
            onClick={() => void handleConfirm()}
            className="min-h-[44px] px-5 py-2 rounded-lg bg-sky-500 hover:bg-sky-400 disabled:opacity-50 text-slate-950 font-semibold text-sm"
          >
            {generating ? 'Generating...' : `Generate Month ${currentMonthNumber + 1}`}
          </button>
        </div>
      </div>
    </div>
  );
};
