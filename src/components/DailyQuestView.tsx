import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  CalendarPlus,
  Check,
  CheckCircle2,
  Edit3,
  Flame,
  Minus,
  Play,
  Plus,
  ShieldAlert,
  Sparkles,
  Trophy,
  X,
} from 'lucide-react';
import { GEAR_BY_ID } from '../data/config/gear';
import { getRankForLevel, xpRequiredForLevel } from '../data/config/progression';
import { EXERCISE_BY_ID } from '../data/exercises';
import { formatReadableDate } from '../lib/dateUtils';
import {
  applyDisplayProgressDelta,
  getExerciseInputStep,
  getExerciseStepSize,
  getExerciseUnitLabel,
  toDisplayCompleted,
  toDisplayTarget,
} from '../lib/unitUtils';
import { getPhysiquePrescription } from '../lib/workoutGenerator';
import type {
  DailyQuestDay,
  DailyQuestExercise,
  ExerciseDefinition,
  ExerciseMetricType,
  HunterProfile,
  MonthlyPlan,
} from '../types/arise';
import { HunterAvatar } from './HunterAvatar';
import { QuestEditorModal } from './QuestEditorModal';

interface Props {
  profile: HunterProfile;
  plan: MonthlyPlan | null;
  todayDateKey: string;
  busy: boolean;
  onUpdateExerciseProgress: (dayDate: string, exerciseId: string, nextCompleted: number) => Promise<void>;
  onSaveQuestEdits: (dayDate: string, exercises: DailyQuestExercise[]) => Promise<void>;
  onCompleteSpecialQuest: () => Promise<void>;
  onDeclineSpecialQuest: () => Promise<void>;
  onDismissPenaltyNotice: () => Promise<void>;
  onOpenNextMonthModal: () => void;
  onOpenQuestAlert: () => void;
  onInspectExercise: (exercise: ExerciseDefinition) => void;
}

export const DailyQuestView: React.FC<Props> = ({
  profile,
  plan,
  todayDateKey,
  busy,
  onUpdateExerciseProgress,
  onSaveQuestEdits,
  onCompleteSpecialQuest,
  onDeclineSpecialQuest,
  onDismissPenaltyNotice,
  onOpenNextMonthModal,
  onOpenQuestAlert,
  onInspectExercise,
}) => {
  const [editingQuest, setEditingQuest] = useState(false);
  const [customLogInputs, setCustomLogInputs] = useState<Record<string, string>>({});

  const handleLogCustomDelta = async (
    dayDate: string,
    exerciseId: string,
    currentCompleted: number,
    target: number,
    metricType: ExerciseMetricType
  ) => {
    const raw = customLogInputs[exerciseId];
    const delta = Number(raw);
    if (!Number.isFinite(delta) || delta <= 0) return;
    setCustomLogInputs((prev) => ({ ...prev, [exerciseId]: '' }));
    const nextCompleted = applyDisplayProgressDelta(
      currentCompleted,
      target,
      delta,
      metricType,
      profile.unitSystem
    );
    await onUpdateExerciseProgress(dayDate, exerciseId, nextCompleted);
  };

  const rank = getRankForLevel(profile.level);
  const xpNeeded = xpRequiredForLevel(profile.level);
  const xpPct = Math.min(100, Math.round((profile.xp / xpNeeded) * 100));
  const activePhysique = useMemo(
    () => (profile.goals.includes('physical_appearance') ? getPhysiquePrescription(profile) : null),
    [profile]
  );

  const todayDay: DailyQuestDay | undefined = useMemo(() => {
    if (!plan) return undefined;
    return (
      plan.days.find((d) => d.date === todayDateKey) ??
      plan.days.find((d) => !d.isOffDay && d.status === 'pending') ??
      plan.days[plan.days.length - 1]
    );
  }, [plan, todayDateKey]);

  const monthExpired = useMemo(() => {
    if (!plan) return true;
    return todayDateKey > plan.endDate || plan.status === 'completed';
  }, [plan, todayDateKey]);

  const completedCount = todayDay
    ? todayDay.exercises.filter((ex) => ex.isCompleted).length
    : 0;
  const totalCount = todayDay ? todayDay.exercises.length : 0;

  const activeSpecialQuest =
    profile.activeSpecialQuest && profile.activeSpecialQuest.status === 'available'
      ? profile.activeSpecialQuest
      : null;

  const specialQuestExercise = activeSpecialQuest
    ? EXERCISE_BY_ID[activeSpecialQuest.exerciseId]
    : undefined;

  return (
    <div className="space-y-6">
      {/* Missed-Day Penalty Window (if triggered) */}
      {profile.lastPenaltyNotice && (
        <div
          role="alert"
          className="system-window-crimson rounded-2xl p-5 flex flex-col sm:flex-row sm:items-start justify-between gap-4"
        >
          <div className="flex items-start gap-3.5">
            <ShieldAlert className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
            <div className="space-y-1.5">
              <h3 className="font-display text-base font-bold text-rose-200">
                System Penalty Applied · Missed Workout ({profile.lastPenaltyNotice.missedDate})
              </h3>
              <p className="text-sm text-rose-100/90 leading-relaxed">
                {profile.lastPenaltyNotice.message}
              </p>
              {profile.lastPenaltyNotice.revokedRewards.length > 0 && (
                <div className="text-xs text-rose-200/80 space-y-1 pt-1">
                  {profile.lastPenaltyNotice.revokedRewards.map((r, idx) => (
                    <p key={idx} className="font-mono">
                      Revoked Level {r.level} Reward
                      {r.gearIds.length > 0
                        ? ` · Gear Removed: ${r.gearIds
                            .map((gid) => GEAR_BY_ID[gid]?.name ?? gid)
                            .join(', ')}`
                        : ' · Bonus Stats Removed'}
                    </p>
                  ))}
                </div>
              )}
            </div>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={() => void onDismissPenaltyNotice()}
            aria-label="Dismiss penalty notice"
            className="min-h-[40px] px-3.5 py-2 rounded-lg border border-rose-400/40 text-rose-200 hover:bg-rose-500/20 text-xs font-medium inline-flex items-center gap-1.5 self-start shrink-0"
          >
            <X className="w-3.5 h-3.5" />
            Acknowledge
          </button>
        </div>
      )}

      {/* 1% Chance Rare Special Quest Banner */}
      {activeSpecialQuest && (
        <div className="system-window-crimson rounded-2xl overflow-hidden">
          <div className="relative">
            <img
              src="/src/assets/images/special_quest_gate_1798169121640.jpg"
              alt="Dimensional Special Quest Gate"
              referrerPolicy="no-referrer"
              className="w-full h-36 sm:h-44 object-cover opacity-55"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#0E0712] via-[#0E0712]/65 to-transparent" />
            <div className="absolute bottom-4 left-5 right-5 flex flex-wrap items-end justify-between gap-2">
              <div>
                <p className="text-xs font-mono text-rose-300">
                  1% Sudden Anomaly · No Penalty on Failure
                </p>
                <h2 className="font-display text-xl sm:text-2xl font-bold text-white">
                  {activeSpecialQuest.title}
                </h2>
              </div>
              <span className="font-mono text-sm font-bold tabular-nums text-amber-300">
                +{activeSpecialQuest.xpReward} XP
              </span>
            </div>
          </div>

          <div className="p-5 space-y-4">
            <p className="text-sm text-slate-200 leading-relaxed">
              {activeSpecialQuest.description}
            </p>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-mono text-slate-300">
              <span>
                Objective: {specialQuestExercise?.name ?? activeSpecialQuest.exerciseId}{' '}
                <strong className="text-white tabular-nums">
                  {specialQuestExercise
                    ? `${toDisplayTarget(
                        activeSpecialQuest.targetValue,
                        specialQuestExercise.metricType,
                        profile.unitSystem
                      )} ${getExerciseUnitLabel(specialQuestExercise, profile.unitSystem)}`
                    : `${activeSpecialQuest.targetValue} reps`}
                </strong>
              </span>
              <span aria-hidden="true">·</span>
              <span className="text-sky-300">
                +{activeSpecialQuest.statBonus.str} STR / +{activeSpecialQuest.statBonus.agi} AGI / +
                {activeSpecialQuest.statBonus.vit} VIT / +{activeSpecialQuest.statBonus.end} END
              </span>
              {activeSpecialQuest.rewardGearId && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-amber-300">
                    Relic: {GEAR_BY_ID[activeSpecialQuest.rewardGearId]?.name}
                  </span>
                </>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                disabled={busy}
                onClick={() => void onCompleteSpecialQuest()}
                className="min-h-[44px] px-5 py-2.5 rounded-lg bg-rose-500 hover:bg-rose-400 disabled:opacity-50 text-white font-semibold text-sm inline-flex items-center gap-2 transition-colors"
              >
                <Sparkles className="w-4 h-4" />
                Complete Special Quest
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void onDeclineSpecialQuest()}
                className="min-h-[44px] px-4 py-2.5 rounded-lg border border-slate-700 hover:border-slate-500 text-slate-300 hover:text-white text-sm font-medium transition-colors"
              >
                Skip Quest (No Penalty)
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main 2-Column Responsive Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Daily Quest Status Window */}
        <section className="lg:col-span-8 system-window system-corner rounded-2xl p-5 sm:p-7 space-y-6">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-sky-400/20 pb-5">
            <div>
              <p className="text-xs font-mono text-sky-300">
                {plan ? `Month ${plan.monthNumber}` : 'Training Plan'} ·{' '}
                {todayDay ? formatReadableDate(todayDay.date) : formatReadableDate(todayDateKey)}
              </p>
              <h1 className="font-display text-2xl sm:text-3xl font-bold text-white mt-1">
                {monthExpired
                  ? 'Monthly Cycle Complete'
                  : todayDay?.isOffDay
                    ? 'Scheduled Recovery Day'
                    : `Daily Quest: ${todayDay?.focusTitle ?? 'Strength Preparation'}`}
              </h1>
              {todayDay && !todayDay.isOffDay && !monthExpired && (
                <p className="text-xs text-slate-400 mt-1.5 font-mono tabular-nums">
                  Progress: {completedCount}/{totalCount} Objectives Completed
                  {todayDay.customized ? ' · Customized' : ''}
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {todayDay && !todayDay.isOffDay && !monthExpired && (
                <button
                  type="button"
                  onClick={onOpenQuestAlert}
                  className="min-h-[42px] px-3.5 py-2 rounded-lg border border-sky-400/35 bg-sky-500/10 hover:bg-sky-500/20 text-sky-200 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
                >
                  <Bell className="w-3.5 h-3.5" />
                  Quest Alert
                </button>
              )}
              {todayDay && !todayDay.isOffDay && !monthExpired && todayDay.status !== 'completed' && (
                <button
                  type="button"
                  onClick={() => setEditingQuest(true)}
                  className="min-h-[42px] px-3.5 py-2 rounded-lg border border-slate-700 hover:border-sky-400/40 bg-slate-900/70 hover:bg-sky-500/10 text-slate-200 hover:text-sky-200 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  Edit Quest
                </button>
              )}
              {monthExpired && (
                <button
                  type="button"
                  onClick={onOpenNextMonthModal}
                  className="min-h-[44px] px-5 py-2 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold text-sm inline-flex items-center gap-2 whitespace-nowrap"
                >
                  <CalendarPlus className="w-4 h-4" />
                  Generate Next Month
                </button>
              )}
            </div>
          </div>

          {/* Month Complete CTA */}
          {monthExpired ? (
            <div className="py-6 space-y-4">
              <p className="text-sm text-slate-300 leading-relaxed max-w-xl">
                You have reached the end of Month {plan?.monthNumber ?? 1}. Complete your quick
                weekly check-in and choose your off days so the System can calibrate and generate
                your next 30-day quest schedule.
              </p>
              <button
                type="button"
                onClick={onOpenNextMonthModal}
                className="min-h-[46px] px-6 py-2.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold text-sm inline-flex items-center gap-2"
              >
                <CalendarPlus className="w-4 h-4" />
                Start Weekly Check-In & Next Month
              </button>
            </div>
          ) : todayDay?.isOffDay ? (
            <div className="py-8 text-center space-y-3">
              <CheckCircle2 className="w-10 h-10 text-sky-400 mx-auto" />
              <h2 className="font-display text-xl font-bold text-white">Rest & Recover</h2>
              <p className="text-sm text-slate-400 max-w-md mx-auto">
                Today is one of your chosen off days. Your training streak and level-up rewards are
                fully protected. Hydrate, stretch, or browse the Exercise Library.
              </p>
            </div>
          ) : todayDay ? (
            <div className="space-y-3.5">
              {todayDay.exercises.map((item) => {
                const def = EXERCISE_BY_ID[item.exerciseId];
                if (!def) return null;
                const pct = Math.min(100, Math.round((item.completed / item.target) * 100));
                const unitLabel = getExerciseUnitLabel(def, profile.unitSystem);
                const displayTarget = toDisplayTarget(
                  item.target,
                  def.metricType,
                  profile.unitSystem
                );
                const displayCompleted = toDisplayCompleted(
                  item.completed,
                  item.target,
                  def.metricType,
                  profile.unitSystem
                );
                const incrementStep = getExerciseStepSize(def.metricType, profile.unitSystem);
                const inputStep = getExerciseInputStep(def.metricType);

                return (
                  <div
                    key={item.exerciseId}
                    className={`rounded-xl border p-4 transition-colors ${
                      item.isCompleted
                        ? 'border-emerald-400/35 bg-emerald-950/20'
                        : 'border-slate-800 bg-slate-950/70'
                    }`}
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-2">
                          <h3 className="font-display text-base font-semibold text-white truncate">
                            {def.name}
                          </h3>
                          {item.isCompleted && (
                            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                          )}
                        </div>
                        <p className="text-xs text-slate-400">
                          {def.category.charAt(0).toUpperCase() + def.category.slice(1)} · Difficulty{' '}
                          <span className="font-mono tabular-nums">{def.difficulty}/5</span> · +
                          {def.xpReward} XP
                        </p>
                      </div>

                      <div className="flex items-center flex-wrap gap-2 shrink-0">
                        <span className="font-mono text-sm font-semibold tabular-nums text-sky-200 mr-1">
                          {displayCompleted} / {displayTarget} {unitLabel}
                        </span>
                        <button
                          type="button"
                          onClick={() => onInspectExercise(def)}
                          className="min-h-[40px] px-3 py-1.5 rounded-lg border border-slate-700 hover:border-sky-400/50 text-slate-300 hover:text-sky-200 text-xs font-medium inline-flex items-center gap-1.5"
                        >
                          <Play className="w-3.5 h-3.5" />
                          Guide
                        </button>
                        {!item.isCompleted && (
                          <>
                            <button
                              type="button"
                              disabled={busy || item.completed <= 0}
                              aria-label={`Subtract ${incrementStep} ${unitLabel} from ${def.name}`}
                              onClick={() =>
                                void onUpdateExerciseProgress(
                                  todayDay.date,
                                  item.exerciseId,
                                  applyDisplayProgressDelta(
                                    item.completed,
                                    item.target,
                                    -incrementStep,
                                    def.metricType,
                                    profile.unitSystem
                                  )
                                )
                              }
                              className="min-h-[40px] min-w-[40px] rounded-lg border border-slate-700 hover:border-slate-500 disabled:opacity-35 text-slate-300 flex items-center justify-center"
                            >
                              <Minus className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() =>
                                void onUpdateExerciseProgress(
                                  todayDay.date,
                                  item.exerciseId,
                                  applyDisplayProgressDelta(
                                    item.completed,
                                    item.target,
                                    incrementStep,
                                    def.metricType,
                                    profile.unitSystem
                                  )
                                )
                              }
                              className="min-h-[40px] px-3 py-1.5 rounded-lg border border-sky-400/35 bg-sky-500/10 hover:bg-sky-500/20 text-sky-200 font-mono text-xs font-semibold tabular-nums inline-flex items-center gap-1"
                            >
                              <Plus className="w-3 h-3" />
                              {incrementStep}
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() =>
                                void onUpdateExerciseProgress(todayDay.date, item.exerciseId, item.target)
                              }
                              className="min-h-[40px] px-3.5 py-1.5 rounded-lg bg-sky-500 hover:bg-sky-400 disabled:opacity-50 text-slate-950 font-semibold text-xs inline-flex items-center gap-1"
                            >
                              <Check className="w-3.5 h-3.5" />
                              Complete
                            </button>
                          </>
                        )}
                      </div>
                    </div>

                    {/* Custom All-Day Progress Entry */}
                    {!item.isCompleted && (
                      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                        <span className="text-[11px] text-slate-500">
                          Log partial progress anytime during the day
                        </span>
                        <div className="flex items-center gap-1.5">
                          <input
                            type="number"
                            inputMode="decimal"
                            min={0}
                            step={inputStep}
                            placeholder={`Add ${unitLabel}`}
                            aria-label={`Add custom ${unitLabel} for ${def.name}`}
                            value={customLogInputs[item.exerciseId] ?? ''}
                            onChange={(e) =>
                              setCustomLogInputs((prev) => ({
                                ...prev,
                                [item.exerciseId]: e.target.value,
                              }))
                            }
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                void handleLogCustomDelta(
                                  todayDay.date,
                                  item.exerciseId,
                                  item.completed,
                                  item.target,
                                  def.metricType
                                );
                              }
                            }}
                            className="w-24 min-h-[38px] px-2.5 rounded-lg bg-slate-900 border border-slate-700 focus:border-sky-400 focus:outline-none font-mono text-xs tabular-nums text-white"
                          />
                          <button
                            type="button"
                            disabled={
                              busy ||
                              !customLogInputs[item.exerciseId] ||
                              Number(customLogInputs[item.exerciseId]) <= 0
                            }
                            onClick={() =>
                              void handleLogCustomDelta(
                                todayDay.date,
                                item.exerciseId,
                                item.completed,
                                item.target,
                                def.metricType
                              )
                            }
                            className="min-h-[38px] px-3 rounded-lg border border-slate-700 hover:border-sky-400/50 disabled:opacity-40 text-slate-200 text-xs font-semibold transition-colors"
                          >
                            Log
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Progress Bar */}
                    <div className="mt-3 h-1.5 w-full rounded-full bg-slate-800/90 overflow-hidden">
                      <div
                        className={`h-full transition-all duration-300 ${
                          item.isCompleted ? 'bg-emerald-400' : 'bg-sky-400'
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}

              {/* Quest Status Footer Notice */}
              {todayDay.status === 'completed' ? (
                <div className="rounded-xl border border-emerald-400/35 bg-emerald-950/25 p-4 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <Trophy className="w-5 h-5 text-emerald-400 shrink-0" />
                    <div>
                      <p className="text-sm font-semibold text-emerald-200">
                        Daily Quest Cleared
                      </p>
                      <p className="text-xs text-emerald-300/80">
                        Earned +{todayDay.xpEarned} XP today. Your level-up rewards remain secure.
                      </p>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="rounded-xl border border-amber-400/25 bg-amber-950/15 p-3.5 flex items-start gap-2.5 text-xs text-amber-200/90">
                  <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                  <span>
                    Complete all objectives before midnight. Skipping a scheduled workout day resets
                    your streak and revokes recent level-up rewards.
                  </span>
                </div>
              )}
            </div>
          ) : null}
        </section>

        {/* Right Column: Hunter Status Window */}
        <aside className="lg:col-span-4 system-window system-corner rounded-2xl p-5 sm:p-6 space-y-5">
          <div className="flex items-center gap-4">
            <HunterAvatar
              avatar={profile.avatar}
              level={profile.level}
              username={profile.username}
              size="md"
            />
            <div className="min-w-0 space-y-1">
              <p className="text-xs font-mono text-sky-300">{rank.title}</p>
              <h2 className="font-display text-xl font-bold text-white truncate">
                {profile.username}
              </h2>
              <p className="text-xs text-slate-400 truncate">{profile.avatar.title}</p>
              <p className="font-mono text-lg font-bold tabular-nums text-sky-300 pt-0.5">
                Lv. {profile.level}
              </p>
            </div>
          </div>

          {/* XP Progress Bar */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs font-mono tabular-nums">
              <span className="text-slate-400">Experience</span>
              <span className="text-sky-200">
                {profile.xp} / {xpNeeded} XP
              </span>
            </div>
            <div className="h-2 w-full rounded-full bg-slate-800 overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-sky-500 to-cyan-300 transition-all duration-300"
                style={{ width: `${xpPct}%` }}
              />
            </div>
          </div>

          {/* Core RPG Attributes */}
          <div className="grid grid-cols-2 gap-3 pt-2 border-t border-slate-800">
            {(
              [
                ['STR', 'Strength', profile.stats.str],
                ['AGI', 'Agility', profile.stats.agi],
                ['VIT', 'Vitality', profile.stats.vit],
                ['END', 'Endurance', profile.stats.end],
              ] as const
            ).map(([abbr, label, val]) => (
              <div
                key={abbr}
                className="rounded-xl border border-slate-800 bg-slate-950/75 px-3.5 py-2.5 flex items-center justify-between"
              >
                <div>
                  <p className="font-mono text-xs font-semibold text-sky-300">{abbr}</p>
                  <p className="text-[11px] text-slate-500">{label}</p>
                </div>
                <span className="font-mono text-lg font-bold tabular-nums text-white">{val}</span>
              </div>
            ))}
          </div>

          {/* Key Counters */}
          <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-800 text-center">
            <div>
              <p className="font-mono text-lg font-bold tabular-nums text-white inline-flex items-center gap-1">
                <Flame className="w-4 h-4 text-amber-400" />
                {profile.streak}
              </p>
              <p className="text-[11px] text-slate-400">Day Streak</p>
            </div>
            <div>
              <p className="font-mono text-lg font-bold tabular-nums text-white">
                {profile.workoutsCompleted}
              </p>
              <p className="text-[11px] text-slate-400">Quests</p>
            </div>
            <div>
              <p className="font-mono text-lg font-bold tabular-nums text-sky-300">
                {profile.unlockedAchievementIds.length}
              </p>
              <p className="text-[11px] text-slate-400">Badges</p>
            </div>
          </div>

          {/* Active Physical Appearance Calibration Readout */}
          {activePhysique && (
            <div className="pt-3 border-t border-slate-800 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-mono font-semibold text-sky-300 inline-flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5" />
                  Physique Focus
                </span>
                <span className="text-[11px] font-mono text-slate-400 tabular-nums">
                  {activePhysique.effectiveRank}-Rank · BMI {activePhysique.bmi}
                </span>
              </div>
              <p className="text-xs font-semibold text-white">{activePhysique.label}</p>
              <p className="text-[11px] text-slate-400 leading-relaxed">
                {activePhysique.focusSummary}
              </p>
            </div>
          )}
        </aside>
      </div>

      {/* Quest Editor Modal */}
      {editingQuest && todayDay && plan && (
        <QuestEditorModal
          day={todayDay}
          profile={profile}
          intensityMultiplier={plan.intensityMultiplier}
          onSave={(exercises) => onSaveQuestEdits(todayDay.date, exercises)}
          onClose={() => setEditingQuest(false)}
        />
      )}
    </div>
  );
};
