import {
  ABILITY_BY_ID,
  type AbilityCategory,
  type AbilityStat,
  DEFAULT_EQUIPPED_COMBAT_IDS,
  DEFAULT_EQUIPPED_EXPLORATION_IDS,
  type DungeonAbility,
  resolveEquippedAbilities,
} from '../data/config/abilities';
import {
  GATE_THEMES,
  generateFantasyBossName,
  getGateThemeForDepth,
  SHOP_ITEM_BY_ID,
} from '../data/config/dungeon';
import { GEAR_BY_ID } from '../data/config/gear';
import { getTodayDateKey } from './dateUtils';
import { DEFAULT_DUNGEON_PROGRESS } from './profileMigration';
import type {
  DungeonProgress,
  DungeonThemeId,
  DungeonTileBiome,
  GateFullClearRewardId,
  HunterProfile,
  HunterRank,
  HunterStats,
  SavedDungeonGate,
  SavedGateActiveRun,
  SavedGateTileSnapshot,
} from '../types/arise';

export const DUNGEON_GRID_SIZE = 5;

export type AttributeStamina = HunterStats;
export type StaminaMomentumState = 'fresh' | 'steady' | 'fatigued';

const STAT_KEYS: AbilityStat[] = ['str', 'agi', 'vit', 'end'];

export function getGateDocId(depth: number): string {
  return `gate_${Math.max(1, Math.floor(depth))}`;
}

export function generateRandomGateSeed(rng: () => number = Math.random): number {
  return Math.max(1, Math.min(2_147_483_646, Math.floor(rng() * 2_147_483_645) + 1));
}

/**
 * Deterministic Mulberry32 PRNG so a saved Gate seed always reconstructs
 * the exact same connected layout, challenges, and boss for that player.
 */
export function createSeededRng(seed: number): () => number {
  let state = (Math.floor(seed) >>> 0) || 1;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function getAttributeStaminaState(current: number, max: number): StaminaMomentumState {
  if (max <= 0) return 'fatigued';
  const ratio = current / max;
  if (ratio >= 0.6) return 'fresh';
  if (ratio < 0.25) return 'fatigued';
  return 'steady';
}

export function isAnyStaminaBelowMax(
  current: AttributeStamina,
  max: AttributeStamina
): boolean {
  return STAT_KEYS.some((k) => current[k] < max[k]);
}

function cloneStamina(s: AttributeStamina): AttributeStamina {
  return { str: s.str, agi: s.agi, vit: s.vit, end: s.end };
}

export interface GridPoint {
  x: number;
  y: number;
}

export interface DungeonMonster {
  id: string;
  name: string;
  glyph: string;
  isBoss: boolean;
  hp: number;
  maxHp: number;
  attack: number;
  defense: number;
  goldDrop: number;
  turnCounter: number;
  charging: boolean;
  recommendedStat: AbilityStat;
}

export interface TileChallenge {
  id: string;
  type: 'exploration' | 'combat';
  title: string;
  description: string;
  focusStat: AbilityStat;
  difficultyRating: number;
  hazardDamage: number;
  goldReward: number;
  cleared: boolean;
  monster?: DungeonMonster;
}

export type DungeonTileKind = 'entrance' | 'chamber' | 'treasure' | 'boss';

export interface DungeonTileNode {
  id: string;
  x: number;
  y: number;
  name: string;
  kind: DungeonTileKind;
  biome: DungeonTileBiome;
  visited: boolean;
  revealed: boolean;
  clearedForTravel: boolean;
  challenges: TileChallenge[];
}

export interface PlayerCombatStats {
  baseStats: HunterStats;
  gearStatBonuses: HunterStats;
  effectiveStats: HunterStats;
  maxHp: number;
  maxStamina: AttributeStamina;
  attack: number;
  defense: number;
  critChance: number;
  dodgeChance: number;
  activeWeaponName: string;
  activeWeaponSource: 'quest' | 'shop';
  activeArmorName: string;
  activeArmorSource: 'quest' | 'shop';
  activeCloakName: string;
  activeAccessoryName: string;
}

export interface DungeonLogEntry {
  id: number;
  tone: 'system' | 'player' | 'enemy' | 'loot' | 'heal';
  text: string;
}

export type DungeonRunStatus = 'exploring' | 'victory' | 'defeat';

export interface DungeonRunState {
  depth: number;
  seed: number;
  themeId: DungeonThemeId;
  gateRank: HunterRank;
  realmName: string;
  accentHex: string;
  floorHex: string;
  wallHex: string;
  alreadyCleared: boolean;
  fullClearRewardClaimed: boolean;
  totalChallengeCount: number;
  gridSize: number;
  grid: Array<Array<DungeonTileNode | null>>;
  playerPos: GridPoint;
  bossPos: GridPoint;
  playerLevel: number;
  playerHp: number;
  playerMaxHp: number;
  playerStamina: AttributeStamina;
  playerMaxStamina: AttributeStamina;
  stats: PlayerCombatStats;
  equippedExplorationAbilities: DungeonAbility[];
  equippedCombatAbilities: DungeonAbility[];
  activeCombatChallengeId: string | null;
  combatTurnNumber: number;
  goldCollected: number;
  monstersSlain: number;
  challengesCleared: number;
  turnsElapsed: number;
  healthPotions: number;
  greaterHealthPotions: number;
  staminaPotions: number;
  status: DungeonRunStatus;
  log: DungeonLogEntry[];
  nextLogId: number;
}

export type DungeonEventType =
  | 'step'
  | 'hit'
  | 'crit'
  | 'hurt'
  | 'gold'
  | 'potion'
  | 'guard'
  | 'victory'
  | 'defeat';

export interface DungeonStepResult {
  state: DungeonRunState;
  events: DungeonEventType[];
}

interface ExplorationChallengeTemplate {
  stat: AbilityStat;
  title: string;
  description: string;
  goldMul: number;
}

const EXPLORATION_CHALLENGE_TEMPLATES: ExplorationChallengeTemplate[] = [
  // STR
  {
    stat: 'str',
    title: 'Collapsed Obsidian Rubble',
    description: 'Massive stone slabs seal a hidden cache along the corridor.',
    goldMul: 1.0,
  },
  {
    stat: 'str',
    title: 'Sealed Mana Vault',
    description: 'A heavy iron coffer bound by rusted Gate chains.',
    goldMul: 1.25,
  },
  {
    stat: 'str',
    title: 'Jammed Iron Portcullis',
    description: 'Heave the reinforced gate grille upward to secure the chamber.',
    goldMul: 0.95,
  },
  // AGI
  {
    stat: 'agi',
    title: 'Rune-Laser Snare',
    description: 'Sweeping crimson mana beams criss-cross the vault floor.',
    goldMul: 1.1,
  },
  {
    stat: 'agi',
    title: 'Collapsing Chasm Ledge',
    description: 'Crumbling stone footholds span a narrow mana fissure.',
    goldMul: 1.0,
  },
  {
    stat: 'agi',
    title: 'Phantom Tripwire Chest',
    description: 'Disarm hairline mana wires guarding a hunter supply satchel.',
    goldMul: 1.25,
  },
  // VIT
  {
    stat: 'vit',
    title: 'Venomous Miasma Pocket',
    description: 'Thick dungeon toxins linger around a glowing crystal vein.',
    goldMul: 1.05,
  },
  {
    stat: 'vit',
    title: 'Cursed Blood Ward',
    description: 'Withstand a pulsing necrotic seal to claim the relics beneath.',
    goldMul: 1.2,
  },
  {
    stat: 'vit',
    title: 'Freezing Mana Fog',
    description: 'Sub-zero vapors chill the chamber around an abandoned pack.',
    goldMul: 1.0,
  },
  // END
  {
    stat: 'end',
    title: 'High-Gravity Pressure Zone',
    description: 'Crushing mana density weighs down every stride across the hall.',
    goldMul: 1.05,
  },
  {
    stat: 'end',
    title: 'Sapping Vortex Corridor',
    description: 'Push steadily against draining currents to harvest mana shards.',
    goldMul: 1.15,
  },
  {
    stat: 'end',
    title: 'Shifting Labyrinth Stairs',
    description: 'Outlast a looping runic ascent hiding a supply cache.',
    goldMul: 1.2,
  },
];

const ALL_BIOMES: DungeonTileBiome[] = [
  'urban',
  'cavern',
  'natural',
  'citadel',
  'volcanic',
  'abyss',
];

const THEME_TO_PRIMARY_BIOME: Record<DungeonThemeId, DungeonTileBiome> = {
  subway: 'urban',
  spider: 'cavern',
  frost: 'natural',
  citadel: 'citadel',
  fortress: 'volcanic',
  abyss: 'abyss',
};

const BIOME_CHAMBER_NAMES: Record<DungeonTileBiome, string[]> = {
  urban: [
    'Flooded Metro Platform',
    'Shattered Overpass',
    'Abandoned Concourse',
    'Ruined Utility Tunnel',
    'Collapsed Turnstile Hall',
    'Flickering Rail Junction',
  ],
  cavern: [
    'Bioluminescent Grotto',
    'Obsidian Stalactite Den',
    'Crystal Echo Hollow',
    'Sunken Fissure Cavern',
    'Mana-Vein Tunnel',
    'Subterranean Chasm',
  ],
  natural: [
    'Overgrown Vine Atrium',
    'Frost-Root Glade',
    'Subterranean Canopy',
    'Sunken Moss Ravine',
    'Glacial Thicket',
    'Misty Stone Clearing',
  ],
  citadel: [
    'Torchlit Flagstone Nave',
    'Sunken Knight Armory',
    'Shadow Cloister',
    'Cursed Barracks',
    'Runed Bastion Hall',
    'Whispering Crypt',
  ],
  volcanic: [
    'Basalt Magma Bridge',
    'Smoldering Cinder Forge',
    'Obsidian Magma Vault',
    'Scorched War Gallery',
    'Ash-Choked Conduit',
    'Ember Trench',
  ],
  abyss: [
    'Starless Antechamber',
    'Void Rift Crossing',
    'Astral Conduit Hall',
    'Fractured Mirror Vault',
    'Monarch Echo Gallery',
    'Twilight Threshold',
  ],
};

const TREASURE_CHAMBER_NAMES = [
  'Gilded Mana Treasury',
  'Forgotten Supply Vault',
  'Relic Chamber',
];

function pickRandom<T>(items: T[], rng: () => number): T {
  return items[Math.floor(rng() * items.length)];
}

function addStats(target: HunterStats, bonus?: Partial<HunterStats>): void {
  if (!bonus) return;
  target.str += bonus.str ?? 0;
  target.agi += bonus.agi ?? 0;
  target.vit += bonus.vit ?? 0;
  target.end += bonus.end ?? 0;
}

export function getNormalizedDungeonProgress(profile: HunterProfile): DungeonProgress {
  const raw = profile.dungeon;
  const exploration = resolveEquippedAbilities(
    profile.level,
    'exploration',
    raw?.equippedExplorationAbilityIds
  ).map((a) => a.id);
  const combat = resolveEquippedAbilities(
    profile.level,
    'combat',
    raw?.equippedCombatAbilityIds
  ).map((a) => a.id);

  return {
    ...DEFAULT_DUNGEON_PROGRESS,
    ...(raw ?? {}),
    ownedShopItemIds: Array.isArray(raw?.ownedShopItemIds) ? [...raw.ownedShopItemIds] : [],
    equippedExplorationAbilityIds:
      exploration.length === 4 ? exploration : [...DEFAULT_EQUIPPED_EXPLORATION_IDS],
    equippedCombatAbilityIds: combat.length === 4 ? combat : [...DEFAULT_EQUIPPED_COMBAT_IDS],
  };
}

/**
 * Equips an unlocked Exploration or Combat ability into its matching stat slot (STR/AGI/VIT/END),
 * enforcing exactly 4 Exploration + 4 Combat = 8 abilities equipped at once.
 */
export function equipDungeonAbility(
  current: DungeonProgress,
  level: number,
  abilityId: string
): { next: DungeonProgress; message: string } | { error: string } {
  const ability = ABILITY_BY_ID[abilityId];
  if (!ability) return { error: 'Unknown ability.' };
  if (level < ability.unlockLevel) {
    return { error: `Reach Level ${ability.unlockLevel} through workouts to unlock ${ability.name}.` };
  }

  const statOrder: AbilityStat[] = ['str', 'agi', 'vit', 'end'];
  const slotIdx = statOrder.indexOf(ability.stat);
  if (slotIdx === -1) return { error: 'Invalid ability slot.' };

  if (ability.category === 'exploration') {
    const resolved = resolveEquippedAbilities(
      level,
      'exploration',
      current.equippedExplorationAbilityIds
    ).map((a) => a.id);
    resolved[slotIdx] = ability.id;
    return {
      next: {
        ...current,
        equippedExplorationAbilityIds: resolved,
      },
      message: `Equipped ${ability.name} (${ability.stat.toUpperCase()} Exploration).`,
    };
  }

  const resolved = resolveEquippedAbilities(
    level,
    'combat',
    current.equippedCombatAbilityIds
  ).map((a) => a.id);
  resolved[slotIdx] = ability.id;
  return {
    next: {
      ...current,
      equippedCombatAbilityIds: resolved,
    },
    message: `Equipped ${ability.name} (${ability.stat.toUpperCase()} Combat).`,
  };
}

function sumStatBonus(bonus?: Partial<HunterStats>): number {
  if (!bonus) return 0;
  return (bonus.str ?? 0) + (bonus.agi ?? 0) + (bonus.vit ?? 0) + (bonus.end ?? 0);
}

/**
 * Computes the hunter's live in-game stats strictly 1:1 from exercise-leveled STR/AGI/VIT/END
 * plus the 4-attribute stat bonuses from equipped Exercise-Quest gear and Gold Store gear.
 * Every derived value (HP, Attack, Defense, Crit, Dodge, and all 4 Attribute Stamina bars)
 * flows directly from effective STR/AGI/VIT/END.
 */
export function computePlayerCombatStats(profile: HunterProfile): PlayerCombatStats {
  const dungeon = getNormalizedDungeonProgress(profile);
  const unlockedSet = new Set(profile.unlockedGearIds);
  const ownedShopSet = new Set(dungeon.ownedShopItemIds);

  const questWeapon = unlockedSet.has(profile.avatar.weaponId)
    ? GEAR_BY_ID[profile.avatar.weaponId]
    : GEAR_BY_ID.weapon_wooden_practice;
  const questArmor = unlockedSet.has(profile.avatar.armorId)
    ? GEAR_BY_ID[profile.avatar.armorId]
    : GEAR_BY_ID.armor_initiate_tunic;
  const questCloak = unlockedSet.has(profile.avatar.cloakId)
    ? GEAR_BY_ID[profile.avatar.cloakId]
    : undefined;
  const questTitle = Object.values(GEAR_BY_ID).find(
    (g) => g.slot === 'title' && g.name === profile.avatar.title && unlockedSet.has(g.id)
  );

  const shopWeapon =
    dungeon.equippedShopWeaponId && ownedShopSet.has(dungeon.equippedShopWeaponId)
      ? SHOP_ITEM_BY_ID[dungeon.equippedShopWeaponId]
      : undefined;
  const shopArmor =
    dungeon.equippedShopArmorId && ownedShopSet.has(dungeon.equippedShopArmorId)
      ? SHOP_ITEM_BY_ID[dungeon.equippedShopArmorId]
      : undefined;
  const shopAccessory =
    dungeon.equippedAccessoryId && ownedShopSet.has(dungeon.equippedAccessoryId)
      ? SHOP_ITEM_BY_ID[dungeon.equippedAccessoryId]
      : undefined;

  // Compare equipped quest weapon/armor vs equipped store weapon/armor strictly by total 4-attribute power
  const useShopWeapon = Boolean(
    shopWeapon && sumStatBonus(shopWeapon.statBonus) > sumStatBonus(questWeapon?.statBonus)
  );
  const useShopArmor = Boolean(
    shopArmor && sumStatBonus(shopArmor.statBonus) > sumStatBonus(questArmor?.statBonus)
  );

  // Sum gear stat bonuses 1:1 directly into effective STR/AGI/VIT/END
  const baseStats: HunterStats = {
    str: profile.stats.str,
    agi: profile.stats.agi,
    vit: profile.stats.vit,
    end: profile.stats.end,
  };
  const gearStatBonuses: HunterStats = { str: 0, agi: 0, vit: 0, end: 0 };

  if (useShopWeapon) {
    addStats(gearStatBonuses, shopWeapon?.statBonus);
  } else {
    addStats(gearStatBonuses, questWeapon?.statBonus);
  }

  if (useShopArmor) {
    addStats(gearStatBonuses, shopArmor?.statBonus);
  } else {
    addStats(gearStatBonuses, questArmor?.statBonus);
  }

  addStats(gearStatBonuses, questCloak?.statBonus);
  addStats(gearStatBonuses, questTitle?.statBonus);
  addStats(gearStatBonuses, shopAccessory?.statBonus);

  const effectiveStats: HunterStats = {
    str: baseStats.str + gearStatBonuses.str,
    agi: baseStats.agi + gearStatBonuses.agi,
    vit: baseStats.vit + gearStatBonuses.vit,
    end: baseStats.end + gearStatBonuses.end,
  };

  // All derived combat stats & 4 stamina bars scale strictly 1:1 from effective STR/AGI/VIT/END:
  // - STR -> Attack & STR Stamina Bar
  // - AGI -> Crit Chance, Dodge Chance & AGI Stamina Bar
  // - VIT -> Max HP, Defense & VIT Stamina Bar
  // - END -> All 4 Stamina Bars (extra on END) & recovery
  const maxHp = 50 + profile.level * 12 + effectiveStats.vit * 6;
  const attack = 4 + profile.level * 2 + effectiveStats.str * 2;
  const defense = profile.level + Math.floor(effectiveStats.vit * 0.85);
  const critChance = Math.min(0.6, 0.04 + effectiveStats.agi * 0.008);
  const dodgeChance = Math.min(0.38, 0.01 + effectiveStats.agi * 0.0055);

  const calcAttributeStamina = (statVal: number) =>
    18 +
    profile.level * 2 +
    Math.round(statVal * 1.6) +
    Math.round(effectiveStats.end * 0.8);

  const maxStamina: AttributeStamina = {
    str: calcAttributeStamina(effectiveStats.str),
    agi: calcAttributeStamina(effectiveStats.agi),
    vit: calcAttributeStamina(effectiveStats.vit),
    end: calcAttributeStamina(effectiveStats.end),
  };

  return {
    baseStats,
    gearStatBonuses,
    effectiveStats,
    maxHp,
    maxStamina,
    attack,
    defense,
    critChance,
    dodgeChance,
    activeWeaponName: useShopWeapon
      ? shopWeapon!.name
      : (questWeapon?.name ?? 'Training Wraps'),
    activeWeaponSource: useShopWeapon ? 'shop' : 'quest',
    activeArmorName: useShopArmor
      ? shopArmor!.name
      : (questArmor?.name ?? 'Initiate Training Tunic'),
    activeArmorSource: useShopArmor ? 'shop' : 'quest',
    activeCloakName: questCloak && questCloak.id !== 'cloak_none' ? questCloak.name : 'None',
    activeAccessoryName: shopAccessory ? shopAccessory.name : 'None',
  };
}

export interface AccountDungeonVitals {
  hp: number;
  maxHp: number;
  stamina: AttributeStamina;
  maxStamina: AttributeStamina;
  needsMorningRegen: boolean;
  isNewMorning: boolean;
  lastVitalsRegenDate: string;
}

/**
 * Resolves the hunter's account-wide Dungeon Health and 4-Attribute Stamina bars shared
 * across every Gate. Automatically regenerates HP and all 4 Stamina bars to 100% whenever
 * the local calendar day advances past `lastVitalsRegenDate` (daily 00:00 morning reset).
 */
export function resolveAccountDungeonVitals(
  profile: HunterProfile,
  todayDateKey: string = getTodayDateKey()
): AccountDungeonVitals {
  const stats = computePlayerCombatStats(profile);
  const dungeon = getNormalizedDungeonProgress(profile);
  const prevDate =
    typeof dungeon.lastVitalsRegenDate === 'string' ? dungeon.lastVitalsRegenDate.trim() : '';
  const hasStoredHp = typeof dungeon.currentHp === 'number' && Number.isFinite(dungeon.currentHp);
  const storedStam = dungeon.currentStamina;
  const hasStoredStamina = Boolean(
    storedStam &&
      typeof storedStam.str === 'number' &&
      Number.isFinite(storedStam.str) &&
      typeof storedStam.agi === 'number' &&
      Number.isFinite(storedStam.agi) &&
      typeof storedStam.vit === 'number' &&
      Number.isFinite(storedStam.vit) &&
      typeof storedStam.end === 'number' &&
      Number.isFinite(storedStam.end)
  );

  const isNewMorning = Boolean(prevDate && prevDate < todayDateKey);
  const needsMorningRegen =
    !prevDate || prevDate < todayDateKey || !hasStoredHp || !hasStoredStamina;

  if (needsMorningRegen) {
    return {
      hp: stats.maxHp,
      maxHp: stats.maxHp,
      stamina: cloneStamina(stats.maxStamina),
      maxStamina: cloneStamina(stats.maxStamina),
      needsMorningRegen: true,
      isNewMorning,
      lastVitalsRegenDate: todayDateKey,
    };
  }

  return {
    hp: Math.max(0, Math.min(stats.maxHp, Math.round(dungeon.currentHp!))),
    maxHp: stats.maxHp,
    stamina: {
      str: Math.max(0, Math.min(stats.maxStamina.str, Math.round(storedStam!.str))),
      agi: Math.max(0, Math.min(stats.maxStamina.agi, Math.round(storedStam!.agi))),
      vit: Math.max(0, Math.min(stats.maxStamina.vit, Math.round(storedStam!.vit))),
      end: Math.max(0, Math.min(stats.maxStamina.end, Math.round(storedStam!.end))),
    },
    maxStamina: cloneStamina(stats.maxStamina),
    needsMorningRegen: false,
    isNewMorning: false,
    lastVitalsRegenDate: prevDate,
  };
}

/**
 * Applies the daily 00:00 morning 100% HP & 4-Attribute Stamina regeneration when needed,
 * returning the updated DungeonProgress ready to persist to Firestore.
 */
export function applyDailyVitalsRegenIfNeeded(
  profile: HunterProfile,
  todayDateKey: string = getTodayDateKey()
): { dungeon: DungeonProgress; regened: boolean; isNewMorning: boolean } {
  const base = getNormalizedDungeonProgress(profile);
  const vitals = resolveAccountDungeonVitals(profile, todayDateKey);
  if (!vitals.needsMorningRegen) {
    return { dungeon: base, regened: false, isNewMorning: false };
  }
  return {
    dungeon: {
      ...base,
      currentHp: vitals.maxHp,
      currentStamina: cloneStamina(vitals.maxStamina),
      lastVitalsRegenDate: todayDateKey,
    },
    regened: true,
    isNewMorning: vitals.isNewMorning,
  };
}

/**
 * Drinks a Health, Greater Health, or Stamina potion directly from the Dungeon Hub
 * to restore account-wide shared vitals between Gates.
 */
export function useHubDungeonPotion(
  profile: HunterProfile,
  kind: 'health' | 'greater_health' | 'stamina',
  todayDateKey: string = getTodayDateKey()
): { next: DungeonProgress; message: string } | { error: string } {
  const current = getNormalizedDungeonProgress(profile);
  const vitals = resolveAccountDungeonVitals(profile, todayDateKey);

  if (kind === 'health') {
    if (current.healthPotions <= 0) return { error: 'No Health Potions remaining.' };
    if (vitals.hp >= vitals.maxHp) return { error: 'Health is already at 100%.' };
    const heal = Math.max(15, Math.round(vitals.maxHp * 0.45));
    const nextHp = Math.min(vitals.maxHp, vitals.hp + heal);
    return {
      next: {
        ...current,
        healthPotions: current.healthPotions - 1,
        currentHp: nextHp,
        currentStamina: cloneStamina(vitals.stamina),
        lastVitalsRegenDate: todayDateKey,
      },
      message: `Drank Health Potion (+${nextHp - vitals.hp} HP).`,
    };
  }

  if (kind === 'greater_health') {
    if (current.greaterHealthPotions <= 0) return { error: 'No Greater Health Elixirs remaining.' };
    if (vitals.hp >= vitals.maxHp) return { error: 'Health is already at 100%.' };
    const heal = Math.max(30, Math.round(vitals.maxHp * 0.85));
    const nextHp = Math.min(vitals.maxHp, vitals.hp + heal);
    return {
      next: {
        ...current,
        greaterHealthPotions: current.greaterHealthPotions - 1,
        currentHp: nextHp,
        currentStamina: cloneStamina(vitals.stamina),
        lastVitalsRegenDate: todayDateKey,
      },
      message: `Drank Greater Health Elixir (+${nextHp - vitals.hp} HP).`,
    };
  }

  if (current.staminaPotions <= 0) return { error: 'No Stamina Potions remaining.' };
  if (!isAnyStaminaBelowMax(vitals.stamina, vitals.maxStamina)) {
    return { error: 'All 4 Stamina bars are already at 100%.' };
  }

  const nextStamina = cloneStamina(vitals.stamina);
  for (const key of STAT_KEYS) {
    const restore = Math.max(16, Math.round(vitals.maxStamina[key] * 0.6));
    nextStamina[key] = Math.min(vitals.maxStamina[key], nextStamina[key] + restore);
  }
  return {
    next: {
      ...current,
      staminaPotions: current.staminaPotions - 1,
      currentHp: vitals.hp,
      currentStamina: nextStamina,
      lastVitalsRegenDate: todayDateKey,
    },
    message: 'Drank Stamina Potion (+60% STR, AGI, VIT & END Stamina).',
  };
}

function buildExplorationChallenge(
  id: string,
  depth: number,
  depthScale: number,
  rng: () => number,
  preferredStat?: AbilityStat,
  treasureBoost = 1
): TileChallenge {
  const pool = preferredStat
    ? EXPLORATION_CHALLENGE_TEMPLATES.filter((t) => t.stat === preferredStat)
    : EXPLORATION_CHALLENGE_TEMPLATES;
  const tpl = pickRandom(pool, rng);

  // Strictly uniform difficulty, hazard damage, and gold curve per Gate depth & room tier
  // so every player's Gate N presents the exact same challenge regardless of their unique seed.
  const difficultyRating = Math.round(10.5 * depthScale * 10) / 10;
  const hazardDamage = Math.max(6, Math.round(10 * depthScale));
  const goldReward = Math.round((14 + depth * 9) * treasureBoost);

  return {
    id,
    type: 'exploration',
    title: tpl.title,
    description: tpl.description,
    focusStat: tpl.stat,
    difficultyRating,
    hazardDamage,
    goldReward,
    cleared: false,
  };
}

function buildCombatChallenge(
  id: string,
  depth: number,
  depthScale: number,
  isBoss: boolean,
  rng: () => number,
  bossNameOverride?: string
): TileChallenge {
  const theme = getGateThemeForDepth(depth) ?? GATE_THEMES[0];
  const statsPool: AbilityStat[] = ['str', 'agi', 'vit', 'end'];

  if (isBoss) {
    const bossHp = Math.round(40 * depthScale * theme.boss.hpMul);
    const bossAtk = Math.round(13 * depthScale * theme.boss.atkMul);
    const bossDef = Math.round(3.3 * depthScale * theme.boss.defMul);
    const bossGold = Math.round(theme.boss.goldBase * (1 + (depth - 1) * 0.24));
    const recStat = pickRandom(statsPool, rng);

    const monster: DungeonMonster = {
      id: `boss_${depth}`,
      name: bossNameOverride || theme.boss.name,
      glyph: theme.boss.glyph,
      isBoss: true,
      hp: bossHp,
      maxHp: bossHp,
      attack: bossAtk,
      defense: bossDef,
      goldDrop: bossGold,
      turnCounter: 0,
      charging: false,
      recommendedStat: recStat,
    };

    return {
      id,
      type: 'combat',
      title: `Gate Boss: ${monster.name}`,
      description: `Defeat the Gate Sovereign in turn-based combat to conquer Gate ${depth}.`,
      focusStat: recStat,
      difficultyRating: Math.round(16 * depthScale),
      hazardDamage: bossAtk,
      goldReward: bossGold,
      cleared: false,
      monster,
    };
  }

  // Pick enemy species/flavor procedurally from the Gate theme, while deriving uniform combat stats
  // strictly from the Gate depth & theme baseline so every player's Gate N has identical combat difficulty.
  const tpl = pickRandom(theme.enemies, rng);
  const enemyCount = Math.max(1, theme.enemies.length);
  const avgHpMul = theme.enemies.reduce((s, e) => s + e.hpMul, 0) / enemyCount;
  const avgAtkMul = theme.enemies.reduce((s, e) => s + e.atkMul, 0) / enemyCount;
  const avgDefMul = theme.enemies.reduce((s, e) => s + e.defMul, 0) / enemyCount;
  const avgGoldBase = theme.enemies.reduce((s, e) => s + e.goldBase, 0) / enemyCount;

  const mHp = Math.round(34 * depthScale * avgHpMul);
  const mAtk = Math.round(12.5 * depthScale * avgAtkMul);
  const mDef = Math.round(3.1 * depthScale * avgDefMul);
  const mGold = Math.round(avgGoldBase * (1 + (depth - 1) * 0.2));
  const recStat = pickRandom(statsPool, rng);

  const monster: DungeonMonster = {
    id: `mob_${id}`,
    name: tpl.name,
    glyph: tpl.glyph,
    isBoss: false,
    hp: mHp,
    maxHp: mHp,
    attack: mAtk,
    defense: mDef,
    goldDrop: mGold,
    turnCounter: 0,
    charging: false,
    recommendedStat: recStat,
  };

  return {
    id,
    type: 'combat',
    title: `Ambush: ${monster.name}`,
    description: `Engage ${monster.name} in turn-based combat to claim ${mGold} Gold.`,
    focusStat: recStat,
    difficultyRating: Math.round(12 * depthScale),
    hazardDamage: mAtk,
    goldReward: mGold,
    cleared: false,
    monster,
  };
}

/**
 * Deterministically assigns woven Solo Leveling-style room biomes (urban, cavern, natural,
 * citadel, volcanic, abyss) across a Gate's carved room graph using spatial cluster anchors
 * driven by a secondary seeded PRNG (so existing saved layouts remain unaffected).
 */
function assignWovenRoomBiomes(
  coordsList: GridPoint[],
  startPos: GridPoint,
  bossPos: GridPoint,
  themeId: DungeonThemeId,
  seed: number
): Map<string, DungeonTileBiome> {
  const biomeRng = createSeededRng((seed ^ 0x9e3779b9) >>> 0);
  const primaryBiome = THEME_TO_PRIMARY_BIOME[themeId] ?? 'cavern';
  const others = ALL_BIOMES.filter((b) => b !== primaryBiome);
  // Shuffle contrasting biomes so each user's Gate weaves a unique multi-setting blend
  for (let i = others.length - 1; i > 0; i--) {
    const j = Math.floor(biomeRng() * (i + 1));
    [others[i], others[j]] = [others[j], others[i]];
  }

  // Pick 3 distinct woven biomes: e.g., contrasting entrance biome, mid-dungeon biome, and Boss biome
  const wovenPalette: DungeonTileBiome[] = [others[0], others[1], primaryBiome];
  const midCandidates = coordsList.filter(
    (pt) =>
      !(pt.x === startPos.x && pt.y === startPos.y) &&
      !(pt.x === bossPos.x && pt.y === bossPos.y)
  );
  const midAnchor =
    midCandidates.length > 0 ? pickRandom(midCandidates, biomeRng) : startPos;

  const anchors: Array<{ pt: GridPoint; biome: DungeonTileBiome }> = [
    { pt: startPos, biome: wovenPalette[0] },
    { pt: midAnchor, biome: wovenPalette[1] },
    { pt: bossPos, biome: wovenPalette[2] },
  ];

  const biomeMap = new Map<string, DungeonTileBiome>();
  for (const pt of coordsList) {
    const key = `${pt.x},${pt.y}`;
    if (pt.x === bossPos.x && pt.y === bossPos.y) {
      biomeMap.set(key, primaryBiome);
      continue;
    }
    if (pt.x === startPos.x && pt.y === startPos.y) {
      biomeMap.set(key, wovenPalette[0]);
      continue;
    }
    let bestBiome = wovenPalette[1];
    let bestScore = Number.POSITIVE_INFINITY;
    for (const anchor of anchors) {
      const dist = Math.abs(pt.x - anchor.pt.x) + Math.abs(pt.y - anchor.pt.y);
      // Slight deterministic tie-break jitter for organic biome boundaries
      const score = dist + biomeRng() * 0.45;
      if (score < bestScore) {
        bestScore = score;
        bestBiome = anchor.biome;
      }
    }
    biomeMap.set(key, bestBiome);
  }
  return biomeMap;
}

/**
 * Computes the shortest tile path from `startPos` to `bossPos` on the carved grid.
 * Used as a legacy backfill when re-entering Gates cleared before `clearedTileIds` existed.
 */
function findShortestTilePath(
  grid: Array<Array<DungeonTileNode | null>>,
  startPos: GridPoint,
  bossPos: GridPoint
): DungeonTileNode[] {
  const startKey = `${startPos.x},${startPos.y}`;
  const targetKey = `${bossPos.x},${bossPos.y}`;
  const parent = new Map<string, string | null>([[startKey, null]]);
  const queue: GridPoint[] = [startPos];

  while (queue.length > 0) {
    const cur = queue.shift()!;
    const curKey = `${cur.x},${cur.y}`;
    if (curKey === targetKey) break;
    for (const nb of getAdjacentCoords(cur.x, cur.y, grid.length)) {
      const nbKey = `${nb.x},${nb.y}`;
      if (parent.has(nbKey) || !grid[nb.y]?.[nb.x]) continue;
      parent.set(nbKey, curKey);
      queue.push(nb);
    }
  }

  if (!parent.has(targetKey)) return [];
  const path: DungeonTileNode[] = [];
  let cursor: string | null = targetKey;
  while (cursor) {
    const [sx, sy] = cursor.split(',').map(Number);
    const tile = grid[sy]?.[sx];
    if (tile) path.push(tile);
    cursor = parent.get(cursor) ?? null;
  }
  return path.reverse();
}

function getAdjacentCoords(x: number, y: number, gridSize: number): GridPoint[] {
  const dirs = [
    [0, -1],
    [1, 0],
    [0, 1],
    [-1, 0],
  ];
  const res: GridPoint[] = [];
  for (const [dx, dy] of dirs) {
    const nx = x + dx;
    const ny = y + dy;
    if (nx >= 0 && ny >= 0 && nx < gridSize && ny < gridSize) {
      res.push({ x: nx, y: ny });
    }
  }
  return res;
}

function revealNeighbors(
  grid: Array<Array<DungeonTileNode | null>>,
  pos: GridPoint
): Array<Array<DungeonTileNode | null>> {
  const next = grid.map((row) => row.map((cell) => (cell ? { ...cell } : null)));
  const current = next[pos.y]?.[pos.x];
  if (current) {
    current.visited = true;
    current.revealed = true;
  }
  for (const nb of getAdjacentCoords(pos.x, pos.y, next.length)) {
    const tile = next[nb.y]?.[nb.x];
    if (tile) {
      tile.revealed = true;
    }
  }
  return next;
}

export type PersistentGateProgressInput = Pick<
  SavedDungeonGate,
  | 'cleared'
  | 'claimedChallengeIds'
  | 'discoveredTileIds'
  | 'visitedTileIds'
  | 'clearedTileIds'
  | 'fullClearRewardClaimed'
>;

export interface PersistentGateProgressSnapshot {
  claimedChallengeIds: string[];
  discoveredTileIds: string[];
  visitedTileIds: string[];
  clearedTileIds: string[];
  totalChallengeCount: number;
}

export interface GenerateDungeonRunOptions {
  seed?: number;
  rng?: () => number;
  savedRun?: SavedGateActiveRun | null;
  persistentGate?: PersistentGateProgressInput | null;
  todayDateKey?: string;
}

/**
 * Generates a procedural connected 5x5 tile-based Gate dungeon where every tile contains
 * 1 to 4 stat-focused exploration and/or enemy combat challenges.
 * Using a persisted per-user `seed` + `persistentGate` guarantees re-entering an old or cleared Gate
 * reconstructs the exact same map and permanently preserves all previously cleared challenges,
 * visited/discovered tiles, and one-time rewards.
 */
export function generateDungeonRun(
  profile: HunterProfile,
  depth: number,
  rngOrOptions?: (() => number) | GenerateDungeonRunOptions
): DungeonRunState {
  const safeDepth = Math.max(1, Math.floor(depth));
  const theme = getGateThemeForDepth(safeDepth) ?? GATE_THEMES[0];
  const dungeonProg = getNormalizedDungeonProgress(profile);
  const stats = computePlayerCombatStats(profile);
  const todayKey =
    rngOrOptions && typeof rngOrOptions === 'object' && rngOrOptions.todayDateKey
      ? rngOrOptions.todayDateKey
      : getTodayDateKey();
  const accountVitals = resolveAccountDungeonVitals(profile, todayKey);

  let seed: number;
  let rng: () => number;
  let savedRun: SavedGateActiveRun | null = null;
  let persistentGate: PersistentGateProgressInput | null = null;

  if (typeof rngOrOptions === 'function') {
    seed = 1;
    rng = rngOrOptions;
  } else if (rngOrOptions && typeof rngOrOptions === 'object') {
    savedRun = rngOrOptions.savedRun ?? null;
    persistentGate = rngOrOptions.persistentGate ?? null;
    if (rngOrOptions.rng) {
      seed = Math.max(1, Math.min(2_147_483_646, Math.floor(rngOrOptions.seed ?? 1)));
      rng = rngOrOptions.rng;
    } else {
      seed = Math.max(
        1,
        Math.min(2_147_483_646, Math.floor(rngOrOptions.seed ?? generateRandomGateSeed()))
      );
      rng = createSeededRng(seed);
    }
  } else {
    seed = generateRandomGateSeed();
    rng = createSeededRng(seed);
  }

  const equippedExplorationAbilities = resolveEquippedAbilities(
    profile.level,
    'exploration',
    dungeonProg.equippedExplorationAbilityIds
  );
  const equippedCombatAbilities = resolveEquippedAbilities(
    profile.level,
    'combat',
    dungeonProg.equippedCombatAbilityIds
  );

  // Carve 8..12 connected tile coordinates on a 5x5 grid starting from center (2,2)
  const startPos: GridPoint = { x: 2, y: 2 };
  const targetTileCount = Math.min(12, 8 + Math.floor((safeDepth - 1) / 3));
  const activeCoords = new Set<string>([`${startPos.x},${startPos.y}`]);
  const coordsList: GridPoint[] = [startPos];

  let safety = 0;
  while (coordsList.length < targetTileCount && safety < 200) {
    safety += 1;
    const base = pickRandom(coordsList, rng);
    const neighbors = getAdjacentCoords(base.x, base.y, DUNGEON_GRID_SIZE).filter(
      (n) => !activeCoords.has(`${n.x},${n.y}`)
    );
    if (neighbors.length === 0) continue;
    const chosen = pickRandom(neighbors, rng);
    activeCoords.add(`${chosen.x},${chosen.y}`);
    coordsList.push(chosen);
  }

  // BFS distances from Entrance to locate the farthest tile as Boss Sanctum
  const distMap = new Map<string, number>();
  const queue: GridPoint[] = [startPos];
  distMap.set(`${startPos.x},${startPos.y}`, 0);

  while (queue.length > 0) {
    const cur = queue.shift()!;
    const curDist = distMap.get(`${cur.x},${cur.y}`)!;
    for (const nb of getAdjacentCoords(cur.x, cur.y, DUNGEON_GRID_SIZE)) {
      const key = `${nb.x},${nb.y}`;
      if (!activeCoords.has(key) || distMap.has(key)) continue;
      distMap.set(key, curDist + 1);
      queue.push(nb);
    }
  }

  let bossPos: GridPoint = coordsList[coordsList.length - 1];
  let maxDist = -1;
  for (const pt of coordsList) {
    const d = distMap.get(`${pt.x},${pt.y}`) ?? 0;
    if (d > maxDist) {
      maxDist = d;
      bossPos = pt;
    }
  }

  // Pick 1 non-start, non-boss tile as a Treasure Vault
  const nonSpecial = coordsList.filter(
    (pt) =>
      !(pt.x === startPos.x && pt.y === startPos.y) &&
      !(pt.x === bossPos.x && pt.y === bossPos.y)
  );
  const treasurePos = nonSpecial.length > 0 ? pickRandom(nonSpecial, rng) : null;

  // Exponential progressive scaling (quietly becomes insurmountable without exercise leveling)
  const depthScale = Math.pow(1.31, safeDepth - 1);

  const grid: Array<Array<DungeonTileNode | null>> = Array.from({ length: DUNGEON_GRID_SIZE }, () =>
    Array.from({ length: DUNGEON_GRID_SIZE }, () => null)
  );

  const biomeMap = assignWovenRoomBiomes(coordsList, startPos, bossPos, theme.id, seed);
  const nameRng = createSeededRng((seed ^ 0x517cc1b7) >>> 0);

  // Uniform standard-chamber encounter roster per Gate depth:
  // Every user's Gate N has the exact same total challenges and combat/exploration mix,
  // shuffled uniquely across their procedurally generated room graph.
  const standardChamberCoords = coordsList.filter(
    (pt) =>
      !(pt.x === startPos.x && pt.y === startPos.y) &&
      !(pt.x === bossPos.x && pt.y === bossPos.y) &&
      !(treasurePos && pt.x === treasurePos.x && pt.y === treasurePos.y)
  );
  const chamberTemplates: Array<{ exp: number; combat: number }> = [
    { exp: 1, combat: 1 },
    { exp: 2, combat: 1 },
    { exp: 2, combat: 0 },
    { exp: 1, combat: 1 },
    { exp: 2, combat: 1 },
    { exp: 1, combat: 2 },
    { exp: 2, combat: 0 },
    { exp: 2, combat: 1 },
    { exp: 1, combat: 2 },
  ];
  const chamberLoadouts = standardChamberCoords.map(
    (_, idx) => chamberTemplates[idx % chamberTemplates.length]
  );
  for (let i = chamberLoadouts.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [chamberLoadouts[i], chamberLoadouts[j]] = [chamberLoadouts[j], chamberLoadouts[i]];
  }
  let standardChamberIdx = 0;

  const usedNames = new Set<string>();
  let challengeSeq = 1;

  for (const pt of coordsList) {
    const isEntrance = pt.x === startPos.x && pt.y === startPos.y;
    const isBoss = pt.x === bossPos.x && pt.y === bossPos.y;
    const isTreasure = Boolean(treasurePos && pt.x === treasurePos.x && pt.y === treasurePos.y);
    const biome: DungeonTileBiome =
      biomeMap.get(`${pt.x},${pt.y}`) ?? THEME_TO_PRIMARY_BIOME[theme.id] ?? 'cavern';

    const kind: DungeonTileKind = isEntrance
      ? 'entrance'
      : isBoss
        ? 'boss'
        : isTreasure
          ? 'treasure'
          : 'chamber';

    let name = 'Gate Entry Threshold';
    if (kind === 'boss') {
      name = 'Boss Sanctum';
    } else if (kind === 'treasure') {
      name = pickRandom(TREASURE_CHAMBER_NAMES, nameRng);
    } else if (kind === 'chamber') {
      const biomeNames = BIOME_CHAMBER_NAMES[biome] ?? BIOME_CHAMBER_NAMES.cavern;
      const available = biomeNames.filter((n) => !usedNames.has(n));
      name = available.length > 0 ? pickRandom(available, nameRng) : pickRandom(biomeNames, nameRng);
      usedNames.add(name);
    }

    const challenges: TileChallenge[] = [];
    const statOrder: AbilityStat[] = ['str', 'agi', 'vit', 'end'];
    // Shuffle stat order per tile so challenges inside a tile focus on varied stats
    for (let i = statOrder.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [statOrder[i], statOrder[j]] = [statOrder[j], statOrder[i]];
    }

    if (kind === 'entrance') {
      // Uniform Entrance: 2 approachable opening exploration challenges
      for (let i = 0; i < 2; i++) {
        challenges.push(
          buildExplorationChallenge(
            `ch_${safeDepth}_${challengeSeq++}`,
            safeDepth,
            depthScale * 0.9,
            rng,
            statOrder[i % 4]
          )
        );
      }
    } else if (kind === 'boss') {
      // Uniform Boss Sanctum: 1 stat trial + the mandatory Gate Boss fight
      challenges.push(
        buildExplorationChallenge(
          `ch_${safeDepth}_${challengeSeq++}`,
          safeDepth,
          depthScale,
          rng,
          statOrder[0],
          1.15
        )
      );
      challenges.push(
        buildCombatChallenge(
          `ch_${safeDepth}_${challengeSeq++}`,
          safeDepth,
          depthScale,
          true,
          rng,
          generateFantasyBossName(theme.id, seed, safeDepth)
        )
      );
    } else if (kind === 'treasure') {
      // Uniform Treasure Vault: 2 high-gold exploration challenges + 1 guardian ambush
      for (let i = 0; i < 2; i++) {
        challenges.push(
          buildExplorationChallenge(
            `ch_${safeDepth}_${challengeSeq++}`,
            safeDepth,
            depthScale,
            rng,
            statOrder[i % 4],
            1.45
          )
        );
      }
      challenges.push(
        buildCombatChallenge(`ch_${safeDepth}_${challengeSeq++}`, safeDepth, depthScale, false, rng)
      );
    } else {
      // Uniform balanced chamber loadout shuffled onto this unique coordinate
      const loadout = chamberLoadouts[standardChamberIdx++] ?? { exp: 1, combat: 1 };
      for (let i = 0; i < loadout.exp; i++) {
        challenges.push(
          buildExplorationChallenge(
            `ch_${safeDepth}_${challengeSeq++}`,
            safeDepth,
            depthScale,
            rng,
            statOrder[i % 4]
          )
        );
      }
      for (let i = 0; i < loadout.combat; i++) {
        challenges.push(
          buildCombatChallenge(
            `ch_${safeDepth}_${challengeSeq++}`,
            safeDepth,
            depthScale,
            false,
            rng
          )
        );
      }
    }

    grid[pt.y][pt.x] = {
      id: `tile_${pt.x}_${pt.y}`,
      x: pt.x,
      y: pt.y,
      name,
      kind,
      biome,
      visited: isEntrance,
      revealed: isEntrance,
      clearedForTravel: false,
      challenges,
    };
  }

  let finalGrid = revealNeighbors(grid, startPos);
  let playerPos: GridPoint = startPos;
  // Health and 4-Attribute Stamina are shared account-wide across all Gates
  const playerHp = accountVitals.hp;
  const playerStamina: AttributeStamina = cloneStamina(accountVitals.stamina);
  let goldCollected = 0;
  let monstersSlain = 0;
  let challengesCleared = 0;
  let turnsElapsed = 0;
  const healthPotions = dungeonProg.healthPotions;
  const greaterHealthPotions = dungeonProg.greaterHealthPotions;
  const staminaPotions = dungeonProg.staminaPotions;
  const alreadyCleared = Boolean(persistentGate?.cleared);
  const fullClearRewardClaimed = Boolean(persistentGate?.fullClearRewardClaimed);

  // 1) Permanently apply account-bound gate progress BEFORE any mid-run snapshot so
  // previously completed challenges, discovered/visited tiles, and cleared travel passages
  // are NEVER lost or re-farmable.
  if (persistentGate) {
    const claimedSet = new Set(
      Array.isArray(persistentGate.claimedChallengeIds) ? persistentGate.claimedChallengeIds : []
    );
    const discoveredSet = new Set(
      Array.isArray(persistentGate.discoveredTileIds) ? persistentGate.discoveredTileIds : []
    );
    const visitedSet = new Set(
      Array.isArray(persistentGate.visitedTileIds) ? persistentGate.visitedTileIds : []
    );
    const clearedTileSet = new Set(
      Array.isArray(persistentGate.clearedTileIds) ? persistentGate.clearedTileIds : []
    );

    for (const row of finalGrid) {
      for (const tile of row) {
        if (!tile) continue;
        if (discoveredSet.has(tile.id)) {
          tile.revealed = true;
        }
        if (visitedSet.has(tile.id)) {
          tile.visited = true;
          tile.revealed = true;
        }
        if (clearedTileSet.has(tile.id)) {
          tile.clearedForTravel = true;
          tile.visited = true;
          tile.revealed = true;
        }
        for (const ch of tile.challenges) {
          if (claimedSet.has(ch.id)) {
            ch.cleared = true;
            if (ch.monster) ch.monster.hp = 0;
          }
          // Legacy safety backfill: if the Gate was cleared before claimedChallengeIds existed,
          // permanently lock the Boss challenge as claimed so Boss Gold can never be collected twice.
          if (alreadyCleared && tile.kind === 'boss' && ch.monster?.isBoss) {
            ch.cleared = true;
            ch.monster.hp = 0;
            tile.revealed = true;
            tile.visited = true;
            tile.clearedForTravel = true;
          }
        }
        // Any tile with >= 1 completed challenge is permanently logged as passable for travel!
        if (tile.challenges.some((c) => c.cleared)) {
          tile.clearedForTravel = true;
          tile.visited = true;
          tile.revealed = true;
        }
      }
    }

    // Legacy cleared-gate travel backfill: if this Gate was cleared before clearedTileIds/claimedChallengeIds
    // existed, mark the Entrance-to-Boss path passable for travel without auto-claiming side-room loot.
    if (alreadyCleared && claimedSet.size === 0 && clearedTileSet.size === 0) {
      const legacyPath = findShortestTilePath(finalGrid, startPos, bossPos);
      for (const pathTile of legacyPath) {
        pathTile.clearedForTravel = true;
        pathTile.visited = true;
        pathTile.revealed = true;
      }
    }

    // Ensure orthogonal neighbors of every visited or cleared tile stay revealed for clean navigation
    for (const row of finalGrid) {
      for (const tile of row) {
        if (!tile || (!tile.visited && !tile.clearedForTravel)) continue;
        for (const nb of getAdjacentCoords(tile.x, tile.y, DUNGEON_GRID_SIZE)) {
          const nbTile = finalGrid[nb.y]?.[nb.x];
          if (nbTile) nbTile.revealed = true;
        }
      }
    }
  }

  let openingLog = alreadyCleared
    ? `Re-entered conquered Gate ${safeDepth} (${theme.realmName}). Account progress preserved — unclaimed rooms remain available.`
    : `Entered Gate ${safeDepth} (${theme.rank}-Rank · ${theme.realmName}).`;

  // 2) Union optional active run snapshot (never un-clearing permanently claimed challenges)
  if (savedRun) {
    const snapMap = new Map<string, SavedGateTileSnapshot>();
    for (const ts of savedRun.tiles) {
      snapMap.set(ts.id, ts);
    }
    for (const row of finalGrid) {
      for (const tile of row) {
        if (!tile) continue;
        const snap = snapMap.get(tile.id);
        if (!snap) continue;
        if (snap.visited) tile.visited = true;
        if (snap.revealed) tile.revealed = true;
        const clearedSet = new Set(snap.clearedChallengeIds);
        for (const ch of tile.challenges) {
          if (clearedSet.has(ch.id)) {
            ch.cleared = true;
            if (ch.monster) {
              ch.monster.hp = 0;
            }
          }
        }
        if (tile.challenges.some((c) => c.cleared)) {
          tile.clearedForTravel = true;
        }
      }
    }

    const candidateTile = finalGrid[savedRun.playerPos.y]?.[savedRun.playerPos.x];
    if (candidateTile) {
      playerPos = { x: savedRun.playerPos.x, y: savedRun.playerPos.y };
    }
    finalGrid = revealNeighbors(finalGrid, playerPos);

    goldCollected = Math.max(0, Math.round(savedRun.goldCollected));
    monstersSlain = Math.max(0, Math.round(savedRun.monstersSlain));
    challengesCleared = Math.max(0, Math.round(savedRun.challengesCleared));
    turnsElapsed = Math.max(0, Math.round(savedRun.turnsElapsed));

    const currentTileName = finalGrid[playerPos.y]?.[playerPos.x]?.name ?? 'Gate Chamber';
    openingLog = `Resumed Gate ${safeDepth} at ${currentTileName}.`;
  }

  let totalChallengeCount = 0;
  let totalClearedNow = 0;
  for (const row of finalGrid) {
    for (const tile of row) {
      if (!tile) continue;
      totalChallengeCount += tile.challenges.length;
      totalClearedNow += tile.challenges.filter((c) => c.cleared).length;
    }
  }
  challengesCleared = Math.max(challengesCleared, totalClearedNow);
  const isAlreadyFullCleared = totalChallengeCount > 0 && totalClearedNow >= totalChallengeCount;
  if (isAlreadyFullCleared && fullClearRewardClaimed && !savedRun) {
    openingLog = `Entered 100% mastered Gate ${safeDepth} (${theme.realmName}). Free exploration active — no remaining challenges.`;
  }

  return {
    depth: safeDepth,
    seed,
    themeId: theme.id,
    gateRank: theme.rank,
    realmName: theme.realmName,
    accentHex: theme.accentHex,
    floorHex: theme.floorHex,
    wallHex: theme.wallHex,
    alreadyCleared,
    fullClearRewardClaimed,
    totalChallengeCount,
    gridSize: DUNGEON_GRID_SIZE,
    grid: finalGrid,
    playerPos,
    bossPos,
    playerLevel: profile.level,
    playerHp,
    playerMaxHp: stats.maxHp,
    playerStamina,
    playerMaxStamina: cloneStamina(stats.maxStamina),
    stats,
    equippedExplorationAbilities,
    equippedCombatAbilities,
    activeCombatChallengeId: null,
    combatTurnNumber: 0,
    goldCollected,
    monstersSlain,
    challengesCleared,
    turnsElapsed,
    healthPotions,
    greaterHealthPotions,
    staminaPotions,
    status: 'exploring',
    log: [
      {
        id: 1,
        tone: 'system',
        text: openingLog,
      },
    ],
    nextLogId: 2,
  };
}

/**
 * Extracts permanent account-bound Gate progress (all claimed challenges + discovered/visited tiles)
 * so completed challenges stay marked cleared forever and rewards can only be collected once.
 */
export function extractPersistentGateProgress(
  run: DungeonRunState
): PersistentGateProgressSnapshot {
  const claimedChallengeIds: string[] = [];
  const discoveredTileIds: string[] = [];
  const visitedTileIds: string[] = [];
  const clearedTileIds: string[] = [];
  let totalChallengeCount = 0;

  for (const row of run.grid) {
    for (const tile of row) {
      if (!tile) continue;
      if (tile.revealed) discoveredTileIds.push(tile.id);
      if (tile.visited) visitedTileIds.push(tile.id);
      if (tile.clearedForTravel || tile.challenges.some((c) => c.cleared)) {
        clearedTileIds.push(tile.id);
      }
      totalChallengeCount += tile.challenges.length;
      for (const ch of tile.challenges) {
        if (ch.cleared) claimedChallengeIds.push(ch.id);
      }
    }
  }

  return {
    claimedChallengeIds,
    discoveredTileIds,
    visitedTileIds,
    clearedTileIds,
    totalChallengeCount,
  };
}

/**
 * Extracts a compact Firestore-storable snapshot of the player's current in-gate progress
 * so they can resume mid-run across tab switches or reloads.
 */
export function extractSavedGateActiveRun(run: DungeonRunState): SavedGateActiveRun {
  const tiles: SavedGateTileSnapshot[] = [];
  for (const row of run.grid) {
    for (const tile of row) {
      if (!tile) continue;
      tiles.push({
        id: tile.id,
        x: tile.x,
        y: tile.y,
        visited: tile.visited,
        revealed: tile.revealed,
        clearedChallengeIds: tile.challenges.filter((c) => c.cleared).map((c) => c.id),
      });
    }
  }
  return {
    playerPos: { x: run.playerPos.x, y: run.playerPos.y },
    playerHp: run.playerHp,
    playerStamina: cloneStamina(run.playerStamina),
    goldCollected: run.goldCollected,
    monstersSlain: run.monstersSlain,
    challengesCleared: run.challengesCleared,
    turnsElapsed: run.turnsElapsed,
    healthPotions: run.healthPotions,
    greaterHealthPotions: run.greaterHealthPotions,
    staminaPotions: run.staminaPotions,
    tiles,
  };
}

/**
 * Builds the initial per-user SavedDungeonGate record when entering a Gate for the first time.
 */
export function createSavedGateRecord(
  hunterId: string,
  run: DungeonRunState,
  includeActiveRun = true
): Omit<SavedDungeonGate, 'createdAt' | 'updatedAt'> {
  let tileCount = 0;
  let bossName = generateFantasyBossName(run.themeId, run.seed, run.depth);
  for (const row of run.grid) {
    for (const tile of row) {
      if (!tile) continue;
      tileCount += 1;
      if (tile.kind === 'boss') {
        const bossCh = tile.challenges.find((c) => c.monster?.isBoss);
        if (bossCh?.monster?.name) bossName = bossCh.monster.name;
      }
    }
  }
  const persistent = extractPersistentGateProgress(run);
  return {
    id: getGateDocId(run.depth),
    hunterId,
    depth: run.depth,
    seed: run.seed,
    gateRank: run.gateRank,
    realmName: run.realmName,
    bossName,
    tileCount,
    totalChallengeCount: persistent.totalChallengeCount,
    cleared: run.alreadyCleared,
    clearCount: run.alreadyCleared ? 1 : 0,
    bestTurns: 0,
    lastEnteredAtIso: new Date().toISOString(),
    lastClearedAtIso: '',
    claimedChallengeIds: persistent.claimedChallengeIds,
    discoveredTileIds: persistent.discoveredTileIds,
    visitedTileIds: persistent.visitedTileIds,
    clearedTileIds: persistent.clearedTileIds,
    fullClearRewardClaimed: Boolean(run.fullClearRewardClaimed),
    activeRun: includeActiveRun ? extractSavedGateActiveRun(run) : null,
  };
}

export interface GateFullClearRewardOption {
  id: GateFullClearRewardId;
  title: string;
  subtitle: string;
  goldBonus: number;
  healthPotions: number;
  greaterHealthPotions: number;
  staminaPotions: number;
  restoreFullVitals: boolean;
}

/**
 * Returns the 2 one-time reward choices offered when a Hunter achieves 100% completion
 * (every challenge cleared across every room) of a Gate depth.
 * Strictly grants Dungeon Gold / Supplies / Recovery — NEVER XP or Player Levels.
 */
export function getGateFullClearRewardOptions(
  depth: number
): [GateFullClearRewardOption, GateFullClearRewardOption] {
  const safeDepth = Math.max(1, Math.floor(depth));
  return [
    {
      id: 'gold_hoard',
      title: "Sovereign's Gold Hoard",
      subtitle: 'Claim a generous Gate mastery gold cache for the Hunter Store.',
      goldBonus: Math.round(90 + safeDepth * 55),
      healthPotions: 0,
      greaterHealthPotions: 0,
      staminaPotions: 0,
      restoreFullVitals: false,
    },
    {
      id: 'supply_cache',
      title: "Hunter's Elixir Cache",
      subtitle: 'Instant 100% HP & 4-Stamina recovery plus a rare potion bundle.',
      goldBonus: 0,
      healthPotions: 1,
      greaterHealthPotions: safeDepth >= 8 ? 2 : 1,
      staminaPotions: safeDepth >= 5 ? 3 : 2,
      restoreFullVitals: true,
    },
  ];
}

/**
 * Returns true strictly when EVERY challenge across EVERY tile in the Gate has been cleared.
 */
export function isGateFullyCleared(run: DungeonRunState): boolean {
  let total = 0;
  let cleared = 0;
  for (const row of run.grid) {
    for (const tile of row) {
      if (!tile) continue;
      for (const ch of tile.challenges) {
        total += 1;
        if (ch.cleared) cleared += 1;
      }
    }
  }
  return total > 0 && cleared >= total;
}

/**
 * Applies the selected one-time 100% Gate completion reward to the live in-memory run state
 * without spawning any new challenges. (Gold is credited directly to account-wide DungeonProgress
 * inside the atomic Firestore transaction so exiting the Gate never double-awards it.)
 */
export function applyGateFullClearRewardToRun(
  run: DungeonRunState,
  choiceId: GateFullClearRewardId
): DungeonRunState {
  const [goldOption, supplyOption] = getGateFullClearRewardOptions(run.depth);
  const chosen = choiceId === 'gold_hoard' ? goldOption : supplyOption;

  if (choiceId === 'supply_cache') {
    const entry = appendLog(
      run.log,
      run.nextLogId,
      'heal',
      `100% Gate ${run.depth} Mastery Reward: ${chosen.title} claimed (100% HP & Stamina + ${chosen.healthPotions} HP, ${chosen.greaterHealthPotions} Greater, ${chosen.staminaPotions} STA potions).`
    );
    return {
      ...run,
      fullClearRewardClaimed: true,
      playerHp: run.playerMaxHp,
      playerStamina: cloneStamina(run.playerMaxStamina),
      healthPotions: Math.min(999, run.healthPotions + chosen.healthPotions),
      greaterHealthPotions: Math.min(999, run.greaterHealthPotions + chosen.greaterHealthPotions),
      staminaPotions: Math.min(999, run.staminaPotions + chosen.staminaPotions),
      log: entry.log,
      nextLogId: entry.nextLogId,
    };
  }

  const entry = appendLog(
    run.log,
    run.nextLogId,
    'loot',
    `100% Gate ${run.depth} Mastery Reward: ${chosen.title} claimed (+${chosen.goldBonus} Gold vaulted).`
  );
  return {
    ...run,
    fullClearRewardClaimed: true,
    log: entry.log,
    nextLogId: entry.nextLogId,
  };
}

function appendLog(
  log: DungeonLogEntry[],
  nextId: number,
  tone: DungeonLogEntry['tone'],
  text: string
): { log: DungeonLogEntry[]; nextLogId: number } {
  const updated = [{ id: nextId, tone, text }, ...log].slice(0, 22);
  return { log: updated, nextLogId: nextId + 1 };
}

export function getCurrentTile(state: DungeonRunState): DungeonTileNode | null {
  return state.grid[state.playerPos.y]?.[state.playerPos.x] ?? null;
}

export function getActiveCombatChallenge(state: DungeonRunState): TileChallenge | null {
  if (!state.activeCombatChallengeId) return null;
  const tile = getCurrentTile(state);
  if (!tile) return null;
  return tile.challenges.find((c) => c.id === state.activeCombatChallengeId) ?? null;
}

/**
 * Returns true when a dungeon tile has been logged as cleared for travel or has at least 1 cleared challenge.
 * Players can always travel through and return backwards into cleared tiles.
 */
export function isTileCleared(tile: DungeonTileNode | null | undefined): boolean {
  return Boolean(
    tile && (tile.clearedForTravel || (tile.visited && tile.challenges.some((c) => c.cleared)))
  );
}

/**
 * Tile Exit Rule: Before advancing into a new/uncleared tile, the player must clear at least 1
 * challenge on the current tile (or have previously cleared the tile for travel) and must not be
 * engaged in active turn-based combat.
 */
export function canLeaveCurrentTile(state: DungeonRunState): boolean {
  if (state.status !== 'exploring') return false;
  if (state.activeCombatChallengeId !== null) return false;
  const tile = getCurrentTile(state);
  if (!tile) return false;
  return tile.clearedForTravel || tile.challenges.some((c) => c.cleared);
}

/**
 * Returns true if the player can move from their current tile to (targetX, targetY).
 * Advancing into a new tile requires clearing at least 1 challenge in the current tile,
 * whereas returning backwards into an adjacent cleared tile is always allowed outside combat.
 */
export function canMoveToTile(
  state: DungeonRunState,
  targetX: number,
  targetY: number
): boolean {
  if (state.status !== 'exploring') return false;
  if (state.activeCombatChallengeId !== null) return false;

  const dist = Math.abs(targetX - state.playerPos.x) + Math.abs(targetY - state.playerPos.y);
  if (dist !== 1) return false;

  const dest = state.grid[targetY]?.[targetX];
  if (!dest) return false;

  return canLeaveCurrentTile(state) || isTileCleared(dest);
}

/**
 * Estimates the player's success probability (0.08 .. 0.96) for an Exploration challenge
 * using a given Exploration ability, directly scaling off effective STR/AGI/VIT/END + gear
 * AND the matching attribute's stamina momentum (Fresh +8%, Fatigued -10%).
 */
export function estimateExplorationChance(
  state: DungeonRunState,
  challenge: TileChallenge,
  ability: DungeonAbility
): number {
  const statVal = state.stats.effectiveStats[ability.stat];
  const mult = ability.checkPowerMultiplier ?? 1;
  const matchMul = ability.stat === challenge.focusStat ? 1.0 : 0.62;
  const effectivePower = (statVal + state.playerLevel * 0.45) * mult * matchMul;
  const ratio = effectivePower / Math.max(1, challenge.difficultyRating);

  const staminaState = getAttributeStaminaState(
    state.playerStamina[ability.stat],
    state.playerMaxStamina[ability.stat]
  );
  const staminaModifier =
    staminaState === 'fresh' ? 0.08 : staminaState === 'fatigued' ? -0.1 : 0;

  const rawChance = 0.56 + (ratio - 1) * 0.68 + staminaModifier;
  return Math.max(0.08, Math.min(0.96, rawChance));
}

/**
 * Moves the player to an adjacent connected tile.
 * - Advancing into a new/uncleared tile requires clearing at least 1 challenge on the current tile.
 * - Returning backwards into any adjacent cleared tile is always allowed outside active combat.
 * Recovers a modest +4 stamina across all 4 attribute pools when discovering an unvisited tile.
 */
export function moveToAdjacentTile(
  prevState: DungeonRunState,
  targetX: number,
  targetY: number
): DungeonStepResult {
  if (prevState.status !== 'exploring') {
    return { state: prevState, events: [] };
  }
  if (prevState.activeCombatChallengeId !== null) {
    const entry = appendLog(
      prevState.log,
      prevState.nextLogId,
      'system',
      'Finish your current battle before leaving this tile.'
    );
    return {
      state: { ...prevState, log: entry.log, nextLogId: entry.nextLogId },
      events: [],
    };
  }

  const dist = Math.abs(targetX - prevState.playerPos.x) + Math.abs(targetY - prevState.playerPos.y);
  if (dist !== 1) {
    return { state: prevState, events: [] };
  }

  const dest = prevState.grid[targetY]?.[targetX];
  if (!dest) {
    return { state: prevState, events: [] };
  }

  const currentCleared = canLeaveCurrentTile(prevState);
  const destCleared = isTileCleared(dest);

  if (!currentCleared && !destCleared) {
    const entry = appendLog(
      prevState.log,
      prevState.nextLogId,
      'system',
      'Clear at least 1 challenge in this tile before advancing to a new tile (you can still return to any adjacent cleared tile).'
    );
    return {
      state: { ...prevState, log: entry.log, nextLogId: entry.nextLogId },
      events: [],
    };
  }

  const isFirstVisit = !dest.visited;
  const isBacktrackFromUncleared = !currentCleared && destCleared;

  const nextPos: GridPoint = { x: targetX, y: targetY };
  const nextGrid = revealNeighbors(prevState.grid, nextPos);
  const nextStamina: AttributeStamina = isFirstVisit
    ? {
        str: Math.min(prevState.playerMaxStamina.str, prevState.playerStamina.str + 4),
        agi: Math.min(prevState.playerMaxStamina.agi, prevState.playerStamina.agi + 4),
        vit: Math.min(prevState.playerMaxStamina.vit, prevState.playerStamina.vit + 4),
        end: Math.min(prevState.playerMaxStamina.end, prevState.playerStamina.end + 4),
      }
    : prevState.playerStamina;

  const moveMessage = isFirstVisit
    ? `Entered ${dest.name} (${dest.challenges.length} challenge${dest.challenges.length === 1 ? '' : 's'} detected · +4 all STA).`
    : isBacktrackFromUncleared
      ? `Backtracked to cleared tile ${dest.name}.`
      : `Returned to ${dest.name}.`;

  const entry = appendLog(prevState.log, prevState.nextLogId, 'system', moveMessage);

  return {
    state: {
      ...prevState,
      grid: nextGrid,
      playerPos: nextPos,
      playerStamina: nextStamina,
      turnsElapsed: prevState.turnsElapsed + 1,
      log: entry.log,
      nextLogId: entry.nextLogId,
    },
    events: ['step'],
  };
}

/**
 * Tactical recovery during exploration: restores 35% of all 4 attribute stamina bars
 * at the cost of Gate miasma exhaustion damage (12% Max HP, min 6 HP) so it cannot be spammed freely.
 */
export function restInDungeonChamber(prevState: DungeonRunState): DungeonStepResult {
  if (prevState.status !== 'exploring' || prevState.activeCombatChallengeId !== null) {
    return { state: prevState, events: [] };
  }
  if (!isAnyStaminaBelowMax(prevState.playerStamina, prevState.playerMaxStamina)) {
    const entry = appendLog(
      prevState.log,
      prevState.nextLogId,
      'system',
      'All 4 attribute stamina bars are already full.'
    );
    return {
      state: { ...prevState, log: entry.log, nextLogId: entry.nextLogId },
      events: [],
    };
  }

  const nextStamina = cloneStamina(prevState.playerStamina);
  for (const key of STAT_KEYS) {
    const gain = Math.max(12, Math.round(prevState.playerMaxStamina[key] * 0.35));
    nextStamina[key] = Math.min(prevState.playerMaxStamina[key], nextStamina[key] + gain);
  }

  const miasmaDamage = Math.max(6, Math.round(prevState.playerMaxHp * 0.12));
  const playerHp = Math.max(0, prevState.playerHp - miasmaDamage);
  const events: DungeonEventType[] = ['guard', 'hurt'];
  let status: DungeonRunStatus = prevState.status;

  let log = prevState.log;
  let nextLogId = prevState.nextLogId;
  const restEntry = appendLog(
    log,
    nextLogId,
    'heal',
    `Rested in chamber: recovered +35% STR/AGI/VIT/END Stamina, but Gate miasma drained ${miasmaDamage} HP.`
  );
  log = restEntry.log;
  nextLogId = restEntry.nextLogId;

  if (playerHp <= 0) {
    status = 'defeat';
    events.push('defeat');
    const defeatEntry = appendLog(
      log,
      nextLogId,
      'enemy',
      `Succumbed to Gate miasma in Gate ${prevState.depth}. Emergency recall recovered ${Math.floor(prevState.goldCollected * 0.5)} Gold.`
    );
    log = defeatEntry.log;
    nextLogId = defeatEntry.nextLogId;
  }

  return {
    state: {
      ...prevState,
      playerHp,
      playerStamina: nextStamina,
      turnsElapsed: prevState.turnsElapsed + 1,
      status,
      log,
      nextLogId,
    },
    events,
  };
}

/**
 * Attempts an Exploration challenge in the current tile using one of the 4 equipped Exploration abilities.
 * Always requires and consumes the matching attribute's stamina bar — even when the attempt fails!
 */
export function attemptExplorationChallenge(
  prevState: DungeonRunState,
  challengeId: string,
  abilityId: string,
  rng: () => number = Math.random
): DungeonStepResult {
  if (prevState.status !== 'exploring' || prevState.activeCombatChallengeId !== null) {
    return { state: prevState, events: [] };
  }

  const currentTile = getCurrentTile(prevState);
  if (!currentTile) return { state: prevState, events: [] };

  const challenge = currentTile.challenges.find((c) => c.id === challengeId);
  if (!challenge || challenge.type !== 'exploration' || challenge.cleared) {
    return { state: prevState, events: [] };
  }

  const ability = prevState.equippedExplorationAbilities.find((a) => a.id === abilityId);
  if (!ability) return { state: prevState, events: [] };

  const statKey = ability.stat;
  const statAbbr = statKey.toUpperCase();
  const requiredCost = Math.max(1, ability.staminaCost);

  if (prevState.playerStamina[statKey] < requiredCost) {
    const entry = appendLog(
      prevState.log,
      prevState.nextLogId,
      'system',
      `Need ${requiredCost} ${statAbbr} Stamina for ${ability.name}. Rally with an END ability, Rest in Chamber, or drink a Stamina Potion.`
    );
    return {
      state: { ...prevState, log: entry.log, nextLogId: entry.nextLogId },
      events: [],
    };
  }

  const chance = estimateExplorationChance(prevState, challenge, ability);
  const roll = rng();
  const success = roll <= chance;
  const events: DungeonEventType[] = [];

  let playerHp = prevState.playerHp;
  // Unconditionally deduct matching attribute stamina BEFORE resolving success/failure
  const playerStamina = cloneStamina(prevState.playerStamina);
  playerStamina[statKey] = Math.max(0, playerStamina[statKey] - requiredCost);

  let goldCollected = prevState.goldCollected;
  let challengesCleared = prevState.challengesCleared;
  let log = prevState.log;
  let nextLogId = prevState.nextLogId;
  let status: DungeonRunStatus = prevState.status;

  const nextGrid = prevState.grid.map((row) =>
    row.map((cell) =>
      cell
        ? {
            ...cell,
            challenges: cell.challenges.map((c) => ({ ...c })),
          }
        : null
    )
  );

  if (success) {
    const bonusGold = ability.bonusGoldOnSuccess
      ? Math.round(ability.bonusGoldOnSuccess * (1 + (prevState.depth - 1) * 0.14))
      : 0;
    const totalGold = challenge.goldReward + bonusGold;
    goldCollected += totalGold;
    challengesCleared += 1;
    events.push('gold');

    const tileRef = nextGrid[prevState.playerPos.y][prevState.playerPos.x]!;
    const chRef = tileRef.challenges.find((c) => c.id === challengeId)!;
    chRef.cleared = true;
    tileRef.clearedForTravel = true;

    const perks: string[] = [`+${totalGold}g`, `-${requiredCost} ${statAbbr} STA`];
    if (ability.healPercentOnSuccess) {
      const heal = Math.max(4, Math.round(prevState.playerMaxHp * ability.healPercentOnSuccess));
      const before = playerHp;
      playerHp = Math.min(prevState.playerMaxHp, playerHp + heal);
      if (playerHp > before) perks.push(`+${playerHp - before} HP`);
    }
    if (ability.staminaGainOnSuccess) {
      const gain = ability.staminaGainOnSuccess;
      for (const rallyStat of ['str', 'agi', 'vit'] as AbilityStat[]) {
        playerStamina[rallyStat] = Math.min(
          prevState.playerMaxStamina[rallyStat],
          playerStamina[rallyStat] + gain
        );
      }
      perks.push(`+${gain} STR/AGI/VIT STA`);
    }
    if (ability.revealBonus) {
      // Reveal 1 random unrevealed room tile on the dungeon map
      const unrevealed: DungeonTileNode[] = [];
      for (const row of nextGrid) {
        for (const cell of row) {
          if (cell && !cell.revealed) unrevealed.push(cell);
        }
      }
      if (unrevealed.length > 0) {
        const scout = pickRandom(unrevealed, rng);
        scout.revealed = true;
        perks.push(`Scouted ${scout.name}`);
      }
    }

    const entry = appendLog(
      log,
      nextLogId,
      'loot',
      `${ability.name} (${statAbbr}) cleared "${challenge.title}" · ${perks.join(' · ')}.`
    );
    log = entry.log;
    nextLogId = entry.nextLogId;
  } else {
    const vitMitigation = prevState.stats.defense * 0.45 + prevState.stats.effectiveStats.vit * 0.25;
    const damage = Math.max(2, Math.round(challenge.hazardDamage - vitMitigation));
    playerHp = Math.max(0, playerHp - damage);
    events.push('hurt');

    const entry = appendLog(
      log,
      nextLogId,
      'enemy',
      `${ability.name} fell short against "${challenge.title}" — spent ${requiredCost} ${statAbbr} STA and took ${damage} hazard damage.`
    );
    log = entry.log;
    nextLogId = entry.nextLogId;

    if (playerHp <= 0) {
      status = 'defeat';
      events.push('defeat');
      const defeatEntry = appendLog(
        log,
        nextLogId,
        'enemy',
        `Fallen inside Gate ${prevState.depth}. Emergency recall recovered ${Math.floor(goldCollected * 0.5)} Gold.`
      );
      log = defeatEntry.log;
      nextLogId = defeatEntry.nextLogId;
    }
  }

  return {
    state: {
      ...prevState,
      grid: nextGrid,
      playerHp,
      playerStamina,
      goldCollected,
      challengesCleared,
      turnsElapsed: prevState.turnsElapsed + 1,
      status,
      log,
      nextLogId,
    },
    events,
  };
}

/**
 * Initiates turn-based combat against a monster challenge inside the current tile.
 */
export function startTileCombat(
  prevState: DungeonRunState,
  challengeId: string
): DungeonStepResult {
  if (prevState.status !== 'exploring' || prevState.activeCombatChallengeId !== null) {
    return { state: prevState, events: [] };
  }
  const tile = getCurrentTile(prevState);
  if (!tile) return { state: prevState, events: [] };

  const challenge = tile.challenges.find((c) => c.id === challengeId);
  if (!challenge || challenge.type !== 'combat' || challenge.cleared || !challenge.monster) {
    return { state: prevState, events: [] };
  }

  const entry = appendLog(
    prevState.log,
    prevState.nextLogId,
    'enemy',
    `Turn-based battle started against ${challenge.monster.name} (${challenge.monster.hp} HP)!`
  );

  return {
    state: {
      ...prevState,
      activeCombatChallengeId: challenge.id,
      combatTurnNumber: 1,
      log: entry.log,
      nextLogId: entry.nextLogId,
    },
    events: ['step'],
  };
}

function resolveEnemyCounterTurn(params: {
  monster: DungeonMonster;
  prevState: DungeonRunState;
  playerHp: number;
  goldCollected: number;
  damageReduction: number;
  dodgeBonus: number;
  weakenEnemyPercent: number;
  rng: () => number;
  log: DungeonLogEntry[];
  nextLogId: number;
  events: DungeonEventType[];
}): {
  playerHp: number;
  status: DungeonRunStatus;
  activeCombatChallengeId: string | null;
  log: DungeonLogEntry[];
  nextLogId: number;
} {
  const { monster, prevState, rng, events } = params;
  let { playerHp, log, nextLogId } = params;
  let status: DungeonRunStatus = prevState.status;
  let activeCombatChallengeId: string | null = prevState.activeCombatChallengeId;

  monster.turnCounter += 1;
  if (monster.isBoss && !monster.charging && monster.turnCounter % 3 === 0) {
    monster.charging = true;
    const chargeEntry = appendLog(
      log,
      nextLogId,
      'enemy',
      `${monster.name} gathers dark mana for a devastating strike next turn! Use a VIT guard, AGI dodge, or Catch Breath.`
    );
    log = chargeEntry.log;
    nextLogId = chargeEntry.nextLogId;
  } else {
    const dodgeChance = Math.min(0.68, prevState.stats.dodgeChance + params.dodgeBonus);
    if (!monster.charging && rng() < dodgeChance) {
      const dodgeEntry = appendLog(
        log,
        nextLogId,
        'player',
        `Evaded ${monster.name}'s counterattack!`
      );
      log = dodgeEntry.log;
      nextLogId = dodgeEntry.nextLogId;
    } else {
      const wasCharging = monster.charging;
      monster.charging = false;
      const weakenMul = 1 - params.weakenEnemyPercent;
      const rawAtk = (wasCharging ? monster.attack * 1.65 : monster.attack) * weakenMul;
      const mitigated = Math.max(1, Math.round(rawAtk - prevState.stats.defense * 0.72));
      const reductionMul = 1 - params.damageReduction;
      const finalDamage = Math.max(1, Math.round(mitigated * reductionMul));

      playerHp = Math.max(0, playerHp - finalDamage);
      events.push('hurt');

      const enemyEntry = appendLog(
        log,
        nextLogId,
        'enemy',
        `${monster.name} ${wasCharging ? 'unleashes a crushing blow' : 'strikes'} for ${finalDamage} dmg${params.damageReduction > 0 ? ' (braced)' : ''}.`
      );
      log = enemyEntry.log;
      nextLogId = enemyEntry.nextLogId;

      if (playerHp <= 0) {
        status = 'defeat';
        activeCombatChallengeId = null;
        events.push('defeat');
        const defeatEntry = appendLog(
          log,
          nextLogId,
          'enemy',
          `Fallen inside Gate ${prevState.depth}. Emergency recall recovered ${Math.floor(params.goldCollected * 0.5)} Gold.`
        );
        log = defeatEntry.log;
        nextLogId = defeatEntry.nextLogId;
      }
    }
  }

  return { playerHp, status, activeCombatChallengeId, log, nextLogId };
}

/**
 * Executes one player turn + enemy counter-turn in active tile combat using 1 of the 4
 * equipped stat-linked Combat abilities (STR, AGI, VIT, END), spending that attribute's stamina bar
 * and applying Fresh (+12% power) or Fatigued (-15% power) momentum.
 */
export function executeCombatAbilityTurn(
  prevState: DungeonRunState,
  abilityId: string,
  rng: () => number = Math.random
): DungeonStepResult {
  if (prevState.status !== 'exploring' || !prevState.activeCombatChallengeId) {
    return { state: prevState, events: [] };
  }

  const activeChallenge = getActiveCombatChallenge(prevState);
  if (!activeChallenge || !activeChallenge.monster || activeChallenge.cleared) {
    return { state: prevState, events: [] };
  }

  const ability = prevState.equippedCombatAbilities.find((a) => a.id === abilityId);
  if (!ability) return { state: prevState, events: [] };

  const statKey = ability.stat;
  const statAbbr = statKey.toUpperCase();
  const cost = Math.max(0, ability.staminaCost);

  if (prevState.playerStamina[statKey] < cost) {
    const entry = appendLog(
      prevState.log,
      prevState.nextLogId,
      'system',
      `Need ${cost} ${statAbbr} Stamina for ${ability.name}. Use Catch Breath, an Endurance ability, or a Stamina Potion.`
    );
    return {
      state: { ...prevState, log: entry.log, nextLogId: entry.nextLogId },
      events: [],
    };
  }

  const staminaState = getAttributeStaminaState(
    prevState.playerStamina[statKey],
    prevState.playerMaxStamina[statKey]
  );
  const staminaPowerMul =
    staminaState === 'fresh' ? 1.12 : staminaState === 'fatigued' ? 0.85 : 1.0;

  const events: DungeonEventType[] = [];
  let playerHp = prevState.playerHp;
  const playerStamina = cloneStamina(prevState.playerStamina);
  playerStamina[statKey] = Math.max(0, playerStamina[statKey] - cost);

  let goldCollected = prevState.goldCollected;
  let monstersSlain = prevState.monstersSlain;
  let challengesCleared = prevState.challengesCleared;
  let log = prevState.log;
  let nextLogId = prevState.nextLogId;
  let status: DungeonRunStatus = prevState.status;
  let activeCombatChallengeId: string | null = prevState.activeCombatChallengeId;

  const nextGrid = prevState.grid.map((row) =>
    row.map((cell) =>
      cell
        ? {
            ...cell,
            challenges: cell.challenges.map((c) => ({
              ...c,
              monster: c.monster ? { ...c.monster } : undefined,
            })),
          }
        : null
    )
  );
  const tileRef = nextGrid[prevState.playerPos.y][prevState.playerPos.x]!;
  const challengeRef = tileRef.challenges.find((c) => c.id === activeChallenge.id)!;
  const monster = challengeRef.monster!;

  // 1) Player Turn: Ability scales directly with effectiveStats[ability.stat] + gear attack + stamina momentum
  const statVal = prevState.stats.effectiveStats[statKey];
  const basePower = prevState.stats.attack * 0.62 + statVal * 1.38;
  const dmgMult = (ability.damageMultiplier ?? 1.0) * staminaPowerMul;
  const pierce = ability.armorPierce ?? 0;
  const effectiveEnemyDef = monster.defense * (1 - pierce) * 0.62;
  const critChance = Math.min(0.85, prevState.stats.critChance + (ability.critBonus ?? 0));
  const isCrit = rng() < critChance;

  const damage = Math.max(
    1,
    Math.round((basePower * dmgMult - effectiveEnemyDef) * (isCrit ? 1.65 : 1.0))
  );

  monster.hp = Math.max(0, monster.hp - damage);
  events.push(isCrit ? 'crit' : ability.damageReduction ? 'guard' : 'hit');

  // Apply immediate self-effects (heal / END rallying STR, AGI, VIT stamina)
  const effectNotes: string[] = [];
  if (staminaState === 'fresh') effectNotes.push('Fresh +12%');
  if (staminaState === 'fatigued') effectNotes.push('Fatigued -15%');

  if (ability.healPercent) {
    const vitScale = 1 + prevState.stats.effectiveStats.vit * 0.006;
    const healAmt = Math.max(4, Math.round(prevState.playerMaxHp * ability.healPercent * vitScale));
    const before = playerHp;
    playerHp = Math.min(prevState.playerMaxHp, playerHp + healAmt);
    if (playerHp > before) effectNotes.push(`+${playerHp - before} HP`);
  }
  if (ability.staminaRestore) {
    const endBonus = Math.floor(prevState.stats.effectiveStats.end * 0.15);
    const stamAmt = ability.staminaRestore + endBonus;
    for (const rallyStat of ['str', 'agi', 'vit'] as AbilityStat[]) {
      playerStamina[rallyStat] = Math.min(
        prevState.playerMaxStamina[rallyStat],
        playerStamina[rallyStat] + stamAmt
      );
    }
    effectNotes.push(`+${stamAmt} STR/AGI/VIT STA`);
  }

  // Check if enemy defeated
  if (monster.hp <= 0) {
    challengeRef.cleared = true;
    tileRef.clearedForTravel = true;
    activeCombatChallengeId = null;
    goldCollected += monster.goldDrop;
    monstersSlain += 1;
    challengesCleared += 1;
    events.push('gold');

    const killEntry = appendLog(
      log,
      nextLogId,
      'loot',
      `${ability.name} (${statAbbr}) defeated ${monster.name}${isCrit ? ' (CRIT!)' : ''} for ${damage} dmg · +${monster.goldDrop} Gold.`
    );
    log = killEntry.log;
    nextLogId = killEntry.nextLogId;

    if (monster.isBoss) {
      const clearBounty = Math.round(40 + prevState.depth * 24);
      goldCollected += clearBounty;
      status = 'victory';
      events.push('victory');
      const winEntry = appendLog(
        log,
        nextLogId,
        'system',
        `Gate ${prevState.depth} Conquered! Gate Clear Bounty: +${clearBounty} Gold.`
      );
      log = winEntry.log;
      nextLogId = winEntry.nextLogId;
    }

    return {
      state: {
        ...prevState,
        grid: nextGrid,
        playerHp,
        playerStamina,
        activeCombatChallengeId,
        combatTurnNumber: 0,
        goldCollected,
        monstersSlain,
        challengesCleared,
        turnsElapsed: prevState.turnsElapsed + 1,
        status,
        log,
        nextLogId,
      },
      events,
    };
  }

  const hitEntry = appendLog(
    log,
    nextLogId,
    'player',
    `${ability.name} (${statAbbr} -${cost} STA) hit ${monster.name}${isCrit ? ' (CRIT!)' : ''} for ${damage} dmg${effectNotes.length > 0 ? ` · ${effectNotes.join(', ')}` : ''}.`
  );
  log = hitEntry.log;
  nextLogId = hitEntry.nextLogId;

  // 2) Enemy Turn
  const counter = resolveEnemyCounterTurn({
    monster,
    prevState,
    playerHp,
    goldCollected,
    damageReduction: ability.damageReduction ?? 0,
    dodgeBonus: ability.dodgeBonus ?? 0,
    weakenEnemyPercent: ability.weakenEnemyPercent ?? 0,
    rng,
    log,
    nextLogId,
    events,
  });

  return {
    state: {
      ...prevState,
      grid: nextGrid,
      playerHp: counter.playerHp,
      playerStamina,
      activeCombatChallengeId: counter.activeCombatChallengeId,
      combatTurnNumber: prevState.combatTurnNumber + 1,
      goldCollected,
      monstersSlain,
      challengesCleared,
      turnsElapsed: prevState.turnsElapsed + 1,
      status: counter.status,
      log: counter.log,
      nextLogId: counter.nextLogId,
    },
    events,
  };
}

/**
 * Tactical 0-stamina combat turn: skips attacking to brace (+20% damage reduction)
 * and recover 35% (+ END bonus) across all 4 attribute stamina bars.
 */
export function executeCombatCatchBreath(
  prevState: DungeonRunState,
  rng: () => number = Math.random
): DungeonStepResult {
  if (prevState.status !== 'exploring' || !prevState.activeCombatChallengeId) {
    return { state: prevState, events: [] };
  }

  const activeChallenge = getActiveCombatChallenge(prevState);
  if (!activeChallenge || !activeChallenge.monster || activeChallenge.cleared) {
    return { state: prevState, events: [] };
  }

  const events: DungeonEventType[] = ['guard'];
  const playerStamina = cloneStamina(prevState.playerStamina);
  const endBonus = Math.floor(prevState.stats.effectiveStats.end * 0.2);

  for (const key of STAT_KEYS) {
    const gain = Math.max(10, Math.round(prevState.playerMaxStamina[key] * 0.35) + endBonus);
    playerStamina[key] = Math.min(prevState.playerMaxStamina[key], playerStamina[key] + gain);
  }

  const nextGrid = prevState.grid.map((row) =>
    row.map((cell) =>
      cell
        ? {
            ...cell,
            challenges: cell.challenges.map((c) => ({
              ...c,
              monster: c.monster ? { ...c.monster } : undefined,
            })),
          }
        : null
    )
  );
  const tileRef = nextGrid[prevState.playerPos.y][prevState.playerPos.x]!;
  const challengeRef = tileRef.challenges.find((c) => c.id === activeChallenge.id)!;
  const monster = challengeRef.monster!;

  const braceEntry = appendLog(
    prevState.log,
    prevState.nextLogId,
    'heal',
    'Caught breath & braced (-20% incoming dmg): recovered +35% STR/AGI/VIT/END Stamina.'
  );

  const counter = resolveEnemyCounterTurn({
    monster,
    prevState,
    playerHp: prevState.playerHp,
    goldCollected: prevState.goldCollected,
    damageReduction: 0.2,
    dodgeBonus: 0,
    weakenEnemyPercent: 0,
    rng,
    log: braceEntry.log,
    nextLogId: braceEntry.nextLogId,
    events,
  });

  return {
    state: {
      ...prevState,
      grid: nextGrid,
      playerHp: counter.playerHp,
      playerStamina,
      activeCombatChallengeId: counter.activeCombatChallengeId,
      combatTurnNumber: prevState.combatTurnNumber + 1,
      turnsElapsed: prevState.turnsElapsed + 1,
      status: counter.status,
      log: counter.log,
      nextLogId: counter.nextLogId,
    },
    events,
  };
}

export function useDungeonPotion(
  prevState: DungeonRunState,
  kind: 'health' | 'greater_health' | 'stamina'
): DungeonStepResult {
  if (prevState.status !== 'exploring') {
    return { state: prevState, events: [] };
  }

  if (kind === 'health') {
    if (prevState.healthPotions <= 0 || prevState.playerHp >= prevState.playerMaxHp) {
      return { state: prevState, events: [] };
    }
    const heal = Math.max(15, Math.round(prevState.playerMaxHp * 0.45));
    const nextHp = Math.min(prevState.playerMaxHp, prevState.playerHp + heal);
    const entry = appendLog(
      prevState.log,
      prevState.nextLogId,
      'heal',
      `Drank Health Potion (+${nextHp - prevState.playerHp} HP).`
    );
    return {
      state: {
        ...prevState,
        playerHp: nextHp,
        healthPotions: prevState.healthPotions - 1,
        log: entry.log,
        nextLogId: entry.nextLogId,
      },
      events: ['potion'],
    };
  }

  if (kind === 'greater_health') {
    if (prevState.greaterHealthPotions <= 0 || prevState.playerHp >= prevState.playerMaxHp) {
      return { state: prevState, events: [] };
    }
    const heal = Math.max(30, Math.round(prevState.playerMaxHp * 0.85));
    const nextHp = Math.min(prevState.playerMaxHp, prevState.playerHp + heal);
    const entry = appendLog(
      prevState.log,
      prevState.nextLogId,
      'heal',
      `Drank Greater Health Elixir (+${nextHp - prevState.playerHp} HP).`
    );
    return {
      state: {
        ...prevState,
        playerHp: nextHp,
        greaterHealthPotions: prevState.greaterHealthPotions - 1,
        log: entry.log,
        nextLogId: entry.nextLogId,
      },
      events: ['potion'],
    };
  }

  if (
    prevState.staminaPotions <= 0 ||
    !isAnyStaminaBelowMax(prevState.playerStamina, prevState.playerMaxStamina)
  ) {
    return { state: prevState, events: [] };
  }

  const nextStamina = cloneStamina(prevState.playerStamina);
  for (const key of STAT_KEYS) {
    const restore = Math.max(16, Math.round(prevState.playerMaxStamina[key] * 0.6));
    nextStamina[key] = Math.min(prevState.playerMaxStamina[key], nextStamina[key] + restore);
  }

  const entry = appendLog(
    prevState.log,
    prevState.nextLogId,
    'heal',
    'Drank Stamina Potion (+60% STR, AGI, VIT & END Stamina).'
  );
  return {
    state: {
      ...prevState,
      playerStamina: nextStamina,
      staminaPotions: prevState.staminaPotions - 1,
      log: entry.log,
      nextLogId: entry.nextLogId,
    },
    events: ['potion'],
  };
}

/**
 * Merges a completed or failed dungeon run's Gold, potions used, and highest gate cleared
 * into persistent DungeonProgress (NEVER grants XP or levels!).
 */
export function applyDungeonRunOutcome(
  current: DungeonProgress,
  run: DungeonRunState,
  todayDateKey: string = getTodayDateKey()
): DungeonProgress {
  const earnedGold =
    run.status === 'victory' ? run.goldCollected : Math.floor(run.goldCollected * 0.5);

  return {
    ...current,
    gold: Math.min(100_000_000, current.gold + earnedGold),
    highestGateCleared:
      run.status === 'victory'
        ? Math.max(current.highestGateCleared, run.depth)
        : current.highestGateCleared,
    totalMonstersSlain: current.totalMonstersSlain + run.monstersSlain,
    totalRuns: current.totalRuns + 1,
    healthPotions: run.healthPotions,
    greaterHealthPotions: run.greaterHealthPotions,
    staminaPotions: run.staminaPotions,
    currentHp: Math.max(0, Math.round(run.playerHp)),
    currentStamina: cloneStamina(run.playerStamina),
    lastVitalsRegenDate: todayDateKey,
  };
}

/**
 * Purchases a consumable or basic gear item from the in-game Store using Dungeon Gold.
 */
export function purchaseDungeonShopItem(
  current: DungeonProgress,
  itemId: string
): { next: DungeonProgress; message: string } | { error: string } {
  const item = SHOP_ITEM_BY_ID[itemId];
  if (!item) return { error: 'Unknown store item.' };
  if (current.gold < item.cost) {
    return { error: `Not enough Gold (need ${item.cost}g).` };
  }

  if (item.category === 'consumable') {
    const next = { ...current, gold: current.gold - item.cost };
    if (item.id === 'potion_health') {
      next.healthPotions = Math.min(999, next.healthPotions + 1);
    } else if (item.id === 'potion_greater_health') {
      next.greaterHealthPotions = Math.min(999, next.greaterHealthPotions + 1);
    } else if (item.id === 'potion_stamina') {
      next.staminaPotions = Math.min(999, next.staminaPotions + 1);
    }
    return { next, message: `Purchased ${item.name}.` };
  }

  if (current.ownedShopItemIds.includes(item.id)) {
    return { error: 'You already own this equipment.' };
  }

  const next: DungeonProgress = {
    ...current,
    gold: current.gold - item.cost,
    ownedShopItemIds: [...current.ownedShopItemIds, item.id],
  };

  if (item.category === 'weapon') {
    next.equippedShopWeaponId = item.id;
  } else if (item.category === 'armor') {
    next.equippedShopArmorId = item.id;
  } else if (item.category === 'accessory') {
    next.equippedAccessoryId = item.id;
  }

  return { next, message: `Purchased and equipped ${item.name}.` };
}

export function equipOwnedShopItem(
  current: DungeonProgress,
  itemId: string
): DungeonProgress {
  const item = SHOP_ITEM_BY_ID[itemId];
  if (!item || !current.ownedShopItemIds.includes(itemId)) return current;
  if (item.category === 'weapon') {
    return { ...current, equippedShopWeaponId: itemId };
  }
  if (item.category === 'armor') {
    return { ...current, equippedShopArmorId: itemId };
  }
  if (item.category === 'accessory') {
    return { ...current, equippedAccessoryId: itemId };
  }
  return current;
}

export type { AbilityCategory, AbilityStat, DungeonAbility };
