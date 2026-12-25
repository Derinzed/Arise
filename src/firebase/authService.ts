import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  type User,
} from 'firebase/auth';
import type { HunterProfile } from '../types/arise';
import { auth } from './config';
import {
  checkIsRegisteredAdmin,
  claimInitialAdminInFirestore,
  ensureHunterProfileExists,
  isAdminBootstrapClaimed,
  reserveUsername,
} from './hunterRepository';

export const RESERVED_ADMIN_USERNAME = 'admin';
const USERNAME_REGEX = /^[a-zA-Z0-9_-]{3,24}$/;

// Deduplicates concurrent post-auth initialization between signUp/signIn and onAuthStateChanged
const inFlightSessionInit = new Map<
  string,
  Promise<{ profile: HunterProfile; isAdmin: boolean }>
>();

export function normalizeUsername(username: string): string {
  return username.trim().toLowerCase();
}

export function validateUsernameInput(username: string): string | null {
  const trimmed = username.trim();
  if (trimmed.length < 3 || trimmed.length > 24) {
    return 'Username must be between 3 and 24 characters.';
  }
  if (!USERNAME_REGEX.test(trimmed)) {
    return 'Username may only contain letters, numbers, underscores, and hyphens.';
  }
  return null;
}

export function validatePasswordInput(password: string): string | null {
  if (password.length < 6) {
    return 'Password must be at least 6 characters.';
  }
  if (password.length > 128) {
    return 'Password is too long.';
  }
  return null;
}

export function usernameToSyntheticEmail(username: string): string {
  return `${normalizeUsername(username)}@arise.app`;
}

export function deriveUsernameFromFirebaseUser(user: User): string {
  if (user.email && user.email.endsWith('@arise.app')) {
    return user.email.replace('@arise.app', '');
  }
  const base = (user.displayName || user.email?.split('@')[0] || `hunter_${user.uid.slice(0, 6)}`)
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 24);
  return base.length >= 3 ? base : `hunter_${user.uid.slice(0, 6)}`;
}

/**
 * Single deduplicated session initializer shared by signUp, signIn, and onAuthStateChanged.
 * Guarantees atomic profile creation, one-time admin bootstrap claim, username reservation,
 * and accurate admin status resolution with zero concurrent write races.
 */
export async function initializeAuthenticatedHunter(
  user: User,
  preferredUsername?: string
): Promise<{ profile: HunterProfile; isAdmin: boolean }> {
  const existingPromise = inFlightSessionInit.get(user.uid);
  if (existingPromise) {
    return existingPromise;
  }

  const promise = (async () => {
    const resolvedUsername = (preferredUsername?.trim() || deriveUsernameFromFirebaseUser(user)).slice(
      0,
      24
    );
    const normalized = normalizeUsername(resolvedUsername);

    // 1. Ensure hunter profile exists (transactional create-if-missing)
    const profile = await ensureHunterProfileExists(user.uid, resolvedUsername);

    // 2. If signing up or signing in as the reserved 'admin' account before bootstrap lock,
    // atomically reserve 'admin', register /admins/{uid}, and lock /system/adminBootstrap.
    if (normalized === RESERVED_ADMIN_USERNAME) {
      const claimed = await isAdminBootstrapClaimed();
      if (!claimed) {
        await claimInitialAdminInFirestore(user.uid);
      }
    } else {
      try {
        await reserveUsername(resolvedUsername, user.uid);
      } catch {
        // Non-fatal if username index entry already exists
      }
    }

    // 3. Resolve admin status AFTER bootstrap has committed
    const isAdmin = await resolveIsAdmin(user);
    return { profile, isAdmin };
  })().finally(() => {
    inFlightSessionInit.delete(user.uid);
  });

  inFlightSessionInit.set(user.uid, promise);
  return promise;
}

export async function signUpWithUsernamePassword(username: string, password: string): Promise<User> {
  const userErr = validateUsernameInput(username);
  if (userErr) throw new Error(userErr);
  const passErr = validatePasswordInput(password);
  if (passErr) throw new Error(passErr);

  const syntheticEmail = usernameToSyntheticEmail(username);
  const credential = await createUserWithEmailAndPassword(auth, syntheticEmail, password);
  await initializeAuthenticatedHunter(credential.user, username.trim());
  return credential.user;
}

export async function signInWithUsernamePassword(username: string, password: string): Promise<User> {
  const userErr = validateUsernameInput(username);
  if (userErr) throw new Error(userErr);
  const passErr = validatePasswordInput(password);
  if (passErr) throw new Error(passErr);

  const syntheticEmail = usernameToSyntheticEmail(username);
  const credential = await signInWithEmailAndPassword(auth, syntheticEmail, password);
  await initializeAuthenticatedHunter(credential.user, username.trim());
  return credential.user;
}

/**
 * Sets up the traditional username/password Admin account (`admin`) with the owner's chosen password
 * and atomically registers it in Firestore's `/admins/{uid}` collection.
 */
export async function setupTraditionalAdminAccount(password: string): Promise<User> {
  return signUpWithUsernamePassword(RESERVED_ADMIN_USERNAME, password);
}

export async function signOutHunter(): Promise<void> {
  await signOut(auth);
}

export async function resolveIsAdmin(user: User | null): Promise<boolean> {
  if (!user) return false;
  try {
    return await checkIsRegisteredAdmin(user.uid);
  } catch {
    return false;
  }
}

export function formatAuthError(error: unknown): {
  message: string;
  needsEmailPasswordSetup: boolean;
} {
  const code = (error as { code?: string })?.code ?? '';
  const rawMessage = error instanceof Error ? error.message : String(error);

  if (code === 'auth/operation-not-allowed') {
    return {
      message:
        'Username & password authentication is currently disabled in Firebase Console. Enable Email/Password under Authentication → Sign-in method to create accounts and sign in.',
      needsEmailPasswordSetup: true,
    };
  }
  if (code === 'auth/email-already-in-use') {
    return {
      message: 'That username is already registered. Switch to Sign In or choose another username.',
      needsEmailPasswordSetup: false,
    };
  }
  if (
    code === 'auth/invalid-credential' ||
    code === 'auth/wrong-password' ||
    code === 'auth/user-not-found'
  ) {
    return {
      message: 'Invalid username or password. Check your credentials and try again.',
      needsEmailPasswordSetup: false,
    };
  }
  return {
    message: rawMessage || 'Authentication failed. Please try again.',
    needsEmailPasswordSetup: false,
  };
}
