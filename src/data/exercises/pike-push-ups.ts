import type { ExerciseDefinition } from '../../types/arise';

const exercise: ExerciseDefinition = {
  id: 'pike-push-ups',
  name: 'Pike Push-Ups',
  category: 'bodyweight',
  muscleGroups: ['Shoulders', 'Upper Chest', 'Triceps'],
  difficulty: 3,
  equipment: 'None',
  metricType: 'reps',
  unitLabel: 'reps',
  baseTarget: 14,
  minTarget: 6,
  maxTarget: 60,
  scalingPerLevel: 1.5,
  xpReward: 55,
  primaryStat: 'str',
  description:
    'Vertical bodyweight pressing movement that targets the deltoids and builds overhead calisthenics strength.',
  formCues: [
    'Start in a downward-dog inverted V position with hips pressed high.',
    'Lower the crown of your head forward in front of your fingertips, not straight down.',
    'Keep elbows angled slightly inward instead of flaring wide.',
    'Push back up and return your head through your arms at the top.',
  ],
  goalTags: ['build_strength', 'gain_muscle', 'physical_appearance', 'improve_mobility'],
  videoGuide: {
    youtubeId: 'sposDXWEB0A',
    title: 'Pike Push-Up Technique Breakdown',
    durationLabel: '2:20',
    channelName: 'FitnessFAQs',
    animationKey: 'press',
  },
};

export default exercise;
