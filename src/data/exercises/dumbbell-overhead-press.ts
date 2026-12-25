import type { ExerciseDefinition } from '../../types/arise';

const exercise: ExerciseDefinition = {
  id: 'dumbbell-overhead-press',
  name: 'Dumbbell Overhead Press',
  category: 'weights',
  muscleGroups: ['Shoulders', 'Triceps', 'Upper Core'],
  difficulty: 3,
  equipment: 'Pair of Dumbbells',
  metricType: 'reps',
  unitLabel: 'reps',
  baseTarget: 18,
  minTarget: 8,
  maxTarget: 70,
  scalingPerLevel: 1.8,
  xpReward: 60,
  primaryStat: 'str',
  description:
    'Strict standing weighted press building strong deltoids, lockout stability, and full-body core bracing.',
  formCues: [
    'Hold dumbbells at shoulder height with elbows slightly in front of your torso.',
    'Tighten glutes and abs so your ribcage stays stacked over your pelvis.',
    'Press weights overhead until biceps finish alongside your ears.',
    'Lower smoothly back to shoulder height with zero lower-back arch.',
  ],
  goalTags: ['build_strength', 'gain_muscle', 'physical_appearance', 'general_fitness'],
  videoGuide: {
    youtubeId: 'qEwKCR5JCog',
    title: 'Standing Dumbbell Shoulder Press Guide',
    durationLabel: '2:08',
    channelName: 'ScottHermanFitness',
    animationKey: 'press',
  },
};

export default exercise;
