import subwayArt from '../assets/images/dungeon_theme_subway_1798342159025.jpg';
import spiderArt from '../assets/images/dungeon_theme_spider_1798342160372.jpg';
import frostArt from '../assets/images/dungeon_theme_frost_1798342160221.jpg';
import citadelArt from '../assets/images/dungeon_theme_citadel_1798342161686.jpg';
import fortressArt from '../assets/images/dungeon_theme_fortress_1798342162403.jpg';
import abyssArt from '../assets/images/dungeon_theme_abyss_1798342162566.jpg';
import { getGateThemeForDepth } from '../data/config/dungeon';
import type { DungeonThemeId, DungeonTileBiome, HunterRank } from '../types/arise';

export interface DungeonThemeVisual {
  id: DungeonThemeId;
  rank: HunterRank;
  realmName: string;
  imageUrl: string;
  gradientFallback: string;
  accentHex: string;
  floorHex: string;
  wallHex: string;
  stoneHex: string;
  corridorHex: string;
  torchHex: string;
  fogHex: string;
  motifLabel: string;
}

export interface BiomeVisual {
  biome: DungeonTileBiome;
  label: string;
  shortLabel: string;
  imageUrl: string;
  gradientFallback: string;
  accentHex: string;
  floorHex: string;
  wallHex: string;
  stoneHex: string;
  corridorHex: string;
  torchHex: string;
}

const THEME_ART_MAP: Record<
  DungeonThemeId,
  { imageUrl: string; gradientFallback: string; motifLabel: string }
> = {
  subway: {
    imageUrl: subwayArt,
    gradientFallback: 'linear-gradient(135deg, #071226 0%, #0F274A 52%, #08182E 100%)',
    motifLabel: 'Subterranean Transit Ruins',
  },
  spider: {
    imageUrl: spiderArt,
    gradientFallback: 'linear-gradient(135deg, #05131E 0%, #0D2D3D 52%, #071923 100%)',
    motifLabel: 'Bioluminescent Cavern',
  },
  frost: {
    imageUrl: frostArt,
    gradientFallback: 'linear-gradient(135deg, #071229 0%, #153463 52%, #0A1B3B 100%)',
    motifLabel: 'Glacial Ice Sanctuary',
  },
  citadel: {
    imageUrl: citadelArt,
    gradientFallback: 'linear-gradient(135deg, #170C1E 0%, #3A1633 52%, #180E24 100%)',
    motifLabel: 'Gothic Knight Keep',
  },
  fortress: {
    imageUrl: fortressArt,
    gradientFallback: 'linear-gradient(135deg, #1B0D0E 0%, #441B14 52%, #1E0F0F 100%)',
    motifLabel: 'Volcanic War Bastion',
  },
  abyss: {
    imageUrl: abyssArt,
    gradientFallback: 'linear-gradient(135deg, #12081F 0%, #321254 52%, #140824 100%)',
    motifLabel: 'Void Rift Sanctum',
  },
};

const BIOME_VISUAL_MAP: Record<DungeonTileBiome, BiomeVisual> = {
  urban: {
    biome: 'urban',
    label: 'Urban Ruins',
    shortLabel: 'Urban',
    imageUrl: subwayArt,
    gradientFallback: 'linear-gradient(135deg, #071226 0%, #0F274A 52%, #08182E 100%)',
    accentHex: '#38BDF8',
    floorHex: '#0B182E',
    wallHex: '#172C4D',
    stoneHex: '#254472',
    corridorHex: '#10223E',
    torchHex: '#7DD3FC',
  },
  cavern: {
    biome: 'cavern',
    label: 'Deep Cavern',
    shortLabel: 'Cavern',
    imageUrl: spiderArt,
    gradientFallback: 'linear-gradient(135deg, #05131E 0%, #0D2D3D 52%, #071923 100%)',
    accentHex: '#2DD4BF',
    floorHex: '#071B24',
    wallHex: '#10313E',
    stoneHex: '#1B4B5C',
    corridorHex: '#0B2531',
    torchHex: '#5EEAD4',
  },
  natural: {
    biome: 'natural',
    label: 'Wilds Grove',
    shortLabel: 'Wilds',
    imageUrl: frostArt,
    gradientFallback: 'linear-gradient(135deg, #061A24 0%, #103A3D 52%, #081B2C 100%)',
    accentHex: '#4ADE80',
    floorHex: '#091E20',
    wallHex: '#133638',
    stoneHex: '#1F514F',
    corridorHex: '#0D2A2C',
    torchHex: '#86EFAC',
  },
  citadel: {
    biome: 'citadel',
    label: 'Ancient Citadel',
    shortLabel: 'Citadel',
    imageUrl: citadelArt,
    gradientFallback: 'linear-gradient(135deg, #170C1E 0%, #3A1633 52%, #180E24 100%)',
    accentHex: '#FB7185',
    floorHex: '#191024',
    wallHex: '#2F1B3D',
    stoneHex: '#47285A',
    corridorHex: '#241432',
    torchHex: '#FDA4AF',
  },
  volcanic: {
    biome: 'volcanic',
    label: 'Volcanic Rift',
    shortLabel: 'Volcanic',
    imageUrl: fortressArt,
    gradientFallback: 'linear-gradient(135deg, #1B0D0E 0%, #441B14 52%, #1E0F0F 100%)',
    accentHex: '#FB923C',
    floorHex: '#1D1111',
    wallHex: '#3A1D19',
    stoneHex: '#562B22',
    corridorHex: '#2C1614',
    torchHex: '#FDBA74',
  },
  abyss: {
    biome: 'abyss',
    label: 'Void Abyss',
    shortLabel: 'Abyss',
    imageUrl: abyssArt,
    gradientFallback: 'linear-gradient(135deg, #12081F 0%, #321254 52%, #140824 100%)',
    accentHex: '#C084FC',
    floorHex: '#160B24',
    wallHex: '#2E1648',
    stoneHex: '#45226A',
    corridorHex: '#221036',
    torchHex: '#E879F9',
  },
};

export function getBiomeVisual(biome: DungeonTileBiome): BiomeVisual {
  return BIOME_VISUAL_MAP[biome] ?? BIOME_VISUAL_MAP.cavern;
}

export function getDungeonThemeVisual(themeId: DungeonThemeId): DungeonThemeVisual {
  const depthByTheme: Record<DungeonThemeId, number> = {
    subway: 1,
    spider: 4,
    frost: 8,
    citadel: 12,
    fortress: 17,
    abyss: 23,
  };
  const base = getGateThemeForDepth(depthByTheme[themeId]);
  const art = THEME_ART_MAP[themeId];
  return {
    id: themeId,
    rank: base.rank,
    realmName: base.realmName,
    imageUrl: art.imageUrl,
    gradientFallback: art.gradientFallback,
    accentHex: base.accentHex,
    floorHex: base.floorHex,
    wallHex: base.wallHex,
    stoneHex: base.stoneHex,
    corridorHex: base.corridorHex,
    torchHex: base.torchHex,
    fogHex: base.fogHex,
    motifLabel: art.motifLabel,
  };
}

export function getDungeonThemeVisualForDepth(depth: number): DungeonThemeVisual {
  const theme = getGateThemeForDepth(depth);
  return getDungeonThemeVisual(theme.id);
}
