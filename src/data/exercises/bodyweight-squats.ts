import type { ExerciseDefinition } from '../../types/arise';

const exercise: ExerciseDefinition = {
  id: 'bodyweight-squats',
  name: 'Bodyweight Squats',
  category: 'bodyweight',
  muscleGroups: ['Quadriceps', 'Glutes', 'Hamstrings', 'Core'],
  difficulty: 1,
  equipment: 'None',
  metricType: 'reps',
  unitLabel: 'reps',
  baseTarget: 30,
  minTarget: 12,
  maxTarget: 150,
  scalingPerLevel: 3.0,
  xpReward: 44,
  primaryStat: 'str',
  description:
    'Essential lower-body pillar of the daily conditioning quest. Builds leg strength, hip mobility, and athletic base.',
  formCues: [
    'Stand with feet shoulder-width apart and toes turned slightly outward.',
    'Sit hips back and down until thighs are at least parallel to the floor.',
    'Keep knees tracking over your middle toes and chest proud.',
    'Drive cleanly through full feet to stand tall at the top.',
  ],
  goalTags: ['build_strength', 'lose_weight', 'physical_appearance', 'general_fitness', 'improve_mobility', 'gain_muscle'],
  videoGuide: {
    youtubeId: 'aclHkVaku9U',
    title: 'How To Do A Bodyweight Squat',
    durationLabel: '2:15',
    channelName: 'Bowflex',
    animationKey: 'squat',
  },
};

export default exercise;
