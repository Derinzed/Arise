import {
  createUserWithEmailAndPassword,
  GoogleAuthProvider,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import { auth } from './config';
import {
  checkIsRegisteredAdmin,
  ensureHunterProfileExists,
  reserveUsername,
} from './hunterRepository';

export const BOOTSTRAPPED_ADMIN_EMAIL = 'WWJD144000@gmail.com';
const USERNAME_REGEX = /^[a-zA-Z0-9_-]{3,24}$/;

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

export async function signUpWithUsernamePassword(username: string, password: string): Promise<User> {
  const userErr = validateUsernameInput(username);
  if (userErr) throw new Error(userErr);
  const passErr = validatePasswordInput(password);
  if (passErr) throw new Error(passErr);

  const syntheticEmail = usernameToSyntheticEmail(username);
  const credential = await createUserWithEmailAndPassword(auth, syntheticEmail, password);
  const trimmedUsername = username.trim();

  await ensureHunterProfileExists(credential.user.uid, trimmedUsername);
  try {
    await reserveUsername(trimmedUsername, credential.user.uid);
  } catch {
    // Non-fatal if username index entry already exists for this uid
  }
  return credential.user;
}

export async function signInWithUsernamePassword(username: string, password: string): Promise<User> {
  const userErr = validateUsernameInput(username);
  if (userErr) throw new Error(userErr);
  const passErr = validatePasswordInput(password);
  if (passErr) throw new Error(passErr);

  const syntheticEmail = usernameToSyntheticEmail(username);
  const credential = await signInWithEmailAndPassword(auth, syntheticEmail, password);
  await ensureHunterProfileExists(credential.user.uid, username.trim());
  return credential.user;
}

export async function signInWithGoogleAccount(): Promise<User> {
  const provider = new GoogleAuthProvider();
  const credential = await signInWithPopup(auth, provider);
  const username = deriveUsernameFromFirebaseUser(credential.user);
  await ensureHunterProfileExists(credential.user.uid, username);
  return credential.user;
}

export async function signOutHunter(): Promise<void> {
  await signOut(auth);
}

export async function resolveIsAdmin(user: User | null): Promise<boolean> {
  if (!user) return false;
  if (user.email === BOOTSTRAPPED_ADMIN_EMAIL && user.emailVerified) {
    return true;
  }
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
        'Username & password sign-in requires enabling the Email/Password provider in Firebase Console (Authentication → Sign-in method → Email/Password). You can also use Sign in with Google immediately.',
      needsEmailPasswordSetup: true,
    };
  }
  if (code === 'auth/email-already-in-use') {
    return {
      message: 'That username is already registered. Try signing in or choose another username.',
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
  if (code === 'auth/popup-closed-by-user') {
    return {
      message: 'Google sign-in window was closed before completing.',
      needsEmailPasswordSetup: false,
    };
  }
  return {
    message: rawMessage || 'Authentication failed. Please try again.',
    needsEmailPasswordSetup: false,
  };
}
