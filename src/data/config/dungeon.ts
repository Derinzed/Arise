import type { DungeonShopItem, DungeonThemeId, HunterRank } from '../../types/arise';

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
    description: 'Restores 60% of all 4 attribute Stamina bars (STR, AGI, VIT, END) inside Gates.',
    accentColor: '#38BDF8',
    effect: { staminaPercent: 0.6 },
  },
  {
    id: 'shop_iron_dagger',
    name: "Hunter's Iron Dagger",
    category: 'weapon',
    cost: 85,
    description: 'Basic guild-issue iron blade. Boosts Strength and Agility before quest weapons.',
    accentColor: '#94A3B8',
    statBonus: { str: 2, agi: 1 },
  },
  {
    id: 'shop_steel_blade',
    name: 'Guild Steel Shortsword',
    category: 'weapon',
    cost: 220,
    description: 'Balanced association steel blade reinforcing Strength and Agility.',
    accentColor: '#CBD5E1',
    statBonus: { str: 4, agi: 2 },
  },
  {
    id: 'shop_leather_vest',
    name: 'Reinforced Leather Vest',
    category: 'armor',
    cost: 95,
    description: 'Padded hunter armor bolstering Vitality and Endurance in early Gates.',
    accentColor: '#94A3B8',
    statBonus: { vit: 2, end: 1 },
  },
  {
    id: 'shop_chain_hauberk',
    name: 'Guild Chain Hauberk',
    category: 'armor',
    cost: 240,
    description: 'Interlocking steel rings providing sturdy Vitality and Endurance.',
    accentColor: '#CBD5E1',
    statBonus: { vit: 4, end: 2 },
  },
  {
    id: 'shop_vitality_ring',
    name: 'Novice Vitality Ring',
    category: 'accessory',
    cost: 150,
    description: 'Mana-etched silver ring that directly increases Vitality inside Gates.',
    accentColor: '#34D399',
    statBonus: { vit: 4 },
  },
  {
    id: 'shop_endurance_charm',
    name: "Runner's Stamina Charm",
    category: 'accessory',
    cost: 165,
    description: 'Featherweight pendant expanding Agility and Endurance inside Gates.',
    accentColor: '#22D3EE',
    statBonus: { agi: 2, end: 3 },
  },
];

export const SHOP_ITEM_BY_ID: Record<string, DungeonShopItem> = Object.fromEntries(
  DUNGEON_SHOP_ITEMS.map((item) => [item.id, item])
);

export interface GateTheme {
  id: DungeonThemeId;
  minDepth: number;
  rank: HunterRank;
  realmName: string;
  accentHex: string;
  floorHex: string;
  wallHex: string;
  stoneHex: string;
  corridorHex: string;
  torchHex: string;
  fogHex: string;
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
    id: 'subway',
    minDepth: 1,
    rank: 'E',
    realmName: 'Cobalt Subway Gate',
    accentHex: '#38BDF8',
    floorHex: '#0B162C',
    wallHex: '#172542',
    stoneHex: '#1E3153',
    corridorHex: '#132441',
    torchHex: '#38BDF8',
    fogHex: '#060C19',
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
    id: 'spider',
    minDepth: 4,
    rank: 'D',
    realmName: 'Sunken Spider Den',
    accentHex: '#22D3EE',
    floorHex: '#0A192A',
    wallHex: '#152A44',
    stoneHex: '#18384E',
    corridorHex: '#0E2436',
    torchHex: '#2DD4BF',
    fogHex: '#050E18',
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
    id: 'frost',
    minDepth: 8,
    rank: 'C',
    realmName: 'Frozen Ice Elf Forest',
    accentHex: '#60A5FA',
    floorHex: '#0B1730',
    wallHex: '#1A2D54',
    stoneHex: '#233D6E',
    corridorHex: '#13264B',
    torchHex: '#93C5FD',
    fogHex: '#070E20',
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
    id: 'citadel',
    minDepth: 12,
    rank: 'B',
    realmName: 'Crimson Knight Citadel',
    accentHex: '#FB7185',
    floorHex: '#171124',
    wallHex: '#2C1B3A',
    stoneHex: '#3A2347',
    corridorHex: '#231630',
    torchHex: '#F43F5E',
    fogHex: '#0D0917',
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
    id: 'fortress',
    minDepth: 17,
    rank: 'A',
    realmName: 'High Orc War Fortress',
    accentHex: '#F97316',
    floorHex: '#1A1214',
    wallHex: '#361E1C',
    stoneHex: '#462621',
    corridorHex: '#2B1816',
    torchHex: '#FB923C',
    fogHex: '#110A0B',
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
    id: 'abyss',
    minDepth: 23,
    rank: 'S',
    realmName: 'Jeju Abyssal Rift',
    accentHex: '#C084FC',
    floorHex: '#150C22',
    wallHex: '#2D1644',
    stoneHex: '#3B1E59',
    corridorHex: '#211134',
    torchHex: '#E879F9',
    fogHex: '#0B0514',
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

interface FantasyBossNamePool {
  names: string[];
  epithets: string[];
}

export const FANTASY_BOSS_NAME_POOLS: Record<DungeonThemeId, FantasyBossNamePool> = {
  subway: {
    names: [
      'Kasaka',
      'Vaelor',
      'Ophidion',
      'Slytharis',
      'Kraxen',
      'Nyxor',
      'Malakor',
      'Viperis',
      'Zephira',
      'Drakcoil',
    ],
    epithets: [
      'the Azure Fang',
      'the Blue Venom',
      'the Cobalt Wyrm',
      'the Hollow Serpent',
      'the Rift-Born Coil',
      'the Toxic Sovereign',
      'of the Sunken Rail',
      'the Abyssal Maw',
    ],
  },
  spider: {
    names: [
      'Arachne',
      'Velkrix',
      'Mireth',
      'Klythra',
      'Chitinor',
      'Nethera',
      'Vexara',
      'Skittera',
      'Sylphira',
      'Orachnis',
    ],
    epithets: [
      'the Brood Matriarch',
      'the Silk Weaver',
      'the Chitin Empress',
      'of the Obsidian Web',
      'the Eight-Eyed Queen',
      'the Gloom Spinner',
      'the Venom Weaver',
      'the Cavern Sovereign',
    ],
  },
  frost: {
    names: [
      'Baruka',
      'Aelindra',
      'Glacius',
      'Faelor',
      'Sylvaris',
      'Kryos',
      'Vespera',
      'Thalor',
      'Borealis',
      'Rimefang',
    ],
    epithets: [
      'the Frostbound Lord',
      'the Winter Sovereign',
      'of the Glacial Spire',
      'the Hoarfrost Blade',
      'the Frozen Crown',
      'the Blizzard Wraith',
      'the Pale Monarch',
      'the Ice-Born Regent',
    ],
  },
  citadel: {
    names: [
      'Igris',
      'Valerius',
      'Seraphina',
      'Draven',
      'Mordekai',
      'Aurelius',
      'Caelum',
      'Valkor',
      'Kaelen',
      'Cassian',
    ],
    epithets: [
      'the Blood-Red Commander',
      'the Crimson Warden',
      'of the Iron Oath',
      'the Scarlet Sentinel',
      'the Ashen Paladin',
      'the Throne Guardian',
      'the Dread Templar',
      'the Sanguine Blade',
    ],
  },
  fortress: {
    names: [
      'Kargalgan',
      'Grommash',
      'Balgor',
      'Ragnok',
      'Vorgath',
      'Kragmor',
      'Urzak',
      'Drogath',
      'Skargrim',
      'Tuskarr',
    ],
    epithets: [
      'the Fang Sovereign',
      'the Cinder Warlord',
      'of the Molten Forge',
      'the Iron-Tusk Tyrant',
      'the Blood Shaman',
      'the Caldera Chief',
      'the Ashbreaker',
      'the Flame Reaver',
    ],
  },
  abyss: {
    names: [
      'Beru',
      'Azathor',
      'Xylarion',
      'Nyxarion',
      'Vorith',
      'Malvorith',
      'Zephyroth',
      'Umbrion',
      'Kaelith',
      'Onyxia',
    ],
    epithets: [
      'the Abyssal King',
      'the Void Sovereign',
      'of the Starless Rift',
      'the Eclipse Monarch',
      'the Rift Devourer',
      'the Shadow Regent',
      'the Astral Scourge',
      'the Outer Apex',
    ],
  },
};

function nextBossHash(state: number): number {
  let t = (state + 0x6d2b79f5) >>> 0;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return (t ^ (t >>> 14)) >>> 0;
}

/**
 * Generates a deterministic per-user fantasy-themed Gate Boss name from the Gate's theme,
 * saved seed, and depth without touching the dungeon map layout PRNG.
 */
export function generateFantasyBossName(
  themeId: DungeonThemeId,
  seed: number,
  depth: number
): string {
  const pool = FANTASY_BOSS_NAME_POOLS[themeId] ?? FANTASY_BOSS_NAME_POOLS.subway;
  const baseState = ((Math.floor(seed) ^ 0x27d4eb2d) + Math.imul(Math.max(1, Math.floor(depth)), 0x9e3779b1)) >>> 0;
  const h1 = nextBossHash(baseState);
  const h2 = nextBossHash(h1 ^ 0x85ebca6b);

  const properName = pool.names[h1 % pool.names.length];
  const epithet = pool.epithets[h2 % pool.epithets.length];
  const combined = epithet.startsWith('of ')
    ? `${properName} ${epithet}`
    : `${properName}, ${epithet}`;
  return combined.slice(0, 76);
}

