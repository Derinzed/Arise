import fs from 'fs';
import path from 'path';
import { describe, expect, it } from 'vitest';
import { validatePasswordInput, validateUsernameInput } from '../firebase/authService';
import { formatFirestoreUserError } from '../firebase/errors';
import {
  buildFullClearRewardCommitPayloads,
  buildGateCompletionCommitPayloads,
  sanitizeDungeonProgressForFirestore,
} from '../firebase/hunterRepository';
import { DEFAULT_DUNGEON_PROGRESS } from '../lib/profileMigration';
import type { SavedDungeonGate } from '../types/arise';

describe('Firestore Security Rules & Blueprint Contract (Security TDD)', () => {
  const rulesPath = path.resolve(process.cwd(), 'firestore.rules');
  const blueprintPath = path.resolve(process.cwd(), 'firebase-blueprint.json');
  const rules = fs.readFileSync(rulesPath, 'utf8');
  const blueprint = JSON.parse(fs.readFileSync(blueprintPath, 'utf8')) as {
    entities: Record<string, unknown>;
    firestore: Record<string, { schema: { $ref: string } }>;
  };

  it('enforces global default-deny safety net and rules_version 2', () => {
    expect(rules).toContain("rules_version = '2';");
    expect(rules).toMatch(/match \/\{document=\*\*\}\s*\{\s*allow read, write: if false;\s*\}/);
  });

  it('covers every collection declared in firebase-blueprint.json', () => {
    expect(Object.keys(blueprint.firestore)).toEqual(
      expect.arrayContaining([
        '/system/adminBootstrap',
        '/usernames/{usernameLower}',
        '/admins/{adminUid}',
        '/hunters/{hunterId}',
        '/hunters/{hunterId}/monthlyPlans/{planId}',
        '/hunters/{hunterId}/gates/{gateId}',
      ])
    );

    expect(rules).toContain('match /system/adminBootstrap');
    expect(rules).toContain('match /usernames/{usernameLower}');
    expect(rules).toContain('match /admins/{adminUid}');
    expect(rules).toContain('match /hunters/{hunterId}');
    expect(rules).toContain('match /monthlyPlans/{planId}');
    expect(rules).toContain('match /gates/{gateId}');
  });

  it('enforces atomic one-time admin bootstrap lock, shadow field guards, server timestamps, and terminal plan locking', () => {
    // Password-only traditional auth & zero email-string admin bypass
    expect(rules).toContain("request.auth.token.firebase.sign_in_provider == 'password'");
    expect(rules).not.toContain('WWJD144000@gmail.com');

    // One-time atomic bootstrap lock via existsAfter / getAfter and immutable /system/adminBootstrap
    expect(rules).toContain('!isAdminClaimed()');
    expect(rules).toContain('existsAfter(/databases/$(database)/documents/system/adminBootstrap)');
    expect(rules).toContain('existsAfter(/databases/$(database)/documents/admins/$(request.auth.uid))');
    expect(rules).toContain('allow update, delete: if false;');

    // Shadow field guard: hasOnly + affectedKeys().hasOnly()
    expect(rules).toContain('data.keys().hasOnly(');
    expect(rules).toContain('incoming().diff(existing()).affectedKeys().hasOnly(');

    // Temporal integrity: strict server timestamp enforcement
    expect(rules).toContain('incoming().createdAt == request.time');
    expect(rules).toContain('incoming().updatedAt == request.time');

    // Terminal state lock on completed monthly plans
    expect(rules).toContain("existing().status != 'completed'");

    // PII isolation: hunters list restricted strictly to admins
    expect(rules).toMatch(/match \/hunters\/\{hunterId\}[\s\S]*?allow list: if isAdmin\(\);/);

    // Separated create-time full key guard and update-time affectedKeys allowlist
    expect(rules).toContain('function isValidNewHunterKeys(');
    expect(rules).toContain('function isValidDungeonMap(');
    expect(rules).toContain('function isValidSavedGate(');
    expect(rules).toContain('function isValidStaminaMap(');
    expect(rules).toContain('incoming().seed == existing().seed');
    expect(rules).toContain('equippedExplorationAbilityIds');
    expect(rules).toContain('equippedCombatAbilityIds');
    expect(rules).toContain('currentHp');
    expect(rules).toContain('currentStamina');
    expect(rules).toContain('lastVitalsRegenDate');
    expect(rules).toContain("affectedKeys().hasOnly(['level', 'stats', 'dungeon', 'updatedAt'])");
    expect(rules).toContain('equipmentType');
    expect(rules).toContain("affectedKeys().hasOnly(['days', 'offDays', 'updatedAt'])");
    expect(rules).toContain("'skinTone', 'eyeStyle', 'faceMark', 'headwear', 'auraStyle'");
  });

  it('validates username and password inputs against Dirty Dozen injection/bounds payloads', () => {
    expect(validateUsernameInput('jin_woo-01')).toBeNull();
    expect(validateUsernameInput('admin')).toBeNull();
    expect(validateUsernameInput('ab')).not.toBeNull(); // too short
    expect(validateUsernameInput('a'.repeat(40))).not.toBeNull(); // too long
    expect(validateUsernameInput('../admin')).not.toBeNull(); // path traversal chars
    expect(validateUsernameInput('bad user!')).not.toBeNull(); // illegal chars

    expect(validatePasswordInput('hunter123')).toBeNull();
    expect(validatePasswordInput('12345')).not.toBeNull(); // too short
  });

  it('builds rules-compliant atomic payloads when clearing a boss (create, stale-state re-clear, and retreat)', () => {
    const fallbackGate: Omit<SavedDungeonGate, 'createdAt' | 'updatedAt'> = {
      id: 'gate_1',
      hunterId: 'hunter_uid_123',
      depth: 1,
      seed: 424242,
      gateRank: 'E',
      realmName: 'Cobalt Subway Gate',
      bossName: 'Blue Venom Kasaka',
      tileCount: 8,
      cleared: false,
      clearCount: 0,
      bestTurns: 0,
      lastEnteredAtIso: '2026-12-26T10:00:00.000Z',
      lastClearedAtIso: '',
      activeRun: null,
    };

    // 1) Missing gate doc on victory -> creates cleared gate atomically
    const firstClear = buildGateCompletionCommitPayloads({
      liveHunterDungeon: null,
      fallbackDungeon: DEFAULT_DUNGEON_PROGRESS,
      liveGate: null,
      fallbackGateRecord: fallbackGate,
      runOutcome: {
        depth: 1,
        victory: true,
        goldCollected: 120,
        monstersSlain: 4,
        turnsElapsed: 18,
        healthPotions: 1,
        greaterHealthPotions: 0,
        staminaPotions: 0,
      },
      nowIso: '2026-12-26T10:15:00.000Z',
    });

    expect(firstClear.nextDungeon.highestGateCleared).toBe(1);
    expect(firstClear.nextDungeon.gold).toBe(120);
    expect(firstClear.nextDungeon.totalMonstersSlain).toBe(4);
    expect(firstClear.nextDungeon.totalRuns).toBe(1);
    expect(firstClear.gateWrite.mode).toBe('create');
    if (firstClear.gateWrite.mode === 'create') {
      expect(firstClear.gateWrite.docData.cleared).toBe(true);
      expect(firstClear.gateWrite.docData.clearCount).toBe(1);
      expect(firstClear.gateWrite.docData.bestTurns).toBe(18);
      expect(firstClear.gateWrite.docData.activeRun).toBeNull();
    }

    // 2) Re-clearing an existing gate uses live Firestore clearCount/bestTurns/highestGateCleared
    const liveGate: SavedDungeonGate = {
      ...fallbackGate,
      cleared: true,
      clearCount: 3,
      bestTurns: 14,
      lastClearedAtIso: '2026-12-25T10:00:00.000Z',
    };
    const reClear = buildGateCompletionCommitPayloads({
      liveHunterDungeon: {
        ...DEFAULT_DUNGEON_PROGRESS,
        gold: 500,
        highestGateCleared: 4,
        totalMonstersSlain: 20,
        totalRuns: 5,
      },
      fallbackDungeon: DEFAULT_DUNGEON_PROGRESS,
      liveGate,
      fallbackGateRecord: fallbackGate,
      runOutcome: {
        depth: 1,
        victory: true,
        goldCollected: 95,
        monstersSlain: 3,
        turnsElapsed: 11,
        healthPotions: 2,
        greaterHealthPotions: 1,
        staminaPotions: 1,
      },
      nowIso: '2026-12-26T10:30:00.000Z',
    });

    expect(reClear.nextDungeon.gold).toBe(595);
    expect(reClear.nextDungeon.highestGateCleared).toBe(4);
    expect(reClear.gateWrite.mode).toBe('update');
    if (reClear.gateWrite.mode === 'update') {
      expect(Object.keys(reClear.gateWrite.updateFields).sort()).toEqual([
        'activeRun',
        'bestTurns',
        'clearCount',
        'cleared',
        'lastClearedAtIso',
      ]);
      expect(reClear.gateWrite.updateFields.clearCount).toBe(4);
      expect(reClear.gateWrite.updateFields.bestTurns).toBe(11);
      expect(reClear.gateWrite.updateFields.cleared).toBe(true);
      expect(reClear.gateWrite.updateFields.activeRun).toBeNull();
    }

    // 3) Retreat/defeat on an already-cleared gate only clears activeRun and awards 50% gold
    const retreat = buildGateCompletionCommitPayloads({
      liveHunterDungeon: { ...DEFAULT_DUNGEON_PROGRESS, gold: 100, highestGateCleared: 2 },
      fallbackDungeon: DEFAULT_DUNGEON_PROGRESS,
      liveGate,
      fallbackGateRecord: fallbackGate,
      runOutcome: {
        depth: 1,
        victory: false,
        goldCollected: 51,
        monstersSlain: 2,
        turnsElapsed: 9,
        healthPotions: 0,
        greaterHealthPotions: 0,
        staminaPotions: 0,
      },
      nowIso: '2026-12-26T10:45:00.000Z',
    });

    expect(retreat.nextDungeon.gold).toBe(125);
    expect(retreat.nextDungeon.highestGateCleared).toBe(2);
    expect(retreat.gateWrite.mode).toBe('update');
    if (retreat.gateWrite.mode === 'update') {
      expect(Object.keys(retreat.gateWrite.updateFields)).toEqual(['activeRun']);
      expect(retreat.gateWrite.updateFields.activeRun).toBeNull();
    }
    expect(retreat.committedGate.cleared).toBe(true);
    expect(retreat.committedGate.clearCount).toBe(3);
  });

  it('extracts concise user-facing error text from JSON-wrapped Firestore errors', () => {
    const wrapped = new Error(
      JSON.stringify({
        error: 'Missing or insufficient permissions.',
        operationType: 'write',
        path: 'hunters/abc/gates/gate_1',
      })
    );
    expect(formatFirestoreUserError(wrapped, 'Fallback')).toBe(
      'Missing or insufficient permissions.'
    );
    expect(formatFirestoreUserError(new Error('Network offline'), 'Fallback')).toBe(
      'Network offline'
    );
    expect(formatFirestoreUserError(null, 'Fallback')).toBe('Fallback');
  });

  it('sanitizes and persists account-wide currentHp, currentStamina, and lastVitalsRegenDate in dungeon payloads', () => {
    const sanitized = sanitizeDungeonProgressForFirestore({
      ...DEFAULT_DUNGEON_PROGRESS,
      currentHp: 87.6,
      currentStamina: { str: -5, agi: 24.4, vit: 30, end: 18 },
      lastVitalsRegenDate: '2026-12-26',
    });
    expect(sanitized.currentHp).toBe(88);
    expect(sanitized.currentStamina).toEqual({ str: 0, agi: 24, vit: 30, end: 18 });
    expect(sanitized.lastVitalsRegenDate).toBe('2026-12-26');

    const invalidDateSanitized = sanitizeDungeonProgressForFirestore({
      ...DEFAULT_DUNGEON_PROGRESS,
      lastVitalsRegenDate: 'not-a-date',
    });
    expect(invalidDateSanitized.lastVitalsRegenDate).toBe('');

    const fallbackGate: Omit<SavedDungeonGate, 'createdAt' | 'updatedAt'> = {
      id: 'gate_1',
      hunterId: 'hunter_uid_vitals',
      depth: 1,
      seed: 12345,
      gateRank: 'E',
      realmName: 'Cobalt Subway Gate',
      bossName: 'Blue Venom Kasaka',
      tileCount: 8,
      cleared: false,
      clearCount: 0,
      bestTurns: 0,
      lastEnteredAtIso: '2026-12-26T10:00:00.000Z',
      lastClearedAtIso: '',
      activeRun: null,
    };

    const commit = buildGateCompletionCommitPayloads({
      liveHunterDungeon: DEFAULT_DUNGEON_PROGRESS,
      fallbackDungeon: DEFAULT_DUNGEON_PROGRESS,
      liveGate: null,
      fallbackGateRecord: fallbackGate,
      runOutcome: {
        depth: 1,
        victory: true,
        goldCollected: 75,
        monstersSlain: 2,
        turnsElapsed: 10,
        healthPotions: 1,
        greaterHealthPotions: 0,
        staminaPotions: 0,
        currentHp: 55,
        currentStamina: { str: 10, agi: 12, vit: 14, end: 16 },
        lastVitalsRegenDate: '2026-12-26',
      },
      nowIso: '2026-12-26T12:00:00.000Z',
    });

    expect(commit.nextDungeon.currentHp).toBe(55);
    expect(commit.nextDungeon.currentStamina).toEqual({ str: 10, agi: 12, vit: 14, end: 16 });
    expect(commit.nextDungeon.lastVitalsRegenDate).toBe('2026-12-26');
  });

  it('validates permanent account-bound gate progress in firestore.rules and unions claimed challenges monotonically', () => {
    expect(rules).toContain('function isValidGatePersistentProgress(');
    expect(rules).toContain('claimedChallengeIds');
    expect(rules).toContain('discoveredTileIds');
    expect(rules).toContain('visitedTileIds');
    expect(rules).toContain('clearedTileIds');
    expect(rules).toContain('totalChallengeCount');

    const liveGate: SavedDungeonGate = {
      id: 'gate_1',
      hunterId: 'hunter_perm_1',
      depth: 1,
      seed: 999111,
      gateRank: 'E',
      realmName: 'Cobalt Subway Gate',
      bossName: 'Blue Venom Kasaka',
      tileCount: 8,
      totalChallengeCount: 16,
      cleared: true,
      clearCount: 1,
      bestTurns: 12,
      lastEnteredAtIso: '2026-12-26T10:00:00.000Z',
      lastClearedAtIso: '2026-12-26T10:15:00.000Z',
      claimedChallengeIds: ['ch_1_1', 'ch_1_boss'],
      discoveredTileIds: ['tile_2_2', 'tile_2_1'],
      visitedTileIds: ['tile_2_2'],
      clearedTileIds: ['tile_2_2'],
      activeRun: null,
    };

    // Re-entering a cleared gate to claim a leftover side room banks 100% side gold and unions claimedChallengeIds + clearedTileIds
    const sideLootExit = buildGateCompletionCommitPayloads({
      liveHunterDungeon: { ...DEFAULT_DUNGEON_PROGRESS, gold: 200, highestGateCleared: 1 },
      fallbackDungeon: DEFAULT_DUNGEON_PROGRESS,
      liveGate,
      fallbackGateRecord: liveGate,
      runOutcome: {
        depth: 1,
        victory: false,
        bankFullGold: true,
        goldCollected: 45,
        monstersSlain: 1,
        turnsElapsed: 4,
        healthPotions: 1,
        greaterHealthPotions: 0,
        staminaPotions: 0,
        claimedChallengeIds: ['ch_1_1', 'ch_1_7'],
        discoveredTileIds: ['tile_2_2', 'tile_3_2'],
        visitedTileIds: ['tile_2_2', 'tile_3_2'],
        clearedTileIds: ['tile_2_2', 'tile_3_2'],
        totalChallengeCount: 16,
      },
      nowIso: '2026-12-26T11:00:00.000Z',
    });

    expect(sideLootExit.nextDungeon.gold).toBe(245);
    expect(sideLootExit.committedGate.clearCount).toBe(1);
    expect(sideLootExit.committedGate.claimedChallengeIds).toEqual(
      expect.arrayContaining(['ch_1_1', 'ch_1_boss', 'ch_1_7'])
    );
    expect(sideLootExit.committedGate.discoveredTileIds).toEqual(
      expect.arrayContaining(['tile_2_2', 'tile_2_1', 'tile_3_2'])
    );
    expect(sideLootExit.committedGate.visitedTileIds).toEqual(
      expect.arrayContaining(['tile_2_2', 'tile_3_2'])
    );
    expect(sideLootExit.committedGate.clearedTileIds).toEqual(
      expect.arrayContaining(['tile_2_2', 'tile_3_2'])
    );
  });

  it('enforces once-only 100% Gate mastery reward claims in firestore.rules and atomic commit payloads', () => {
    expect(rules).toContain('fullClearRewardClaimed');
    expect(rules).toContain('fullClearRewardChoice');
    expect(rules).toContain("['gold_hoard', 'supply_cache']");
    expect(rules).toContain(
      "(!('fullClearRewardClaimed' in existing()) || existing().fullClearRewardClaimed == false)"
    );

    const liveGate: SavedDungeonGate = {
      id: 'gate_2',
      hunterId: 'hunter_master_2',
      depth: 2,
      seed: 223344,
      gateRank: 'E',
      realmName: 'Arachnid Cavern Gate',
      bossName: 'Cinder Fang Matriarch',
      tileCount: 8,
      totalChallengeCount: 16,
      cleared: true,
      clearCount: 1,
      bestTurns: 18,
      lastEnteredAtIso: '2026-12-26T10:00:00.000Z',
      lastClearedAtIso: '2026-12-26T10:20:00.000Z',
      claimedChallengeIds: ['ch_2_1'],
      discoveredTileIds: ['tile_2_2'],
      visitedTileIds: ['tile_2_2'],
      clearedTileIds: ['tile_2_2'],
      fullClearRewardClaimed: false,
      activeRun: null,
    };

    // Choice 1: Gold Hoard
    const goldCommit = buildFullClearRewardCommitPayloads({
      liveHunterDungeon: { ...DEFAULT_DUNGEON_PROGRESS, gold: 100 },
      fallbackDungeon: DEFAULT_DUNGEON_PROGRESS,
      liveGate,
      fallbackGateRecord: liveGate,
      depth: 2,
      choiceId: 'gold_hoard',
      maxHp: 140,
      maxStamina: { str: 36, agi: 36, vit: 36, end: 36 },
      todayDateKey: '2026-12-26',
      nowIso: '2026-12-26T11:00:00.000Z',
      persistentProgress: {
        claimedChallengeIds: ['ch_2_1', 'ch_2_16'],
        discoveredTileIds: ['tile_2_2', 'tile_2_1'],
        visitedTileIds: ['tile_2_2', 'tile_2_1'],
        clearedTileIds: ['tile_2_2', 'tile_2_1'],
        totalChallengeCount: 16,
      },
    });
    expect(goldCommit.nextDungeon.gold).toBe(100 + (90 + 2 * 55));
    expect(goldCommit.committedGate.fullClearRewardClaimed).toBe(true);
    expect(goldCommit.committedGate.fullClearRewardChoice).toBe('gold_hoard');
    expect(goldCommit.gateWrite.mode).toBe('update');

    // Choice 2: Supply Cache (100% vitals + potions)
    const supplyCommit = buildFullClearRewardCommitPayloads({
      liveHunterDungeon: {
        ...DEFAULT_DUNGEON_PROGRESS,
        healthPotions: 1,
        greaterHealthPotions: 0,
        staminaPotions: 1,
        currentHp: 22,
        currentStamina: { str: 4, agi: 5, vit: 6, end: 7 },
      },
      fallbackDungeon: DEFAULT_DUNGEON_PROGRESS,
      liveGate,
      fallbackGateRecord: liveGate,
      depth: 2,
      choiceId: 'supply_cache',
      maxHp: 140,
      maxStamina: { str: 36, agi: 36, vit: 36, end: 36 },
      todayDateKey: '2026-12-26',
      nowIso: '2026-12-26T11:00:00.000Z',
      persistentProgress: {
        claimedChallengeIds: ['ch_2_1', 'ch_2_16'],
        discoveredTileIds: ['tile_2_2'],
        visitedTileIds: ['tile_2_2'],
        clearedTileIds: ['tile_2_2'],
        totalChallengeCount: 16,
      },
    });
    expect(supplyCommit.nextDungeon.currentHp).toBe(140);
    expect(supplyCommit.nextDungeon.currentStamina).toEqual({
      str: 36,
      agi: 36,
      vit: 36,
      end: 36,
    });
    expect(supplyCommit.nextDungeon.healthPotions).toBe(2);
    expect(supplyCommit.nextDungeon.greaterHealthPotions).toBe(1);
    expect(supplyCommit.nextDungeon.staminaPotions).toBe(3);
    expect(supplyCommit.committedGate.fullClearRewardClaimed).toBe(true);
    expect(supplyCommit.committedGate.fullClearRewardChoice).toBe('supply_cache');

    // Duplicate claim MUST be rejected when fullClearRewardClaimed is already true
    expect(() =>
      buildFullClearRewardCommitPayloads({
        liveHunterDungeon: DEFAULT_DUNGEON_PROGRESS,
        fallbackDungeon: DEFAULT_DUNGEON_PROGRESS,
        liveGate: { ...liveGate, fullClearRewardClaimed: true, fullClearRewardChoice: 'gold_hoard' },
        fallbackGateRecord: liveGate,
        depth: 2,
        choiceId: 'supply_cache',
        maxHp: 140,
        maxStamina: { str: 36, agi: 36, vit: 36, end: 36 },
        todayDateKey: '2026-12-26',
        nowIso: '2026-12-26T11:05:00.000Z',
        persistentProgress: {
          claimedChallengeIds: ['ch_2_1'],
          discoveredTileIds: ['tile_2_2'],
          visitedTileIds: ['tile_2_2'],
          clearedTileIds: ['tile_2_2'],
          totalChallengeCount: 16,
        },
      })
    ).toThrow(/already been claimed/i);
  });
});

