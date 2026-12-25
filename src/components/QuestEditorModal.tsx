import React, { useMemo, useState } from 'react';
import { AlertCircle, Plus, Search, Trash2, X } from 'lucide-react';
import { EXERCISE_BY_ID, EXERCISE_LIBRARY } from '../data/exercises';
import {
  fromDisplayTarget,
  getExerciseEditorStep,
  getExerciseUnitLabel,
  toDisplayTarget,
} from '../lib/unitUtils';
import {
  calculateExerciseTarget,
  isExerciseAllowedForEquipment,
} from '../lib/workoutGenerator';
import type { DailyQuestDay, DailyQuestExercise, HunterProfile } from '../types/arise';

interface Props {
  day: DailyQuestDay;
  profile: HunterProfile;
  intensityMultiplier: number;
  onSave: (exercises: DailyQuestExercise[]) => Promise<void>;
  onClose: () => void;
}

export const QuestEditorModal: React.FC<Props> = ({
  day,
  profile,
  intensityMultiplier,
  onSave,
  onClose,
}) => {
  const [draft, setDraft] = useState<DailyQuestExercise[]>(() =>
    day.exercises.map((ex) => ({ ...ex }))
  );
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'all' | 'bodyweight' | 'cardio' | 'weights'>(
    'all'
  );
  const [matchEquipmentOnly, setMatchEquipmentOnly] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const draftIds = useMemo(() => new Set(draft.map((d) => d.exerciseId)), [draft]);
  const equipmentType = profile.equipmentType ?? 'full_gym';

  const availableToAdd = useMemo(() => {
    const q = search.trim().toLowerCase();
    return EXERCISE_LIBRARY.filter((ex) => {
      if (draftIds.has(ex.id)) return false;
      if (matchEquipmentOnly && !isExerciseAllowedForEquipment(ex, equipmentType)) return false;
      if (categoryFilter !== 'all' && ex.category !== categoryFilter) return false;
      if (q && !ex.name.toLowerCase().includes(q) && !ex.muscleGroups.join(' ').toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [draftIds, search, categoryFilter, matchEquipmentOnly, equipmentType]);

  const handleRemove = (exerciseId: string) => {
    if (draft.length <= 1) {
      setError('A daily quest cannot be empty. At least one exercise must remain.');
      return;
    }
    setError('');
    setDraft((prev) => prev.filter((item) => item.exerciseId !== exerciseId));
  };

  const handleTargetChange = (exerciseId: string, nextDisplayVal: number) => {
    const def = EXERCISE_BY_ID[exerciseId];
    if (!def || Number.isNaN(nextDisplayVal)) return;
    const canonicalVal = fromDisplayTarget(nextDisplayVal, def.metricType, profile.unitSystem);
    setDraft((prev) =>
      prev.map((item) => {
        if (item.exerciseId !== exerciseId) return item;
        const clamped = Math.max(def.minTarget, Math.min(def.maxTarget, canonicalVal));
        return {
          ...item,
          target: clamped,
          completed: Math.min(item.completed, clamped),
          isCompleted: item.completed >= clamped,
        };
      })
    );
  };

  const handleAdd = (exerciseId: string) => {
    const def = EXERCISE_BY_ID[exerciseId];
    if (!def || draftIds.has(exerciseId)) return;
    setError('');
    const target = calculateExerciseTarget(def, profile, intensityMultiplier);
    setDraft((prev) => [
      ...prev,
      {
        exerciseId,
        target,
        completed: 0,
        isCompleted: false,
      },
    ]);
  };

  const handleSave = async () => {
    if (draft.length < 1) {
      setError('A daily quest must contain at least one exercise.');
      return;
    }
    setSaving(true);
    try {
      await onSave(draft);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save quest changes.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 backdrop-blur-sm p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="quest-editor-title"
    >
      <div className="system-window system-corner w-full max-w-3xl rounded-xl overflow-hidden my-auto">
        <div className="flex items-start justify-between gap-4 px-6 py-4 border-b border-sky-400/20">
          <div>
            <h3 id="quest-editor-title" className="font-display text-xl font-bold text-white">
              Modify Daily Quest · Day {day.dayNumber}
            </h3>
            <p className="text-xs text-slate-400 mt-1">
              Swap, tune targets, or add registered exercises. At least one exercise must remain.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close quest editor"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-400 hover:text-white hover:bg-slate-800/70"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 grid grid-cols-1 lg:grid-cols-2 gap-6 max-h-[72vh] overflow-y-auto">
          {/* Active Quest List */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-semibold text-sky-300">
                Current Quest ({draft.length})
              </h4>
              <span className="text-xs text-slate-500">Min 1 required</span>
            </div>

            <div className="space-y-2.5">
              {draft.map((item) => {
                const def = EXERCISE_BY_ID[item.exerciseId];
                if (!def) return null;
                const isLast = draft.length <= 1;
                const unitLabel = getExerciseUnitLabel(def, profile.unitSystem);
                const displayTarget = toDisplayTarget(
                  item.target,
                  def.metricType,
                  profile.unitSystem
                );
                const displayMin = toDisplayTarget(
                  def.minTarget,
                  def.metricType,
                  profile.unitSystem
                );
                const displayMax = toDisplayTarget(
                  def.maxTarget,
                  def.metricType,
                  profile.unitSystem
                );
                const editorStep = getExerciseEditorStep(def.metricType, profile.unitSystem);
                return (
                  <div
                    key={item.exerciseId}
                    className="rounded-xl border border-slate-800 bg-slate-950/80 p-3.5 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-white truncate">{def.name}</p>
                      <p className="text-xs text-slate-400">
                        {def.category} · Difficulty {def.difficulty}/5
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <input
                        aria-label={`Target ${unitLabel} for ${def.name}`}
                        type="number"
                        step={editorStep}
                        min={displayMin}
                        max={displayMax}
                        value={displayTarget}
                        onChange={(e) => handleTargetChange(item.exerciseId, Number(e.target.value))}
                        className="w-20 min-h-[40px] px-2.5 rounded-lg bg-slate-900 border border-slate-700 text-right font-mono tabular-nums text-sm text-sky-200 focus:border-sky-400 focus:outline-none"
                      />
                      <span className="text-xs text-slate-400 w-8">{unitLabel}</span>
                      <button
                        type="button"
                        disabled={isLast}
                        onClick={() => handleRemove(item.exerciseId)}
                        title={
                          isLast
                            ? 'Cannot remove the final exercise from a daily quest'
                            : `Remove ${def.name}`
                        }
                        aria-label={`Remove ${def.name}`}
                        className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg border border-slate-800 text-slate-400 hover:text-rose-300 hover:border-rose-400/40 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Add From Registered Exercise Library */}
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h4 className="text-sm font-semibold text-sky-300">Add Registered Exercises</h4>
              <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-400 cursor-pointer">
                <input
                  type="checkbox"
                  checked={matchEquipmentOnly}
                  onChange={(e) => setMatchEquipmentOnly(e.target.checked)}
                  className="rounded border-slate-600 bg-slate-950 text-sky-500 focus:ring-sky-500"
                />
                My equipment only
              </label>
            </div>
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search exercises or muscles..."
                className="w-full min-h-[40px] pl-9 pr-3 rounded-lg bg-slate-950 border border-slate-800 text-sm text-white placeholder:text-slate-500 focus:border-sky-400 focus:outline-none"
              />
            </div>

            <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-900/90 border border-slate-800">
              {(['all', 'bodyweight', 'cardio', 'weights'] as const).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategoryFilter(cat)}
                  className={`flex-1 py-1.5 text-xs font-medium rounded-md capitalize transition-colors ${
                    categoryFilter === cat
                      ? 'bg-sky-500 text-slate-950 font-semibold'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
              {availableToAdd.length === 0 ? (
                <p className="text-xs text-slate-500 py-6 text-center">
                  No additional exercises match your filter.
                </p>
              ) : (
                availableToAdd.map((ex) => (
                  <div
                    key={ex.id}
                    className="rounded-lg border border-slate-800/90 bg-slate-950/60 px-3.5 py-2.5 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-100 truncate">{ex.name}</p>
                      <p className="text-xs text-slate-400 truncate">
                        {ex.category} · Difficulty {ex.difficulty}/5 · {ex.muscleGroups.slice(0, 2).join(', ')}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleAdd(ex.id)}
                      className="min-h-[38px] px-3 rounded-lg border border-sky-400/40 bg-sky-500/10 hover:bg-sky-500/20 text-sky-200 text-xs font-medium inline-flex items-center gap-1 shrink-0"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Add
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

        {error && (
          <div className="mx-6 mb-3 rounded-lg border border-rose-400/40 bg-rose-950/60 px-3.5 py-2.5 text-xs text-rose-200 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <div className="flex items-center justify-end gap-3 px-6 py-4 border-t border-slate-800 bg-slate-950/50">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[42px] px-4 py-2 rounded-lg border border-slate-700 text-slate-300 hover:text-white text-sm font-medium"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={saving || draft.length < 1}
            onClick={() => void handleSave()}
            className="min-h-[42px] px-5 py-2 rounded-lg bg-sky-500 hover:bg-sky-400 disabled:opacity-50 text-slate-950 font-semibold text-sm"
          >
            {saving ? 'Saving...' : 'Save Changes'}
          </button>
        </div>
      </div>
    </div>
  );
};
