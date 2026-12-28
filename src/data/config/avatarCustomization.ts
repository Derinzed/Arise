import type {
  AvatarAuraStyle,
  AvatarConfig,
  AvatarEyeStyle,
  AvatarFaceMark,
  AvatarHairStyle,
  AvatarHeadwear,
} from '../../types/arise';

export interface AvatarOption<T extends string> {
  id: T;
  label: string;
  unlockLevel: number;
  description: string;
}

export interface AvatarColorOption {
  hex: string;
  label: string;
  unlockLevel: number;
}

export const AVATAR_SKIN_TONES: AvatarColorOption[] = [
  { hex: '#FCE2CC', label: 'Porcelain', unlockLevel: 1 },
  { hex: '#F2CFAF', label: 'Warm Ivory', unlockLevel: 1 },
  { hex: '#DBA87E', label: 'Golden Sand', unlockLevel: 1 },
  { hex: '#B97D52', label: 'Sunlit Bronze', unlockLevel: 1 },
  { hex: '#8C5636', label: 'Rich Amber', unlockLevel: 1 },
  { hex: '#5A3623', label: 'Deep Espresso', unlockLevel: 1 },
];

export const AVATAR_HAIR_STYLES: AvatarOption<AvatarHairStyle>[] = [
  { id: 'sharp', label: 'Shadow Spikes', unlockLevel: 1, description: 'Layered razor bangs with swept side locks.' },
  { id: 'swept', label: 'Side Swept', unlockLevel: 1, description: 'Asymmetric diagonal fringe framing one eye.' },
  { id: 'short', label: 'Tactical Crop', unlockLevel: 1, description: 'Clean short combat cut hugging the crown.' },
  { id: 'long', label: 'Flowing Locks', unlockLevel: 1, description: 'Shoulder-length anime strands with back flow.' },
  { id: 'wolfcut', label: 'Hunter Wolf Cut', unlockLevel: 3, description: 'Shaggy feathered layers with flared nape tips.' },
  { id: 'ponytail', label: 'High Ponytail', unlockLevel: 5, description: 'Pulled-back warrior tail with loose temple strands.' },
  { id: 'spiky', label: 'Awakened Spikes', unlockLevel: 8, description: 'Wind-swept battle spikes charged with mana.' },
  { id: 'monarch', label: 'Sovereign Mane', unlockLevel: 12, description: 'Regal flowing crest reserved for veteran Hunters.' },
];

export const AVATAR_EYE_STYLES: AvatarOption<AvatarEyeStyle>[] = [
  { id: 'sharp', label: 'Focused', unlockLevel: 1, description: 'Classic sharp anime hunter gaze.' },
  { id: 'calm', label: 'Composed', unlockLevel: 1, description: 'Narrowed, calculating strategist eyes.' },
  { id: 'fierce', label: 'Predator', unlockLevel: 4, description: 'Angled crimson-edge combat intensity.' },
  { id: 'monarch', label: 'Sovereign Glow', unlockLevel: 9, description: 'Luminous trailing mana flame from both eyes.' },
];

export const AVATAR_FACE_MARKS: AvatarOption<AvatarFaceMark>[] = [
  { id: 'none', label: 'Clean', unlockLevel: 1, description: 'No markings or battle scars.' },
  { id: 'cheek_scar', label: 'Cheek Scar', unlockLevel: 2, description: 'Diagonal Gate survival scar across the cheekbone.' },
  { id: 'eye_scar', label: 'Vertical Eye Scar', unlockLevel: 4, description: 'Blade scar slicing cleanly over the right brow.' },
  { id: 'mana_runes', label: 'Mana Runes', unlockLevel: 7, description: 'Glowing arcane sigils etched beneath the eyes.' },
  { id: 'shadow_veins', label: 'Shadow Veins', unlockLevel: 11, description: 'Awakened dark-mana circuits coursing along the cheek.' },
];

export const AVATAR_HEADWEAR: AvatarOption<AvatarHeadwear>[] = [
  { id: 'none', label: 'None', unlockLevel: 1, description: 'Uncovered hunter silhouette.' },
  { id: 'headband', label: 'Tactical Band', unlockLevel: 3, description: 'Forehead combat band with trailing ribbons.' },
  { id: 'half_mask', label: 'Stealth Mask', unlockLevel: 6, description: 'Lower-face obsidian raid respirator mask.' },
  { id: 'mana_visor', label: 'Arcane Visor', unlockLevel: 10, description: 'Translucent HUD mana lens across the eyes.' },
  { id: 'monarch_crown', label: 'Shadow Crown', unlockLevel: 14, description: 'Floating dark-crystal sovereign diadem.' },
];

export const AVATAR_AURA_STYLES: AvatarOption<AvatarAuraStyle>[] = [
  { id: 'ring', label: 'System Ring', unlockLevel: 1, description: 'Clean geometric awakening halo.' },
  { id: 'wisps', label: 'Mana Wisps', unlockLevel: 3, description: 'Rising luminous mana embers around your stance.' },
  { id: 'flames', label: 'Awakened Flames', unlockLevel: 6, description: 'Roaring anime energy plumes flaring behind you.' },
  { id: 'lightning', label: 'Static Arc', unlockLevel: 9, description: 'Crackling mana lightning bolts orbiting your frame.' },
  { id: 'monarch_eclipse', label: 'Monarch Eclipse', unlockLevel: 13, description: 'Dark solar corona with twin runic orbit rings.' },
];

export const AVATAR_HAIR_COLORS: AvatarColorOption[] = [
  { hex: '#0F172A', label: 'Midnight Ink', unlockLevel: 1 },
  { hex: '#1E293B', label: 'Graphite', unlockLevel: 1 },
  { hex: '#3B241A', label: 'Dark Espresso', unlockLevel: 1 },
  { hex: '#7C2D12', label: 'Auburn', unlockLevel: 1 },
  { hex: '#CBD5E1', label: 'Silver Ash', unlockLevel: 1 },
  { hex: '#38BDF8', label: 'Cobalt Surge', unlockLevel: 1 },
  { hex: '#F59E0B', label: 'Solar Gold', unlockLevel: 4 },
  { hex: '#DC2626', label: 'Crimson Flame', unlockLevel: 7 },
  { hex: '#9333EA', label: 'Abyss Violet', unlockLevel: 10 },
  { hex: '#F8FAFC', label: 'Astral White', unlockLevel: 14 },
];

export const AVATAR_GLOW_COLORS: AvatarColorOption[] = [
  { hex: '#38BDF8', label: 'System Cyan', unlockLevel: 1 },
  { hex: '#22D3EE', label: 'Glacier Aqua', unlockLevel: 1 },
  { hex: '#60A5FA', label: 'Azure', unlockLevel: 1 },
  { hex: '#818CF8', label: 'Indigo', unlockLevel: 1 },
  { hex: '#A855F7', label: 'Monarch Violet', unlockLevel: 1 },
  { hex: '#F43F5E', label: 'Crimson', unlockLevel: 1 },
  { hex: '#34D399', label: 'Venom Emerald', unlockLevel: 4 },
  { hex: '#FBBF24', label: 'Solar Amber', unlockLevel: 7 },
  { hex: '#F97316', label: 'Inferno Orange', unlockLevel: 10 },
  { hex: '#F8FAFC', label: 'Pure Astral', unlockLevel: 14 },
];

export function isAvatarOptionUnlocked(level: number, unlockLevel: number): boolean {
  return Math.max(1, Math.floor(level)) >= unlockLevel;
}

export function getUnlockedAvatarCustomizationStats(level: number): {
  unlocked: number;
  total: number;
  nextUnlockLevel: number | null;
} {
  const allUnlockLevels = [
    ...AVATAR_HAIR_STYLES.map((o) => o.unlockLevel),
    ...AVATAR_EYE_STYLES.map((o) => o.unlockLevel),
    ...AVATAR_FACE_MARKS.map((o) => o.unlockLevel),
    ...AVATAR_HEADWEAR.map((o) => o.unlockLevel),
    ...AVATAR_AURA_STYLES.map((o) => o.unlockLevel),
    ...AVATAR_HAIR_COLORS.map((o) => o.unlockLevel),
    ...AVATAR_GLOW_COLORS.map((o) => o.unlockLevel),
  ];

  let unlocked = 0;
  let nextUnlockLevel: number | null = null;
  for (const req of allUnlockLevels) {
    if (isAvatarOptionUnlocked(level, req)) {
      unlocked += 1;
    } else if (nextUnlockLevel === null || req < nextUnlockLevel) {
      nextUnlockLevel = req;
    }
  }

  return { unlocked, total: allUnlockLevels.length, nextUnlockLevel };
}

/**
 * Ensures an AvatarConfig only persists look elements unlocked at or below the hunter's level.
 */
export function sanitizeAvatarConfigForLevel(config: AvatarConfig, level: number): AvatarConfig {
  const safeHair = AVATAR_HAIR_STYLES.find(
    (o) => o.id === config.hairStyle && isAvatarOptionUnlocked(level, o.unlockLevel)
  )?.id ?? 'sharp';
  const safeEye = AVATAR_EYE_STYLES.find(
    (o) => o.id === (config.eyeStyle ?? 'sharp') && isAvatarOptionUnlocked(level, o.unlockLevel)
  )?.id ?? 'sharp';
  const safeMark = AVATAR_FACE_MARKS.find(
    (o) => o.id === (config.faceMark ?? 'none') && isAvatarOptionUnlocked(level, o.unlockLevel)
  )?.id ?? 'none';
  const safeHeadwear = AVATAR_HEADWEAR.find(
    (o) => o.id === (config.headwear ?? 'none') && isAvatarOptionUnlocked(level, o.unlockLevel)
  )?.id ?? 'none';
  const safeAura = AVATAR_AURA_STYLES.find(
    (o) => o.id === (config.auraStyle ?? 'ring') && isAvatarOptionUnlocked(level, o.unlockLevel)
  )?.id ?? 'ring';
  const safeSkin = AVATAR_SKIN_TONES.find((o) => o.hex === config.skinTone)?.hex ?? '#F2CFAF';
  const safeHairColor = AVATAR_HAIR_COLORS.find(
    (o) => o.hex === config.hairColor && isAvatarOptionUnlocked(level, o.unlockLevel)
  )?.hex ?? '#0F172A';
  const safeEyeGlow = AVATAR_GLOW_COLORS.find(
    (o) => o.hex === config.eyeGlow && isAvatarOptionUnlocked(level, o.unlockLevel)
  )?.hex ?? '#38BDF8';
  const safeAuraColor = AVATAR_GLOW_COLORS.find(
    (o) => o.hex === config.auraColor && isAvatarOptionUnlocked(level, o.unlockLevel)
  )?.hex ?? '#0EA5E9';

  return {
    ...config,
    hairStyle: safeHair,
    hairColor: safeHairColor,
    eyeGlow: safeEyeGlow,
    auraColor: safeAuraColor,
    skinTone: safeSkin,
    eyeStyle: safeEye,
    faceMark: safeMark,
    headwear: safeHeadwear,
    auraStyle: safeAura,
  };
}
