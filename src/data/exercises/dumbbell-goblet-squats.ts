import type { ExerciseDefinition } from '../../types/arise';

const exercise: ExerciseDefinition = {
  id: 'dumbbell-goblet-squats',
  name: 'Dumbbell Goblet Squats',
  category: 'weights',
  muscleGroups: ['Quadriceps', 'Glutes', 'Upper Back', 'Core'],
  difficulty: 3,
  equipment: '1 Dumbbell or Kettlebell',
  metricType: 'reps',
  unitLabel: 'reps',
  baseTarget: 20,
  minTarget: 8,
  maxTarget: 75,
  scalingPerLevel: 2.0,
  xpReward: 62,
  primaryStat: 'str',
  description:
    'Front-loaded weighted squat that develops lower-body strength and forces crisp upright torso posture.',
  formCues: [
    'Cup one dumbbell vertically against your upper chest with elbows tucked down.',
    'Sit deep between your knees while keeping your chest lifted.',
    'Pause briefly at the bottom without rounding your lower spine.',
    'Drive up forcefully through mid-foot and squeeze glutes at the top.',
  ],
  goalTags: ['build_strength', 'gain_muscle', 'physical_appearance', 'general_fitness'],
  videoGuide: {
    youtubeId: 'MeIiIdhvXT4',
    title: 'How To Do A Dumbbell Goblet Squat',
    durationLabel: '2:14',
    channelName: 'Mind Pump TV',
    animationKey: 'squat',
  },
};

export default exercise;
