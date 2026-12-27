import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  CalendarPlus,
  Coins,
  Database,
  Heart,
  RefreshCw,
  RotateCcw,
  Save,
  Shield,
  Sliders,
  Sparkles,
  Sun,
  UserPlus,
  Zap,
} from 'lucide-react';
import { ACHIEVEMENTS_CATALOG } from '../data/config/achievements';
import { GEAR_CATALOG } from '../data/config/gear';
import { EXERCISE_LIBRARY } from '../data/exercises';
import {
  listAllHuntersForAdmin,
  listRegisteredAdmins,
  registerAdminInFirestore,
} from '../firebase/hunterRepository';
import { addDaysToDateKey } from '../lib/dateUtils';
import {
  computePlayerCombatStats,
  getNormalizedDungeonProgress,
  resolveAccountDungeonVitals,
} from '../lib/dungeonEngine';
import type {
  AdminRecord,
  DungeonProgress,
  HunterProfile,
  HunterStats,
  MonthlyPlan,
} from '../types/arise';

export interface AdminStatsVitalsUpdatePayload {
  targetUid: string;
  targetUsername: string;
  level: number;
  stats: HunterStats;
  dungeon: DungeonProgress;
  summaryMessage: string;
}

interface Props {
  currentUid: string;
  profile: HunterProfile;
  plan: MonthlyPlan | null;
  todayDateKey: string;
  busy: boolean;
  onGrantXp: (amount: number) => Promise<void>;
  onGrantGold: (amount: number) => Promise<void>;
  onForceSpecialQuest: () => Promise<void>;
  onSimulateMissedDay: () => Promise<void>;
  onResetTodayQuest: () => Promise<void>;
  onTestQuestAlert: () => Promise<void>;
  onOpenNextMonthModal: () => void;
  onUpdateHunterStatsAndVitals: (payload: AdminStatsVitalsUpdatePayload) => Promise<void>;
}

const STAT_FIELDS: Array<{ key: keyof HunterStats; label: string; colorClass: string }> = [
  { key: 'str', label: 'STR', colorClass: 'text-rose-300' },
  { key: 'agi', label: 'AGI', colorClass: 'text-emerald-300' },
  { key: 'vit', label: 'VIT', colorClass: 'text-amber-300' },
  { key: 'end', label: 'END', colorClass: 'text-sky-300' },
];

function parseSafeInt(raw: string, fallback: number): number {
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) ? parsed : fallback;
}

export const AdminConsoleView: React.FC<Props> = ({
  currentUid,
  profile,
  plan,
  todayDateKey,
  busy,
  onGrantXp,
  onGrantGold,
  onForceSpecialQuest,
  onSimulateMissedDay,
  onResetTodayQuest,
  onTestQuestAlert,
  onOpenNextMonthModal,
  onUpdateHunterStatsAndVitals,
}) => {
  const [admins, setAdmins] = useState<AdminRecord[]>([]);
  const [hunters, setHunters] = useState<HunterProfile[]>([]);
  const [loadingRegistry, setLoadingRegistry] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');

  const [selectedHunterUid, setSelectedHunterUid] = useState<string>(currentUid);
  const [draftLevel, setDraftLevel] = useState<number>(profile.level);
  const [draftStats, setDraftStats] = useState<HunterStats>({ ...profile.stats });
  const [draftHp, setDraftHp] = useState<number>(
    () => resolveAccountDungeonVitals(profile, todayDateKey).hp
  );
  const [draftStamina, setDraftStamina] = useState<HunterStats>(
    () => resolveAccountDungeonVitals(profile, todayDateKey).stamina
  );
  const [savingVitals, setSavingVitals] = useState(false);

  const loadRegistry = async () => {
    setLoadingRegistry(true);
    try {
      const [adminDocs, hunterDocs] = await Promise.all([
        listRegisteredAdmins(),
        listAllHuntersForAdmin(),
      ]);
      setAdmins(adminDocs);
      setHunters(hunterDocs);
    } catch (err) {
      setStatusMessage(err instanceof Error ? err.message : 'Unable to load admin registry.');
    } finally {
      setLoadingRegistry(false);
    }
  };

  useEffect(() => {
    void loadRegistry();
  }, []);

  const isCurrentRegistered = admins.some((a) => a.uid === currentUid);

  const selectableHunters = useMemo(() => {
    const byUid = new Map<string, HunterProfile>();
    for (const h of hunters) {
      byUid.set(h.uid, h.uid === profile.uid ? profile : h);
    }
    byUid.set(profile.uid, profile);
    return Array.from(byUid.values());
  }, [hunters, profile]);

  const selectedHunter = useMemo(
    () => selectableHunters.find((h) => h.uid === selectedHunterUid) ?? profile,
    [selectableHunters, selectedHunterUid, profile]
  );

  // Sync editor inputs whenever target hunter or their persisted vitals/stats update
  const selectedVitalsSyncKey = useMemo(() => {
    const d = selectedHunter.dungeon;
    return [
      selectedHunter.uid,
      selectedHunter.level,
      selectedHunter.stats.str,
      selectedHunter.stats.agi,
      selectedHunter.stats.vit,
      selectedHunter.stats.end,
      d?.currentHp ?? 'auto',
      d?.currentStamina?.str ?? 'auto',
      d?.currentStamina?.agi ?? 'auto',
      d?.currentStamina?.vit ?? 'auto',
      d?.currentStamina?.end ?? 'auto',
      d?.lastVitalsRegenDate ?? '',
      todayDateKey,
    ].join('|');
  }, [selectedHunter, todayDateKey]);

  useEffect(() => {
    const resolved = resolveAccountDungeonVitals(selectedHunter, todayDateKey);
    setDraftLevel(selectedHunter.level);
    setDraftStats({ ...selectedHunter.stats });
    setDraftHp(resolved.hp);
    setDraftStamina({ ...resolved.stamina });
  }, [selectedVitalsSyncKey, selectedHunter, todayDateKey]);

  const previewCombatStats = useMemo(() => {
    const safeLevel = Math.max(1, Math.min(999, Math.round(draftLevel || 1)));
    const safeStats: HunterStats = {
      str: Math.max(1, Math.min(9999, Math.round(draftStats.str || 1))),
      agi: Math.max(1, Math.min(9999, Math.round(draftStats.agi || 1))),
      vit: Math.max(1, Math.min(9999, Math.round(draftStats.vit || 1))),
      end: Math.max(1, Math.min(9999, Math.round(draftStats.end || 1))),
    };
    return computePlayerCombatStats({
      ...selectedHunter,
      level: safeLevel,
      stats: safeStats,
    });
  }, [selectedHunter, draftLevel, draftStats]);

  const applyVitalsPreset = (ratio: number) => {
    setDraftHp(ratio === 0 ? 0 : Math.max(1, Math.round(previewCombatStats.maxHp * ratio)));
    setDraftStamina({
      str: Math.round(previewCombatStats.maxStamina.str * ratio),
      agi: Math.round(previewCombatStats.maxStamina.agi * ratio),
      vit: Math.round(previewCombatStats.maxStamina.vit * ratio),
      end: Math.round(previewCombatStats.maxStamina.end * ratio),
    });
  };

  const handleSaveStatsAndVitals = async (simulateMorningRollover = false) => {
    setStatusMessage('');
    setSavingVitals(true);
    try {
      const safeLevel = Math.max(1, Math.min(999, Math.round(draftLevel || 1)));
      const safeStats: HunterStats = {
        str: Math.max(1, Math.min(9999, Math.round(draftStats.str || 1))),
        agi: Math.max(1, Math.min(9999, Math.round(draftStats.agi || 1))),
        vit: Math.max(1, Math.min(9999, Math.round(draftStats.vit || 1))),
        end: Math.max(1, Math.min(9999, Math.round(draftStats.end || 1))),
      };
      const clampedHp = Math.max(0, Math.min(previewCombatStats.maxHp, Math.round(draftHp || 0)));
      const clampedStamina: HunterStats = {
        str: Math.max(0, Math.min(previewCombatStats.maxStamina.str, Math.round(draftStamina.str || 0))),
        agi: Math.max(0, Math.min(previewCombatStats.maxStamina.agi, Math.round(draftStamina.agi || 0))),
        vit: Math.max(0, Math.min(previewCombatStats.maxStamina.vit, Math.round(draftStamina.vit || 0))),
        end: Math.max(0, Math.min(previewCombatStats.maxStamina.end, Math.round(draftStamina.end || 0))),
      };

      const baseDungeon = getNormalizedDungeonProgress(selectedHunter);
      const regenDate = simulateMorningRollover
        ? addDaysToDateKey(todayDateKey, -1)
        : todayDateKey;

      const nextDungeon: DungeonProgress = {
        ...baseDungeon,
        currentHp: clampedHp,
        currentStamina: clampedStamina,
        lastVitalsRegenDate: regenDate,
      };

      const summaryMessage = simulateMorningRollover
        ? `[Admin] Armed 00:00 morning rollover for ${selectedHunter.username} (last regen set to ${regenDate}).`
        : `[Admin] Updated ${selectedHunter.username}: Lv.${safeLevel}, HP ${clampedHp}/${previewCombatStats.maxHp}, STA ${clampedStamina.str}/${clampedStamina.agi}/${clampedStamina.vit}/${clampedStamina.end}.`;

      await onUpdateHunterStatsAndVitals({
        targetUid: selectedHunter.uid,
        targetUsername: selectedHunter.username,
        level: safeLevel,
        stats: safeStats,
        dungeon: nextDungeon,
        summaryMessage,
      });

      setStatusMessage(summaryMessage);
      await loadRegistry();
    } catch (err) {
      setStatusMessage(
        err instanceof Error ? err.message : 'Failed to update hunter stats and vitals.'
      );
    } finally {
      setSavingVitals(false);
    }
  };

  const handleRegisterAdmin = async (uid: string, username: string) => {
    setStatusMessage('');
    try {
      await registerAdminInFirestore(uid, username, currentUid);
      setStatusMessage(`Registered "${username}" as a Firestore admin.`);
      await loadRegistry();
    } catch (err) {
      setStatusMessage(err instanceof Error ? err.message : 'Failed to register admin.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="system-window system-corner rounded-2xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-mono text-sky-300">Live Testing & Registry</p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-white mt-0.5">
            Admin Console
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Trigger XP level-ups, 1% Special Quests, missed-workout penalties, and manage
            Firestore admin accounts live without overwriting user data.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadRegistry()}
          disabled={loadingRegistry}
          className="min-h-[42px] px-4 py-2 rounded-lg border border-sky-400/40 bg-sky-500/10 hover:bg-sky-500/20 text-sky-200 text-xs font-semibold inline-flex items-center gap-2 self-start sm:self-center"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loadingRegistry ? 'animate-spin' : ''}`} />
          Refresh Firestore
        </button>
      </div>

      {statusMessage && (
        <div className="rounded-xl border border-sky-400/40 bg-sky-950/40 px-4 py-3 text-xs text-sky-200">
          {statusMessage}
        </div>
      )}

      {/* Live Testing Actions */}
      <section className="system-window rounded-2xl p-5 sm:p-6 space-y-4">
        <h2 className="font-display text-lg font-bold text-white">Live Mechanics Testing</h2>
        <p className="text-xs text-slate-400">
          Every action executes directly against your live Firestore hunter profile (
          <span className="font-mono text-sky-300">{profile.username}</span>, Level{' '}
          <span className="font-mono tabular-nums text-sky-300">{profile.level}</span>).
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          <button
            type="button"
            disabled={busy}
            onClick={() => void onGrantXp(250)}
            className="min-h-[48px] px-4 py-3 rounded-xl border border-sky-400/35 bg-sky-500/10 hover:bg-sky-500/20 text-left flex items-center gap-3 transition-colors"
          >
            <Zap className="w-4 h-4 text-sky-300 shrink-0" />
            <div>
              <p className="text-sm font-semibold text-white">Grant +250 XP</p>
              <p className="text-xs text-slate-400">Test steady progression & level-up</p>
            </div>
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={() => void onGrantXp(1000)}
            className="min-h-[48px] px-4 py-3 rounded-xl border border-sky-400/35 bg-sky-500/10 hover:bg-sky-500/20 text-left flex items-center gap-3 transition-colors"
          >
            <Zap className="w-4 h-4 text-cyan-300 shrink-0" />
            <div>
              <p className="text-sm font-semibold text-white">Grant +1,000 XP</p>
              <p className="text-xs text-slate-400">Trigger multi-level & gear unlocks</p>
            </div>
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={() => void onForceSpecialQuest()}
            className="min-h-[48px] px-4 py-3 rounded-xl border border-rose-400/40 bg-rose-500/10 hover:bg-rose-500/20 text-left flex items-center gap-3 transition-colors"
          >
            <Sparkles className="w-4 h-4 text-rose-300 shrink-0" />
            <div>
              <p className="text-sm font-semibold text-white">Force 1% Special Quest</p>
              <p className="text-xs text-slate-400">Spawn sudden quest immediately</p>
            </div>
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={() => void onSimulateMissedDay()}
            className="min-h-[48px] px-4 py-3 rounded-xl border border-amber-400/40 bg-amber-500/10 hover:bg-amber-500/20 text-left flex items-center gap-3 transition-colors"
          >
            <AlertTriangle className="w-4 h-4 text-amber-300 shrink-0" />
            <div>
              <p className="text-sm font-semibold text-white">Simulate Missed Day</p>
              <p className="text-xs text-slate-400">Test level-up reward revocation</p>
            </div>
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={() => void onResetTodayQuest()}
            className="min-h-[48px] px-4 py-3 rounded-xl border border-slate-700 bg-slate-900/80 hover:border-sky-400/40 text-left flex items-center gap-3 transition-colors"
          >
            <RotateCcw className="w-4 h-4 text-slate-300 shrink-0" />
            <div>
              <p className="text-sm font-semibold text-white">Reset Today&apos;s Quest</p>
              <p className="text-xs text-slate-400">Clear today&apos;s reps to re-test</p>
            </div>
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={onOpenNextMonthModal}
            className="min-h-[48px] px-4 py-3 rounded-xl border border-slate-700 bg-slate-900/80 hover:border-sky-400/40 text-left flex items-center gap-3 transition-colors"
          >
            <CalendarPlus className="w-4 h-4 text-sky-300 shrink-0" />
            <div>
              <p className="text-sm font-semibold text-white">Test Monthly Check-In</p>
              <p className="text-xs text-slate-400">Open weekly review & next month</p>
            </div>
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={() => void onTestQuestAlert()}
            className="min-h-[48px] px-4 py-3 rounded-xl border border-sky-400/35 bg-sky-500/10 hover:bg-sky-500/20 text-left flex items-center gap-3 transition-colors"
          >
            <Bell className="w-4 h-4 text-sky-300 shrink-0" />
            <div>
              <p className="text-sm font-semibold text-white">Trigger Quest Notification</p>
              <p className="text-xs text-slate-400">Pop up today&apos;s System alert &amp; OS ping</p>
            </div>
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={() => void onGrantGold(500)}
            className="min-h-[48px] px-4 py-3 rounded-xl border border-amber-400/35 bg-amber-500/10 hover:bg-amber-500/20 text-left flex items-center gap-3 transition-colors"
          >
            <Coins className="w-4 h-4 text-amber-300 shrink-0" />
            <div>
              <p className="text-sm font-semibold text-white">Grant +500 Gold</p>
              <p className="text-xs text-slate-400">Test Dungeon Gold Store purchases</p>
            </div>
          </button>
        </div>
      </section>

      {/* Hunter Stats, Health & Stamina Testing Editor */}
      <section className="system-window rounded-2xl p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Sliders className="w-4 h-4 text-sky-300" />
              <h2 className="font-display text-lg font-bold text-white">
                Hunter Stats, Health &amp; Stamina Editor
              </h2>
            </div>
            <p className="text-xs text-slate-400">
              Directly alter any hunter&apos;s level, base attributes, account-wide current HP, and
              4-attribute stamina bars for testing and validation.
            </p>
          </div>

          <label className="flex items-center gap-2 text-xs text-slate-300 shrink-0">
            <span className="font-medium text-slate-400">Target Hunter:</span>
            <select
              value={selectedHunter.uid}
              onChange={(e) => setSelectedHunterUid(e.target.value)}
              className="min-h-[40px] rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs text-white font-medium focus:outline-none focus:border-sky-400"
            >
              {selectableHunters.map((h) => (
                <option key={h.uid} value={h.uid}>
                  {h.username} (Lv.{h.level}){h.uid === currentUid ? ' · You' : ''}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* Core Level & 4 Base Stats */}
          <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-4 space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-semibold text-slate-200">
                Level &amp; Base Attributes (Before Gear)
              </h3>
              <span className="text-[11px] font-mono text-slate-400">
                Last 00:00 Regen: {selectedHunter.dungeon?.lastVitalsRegenDate || 'Not set'}
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
              <label className="space-y-1">
                <span className="text-[11px] font-mono text-sky-300 block">LEVEL</span>
                <input
                  type="number"
                  min={1}
                  max={999}
                  value={draftLevel}
                  onChange={(e) => setDraftLevel(parseSafeInt(e.target.value, 1))}
                  className="w-full min-h-[40px] rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 font-mono text-sm tabular-nums text-white focus:outline-none focus:border-sky-400"
                />
              </label>
              {STAT_FIELDS.map(({ key, label, colorClass }) => (
                <label key={`admin-stat-${key}`} className="space-y-1">
                  <span className={`text-[11px] font-mono font-semibold block ${colorClass}`}>
                    {label}
                  </span>
                  <input
                    type="number"
                    min={1}
                    max={9999}
                    value={draftStats[key]}
                    onChange={(e) =>
                      setDraftStats((prev) => ({
                        ...prev,
                        [key]: parseSafeInt(e.target.value, 1),
                      }))
                    }
                    className="w-full min-h-[40px] rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 font-mono text-sm tabular-nums text-white focus:outline-none focus:border-sky-400"
                  />
                </label>
              ))}
            </div>

            <div className="rounded-lg border border-slate-800/80 bg-slate-900/60 px-3 py-2 text-[11px] font-mono tabular-nums text-slate-300 flex flex-wrap items-center justify-between gap-2">
              <span>
                Effective (w/ Gear): STR {previewCombatStats.effectiveStats.str} · AGI{' '}
                {previewCombatStats.effectiveStats.agi} · VIT {previewCombatStats.effectiveStats.vit}{' '}
                · END {previewCombatStats.effectiveStats.end}
              </span>
              <span className="text-sky-300">
                ATK {previewCombatStats.attack} · DEF {previewCombatStats.defense}
              </span>
            </div>
          </div>

          {/* Account-Wide Current HP & 4-Attribute Stamina */}
          <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-4 space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-semibold text-slate-200 inline-flex items-center gap-1.5">
                <Heart className="w-3.5 h-3.5 text-rose-400" />
                Account-Wide Current HP &amp; Stamina
              </h3>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => applyVitalsPreset(1)}
                  className="px-2 py-1 rounded-md border border-emerald-400/40 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-200 text-[11px] font-medium"
                >
                  100% Full
                </button>
                <button
                  type="button"
                  onClick={() => applyVitalsPreset(0.2)}
                  className="px-2 py-1 rounded-md border border-amber-400/40 bg-amber-500/10 hover:bg-amber-500/20 text-amber-200 text-[11px] font-medium"
                >
                  20% Low
                </button>
                <button
                  type="button"
                  onClick={() => applyVitalsPreset(0)}
                  className="px-2 py-1 rounded-md border border-rose-400/40 bg-rose-500/10 hover:bg-rose-500/20 text-rose-200 text-[11px] font-medium"
                >
                  0 Deplete
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
              <label className="space-y-1">
                <span className="text-[11px] font-mono text-rose-300 block">
                  HP / {previewCombatStats.maxHp}
                </span>
                <input
                  type="number"
                  min={0}
                  max={previewCombatStats.maxHp}
                  value={draftHp}
                  onChange={(e) => setDraftHp(parseSafeInt(e.target.value, 0))}
                  className="w-full min-h-[40px] rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 font-mono text-sm tabular-nums text-white focus:outline-none focus:border-rose-400"
                />
              </label>
              {STAT_FIELDS.map(({ key, label, colorClass }) => (
                <label key={`admin-sta-${key}`} className="space-y-1">
                  <span className={`text-[11px] font-mono block ${colorClass}`}>
                    {label} / {previewCombatStats.maxStamina[key]}
                  </span>
                  <input
                    type="number"
                    min={0}
                    max={previewCombatStats.maxStamina[key]}
                    value={draftStamina[key]}
                    onChange={(e) =>
                      setDraftStamina((prev) => ({
                        ...prev,
                        [key]: parseSafeInt(e.target.value, 0),
                      }))
                    }
                    className="w-full min-h-[40px] rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 font-mono text-sm tabular-nums text-white focus:outline-none focus:border-sky-400"
                  />
                </label>
              ))}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <button
                type="button"
                disabled={busy || savingVitals}
                onClick={() => void handleSaveStatsAndVitals(true)}
                className="min-h-[40px] px-3.5 py-2 rounded-lg border border-amber-400/40 bg-amber-500/10 hover:bg-amber-500/20 disabled:opacity-45 text-amber-200 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
              >
                <Sun className="w-3.5 h-3.5" />
                Simulate 00:00 Morning Regen
              </button>

              <button
                type="button"
                disabled={busy || savingVitals}
                onClick={() => void handleSaveStatsAndVitals(false)}
                className="min-h-[40px] px-4 py-2 rounded-lg bg-sky-500 hover:bg-sky-400 disabled:opacity-45 text-slate-950 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
              >
                <Save className="w-3.5 h-3.5" />
                {savingVitals ? 'Saving...' : 'Save Stats & Vitals'}
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Firestore Admin Account Registry */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="system-window rounded-2xl p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Shield className="w-4 h-4 text-sky-300" />
              <h2 className="font-display text-lg font-bold text-white">
                Registered Firestore Admins ({admins.length})
              </h2>
            </div>
            {!isCurrentRegistered && (
              <button
                type="button"
                onClick={() => void handleRegisterAdmin(currentUid, profile.username)}
                className="min-h-[38px] px-3 py-1.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold text-xs inline-flex items-center gap-1.5"
              >
                <UserPlus className="w-3.5 h-3.5" />
                Register Current Admin
              </button>
            )}
          </div>

          {admins.length === 0 ? (
            <p className="text-xs text-slate-400 py-3">
              No `/admins` documents saved yet. Click &quot;Register Current Admin&quot; to persist
              your admin record in Firestore.
            </p>
          ) : (
            <div className="divide-y divide-slate-800/80">
              {admins.map((adm) => (
                <div key={adm.uid} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                  <div>
                    <p className="font-semibold text-white">{adm.username}</p>
                    <p className="font-mono text-slate-500">{adm.uid}</p>
                  </div>
                  <span className="font-mono text-sky-300">role: {adm.role}</span>
                </div>
              ))}
            </div>
          )}

          {/* Promote Registered Hunter to Admin */}
          <div className="pt-3 border-t border-slate-800 space-y-2.5">
            <h3 className="text-xs font-semibold text-slate-300">
              Registered Hunters ({hunters.length})
            </h3>
            <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
              {hunters.map((h) => {
                const alreadyAdmin = admins.some((a) => a.uid === h.uid);
                return (
                  <div
                    key={h.uid}
                    className="rounded-lg border border-slate-800 bg-slate-950/70 px-3 py-2 flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-medium text-white truncate">{h.username}</p>
                      <p className="font-mono text-slate-500 tabular-nums">
                        Lv.{h.level} · {h.workoutsCompleted} quests · {h.unlockedGearIds.length} gear
                      </p>
                    </div>
                    {alreadyAdmin ? (
                      <span className="font-mono text-emerald-300 shrink-0">Admin</span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => void handleRegisterAdmin(h.uid, h.username)}
                        className="min-h-[34px] px-2.5 py-1 rounded-md border border-sky-400/40 text-sky-200 hover:bg-sky-500/20 font-medium shrink-0"
                      >
                        Grant Admin
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Data-Driven System Inspector */}
        <section className="system-window rounded-2xl p-5 sm:p-6 space-y-4">
          <div className="flex items-center gap-2">
            <Database className="w-4 h-4 text-sky-300" />
            <h2 className="font-display text-lg font-bold text-white">Data-Driven Catalog Status</h2>
          </div>

          <div className="grid grid-cols-3 gap-3 text-center">
            <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3">
              <p className="font-mono text-xl font-bold tabular-nums text-sky-300">
                {EXERCISE_LIBRARY.length}
              </p>
              <p className="text-[11px] text-slate-400 mt-0.5">Exercise Files</p>
            </div>
            <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3">
              <p className="font-mono text-xl font-bold tabular-nums text-sky-300">
                {GEAR_CATALOG.length}
              </p>
              <p className="text-[11px] text-slate-400 mt-0.5">Gear Items</p>
            </div>
            <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3">
              <p className="font-mono text-xl font-bold tabular-nums text-sky-300">
                {ACHIEVEMENTS_CATALOG.length}
              </p>
              <p className="text-[11px] text-slate-400 mt-0.5">Achievements</p>
            </div>
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-950/80 p-3.5 text-xs font-mono text-slate-300 space-y-1.5">
            <p>schemaVersion: {profile.schemaVersion}</p>
            <p>activePlanId: {plan?.id ?? 'none'}</p>
            <p>
              activeLevelUpRewards: {profile.levelUpRewards.filter((r) => r.active).length} active /{' '}
              {profile.levelUpRewards.filter((r) => !r.active).length} revoked
            </p>
            <p>revokedGearIds: {profile.revokedGearIds.length}</p>
            <p>
              activeSpecialQuest: {profile.activeSpecialQuest?.status ?? 'none'}
            </p>
          </div>
        </section>
      </div>
    </div>
  );
};
