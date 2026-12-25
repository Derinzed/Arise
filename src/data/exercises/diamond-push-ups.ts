import type { ExerciseDefinition } from '../../types/arise';

const exercise: ExerciseDefinition = {
  id: 'diamond-push-ups',
  name: 'Diamond Push-Ups',
  category: 'bodyweight',
  muscleGroups: ['Triceps', 'Inner Chest', 'Front Shoulders'],
  difficulty: 4,
  equipment: 'None',
  metricType: 'reps',
  unitLabel: 'reps',
  baseTarget: 14,
  minTarget: 6,
  maxTarget: 75,
  scalingPerLevel: 1.8,
  xpReward: 65,
  primaryStat: 'str',
  description:
    'High-tension close-grip push-up variation that heavily recruits the triceps and inner chest for advanced bodyweight strength.',
  formCues: [
    'Bring thumbs and index fingers together beneath your chest to form a diamond.',
    'Keep elbows tracking close to your ribcage as you descend slowly.',
    'Maintain tight glutes and neutral neck alignment throughout each rep.',
    'Press cleanly to lockout while squeezing your triceps at the top.',
  ],
  goalTags: ['build_strength', 'gain_muscle', 'physical_appearance'],
  videoGuide: {
    youtubeId: 'J0DnG1_S92I',
    title: 'How To Do Diamond Push-Ups',
    durationLabel: '2:12',
    channelName: 'ATHLEAN-X',
    animationKey: 'pushup',
  },
};

export default exercise;
