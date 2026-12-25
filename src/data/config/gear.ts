import type { GearItem } from '../../types/arise';

export const GEAR_CATALOG: GearItem[] = [
  {
    id: 'armor_initiate_tunic',
    name: 'Initiate Training Tunic',
    slot: 'armor',
    unlockLevel: 1,
    rarity: 'common',
    description: 'Standard dark-weave athletic armor issued upon System awakening.',
    statBonus: { vit: 1 },
    accentColor: '#64748B',
  },
  {
    id: 'weapon_wooden_practice',
    name: 'Training Wraps',
    slot: 'weapon',
    unlockLevel: 1,
    rarity: 'common',
    description: 'Reinforced wrist wraps that stabilize every bodyweight rep.',
    statBonus: { str: 1 },
    accentColor: '#94A3B8',
  },
  {
    id: 'cloak_none',
    name: 'No Cloak',
    slot: 'cloak',
    unlockLevel: 1,
    rarity: 'common',
    description: 'Unencumbered mobility for clean form.',
    statBonus: {},
    accentColor: '#334155',
  },
  {
    id: 'title_awakened',
    name: 'Newly Awakened',
    slot: 'title',
    unlockLevel: 1,
    rarity: 'common',
    description: 'Accepted the System and began the daily training quest.',
    statBonus: {},
    accentColor: '#38BDF8',
  },
  {
    id: 'weapon_steel_fang',
    name: "Kasaka's Fang Dagger",
    slot: 'weapon',
    unlockLevel: 2,
    rarity: 'rare',
    description: 'Crisp azure-edged blade awarded at Level 2. Sharpens Strength and Agility inside Gates.',
    statBonus: { str: 3, agi: 2 },
    accentColor: '#38BDF8',
  },
  {
    id: 'weapon_quest_frostbite',
    name: "Striker's Frostbite Blade",
    slot: 'weapon',
    unlockLevel: 1,
    unlockWorkoutsRequired: 3,
    rarity: 'rare',
    description: 'Special forged frost blade unlocked by completing 3 Daily Exercise Quests.',
    statBonus: { str: 5, agi: 3 },
    accentColor: '#22D3EE',
  },
  {
    id: 'cloak_cobalt_mantle',
    name: 'Cobalt Gate Mantle',
    slot: 'cloak',
    unlockLevel: 3,
    rarity: 'rare',
    description: 'Lightweight luminous cloak woven to elevate Agility and Endurance across Gates.',
    statBonus: { agi: 3, end: 3 },
    accentColor: '#0EA5E9',
  },
  {
    id: 'armor_cobalt_plate',
    name: 'Vanguard Hunter Vest',
    slot: 'armor',
    unlockLevel: 4,
    rarity: 'rare',
    description: 'Reinforced slate-blue hunter armor boosting Vitality and Strength through steady discipline.',
    statBonus: { str: 2, vit: 5 },
    accentColor: '#0284C7',
  },
  {
    id: 'title_wolf_slayer',
    name: 'Iron Will',
    slot: 'title',
    unlockLevel: 5,
    rarity: 'epic',
    description: 'Recognized for unbroken resolve across early hunter ranks.',
    statBonus: { vit: 3, end: 3 },
    accentColor: '#22D3EE',
  },
  {
    id: 'armor_quest_gatebreaker',
    name: 'Gatebreaker Obsidian Mail',
    slot: 'armor',
    unlockLevel: 1,
    unlockWorkoutsRequired: 7,
    rarity: 'epic',
    description: 'Special dungeon-forged mail unlocked by completing 7 Daily Exercise Quests.',
    statBonus: { vit: 8, end: 5 },
    accentColor: '#3B82F6',
  },
  {
    id: 'weapon_knight_killer',
    name: 'Knight Killer Twinblades',
    slot: 'weapon',
    unlockLevel: 7,
    rarity: 'epic',
    description: 'High-impact armor-shredding twinblades unlocked at Level 7.',
    statBonus: { str: 9, agi: 5 },
    accentColor: '#60A5FA',
  },
  {
    id: 'armor_shadow_breastplate',
    name: 'Shadow Commander Armor',
    slot: 'armor',
    unlockLevel: 10,
    rarity: 'legendary',
    description: 'Obsidian-blue forged chestplate resonating with System energy.',
    statBonus: { str: 4, vit: 12, end: 6 },
    accentColor: '#818CF8',
  },
  {
    id: 'weapon_quest_demon_daggers',
    name: "Demon King's Dual Daggers",
    slot: 'weapon',
    unlockLevel: 1,
    unlockWorkoutsRequired: 15,
    rarity: 'legendary',
    description: 'Special twin relics unlocked by completing 15 Daily Exercise Quests.',
    statBonus: { str: 13, agi: 9 },
    accentColor: '#A855F7',
  },
  {
    id: 'cloak_sovereign_shroud',
    name: "Monarch's Sovereign Shroud",
    slot: 'cloak',
    unlockLevel: 14,
    rarity: 'monarch',
    description: 'Flowing astral mantle worn by elite high-rank hunters.',
    statBonus: { agi: 9, vit: 4, end: 9 },
    accentColor: '#A855F7',
  },
  {
    id: 'weapon_red_gate_relic',
    name: 'Red Gate Sovereign Blade',
    slot: 'weapon',
    unlockLevel: 1,
    specialQuestOnly: true,
    rarity: 'monarch',
    description: 'Rare relic forged exclusively for conquering a 1% Special Quest.',
    statBonus: { str: 15, agi: 9, vit: 6, end: 6 },
    accentColor: '#F43F5E',
  },
];

export const GEAR_BY_ID: Record<string, GearItem> = Object.fromEntries(
  GEAR_CATALOG.map((item) => [item.id, item])
);

export function getGearUnlockedAtLevel(level: number): GearItem[] {
  return GEAR_CATALOG.filter(
    (item) => !item.specialQuestOnly && !item.unlockWorkoutsRequired && item.unlockLevel === level
  );
}

export function getGearUnlockedByWorkouts(workoutsCompleted: number): GearItem[] {
  return GEAR_CATALOG.filter(
    (item) =>
      typeof item.unlockWorkoutsRequired === 'number' &&
      workoutsCompleted >= item.unlockWorkoutsRequired
  );
}
