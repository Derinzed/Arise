import { EXERCISE_BY_ID } from '../data/exercises';
import { getExerciseUnitLabel, toDisplayTarget } from './unitUtils';
import type { DailyQuestDay, UnitSystem } from '../types/arise';

const ACK_DATE_KEY_PREFIX = 'arise:quest_ack_date:';
const DEVICE_NOTIFIED_DATE_KEY_PREFIX = 'arise:quest_device_notified_date:';
const DEVICE_ALERTS_ENABLED_PREFIX = 'arise:device_alerts_enabled:';

export type DeviceNotificationState = 'granted' | 'default' | 'denied' | 'unsupported';

function safeStorageGet(key: string): string | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeStorageSet(key: string, value: string): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(key, value);
  } catch {
    // Ignore storage quota or private-mode errors
  }
}

function safeStorageRemove(key: string): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.removeItem(key);
  } catch {
    // Ignore storage errors
  }
}

export function getLastAcknowledgedQuestDate(uid: string): string | null {
  return safeStorageGet(`${ACK_DATE_KEY_PREFIX}${uid}`);
}

export function markQuestDateAcknowledged(uid: string, dateKey: string): void {
  safeStorageSet(`${ACK_DATE_KEY_PREFIX}${uid}`, dateKey);
}

export function clearQuestDateAcknowledged(uid: string): void {
  safeStorageRemove(`${ACK_DATE_KEY_PREFIX}${uid}`);
}

export function getLastDeviceNotifiedDate(uid: string): string | null {
  return safeStorageGet(`${DEVICE_NOTIFIED_DATE_KEY_PREFIX}${uid}`);
}

export function markDeviceNotifiedDate(uid: string, dateKey: string): void {
  safeStorageSet(`${DEVICE_NOTIFIED_DATE_KEY_PREFIX}${uid}`, dateKey);
}

export function isDeviceAlertsPreferenceEnabled(uid: string): boolean {
  const stored = safeStorageGet(`${DEVICE_ALERTS_ENABLED_PREFIX}${uid}`);
  return stored !== 'false';
}

export function setDeviceAlertsPreference(uid: string, enabled: boolean): void {
  safeStorageSet(`${DEVICE_ALERTS_ENABLED_PREFIX}${uid}`, enabled ? 'true' : 'false');
}

/**
 * Pure decision helper: determines whether the System should pop up today's
 * new quest notification window for the player.
 */
export function shouldShowDailyQuestAlert(params: {
  todayDateKey: string;
  todayDay: DailyQuestDay | undefined;
  lastAcknowledgedDate: string | null;
  monthExpired: boolean;
}): boolean {
  const { todayDateKey, todayDay, lastAcknowledgedDate, monthExpired } = params;
  if (monthExpired || !todayDay) return false;
  if (todayDay.date !== todayDateKey) return false;
  if (todayDay.isOffDay) return false;
  if (todayDay.status === 'completed' || todayDay.status === 'missed') return false;
  if (todayDay.exercises.length === 0) return false;
  return lastAcknowledgedDate !== todayDateKey;
}

/**
 * Formats a concise human-readable summary of today's quest requirements
 * for native Web/Android PWA device notifications.
 */
export function formatQuestRequirementsSummary(
  day: DailyQuestDay,
  unitSystem: UnitSystem = 'metric'
): string {
  const parts = day.exercises.map((item) => {
    const def = EXERCISE_BY_ID[item.exerciseId];
    const name = def?.name ?? item.exerciseId;
    const unit = def ? getExerciseUnitLabel(def, unitSystem) : 'reps';
    const target = def ? toDisplayTarget(item.target, def.metricType, unitSystem) : item.target;
    return `${name} (${target} ${unit})`;
  });
  if (parts.length === 0) {
    return `${day.focusTitle} — Open Arise to begin your daily quest.`;
  }
  return `${parts.join(' · ')} — Log progress before midnight.`;
}

/**
 * Computes time remaining until local midnight (HH:MM:SS) for the daily quest timer.
 */
export function getTimeRemainingUntilMidnight(now: Date = new Date()): {
  hours: string;
  minutes: string;
  seconds: string;
  formatted: string;
} {
  const midnight = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() + 1,
    0,
    0,
    0,
    0
  );
  const diffSec = Math.max(0, Math.floor((midnight.getTime() - now.getTime()) / 1000));
  const h = Math.floor(diffSec / 3600);
  const m = Math.floor((diffSec % 3600) / 60);
  const s = diffSec % 60;
  const hours = String(h).padStart(2, '0');
  const minutes = String(m).padStart(2, '0');
  const seconds = String(s).padStart(2, '0');
  return {
    hours,
    minutes,
    seconds,
    formatted: `${hours}:${minutes}:${seconds}`,
  };
}

export function getDeviceNotificationState(): DeviceNotificationState {
  if (typeof window === 'undefined' || typeof Notification === 'undefined') {
    return 'unsupported';
  }
  return Notification.permission;
}

export async function requestDeviceNotificationPermission(
  uid: string
): Promise<DeviceNotificationState> {
  if (typeof window === 'undefined' || typeof Notification === 'undefined') {
    return 'unsupported';
  }
  try {
    const result = await Notification.requestPermission();
    if (result === 'granted') {
      setDeviceAlertsPreference(uid, true);
    }
    return result;
  } catch {
    return getDeviceNotificationState();
  }
}

/**
 * Dispatches an OS-level / PWA Service Worker notification when permission is granted.
 * Uses registration.showNotification on installed Android PWAs (required on Android Chrome)
 * and falls back cleanly to the Web Notification API on desktop browsers.
 */
export async function dispatchSystemQuestDeviceNotification(params: {
  uid: string;
  username: string;
  day: DailyQuestDay;
  unitSystem?: UnitSystem;
  force?: boolean;
}): Promise<boolean> {
  const { uid, username, day, unitSystem = 'metric', force = false } = params;
  if (getDeviceNotificationState() !== 'granted') return false;
  if (!force && !isDeviceAlertsPreferenceEnabled(uid)) return false;
  if (!force && getLastDeviceNotifiedDate(uid) === day.date) return false;

  const title = `Arise · New Daily Quest (${day.focusTitle})`;
  const body = `Player ${username}: ${formatQuestRequirementsSummary(day, unitSystem)}`;
  const options: NotificationOptions = {
    body,
    icon: '/pwa-192x192.png',
    badge: '/pwa-192x192.png',
    tag: force ? `arise-quest-test-${Date.now()}` : `arise-daily-quest-${day.date}`,
    data: { url: '/' },
  };

  try {
    if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
      const registration = await navigator.serviceWorker.getRegistration();
      if (registration && typeof registration.showNotification === 'function') {
        await registration.showNotification(title, options);
        if (!force) markDeviceNotifiedDate(uid, day.date);
        return true;
      }
    }
    const notif = new Notification(title, options);
    notif.onclick = () => {
      window.focus();
      notif.close();
    };
    if (!force) markDeviceNotifiedDate(uid, day.date);
    return true;
  } catch {
    return false;
  }
}
