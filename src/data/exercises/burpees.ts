import type { ExerciseDefinition } from '../../types/arise';

const exercise: ExerciseDefinition = {
  id: 'burpees',
  name: 'Burpees',
  category: 'bodyweight',
  muscleGroups: ['Full Body', 'Legs', 'Chest', 'Cardio'],
  difficulty: 4,
  equipment: 'None',
  metricType: 'reps',
  unitLabel: 'reps',
  baseTarget: 15,
  minTarget: 6,
  maxTarget: 80,
  scalingPerLevel: 1.8,
  xpReward: 68,
  primaryStat: 'end',
  description:
    'Explosive full-body conditioning staple combining squat, plank, push-up, and vertical jump for maximum metabolic output.',
  formCues: [
    'Squat down and place hands firmly on the floor in front of your feet.',
    'Jump or step back into a rigid plank, optionally performing a full push-up.',
    'Snap feet back toward your hands and explode upward with hands overhead.',
    'Land softly on the balls of your feet straight into the next rep.',
  ],
  goalTags: ['lose_weight', 'physical_appearance', 'build_endurance', 'general_fitness'],
  videoGuide: {
    youtubeId: 'TU8QYVW0gDU',
    title: 'How To Do A Proper Burpee',
    durationLabel: '2:24',
    channelName: 'CrossFit',
    animationKey: 'burpee',
  },
};

export default exercise;
