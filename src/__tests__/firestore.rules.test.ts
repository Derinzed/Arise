import fs from 'fs';
import path from 'path';
import { describe, expect, it } from 'vitest';
import { validatePasswordInput, validateUsernameInput } from '../firebase/authService';
import { formatFirestoreUserError } from '../firebase/errors';
import { buildGateCompletionCommitPayloads } from '../firebase/hunterRepository';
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
    expect(rules).toContain('equipmentType');
    expect(rules).toContain("affectedKeys().hasOnly(['days', 'offDays', 'updatedAt'])");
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
});

