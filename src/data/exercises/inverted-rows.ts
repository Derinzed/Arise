import type { ExerciseDefinition } from '../../types/arise';

const exercise: ExerciseDefinition = {
  id: 'inverted-rows',
  name: 'Inverted Bodyweight Rows',
  category: 'bodyweight',
  muscleGroups: ['Mid Back', 'Lats', 'Rear Delts', 'Biceps'],
  difficulty: 2,
  equipment: 'Low Bar, Rings, or Sturdy Table',
  metricType: 'reps',
  unitLabel: 'reps',
  baseTarget: 16,
  minTarget: 6,
  maxTarget: 60,
  scalingPerLevel: 1.8,
  xpReward: 48,
  primaryStat: 'str',
  description:
    'Horizontal bodyweight pulling movement that balances pressing volume, strengthens posture, and builds toward full pull-ups.',
  formCues: [
    'Hang beneath a waist-height bar with straight body and heels planted.',
    'Squeeze your shoulder blades together and pull your chest up to touch the bar.',
    'Pause briefly at peak contraction without shrugging toward your ears.',
    'Extend your arms fully with control on each descent.',
  ],
  goalTags: ['build_strength', 'gain_muscle', 'physical_appearance', 'general_fitness', 'improve_mobility'],
  videoGuide: {
    youtubeId: 'hXTc1mDnZCw',
    title: 'Inverted Row Form Tutorial',
    durationLabel: '2:10',
    channelName: 'FitnessFAQs',
    animationKey: 'row',
  },
};

export default exercise;
