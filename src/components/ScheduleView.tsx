import React, { useState } from 'react';
import { CalendarPlus, CheckCircle2, Clock, Moon, XCircle } from 'lucide-react';
import { DAY_OF_WEEK_LABELS, WEEKLY_FEEDBACK_CONFIG } from '../data/config/progression';
import { EXERCISE_BY_ID } from '../data/exercises';
import { formatReadableDate } from '../lib/dateUtils';
import { getExerciseUnitLabel, toDisplayTarget } from '../lib/unitUtils';
import type { DailyQuestDay, MonthlyPlan, UnitSystem } from '../types/arise';

interface Props {
  plan: MonthlyPlan | null;
  todayDateKey: string;
  unitSystem: UnitSystem;
  onOpenNextMonthModal: () => void;
}

export const ScheduleView: React.FC<Props> = ({
  plan,
  todayDateKey,
  unitSystem,
  onOpenNextMonthModal,
}) => {
  const [selectedDay, setSelectedDay] = useState<DailyQuestDay | null>(() => {
    if (!plan) return null;
    return plan.days.find((d) => d.date === todayDateKey) ?? plan.days[0] ?? null;
  });

  if (!plan) {
    return (
      <div className="system-window system-corner rounded-2xl p-8 text-center space-y-4">
        <h1 className="font-display text-2xl font-bold text-white">No Active Monthly Plan</h1>
        <p className="text-sm text-slate-400">
          Generate a personalized 30-day quest schedule tailored to your stats and off days.
        </p>
        <button
          type="button"
          onClick={onOpenNextMonthModal}
          className="min-h-[44px] px-5 py-2.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold text-sm inline-flex items-center gap-2"
        >
          <CalendarPlus className="w-4 h-4" />
          Generate Monthly Plan
        </button>
      </div>
    );
  }

  const completedDays = plan.days.filter((d) => d.status === 'completed').length;
  const trainingDays = plan.days.filter((d) => !d.isOffDay).length;

  return (
    <div className="space-y-6">
      <div className="system-window system-corner rounded-2xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <p className="text-xs font-mono text-sky-300">
            Month {plan.monthNumber} · {plan.startDate} to {plan.endDate}
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-white">
            30-Day Quest Schedule
          </h1>
          <p className="text-xs text-slate-400 font-mono tabular-nums">
            Completed {completedDays}/{trainingDays} training days · Off Days:{' '}
            {plan.offDays.length > 0
              ? plan.offDays.map((d) => DAY_OF_WEEK_LABELS[d]).join(', ')
              : 'None'}{' '}
            · Calibration: {WEEKLY_FEEDBACK_CONFIG[plan.weeklyFeedback]?.label} (
            {plan.intensityMultiplier}x)
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenNextMonthModal}
          className="min-h-[44px] px-4 py-2.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold text-sm inline-flex items-center gap-2 whitespace-nowrap self-start sm:self-center"
        >
          <CalendarPlus className="w-4 h-4" />
          Weekly Check-In & Next Month
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* 30-Day Grid */}
        <div className="lg:col-span-8 system-window rounded-2xl p-5">
          <div className="grid grid-cols-3 sm:grid-cols-5 md:grid-cols-6 gap-2.5">
            {plan.days.map((day) => {
              const isToday = day.date === todayDateKey;
              const isSelected = selectedDay?.date === day.date;

              return (
                <button
                  key={day.date}
                  type="button"
                  onClick={() => setSelectedDay(day)}
                  className={`min-h-[76px] p-2.5 rounded-xl border text-left flex flex-col justify-between transition-colors ${
                    isSelected
                      ? 'border-sky-400 bg-sky-500/20'
                      : isToday
                        ? 'border-sky-400/60 bg-sky-500/10'
                        : day.status === 'completed'
                          ? 'border-emerald-400/35 bg-emerald-950/25'
                          : day.status === 'missed'
                            ? 'border-rose-400/35 bg-rose-950/25'
                            : day.isOffDay
                              ? 'border-slate-800/80 bg-slate-950/40'
                              : 'border-slate-800 bg-slate-950/75 hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="font-mono text-xs font-semibold tabular-nums text-slate-300">
                      D{day.dayNumber}
                    </span>
                    {day.status === 'completed' && (
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                    )}
                    {day.status === 'missed' && <XCircle className="w-3.5 h-3.5 text-rose-400" />}
                    {day.isOffDay && <Moon className="w-3.5 h-3.5 text-slate-500" />}
                    {!day.isOffDay && day.status === 'pending' && (
                      <Clock className="w-3.5 h-3.5 text-sky-400/70" />
                    )}
                  </div>
                  <div>
                    <p className="text-[11px] font-medium text-slate-300">
                      {DAY_OF_WEEK_LABELS[day.dayOfWeek]}
                    </p>
                    <p className="text-[10px] text-slate-500 truncate">
                      {day.isOffDay ? 'Off Day' : `${day.exercises.length} tasks`}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Selected Day Preview */}
        <aside className="lg:col-span-4 system-window system-corner rounded-2xl p-5 space-y-4">
          {selectedDay ? (
            <>
              <div>
                <p className="text-xs font-mono text-sky-300">
                  Day {selectedDay.dayNumber} · {formatReadableDate(selectedDay.date)}
                </p>
                <h2 className="font-display text-lg font-bold text-white mt-0.5">
                  {selectedDay.focusTitle}
                </h2>
                <p className="text-xs text-slate-400 capitalize mt-0.5">
                  Status: {selectedDay.status}
                </p>
              </div>

              {selectedDay.isOffDay ? (
                <p className="text-sm text-slate-400">
                  Scheduled rest day. No exercises required and zero penalty risk.
                </p>
              ) : (
                <ul className="space-y-2.5 border-t border-slate-800 pt-3">
                  {selectedDay.exercises.map((ex) => {
                    const def = EXERCISE_BY_ID[ex.exerciseId];
                    if (!def) return null;
                    return (
                      <li
                        key={ex.exerciseId}
                        className="flex items-center justify-between gap-2 text-sm"
                      >
                        <span className="text-slate-200 truncate">{def.name}</span>
                        <span className="font-mono text-xs tabular-nums text-sky-300 shrink-0">
                          {toDisplayTarget(ex.target, def.metricType, unitSystem)}{' '}
                          {getExerciseUnitLabel(def, unitSystem)}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              )}
            </>
          ) : (
            <p className="text-sm text-slate-400">Select a day to inspect its quest targets.</p>
          )}
        </aside>
      </div>
    </div>
  );
};
