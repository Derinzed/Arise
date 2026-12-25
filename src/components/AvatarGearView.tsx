import React, { useState } from 'react';
import { Award, Check, Lock, ShieldAlert } from 'lucide-react';
import { ACHIEVEMENTS_CATALOG } from '../data/config/achievements';
import { GEAR_CATALOG } from '../data/config/gear';
import { getRankForLevel } from '../data/config/progression';
import type { AvatarConfig, GearSlot, HunterProfile } from '../types/arise';
import { HunterAvatar } from './HunterAvatar';

interface Props {
  profile: HunterProfile;
  saving: boolean;
  onSaveAvatar: (avatar: AvatarConfig) => Promise<void>;
}

const HAIR_COLORS = ['#0F172A', '#1E293B', '#3B2F2F', '#7C2D12', '#CBD5E1', '#38BDF8'];
const GLOW_COLORS = ['#38BDF8', '#22D3EE', '#60A5FA', '#818CF8', '#A855F7', '#F43F5E'];

export const AvatarGearView: React.FC<Props> = ({ profile, saving, onSaveAvatar }) => {
  const [draft, setDraft] = useState<AvatarConfig>({ ...profile.avatar });
  const [activeTab, setActiveTab] = useState<'appearance' | 'gear' | 'achievements'>('gear');
  const [slotFilter, setSlotFilter] = useState<GearSlot | 'all'>('all');
  const [savedBanner, setSavedBanner] = useState(false);

  const unlockedSet = new Set(profile.unlockedGearIds);
  const revokedSet = new Set(profile.revokedGearIds);
  const unlockedAchSet = new Set(profile.unlockedAchievementIds);
  const rank = getRankForLevel(profile.level);

  const hasChanges = JSON.stringify(draft) !== JSON.stringify(profile.avatar);

  const handleEquip = (gearId: string, slot: GearSlot, name: string) => {
    if (!unlockedSet.has(gearId)) return;
    setSavedBanner(false);
    setDraft((prev) => {
      if (slot === 'armor') return { ...prev, armorId: gearId };
      if (slot === 'weapon') return { ...prev, weaponId: gearId };
      if (slot === 'cloak') return { ...prev, cloakId: gearId };
      return { ...prev, title: name };
    });
  };

  const handleSave = async () => {
    await onSaveAvatar(draft);
    setSavedBanner(true);
  };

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
        </div>
      </aside>

      {/* Right Customization & Armory Window */}
      <section className="lg:col-span-8 system-window system-corner rounded-2xl p-5 sm:p-6 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-4">
          <h1 className="font-display text-2xl font-bold text-white">Hunter Armory & Profile</h1>
          <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-900 border border-slate-800">
            {(
              [
                ['gear', 'Unlockable Gear'],
                ['appearance', 'Customize Avatar'],
                ['achievements', 'Achievements'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTab(id)}
                className={`min-h-[38px] px-3.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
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
                          : `Unlock: Level ${item.unlockLevel}`}
                        {' · '}
                        <span className="capitalize">{item.rarity}</span>
                      </p>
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

        {/* Avatar Appearance */}
        {activeTab === 'appearance' && (
          <div className="space-y-5">
            <div>
              <span className="block text-xs font-semibold text-slate-300 mb-2">Build</span>
              <div className="grid grid-cols-3 gap-2.5">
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
                        : 'border-slate-800 bg-slate-950/75 text-slate-400'
                    }`}
                  >
                    {bodyType}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <span className="block text-xs font-semibold text-slate-300 mb-2">Hair Style</span>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {(['sharp', 'swept', 'short', 'long'] as const).map((hairStyle) => (
                  <button
                    key={hairStyle}
                    type="button"
                    onClick={() => {
                      setSavedBanner(false);
                      setDraft((prev) => ({ ...prev, hairStyle }));
                    }}
                    className={`min-h-[42px] rounded-lg border text-xs font-medium capitalize transition-colors ${
                      draft.hairStyle === hairStyle
                        ? 'border-sky-400 bg-sky-500/15 text-sky-200'
                        : 'border-slate-800 bg-slate-950/75 text-slate-400'
                    }`}
                  >
                    {hairStyle}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
              <div>
                <span className="block text-xs font-semibold text-slate-300 mb-2">Hair Color</span>
                <div className="flex flex-wrap gap-2">
                  {HAIR_COLORS.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      aria-label={`Select hair color ${hex}`}
                      onClick={() => {
                        setSavedBanner(false);
                        setDraft((prev) => ({ ...prev, hairColor: hex }));
                      }}
                      className={`w-9 h-9 rounded-full border-2 transition-transform ${
                        draft.hairColor === hex ? 'border-white scale-110' : 'border-slate-700'
                      }`}
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                </div>
              </div>

              <div>
                <span className="block text-xs font-semibold text-slate-300 mb-2">Eye Glow</span>
                <div className="flex flex-wrap gap-2">
                  {GLOW_COLORS.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      aria-label={`Select eye glow ${hex}`}
                      onClick={() => {
                        setSavedBanner(false);
                        setDraft((prev) => ({ ...prev, eyeGlow: hex }));
                      }}
                      className={`w-9 h-9 rounded-full border-2 transition-transform ${
                        draft.eyeGlow === hex ? 'border-white scale-110' : 'border-slate-700'
                      }`}
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                </div>
              </div>

              <div>
                <span className="block text-xs font-semibold text-slate-300 mb-2">Aura Color</span>
                <div className="flex flex-wrap gap-2">
                  {GLOW_COLORS.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      aria-label={`Select aura color ${hex}`}
                      onClick={() => {
                        setSavedBanner(false);
                        setDraft((prev) => ({ ...prev, auraColor: hex }));
                      }}
                      className={`w-9 h-9 rounded-full border-2 transition-transform ${
                        draft.auraColor === hex ? 'border-white scale-110' : 'border-slate-700'
                      }`}
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                </div>
              </div>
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
