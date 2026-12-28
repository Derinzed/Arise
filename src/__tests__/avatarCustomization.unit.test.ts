import { describe, expect, it } from 'vitest';
import { getEnemyVisual, resolveEnemyArchetype } from '../components/dungeonEnemyArt';
import {
  AVATAR_AURA_STYLES,
  AVATAR_EYE_STYLES,
  AVATAR_FACE_MARKS,
  AVATAR_HAIR_STYLES,
  AVATAR_HEADWEAR,
  getUnlockedAvatarCustomizationStats,
  isAvatarOptionUnlocked,
  sanitizeAvatarConfigForLevel,
} from '../data/config/avatarCustomization';
import { generateFantasyBossName } from '../data/config/dungeon';
import { DEFAULT_AVATAR_CONFIG, hydrateHunterProfile } from '../lib/profileMigration';

describe('Anime Avatar Level-Unlocked Customization & Enemy Combat Art', () => {
  it('unlocks new anime appearance elements progressively as Hunter level increases', () => {
    const lv1 = getUnlockedAvatarCustomizationStats(1);
    const lv5 = getUnlockedAvatarCustomizationStats(5);
    const lv10 = getUnlockedAvatarCustomizationStats(10);
    const lv15 = getUnlockedAvatarCustomizationStats(15);

    expect(lv1.unlocked).toBeGreaterThan(0);
    expect(lv1.unlocked).toBeLessThan(lv5.unlocked);
    expect(lv5.unlocked).toBeLessThan(lv10.unlocked);
    expect(lv10.unlocked).toBeLessThan(lv15.unlocked);
    expect(lv15.unlocked).toBe(lv15.total);
    expect(lv15.nextUnlockLevel).toBeNull();

    // Verify specific level gates across categories
    expect(isAvatarOptionUnlocked(1, AVATAR_HAIR_STYLES.find((h) => h.id === 'monarch')!.unlockLevel)).toBe(false);
    expect(isAvatarOptionUnlocked(12, AVATAR_HAIR_STYLES.find((h) => h.id === 'monarch')!.unlockLevel)).toBe(true);
    expect(isAvatarOptionUnlocked(1, AVATAR_HEADWEAR.find((h) => h.id === 'monarch_crown')!.unlockLevel)).toBe(false);
    expect(isAvatarOptionUnlocked(14, AVATAR_HEADWEAR.find((h) => h.id === 'monarch_crown')!.unlockLevel)).toBe(true);
    expect(isAvatarOptionUnlocked(1, AVATAR_FACE_MARKS.find((m) => m.id === 'mana_runes')!.unlockLevel)).toBe(false);
    expect(isAvatarOptionUnlocked(7, AVATAR_FACE_MARKS.find((m) => m.id === 'mana_runes')!.unlockLevel)).toBe(true);
    expect(isAvatarOptionUnlocked(1, AVATAR_EYE_STYLES.find((e) => e.id === 'monarch')!.unlockLevel)).toBe(false);
    expect(isAvatarOptionUnlocked(9, AVATAR_EYE_STYLES.find((e) => e.id === 'monarch')!.unlockLevel)).toBe(true);
    expect(isAvatarOptionUnlocked(1, AVATAR_AURA_STYLES.find((a) => a.id === 'monarch_eclipse')!.unlockLevel)).toBe(false);
    expect(isAvatarOptionUnlocked(13, AVATAR_AURA_STYLES.find((a) => a.id === 'monarch_eclipse')!.unlockLevel)).toBe(true);
  });

  it('sanitizes locked avatar picks back to safe unlocked defaults and hydrates legacy profiles cleanly', () => {
    const attemptedLocked = {
      ...DEFAULT_AVATAR_CONFIG,
      hairStyle: 'monarch' as const,
      eyeStyle: 'monarch' as const,
      faceMark: 'shadow_veins' as const,
      headwear: 'monarch_crown' as const,
      auraStyle: 'monarch_eclipse' as const,
      hairColor: '#F8FAFC',
    };

    const sanitizedLv1 = sanitizeAvatarConfigForLevel(attemptedLocked, 1);
    expect(sanitizedLv1.hairStyle).toBe('sharp');
    expect(sanitizedLv1.eyeStyle).toBe('sharp');
    expect(sanitizedLv1.faceMark).toBe('none');
    expect(sanitizedLv1.headwear).toBe('none');
    expect(sanitizedLv1.auraStyle).toBe('ring');
    expect(sanitizedLv1.hairColor).toBe('#0F172A');

    const sanitizedLv15 = sanitizeAvatarConfigForLevel(attemptedLocked, 15);
    expect(sanitizedLv15.hairStyle).toBe('monarch');
    expect(sanitizedLv15.eyeStyle).toBe('monarch');
    expect(sanitizedLv15.faceMark).toBe('shadow_veins');
    expect(sanitizedLv15.headwear).toBe('monarch_crown');
    expect(sanitizedLv15.auraStyle).toBe('monarch_eclipse');
    expect(sanitizedLv15.hairColor).toBe('#F8FAFC');

    // Legacy Firestore avatar missing optional fields hydrates cleanly with defaults
    const hydrated = hydrateHunterProfile({
      uid: 'legacy_uid',
      username: 'legacy_hunter',
      avatar: {
        bodyType: 'broad',
        hairStyle: 'long',
        hairColor: '#CBD5E1',
        eyeGlow: '#A855F7',
        auraColor: '#A855F7',
        armorId: 'armor_initiate_tunic',
        weaponId: 'weapon_wooden_practice',
        cloakId: 'cloak_none',
        title: 'Newly Awakened',
      },
    });
    expect(hydrated.avatar.bodyType).toBe('broad');
    expect(hydrated.avatar.hairStyle).toBe('long');
    expect(hydrated.avatar.skinTone).toBe('#F2CFAF');
    expect(hydrated.avatar.eyeStyle).toBe('sharp');
    expect(hydrated.avatar.faceMark).toBe('none');
    expect(hydrated.avatar.headwear).toBe('none');
    expect(hydrated.avatar.auraStyle).toBe('ring');
  });

  it('maps dungeon enemies and theme bosses to appropriate generated anime combat portraits', () => {
    expect(
      resolveEnemyArchetype({ name: 'Steel-Fanged Lycan', glyph: 'L', isBoss: false }, 'subway')
    ).toBe('beast_stalker');
    expect(
      resolveEnemyArchetype({ name: 'Vaelor, the Azure Fang', glyph: 'B', isBoss: true }, 'subway')
    ).toBe('venom_serpent');
    expect(
      resolveEnemyArchetype({ name: 'Arachnid Stalker', glyph: 'S', isBoss: false }, 'spider')
    ).toBe('arachnid_brood');
    expect(
      resolveEnemyArchetype({ name: 'Aelindra, the Winter Sovereign', glyph: 'B', isBoss: true }, 'frost')
    ).toBe('frost_wraith');
    expect(
      resolveEnemyArchetype({ name: 'Draven, the Crimson Warden', glyph: 'B', isBoss: true }, 'citadel')
    ).toBe('crimson_knight');
    expect(
      resolveEnemyArchetype({ name: 'High Orc Warrior', glyph: 'O', isBoss: false }, 'fortress')
    ).toBe('abyss_warlord');

    const visual = getEnemyVisual(
      { name: generateFantasyBossName('citadel', 777, 12), glyph: 'B', isBoss: true },
      'citadel'
    );
    expect(visual.imageUrl).toBeTruthy();
    expect(visual.gradientFallback).toContain('gradient');
  });
});
