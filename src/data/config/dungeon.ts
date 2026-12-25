import type { DungeonShopItem, HunterRank } from '../../types/arise';

export const DUNGEON_SHOP_ITEMS: DungeonShopItem[] = [
  {
    id: 'potion_health',
    name: 'Health Potion',
    category: 'consumable',
    cost: 35,
    description: 'Restores 45% of your Max HP immediately during dungeon combat.',
    accentColor: '#F43F5E',
    effect: { healPercent: 0.45 },
  },
  {
    id: 'potion_greater_health',
    name: 'Greater Health Elixir',
    category: 'consumable',
    cost: 90,
    description: 'Concentrated crimson elixir that restores 85% of your Max HP.',
    accentColor: '#FB7185',
    effect: { healPercent: 0.85 },
  },
  {
    id: 'potion_stamina',
    name: 'Stamina Potion',
    category: 'consumable',
    cost: 30,
    description: 'Restores 60% of your Max Stamina so you can unleash Power Strikes.',
    accentColor: '#38BDF8',
    effect: { staminaPercent: 0.6 },
  },
  {
    id: 'shop_iron_dagger',
    name: "Hunter's Iron Dagger",
    category: 'weapon',
    cost: 85,
    description: 'Basic guild-issue iron blade. Reliable starter steel before quest weapons.',
    accentColor: '#94A3B8',
    statBonus: { str: 1, agi: 1 },
    effect: { attack: 4 },
  },
  {
    id: 'shop_steel_blade',
    name: 'Guild Steel Shortsword',
    category: 'weapon',
    cost: 220,
    description: 'Standard balanced steel sword sold at the Hunter Association store.',
    accentColor: '#CBD5E1',
    statBonus: { str: 2, agi: 1 },
    effect: { attack: 7 },
  },
  {
    id: 'shop_leather_vest',
    name: 'Reinforced Leather Vest',
    category: 'armor',
    cost: 95,
    description: 'Basic padded hunter armor offering modest protection in early Gates.',
    accentColor: '#94A3B8',
    statBonus: { vit: 1 },
    effect: { defense: 3, maxHp: 16 },
  },
  {
    id: 'shop_chain_hauberk',
    name: 'Guild Chain Hauberk',
    category: 'armor',
    cost: 240,
    description: 'Interlocking steel rings providing sturdy baseline defense.',
    accentColor: '#CBD5E1',
    statBonus: { vit: 2, end: 1 },
    effect: { defense: 5, maxHp: 30 },
  },
  {
    id: 'shop_vitality_ring',
    name: 'Novice Vitality Ring',
    category: 'accessory',
    cost: 150,
    description: 'Mana-etched silver ring that raises Vitality and Max HP inside Gates.',
    accentColor: '#34D399',
    statBonus: { vit: 2 },
    effect: { maxHp: 22, defense: 1 },
  },
  {
    id: 'shop_endurance_charm',
    name: "Runner's Stamina Charm",
    category: 'accessory',
    cost: 165,
    description: 'Featherweight pendant expanding Agility and Endurance inside Gates.',
    accentColor: '#22D3EE',
    statBonus: { end: 2, agi: 1 },
    effect: { maxStamina: 20, attack: 2 },
  },
];

export const SHOP_ITEM_BY_ID: Record<string, DungeonShopItem> = Object.fromEntries(
  DUNGEON_SHOP_ITEMS.map((item) => [item.id, item])
);

export interface GateTheme {
  minDepth: number;
  rank: HunterRank;
  realmName: string;
  accentHex: string;
  floorHex: string;
  wallHex: string;
  enemies: Array<{
    name: string;
    glyph: string;
    hpMul: number;
    atkMul: number;
    defMul: number;
    goldBase: number;
  }>;
  boss: {
    name: string;
    glyph: string;
    hpMul: number;
    atkMul: number;
    defMul: number;
    goldBase: number;
  };
}

export const GATE_THEMES: GateTheme[] = [
  {
    minDepth: 1,
    rank: 'E',
    realmName: 'Cobalt Subway Gate',
    accentHex: '#38BDF8',
    floorHex: '#0B162C',
    wallHex: '#172542',
    enemies: [
      { name: 'Gate Goblin', glyph: 'G', hpMul: 0.9, atkMul: 0.9, defMul: 0.85, goldBase: 14 },
      { name: 'Steel-Fanged Lycan', glyph: 'L', hpMul: 1.05, atkMul: 1.05, defMul: 0.95, goldBase: 18 },
      { name: 'Mana Rat', glyph: 'R', hpMul: 0.8, atkMul: 0.95, defMul: 0.8, goldBase: 12 },
    ],
    boss: {
      name: 'Blue Venom Kasaka',
      glyph: 'B',
      hpMul: 2.35,
      atkMul: 1.35,
      defMul: 1.25,
      goldBase: 65,
    },
  },
  {
    minDepth: 4,
    rank: 'D',
    realmName: 'Sunken Spider Den',
    accentHex: '#22D3EE',
    floorHex: '#0A192A',
    wallHex: '#152A44',
    enemies: [
      { name: 'Arachnid Stalker', glyph: 'S', hpMul: 1.0, atkMul: 1.1, defMul: 1.0, goldBase: 26 },
      { name: 'Stone Gargoyle', glyph: 'K', hpMul: 1.2, atkMul: 1.0, defMul: 1.25, goldBase: 30 },
      { name: 'Venom Centipede', glyph: 'C', hpMul: 0.95, atkMul: 1.2, defMul: 0.95, goldBase: 28 },
    ],
    boss: {
      name: 'Brood Matriarch Arachne',
      glyph: 'B',
      hpMul: 2.55,
      atkMul: 1.45,
      defMul: 1.35,
      goldBase: 115,
    },
  },
  {
    minDepth: 8,
    rank: 'C',
    realmName: 'Frozen Ice Elf Forest',
    accentHex: '#60A5FA',
    floorHex: '#0B1730',
    wallHex: '#1A2D54',
    enemies: [
      { name: 'Ice Bear', glyph: 'U', hpMul: 1.25, atkMul: 1.1, defMul: 1.15, goldBase: 44 },
      { name: 'Frost Elf Archer', glyph: 'E', hpMul: 0.95, atkMul: 1.25, defMul: 1.0, goldBase: 48 },
      { name: 'Glacier Wraith', glyph: 'W', hpMul: 1.05, atkMul: 1.2, defMul: 1.1, goldBase: 46 },
    ],
    boss: {
      name: 'Baruka, Frost Lord',
      glyph: 'B',
      hpMul: 2.75,
      atkMul: 1.55,
      defMul: 1.45,
      goldBase: 190,
    },
  },
  {
    minDepth: 12,
    rank: 'B',
    realmName: 'Crimson Knight Citadel',
    accentHex: '#818CF8',
    floorHex: '#11142D',
    wallHex: '#232754',
    enemies: [
      { name: 'Armored Sentinel', glyph: 'A', hpMul: 1.25, atkMul: 1.15, defMul: 1.35, goldBase: 68 },
      { name: 'Cursed Mage', glyph: 'M', hpMul: 0.95, atkMul: 1.35, defMul: 1.0, goldBase: 72 },
      { name: 'Gate Assassin', glyph: 'X', hpMul: 1.0, atkMul: 1.3, defMul: 1.05, goldBase: 70 },
    ],
    boss: {
      name: 'Blood-Red Commander Igris',
      glyph: 'B',
      hpMul: 3.0,
      atkMul: 1.65,
      defMul: 1.55,
      goldBase: 295,
    },
  },
  {
    minDepth: 17,
    rank: 'A',
    realmName: 'High Orc War Fortress',
    accentHex: '#A855F7',
    floorHex: '#14112B',
    wallHex: '#291F4F',
    enemies: [
      { name: 'High Orc Warrior', glyph: 'O', hpMul: 1.3, atkMul: 1.25, defMul: 1.25, goldBase: 105 },
      { name: 'Orc Blood Shaman', glyph: 'H', hpMul: 1.05, atkMul: 1.4, defMul: 1.1, goldBase: 112 },
      { name: 'Iron-Tusk Brute', glyph: 'T', hpMul: 1.4, atkMul: 1.3, defMul: 1.35, goldBase: 118 },
    ],
    boss: {
      name: 'Kargalgan, Fang Sovereign',
      glyph: 'B',
      hpMul: 3.25,
      atkMul: 1.75,
      defMul: 1.65,
      goldBase: 460,
    },
  },
  {
    minDepth: 23,
    rank: 'S',
    realmName: 'Jeju Abyssal Rift',
    accentHex: '#F43F5E',
    floorHex: '#190E22',
    wallHex: '#331A3D',
    enemies: [
      { name: 'Abyssal Ant Soldier', glyph: 'N', hpMul: 1.35, atkMul: 1.35, defMul: 1.35, goldBase: 165 },
      { name: 'Rift Naga Guard', glyph: 'V', hpMul: 1.3, atkMul: 1.4, defMul: 1.3, goldBase: 175 },
      { name: 'Void Stalker', glyph: 'Z', hpMul: 1.25, atkMul: 1.5, defMul: 1.25, goldBase: 185 },
    ],
    boss: {
      name: 'Ant King of the Abyss',
      glyph: 'B',
      hpMul: 3.6,
      atkMul: 1.9,
      defMul: 1.8,
      goldBase: 750,
    },
  },
];

export function getGateThemeForDepth(depth: number): GateTheme {
  let matched = GATE_THEMES[0];
  for (const theme of GATE_THEMES) {
    if (depth >= theme.minDepth) {
      matched = theme;
    }
  }
  return matched;
}
