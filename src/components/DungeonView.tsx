import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BookmarkCheck,
  CheckCircle2,
  Coins,
  Compass,
  Crown,
  FlaskConical,
  Heart,
  Lock,
  Package,
  PauseCircle,
  RefreshCw,
  RotateCcw,
  Shield,
  ShoppingBag,
  Skull,
  Sparkles,
  Swords,
  Trophy,
  Unlock,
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
  STAT_LABELS,
} from '../data/config/abilities';
import { DUNGEON_SHOP_ITEMS, getGateThemeForDepth } from '../data/config/dungeon';
import { getRankForLevel } from '../data/config/progression';
import { formatFirestoreUserError } from '../firebase/errors';
import type { GateRunOutcomeInput } from '../firebase/hunterRepository';
import { playDungeonSound } from '../lib/dungeonAudio';
import {
  attemptExplorationChallenge,
  canLeaveCurrentTile,
  canMoveToTile,
  computePlayerCombatStats,
  createSavedGateRecord,
  type DungeonEventType,
  type DungeonRunState,
  equipDungeonAbility,
  equipOwnedShopItem,
  estimateExplorationChance,
  executeCombatAbilityTurn,
  executeCombatCatchBreath,
  extractSavedGateActiveRun,
  generateDungeonRun,
  getActiveCombatChallenge,
  getAttributeStaminaState,
  getCurrentTile,
  getNormalizedDungeonProgress,
  isAnyStaminaBelowMax,
  isTileCleared,
  moveToAdjacentTile,
  purchaseDungeonShopItem,
  restInDungeonChamber,
  startTileCombat,
  type TileChallenge,
  useDungeonPotion,
} from '../lib/dungeonEngine';
import type {
  DungeonProgress,
  HunterProfile,
  HunterStats,
  SavedDungeonGate,
  SavedGateActiveRun,
} from '../types/arise';
import { HunterAvatar } from './HunterAvatar';

interface Props {
  profile: HunterProfile;
  savedGates: Record<number, SavedDungeonGate>;
  busy: boolean;
  onSaveDungeonProgress: (next: DungeonProgress, toastMessage?: string) => Promise<void>;
  onEnsureSavedGate: (
    initialGate: Omit<SavedDungeonGate, 'createdAt' | 'updatedAt'>
  ) => Promise<SavedDungeonGate>;
  onSaveGateActiveRun: (
    depth: number,
    activeRun: SavedGateActiveRun | null,
    lastEnteredAtIso?: string
  ) => Promise<void>;
  onCompleteGateRun: (params: {
    fallbackDungeon: DungeonProgress;
    runOutcome: GateRunOutcomeInput;
    fallbackGateRecord: Omit<SavedDungeonGate, 'createdAt' | 'updatedAt'>;
    toastMessage: string;
  }) => Promise<void>;
  onOpenArmory: () => void;
}

type HubTab = 'gates' | 'abilities' | 'store' | 'loadout';
type RunSaveState = 'idle' | 'saving' | 'saved' | 'error';

const STAT_ORDER: AbilityStat[] = ['str', 'agi', 'vit', 'end'];

function getStatBonusEntries(
  bonus?: Partial<HunterStats>
): Array<{ key: AbilityStat; value: number }> {
  if (!bonus) return [];
  return STAT_ORDER.filter((k) => (bonus[k] ?? 0) > 0).map((k) => ({
    key: k,
    value: bonus[k] ?? 0,
  }));
}

function summarizeCombatAbility(ab: DungeonAbility): string {
  const parts: string[] = [];
  if (ab.damageMultiplier) parts.push(`${ab.damageMultiplier.toFixed(2).replace(/\.00$/, '')}x DMG`);
  if (ab.armorPierce) parts.push(`${Math.round(ab.armorPierce * 100)}% Pierce`);
  if (ab.critBonus) parts.push(`+${Math.round(ab.critBonus * 100)}% Crit`);
  if (ab.damageReduction) parts.push(`${Math.round(ab.damageReduction * 100)}% Guard`);
  if (ab.dodgeBonus) parts.push(`+${Math.round(ab.dodgeBonus * 100)}% Dodge`);
  if (ab.healPercent) parts.push(`+${Math.round(ab.healPercent * 100)}% HP`);
  if (ab.staminaRestore) parts.push(`+${ab.staminaRestore} STR/AGI/VIT STA`);
  if (ab.weakenEnemyPercent) parts.push(`-${Math.round(ab.weakenEnemyPercent * 100)}% Enemy ATK`);
  return parts.join(' · ');
}

function summarizeExplorationAbility(ab: DungeonAbility): string {
  const parts: string[] = [];
  if (ab.checkPowerMultiplier) {
    parts.push(`${ab.checkPowerMultiplier.toFixed(2).replace(/\.00$/, '')}x Power`);
  }
  if (ab.bonusGoldOnSuccess) parts.push(`+${ab.bonusGoldOnSuccess}g Bonus`);
  if (ab.healPercentOnSuccess) parts.push(`+${Math.round(ab.healPercentOnSuccess * 100)}% HP`);
  if (ab.staminaGainOnSuccess) parts.push(`+${ab.staminaGainOnSuccess} STR/AGI/VIT STA`);
  if (ab.revealBonus) parts.push('Scouts Tile');
  return parts.join(' · ');
}

export const DungeonView: React.FC<Props> = ({
  profile,
  savedGates,
  busy,
  onSaveDungeonProgress,
  onEnsureSavedGate,
  onSaveGateActiveRun,
  onCompleteGateRun,
  onOpenArmory,
}) => {
  const dungeon = useMemo(() => getNormalizedDungeonProgress(profile), [profile]);
  const combatStats = useMemo(() => computePlayerCombatStats(profile), [profile]);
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
  const committedRunRef = useRef(false);
  const lastSavedTurnsRef = useRef<number>(-1);
  const runSessionIdRef = useRef<number>(0);
  const autoSaveTimerRef = useRef<number | null>(null);
  const autoSaveInFlightRef = useRef<Promise<void> | null>(null);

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
        // Background snapshot save errors are non-fatal before terminal commit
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

  // Persist run outcome atomically to Firestore with explicit saving/saved/retry status
  const commitRunOutcome = useCallback(
    async (runToCommit: DungeonRunState) => {
      const earned =
        runToCommit.status === 'victory'
          ? runToCommit.goldCollected
          : Math.floor(runToCommit.goldCollected * 0.5);

      const msg =
        runToCommit.status === 'victory'
          ? `Gate ${runToCommit.depth} cleared! +${earned} Gold saved.`
          : `Recalled from Gate ${runToCommit.depth}. Recovered +${earned} Gold.`;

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
    [cancelAndFlushAutoSave, dungeon, onCompleteGateRun, profile.uid]
  );

  useEffect(() => {
    if (!activeRun || activeRun.status === 'exploring') return;
    if (committedRunRef.current) return;
    committedRunRef.current = true;
    void commitRunOutcome(activeRun);
  }, [activeRun, commitRunOutcome]);

  // Debounced auto-save of in-gate snapshot so players can resume if they leave or reload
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

    const timer = window.setTimeout(() => {
      autoSaveTimerRef.current = null;
      if (sessionId !== runSessionIdRef.current) return;
      lastSavedTurnsRef.current = turns;
      const savePromise = onSaveGateActiveRun(depth, snapshot)
        .catch((err) => {
          console.warn('Background gate snapshot save failed:', err);
        })
        .finally(() => {
          if (autoSaveInFlightRef.current === savePromise) {
            autoSaveInFlightRef.current = null;
          }
        });
      autoSaveInFlightRef.current = savePromise;
    }, 1500);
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
    async (depthToRun: number, mode: 'enter' | 'resume' | 'restart' = 'enter') => {
      if (enteringGate) return;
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
              savedRun: existingGate.activeRun,
            });
          } else {
            run = generateDungeonRun(profile, depthToRun, {
              seed: existingGate.seed,
            });
            const freshSnap = extractSavedGateActiveRun(run);
            await onSaveGateActiveRun(depthToRun, freshSnap, new Date().toISOString());
          }
        } else {
          // First time entering this gate: generate random layout and persist its immutable seed per user
          const candidateRun = generateDungeonRun(profile, depthToRun);
          const record = createSavedGateRecord(profile.uid, candidateRun, true);
          const authoritativeGate = await onEnsureSavedGate(record);

          if (authoritativeGate.seed !== candidateRun.seed) {
            run = generateDungeonRun(profile, depthToRun, {
              seed: authoritativeGate.seed,
              savedRun: mode === 'resume' ? authoritativeGate.activeRun : null,
            });
            if (mode !== 'resume') {
              await onSaveGateActiveRun(
                depthToRun,
                extractSavedGateActiveRun(run),
                new Date().toISOString()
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
          `Could not initialize saved gate: ${formatFirestoreUserError(err, 'Please try again.')}`
        );
      } finally {
        setEnteringGate(false);
      }
    },
    [
      cancelAndFlushAutoSave,
      enteringGate,
      savedGates,
      profile,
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
      await onSaveGateActiveRun(activeRun.depth, snapshot);
      setHubNotice(`Gate ${activeRun.depth} progress saved. Resume anytime from the Gate Hub.`);
      setActiveRun(null);
    } catch (err) {
      setHubNotice(
        `Failed to pause & save gate: ${formatFirestoreUserError(err, 'Failed to save gate.')}`
      );
    }
  }, [activeRun, cancelAndFlushAutoSave, onSaveGateActiveRun]);

  const handleRetreat = useCallback(async () => {
    if (!activeRun) return;
    if (activeRun.status === 'exploring' && !committedRunRef.current) {
      committedRunRef.current = true;
      const keptGold = Math.floor(activeRun.goldCollected * 0.5);
      try {
        await cancelAndFlushAutoSave(true);
        await onCompleteGateRun({
          fallbackDungeon: dungeon,
          runOutcome: {
            depth: activeRun.depth,
            victory: false,
            goldCollected: activeRun.goldCollected,
            monstersSlain: activeRun.monstersSlain,
            turnsElapsed: activeRun.turnsElapsed,
            healthPotions: activeRun.healthPotions,
            greaterHealthPotions: activeRun.greaterHealthPotions,
            staminaPotions: activeRun.staminaPotions,
          },
          fallbackGateRecord: createSavedGateRecord(profile.uid, activeRun, false),
          toastMessage:
            keptGold > 0 ? `Retreated safely with +${keptGold} Gold.` : 'Retreated from the Gate.',
        });
      } catch (err) {
        committedRunRef.current = false;
        setHubNotice(
          `Could not save retreat: ${formatFirestoreUserError(err, 'Please try again.')}`
        );
        return;
      }
    }
    setActiveRun(null);
  }, [activeRun, cancelAndFlushAutoSave, dungeon, onCompleteGateRun, profile.uid]);

  // Keyboard shortcuts during active run (1-4 for active 4 abilities, 5 for Catch Breath, WASD/Arrows to travel tiles)
  useEffect(() => {
    if (!activeRun || activeRun.status !== 'exploring') return;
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

      if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') {
        e.preventDefault();
        handleMoveToTile(activeRun.playerPos.x, activeRun.playerPos.y - 1);
      } else if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') {
        e.preventDefault();
        handleMoveToTile(activeRun.playerPos.x, activeRun.playerPos.y + 1);
      } else if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
        e.preventDefault();
        handleMoveToTile(activeRun.playerPos.x - 1, activeRun.playerPos.y);
      } else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
        e.preventDefault();
        handleMoveToTile(activeRun.playerPos.x + 1, activeRun.playerPos.y);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    activeRun,
    selectedChallengeId,
    handleCombatAbility,
    handleCatchBreath,
    handleUseExplorationAbility,
    handleMoveToTile,
  ]);

  const handleBuyItem = async (itemId: string) => {
    setHubNotice('');
    const result = purchaseDungeonShopItem(dungeon, itemId);
    if ('error' in result) {
      setHubNotice(result.error);
      return;
    }
    playDungeonSound('shop', muted);
    await onSaveDungeonProgress(result.next, result.message);
    setHubNotice(result.message);
  };

  const handleEquipShop = async (itemId: string) => {
    setHubNotice('');
    const next = equipOwnedShopItem(dungeon, itemId);
    playDungeonSound('shop', muted);
    await onSaveDungeonProgress(next, 'Store equipment updated.');
  };

  const handleEquipAbility = async (abilityId: string) => {
    setHubNotice('');
    const result = equipDungeonAbility(dungeon, profile.level, abilityId);
    if ('error' in result) {
      setHubNotice(result.error);
      return;
    }
    playDungeonSound('shop', muted);
    await onSaveDungeonProgress(result.next, result.message);
    setHubNotice(result.message);
  };

  // =========================================================
  // ACTIVE ROGUELIKE GATE RUN VIEW
  // =========================================================
  if (activeRun) {
    const currentTile = getCurrentTile(activeRun);
    const activeCombat = getActiveCombatChallenge(activeRun);
    const canLeave = canLeaveCurrentTile(activeRun);
    const hasClearedAdjacent =
      activeRun.status === 'exploring' &&
      activeRun.activeCombatChallengeId === null &&
      [
        [activeRun.playerPos.x + 1, activeRun.playerPos.y],
        [activeRun.playerPos.x - 1, activeRun.playerPos.y],
        [activeRun.playerPos.x, activeRun.playerPos.y + 1],
        [activeRun.playerPos.x, activeRun.playerPos.y - 1],
      ].some(([nx, ny]) => isTileCleared(activeRun.grid[ny]?.[nx]));
    const clearedInTile = currentTile
      ? currentTile.challenges.filter((c) => c.cleared).length
      : 0;
    const totalInTile = currentTile ? currentTile.challenges.length : 0;
    const selectedChallenge: TileChallenge | null =
      currentTile?.challenges.find((c) => c.id === selectedChallengeId && !c.cleared) ?? null;

    const hpPct = Math.max(
      0,
      Math.min(100, Math.round((activeRun.playerHp / activeRun.playerMaxHp) * 100))
    );
    const anyStaminaUsed = isAnyStaminaBelowMax(
      activeRun.playerStamina,
      activeRun.playerMaxStamina
    );
    const miasmaRestCost = Math.max(6, Math.round(activeRun.playerMaxHp * 0.12));

    return (
      <div className="space-y-5">
        {/* Compact Dungeon HUD Header */}
        <div className="system-window system-corner rounded-2xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-0.5">
            <p className="text-xs font-mono text-sky-300">
              Gate {activeRun.depth} · {activeRun.gateRank}-Rank · {activeRun.realmName}
            </p>
            <h1 className="font-display text-lg sm:text-xl font-bold text-white">
              {profile.username}{' '}
              <span className="text-sky-300 font-mono text-sm">Lv.{profile.level}</span>
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-xs font-mono tabular-nums">
            <span className="inline-flex items-center gap-1.5 text-amber-300 font-semibold">
              <Coins className="w-4 h-4" />+{activeRun.goldCollected}g
            </span>
            <span className="inline-flex items-center gap-1.5 text-emerald-300">
              <CheckCircle2 className="w-4 h-4" />
              {activeRun.challengesCleared} Cleared
            </span>
            <span className="inline-flex items-center gap-1.5 text-slate-300">
              <Skull className="w-4 h-4 text-rose-400" />
              {activeRun.monstersSlain} Slain
            </span>
            <button
              type="button"
              aria-label={muted ? 'Unmute dungeon audio' : 'Mute dungeon audio'}
              onClick={() => setMuted((m) => !m)}
              className="min-h-[40px] min-w-[40px] rounded-lg border border-slate-700 hover:border-sky-400/50 text-slate-300 flex items-center justify-center"
            >
              {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>
            {activeRun.status === 'exploring' && (
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleSaveAndPause()}
                className="min-h-[40px] px-3 py-1.5 rounded-lg border border-sky-400/40 bg-sky-500/10 hover:bg-sky-500/20 text-sky-200 text-xs font-sans font-medium inline-flex items-center gap-1.5"
              >
                <PauseCircle className="w-3.5 h-3.5" />
                Save &amp; Pause
              </button>
            )}
            <button
              type="button"
              disabled={busy || runSaveState === 'saving'}
              onClick={() => void handleRetreat()}
              className="min-h-[40px] px-3.5 py-1.5 rounded-lg border border-slate-700 hover:border-rose-400/50 text-slate-300 hover:text-rose-200 text-xs font-sans font-medium"
            >
              Retreat
            </button>
          </div>
        </div>

        {/* Main 2-Column Layout: Left = 5x5 Dungeon Map & Vitals, Right = Tile Challenges / Turn-Based Combat */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* LEFT: Vitals, 4 Attribute Stamina Bars & Interactive 5x5 Tile Map */}
          <section className="lg:col-span-5 system-window rounded-2xl p-4 sm:p-5 space-y-4">
            {/* HP Bar */}
            <div className="space-y-1">
              <div className="flex items-center justify-between text-xs font-mono tabular-nums">
                <span className="text-rose-300 inline-flex items-center gap-1 font-semibold">
                  <Heart className="w-3.5 h-3.5" />
                  Health
                </span>
                <span className="text-white font-semibold">
                  {activeRun.playerHp}/{activeRun.playerMaxHp} HP
                </span>
              </div>
              <div className="h-2.5 w-full rounded-full bg-slate-800 overflow-hidden">
                <div
                  className="h-full bg-rose-500 transition-all duration-200"
                  style={{ width: `${hpPct}%` }}
                />
              </div>
            </div>

            {/* 4 Attribute Stamina Bars (STR / AGI / VIT / END) */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-semibold text-slate-300 inline-flex items-center gap-1">
                  <Zap className="w-3.5 h-3.5 text-sky-300" />
                  Attribute Stamina Bars
                </span>
                <span className="text-slate-400 font-mono">
                  Fresh ≥60% · Low &lt;25%
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2 font-mono tabular-nums">
                {STAT_ORDER.map((statKey) => {
                  const meta = STAT_LABELS[statKey];
                  const cur = activeRun.playerStamina[statKey];
                  const max = activeRun.playerMaxStamina[statKey];
                  const eff = activeRun.stats.effectiveStats[statKey];
                  const pct = max > 0 ? Math.max(0, Math.min(100, Math.round((cur / max) * 100))) : 0;
                  const state = getAttributeStaminaState(cur, max);

                  return (
                    <div
                      key={statKey}
                      className={`rounded-lg border bg-slate-950/80 px-2.5 py-2 space-y-1 ${
                        state === 'fatigued' ? 'border-rose-500/55' : meta.borderClass
                      }`}
                    >
                      <div className="flex items-center justify-between text-[11px] gap-1">
                        <span className={`font-bold ${meta.colorClass}`}>
                          {meta.abbr} <span className="text-slate-400 font-normal">{eff}</span>
                        </span>
                        <span className="text-white font-semibold">
                          {cur}/{max}
                        </span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
                        <div
                          className={`h-full transition-all duration-200 ${
                            state === 'fatigued' ? 'bg-rose-500' : meta.barClass
                          }`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <div className="flex items-center justify-between text-[10px]">
                        <span className="text-slate-500">{meta.name}</span>
                        <span
                          className={
                            state === 'fresh'
                              ? 'text-emerald-300'
                              : state === 'fatigued'
                                ? 'text-rose-300 font-semibold'
                                : 'text-slate-400'
                          }
                        >
                          {state === 'fresh' ? 'Fresh' : state === 'fatigued' ? 'Fatigued' : 'Steady'}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* 5x5 Procedural Dungeon Tile Map */}
            <div className="relative rounded-xl border border-sky-400/25 bg-[#040812] p-2.5 select-none">
              <div className="grid grid-cols-5 gap-2">
                {activeRun.grid.map((row, y) =>
                  row.map((tile, x) => {
                    if (!tile) {
                      return (
                        <div
                          key={`${x}_${y}`}
                          className="aspect-square rounded-lg bg-[#03060E] border border-slate-900/50"
                        />
                      );
                    }

                    const isPlayer =
                      activeRun.playerPos.x === x && activeRun.playerPos.y === y;
                    const isAdjacent =
                      Math.abs(x - activeRun.playerPos.x) +
                        Math.abs(y - activeRun.playerPos.y) ===
                      1;
                    const tileClearedCount = tile.challenges.filter((c) => c.cleared).length;
                    const tileAllCleared = tileClearedCount === tile.challenges.length;
                    const movable = canMoveToTile(activeRun, x, y);
                    const isBacktrackOnly = movable && !canLeave && isTileCleared(tile);

                    if (!tile.revealed) {
                      return (
                        <div
                          key={tile.id}
                          className="aspect-square rounded-lg border border-slate-800/40 bg-slate-950/50 flex items-center justify-center text-slate-700 text-xs font-mono"
                        >
                          ?
                        </div>
                      );
                    }

                    return (
                      <button
                        key={tile.id}
                        type="button"
                        disabled={!movable}
                        onClick={() => handleMoveToTile(x, y)}
                        aria-label={`${tile.name} (${tileClearedCount}/${tile.challenges.length} cleared)${isBacktrackOnly ? ' — Return to cleared tile' : ''}`}
                        style={{
                          backgroundColor: isPlayer
                            ? '#0D2847'
                            : tile.kind === 'boss'
                              ? '#241029'
                              : tile.visited
                                ? activeRun.floorHex
                                : '#081224',
                        }}
                        className={`aspect-square rounded-lg border p-1 flex flex-col items-center justify-center gap-0.5 relative transition-all ${
                          isPlayer
                            ? 'border-sky-300 ring-2 ring-sky-400/60 shadow-[0_0_16px_rgba(56,189,248,0.35)]'
                            : isBacktrackOnly
                              ? 'border-sky-400/80 hover:border-sky-300 hover:scale-[1.03] cursor-pointer'
                              : movable
                                ? 'border-emerald-400/70 hover:border-emerald-300 hover:scale-[1.03] cursor-pointer'
                                : isAdjacent
                                  ? 'border-slate-700/80 opacity-80 cursor-not-allowed'
                                  : 'border-slate-800 cursor-default'
                        }`}
                      >
                        {isPlayer ? (
                          <span
                            className="w-6 h-6 rounded-full flex items-center justify-center font-display text-xs font-bold text-slate-950"
                            style={{
                              backgroundColor: profile.avatar.eyeGlow || '#38BDF8',
                              boxShadow: `0 0 10px ${profile.avatar.auraColor || '#0EA5E9'}`,
                            }}
                          >
                            H
                          </span>
                        ) : tile.kind === 'boss' ? (
                          <Crown className="w-4 h-4 text-amber-300" />
                        ) : tile.kind === 'treasure' ? (
                          <Coins className="w-4 h-4 text-amber-300" />
                        ) : tile.kind === 'entrance' ? (
                          <Compass className="w-4 h-4 text-sky-300" />
                        ) : (
                          <Swords
                            className={`w-3.5 h-3.5 ${
                              tileAllCleared ? 'text-emerald-400' : 'text-slate-400'
                            }`}
                          />
                        )}

                        <span className="font-mono text-[10px] leading-none tabular-nums text-slate-300">
                          {tileClearedCount}/{tile.challenges.length}
                        </span>
                      </button>
                    );
                  })
                )}
              </div>

              {/* Victory / Defeat Overlay with Explicit Save Confirmation & Retry */}
              {activeRun.status !== 'exploring' && (
                <div className="absolute inset-0 rounded-xl bg-[#040812]/94 backdrop-blur-sm flex items-center justify-center p-4">
                  <div className="system-window system-corner max-w-xs w-full rounded-2xl p-5 text-center space-y-3.5">
                    {activeRun.status === 'victory' ? (
                      <>
                        <Trophy className="w-9 h-9 text-amber-300 mx-auto" />
                        <div className="space-y-1">
                          <p className="text-xs font-mono text-sky-300">
                            Gate {activeRun.depth} · {activeRun.gateRank}-Rank Cleared
                          </p>
                          <h2 className="font-display text-xl font-bold text-white">
                            Dungeon Conquered
                          </h2>
                        </div>
                        <div className="grid grid-cols-2 gap-2 text-xs font-mono tabular-nums">
                          <div className="rounded-lg border border-slate-800 bg-slate-950/75 p-2">
                            <p className="text-amber-300 text-base font-bold">
                              +{activeRun.goldCollected}g
                            </p>
                            <p className="text-slate-400">Gold Earned</p>
                          </div>
                          <div className="rounded-lg border border-slate-800 bg-slate-950/75 p-2">
                            <p className="text-white text-base font-bold">
                              {activeRun.challengesCleared}
                            </p>
                            <p className="text-slate-400">Cleared</p>
                          </div>
                        </div>

                        {/* Save status indicator */}
                        {runSaveState === 'saving' && (
                          <p className="text-xs font-mono text-sky-300 animate-pulse">
                            Saving gate clear &amp; rewards...
                          </p>
                        )}
                        {runSaveState === 'saved' && (
                          <p className="text-xs font-mono text-emerald-300 inline-flex items-center justify-center gap-1">
                            <BookmarkCheck className="w-3.5 h-3.5" />
                            Gate {activeRun.depth} clear saved · Gate {activeRun.depth + 1} unlocked
                          </p>
                        )}
                        {runSaveState === 'error' && (
                          <div className="rounded-lg border border-rose-500/50 bg-rose-950/40 p-2.5 space-y-2 text-left">
                            <p className="text-[11px] text-rose-200 flex items-start gap-1.5">
                              <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-rose-400" />
                              <span>{runSaveError}</span>
                            </p>
                            <button
                              type="button"
                              onClick={() => void commitRunOutcome(activeRun)}
                              className="w-full min-h-[36px] rounded-lg bg-rose-500 hover:bg-rose-400 text-slate-950 font-semibold text-xs inline-flex items-center justify-center gap-1.5"
                            >
                              <RefreshCw className="w-3.5 h-3.5" />
                              Retry Save
                            </button>
                          </div>
                        )}

                        <div className="flex flex-col gap-2">
                          <button
                            type="button"
                            disabled={runSaveState !== 'saved' || enteringGate}
                            onClick={() => void startGateRun(activeRun.depth + 1, 'enter')}
                            className="w-full min-h-[44px] rounded-lg bg-sky-500 hover:bg-sky-400 disabled:opacity-45 text-slate-950 font-semibold text-sm"
                          >
                            Enter Gate {activeRun.depth + 1}
                          </button>
                          <div className="grid grid-cols-2 gap-2">
                            <button
                              type="button"
                              disabled={runSaveState === 'saving'}
                              onClick={() => {
                                setActiveRun(null);
                                setHubTab('store');
                              }}
                              className="min-h-[42px] rounded-lg border border-sky-400/40 bg-sky-500/10 hover:bg-sky-500/20 disabled:opacity-45 text-sky-200 font-semibold text-xs"
                            >
                              Open Store
                            </button>
                            <button
                              type="button"
                              disabled={runSaveState === 'saving'}
                              onClick={() => setActiveRun(null)}
                              className="min-h-[42px] rounded-lg border border-slate-700 disabled:opacity-45 text-slate-300 hover:text-white font-medium text-xs"
                            >
                              Back to Hub
                            </button>
                          </div>
                        </div>
                      </>
                    ) : (
                      <>
                        <Skull className="w-9 h-9 text-rose-400 mx-auto" />
                        <div className="space-y-1">
                          <p className="text-xs font-mono text-rose-300">
                            Gate {activeRun.depth} · {activeRun.realmName}
                          </p>
                          <h2 className="font-display text-xl font-bold text-white">
                            Defeated in Gate
                          </h2>
                        </div>
                        <p className="text-xs text-slate-300 leading-relaxed">
                          Emergency recall pulled you out safely with{' '}
                          <span className="font-mono font-semibold text-amber-300">
                            +{Math.floor(activeRun.goldCollected * 0.5)} Gold
                          </span>{' '}
                          recovered.
                        </p>

                        {runSaveState === 'saving' && (
                          <p className="text-xs font-mono text-sky-300 animate-pulse">
                            Saving recovered Gold...
                          </p>
                        )}
                        {runSaveState === 'error' && (
                          <div className="rounded-lg border border-rose-500/50 bg-rose-950/40 p-2.5 space-y-2 text-left">
                            <p className="text-[11px] text-rose-200 flex items-start gap-1.5">
                              <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-rose-400" />
                              <span>{runSaveError}</span>
                            </p>
                            <button
                              type="button"
                              onClick={() => void commitRunOutcome(activeRun)}
                              className="w-full min-h-[36px] rounded-lg bg-rose-500 hover:bg-rose-400 text-slate-950 font-semibold text-xs inline-flex items-center justify-center gap-1.5"
                            >
                              <RefreshCw className="w-3.5 h-3.5" />
                              Retry Save
                            </button>
                          </div>
                        )}

                        <div className="flex flex-col gap-2">
                          <button
                            type="button"
                            disabled={runSaveState === 'saving' || enteringGate}
                            onClick={() => void startGateRun(activeRun.depth, 'restart')}
                            className="w-full min-h-[44px] rounded-lg bg-sky-500 hover:bg-sky-400 disabled:opacity-45 text-slate-950 font-semibold text-sm"
                          >
                            Retry Gate {activeRun.depth}
                          </button>
                          <div className="grid grid-cols-2 gap-2">
                            <button
                              type="button"
                              disabled={runSaveState === 'saving'}
                              onClick={() => {
                                setActiveRun(null);
                                setHubTab('store');
                              }}
                              className="min-h-[42px] rounded-lg border border-sky-400/40 bg-sky-500/10 hover:bg-sky-500/20 disabled:opacity-45 text-sky-200 font-semibold text-xs"
                            >
                              Open Store
                            </button>
                            <button
                              type="button"
                              disabled={runSaveState === 'saving'}
                              onClick={() => setActiveRun(null)}
                              className="min-h-[42px] rounded-lg border border-slate-700 disabled:opacity-45 text-slate-300 hover:text-white font-medium text-xs"
                            >
                              Back to Hub
                            </button>
                          </div>
                        </div>
                      </>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Map Movement Hint */}
            <div className="flex items-center justify-between gap-2 text-xs">
              <span
                className={`inline-flex items-center gap-1.5 font-medium ${
                  canLeave
                    ? 'text-emerald-300'
                    : hasClearedAdjacent
                      ? 'text-sky-300'
                      : 'text-amber-300'
                }`}
              >
                {canLeave ? (
                  <>
                    <Unlock className="w-3.5 h-3.5 shrink-0" />
                    Exit Unlocked — tap any highlighted adjacent tile
                  </>
                ) : hasClearedAdjacent ? (
                  <>
                    <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                    Clear 1 challenge to advance — or tap a cleared tile to return
                  </>
                ) : (
                  <>
                    <Lock className="w-3.5 h-3.5 shrink-0" />
                    Clear at least 1 challenge to leave this tile
                  </>
                )}
              </span>
            </div>

            {/* Potion Belt */}
            <div className="grid grid-cols-3 gap-2 pt-3 border-t border-slate-800">
              <button
                type="button"
                disabled={
                  activeRun.healthPotions <= 0 ||
                  activeRun.playerHp >= activeRun.playerMaxHp ||
                  activeRun.status !== 'exploring'
                }
                onClick={() => handlePotion('health')}
                className="min-h-[46px] px-2 py-1.5 rounded-lg border border-rose-400/35 bg-rose-500/10 hover:bg-rose-500/20 disabled:opacity-35 text-rose-200 text-xs font-medium flex flex-col items-center justify-center"
              >
                <span className="inline-flex items-center gap-1 font-semibold">
                  <FlaskConical className="w-3.5 h-3.5" />
                  HP
                </span>
                <span className="font-mono text-[11px] tabular-nums">
                  x{activeRun.healthPotions}
                </span>
              </button>

              <button
                type="button"
                disabled={
                  activeRun.greaterHealthPotions <= 0 ||
                  activeRun.playerHp >= activeRun.playerMaxHp ||
                  activeRun.status !== 'exploring'
                }
                onClick={() => handlePotion('greater_health')}
                className="min-h-[46px] px-2 py-1.5 rounded-lg border border-rose-400/45 bg-rose-500/15 hover:bg-rose-500/25 disabled:opacity-35 text-rose-100 text-xs font-medium flex flex-col items-center justify-center"
              >
                <span className="inline-flex items-center gap-1 font-semibold">
                  <Heart className="w-3.5 h-3.5" />
                  Elixir
                </span>
                <span className="font-mono text-[11px] tabular-nums">
                  x{activeRun.greaterHealthPotions}
                </span>
              </button>

              <button
                type="button"
                disabled={
                  activeRun.staminaPotions <= 0 ||
                  !anyStaminaUsed ||
                  activeRun.status !== 'exploring'
                }
                onClick={() => handlePotion('stamina')}
                className="min-h-[46px] px-2 py-1.5 rounded-lg border border-sky-400/35 bg-sky-500/10 hover:bg-sky-500/20 disabled:opacity-35 text-sky-200 text-xs font-medium flex flex-col items-center justify-center"
              >
                <span className="inline-flex items-center gap-1 font-semibold">
                  <Zap className="w-3.5 h-3.5" />
                  All STA
                </span>
                <span className="font-mono text-[11px] tabular-nums">
                  x{activeRun.staminaPotions}
                </span>
              </button>
            </div>
          </section>

          {/* RIGHT: Current Tile Challenges OR Active Turn-Based Combat + Log */}
          <aside className="lg:col-span-7 space-y-4">
            {activeCombat && activeCombat.monster ? (
              /* ================================================
                 TURN-BASED IN-TILE COMBAT ARENA (4 COMBAT ABILITIES)
                 ================================================ */
              <div className="system-window-crimson rounded-2xl p-5 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-mono text-rose-300">
                      Turn-Based Battle · Turn {activeRun.combatTurnNumber} · {currentTile?.name}
                    </p>
                    <h2 className="font-display text-xl font-bold text-white flex items-center gap-2 mt-0.5">
                      {activeCombat.monster.isBoss && (
                        <Crown className="w-5 h-5 text-amber-300 shrink-0" />
                      )}
                      {activeCombat.monster.name}
                    </h2>
                  </div>
                  <div className="text-right font-mono tabular-nums text-xs">
                    <p className="text-rose-200 font-bold text-sm">
                      {activeCombat.monster.hp} / {activeCombat.monster.maxHp} HP
                    </p>
                    <p className="text-slate-400">
                      ATK {activeCombat.monster.attack} · DEF {activeCombat.monster.defense} · +
                      {activeCombat.monster.goldDrop}g
                    </p>
                  </div>
                </div>

                {/* Enemy HP Bar */}
                <div className="h-2.5 w-full rounded-full bg-slate-900 overflow-hidden">
                  <div
                    className={`h-full transition-all duration-200 ${
                      activeCombat.monster.isBoss ? 'bg-amber-400' : 'bg-rose-500'
                    }`}
                    style={{
                      width: `${Math.max(
                        0,
                        Math.round((activeCombat.monster.hp / activeCombat.monster.maxHp) * 100)
                      )}%`,
                    }}
                  />
                </div>

                {activeCombat.monster.charging && (
                  <div className="rounded-lg border border-amber-400/50 bg-amber-500/15 px-3 py-2 text-xs text-amber-200 font-medium">
                    {activeCombat.monster.name} is charging a heavy strike — brace with VIT or evade with AGI!
                  </div>
                )}

                {/* 4 Equipped Combat Abilities (STR / AGI / VIT / END) */}
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-white">
                      Combat Abilities (Keys 1–4)
                    </span>
                    <span className="font-mono text-slate-400 tabular-nums">
                      ATK {activeRun.stats.attack} · DEF {activeRun.stats.defense}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {activeRun.equippedCombatAbilities.map((ab, idx) => {
                      const statMeta = STAT_LABELS[ab.stat];
                      const statVal = activeRun.stats.effectiveStats[ab.stat];
                      const curStam = activeRun.playerStamina[ab.stat];
                      const maxStam = activeRun.playerMaxStamina[ab.stat];
                      const canAfford = curStam >= ab.staminaCost;
                      const momentum = getAttributeStaminaState(curStam, maxStam);
                      return (
                        <button
                          key={ab.id}
                          type="button"
                          disabled={!canAfford || activeRun.status !== 'exploring'}
                          onClick={() => handleCombatAbility(ab.id)}
                          className="min-h-[82px] text-left rounded-xl border border-sky-400/35 bg-slate-950/85 hover:border-sky-300 hover:bg-sky-500/10 disabled:opacity-40 p-3 space-y-1 transition-colors"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-sm text-white truncate">
                              <span className="font-mono text-xs text-slate-400 mr-1.5">
                                [{idx + 1}]
                              </span>
                              {ab.name}
                            </span>
                            <span
                              className={`font-mono text-xs font-bold shrink-0 ${statMeta.colorClass}`}
                            >
                              {statMeta.abbr} {statVal}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-300 leading-snug">
                            {summarizeCombatAbility(ab)}
                          </p>
                          <div className="flex items-center justify-between text-[11px] font-mono tabular-nums pt-0.5">
                            <span className={canAfford ? statMeta.colorClass : 'text-rose-400'}>
                              {canAfford
                                ? `-${ab.staminaCost} ${statMeta.abbr} STA`
                                : `Need ${ab.staminaCost} ${statMeta.abbr} STA`}
                            </span>
                            <span
                              className={
                                momentum === 'fresh'
                                  ? 'text-emerald-300'
                                  : momentum === 'fatigued'
                                    ? 'text-rose-300'
                                    : 'text-slate-400'
                              }
                            >
                              {momentum === 'fresh'
                                ? 'Fresh +12%'
                                : momentum === 'fatigued'
                                  ? 'Fatigued -15%'
                                  : `${curStam}/${maxStam}`}
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  {/* Tactical Catch Breath Recovery Action */}
                  <button
                    type="button"
                    disabled={activeRun.status !== 'exploring'}
                    onClick={handleCatchBreath}
                    className="w-full min-h-[44px] rounded-xl border border-amber-400/40 bg-amber-500/10 hover:bg-amber-500/20 disabled:opacity-40 px-4 py-2 text-xs font-semibold text-amber-200 inline-flex items-center justify-center gap-2 transition-colors"
                  >
                    <Wind className="w-4 h-4" />
                    <span>
                      [5] Catch Breath &amp; Brace (0 STA · +35% All STA · -20% Incoming Dmg)
                    </span>
                  </button>
                </div>
              </div>
            ) : (
              /* ================================================
                 TILE CHALLENGES & 4 EXPLORATION ABILITIES
                 ================================================ */
              <div className="system-window rounded-2xl p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
                  <div>
                    <p className="text-xs font-mono text-sky-300">
                      Current Tile ({activeRun.playerPos.x + 1}, {activeRun.playerPos.y + 1}) ·{' '}
                      {clearedInTile}/{totalInTile} Challenges Cleared
                    </p>
                    <h2 className="font-display text-xl font-bold text-white mt-0.5">
                      {currentTile?.name ?? 'Dungeon Chamber'}
                    </h2>
                  </div>
                  <span
                    className={`text-xs font-mono font-semibold ${
                      canLeave
                        ? 'text-emerald-300'
                        : hasClearedAdjacent
                          ? 'text-sky-300'
                          : 'text-amber-300'
                    }`}
                  >
                    {canLeave
                      ? 'Tile Exit Unlocked'
                      : hasClearedAdjacent
                        ? 'Clear 1 to Advance · Backtrack Open'
                        : 'Clear 1 to Unlock Exit'}
                  </span>
                </div>

                {/* Tile Challenge Cards (1-4 per tile) */}
                <div className="space-y-2">
                  <p className="text-xs font-semibold text-slate-300">
                    Tile Challenges ({totalInTile})
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {currentTile?.challenges.map((ch) => {
                      const statMeta = STAT_LABELS[ch.focusStat];
                      const isSelected = selectedChallengeId === ch.id && !ch.cleared;
                      return (
                        <button
                          key={ch.id}
                          type="button"
                          disabled={ch.cleared || activeRun.status !== 'exploring'}
                          onClick={() => setSelectedChallengeId(ch.id)}
                          className={`text-left rounded-xl border p-3 space-y-1.5 transition-colors ${
                            ch.cleared
                              ? 'border-emerald-500/30 bg-emerald-950/15 opacity-60 cursor-default'
                              : isSelected
                                ? ch.type === 'combat'
                                  ? 'border-rose-400 bg-rose-500/15'
                                  : 'border-sky-400 bg-sky-500/15'
                                : 'border-slate-800 bg-slate-950/75 hover:border-sky-400/50'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <span className="text-sm font-semibold text-white leading-tight flex items-center gap-1.5">
                              {ch.cleared ? (
                                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                              ) : ch.type === 'combat' ? (
                                ch.monster?.isBoss ? (
                                  <Crown className="w-4 h-4 text-amber-300 shrink-0" />
                                ) : (
                                  <Swords className="w-4 h-4 text-rose-400 shrink-0" />
                                )
                              ) : (
                                <Compass className="w-4 h-4 text-sky-300 shrink-0" />
                              )}
                              {ch.title}
                            </span>
                            <span className="font-mono text-xs text-amber-300 font-semibold shrink-0 tabular-nums">
                              +{ch.goldReward}g
                            </span>
                          </div>

                          <p className="text-[11px] text-slate-400 leading-snug">
                            {ch.description}
                          </p>

                          <div className="flex items-center justify-between text-[11px] font-mono pt-0.5">
                            {ch.type === 'combat' && ch.monster ? (
                              <span className="text-rose-300">
                                Combat · {ch.monster.hp} HP · ATK {ch.monster.attack}
                              </span>
                            ) : (
                              <span className={statMeta.colorClass}>
                                Focus: {statMeta.abbr} ({statMeta.name})
                              </span>
                            )}
                            <span className="text-slate-400">
                              {ch.cleared ? 'Cleared' : isSelected ? 'Selected' : 'Select'}
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Action Panel for the Selected Challenge */}
                {selectedChallenge ? (
                  selectedChallenge.type === 'combat' && selectedChallenge.monster ? (
                    <div className="rounded-xl border border-rose-400/40 bg-rose-950/20 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="space-y-0.5">
                        <p className="text-xs font-mono text-rose-300">
                          {selectedChallenge.monster.isBoss ? 'Gate Boss Encounter' : 'Enemy Encounter'}
                        </p>
                        <p className="text-sm font-semibold text-white">
                          {selectedChallenge.monster.name} ({selectedChallenge.monster.hp} HP · ATK{' '}
                          {selectedChallenge.monster.attack})
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleEngageCombat(selectedChallenge.id)}
                        className="min-h-[46px] px-5 py-2.5 rounded-xl bg-rose-500 hover:bg-rose-400 text-slate-950 font-semibold text-sm inline-flex items-center justify-center gap-2 shrink-0"
                      >
                        <Swords className="w-4 h-4" />
                        Start Battle
                      </button>
                    </div>
                  ) : (
                    /* 4 Equipped Exploration Abilities (STR / AGI / VIT / END) */
                    <div className="space-y-2.5 pt-2 border-t border-slate-800">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="font-semibold text-white">
                          Use Exploration Ability on &ldquo;{selectedChallenge.title}&rdquo; (Keys 1–4)
                        </span>
                        <span
                          className={`font-mono font-semibold ${
                            STAT_LABELS[selectedChallenge.focusStat].colorClass
                          }`}
                        >
                          Best Stat: {STAT_LABELS[selectedChallenge.focusStat].abbr}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-400">
                        Each attempt consumes its matching attribute&apos;s stamina bar — even if it fails.
                      </p>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        {activeRun.equippedExplorationAbilities.map((ab, idx) => {
                          const statMeta = STAT_LABELS[ab.stat];
                          const statVal = activeRun.stats.effectiveStats[ab.stat];
                          const curStam = activeRun.playerStamina[ab.stat];
                          const maxStam = activeRun.playerMaxStamina[ab.stat];
                          const momentum = getAttributeStaminaState(curStam, maxStam);
                          const chancePct = Math.round(
                            estimateExplorationChance(activeRun, selectedChallenge, ab) * 100
                          );
                          const isMatch = ab.stat === selectedChallenge.focusStat;
                          const canAfford = curStam >= ab.staminaCost;

                          return (
                            <button
                              key={ab.id}
                              type="button"
                              disabled={!canAfford || activeRun.status !== 'exploring'}
                              onClick={() =>
                                handleUseExplorationAbility(selectedChallenge.id, ab.id)
                              }
                              className={`min-h-[84px] text-left rounded-xl border p-3 space-y-1 transition-colors disabled:opacity-40 ${
                                isMatch
                                  ? 'border-sky-400/70 bg-sky-500/12 hover:bg-sky-500/20'
                                  : 'border-slate-800 bg-slate-950/80 hover:border-sky-400/40'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-semibold text-sm text-white truncate">
                                  <span className="font-mono text-xs text-slate-400 mr-1.5">
                                    [{idx + 1}]
                                  </span>
                                  {ab.name}
                                </span>
                                <span
                                  className={`font-mono text-xs font-bold shrink-0 ${statMeta.colorClass}`}
                                >
                                  {statMeta.abbr} {statVal}
                                </span>
                              </div>
                              <p className="text-[11px] text-slate-300 leading-snug">
                                {summarizeExplorationAbility(ab)}
                              </p>
                              <div className="flex items-center justify-between text-[11px] font-mono tabular-nums pt-0.5">
                                <span className={canAfford ? statMeta.colorClass : 'text-rose-400'}>
                                  {canAfford
                                    ? `-${ab.staminaCost} ${statMeta.abbr} STA`
                                    : `Need ${ab.staminaCost} ${statMeta.abbr} STA`}
                                </span>
                                <span
                                  className={
                                    chancePct >= 70
                                      ? 'text-emerald-300 font-semibold'
                                      : chancePct >= 45
                                        ? 'text-amber-300 font-semibold'
                                        : 'text-rose-300 font-semibold'
                                  }
                                >
                                  {chancePct}%{isMatch ? ' · Match' : ''}
                                  {momentum === 'fresh'
                                    ? ' (+8%)'
                                    : momentum === 'fatigued'
                                      ? ' (-10%)'
                                      : ''}
                                </span>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )
                ) : (
                  <div className="rounded-xl border border-emerald-400/35 bg-emerald-950/20 p-4 text-xs text-emerald-200">
                    All challenges in {currentTile?.name} are cleared! Tap any highlighted adjacent
                    tile on the dungeon map to advance deeper into Gate {activeRun.depth}.
                  </div>
                )}

                {/* Chamber Recovery Option (when stamina is depleted) */}
                {activeRun.status === 'exploring' && (
                  <div className="pt-2 border-t border-slate-800/80 flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] text-slate-400">
                      Running low on stamina? Rest in the chamber at the cost of Gate miasma HP.
                    </span>
                    <button
                      type="button"
                      disabled={!anyStaminaUsed}
                      onClick={handleRestInChamber}
                      className="min-h-[38px] px-3.5 py-1.5 rounded-lg border border-amber-400/40 bg-amber-500/10 hover:bg-amber-500/20 disabled:opacity-35 text-amber-200 text-xs font-semibold inline-flex items-center gap-1.5"
                    >
                      <Wind className="w-3.5 h-3.5" />
                      Rest in Chamber (+35% All STA · -{miasmaRestCost} HP)
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* Combat & Exploration Log */}
            <div className="system-window rounded-2xl p-4 space-y-2">
              <h3 className="text-xs font-mono text-sky-300">System Dungeon Log</h3>
              <div className="space-y-1.5 max-h-44 overflow-y-auto pr-1 text-xs leading-relaxed">
                {activeRun.log.map((entry) => (
                  <p
                    key={entry.id}
                    className={
                      entry.tone === 'loot'
                        ? 'text-amber-300'
                        : entry.tone === 'enemy'
                          ? 'text-rose-300'
                          : entry.tone === 'heal'
                            ? 'text-emerald-300'
                            : entry.tone === 'player'
                              ? 'text-sky-200'
                              : 'text-slate-300'
                    }
                  >
                    {entry.text}
                  </p>
                ))}
              </div>
            </div>
          </aside>
        </div>
      </div>
    );
  }

  // =========================================================
  // DUNGEON HUB: GATES, 8-SLOT ABILITIES, GOLD STORE & GEAR
  // =========================================================
  const selectedTheme = getGateThemeForDepth(selectedDepth);
  const selectedSavedGate = savedGates[selectedDepth];
  const depthSet = new Set<number>();
  for (let d = 1; d <= maxUnlockedDepth; d += 1) {
    depthSet.add(d);
  }
  for (const key of Object.keys(savedGates)) {
    const n = Number(key);
    if (Number.isInteger(n) && n >= 1) depthSet.add(n);
  }
  const availableDepths = Array.from(depthSet).sort((a, b) => a - b);
  const ownedShopItems = DUNGEON_SHOP_ITEMS.filter(
    (item) => item.category !== 'consumable' && dungeon.ownedShopItemIds.includes(item.id)
  );

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left: Hunter Combat & Effective Stats Profile */}
      <aside className="lg:col-span-4 system-window system-corner rounded-2xl p-5 sm:p-6 space-y-5">
        <div className="flex items-center gap-4">
          <HunterAvatar
            avatar={profile.avatar}
            level={profile.level}
            username={profile.username}
            size="md"
          />
          <div className="min-w-0 space-y-0.5">
            <p className="text-xs font-mono text-sky-300">{hunterRank.title}</p>
            <h2 className="font-display text-xl font-bold text-white truncate">
              {profile.username}
            </h2>
            <p className="font-mono text-sm font-bold tabular-nums text-amber-300 inline-flex items-center gap-1.5 pt-1">
              <Coins className="w-4 h-4" />
              {dungeon.gold.toLocaleString()} Gold
            </p>
          </div>
        </div>

        {/* 4 Effective Exercise + Gear Stats & Attribute Stamina Caps */}
        <div className="pt-3 border-t border-slate-800 space-y-2">
          <div className="space-y-0.5">
            <p className="text-xs font-semibold text-slate-300">
              In-Game Stats &amp; Stamina Pools
            </p>
            <p className="text-[10px] font-mono text-slate-400">
              STR→ATK · AGI→Crit/Dodge · VIT→HP/DEF · END→All STA
            </p>
          </div>
          <div className="grid grid-cols-2 gap-2 text-xs font-mono tabular-nums">
            {STAT_ORDER.map((statKey) => {
              const eff = combatStats.effectiveStats[statKey];
              const bonus = combatStats.gearStatBonuses[statKey];
              const stamCap = combatStats.maxStamina[statKey];
              return (
                <div
                  key={statKey}
                  className="rounded-xl border border-slate-800 bg-slate-950/75 px-3 py-2 space-y-0.5"
                >
                  <div className="flex items-center justify-between">
                    <span className={`font-semibold ${STAT_LABELS[statKey].colorClass}`}>
                      {STAT_LABELS[statKey].abbr}
                    </span>
                    <span className="text-white font-bold">
                      {eff}
                      {bonus > 0 && (
                        <span className="text-sky-400 text-[10px] font-normal ml-1">
                          (+{bonus})
                        </span>
                      )}
                    </span>
                  </div>
                  <p className="text-[10px] text-slate-400">{stamCap} {STAT_LABELS[statKey].abbr} STA</p>
                </div>
              );
            })}
          </div>
        </div>

        {/* Derived Combat Attributes */}
        <div className="grid grid-cols-2 gap-2.5 pt-3 border-t border-slate-800 text-xs">
          <div className="rounded-xl border border-slate-800 bg-slate-950/75 px-3 py-2 flex items-center justify-between">
            <span className="text-slate-400">Max HP</span>
            <span className="font-mono font-bold tabular-nums text-rose-300">
              {combatStats.maxHp}
            </span>
          </div>
          <div className="rounded-xl border border-slate-800 bg-slate-950/75 px-3 py-2 flex items-center justify-between">
            <span className="text-slate-400">Crit / Dodge</span>
            <span className="font-mono font-bold tabular-nums text-sky-300">
              {Math.round(combatStats.critChance * 100)}% / {Math.round(combatStats.dodgeChance * 100)}%
            </span>
          </div>
          <div className="rounded-xl border border-slate-800 bg-slate-950/75 px-3 py-2 flex items-center justify-between">
            <span className="text-slate-400">Attack</span>
            <span className="font-mono font-bold tabular-nums text-white">
              {combatStats.attack}
            </span>
          </div>
          <div className="rounded-xl border border-slate-800 bg-slate-950/75 px-3 py-2 flex items-center justify-between">
            <span className="text-slate-400">Defense</span>
            <span className="font-mono font-bold tabular-nums text-white">
              {combatStats.defense}
            </span>
          </div>
        </div>

        {/* Active Equipped Gear Summary */}
        <div className="pt-3 border-t border-slate-800 space-y-2 text-xs">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-slate-300">Active Gear</span>
            <button
              type="button"
              onClick={onOpenArmory}
              className="text-sky-300 hover:text-sky-200 font-medium"
            >
              Change Quest Gear
            </button>
          </div>
          <div className="space-y-1.5 text-slate-300">
            <p className="flex justify-between gap-2">
              <span className="text-slate-500">Weapon</span>
              <span className="font-medium text-right truncate">{combatStats.activeWeaponName}</span>
            </p>
            <p className="flex justify-between gap-2">
              <span className="text-slate-500">Armor</span>
              <span className="font-medium text-right truncate">{combatStats.activeArmorName}</span>
            </p>
            <p className="flex justify-between gap-2">
              <span className="text-slate-500">Cloak</span>
              <span className="font-medium text-right truncate">{combatStats.activeCloakName}</span>
            </p>
            <p className="flex justify-between gap-2">
              <span className="text-slate-500">Accessory</span>
              <span className="font-medium text-right truncate">
                {combatStats.activeAccessoryName}
              </span>
            </p>
          </div>
        </div>

        {/* Consumable Pouch */}
        <div className="grid grid-cols-3 gap-2 pt-3 border-t border-slate-800 text-center text-xs font-mono tabular-nums">
          <div>
            <p className="text-base font-bold text-rose-300">{dungeon.healthPotions}</p>
            <p className="text-[11px] font-sans text-slate-400">HP Potions</p>
          </div>
          <div>
            <p className="text-base font-bold text-rose-200">{dungeon.greaterHealthPotions}</p>
            <p className="text-[11px] font-sans text-slate-400">Elixirs</p>
          </div>
          <div>
            <p className="text-base font-bold text-sky-300">{dungeon.staminaPotions}</p>
            <p className="text-[11px] font-sans text-slate-400">Stamina</p>
          </div>
        </div>
      </aside>

      {/* Right: Gate Portal Selector, 8-Slot Ability Loadout, Gold Store & Gear Bag */}
      <section className="lg:col-span-8 system-window system-corner rounded-2xl p-5 sm:p-6 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-4">
          <div>
            <p className="text-xs font-mono text-sky-300">
              Highest Gate Cleared: {dungeon.highestGateCleared} · Monsters Slain:{' '}
              {dungeon.totalMonstersSlain}
            </p>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-white mt-0.5">
              Dungeon Gates
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-slate-900 border border-slate-800">
            {(
              [
                ['gates', 'Enter Gate', Swords],
                ['abilities', 'Abilities (8)', Sparkles],
                ['store', 'Gold Store', ShoppingBag],
                ['loadout', 'Gear Bag', Package],
              ] as const
            ).map(([id, label, Icon]) => (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setHubTab(id);
                  setHubNotice('');
                }}
                className={`min-h-[38px] px-3 py-1.5 rounded-md text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap transition-colors ${
                  hubTab === id
                    ? 'bg-sky-500 text-slate-950 font-semibold'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {label}
              </button>
            ))}
          </div>
        </div>

        {hubNotice && (
          <div className="rounded-xl border border-sky-400/35 bg-sky-500/10 px-4 py-2.5 text-xs text-sky-100">
            {hubNotice}
          </div>
        )}

        {/* TAB 1: GATE SELECTOR (SAVED PER-USER GATES & RE-ENTRY) */}
        {hubTab === 'gates' && (
          <div className="space-y-5">
            <div className="rounded-xl border border-sky-400/30 bg-slate-950/75 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <p className="text-xs font-mono text-sky-300">
                  Gate {selectedDepth} · {selectedSavedGate?.gateRank ?? selectedTheme.rank}-Rank Realm
                  {selectedSavedGate?.cleared
                    ? ` · Cleared ×${selectedSavedGate.clearCount}`
                    : selectedSavedGate?.activeRun
                      ? ' · Run In Progress'
                      : selectedSavedGate
                        ? ' · Saved Layout'
                        : ' · Unexplored Gate'}
                </p>
                <h2 className="font-display text-xl font-bold text-white">
                  {selectedSavedGate?.realmName ?? selectedTheme.realmName}
                </h2>
                <p className="text-xs text-slate-400">
                  Boss:{' '}
                  <span className="text-slate-200 font-medium">
                    {selectedSavedGate?.bossName ?? selectedTheme.boss.name}
                  </span>
                  {selectedSavedGate
                    ? ` · ${selectedSavedGate.tileCount} tiles saved`
                    : ' · Randomly generated & saved upon entry'}
                  {selectedSavedGate && selectedSavedGate.bestTurns > 0
                    ? ` · Best ${selectedSavedGate.bestTurns} turns`
                    : ''}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {selectedSavedGate?.activeRun ? (
                  <>
                    <button
                      type="button"
                      disabled={enteringGate || busy}
                      onClick={() => void startGateRun(selectedDepth, 'resume')}
                      className="min-h-[46px] px-5 py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 disabled:opacity-50 text-slate-950 font-semibold text-sm inline-flex items-center justify-center gap-2 whitespace-nowrap transition-colors"
                    >
                      <Swords className="w-4 h-4" />
                      Resume Gate {selectedDepth}
                    </button>
                    <button
                      type="button"
                      disabled={enteringGate || busy}
                      onClick={() => void startGateRun(selectedDepth, 'restart')}
                      className="min-h-[46px] px-4 py-2.5 rounded-xl border border-slate-700 hover:border-sky-400/50 disabled:opacity-50 text-slate-200 font-semibold text-xs inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      Restart
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    disabled={enteringGate || busy}
                    onClick={() => void startGateRun(selectedDepth, 'enter')}
                    className="min-h-[46px] px-6 py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 disabled:opacity-50 text-slate-950 font-semibold text-sm inline-flex items-center justify-center gap-2 whitespace-nowrap transition-colors"
                  >
                    <Swords className="w-4 h-4" />
                    {enteringGate
                      ? 'Opening Gate...'
                      : selectedSavedGate
                        ? `Re-Enter Gate ${selectedDepth}`
                        : `Enter Gate ${selectedDepth}`}
                  </button>
                )}
              </div>
            </div>

            {/* Active 4+4 Equipped Abilities Snapshot */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="rounded-xl border border-slate-800 bg-slate-950/65 p-3.5 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-200">
                    Equipped Exploration (4)
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setAbilityCategoryTab('exploration');
                      setHubTab('abilities');
                    }}
                    className="text-sky-300 hover:text-sky-200 font-medium"
                  >
                    Edit
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-1.5 text-xs">
                  {equippedExploration.map((ab) => (
                    <div
                      key={ab.id}
                      className="rounded-lg border border-slate-800/90 bg-slate-900/60 px-2.5 py-1.5"
                    >
                      <div className="flex items-center justify-between gap-1 font-mono text-[10px]">
                        <span className={`font-bold ${STAT_LABELS[ab.stat].colorClass}`}>
                          {STAT_LABELS[ab.stat].abbr}
                        </span>
                        <span className="text-slate-400">-{ab.staminaCost} STA</span>
                      </div>
                      <p className="text-slate-200 font-medium truncate">{ab.name}</p>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-xl border border-slate-800 bg-slate-950/65 p-3.5 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-200">Equipped Combat (4)</span>
                  <button
                    type="button"
                    onClick={() => {
                      setAbilityCategoryTab('combat');
                      setHubTab('abilities');
                    }}
                    className="text-sky-300 hover:text-sky-200 font-medium"
                  >
                    Edit
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-1.5 text-xs">
                  {equippedCombat.map((ab) => (
                    <div
                      key={ab.id}
                      className="rounded-lg border border-slate-800/90 bg-slate-900/60 px-2.5 py-1.5"
                    >
                      <div className="flex items-center justify-between gap-1 font-mono text-[10px]">
                        <span className={`font-bold ${STAT_LABELS[ab.stat].colorClass}`}>
                          {STAT_LABELS[ab.stat].abbr}
                        </span>
                        <span className="text-slate-400">-{ab.staminaCost} STA</span>
                      </div>
                      <p className="text-slate-200 font-medium truncate">{ab.name}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Gate Depth Selector (Saved & Unlocked Gates) */}
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-slate-300">
                  Saved &amp; Unlocked Gates (Re-enter any cleared Gate)
                </span>
                <span className="text-slate-400">
                  Clear Gate {maxUnlockedDepth} to unlock Gate {maxUnlockedDepth + 1}
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 gap-2.5">
                {availableDepths.map((d) => {
                  const theme = getGateThemeForDepth(d);
                  const saved = savedGates[d];
                  const cleared = Boolean(saved?.cleared || d <= dungeon.highestGateCleared);
                  const hasInProgress = Boolean(saved?.activeRun);
                  const active = d === selectedDepth;
                  return (
                    <button
                      key={d}
                      type="button"
                      onClick={() => setSelectedDepth(d)}
                      className={`min-h-[68px] rounded-xl border p-2.5 flex flex-col items-center justify-center gap-0.5 transition-colors ${
                        active
                          ? 'border-sky-400 bg-sky-500/20 text-white'
                          : hasInProgress
                            ? 'border-amber-400/50 bg-amber-500/10 text-amber-100 hover:border-amber-300'
                            : cleared
                              ? 'border-emerald-400/35 bg-emerald-500/10 text-emerald-100 hover:border-emerald-400/60'
                              : 'border-slate-800 bg-slate-950/70 text-slate-300 hover:border-sky-400/40'
                      }`}
                    >
                      <span className="font-mono text-sm font-bold tabular-nums">Gate {d}</span>
                      <span className="text-[11px] font-mono text-slate-400">
                        {saved?.gateRank ?? theme.rank}-Rank
                      </span>
                      <span
                        className={`text-[10px] font-mono ${
                          hasInProgress
                            ? 'text-amber-300'
                            : cleared
                              ? 'text-emerald-300'
                              : saved
                                ? 'text-sky-300'
                                : 'text-slate-500'
                        }`}
                      >
                        {hasInProgress
                          ? 'In Progress'
                          : cleared
                            ? saved && saved.clearCount > 0
                              ? `Cleared ×${saved.clearCount}`
                              : 'Cleared'
                            : saved
                              ? 'Saved Map'
                              : 'New'}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: 8-SLOT ABILITY LOADOUT (4 EXPLORATION + 4 COMBAT) */}
        {hubTab === 'abilities' && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs text-slate-300">
                Equip <span className="text-white font-semibold">4 Exploration</span> and{' '}
                <span className="text-white font-semibold">4 Combat</span> abilities (1 per stat).
                Level up through exercises to unlock stronger tiers.
              </p>

              <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-900 border border-slate-800">
                <button
                  type="button"
                  onClick={() => setAbilityCategoryTab('exploration')}
                  className={`min-h-[34px] px-3 py-1 rounded-md text-xs font-medium transition-colors ${
                    abilityCategoryTab === 'exploration'
                      ? 'bg-sky-500 text-slate-950 font-semibold'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  Exploration (4)
                </button>
                <button
                  type="button"
                  onClick={() => setAbilityCategoryTab('combat')}
                  className={`min-h-[34px] px-3 py-1 rounded-md text-xs font-medium transition-colors ${
                    abilityCategoryTab === 'combat'
                      ? 'bg-sky-500 text-slate-950 font-semibold'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  Combat (4)
                </button>
              </div>
            </div>

            <div className="space-y-4">
              {STAT_ORDER.map((statKey) => {
                const statMeta = STAT_LABELS[statKey];
                const list = (
                  abilityCategoryTab === 'exploration' ? EXPLORATION_ABILITIES : COMBAT_ABILITIES
                ).filter((ab) => ab.stat === statKey);
                const activeIds =
                  abilityCategoryTab === 'exploration'
                    ? equippedExploration.map((a) => a.id)
                    : equippedCombat.map((a) => a.id);

                return (
                  <div key={statKey} className="space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className={`font-mono font-bold ${statMeta.colorClass}`}>
                        {statMeta.abbr} · {statMeta.name} Slot
                      </span>
                      <span className="font-mono text-slate-400 tabular-nums">
                        Effective {statMeta.abbr}: {combatStats.effectiveStats[statKey]}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                      {list.map((ab) => {
                        const unlocked = profile.level >= ab.unlockLevel;
                        const isEquipped = activeIds.includes(ab.id);

                        return (
                          <div
                            key={ab.id}
                            className={`rounded-xl border p-3.5 flex flex-col justify-between gap-3 ${
                              isEquipped
                                ? 'border-sky-400 bg-sky-500/15'
                                : unlocked
                                  ? 'border-slate-800 bg-slate-950/75'
                                  : 'border-slate-800/60 bg-slate-950/40 opacity-70'
                            }`}
                          >
                            <div className="space-y-1">
                              <div className="flex items-center justify-between gap-2">
                                <h3 className="text-sm font-semibold text-white">{ab.name}</h3>
                                <span className="text-[11px] font-mono text-slate-400">
                                  Lv.{ab.unlockLevel}
                                </span>
                              </div>
                              <p className="text-[11px] text-slate-400 leading-relaxed">
                                {ab.description}
                              </p>
                              <p className="text-[11px] font-mono text-sky-300 pt-0.5">
                                {ab.category === 'exploration'
                                  ? summarizeExplorationAbility(ab)
                                  : summarizeCombatAbility(ab)}
                                {' · -'}
                                {ab.staminaCost} {statMeta.abbr} STA
                              </p>
                            </div>

                            <button
                              type="button"
                              disabled={busy || !unlocked || isEquipped}
                              onClick={() => void handleEquipAbility(ab.id)}
                              className={`w-full min-h-[38px] rounded-lg text-xs font-semibold transition-colors ${
                                isEquipped
                                  ? 'border border-sky-400/50 bg-sky-500/20 text-sky-200 cursor-default'
                                  : unlocked
                                    ? 'bg-sky-500 hover:bg-sky-400 text-slate-950'
                                    : 'border border-slate-800 bg-slate-900/70 text-slate-500 cursor-not-allowed'
                              }`}
                            >
                              {isEquipped
                                ? 'Equipped'
                                : unlocked
                                  ? 'Equip'
                                  : `Unlock at Lv.${ab.unlockLevel}`}
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* TAB 3: IN-GAME GOLD STORE */}
        {hubTab === 'store' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>Spend Dungeon Gold on potions and gear that boosts your Gate stats.</span>
              <span className="font-mono font-bold text-amber-300 tabular-nums">
                {dungeon.gold.toLocaleString()} Gold
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {DUNGEON_SHOP_ITEMS.map((item) => {
                const owned =
                  item.category !== 'consumable' && dungeon.ownedShopItemIds.includes(item.id);
                const canAfford = dungeon.gold >= item.cost;
                const statEntries = getStatBonusEntries(item.statBonus);

                return (
                  <div
                    key={item.id}
                    className="rounded-xl border border-slate-800 bg-slate-950/75 p-4 flex flex-col justify-between gap-3"
                  >
                    <div className="space-y-1">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="text-[11px] font-mono text-sky-300 capitalize">
                            {item.category}
                          </p>
                          <h3 className="text-sm font-semibold text-white">{item.name}</h3>
                        </div>
                        <span className="font-mono text-xs font-bold text-amber-300 tabular-nums shrink-0">
                          {item.cost}g
                        </span>
                      </div>
                      <p className="text-xs text-slate-400 leading-relaxed">{item.description}</p>
                      {statEntries.length > 0 && (
                        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 pt-0.5 text-[11px] font-mono tabular-nums">
                          {statEntries.map(({ key, value }) => (
                            <span key={key} className={`font-semibold ${STAT_LABELS[key].colorClass}`}>
                              +{value} {STAT_LABELS[key].abbr}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>

                    <button
                      type="button"
                      disabled={busy || owned || !canAfford}
                      onClick={() => void handleBuyItem(item.id)}
                      className={`w-full min-h-[40px] rounded-lg text-xs font-semibold transition-colors ${
                        owned
                          ? 'border border-emerald-400/35 bg-emerald-500/10 text-emerald-300 cursor-default'
                          : canAfford
                            ? 'bg-sky-500 hover:bg-sky-400 text-slate-950'
                            : 'border border-slate-800 bg-slate-900/80 text-slate-500 cursor-not-allowed'
                      }`}
                    >
                      {owned ? 'Owned' : canAfford ? `Buy for ${item.cost}g` : 'Not Enough Gold'}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* TAB 4: GEAR BAG */}
        {hubTab === 'loadout' && (
          <div className="space-y-5">
            <div className="rounded-xl border border-sky-400/30 bg-slate-950/75 p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-0.5">
                <p className="text-sm font-semibold text-white">Exercise Quest Weapons &amp; Armor</p>
                <p className="text-xs text-slate-400">
                  Complete daily workouts and special quests to unlock high-tier gear whose STR,
                  AGI, VIT, and END bonuses scale directly 1:1 into your attributes, combat stats,
                  and stamina pools.
                </p>
              </div>
              <button
                type="button"
                onClick={onOpenArmory}
                className="min-h-[40px] px-4 py-2 rounded-lg border border-sky-400/50 bg-sky-500/15 hover:bg-sky-500/25 text-sky-200 text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <Shield className="w-3.5 h-3.5" />
                Open Quest Armory
              </button>
            </div>

            <div className="space-y-2.5">
              <h3 className="text-xs font-semibold text-slate-300">Owned Store Equipment</h3>
              {ownedShopItems.length === 0 ? (
                <p className="text-xs text-slate-400 rounded-xl border border-slate-800 bg-slate-950/60 p-4">
                  No store equipment purchased yet. Earn Gold inside Gates and visit the Gold Store.
                </p>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {ownedShopItems.map((item) => {
                    const isEquipped =
                      dungeon.equippedShopWeaponId === item.id ||
                      dungeon.equippedShopArmorId === item.id ||
                      dungeon.equippedAccessoryId === item.id;
                    const statEntries = getStatBonusEntries(item.statBonus);

                    return (
                      <div
                        key={item.id}
                        className="rounded-xl border border-slate-800 bg-slate-950/75 p-4 flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0 space-y-0.5">
                          <p className="text-[11px] font-mono text-sky-300 capitalize">
                            {item.category}
                          </p>
                          <p className="text-sm font-semibold text-white truncate">{item.name}</p>
                          {statEntries.length > 0 && (
                            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] font-mono tabular-nums">
                              {statEntries.map(({ key, value }) => (
                                <span
                                  key={key}
                                  className={`font-semibold ${STAT_LABELS[key].colorClass}`}
                                >
                                  +{value} {STAT_LABELS[key].abbr}
                                </span>
                              ))}
                            </div>
                          )}
                        </div>
                        <button
                          type="button"
                          disabled={busy || isEquipped}
                          onClick={() => void handleEquipShop(item.id)}
                          className={`min-h-[38px] px-3.5 rounded-lg text-xs font-semibold shrink-0 ${
                            isEquipped
                              ? 'border border-sky-400/40 bg-sky-500/15 text-sky-200 cursor-default'
                              : 'bg-sky-500 hover:bg-sky-400 text-slate-950'
                          }`}
                        >
                          {isEquipped ? 'Equipped' : 'Equip'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}
      </section>
    </div>
  );
};
