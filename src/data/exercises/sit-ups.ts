import type { ExerciseDefinition } from '../../types/arise';

const exercise: ExerciseDefinition = {
  id: 'sit-ups',
  name: 'Sit-Ups',
  category: 'bodyweight',
  muscleGroups: ['Abdominals', 'Hip Flexors', 'Core'],
  difficulty: 2,
  equipment: 'None',
  metricType: 'reps',
  unitLabel: 'reps',
  baseTarget: 30,
  minTarget: 10,
  maxTarget: 120,
  scalingPerLevel: 3.0,
  xpReward: 42,
  primaryStat: 'vit',
  description:
    'Classic daily-quest abdominal conditioning exercise developing core flexion endurance and trunk stamina.',
  formCues: [
    'Lie on your back with knees bent at ~90 degrees and feet flat on the floor.',
    'Cross hands over your chest or lightly touch behind your ears—never yank your neck.',
    'Exhale as you curl your torso upward through your abdominals.',
    'Control the lowering phase all the way back to the mat.',
  ],
  goalTags: ['general_fitness', 'physical_appearance', 'build_endurance', 'lose_weight', 'build_strength'],
  videoGuide: {
    youtubeId: '1fbU_MkV7NE',
    title: 'Proper Sit-Up Technique',
    durationLabel: '1:50',
    channelName: 'Livestrong Woman',
    animationKey: 'situp',
  },
};

export default exercise;
