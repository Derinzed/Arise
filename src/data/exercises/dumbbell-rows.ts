import type { ExerciseDefinition } from '../../types/arise';

const exercise: ExerciseDefinition = {
  id: 'dumbbell-rows',
  name: 'Single-Arm Dumbbell Rows',
  category: 'weights',
  muscleGroups: ['Lats', 'Rhomboids', 'Rear Delts', 'Biceps'],
  difficulty: 3,
  equipment: 'Dumbbells & Bench/Support',
  metricType: 'reps',
  unitLabel: 'reps',
  baseTarget: 20,
  minTarget: 10,
  maxTarget: 80,
  scalingPerLevel: 2.0,
  xpReward: 60,
  primaryStat: 'str',
  description:
    'Weighted unilateral back builder that thickens the lats and balances upper-body pushing volume.',
  formCues: [
    'Brace one hand on a sturdy bench with a flat, neutral back.',
    'Pull the dumbbell back toward your hip pocket rather than straight up to your shoulder.',
    'Squeeze your lat at the top for a full beat before lowering slowly.',
    'Split total reps evenly between left and right arms.',
  ],
  goalTags: ['build_strength', 'gain_muscle', 'physical_appearance', 'general_fitness'],
  videoGuide: {
    youtubeId: 'pYcpY20QaE8',
    title: 'Dumbbell Row Proper Technique',
    durationLabel: '2:30',
    channelName: 'ScottHermanFitness',
    animationKey: 'row',
  },
};

export default exercise;
