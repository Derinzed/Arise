import type { ExerciseDefinition } from '../../types/arise';

const exercise: ExerciseDefinition = {
  id: 'jogging',
  name: 'Steady-State Jogging',
  category: 'cardio',
  muscleGroups: ['Cardiovascular', 'Quadriceps', 'Calves', 'Core'],
  difficulty: 2,
  equipment: 'Running Shoes',
  metricType: 'km',
  unitLabel: 'km',
  baseTarget: 3.5,
  minTarget: 1.5,
  maxTarget: 12,
  scalingPerLevel: 0.35,
  xpReward: 58,
  primaryStat: 'end',
  description:
    'Zone-2 aerobic jogging pace designed to steadily expand lung capacity, stamina, and fat-burning efficiency.',
  formCues: [
    'Keep a light, quick cadence with feet landing underneath your center of mass.',
    'Relax your jaw, hands, and shoulders; drive elbows straight back.',
    'Breathe rhythmically (e.g. 3 steps inhale, 3 steps exhale).',
    'Slow to a walk briefly if needed rather than breaking posture.',
  ],
  goalTags: ['lose_weight', 'physical_appearance', 'build_endurance', 'general_fitness'],
  videoGuide: {
    youtubeId: '_kGESn8ArrU',
    title: 'Proper Running & Jogging Form',
    durationLabel: '3:55',
    channelName: 'Global Triathlon Network',
    animationKey: 'run',
  },
};

export default exercise;
