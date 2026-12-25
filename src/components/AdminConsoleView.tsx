import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  CalendarPlus,
  Coins,
  Database,
  RefreshCw,
  RotateCcw,
  Shield,
  Sparkles,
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
import type { AdminRecord, HunterProfile, MonthlyPlan } from '../types/arise';

interface Props {
  currentUid: string;
  profile: HunterProfile;
  plan: MonthlyPlan | null;
  busy: boolean;
  onGrantXp: (amount: number) => Promise<void>;
  onGrantGold: (amount: number) => Promise<void>;
  onForceSpecialQuest: () => Promise<void>;
  onSimulateMissedDay: () => Promise<void>;
  onResetTodayQuest: () => Promise<void>;
  onTestQuestAlert: () => Promise<void>;
  onOpenNextMonthModal: () => void;
}

export const AdminConsoleView: React.FC<Props> = ({
  currentUid,
  profile,
  plan,
  busy,
  onGrantXp,
  onGrantGold,
  onForceSpecialQuest,
  onSimulateMissedDay,
  onResetTodayQuest,
  onTestQuestAlert,
  onOpenNextMonthModal,
}) => {
  const [admins, setAdmins] = useState<AdminRecord[]>([]);
  const [hunters, setHunters] = useState<HunterProfile[]>([]);
  const [loadingRegistry, setLoadingRegistry] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');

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
