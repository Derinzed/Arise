import { describe, expect, it } from 'vitest';
import {
  applyDungeonRunOutcome,
  computePlayerCombatStats,
  generateDungeonRun,
  getNormalizedDungeonProgress,
  performGuardTurn,
  performPowerStrike,
  purchaseDungeonShopItem,
  stepPlayerMoveOrAttack,
  useDungeonPotion,
} from '../lib/dungeonEngine';
import { createInitialHunterProfile } from '../lib/profileMigration';
import { applyXpAndProgression } from '../lib/progressionEngine';

function createSeededRng(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

describe('Solo Leveling Roguelike Gate Dungeon Engine', () => {
  it('generates randomized playable dungeons with reachable boss, monsters, chests, and exit portal', () => {
    const profile = createInitialHunterProfile('hunter_01', 'sung_jinwoo');
    const runA = generateDungeonRun(profile, 1, createSeededRng(101));
    const runB = generateDungeonRun(profile, 1, createSeededRng(202));

    expect(runA.depth).toBe(1);
    expect(runA.gateRank).toBe('E');
    expect(runA.monsters.some((m) => m.isBoss)).toBe(true);
    expect(runA.monsters.length).toBeGreaterThanOrEqual(5);
    expect(runA.pickups.some((p) => p.kind === 'chest')).toBe(true);
    expect(runA.tiles[runA.portalPos.y][runA.portalPos.x]).toBe('portal');
    expect(runA.tiles[runA.playerPos.y][runA.playerPos.x]).toBe('floor');

    // Different seeds should produce different procedural maps/placements
    const layoutA = JSON.stringify(runA.tiles) + JSON.stringify(runA.playerPos);
    const layoutB = JSON.stringify(runB.tiles) + JSON.stringify(runB.playerPos);
    expect(layoutA).not.toBe(layoutB);
  });

  it('scales deeper Gates progressively so under-leveled hunters are overwhelmed without exercise leveling', () => {
    const lv1 = createInitialHunterProfile('hunter_lv1', 'novice_hunter');
    const gate1 = generateDungeonRun(lv1, 1, createSeededRng(42));
    const gate6 = generateDungeonRun(lv1, 6, createSeededRng(42));

    const boss1 = gate1.monsters.find((m) => m.isBoss)!;
    const boss6 = gate6.monsters.find((m) => m.isBoss)!;
    expect(boss6.maxHp).toBeGreaterThan(boss1.maxHp * 3);
    expect(boss6.attack).toBeGreaterThan(boss1.attack * 3);

    // Lv1 hunter deals minimal damage vs Gate 6 boss while taking lethal blows
    const lv1Stats = computePlayerCombatStats(lv1);
    const lv1DmgToBoss6 = Math.max(1, Math.round(lv1Stats.attack - boss6.defense * 0.65));
    const boss6DmgToLv1 = Math.max(1, Math.round(boss6.attack - lv1Stats.defense * 0.72));
    const hitsToKillBoss = Math.ceil(boss6.maxHp / lv1DmgToBoss6);
    const hitsToDie = Math.ceil(lv1Stats.maxHp / boss6DmgToLv1);
    expect(hitsToKillBoss).toBeGreaterThan(hitsToDie * 4);
  });

  it('scales combat power from real-world exercise levels and special exercise-quest weapons & armor', () => {
    let profile = createInitialHunterProfile('hunter_02', 'iron_striker');
    const baseStats = computePlayerCombatStats(profile);

    // Complete 7 workouts and level up via real exercise XP
    profile = { ...profile, workoutsCompleted: 7 };
    const progressed = applyXpAndProgression(profile, 3500, '2026-12-24').profile;

    // Special quest armor & weapons unlocked by completing daily workouts
    expect(progressed.unlockedGearIds).toContain('weapon_quest_frostbite');
    expect(progressed.unlockedGearIds).toContain('armor_quest_gatebreaker');

    const equipped: typeof progressed = {
      ...progressed,
      avatar: {
        ...progressed.avatar,
        weaponId: 'weapon_quest_frostbite',
        armorId: 'armor_quest_gatebreaker',
      },
    };
    const boostedStats = computePlayerCombatStats(equipped);

    expect(boostedStats.attack).toBeGreaterThan(baseStats.attack + 20);
    expect(boostedStats.defense).toBeGreaterThan(baseStats.defense + 15);
    expect(boostedStats.maxHp).toBeGreaterThan(baseStats.maxHp + 100);
    expect(boostedStats.activeWeaponSource).toBe('quest');
    expect(boostedStats.activeArmorSource).toBe('quest');
  });

  it('awards Gold (never XP or levels) on monster kills and supports potions, Power Strike, Guard, and Store purchases', () => {
    const profile = createInitialHunterProfile('hunter_03', 'gold_seeker');
    const run = generateDungeonRun(profile, 1, createSeededRng(7));

    // Place a weak adjacent monster directly beside the player for deterministic combat verification
    const adjX = run.playerPos.x + 1 < run.width && run.tiles[run.playerPos.y][run.playerPos.x + 1] !== 'wall'
      ? run.playerPos.x + 1
      : run.playerPos.x - 1;
    const dx = adjX - run.playerPos.x;

    const testRun = {
      ...run,
      playerHp: 60,
      playerStamina: 30,
      monsters: [
        {
          id: 'test_mob',
          name: 'Gate Goblin',
          glyph: 'G',
          isBoss: true,
          x: adjX,
          y: run.playerPos.y,
          hp: 10,
          maxHp: 10,
          attack: 12,
          defense: 1,
          goldDrop: 50,
          turnCounter: 0,
          charging: false,
        },
      ],
    };

    // Potions heal HP & Stamina immediately
    const healed = useDungeonPotion(testRun, 'health').state;
    expect(healed.playerHp).toBeGreaterThan(60);
    expect(healed.healthPotions).toBe(testRun.healthPotions - 1);

    const energized = useDungeonPotion(healed, 'stamina').state;
    expect(energized.playerStamina).toBeGreaterThan(30);
    expect(energized.staminaPotions).toBe(testRun.staminaPotions - 1);

    // Guard restores stamina
    const guarded = performGuardTurn(
      { ...energized, playerStamina: 20, monsters: [] },
      createSeededRng(5)
    ).state;
    expect(guarded.playerStamina).toBe(38);

    // Power Strike slays adjacent boss, unlocks exit portal, and awards Gold only
    const afterStrike = performPowerStrike(energized, createSeededRng(9)).state;
    expect(afterStrike.monstersSlain).toBe(1);
    expect(afterStrike.goldCollected).toBe(50);
    expect(afterStrike.portalUnlocked).toBe(true);

    // Move onto unlocked portal clears Gate and adds clear bounty gold
    const onPortal = stepPlayerMoveOrAttack(
      {
        ...afterStrike,
        playerPos: { x: afterStrike.portalPos.x - dx, y: afterStrike.portalPos.y },
        tiles: afterStrike.tiles.map((r, ry) =>
          r.map((t, rx) =>
            rx === afterStrike.portalPos.x - dx && ry === afterStrike.portalPos.y ? 'floor' : t
          )
        ),
      },
      dx,
      0,
      createSeededRng(11)
    ).state;
    expect(onPortal.status).toBe('victory');
    expect(onPortal.goldCollected).toBeGreaterThan(50);

    // Persist outcome -> updates gold & highestGateCleared ONLY (no XP/level fields exist on DungeonProgress)
    const saved = applyDungeonRunOutcome(getNormalizedDungeonProgress(profile), onPortal);
    expect(saved.highestGateCleared).toBe(1);
    expect(saved.gold).toBe(onPortal.goldCollected);

    // Spend Gold in the in-game Store for a Health Potion and basic weapon
    const buyPotion = purchaseDungeonShopItem({ ...saved, gold: 200 }, 'potion_health');
    expect('next' in buyPotion).toBe(true);
    if ('next' in buyPotion) {
      expect(buyPotion.next.gold).toBe(165);
      expect(buyPotion.next.healthPotions).toBe(saved.healthPotions + 1);

      const buyDagger = purchaseDungeonShopItem(buyPotion.next, 'shop_iron_dagger');
      expect('next' in buyDagger).toBe(true);
      if ('next' in buyDagger) {
        expect(buyDagger.next.ownedShopItemIds).toContain('shop_iron_dagger');
        expect(buyDagger.next.equippedShopWeaponId).toBe('shop_iron_dagger');
      }
    }
  });
});
