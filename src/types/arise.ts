export type Gender = 'male' | 'female' | 'non-binary' | 'prefer-not-to-say';
export type UnitSystem = 'imperial' | 'metric';
export type FitnessLevel = 'beginner' | 'novice' | 'intermediate' | 'advanced';
export type EquipmentType = 'bodyweight_only' | 'pull_up_bar' | 'dumbbells' | 'full_gym';
export type ExerciseCategory = 'bodyweight' | 'cardio' | 'weights';
export type ExerciseMetricType = 'reps' | 'seconds' | 'km';
export type FitnessGoalId =
  | 'build_strength'
  | 'lose_weight'
  | 'build_endurance'
  | 'gain_muscle'
  | 'physical_appearance'
  | 'improve_mobility'
  | 'general_fitness';

export type WeeklyFeedbackOption =
  | 'initial'
  | 'too_easy'
  | 'just_right'
  | 'challenging'
  | 'too_tough';

export type HunterRank = 'E' | 'D' | 'C' | 'B' | 'A' | 'S';

export type PhysiqueFrameTier = 'lean_build' | 'athletic_sculpt' | 'lean_cut';
export type PhysiqueRankBand = 'foundation' | 'intermediate' | 'elite';

export interface PhysiquePrescription {
  frameTier: PhysiqueFrameTier;
  rankBand: PhysiqueRankBand;
  effectiveRank: HunterRank;
  bmi: number;
  label: string;
  focusSummary: string;
  priorityBodyweightIds: string[];
  priorityWeightIds: string[];
  priorityCardioIds: string[];
  includeWeightEveryDay: boolean;
  repMultiplier: number;
  cardioMultiplier: number;
}

export interface ExerciseVideoGuide {
  youtubeId: string;
  title: string;
  durationLabel: string;
  channelName: string;
  animationKey:
    | 'pushup'
    | 'squat'
    | 'pullup'
    | 'plank'
    | 'situp'
    | 'lunge'
    | 'burpee'
    | 'walk'
    | 'run'
    | 'press'
    | 'row'
    | 'climber';
}

export interface ExerciseDefinition {
  id: string;
  name: string;
  category: ExerciseCategory;
  muscleGroups: string[];
  difficulty: 1 | 2 | 3 | 4 | 5;
  equipment: string;
  metricType: ExerciseMetricType;
  unitLabel: string;
  baseTarget: number;
  minTarget: number;
  maxTarget: number;
  scalingPerLevel: number;
  xpReward: number;
  primaryStat: keyof HunterStats;
  description: string;
  formCues: string[];
  goalTags: FitnessGoalId[];
  videoGuide: ExerciseVideoGuide;
}

export interface HunterStats {
  str: number;
  agi: number;
  vit: number;
  end: number;
}

export type AvatarHairStyle =
  | 'sharp'
  | 'swept'
  | 'short'
  | 'long'
  | 'wolfcut'
  | 'ponytail'
  | 'spiky'
  | 'monarch';
export type AvatarEyeStyle = 'sharp' | 'calm' | 'fierce' | 'monarch';
export type AvatarFaceMark = 'none' | 'cheek_scar' | 'eye_scar' | 'mana_runes' | 'shadow_veins';
export type AvatarHeadwear = 'none' | 'headband' | 'half_mask' | 'mana_visor' | 'monarch_crown';
export type AvatarAuraStyle = 'ring' | 'wisps' | 'flames' | 'lightning' | 'monarch_eclipse';

export interface AvatarConfig {
  bodyType: 'lean' | 'athletic' | 'broad';
  hairStyle: AvatarHairStyle;
  hairColor: string;
  eyeGlow: string;
  auraColor: string;
  armorId: string;
  weaponId: string;
  cloakId: string;
  title: string;
  skinTone?: string;
  eyeStyle?: AvatarEyeStyle;
  faceMark?: AvatarFaceMark;
  headwear?: AvatarHeadwear;
  auraStyle?: AvatarAuraStyle;
}

export type GearSlot = 'armor' | 'weapon' | 'cloak' | 'title';

export interface GearItem {
  id: string;
  name: string;
  slot: GearSlot;
  unlockLevel: number;
  unlockWorkoutsRequired?: number;
  specialQuestOnly?: boolean;
  rarity: 'common' | 'rare' | 'epic' | 'legendary' | 'monarch';
  description: string;
  statBonus: Partial<HunterStats>;
  accentColor: string;
}

export type ShopItemCategory = 'consumable' | 'weapon' | 'armor' | 'accessory';

export interface DungeonShopItem {
  id: string;
  name: string;
  category: ShopItemCategory;
  cost: number;
  description: string;
  accentColor: string;
  statBonus?: Partial<HunterStats>;
  effect?: {
    healPercent?: number;
    staminaPercent?: number;
  };
}

export interface DungeonProgress {
  gold: number;
  highestGateCleared: number;
  totalMonstersSlain: number;
  totalRuns: number;
  healthPotions: number;
  greaterHealthPotions: number;
  staminaPotions: number;
  ownedShopItemIds: string[];
  equippedShopWeaponId: string;
  equippedShopArmorId: string;
  equippedAccessoryId: string;
  equippedExplorationAbilityIds?: string[];
  equippedCombatAbilityIds?: string[];
  currentHp?: number;
  currentStamina?: HunterStats;
  lastVitalsRegenDate?: string;
}

export interface SavedGateTileSnapshot {
  id: string;
  x: number;
  y: number;
  visited: boolean;
  revealed: boolean;
  clearedChallengeIds: string[];
}

export interface SavedGateActiveRun {
  playerPos: { x: number; y: number };
  playerHp: number;
  playerStamina: HunterStats;
  goldCollected: number;
  monstersSlain: number;
  challengesCleared: number;
  turnsElapsed: number;
  healthPotions: number;
  greaterHealthPotions: number;
  staminaPotions: number;
  tiles: SavedGateTileSnapshot[];
}

export type DungeonThemeId = 'subway' | 'spider' | 'frost' | 'citadel' | 'fortress' | 'abyss';
export type DungeonTileBiome = 'urban' | 'cavern' | 'natural' | 'citadel' | 'volcanic' | 'abyss';
export type GateFullClearRewardId = 'gold_hoard' | 'supply_cache';

export interface SavedDungeonGate {
  id: string;
  hunterId: string;
  depth: number;
  seed: number;
  gateRank: HunterRank;
  realmName: string;
  bossName: string;
  tileCount: number;
  totalChallengeCount?: number;
  cleared: boolean;
  clearCount: number;
  bestTurns: number;
  lastEnteredAtIso: string;
  lastClearedAtIso: string;
  claimedChallengeIds?: string[];
  discoveredTileIds?: string[];
  visitedTileIds?: string[];
  clearedTileIds?: string[];
  fullClearRewardClaimed?: boolean;
  fullClearRewardChoice?: GateFullClearRewardId;
  activeRun: SavedGateActiveRun | null;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface LevelUpReward {
  id: string;
  level: number;
  earnedDate: string;
  gearIds: string[];
  statBonus: Partial<HunterStats>;
  active: boolean;
  revokedOnDate?: string;
}

export interface PenaltyNotice {
  missedDate: string;
  revokedRewards: Array<{
    level: number;
    gearIds: string[];
    statBonus: Partial<HunterStats>;
  }>;
  message: string;
  createdAtIso: string;
}

export interface SpecialQuestTemplate {
  id: string;
  title: string;
  subtitle: string;
  description: string;
  exerciseId: string;
  targetValue: number;
  xpReward: number;
  statBonus: HunterStats;
  rewardGearId?: string;
}

export interface ActiveSpecialQuest {
  id: string;
  templateId: string;
  title: string;
  subtitle: string;
  description: string;
  exerciseId: string;
  targetValue: number;
  completedValue: number;
  xpReward: number;
  statBonus: HunterStats;
  rewardGearId?: string;
  triggeredDate: string;
  status: 'available' | 'completed' | 'failed';
}

export interface AchievementDefinition {
  id: string;
  title: string;
  description: string;
  xpBonus: number;
  category: 'quest' | 'level' | 'streak' | 'special' | 'customization';
}

export interface DailyQuestExercise {
  exerciseId: string;
  target: number;
  completed: number;
  isCompleted: boolean;
}

export interface DailyQuestDay {
  date: string; // YYYY-MM-DD
  dayNumber: number; // 1..30
  dayOfWeek: number; // 0 (Sun) .. 6 (Sat)
  isOffDay: boolean;
  focusTitle: string;
  exercises: DailyQuestExercise[];
  status: 'pending' | 'completed' | 'missed' | 'rest';
  xpEarned: number;
  customized: boolean;
  completedAtIso?: string;
}

export interface MonthlyPlan {
  id: string;
  hunterId: string;
  monthNumber: number;
  startDate: string;
  endDate: string;
  offDays: number[];
  intensityMultiplier: number;
  weeklyFeedback: WeeklyFeedbackOption;
  feedbackNote: string;
  status: 'active' | 'completed';
  days: DailyQuestDay[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface HunterProfile {
  uid: string;
  username: string;
  schemaVersion: number;
  onboardingComplete: boolean;
  gender: Gender;
  weightKg: number;
  heightCm: number;
  age: number;
  unitSystem: UnitSystem;
  fitnessLevel: FitnessLevel;
  equipmentType?: EquipmentType;
  goals: FitnessGoalId[];
  offDays: number[];
  level: number;
  xp: number;
  totalXp: number;
  streak: number;
  longestStreak: number;
  workoutsCompleted: number;
  specialQuestsCompleted: number;
  stats: HunterStats;
  avatar: AvatarConfig;
  unlockedGearIds: string[];
  revokedGearIds: string[];
  unlockedAchievementIds: string[];
  levelUpRewards: LevelUpReward[];
  lastEvaluatedDate: string;
  activePlanId: string;
  activeSpecialQuest?: ActiveSpecialQuest | null;
  lastPenaltyNotice?: PenaltyNotice | null;
  dungeon?: DungeonProgress;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AdminRecord {
  uid: string;
  username: string;
  role: 'admin';
  grantedBy: string;
  createdAt?: unknown;
}
