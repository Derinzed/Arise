import React, { useMemo, useState } from 'react';
import { Award, Bell, BellRing, Check, Lock, ShieldAlert, Sparkles } from 'lucide-react';
import { ACHIEVEMENTS_CATALOG } from '../data/config/achievements';
import { type AbilityStat, STAT_LABELS } from '../data/config/abilities';
import {
  AVATAR_AURA_STYLES,
  AVATAR_EYE_STYLES,
  AVATAR_FACE_MARKS,
  AVATAR_GLOW_COLORS,
  AVATAR_HAIR_COLORS,
  AVATAR_HAIR_STYLES,
  AVATAR_HEADWEAR,
  AVATAR_SKIN_TONES,
  getUnlockedAvatarCustomizationStats,
  isAvatarOptionUnlocked,
  sanitizeAvatarConfigForLevel,
} from '../data/config/avatarCustomization';
import { GEAR_CATALOG } from '../data/config/gear';
import {
  DAY_OF_WEEK_LABELS,
  EQUIPMENT_OPTIONS,
  FITNESS_GOALS,
  FITNESS_LEVEL_CONFIG,
  getRankForLevel,
} from '../data/config/progression';
import { EXERCISE_BY_ID } from '../data/exercises';
import { computePlayerCombatStats } from '../lib/dungeonEngine';
import type { DeviceNotificationState } from '../lib/questNotifications';
import { getPhysiquePrescription } from '../lib/workoutGenerator';
import type {
  AvatarConfig,
  EquipmentType,
  FitnessGoalId,
  FitnessLevel,
  GearSlot,
  Gender,
  HunterProfile,
  UnitSystem,
} from '../types/arise';
import { HunterAvatar } from './HunterAvatar';

export interface ProfileSettingsUpdatePayload {
  unitSystem: UnitSystem;
  gender: Gender;
  age: number;
  weightKg: number;
  heightCm: number;
  fitnessLevel: FitnessLevel;
  equipmentType: EquipmentType;
  goals: FitnessGoalId[];
  offDays: number[];
  recalibrateUpcoming: boolean;
}

interface Props {
  profile: HunterProfile;
  saving: boolean;
  notificationState: DeviceNotificationState;
  deviceAlertsEnabled: boolean;
  onEnableDeviceNotifications: () => Promise<void>;
  onToggleDeviceAlerts: (enabled: boolean) => void;
  onSendTestQuestAlert: () => Promise<void>;
  onSaveAvatar: (avatar: AvatarConfig) => Promise<void>;
  onSaveProfileSettings: (payload: ProfileSettingsUpdatePayload) => Promise<void>;
}

const STAT_ORDER: AbilityStat[] = ['str', 'agi', 'vit', 'end'];

export const AvatarGearView: React.FC<Props> = ({
  profile,
  saving,
  notificationState,
  deviceAlertsEnabled,
  onEnableDeviceNotifications,
  onToggleDeviceAlerts,
  onSendTestQuestAlert,
  onSaveAvatar,
  onSaveProfileSettings,
}) => {
  const [draft, setDraft] = useState<AvatarConfig>({ ...profile.avatar });
  const [activeTab, setActiveTab] = useState<'gear' | 'appearance' | 'settings' | 'achievements'>('gear');
  const [slotFilter, setSlotFilter] = useState<GearSlot | 'all'>('all');
  const [savedBanner, setSavedBanner] = useState(false);

  // Full editable profile settings draft (matches all onboarding settings)
  const [unitSystem, setUnitSystem] = useState<UnitSystem>(profile.unitSystem || 'imperial');
  const [gender, setGender] = useState<Gender>(profile.gender || 'prefer-not-to-say');
  const [age, setAge] = useState<number>(profile.age || 24);
  const [weightInput, setWeightInput] = useState<number>(
    profile.unitSystem === 'metric'
      ? Math.round(profile.weightKg)
      : Math.round(profile.weightKg * 2.20462)
  );
  const initialTotalInches = Math.round((profile.heightCm || 175) / 2.54);
  const [heightCm, setHeightCm] = useState<number>(Math.round(profile.heightCm || 175));
  const [heightFeet, setHeightFeet] = useState<number>(Math.floor(initialTotalInches / 12));
  const [heightInches, setHeightInches] = useState<number>(initialTotalInches % 12);
  const [fitnessLevel, setFitnessLevel] = useState<FitnessLevel>(profile.fitnessLevel || 'beginner');
  const [equipmentType, setEquipmentType] = useState<EquipmentType>(
    profile.equipmentType || 'full_gym'
  );
  const [goalDraft, setGoalDraft] = useState<FitnessGoalId[]>(
    profile.goals.length > 0 ? profile.goals : ['general_fitness']
  );
  const [offDaysDraft, setOffDaysDraft] = useState<number[]>(profile.offDays);
  const [recalibrateUpcoming, setRecalibrateUpcoming] = useState(true);
  const [settingsSavedBanner, setSettingsSavedBanner] = useState(false);
  const [saveError, setSaveError] = useState('');

  const equipmentChanged = (profile.equipmentType || 'full_gym') !== equipmentType;

  const unlockedSet = new Set(profile.unlockedGearIds);
  const revokedSet = new Set(profile.revokedGearIds);
  const unlockedAchSet = new Set(profile.unlockedAchievementIds);
  const rank = getRankForLevel(profile.level);

  const hasChanges = JSON.stringify(draft) !== JSON.stringify(profile.avatar);

  const previewStats = useMemo(
    () => computePlayerCombatStats({ ...profile, avatar: draft }),
    [profile, draft]
  );

  const computedDraftWeightKg =
    unitSystem === 'metric' ? weightInput : Number((weightInput / 2.20462).toFixed(1));
  const computedDraftHeightCm =
    unitSystem === 'metric'
      ? heightCm
      : Math.round((heightFeet * 12 + heightInches) * 2.54);

  const physiquePreview = useMemo(() => {
    if (!goalDraft.includes('physical_appearance')) return null;
    if (!Number.isFinite(computedDraftWeightKg) || !Number.isFinite(computedDraftHeightCm)) return null;
    if (computedDraftWeightKg < 25 || computedDraftHeightCm < 100) return null;
    return getPhysiquePrescription({
      weightKg: computedDraftWeightKg,
      heightCm: computedDraftHeightCm,
      level: profile.level,
      fitnessLevel,
      equipmentType,
    });
  }, [goalDraft, computedDraftWeightKg, computedDraftHeightCm, profile.level, fitnessLevel, equipmentType]);

  const handleUnitToggle = (next: UnitSystem) => {
    if (next === unitSystem) return;
    setSettingsSavedBanner(false);
    setSaveError('');
    if (next === 'metric') {
      setWeightInput(Math.round(weightInput / 2.20462));
      setHeightCm(Math.round((heightFeet * 12 + heightInches) * 2.54));
    } else {
      setWeightInput(Math.round(weightInput * 2.20462));
      const totalIn = Math.round(heightCm / 2.54);
      setHeightFeet(Math.floor(totalIn / 12));
      setHeightInches(totalIn % 12);
    }
    setUnitSystem(next);
  };

  const toggleGoal = (goalId: FitnessGoalId) => {
    setSettingsSavedBanner(false);
    setSaveError('');
    setGoalDraft((prev) => {
      if (prev.includes(goalId)) {
        return prev.length > 1 ? prev.filter((g) => g !== goalId) : prev;
      }
      return [...prev, goalId].slice(0, 4);
    });
  };

  const toggleOffDay = (dayIdx: number) => {
    setSettingsSavedBanner(false);
    setSaveError('');
    setOffDaysDraft((prev) => {
      if (prev.includes(dayIdx)) {
        return prev.filter((d) => d !== dayIdx);
      }
      if (prev.length >= 4) {
        return prev;
      }
      return [...prev, dayIdx].sort((a, b) => a - b);
    });
  };

  const handleSaveSettings = async () => {
    setSaveError('');
    setSettingsSavedBanner(false);

    if (!Number.isFinite(age) || age < 13 || age > 100) {
      setSaveError('Please enter an age between 13 and 100.');
      return;
    }
    if (!Number.isFinite(computedDraftWeightKg) || computedDraftWeightKg < 25 || computedDraftWeightKg > 350) {
      setSaveError('Please enter a valid weight (55–770 lbs / 25–350 kg).');
      return;
    }
    if (!Number.isFinite(computedDraftHeightCm) || computedDraftHeightCm < 100 || computedDraftHeightCm > 250) {
      setSaveError('Please enter a valid height (3\'4"–8\'2" / 100–250 cm).');
      return;
    }

    try {
      await onSaveProfileSettings({
        unitSystem,
        gender,
        age: Math.round(age),
        weightKg: computedDraftWeightKg,
        heightCm: computedDraftHeightCm,
        fitnessLevel,
        equipmentType,
        goals: goalDraft,
        offDays: offDaysDraft,
        recalibrateUpcoming,
      });
      setSettingsSavedBanner(true);
    } catch {
      setSaveError('Unable to save profile settings right now. Please try again.');
    }
  };

  const handleEquip = (gearId: string, slot: GearSlot, name: string) => {
    if (!unlockedSet.has(gearId)) return;
    setSavedBanner(false);
    setSaveError('');
    setDraft((prev) => {
      if (slot === 'armor') return { ...prev, armorId: gearId };
      if (slot === 'weapon') return { ...prev, weaponId: gearId };
      if (slot === 'cloak') return { ...prev, cloakId: gearId };
      return { ...prev, title: name };
    });
  };

  const handleSave = async () => {
    setSaveError('');
    try {
      const safeAvatar = sanitizeAvatarConfigForLevel(draft, profile.level);
      setDraft(safeAvatar);
      await onSaveAvatar(safeAvatar);
      setSavedBanner(true);
    } catch {
      setSaveError('Unable to save avatar right now. Please try again.');
    }
  };

  const lookStats = useMemo(
    () => getUnlockedAvatarCustomizationStats(profile.level),
    [profile.level]
  );

  const filteredGear =
    slotFilter === 'all' ? GEAR_CATALOG : GEAR_CATALOG.filter((g) => g.slot === slotFilter);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left Preview Window */}
      <aside className="lg:col-span-4 system-window system-corner rounded-2xl p-6 flex flex-col items-center text-center space-y-4">
        <div className="space-y-0.5">
          <p className="text-xs font-mono text-sky-300">{rank.title}</p>
          <h2 className="font-display text-2xl font-bold text-white">{profile.username}</h2>
          <p className="text-xs text-slate-400">{draft.title}</p>
        </div>

        <HunterAvatar
          avatar={draft}
          level={profile.level}
          username={profile.username}
          size="lg"
        />

        <div className="w-full pt-3 border-t border-slate-800 space-y-2 text-left">
          <div className="flex items-center justify-between text-[11px] font-mono">
            <span className="text-slate-400">Live Attributes</span>
            <span className="text-sky-300">Base + Gear</span>
          </div>
          <div className="grid grid-cols-2 gap-2 text-xs font-mono tabular-nums">
            {STAT_ORDER.map((statKey) => {
              const total = previewStats.effectiveStats[statKey];
              const bonus = previewStats.gearStatBonuses[statKey];
              return (
                <div
                  key={statKey}
                  className="rounded-lg border border-slate-800 bg-slate-950/75 px-2.5 py-1.5 flex items-center justify-between"
                >
                  <span className={`font-semibold ${STAT_LABELS[statKey].colorClass}`}>
                    {STAT_LABELS[statKey].abbr}
                  </span>
                  <span className="text-white font-bold">
                    {total}
                    {bonus > 0 && (
                      <span className="text-sky-400 text-[10px] font-normal ml-1">
                        (+{bonus})
                      </span>
                    )}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        <div className="w-full pt-3 border-t border-slate-800 space-y-2">
          <button
            type="button"
            disabled={!hasChanges || saving}
            onClick={() => void handleSave()}
            className="w-full min-h-[44px] rounded-lg bg-sky-500 hover:bg-sky-400 disabled:opacity-40 text-slate-950 font-semibold text-sm transition-colors"
          >
            {saving ? 'Saving...' : hasChanges ? 'Save Avatar & Gear' : 'Saved'}
          </button>
          {savedBanner && (
            <p className="text-xs text-emerald-300">Avatar configuration synced to Firestore.</p>
          )}
          {saveError && activeTab !== 'settings' && (
            <p className="text-xs text-rose-300">{saveError}</p>
          )}
        </div>
      </aside>

      {/* Right Customization & Profile Settings Window */}
      <section className="lg:col-span-8 system-window system-corner rounded-2xl p-5 sm:p-6 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-4">
          <h1 className="font-display text-2xl font-bold text-white">Hunter Armory & Profile</h1>
          <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-slate-900 border border-slate-800">
            {(
              [
                ['gear', 'Unlockable Gear'],
                ['appearance', 'Customize Avatar'],
                ['settings', 'Profile & Settings'],
                ['achievements', 'Achievements'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setActiveTab(id);
                  setSaveError('');
                }}
                className={`min-h-[38px] px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                  activeTab === id
                    ? 'bg-sky-500 text-slate-950 font-semibold'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* Gear Armory */}
        {activeTab === 'gear' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-900/80 border border-slate-800">
                {(['all', 'armor', 'weapon', 'cloak', 'title'] as const).map((slot) => (
                  <button
                    key={slot}
                    type="button"
                    onClick={() => setSlotFilter(slot)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md capitalize transition-colors ${
                      slotFilter === slot
                        ? 'bg-sky-500/25 text-sky-200'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {slot}
                  </button>
                ))}
              </div>
              <span className="text-xs font-mono text-slate-400 tabular-nums">
                Unlocked: {profile.unlockedGearIds.length}/{GEAR_CATALOG.length}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {filteredGear.map((item) => {
                const isUnlocked = unlockedSet.has(item.id);
                const isRevoked = !isUnlocked && revokedSet.has(item.id);
                const isEquipped =
                  (item.slot === 'armor' && draft.armorId === item.id) ||
                  (item.slot === 'weapon' && draft.weaponId === item.id) ||
                  (item.slot === 'cloak' && draft.cloakId === item.id) ||
                  (item.slot === 'title' && draft.title === item.name);

                return (
                  <div
                    key={item.id}
                    className={`rounded-xl border p-4 flex flex-col justify-between gap-3 ${
                      isEquipped
                        ? 'border-sky-400 bg-sky-500/12'
                        : isRevoked
                          ? 'border-rose-400/35 bg-rose-950/20'
                          : isUnlocked
                            ? 'border-slate-800 bg-slate-950/75'
                            : 'border-slate-800/60 bg-slate-950/40 opacity-75'
                    }`}
                  >
                    <div className="space-y-1">
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="text-sm font-semibold text-white">{item.name}</h3>
                        <span className="text-xs font-mono capitalize text-sky-300 shrink-0">
                          {item.slot}
                        </span>
                      </div>
                      <p className="text-xs text-slate-400 leading-relaxed">{item.description}</p>
                      <p className="text-xs font-mono text-slate-400 pt-1">
                        {item.specialQuestOnly
                          ? 'Unlock: 1% Special Quest'
                          : item.unlockWorkoutsRequired
                            ? `Unlock: ${item.unlockWorkoutsRequired} Daily Quests`
                            : `Unlock: Level ${item.unlockLevel}`}
                        {' · '}
                        <span className="capitalize">{item.rarity}</span>
                      </p>
                      {item.statBonus && STAT_ORDER.some((k) => (item.statBonus?.[k] ?? 0) > 0) && (
                        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 pt-0.5 text-[11px] font-mono tabular-nums">
                          {STAT_ORDER.filter((k) => (item.statBonus?.[k] ?? 0) > 0).map((k) => (
                            <span key={k} className={`font-semibold ${STAT_LABELS[k].colorClass}`}>
                              +{item.statBonus?.[k]} {STAT_LABELS[k].abbr}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="flex items-center justify-between pt-2 border-t border-slate-800/80">
                      {isRevoked ? (
                        <span className="inline-flex items-center gap-1.5 text-xs text-rose-300">
                          <ShieldAlert className="w-3.5 h-3.5" />
                          Revoked (Missed Day)
                        </span>
                      ) : !isUnlocked ? (
                        <span className="inline-flex items-center gap-1.5 text-xs text-slate-500">
                          <Lock className="w-3.5 h-3.5" />
                          Locked
                        </span>
                      ) : isEquipped ? (
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-300">
                          <Check className="w-3.5 h-3.5" />
                          Equipped
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleEquip(item.id, item.slot, item.name)}
                          className="min-h-[36px] px-3.5 py-1.5 rounded-lg bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/40 text-sky-200 text-xs font-semibold"
                        >
                          Equip
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Avatar Appearance — Extensive Level-Unlocked Anime Customizer */}
        {activeTab === 'appearance' && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 pb-3 text-xs">
              <span className="font-semibold text-slate-200">
                Hunter Appearance · Level {profile.level}
              </span>
              <span className="font-mono text-sky-300 tabular-nums">
                {lookStats.unlocked}/{lookStats.total} Look Elements Unlocked
                {lookStats.nextUnlockLevel !== null
                  ? ` · Next unlock Lv.${lookStats.nextUnlockLevel}`
                  : ' · All Unlocked'}
              </span>
            </div>

            {/* Build & Skin Tone */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              <div>
                <span className="block text-xs font-semibold text-slate-300 mb-2">Build</span>
                <div className="grid grid-cols-3 gap-2">
                  {(['lean', 'athletic', 'broad'] as const).map((bodyType) => (
                    <button
                      key={bodyType}
                      type="button"
                      onClick={() => {
                        setSavedBanner(false);
                        setDraft((prev) => ({ ...prev, bodyType }));
                      }}
                      className={`min-h-[42px] rounded-lg border text-xs font-medium capitalize transition-colors ${
                        draft.bodyType === bodyType
                          ? 'border-sky-400 bg-sky-500/15 text-sky-200'
                          : 'border-slate-800 bg-slate-950/75 text-slate-400 hover:border-slate-700'
                      }`}
                    >
                      {bodyType}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <span className="block text-xs font-semibold text-slate-300 mb-2">Skin Tone</span>
                <div className="flex flex-wrap gap-2">
                  {AVATAR_SKIN_TONES.map((tone) => {
                    const selected = (draft.skinTone ?? '#F2CFAF') === tone.hex;
                    return (
                      <button
                        key={tone.hex}
                        type="button"
                        title={tone.label}
                        aria-label={`Select skin tone ${tone.label}`}
                        onClick={() => {
                          setSavedBanner(false);
                          setDraft((prev) => ({ ...prev, skinTone: tone.hex }));
                        }}
                        className={`w-10 h-10 rounded-full border-2 transition-transform ${
                          selected ? 'border-white scale-110 ring-2 ring-sky-400/60' : 'border-slate-700 hover:border-slate-500'
                        }`}
                        style={{ backgroundColor: tone.hex }}
                      />
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Hair Styles (8 anime styles, unlocking as you level) */}
            <div>
              <span className="block text-xs font-semibold text-slate-300 mb-2">Hair Style</span>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {AVATAR_HAIR_STYLES.map((opt) => {
                  const unlocked = isAvatarOptionUnlocked(profile.level, opt.unlockLevel);
                  const active = draft.hairStyle === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      disabled={!unlocked}
                      title={unlocked ? opt.description : `Unlocks at Level ${opt.unlockLevel}`}
                      onClick={() => {
                        if (!unlocked) return;
                        setSavedBanner(false);
                        setDraft((prev) => ({ ...prev, hairStyle: opt.id }));
                      }}
                      className={`min-h-[46px] px-2.5 py-2 rounded-lg border text-left transition-colors flex flex-col justify-between ${
                        !unlocked
                          ? 'border-slate-800/80 bg-slate-950/40 text-slate-500 opacity-65 cursor-not-allowed'
                          : active
                            ? 'border-sky-400 bg-sky-500/15 text-sky-100'
                            : 'border-slate-800 bg-slate-950/75 text-slate-300 hover:border-slate-700'
                      }`}
                    >
                      <span className="flex items-center justify-between gap-1 text-xs font-semibold">
                        <span className="truncate">{opt.label}</span>
                        {!unlocked && <Lock className="w-3 h-3 shrink-0 text-slate-500" />}
                      </span>
                      <span className="text-[10px] font-mono text-slate-400 mt-0.5">
                        {unlocked ? (opt.unlockLevel > 1 ? `Lv.${opt.unlockLevel}` : 'Starter') : `Unlocks Lv.${opt.unlockLevel}`}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Eye Style & Face Marks */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div>
                <span className="block text-xs font-semibold text-slate-300 mb-2">Eye Expression</span>
                <div className="grid grid-cols-2 gap-2">
                  {AVATAR_EYE_STYLES.map((opt) => {
                    const unlocked = isAvatarOptionUnlocked(profile.level, opt.unlockLevel);
                    const active = (draft.eyeStyle ?? 'sharp') === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        disabled={!unlocked}
                        title={unlocked ? opt.description : `Unlocks at Level ${opt.unlockLevel}`}
                        onClick={() => {
                          if (!unlocked) return;
                          setSavedBanner(false);
                          setDraft((prev) => ({ ...prev, eyeStyle: opt.id }));
                        }}
                        className={`min-h-[44px] px-2.5 py-2 rounded-lg border text-left transition-colors flex flex-col justify-between ${
                          !unlocked
                            ? 'border-slate-800/80 bg-slate-950/40 text-slate-500 opacity-65 cursor-not-allowed'
                            : active
                              ? 'border-sky-400 bg-sky-500/15 text-sky-100'
                              : 'border-slate-800 bg-slate-950/75 text-slate-300 hover:border-slate-700'
                        }`}
                      >
                        <span className="flex items-center justify-between gap-1 text-xs font-semibold">
                          <span className="truncate">{opt.label}</span>
                          {!unlocked && <Lock className="w-3 h-3 shrink-0 text-slate-500" />}
                        </span>
                        <span className="text-[10px] font-mono text-slate-400">
                          {unlocked ? (opt.unlockLevel > 1 ? `Lv.${opt.unlockLevel}` : 'Starter') : `Lv.${opt.unlockLevel}`}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <span className="block text-xs font-semibold text-slate-300 mb-2">Scars & Face Marks</span>
                <div className="grid grid-cols-2 gap-2">
                  {AVATAR_FACE_MARKS.map((opt) => {
                    const unlocked = isAvatarOptionUnlocked(profile.level, opt.unlockLevel);
                    const active = (draft.faceMark ?? 'none') === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        disabled={!unlocked}
                        title={unlocked ? opt.description : `Unlocks at Level ${opt.unlockLevel}`}
                        onClick={() => {
                          if (!unlocked) return;
                          setSavedBanner(false);
                          setDraft((prev) => ({ ...prev, faceMark: opt.id }));
                        }}
                        className={`min-h-[44px] px-2.5 py-2 rounded-lg border text-left transition-colors flex flex-col justify-between ${
                          !unlocked
                            ? 'border-slate-800/80 bg-slate-950/40 text-slate-500 opacity-65 cursor-not-allowed'
                            : active
                              ? 'border-sky-400 bg-sky-500/15 text-sky-100'
                              : 'border-slate-800 bg-slate-950/75 text-slate-300 hover:border-slate-700'
                        }`}
                      >
                        <span className="flex items-center justify-between gap-1 text-xs font-semibold">
                          <span className="truncate">{opt.label}</span>
                          {!unlocked && <Lock className="w-3 h-3 shrink-0 text-slate-500" />}
                        </span>
                        <span className="text-[10px] font-mono text-slate-400">
                          {unlocked ? (opt.unlockLevel > 1 ? `Lv.${opt.unlockLevel}` : 'Starter') : `Lv.${opt.unlockLevel}`}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Headwear & Aura Styles */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div>
                <span className="block text-xs font-semibold text-slate-300 mb-2">Headwear & Face Gear</span>
                <div className="grid grid-cols-2 gap-2">
                  {AVATAR_HEADWEAR.map((opt) => {
                    const unlocked = isAvatarOptionUnlocked(profile.level, opt.unlockLevel);
                    const active = (draft.headwear ?? 'none') === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        disabled={!unlocked}
                        title={unlocked ? opt.description : `Unlocks at Level ${opt.unlockLevel}`}
                        onClick={() => {
                          if (!unlocked) return;
                          setSavedBanner(false);
                          setDraft((prev) => ({ ...prev, headwear: opt.id }));
                        }}
                        className={`min-h-[44px] px-2.5 py-2 rounded-lg border text-left transition-colors flex flex-col justify-between ${
                          !unlocked
                            ? 'border-slate-800/80 bg-slate-950/40 text-slate-500 opacity-65 cursor-not-allowed'
                            : active
                              ? 'border-sky-400 bg-sky-500/15 text-sky-100'
                              : 'border-slate-800 bg-slate-950/75 text-slate-300 hover:border-slate-700'
                        }`}
                      >
                        <span className="flex items-center justify-between gap-1 text-xs font-semibold">
                          <span className="truncate">{opt.label}</span>
                          {!unlocked && <Lock className="w-3 h-3 shrink-0 text-slate-500" />}
                        </span>
                        <span className="text-[10px] font-mono text-slate-400">
                          {unlocked ? (opt.unlockLevel > 1 ? `Lv.${opt.unlockLevel}` : 'Starter') : `Lv.${opt.unlockLevel}`}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <span className="block text-xs font-semibold text-slate-300 mb-2">Awakened Aura Style</span>
                <div className="grid grid-cols-2 gap-2">
                  {AVATAR_AURA_STYLES.map((opt) => {
                    const unlocked = isAvatarOptionUnlocked(profile.level, opt.unlockLevel);
                    const active = (draft.auraStyle ?? 'ring') === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        disabled={!unlocked}
                        title={unlocked ? opt.description : `Unlocks at Level ${opt.unlockLevel}`}
                        onClick={() => {
                          if (!unlocked) return;
                          setSavedBanner(false);
                          setDraft((prev) => ({ ...prev, auraStyle: opt.id }));
                        }}
                        className={`min-h-[44px] px-2.5 py-2 rounded-lg border text-left transition-colors flex flex-col justify-between ${
                          !unlocked
                            ? 'border-slate-800/80 bg-slate-950/40 text-slate-500 opacity-65 cursor-not-allowed'
                            : active
                              ? 'border-sky-400 bg-sky-500/15 text-sky-100'
                              : 'border-slate-800 bg-slate-950/75 text-slate-300 hover:border-slate-700'
                        }`}
                      >
                        <span className="flex items-center justify-between gap-1 text-xs font-semibold">
                          <span className="truncate">{opt.label}</span>
                          {!unlocked && <Lock className="w-3 h-3 shrink-0 text-slate-500" />}
                        </span>
                        <span className="text-[10px] font-mono text-slate-400">
                          {unlocked ? (opt.unlockLevel > 1 ? `Lv.${opt.unlockLevel}` : 'Starter') : `Lv.${opt.unlockLevel}`}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Hair Color, Eye Glow & Aura Color Palettes (with level-unlocked rare colors) */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-5 pt-2 border-t border-slate-800/80">
              <div>
                <span className="block text-xs font-semibold text-slate-300 mb-2">Hair Color</span>
                <div className="flex flex-wrap gap-2">
                  {AVATAR_HAIR_COLORS.map((c) => {
                    const unlocked = isAvatarOptionUnlocked(profile.level, c.unlockLevel);
                    return (
                      <button
                        key={c.hex}
                        type="button"
                        disabled={!unlocked}
                        title={unlocked ? c.label : `${c.label} — Unlocks at Level ${c.unlockLevel}`}
                        aria-label={`Select hair color ${c.label}`}
                        onClick={() => {
                          if (!unlocked) return;
                          setSavedBanner(false);
                          setDraft((prev) => ({ ...prev, hairColor: c.hex }));
                        }}
                        className={`relative w-10 h-10 rounded-full border-2 transition-transform flex items-center justify-center ${
                          !unlocked
                            ? 'border-slate-800 opacity-45 cursor-not-allowed'
                            : draft.hairColor === c.hex
                              ? 'border-white scale-110 ring-2 ring-sky-400/60'
                              : 'border-slate-700 hover:border-slate-500'
                        }`}
                        style={{ backgroundColor: c.hex }}
                      >
                        {!unlocked && <Lock className="w-3.5 h-3.5 text-white drop-shadow" />}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <span className="block text-xs font-semibold text-slate-300 mb-2">Eye Glow</span>
                <div className="flex flex-wrap gap-2">
                  {AVATAR_GLOW_COLORS.map((c) => {
                    const unlocked = isAvatarOptionUnlocked(profile.level, c.unlockLevel);
                    return (
                      <button
                        key={c.hex}
                        type="button"
                        disabled={!unlocked}
                        title={unlocked ? c.label : `${c.label} — Unlocks at Level ${c.unlockLevel}`}
                        aria-label={`Select eye glow ${c.label}`}
                        onClick={() => {
                          if (!unlocked) return;
                          setSavedBanner(false);
                          setDraft((prev) => ({ ...prev, eyeGlow: c.hex }));
                        }}
                        className={`relative w-10 h-10 rounded-full border-2 transition-transform flex items-center justify-center ${
                          !unlocked
                            ? 'border-slate-800 opacity-45 cursor-not-allowed'
                            : draft.eyeGlow === c.hex
                              ? 'border-white scale-110 ring-2 ring-sky-400/60'
                              : 'border-slate-700 hover:border-slate-500'
                        }`}
                        style={{ backgroundColor: c.hex }}
                      >
                        {!unlocked && <Lock className="w-3.5 h-3.5 text-slate-950 drop-shadow" />}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <span className="block text-xs font-semibold text-slate-300 mb-2">Aura Color</span>
                <div className="flex flex-wrap gap-2">
                  {AVATAR_GLOW_COLORS.map((c) => {
                    const unlocked = isAvatarOptionUnlocked(profile.level, c.unlockLevel);
                    return (
                      <button
                        key={c.hex}
                        type="button"
                        disabled={!unlocked}
                        title={unlocked ? c.label : `${c.label} — Unlocks at Level ${c.unlockLevel}`}
                        aria-label={`Select aura color ${c.label}`}
                        onClick={() => {
                          if (!unlocked) return;
                          setSavedBanner(false);
                          setDraft((prev) => ({ ...prev, auraColor: c.hex }));
                        }}
                        className={`relative w-10 h-10 rounded-full border-2 transition-transform flex items-center justify-center ${
                          !unlocked
                            ? 'border-slate-800 opacity-45 cursor-not-allowed'
                            : draft.auraColor === c.hex
                              ? 'border-white scale-110 ring-2 ring-sky-400/60'
                              : 'border-slate-700 hover:border-slate-500'
                        }`}
                        style={{ backgroundColor: c.hex }}
                      >
                        {!unlocked && <Lock className="w-3.5 h-3.5 text-slate-950 drop-shadow" />}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Full Editable Profile & Settings Panel */}
        {activeTab === 'settings' && (
          <div className="space-y-6">
            {/* Measurement Units */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="text-xs font-semibold text-slate-300">Measurement Units</span>
              <div className="inline-flex rounded-lg bg-slate-900 p-1 border border-slate-800">
                <button
                  type="button"
                  onClick={() => handleUnitToggle('imperial')}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                    unitSystem === 'imperial' ? 'bg-sky-500 text-slate-950 font-semibold' : 'text-slate-400'
                  }`}
                >
                  Imperial (lbs / ft / mi)
                </button>
                <button
                  type="button"
                  onClick={() => handleUnitToggle('metric')}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                    unitSystem === 'metric' ? 'bg-sky-500 text-slate-950 font-semibold' : 'text-slate-400'
                  }`}
                >
                  Metric (kg / cm / km)
                </button>
              </div>
            </div>

            {/* Gender */}
            <div>
              <span className="block text-xs font-semibold text-slate-300 mb-2">Gender</span>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {(
                  [
                    ['male', 'Male'],
                    ['female', 'Female'],
                    ['non-binary', 'Non-Binary'],
                    ['prefer-not-to-say', 'Prefer Not to Say'],
                  ] as const
                ).map(([value, label]) => (
                  <button
                    key={value}
                    type="button"
                    onClick={() => {
                      setSettingsSavedBanner(false);
                      setSaveError('');
                      setGender(value);
                    }}
                    className={`min-h-[42px] px-3 py-2 rounded-lg border text-xs font-medium transition-colors ${
                      gender === value
                        ? 'border-sky-400 bg-sky-500/15 text-sky-200'
                        : 'border-slate-800 bg-slate-950/75 text-slate-400 hover:border-slate-700'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {/* Age, Weight, Height */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label htmlFor="profile-age" className="block text-xs font-semibold text-slate-300 mb-1.5">
                  Age (years)
                </label>
                <input
                  id="profile-age"
                  type="number"
                  min={13}
                  max={100}
                  value={age}
                  onChange={(e) => {
                    setSettingsSavedBanner(false);
                    setSaveError('');
                    setAge(Number(e.target.value));
                  }}
                  className="w-full min-h-[42px] px-3.5 rounded-lg bg-slate-950 border border-slate-700 focus:border-sky-400 focus:outline-none font-mono tabular-nums text-white text-sm"
                />
              </div>

              <div>
                <label htmlFor="profile-weight" className="block text-xs font-semibold text-slate-300 mb-1.5">
                  Weight ({unitSystem === 'metric' ? 'kg' : 'lbs'})
                </label>
                <input
                  id="profile-weight"
                  type="number"
                  min={unitSystem === 'metric' ? 25 : 55}
                  max={unitSystem === 'metric' ? 350 : 770}
                  value={weightInput}
                  onChange={(e) => {
                    setSettingsSavedBanner(false);
                    setSaveError('');
                    setWeightInput(Number(e.target.value));
                  }}
                  className="w-full min-h-[42px] px-3.5 rounded-lg bg-slate-950 border border-slate-700 focus:border-sky-400 focus:outline-none font-mono tabular-nums text-white text-sm"
                />
              </div>

              {unitSystem === 'metric' ? (
                <div>
                  <label htmlFor="profile-height-cm" className="block text-xs font-semibold text-slate-300 mb-1.5">
                    Height (cm)
                  </label>
                  <input
                    id="profile-height-cm"
                    type="number"
                    min={100}
                    max={250}
                    value={heightCm}
                    onChange={(e) => {
                      setSettingsSavedBanner(false);
                      setSaveError('');
                      setHeightCm(Number(e.target.value));
                    }}
                    className="w-full min-h-[42px] px-3.5 rounded-lg bg-slate-950 border border-slate-700 focus:border-sky-400 focus:outline-none font-mono tabular-nums text-white text-sm"
                  />
                </div>
              ) : (
                <div>
                  <span className="block text-xs font-semibold text-slate-300 mb-1.5">Height (ft / in)</span>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      aria-label="Height feet"
                      type="number"
                      min={3}
                      max={8}
                      value={heightFeet}
                      onChange={(e) => {
                        setSettingsSavedBanner(false);
                        setSaveError('');
                        setHeightFeet(Number(e.target.value));
                      }}
                      className="w-full min-h-[42px] px-3 rounded-lg bg-slate-950 border border-slate-700 focus:border-sky-400 focus:outline-none font-mono tabular-nums text-white text-sm"
                    />
                    <input
                      aria-label="Height inches"
                      type="number"
                      min={0}
                      max={11}
                      value={heightInches}
                      onChange={(e) => {
                        setSettingsSavedBanner(false);
                        setSaveError('');
                        setHeightInches(Number(e.target.value));
                      }}
                      className="w-full min-h-[42px] px-3 rounded-lg bg-slate-950 border border-slate-700 focus:border-sky-400 focus:outline-none font-mono tabular-nums text-white text-sm"
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Fitness Level */}
            <div className="space-y-2.5">
              <span className="block text-xs font-semibold text-slate-300">
                Baseline Fitness Level
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {(Object.keys(FITNESS_LEVEL_CONFIG) as FitnessLevel[]).map((lvl) => {
                  const cfg = FITNESS_LEVEL_CONFIG[lvl];
                  const active = fitnessLevel === lvl;
                  return (
                    <button
                      key={lvl}
                      type="button"
                      onClick={() => {
                        setSettingsSavedBanner(false);
                        setSaveError('');
                        setFitnessLevel(lvl);
                      }}
                      className={`text-left p-3 rounded-xl border transition-colors ${
                        active
                          ? 'border-sky-400 bg-sky-500/15'
                          : 'border-slate-800 bg-slate-950/75 hover:border-slate-700'
                      }`}
                    >
                      <p className="text-xs font-semibold text-white">{cfg.label}</p>
                      <p className="text-[11px] text-slate-400 mt-0.5 leading-snug">{cfg.description}</p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Available Equipment */}
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="block text-xs font-semibold text-slate-300">
                  Available Equipment
                </span>
                {equipmentChanged && (
                  <span className="text-[11px] font-mono text-sky-300">
                    Remaining month quests will regenerate on save
                  </span>
                )}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {EQUIPMENT_OPTIONS.map((opt) => {
                  const active = equipmentType === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        setSettingsSavedBanner(false);
                        setSaveError('');
                        setEquipmentType(opt.id);
                      }}
                      className={`text-left p-3 rounded-xl border transition-colors flex items-start justify-between gap-2.5 ${
                        active
                          ? 'border-sky-400 bg-sky-500/15'
                          : 'border-slate-800 bg-slate-950/75 hover:border-slate-700'
                      }`}
                    >
                      <div>
                        <p className="text-xs font-semibold text-white">{opt.label}</p>
                        <p className="text-[11px] text-slate-400 mt-0.5 leading-snug">
                          {opt.summary}
                        </p>
                      </div>
                      {active && <Check className="w-4 h-4 text-sky-300 shrink-0 mt-0.5" />}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Training Goals */}
            <div className="space-y-2.5">
              <span className="block text-xs font-semibold text-slate-300">
                Training Goals (select 1–4)
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {FITNESS_GOALS.map((goal) => {
                  const selected = goalDraft.includes(goal.id);
                  return (
                    <button
                      key={goal.id}
                      type="button"
                      onClick={() => toggleGoal(goal.id)}
                      className={`text-left p-3 rounded-xl border transition-colors flex items-start justify-between gap-2.5 ${
                        selected
                          ? 'border-sky-400 bg-sky-500/15'
                          : 'border-slate-800 bg-slate-950/75 hover:border-slate-700'
                      }`}
                    >
                      <div>
                        <p className="text-xs font-semibold text-white">{goal.label}</p>
                        <p className="text-[11px] text-slate-400 mt-0.5 leading-snug">{goal.summary}</p>
                      </div>
                      {selected && <Check className="w-4 h-4 text-sky-300 shrink-0 mt-0.5" />}
                    </button>
                  );
                })}
              </div>
            </div>

            {physiquePreview && (
              <div className="rounded-xl border border-sky-400/35 bg-sky-950/25 p-4 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-mono font-semibold text-sky-300 inline-flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5" />
                    Physique Calibration · {physiquePreview.label}
                  </p>
                  <span className="text-xs font-mono text-slate-300 tabular-nums">
                    {physiquePreview.effectiveRank}-Rank · BMI {physiquePreview.bmi}
                  </span>
                </div>
                <p className="text-xs text-slate-300 leading-relaxed">
                  {physiquePreview.focusSummary}
                </p>
                <p className="text-[11px] font-mono text-sky-200/80">
                  Key Targets:{' '}
                  {[
                    ...physiquePreview.priorityBodyweightIds.slice(0, 3),
                    ...physiquePreview.priorityWeightIds.slice(0, 1),
                    ...physiquePreview.priorityCardioIds.slice(0, 1),
                  ]
                    .map((id) => EXERCISE_BY_ID[id]?.name)
                    .filter(Boolean)
                    .join(' · ')}
                </p>
              </div>
            )}

            {/* Weekly Off Days */}
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-300">
                  Weekly Off Days (max 4 per week)
                </span>
                <span className="text-xs font-mono text-sky-300 tabular-nums">
                  {7 - offDaysDraft.length} Train / {offDaysDraft.length} Off
                </span>
              </div>
              <div className="grid grid-cols-7 gap-2">
                {DAY_OF_WEEK_LABELS.map((label, idx) => {
                  const isOff = offDaysDraft.includes(idx);
                  return (
                    <button
                      key={label}
                      type="button"
                      onClick={() => toggleOffDay(idx)}
                      className={`min-h-[54px] rounded-xl border flex flex-col items-center justify-center gap-0.5 transition-colors ${
                        isOff
                          ? 'border-sky-400 bg-sky-500/20 text-sky-200'
                          : 'border-slate-800 bg-slate-950/75 text-slate-300 hover:border-slate-700'
                      }`}
                    >
                      <span className="text-xs font-semibold">{label}</span>
                      <span className="text-[10px] text-slate-400">{isOff ? 'Off' : 'Train'}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <label className="flex items-start gap-2.5 text-xs text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={recalibrateUpcoming || equipmentChanged}
                disabled={equipmentChanged}
                onChange={(e) => setRecalibrateUpcoming(e.target.checked)}
                className="mt-0.5 rounded border-slate-600 bg-slate-950 text-sky-500 focus:ring-sky-500 disabled:opacity-75"
              />
              <span>
                {equipmentChanged
                  ? 'Equipment changed: saving will automatically regenerate all remaining uncompleted days in your active month to match your available equipment.'
                  : 'Recalibrate upcoming unstarted days in my active month using these updated profile settings & off days (past, completed, in-progress, and manually edited days stay untouched).'}
              </span>
            </label>

            {/* System Quest Notifications (Web & Installed PWA) */}
            <div className="pt-4 border-t border-slate-800 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold text-slate-200">
                    System Quest Notifications
                  </p>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    Pop-up quest alerts appear automatically each new training day. Enable device
                    notifications for native alerts when installed on Android or opened on the web.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {notificationState === 'default' && (
                    <button
                      type="button"
                      onClick={() => void onEnableDeviceNotifications()}
                      className="min-h-[40px] px-3.5 py-2 rounded-lg border border-sky-400/40 bg-sky-500/15 hover:bg-sky-500/25 text-sky-200 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
                    >
                      <Bell className="w-3.5 h-3.5" />
                      Enable Device Alerts
                    </button>
                  )}

                  {notificationState === 'granted' && (
                    <>
                      <button
                        type="button"
                        onClick={() => onToggleDeviceAlerts(!deviceAlertsEnabled)}
                        className={`min-h-[40px] px-3.5 py-2 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
                          deviceAlertsEnabled
                            ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-200'
                            : 'border-slate-700 bg-slate-900 text-slate-300'
                        }`}
                      >
                        <BellRing className="w-3.5 h-3.5" />
                        {deviceAlertsEnabled ? 'Device Alerts On' : 'Device Alerts Paused'}
                      </button>
                      <button
                        type="button"
                        onClick={() => void onSendTestQuestAlert()}
                        className="min-h-[40px] px-3 py-2 rounded-lg border border-slate-700 hover:border-sky-400/40 text-slate-200 hover:text-sky-200 text-xs font-medium transition-colors"
                      >
                        Preview Alert
                      </button>
                    </>
                  )}

                  {notificationState === 'denied' && (
                    <span className="text-xs text-slate-400">
                      Blocked in browser settings · In-app quest pop-ups remain active
                    </span>
                  )}

                  {notificationState === 'unsupported' && (
                    <span className="text-xs text-slate-400">
                      In-app quest pop-ups active
                    </span>
                  )}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-800">
              {saveError ? (
                <p className="text-xs text-rose-300">{saveError}</p>
              ) : settingsSavedBanner ? (
                <p className="text-xs text-emerald-300">
                  Profile settings synced to Firestore.
                </p>
              ) : (
                <span className="text-xs text-slate-400">
                  Current Rank: <strong className="text-sky-300 font-mono">{rank.title}</strong>
                </span>
              )}
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleSaveSettings()}
                className="min-h-[42px] px-5 py-2 rounded-lg bg-sky-500 hover:bg-sky-400 disabled:opacity-50 text-slate-950 font-semibold text-xs transition-colors"
              >
                {saving ? 'Saving...' : 'Save Profile Settings'}
              </button>
            </div>
          </div>
        )}

        {/* Achievements */}
        {activeTab === 'achievements' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            {ACHIEVEMENTS_CATALOG.map((ach) => {
              const earned = unlockedAchSet.has(ach.id);
              return (
                <div
                  key={ach.id}
                  className={`rounded-xl border p-4 flex items-start gap-3 ${
                    earned
                      ? 'border-sky-400/45 bg-sky-500/10'
                      : 'border-slate-800 bg-slate-950/60 opacity-65'
                  }`}
                >
                  <Award
                    className={`w-5 h-5 shrink-0 mt-0.5 ${
                      earned ? 'text-sky-300' : 'text-slate-600'
                    }`}
                  />
                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-sm font-semibold text-white">{ach.title}</h3>
                      <span className="font-mono text-xs text-sky-300 tabular-nums">
                        +{ach.xpBonus} XP
                      </span>
                    </div>
                    <p className="text-xs text-slate-400">{ach.description}</p>
                    <p className="text-[11px] font-mono text-slate-500">
                      {earned ? 'Unlocked' : 'Locked'}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
