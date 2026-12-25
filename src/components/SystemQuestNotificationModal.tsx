import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  BellRing,
  Check,
  CheckCircle2,
  Clock,
  Minus,
  Play,
  Plus,
  Trophy,
  X,
} from 'lucide-react';
import { EXERCISE_BY_ID } from '../data/exercises';
import { formatReadableDate } from '../lib/dateUtils';
import {
  type DeviceNotificationState,
  getTimeRemainingUntilMidnight,
} from '../lib/questNotifications';
import {
  applyDisplayProgressDelta,
  getExerciseInputStep,
  getExerciseStepSize,
  getExerciseUnitLabel,
  toDisplayCompleted,
  toDisplayTarget,
} from '../lib/unitUtils';
import type {
  DailyQuestDay,
  ExerciseDefinition,
  ExerciseMetricType,
  HunterProfile,
} from '../types/arise';

interface Props {
  profile: HunterProfile;
  monthNumber: number;
  day: DailyQuestDay;
  busy: boolean;
  notificationState: DeviceNotificationState;
  onEnableDeviceNotifications: () => Promise<void>;
  onUpdateExerciseProgress: (
    dayDate: string,
    exerciseId: string,
    nextCompleted: number
  ) => Promise<void>;
  onInspectExercise: (exercise: ExerciseDefinition) => void;
  onAcknowledge: () => void;
}

export const SystemQuestNotificationModal: React.FC<Props> = ({
  profile,
  monthNumber,
  day,
  busy,
  notificationState,
  onEnableDeviceNotifications,
  onUpdateExerciseProgress,
  onInspectExercise,
  onAcknowledge,
}) => {
  const [countdown, setCountdown] = useState(() => getTimeRemainingUntilMidnight().formatted);
  const [customInputs, setCustomInputs] = useState<Record<string, string>>({});
  const [enablingNotif, setEnablingNotif] = useState(false);

  useEffect(() => {
    const id = window.setInterval(() => {
      setCountdown(getTimeRemainingUntilMidnight().formatted);
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  const completedCount = day.exercises.filter((ex) => ex.isCompleted).length;
  const totalCount = day.exercises.length;
  const allCleared = day.status === 'completed' || (totalCount > 0 && completedCount === totalCount);

  const handleAddCustomAmount = async (
    exerciseId: string,
    currentCompleted: number,
    target: number,
    metricType: ExerciseMetricType
  ) => {
    const raw = customInputs[exerciseId];
    const delta = Number(raw);
    if (!Number.isFinite(delta) || delta <= 0) return;
    const nextVal = applyDisplayProgressDelta(
      currentCompleted,
      target,
      delta,
      metricType,
      profile.unitSystem
    );
    setCustomInputs((prev) => ({ ...prev, [exerciseId]: '' }));
    await onUpdateExerciseProgress(day.date, exerciseId, nextVal);
  };

  const handleRequestNotif = async () => {
    setEnablingNotif(true);
    try {
      await onEnableDeviceNotifications();
    } finally {
      setEnablingNotif(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="system-quest-alert-title"
      className="fixed inset-0 z-50 bg-[#030712]/85 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6 overflow-y-auto"
    >
      <div className="system-window system-corner w-full max-w-2xl rounded-2xl overflow-hidden my-auto max-h-[92vh] flex flex-col">
        {/* Header */}
        <div className="px-5 sm:px-6 pt-5 pb-4 border-b border-sky-400/25 flex items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs font-mono text-sky-300">
              <span>System Notification</span>
              <span aria-hidden="true">·</span>
              <span>Month {monthNumber}</span>
              <span aria-hidden="true">·</span>
              <span>{formatReadableDate(day.date)}</span>
            </div>
            <h2
              id="system-quest-alert-title"
              className="font-display text-xl sm:text-2xl font-bold text-white system-glow-text"
            >
              {allCleared ? 'Daily Quest Cleared' : 'New Daily Quest Arrived'}
            </h2>
            <p className="text-sm text-slate-300">
              Player <span className="font-semibold text-white">{profile.username}</span> —{' '}
              {day.focusTitle}
            </p>
          </div>

          <button
            type="button"
            onClick={onAcknowledge}
            aria-label="Close quest notification"
            className="min-h-[44px] min-w-[44px] rounded-lg border border-slate-700 hover:border-sky-400/50 text-slate-300 hover:text-white flex items-center justify-center shrink-0 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Countdown & Overall Progress Strip */}
        <div className="px-5 sm:px-6 py-3 bg-sky-950/25 border-b border-sky-400/15 flex flex-wrap items-center justify-between gap-3 text-xs font-mono tabular-nums">
          <span className="text-sky-200">
            Objectives: <strong className="text-white">{completedCount}</strong> / {totalCount} Completed
          </span>
          <span className="inline-flex items-center gap-1.5 text-slate-300">
            <Clock className="w-3.5 h-3.5 text-sky-400" />
            Resets in <strong className="text-sky-200">{countdown}</strong>
          </span>
        </div>

        {/* Scrollable Quest Requirements & Direct Progress Logger */}
        <div className="p-5 sm:p-6 space-y-3.5 overflow-y-auto flex-1">
          <p className="text-xs text-slate-400 leading-relaxed">
            Log sets or distance right here or anytime throughout the day from your Quests screen.
            All progress saves automatically to your account.
          </p>

          {day.exercises.map((item) => {
            const def = EXERCISE_BY_ID[item.exerciseId];
            if (!def) return null;
            const pct = Math.min(100, Math.round((item.completed / item.target) * 100));
            const unitLabel = getExerciseUnitLabel(def, profile.unitSystem);
            const displayTarget = toDisplayTarget(item.target, def.metricType, profile.unitSystem);
            const displayCompleted = toDisplayCompleted(
              item.completed,
              item.target,
              def.metricType,
              profile.unitSystem
            );
            const step = getExerciseStepSize(def.metricType, profile.unitSystem);
            const inputStep = getExerciseInputStep(def.metricType);
            const customValue = customInputs[item.exerciseId] ?? '';

            return (
              <div
                key={item.exerciseId}
                className={`rounded-xl border p-4 space-y-3 transition-colors ${
                  item.isCompleted
                    ? 'border-emerald-400/40 bg-emerald-950/20'
                    : 'border-slate-800 bg-slate-950/75'
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <h3 className="font-display text-base font-semibold text-white">
                        {def.name}
                      </h3>
                      {item.isCompleted && (
                        <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                      )}
                    </div>
                    <p className="text-xs text-slate-400 mt-0.5">
                      {def.category.charAt(0).toUpperCase() + def.category.slice(1)} · Difficulty{' '}
                      <span className="font-mono tabular-nums">{def.difficulty}/5</span> · +{def.xpReward} XP
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <span className="font-mono text-sm font-semibold tabular-nums text-sky-200">
                      {displayCompleted} / {displayTarget} {unitLabel}
                    </span>
                    <button
                      type="button"
                      onClick={() => onInspectExercise(def)}
                      className="min-h-[38px] px-2.5 py-1 rounded-lg border border-slate-700 hover:border-sky-400/50 text-slate-300 hover:text-sky-200 text-xs font-medium inline-flex items-center gap-1"
                    >
                      <Play className="w-3 h-3" />
                      Guide
                    </button>
                  </div>
                </div>

                {/* Progress Bar */}
                <div className="h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
                  <div
                    className={`h-full transition-all duration-200 ${
                      item.isCompleted ? 'bg-emerald-400' : 'bg-sky-400'
                    }`}
                    style={{ width: `${pct}%` }}
                  />
                </div>

                {/* Quick & Exact Progress Logging Controls */}
                {!item.isCompleted && (
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={busy || item.completed <= 0}
                        aria-label={`Subtract ${step} ${unitLabel} from ${def.name}`}
                        onClick={() =>
                          void onUpdateExerciseProgress(
                            day.date,
                            item.exerciseId,
                            applyDisplayProgressDelta(
                              item.completed,
                              item.target,
                              -step,
                              def.metricType,
                              profile.unitSystem
                            )
                          )
                        }
                        className="min-h-[44px] min-w-[44px] rounded-lg border border-slate-700 hover:border-slate-500 disabled:opacity-35 text-slate-300 flex items-center justify-center transition-colors"
                      >
                        <Minus className="w-4 h-4" />
                      </button>

                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          void onUpdateExerciseProgress(
                            day.date,
                            item.exerciseId,
                            applyDisplayProgressDelta(
                              item.completed,
                              item.target,
                              step,
                              def.metricType,
                              profile.unitSystem
                            )
                          )
                        }
                        className="min-h-[44px] px-3.5 rounded-lg border border-sky-400/40 bg-sky-500/12 hover:bg-sky-500/22 text-sky-200 font-mono text-xs font-semibold tabular-nums inline-flex items-center gap-1 transition-colors"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        {step} {unitLabel}
                      </button>

                      <div className="flex items-center gap-1">
                        <input
                          type="number"
                          inputMode="decimal"
                          min={0}
                          step={inputStep}
                          placeholder={`+${unitLabel}`}
                          aria-label={`Log custom ${unitLabel} for ${def.name}`}
                          value={customValue}
                          onChange={(e) =>
                            setCustomInputs((prev) => ({
                              ...prev,
                              [item.exerciseId]: e.target.value,
                            }))
                          }
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              void handleAddCustomAmount(
                                item.exerciseId,
                                item.completed,
                                item.target,
                                def.metricType
                              );
                            }
                          }}
                          className="w-20 min-h-[44px] px-2.5 rounded-lg bg-slate-900 border border-slate-700 focus:border-sky-400 focus:outline-none font-mono text-xs tabular-nums text-white"
                        />
                        <button
                          type="button"
                          disabled={busy || !customValue || Number(customValue) <= 0}
                          onClick={() =>
                            void handleAddCustomAmount(
                              item.exerciseId,
                              item.completed,
                              item.target,
                              def.metricType
                            )
                          }
                          className="min-h-[44px] px-3 rounded-lg border border-slate-700 hover:border-sky-400/50 disabled:opacity-40 text-slate-200 text-xs font-semibold transition-colors"
                        >
                          Log
                        </button>
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        void onUpdateExerciseProgress(day.date, item.exerciseId, item.target)
                      }
                      className="min-h-[44px] px-4 rounded-lg bg-sky-500 hover:bg-sky-400 disabled:opacity-50 text-slate-950 font-semibold text-xs inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
                    >
                      <Check className="w-3.5 h-3.5" />
                      Complete
                    </button>
                  </div>
                )}
              </div>
            );
          })}

          {allCleared ? (
            <div className="rounded-xl border border-emerald-400/35 bg-emerald-950/25 p-4 flex items-center gap-3">
              <Trophy className="w-5 h-5 text-emerald-400 shrink-0" />
              <div className="text-xs">
                <p className="font-semibold text-emerald-200">All Daily Requirements Met</p>
                <p className="text-emerald-300/80 mt-0.5">
                  Earned +{day.xpEarned} XP today. Your streak and level-up rewards are safe.
                </p>
              </div>
            </div>
          ) : (
            <div className="rounded-xl border border-amber-400/25 bg-amber-950/15 p-3.5 flex items-start gap-2.5 text-xs text-amber-200/90">
              <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
              <span>
                Warning: Failing to complete today&apos;s daily quest before midnight resets your
                streak and revokes recent level-up rewards.
              </span>
            </div>
          )}
        </div>

        {/* Footer Actions & Optional Device Notification Enable */}
        <div className="px-5 sm:px-6 py-4 border-t border-sky-400/20 bg-slate-950/60 flex flex-wrap items-center justify-between gap-3">
          <div>
            {notificationState === 'default' && (
              <button
                type="button"
                disabled={enablingNotif}
                onClick={() => void handleRequestNotif()}
                className="min-h-[44px] px-3.5 py-2 rounded-lg border border-sky-400/40 bg-sky-500/10 hover:bg-sky-500/20 text-sky-200 text-xs font-medium inline-flex items-center gap-2 transition-colors"
              >
                <Bell className="w-3.5 h-3.5" />
                {enablingNotif ? 'Enabling...' : 'Enable Device Alerts'}
              </button>
            )}
            {notificationState === 'granted' && (
              <span className="text-xs text-emerald-300 inline-flex items-center gap-1.5">
                <BellRing className="w-3.5 h-3.5" />
                Device Quest Alerts Active
              </span>
            )}
            {notificationState === 'denied' && (
              <span className="text-xs text-slate-400">
                Browser notifications blocked in site settings
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={onAcknowledge}
            className="min-h-[44px] px-6 py-2 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold text-sm transition-colors whitespace-nowrap"
          >
            {allCleared ? 'Close' : 'Accept Quest'}
          </button>
        </div>
      </div>
    </div>
  );
};
