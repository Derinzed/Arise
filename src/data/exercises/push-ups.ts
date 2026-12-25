import type { ExerciseDefinition } from '../../types/arise';

const exercise: ExerciseDefinition = {
  id: 'push-ups',
  name: 'Push-Ups',
  category: 'bodyweight',
  muscleGroups: ['Chest', 'Triceps', 'Front Shoulders', 'Core'],
  difficulty: 2,
  equipment: 'None',
  metricType: 'reps',
  unitLabel: 'reps',
  baseTarget: 24,
  minTarget: 8,
  maxTarget: 120,
  scalingPerLevel: 2.5,
  xpReward: 45,
  primaryStat: 'str',
  description:
    'The foundational upper-body push movement of the Daily Quest. Builds pressing strength across chest, shoulders, and triceps while bracing the core.',
  formCues: [
    'Place hands slightly wider than shoulder width directly under your chest.',
    'Keep a straight line from heels through hips to the crown of your head.',
    'Lower your chest to 1 inch above the floor with elbows angled ~45 degrees.',
    'Press back up explosively without letting your lower back sag.',
  ],
  goalTags: ['build_strength', 'gain_muscle', 'physical_appearance', 'general_fitness', 'build_endurance'],
  videoGuide: {
    youtubeId: 'IODxDxX7oi4',
    title: 'How To Do A Proper Push-Up',
    durationLabel: '2:48',
    channelName: 'Calisthenicmovement',
    animationKey: 'pushup',
  },
};

export default exercise;
