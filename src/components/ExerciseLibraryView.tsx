import React, { useMemo, useState } from 'react';
import { Play, Search } from 'lucide-react';
import { EXERCISE_LIBRARY } from '../data/exercises';
import { getExerciseUnitLabel, toDisplayTarget } from '../lib/unitUtils';
import type { ExerciseCategory, ExerciseDefinition, UnitSystem } from '../types/arise';

interface Props {
  unitSystem: UnitSystem;
  onSelectExercise: (exercise: ExerciseDefinition) => void;
}

export const ExerciseLibraryView: React.FC<Props> = ({ unitSystem, onSelectExercise }) => {
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<ExerciseCategory | 'all'>('all');
  const [maxDifficulty, setMaxDifficulty] = useState<number>(5);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return EXERCISE_LIBRARY.filter((ex) => {
      if (category !== 'all' && ex.category !== category) return false;
      if (ex.difficulty > maxDifficulty) return false;
      if (
        q &&
        !ex.name.toLowerCase().includes(q) &&
        !ex.muscleGroups.join(' ').toLowerCase().includes(q) &&
        !ex.equipment.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [search, category, maxDifficulty]);

  return (
    <div className="space-y-6">
      <div className="system-window system-corner rounded-2xl p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <p className="text-xs font-mono text-sky-300">Modular Exercise Registry</p>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-white mt-0.5">
              Exercise Library
            </h1>
            <p className="text-sm text-slate-400 mt-1">
              {EXERCISE_LIBRARY.length} registered bodyweight, cardio, and weight movements with
              video guides and difficulty ratings.
            </p>
          </div>
          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search exercise or muscle..."
              className="w-full min-h-[42px] pl-10 pr-4 rounded-lg bg-slate-950 border border-slate-800 focus:border-sky-400 focus:outline-none text-sm text-white placeholder:text-slate-500"
            />
          </div>
        </div>

        {/* Interactive Filter Bar */}
        <div className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t border-slate-800">
          <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-900 border border-slate-800">
            {(
              [
                ['all', 'All'],
                ['bodyweight', 'Bodyweight'],
                ['cardio', 'Cardio'],
                ['weights', 'Weights'],
              ] as const
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => setCategory(val)}
                className={`min-h-[36px] px-3.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                  category === val
                    ? 'bg-sky-500 text-slate-950 font-semibold'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-3 text-xs text-slate-400">
            <label htmlFor="lib-diff" className="whitespace-nowrap">
              Max Difficulty:{' '}
              <span className="font-mono tabular-nums text-sky-300">{maxDifficulty}/5</span>
            </label>
            <input
              id="lib-diff"
              type="range"
              min={1}
              max={5}
              value={maxDifficulty}
              onChange={(e) => setMaxDifficulty(Number(e.target.value))}
              className="w-28 accent-sky-400"
            />
          </div>
        </div>
      </div>

      {/* Exercise Cards Grid */}
      {filtered.length === 0 ? (
        <div className="system-window rounded-2xl p-10 text-center space-y-2">
          <p className="text-sm font-medium text-slate-300">No exercises match your current filter.</p>
          <button
            type="button"
            onClick={() => {
              setSearch('');
              setCategory('all');
              setMaxDifficulty(5);
            }}
            className="text-xs text-sky-300 hover:text-sky-200 font-medium underline"
          >
            Reset Filters
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((ex) => (
            <article
              key={ex.id}
              className="system-window rounded-xl p-5 flex flex-col justify-between gap-4 hover:border-sky-400/55 transition-colors"
            >
              <div className="space-y-2.5">
                <div className="flex items-start justify-between gap-3">
                  <h2 className="font-display text-lg font-bold text-white leading-snug">
                    {ex.name}
                  </h2>
                  <span
                    className="font-mono text-xs font-semibold tabular-nums text-sky-300 shrink-0"
                    title={`Difficulty ${ex.difficulty} out of 5`}
                  >
                    Lv.{ex.difficulty}/5
                  </span>
                </div>

                <p className="text-xs text-slate-400">
                  {ex.category.charAt(0).toUpperCase() + ex.category.slice(1)} · {ex.equipment} · +
                  {ex.xpReward} XP
                </p>

                <p className="text-sm text-slate-300 leading-relaxed line-clamp-3">
                  {ex.description}
                </p>

                <p className="text-xs text-slate-400">
                  Targets: {ex.muscleGroups.join(', ')}
                </p>
              </div>

              <div className="flex items-center justify-between gap-3 pt-3 border-t border-slate-800/80">
                <span className="font-mono text-xs tabular-nums text-slate-400">
                  Base {toDisplayTarget(ex.baseTarget, ex.metricType, unitSystem)}{' '}
                  {getExerciseUnitLabel(ex, unitSystem)}
                </span>
                <button
                  type="button"
                  onClick={() => onSelectExercise(ex)}
                  className="min-h-[40px] px-3.5 py-2 rounded-lg bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/40 text-sky-200 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
                >
                  <Play className="w-3.5 h-3.5" />
                  Video Guide
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
};
