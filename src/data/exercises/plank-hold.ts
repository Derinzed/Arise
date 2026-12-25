import type { ExerciseDefinition } from '../../types/arise';

const exercise: ExerciseDefinition = {
  id: 'plank-hold',
  name: 'Forearm Plank Hold',
  category: 'bodyweight',
  muscleGroups: ['Core', 'Transverse Abdominis', 'Shoulders', 'Glutes'],
  difficulty: 1,
  equipment: 'None',
  metricType: 'seconds',
  unitLabel: 'sec',
  baseTarget: 60,
  minTarget: 20,
  maxTarget: 300,
  scalingPerLevel: 8,
  xpReward: 40,
  primaryStat: 'vit',
  description:
    'Isometric core bracing hold that builds spinal stability, posture endurance, and whole-body tension.',
  formCues: [
    'Stack elbows directly underneath your shoulders with forearms parallel.',
    'Tuck your pelvis slightly and squeeze glutes and quads firmly.',
    'Keep breathing steadily through your nose without holding your breath.',
    'Stop or rest briefly if your lower back begins to dip.',
  ],
  goalTags: ['improve_mobility', 'physical_appearance', 'general_fitness', 'build_endurance', 'lose_weight'],
  videoGuide: {
    youtubeId: 'pSHjTRCQxIw',
    title: 'How To Do A Plank Correctly',
    durationLabel: '2:05',
    channelName: 'ScottHermanFitness',
    animationKey: 'plank',
  },
};

export default exercise;
