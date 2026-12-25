import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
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
 * Creates a hunter profile ONLY if it does not already exist (never overwrites user data).
 */
export async function ensureHunterProfileExists(
  uid: string,
  username: string
): Promise<HunterProfile> {
  const existing = await getHunterProfile(uid);
  if (existing) {
    return existing;
  }

  const initial = createInitialHunterProfile(uid, username);
  const path = `hunters/${uid}`;
  try {
    const payload = {
      ...initial,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(doc(db, 'hunters', uid), payload);
    return initial;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function reserveUsername(username: string, uid: string): Promise<void> {
  const normalized = username.toLowerCase().trim();
  const path = `usernames/${normalized}`;
  try {
    const existing = await getDoc(doc(db, 'usernames', normalized));
    if (existing.exists()) return;
    await setDoc(doc(db, 'usernames', normalized), {
      uid,
      username,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

/**
 * Targeted update for onboarding/profile preferences, avatar customization, or progression.
 * Strictly strips immutable fields (uid, username, createdAt) so rules & data integrity stay airtight.
 */
export async function updateHunterProfileFields(
  uid: string,
  updates: Partial<
    Omit<HunterProfile, 'uid' | 'username' | 'schemaVersion' | 'createdAt' | 'updatedAt'>
  >
): Promise<void> {
  const path = `hunters/${uid}`;
  try {
    const cleanUpdates: Record<string, unknown> = { updatedAt: serverTimestamp() };
    for (const [k, v] of Object.entries(updates)) {
      if (v !== undefined) {
        cleanUpdates[k] = v;
      }
    }
    await updateDoc(doc(db, 'hunters', uid), cleanUpdates);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function createMonthlyPlanDoc(plan: MonthlyPlan): Promise<void> {
  const path = `hunters/${plan.hunterId}/monthlyPlans/${plan.id}`;
  try {
    const ref = doc(db, 'hunters', plan.hunterId, 'monthlyPlans', plan.id);
    const existing = await getDoc(ref);
    if (existing.exists()) {
      // Never overwrite an already-created monthly plan
      return;
    }
    await setDoc(ref, {
      ...plan,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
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
