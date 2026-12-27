import React from 'react';
import {
  Check,
  Compass,
  Crown,
  Footprints,
  Lock,
  Skull,
  Sparkles,
  Swords,
  Trophy,
} from 'lucide-react';
import {
  canLeaveCurrentTile,
  canMoveToTile,
  type DungeonRunState,
  type DungeonTileNode,
  isTileCleared,
} from '../lib/dungeonEngine';
import type { DungeonThemeId } from '../types/arise';
import { getDungeonThemeVisual } from './dungeonThemeArt';

interface Props {
  run: DungeonRunState;
  onMoveToTile: (x: number, y: number) => void;
}

/**
 * Renders subtle architectural dungeon chamber details inside each revealed room tile
 * tailored to the Gate's theme (subway rails, spider webs, ice fractures, gothic flagstones,
 * magma fissures, or abyssal hex plates).
 */
const ChamberArchitectureSvg: React.FC<{
  themeId: DungeonThemeId;
  accentHex: string;
  stoneHex: string;
  wallHex: string;
  torchHex: string;
  isCurrent: boolean;
  allCleared: boolean;
}> = ({ themeId, accentHex, stoneHex, wallHex, torchHex, isCurrent, allCleared }) => {
  const lineOpacity = isCurrent ? 0.42 : 0.26;
  const glowColor = allCleared ? '#34D399' : torchHex;

  return (
    <svg
      viewBox="0 0 100 100"
      preserveAspectRatio="none"
      className="pointer-events-none absolute inset-0 h-full w-full"
      aria-hidden="true"
    >
      {/* Stone chamber bevel & recessed dungeon walls */}
      <rect
        x="3"
        y="3"
        width="94"
        height="94"
        rx="10"
        fill="none"
        stroke={wallHex}
        strokeWidth="5"
        opacity="0.85"
      />
      <rect
        x="8"
        y="8"
        width="84"
        height="84"
        rx="6"
        fill="none"
        stroke={stoneHex}
        strokeWidth="1.5"
        opacity="0.7"
      />

      {/* Corner wall braziers / mana sconces */}
      <circle cx="13" cy="13" r="2.2" fill={glowColor} opacity={isCurrent ? 0.95 : 0.45} />
      <circle cx="87" cy="13" r="2.2" fill={glowColor} opacity={isCurrent ? 0.95 : 0.45} />
      <circle cx="13" cy="87" r="2.2" fill={glowColor} opacity={isCurrent ? 0.7 : 0.3} />
      <circle cx="87" cy="87" r="2.2" fill={glowColor} opacity={isCurrent ? 0.7 : 0.3} />

      {/* Theme-specific masonry & floor detail */}
      {themeId === 'subway' && (
        <g stroke={accentHex} strokeWidth="1.2" opacity={lineOpacity} fill="none">
          <line x1="12" y1="36" x2="88" y2="36" />
          <line x1="12" y1="64" x2="88" y2="64" />
          <line x1="36" y1="12" x2="36" y2="88" strokeDasharray="3 5" />
          <line x1="64" y1="12" x2="64" y2="88" strokeDasharray="3 5" />
          <path d="M22 22 L34 29 L28 38" stroke={torchHex} strokeWidth="1.3" opacity="0.65" />
        </g>
      )}

      {themeId === 'spider' && (
        <g stroke={accentHex} strokeWidth="1.1" opacity={lineOpacity} fill="none">
          <path d="M10 10 L35 28 M10 24 L28 10 M10 16 Q22 22 28 10" />
          <path d="M90 90 L65 72 M90 76 L72 90 M90 84 Q78 78 72 90" />
          <circle cx="50" cy="50" r="24" strokeDasharray="4 6" opacity="0.55" />
        </g>
      )}

      {themeId === 'frost' && (
        <g stroke={accentHex} strokeWidth="1.2" opacity={lineOpacity} fill="none">
          <polygon points="50,14 78,34 68,82 32,82 22,34" opacity="0.45" />
          <path d="M16 74 L38 56 L46 66 L64 42 L84 26" stroke={torchHex} strokeWidth="1.3" />
          <path d="M38 56 L30 34" />
        </g>
      )}

      {themeId === 'citadel' && (
        <g stroke={accentHex} strokeWidth="1.2" opacity={lineOpacity} fill="none">
          <rect x="20" y="20" width="60" height="60" rx="2" opacity="0.5" />
          <line x1="50" y1="12" x2="50" y2="88" opacity="0.4" />
          <line x1="12" y1="50" x2="88" y2="50" opacity="0.4" />
          <path d="M35 20 L50 12 L65 20" stroke={torchHex} strokeWidth="1.4" />
        </g>
      )}

      {themeId === 'fortress' && (
        <g stroke={torchHex} strokeWidth="1.4" opacity={lineOpacity + 0.08} fill="none">
          <path d="M14 78 L32 62 L44 68 L62 46 L86 30" />
          <path d="M24 22 L42 38 L58 32 L78 52" opacity="0.65" />
          <rect x="18" y="18" width="64" height="64" stroke={stoneHex} strokeWidth="1.2" />
        </g>
      )}

      {themeId === 'abyss' && (
        <g stroke={accentHex} strokeWidth="1.2" opacity={lineOpacity + 0.08} fill="none">
          <polygon points="50,14 82,32 82,68 50,86 18,68 18,32" />
          <polygon points="50,26 70,38 70,62 50,74 30,62 30,38" stroke={torchHex} opacity="0.65" />
          <line x1="50" y1="14" x2="50" y2="26" />
          <line x1="50" y1="74" x2="50" y2="86" />
        </g>
      )}
    </svg>
  );
};

export const DungeonMapBoard: React.FC<Props> = ({ run, onMoveToTile }) => {
  const visual = getDungeonThemeVisual(run.themeId);
  const canExitCurrent = canLeaveCurrentTile(run);
  const inCombat = run.activeCombatChallengeId !== null;

  const hasNeighbor = (x: number, y: number, dx: number, dy: number): DungeonTileNode | null => {
    const nx = x + dx;
    const ny = y + dy;
    if (nx < 0 || ny < 0 || nx >= run.gridSize || ny >= run.gridSize) return null;
    return run.grid[ny]?.[nx] ?? null;
  };

  const renderCorridor = (
    tile: DungeonTileNode,
    neighbor: DungeonTileNode | null,
    dir: 'east' | 'south'
  ) => {
    if (!neighbor) return null;
    // Show stone corridor if either side is revealed
    if (!tile.revealed && !neighbor.revealed) return null;

    const tileIsPlayer = tile.x === run.playerPos.x && tile.y === run.playerPos.y;
    const neighborIsPlayer = neighbor.x === run.playerPos.x && neighbor.y === run.playerPos.y;
    const isMovableLink =
      (tileIsPlayer && canMoveToTile(run, neighbor.x, neighbor.y)) ||
      (neighborIsPlayer && canMoveToTile(run, tile.x, tile.y));
    const bothCleared = isTileCleared(tile) && isTileCleared(neighbor);

    const corridorColor = isMovableLink
      ? visual.accentHex
      : bothCleared
        ? '#34D399'
        : visual.stoneHex;

    if (dir === 'east') {
      return (
        <div
          key={`corr-e-${tile.id}`}
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 -right-3 z-10 h-3 w-3 -translate-y-1/2"
        >
          <div
            className="h-full w-full border-y"
            style={{
              backgroundColor: visual.corridorHex,
              borderColor: isMovableLink ? visual.accentHex : visual.stoneHex,
              boxShadow: isMovableLink ? `0 0 8px ${visual.accentHex}88` : undefined,
            }}
          />
          <div
            className="absolute inset-x-0 top-1/2 h-[2px] -translate-y-1/2"
            style={{ backgroundColor: corridorColor, opacity: isMovableLink ? 0.95 : 0.45 }}
          />
        </div>
      );
    }

    return (
      <div
        key={`corr-s-${tile.id}`}
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-3 left-1/2 z-10 h-3 w-3 -translate-x-1/2"
      >
        <div
          className="h-full w-full border-x"
          style={{
            backgroundColor: visual.corridorHex,
            borderColor: isMovableLink ? visual.accentHex : visual.stoneHex,
            boxShadow: isMovableLink ? `0 0 8px ${visual.accentHex}88` : undefined,
          }}
        />
        <div
          className="absolute inset-y-0 left-1/2 w-[2px] -translate-x-1/2"
          style={{ backgroundColor: corridorColor, opacity: isMovableLink ? 0.95 : 0.45 }}
        />
      </div>
    );
  };

  return (
    <div
      className="relative overflow-hidden rounded-2xl border p-3 sm:p-4"
      style={{
        borderColor: `${visual.accentHex}38`,
        backgroundColor: visual.fogHex,
      }}
    >
      {/* Subtle themed dungeon texture backdrop */}
      <img
        src={visual.imageUrl}
        alt=""
        referrerPolicy="no-referrer"
        className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-15 saturate-110"
      />
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background: `radial-gradient(circle at 50% 45%, ${visual.floorHex}99 0%, ${visual.fogHex}F2 80%)`,
        }}
      />

      {/* 5x5 Architectural Dungeon Grid with connected corridors */}
      <div className="relative z-10 grid grid-cols-5 gap-2.5 sm:gap-3">
        {run.grid.map((row, y) =>
          row.map((tile, x) => {
            if (!tile) {
              return (
                <div
                  key={`void_${x}_${y}`}
                  className="aspect-square rounded-xl border border-white/[0.025] bg-black/25"
                  aria-hidden="true"
                />
              );
            }

            const isPlayer = run.playerPos.x === x && run.playerPos.y === y;
            const isAdj = Math.abs(run.playerPos.x - x) + Math.abs(run.playerPos.y - y) === 1;
            const tileCleared = isTileCleared(tile);
            const allCleared =
              tile.challenges.length > 0 && tile.challenges.every((c) => c.cleared);
            const hasCombatRemaining = tile.challenges.some(
              (c) => c.type === 'combat' && !c.cleared
            );
            const canClickMove = isAdj && canMoveToTile(run, x, y);
            const isBacktrackMove = canClickMove && !canExitCurrent && tileCleared;
            const isLockedAdj = isAdj && !canClickMove && !inCombat && run.status === 'exploring';

            const eastNeighbor = hasNeighbor(x, y, 1, 0);
            const southNeighbor = hasNeighbor(x, y, 0, 1);

            const tileBorderColor = isPlayer
              ? visual.accentHex
              : canClickMove
                ? isBacktrackMove
                  ? '#34D399'
                  : `${visual.accentHex}CC`
                : allCleared
                  ? '#10B98188'
                  : tile.kind === 'boss' && tile.revealed
                    ? '#F43F5E99'
                    : tile.kind === 'treasure' && tile.revealed
                      ? '#F59E0B88'
                      : tile.revealed
                        ? `${visual.stoneHex}`
                        : '#1E293B66';

            const tileBg = !tile.revealed
              ? `linear-gradient(145deg, ${visual.fogHex}, #0A101E)`
              : isPlayer
                ? `radial-gradient(circle at 50% 45%, ${visual.wallHex} 0%, ${visual.floorHex} 88%)`
                : tile.kind === 'boss'
                  ? allCleared
                    ? `linear-gradient(145deg, #09261E, ${visual.floorHex})`
                    : `linear-gradient(145deg, #321020, ${visual.floorHex})`
                  : tile.kind === 'treasure'
                    ? allCleared
                      ? `linear-gradient(145deg, #0D231C, ${visual.floorHex})`
                      : `linear-gradient(145deg, #2D210B, ${visual.floorHex})`
                    : `linear-gradient(145deg, ${visual.wallHex}CC, ${visual.floorHex})`;

            const roomTitle = tile.revealed
              ? `${tile.name} (${tile.challenges.filter((c) => c.cleared).length}/${tile.challenges.length})`
              : 'Unexplored Chamber';

            return (
              <div key={tile.id} className="relative aspect-square">
                {renderCorridor(tile, eastNeighbor, 'east')}
                {renderCorridor(tile, southNeighbor, 'south')}

                <button
                  type="button"
                  disabled={!canClickMove}
                  onClick={() => canClickMove && onMoveToTile(x, y)}
                  aria-label={roomTitle}
                  title={
                    isPlayer
                      ? `Current Room: ${roomTitle}`
                      : isBacktrackMove
                        ? `Return to cleared ${tile.name}`
                        : canClickMove
                          ? `Enter ${tile.name}`
                          : isLockedAdj
                            ? 'Clear at least 1 challenge in your current room to advance'
                            : roomTitle
                  }
                  className={`group relative flex h-full w-full flex-col items-center justify-center overflow-hidden rounded-xl border-2 transition-all duration-150 ${
                    canClickMove
                      ? 'cursor-pointer hover:scale-[1.04] active:scale-[0.98]'
                      : isPlayer
                        ? 'cursor-default'
                        : 'cursor-not-allowed'
                  }`}
                  style={{
                    borderColor: tileBorderColor,
                    background: tileBg,
                    boxShadow: isPlayer
                      ? `0 0 18px ${visual.accentHex}55, inset 0 0 14px ${visual.accentHex}33`
                      : canClickMove
                        ? `0 0 12px ${isBacktrackMove ? '#34D39944' : `${visual.accentHex}44`}`
                        : undefined,
                  }}
                >
                  {/* Revealed Architectural Room SVG */}
                  {tile.revealed ? (
                    <ChamberArchitectureSvg
                      themeId={run.themeId}
                      accentHex={visual.accentHex}
                      stoneHex={visual.stoneHex}
                      wallHex={visual.wallHex}
                      torchHex={visual.torchHex}
                      isCurrent={isPlayer}
                      allCleared={allCleared}
                    />
                  ) : (
                    /* Fog-of-War Stonework */
                    <svg
                      viewBox="0 0 100 100"
                      className="pointer-events-none absolute inset-0 h-full w-full opacity-35"
                      aria-hidden="true"
                    >
                      <path
                        d="M0 33 H100 M0 67 H100 M35 0 V33 M68 33 V67 M28 67 V100"
                        stroke="#475569"
                        strokeWidth="1.6"
                        fill="none"
                      />
                    </svg>
                  )}

                  {/* Top-right status micro-icon (Cleared / Locked / Travel Ready) */}
                  {tile.revealed && !isPlayer && (
                    <span className="pointer-events-none absolute top-1 right-1 z-20 flex h-4 w-4 items-center justify-center rounded-full bg-slate-950/80">
                      {allCleared ? (
                        <Check className="h-2.5 w-2.5 text-emerald-400" />
                      ) : isLockedAdj ? (
                        <Lock className="h-2.5 w-2.5 text-slate-400" />
                      ) : canClickMove ? (
                        <Footprints
                          className="h-2.5 w-2.5"
                          style={{ color: isBacktrackMove ? '#34D399' : visual.accentHex }}
                        />
                      ) : null}
                    </span>
                  )}

                  {/* Center Room Landmark / Player Beacon */}
                  <div className="relative z-20 flex items-center justify-center">
                    {!tile.revealed ? (
                      <div className="h-2.5 w-2.5 rotate-45 rounded-[2px] border border-slate-600/70 bg-slate-800/80" />
                    ) : isPlayer ? (
                      <div className="relative flex h-8 w-8 items-center justify-center sm:h-9 sm:w-9">
                        <span
                          className="absolute inset-0 animate-ping rounded-full opacity-30"
                          style={{ backgroundColor: visual.accentHex }}
                        />
                        <span
                          className="relative flex h-7 w-7 items-center justify-center rounded-full border-2 border-white/80 bg-slate-950 shadow-lg sm:h-8 sm:w-8"
                          style={{ boxShadow: `0 0 12px ${visual.accentHex}` }}
                        >
                          {tile.kind === 'boss' ? (
                            <Crown className="h-3.5 w-3.5 text-amber-300" />
                          ) : (
                            <Compass
                              className="h-3.5 w-3.5"
                              style={{ color: visual.accentHex }}
                            />
                          )}
                        </span>
                      </div>
                    ) : tile.kind === 'boss' ? (
                      allCleared ? (
                        <Trophy className="h-5 w-5 text-emerald-400 drop-shadow-[0_0_8px_rgba(52,211,153,0.6)] sm:h-6 sm:w-6" />
                      ) : (
                        <Skull className="h-5 w-5 text-rose-400 drop-shadow-[0_0_8px_rgba(244,63,94,0.7)] sm:h-6 sm:w-6" />
                      )
                    ) : tile.kind === 'treasure' ? (
                      <Sparkles
                        className={`h-5 w-5 sm:h-5 sm:w-5 ${
                          allCleared
                            ? 'text-emerald-400/70'
                            : 'text-amber-300 drop-shadow-[0_0_8px_rgba(251,191,36,0.7)]'
                        }`}
                      />
                    ) : tile.kind === 'entrance' ? (
                      <span
                        className="flex h-6 w-6 items-center justify-center rounded-full border"
                        style={{
                          borderColor: `${visual.accentHex}88`,
                          backgroundColor: `${visual.accentHex}1F`,
                        }}
                      >
                        <Compass
                          className="h-3.5 w-3.5"
                          style={{ color: visual.accentHex }}
                        />
                      </span>
                    ) : hasCombatRemaining ? (
                      <Swords className="h-4 w-4 text-rose-300/90 sm:h-5 sm:w-5" />
                    ) : allCleared ? (
                      <Check className="h-4 w-4 text-emerald-400/80 sm:h-5 sm:w-5" />
                    ) : (
                      <span
                        className="h-2.5 w-2.5 rotate-45 rounded-[2px]"
                        style={{ backgroundColor: visual.torchHex }}
                      />
                    )}
                  </div>

                  {/* Bottom Challenge Gem Pips (emerald = claimed, crimson = combat, amber = exploration) */}
                  {tile.revealed && (
                    <div className="pointer-events-none absolute bottom-1.5 left-1/2 z-20 flex -translate-x-1/2 items-center gap-1">
                      {tile.challenges.map((ch) => (
                        <span
                          key={ch.id}
                          className={`h-1.5 w-1.5 rotate-45 rounded-[1px] ${
                            ch.cleared
                              ? 'bg-emerald-400 shadow-[0_0_4px_rgba(52,211,153,0.8)]'
                              : ch.monster?.isBoss
                                ? 'bg-rose-500 shadow-[0_0_5px_rgba(244,63,94,0.9)]'
                                : ch.type === 'combat'
                                  ? 'bg-rose-400'
                                  : 'bg-amber-300'
                          }`}
                        />
                      ))}
                    </div>
                  )}
                </button>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
