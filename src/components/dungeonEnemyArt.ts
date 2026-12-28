import enemyAbyssWarlordImg from '../assets/images/enemy_abyss_warlord_1798390805878.jpg';
import enemyArachnidBroodImg from '../assets/images/enemy_arachnid_brood_1798390804716.jpg';
import enemyBeastStalkerImg from '../assets/images/enemy_beast_stalker_1798390803306.jpg';
import enemyCrimsonKnightImg from '../assets/images/enemy_crimson_knight_1798390804202.jpg';
import enemyFrostWraithImg from '../assets/images/enemy_frost_wraith_1798390805916.jpg';
import enemyVenomSerpentImg from '../assets/images/enemy_venom_serpent_1798390804122.jpg';
import type { DungeonMonster } from '../lib/dungeonEngine';
import type { DungeonThemeId } from '../types/arise';

export type EnemyArchetypeId =
  | 'beast_stalker'
  | 'venom_serpent'
  | 'arachnid_brood'
  | 'frost_wraith'
  | 'crimson_knight'
  | 'abyss_warlord';

export interface EnemyVisual {
  archetypeId: EnemyArchetypeId;
  imageUrl: string;
  accentHex: string;
  gradientFallback: string;
  archetypeLabel: string;
}

const ENEMY_VISUALS: Record<EnemyArchetypeId, EnemyVisual> = {
  beast_stalker: {
    archetypeId: 'beast_stalker',
    imageUrl: enemyBeastStalkerImg,
    accentHex: '#38BDF8',
    gradientFallback: 'radial-gradient(circle at 50% 35%, #1E3A5F 0%, #091122 72%, #040711 100%)',
    archetypeLabel: 'Gate Beast',
  },
  venom_serpent: {
    archetypeId: 'venom_serpent',
    imageUrl: enemyVenomSerpentImg,
    accentHex: '#22D3EE',
    gradientFallback: 'radial-gradient(circle at 50% 35%, #0E4A5C 0%, #071929 72%, #030913 100%)',
    archetypeLabel: 'Venom Wyrm',
  },
  arachnid_brood: {
    archetypeId: 'arachnid_brood',
    imageUrl: enemyArachnidBroodImg,
    accentHex: '#2DD4BF',
    gradientFallback: 'radial-gradient(circle at 50% 35%, #11444E 0%, #061A22 72%, #030A0F 100%)',
    archetypeLabel: 'Chitin Brood',
  },
  frost_wraith: {
    archetypeId: 'frost_wraith',
    imageUrl: enemyFrostWraithImg,
    accentHex: '#60A5FA',
    gradientFallback: 'radial-gradient(circle at 50% 35%, #1E4078 0%, #0B1732 72%, #050B18 100%)',
    archetypeLabel: 'Frost Wraith',
  },
  crimson_knight: {
    archetypeId: 'crimson_knight',
    imageUrl: enemyCrimsonKnightImg,
    accentHex: '#FB7185',
    gradientFallback: 'radial-gradient(circle at 50% 35%, #5C1830 0%, #1B0C1C 72%, #0B050F 100%)',
    archetypeLabel: 'Crimson Guard',
  },
  abyss_warlord: {
    archetypeId: 'abyss_warlord',
    imageUrl: enemyAbyssWarlordImg,
    accentHex: '#C084FC',
    gradientFallback: 'radial-gradient(circle at 50% 35%, #4A1C6B 0%, #180A26 72%, #090412 100%)',
    archetypeLabel: 'Abyssal Warlord',
  },
};

const THEME_BOSS_ARCHETYPE: Record<DungeonThemeId, EnemyArchetypeId> = {
  subway: 'venom_serpent',
  spider: 'arachnid_brood',
  frost: 'frost_wraith',
  citadel: 'crimson_knight',
  fortress: 'abyss_warlord',
  abyss: 'abyss_warlord',
};

export function resolveEnemyArchetype(
  monster: Pick<DungeonMonster, 'name' | 'glyph' | 'isBoss'>,
  themeId: DungeonThemeId
): EnemyArchetypeId {
  if (monster.isBoss) {
    return THEME_BOSS_ARCHETYPE[themeId] ?? 'venom_serpent';
  }

  const lower = monster.name.toLowerCase();
  const glyph = monster.glyph.toUpperCase();

  if (lower.includes('spider') || lower.includes('arachnid') || lower.includes('ant') || glyph === 'S' || glyph === 'N') {
    return 'arachnid_brood';
  }
  if (lower.includes('centipede') || lower.includes('naga') || lower.includes('serpent') || lower.includes('venom') || glyph === 'C' || glyph === 'V') {
    return 'venom_serpent';
  }
  if (lower.includes('frost') || lower.includes('glacier') || lower.includes('wraith') || lower.includes('mage') || glyph === 'E' || glyph === 'W' || glyph === 'M') {
    return 'frost_wraith';
  }
  if (lower.includes('sentinel') || lower.includes('gargoyle') || lower.includes('assassin') || lower.includes('knight') || glyph === 'A' || glyph === 'K' || glyph === 'X') {
    return 'crimson_knight';
  }
  if (lower.includes('orc') || lower.includes('brute') || lower.includes('void') || lower.includes('shaman') || glyph === 'O' || glyph === 'H' || glyph === 'T' || glyph === 'Z') {
    return 'abyss_warlord';
  }
  if (lower.includes('goblin') || lower.includes('lycan') || lower.includes('rat') || lower.includes('bear') || glyph === 'G' || glyph === 'L' || glyph === 'R' || glyph === 'U') {
    return 'beast_stalker';
  }

  return THEME_BOSS_ARCHETYPE[themeId] ?? 'beast_stalker';
}

export function getEnemyVisual(
  monster: Pick<DungeonMonster, 'name' | 'glyph' | 'isBoss'>,
  themeId: DungeonThemeId
): EnemyVisual {
  const archetypeId = resolveEnemyArchetype(monster, themeId);
  return ENEMY_VISUALS[archetypeId];
}
