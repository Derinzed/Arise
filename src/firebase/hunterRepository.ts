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
import { createInitialHunterProfile, hydrateHunterProfile } from '../lib/profileMigration';
import type {
  AdminRecord,
  DungeonProgress,
  HunterProfile,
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
        cleared: Boolean(gate.cleared),
        clearCount: clampInt(gate.clearCount, 0, 100_000, 0),
        bestTurns: clampInt(gate.bestTurns, 0, 100_000, 0),
        lastEnteredAtIso: gate.lastEnteredAtIso.slice(0, 40),
        lastClearedAtIso: gate.lastClearedAtIso.slice(0, 40),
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
  lastEnteredAtIso?: string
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
    await updateDoc(doc(db, 'hunters', hunterId, 'gates', gateId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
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
  try {
    await updateDoc(doc(db, 'hunters', hunterId, 'gates', gateId), {
      cleared: true,
      clearCount: clampInt(params.clearCount, 1, 100_000, 1),
      bestTurns: clampInt(params.bestTurns, 0, 100_000, 0),
      lastClearedAtIso: params.lastClearedAtIso.slice(0, 40),
      activeRun: null,
      updatedAt: serverTimestamp(),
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
