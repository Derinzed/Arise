import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Backpack,
  CheckCircle2,
  Coins,
  Compass,
  Crosshair,
  Crown,
  Flame,
  FlaskConical,
  Footprints,
  Heart,
  Lock,
  LogOut,
  Map as MapIcon,
  PauseCircle,
  RefreshCw,
  Shield,
  ShoppingBag,
  Skull,
  Sparkles,
  Sword,
  Swords,
  Target,
  Trophy,
  Volume2,
  VolumeX,
  Wind,
  Zap,
} from 'lucide-react';
import {
  type AbilityStat,
  COMBAT_ABILITIES,
  type DungeonAbility,
  EXPLORATION_ABILITIES,
  resolveEquippedAbilities,
} from '../data/config/abilities';
import { DUNGEON_SHOP_ITEMS, getGateThemeForDepth } from '../data/config/dungeon';
import { getRankForLevel } from '../data/config/progression';
import { formatFirestoreUserError } from '../firebase/errors';
import type { GateRunOutcomeInput } from '../firebase/hunterRepository';
import { playDungeonSound } from '../lib/dungeonAudio';
import {
  applyGateFullClearRewardToRun,
  attemptExplorationChallenge,
  canLeaveCurrentTile,
  computePlayerCombatStats,
  createSavedGateRecord,
  type DungeonEventType,
  type DungeonRunState,
  equipDungeonAbility,
  equipOwnedShopItem,
  estimateExplorationChance,
  executeCombatAbilityTurn,
  executeCombatCatchBreath,
  extractPersistentGateProgress,
  extractSavedGateActiveRun,
  generateDungeonRun,
  getActiveCombatChallenge,
  getAttributeStaminaState,
  getCurrentTile,
  getGateFullClearRewardOptions,
  getNormalizedDungeonProgress,
  isAnyStaminaBelowMax,
  isGateFullyCleared,
  moveToAdjacentTile,
  type PersistentGateProgressSnapshot,
  purchaseDungeonShopItem,
  resolveAccountDungeonVitals,
  restInDungeonChamber,
  startTileCombat,
  useDungeonPotion,
  useHubDungeonPotion,
} from '../lib/dungeonEngine';
import type {
  DungeonProgress,
  GateFullClearRewardId,
  HunterProfile,
  HunterStats,
  SavedDungeonGate,
  SavedGateActiveRun,
} from '../types/arise';
import { DungeonMapBoard } from './DungeonMapBoard';
import { getEnemyVisual } from './dungeonEnemyArt';
import {
  getBiomeVisual,
  getDungeonThemeVisual,
  getDungeonThemeVisualForDepth,
} from './dungeonThemeArt';
import { HunterAvatar } from './HunterAvatar';

interface Props {
  profile: HunterProfile;
  savedGates: Record<number, SavedDungeonGate>;
  todayDateKey: string;
  busy: boolean;
  onSaveDungeonProgress: (next: DungeonProgress, toastMessage?: string) => Promise<void>;
  onEnsureSavedGate: (
    initialGate: Omit<SavedDungeonGate, 'createdAt' | 'updatedAt'>
  ) => Promise<SavedDungeonGate>;
  onSaveGateActiveRun: (
    depth: number,
    activeRun: SavedGateActiveRun | null,
    lastEnteredAtIso?: string,
    persistentProgress?: PersistentGateProgressSnapshot
  ) => Promise<void>;
  onCompleteGateRun: (params: {
    fallbackDungeon: DungeonProgress;
    runOutcome: GateRunOutcomeInput;
    fallbackGateRecord: Omit<SavedDungeonGate, 'createdAt' | 'updatedAt'>;
    toastMessage: string;
  }) => Promise<void>;
  onClaimFullClearReward: (params: {
    depth: number;
    choiceId: GateFullClearRewardId;
    maxHp: number;
    maxStamina: HunterStats;
    fallbackDungeon: DungeonProgress;
    fallbackGateRecord: Omit<SavedDungeonGate, 'createdAt' | 'updatedAt'>;
    basePotions?: {
      healthPotions: number;
      greaterHealthPotions: number;
      staminaPotions: number;
    };
    persistentProgress: PersistentGateProgressSnapshot;
  }) => Promise<void>;
  onOpenArmory: () => void;
}

type HubTab = 'gates' | 'abilities' | 'store' | 'loadout';
type RunSaveState = 'idle' | 'saving' | 'saved' | 'error';

const STAT_ORDER: AbilityStat[] = ['str', 'agi', 'vit', 'end'];

const STAT_VISUAL: Record<
  AbilityStat,
  {
    abbr: string;
    color: string;
    barClass: string;
    textClass: string;
    bgClass: string;
    borderClass: string;
    Icon: React.FC<{ className?: string }>;
  }
> = {
  str: {
    abbr: 'STR',
    color: '#FB7185',
    barClass: 'bg-rose-500',
    textClass: 'text-rose-300',
    bgClass: 'bg-rose-500/15',
    borderClass: 'border-rose-500/35',
    Icon: Sword,
  },
  agi: {
    abbr: 'AGI',
    color: '#38BDF8',
    barClass: 'bg-sky-400',
    textClass: 'text-sky-300',
    bgClass: 'bg-sky-500/15',
    borderClass: 'border-sky-500/35',
    Icon: Wind,
  },
  vit: {
    abbr: 'VIT',
    color: '#34D399',
    barClass: 'bg-emerald-400',
    textClass: 'text-emerald-300',
    bgClass: 'bg-emerald-500/15',
    borderClass: 'border-emerald-500/35',
    Icon: Shield,
  },
  end: {
    abbr: 'END',
    color: '#FBBF24',
    barClass: 'bg-amber-400',
    textClass: 'text-amber-300',
    bgClass: 'bg-amber-500/15',
    borderClass: 'border-amber-500/35',
    Icon: Zap,
  },
};

function getStatBonusEntries(
  bonus?: Partial<HunterStats>
): Array<{ key: AbilityStat; value: number }> {
  if (!bonus) return [];
  return STAT_ORDER.filter((k) => (bonus[k] ?? 0) > 0).map((k) => ({
    key: k,
    value: bonus[k] ?? 0,
  }));
}

interface EffectBadge {
  icon: 'dmg' | 'crit' | 'guard' | 'dodge' | 'heal' | 'sta' | 'gold' | 'scout' | 'power' | 'pierce';
  label: string;
  colorClass: string;
}

function getCombatAbilityEffects(ab: DungeonAbility): EffectBadge[] {
  const out: EffectBadge[] = [];
  if (ab.damageMultiplier) {
    out.push({
      icon: 'dmg',
      label: `${ab.damageMultiplier.toFixed(2).replace(/\.00$/, '')}x`,
      colorClass: 'text-rose-300',
    });
  }
  if (ab.armorPierce) {
    out.push({
      icon: 'pierce',
      label: `${Math.round(ab.armorPierce * 100)}%`,
      colorClass: 'text-orange-300',
    });
  }
  if (ab.critBonus) {
    out.push({
      icon: 'crit',
      label: `+${Math.round(ab.critBonus * 100)}%`,
      colorClass: 'text-sky-300',
    });
  }
  if (ab.damageReduction) {
    out.push({
      icon: 'guard',
      label: `${Math.round(ab.damageReduction * 100)}%`,
      colorClass: 'text-emerald-300',
    });
  }
  if (ab.dodgeBonus) {
    out.push({
      icon: 'dodge',
      label: `+${Math.round(ab.dodgeBonus * 100)}%`,
      colorClass: 'text-cyan-300',
    });
  }
  if (ab.healPercent) {
    out.push({
      icon: 'heal',
      label: `+${Math.round(ab.healPercent * 100)}%`,
      colorClass: 'text-rose-300',
    });
  }
  if (ab.staminaRestore) {
    out.push({
      icon: 'sta',
      label: `+${ab.staminaRestore}`,
      colorClass: 'text-amber-300',
    });
  }
  return out.slice(0, 3);
}

function getExplorationAbilityEffects(ab: DungeonAbility): EffectBadge[] {
  const out: EffectBadge[] = [];
  if (ab.checkPowerMultiplier) {
    out.push({
      icon: 'power',
      label: `${ab.checkPowerMultiplier.toFixed(2).replace(/\.00$/, '')}x`,
      colorClass: 'text-sky-300',
    });
  }
  if (ab.bonusGoldOnSuccess) {
    out.push({
      icon: 'gold',
      label: `+${ab.bonusGoldOnSuccess}`,
      colorClass: 'text-amber-300',
    });
  }
  if (ab.healPercentOnSuccess) {
    out.push({
      icon: 'heal',
      label: `+${Math.round(ab.healPercentOnSuccess * 100)}%`,
      colorClass: 'text-rose-300',
    });
  }
  if (ab.staminaGainOnSuccess) {
    out.push({
      icon: 'sta',
      label: `+${ab.staminaGainOnSuccess}`,
      colorClass: 'text-amber-300',
    });
  }
  if (ab.revealBonus) {
    out.push({
      icon: 'scout',
      label: '+1',
      colorClass: 'text-cyan-300',
    });
  }
  return out.slice(0, 3);
}

const EffectBadgeChip: React.FC<{ badge: EffectBadge }> = ({ badge }) => {
  const IconComp =
    badge.icon === 'dmg' || badge.icon === 'power'
      ? Swords
      : badge.icon === 'pierce'
        ? Flame
        : badge.icon === 'crit'
          ? Crosshair
          : badge.icon === 'guard'
            ? Shield
            : badge.icon === 'dodge'
              ? Wind
              : badge.icon === 'heal'
                ? Heart
                : badge.icon === 'sta'
                  ? Zap
                  : badge.icon === 'gold'
                    ? Coins
                    : MapIcon;
  return (
    <span className={`inline-flex items-center gap-0.5 text-[11px] font-semibold tabular-nums ${badge.colorClass}`}>
      <IconComp className="h-3 w-3 shrink-0" />
      <span>{badge.label}</span>
    </span>
  );
};

export const DungeonView: React.FC<Props> = ({
  profile,
  savedGates,
  todayDateKey,
  busy,
  onSaveDungeonProgress,
  onEnsureSavedGate,
  onSaveGateActiveRun,
  onCompleteGateRun,
  onClaimFullClearReward,
  onOpenArmory,
}) => {
  const dungeon = useMemo(() => getNormalizedDungeonProgress(profile), [profile]);
  const combatStats = useMemo(() => computePlayerCombatStats(profile), [profile]);
  const accountVitals = useMemo(
    () => resolveAccountDungeonVitals(profile, todayDateKey),
    [profile, todayDateKey]
  );
  const hunterRank = getRankForLevel(profile.level);

  const equippedExploration = useMemo(
    () => resolveEquippedAbilities(profile.level, 'exploration', dungeon.equippedExplorationAbilityIds),
    [profile.level, dungeon.equippedExplorationAbilityIds]
  );
  const equippedCombat = useMemo(
    () => resolveEquippedAbilities(profile.level, 'combat', dungeon.equippedCombatAbilityIds),
    [profile.level, dungeon.equippedCombatAbilityIds]
  );

  const [hubTab, setHubTab] = useState<HubTab>('gates');
  const [abilityCategoryTab, setAbilityCategoryTab] = useState<'exploration' | 'combat'>('exploration');
  const [selectedDepth, setSelectedDepth] = useState<number>(() =>
    Math.max(1, dungeon.highestGateCleared + 1)
  );
  const [activeRun, setActiveRun] = useState<DungeonRunState | null>(null);
  const [selectedChallengeId, setSelectedChallengeId] = useState<string | null>(null);
  const [muted, setMuted] = useState(false);
  const [hubNotice, setHubNotice] = useState('');
  const [enteringGate, setEnteringGate] = useState(false);
  const [runSaveState, setRunSaveState] = useState<RunSaveState>('idle');
  const [runSaveError, setRunSaveError] = useState('');
  const [claimingFullClearChoice, setClaimingFullClearChoice] =
    useState<GateFullClearRewardId | null>(null);
  const [fullClearError, setFullClearError] = useState('');
  const committedRunRef = useRef(false);
  const lastSavedTurnsRef = useRef<number>(-1);
  const runSessionIdRef = useRef<number>(0);
  const autoSaveTimerRef = useRef<number | null>(null);
  const autoSaveInFlightRef = useRef<Promise<void> | null>(null);
  const lastActiveDateKeyRef = useRef<string>(todayDateKey);
  const celebratedFullClearDepthRef = useRef<number | null>(null);

  // Live 00:00 morning vitals recovery while inside a Gate
  useEffect(() => {
    if (lastActiveDateKeyRef.current === todayDateKey) return;
    lastActiveDateKeyRef.current = todayDateKey;
    setActiveRun((prev) => {
      if (!prev || prev.status !== 'exploring') return prev;
      return {
        ...prev,
        playerHp: prev.playerMaxHp,
        playerStamina: { ...prev.playerMaxStamina },
        log: [
          {
            id: prev.nextLogId,
            tone: 'heal',
            text: '00:00 Dawn Recovery: 100% HP & Stamina restored.',
          },
          ...prev.log.slice(0, 18),
        ],
        nextLogId: prev.nextLogId + 1,
      };
    });
  }, [todayDateKey]);

  const cancelAndFlushAutoSave = useCallback(async (invalidateSession: boolean) => {
    if (autoSaveTimerRef.current !== null) {
      window.clearTimeout(autoSaveTimerRef.current);
      autoSaveTimerRef.current = null;
    }
    if (invalidateSession) {
      runSessionIdRef.current += 1;
    }
    if (autoSaveInFlightRef.current) {
      try {
        await autoSaveInFlightRef.current;
      } catch {
        // Non-fatal before terminal commit
      }
    }
  }, []);

  const maxUnlockedDepth = useMemo(() => {
    const highestSavedCleared = Object.values(savedGates).reduce(
      (acc, g) => (g.cleared ? Math.max(acc, g.depth) : acc),
      0
    );
    return Math.max(dungeon.highestGateCleared, highestSavedCleared) + 1;
  }, [dungeon.highestGateCleared, savedGates]);

  useEffect(() => {
    setSelectedDepth((prev) => {
      const savedDepths = Object.keys(savedGates).map(Number);
      const maxSelectable = Math.max(maxUnlockedDepth, ...savedDepths, 1);
      return Math.min(Math.max(1, prev), maxSelectable);
    });
  }, [maxUnlockedDepth, savedGates]);

  // Keep selectedChallengeId aligned with an uncleared challenge on the current tile
  useEffect(() => {
    if (!activeRun) {
      setSelectedChallengeId(null);
      return;
    }
    const tile = getCurrentTile(activeRun);
    if (!tile) return;
    const stillValid = tile.challenges.find(
      (c) => c.id === selectedChallengeId && !c.cleared
    );
    if (stillValid) return;
    const nextUncleared = tile.challenges.find((c) => !c.cleared);
    setSelectedChallengeId(nextUncleared?.id ?? null);
  }, [activeRun, selectedChallengeId]);

  const commitRunOutcome = useCallback(
    async (runToCommit: DungeonRunState) => {
      const persistent = extractPersistentGateProgress(runToCommit);
      const earned =
        runToCommit.status === 'victory'
          ? runToCommit.goldCollected
          : Math.floor(runToCommit.goldCollected * 0.5);

      const msg =
        runToCommit.status === 'victory'
          ? `Gate ${runToCommit.depth} cleared! +${earned} Gold saved.`
          : `Recalled from Gate ${runToCommit.depth}. +${earned} Gold banked.`;

      setRunSaveState('saving');
      setRunSaveError('');
      try {
        await cancelAndFlushAutoSave(true);
        await onCompleteGateRun({
          fallbackDungeon: dungeon,
          runOutcome: {
            depth: runToCommit.depth,
            victory: runToCommit.status === 'victory',
            goldCollected: runToCommit.goldCollected,
            monstersSlain: runToCommit.monstersSlain,
            turnsElapsed: runToCommit.turnsElapsed,
            healthPotions: runToCommit.healthPotions,
            greaterHealthPotions: runToCommit.greaterHealthPotions,
            staminaPotions: runToCommit.staminaPotions,
            currentHp: runToCommit.playerHp,
            currentStamina: { ...runToCommit.playerStamina },
            lastVitalsRegenDate: todayDateKey,
            ...persistent,
          },
          fallbackGateRecord: createSavedGateRecord(profile.uid, runToCommit, false),
          toastMessage: msg,
        });
        setRunSaveState('saved');
        if (runToCommit.status === 'victory') {
          setSelectedDepth(runToCommit.depth + 1);
        }
      } catch (err) {
        setRunSaveState('error');
        setRunSaveError(
          formatFirestoreUserError(
            err,
            'Unable to save gate progress. Check your connection and retry.'
          )
        );
      }
    },
    [cancelAndFlushAutoSave, dungeon, onCompleteGateRun, profile.uid, todayDateKey]
  );

  useEffect(() => {
    if (!activeRun || activeRun.status === 'exploring') return;
    if (committedRunRef.current) return;
    committedRunRef.current = true;
    void commitRunOutcome(activeRun);
  }, [activeRun, commitRunOutcome]);

  // Detect 100% Gate completion (every challenge cleared) when the one-time reward hasn't been claimed yet
  const isActiveRunFullyCleared = useMemo(
    () => Boolean(activeRun && isGateFullyCleared(activeRun)),
    [activeRun]
  );
  const showFullClearRewardModal = Boolean(
    activeRun &&
      isActiveRunFullyCleared &&
      activeRun.status !== 'defeat' &&
      !activeRun.fullClearRewardClaimed &&
      !savedGates[activeRun.depth]?.fullClearRewardClaimed
  );

  useEffect(() => {
    if (!activeRun) {
      celebratedFullClearDepthRef.current = null;
      setFullClearError('');
      setClaimingFullClearChoice(null);
      return;
    }
    if (showFullClearRewardModal && celebratedFullClearDepthRef.current !== activeRun.depth) {
      celebratedFullClearDepthRef.current = activeRun.depth;
      playDungeonSound('victory', muted);
    }
  }, [activeRun, muted, showFullClearRewardModal]);

  const handleClaimFullClearChoice = useCallback(
    async (choiceId: GateFullClearRewardId) => {
      if (!activeRun || claimingFullClearChoice || runSaveState === 'saving') return;
      setClaimingFullClearChoice(choiceId);
      setFullClearError('');
      try {
        await cancelAndFlushAutoSave(false);
        const persistent = extractPersistentGateProgress(activeRun);
        await onClaimFullClearReward({
          depth: activeRun.depth,
          choiceId,
          maxHp: activeRun.playerMaxHp,
          maxStamina: activeRun.playerMaxStamina,
          fallbackDungeon: dungeon,
          fallbackGateRecord: createSavedGateRecord(profile.uid, activeRun, false),
          basePotions:
            activeRun.status === 'exploring'
              ? {
                  healthPotions: activeRun.healthPotions,
                  greaterHealthPotions: activeRun.greaterHealthPotions,
                  staminaPotions: activeRun.staminaPotions,
                }
              : undefined,
          persistentProgress: persistent,
        });
        playDungeonSound(choiceId === 'gold_hoard' ? 'gold' : 'potion', muted);
        lastSavedTurnsRef.current = activeRun.turnsElapsed;
        setActiveRun((prev) => (prev ? applyGateFullClearRewardToRun(prev, choiceId) : prev));
      } catch (err) {
        setFullClearError(
          formatFirestoreUserError(err, 'Could not claim reward. Please try again.')
        );
      } finally {
        setClaimingFullClearChoice(null);
      }
    },
    [
      activeRun,
      cancelAndFlushAutoSave,
      claimingFullClearChoice,
      dungeon,
      muted,
      onClaimFullClearReward,
      profile.uid,
      runSaveState,
    ]
  );

  // Debounced auto-save of in-gate snapshot + permanent account-bound progress
  useEffect(() => {
    if (!activeRun || activeRun.status !== 'exploring') {
      if (autoSaveTimerRef.current !== null) {
        window.clearTimeout(autoSaveTimerRef.current);
        autoSaveTimerRef.current = null;
      }
      return;
    }
    if (activeRun.turnsElapsed === lastSavedTurnsRef.current) return;

    const sessionId = runSessionIdRef.current;
    const depth = activeRun.depth;
    const turns = activeRun.turnsElapsed;
    const snapshot = extractSavedGateActiveRun(activeRun);
    const persistent = extractPersistentGateProgress(activeRun);

    const timer = window.setTimeout(() => {
      autoSaveTimerRef.current = null;
      if (sessionId !== runSessionIdRef.current) return;
      lastSavedTurnsRef.current = turns;
      const savePromise = onSaveGateActiveRun(depth, snapshot, undefined, persistent)
        .catch((err) => {
          console.warn('Background gate snapshot save failed:', err);
        })
        .finally(() => {
          if (autoSaveInFlightRef.current === savePromise) {
            autoSaveInFlightRef.current = null;
          }
        });
      autoSaveInFlightRef.current = savePromise;
    }, 1400);
    autoSaveTimerRef.current = timer;

    return () => {
      window.clearTimeout(timer);
      if (autoSaveTimerRef.current === timer) {
        autoSaveTimerRef.current = null;
      }
    };
  }, [activeRun, onSaveGateActiveRun]);

  const playEvents = useCallback(
    (events: DungeonEventType[]) => {
      const priority: DungeonEventType[] = [
        'victory',
        'defeat',
        'crit',
        'gold',
        'potion',
        'hit',
        'hurt',
        'guard',
        'step',
      ];
      for (const p of priority) {
        if (events.includes(p)) {
          playDungeonSound(p, muted);
          break;
        }
      }
    },
    [muted]
  );

  const startGateRun = useCallback(
    async (depthToRun: number, mode: 'enter' | 'resume' = 'enter') => {
      if (enteringGate) return;
      if (accountVitals.hp <= 0) {
        setHubNotice('0 HP — Drink a Health Potion or wait for 00:00 full recovery.');
        return;
      }
      setEnteringGate(true);
      setHubNotice('');
      await cancelAndFlushAutoSave(true);
      committedRunRef.current = false;
      setRunSaveState('idle');
      setRunSaveError('');

      try {
        const existingGate = savedGates[depthToRun];
        let run: DungeonRunState;

        if (existingGate) {
          if (mode === 'resume' && existingGate.activeRun) {
            run = generateDungeonRun(profile, depthToRun, {
              seed: existingGate.seed,
              persistentGate: existingGate,
              savedRun: existingGate.activeRun,
              todayDateKey,
            });
          } else {
            // Re-entering a saved (or already-cleared) Gate always preserves permanent account progress!
            run = generateDungeonRun(profile, depthToRun, {
              seed: existingGate.seed,
              persistentGate: existingGate,
              todayDateKey,
            });
            const freshSnap = extractSavedGateActiveRun(run);
            const persistent = extractPersistentGateProgress(run);
            await onSaveGateActiveRun(
              depthToRun,
              freshSnap,
              new Date().toISOString(),
              persistent
            );
          }
        } else {
          // First time entering this Gate: persist its immutable random seed & initial progress per user
          const candidateRun = generateDungeonRun(profile, depthToRun, { todayDateKey });
          const record = createSavedGateRecord(profile.uid, candidateRun, true);
          const authoritativeGate = await onEnsureSavedGate(record);

          if (authoritativeGate.seed !== candidateRun.seed) {
            run = generateDungeonRun(profile, depthToRun, {
              seed: authoritativeGate.seed,
              persistentGate: authoritativeGate,
              savedRun: mode === 'resume' ? authoritativeGate.activeRun : null,
              todayDateKey,
            });
            if (mode !== 'resume') {
              await onSaveGateActiveRun(
                depthToRun,
                extractSavedGateActiveRun(run),
                new Date().toISOString(),
                extractPersistentGateProgress(run)
              );
            }
          } else {
            run = candidateRun;
          }
        }

        lastSavedTurnsRef.current = run.turnsElapsed;
        setActiveRun(run);
        const startTile = getCurrentTile(run);
        const firstUncleared = startTile?.challenges.find((c) => !c.cleared);
        setSelectedChallengeId(firstUncleared?.id ?? null);
        playDungeonSound('step', muted);
      } catch (err) {
        setHubNotice(
          `Could not enter Gate: ${formatFirestoreUserError(err, 'Please try again.')}`
        );
      } finally {
        setEnteringGate(false);
      }
    },
    [
      accountVitals.hp,
      cancelAndFlushAutoSave,
      enteringGate,
      savedGates,
      profile,
      todayDateKey,
      muted,
      onEnsureSavedGate,
      onSaveGateActiveRun,
    ]
  );

  const handleMoveToTile = useCallback(
    (tx: number, ty: number) => {
      setActiveRun((prev) => {
        if (!prev || prev.status !== 'exploring') return prev;
        const result = moveToAdjacentTile(prev, tx, ty);
        playEvents(result.events);
        return result.state;
      });
    },
    [playEvents]
  );

  const handleUseExplorationAbility = useCallback(
    (challengeId: string, abilityId: string) => {
      setActiveRun((prev) => {
        if (!prev || prev.status !== 'exploring') return prev;
        const result = attemptExplorationChallenge(prev, challengeId, abilityId);
        playEvents(result.events);
        return result.state;
      });
    },
    [playEvents]
  );

  const handleRestInChamber = useCallback(() => {
    setActiveRun((prev) => {
      if (!prev || prev.status !== 'exploring') return prev;
      const result = restInDungeonChamber(prev);
      playEvents(result.events);
      return result.state;
    });
  }, [playEvents]);

  const handleEngageCombat = useCallback(
    (challengeId: string) => {
      setActiveRun((prev) => {
        if (!prev || prev.status !== 'exploring') return prev;
        const result = startTileCombat(prev, challengeId);
        playEvents(result.events);
        return result.state;
      });
    },
    [playEvents]
  );

  const handleCombatAbility = useCallback(
    (abilityId: string) => {
      setActiveRun((prev) => {
        if (!prev || prev.status !== 'exploring') return prev;
        const result = executeCombatAbilityTurn(prev, abilityId);
        playEvents(result.events);
        return result.state;
      });
    },
    [playEvents]
  );

  const handleCatchBreath = useCallback(() => {
    setActiveRun((prev) => {
      if (!prev || prev.status !== 'exploring') return prev;
      const result = executeCombatCatchBreath(prev);
      playEvents(result.events);
      return result.state;
    });
  }, [playEvents]);

  const handlePotion = useCallback(
    (kind: 'health' | 'greater_health' | 'stamina') => {
      setActiveRun((prev) => {
        if (!prev || prev.status !== 'exploring') return prev;
        const result = useDungeonPotion(prev, kind);
        playEvents(result.events);
        return result.state;
      });
    },
    [playEvents]
  );

  const handleSaveAndPause = useCallback(async () => {
    if (!activeRun || activeRun.status !== 'exploring') return;
    try {
      await cancelAndFlushAutoSave(true);
      const snapshot = extractSavedGateActiveRun(activeRun);
      const persistent = extractPersistentGateProgress(activeRun);
      await onSaveGateActiveRun(activeRun.depth, snapshot, undefined, persistent);
      setHubNotice(`Gate ${activeRun.depth} progress saved.`);
      setActiveRun(null);
    } catch (err) {
      setHubNotice(
        `Failed to save: ${formatFirestoreUserError(err, 'Please try again.')}`
      );
    }
  }, [activeRun, cancelAndFlushAutoSave, onSaveGateActiveRun]);

  const handleRetreatOrBank = useCallback(async () => {
    if (!activeRun) return;
    if (activeRun.status === 'exploring' && !committedRunRef.current) {
      committedRunRef.current = true;
      const persistent = extractPersistentGateProgress(activeRun);
      const isClearedRevisit = activeRun.alreadyCleared;
      const keptGold = isClearedRevisit
        ? activeRun.goldCollected
        : Math.floor(activeRun.goldCollected * 0.5);
      try {
        await cancelAndFlushAutoSave(true);
        await onCompleteGateRun({
          fallbackDungeon: dungeon,
          runOutcome: {
            depth: activeRun.depth,
            victory: false,
            bankFullGold: isClearedRevisit,
            goldCollected: activeRun.goldCollected,
            monstersSlain: activeRun.monstersSlain,
            turnsElapsed: activeRun.turnsElapsed,
            healthPotions: activeRun.healthPotions,
            greaterHealthPotions: activeRun.greaterHealthPotions,
            staminaPotions: activeRun.staminaPotions,
            currentHp: activeRun.playerHp,
            currentStamina: { ...activeRun.playerStamina },
            lastVitalsRegenDate: todayDateKey,
            ...persistent,
          },
          fallbackGateRecord: createSavedGateRecord(profile.uid, activeRun, false),
          toastMessage:
            keptGold > 0
              ? isClearedRevisit
                ? `Banked +${keptGold} Gold from Gate ${activeRun.depth}.`
                : `Recalled with +${keptGold} Gold.`
              : `Left Gate ${activeRun.depth}. Progress saved.`,
        });
      } catch (err) {
        committedRunRef.current = false;
        setHubNotice(
          `Could not save exit: ${formatFirestoreUserError(err, 'Please try again.')}`
        );
        return;
      }
    }
    setActiveRun(null);
  }, [activeRun, cancelAndFlushAutoSave, dungeon, onCompleteGateRun, profile.uid, todayDateKey]);

  // Keyboard shortcuts during active run (1-4 abilities, 5 Catch Breath, WASD/Arrows movement)
  useEffect(() => {
    if (!activeRun || activeRun.status !== 'exploring' || showFullClearRewardModal) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;

      if (e.key === '5' && activeRun.activeCombatChallengeId) {
        e.preventDefault();
        handleCatchBreath();
        return;
      }

      const idx = ['1', '2', '3', '4'].indexOf(e.key);
      if (idx !== -1) {
        e.preventDefault();
        if (activeRun.activeCombatChallengeId) {
          const ab = activeRun.equippedCombatAbilities[idx];
          if (ab) handleCombatAbility(ab.id);
        } else if (selectedChallengeId) {
          const tile = getCurrentTile(activeRun);
          const ch = tile?.challenges.find((c) => c.id === selectedChallengeId && !c.cleared);
          if (ch?.type === 'exploration') {
            const ab = activeRun.equippedExplorationAbilities[idx];
            if (ab) handleUseExplorationAbility(ch.id, ab.id);
          }
        }
        return;
      }

      if (activeRun.activeCombatChallengeId) return;
      const moveMap: Record<string, [number, number]> = {
        ArrowUp: [0, -1],
        w: [0, -1],
        W: [0, -1],
        ArrowDown: [0, 1],
        s: [0, 1],
        S: [0, 1],
        ArrowLeft: [-1, 0],
        a: [-1, 0],
        A: [-1, 0],
        ArrowRight: [1, 0],
        d: [1, 0],
        D: [1, 0],
      };
      const delta = moveMap[e.key];
      if (delta) {
        e.preventDefault();
        handleMoveToTile(activeRun.playerPos.x + delta[0], activeRun.playerPos.y + delta[1]);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    activeRun,
    selectedChallengeId,
    showFullClearRewardModal,
    handleCombatAbility,
    handleCatchBreath,
    handleUseExplorationAbility,
    handleMoveToTile,
  ]);

  const handleBuyItem = async (itemId: string) => {
    setHubNotice('');
    const res = purchaseDungeonShopItem(dungeon, itemId);
    if ('error' in res) {
      setHubNotice(res.error);
      return;
    }
    playDungeonSound('gold', muted);
    await onSaveDungeonProgress(res.next, res.message);
  };

  const handleEquipShopItem = async (itemId: string) => {
    const next = equipOwnedShopItem(dungeon, itemId);
    await onSaveDungeonProgress(next, 'Equipped.');
  };

  const handleEquipAbility = async (abilityId: string) => {
    setHubNotice('');
    const res = equipDungeonAbility(dungeon, profile.level, abilityId);
    if ('error' in res) {
      setHubNotice(res.error);
      return;
    }
    playDungeonSound('step', muted);
    await onSaveDungeonProgress(res.next, res.message);
  };

  const handleHubPotion = async (kind: 'health' | 'greater_health' | 'stamina') => {
    setHubNotice('');
    const res = useHubDungeonPotion(profile, kind, todayDateKey);
    if ('error' in res) {
      setHubNotice(res.error);
      return;
    }
    playDungeonSound('potion', muted);
    await onSaveDungeonProgress(res.next, res.message);
  };

  // =========================================================================
  // ACTIVE DUNGEON RUN VIEW (Illustrated Roguelike Game Screen)
  // =========================================================================
  if (activeRun) {
    const themeVisual = getDungeonThemeVisual(activeRun.themeId);
    const currentTile = getCurrentTile(activeRun);
    const currentBiomeVisual = currentTile ? getBiomeVisual(currentTile.biome) : null;
    const activeCombat = getActiveCombatChallenge(activeRun);
    const canExitTile = canLeaveCurrentTile(activeRun);
    const selectedChallenge =
      currentTile?.challenges.find((c) => c.id === selectedChallengeId && !c.cleared) ??
      currentTile?.challenges.find((c) => !c.cleared) ??
      null;

    const persistentNow = extractPersistentGateProgress(activeRun);
    const totalClaimed = persistentNow.claimedChallengeIds.length;
    const totalInGate = Math.max(1, persistentNow.totalChallengeCount);
    const hpPct = Math.max(0, Math.min(100, Math.round((activeRun.playerHp / activeRun.playerMaxHp) * 100)));
    const anyStaminaLow = isAnyStaminaBelowMax(activeRun.playerStamina, activeRun.playerMaxStamina);

    return (
      <div className="space-y-3">
        {/* Top Game HUD Bar */}
        <div
          className="relative overflow-hidden rounded-2xl border bg-slate-950/95 px-3.5 py-2.5 sm:px-4"
          style={{ borderColor: `${themeVisual.accentHex}44` }}
        >
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-center gap-2.5">
              <div
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border-2 text-base font-black"
                style={{
                  borderColor: themeVisual.accentHex,
                  color: themeVisual.accentHex,
                  backgroundColor: `${themeVisual.accentHex}18`,
                  boxShadow: `0 0 14px ${themeVisual.accentHex}33`,
                }}
              >
                {activeRun.gateRank}
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-sm font-black tracking-wide text-white sm:text-base">
                    Gate {activeRun.depth} · {activeRun.realmName}
                  </h2>
                  {isActiveRunFullyCleared ? (
                    <span
                      title="100% Gate Mastered — Free Exploration"
                      className="inline-flex items-center gap-1 rounded-md bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-black text-amber-300"
                    >
                      <Crown className="h-3 w-3" />
                      100%
                    </span>
                  ) : activeRun.alreadyCleared ? (
                    <span
                      title="Gate Boss Defeated"
                      className="inline-flex items-center gap-1 rounded-md bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-bold text-emerald-300"
                    >
                      <Trophy className="h-3 w-3" />
                    </span>
                  ) : null}
                </div>
                <div className="mt-0.5 flex items-center gap-3 text-xs font-semibold tabular-nums text-slate-300">
                  <span className="inline-flex items-center gap-1 text-amber-300" title="Looted Gold">
                    <Coins className="h-3.5 w-3.5" />
                    {activeRun.goldCollected}
                  </span>
                  <span className="inline-flex items-center gap-1 text-emerald-300" title="Account Challenges Claimed">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    {totalClaimed}/{totalInGate}
                  </span>
                  <span className="inline-flex items-center gap-1 text-rose-300" title="Enemies Defeated">
                    <Skull className="h-3.5 w-3.5" />
                    {activeRun.monstersSlain}
                  </span>
                  <span className="inline-flex items-center gap-1 text-slate-400" title="Turns">
                    <Footprints className="h-3.5 w-3.5" />
                    {activeRun.turnsElapsed}
                  </span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setMuted((m) => !m)}
                aria-label={muted ? 'Unmute audio' : 'Mute audio'}
                className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-800 bg-slate-900/90 text-slate-300 hover:border-slate-700 hover:text-white"
              >
                {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
              </button>
              {activeRun.status === 'exploring' && (
                <button
                  type="button"
                  onClick={handleSaveAndPause}
                  className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-sky-500/35 bg-sky-500/15 px-3 text-xs font-bold text-sky-200 hover:bg-sky-500/25"
                >
                  <PauseCircle className="h-4 w-4" />
                  <span className="hidden sm:inline">Save</span>
                </button>
              )}
              <button
                type="button"
                onClick={handleRetreatOrBank}
                className={`inline-flex h-10 items-center gap-1.5 rounded-xl border px-3 text-xs font-bold ${
                  activeRun.alreadyCleared
                    ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25'
                    : 'border-slate-700 bg-slate-900 text-slate-200 hover:border-rose-500/50 hover:text-rose-200'
                }`}
              >
                <LogOut className="h-4 w-4" />
                <span>
                  {activeRun.status === 'exploring'
                    ? activeRun.alreadyCleared
                      ? 'Exit'
                      : 'Recall'
                    : 'Hub'}
                </span>
              </button>
            </div>
          </div>

          {/* Sleek Account-Wide HP + 4-Attribute Stamina Gauge Strip */}
          <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-12">
            {/* HP Bar */}
            <div className="flex items-center gap-2 rounded-xl border border-rose-500/25 bg-slate-900/80 px-2.5 py-1.5 sm:col-span-4">
              <Heart className="h-4 w-4 shrink-0 text-rose-400" />
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between text-[11px] font-bold tabular-nums">
                  <span className="text-rose-200">HP</span>
                  <span className="text-white">
                    {activeRun.playerHp}/{activeRun.playerMaxHp}
                  </span>
                </div>
                <div className="mt-1 h-2 overflow-hidden rounded-full bg-slate-800">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-rose-600 to-rose-400 transition-all duration-300"
                    style={{ width: `${hpPct}%` }}
                  />
                </div>
              </div>
            </div>

            {/* 4 Attribute Stamina Bars */}
            <div className="grid grid-cols-4 gap-1.5 sm:col-span-8">
              {STAT_ORDER.map((statKey) => {
                const vis = STAT_VISUAL[statKey];
                const cur = activeRun.playerStamina[statKey];
                const max = activeRun.playerMaxStamina[statKey];
                const pct = Math.max(0, Math.min(100, Math.round((cur / Math.max(1, max)) * 100)));
                const momentum = getAttributeStaminaState(cur, max);
                const StatIcon = vis.Icon;
                return (
                  <div
                    key={statKey}
                    title={`${vis.abbr} Stamina ${cur}/${max} (${momentum})`}
                    className={`rounded-xl border px-2 py-1.5 ${
                      momentum === 'fatigued'
                        ? 'border-rose-500/45 bg-rose-950/35'
                        : 'border-slate-800 bg-slate-900/80'
                    }`}
                  >
                    <div className="flex items-center justify-between text-[11px] font-bold tabular-nums">
                      <span className={`inline-flex items-center gap-1 ${vis.textClass}`}>
                        <StatIcon className="h-3 w-3" />
                        <span className="hidden xs:inline">{vis.abbr}</span>
                      </span>
                      <span className={momentum === 'fatigued' ? 'text-rose-300' : 'text-slate-100'}>
                        {cur}
                      </span>
                    </div>
                    <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-800">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${
                          momentum === 'fatigued' ? 'bg-rose-500' : vis.barClass
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Victory / Defeat Overlay Banner */}
        {activeRun.status !== 'exploring' && (
          <div
            className={`rounded-2xl border p-4 sm:p-5 ${
              activeRun.status === 'victory'
                ? 'border-emerald-500/45 bg-gradient-to-r from-emerald-950/60 via-slate-950 to-slate-950'
                : 'border-rose-500/45 bg-gradient-to-r from-rose-950/60 via-slate-950 to-slate-950'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3.5">
                <div
                  className={`flex h-12 w-12 items-center justify-center rounded-2xl border ${
                    activeRun.status === 'victory'
                      ? 'border-emerald-400/50 bg-emerald-500/20 text-emerald-300'
                      : 'border-rose-400/50 bg-rose-500/20 text-rose-300'
                  }`}
                >
                  {activeRun.status === 'victory' ? (
                    <Trophy className="h-6 w-6" />
                  ) : (
                    <Skull className="h-6 w-6" />
                  )}
                </div>
                <div>
                  <h3 className="text-lg font-black text-white">
                    {activeRun.status === 'victory'
                      ? `Gate ${activeRun.depth} Cleared`
                      : `Gate ${activeRun.depth} Recall`}
                  </h3>
                  <div className="mt-1 flex flex-wrap items-center gap-3 text-xs font-bold tabular-nums">
                    <span className="inline-flex items-center gap-1 text-amber-300">
                      <Coins className="h-3.5 w-3.5" />+
                      {activeRun.status === 'victory'
                        ? activeRun.goldCollected
                        : Math.floor(activeRun.goldCollected * 0.5)}
                    </span>
                    <span className="inline-flex items-center gap-1 text-emerald-300">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      {totalClaimed}/{totalInGate}
                    </span>
                    <span className="inline-flex items-center gap-1 text-slate-300">
                      <Footprints className="h-3.5 w-3.5" />
                      {activeRun.turnsElapsed}
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {runSaveState === 'saving' && (
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-300">
                    <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                    Saving...
                  </span>
                )}
                {runSaveState === 'error' && (
                  <button
                    type="button"
                    onClick={() => void commitRunOutcome(activeRun)}
                    className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-rose-500/50 bg-rose-500/20 px-3 text-xs font-bold text-rose-200 hover:bg-rose-500/30"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    Retry Save
                  </button>
                )}
                {activeRun.status === 'victory' && (
                  <button
                    type="button"
                    disabled={runSaveState === 'saving' || accountVitals.hp <= 0}
                    onClick={() => {
                      const nextDepth = activeRun.depth + 1;
                      setActiveRun(null);
                      setSelectedDepth(nextDepth);
                      void startGateRun(nextDepth, 'enter');
                    }}
                    className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-emerald-500 px-4 text-xs font-black text-slate-950 hover:bg-emerald-400 disabled:opacity-50"
                  >
                    <Swords className="h-4 w-4" />
                    Gate {activeRun.depth + 1}
                  </button>
                )}
                <button
                  type="button"
                  disabled={runSaveState === 'saving'}
                  onClick={() => setActiveRun(null)}
                  className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-4 text-xs font-bold text-white hover:border-slate-500"
                >
                  Gate Hub
                </button>
              </div>
            </div>
            {runSaveError && (
              <p className="mt-2 text-xs font-medium text-rose-300">{runSaveError}</p>
            )}
          </div>
        )}

        {/* Main 2-Column Dungeon Arena */}
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
          {/* LEFT: Architectural Dungeon Map + Quick Belt */}
          <div className="space-y-2.5 lg:col-span-5">
            <DungeonMapBoard run={activeRun} onMoveToTile={handleMoveToTile} />

            {/* Compact Icon Legend */}
            <div className="flex items-center justify-between rounded-xl border border-slate-800/80 bg-slate-950/80 px-3 py-2 text-[11px] font-semibold text-slate-400">
              <span className="inline-flex items-center gap-1">
                <Compass className="h-3.5 w-3.5" style={{ color: themeVisual.accentHex }} />
                You
              </span>
              <span className="inline-flex items-center gap-1">
                <Sparkles className="h-3.5 w-3.5 text-amber-300" />
                Vault
              </span>
              <span className="inline-flex items-center gap-1">
                <Skull className="h-3.5 w-3.5 text-rose-400" />
                Boss
              </span>
              <span className="inline-flex items-center gap-1">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                Cleared
              </span>
            </div>

            {/* Quick Consumable & Rest Belt */}
            <div className="grid grid-cols-4 gap-1.5">
              <button
                type="button"
                disabled={
                  activeRun.status !== 'exploring' ||
                  activeRun.healthPotions <= 0 ||
                  activeRun.playerHp >= activeRun.playerMaxHp
                }
                onClick={() => handlePotion('health')}
                title="Health Potion (+45% HP)"
                className="flex h-12 flex-col items-center justify-center rounded-xl border border-rose-500/30 bg-slate-950/90 text-xs font-bold text-rose-200 transition hover:border-rose-400/60 hover:bg-rose-500/10 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <span className="inline-flex items-center gap-1">
                  <FlaskConical className="h-3.5 w-3.5 text-rose-400" />
                  <span className="tabular-nums">×{activeRun.healthPotions}</span>
                </span>
                <span className="text-[10px] font-semibold text-rose-300/80">+45% HP</span>
              </button>

              <button
                type="button"
                disabled={
                  activeRun.status !== 'exploring' ||
                  activeRun.greaterHealthPotions <= 0 ||
                  activeRun.playerHp >= activeRun.playerMaxHp
                }
                onClick={() => handlePotion('greater_health')}
                title="Greater Health Elixir (+85% HP)"
                className="flex h-12 flex-col items-center justify-center rounded-xl border border-pink-500/30 bg-slate-950/90 text-xs font-bold text-pink-200 transition hover:border-pink-400/60 hover:bg-pink-500/10 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <span className="inline-flex items-center gap-1">
                  <Heart className="h-3.5 w-3.5 text-pink-400" />
                  <span className="tabular-nums">×{activeRun.greaterHealthPotions}</span>
                </span>
                <span className="text-[10px] font-semibold text-pink-300/80">+85% HP</span>
              </button>

              <button
                type="button"
                disabled={
                  activeRun.status !== 'exploring' ||
                  activeRun.staminaPotions <= 0 ||
                  !anyStaminaLow
                }
                onClick={() => handlePotion('stamina')}
                title="Stamina Potion (+60% All Stamina)"
                className="flex h-12 flex-col items-center justify-center rounded-xl border border-sky-500/30 bg-slate-950/90 text-xs font-bold text-sky-200 transition hover:border-sky-400/60 hover:bg-sky-500/10 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <span className="inline-flex items-center gap-1">
                  <Zap className="h-3.5 w-3.5 text-sky-400" />
                  <span className="tabular-nums">×{activeRun.staminaPotions}</span>
                </span>
                <span className="text-[10px] font-semibold text-sky-300/80">+60% STA</span>
              </button>

              <button
                type="button"
                disabled={
                  activeRun.status !== 'exploring' ||
                  activeCombat !== null ||
                  !anyStaminaLow
                }
                onClick={handleRestInChamber}
                title="Rest in Chamber (+35% All STA, -12% HP)"
                className="flex h-12 flex-col items-center justify-center rounded-xl border border-amber-500/30 bg-slate-950/90 text-xs font-bold text-amber-200 transition hover:border-amber-400/60 hover:bg-amber-500/10 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <span className="inline-flex items-center gap-1">
                  <Sparkles className="h-3.5 w-3.5 text-amber-400" />
                  <span>Rest</span>
                </span>
                <span className="text-[10px] font-semibold text-amber-300/80">+35% STA</span>
              </button>
            </div>
          </div>

          {/* RIGHT: Illustrated Chamber Scene Stage + Skill Bar */}
          <div className="space-y-3 lg:col-span-7">
            {/* 16:9 Atmospheric Chamber Scene Banner (dynamically adapts to each tile's woven biome!) */}
            <div
              className="relative overflow-hidden rounded-2xl border bg-slate-950"
              style={{
                borderColor: activeCombat
                  ? '#F43F5E66'
                  : `${currentBiomeVisual?.accentHex ?? themeVisual.accentHex}44`,
                backgroundImage: currentBiomeVisual?.gradientFallback ?? themeVisual.gradientFallback,
              }}
            >
              <img
                src={currentBiomeVisual?.imageUrl ?? themeVisual.imageUrl}
                alt={currentTile ? `${currentTile.name} (${currentBiomeVisual?.label ?? activeRun.realmName})` : activeRun.realmName}
                referrerPolicy="no-referrer"
                className={`w-full object-cover transition-all duration-300 ${
                  activeCombat && activeCombat.monster
                    ? 'h-60 opacity-45 sm:h-64'
                    : 'h-44 opacity-70 sm:h-52'
                }`}
              />
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/60 to-slate-950/30" />

              {/* Top Chamber Header Overlay */}
              <div className="absolute inset-x-0 top-0 flex items-center justify-between gap-2 px-4 py-3">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span
                    className="inline-flex items-center gap-1.5 rounded-lg border bg-slate-950/80 px-2.5 py-1 text-xs font-black text-white backdrop-blur-sm"
                    style={{
                      borderColor: `${currentBiomeVisual?.accentHex ?? themeVisual.accentHex}66`,
                    }}
                  >
                    {currentTile?.kind === 'boss' ? (
                      <Crown className="h-3.5 w-3.5 text-amber-300" />
                    ) : currentTile?.kind === 'treasure' ? (
                      <Sparkles className="h-3.5 w-3.5 text-amber-300" />
                    ) : (
                      <Compass
                        className="h-3.5 w-3.5"
                        style={{ color: currentBiomeVisual?.accentHex ?? themeVisual.accentHex }}
                      />
                    )}
                    {currentTile?.name ?? 'Chamber'}
                  </span>
                  {currentBiomeVisual && (
                    <span
                      className="inline-flex items-center gap-1 rounded-lg border bg-slate-950/80 px-2 py-1 text-[10px] font-bold tracking-wide backdrop-blur-sm"
                      style={{
                        borderColor: `${currentBiomeVisual.accentHex}44`,
                        color: currentBiomeVisual.accentHex,
                      }}
                    >
                      <span
                        className="h-1.5 w-1.5 rounded-full"
                        style={{ backgroundColor: currentBiomeVisual.accentHex }}
                      />
                      {currentBiomeVisual.label}
                    </span>
                  )}
                </div>

                <div className="flex shrink-0 items-center gap-1.5 rounded-lg border border-white/10 bg-slate-950/80 px-2.5 py-1 text-xs font-bold tabular-nums backdrop-blur-sm">
                  {canExitTile ? (
                    <span className="inline-flex items-center gap-1 text-emerald-300">
                      <Footprints className="h-3.5 w-3.5" />
                      Open
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-amber-300">
                      <Lock className="h-3.5 w-3.5" />
                      0/1
                    </span>
                  )}
                </div>
              </div>

              {/* Bottom Scene Content: Either Active Enemy Boss/Monster Portrait Frame OR Current Room Summary */}
              {activeCombat && activeCombat.monster ? (() => {
                const enemyVisual = getEnemyVisual(activeCombat.monster, activeRun.themeId);
                const monsterHpPct = Math.max(
                  0,
                  Math.min(
                    100,
                    Math.round(
                      (activeCombat.monster.hp / Math.max(1, activeCombat.monster.maxHp)) * 100
                    )
                  )
                );

                return (
                  <div className="absolute inset-x-0 bottom-0 p-3 sm:p-4">
                    <div
                      className={`rounded-2xl border bg-slate-950/90 p-3 backdrop-blur-md transition-all ${
                        activeCombat.monster.charging
                          ? 'border-rose-400 shadow-[0_0_26px_rgba(244,63,94,0.4)]'
                          : activeCombat.monster.isBoss
                            ? 'border-amber-400/55 shadow-[0_0_24px_rgba(251,191,36,0.18)]'
                            : 'border-rose-500/45'
                      }`}
                    >
                      <div className="flex items-center gap-3.5">
                        {/* Framed Anime Enemy / Boss Portrait */}
                        <div
                          className={`relative h-24 w-24 shrink-0 overflow-hidden rounded-xl border-2 sm:h-28 sm:w-28 ${
                            activeCombat.monster.charging
                              ? 'border-rose-400 ring-2 ring-rose-500/50'
                              : activeCombat.monster.isBoss
                                ? 'border-amber-400 shadow-[0_0_18px_rgba(251,191,36,0.35)]'
                                : 'border-rose-400/75'
                          }`}
                          style={{ backgroundImage: enemyVisual.gradientFallback }}
                        >
                          <img
                            src={enemyVisual.imageUrl}
                            alt={activeCombat.monster.name}
                            referrerPolicy="no-referrer"
                            className="h-full w-full object-cover"
                          />
                          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-slate-950/75 via-transparent to-transparent" />
                          <div className="absolute bottom-1 left-1 right-1 flex items-center justify-between">
                            <span
                              className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[9px] font-black uppercase tracking-wider backdrop-blur-sm ${
                                activeCombat.monster.isBoss
                                  ? 'bg-amber-500/90 text-slate-950'
                                  : 'bg-slate-950/85 text-rose-200'
                              }`}
                            >
                              {activeCombat.monster.isBoss ? (
                                <>
                                  <Crown className="h-2.5 w-2.5" />
                                  Boss
                                </>
                              ) : (
                                <>
                                  <Skull className="h-2.5 w-2.5" />
                                  Foe
                                </>
                              )}
                            </span>
                          </div>
                        </div>

                        {/* Enemy Name, Stats & HP Bar */}
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="min-w-0">
                              <p
                                className="text-[10px] font-bold uppercase tracking-wider"
                                style={{
                                  color: activeCombat.monster.isBoss
                                    ? '#FBBF24'
                                    : enemyVisual.accentHex,
                                }}
                              >
                                {activeCombat.monster.isBoss
                                  ? `Gate ${activeRun.depth} Sovereign · ${enemyVisual.archetypeLabel}`
                                  : enemyVisual.archetypeLabel}
                              </p>
                              <h3 className="truncate text-sm font-black text-white sm:text-base">
                                {activeCombat.monster.name}
                              </h3>
                            </div>

                            {activeCombat.monster.charging && (
                              <span className="inline-flex animate-pulse items-center gap-1 rounded-md border border-rose-400/50 bg-rose-500/25 px-2 py-0.5 text-[10px] font-black text-rose-200">
                                <AlertTriangle className="h-3 w-3" />
                                CHARGING 1.65x
                              </span>
                            )}
                          </div>

                          <div className="mt-1.5 flex flex-wrap items-center gap-3 text-xs font-bold tabular-nums text-slate-300">
                            <span className="inline-flex items-center gap-1 text-rose-300" title="Enemy Attack">
                              <Sword className="h-3.5 w-3.5" />
                              {activeCombat.monster.attack}
                            </span>
                            <span className="inline-flex items-center gap-1 text-emerald-300" title="Enemy Defense">
                              <Shield className="h-3.5 w-3.5" />
                              {activeCombat.monster.defense}
                            </span>
                            <span className="inline-flex items-center gap-1 text-amber-300" title="One-Time Gold Loot">
                              <Coins className="h-3.5 w-3.5" />
                              {activeCombat.monster.goldDrop}
                            </span>
                            <span className="ml-auto font-black text-rose-200">
                              {activeCombat.monster.hp}/{activeCombat.monster.maxHp} HP
                            </span>
                          </div>

                          <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-slate-800">
                            <div
                              className="h-full rounded-full bg-gradient-to-r from-rose-600 via-rose-500 to-amber-400 transition-all duration-300"
                              style={{ width: `${monsterHpPct}%` }}
                            />
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })() : (
                <div className="absolute inset-x-0 bottom-0 flex items-end justify-between px-4 pb-3">
                  <div className="flex items-center gap-2">
                    {currentTile?.challenges.map((ch) => {
                      const st = STAT_VISUAL[ch.focusStat];
                      const StIcon = st.Icon;
                      return (
                        <span
                          key={ch.id}
                          className={`inline-flex h-7 w-7 items-center justify-center rounded-lg border backdrop-blur-sm ${
                            ch.cleared
                              ? 'border-emerald-400/50 bg-emerald-500/20 text-emerald-300'
                              : ch.type === 'combat'
                                ? 'border-rose-400/50 bg-rose-500/20 text-rose-200'
                                : `${st.borderClass} bg-slate-950/80 ${st.textClass}`
                          }`}
                        >
                          {ch.cleared ? (
                            <CheckCircle2 className="h-3.5 w-3.5" />
                          ) : ch.type === 'combat' ? (
                            <Skull className="h-3.5 w-3.5" />
                          ) : (
                            <StIcon className="h-3.5 w-3.5" />
                          )}
                        </span>
                      );
                    })}
                  </div>
                  <div className="flex items-center gap-2 rounded-lg border border-white/10 bg-slate-950/75 px-2.5 py-1 text-xs font-bold tabular-nums text-slate-200 backdrop-blur-sm">
                    <span className="inline-flex items-center gap-1 text-rose-300">
                      <Sword className="h-3 w-3" />
                      {activeRun.stats.attack}
                    </span>
                    <span className="inline-flex items-center gap-1 text-emerald-300">
                      <Shield className="h-3 w-3" />
                      {activeRun.stats.defense}
                    </span>
                    <span className="inline-flex items-center gap-1 text-sky-300">
                      <Crosshair className="h-3 w-3" />
                      {Math.round(activeRun.stats.critChance * 100)}%
                    </span>
                  </div>
                </div>
              )}
            </div>

            {/* COMBAT ACTION BAR (4 Combat Abilities + Catch Breath) */}
            {activeCombat && activeCombat.monster ? (
              <div className="rounded-2xl border border-rose-500/30 bg-slate-950/90 p-3">
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {activeRun.equippedCombatAbilities.map((ab, idx) => {
                    const st = STAT_VISUAL[ab.stat];
                    const StIcon = st.Icon;
                    const curSta = activeRun.playerStamina[ab.stat];
                    const canAfford = curSta >= ab.staminaCost;
                    const effects = getCombatAbilityEffects(ab);

                    return (
                      <button
                        key={ab.id}
                        type="button"
                        disabled={!canAfford || activeRun.status !== 'exploring'}
                        onClick={() => handleCombatAbility(ab.id)}
                        className={`flex min-h-[58px] items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left transition ${
                          canAfford
                            ? `${st.borderClass} bg-slate-900/90 hover:brightness-115 active:scale-[0.99]`
                            : 'cursor-not-allowed border-slate-800 bg-slate-950/60 opacity-45'
                        }`}
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <span
                            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border ${st.borderClass} ${st.bgClass} ${st.textClass}`}
                          >
                            <StIcon className="h-4 w-4" />
                          </span>
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="text-[10px] font-black text-slate-500">[{idx + 1}]</span>
                              <span className="truncate text-xs font-black text-white">
                                {ab.name}
                              </span>
                            </div>
                            <div className="mt-1 flex flex-wrap items-center gap-2">
                              {effects.map((ef, i) => (
                                <EffectBadgeChip key={i} badge={ef} />
                              ))}
                            </div>
                          </div>
                        </div>

                        <div
                          className={`flex shrink-0 flex-col items-end text-xs font-black tabular-nums ${
                            canAfford ? st.textClass : 'text-rose-400'
                          }`}
                        >
                          <span className="inline-flex items-center gap-0.5">
                            <Zap className="h-3 w-3" />
                            {ab.staminaCost}
                          </span>
                          <span className="text-[10px] font-semibold text-slate-500">
                            {st.abbr}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>

                <button
                  type="button"
                  disabled={activeRun.status !== 'exploring'}
                  onClick={handleCatchBreath}
                  className="mt-2 flex h-11 w-full items-center justify-between rounded-xl border border-amber-500/35 bg-amber-500/10 px-3.5 text-xs font-bold text-amber-200 transition hover:bg-amber-500/20"
                >
                  <span className="inline-flex items-center gap-2">
                    <span className="text-[10px] font-black text-amber-400/80">[5]</span>
                    <Shield className="h-4 w-4 text-amber-300" />
                    <span>Catch Breath</span>
                  </span>
                  <span className="flex items-center gap-3 tabular-nums">
                    <span className="inline-flex items-center gap-1 text-emerald-300">
                      <Shield className="h-3.5 w-3.5" />
                      -20%
                    </span>
                    <span className="inline-flex items-center gap-1 text-amber-300">
                      <Zap className="h-3.5 w-3.5" />
                      +35%
                    </span>
                  </span>
                </button>
              </div>
            ) : (
              /* EXPLORATION ROOM CHALLENGES + 4 EXPLORATION ABILITIES */
              <div className="space-y-2.5 rounded-2xl border border-slate-800 bg-slate-950/90 p-3">
                {/* Room Challenge Cards (cleared stay visible & locked forever!) */}
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {currentTile?.challenges.map((ch) => {
                    const st = STAT_VISUAL[ch.focusStat];
                    const StIcon = st.Icon;
                    const isSelected = selectedChallenge?.id === ch.id && !ch.cleared;

                    return (
                      <button
                        key={ch.id}
                        type="button"
                        disabled={ch.cleared}
                        onClick={() => !ch.cleared && setSelectedChallengeId(ch.id)}
                        className={`flex items-center justify-between gap-2.5 rounded-xl border px-3 py-2.5 text-left transition ${
                          ch.cleared
                            ? 'cursor-default border-emerald-500/25 bg-emerald-950/20 opacity-75'
                            : isSelected
                              ? ch.type === 'combat'
                                ? 'border-rose-400 bg-rose-950/35 shadow-[0_0_12px_rgba(244,63,94,0.2)]'
                                : 'border-sky-400 bg-slate-900 shadow-[0_0_12px_rgba(56,189,248,0.2)]'
                              : 'border-slate-800 bg-slate-900/75 hover:border-slate-700'
                        }`}
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          {ch.type === 'combat' && ch.monster ? (() => {
                            const thumbVisual = getEnemyVisual(ch.monster, activeRun.themeId);
                            return (
                              <span
                                className={`relative flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-lg border ${
                                  ch.cleared
                                    ? 'border-emerald-500/40'
                                    : ch.monster.isBoss
                                      ? 'border-amber-400/75'
                                      : 'border-rose-500/45'
                                }`}
                                style={{ backgroundImage: thumbVisual.gradientFallback }}
                              >
                                <img
                                  src={thumbVisual.imageUrl}
                                  alt={ch.monster.name}
                                  referrerPolicy="no-referrer"
                                  className={`h-full w-full object-cover ${ch.cleared ? 'opacity-40 grayscale' : ''}`}
                                />
                                {ch.cleared && (
                                  <span className="absolute inset-0 flex items-center justify-center bg-emerald-950/55 text-emerald-300">
                                    <CheckCircle2 className="h-4 w-4" />
                                  </span>
                                )}
                              </span>
                            );
                          })() : (
                            <span
                              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border ${
                                ch.cleared
                                  ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                                  : `${st.borderClass} ${st.bgClass} ${st.textClass}`
                              }`}
                            >
                              {ch.cleared ? (
                                <CheckCircle2 className="h-4 w-4" />
                              ) : (
                                <StIcon className="h-4 w-4" />
                              )}
                            </span>
                          )}
                          <div className="min-w-0">
                            <p
                              className={`truncate text-xs font-black ${
                                ch.cleared ? 'text-emerald-200 line-through decoration-emerald-500/60' : 'text-white'
                              }`}
                            >
                              {ch.monster ? ch.monster.name : ch.title}
                            </p>
                            <div className="mt-0.5 flex items-center gap-2 text-[11px] font-bold tabular-nums">
                              {ch.cleared ? (
                                <span className="inline-flex items-center gap-1 text-emerald-400">
                                  <Lock className="h-3 w-3" />
                                  Claimed
                                </span>
                              ) : (
                                <>
                                  <span className={`inline-flex items-center gap-0.5 ${st.textClass}`}>
                                    <StIcon className="h-3 w-3" />
                                    {st.abbr}
                                  </span>
                                  {ch.monster ? (
                                    <span className="inline-flex items-center gap-0.5 text-rose-300">
                                      <Heart className="h-3 w-3" />
                                      {ch.monster.hp}
                                    </span>
                                  ) : (
                                    <span className="inline-flex items-center gap-0.5 text-slate-400">
                                      <AlertTriangle className="h-3 w-3 text-rose-400" />
                                      {ch.hazardDamage}
                                    </span>
                                  )}
                                </>
                              )}
                            </div>
                          </div>
                        </div>

                        {!ch.cleared && (
                          <span className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-amber-500/15 px-2 py-1 text-xs font-black tabular-nums text-amber-300">
                            <Coins className="h-3 w-3" />
                            {ch.goldReward}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>

                {/* Action Bar for Selected Challenge */}
                {selectedChallenge ? (
                  selectedChallenge.type === 'combat' && selectedChallenge.monster ? (
                    <button
                      type="button"
                      disabled={activeRun.status !== 'exploring'}
                      onClick={() => handleEngageCombat(selectedChallenge.id)}
                      className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-rose-600 to-rose-500 text-sm font-black text-white shadow-[0_0_20px_rgba(244,63,94,0.35)] transition hover:brightness-110 active:scale-[0.99]"
                    >
                      <Swords className="h-4 w-4" />
                      <span>Battle {selectedChallenge.monster.name}</span>
                    </button>
                  ) : (
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {activeRun.equippedExplorationAbilities.map((ab, idx) => {
                        const st = STAT_VISUAL[ab.stat];
                        const StIcon = st.Icon;
                        const chancePct = Math.round(
                          estimateExplorationChance(activeRun, selectedChallenge, ab) * 100
                        );
                        const isMatched = ab.stat === selectedChallenge.focusStat;
                        const canAfford = activeRun.playerStamina[ab.stat] >= ab.staminaCost;
                        const effects = getExplorationAbilityEffects(ab);

                        return (
                          <button
                            key={ab.id}
                            type="button"
                            disabled={!canAfford || activeRun.status !== 'exploring'}
                            onClick={() =>
                              handleUseExplorationAbility(selectedChallenge.id, ab.id)
                            }
                            className={`flex min-h-[58px] items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left transition ${
                              !canAfford
                                ? 'cursor-not-allowed border-slate-800 bg-slate-950/60 opacity-45'
                                : isMatched
                                  ? `${st.borderClass} bg-slate-900 ring-1 ring-inset ring-white/15 hover:brightness-115 active:scale-[0.99]`
                                  : 'border-slate-800 bg-slate-900/75 hover:border-slate-700'
                            }`}
                          >
                            <div className="flex min-w-0 items-center gap-2.5">
                              <span
                                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border ${st.borderClass} ${st.bgClass} ${st.textClass}`}
                              >
                                <StIcon className="h-4 w-4" />
                              </span>
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5">
                                  <span className="text-[10px] font-black text-slate-500">
                                    [{idx + 1}]
                                  </span>
                                  <span className="truncate text-xs font-black text-white">
                                    {ab.name}
                                  </span>
                                </div>
                                <div className="mt-1 flex items-center gap-2">
                                  {effects.map((ef, i) => (
                                    <EffectBadgeChip key={i} badge={ef} />
                                  ))}
                                </div>
                              </div>
                            </div>

                            <div className="flex shrink-0 flex-col items-end tabular-nums">
                              <span
                                className={`inline-flex items-center gap-0.5 text-xs font-black ${
                                  chancePct >= 75
                                    ? 'text-emerald-300'
                                    : chancePct >= 50
                                      ? 'text-amber-300'
                                      : 'text-rose-300'
                                }`}
                              >
                                <Target className="h-3 w-3" />
                                {chancePct}%
                              </span>
                              <span
                                className={`mt-0.5 inline-flex items-center gap-0.5 text-[11px] font-bold ${
                                  canAfford ? st.textClass : 'text-rose-400'
                                }`}
                              >
                                <Zap className="h-2.5 w-2.5" />
                                {ab.staminaCost}
                              </span>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )
                ) : isActiveRunFullyCleared ? (
                  <div className="flex items-center justify-between rounded-xl border border-amber-400/35 bg-amber-500/10 px-3.5 py-2.5 text-xs font-bold text-amber-200">
                    <span className="inline-flex items-center gap-2">
                      <Crown className="h-4 w-4 text-amber-300" />
                      Gate 100% Mastered — Free Exploration (no remaining challenges)
                    </span>
                    <Footprints className="h-4 w-4 text-amber-300" />
                  </div>
                ) : (
                  <div className="flex items-center justify-between rounded-xl border border-emerald-500/25 bg-emerald-950/20 px-3.5 py-2.5 text-xs font-bold text-emerald-200">
                    <span className="inline-flex items-center gap-2">
                      <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                      Room Cleared — Select an adjacent tile
                    </span>
                    <Footprints className="h-4 w-4 text-emerald-400" />
                  </div>
                )}
              </div>
            )}

            {/* Compact 3-Line Combat / Action Ticker */}
            <div className="rounded-xl border border-slate-800/80 bg-slate-950/80 px-3 py-2">
              <div className="space-y-1">
                {activeRun.log.slice(0, 3).map((entry, idx) => (
                  <p
                    key={entry.id}
                    className={`truncate text-xs ${idx === 0 ? 'font-semibold' : 'opacity-65'} ${
                      entry.tone === 'loot'
                        ? 'text-amber-300'
                        : entry.tone === 'enemy'
                          ? 'text-rose-300'
                          : entry.tone === 'heal'
                            ? 'text-emerald-300'
                            : entry.tone === 'player'
                              ? 'text-sky-300'
                              : 'text-slate-300'
                    }`}
                  >
                    {entry.text}
                  </p>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* One-Time 100% Gate Mastery Congratulatory Reward Choice Modal */}
        {showFullClearRewardModal && (() => {
          const [goldOpt, supplyOpt] = getGateFullClearRewardOptions(activeRun.depth);
          const choicesLocked = Boolean(claimingFullClearChoice) || runSaveState === 'saving';

          return (
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="gate-full-clear-title"
              className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-4 backdrop-blur-md"
            >
              <div className="w-full max-w-xl overflow-hidden rounded-2xl border border-amber-400/45 bg-slate-950 shadow-[0_0_60px_rgba(251,191,36,0.2)]">
                {/* Atmospheric Conquered Gate Banner */}
                <div
                  className="relative h-28 w-full overflow-hidden border-b border-amber-400/25"
                  style={{ backgroundImage: themeVisual.gradientFallback }}
                >
                  <img
                    src={themeVisual.imageUrl}
                    alt=""
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover opacity-55"
                  />
                  <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/60 to-transparent" />
                  <div className="absolute inset-x-0 bottom-0 flex items-center gap-3 px-5 pb-3">
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border-2 border-amber-400 bg-amber-500/20 text-amber-300 shadow-[0_0_20px_rgba(251,191,36,0.4)]">
                      <Crown className="h-6 w-6" />
                    </div>
                    <div>
                      <p className="text-[11px] font-black uppercase tracking-widest text-amber-300">
                        100% Gate Mastery Achieved
                      </p>
                      <h3
                        id="gate-full-clear-title"
                        className="text-lg font-black text-white sm:text-xl"
                      >
                        Gate {activeRun.depth} · {activeRun.realmName}
                      </h3>
                    </div>
                  </div>
                </div>

                {/* Congratulatory Copy & 2 Reward Choices */}
                <div className="space-y-4 p-5">
                  <p className="text-sm text-slate-300">
                    Congratulations, Hunter! You conquered every challenge across all rooms in Gate{' '}
                    {activeRun.depth}. Choose one permanent mastery reward:
                  </p>

                  {runSaveState === 'saving' && (
                    <div className="flex items-center gap-2 rounded-xl border border-sky-500/30 bg-sky-500/10 px-3 py-2 text-xs font-semibold text-sky-200">
                      <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                      Finalizing Gate victory before unlocking your reward...
                    </div>
                  )}

                  {fullClearError && (
                    <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs font-semibold text-rose-200">
                      {fullClearError}
                    </div>
                  )}

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {/* Choice 1: Sovereign's Gold Hoard */}
                    <button
                      type="button"
                      disabled={choicesLocked}
                      onClick={() => void handleClaimFullClearChoice('gold_hoard')}
                      className="group flex flex-col justify-between rounded-2xl border border-amber-400/45 bg-gradient-to-b from-amber-500/15 via-slate-900/90 to-slate-950 p-4 text-left transition hover:border-amber-300 hover:brightness-110 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <div>
                        <div className="flex items-center justify-between">
                          <span className="flex h-11 w-11 items-center justify-center rounded-xl border border-amber-400/50 bg-amber-500/20 text-amber-300">
                            <Coins className="h-5 w-5" />
                          </span>
                          <span className="text-xl font-black tabular-nums text-amber-300">
                            +{goldOpt.goldBonus.toLocaleString()}g
                          </span>
                        </div>
                        <h4 className="mt-3 text-sm font-black text-white">{goldOpt.title}</h4>
                        <p className="mt-1 text-xs leading-relaxed text-slate-400">
                          {goldOpt.subtitle}
                        </p>
                      </div>

                      <div className="mt-4 flex h-10 w-full items-center justify-center gap-1.5 rounded-xl bg-amber-400 text-xs font-black text-slate-950 transition group-hover:bg-amber-300">
                        {claimingFullClearChoice === 'gold_hoard' ? (
                          <>
                            <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                            Claiming...
                          </>
                        ) : (
                          <>
                            <Coins className="h-3.5 w-3.5" />
                            Claim Gold Hoard
                          </>
                        )}
                      </div>
                    </button>

                    {/* Choice 2: Hunter's Elixir Cache */}
                    <button
                      type="button"
                      disabled={choicesLocked}
                      onClick={() => void handleClaimFullClearChoice('supply_cache')}
                      className="group flex flex-col justify-between rounded-2xl border border-emerald-400/45 bg-gradient-to-b from-emerald-500/15 via-slate-900/90 to-slate-950 p-4 text-left transition hover:border-emerald-300 hover:brightness-110 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <div>
                        <div className="flex items-center justify-between">
                          <span className="flex h-11 w-11 items-center justify-center rounded-xl border border-emerald-400/50 bg-emerald-500/20 text-emerald-300">
                            <Sparkles className="h-5 w-5" />
                          </span>
                          <span className="text-xs font-black text-emerald-300">100% HP & STA</span>
                        </div>
                        <h4 className="mt-3 text-sm font-black text-white">{supplyOpt.title}</h4>
                        <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs font-bold tabular-nums">
                          <span className="inline-flex items-center gap-1 text-rose-300">
                            <FlaskConical className="h-3.5 w-3.5" />+{supplyOpt.healthPotions}
                          </span>
                          <span className="inline-flex items-center gap-1 text-pink-300">
                            <Heart className="h-3.5 w-3.5" />+{supplyOpt.greaterHealthPotions}
                          </span>
                          <span className="inline-flex items-center gap-1 text-sky-300">
                            <Zap className="h-3.5 w-3.5" />+{supplyOpt.staminaPotions}
                          </span>
                        </div>
                        <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
                          {supplyOpt.subtitle}
                        </p>
                      </div>

                      <div className="mt-4 flex h-10 w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-400 text-xs font-black text-slate-950 transition group-hover:bg-emerald-300">
                        {claimingFullClearChoice === 'supply_cache' ? (
                          <>
                            <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                            Claiming...
                          </>
                        ) : (
                          <>
                            <Sparkles className="h-3.5 w-3.5" />
                            Claim Elixir Cache
                          </>
                        )}
                      </div>
                    </button>
                  </div>

                  <p className="text-center text-[11px] font-medium text-slate-500">
                    One-time reward for Gate {activeRun.depth}. You may continue exploring this
                    Gate freely afterwards with no new challenges.
                  </p>
                </div>
              </div>
            </div>
          );
        })()}
      </div>
    );
  }

  // =========================================================================
  // GATE HUB VIEW (Themed Portal Art + Icon-First Game Dashboard)
  // =========================================================================
  const selectedTheme = getGateThemeForDepth(selectedDepth);
  const selectedVisual = getDungeonThemeVisualForDepth(selectedDepth);
  const selectedSavedGate = savedGates[selectedDepth];
  const hasPausedRun = Boolean(selectedSavedGate?.activeRun);
  const selectedClaimedCount = selectedSavedGate?.claimedChallengeIds?.length ?? 0;
  const selectedTotalChallenges = selectedSavedGate?.totalChallengeCount ?? 0;
  const selectedFullyClaimed =
    Boolean(selectedSavedGate?.cleared) &&
    selectedTotalChallenges > 0 &&
    selectedClaimedCount >= selectedTotalChallenges;

  const selectableDepths = (() => {
    const set = new Set<number>();
    for (let d = 1; d <= maxUnlockedDepth; d++) set.add(d);
    for (const dStr of Object.keys(savedGates)) set.add(Number(dStr));
    return Array.from(set).sort((a, b) => a - b);
  })();

  const hubHpPct = Math.max(
    0,
    Math.min(100, Math.round((accountVitals.hp / Math.max(1, accountVitals.maxHp)) * 100))
  );

  return (
    <div className="space-y-4">
      {/* Top Game Resource & Navigation Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-800 bg-slate-950/90 px-4 py-3">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-sky-400/50 bg-sky-500/15 text-base font-black text-sky-300">
            {hunterRank.rank}
          </div>
          <div className="flex items-center gap-4 text-sm font-black tabular-nums">
            <span className="inline-flex items-center gap-1.5 text-amber-300" title="Gold">
              <Coins className="h-4 w-4" />
              {dungeon.gold.toLocaleString()}
            </span>
            <span className="inline-flex items-center gap-1.5 text-emerald-300" title="Highest Gate Cleared">
              <Trophy className="h-4 w-4" />
              {dungeon.highestGateCleared}
            </span>
            <span className="inline-flex items-center gap-1.5 text-rose-300" title="Total Enemies Slain">
              <Skull className="h-4 w-4" />
              {dungeon.totalMonstersSlain}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          {(
            [
              { id: 'gates', label: 'Gates', Icon: Compass },
              { id: 'abilities', label: 'Skills', Icon: Sparkles },
              { id: 'store', label: 'Store', Icon: ShoppingBag },
              { id: 'loadout', label: 'Gear', Icon: Backpack },
            ] as const
          ).map((tab) => {
            const TabIcon = tab.Icon;
            const active = hubTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setHubTab(tab.id)}
                className={`inline-flex h-10 items-center gap-1.5 rounded-xl border px-3 text-xs font-bold transition ${
                  active
                    ? 'border-sky-400/60 bg-sky-500/20 text-white'
                    : 'border-slate-800 bg-slate-900/70 text-slate-400 hover:border-slate-700 hover:text-slate-200'
                }`}
              >
                <TabIcon className="h-4 w-4" />
                <span className="hidden sm:inline">{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {hubNotice && (
        <div className="rounded-xl border border-sky-500/35 bg-sky-500/10 px-3.5 py-2.5 text-xs font-semibold text-sky-200">
          {hubNotice}
        </div>
      )}

      {/* TAB 1: GATES PORTAL + ACCOUNT VITALS */}
      {hubTab === 'gates' && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          {/* LEFT: Selected Gate 16:9 Artwork Stage + Gate Grid */}
          <div className="space-y-4 lg:col-span-8">
            <div
              className="relative overflow-hidden rounded-2xl border bg-slate-950"
              style={{
                borderColor: `${selectedVisual.accentHex}55`,
                backgroundImage: selectedVisual.gradientFallback,
              }}
            >
              <img
                src={selectedVisual.imageUrl}
                alt={selectedTheme.realmName}
                referrerPolicy="no-referrer"
                className="h-56 w-full object-cover opacity-80 sm:h-64"
              />
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/55 to-transparent" />

              {/* Top Overlay: Rank & Clear Emblem */}
              <div className="absolute inset-x-0 top-0 flex items-center justify-between p-4">
                <div
                  className="flex h-11 w-11 items-center justify-center rounded-xl border-2 bg-slate-950/85 text-lg font-black backdrop-blur-sm"
                  style={{
                    borderColor: selectedVisual.accentHex,
                    color: selectedVisual.accentHex,
                    boxShadow: `0 0 18px ${selectedVisual.accentHex}44`,
                  }}
                >
                  {selectedTheme.rank}
                </div>

                {selectedFullyClaimed ? (
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-black backdrop-blur-sm ${
                      selectedSavedGate?.fullClearRewardClaimed
                        ? 'border-amber-400/55 bg-amber-950/85 text-amber-300'
                        : 'animate-pulse border-amber-300 bg-amber-500/25 text-amber-200'
                    }`}
                  >
                    <Crown className="h-4 w-4" />
                    {selectedSavedGate?.fullClearRewardClaimed
                      ? '100% Mastered'
                      : '100% · Reward Ready'}
                  </span>
                ) : selectedSavedGate?.cleared ? (
                  <span className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-400/50 bg-emerald-950/85 px-3 py-1.5 text-xs font-black text-emerald-300 backdrop-blur-sm">
                    <Trophy className="h-4 w-4" />
                    Boss Cleared
                  </span>
                ) : null}
              </div>

              {/* Bottom Overlay: Gate Title, Icon Metrics & Primary Enter CTA */}
              <div className="absolute inset-x-0 bottom-0 p-4 sm:p-5">
                <div className="flex flex-wrap items-end justify-between gap-4">
                  <div>
                    <h2 className="text-xl font-black tracking-tight text-white sm:text-2xl">
                      Gate {selectedDepth} · {selectedTheme.realmName}
                    </h2>
                    <div className="mt-1.5 flex flex-wrap items-center gap-3.5 text-xs font-bold tabular-nums text-slate-200">
                      <span className="inline-flex items-center gap-1 text-rose-300" title="Gate Boss">
                        <Crown className="h-3.5 w-3.5 text-amber-300" />
                        {selectedSavedGate?.bossName ?? 'Uncharted Gate Sovereign'}
                      </span>
                      {selectedSavedGate && (
                        <>
                          <span className="inline-flex items-center gap-1 text-sky-300" title="Rooms">
                            <MapIcon className="h-3.5 w-3.5" />
                            {selectedSavedGate.discoveredTileIds?.length ?? 1}/
                            {selectedSavedGate.tileCount}
                          </span>
                          {selectedTotalChallenges > 0 && (
                            <span
                              className="inline-flex items-center gap-1 text-emerald-300"
                              title="One-Time Challenges Claimed"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              {selectedClaimedCount}/{selectedTotalChallenges}
                            </span>
                          )}
                          {selectedSavedGate.bestTurns > 0 && (
                            <span className="inline-flex items-center gap-1 text-slate-300" title="Best Turns">
                              <Footprints className="h-3.5 w-3.5" />
                              {selectedSavedGate.bestTurns}
                            </span>
                          )}
                        </>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={enteringGate || busy || accountVitals.hp <= 0}
                      onClick={() =>
                        void startGateRun(selectedDepth, hasPausedRun ? 'resume' : 'enter')
                      }
                      className="inline-flex h-12 items-center gap-2 rounded-xl px-5 text-sm font-black text-slate-950 shadow-lg transition hover:brightness-110 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-45"
                      style={{
                        backgroundColor: selectedVisual.accentHex,
                        boxShadow: `0 0 24px ${selectedVisual.accentHex}55`,
                      }}
                    >
                      <Swords className="h-4 w-4" />
                      <span>
                        {enteringGate
                          ? 'Opening...'
                          : selectedFullyClaimed && !selectedSavedGate?.fullClearRewardClaimed
                            ? 'Claim 100% Reward'
                            : hasPausedRun
                              ? 'Resume Gate'
                              : selectedFullyClaimed
                                ? 'Explore Gate'
                                : selectedSavedGate?.cleared
                                  ? 'Explore Leftovers'
                                  : `Enter Gate ${selectedDepth}`}
                      </span>
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {/* Gate Selector Grid (with themed art strips & account progress) */}
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-4">
              {selectableDepths.map((depth) => {
                const vis = getDungeonThemeVisualForDepth(depth);
                const saved = savedGates[depth];
                const isSelected = depth === selectedDepth;
                const claimed = saved?.claimedChallengeIds?.length ?? 0;
                const total = saved?.totalChallengeCount ?? 0;
                const isPaused = Boolean(saved?.activeRun);

                return (
                  <button
                    key={depth}
                    type="button"
                    onClick={() => setSelectedDepth(depth)}
                    className={`group relative overflow-hidden rounded-xl border text-left transition ${
                      isSelected
                        ? 'scale-[1.01] border-white/60 shadow-lg'
                        : 'border-slate-800 hover:border-slate-600'
                    }`}
                    style={{
                      backgroundImage: vis.gradientFallback,
                      borderColor: isSelected ? vis.accentHex : undefined,
                    }}
                  >
                    <img
                      src={vis.imageUrl}
                      alt=""
                      referrerPolicy="no-referrer"
                      className="h-16 w-full object-cover opacity-55 transition duration-200 group-hover:scale-105 group-hover:opacity-75"
                    />
                    <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/60 to-transparent" />

                    <div className="relative z-10 -mt-12 p-2.5">
                      <div className="flex items-center justify-between">
                        <span
                          className="rounded px-1.5 py-0.5 text-[10px] font-black"
                          style={{
                            color: vis.accentHex,
                            backgroundColor: 'rgba(2, 6, 23, 0.85)',
                          }}
                        >
                          {vis.rank}
                        </span>
                        {total > 0 && claimed >= total ? (
                          <Crown className="h-3.5 w-3.5 text-amber-300" />
                        ) : saved?.cleared ? (
                          <Trophy className="h-3.5 w-3.5 text-emerald-400" />
                        ) : isPaused ? (
                          <PauseCircle className="h-3.5 w-3.5 text-sky-400" />
                        ) : null}
                      </div>
                      <p className="mt-2 text-xs font-black text-white">Gate {depth}</p>
                      <div className="mt-0.5 flex items-center justify-between text-[10px] font-bold tabular-nums text-slate-300">
                        <span className="truncate">{vis.realmName.split(' ')[0]}</span>
                        {total > 0 && (
                          <span className="text-emerald-300">
                            {claimed}/{total}
                          </span>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* RIGHT: Account Vitals, Quick Potions & Icon Combat Stats */}
          <div className="space-y-3 lg:col-span-4">
            <div className="rounded-2xl border border-slate-800 bg-slate-950/90 p-4">
              <div className="flex items-center gap-3">
                <div className="h-14 w-14 shrink-0 overflow-hidden rounded-xl border border-slate-800 bg-slate-900">
                  <HunterAvatar
                    avatar={profile.avatar}
                    level={profile.level}
                    username={profile.username}
                    size="sm"
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between">
                    <span className="truncate text-sm font-black text-white">
                      {profile.username}
                    </span>
                    <span className="text-xs font-black tabular-nums text-sky-300">
                      Lv.{profile.level}
                    </span>
                  </div>

                  {/* Account HP Bar */}
                  <div className="mt-2">
                    <div className="flex items-center justify-between text-xs font-bold tabular-nums">
                      <span className="inline-flex items-center gap-1 text-rose-300">
                        <Heart className="h-3.5 w-3.5" />
                        HP
                      </span>
                      <span className={accountVitals.hp <= 0 ? 'text-rose-400' : 'text-white'}>
                        {accountVitals.hp}/{accountVitals.maxHp}
                      </span>
                    </div>
                    <div className="mt-1 h-2 overflow-hidden rounded-full bg-slate-800">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-rose-600 to-rose-400 transition-all"
                        style={{ width: `${hubHpPct}%` }}
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* 4 Shared Attribute Stamina Bars */}
              <div className="mt-3 grid grid-cols-2 gap-2">
                {STAT_ORDER.map((statKey) => {
                  const vis = STAT_VISUAL[statKey];
                  const StatIcon = vis.Icon;
                  const cur = accountVitals.stamina[statKey];
                  const max = accountVitals.maxStamina[statKey];
                  const pct = Math.max(0, Math.min(100, Math.round((cur / Math.max(1, max)) * 100)));
                  return (
                    <div
                      key={statKey}
                      className="rounded-xl border border-slate-800/90 bg-slate-900/75 px-2.5 py-2"
                    >
                      <div className="flex items-center justify-between text-[11px] font-bold tabular-nums">
                        <span className={`inline-flex items-center gap-1 ${vis.textClass}`}>
                          <StatIcon className="h-3.5 w-3.5" />
                          {vis.abbr}
                        </span>
                        <span className="text-slate-200">
                          {cur}/{max}
                        </span>
                      </div>
                      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-800">
                        <div
                          className={`h-full rounded-full ${vis.barClass}`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Hub Quick Potions */}
              <div className="mt-3 grid grid-cols-3 gap-1.5">
                <button
                  type="button"
                  disabled={busy || dungeon.healthPotions <= 0 || accountVitals.hp >= accountVitals.maxHp}
                  onClick={() => void handleHubPotion('health')}
                  className="flex h-11 flex-col items-center justify-center rounded-xl border border-rose-500/30 bg-rose-500/10 text-[11px] font-bold text-rose-200 hover:bg-rose-500/20 disabled:opacity-40"
                >
                  <span className="inline-flex items-center gap-1 tabular-nums">
                    <FlaskConical className="h-3 w-3 text-rose-400" />×{dungeon.healthPotions}
                  </span>
                  <span className="text-[10px] text-rose-300/80">+45% HP</span>
                </button>
                <button
                  type="button"
                  disabled={
                    busy ||
                    dungeon.greaterHealthPotions <= 0 ||
                    accountVitals.hp >= accountVitals.maxHp
                  }
                  onClick={() => void handleHubPotion('greater_health')}
                  className="flex h-11 flex-col items-center justify-center rounded-xl border border-pink-500/30 bg-pink-500/10 text-[11px] font-bold text-pink-200 hover:bg-pink-500/20 disabled:opacity-40"
                >
                  <span className="inline-flex items-center gap-1 tabular-nums">
                    <Heart className="h-3 w-3 text-pink-400" />×{dungeon.greaterHealthPotions}
                  </span>
                  <span className="text-[10px] text-pink-300/80">+85% HP</span>
                </button>
                <button
                  type="button"
                  disabled={
                    busy ||
                    dungeon.staminaPotions <= 0 ||
                    !isAnyStaminaBelowMax(accountVitals.stamina, accountVitals.maxStamina)
                  }
                  onClick={() => void handleHubPotion('stamina')}
                  className="flex h-11 flex-col items-center justify-center rounded-xl border border-sky-500/30 bg-sky-500/10 text-[11px] font-bold text-sky-200 hover:bg-sky-500/20 disabled:opacity-40"
                >
                  <span className="inline-flex items-center gap-1 tabular-nums">
                    <Zap className="h-3 w-3 text-sky-400" />×{dungeon.staminaPotions}
                  </span>
                  <span className="text-[10px] text-sky-300/80">+60% STA</span>
                </button>
              </div>
            </div>

            {/* Icon-First Combat Attributes Grid */}
            <div className="rounded-2xl border border-slate-800 bg-slate-950/90 p-3.5">
              <div className="grid grid-cols-4 gap-2">
                {STAT_ORDER.map((statKey) => {
                  const vis = STAT_VISUAL[statKey];
                  const StatIcon = vis.Icon;
                  const total = combatStats.effectiveStats[statKey];
                  const gear = combatStats.gearStatBonuses[statKey];
                  return (
                    <div
                      key={statKey}
                      title={`${vis.abbr}: ${total} (${gear > 0 ? `+${gear} gear` : 'base'})`}
                      className="flex flex-col items-center rounded-xl border border-slate-800/80 bg-slate-900/75 py-2"
                    >
                      <StatIcon className={`h-4 w-4 ${vis.textClass}`} />
                      <span className="mt-1 text-sm font-black tabular-nums text-white">
                        {total}
                      </span>
                      {gear > 0 && (
                        <span className="text-[10px] font-bold tabular-nums text-emerald-400">
                          +{gear}
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>

              <div className="mt-2.5 grid grid-cols-4 gap-2 border-t border-slate-800/80 pt-2.5 text-center text-xs font-bold tabular-nums">
                <div title="Attack">
                  <Swords className="mx-auto h-3.5 w-3.5 text-rose-400" />
                  <span className="mt-0.5 block text-white">{combatStats.attack}</span>
                </div>
                <div title="Defense">
                  <Shield className="mx-auto h-3.5 w-3.5 text-emerald-400" />
                  <span className="mt-0.5 block text-white">{combatStats.defense}</span>
                </div>
                <div title="Crit Chance">
                  <Crosshair className="mx-auto h-3.5 w-3.5 text-sky-400" />
                  <span className="mt-0.5 block text-white">
                    {Math.round(combatStats.critChance * 100)}%
                  </span>
                </div>
                <div title="Dodge Chance">
                  <Wind className="mx-auto h-3.5 w-3.5 text-cyan-400" />
                  <span className="mt-0.5 block text-white">
                    {Math.round(combatStats.dodgeChance * 100)}%
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: SKILLS (4 Exploration + 4 Combat Loadout) */}
      {hubTab === 'abilities' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setAbilityCategoryTab('exploration')}
                className={`inline-flex h-10 items-center gap-1.5 rounded-xl border px-4 text-xs font-bold ${
                  abilityCategoryTab === 'exploration'
                    ? 'border-sky-400/60 bg-sky-500/20 text-white'
                    : 'border-slate-800 bg-slate-950 text-slate-400'
                }`}
              >
                <Compass className="h-4 w-4" />
                Explore (4)
              </button>
              <button
                type="button"
                onClick={() => setAbilityCategoryTab('combat')}
                className={`inline-flex h-10 items-center gap-1.5 rounded-xl border px-4 text-xs font-bold ${
                  abilityCategoryTab === 'combat'
                    ? 'border-rose-400/60 bg-rose-500/20 text-white'
                    : 'border-slate-800 bg-slate-950 text-slate-400'
                }`}
              >
                <Swords className="h-4 w-4" />
                Combat (4)
              </button>
            </div>
            <span className="text-xs font-bold tabular-nums text-slate-400">
              Lv.{profile.level}
            </span>
          </div>

          {/* Equipped 4-Slot Strip */}
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {(abilityCategoryTab === 'exploration' ? equippedExploration : equippedCombat).map(
              (ab, idx) => {
                const st = STAT_VISUAL[ab.stat];
                const StIcon = st.Icon;
                const effects =
                  abilityCategoryTab === 'exploration'
                    ? getExplorationAbilityEffects(ab)
                    : getCombatAbilityEffects(ab);
                return (
                  <div
                    key={ab.id}
                    className={`rounded-xl border p-3 ${st.borderClass} bg-slate-950/90`}
                  >
                    <div className="flex items-center justify-between">
                      <span className={`inline-flex items-center gap-1 text-xs font-black ${st.textClass}`}>
                        <StIcon className="h-3.5 w-3.5" />[{idx + 1}] {st.abbr}
                      </span>
                      <span className="inline-flex items-center gap-0.5 text-[11px] font-bold tabular-nums text-amber-300">
                        <Zap className="h-3 w-3" />
                        {ab.staminaCost}
                      </span>
                    </div>
                    <p className="mt-1.5 truncate text-xs font-black text-white">{ab.name}</p>
                    <div className="mt-1.5 flex flex-wrap items-center gap-2">
                      {effects.map((ef, i) => (
                        <EffectBadgeChip key={i} badge={ef} />
                      ))}
                    </div>
                  </div>
                );
              }
            )}
          </div>

          {/* Unlockable Skill Catalog */}
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
            {(abilityCategoryTab === 'exploration'
              ? EXPLORATION_ABILITIES
              : COMBAT_ABILITIES
            ).map((ab) => {
              const st = STAT_VISUAL[ab.stat];
              const StIcon = st.Icon;
              const unlocked = profile.level >= ab.unlockLevel;
              const isEquipped = (
                abilityCategoryTab === 'exploration' ? equippedExploration : equippedCombat
              ).some((e) => e.id === ab.id);
              const effects =
                abilityCategoryTab === 'exploration'
                  ? getExplorationAbilityEffects(ab)
                  : getCombatAbilityEffects(ab);

              return (
                <div
                  key={ab.id}
                  className={`flex flex-col justify-between rounded-xl border p-3 ${
                    isEquipped
                      ? `${st.borderClass} bg-slate-900`
                      : unlocked
                        ? 'border-slate-800 bg-slate-950/90'
                        : 'border-slate-900 bg-slate-950/50 opacity-55'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <span className={`inline-flex items-center gap-1 text-xs font-black ${st.textClass}`}>
                        <StIcon className="h-3.5 w-3.5" />
                        {st.abbr}
                      </span>
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold tabular-nums text-slate-400">
                        <Zap className="h-3 w-3 text-amber-300" />
                        {ab.staminaCost}
                      </span>
                    </div>
                    <p className="mt-1.5 text-sm font-black text-white">{ab.name}</p>
                    <div className="mt-1.5 flex flex-wrap items-center gap-2">
                      {effects.map((ef, i) => (
                        <EffectBadgeChip key={i} badge={ef} />
                      ))}
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={busy || !unlocked || isEquipped}
                    onClick={() => void handleEquipAbility(ab.id)}
                    className={`mt-3 flex h-9 w-full items-center justify-center gap-1.5 rounded-lg text-xs font-bold transition ${
                      isEquipped
                        ? 'border border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                        : unlocked
                          ? 'bg-sky-500 text-slate-950 hover:bg-sky-400'
                          : 'border border-slate-800 bg-slate-900 text-slate-500'
                    }`}
                  >
                    {isEquipped ? (
                      <>
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Equipped
                      </>
                    ) : unlocked ? (
                      'Equip'
                    ) : (
                      <>
                        <Lock className="h-3.5 w-3.5" />
                        Lv.{ab.unlockLevel}
                      </>
                    )}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 3: STORE */}
      {hubTab === 'store' && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {DUNGEON_SHOP_ITEMS.map((item) => {
            const owned =
              item.category !== 'consumable' && dungeon.ownedShopItemIds.includes(item.id);
            const equipped =
              dungeon.equippedShopWeaponId === item.id ||
              dungeon.equippedShopArmorId === item.id ||
              dungeon.equippedAccessoryId === item.id;
            const bonusEntries = getStatBonusEntries(item.statBonus);
            const canAfford = dungeon.gold >= item.cost;

            return (
              <div
                key={item.id}
                className="flex flex-col justify-between rounded-2xl border border-slate-800 bg-slate-950/90 p-4"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-black text-white">{item.name}</span>
                    <span className="inline-flex items-center gap-1 text-xs font-black tabular-nums text-amber-300">
                      <Coins className="h-3.5 w-3.5" />
                      {item.cost}
                    </span>
                  </div>

                  <div className="mt-2.5 flex flex-wrap items-center gap-2">
                    {item.effect?.healPercent && (
                      <span className="inline-flex items-center gap-1 rounded-lg bg-rose-500/15 px-2 py-1 text-xs font-bold text-rose-300">
                        <Heart className="h-3.5 w-3.5" />+{Math.round(item.effect.healPercent * 100)}%
                      </span>
                    )}
                    {item.effect?.staminaPercent && (
                      <span className="inline-flex items-center gap-1 rounded-lg bg-sky-500/15 px-2 py-1 text-xs font-bold text-sky-300">
                        <Zap className="h-3.5 w-3.5" />+{Math.round(item.effect.staminaPercent * 100)}%
                      </span>
                    )}
                    {bonusEntries.map(({ key, value }) => {
                      const vis = STAT_VISUAL[key];
                      const StatIcon = vis.Icon;
                      return (
                        <span
                          key={key}
                          className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-bold ${vis.bgClass} ${vis.textClass}`}
                        >
                          <StatIcon className="h-3.5 w-3.5" />+{value}
                        </span>
                      );
                    })}
                  </div>
                </div>

                <button
                  type="button"
                  disabled={busy || (owned ? equipped : !canAfford)}
                  onClick={() =>
                    owned ? void handleEquipShopItem(item.id) : void handleBuyItem(item.id)
                  }
                  className={`mt-4 flex h-10 w-full items-center justify-center gap-1.5 rounded-xl text-xs font-black transition ${
                    equipped
                      ? 'border border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                      : owned
                        ? 'border border-sky-500/40 bg-sky-500/15 text-sky-200 hover:bg-sky-500/25'
                        : canAfford
                          ? 'bg-amber-400 text-slate-950 hover:bg-amber-300'
                          : 'border border-slate-800 bg-slate-900 text-slate-500'
                  }`}
                >
                  {equipped ? 'Equipped' : owned ? 'Equip' : `Buy · ${item.cost}`}
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* TAB 4: GEAR LOADOUT */}
      {hubTab === 'loadout' && (
        <div className="rounded-2xl border border-slate-800 bg-slate-950/90 p-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-black text-white">Active Loadout</h3>
            <button
              type="button"
              onClick={onOpenArmory}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-sky-500/40 bg-sky-500/15 px-3 text-xs font-bold text-sky-200 hover:bg-sky-500/25"
            >
              <Shield className="h-3.5 w-3.5" />
              Armory
            </button>
          </div>
          <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { label: 'Weapon', name: combatStats.activeWeaponName, Icon: Sword, color: 'text-rose-300' },
              { label: 'Armor', name: combatStats.activeArmorName, Icon: Shield, color: 'text-emerald-300' },
              { label: 'Cloak', name: combatStats.activeCloakName, Icon: Wind, color: 'text-sky-300' },
              { label: 'Accessory', name: combatStats.activeAccessoryName, Icon: Sparkles, color: 'text-amber-300' },
            ].map((slot) => {
              const SlotIcon = slot.Icon;
              return (
                <div
                  key={slot.label}
                  className="rounded-xl border border-slate-800 bg-slate-900/80 p-3"
                >
                  <span className={`inline-flex items-center gap-1 text-[11px] font-bold ${slot.color}`}>
                    <SlotIcon className="h-3.5 w-3.5" />
                    {slot.label}
                  </span>
                  <p className="mt-1 truncate text-sm font-black text-white">{slot.name}</p>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
