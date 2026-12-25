import type { ExerciseDefinition } from '../../types/arise';

const exercise: ExerciseDefinition = {
  id: 'brisk-walking',
  name: 'Brisk Walking',
  category: 'cardio',
  muscleGroups: ['Cardiovascular', 'Calves', 'Glutes', 'Recovery'],
  difficulty: 1,
  equipment: 'Running/Walking Shoes',
  metricType: 'km',
  unitLabel: 'km',
  baseTarget: 3,
  minTarget: 1,
  maxTarget: 12,
  scalingPerLevel: 0.25,
  xpReward: 45,
  primaryStat: 'end',
  description:
    'Low-impact aerobic walking session that torches calories, builds daily movement volume, and accelerates active recovery.',
  formCues: [
    'Maintain a brisk, purposeful stride where speaking in full sentences feels slightly elevated.',
    'Keep posture tall with relaxed shoulders and a natural arm swing.',
    'Roll smoothly from heel to mid-foot and push off actively through your toes.',
    'Track distance outdoors or on a treadmill.',
  ],
  goalTags: ['lose_weight', 'physical_appearance', 'improve_mobility', 'general_fitness', 'build_endurance'],
  videoGuide: {
    youtubeId: 'njeZ29umqVE',
    title: 'Proper Brisk Walking Technique',
    durationLabel: '2:40',
    channelName: 'Mayo Clinic',
    animationKey: 'walk',
  },
};

export default exercise;
