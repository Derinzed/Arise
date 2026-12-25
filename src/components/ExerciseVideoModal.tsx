import React, { useState } from 'react';
import { ExternalLink, Play, ShieldCheck, X } from 'lucide-react';
import { getExerciseUnitLabel, toDisplayTarget } from '../lib/unitUtils';
import type { ExerciseDefinition, UnitSystem } from '../types/arise';

interface Props {
  exercise: ExerciseDefinition | null;
  unitSystem?: UnitSystem;
  onClose: () => void;
}

export const ExerciseVideoModal: React.FC<Props> = ({
  exercise,
  unitSystem = 'metric',
  onClose,
}) => {
  const [loadEmbed, setLoadEmbed] = useState(true);

  if (!exercise) return null;

  const embedUrl = `https://www.youtube-nocookie.com/embed/${encodeURIComponent(
    exercise.videoGuide.youtubeId
  )}?rel=0&modestbranding=1`;
  const watchUrl = `https://www.youtube.com/watch?v=${encodeURIComponent(
    exercise.videoGuide.youtubeId
  )}`;

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/85 backdrop-blur-sm p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="exercise-guide-title"
    >
      <div className="system-window system-corner w-full max-w-2xl rounded-xl overflow-hidden my-auto">
        <div className="flex items-start justify-between gap-4 px-6 py-4 border-b border-sky-400/20">
          <div>
            <h3 id="exercise-guide-title" className="font-display text-xl font-bold text-slate-100">
              {exercise.name}
            </h3>
            <p className="text-xs text-slate-400 mt-1">
              {exercise.category.charAt(0).toUpperCase() + exercise.category.slice(1)} · Difficulty{' '}
              <span className="font-mono tabular-nums text-sky-300">{exercise.difficulty}/5</span> ·{' '}
              {exercise.equipment}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close exercise video guide"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-100 hover:bg-slate-800/70 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5 max-h-[80vh] overflow-y-auto">
          {/* Video Guide Frame */}
          <div className="rounded-xl overflow-hidden border border-sky-400/25 bg-slate-950">
            {loadEmbed ? (
              <div className="aspect-video w-full relative bg-slate-950">
                <iframe
                  src={embedUrl}
                  title={exercise.videoGuide.title}
                  className="w-full h-full"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                />
              </div>
            ) : (
              <div className="aspect-video w-full flex flex-col items-center justify-center gap-3 p-6 text-center">
                <Play className="w-10 h-10 text-sky-400" />
                <p className="text-sm font-medium text-slate-200">{exercise.videoGuide.title}</p>
                <button
                  type="button"
                  onClick={() => setLoadEmbed(true)}
                  className="min-h-[40px] px-4 py-2 rounded-lg bg-sky-500 text-slate-950 font-semibold text-xs"
                >
                  Load Video Player
                </button>
              </div>
            )}
            <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 bg-slate-900/80 border-t border-slate-800 text-xs text-slate-400">
              <span>
                {exercise.videoGuide.title} · {exercise.videoGuide.channelName} ({exercise.videoGuide.durationLabel})
              </span>
              <a
                href={watchUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-sky-300 hover:text-sky-200 font-medium"
              >
                Open on YouTube
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
          </div>

          <p className="text-sm text-slate-300 leading-relaxed">{exercise.description}</p>

          {/* Form Cues */}
          <div className="space-y-2.5">
            <div className="flex items-center gap-2 text-sm font-semibold text-sky-300">
              <ShieldCheck className="w-4 h-4 shrink-0" />
              <span>Form Checklist</span>
            </div>
            <ol className="space-y-2 text-sm text-slate-300 list-decimal list-inside">
              {exercise.formCues.map((cue, idx) => (
                <li key={idx} className="leading-relaxed">
                  {cue}
                </li>
              ))}
            </ol>
          </div>

          {/* Target Muscles & Reward */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-slate-800 text-xs text-slate-400">
            <span>Muscles: {exercise.muscleGroups.join(', ')}</span>
            <span className="font-mono tabular-nums text-sky-300">
              Base Target: {toDisplayTarget(exercise.baseTarget, exercise.metricType, unitSystem)}{' '}
              {getExerciseUnitLabel(exercise, unitSystem)} · +{exercise.xpReward} XP · +1{' '}
              {exercise.primaryStat.toUpperCase()}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
