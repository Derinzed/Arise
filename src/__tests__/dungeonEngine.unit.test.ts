import { describe, expect, it } from 'vitest';
import {
  applyDailyVitalsRegenIfNeeded,
  applyDungeonRunOutcome,
  applyGateFullClearRewardToRun,
  attemptExplorationChallenge,
  canLeaveCurrentTile,
  canMoveToTile,
  computePlayerCombatStats,
  createSavedGateRecord,
  equipDungeonAbility,
  estimateExplorationChance,
  executeCombatAbilityTurn,
  executeCombatCatchBreath,
  extractPersistentGateProgress,
  extractSavedGateActiveRun,
  generateDungeonRun,
  getCurrentTile,
  getGateFullClearRewardOptions,
  getNormalizedDungeonProgress,
  isGateFullyCleared,
  isTileCleared,
  moveToAdjacentTile,
  purchaseDungeonShopItem,
  resolveAccountDungeonVitals,
  restInDungeonChamber,
  startTileCombat,
  useDungeonPotion,
  useHubDungeonPotion,
} from '../lib/dungeonEngine';
import { createInitialHunterProfile } from '../lib/profileMigration';
import { applyXpAndProgression } from '../lib/progressionEngine';

function createTestRng(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

describe('Solo Leveling Stat-Driven Roguelike Gate Dungeon Engine', () => {
  it('generates procedural connected tile dungeons with 1-4 challenges per tile, 4+4 equipped abilities, and 4 attribute stamina pools', () => {
    const profile = createInitialHunterProfile('hunter_01', 'sung_jinwoo');
    const runA = generateDungeonRun(profile, 1, { seed: 10101 });
    const runB = generateDungeonRun(profile, 1, { seed: 20202 });

    expect(runA.depth).toBe(1);
    expect(runA.seed).toBe(10101);
    expect(runA.gateRank).toBe('E');
    expect(runA.equippedExplorationAbilities).toHaveLength(4);
    expect(runA.equippedCombatAbilities).toHaveLength(4);

    // 4 independent attribute stamina bars
    expect(runA.playerMaxStamina.str).toBeGreaterThan(25);
    expect(runA.playerMaxStamina.agi).toBeGreaterThan(25);
    expect(runA.playerMaxStamina.vit).toBeGreaterThan(25);
    expect(runA.playerMaxStamina.end).toBeGreaterThan(25);
    expect(runA.playerStamina).toEqual(runA.playerMaxStamina);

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

  it('reconstructs identical saved gate layouts from a persisted seed and restores mid-run snapshots accurately', () => {
    const profile = createInitialHunterProfile('hunter_seed', 'gate_archivist');
    const firstEnter = generateDungeonRun(profile, 2, { seed: 987654 });
    const reEnter = generateDungeonRun(profile, 2, { seed: 987654 });

    // Re-entering an old gate with its saved seed reproduces the exact same tiles & challenges
    expect(reEnter.bossPos).toEqual(firstEnter.bossPos);
    const sig1 = JSON.stringify(
      firstEnter.grid.map((r) =>
        r.map((c) => (c ? { name: c.name, kind: c.kind, ch: c.challenges.map((x) => x.title) } : null))
      )
    );
    const sig2 = JSON.stringify(
      reEnter.grid.map((r) =>
        r.map((c) => (c ? { name: c.name, kind: c.kind, ch: c.challenges.map((x) => x.title) } : null))
      )
    );
    expect(sig2).toBe(sig1);

    // Clear a challenge on Entrance, snapshot activeRun, and verify resume restores exact state
    const startTile = getCurrentTile(firstEnter)!;
    const ch = startTile.challenges[0];
    const matchingAb = firstEnter.equippedExplorationAbilities.find((a) => a.stat === ch.focusStat)!;
    const afterStep = attemptExplorationChallenge(firstEnter, ch.id, matchingAb.id, () => 0.05).state;

    const gateRecord = createSavedGateRecord(profile.uid, afterStep, true);
    expect(gateRecord.id).toBe('gate_2');
    expect(gateRecord.seed).toBe(987654);
    expect(gateRecord.activeRun).not.toBeNull();

    const snapshot = extractSavedGateActiveRun(afterStep);
    const syncedProfile = {
      ...profile,
      dungeon: {
        ...getNormalizedDungeonProgress(profile),
        currentHp: afterStep.playerHp,
        currentStamina: { ...afterStep.playerStamina },
        lastVitalsRegenDate: '2026-12-26',
      },
    };
    const resumed = generateDungeonRun(syncedProfile, 2, {
      seed: gateRecord.seed,
      savedRun: snapshot,
      todayDateKey: '2026-12-26',
    });

    expect(resumed.challengesCleared).toBe(1);
    expect(resumed.goldCollected).toBe(afterStep.goldCollected);
    expect(resumed.playerStamina).toEqual(afterStep.playerStamina);
    expect(getCurrentTile(resumed)!.challenges[0].cleared).toBe(true);
    expect(canLeaveCurrentTile(resumed)).toBe(true);
  });

  it('requires attribute stamina for every exploration attempt, consumes it even on failure, and reflects Fresh/Fatigued momentum', () => {
    const profile = createInitialHunterProfile('hunter_stam', 'tactical_hunter');
    const run = generateDungeonRun(profile, 1, { seed: 4242 });
    const startTile = getCurrentTile(run)!;
    const expCh = startTile.challenges.find((c) => c.type === 'exploration')!;
    const strAb = run.equippedExplorationAbilities.find((a) => a.stat === 'str')!;
    const agiAb = run.equippedExplorationAbilities.find((a) => a.stat === 'agi')!;

    expect(strAb.staminaCost).toBeGreaterThan(0);

    // Fresh STR (>=60%) has meaningfully higher chance than Fatigued STR (<25%)
    const freshChance = estimateExplorationChance(run, expCh, strAb);
    const fatiguedRun = {
      ...run,
      playerStamina: { ...run.playerStamina, str: Math.floor(run.playerMaxStamina.str * 0.15) },
    };
    const fatiguedChance = estimateExplorationChance(fatiguedRun, expCh, strAb);
    expect(freshChance).toBeGreaterThan(fatiguedChance + 0.1);

    // Force a FAILED exploration attempt (roll = 0.99): MUST still deduct STR stamina ONLY (not AGI)
    const beforeStr = run.playerStamina.str;
    const beforeAgi = run.playerStamina.agi;
    const afterFail = attemptExplorationChallenge(run, expCh.id, strAb.id, () => 0.99).state;

    expect(afterFail.challengesCleared).toBe(0);
    expect(afterFail.playerStamina.str).toBe(beforeStr - strAb.staminaCost);
    expect(afterFail.playerStamina.agi).toBe(beforeAgi);
    expect(afterFail.playerHp).toBeLessThan(run.playerHp);

    // When STR stamina drops below cost, STR exploration is blocked (prevents spam clicking),
    // while AGI ability remains usable from its own independent AGI stamina bar!
    const depletedStrRun = {
      ...afterFail,
      playerStamina: { ...afterFail.playerStamina, str: 2 },
    };
    const blocked = attemptExplorationChallenge(depletedStrRun, expCh.id, strAb.id, () => 0.01).state;
    expect(blocked.turnsElapsed).toBe(depletedStrRun.turnsElapsed);
    expect(blocked.playerStamina.str).toBe(2);

    const agiClear = attemptExplorationChallenge(depletedStrRun, expCh.id, agiAb.id, () => 0.01).state;
    expect(agiClear.challengesCleared).toBe(1);
    expect(agiClear.playerStamina.agi).toBe(beforeAgi - agiAb.staminaCost);

    // Rest in Chamber recovers all 4 bars at a Gate Miasma HP cost
    const afterRest = restInDungeonChamber(agiClear).state;
    expect(afterRest.playerStamina.str).toBeGreaterThan(agiClear.playerStamina.str);
    expect(afterRest.playerStamina.agi).toBeGreaterThan(agiClear.playerStamina.agi);
    expect(afterRest.playerHp).toBeLessThan(agiClear.playerHp);
  });

  it('locks forward exit until 1 challenge is cleared, while always allowing return backwards to adjacent cleared tiles', () => {
    const profile = createInitialHunterProfile('hunter_02', 'tile_explorer');
    const run = generateDungeonRun(profile, 1, createTestRng(42));
    const startPos = run.playerPos;
    const startTile = getCurrentTile(run)!;

    const adj = [
      { x: startPos.x + 1, y: startPos.y },
      { x: startPos.x - 1, y: startPos.y },
      { x: startPos.x, y: startPos.y + 1 },
      { x: startPos.x, y: startPos.y - 1 },
    ].find((pt) => run.grid[pt.y]?.[pt.x] !== null)!;

    // On Entrance with 0 cleared challenges, cannot leave to uncleared adjacent tile
    expect(canLeaveCurrentTile(run)).toBe(false);
    expect(canMoveToTile(run, adj.x, adj.y)).toBe(false);
    const blockedMove = moveToAdjacentTile(run, adj.x, adj.y).state;
    expect(blockedMove.playerPos).toEqual(startPos);

    // Clear 1 challenge on Entrance -> Entrance is now cleared and player can advance into adj
    const expCh = startTile.challenges.find((c) => c.type === 'exploration')!;
    const matchingAb = run.equippedExplorationAbilities.find((a) => a.stat === expCh.focusStat)!;
    const afterClear = attemptExplorationChallenge(run, expCh.id, matchingAb.id, () => 0.05).state;

    expect(afterClear.challengesCleared).toBe(1);
    expect(afterClear.goldCollected).toBeGreaterThan(0);
    expect(canLeaveCurrentTile(afterClear)).toBe(true);
    expect(isTileCleared(getCurrentTile(afterClear))).toBe(true);
    expect(canMoveToTile(afterClear, adj.x, adj.y)).toBe(true);

    const moved = moveToAdjacentTile(afterClear, adj.x, adj.y).state;
    expect(moved.playerPos).toEqual(adj);

    // Now on new uncleared tile (0 challenges cleared here):
    expect(canLeaveCurrentTile(moved)).toBe(false);

    // Advancing to any OTHER uncleared neighbor is still blocked
    const nextUncleared = [
      { x: adj.x + 1, y: adj.y },
      { x: adj.x - 1, y: adj.y },
      { x: adj.x, y: adj.y + 1 },
      { x: adj.x, y: adj.y - 1 },
    ].find(
      (pt) =>
        (pt.x !== startPos.x || pt.y !== startPos.y) &&
        moved.grid[pt.y]?.[pt.x] !== null &&
        !isTileCleared(moved.grid[pt.y]?.[pt.x])
    );
    if (nextUncleared) {
      expect(canMoveToTile(moved, nextUncleared.x, nextUncleared.y)).toBe(false);
      const blockedForward = moveToAdjacentTile(moved, nextUncleared.x, nextUncleared.y).state;
      expect(blockedForward.playerPos).toEqual(adj);
    }

    // Returning backwards to the cleared Entrance tile IS allowed (and does not grant free stamina)
    expect(canMoveToTile(moved, startPos.x, startPos.y)).toBe(true);
    const staminaBeforeBacktrack = {
      ...moved.playerStamina,
      str: Math.max(0, moved.playerStamina.str - 10),
    };
    const backtracked = moveToAdjacentTile(
      { ...moved, playerStamina: staminaBeforeBacktrack },
      startPos.x,
      startPos.y
    ).state;
    expect(backtracked.playerPos).toEqual(startPos);
    expect(backtracked.playerStamina).toEqual(staminaBeforeBacktrack);
  });

  it('scales in-game STR/AGI/VIT/END & per-stat stamina pools directly from exercises AND equipped Quest + Store gear', () => {
    let profile = createInitialHunterProfile('hunter_03', 'stat_master');
    const baseStats = computePlayerCombatStats(profile);

    profile = { ...profile, workoutsCompleted: 7 };
    const progressed = applyXpAndProgression(profile, 3500, '2026-12-24').profile;

    expect(progressed.unlockedGearIds).toContain('weapon_quest_frostbite');
    expect(progressed.unlockedGearIds).toContain('armor_quest_gatebreaker');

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
    expect(boosted.maxStamina.str).toBeGreaterThan(baseStats.maxStamina.str);
    expect(boosted.maxStamina.vit).toBeGreaterThan(baseStats.maxStamina.vit);

    const runLow = generateDungeonRun(createInitialHunterProfile('low', 'low_user'), 3, { seed: 777 });
    const runHigh = generateDungeonRun(equipped, 3, { seed: 777 });
    const chLow = getCurrentTile(runLow)!.challenges[0];
    const chHigh = getCurrentTile(runHigh)!.challenges[0];
    const abLow = runLow.equippedExplorationAbilities.find((a) => a.stat === chLow.focusStat)!;
    const abHigh = runHigh.equippedExplorationAbilities.find((a) => a.stat === chHigh.focusStat)!;
    expect(estimateExplorationChance(runHigh, chHigh, abHigh)).toBeGreaterThan(
      estimateExplorationChance(runLow, chLow, abLow)
    );
  });

  it('aligns every Quest and Store gear bonus 1:1 with STR/AGI/VIT/END with zero hidden combat modifiers', () => {
    const baseProfile = createInitialHunterProfile('hunter_1to1', 'exact_builder');
    const equippedProfile = {
      ...baseProfile,
      level: 5,
      stats: { str: 14, agi: 12, vit: 15, end: 11 },
      unlockedGearIds: [
        ...baseProfile.unlockedGearIds,
        'weapon_quest_frostbite',
        'armor_quest_gatebreaker',
        'cloak_cobalt_mantle',
        'title_wolf_slayer',
      ],
      avatar: {
        ...baseProfile.avatar,
        // weapon_quest_frostbite: { str: 5, agi: 3 }
        weaponId: 'weapon_quest_frostbite',
        // armor_quest_gatebreaker: { vit: 8, end: 5 }
        armorId: 'armor_quest_gatebreaker',
        // cloak_cobalt_mantle: { agi: 3, end: 3 }
        cloakId: 'cloak_cobalt_mantle',
        // title_wolf_slayer: { vit: 3, end: 3 }
        title: 'Iron Will',
      },
      dungeon: {
        ...getNormalizedDungeonProgress(baseProfile),
        // shop_endurance_charm: { agi: 2, end: 3 }
        ownedShopItemIds: ['shop_endurance_charm', 'shop_iron_dagger'],
        equippedAccessoryId: 'shop_endurance_charm',
        // shop_iron_dagger ({ str: 2, agi: 1 } = 3) is weaker than weapon_quest_frostbite (8)
        equippedShopWeaponId: 'shop_iron_dagger',
      },
    };

    const computed = computePlayerCombatStats(equippedProfile);

    // Exact 1:1 gearStatBonuses across active weapon + armor + cloak + title + accessory
    expect(computed.activeWeaponName).toBe("Striker's Frostbite Blade");
    expect(computed.gearStatBonuses).toEqual({
      str: 5,
      agi: 3 + 3 + 2,
      vit: 8 + 3,
      end: 5 + 3 + 3 + 3,
    });

    // Exact 1:1 effectiveStats = baseStats + gearStatBonuses
    expect(computed.effectiveStats).toEqual({
      str: 14 + 5,
      agi: 12 + 8,
      vit: 15 + 11,
      end: 11 + 14,
    });

    // Derived combat & stamina formulas must derive strictly from effectiveStats + level
    const eff = computed.effectiveStats;
    expect(computed.maxHp).toBe(50 + 5 * 12 + eff.vit * 6);
    expect(computed.attack).toBe(4 + 5 * 2 + eff.str * 2);
    expect(computed.defense).toBe(5 + Math.floor(eff.vit * 0.85));
    expect(computed.critChance).toBeCloseTo(0.04 + eff.agi * 0.008, 6);
    expect(computed.dodgeChance).toBeCloseTo(0.01 + eff.agi * 0.0055, 6);
    expect(computed.maxStamina).toEqual({
      str: 18 + 5 * 2 + Math.round(eff.str * 1.6) + Math.round(eff.end * 0.8),
      agi: 18 + 5 * 2 + Math.round(eff.agi * 1.6) + Math.round(eff.end * 0.8),
      vit: 18 + 5 * 2 + Math.round(eff.vit * 1.6) + Math.round(eff.end * 0.8),
      end: 18 + 5 * 2 + Math.round(eff.end * 1.6) + Math.round(eff.end * 0.8),
    });

    // Store weapon auto-equips over weaker starter quest weapon ({ str: 1 } < { str: 4, agi: 2 })
    const shopWeaponProfile = {
      ...baseProfile,
      dungeon: {
        ...getNormalizedDungeonProgress(baseProfile),
        ownedShopItemIds: ['shop_steel_blade'],
        equippedShopWeaponId: 'shop_steel_blade',
      },
    };
    const shopStats = computePlayerCombatStats(shopWeaponProfile);
    expect(shopStats.activeWeaponName).toBe('Guild Steel Shortsword');
    expect(shopStats.gearStatBonuses).toEqual({ str: 4, agi: 2, vit: 1, end: 0 });
  });

  it('unlocks new Exploration & Combat abilities as level increases while enforcing 4+4 (8) equipped cap', () => {
    const profile = createInitialHunterProfile('hunter_04', 'skill_collector');
    const prog = getNormalizedDungeonProgress(profile);

    const lockedExp = equipDungeonAbility(prog, 1, 'exp_str_2');
    expect('error' in lockedExp).toBe(true);
    const lockedCmb = equipDungeonAbility(prog, 1, 'cmb_str_2');
    expect('error' in lockedCmb).toBe(true);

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

  it('runs turn-based combat with 4 attribute stamina bars, Catch Breath, END rally, Stamina Potion refill, Gold-only rewards, and steep Gate scaling', () => {
    const profile = createInitialHunterProfile('hunter_05', 'gate_slayer');
    const gate1 = generateDungeonRun(profile, 1, { seed: 1515 });
    const gate6 = generateDungeonRun(profile, 6, { seed: 1515 });

    const boss1 = gate1.grid[gate1.bossPos.y][gate1.bossPos.x]!.challenges.find(
      (c) => c.monster?.isBoss
    )!.monster!;
    const boss6 = gate6.grid[gate6.bossPos.y][gate6.bossPos.x]!.challenges.find(
      (c) => c.monster?.isBoss
    )!.monster!;
    expect(boss6.maxHp).toBeGreaterThan(boss1.maxHp * 3);
    expect(boss6.attack).toBeGreaterThan(boss1.attack * 3);

    const bossRun = {
      ...gate1,
      playerPos: gate1.bossPos,
      playerHp: 60,
      playerStamina: { str: 10, agi: 12, vit: 15, end: 20 },
    };
    const bossTile = getCurrentTile(bossRun)!;
    const bossChallenge = bossTile.challenges.find((c) => c.monster?.isBoss)!;

    // Potions heal HP & refill all 4 Attribute Stamina bars
    const healed = useDungeonPotion(bossRun, 'health').state;
    expect(healed.playerHp).toBeGreaterThan(60);
    const energized = useDungeonPotion(healed, 'stamina').state;
    expect(energized.playerStamina.str).toBeGreaterThan(10);
    expect(energized.playerStamina.agi).toBeGreaterThan(12);
    expect(energized.playerStamina.vit).toBeGreaterThan(15);
    expect(energized.playerStamina.end).toBeGreaterThan(20);

    // Start turn-based combat inside tile
    let battle = startTileCombat(energized, bossChallenge.id).state;
    expect(battle.activeCombatChallengeId).toBe(bossChallenge.id);
    expect(canLeaveCurrentTile(battle)).toBe(false);

    // Catch Breath recovers depleted stamina across all 4 bars while bracing
    const tiredBattle = {
      ...battle,
      playerStamina: { str: 4, agi: 4, vit: 4, end: 4 },
    };
    const afterBreath = executeCombatCatchBreath(tiredBattle, () => 0.99).state;
    expect(afterBreath.playerStamina.str).toBeGreaterThan(4);
    expect(afterBreath.playerStamina.agi).toBeGreaterThan(4);
    expect(afterBreath.playerStamina.vit).toBeGreaterThan(4);
    expect(afterBreath.playerStamina.end).toBeGreaterThan(4);

    // END Combat ability spends END stamina and rallies STR/AGI/VIT stamina
    const endAbility = battle.equippedCombatAbilities.find((a) => a.stat === 'end')!;
    const afterEndStrike = executeCombatAbilityTurn(
      { ...afterBreath, playerStamina: { str: 10, agi: 10, vit: 10, end: 30 } },
      endAbility.id,
      () => 0.99
    ).state;
    expect(afterEndStrike.playerStamina.end).toBe(30 - endAbility.staminaCost);
    expect(afterEndStrike.playerStamina.str).toBeGreaterThan(10);
    expect(afterEndStrike.playerStamina.agi).toBeGreaterThan(10);
    expect(afterEndStrike.playerStamina.vit).toBeGreaterThan(10);

    // Finish Boss with STR ability to verify victory & Gold-only outcome persistence
    battle = {
      ...afterEndStrike,
      grid: afterEndStrike.grid.map((row, ry) =>
        row.map((cell, rx) =>
          cell && rx === afterEndStrike.bossPos.x && ry === afterEndStrike.bossPos.y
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
    const preStr = battle.playerStamina.str;
    const afterVictory = executeCombatAbilityTurn(battle, strAbility.id, () => 0.1).state;
    expect(afterVictory.status).toBe('victory');
    expect(afterVictory.playerStamina.str).toBe(preStr - strAbility.staminaCost);
    expect(afterVictory.activeCombatChallengeId).toBeNull();
    expect(afterVictory.monstersSlain).toBe(1);
    expect(afterVictory.goldCollected).toBeGreaterThan(bossChallenge.goldReward);

    const saved = applyDungeonRunOutcome(getNormalizedDungeonProgress(profile), afterVictory);
    expect(saved.highestGateCleared).toBe(1);
    expect(saved.gold).toBe(afterVictory.goldCollected);

    const buyRing = purchaseDungeonShopItem({ ...saved, gold: 200 }, 'shop_vitality_ring');
    expect('next' in buyRing).toBe(true);
    if ('next' in buyRing) {
      expect(buyRing.next.equippedAccessoryId).toBe('shop_vitality_ring');
    }
  });

  it('shares account-wide HP & 4-attribute Stamina across all Gates, supports Hub potions, and regenerates 100% at 00:00 each morning', () => {
    const baseProfile = createInitialHunterProfile('hunter_vitals', 'shared_vitals_hero');
    const maxStats = computePlayerCombatStats(baseProfile);

    // Day 1: Enter Gate 1, lose HP & stamina, save outcome
    const day1 = '2026-12-26';
    const gate1 = generateDungeonRun(baseProfile, 1, { seed: 3030, todayDateKey: day1 });
    expect(gate1.playerHp).toBe(maxStats.maxHp);
    expect(gate1.playerStamina).toEqual(maxStats.maxStamina);

    const batteredGate1 = {
      ...gate1,
      playerHp: 42,
      playerStamina: { str: 5, agi: 12, vit: 18, end: 9 },
      status: 'victory' as const,
    };
    const afterGate1Dungeon = applyDungeonRunOutcome(
      getNormalizedDungeonProgress(baseProfile),
      batteredGate1,
      day1
    );
    expect(afterGate1Dungeon.currentHp).toBe(42);
    expect(afterGate1Dungeon.currentStamina).toEqual({ str: 5, agi: 12, vit: 18, end: 9 });
    expect(afterGate1Dungeon.lastVitalsRegenDate).toBe(day1);

    // Same day: entering Gate 2 starts with the exact shared account HP & 4 Stamina bars
    const profileAfterGate1 = { ...baseProfile, dungeon: afterGate1Dungeon };
    const gate2SameDay = generateDungeonRun(profileAfterGate1, 2, {
      seed: 4040,
      todayDateKey: day1,
    });
    expect(gate2SameDay.playerHp).toBe(42);
    expect(gate2SameDay.playerStamina).toEqual({ str: 5, agi: 12, vit: 18, end: 9 });

    // Same day: Hub potion heals account-wide HP before entering another Gate
    const hubHeal = useHubDungeonPotion(profileAfterGate1, 'health', day1);
    expect('next' in hubHeal).toBe(true);
    if ('next' in hubHeal) {
      expect(hubHeal.next.currentHp).toBeGreaterThan(42);
      expect(hubHeal.next.healthPotions).toBe(afterGate1Dungeon.healthPotions - 1);

      const healedProfile = { ...baseProfile, dungeon: hubHeal.next };
      const sameDayCheck = applyDailyVitalsRegenIfNeeded(healedProfile, day1);
      expect(sameDayCheck.regened).toBe(false);

      // Next morning (00:00 rollover -> 2026-12-27): HP & all 4 Stamina bars restore to 100%
      const day2 = '2026-12-27';
      const morningVitals = resolveAccountDungeonVitals(healedProfile, day2);
      expect(morningVitals.needsMorningRegen).toBe(true);
      expect(morningVitals.isNewMorning).toBe(true);
      expect(morningVitals.hp).toBe(maxStats.maxHp);
      expect(morningVitals.stamina).toEqual(maxStats.maxStamina);

      const morningRegen = applyDailyVitalsRegenIfNeeded(healedProfile, day2);
      expect(morningRegen.regened).toBe(true);
      expect(morningRegen.isNewMorning).toBe(true);
      expect(morningRegen.dungeon.currentHp).toBe(maxStats.maxHp);
      expect(morningRegen.dungeon.currentStamina).toEqual(maxStats.maxStamina);
      expect(morningRegen.dungeon.lastVitalsRegenDate).toBe(day2);

      // Resuming a paused Gate snapshot after 00:00 morning regen uses the restored 100% account vitals
      const pausedSnapshot = extractSavedGateActiveRun(batteredGate1);
      const resumedNextMorning = generateDungeonRun(
        { ...baseProfile, dungeon: morningRegen.dungeon },
        1,
        { seed: 3030, savedRun: pausedSnapshot, todayDateKey: day2 }
      );
      expect(resumedNextMorning.playerHp).toBe(maxStats.maxHp);
      expect(resumedNextMorning.playerStamina).toEqual(maxStats.maxStamina);
    }
  });

  it('persists account-bound cleared challenges & explored tiles across re-entries and prevents collecting rewards twice', () => {
    const profile = createInitialHunterProfile('hunter_perm', 'permanent_crawler');
    const firstRun = generateDungeonRun(profile, 1, { seed: 778899, todayDateKey: '2026-12-26' });
    const startTile = getCurrentTile(firstRun)!;
    const expCh = startTile.challenges.find((c) => c.type === 'exploration')!;
    const matchAb = firstRun.equippedExplorationAbilities.find((a) => a.stat === expCh.focusStat)!;

    // Clear 1 exploration challenge on Entrance
    const afterClear = attemptExplorationChallenge(firstRun, expCh.id, matchAb.id, () => 0.05).state;
    expect(afterClear.goldCollected).toBeGreaterThan(0);

    // Move to an adjacent tile to discover more rooms
    const adj = [
      { x: firstRun.playerPos.x + 1, y: firstRun.playerPos.y },
      { x: firstRun.playerPos.x - 1, y: firstRun.playerPos.y },
      { x: firstRun.playerPos.x, y: firstRun.playerPos.y + 1 },
      { x: firstRun.playerPos.x, y: firstRun.playerPos.y - 1 },
    ].find((pt) => afterClear.grid[pt.y]?.[pt.x] !== null)!;
    const afterMove = moveToAdjacentTile(afterClear, adj.x, adj.y).state;

    // Extract permanent account-bound gate progress & simulate Boss clear saved to Firestore
    const persistent = extractPersistentGateProgress(afterMove);
    expect(persistent.claimedChallengeIds).toContain(expCh.id);
    expect(persistent.clearedTileIds).toContain(`tile_${firstRun.playerPos.x}_${firstRun.playerPos.y}`);
    expect(persistent.visitedTileIds).toContain(`tile_${adj.x}_${adj.y}`);
    expect(persistent.discoveredTileIds.length).toBeGreaterThanOrEqual(2);
    expect(persistent.totalChallengeCount).toBeGreaterThanOrEqual(8);

    // Re-enter the already-cleared Gate (with NO activeRun snapshot!)
    const reEntered = generateDungeonRun(profile, 1, {
      seed: 778899,
      persistentGate: {
        cleared: true,
        claimedChallengeIds: persistent.claimedChallengeIds,
        discoveredTileIds: persistent.discoveredTileIds,
        visitedTileIds: persistent.visitedTileIds,
        clearedTileIds: persistent.clearedTileIds,
      },
      todayDateKey: '2026-12-26',
    });

    expect(reEntered.alreadyCleared).toBe(true);
    // Previously cleared Entrance challenge MUST remain visible & marked cleared (never hidden/wiped)
    const reStartTile = getCurrentTile(reEntered)!;
    const reExpCh = reStartTile.challenges.find((c) => c.id === expCh.id)!;
    expect(reExpCh.cleared).toBe(true);
    expect(reStartTile.clearedForTravel).toBe(true);
    // Because Entrance already has 1 completed challenge, player can immediately travel through it on re-entry!
    expect(canLeaveCurrentTile(reEntered)).toBe(true);
    expect(canMoveToTile(reEntered, adj.x, adj.y)).toBe(true);
    const walkedOut = moveToAdjacentTile(reEntered, adj.x, adj.y).state;
    expect(walkedOut.playerPos).toEqual(adj);

    // Previously visited neighbor tile stays visited & revealed
    expect(reEntered.grid[adj.y][adj.x]!.visited).toBe(true);
    expect(reEntered.grid[adj.y][adj.x]!.revealed).toBe(true);
    // Boss challenge is permanently locked cleared on an already-cleared gate (even for legacy saves)
    const bossTile = reEntered.grid[reEntered.bossPos.y][reEntered.bossPos.x]!;
    const bossChallenge = bossTile.challenges.find((c) => c.monster?.isBoss)!;
    expect(bossChallenge.cleared).toBe(true);
    expect(bossChallenge.monster!.hp).toBe(0);

    // Legacy cleared gate (saved before clearedTileIds / claimedChallengeIds existed) still lets player travel along Entrance -> Boss path
    const legacyReEntry = generateDungeonRun(profile, 1, {
      seed: 778899,
      persistentGate: {
        cleared: true,
        claimedChallengeIds: [],
        discoveredTileIds: [],
        visitedTileIds: [],
        clearedTileIds: [],
      },
      todayDateKey: '2026-12-26',
    });
    expect(canLeaveCurrentTile(legacyReEntry)).toBe(true);
    expect(getCurrentTile(legacyReEntry)!.clearedForTravel).toBe(true);
    // Side challenges remain unclaimed so player can still explore & loot them once
    expect(getCurrentTile(legacyReEntry)!.challenges.every((c) => !c.cleared)).toBe(true);

    // Attempting an already-claimed exploration challenge or Boss fight yields ZERO duplicate rewards
    const retryExp = attemptExplorationChallenge(reEntered, expCh.id, matchAb.id, () => 0.01).state;
    expect(retryExp.goldCollected).toBe(0);
    expect(retryExp.turnsElapsed).toBe(reEntered.turnsElapsed);

    const retryBoss = startTileCombat(
      { ...reEntered, playerPos: reEntered.bossPos },
      bossChallenge.id
    ).state;
    expect(retryBoss.activeCombatChallengeId).toBeNull();
  });

  it('generates uniform difficulty per Gate depth across independent player seeds while weaving unique multi-biome layouts', () => {
    const playerA = createInitialHunterProfile('hunter_a', 'player_alpha');
    const playerB = createInitialHunterProfile('hunter_b', 'player_beta');

    const gate1A = generateDungeonRun(playerA, 1, { seed: 111222 });
    const gate1B = generateDungeonRun(playerB, 1, { seed: 888999 });

    const tilesA = gate1A.grid.flat().filter((t): t is NonNullable<typeof t> => t !== null);
    const tilesB = gate1B.grid.flat().filter((t): t is NonNullable<typeof t> => t !== null);

    // 1) Procedurally unique layouts & woven multi-biome variety per user
    const coordsA = tilesA.map((t) => `${t.x},${t.y}`).sort().join('|');
    const coordsB = tilesB.map((t) => `${t.x},${t.y}`).sort().join('|');
    expect(coordsA).not.toBe(coordsB);

    const biomesA = new Set(tilesA.map((t) => t.biome));
    const biomesB = new Set(tilesB.map((t) => t.biome));
    expect(biomesA.size).toBeGreaterThanOrEqual(2);
    expect(biomesB.size).toBeGreaterThanOrEqual(2);

    // Same seed deterministically reproduces the exact same biomes
    const gate1ARepeat = generateDungeonRun(playerA, 1, { seed: 111222 });
    const repeatBiomes = gate1ARepeat.grid
      .flat()
      .filter((t): t is NonNullable<typeof t> => t !== null)
      .map((t) => `${t.id}:${t.biome}`);
    expect(repeatBiomes).toEqual(tilesA.map((t) => `${t.id}:${t.biome}`));

    // 2) Uniform Gate 1 difficulty across both players:
    // Identical room count, total challenge count, combat/exploration split, ratings, hazard damage, and enemy/boss stats!
    expect(tilesA.length).toBe(tilesB.length);
    expect(gate1A.totalChallengeCount).toBe(gate1B.totalChallengeCount);

    const allChA = tilesA.flatMap((t) => t.challenges);
    const allChB = tilesB.flatMap((t) => t.challenges);
    const expA = allChA.filter((c) => c.type === 'exploration');
    const expB = allChB.filter((c) => c.type === 'exploration');
    const mobA = allChA.filter((c) => c.type === 'combat' && !c.monster?.isBoss);
    const mobB = allChB.filter((c) => c.type === 'combat' && !c.monster?.isBoss);
    const bossA = allChA.find((c) => c.monster?.isBoss)!.monster!;
    const bossB = allChB.find((c) => c.monster?.isBoss)!.monster!;

    expect(expA.length).toBe(expB.length);
    expect(mobA.length).toBe(mobB.length);

    expect(expA.map((c) => c.difficultyRating).sort((x, y) => x - y)).toEqual(
      expB.map((c) => c.difficultyRating).sort((x, y) => x - y)
    );
    expect(expA.map((c) => c.hazardDamage).sort((x, y) => x - y)).toEqual(
      expB.map((c) => c.hazardDamage).sort((x, y) => x - y)
    );
    expect(mobA.map((c) => ({ hp: c.monster!.maxHp, atk: c.monster!.attack, def: c.monster!.defense }))).toEqual(
      mobB.map((c) => ({ hp: c.monster!.maxHp, atk: c.monster!.attack, def: c.monster!.defense }))
    );
    expect({ hp: bossA.maxHp, atk: bossA.attack, def: bossA.defense }).toEqual({
      hp: bossB.maxHp,
      atk: bossB.attack,
      def: bossB.defense,
    });
  });

  it('detects 100% Gate completion, offers 2 scaled mastery rewards, and allows post-100% free exploration with zero new challenges', () => {
    const profile = createInitialHunterProfile('hunter_100', 'master_crawler');
    const run = generateDungeonRun(profile, 3, { seed: 554433, todayDateKey: '2026-12-26' });

    // Not 100% cleared initially
    expect(isGateFullyCleared(run)).toBe(false);
    expect(run.fullClearRewardClaimed).toBe(false);

    // 2 distinct depth-scaled reward choices
    const [goldChoice, supplyChoice] = getGateFullClearRewardOptions(3);
    expect(goldChoice.id).toBe('gold_hoard');
    expect(goldChoice.goldBonus).toBe(90 + 3 * 55);
    expect(supplyChoice.id).toBe('supply_cache');
    expect(supplyChoice.restoreFullVitals).toBe(true);
    expect(supplyChoice.healthPotions).toBeGreaterThanOrEqual(1);
    expect(supplyChoice.greaterHealthPotions).toBeGreaterThanOrEqual(1);
    expect(supplyChoice.staminaPotions).toBeGreaterThanOrEqual(2);

    // Clear all challenges except 1 -> still not 100%
    const allChallengeIds: string[] = [];
    for (const row of run.grid) {
      for (const tile of row) {
        if (!tile) continue;
        for (const ch of tile.challenges) {
          allChallengeIds.push(ch.id);
        }
      }
    }
    expect(allChallengeIds.length).toBe(run.totalChallengeCount);

    const almostDoneWithClearedBoss = generateDungeonRun(profile, 3, {
      seed: 554433,
      persistentGate: {
        cleared: true,
        claimedChallengeIds: allChallengeIds.slice(1),
        discoveredTileIds: [],
        visitedTileIds: [],
        clearedTileIds: [],
        fullClearRewardClaimed: false,
      },
      todayDateKey: '2026-12-26',
    });
    expect(isGateFullyCleared(almostDoneWithClearedBoss)).toBe(false);

    const almostDoneBeforeBoss = generateDungeonRun(profile, 3, {
      seed: 554433,
      persistentGate: {
        cleared: false,
        claimedChallengeIds: allChallengeIds.slice(0, -1),
        discoveredTileIds: [],
        visitedTileIds: [],
        clearedTileIds: [],
        fullClearRewardClaimed: false,
      },
      todayDateKey: '2026-12-26',
    });
    expect(isGateFullyCleared(almostDoneBeforeBoss)).toBe(false);

    // Clear literally every challenge -> 100% cleared detected!
    const fullyClearedRun = generateDungeonRun(profile, 3, {
      seed: 554433,
      persistentGate: {
        cleared: true,
        claimedChallengeIds: allChallengeIds,
        discoveredTileIds: [],
        visitedTileIds: [],
        clearedTileIds: [],
        fullClearRewardClaimed: false,
      },
      todayDateKey: '2026-12-26',
    });
    expect(isGateFullyCleared(fullyClearedRun)).toBe(true);
    expect(fullyClearedRun.fullClearRewardClaimed).toBe(false);

    // Claiming Elixir Cache restores 100% HP & Stamina, adds potions, marks claimed, and spawns zero new challenges
    const depletedFullRun = {
      ...fullyClearedRun,
      playerHp: 12,
      playerStamina: { str: 2, agi: 3, vit: 4, end: 5 },
    };
    const afterSupplyClaim = applyGateFullClearRewardToRun(depletedFullRun, 'supply_cache');
    expect(afterSupplyClaim.fullClearRewardClaimed).toBe(true);
    expect(afterSupplyClaim.playerHp).toBe(afterSupplyClaim.playerMaxHp);
    expect(afterSupplyClaim.playerStamina).toEqual(afterSupplyClaim.playerMaxStamina);
    expect(afterSupplyClaim.healthPotions).toBe(
      depletedFullRun.healthPotions + supplyChoice.healthPotions
    );
    expect(afterSupplyClaim.greaterHealthPotions).toBe(
      depletedFullRun.greaterHealthPotions + supplyChoice.greaterHealthPotions
    );
    expect(afterSupplyClaim.staminaPotions).toBe(
      depletedFullRun.staminaPotions + supplyChoice.staminaPotions
    );
    expect(isGateFullyCleared(afterSupplyClaim)).toBe(true);

    // Claiming Gold Hoard marks claimed without double-adding to run.goldCollected
    const afterGoldClaim = applyGateFullClearRewardToRun(fullyClearedRun, 'gold_hoard');
    expect(afterGoldClaim.fullClearRewardClaimed).toBe(true);
    expect(afterGoldClaim.goldCollected).toBe(fullyClearedRun.goldCollected);

    // Re-entering the 100% mastered Gate keeps reward permanently claimed, all tiles freely explorable, and zero new challenges
    const persistent = extractPersistentGateProgress(afterSupplyClaim);
    const reEnteredMastered = generateDungeonRun(profile, 3, {
      seed: 554433,
      persistentGate: {
        cleared: true,
        claimedChallengeIds: persistent.claimedChallengeIds,
        discoveredTileIds: persistent.discoveredTileIds,
        visitedTileIds: persistent.visitedTileIds,
        clearedTileIds: persistent.clearedTileIds,
        fullClearRewardClaimed: true,
      },
      todayDateKey: '2026-12-26',
    });
    expect(isGateFullyCleared(reEnteredMastered)).toBe(true);
    expect(reEnteredMastered.fullClearRewardClaimed).toBe(true);
    expect(reEnteredMastered.totalChallengeCount).toBe(allChallengeIds.length);
    expect(canLeaveCurrentTile(reEnteredMastered)).toBe(true);
    const allTiles = reEnteredMastered.grid
      .flat()
      .filter((t): t is NonNullable<typeof t> => t !== null);
    expect(allTiles.every((t) => t.clearedForTravel && t.challenges.every((c) => c.cleared))).toBe(
      true
    );
  });

  it('generates deterministic per-seed random fantasy-themed Boss names that persist in SavedDungeonGate while keeping boss stats uniform', () => {
    const profile = createInitialHunterProfile('hunter_boss', 'boss_hunter');
    const runA = generateDungeonRun(profile, 1, { seed: 10101, todayDateKey: '2026-12-27' });
    const runASameSeed = generateDungeonRun(profile, 1, { seed: 10101, todayDateKey: '2026-12-27' });
    const runB = generateDungeonRun(profile, 1, { seed: 987654, todayDateKey: '2026-12-27' });
    const frostRun = generateDungeonRun(profile, 8, { seed: 10101, todayDateKey: '2026-12-27' });

    const getBoss = (r: ReturnType<typeof generateDungeonRun>) =>
      r.grid
        .flat()
        .filter((t): t is NonNullable<typeof t> => t !== null)
        .flatMap((t) => t.challenges)
        .find((c) => c.monster?.isBoss)!.monster!;

    const bossA = getBoss(runA);
    const bossASame = getBoss(runASameSeed);
    const bossB = getBoss(runB);
    const frostBoss = getBoss(frostRun);

    // Deterministic per seed + depth
    expect(bossA.name).toBe(bossASame.name);
    // Varies across seeds & themes
    expect(bossA.name).not.toBe(bossB.name);
    expect(frostBoss.name).not.toBe(bossA.name);
    // SavedDungeonGate preserves the exact generated fantasy boss name
    const savedA = createSavedGateRecord(profile.uid, runA, true);
    expect(savedA.bossName).toBe(bossA.name);
    expect(savedA.bossName.length).toBeLessThanOrEqual(80);
    // Uniform combat stats across seeds at same depth
    expect({ hp: bossA.maxHp, atk: bossA.attack, def: bossA.defense }).toEqual({
      hp: bossB.maxHp,
      atk: bossB.attack,
      def: bossB.defense,
    });
  });
});
