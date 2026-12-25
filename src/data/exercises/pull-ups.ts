import type { ExerciseDefinition } from '../../types/arise';

const exercise: ExerciseDefinition = {
  id: 'pull-ups',
  name: 'Pull-Ups',
  category: 'bodyweight',
  muscleGroups: ['Lats', 'Upper Back', 'Biceps', 'Forearms'],
  difficulty: 4,
  equipment: 'Pull-Up Bar',
  metricType: 'reps',
  unitLabel: 'reps',
  baseTarget: 10,
  minTarget: 4,
  maxTarget: 50,
  scalingPerLevel: 1.2,
  xpReward: 70,
  primaryStat: 'str',
  description:
    'Premier vertical bodyweight pulling exercise for building back width, grip power, and relative upper-body strength.',
  formCues: [
    'Grip the bar slightly wider than shoulder width with palms facing away.',
    'Initiate each rep by depressing your shoulder blades before bending your elbows.',
    'Pull your chest smoothly toward the bar until your chin clears cleanly.',
    'Lower under full control to a dead hang without swinging your legs.',
  ],
  goalTags: ['build_strength', 'gain_muscle', 'physical_appearance', 'general_fitness'],
  videoGuide: {
    youtubeId: 'eGo4IYlbE5g',
    title: 'How To Do A Proper Pull-Up',
    durationLabel: '3:04',
    channelName: 'Calisthenicmovement',
    animationKey: 'pullup',
  },
};

export default exercise;
