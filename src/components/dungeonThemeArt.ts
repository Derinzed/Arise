import subwayArt from '../assets/images/dungeon_theme_subway_1798342159025.jpg';
import spiderArt from '../assets/images/dungeon_theme_spider_1798342160372.jpg';
import frostArt from '../assets/images/dungeon_theme_frost_1798342160221.jpg';
import citadelArt from '../assets/images/dungeon_theme_citadel_1798342161686.jpg';
import fortressArt from '../assets/images/dungeon_theme_fortress_1798342162403.jpg';
import abyssArt from '../assets/images/dungeon_theme_abyss_1798342162566.jpg';
import { getGateThemeForDepth } from '../data/config/dungeon';
import type { DungeonThemeId, HunterRank } from '../types/arise';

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
