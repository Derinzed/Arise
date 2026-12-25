import type { ExerciseDefinition } from '../../types/arise';

const exercise: ExerciseDefinition = {
  id: 'distance-running',
  name: 'Hunter Distance Run',
  category: 'cardio',
  muscleGroups: ['Cardiovascular', 'Full Lower Body', 'Stamina'],
  difficulty: 4,
  equipment: 'Running Shoes',
  metricType: 'km',
  unitLabel: 'km',
  baseTarget: 5,
  minTarget: 2,
  maxTarget: 15,
  scalingPerLevel: 0.5,
  xpReward: 85,
  primaryStat: 'end',
  description:
    'The signature endurance test inspired by the 10km Daily Quest. Builds relentless aerobic power and mental grit.',
  formCues: [
    'Warm up for 5 minutes with a light jog before settling into your target cruise pace.',
    'Lean slightly forward from your ankles—not from your waist.',
    'Keep foot strikes quiet and springy to minimize joint impact.',
    'Hydrate well before and after longer runs.',
  ],
  goalTags: ['build_endurance', 'lose_weight', 'general_fitness'],
  videoGuide: {
    youtubeId: 'brFHyOtTwH4',
    title: 'Distance Running Form & Pacing Tips',
    durationLabel: '4:18',
    channelName: 'The Running Channel',
    animationKey: 'run',
  },
};

export default exercise;
