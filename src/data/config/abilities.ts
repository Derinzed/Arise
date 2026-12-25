import type { HunterStats } from '../../types/arise';

export type AbilityCategory = 'exploration' | 'combat';
export type AbilityStat = keyof HunterStats; // 'str' | 'agi' | 'vit' | 'end'

export interface DungeonAbility {
  id: string;
  name: string;
  category: AbilityCategory;
  stat: AbilityStat;
  unlockLevel: number;
  staminaCost: number;
  description: string;
  // Exploration tuning
  checkPowerMultiplier?: number;
  bonusGoldOnSuccess?: number;
  healPercentOnSuccess?: number;
  staminaGainOnSuccess?: number;
  revealBonus?: boolean;
  // Combat tuning
  damageMultiplier?: number;
  armorPierce?: number; // 0..1
  critBonus?: number; // 0..1
  damageReduction?: number; // 0..1 for next incoming enemy hit
  dodgeBonus?: number; // 0..1 for next incoming enemy hit
  healPercent?: number; // 0..1 of max HP
  staminaRestore?: number;
  weakenEnemyPercent?: number; // 0..1 for 1 turn
}

export const STAT_LABELS: Record<AbilityStat, { abbr: string; name: string; colorClass: string }> = {
  str: { abbr: 'STR', name: 'Strength', colorClass: 'text-rose-300' },
  agi: { abbr: 'AGI', name: 'Agility', colorClass: 'text-cyan-300' },
  vit: { abbr: 'VIT', name: 'Vitality', colorClass: 'text-emerald-300' },
  end: { abbr: 'END', name: 'Endurance', colorClass: 'text-amber-300' },
};

export const EXPLORATION_ABILITIES: DungeonAbility[] = [
  // STR Exploration
  {
    id: 'exp_str_1',
    name: 'Force Breach',
    category: 'exploration',
    stat: 'str',
    unlockLevel: 1,
    staminaCost: 6,
    description: 'Shatter gate rubble and pry sealed chests using raw Strength.',
    checkPowerMultiplier: 1.0,
    bonusGoldOnSuccess: 4,
  },
  {
    id: 'exp_str_2',
    name: 'Titan Pry',
    category: 'exploration',
    stat: 'str',
    unlockLevel: 4,
    staminaCost: 10,
    description: 'Crush reinforced stone doors with enhanced Strength and salvage extra Gold.',
    checkPowerMultiplier: 1.25,
    bonusGoldOnSuccess: 16,
  },
  {
    id: 'exp_str_3',
    name: "Monarch's Crush",
    category: 'exploration',
    stat: 'str',
    unlockLevel: 9,
    staminaCost: 14,
    description: 'Demolish heavy obsidian obstructions with overwhelming Strength.',
    checkPowerMultiplier: 1.52,
    bonusGoldOnSuccess: 32,
  },

  // AGI Exploration
  {
    id: 'exp_agi_1',
    name: 'Shadow Step',
    category: 'exploration',
    stat: 'agi',
    unlockLevel: 1,
    staminaCost: 6,
    description: 'Weave past rune traps and dart across collapsing ledges with Agility.',
    checkPowerMultiplier: 1.0,
  },
  {
    id: 'exp_agi_2',
    name: 'Phantom Dash',
    category: 'exploration',
    stat: 'agi',
    unlockLevel: 5,
    staminaCost: 10,
    description: 'Slip through high-speed mana snares and scout nearby hidden rooms.',
    checkPowerMultiplier: 1.26,
    bonusGoldOnSuccess: 12,
    revealBonus: true,
  },
  {
    id: 'exp_agi_3',
    name: 'Flash Blink',
    category: 'exploration',
    stat: 'agi',
    unlockLevel: 10,
    staminaCost: 14,
    description: 'Phase cleanly past lethal Gate traps with elite Agility and treasure sense.',
    checkPowerMultiplier: 1.55,
    bonusGoldOnSuccess: 28,
    revealBonus: true,
  },

  // VIT Exploration
  {
    id: 'exp_vit_1',
    name: 'Iron Body',
    category: 'exploration',
    stat: 'vit',
    unlockLevel: 1,
    staminaCost: 6,
    description: 'Endure dungeon miasma and curse wards using Vitality, restoring slight HP.',
    checkPowerMultiplier: 1.0,
    healPercentOnSuccess: 0.08,
  },
  {
    id: 'exp_vit_2',
    name: 'Purifying Breath',
    category: 'exploration',
    stat: 'vit',
    unlockLevel: 4,
    staminaCost: 10,
    description: 'Neutralize dense poison fog with fortified Vitality and recover 15% HP.',
    checkPowerMultiplier: 1.25,
    healPercentOnSuccess: 0.15,
  },
  {
    id: 'exp_vit_3',
    name: 'Immortal Vessel',
    category: 'exploration',
    stat: 'vit',
    unlockLevel: 11,
    staminaCost: 14,
    description: 'Absorb abyssal hazards unscathed and restore 24% Max HP on success.',
    checkPowerMultiplier: 1.52,
    healPercentOnSuccess: 0.24,
  },

  // END Exploration
  {
    id: 'exp_end_1',
    name: 'Steady Pace',
    category: 'exploration',
    stat: 'end',
    unlockLevel: 1,
    staminaCost: 4,
    description: 'Push through mana currents and long corridor trials while recovering Stamina.',
    checkPowerMultiplier: 1.0,
    staminaGainOnSuccess: 14,
  },
  {
    id: 'exp_end_2',
    name: 'Relentless Stride',
    category: 'exploration',
    stat: 'end',
    unlockLevel: 6,
    staminaCost: 6,
    description: 'Outlast grueling Gate pressure zones with boosted Endurance and +22 Stamina.',
    checkPowerMultiplier: 1.26,
    staminaGainOnSuccess: 22,
  },
  {
    id: 'exp_end_3',
    name: 'Endless Marathon',
    category: 'exploration',
    stat: 'end',
    unlockLevel: 12,
    staminaCost: 8,
    description: 'Conquer extreme stamina trials effortlessly and surge +34 Stamina.',
    checkPowerMultiplier: 1.55,
    staminaGainOnSuccess: 34,
  },
];

export const COMBAT_ABILITIES: DungeonAbility[] = [
  // STR Combat
  {
    id: 'cmb_str_1',
    name: 'Heavy Slash',
    category: 'combat',
    stat: 'str',
    unlockLevel: 1,
    staminaCost: 0,
    description: 'Reliable Strength-scaled melee strike that restores +4 Stamina.',
    damageMultiplier: 1.0,
    armorPierce: 0.1,
    staminaRestore: 4,
  },
  {
    id: 'cmb_str_2',
    name: 'Mutilate',
    category: 'combat',
    stat: 'str',
    unlockLevel: 3,
    staminaCost: 14,
    description: 'Ferocious Strength cleave that pierces 35% of enemy armor.',
    damageMultiplier: 1.5,
    armorPierce: 0.35,
  },
  {
    id: 'cmb_str_3',
    name: "Ruler's Crush",
    category: 'combat',
    stat: 'str',
    unlockLevel: 8,
    staminaCost: 22,
    description: 'Colossal Strength impact dealing 2.1x damage with 50% armor pierce.',
    damageMultiplier: 2.1,
    armorPierce: 0.5,
  },

  // AGI Combat
  {
    id: 'cmb_agi_1',
    name: 'Quick Thrust',
    category: 'combat',
    stat: 'agi',
    unlockLevel: 1,
    staminaCost: 6,
    description: 'Precision Agility strike with +18% critical hit chance.',
    damageMultiplier: 0.98,
    critBonus: 0.18,
    dodgeBonus: 0.08,
  },
  {
    id: 'cmb_agi_2',
    name: 'Vital Strike',
    category: 'combat',
    stat: 'agi',
    unlockLevel: 5,
    staminaCost: 15,
    description: 'Twin Agility slashes with +30% crit chance and heightened evasion.',
    damageMultiplier: 1.38,
    critBonus: 0.3,
    dodgeBonus: 0.22,
  },
  {
    id: 'cmb_agi_3',
    name: 'Shadow Flurry',
    category: 'combat',
    stat: 'agi',
    unlockLevel: 10,
    staminaCost: 22,
    description: 'Blistering multi-hit Agility assault with +42% crit and +32% dodge.',
    damageMultiplier: 1.88,
    critBonus: 0.42,
    dodgeBonus: 0.32,
  },

  // VIT Combat
  {
    id: 'cmb_vit_1',
    name: 'Iron Guard',
    category: 'combat',
    stat: 'vit',
    unlockLevel: 1,
    staminaCost: 0,
    description: 'Brace with Vitality to halve incoming damage, bash the foe, and heal 7% HP.',
    damageMultiplier: 0.55,
    damageReduction: 0.5,
    healPercent: 0.07,
    staminaRestore: 6,
  },
  {
    id: 'cmb_vit_2',
    name: 'Bloodlust Drain',
    category: 'combat',
    stat: 'vit',
    unlockLevel: 4,
    staminaCost: 12,
    description: 'Vitality strike that absorbs 15% Max HP and softens incoming hits by 30%.',
    damageMultiplier: 1.12,
    damageReduction: 0.3,
    healPercent: 0.15,
  },
  {
    id: 'cmb_vit_3',
    name: 'Aegis Counter',
    category: 'combat',
    stat: 'vit',
    unlockLevel: 9,
    staminaCost: 20,
    description: 'Fortify for 60% damage reduction, heal 22% HP, and unleash a VIT shockwave.',
    damageMultiplier: 1.48,
    damageReduction: 0.6,
    healPercent: 0.22,
  },

  // END Combat
  {
    id: 'cmb_end_1',
    name: 'Second Wind',
    category: 'combat',
    stat: 'end',
    unlockLevel: 1,
    staminaCost: 0,
    description: 'Channel Endurance to strike lightly while recovering +22 Stamina.',
    damageMultiplier: 0.68,
    staminaRestore: 22,
  },
  {
    id: 'cmb_end_2',
    name: 'Relentless Barrage',
    category: 'combat',
    stat: 'end',
    unlockLevel: 6,
    staminaCost: 0,
    description: 'Sustained Endurance combo restoring +16 Stamina and weakening enemy ATK by 20%.',
    damageMultiplier: 1.24,
    staminaRestore: 16,
    weakenEnemyPercent: 0.2,
  },
  {
    id: 'cmb_end_3',
    name: "Monarch's Stamina",
    category: 'combat',
    stat: 'end',
    unlockLevel: 12,
    staminaCost: 0,
    description: 'Unstoppable Endurance surge dealing 1.72x damage, +28 Stamina, and -30% enemy ATK.',
    damageMultiplier: 1.72,
    staminaRestore: 28,
    weakenEnemyPercent: 0.3,
  },
];

export const ALL_DUNGEON_ABILITIES: DungeonAbility[] = [
  ...EXPLORATION_ABILITIES,
  ...COMBAT_ABILITIES,
];

export const ABILITY_BY_ID: Record<string, DungeonAbility> = Object.fromEntries(
  ALL_DUNGEON_ABILITIES.map((ab) => [ab.id, ab])
);

export const DEFAULT_EQUIPPED_EXPLORATION_IDS: string[] = [
  'exp_str_1',
  'exp_agi_1',
  'exp_vit_1',
  'exp_end_1',
];

export const DEFAULT_EQUIPPED_COMBAT_IDS: string[] = [
  'cmb_str_1',
  'cmb_agi_1',
  'cmb_vit_1',
  'cmb_end_1',
];

export function getUnlockedAbilities(level: number, category: AbilityCategory): DungeonAbility[] {
  const list = category === 'exploration' ? EXPLORATION_ABILITIES : COMBAT_ABILITIES;
  return list.filter((ab) => level >= ab.unlockLevel);
}

/**
 * Resolves the player's 4 equipped abilities for a category (guaranteed 4 valid unlocked abilities,
 * 1 per stat STR/AGI/VIT/END).
 */
export function resolveEquippedAbilities(
  level: number,
  category: AbilityCategory,
  equippedIds?: string[]
): DungeonAbility[] {
  const defaults =
    category === 'exploration' ? DEFAULT_EQUIPPED_EXPLORATION_IDS : DEFAULT_EQUIPPED_COMBAT_IDS;
  const statsOrder: AbilityStat[] = ['str', 'agi', 'vit', 'end'];

  return statsOrder.map((stat, idx) => {
    const candidate = (equippedIds ?? [])
      .map((id) => ABILITY_BY_ID[id])
      .find((ab) => ab && ab.category === category && ab.stat === stat && level >= ab.unlockLevel);
    return candidate ?? ABILITY_BY_ID[defaults[idx]];
  });
}
