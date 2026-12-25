import type { ExerciseDefinition } from '../../types/arise';

const exercise: ExerciseDefinition = {
  id: 'incline-push-ups',
  name: 'Incline Push-Ups',
  category: 'bodyweight',
  muscleGroups: ['Lower Chest', 'Triceps', 'Shoulders'],
  difficulty: 1,
  equipment: 'Bench or sturdy elevated surface',
  metricType: 'reps',
  unitLabel: 'reps',
  baseTarget: 20,
  minTarget: 8,
  maxTarget: 90,
  scalingPerLevel: 2.0,
  xpReward: 35,
  primaryStat: 'str',
  description:
    'Accessible upper-body pressing regression using an elevated surface to build clean push-up mechanics and shoulder stability.',
  formCues: [
    'Place hands shoulder-width apart on a stable bench, wall, or counter.',
    'Brace your glutes and core so your body forms a rigid diagonal plank.',
    'Lower your sternum toward the edge of the surface with controlled tempo.',
    'Drive through your palms to full lockout at the top.',
  ],
  goalTags: ['general_fitness', 'physical_appearance', 'lose_weight', 'improve_mobility', 'build_strength'],
  videoGuide: {
    youtubeId: 'Me9bHNFQgOA',
    title: 'Incline Push-Up Proper Form Guide',
    durationLabel: '1:35',
    channelName: 'Howcast Fitness',
    animationKey: 'pushup',
  },
};

export default exercise;
