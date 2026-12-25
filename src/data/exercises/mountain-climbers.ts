import type { ExerciseDefinition } from '../../types/arise';

const exercise: ExerciseDefinition = {
  id: 'mountain-climbers',
  name: 'Mountain Climbers',
  category: 'bodyweight',
  muscleGroups: ['Core', 'Hip Flexors', 'Shoulders', 'Cardio'],
  difficulty: 3,
  equipment: 'None',
  metricType: 'reps',
  unitLabel: 'reps',
  baseTarget: 40,
  minTarget: 16,
  maxTarget: 150,
  scalingPerLevel: 4.0,
  xpReward: 52,
  primaryStat: 'agi',
  description:
    'Fast-paced floor conditioning drill blending core anti-rotation strength with elevated heart rate agility.',
  formCues: [
    'Begin in a strong high-plank position with shoulders stacked over wrists.',
    'Drive one knee rapidly toward your chest while keeping hips level.',
    'Switch legs smoothly on the balls of your feet without bouncing your hips high.',
    'Maintain brisk, rhythmic breathing throughout the set.',
  ],
  goalTags: ['lose_weight', 'physical_appearance', 'build_endurance', 'general_fitness'],
  videoGuide: {
    youtubeId: 'nmwgirgXLYM',
    title: 'How To Do Mountain Climbers',
    durationLabel: '1:42',
    channelName: 'Well+Good',
    animationKey: 'climber',
  },
};

export default exercise;
