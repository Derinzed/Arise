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
import type { AdminRecord, HunterProfile, MonthlyPlan } from '../types/arise';
import { db } from './config';
import { handleFirestoreError, OperationType } from './errors';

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
