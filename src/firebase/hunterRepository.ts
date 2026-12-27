import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { getGateFullClearRewardOptions } from '../lib/dungeonEngine';
import {
  createInitialHunterProfile,
  DEFAULT_DUNGEON_PROGRESS,
  hydrateHunterProfile,
} from '../lib/profileMigration';
import type {
  AdminRecord,
  DungeonProgress,
  GateFullClearRewardId,
  HunterProfile,
  HunterStats,
  MonthlyPlan,
  SavedDungeonGate,
  SavedGateActiveRun,
} from '../types/arise';
import { db } from './config';
import { handleFirestoreError, OperationType } from './errors';

function clampInt(val: unknown, min: number, max: number, fallback = min): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return fallback;
  return Math.max(min, Math.min(max, Math.round(val)));
}

function sanitizeStringList(arr: unknown, maxLen: number): string[] {
  if (!Array.isArray(arr)) return [];
  return arr
    .filter((item): item is string => typeof item === 'string' && item.length > 0 && item.length <= 64)
    .slice(0, maxLen);
}

/**
 * Strictly strips any unknown keys and enforces numeric/array bounds matching
 * firestore.rules `isValidDungeonMap` so saving gate clears can never fail validation.
 */
export function sanitizeDungeonProgressForFirestore(d: DungeonProgress): DungeonProgress {
  const sanitized: DungeonProgress = {
    gold: clampInt(d.gold, 0, 100_000_000, 0),
    highestGateCleared: clampInt(d.highestGateCleared, 0, 10_000, 0),
    totalMonstersSlain: clampInt(d.totalMonstersSlain, 0, 1_000_000, 0),
    totalRuns: clampInt(d.totalRuns, 0, 1_000_000, 0),
    healthPotions: clampInt(d.healthPotions, 0, 999, 0),
    greaterHealthPotions: clampInt(d.greaterHealthPotions, 0, 999, 0),
    staminaPotions: clampInt(d.staminaPotions, 0, 999, 0),
    ownedShopItemIds: Array.from(new Set(sanitizeStringList(d.ownedShopItemIds, 100))),
    equippedShopWeaponId:
      typeof d.equippedShopWeaponId === 'string' ? d.equippedShopWeaponId.slice(0, 64) : '',
    equippedShopArmorId:
      typeof d.equippedShopArmorId === 'string' ? d.equippedShopArmorId.slice(0, 64) : '',
    equippedAccessoryId:
      typeof d.equippedAccessoryId === 'string' ? d.equippedAccessoryId.slice(0, 64) : '',
    equippedExplorationAbilityIds: sanitizeStringList(d.equippedExplorationAbilityIds, 4),
    equippedCombatAbilityIds: sanitizeStringList(d.equippedCombatAbilityIds, 4),
  };

  if (typeof d.currentHp === 'number' && Number.isFinite(d.currentHp)) {
    sanitized.currentHp = clampInt(d.currentHp, 0, 1_000_000, 0);
  }
  if (d.currentStamina && typeof d.currentStamina === 'object') {
    sanitized.currentStamina = {
      str: clampInt(d.currentStamina.str, 0, 100_000, 0),
      agi: clampInt(d.currentStamina.agi, 0, 100_000, 0),
      vit: clampInt(d.currentStamina.vit, 0, 100_000, 0),
      end: clampInt(d.currentStamina.end, 0, 100_000, 0),
    };
  }
  if (typeof d.lastVitalsRegenDate === 'string') {
    const trimmed = d.lastVitalsRegenDate.trim().slice(0, 10);
    sanitized.lastVitalsRegenDate =
      trimmed === '' || /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(trimmed) ? trimmed : '';
  }

  return sanitized;
}

function sanitizeActiveRunForFirestore(run: SavedGateActiveRun | null): SavedGateActiveRun | null {
  if (!run) return null;
  const tiles = Array.isArray(run.tiles)
    ? run.tiles.slice(0, 25).map((t) => ({
        id: String(t.id ?? '').slice(0, 64),
        x: clampInt(t.x, 0, 10, 0),
        y: clampInt(t.y, 0, 10, 0),
        visited: Boolean(t.visited),
        revealed: Boolean(t.revealed),
        clearedChallengeIds: sanitizeStringList(t.clearedChallengeIds, 8),
      }))
    : [];
  if (tiles.length === 0) return null;
  return {
    playerPos: {
      x: clampInt(run.playerPos?.x, 0, 10, 2),
      y: clampInt(run.playerPos?.y, 0, 10, 2),
    },
    playerHp: clampInt(run.playerHp, 0, 1_000_000, 1),
    playerStamina: {
      str: clampInt(run.playerStamina?.str, 0, 100_000, 0),
      agi: clampInt(run.playerStamina?.agi, 0, 100_000, 0),
      vit: clampInt(run.playerStamina?.vit, 0, 100_000, 0),
      end: clampInt(run.playerStamina?.end, 0, 100_000, 0),
    },
    goldCollected: clampInt(run.goldCollected, 0, 10_000_000, 0),
    monstersSlain: clampInt(run.monstersSlain, 0, 10_000, 0),
    challengesCleared: clampInt(run.challengesCleared, 0, 10_000, 0),
    turnsElapsed: clampInt(run.turnsElapsed, 0, 100_000, 0),
    healthPotions: clampInt(run.healthPotions, 0, 999, 0),
    greaterHealthPotions: clampInt(run.greaterHealthPotions, 0, 999, 0),
    staminaPotions: clampInt(run.staminaPotions, 0, 999, 0),
    tiles,
  };
}

/**
 * Safely retrieves a hunter's profile without ever overwriting existing user data.
 */
export async function getHunterProfile(uid: string): Promise<HunterProfile | null> {
  const path = `hunters/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'hunters', uid));
    if (!snap.exists()) return null;
    const data = snap.data() as Partial<HunterProfile> & { uid: string; username: string };
    return hydrateHunterProfile(data);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

/**
 * Atomically creates a hunter profile ONLY if it does not already exist.
 * Using runTransaction prevents concurrent sign-up/onAuthStateChanged races from
 * issuing a duplicate setDoc that Firestore would evaluate as an illegal update.
 */
export async function ensureHunterProfileExists(
  uid: string,
  username: string
): Promise<HunterProfile> {
  const path = `hunters/${uid}`;
  const ref = doc(db, 'hunters', uid);
  try {
    return await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (snap.exists()) {
        const data = snap.data() as Partial<HunterProfile> & { uid: string; username: string };
        return hydrateHunterProfile(data);
      }
      const initial = createInitialHunterProfile(uid, username);
      tx.set(ref, {
        ...initial,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return initial;
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function reserveUsername(username: string, uid: string): Promise<void> {
  const normalized = username.toLowerCase().trim();
  const path = `usernames/${normalized}`;
  const ref = doc(db, 'usernames', normalized);
  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (snap.exists()) return;
      tx.set(ref, {
        uid,
        username,
        createdAt: serverTimestamp(),
      });
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

const IMMUTABLE_HUNTER_KEYS = new Set(['uid', 'username', 'schemaVersion', 'createdAt', 'updatedAt']);

/**
 * Targeted update for onboarding/profile preferences, avatar customization, or progression.
 * Strictly strips immutable fields (uid, username, schemaVersion, createdAt) and sanitizes
 * numeric/array bounds so Firestore rules & data integrity stay airtight.
 */
export async function updateHunterProfileFields(
  uid: string,
  updates: Partial<
    Omit<HunterProfile, 'uid' | 'username' | 'schemaVersion' | 'createdAt' | 'updatedAt'>
  >
): Promise<void> {
  const path = `hunters/${uid}`;
  const cleanUpdates: Record<string, unknown> = { updatedAt: serverTimestamp() };
  try {
    for (const [k, v] of Object.entries(updates)) {
      if (v === undefined || IMMUTABLE_HUNTER_KEYS.has(k)) continue;
      if (typeof v === 'number' && !Number.isFinite(v)) continue;
      if (k === 'weightKg' && typeof v === 'number') {
        cleanUpdates[k] = Math.max(25, Math.min(350, Number(v.toFixed(1))));
      } else if (k === 'heightCm' && typeof v === 'number') {
        cleanUpdates[k] = Math.max(100, Math.min(250, Math.round(v)));
      } else if (k === 'age' && typeof v === 'number') {
        cleanUpdates[k] = Math.max(13, Math.min(100, Math.round(v)));
      } else if (k === 'offDays' && Array.isArray(v)) {
        cleanUpdates[k] = Array.from(
          new Set(v.filter((d): d is number => typeof d === 'number' && Number.isInteger(d) && d >= 0 && d <= 6))
        ).slice(0, 5);
      } else if (k === 'goals' && Array.isArray(v)) {
        cleanUpdates[k] = Array.from(
          new Set(v.filter((g): g is string => typeof g === 'string' && g.length > 0 && g.length <= 64))
        ).slice(0, 8);
      } else if (k === 'level' && typeof v === 'number') {
        cleanUpdates[k] = clampInt(v, 1, 999, 1);
      } else if (k === 'stats' && v && typeof v === 'object') {
        const s = v as Partial<HunterProfile['stats']>;
        cleanUpdates[k] = {
          str: clampInt(s.str, 1, 9999, 10),
          agi: clampInt(s.agi, 1, 9999, 10),
          vit: clampInt(s.vit, 1, 9999, 10),
          end: clampInt(s.end, 1, 9999, 10),
        };
      } else if (k === 'dungeon' && v && typeof v === 'object') {
        cleanUpdates[k] = sanitizeDungeonProgressForFirestore(v as DungeonProgress);
      } else {
        cleanUpdates[k] = v;
      }
    }
    await updateDoc(doc(db, 'hunters', uid), cleanUpdates);
  } catch (error) {
    const fieldTypes = Object.fromEntries(
      Object.entries(cleanUpdates).map(([k, v]) => [
        k,
        v === null ? 'null' : Array.isArray(v) ? `array(${v.length})` : typeof v,
      ])
    );
    let existingDocDiag: Record<string, unknown> | undefined;
    try {
      const snap = await getDoc(doc(db, 'hunters', uid));
      if (!snap.exists()) {
        existingDocDiag = { exists: false };
      } else {
        const raw = snap.data() as Record<string, unknown>;
        const requiredKeys = [
          'uid', 'username', 'schemaVersion', 'onboardingComplete',
          'gender', 'weightKg', 'heightCm', 'age', 'unitSystem', 'fitnessLevel',
          'goals', 'offDays', 'level', 'xp', 'totalXp',
          'streak', 'longestStreak', 'workoutsCompleted', 'specialQuestsCompleted',
          'stats', 'avatar', 'unlockedGearIds', 'revokedGearIds',
          'unlockedAchievementIds', 'levelUpRewards', 'lastEvaluatedDate',
          'activePlanId', 'createdAt', 'updatedAt',
        ];
        const missingKeys = requiredKeys.filter((rk) => !(rk in raw));
        const avatarKeys =
          raw.avatar && typeof raw.avatar === 'object' ? Object.keys(raw.avatar as object) : [];
        const statsKeys =
          raw.stats && typeof raw.stats === 'object' ? Object.keys(raw.stats as object) : [];
        existingDocDiag = {
          exists: true,
          keyCount: Object.keys(raw).length,
          missingKeys,
          avatarKeyCount: avatarKeys.length,
          statsKeyCount: statsKeys.length,
          hasTimestampCreatedAt: Boolean(
            raw.createdAt && typeof (raw.createdAt as { toMillis?: unknown }).toMillis === 'function'
          ),
          usernameLen: typeof raw.username === 'string' ? raw.username.length : -1,
        };
      }
    } catch {
      existingDocDiag = { readFailed: true };
    }
    handleFirestoreError(error, OperationType.UPDATE, path, { fieldTypes, existingDocDiag });
  }
}

export async function createMonthlyPlanDoc(plan: MonthlyPlan): Promise<boolean> {
  const path = `hunters/${plan.hunterId}/monthlyPlans/${plan.id}`;
  try {
    const ref = doc(db, 'hunters', plan.hunterId, 'monthlyPlans', plan.id);
    const existing = await getDoc(ref);
    if (existing.exists()) {
      // Never overwrite an already-created monthly plan
      return false;
    }
    await setDoc(ref, {
      ...plan,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return true;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function getMonthlyPlan(
  hunterId: string,
  planId: string
): Promise<MonthlyPlan | null> {
  if (!planId) return null;
  const path = `hunters/${hunterId}/monthlyPlans/${planId}`;
  try {
    const snap = await getDoc(doc(db, 'hunters', hunterId, 'monthlyPlans', planId));
    if (!snap.exists()) return null;
    return snap.data() as MonthlyPlan;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function listMonthlyPlans(hunterId: string): Promise<MonthlyPlan[]> {
  const path = `hunters/${hunterId}/monthlyPlans`;
  try {
    const q = query(
      collection(db, 'hunters', hunterId, 'monthlyPlans'),
      where('hunterId', '==', hunterId),
      orderBy('monthNumber', 'desc'),
      limit(24)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as MonthlyPlan);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function updateMonthlyPlanDays(
  hunterId: string,
  planId: string,
  days: MonthlyPlan['days']
): Promise<void> {
  const path = `hunters/${hunterId}/monthlyPlans/${planId}`;
  try {
    await updateDoc(doc(db, 'hunters', hunterId, 'monthlyPlans', planId), {
      days,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateMonthlyPlanSchedule(
  hunterId: string,
  planId: string,
  days: MonthlyPlan['days'],
  offDays: number[]
): Promise<void> {
  const path = `hunters/${hunterId}/monthlyPlans/${planId}`;
  const cleanOffDays = Array.from(
    new Set(offDays.filter((d) => Number.isInteger(d) && d >= 0 && d <= 6))
  ).slice(0, 5);
  try {
    await updateDoc(doc(db, 'hunters', hunterId, 'monthlyPlans', planId), {
      days,
      offDays: cleanOffDays,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function completeMonthlyPlan(
  hunterId: string,
  planId: string,
  days: MonthlyPlan['days'],
  weeklyFeedback: MonthlyPlan['weeklyFeedback'],
  feedbackNote: string
): Promise<void> {
  const path = `hunters/${hunterId}/monthlyPlans/${planId}`;
  try {
    await updateDoc(doc(db, 'hunters', hunterId, 'monthlyPlans', planId), {
      days,
      status: 'completed',
      weeklyFeedback,
      feedbackNote: feedbackNote.slice(0, 300),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// ---------------------------------------------------------
// Per-User Saved Dungeon Gates (/hunters/{hunterId}/gates/{gateId})
// ---------------------------------------------------------
export async function listSavedDungeonGates(hunterId: string): Promise<SavedDungeonGate[]> {
  const path = `hunters/${hunterId}/gates`;
  try {
    const q = query(
      collection(db, 'hunters', hunterId, 'gates'),
      where('hunterId', '==', hunterId),
      limit(100)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as SavedDungeonGate)
      .sort((a, b) => a.depth - b.depth);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

function mergeUniqueStringLists(
  first: unknown,
  second: unknown,
  maxLen: number
): string[] {
  const combined = [
    ...sanitizeStringList(first, maxLen),
    ...sanitizeStringList(second, maxLen),
  ];
  return Array.from(new Set(combined)).slice(0, maxLen);
}

export interface PersistentGateProgressPayload {
  claimedChallengeIds?: string[];
  discoveredTileIds?: string[];
  visitedTileIds?: string[];
  clearedTileIds?: string[];
  totalChallengeCount?: number;
}

/**
 * Atomically persists a newly entered Gate (with its immutable random seed) for this user,
 * or returns the existing saved gate if the user has entered it before.
 */
export async function ensureSavedDungeonGate(
  gate: Omit<SavedDungeonGate, 'createdAt' | 'updatedAt'>
): Promise<SavedDungeonGate> {
  const path = `hunters/${gate.hunterId}/gates/${gate.id}`;
  const ref = doc(db, 'hunters', gate.hunterId, 'gates', gate.id);
  try {
    return await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (snap.exists()) {
        return snap.data() as SavedDungeonGate;
      }
      const cleanGate: Omit<SavedDungeonGate, 'createdAt' | 'updatedAt'> = {
        id: gate.id,
        hunterId: gate.hunterId,
        depth: clampInt(gate.depth, 1, 10_000, 1),
        seed: clampInt(gate.seed, 1, 2_147_483_646, 1),
        gateRank: gate.gateRank,
        realmName: gate.realmName.slice(0, 80),
        bossName: gate.bossName.slice(0, 80),
        tileCount: clampInt(gate.tileCount, 1, 25, 8),
        totalChallengeCount: clampInt(gate.totalChallengeCount, 0, 100, 0),
        cleared: Boolean(gate.cleared),
        clearCount: clampInt(gate.clearCount, 0, 100_000, 0),
        bestTurns: clampInt(gate.bestTurns, 0, 100_000, 0),
        lastEnteredAtIso: gate.lastEnteredAtIso.slice(0, 40),
        lastClearedAtIso: gate.lastClearedAtIso.slice(0, 40),
        claimedChallengeIds: mergeUniqueStringLists(gate.claimedChallengeIds, [], 100),
        discoveredTileIds: mergeUniqueStringLists(gate.discoveredTileIds, [], 25),
        visitedTileIds: mergeUniqueStringLists(gate.visitedTileIds, [], 25),
        clearedTileIds: mergeUniqueStringLists(gate.clearedTileIds, [], 25),
        fullClearRewardClaimed: Boolean(gate.fullClearRewardClaimed),
        activeRun: sanitizeActiveRunForFirestore(gate.activeRun),
      };
      tx.set(ref, {
        ...cleanGate,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return cleanGate;
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateSavedGateActiveRun(
  hunterId: string,
  gateId: string,
  activeRun: SavedGateActiveRun | null,
  lastEnteredAtIso?: string,
  persistentProgress?: PersistentGateProgressPayload
): Promise<void> {
  const path = `hunters/${hunterId}/gates/${gateId}`;
  try {
    const payload: Record<string, unknown> = {
      activeRun: sanitizeActiveRunForFirestore(activeRun),
      updatedAt: serverTimestamp(),
    };
    if (lastEnteredAtIso !== undefined) {
      payload.lastEnteredAtIso = lastEnteredAtIso.slice(0, 40);
    }
    if (persistentProgress) {
      if (Array.isArray(persistentProgress.claimedChallengeIds)) {
        payload.claimedChallengeIds = mergeUniqueStringLists(
          persistentProgress.claimedChallengeIds,
          [],
          100
        );
      }
      if (Array.isArray(persistentProgress.discoveredTileIds)) {
        payload.discoveredTileIds = mergeUniqueStringLists(
          persistentProgress.discoveredTileIds,
          [],
          25
        );
      }
      if (Array.isArray(persistentProgress.visitedTileIds)) {
        payload.visitedTileIds = mergeUniqueStringLists(
          persistentProgress.visitedTileIds,
          [],
          25
        );
      }
      if (Array.isArray(persistentProgress.clearedTileIds)) {
        payload.clearedTileIds = mergeUniqueStringLists(
          persistentProgress.clearedTileIds,
          [],
          25
        );
      }
      if (typeof persistentProgress.totalChallengeCount === 'number') {
        payload.totalChallengeCount = clampInt(
          persistentProgress.totalChallengeCount,
          0,
          100,
          0
        );
      }
    }
    await updateDoc(doc(db, 'hunters', hunterId, 'gates', gateId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export interface GateRunOutcomeInput {
  depth: number;
  victory: boolean;
  bankFullGold?: boolean;
  goldCollected: number;
  monstersSlain: number;
  turnsElapsed: number;
  healthPotions: number;
  greaterHealthPotions: number;
  staminaPotions: number;
  currentHp?: number;
  currentStamina?: HunterProfile['stats'];
  lastVitalsRegenDate?: string;
  claimedChallengeIds?: string[];
  discoveredTileIds?: string[];
  visitedTileIds?: string[];
  clearedTileIds?: string[];
  totalChallengeCount?: number;
}

export interface GateCompletionCommitPayloads {
  nextDungeon: DungeonProgress;
  committedGate: SavedDungeonGate;
  gateWrite:
    | {
        mode: 'create';
        docData: Omit<SavedDungeonGate, 'createdAt' | 'updatedAt'>;
      }
    | {
        mode: 'update';
        updateFields: Record<string, unknown>;
      };
}

/**
 * Pure, deterministic builder for the atomic Firestore transaction that commits a completed
 * (victory, defeat, or retreat) Gate run to both `/hunters/{uid}` and `/hunters/{uid}/gates/{gateId}`.
 * Computes all monotonic counters (`highestGateCleared`, `clearCount`, `bestTurns`, `gold`) and
 * unions account-bound `claimedChallengeIds`, `discoveredTileIds`, and `visitedTileIds` directly
 * from live Firestore snapshots so completed challenges and one-time rewards are never lost.
 */
export function buildGateCompletionCommitPayloads(params: {
  liveHunterDungeon: Partial<DungeonProgress> | null | undefined;
  fallbackDungeon: DungeonProgress;
  liveGate: SavedDungeonGate | null | undefined;
  fallbackGateRecord: Omit<SavedDungeonGate, 'createdAt' | 'updatedAt'>;
  runOutcome: GateRunOutcomeInput;
  nowIso: string;
}): GateCompletionCommitPayloads {
  const { liveHunterDungeon, fallbackDungeon, liveGate, fallbackGateRecord, runOutcome, nowIso } =
    params;

  const safeDepth = clampInt(runOutcome.depth, 1, 10_000, 1);
  const safeTurns = clampInt(runOutcome.turnsElapsed, 1, 100_000, 1);
  const safeNowIso = nowIso.slice(0, 40);

  const mergedBase: DungeonProgress = {
    ...DEFAULT_DUNGEON_PROGRESS,
    ...fallbackDungeon,
    ...(liveHunterDungeon ?? {}),
    ownedShopItemIds: Array.isArray(liveHunterDungeon?.ownedShopItemIds)
      ? liveHunterDungeon.ownedShopItemIds
      : fallbackDungeon.ownedShopItemIds,
    equippedExplorationAbilityIds: Array.isArray(liveHunterDungeon?.equippedExplorationAbilityIds)
      ? liveHunterDungeon.equippedExplorationAbilityIds
      : fallbackDungeon.equippedExplorationAbilityIds,
    equippedCombatAbilityIds: Array.isArray(liveHunterDungeon?.equippedCombatAbilityIds)
      ? liveHunterDungeon.equippedCombatAbilityIds
      : fallbackDungeon.equippedCombatAbilityIds,
  };

  const baseGold = clampInt(mergedBase.gold, 0, 100_000_000, 0);
  const baseHighest = clampInt(mergedBase.highestGateCleared, 0, 10_000, 0);
  const baseMonsters = clampInt(mergedBase.totalMonstersSlain, 0, 1_000_000, 0);
  const baseRuns = clampInt(mergedBase.totalRuns, 0, 1_000_000, 0);

  const rawGold = Math.max(0, Math.round(runOutcome.goldCollected || 0));
  const earnedGold =
    runOutcome.victory || runOutcome.bankFullGold ? rawGold : Math.floor(rawGold * 0.5);
  const slain = Math.max(0, Math.round(runOutcome.monstersSlain || 0));

  const nextDungeon = sanitizeDungeonProgressForFirestore({
    ...mergedBase,
    gold: Math.min(100_000_000, baseGold + earnedGold),
    highestGateCleared: runOutcome.victory ? Math.max(baseHighest, safeDepth) : baseHighest,
    totalMonstersSlain: Math.min(1_000_000, baseMonsters + slain),
    totalRuns: Math.min(1_000_000, baseRuns + 1),
    healthPotions: clampInt(runOutcome.healthPotions, 0, 999, 0),
    greaterHealthPotions: clampInt(runOutcome.greaterHealthPotions, 0, 999, 0),
    staminaPotions: clampInt(runOutcome.staminaPotions, 0, 999, 0),
    ...(typeof runOutcome.currentHp === 'number'
      ? { currentHp: clampInt(runOutcome.currentHp, 0, 1_000_000, 0) }
      : {}),
    ...(runOutcome.currentStamina ? { currentStamina: runOutcome.currentStamina } : {}),
    ...(typeof runOutcome.lastVitalsRegenDate === 'string'
      ? { lastVitalsRegenDate: runOutcome.lastVitalsRegenDate }
      : {}),
  });

  const hasPersistentPayload =
    Array.isArray(runOutcome.claimedChallengeIds) ||
    Array.isArray(runOutcome.discoveredTileIds) ||
    Array.isArray(runOutcome.visitedTileIds) ||
    Array.isArray(runOutcome.clearedTileIds) ||
    typeof runOutcome.totalChallengeCount === 'number';

  const mergedClaimedIds = mergeUniqueStringLists(
    liveGate?.claimedChallengeIds ?? fallbackGateRecord.claimedChallengeIds,
    runOutcome.claimedChallengeIds,
    100
  );
  const mergedDiscoveredIds = mergeUniqueStringLists(
    liveGate?.discoveredTileIds ?? fallbackGateRecord.discoveredTileIds,
    runOutcome.discoveredTileIds,
    25
  );
  const mergedVisitedIds = mergeUniqueStringLists(
    liveGate?.visitedTileIds ?? fallbackGateRecord.visitedTileIds,
    runOutcome.visitedTileIds,
    25
  );
  const mergedClearedTileIds = mergeUniqueStringLists(
    liveGate?.clearedTileIds ?? fallbackGateRecord.clearedTileIds,
    runOutcome.clearedTileIds,
    25
  );
  const mergedTotalChallenges = clampInt(
    Math.max(
      liveGate?.totalChallengeCount ?? 0,
      fallbackGateRecord.totalChallengeCount ?? 0,
      runOutcome.totalChallengeCount ?? 0
    ),
    0,
    100,
    0
  );

  if (!liveGate) {
    const cleanNewGate: Omit<SavedDungeonGate, 'createdAt' | 'updatedAt'> = {
      id: fallbackGateRecord.id,
      hunterId: fallbackGateRecord.hunterId,
      depth: safeDepth,
      seed: clampInt(fallbackGateRecord.seed, 1, 2_147_483_646, 1),
      gateRank: fallbackGateRecord.gateRank,
      realmName: fallbackGateRecord.realmName.slice(0, 80) || `Gate ${safeDepth}`,
      bossName: fallbackGateRecord.bossName.slice(0, 80) || 'Gate Boss',
      tileCount: clampInt(fallbackGateRecord.tileCount, 1, 25, 8),
      totalChallengeCount: mergedTotalChallenges,
      cleared: Boolean(runOutcome.victory),
      clearCount: runOutcome.victory ? 1 : 0,
      bestTurns: runOutcome.victory ? safeTurns : 0,
      lastEnteredAtIso: (fallbackGateRecord.lastEnteredAtIso || safeNowIso).slice(0, 40),
      lastClearedAtIso: runOutcome.victory ? safeNowIso : '',
      claimedChallengeIds: mergedClaimedIds,
      discoveredTileIds: mergedDiscoveredIds,
      visitedTileIds: mergedVisitedIds,
      clearedTileIds: mergedClearedTileIds,
      fullClearRewardClaimed: Boolean(fallbackGateRecord.fullClearRewardClaimed),
      activeRun: null,
    };
    return {
      nextDungeon,
      committedGate: cleanNewGate,
      gateWrite: {
        mode: 'create',
        docData: cleanNewGate,
      },
    };
  }

  const persistentUpdateFields: Record<string, unknown> = hasPersistentPayload
    ? {
        claimedChallengeIds: mergedClaimedIds,
        discoveredTileIds: mergedDiscoveredIds,
        visitedTileIds: mergedVisitedIds,
        clearedTileIds: mergedClearedTileIds,
        totalChallengeCount: mergedTotalChallenges,
      }
    : {};

  if (runOutcome.victory) {
    const liveClearCount = clampInt(liveGate.clearCount, 0, 99_999, 0);
    const nextClearCount = Math.max(1, liveClearCount + 1);
    const liveBestTurns = clampInt(liveGate.bestTurns, 0, 100_000, 0);
    const nextBestTurns = liveBestTurns > 0 ? Math.min(liveBestTurns, safeTurns) : safeTurns;

    const updateFields: Record<string, unknown> = {
      cleared: true,
      clearCount: nextClearCount,
      bestTurns: nextBestTurns,
      lastClearedAtIso: safeNowIso,
      activeRun: null,
      ...persistentUpdateFields,
    };
    return {
      nextDungeon,
      committedGate: {
        ...liveGate,
        ...updateFields,
      } as SavedDungeonGate,
      gateWrite: {
        mode: 'update',
        updateFields,
      },
    };
  }

  const nonVictoryUpdateFields: Record<string, unknown> = {
    activeRun: null,
    ...persistentUpdateFields,
  };

  return {
    nextDungeon,
    committedGate: {
      ...liveGate,
      ...nonVictoryUpdateFields,
    } as SavedDungeonGate,
    gateWrite: {
      mode: 'update',
      updateFields: nonVictoryUpdateFields,
    },
  };
}

/**
 * Atomically saves a completed Gate run (boss victory, defeat, or retreat) across BOTH
 * `/hunters/{hunterId}` (dungeon gold, highestGateCleared, kills, runs, potions) and
 * `/hunters/{hunterId}/gates/{gateId}` (cleared flag, clearCount, bestTurns, activeRun: null)
 * inside a single Firestore transaction so partial writes and stale-counter rule rejections
 * can never occur.
 */
export async function completeDungeonGateRun(params: {
  hunterId: string;
  gateId: string;
  fallbackDungeon: DungeonProgress;
  fallbackGateRecord: Omit<SavedDungeonGate, 'createdAt' | 'updatedAt'>;
  runOutcome: GateRunOutcomeInput;
}): Promise<{ dungeon: DungeonProgress; gate: SavedDungeonGate }> {
  const { hunterId, gateId, fallbackDungeon, fallbackGateRecord, runOutcome } = params;
  const path = `hunters/${hunterId}/gates/${gateId}`;
  const hunterRef = doc(db, 'hunters', hunterId);
  const gateRef = doc(db, 'hunters', hunterId, 'gates', gateId);

  try {
    return await runTransaction(db, async (tx) => {
      // Firestore requires all reads before any writes in a transaction
      const hunterSnap = await tx.get(hunterRef);
      const gateSnap = await tx.get(gateRef);

      if (!hunterSnap.exists()) {
        throw new Error('Hunter profile document does not exist in Firestore.');
      }

      const rawHunter = hunterSnap.data() as Partial<HunterProfile>;
      const liveGate = gateSnap.exists() ? (gateSnap.data() as SavedDungeonGate) : null;

      const { nextDungeon, committedGate, gateWrite } = buildGateCompletionCommitPayloads({
        liveHunterDungeon: rawHunter.dungeon,
        fallbackDungeon,
        liveGate,
        fallbackGateRecord,
        runOutcome,
        nowIso: new Date().toISOString(),
      });

      tx.update(hunterRef, {
        dungeon: nextDungeon,
        updatedAt: serverTimestamp(),
      });

      if (gateWrite.mode === 'create') {
        tx.set(gateRef, {
          ...gateWrite.docData,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        tx.update(gateRef, {
          ...gateWrite.updateFields,
          updatedAt: serverTimestamp(),
        });
      }

      return { dungeon: nextDungeon, gate: committedGate };
    });
  } catch (error) {
    let diag: Record<string, unknown> = {
      depth: runOutcome.depth,
      victory: runOutcome.victory,
    };
    try {
      const [hunterSnap, gateSnap] = await Promise.all([getDoc(hunterRef), getDoc(gateRef)]);
      const liveHunterData = hunterSnap.exists()
        ? (hunterSnap.data() as Record<string, unknown>)
        : null;
      const liveGateData = gateSnap.exists() ? (gateSnap.data() as Record<string, unknown>) : null;
      diag = {
        ...diag,
        hunterExists: hunterSnap.exists(),
        hunterKeyCount: liveHunterData ? Object.keys(liveHunterData).length : 0,
        gateExists: gateSnap.exists(),
        gateCleared: liveGateData?.cleared ?? null,
        gateClearCount: liveGateData?.clearCount ?? null,
        gateKeyCount: liveGateData ? Object.keys(liveGateData).length : 0,
        gateHasCreatedAt: Boolean(liveGateData?.createdAt),
      };
    } catch {
      diag = { ...diag, diagReadFailed: true };
    }
    handleFirestoreError(error, OperationType.WRITE, path, diag);
  }
}

export interface GateFullClearRewardCommitPayloads {
  nextDungeon: DungeonProgress;
  committedGate: SavedDungeonGate;
  rewardSummary: string;
  gateWrite:
    | {
        mode: 'create';
        docData: Omit<SavedDungeonGate, 'createdAt' | 'updatedAt'>;
      }
    | {
        mode: 'update';
        updateFields: Record<string, unknown>;
      };
}

/**
 * Pure, deterministic builder for atomically claiming the one-time 100% Gate completion reward.
 * Strictly guards against duplicate claims when `liveGate.fullClearRewardClaimed === true`.
 */
export function buildFullClearRewardCommitPayloads(params: {
  liveHunterDungeon: Partial<DungeonProgress> | null | undefined;
  fallbackDungeon: DungeonProgress;
  liveGate: SavedDungeonGate | null | undefined;
  fallbackGateRecord: Omit<SavedDungeonGate, 'createdAt' | 'updatedAt'>;
  depth: number;
  choiceId: GateFullClearRewardId;
  maxHp: number;
  maxStamina: HunterStats;
  todayDateKey: string;
  nowIso: string;
  basePotions?: {
    healthPotions: number;
    greaterHealthPotions: number;
    staminaPotions: number;
  };
  persistentProgress: PersistentGateProgressPayload;
}): GateFullClearRewardCommitPayloads {
  const {
    liveHunterDungeon,
    fallbackDungeon,
    liveGate,
    fallbackGateRecord,
    depth,
    choiceId,
    maxHp,
    maxStamina,
    todayDateKey,
    nowIso,
    basePotions,
    persistentProgress,
  } = params;

  if (liveGate?.fullClearRewardClaimed === true) {
    throw new Error('100% clear reward for this Gate has already been claimed.');
  }

  const safeDepth = clampInt(depth, 1, 10_000, 1);
  const safeNowIso = nowIso.slice(0, 40);
  const [goldOption, supplyOption] = getGateFullClearRewardOptions(safeDepth);
  const option = choiceId === 'gold_hoard' ? goldOption : supplyOption;

  const mergedBase: DungeonProgress = {
    ...DEFAULT_DUNGEON_PROGRESS,
    ...fallbackDungeon,
    ...(liveHunterDungeon ?? {}),
    ownedShopItemIds: Array.isArray(liveHunterDungeon?.ownedShopItemIds)
      ? liveHunterDungeon.ownedShopItemIds
      : fallbackDungeon.ownedShopItemIds,
    equippedExplorationAbilityIds: Array.isArray(liveHunterDungeon?.equippedExplorationAbilityIds)
      ? liveHunterDungeon.equippedExplorationAbilityIds
      : fallbackDungeon.equippedExplorationAbilityIds,
    equippedCombatAbilityIds: Array.isArray(liveHunterDungeon?.equippedCombatAbilityIds)
      ? liveHunterDungeon.equippedCombatAbilityIds
      : fallbackDungeon.equippedCombatAbilityIds,
  };

  const baseGold = clampInt(mergedBase.gold, 0, 100_000_000, 0);
  const curHealthPotions = clampInt(
    basePotions ? basePotions.healthPotions : mergedBase.healthPotions,
    0,
    999,
    0
  );
  const curGreaterHealthPotions = clampInt(
    basePotions ? basePotions.greaterHealthPotions : mergedBase.greaterHealthPotions,
    0,
    999,
    0
  );
  const curStaminaPotions = clampInt(
    basePotions ? basePotions.staminaPotions : mergedBase.staminaPotions,
    0,
    999,
    0
  );

  let nextDungeon: DungeonProgress;
  let rewardSummary: string;

  if (choiceId === 'gold_hoard') {
    nextDungeon = sanitizeDungeonProgressForFirestore({
      ...mergedBase,
      gold: Math.min(100_000_000, baseGold + option.goldBonus),
    });
    rewardSummary = `Gate ${safeDepth} 100% Mastery Reward: +${option.goldBonus} Gold!`;
  } else {
    nextDungeon = sanitizeDungeonProgressForFirestore({
      ...mergedBase,
      healthPotions: Math.min(999, curHealthPotions + option.healthPotions),
      greaterHealthPotions: Math.min(999, curGreaterHealthPotions + option.greaterHealthPotions),
      staminaPotions: Math.min(999, curStaminaPotions + option.staminaPotions),
      currentHp: clampInt(maxHp, 1, 1_000_000, 100),
      currentStamina: {
        str: clampInt(maxStamina.str, 1, 100_000, 20),
        agi: clampInt(maxStamina.agi, 1, 100_000, 20),
        vit: clampInt(maxStamina.vit, 1, 100_000, 20),
        end: clampInt(maxStamina.end, 1, 100_000, 20),
      },
      lastVitalsRegenDate: todayDateKey,
    });
    rewardSummary = `Gate ${safeDepth} 100% Mastery Reward: 100% HP & Stamina + Elixir Cache!`;
  }

  const mergedClaimedIds = mergeUniqueStringLists(
    liveGate?.claimedChallengeIds ?? fallbackGateRecord.claimedChallengeIds,
    persistentProgress.claimedChallengeIds,
    100
  );
  const mergedDiscoveredIds = mergeUniqueStringLists(
    liveGate?.discoveredTileIds ?? fallbackGateRecord.discoveredTileIds,
    persistentProgress.discoveredTileIds,
    25
  );
  const mergedVisitedIds = mergeUniqueStringLists(
    liveGate?.visitedTileIds ?? fallbackGateRecord.visitedTileIds,
    persistentProgress.visitedTileIds,
    25
  );
  const mergedClearedTileIds = mergeUniqueStringLists(
    liveGate?.clearedTileIds ?? fallbackGateRecord.clearedTileIds,
    persistentProgress.clearedTileIds,
    25
  );
  const mergedTotalChallenges = clampInt(
    Math.max(
      liveGate?.totalChallengeCount ?? 0,
      fallbackGateRecord.totalChallengeCount ?? 0,
      persistentProgress.totalChallengeCount ?? 0
    ),
    0,
    100,
    0
  );

  if (!liveGate) {
    const cleanNewGate: Omit<SavedDungeonGate, 'createdAt' | 'updatedAt'> = {
      id: fallbackGateRecord.id,
      hunterId: fallbackGateRecord.hunterId,
      depth: safeDepth,
      seed: clampInt(fallbackGateRecord.seed, 1, 2_147_483_646, 1),
      gateRank: fallbackGateRecord.gateRank,
      realmName: fallbackGateRecord.realmName.slice(0, 80) || `Gate ${safeDepth}`,
      bossName: fallbackGateRecord.bossName.slice(0, 80) || 'Gate Boss',
      tileCount: clampInt(fallbackGateRecord.tileCount, 1, 25, 8),
      totalChallengeCount: mergedTotalChallenges,
      cleared: true,
      clearCount: Math.max(1, clampInt(fallbackGateRecord.clearCount, 0, 100_000, 1)),
      bestTurns: clampInt(fallbackGateRecord.bestTurns, 0, 100_000, 0),
      lastEnteredAtIso: (fallbackGateRecord.lastEnteredAtIso || safeNowIso).slice(0, 40),
      lastClearedAtIso: (fallbackGateRecord.lastClearedAtIso || safeNowIso).slice(0, 40),
      claimedChallengeIds: mergedClaimedIds,
      discoveredTileIds: mergedDiscoveredIds,
      visitedTileIds: mergedVisitedIds,
      clearedTileIds: mergedClearedTileIds,
      fullClearRewardClaimed: true,
      fullClearRewardChoice: choiceId,
      activeRun: null,
    };
    return {
      nextDungeon,
      committedGate: cleanNewGate,
      rewardSummary,
      gateWrite: {
        mode: 'create',
        docData: cleanNewGate,
      },
    };
  }

  const updateFields: Record<string, unknown> = {
    fullClearRewardClaimed: true,
    fullClearRewardChoice: choiceId,
    claimedChallengeIds: mergedClaimedIds,
    discoveredTileIds: mergedDiscoveredIds,
    visitedTileIds: mergedVisitedIds,
    clearedTileIds: mergedClearedTileIds,
    totalChallengeCount: mergedTotalChallenges,
  };

  return {
    nextDungeon,
    committedGate: {
      ...liveGate,
      ...updateFields,
    } as SavedDungeonGate,
    rewardSummary,
    gateWrite: {
      mode: 'update',
      updateFields,
    },
  };
}

/**
 * Atomically claims a hunter's one-time 100% Gate completion reward choice inside a single
 * Firestore transaction updating both `/hunters/{hunterId}` and `/hunters/{hunterId}/gates/{gateId}`.
 */
export async function claimGateFullClearReward(params: {
  hunterId: string;
  gateId: string;
  depth: number;
  choiceId: GateFullClearRewardId;
  maxHp: number;
  maxStamina: HunterStats;
  todayDateKey: string;
  fallbackDungeon: DungeonProgress;
  fallbackGateRecord: Omit<SavedDungeonGate, 'createdAt' | 'updatedAt'>;
  basePotions?: {
    healthPotions: number;
    greaterHealthPotions: number;
    staminaPotions: number;
  };
  persistentProgress: PersistentGateProgressPayload;
}): Promise<{ dungeon: DungeonProgress; gate: SavedDungeonGate; rewardSummary: string }> {
  const {
    hunterId,
    gateId,
    depth,
    choiceId,
    maxHp,
    maxStamina,
    todayDateKey,
    fallbackDungeon,
    fallbackGateRecord,
    basePotions,
    persistentProgress,
  } = params;
  const path = `hunters/${hunterId}/gates/${gateId}`;
  const hunterRef = doc(db, 'hunters', hunterId);
  const gateRef = doc(db, 'hunters', hunterId, 'gates', gateId);

  try {
    return await runTransaction(db, async (tx) => {
      const hunterSnap = await tx.get(hunterRef);
      const gateSnap = await tx.get(gateRef);

      if (!hunterSnap.exists()) {
        throw new Error('Hunter profile document does not exist in Firestore.');
      }

      const rawHunter = hunterSnap.data() as Partial<HunterProfile>;
      const liveGate = gateSnap.exists() ? (gateSnap.data() as SavedDungeonGate) : null;

      const { nextDungeon, committedGate, rewardSummary, gateWrite } =
        buildFullClearRewardCommitPayloads({
          liveHunterDungeon: rawHunter.dungeon,
          fallbackDungeon,
          liveGate,
          fallbackGateRecord,
          depth,
          choiceId,
          maxHp,
          maxStamina,
          todayDateKey,
          nowIso: new Date().toISOString(),
          basePotions,
          persistentProgress,
        });

      tx.update(hunterRef, {
        dungeon: nextDungeon,
        updatedAt: serverTimestamp(),
      });

      if (gateWrite.mode === 'create') {
        tx.set(gateRef, {
          ...gateWrite.docData,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        tx.update(gateRef, {
          ...gateWrite.updateFields,
          updatedAt: serverTimestamp(),
        });
      }

      return { dungeon: nextDungeon, gate: committedGate, rewardSummary };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path, { depth, choiceId });
  }
}

export async function recordSavedGateClear(
  hunterId: string,
  gateId: string,
  params: {
    clearCount: number;
    bestTurns: number;
    lastClearedAtIso: string;
  }
): Promise<void> {
  const path = `hunters/${hunterId}/gates/${gateId}`;
  const ref = doc(db, 'hunters', hunterId, 'gates', gateId);
  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) {
        throw new Error(`Saved gate document ${gateId} does not exist.`);
      }
      const live = snap.data() as Partial<SavedDungeonGate>;
      const liveClearCount = clampInt(live.clearCount, 0, 99_999, 0);
      const safeClearCount = Math.max(
        liveClearCount + 1,
        clampInt(params.clearCount, 1, 100_000, 1)
      );
      const liveBestTurns = clampInt(live.bestTurns, 0, 100_000, 0);
      const candidateTurns = clampInt(params.bestTurns, 1, 100_000, 1);
      const safeBestTurns =
        liveBestTurns > 0 ? Math.min(liveBestTurns, candidateTurns) : candidateTurns;

      tx.update(ref, {
        cleared: true,
        clearCount: safeClearCount,
        bestTurns: safeBestTurns,
        lastClearedAtIso: params.lastClearedAtIso.slice(0, 40),
        activeRun: null,
        updatedAt: serverTimestamp(),
      });
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// ---------------------------------------------------------
// Admin Registry Operations (Firestore /admins collection)
// ---------------------------------------------------------
export async function checkIsRegisteredAdmin(uid: string): Promise<boolean> {
  const path = `admins/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'admins', uid));
    return snap.exists();
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function isAdminBootstrapClaimed(): Promise<boolean> {
  const path = 'system/adminBootstrap';
  try {
    const snap = await getDoc(doc(db, 'system', 'adminBootstrap'));
    return snap.exists();
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function claimInitialAdminInFirestore(uid: string): Promise<void> {
  const path = `admins/${uid}`;
  try {
    const existingAdminUsername = await getDoc(doc(db, 'usernames', 'admin'));
    const batch = writeBatch(db);

    if (!existingAdminUsername.exists()) {
      batch.set(doc(db, 'usernames', 'admin'), {
        uid,
        username: 'admin',
        createdAt: serverTimestamp(),
      });
    }

    batch.set(doc(db, 'admins', uid), {
      uid,
      username: 'admin',
      role: 'admin',
      grantedBy: uid,
      createdAt: serverTimestamp(),
    });

    batch.set(doc(db, 'system', 'adminBootstrap'), {
      claimed: true,
      adminUid: uid,
      adminUsername: 'admin',
      createdAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function listRegisteredAdmins(): Promise<AdminRecord[]> {
  const path = 'admins';
  try {
    const q = query(collection(db, 'admins'), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as AdminRecord);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function registerAdminInFirestore(
  targetUid: string,
  targetUsername: string,
  grantedByUid: string
): Promise<void> {
  const path = `admins/${targetUid}`;
  try {
    await setDoc(doc(db, 'admins', targetUid), {
      uid: targetUid,
      username: targetUsername.slice(0, 40),
      role: 'admin',
      grantedBy: grantedByUid,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function listAllHuntersForAdmin(): Promise<HunterProfile[]> {
  const path = 'hunters';
  try {
    const q = query(collection(db, 'hunters'), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) =>
      hydrateHunterProfile(d.data() as Partial<HunterProfile> & { uid: string; username: string })
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}
