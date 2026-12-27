import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  BookOpen,
  Calendar,
  LogOut,
  Shield,
  Sword,
  Swords,
  User as UserIcon,
} from 'lucide-react';
import {
  AdminConsoleView,
  type AdminStatsVitalsUpdatePayload,
} from './components/AdminConsoleView';
import { AuthScreen } from './components/AuthScreen';
import {
  AvatarGearView,
  type ProfileSettingsUpdatePayload,
} from './components/AvatarGearView';
import { DailyQuestView } from './components/DailyQuestView';
import { DungeonView } from './components/DungeonView';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ExerciseLibraryView } from './components/ExerciseLibraryView';
import { ExerciseVideoModal } from './components/ExerciseVideoModal';
import { NextMonthModal } from './components/NextMonthModal';
import { OfflineIndicator } from './components/OfflineIndicator';
import { OnboardingFlow } from './components/OnboardingFlow';
import { PWAInstallButton } from './components/PWAInstallButton';
import { ScheduleView } from './components/ScheduleView';
import { SystemQuestNotificationModal } from './components/SystemQuestNotificationModal';
import {
  initializeAuthenticatedHunter,
  signOutHunter,
} from './firebase/authService';
import { auth } from './firebase/config';
import {
  claimGateFullClearReward,
  completeDungeonGateRun,
  completeMonthlyPlan,
  createMonthlyPlanDoc,
  ensureSavedDungeonGate,
  type GateRunOutcomeInput,
  getMonthlyPlan,
  listSavedDungeonGates,
  updateHunterProfileFields,
  updateMonthlyPlanDays,
  updateMonthlyPlanSchedule,
  updateSavedGateActiveRun,
} from './firebase/hunterRepository';
import { addDaysToDateKey, getTodayDateKey } from './lib/dateUtils';
import {
  applyXpAndProgression,
  calculateDailyQuestXpAndStats,
  evaluateMissedWorkouts,
} from './lib/progressionEngine';
import {
  clearQuestDateAcknowledged,
  type DeviceNotificationState,
  dispatchSystemQuestDeviceNotification,
  getDeviceNotificationState,
  getLastAcknowledgedQuestDate,
  isDeviceAlertsPreferenceEnabled,
  markQuestDateAcknowledged,
  requestDeviceNotificationPermission,
  setDeviceAlertsPreference,
  shouldShowDailyQuestAlert,
} from './lib/questNotifications';
import {
  completeSpecialQuest,
  failSpecialQuestWithoutPenalty,
  rollSpecialQuest,
} from './lib/specialQuestEngine';
import {
  applyDailyVitalsRegenIfNeeded,
  getGateDocId,
  getNormalizedDungeonProgress,
  type PersistentGateProgressSnapshot,
} from './lib/dungeonEngine';
import {
  generateMonthlyPlan,
  modifyDayQuestExercises,
  regenerateRemainingMonthlyPlan,
} from './lib/workoutGenerator';
import type {
  AvatarConfig,
  DailyQuestExercise,
  DungeonProgress,
  EquipmentType,
  ExerciseDefinition,
  FitnessGoalId,
  FitnessLevel,
  Gender,
  HunterProfile,
  MonthlyPlan,
  SavedDungeonGate,
  SavedGateActiveRun,
  UnitSystem,
  WeeklyFeedbackOption,
} from './types/arise';

type ActiveView = 'quests' | 'dungeon' | 'library' | 'schedule' | 'hunter' | 'admin';

function AriseAppShell() {
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);

  const [profile, setProfile] = useState<HunterProfile | null>(null);
  const [plan, setPlan] = useState<MonthlyPlan | null>(null);
  const [savedGates, setSavedGates] = useState<Record<number, SavedDungeonGate>>({});
  const [loadingData, setLoadingData] = useState(false);
  const [sessionError, setSessionError] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);
  const [busy, setBusy] = useState(false);

  const profileRef = useRef<HunterProfile | null>(null);
  profileRef.current = profile;

  const [activeView, setActiveView] = useState<ActiveView>('quests');
  const [selectedExercise, setSelectedExercise] = useState<ExerciseDefinition | null>(null);
  const [showNextMonthModal, setShowNextMonthModal] = useState(false);
  const [showQuestAlertModal, setShowQuestAlertModal] = useState(false);
  const [notificationState, setNotificationState] = useState<DeviceNotificationState>(() =>
    getDeviceNotificationState()
  );
  const [deviceAlertsEnabled, setDeviceAlertsEnabled] = useState(true);
  const [toast, setToast] = useState<string | null>(null);

  const [todayDateKey, setTodayDateKey] = useState(() => getTodayDateKey());

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 4500);
  }, []);

  // Keep todayDateKey synced when the PWA/web app resumes from background or crosses midnight
  useEffect(() => {
    const syncTodayKey = () => {
      const latest = getTodayDateKey();
      setTodayDateKey((prev) => (prev === latest ? prev : latest));
      setNotificationState(getDeviceNotificationState());
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        syncTodayKey();
      }
    };

    window.addEventListener('focus', syncTodayKey);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    const intervalId = window.setInterval(syncTodayKey, 60_000);

    return () => {
      window.removeEventListener('focus', syncTodayKey);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.clearInterval(intervalId);
    };
  }, []);

  // Automatically restore account-wide Dungeon HP and 4-Attribute Stamina to 100% each morning at 00:00
  const lastVitalsRegenAttemptRef = useRef<string>('');
  useEffect(() => {
    if (!profile || !profile.onboardingComplete) return;
    const prevRegenDate = profile.dungeon?.lastVitalsRegenDate ?? '';
    const attemptKey = `${profile.uid}:${todayDateKey}:${prevRegenDate}`;
    if (lastVitalsRegenAttemptRef.current === attemptKey) return;

    const regenResult = applyDailyVitalsRegenIfNeeded(profile, todayDateKey);
    if (!regenResult.regened) return;

    lastVitalsRegenAttemptRef.current = attemptKey;
    const targetUid = profile.uid;
    void updateHunterProfileFields(targetUid, { dungeon: regenResult.dungeon })
      .then(() => {
        setProfile((prev) =>
          prev && prev.uid === targetUid ? { ...prev, dungeon: regenResult.dungeon } : prev
        );
        if (regenResult.isNewMorning) {
          showToast(
            '00:00 Morning Recovery: Account Health & all 4 Stamina bars restored to 100%!'
          );
        }
      })
      .catch((err) => {
        console.warn('Could not persist daily 00:00 vitals recovery:', err);
        lastVitalsRegenAttemptRef.current = '';
      });
  }, [
    profile,
    todayDateKey,
    showToast,
  ]);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
      setAuthReady(true);
      if (!user) {
        setProfile(null);
        setPlan(null);
        setSavedGates({});
        setIsAdmin(false);
        setActiveView('quests');
        setShowQuestAlertModal(false);
      } else {
        setDeviceAlertsEnabled(isDeviceAlertsPreferenceEnabled(user.uid));
      }
    });
    return unsub;
  }, []);

  // Load hunter profile & active monthly plan once authenticated
  useEffect(() => {
    if (!authReady || !firebaseUser) return;
    let cancelled = false;

    const loadSession = async () => {
      setLoadingData(true);
      setSessionError(null);
      try {
        const { profile: loadedProfile, isAdmin: adminFlag } =
          await initializeAuthenticatedHunter(firebaseUser);

        if (cancelled) return;
        setIsAdmin(adminFlag);

        let loadedPlan: MonthlyPlan | null = null;
        if (loadedProfile.activePlanId) {
          loadedPlan = await getMonthlyPlan(firebaseUser.uid, loadedProfile.activePlanId);
        }

        let loadedGatesMap: Record<number, SavedDungeonGate> = {};
        try {
          const gatesList = await listSavedDungeonGates(firebaseUser.uid);
          loadedGatesMap = Object.fromEntries(gatesList.map((g) => [g.depth, g]));
        } catch (gateErr) {
          console.warn('Could not load saved dungeon gates:', gateErr);
        }

        if (cancelled) return;
        setSavedGates(loadedGatesMap);

        // Evaluate any missed scheduled training days since last login
        if (loadedPlan && loadedProfile.onboardingComplete) {
          const evalResult = evaluateMissedWorkouts(loadedProfile, loadedPlan, todayDateKey);
          if (evalResult.penaltyTriggered) {
            await Promise.all([
              updateMonthlyPlanDays(firebaseUser.uid, evalResult.plan.id, evalResult.plan.days),
              updateHunterProfileFields(firebaseUser.uid, {
                streak: evalResult.profile.streak,
                stats: evalResult.profile.stats,
                avatar: evalResult.profile.avatar,
                unlockedGearIds: evalResult.profile.unlockedGearIds,
                revokedGearIds: evalResult.profile.revokedGearIds,
                levelUpRewards: evalResult.profile.levelUpRewards,
                lastEvaluatedDate: evalResult.profile.lastEvaluatedDate,
                lastPenaltyNotice: evalResult.profile.lastPenaltyNotice,
              }),
            ]);
            if (!cancelled) {
              setProfile(evalResult.profile);
              setPlan(evalResult.plan);
            }
            return;
          }
        }

        setProfile(loadedProfile);
        setPlan(loadedPlan);
      } catch (err) {
        if (!cancelled) {
          setSessionError(
            err instanceof Error ? err.message : 'Unable to load your hunter profile from Firestore.'
          );
        }
      } finally {
        if (!cancelled) setLoadingData(false);
      }
    };

    void loadSession();
    return () => {
      cancelled = true;
    };
  }, [authReady, firebaseUser, todayDateKey, reloadNonce]);

  const todayQuestDay = useMemo(() => {
    if (!plan) return undefined;
    return plan.days.find((d) => d.date === todayDateKey);
  }, [plan, todayDateKey]);

  const monthExpired = useMemo(() => {
    if (!plan) return true;
    return todayDateKey > plan.endDate || plan.status === 'completed';
  }, [plan, todayDateKey]);

  // Automatically notify the player when a new daily quest arrives (Web & Installed PWA)
  useEffect(() => {
    if (!profile || !profile.onboardingComplete || !plan || !todayQuestDay) return;
    const shouldNotify = shouldShowDailyQuestAlert({
      todayDateKey,
      todayDay: todayQuestDay,
      lastAcknowledgedDate: getLastAcknowledgedQuestDate(profile.uid),
      monthExpired,
    });
    if (!shouldNotify) return;

    setShowQuestAlertModal(true);
    void dispatchSystemQuestDeviceNotification({
      uid: profile.uid,
      username: profile.username,
      day: todayQuestDay,
      unitSystem: profile.unitSystem,
    });
  }, [profile, plan, todayQuestDay, todayDateKey, monthExpired]);

  const handleAcknowledgeQuestAlert = useCallback(() => {
    if (profile) {
      markQuestDateAcknowledged(profile.uid, todayDateKey);
    }
    setShowQuestAlertModal(false);
  }, [profile, todayDateKey]);

  const handleEnableDeviceNotifications = useCallback(async () => {
    if (!profile) return;
    const nextState = await requestDeviceNotificationPermission(profile.uid);
    setNotificationState(nextState);
    if (nextState === 'granted') {
      setDeviceAlertsEnabled(true);
      showToast('Device quest alerts enabled.');
      if (todayQuestDay && !todayQuestDay.isOffDay) {
        await dispatchSystemQuestDeviceNotification({
          uid: profile.uid,
          username: profile.username,
          day: todayQuestDay,
          unitSystem: profile.unitSystem,
          force: true,
        });
      }
    } else if (nextState === 'denied') {
      showToast('Browser notifications are blocked. In-app System quest alerts remain active.');
    }
  }, [profile, todayQuestDay, showToast]);

  const handleToggleDeviceAlerts = useCallback(
    (enabled: boolean) => {
      if (!profile) return;
      setDeviceAlertsPreference(profile.uid, enabled);
      setDeviceAlertsEnabled(enabled);
      showToast(enabled ? 'Device quest alerts enabled.' : 'Device quest alerts paused.');
    },
    [profile, showToast]
  );

  const handlePreviewQuestAlert = useCallback(async () => {
    if (!profile || !todayQuestDay || todayQuestDay.isOffDay) {
      showToast('No active training quest scheduled for today.');
      return;
    }
    clearQuestDateAcknowledged(profile.uid);
    setShowQuestAlertModal(true);
    if (notificationState === 'granted') {
      await dispatchSystemQuestDeviceNotification({
        uid: profile.uid,
        username: profile.username,
        day: todayQuestDay,
        unitSystem: profile.unitSystem,
        force: true,
      });
    }
  }, [profile, todayQuestDay, notificationState, showToast]);

  const handleCompleteOnboarding = async (data: {
    gender: Gender;
    weightKg: number;
    heightCm: number;
    age: number;
    unitSystem: UnitSystem;
    fitnessLevel: FitnessLevel;
    equipmentType: EquipmentType;
    goals: FitnessGoalId[];
    offDays: number[];
  }) => {
    if (!profile) return;
    setBusy(true);
    try {
      const updatedProfile: HunterProfile = {
        ...profile,
        ...data,
        onboardingComplete: true,
        lastEvaluatedDate: todayDateKey,
      };
      const month1 = generateMonthlyPlan({
        profile: updatedProfile,
        startDate: todayDateKey,
        offDays: data.offDays,
        monthNumber: 1,
        weeklyFeedback: 'initial',
      });

      const createdNewPlan = await createMonthlyPlanDoc(month1);
      if (!createdNewPlan && !profile.onboardingComplete) {
        await updateMonthlyPlanSchedule(profile.uid, month1.id, month1.days, month1.offDays);
      }
      await updateHunterProfileFields(profile.uid, {
        onboardingComplete: true,
        gender: data.gender,
        weightKg: data.weightKg,
        heightCm: data.heightCm,
        age: data.age,
        unitSystem: data.unitSystem,
        fitnessLevel: data.fitnessLevel,
        equipmentType: data.equipmentType,
        goals: data.goals,
        offDays: data.offDays,
        activePlanId: month1.id,
        lastEvaluatedDate: todayDateKey,
      });

      clearQuestDateAcknowledged(profile.uid);
      setProfile({ ...updatedProfile, activePlanId: month1.id });
      setPlan(month1);
      showToast('Month 1 Quest Plan generated. Your training begins today.');
    } finally {
      setBusy(false);
    }
  };

  const handleUpdateExerciseProgress = async (
    dayDate: string,
    exerciseId: string,
    nextCompleted: number
  ) => {
    if (!profile || !plan) return;
    setBusy(true);
    try {
      const targetDay = plan.days.find((d) => d.date === dayDate);
      if (!targetDay || targetDay.isOffDay) return;

      const wasAlreadyCompleted = targetDay.status === 'completed';
      const updatedExercises = targetDay.exercises.map((ex) => {
        if (ex.exerciseId !== exerciseId) return ex;
        const clamped = Math.max(0, Math.min(ex.target, nextCompleted));
        return {
          ...ex,
          completed: clamped,
          isCompleted: clamped >= ex.target,
        };
      });

      const allComplete = updatedExercises.every((ex) => ex.isCompleted);

      let nextProfile = profile;
      let earnedXpToday = targetDay.xpEarned;

      if (allComplete && !wasAlreadyCompleted) {
        const nextStreak = profile.streak + 1;
        const { xp, statGains } = calculateDailyQuestXpAndStats(
          { ...targetDay, exercises: updatedExercises },
          nextStreak
        );
        earnedXpToday = xp;

        const preProgression: HunterProfile = {
          ...profile,
          streak: nextStreak,
          longestStreak: Math.max(profile.longestStreak, nextStreak),
          workoutsCompleted: profile.workoutsCompleted + 1,
        };
        const xpResult = applyXpAndProgression(preProgression, xp, dayDate, statGains);
        nextProfile = xpResult.profile;

        // Roll the exact 1% chance for a Special Quest!
        const specialQuest = rollSpecialQuest(dayDate);
        if (specialQuest) {
          nextProfile = {
            ...nextProfile,
            activeSpecialQuest: specialQuest,
          };
        }

        const updatedDays = plan.days.map((d) =>
          d.date === dayDate
            ? {
                ...d,
                exercises: updatedExercises,
                status: 'completed' as const,
                xpEarned: earnedXpToday,
                completedAtIso: new Date().toISOString(),
              }
            : d
        );

        await Promise.all([
          updateMonthlyPlanDays(profile.uid, plan.id, updatedDays),
          updateHunterProfileFields(profile.uid, {
            level: nextProfile.level,
            xp: nextProfile.xp,
            totalXp: nextProfile.totalXp,
            streak: nextProfile.streak,
            longestStreak: nextProfile.longestStreak,
            workoutsCompleted: nextProfile.workoutsCompleted,
            stats: nextProfile.stats,
            unlockedGearIds: nextProfile.unlockedGearIds,
            revokedGearIds: nextProfile.revokedGearIds,
            unlockedAchievementIds: nextProfile.unlockedAchievementIds,
            levelUpRewards: nextProfile.levelUpRewards,
            activeSpecialQuest: nextProfile.activeSpecialQuest ?? null,
          }),
        ]);

        setPlan({ ...plan, days: updatedDays });
        setProfile(nextProfile);

        if (specialQuest) {
          showToast(`Daily Quest Cleared (+${xp} XP) — A rare 1% Special Quest appeared!`);
        } else if (xpResult.leveledUp) {
          showToast(`Level Up! Reached Level ${nextProfile.level} (+${xp} XP)`);
        } else {
          showToast(`Daily Quest Cleared! Earned +${xp} XP.`);
        }
      } else {
        const updatedDays = plan.days.map((d) =>
          d.date === dayDate ? { ...d, exercises: updatedExercises } : d
        );
        await updateMonthlyPlanDays(profile.uid, plan.id, updatedDays);
        setPlan({ ...plan, days: updatedDays });
      }
    } finally {
      setBusy(false);
    }
  };

  const handleSaveQuestEdits = async (dayDate: string, nextExercises: DailyQuestExercise[]) => {
    if (!profile || !plan) return;
    const targetDay = plan.days.find((d) => d.date === dayDate);
    if (!targetDay) return;

    const modifiedDay = modifyDayQuestExercises(targetDay, nextExercises);
    const updatedDays = plan.days.map((d) => (d.date === dayDate ? modifiedDay : d));

    await updateMonthlyPlanDays(profile.uid, plan.id, updatedDays);
    setPlan({ ...plan, days: updatedDays });
    showToast('Daily quest exercises updated.');
  };

  const handleCompleteSpecialQuest = async () => {
    if (!profile) return;
    setBusy(true);
    try {
      const result = completeSpecialQuest(profile, todayDateKey);
      const nextProfile = result.profile;

      await updateHunterProfileFields(profile.uid, {
        level: nextProfile.level,
        xp: nextProfile.xp,
        totalXp: nextProfile.totalXp,
        specialQuestsCompleted: nextProfile.specialQuestsCompleted,
        stats: nextProfile.stats,
        unlockedGearIds: nextProfile.unlockedGearIds,
        revokedGearIds: nextProfile.revokedGearIds,
        unlockedAchievementIds: nextProfile.unlockedAchievementIds,
        levelUpRewards: nextProfile.levelUpRewards,
        activeSpecialQuest: nextProfile.activeSpecialQuest ?? null,
      });

      setProfile(nextProfile);
      showToast(
        result.leveledUp
          ? `Special Quest Conquered! Reached Level ${nextProfile.level} & claimed Sovereign rewards!`
          : 'Special Quest Conquered! Heavy XP and Relic rewards claimed!'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleDeclineSpecialQuest = async () => {
    if (!profile) return;
    setBusy(true);
    try {
      const nextProfile = failSpecialQuestWithoutPenalty(profile);
      await updateHunterProfileFields(profile.uid, {
        activeSpecialQuest: nextProfile.activeSpecialQuest ?? null,
      });
      setProfile(nextProfile);
      showToast('Special Quest skipped. Zero penalties applied.');
    } finally {
      setBusy(false);
    }
  };

  const handleDismissPenaltyNotice = async () => {
    if (!profile) return;
    setBusy(true);
    try {
      await updateHunterProfileFields(profile.uid, { lastPenaltyNotice: null });
      setProfile({ ...profile, lastPenaltyNotice: null });
    } finally {
      setBusy(false);
    }
  };

  const handleSaveAvatar = async (avatar: AvatarConfig) => {
    if (!profile) return;
    setBusy(true);
    try {
      await updateHunterProfileFields(profile.uid, { avatar });
      setProfile({ ...profile, avatar });
      showToast('Avatar and equipment saved.');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveProfileSettings = async (payload: ProfileSettingsUpdatePayload) => {
    if (!profile) return;
    setBusy(true);
    try {
      const equipmentChanged =
        (profile.equipmentType ?? 'full_gym') !== payload.equipmentType;

      const updatedProfile: HunterProfile = {
        ...profile,
        unitSystem: payload.unitSystem,
        gender: payload.gender,
        age: payload.age,
        weightKg: payload.weightKg,
        heightCm: payload.heightCm,
        fitnessLevel: payload.fitnessLevel,
        equipmentType: payload.equipmentType,
        goals: payload.goals,
        offDays: payload.offDays,
      };

      const profileUpdates = {
        unitSystem: payload.unitSystem,
        gender: payload.gender,
        age: payload.age,
        weightKg: payload.weightKg,
        heightCm: payload.heightCm,
        fitnessLevel: payload.fitnessLevel,
        equipmentType: payload.equipmentType,
        goals: payload.goals,
        offDays: payload.offDays,
      };

      let nextPlan = plan;
      const shouldRegenerateRemaining =
        Boolean(plan && plan.status !== 'completed') &&
        (payload.recalibrateUpcoming || equipmentChanged);

      if (shouldRegenerateRemaining && plan) {
        const { days: mergedDays, offDays: nextOffDays } = regenerateRemainingMonthlyPlan(
          plan,
          updatedProfile,
          payload.offDays,
          todayDateKey,
          { forceEquipmentRegeneration: equipmentChanged }
        );

        await Promise.all([
          updateHunterProfileFields(profile.uid, profileUpdates),
          updateMonthlyPlanSchedule(profile.uid, plan.id, mergedDays, nextOffDays),
        ]);
        nextPlan = { ...plan, days: mergedDays, offDays: nextOffDays };
      } else {
        await updateHunterProfileFields(profile.uid, profileUpdates);
      }

      setProfile(updatedProfile);
      setPlan(nextPlan);
      showToast(
        equipmentChanged && plan && plan.status !== 'completed'
          ? 'Equipment updated & remaining days of this month regenerated.'
          : shouldRegenerateRemaining
            ? 'Profile settings saved & upcoming daily quests recalibrated.'
            : 'Profile settings saved.'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleGenerateNextMonth = async (payload: {
    weeklyFeedback: WeeklyFeedbackOption;
    feedbackNote: string;
    offDays: number[];
    goals: FitnessGoalId[];
    equipmentType: EquipmentType;
  }) => {
    if (!profile) return;
    setBusy(true);
    try {
      const nextMonthNum = (plan?.monthNumber ?? 0) + 1;
      if (plan && plan.status !== 'completed') {
        await completeMonthlyPlan(
          profile.uid,
          plan.id,
          plan.days,
          payload.weeklyFeedback,
          payload.feedbackNote
        );
      }

      const nextProfileForGen: HunterProfile = {
        ...profile,
        goals: payload.goals,
        offDays: payload.offDays,
        equipmentType: payload.equipmentType,
      };

      const nextPlan = generateMonthlyPlan({
        profile: nextProfileForGen,
        startDate: todayDateKey,
        offDays: payload.offDays,
        monthNumber: nextMonthNum,
        previousIntensityMultiplier: plan?.intensityMultiplier ?? 1.0,
        weeklyFeedback: payload.weeklyFeedback,
        feedbackNote: payload.feedbackNote,
      });

      await createMonthlyPlanDoc(nextPlan);
      await updateHunterProfileFields(profile.uid, {
        goals: payload.goals,
        offDays: payload.offDays,
        equipmentType: payload.equipmentType,
        activePlanId: nextPlan.id,
        lastEvaluatedDate: todayDateKey,
      });

      clearQuestDateAcknowledged(profile.uid);
      setPlan(nextPlan);
      setProfile({
        ...profile,
        goals: payload.goals,
        offDays: payload.offDays,
        equipmentType: payload.equipmentType,
        activePlanId: nextPlan.id,
        lastEvaluatedDate: todayDateKey,
      });
      showToast(`Month ${nextMonthNum} generated (${nextPlan.intensityMultiplier}x intensity).`);
    } finally {
      setBusy(false);
    }
  };

  // Admin Console Live Test Handlers
  const handleAdminGrantXp = async (amount: number) => {
    if (!profile) return;
    setBusy(true);
    try {
      const result = applyXpAndProgression(profile, amount, todayDateKey);
      const next = result.profile;
      await updateHunterProfileFields(profile.uid, {
        level: next.level,
        xp: next.xp,
        totalXp: next.totalXp,
        stats: next.stats,
        unlockedGearIds: next.unlockedGearIds,
        revokedGearIds: next.revokedGearIds,
        unlockedAchievementIds: next.unlockedAchievementIds,
        levelUpRewards: next.levelUpRewards,
      });
      setProfile(next);
      showToast(
        result.leveledUp
          ? `[Admin] Granted +${amount} XP → Level ${next.level}!`
          : `[Admin] Granted +${amount} XP.`
      );
    } finally {
      setBusy(false);
    }
  };

  const handleAdminForceSpecialQuest = async () => {
    if (!profile) return;
    setBusy(true);
    try {
      const sq = rollSpecialQuest(todayDateKey, Math.random, true);
      await updateHunterProfileFields(profile.uid, { activeSpecialQuest: sq });
      setProfile({ ...profile, activeSpecialQuest: sq });
      setActiveView('quests');
      showToast('[Admin] Forced 1% Special Quest trigger.');
    } finally {
      setBusy(false);
    }
  };

  const handleAdminSimulateMissedDay = async () => {
    if (!profile || !plan) return;
    setBusy(true);
    try {
      // Simulate evaluating on the day after the first pending training day
      const pendingDay = plan.days.find((d) => !d.isOffDay && d.status === 'pending');
      const syntheticToday = pendingDay
        ? addDaysToDateKey(pendingDay.date, 1)
        : addDaysToDateKey(todayDateKey, 2);

      const evalRes = evaluateMissedWorkouts(profile, plan, syntheticToday);
      if (evalRes.penaltyTriggered) {
        await Promise.all([
          updateMonthlyPlanDays(profile.uid, evalRes.plan.id, evalRes.plan.days),
          updateHunterProfileFields(profile.uid, {
            streak: evalRes.profile.streak,
            stats: evalRes.profile.stats,
            avatar: evalRes.profile.avatar,
            unlockedGearIds: evalRes.profile.unlockedGearIds,
            revokedGearIds: evalRes.profile.revokedGearIds,
            levelUpRewards: evalRes.profile.levelUpRewards,
            lastEvaluatedDate: todayDateKey,
            lastPenaltyNotice: evalRes.profile.lastPenaltyNotice,
          }),
        ]);
        setPlan(evalRes.plan);
        setProfile({ ...evalRes.profile, lastEvaluatedDate: todayDateKey });
        setActiveView('quests');
        showToast('[Admin] Simulated missed workout day penalty.');
      } else {
        showToast('[Admin] No pending training days left to miss. Reset today first.');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleAdminResetTodayQuest = async () => {
    if (!profile || !plan) return;
    setBusy(true);
    try {
      const updatedDays = plan.days.map((d) => {
        if (d.date !== todayDateKey || d.isOffDay) return d;
        return {
          ...d,
          status: 'pending' as const,
          xpEarned: 0,
          exercises: d.exercises.map((ex) => ({ ...ex, completed: 0, isCompleted: false })),
        };
      });
      await updateMonthlyPlanDays(profile.uid, plan.id, updatedDays);
      setPlan({ ...plan, days: updatedDays });
      showToast("[Admin] Reset today's quest progress.");
    } finally {
      setBusy(false);
    }
  };

  const handleSaveDungeonProgress = useCallback(
    async (nextDungeon: DungeonProgress, toastMessage?: string) => {
      const currentProfile = profileRef.current;
      if (!currentProfile) return;
      setBusy(true);
      try {
        await updateHunterProfileFields(currentProfile.uid, { dungeon: nextDungeon });
        setProfile((prev) => (prev ? { ...prev, dungeon: nextDungeon } : prev));
        if (toastMessage) {
          showToast(toastMessage);
        }
      } finally {
        setBusy(false);
      }
    },
    [showToast]
  );

  const handleEnsureSavedGate = useCallback(
    async (
      initialGate: Omit<SavedDungeonGate, 'createdAt' | 'updatedAt'>
    ): Promise<SavedDungeonGate> => {
      const saved = await ensureSavedDungeonGate(initialGate);
      setSavedGates((prev) => ({ ...prev, [saved.depth]: saved }));
      return saved;
    },
    []
  );

  const handleSaveGateActiveRun = useCallback(
    async (
      depth: number,
      activeRun: SavedGateActiveRun | null,
      lastEnteredAtIso?: string,
      persistentProgress?: {
        claimedChallengeIds: string[];
        discoveredTileIds: string[];
        visitedTileIds: string[];
        clearedTileIds: string[];
        totalChallengeCount: number;
      }
    ) => {
      const currentProfile = profileRef.current;
      if (!currentProfile) return;
      const gateId = getGateDocId(depth);

      const writes: Array<Promise<void>> = [
        updateSavedGateActiveRun(
          currentProfile.uid,
          gateId,
          activeRun,
          lastEnteredAtIso,
          persistentProgress
        ),
      ];

      let nextDungeonForState: DungeonProgress | null = null;
      if (activeRun) {
        const baseDungeon = getNormalizedDungeonProgress(currentProfile);
        const unchanged =
          baseDungeon.currentHp === activeRun.playerHp &&
          baseDungeon.currentStamina?.str === activeRun.playerStamina.str &&
          baseDungeon.currentStamina?.agi === activeRun.playerStamina.agi &&
          baseDungeon.currentStamina?.vit === activeRun.playerStamina.vit &&
          baseDungeon.currentStamina?.end === activeRun.playerStamina.end &&
          baseDungeon.healthPotions === activeRun.healthPotions &&
          baseDungeon.greaterHealthPotions === activeRun.greaterHealthPotions &&
          baseDungeon.staminaPotions === activeRun.staminaPotions &&
          baseDungeon.lastVitalsRegenDate === todayDateKey;

        if (!unchanged) {
          nextDungeonForState = {
            ...baseDungeon,
            healthPotions: activeRun.healthPotions,
            greaterHealthPotions: activeRun.greaterHealthPotions,
            staminaPotions: activeRun.staminaPotions,
            currentHp: activeRun.playerHp,
            currentStamina: { ...activeRun.playerStamina },
            lastVitalsRegenDate: todayDateKey,
          };
          writes.push(
            updateHunterProfileFields(currentProfile.uid, { dungeon: nextDungeonForState })
          );
        }
      }

      await Promise.all(writes);

      if (nextDungeonForState) {
        const syncedDungeon = nextDungeonForState;
        setProfile((prev) =>
          prev && prev.uid === currentProfile.uid ? { ...prev, dungeon: syncedDungeon } : prev
        );
      }

      setSavedGates((prev) => {
        const existing = prev[depth];
        if (!existing) return prev;
        const mergedClaimed = persistentProgress
          ? Array.from(
              new Set([
                ...(existing.claimedChallengeIds ?? []),
                ...persistentProgress.claimedChallengeIds,
              ])
            )
          : existing.claimedChallengeIds;
        const mergedDiscovered = persistentProgress
          ? Array.from(
              new Set([
                ...(existing.discoveredTileIds ?? []),
                ...persistentProgress.discoveredTileIds,
              ])
            )
          : existing.discoveredTileIds;
        const mergedVisited = persistentProgress
          ? Array.from(
              new Set([
                ...(existing.visitedTileIds ?? []),
                ...persistentProgress.visitedTileIds,
              ])
            )
          : existing.visitedTileIds;
        const mergedClearedTiles = persistentProgress
          ? Array.from(
              new Set([
                ...(existing.clearedTileIds ?? []),
                ...persistentProgress.clearedTileIds,
              ])
            )
          : existing.clearedTileIds;
        return {
          ...prev,
          [depth]: {
            ...existing,
            activeRun,
            lastEnteredAtIso: lastEnteredAtIso ?? existing.lastEnteredAtIso,
            ...(persistentProgress
              ? {
                  claimedChallengeIds: mergedClaimed,
                  discoveredTileIds: mergedDiscovered,
                  visitedTileIds: mergedVisited,
                  clearedTileIds: mergedClearedTiles,
                  totalChallengeCount: Math.max(
                    existing.totalChallengeCount ?? 0,
                    persistentProgress.totalChallengeCount
                  ),
                }
              : {}),
          },
        };
      });
    },
    [todayDateKey]
  );

  const handleCompleteGateRun = useCallback(
    async (params: {
      fallbackDungeon: DungeonProgress;
      runOutcome: GateRunOutcomeInput;
      fallbackGateRecord: Omit<SavedDungeonGate, 'createdAt' | 'updatedAt'>;
      toastMessage: string;
    }) => {
      const currentProfile = profileRef.current;
      if (!currentProfile) return;
      setBusy(true);
      try {
        const gateId = getGateDocId(params.runOutcome.depth);
        const { dungeon: committedDungeon, gate: committedGate } = await completeDungeonGateRun({
          hunterId: currentProfile.uid,
          gateId,
          fallbackDungeon: params.fallbackDungeon,
          fallbackGateRecord: params.fallbackGateRecord,
          runOutcome: params.runOutcome,
        });

        setProfile((prev) => (prev ? { ...prev, dungeon: committedDungeon } : prev));
        setSavedGates((prev) => ({
          ...prev,
          [committedGate.depth]: committedGate,
        }));
        showToast(params.toastMessage);
      } finally {
        setBusy(false);
      }
    },
    [showToast]
  );

  const handleClaimGateFullClearReward = useCallback(
    async (params: {
      depth: number;
      choiceId: 'gold_hoard' | 'supply_cache';
      maxHp: number;
      maxStamina: HunterProfile['stats'];
      fallbackDungeon: DungeonProgress;
      fallbackGateRecord: Omit<SavedDungeonGate, 'createdAt' | 'updatedAt'>;
      basePotions?: {
        healthPotions: number;
        greaterHealthPotions: number;
        staminaPotions: number;
      };
      persistentProgress: PersistentGateProgressSnapshot;
    }) => {
      const currentProfile = profileRef.current;
      if (!currentProfile) return;
      setBusy(true);
      try {
        const gateId = getGateDocId(params.depth);
        const { dungeon: committedDungeon, gate: committedGate, rewardSummary } =
          await claimGateFullClearReward({
            hunterId: currentProfile.uid,
            gateId,
            depth: params.depth,
            choiceId: params.choiceId,
            maxHp: params.maxHp,
            maxStamina: params.maxStamina,
            todayDateKey,
            fallbackDungeon: params.fallbackDungeon,
            fallbackGateRecord: params.fallbackGateRecord,
            basePotions: params.basePotions,
            persistentProgress: params.persistentProgress,
          });

        setProfile((prev) => (prev ? { ...prev, dungeon: committedDungeon } : prev));
        setSavedGates((prev) => ({
          ...prev,
          [committedGate.depth]: committedGate,
        }));
        showToast(rewardSummary);
      } finally {
        setBusy(false);
      }
    },
    [showToast, todayDateKey]
  );

  const handleAdminGrantGold = async (amount: number) => {
    if (!profile) return;
    const current = getNormalizedDungeonProgress(profile);
    const nextDungeon: DungeonProgress = {
      ...current,
      gold: Math.min(100_000_000, current.gold + amount),
    };
    await handleSaveDungeonProgress(nextDungeon, `[Admin] Granted +${amount} Gold.`);
  };

  const handleAdminUpdateHunterStatsAndVitals = async (
    payload: AdminStatsVitalsUpdatePayload
  ) => {
    setBusy(true);
    try {
      await updateHunterProfileFields(payload.targetUid, {
        level: payload.level,
        stats: payload.stats,
        dungeon: payload.dungeon,
      });

      if (profileRef.current && payload.targetUid === profileRef.current.uid) {
        // Clear regen dedupe key so simulating a 00:00 rollover triggers immediately
        lastVitalsRegenAttemptRef.current = '';
        setProfile((prev) =>
          prev && prev.uid === payload.targetUid
            ? {
                ...prev,
                level: payload.level,
                stats: payload.stats,
                dungeon: payload.dungeon,
              }
            : prev
        );
      }

      showToast(payload.summaryMessage);
    } finally {
      setBusy(false);
    }
  };

  if (!authReady || (firebaseUser && loadingData && !profile)) {
    return (
      <div className="min-h-screen bg-[#060B18] text-slate-100 flex items-center justify-center p-6">
        <div className="system-window system-corner rounded-xl px-8 py-6 text-center space-y-2">
          <p className="font-display text-xl font-bold text-sky-300 system-glow-text">Arise</p>
          <p className="text-xs text-slate-400">Synchronizing Hunter Data...</p>
        </div>
      </div>
    );
  }

  if (firebaseUser && sessionError && !profile) {
    return (
      <div className="min-h-screen bg-[#060B18] text-slate-100 flex items-center justify-center p-6">
        <div className="system-window system-corner max-w-md w-full rounded-xl p-6 space-y-4">
          <h2 className="font-display text-lg font-bold text-rose-300">
            Unable to Synchronize Hunter Profile
          </h2>
          <p className="text-xs text-slate-300 break-words leading-relaxed">{sessionError}</p>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setReloadNonce((n) => n + 1)}
              className="min-h-[42px] px-4 py-2 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold text-xs"
            >
              Retry
            </button>
            <button
              type="button"
              onClick={() => void signOutHunter()}
              className="min-h-[42px] px-4 py-2 rounded-lg border border-slate-700 text-slate-300 hover:text-white text-xs font-medium"
            >
              Sign Out
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!firebaseUser || !profile) {
    return (
      <>
        <AuthScreen />
        <OfflineIndicator />
      </>
    );
  }

  if (!profile.onboardingComplete) {
    return (
      <>
        <OnboardingFlow profile={profile} saving={busy} onComplete={handleCompleteOnboarding} />
        <OfflineIndicator />
      </>
    );
  }

  const navItems: Array<{ id: ActiveView; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'quests', label: 'Quests', icon: Sword },
    { id: 'dungeon', label: 'Dungeon', icon: Swords },
    { id: 'library', label: 'Library', icon: BookOpen },
    { id: 'schedule', label: 'Schedule', icon: Calendar },
    { id: 'hunter', label: 'Hunter', icon: UserIcon },
    ...(isAdmin ? [{ id: 'admin' as const, label: 'Admin', icon: Shield }] : []),
  ];

  return (
    <div className="min-h-screen bg-[#060B18] text-slate-100 flex flex-col">
      {/* Desktop & Mobile Top Navigation Bar (Strict 3-Zone Contract) */}
      <header className="sticky top-0 z-30 h-14 lg:h-16 bg-[#060B18]/92 backdrop-blur-md border-b border-sky-400/20">
        <div className="max-w-6xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-8">
          {/* Zone 1: Single-line Brand Wordmark */}
          <button
            type="button"
            onClick={() => setActiveView('quests')}
            className="font-display text-xl lg:text-2xl font-bold tracking-wider text-sky-300 system-glow-text whitespace-nowrap shrink-0"
          >
            Arise
          </button>

          {/* Zone 2: Desktop Single-Line Text Navigation */}
          <nav className="hidden lg:flex items-center gap-7 text-sm font-medium" aria-label="Primary">
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveView(item.id)}
                className={`py-1 transition-colors whitespace-nowrap shrink-0 border-b-2 ${
                  activeView === item.id
                    ? 'border-sky-400 text-white font-semibold'
                    : 'border-transparent text-slate-400 hover:text-slate-100'
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>

          {/* Zone 3: Action Controls */}
          <div className="flex items-center gap-2.5 shrink-0">
            <PWAInstallButton compact />
            <button
              type="button"
              onClick={() => void signOutHunter()}
              className="min-h-[40px] px-3 py-1.5 rounded-lg border border-slate-700 hover:border-slate-500 text-slate-300 hover:text-white text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Sign Out</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Container */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-6 pb-24 lg:pb-10">
        {activeView === 'quests' && (
          <DailyQuestView
            profile={profile}
            plan={plan}
            todayDateKey={todayDateKey}
            busy={busy}
            onUpdateExerciseProgress={handleUpdateExerciseProgress}
            onSaveQuestEdits={handleSaveQuestEdits}
            onCompleteSpecialQuest={handleCompleteSpecialQuest}
            onDeclineSpecialQuest={handleDeclineSpecialQuest}
            onDismissPenaltyNotice={handleDismissPenaltyNotice}
            onOpenNextMonthModal={() => setShowNextMonthModal(true)}
            onOpenQuestAlert={() => setShowQuestAlertModal(true)}
            onInspectExercise={(ex) => setSelectedExercise(ex)}
          />
        )}

        {activeView === 'dungeon' && (
          <DungeonView
            profile={profile}
            savedGates={savedGates}
            todayDateKey={todayDateKey}
            busy={busy}
            onSaveDungeonProgress={handleSaveDungeonProgress}
            onEnsureSavedGate={handleEnsureSavedGate}
            onSaveGateActiveRun={handleSaveGateActiveRun}
            onCompleteGateRun={handleCompleteGateRun}
            onClaimFullClearReward={handleClaimGateFullClearReward}
            onOpenArmory={() => setActiveView('hunter')}
          />
        )}

        {activeView === 'library' && (
          <ExerciseLibraryView
            unitSystem={profile.unitSystem}
            onSelectExercise={(ex) => setSelectedExercise(ex)}
          />
        )}

        {activeView === 'schedule' && (
          <ScheduleView
            plan={plan}
            todayDateKey={todayDateKey}
            unitSystem={profile.unitSystem}
            onOpenNextMonthModal={() => setShowNextMonthModal(true)}
          />
        )}

        {activeView === 'hunter' && (
          <AvatarGearView
            profile={profile}
            saving={busy}
            notificationState={notificationState}
            deviceAlertsEnabled={deviceAlertsEnabled}
            onEnableDeviceNotifications={handleEnableDeviceNotifications}
            onToggleDeviceAlerts={handleToggleDeviceAlerts}
            onSendTestQuestAlert={handlePreviewQuestAlert}
            onSaveAvatar={handleSaveAvatar}
            onSaveProfileSettings={handleSaveProfileSettings}
          />
        )}

        {activeView === 'admin' && isAdmin && (
          <AdminConsoleView
            currentUid={firebaseUser.uid}
            profile={profile}
            plan={plan}
            todayDateKey={todayDateKey}
            busy={busy}
            onGrantXp={handleAdminGrantXp}
            onGrantGold={handleAdminGrantGold}
            onForceSpecialQuest={handleAdminForceSpecialQuest}
            onSimulateMissedDay={handleAdminSimulateMissedDay}
            onResetTodayQuest={handleAdminResetTodayQuest}
            onTestQuestAlert={handlePreviewQuestAlert}
            onOpenNextMonthModal={() => setShowNextMonthModal(true)}
            onUpdateHunterStatsAndVitals={handleAdminUpdateHunterStatsAndVitals}
          />
        )}
      </main>

      {/* Mobile Bottom Navigation Bar (Android PWA Thumb Zone) */}
      <nav
        aria-label="Mobile navigation"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-[#060B18]/95 backdrop-blur-md border-t border-sky-400/20 pb-safe"
      >
        <div
          className={`grid h-16 items-center ${
            navItems.length === 6
              ? 'grid-cols-6'
              : navItems.length === 5
                ? 'grid-cols-5'
                : 'grid-cols-4'
          }`}
        >
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveView(item.id)}
                className={`min-h-[48px] flex flex-col items-center justify-center gap-1 transition-colors ${
                  active ? 'text-sky-300' : 'text-slate-500 hover:text-slate-300'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="text-[10px] font-medium leading-none">{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* System Toast Notification */}
      {toast && (
        <div
          role="status"
          className="fixed top-20 right-4 z-50 max-w-sm system-window rounded-xl px-4 py-3 text-xs font-medium text-sky-100"
        >
          {toast}
        </div>
      )}

      {/* Modals */}
      {showQuestAlertModal && plan && todayQuestDay && !todayQuestDay.isOffDay && !monthExpired && (
        <SystemQuestNotificationModal
          profile={profile}
          monthNumber={plan.monthNumber}
          day={todayQuestDay}
          busy={busy}
          notificationState={notificationState}
          onEnableDeviceNotifications={handleEnableDeviceNotifications}
          onUpdateExerciseProgress={handleUpdateExerciseProgress}
          onInspectExercise={(ex) => setSelectedExercise(ex)}
          onAcknowledge={handleAcknowledgeQuestAlert}
        />
      )}

      <ExerciseVideoModal
        exercise={selectedExercise}
        unitSystem={profile.unitSystem}
        onClose={() => setSelectedExercise(null)}
      />

      {showNextMonthModal && (
        <NextMonthModal
          currentMonthNumber={plan?.monthNumber ?? 1}
          defaultOffDays={profile.offDays}
          profile={profile}
          generating={busy}
          onGenerate={handleGenerateNextMonth}
          onClose={() => setShowNextMonthModal(false)}
        />
      )}

      <OfflineIndicator />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AriseAppShell />
    </ErrorBoundary>
  );
}
