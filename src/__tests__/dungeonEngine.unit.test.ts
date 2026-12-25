import { describe, expect, it } from 'vitest';
import {
  applyDungeonRunOutcome,
  attemptExplorationChallenge,
  canLeaveCurrentTile,
  computePlayerCombatStats,
  equipDungeonAbility,
  estimateExplorationChance,
  executeCombatAbilityTurn,
  generateDungeonRun,
  getCurrentTile,
  getNormalizedDungeonProgress,
  moveToAdjacentTile,
  purchaseDungeonShopItem,
  startTileCombat,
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

describe('Solo Leveling Stat-Driven Roguelike Gate Dungeon Engine', () => {
  it('generates procedural connected tile dungeons with 1-4 challenges per tile and 4+4 equipped abilities', () => {
    const profile = createInitialHunterProfile('hunter_01', 'sung_jinwoo');
    const runA = generateDungeonRun(profile, 1, createSeededRng(101));
    const runB = generateDungeonRun(profile, 1, createSeededRng(202));

    expect(runA.depth).toBe(1);
    expect(runA.gateRank).toBe('E');
    expect(runA.equippedExplorationAbilities).toHaveLength(4);
    expect(runA.equippedCombatAbilities).toHaveLength(4);

    // Every generated tile has 1 to 4 challenges and Boss tile has the Gate Boss
    const tiles = runA.grid.flat().filter((t): t is NonNullable<typeof t> => t !== null);
    expect(tiles.length).toBeGreaterThanOrEqual(8);
    for (const tile of tiles) {
      expect(tile.challenges.length).toBeGreaterThanOrEqual(1);
      expect(tile.challenges.length).toBeLessThanOrEqual(4);
    }

    const bossTile = runA.grid[runA.bossPos.y][runA.bossPos.x];
    expect(bossTile?.kind).toBe('boss');
    expect(bossTile?.challenges.some((c) => c.type === 'combat' && c.monster?.isBoss)).toBe(true);

    // Different seeds produce different procedural dungeon maps
    const layoutA = JSON.stringify(runA.grid.map((r) => r.map((c) => c?.kind ?? null)));
    const layoutB = JSON.stringify(runB.grid.map((r) => r.map((c) => c?.kind ?? null)));
    expect(layoutA).not.toBe(layoutB);
  });

  it('locks tile exit until at least 1 challenge on the current tile is cleared', () => {
    const profile = createInitialHunterProfile('hunter_02', 'tile_explorer');
    const run = generateDungeonRun(profile, 1, createSeededRng(42));
    const startTile = getCurrentTile(run)!;

    // Find an adjacent connected tile
    const adj = [
      { x: run.playerPos.x + 1, y: run.playerPos.y },
      { x: run.playerPos.x - 1, y: run.playerPos.y },
      { x: run.playerPos.x, y: run.playerPos.y + 1 },
      { x: run.playerPos.x, y: run.playerPos.y - 1 },
    ].find((pt) => run.grid[pt.y]?.[pt.x] !== null)!;

    // Before clearing a challenge, player cannot leave the tile
    expect(canLeaveCurrentTile(run)).toBe(false);
    const blockedMove = moveToAdjacentTile(run, adj.x, adj.y).state;
    expect(blockedMove.playerPos).toEqual(run.playerPos);

    // Clear 1 exploration challenge using matching stat Exploration ability (deterministic roll=0.05)
    const expCh = startTile.challenges.find((c) => c.type === 'exploration')!;
    const matchingAb = run.equippedExplorationAbilities.find((a) => a.stat === expCh.focusStat)!;
    const afterClear = attemptExplorationChallenge(run, expCh.id, matchingAb.id, () => 0.05).state;

    expect(afterClear.challengesCleared).toBe(1);
    expect(afterClear.goldCollected).toBeGreaterThan(0);
    expect(canLeaveCurrentTile(afterClear)).toBe(true);

    // Now player can move to the adjacent tile
    const moved = moveToAdjacentTile(afterClear, adj.x, adj.y).state;
    expect(moved.playerPos).toEqual(adj);
  });

  it('scales in-game STR/AGI/VIT/END directly from exercises AND equipped Quest + Store gear', () => {
    let profile = createInitialHunterProfile('hunter_03', 'stat_master');
    const baseStats = computePlayerCombatStats(profile);

    // Complete 7 workouts and level up via real exercise XP
    profile = { ...profile, workoutsCompleted: 7 };
    const progressed = applyXpAndProgression(profile, 3500, '2026-12-24').profile;

    // Special quest weapons & armor unlocked via workouts
    expect(progressed.unlockedGearIds).toContain('weapon_quest_frostbite');
    expect(progressed.unlockedGearIds).toContain('armor_quest_gatebreaker');

    // Equip quest gear + Store accessory that adds +VIT
    const equipped = {
      ...progressed,
      avatar: {
        ...progressed.avatar,
        weaponId: 'weapon_quest_frostbite',
        armorId: 'armor_quest_gatebreaker',
      },
      dungeon: {
        ...getNormalizedDungeonProgress(progressed),
        ownedShopItemIds: ['shop_vitality_ring'],
        equippedAccessoryId: 'shop_vitality_ring',
      },
    };

    const boosted = computePlayerCombatStats(equipped);
    expect(boosted.gearStatBonuses.str).toBeGreaterThanOrEqual(3);
    expect(boosted.gearStatBonuses.vit).toBeGreaterThanOrEqual(6);
    expect(boosted.effectiveStats.str).toBeGreaterThan(baseStats.effectiveStats.str);
    expect(boosted.effectiveStats.agi).toBeGreaterThan(baseStats.effectiveStats.agi);
    expect(boosted.effectiveStats.vit).toBeGreaterThan(baseStats.effectiveStats.vit);
    expect(boosted.effectiveStats.end).toBeGreaterThan(baseStats.effectiveStats.end);

    // Higher effective stats directly increase Exploration challenge success probability
    const runLow = generateDungeonRun(createInitialHunterProfile('low', 'low_user'), 3, createSeededRng(7));
    const runHigh = generateDungeonRun(equipped, 3, createSeededRng(7));
    const chLow = getCurrentTile(runLow)!.challenges[0];
    const chHigh = getCurrentTile(runHigh)!.challenges[0];
    const abLow = runLow.equippedExplorationAbilities.find((a) => a.stat === chLow.focusStat)!;
    const abHigh = runHigh.equippedExplorationAbilities.find((a) => a.stat === chHigh.focusStat)!;
    expect(estimateExplorationChance(runHigh, chHigh, abHigh)).toBeGreaterThan(
      estimateExplorationChance(runLow, chLow, abLow)
    );
  });

  it('unlocks new Exploration & Combat abilities as level increases while enforcing 4+4 (8) equipped cap', () => {
    const profile = createInitialHunterProfile('hunter_04', 'skill_collector');
    const prog = getNormalizedDungeonProgress(profile);

    // Level 1 cannot equip Level 4 Titan Pry or Level 3 Mutilate
    const lockedExp = equipDungeonAbility(prog, 1, 'exp_str_2');
    expect('error' in lockedExp).toBe(true);
    const lockedCmb = equipDungeonAbility(prog, 1, 'cmb_str_2');
    expect('error' in lockedCmb).toBe(true);

    // Level 5 unlocks Titan Pry (Lv.4 Exploration STR) and Mutilate (Lv.3 Combat STR)
    const eqExp = equipDungeonAbility(prog, 5, 'exp_str_2');
    expect('next' in eqExp).toBe(true);
    if ('next' in eqExp) {
      expect(eqExp.next.equippedExplorationAbilityIds).toHaveLength(4);
      expect(eqExp.next.equippedExplorationAbilityIds).toContain('exp_str_2');
      expect(eqExp.next.equippedExplorationAbilityIds).not.toContain('exp_str_1');

      const eqCmb = equipDungeonAbility(eqExp.next, 5, 'cmb_str_2');
      expect('next' in eqCmb).toBe(true);
      if ('next' in eqCmb) {
        expect(eqCmb.next.equippedCombatAbilityIds).toHaveLength(4);
        expect(eqCmb.next.equippedCombatAbilityIds).toContain('cmb_str_2');
        expect(eqCmb.next.equippedCombatAbilityIds).not.toContain('cmb_str_1');
      }
    }
  });

  it('runs turn-based in-tile combat using the 4 stat-linked Combat abilities, awards Gold only, and scales deeper Gates steeply', () => {
    const profile = createInitialHunterProfile('hunter_05', 'gate_slayer');
    const gate1 = generateDungeonRun(profile, 1, createSeededRng(15));
    const gate6 = generateDungeonRun(profile, 6, createSeededRng(15));

    // Verify silent exponential scaling at deeper Gates
    const boss1 = gate1.grid[gate1.bossPos.y][gate1.bossPos.x]!.challenges.find(
      (c) => c.monster?.isBoss
    )!.monster!;
    const boss6 = gate6.grid[gate6.bossPos.y][gate6.bossPos.x]!.challenges.find(
      (c) => c.monster?.isBoss
    )!.monster!;
    expect(boss6.maxHp).toBeGreaterThan(boss1.maxHp * 3);
    expect(boss6.attack).toBeGreaterThan(boss1.attack * 3);

    // Move player directly to Boss tile for deterministic turn-based combat verification
    const bossRun = {
      ...gate1,
      playerPos: gate1.bossPos,
      playerHp: 60,
      playerStamina: 30,
    };
    const bossTile = getCurrentTile(bossRun)!;
    const bossChallenge = bossTile.challenges.find((c) => c.monster?.isBoss)!;

    // Potions heal HP & Stamina
    const healed = useDungeonPotion(bossRun, 'health').state;
    expect(healed.playerHp).toBeGreaterThan(60);
    const energized = useDungeonPotion(healed, 'stamina').state;
    expect(energized.playerStamina).toBeGreaterThan(30);

    // Start turn-based combat inside tile (locks tile exit during combat)
    let battle = startTileCombat(energized, bossChallenge.id).state;
    expect(battle.activeCombatChallengeId).toBe(bossChallenge.id);
    expect(canLeaveCurrentTile(battle)).toBe(false);

    // Execute Combat abilities across turns until Boss falls (weaken boss HP slightly for clean victory check)
    battle = {
      ...battle,
      grid: battle.grid.map((row, ry) =>
        row.map((cell, rx) =>
          cell && rx === battle.bossPos.x && ry === battle.bossPos.y
            ? {
                ...cell,
                challenges: cell.challenges.map((c) =>
                  c.id === bossChallenge.id && c.monster
                    ? { ...c, monster: { ...c.monster, hp: 14, maxHp: 14 } }
                    : c
                ),
              }
            : cell
        )
      ),
    };

    const strAbility = battle.equippedCombatAbilities.find((a) => a.stat === 'str')!;
    const afterVictory = executeCombatAbilityTurn(battle, strAbility.id, () => 0.1).state;
    expect(afterVictory.status).toBe('victory');
    expect(afterVictory.activeCombatChallengeId).toBeNull();
    expect(afterVictory.monstersSlain).toBe(1);
    expect(afterVictory.goldCollected).toBeGreaterThan(bossChallenge.goldReward);

    // Outcome persists Gold + highestGateCleared only (never XP/levels)
    const saved = applyDungeonRunOutcome(getNormalizedDungeonProgress(profile), afterVictory);
    expect(saved.highestGateCleared).toBe(1);
    expect(saved.gold).toBe(afterVictory.goldCollected);

    // Store purchase still works cleanly
    const buyRing = purchaseDungeonShopItem({ ...saved, gold: 200 }, 'shop_vitality_ring');
    expect('next' in buyRing).toBe(true);
    if ('next' in buyRing) {
      expect(buyRing.next.equippedAccessoryId).toBe('shop_vitality_ring');
    }
  });
});
