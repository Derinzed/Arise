import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Coins,
  Crown,
  Droplets,
  FlaskConical,
  Heart,
  Package,
  Shield,
  ShoppingBag,
  Skull,
  Sparkles,
  Swords,
  Trophy,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import { DUNGEON_SHOP_ITEMS, getGateThemeForDepth } from '../data/config/dungeon';
import { getRankForLevel } from '../data/config/progression';
import { playDungeonSound } from '../lib/dungeonAudio';
import {
  applyDungeonRunOutcome,
  computePlayerCombatStats,
  type DungeonRunState,
  equipOwnedShopItem,
  generateDungeonRun,
  getNormalizedDungeonProgress,
  performGuardTurn,
  performPowerStrike,
  POWER_STRIKE_STAMINA_COST,
  purchaseDungeonShopItem,
  stepPlayerMoveOrAttack,
  useDungeonPotion,
} from '../lib/dungeonEngine';
import type { DungeonProgress, HunterProfile } from '../types/arise';
import { HunterAvatar } from './HunterAvatar';

interface Props {
  profile: HunterProfile;
  busy: boolean;
  onSaveDungeonProgress: (next: DungeonProgress, toastMessage?: string) => Promise<void>;
  onOpenArmory: () => void;
}

type HubTab = 'gates' | 'store' | 'loadout';

export const DungeonView: React.FC<Props> = ({
  profile,
  busy,
  onSaveDungeonProgress,
  onOpenArmory,
}) => {
  const dungeon = useMemo(() => getNormalizedDungeonProgress(profile), [profile]);
  const combatStats = useMemo(() => computePlayerCombatStats(profile), [profile]);
  const hunterRank = getRankForLevel(profile.level);

  const [hubTab, setHubTab] = useState<HubTab>('gates');
  const [selectedDepth, setSelectedDepth] = useState<number>(() =>
    Math.max(1, dungeon.highestGateCleared + 1)
  );
  const [activeRun, setActiveRun] = useState<DungeonRunState | null>(null);
  const [muted, setMuted] = useState(false);
  const [storeNotice, setStoreNotice] = useState('');
  const committedRunRef = useRef(false);

  const maxUnlockedDepth = dungeon.highestGateCleared + 1;

  // Keep selectedDepth clamped if profile updates
  useEffect(() => {
    setSelectedDepth((prev) => Math.min(Math.max(1, prev), maxUnlockedDepth));
  }, [maxUnlockedDepth]);

  // Persist run outcome to Firestore exactly once when a run reaches victory or defeat
  useEffect(() => {
    if (!activeRun || activeRun.status === 'exploring') return;
    if (committedRunRef.current) return;
    committedRunRef.current = true;

    const nextProgress = applyDungeonRunOutcome(dungeon, activeRun);
    const earned =
      activeRun.status === 'victory'
        ? activeRun.goldCollected
        : Math.floor(activeRun.goldCollected * 0.5);

    const msg =
      activeRun.status === 'victory'
        ? `Gate ${activeRun.depth} cleared! +${earned} Gold saved.`
        : `Recalled from Gate ${activeRun.depth}. Recovered +${earned} Gold.`;

    void onSaveDungeonProgress(nextProgress, msg);
  }, [activeRun, dungeon, onSaveDungeonProgress]);

  const startGateRun = useCallback(
    (depthToRun: number) => {
      committedRunRef.current = false;
      const run = generateDungeonRun(profile, depthToRun);
      setActiveRun(run);
      playDungeonSound('step', muted);
    },
    [profile, muted]
  );

  const playEvents = useCallback(
    (
      events: Array<
        'step' | 'hit' | 'crit' | 'hurt' | 'gold' | 'potion' | 'guard' | 'victory' | 'defeat'
      >
    ) => {
      const priority: typeof events = [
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

  const handleMove = useCallback(
    (dx: number, dy: number) => {
      setActiveRun((prev) => {
        if (!prev || prev.status !== 'exploring') return prev;
        const result = stepPlayerMoveOrAttack(prev, dx, dy);
        playEvents(result.events);
        return result.state;
      });
    },
    [playEvents]
  );

  const handlePowerStrike = useCallback(() => {
    setActiveRun((prev) => {
      if (!prev || prev.status !== 'exploring') return prev;
      const result = performPowerStrike(prev);
      playEvents(result.events);
      return result.state;
    });
  }, [playEvents]);

  const handleGuard = useCallback(() => {
    setActiveRun((prev) => {
      if (!prev || prev.status !== 'exploring') return prev;
      const result = performGuardTurn(prev);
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

  const handleRetreat = useCallback(async () => {
    if (!activeRun) return;
    if (activeRun.status === 'exploring' && !committedRunRef.current) {
      committedRunRef.current = true;
      const keptGold = Math.floor(activeRun.goldCollected * 0.5);
      const nextProgress: DungeonProgress = {
        ...dungeon,
        gold: Math.min(100_000_000, dungeon.gold + keptGold),
        totalMonstersSlain: dungeon.totalMonstersSlain + activeRun.monstersSlain,
        totalRuns: dungeon.totalRuns + 1,
        healthPotions: activeRun.healthPotions,
        greaterHealthPotions: activeRun.greaterHealthPotions,
        staminaPotions: activeRun.staminaPotions,
      };
      await onSaveDungeonProgress(
        nextProgress,
        keptGold > 0 ? `Retreated safely with +${keptGold} Gold.` : 'Retreated from the Gate.'
      );
    }
    setActiveRun(null);
  }, [activeRun, dungeon, onSaveDungeonProgress]);

  // Keyboard controls while actively exploring a Gate
  useEffect(() => {
    if (!activeRun || activeRun.status !== 'exploring') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement
      ) {
        return;
      }
      if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') {
        e.preventDefault();
        handleMove(0, -1);
      } else if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') {
        e.preventDefault();
        handleMove(0, 1);
      } else if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
        e.preventDefault();
        handleMove(-1, 0);
      } else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
        e.preventDefault();
        handleMove(1, 0);
      } else if (e.key === ' ') {
        e.preventDefault();
        handlePowerStrike();
      } else if (e.key === 'g' || e.key === 'G') {
        e.preventDefault();
        handleGuard();
      } else if (e.key === '1') {
        e.preventDefault();
        handlePotion('health');
      } else if (e.key === '2') {
        e.preventDefault();
        handlePotion('stamina');
      } else if (e.key === '3') {
        e.preventDefault();
        handlePotion('greater_health');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeRun, handleMove, handlePowerStrike, handleGuard, handlePotion]);

  const handleTileTap = (tx: number, ty: number) => {
    if (!activeRun || activeRun.status !== 'exploring') return;
    const dx = tx - activeRun.playerPos.x;
    const dy = ty - activeRun.playerPos.y;
    if (dx === 0 && dy === 0) {
      handleGuard();
      return;
    }
    if (Math.abs(dx) + Math.abs(dy) === 1) {
      handleMove(dx, dy);
      return;
    }
    // Step 1 tile toward the tapped tile along the dominant axis
    if (Math.abs(dx) >= Math.abs(dy)) {
      handleMove(Math.sign(dx), 0);
    } else {
      handleMove(0, Math.sign(dy));
    }
  };

  const handleBuyItem = async (itemId: string) => {
    setStoreNotice('');
    const result = purchaseDungeonShopItem(dungeon, itemId);
    if ('error' in result) {
      setStoreNotice(result.error);
      return;
    }
    playDungeonSound('shop', muted);
    await onSaveDungeonProgress(result.next, result.message);
    setStoreNotice(result.message);
  };

  const handleEquipShop = async (itemId: string) => {
    setStoreNotice('');
    const next = equipOwnedShopItem(dungeon, itemId);
    playDungeonSound('shop', muted);
    await onSaveDungeonProgress(next, 'Store equipment updated.');
  };

  // =========================================================
  // ACTIVE ROGUELIKE DUNGEON RUN VIEW
  // =========================================================
  if (activeRun) {
    const hpPct = Math.max(0, Math.min(100, Math.round((activeRun.playerHp / activeRun.playerMaxHp) * 100)));
    const staPct = Math.max(
      0,
      Math.min(100, Math.round((activeRun.playerStamina / activeRun.playerMaxStamina) * 100))
    );
    const adjacentMonsters = activeRun.monsters.filter(
      (m) => Math.abs(m.x - activeRun.playerPos.x) + Math.abs(m.y - activeRun.playerPos.y) === 1
    );
    const boss = activeRun.monsters.find((m) => m.isBoss);
    const canPowerStrike =
      activeRun.status === 'exploring' &&
      activeRun.playerStamina >= POWER_STRIKE_STAMINA_COST &&
      adjacentMonsters.length > 0;

    return (
      <div className="space-y-5">
        {/* Compact Dungeon HUD Header */}
        <div className="system-window system-corner rounded-2xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-0.5">
            <p className="text-xs font-mono text-sky-300">
              Gate {activeRun.depth} · {activeRun.gateRank}-Rank · {activeRun.realmName}
            </p>
            <h1 className="font-display text-lg sm:text-xl font-bold text-white">
              {profile.username} <span className="text-sky-300 font-mono text-sm">Lv.{profile.level}</span>
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-4 text-xs font-mono tabular-nums">
            <span className="inline-flex items-center gap-1.5 text-amber-300 font-semibold">
              <Coins className="w-4 h-4" />
              +{activeRun.goldCollected}g
            </span>
            <span className="inline-flex items-center gap-1.5 text-slate-300">
              <Skull className="w-4 h-4 text-rose-400" />
              {activeRun.monstersSlain} Slain
            </span>
            <span className="text-slate-400">
              {activeRun.portalUnlocked ? 'Portal Open' : boss ? `Boss: ${boss.name}` : 'Exploring'}
            </span>
            <button
              type="button"
              aria-label={muted ? 'Unmute dungeon audio' : 'Mute dungeon audio'}
              onClick={() => setMuted((m) => !m)}
              className="min-h-[40px] min-w-[40px] rounded-lg border border-slate-700 hover:border-sky-400/50 text-slate-300 flex items-center justify-center"
            >
              {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleRetreat()}
              className="min-h-[40px] px-3.5 py-1.5 rounded-lg border border-slate-700 hover:border-rose-400/50 text-slate-300 hover:text-rose-200 text-xs font-sans font-medium"
            >
              Retreat
            </button>
          </div>
        </div>

        {/* Main 2-Column Dungeon Arena */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Left: Interactive 2D Procedural Grid */}
          <section className="lg:col-span-7 system-window rounded-2xl p-3 sm:p-5 space-y-4">
            {/* HP & Stamina Meters */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <div className="flex items-center justify-between text-xs font-mono tabular-nums">
                  <span className="text-rose-300 inline-flex items-center gap-1">
                    <Heart className="w-3.5 h-3.5" />
                    HP
                  </span>
                  <span className="text-white">
                    {activeRun.playerHp} / {activeRun.playerMaxHp}
                  </span>
                </div>
                <div className="h-2 w-full rounded-full bg-slate-800 overflow-hidden">
                  <div
                    className="h-full bg-rose-500 transition-all duration-200"
                    style={{ width: `${hpPct}%` }}
                  />
                </div>
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between text-xs font-mono tabular-nums">
                  <span className="text-sky-300 inline-flex items-center gap-1">
                    <Zap className="w-3.5 h-3.5" />
                    Stamina
                  </span>
                  <span className="text-white">
                    {activeRun.playerStamina} / {activeRun.playerMaxStamina}
                  </span>
                </div>
                <div className="h-2 w-full rounded-full bg-slate-800 overflow-hidden">
                  <div
                    className="h-full bg-sky-400 transition-all duration-200"
                    style={{ width: `${staPct}%` }}
                  />
                </div>
              </div>
            </div>

            {/* 13x11 Procedural Grid */}
            <div className="relative rounded-xl border border-sky-400/25 bg-[#040812] p-1.5 sm:p-2 select-none">
              <div
                className="grid gap-[2px] sm:gap-1"
                style={{ gridTemplateColumns: `repeat(${activeRun.width}, minmax(0, 1fr))` }}
              >
                {activeRun.tiles.map((row, y) =>
                  row.map((tile, x) => {
                    const vis = activeRun.visibility[y][x];
                    const isPlayer = activeRun.playerPos.x === x && activeRun.playerPos.y === y;
                    const monster =
                      vis === 'visible'
                        ? activeRun.monsters.find((m) => m.x === x && m.y === y)
                        : undefined;
                    const pickup =
                      vis !== 'unexplored'
                        ? activeRun.pickups.find((p) => !p.opened && p.x === x && p.y === y)
                        : undefined;
                    const isAdjacent =
                      Math.abs(x - activeRun.playerPos.x) + Math.abs(y - activeRun.playerPos.y) === 1;

                    let bgStyle: React.CSSProperties = { backgroundColor: '#03060E' };
                    if (vis !== 'unexplored') {
                      if (tile === 'wall') {
                        bgStyle = {
                          backgroundColor: vis === 'visible' ? activeRun.wallHex : '#0D1526',
                        };
                      } else if (tile === 'portal') {
                        bgStyle = {
                          backgroundColor: activeRun.portalUnlocked ? '#0C3459' : '#1E1438',
                        };
                      } else {
                        bgStyle = {
                          backgroundColor: vis === 'visible' ? activeRun.floorHex : '#070D1B',
                        };
                      }
                    }

                    return (
                      <button
                        key={`${x}_${y}`}
                        type="button"
                        disabled={activeRun.status !== 'exploring'}
                        onClick={() => handleTileTap(x, y)}
                        aria-label={
                          isPlayer
                            ? 'Player position'
                            : monster
                              ? `${monster.name} (${monster.hp}/${monster.maxHp} HP)`
                              : pickup
                                ? pickup.kind === 'chest'
                                  ? 'Gold chest'
                                  : 'Mana fountain'
                                : tile === 'portal'
                                  ? 'Exit gate portal'
                                  : `Tile ${x}, ${y}`
                        }
                        style={bgStyle}
                        className={`aspect-square rounded-[4px] sm:rounded-md relative flex items-center justify-center transition-transform duration-150 ${
                          isAdjacent && tile !== 'wall' && activeRun.status === 'exploring'
                            ? 'ring-1 ring-sky-400/35 hover:ring-sky-300 cursor-pointer'
                            : 'cursor-default'
                        } ${monster?.charging ? 'ring-2 ring-amber-400' : ''}`}
                      >
                        {/* Exit Portal */}
                        {tile === 'portal' && vis !== 'unexplored' && !isPlayer && !monster && (
                          <span
                            className={`w-3/4 h-3/4 rounded-full border-2 flex items-center justify-center text-[9px] font-mono font-bold ${
                              activeRun.portalUnlocked
                                ? 'border-sky-300 bg-sky-400/25 text-sky-100'
                                : 'border-violet-400/50 bg-violet-950/60 text-violet-300'
                            }`}
                          >
                            G
                          </span>
                        )}

                        {/* Gold Chest / Mana Shrine */}
                        {pickup && !isPlayer && !monster && (
                          <span
                            className={`flex items-center justify-center ${
                              pickup.kind === 'chest' ? 'text-amber-300' : 'text-cyan-300'
                            }`}
                          >
                            {pickup.kind === 'chest' ? (
                              <Coins className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                            ) : (
                              <Droplets className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                            )}
                          </span>
                        )}

                        {/* Monster / Boss Token */}
                        {monster && (
                          <div className="w-full h-full flex flex-col items-center justify-center p-0.5">
                            <span
                              className={`font-mono text-[10px] sm:text-xs font-bold leading-none ${
                                monster.isBoss ? 'text-amber-300' : 'text-rose-300'
                              }`}
                            >
                              {monster.isBoss ? (
                                <Crown className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                              ) : (
                                monster.glyph
                              )}
                            </span>
                            <div className="w-4/5 h-1 rounded-full bg-slate-900 mt-0.5 overflow-hidden">
                              <div
                                className={monster.isBoss ? 'h-full bg-amber-400' : 'h-full bg-rose-500'}
                                style={{
                                  width: `${Math.max(8, Math.round((monster.hp / monster.maxHp) * 100))}%`,
                                }}
                              />
                            </div>
                          </div>
                        )}

                        {/* Player Hunter Token */}
                        {isPlayer && (
                          <span
                            className="w-4/5 h-4/5 rounded-full flex items-center justify-center font-display text-[11px] sm:text-xs font-bold text-slate-950 shadow-sm"
                            style={{
                              backgroundColor: profile.avatar.eyeGlow || '#38BDF8',
                              boxShadow: `0 0 12px ${profile.avatar.auraColor || '#0EA5E9'}`,
                            }}
                          >
                            H
                          </span>
                        )}
                      </button>
                    );
                  })
                )}
              </div>

              {/* Victory / Defeat Overlay */}
              {activeRun.status !== 'exploring' && (
                <div className="absolute inset-0 rounded-xl bg-[#040812]/90 backdrop-blur-sm flex items-center justify-center p-4">
                  <div className="system-window system-corner max-w-sm w-full rounded-2xl p-6 text-center space-y-4">
                    {activeRun.status === 'victory' ? (
                      <>
                        <Trophy className="w-10 h-10 text-amber-300 mx-auto" />
                        <div className="space-y-1">
                          <p className="text-xs font-mono text-sky-300">
                            Gate {activeRun.depth} · {activeRun.gateRank}-Rank Cleared
                          </p>
                          <h2 className="font-display text-2xl font-bold text-white">
                            Dungeon Conquered
                          </h2>
                        </div>
                        <div className="grid grid-cols-2 gap-3 text-xs font-mono tabular-nums pt-1">
                          <div className="rounded-lg border border-slate-800 bg-slate-950/75 p-2.5">
                            <p className="text-amber-300 text-base font-bold">
                              +{activeRun.goldCollected}g
                            </p>
                            <p className="text-slate-400">Gold Earned</p>
                          </div>
                          <div className="rounded-lg border border-slate-800 bg-slate-950/75 p-2.5">
                            <p className="text-white text-base font-bold">
                              {activeRun.monstersSlain}
                            </p>
                            <p className="text-slate-400">Monsters Slain</p>
                          </div>
                        </div>
                        <div className="flex flex-col gap-2 pt-2">
                          <button
                            type="button"
                            onClick={() => startGateRun(activeRun.depth + 1)}
                            className="w-full min-h-[44px] rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold text-sm"
                          >
                            Enter Gate {activeRun.depth + 1}
                          </button>
                          <div className="grid grid-cols-2 gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setActiveRun(null);
                                setHubTab('store');
                              }}
                              className="min-h-[44px] rounded-lg border border-sky-400/40 bg-sky-500/10 hover:bg-sky-500/20 text-sky-200 font-semibold text-xs"
                            >
                              Open Store
                            </button>
                            <button
                              type="button"
                              onClick={() => setActiveRun(null)}
                              className="min-h-[44px] rounded-lg border border-slate-700 text-slate-300 hover:text-white font-medium text-xs"
                            >
                              Back to Hub
                            </button>
                          </div>
                        </div>
                      </>
                    ) : (
                      <>
                        <Skull className="w-10 h-10 text-rose-400 mx-auto" />
                        <div className="space-y-1">
                          <p className="text-xs font-mono text-rose-300">
                            Gate {activeRun.depth} · {activeRun.realmName}
                          </p>
                          <h2 className="font-display text-2xl font-bold text-white">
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
                        <div className="flex flex-col gap-2 pt-2">
                          <button
                            type="button"
                            onClick={() => startGateRun(activeRun.depth)}
                            className="w-full min-h-[44px] rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold text-sm"
                          >
                            Retry Gate {activeRun.depth}
                          </button>
                          <div className="grid grid-cols-2 gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setActiveRun(null);
                                setHubTab('store');
                              }}
                              className="min-h-[44px] rounded-lg border border-sky-400/40 bg-sky-500/10 hover:bg-sky-500/20 text-sky-200 font-semibold text-xs"
                            >
                              Open Store
                            </button>
                            <button
                              type="button"
                              onClick={() => setActiveRun(null)}
                              className="min-h-[44px] rounded-lg border border-slate-700 text-slate-300 hover:text-white font-medium text-xs"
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

            {/* Map Legend */}
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-400">
              <span>Tap adjacent tiles or use WASD / Arrows to move &amp; attack</span>
              <span aria-hidden="true">·</span>
              <span className="text-amber-300">Crown = Boss</span>
              <span aria-hidden="true">·</span>
              <span className="text-sky-300">G = Exit Gate</span>
            </div>
          </section>

          {/* Right: Controls, Skills, Potions & Combat Log */}
          <aside className="lg:col-span-5 space-y-4">
            {/* Tactical Controls & D-Pad */}
            <div className="system-window rounded-2xl p-4 sm:p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display text-base font-bold text-white">Combat Controls</h2>
                <span className="text-xs font-mono text-slate-400 tabular-nums">
                  ATK {activeRun.stats.attack} · DEF {activeRun.stats.defense}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3 items-center">
                {/* Touch D-Pad */}
                <div className="grid grid-cols-3 gap-1.5 max-w-[160px] mx-auto">
                  <div />
                  <button
                    type="button"
                    aria-label="Move up"
                    onClick={() => handleMove(0, -1)}
                    className="min-h-[46px] min-w-[46px] rounded-lg border border-slate-700 bg-slate-900 hover:border-sky-400 text-slate-200 flex items-center justify-center active:scale-95 transition-transform"
                  >
                    <ArrowUp className="w-5 h-5" />
                  </button>
                  <div />
                  <button
                    type="button"
                    aria-label="Move left"
                    onClick={() => handleMove(-1, 0)}
                    className="min-h-[46px] min-w-[46px] rounded-lg border border-slate-700 bg-slate-900 hover:border-sky-400 text-slate-200 flex items-center justify-center active:scale-95 transition-transform"
                  >
                    <ArrowLeft className="w-5 h-5" />
                  </button>
                  <button
                    type="button"
                    aria-label="Guard stance"
                    onClick={handleGuard}
                    className="min-h-[46px] min-w-[46px] rounded-lg border border-sky-400/40 bg-sky-500/15 hover:bg-sky-500/25 text-sky-200 flex items-center justify-center active:scale-95 transition-transform"
                  >
                    <Shield className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    aria-label="Move right"
                    onClick={() => handleMove(1, 0)}
                    className="min-h-[46px] min-w-[46px] rounded-lg border border-slate-700 bg-slate-900 hover:border-sky-400 text-slate-200 flex items-center justify-center active:scale-95 transition-transform"
                  >
                    <ArrowRight className="w-5 h-5" />
                  </button>
                  <div />
                  <button
                    type="button"
                    aria-label="Move down"
                    onClick={() => handleMove(0, 1)}
                    className="min-h-[46px] min-w-[46px] rounded-lg border border-slate-700 bg-slate-900 hover:border-sky-400 text-slate-200 flex items-center justify-center active:scale-95 transition-transform"
                  >
                    <ArrowDown className="w-5 h-5" />
                  </button>
                  <div />
                </div>

                {/* Combat Skills */}
                <div className="space-y-2">
                  <button
                    type="button"
                    disabled={!canPowerStrike}
                    onClick={handlePowerStrike}
                    className="w-full min-h-[46px] px-3.5 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 disabled:opacity-40 text-slate-950 font-semibold text-xs flex flex-col items-center justify-center leading-tight transition-colors"
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <Swords className="w-3.5 h-3.5" />
                      Power Strike
                    </span>
                    <span className="text-[10px] font-mono opacity-80">
                      {POWER_STRIKE_STAMINA_COST} STA · Cleave
                    </span>
                  </button>

                  <button
                    type="button"
                    disabled={activeRun.status !== 'exploring'}
                    onClick={handleGuard}
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-700 hover:border-sky-400/50 bg-slate-900/90 text-slate-200 font-semibold text-xs inline-flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <Shield className="w-3.5 h-3.5 text-sky-300" />
                    Guard (+18 STA)
                  </button>
                </div>
              </div>

              {/* Potion Belt */}
              <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-800">
                <button
                  type="button"
                  disabled={
                    activeRun.healthPotions <= 0 ||
                    activeRun.playerHp >= activeRun.playerMaxHp ||
                    activeRun.status !== 'exploring'
                  }
                  onClick={() => handlePotion('health')}
                  className="min-h-[48px] px-2 py-1.5 rounded-lg border border-rose-400/35 bg-rose-500/10 hover:bg-rose-500/20 disabled:opacity-35 text-rose-200 text-xs font-medium flex flex-col items-center justify-center"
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
                  className="min-h-[48px] px-2 py-1.5 rounded-lg border border-rose-400/45 bg-rose-500/15 hover:bg-rose-500/25 disabled:opacity-35 text-rose-100 text-xs font-medium flex flex-col items-center justify-center"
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
                    activeRun.playerStamina >= activeRun.playerMaxStamina ||
                    activeRun.status !== 'exploring'
                  }
                  onClick={() => handlePotion('stamina')}
                  className="min-h-[48px] px-2 py-1.5 rounded-lg border border-sky-400/35 bg-sky-500/10 hover:bg-sky-500/20 disabled:opacity-35 text-sky-200 text-xs font-medium flex flex-col items-center justify-center"
                >
                  <span className="inline-flex items-center gap-1 font-semibold">
                    <Zap className="w-3.5 h-3.5" />
                    Stamina
                  </span>
                  <span className="font-mono text-[11px] tabular-nums">
                    x{activeRun.staminaPotions}
                  </span>
                </button>
              </div>
            </div>

            {/* Adjacent Target Readout */}
            {adjacentMonsters.length > 0 && (
              <div className="system-window-crimson rounded-2xl p-4 space-y-2">
                <p className="text-xs font-mono text-rose-300">Engaged Target</p>
                {adjacentMonsters.map((m) => (
                  <div key={m.id} className="flex items-center justify-between gap-2 text-xs">
                    <div>
                      <p className="font-semibold text-white">
                        {m.name} {m.charging ? '· CHARGING' : ''}
                      </p>
                      <p className="font-mono text-slate-400 tabular-nums">
                        ATK {m.attack} · DEF {m.defense}
                      </p>
                    </div>
                    <span className="font-mono font-bold tabular-nums text-rose-200">
                      {m.hp} / {m.maxHp} HP
                    </span>
                  </div>
                ))}
              </div>
            )}

            {/* Combat Log */}
            <div className="system-window rounded-2xl p-4 space-y-2.5">
              <h3 className="text-xs font-mono text-sky-300">Combat Log</h3>
              <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1 text-xs leading-relaxed">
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
  // DUNGEON HUB, GATE SELECTOR & IN-GAME GOLD STORE
  // =========================================================
  const selectedTheme = getGateThemeForDepth(selectedDepth);
  const availableDepths = Array.from({ length: maxUnlockedDepth }, (_, i) => i + 1);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left: Hunter Combat Profile Summary */}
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

        {/* Derived Combat Attributes */}
        <div className="grid grid-cols-2 gap-2.5 pt-3 border-t border-slate-800 text-xs">
          <div className="rounded-xl border border-slate-800 bg-slate-950/75 px-3 py-2.5 flex items-center justify-between">
            <span className="text-slate-400">Max HP</span>
            <span className="font-mono font-bold tabular-nums text-rose-300">
              {combatStats.maxHp}
            </span>
          </div>
          <div className="rounded-xl border border-slate-800 bg-slate-950/75 px-3 py-2.5 flex items-center justify-between">
            <span className="text-slate-400">Stamina</span>
            <span className="font-mono font-bold tabular-nums text-sky-300">
              {combatStats.maxStamina}
            </span>
          </div>
          <div className="rounded-xl border border-slate-800 bg-slate-950/75 px-3 py-2.5 flex items-center justify-between">
            <span className="text-slate-400">Attack</span>
            <span className="font-mono font-bold tabular-nums text-white">
              {combatStats.attack}
            </span>
          </div>
          <div className="rounded-xl border border-slate-800 bg-slate-950/75 px-3 py-2.5 flex items-center justify-between">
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

      {/* Right: Gate Portal Selector & In-Game Gold Store */}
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

          <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-900 border border-slate-800">
            {(
              [
                ['gates', 'Enter Gate', Swords],
                ['store', 'Gold Store', ShoppingBag],
                ['loadout', 'Gear Bag', Package],
              ] as const
            ).map(([id, label, Icon]) => (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setHubTab(id);
                  setStoreNotice('');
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

        {/* TAB 1: GATE SELECTOR */}
        {hubTab === 'gates' && (
          <div className="space-y-5">
            <div className="rounded-xl border border-sky-400/30 bg-slate-950/75 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <p className="text-xs font-mono text-sky-300">
                  Gate {selectedDepth} · {selectedTheme.rank}-Rank Realm
                </p>
                <h2 className="font-display text-xl font-bold text-white">
                  {selectedTheme.realmName}
                </h2>
                <p className="text-xs text-slate-400">
                  Boss: <span className="text-slate-200 font-medium">{selectedTheme.boss.name}</span>{' '}
                  · Random layout each run · Drops Gold &amp; Treasure Chests
                </p>
              </div>

              <button
                type="button"
                onClick={() => startGateRun(selectedDepth)}
                className="min-h-[46px] px-6 py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold text-sm inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 transition-colors"
              >
                <Swords className="w-4 h-4" />
                Enter Gate {selectedDepth}
              </button>
            </div>

            <div className="space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-300">Select Gate Depth</span>
                <span className="text-slate-400">
                  Clear Gate {maxUnlockedDepth} to unlock Gate {maxUnlockedDepth + 1}
                </span>
              </div>
              <div className="grid grid-cols-3 sm:grid-cols-5 md:grid-cols-6 gap-2.5">
                {availableDepths.map((d) => {
                  const theme = getGateThemeForDepth(d);
                  const cleared = d <= dungeon.highestGateCleared;
                  const active = d === selectedDepth;
                  return (
                    <button
                      key={d}
                      type="button"
                      onClick={() => setSelectedDepth(d)}
                      className={`min-h-[60px] rounded-xl border p-2.5 flex flex-col items-center justify-center gap-0.5 transition-colors ${
                        active
                          ? 'border-sky-400 bg-sky-500/20 text-white'
                          : cleared
                            ? 'border-emerald-400/30 bg-emerald-950/15 text-slate-200 hover:border-sky-400/50'
                            : 'border-slate-800 bg-slate-950/75 text-slate-300 hover:border-slate-600'
                      }`}
                    >
                      <span className="font-mono text-sm font-bold tabular-nums">Gate {d}</span>
                      <span className="text-[10px] font-mono text-sky-300">
                        {theme.rank}-Rank {cleared ? '· Cleared' : ''}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-4 text-xs text-slate-400 space-y-1 leading-relaxed">
              <p className="font-semibold text-slate-200">How Gates Work</p>
              <p>
                Explore randomly generated rooms, defeat monsters, open treasure chests for Gold,
                and slay the Gate Boss to open the exit portal. Your Hunter brings your live
                exercise Level, Stats, and equipped Quest Gear into every Gate.
              </p>
            </div>
          </div>
        )}

        {/* TAB 2: IN-GAME GOLD STORE */}
        {hubTab === 'store' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs text-slate-400">
                Spend Gold looted from Gates on potions and basic Hunter Association gear. Special
                weapons &amp; armor unlock through your Exercise Quests.
              </p>
              <span className="font-mono text-sm font-bold tabular-nums text-amber-300 inline-flex items-center gap-1.5">
                <Coins className="w-4 h-4" />
                {dungeon.gold.toLocaleString()}g
              </span>
            </div>

            {storeNotice && (
              <p className="text-xs font-medium text-sky-300">{storeNotice}</p>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {DUNGEON_SHOP_ITEMS.map((item) => {
                const isConsumable = item.category === 'consumable';
                const owned = !isConsumable && dungeon.ownedShopItemIds.includes(item.id);
                const equipped =
                  dungeon.equippedShopWeaponId === item.id ||
                  dungeon.equippedShopArmorId === item.id ||
                  dungeon.equippedAccessoryId === item.id;
                const canAfford = dungeon.gold >= item.cost;

                const countOwned =
                  item.id === 'potion_health'
                    ? dungeon.healthPotions
                    : item.id === 'potion_greater_health'
                      ? dungeon.greaterHealthPotions
                      : item.id === 'potion_stamina'
                        ? dungeon.staminaPotions
                        : null;

                return (
                  <div
                    key={item.id}
                    className="rounded-xl border border-slate-800 bg-slate-950/75 p-4 flex flex-col justify-between gap-3"
                  >
                    <div className="space-y-1">
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="text-sm font-semibold text-white">{item.name}</h3>
                        <span className="font-mono text-xs font-bold tabular-nums text-amber-300 shrink-0">
                          {item.cost}g
                        </span>
                      </div>
                      <p className="text-[11px] font-mono text-sky-300 capitalize">
                        {item.category}
                        {countOwned !== null ? ` · Owned: ${countOwned}` : ''}
                      </p>
                      <p className="text-xs text-slate-400 leading-relaxed">{item.description}</p>
                      {item.effect && (
                        <p className="text-[11px] font-mono text-slate-300 pt-1">
                          {[
                            item.effect.attack ? `+${item.effect.attack} ATK` : null,
                            item.effect.defense ? `+${item.effect.defense} DEF` : null,
                            item.effect.maxHp ? `+${item.effect.maxHp} Max HP` : null,
                            item.effect.maxStamina ? `+${item.effect.maxStamina} Stamina` : null,
                            item.effect.healPercent
                              ? `Heals ${Math.round(item.effect.healPercent * 100)}% HP`
                              : null,
                            item.effect.staminaPercent
                              ? `Restores ${Math.round(item.effect.staminaPercent * 100)}% Stamina`
                              : null,
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </p>
                      )}
                    </div>

                    <div className="pt-2 border-t border-slate-800/80 flex items-center justify-end">
                      {equipped ? (
                        <span className="text-xs font-semibold text-emerald-300">Equipped</span>
                      ) : owned ? (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleEquipShop(item.id)}
                          className="min-h-[38px] px-4 py-1.5 rounded-lg border border-sky-400/40 bg-sky-500/15 hover:bg-sky-500/25 text-sky-200 text-xs font-semibold"
                        >
                          Equip
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={busy || !canAfford}
                          onClick={() => void handleBuyItem(item.id)}
                          className="min-h-[38px] px-4 py-1.5 rounded-lg bg-sky-500 hover:bg-sky-400 disabled:opacity-40 text-slate-950 text-xs font-semibold"
                        >
                          {canAfford ? 'Buy' : 'Need Gold'}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* TAB 3: GEAR BAG / LOADOUT COMPARISON */}
        {hubTab === 'loadout' && (
          <div className="space-y-4">
            <div className="rounded-xl border border-sky-400/30 bg-sky-950/20 p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-0.5">
                <p className="text-xs font-mono text-sky-300 inline-flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5" />
                  Special Quest Armor &amp; Weapons
                </p>
                <p className="text-xs text-slate-300">
                  Exercise-unlocked weapons, armor, and cloaks equipped in your Hunter Armory
                  automatically boost your dungeon power.
                </p>
              </div>
              <button
                type="button"
                onClick={onOpenArmory}
                className="min-h-[40px] px-4 py-2 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold text-xs whitespace-nowrap"
              >
                Open Hunter Armory
              </button>
            </div>

            <div className="space-y-2.5">
              <h3 className="text-xs font-semibold text-slate-300">Owned Store Equipment</h3>
              {dungeon.ownedShopItemIds.length === 0 ? (
                <p className="text-xs text-slate-400">
                  No store equipment purchased yet. Visit the Gold Store to buy starter weapons,
                  armor, or accessories.
                </p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {DUNGEON_SHOP_ITEMS.filter((i) => dungeon.ownedShopItemIds.includes(i.id)).map(
                    (item) => {
                      const equipped =
                        dungeon.equippedShopWeaponId === item.id ||
                        dungeon.equippedShopArmorId === item.id ||
                        dungeon.equippedAccessoryId === item.id;
                      return (
                        <div
                          key={item.id}
                          className="rounded-xl border border-slate-800 bg-slate-950/75 p-3.5 flex items-center justify-between gap-3"
                        >
                          <div>
                            <p className="text-sm font-semibold text-white">{item.name}</p>
                            <p className="text-[11px] font-mono text-slate-400 capitalize">
                              {item.category}
                            </p>
                          </div>
                          {equipped ? (
                            <span className="text-xs font-semibold text-emerald-300">Equipped</span>
                          ) : (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void handleEquipShop(item.id)}
                              className="min-h-[36px] px-3 py-1 rounded-lg border border-sky-400/40 text-sky-200 hover:bg-sky-500/20 text-xs font-semibold"
                            >
                              Equip
                            </button>
                          )}
                        </div>
                      );
                    }
                  )}
                </div>
              )}
            </div>
          </div>
        )}
      </section>
    </div>
  );
};
