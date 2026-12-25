import type { SpecialQuestTemplate } from '../../types/arise';

export const SPECIAL_QUEST_TEMPLATES: SpecialQuestTemplate[] = [
  {
    id: 'sq_red_gate_pushups',
    title: 'Sudden Quest: Red Gate Push-Up Trial',
    subtitle: 'Bonus Challenge · Zero Penalty on Failure',
    description:
      'A dimensional anomaly opened right after your Daily Quest. Complete 50 extra Push-Ups to claim massive System XP and a rare Sovereign relic. Failing or declining incurs zero penalties.',
    exerciseId: 'push-ups',
    targetValue: 50,
    xpReward: 650,
    statBonus: { str: 3, agi: 1, vit: 2, end: 1 },
    rewardGearId: 'weapon_red_gate_relic',
  },
  {
    id: 'sq_shadow_sprint',
    title: 'Sudden Quest: Shadow Monarch 5km Run',
    subtitle: 'Bonus Challenge · Zero Penalty on Failure',
    description:
      'Push beyond your daily threshold with an extra 5 km run or fast jog. Heavy XP and Endurance rewards await on completion—no penalty if you skip or fail.',
    exerciseId: 'distance-running',
    targetValue: 5,
    xpReward: 750,
    statBonus: { str: 1, agi: 3, vit: 1, end: 4 },
    rewardGearId: 'weapon_red_gate_relic',
  },
  {
    id: 'sq_instant_dungeon_burpees',
    title: 'Sudden Quest: Instant Dungeon Burpee Surge',
    subtitle: 'Bonus Challenge · Zero Penalty on Failure',
    description:
      'Clear 40 full-body Burpees in a single session to shatter your conditioning limits. Enormous rewards on clear; completely penalty-free if left unfinished.',
    exerciseId: 'burpees',
    targetValue: 40,
    xpReward: 700,
    statBonus: { str: 2, agi: 2, vit: 2, end: 3 },
    rewardGearId: 'weapon_red_gate_relic',
  },
  {
    id: 'sq_iron_plank',
    title: 'Sudden Quest: Sovereign Core Hold',
    subtitle: 'Bonus Challenge · Zero Penalty on Failure',
    description:
      'Hold a rock-solid Plank for 180 cumulative seconds to forge unbreakable core stability. Failing carries zero penalty.',
    exerciseId: 'plank-hold',
    targetValue: 180,
    xpReward: 600,
    statBonus: { str: 1, agi: 1, vit: 4, end: 2 },
    rewardGearId: 'weapon_red_gate_relic',
  },
];
