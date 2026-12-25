import type { ExerciseDefinition } from '../../types/arise';

const exercise: ExerciseDefinition = {
  id: 'walking-lunges',
  name: 'Walking Lunges',
  category: 'bodyweight',
  muscleGroups: ['Quadriceps', 'Glutes', 'Balance', 'Hip Stabilizers'],
  difficulty: 2,
  equipment: 'None',
  metricType: 'reps',
  unitLabel: 'reps',
  baseTarget: 24,
  minTarget: 10,
  maxTarget: 100,
  scalingPerLevel: 2.5,
  xpReward: 48,
  primaryStat: 'agi',
  description:
    'Unilateral leg movement that corrects side-to-side imbalances, strengthens glutes, and sharpens athletic stability.',
  formCues: [
    'Step forward into a balanced split stance keeping torso upright.',
    'Lower your back knee softly toward the floor until both knees approach 90 degrees.',
    'Drive through your front heel to bring your trail foot forward into the next step.',
    'Count total steps across both legs evenly.',
  ],
  goalTags: ['lose_weight', 'physical_appearance', 'improve_mobility', 'general_fitness', 'build_endurance'],
  videoGuide: {
    youtubeId: 'L8fvypPrzzs',
    title: 'How To Do Walking Lunges Properly',
    durationLabel: '1:58',
    channelName: 'ScottHermanFitness',
    animationKey: 'lunge',
  },
};

export default exercise;
