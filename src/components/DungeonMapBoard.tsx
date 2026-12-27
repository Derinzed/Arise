import React, { useMemo } from 'react';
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
import type { DungeonTileBiome } from '../types/arise';
import { type BiomeVisual, getBiomeVisual, getDungeonThemeVisual } from './dungeonThemeArt';

interface Props {
  run: DungeonRunState;
  onMoveToTile: (x: number, y: number) => void;
}

const CANVAS_W = 420;
const CANVAS_H = 360;

/**
 * Pure deterministic hash in [0, 1) for organic positional jitter & curved corridor bends.
 */
function deterministicUnit(seed: number, a: number, b: number, salt: number): number {
  let h = (seed ^ Math.imul(a + 17, 374761393) ^ Math.imul(b + 31, 668265263) ^ Math.imul(salt, 2246822519)) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/**
 * Biome-distinct sculpted SVG chamber silhouettes & layered micro-architecture
 * (urban transit slab, jagged cavern grotto, organic wilds clearing, gothic citadel crest,
 * basalt volcanic crag, or hexagonal void rift).
 */
const BIOME_CHAMBER_PATH: Record<DungeonTileBiome, string> = {
  urban: 'M18 6 H82 L94 18 V82 L82 94 H18 L6 82 V18 Z',
  cavern: 'M24 8 L52 4 L79 11 L93 32 L90 66 L76 92 L46 95 L18 87 L7 59 L10 26 Z',
  natural: 'M50 5 C76 5 94 21 94 49 C94 78 75 94 49 94 C22 94 6 77 6 49 C6 22 24 5 50 5 Z',
  citadel: 'M50 5 L86 18 L92 52 L82 88 L50 95 L18 88 L8 52 L14 18 Z',
  volcanic: 'M20 7 L56 4 L88 19 L95 54 L80 89 L42 95 L12 81 L5 45 Z',
  abyss: 'M50 4 L90 27 V73 L50 96 L10 73 V27 Z',
};

const ChamberNodeSvg: React.FC<{
  biome: DungeonTileBiome;
  biomeVisual: BiomeVisual;
  revealed: boolean;
  isCurrent: boolean;
  canMove: boolean;
  isBacktrack: boolean;
  allCleared: boolean;
  tileCleared: boolean;
  kind: DungeonTileNode['kind'];
}> = ({
  biome,
  biomeVisual,
  revealed,
  isCurrent,
  canMove,
  isBacktrack,
  allCleared,
  tileCleared,
  kind,
}) => {
  const shapePath = BIOME_CHAMBER_PATH[biome] ?? BIOME_CHAMBER_PATH.cavern;
  const gradId = `room_fill_${biome}_${revealed ? 'r' : 'f'}_${kind}_${isCurrent ? 'c' : 'n'}`;

  const strokeColor = !revealed
    ? '#33415599'
    : isCurrent
      ? '#FFFFFF'
      : canMove
        ? isBacktrack
          ? '#34D399'
          : biomeVisual.accentHex
        : allCleared
          ? '#10B981B8'
          : tileCleared
            ? '#34D39988'
            : kind === 'boss'
              ? '#F43F5ECC'
              : kind === 'treasure'
                ? '#F59E0BCC'
                : `${biomeVisual.accentHex}7A`;

  const topColor = !revealed
    ? '#0F172A'
    : kind === 'boss' && !allCleared
      ? '#3B1124'
      : kind === 'treasure' && !allCleared
        ? '#33240A'
        : biomeVisual.wallHex;

  const bottomColor = !revealed ? '#060B16' : biomeVisual.floorHex;
  const motifOpacity = isCurrent ? 0.55 : 0.34;
  const torchColor = allCleared ? '#34D399' : biomeVisual.torchHex;

  return (
    <svg
      viewBox="0 0 100 100"
      className="pointer-events-none absolute inset-0 h-full w-full overflow-visible"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={gradId} x1="15%" y1="10%" x2="85%" y2="95%">
          <stop offset="0%" stopColor={topColor} />
          <stop offset="100%" stopColor={bottomColor} />
        </linearGradient>
      </defs>

      {/* Outer ambient aura for current or reachable rooms */}
      {(isCurrent || canMove) && (
        <path
          d={shapePath}
          fill="none"
          stroke={isCurrent ? biomeVisual.accentHex : isBacktrack ? '#34D399' : biomeVisual.accentHex}
          strokeWidth={isCurrent ? '6' : '4'}
          opacity={isCurrent ? 0.38 : 0.28}
        />
      )}

      {/* Chamber stone body */}
      <path
        d={shapePath}
        fill={`url(#${gradId})`}
        stroke={strokeColor}
        strokeWidth={isCurrent ? '3.4' : canMove ? '2.8' : '2.1'}
        strokeLinejoin="round"
      />

      {/* Inner carved floor recess & biome-specific terrain art */}
      {revealed ? (
        <>
          <path
            d={shapePath}
            fill="none"
            stroke={biomeVisual.stoneHex}
            strokeWidth="1.2"
            opacity="0.65"
            transform="translate(8,8) scale(0.84)"
          />

          {biome === 'urban' && (
            <g stroke={biomeVisual.accentHex} strokeWidth="1.2" opacity={motifOpacity} fill="none">
              <line x1="18" y1="36" x2="82" y2="36" />
              <line x1="18" y1="64" x2="82" y2="64" />
              <line x1="36" y1="18" x2="36" y2="82" strokeDasharray="3 4" />
              <line x1="64" y1="18" x2="64" y2="82" strokeDasharray="3 4" />
              <path d="M24 22 L33 29 L29 36" stroke={torchColor} strokeWidth="1.3" />
            </g>
          )}

          {biome === 'cavern' && (
            <g stroke={biomeVisual.accentHex} strokeWidth="1.15" opacity={motifOpacity} fill="none">
              <path d="M18 28 L34 22 L28 38" />
              <path d="M82 72 L66 78 L72 62" />
              <path d="M22 72 Q46 58 76 74" strokeDasharray="3 5" />
              <polygon points="75,23 81,31 73,34" fill={torchColor} opacity="0.5" stroke="none" />
              <polygon points="24,68 30,76 22,78" fill={torchColor} opacity="0.45" stroke="none" />
            </g>
          )}

          {biome === 'natural' && (
            <g stroke={biomeVisual.accentHex} strokeWidth="1.2" opacity={motifOpacity} fill="none">
              <path d="M18 70 Q32 46 24 24" />
              <path d="M82 30 Q68 54 76 76" />
              <path d="M26 26 Q50 18 74 28" strokeDasharray="4 4" />
              <circle cx="28" cy="30" r="3.2" fill={torchColor} opacity="0.45" stroke="none" />
              <circle cx="72" cy="70" r="3.2" fill={torchColor} opacity="0.45" stroke="none" />
            </g>
          )}

          {biome === 'citadel' && (
            <g stroke={biomeVisual.accentHex} strokeWidth="1.2" opacity={motifOpacity} fill="none">
              <path d="M28 74 V42 Q50 22 72 42 V74" />
              <line x1="24" y1="74" x2="76" y2="74" />
              <circle cx="26" cy="30" r="2.5" fill={torchColor} opacity="0.7" stroke="none" />
              <circle cx="74" cy="30" r="2.5" fill={torchColor} opacity="0.7" stroke="none" />
            </g>
          )}

          {biome === 'volcanic' && (
            <g stroke={torchColor} strokeWidth="1.35" opacity={motifOpacity + 0.1} fill="none">
              <path d="M18 74 L35 58 L46 65 L64 43 L82 28" />
              <path d="M26 24 L42 38 L58 31 L74 47" opacity="0.7" />
            </g>
          )}

          {biome === 'abyss' && (
            <g stroke={biomeVisual.accentHex} strokeWidth="1.2" opacity={motifOpacity + 0.1} fill="none">
              <polygon points="50,18 76,33 76,67 50,82 24,67 24,33" />
              <circle cx="50" cy="50" r="16" stroke={torchColor} strokeDasharray="3 4" />
            </g>
          )}
        </>
      ) : (
        <g stroke="#475569" strokeWidth="1.3" opacity="0.35" fill="none">
          <path d="M24 38 H76 M24 62 H76 M44 22 V38 M58 62 V78" />
        </g>
      )}
    </svg>
  );
};

interface PositionedNode {
  tile: DungeonTileNode;
  cx: number;
  cy: number;
  biomeVisual: BiomeVisual;
}

export const DungeonMapBoard: React.FC<Props> = ({ run, onMoveToTile }) => {
  const themeVisual = getDungeonThemeVisual(run.themeId);
  const canExitCurrent = canLeaveCurrentTile(run);
  const inCombat = run.activeCombatChallengeId !== null;

  const { nodes, edges, discoveredBiomes, nodeDiameterPx } = useMemo(() => {
    const rawTiles: DungeonTileNode[] = [];
    for (const row of run.grid) {
      for (const tile of row) {
        if (tile) rawTiles.push(tile);
      }
    }

    if (rawTiles.length === 0) {
      return {
        nodes: [] as PositionedNode[],
        edges: [] as Array<{ a: PositionedNode; b: PositionedNode; ctrlX: number; ctrlY: number }>,
        discoveredBiomes: [] as BiomeVisual[],
        nodeDiameterPx: 62,
      };
    }

    let minX = Number.POSITIVE_INFINITY;
    let maxX = Number.NEGATIVE_INFINITY;
    let minY = Number.POSITIVE_INFINITY;
    let maxY = Number.NEGATIVE_INFINITY;
    for (const t of rawTiles) {
      if (t.x < minX) minX = t.x;
      if (t.x > maxX) maxX = t.x;
      if (t.y < minY) minY = t.y;
      if (t.y > maxY) maxY = t.y;
    }

    const spanX = Math.max(1, maxX - minX + 1);
    const spanY = Math.max(1, maxY - minY + 1);
    const padX = 52;
    const padY = 48;
    const usableW = CANVAS_W - padX * 2;
    const usableH = CANVAS_H - padY * 2;

    const stepX = spanX > 1 ? usableW / (spanX - 1) : 0;
    const stepY = spanY > 1 ? usableH / (spanY - 1) : 0;
    const minStep = Math.min(stepX || 120, stepY || 120);

    // Organic jitter bounded safely so rooms weave organically without overlapping
    const jitterAmpX = spanX > 1 ? Math.min(13, Math.max(5, (stepX - 60) * 0.34)) : 0;
    const jitterAmpY = spanY > 1 ? Math.min(12, Math.max(5, (stepY - 58) * 0.34)) : 0;
    const diameter = minStep < 78 ? 54 : minStep < 96 ? 60 : 66;

    const nodeMap = new Map<string, PositionedNode>();
    const positioned: PositionedNode[] = rawTiles.map((tile) => {
      const baseX = spanX > 1 ? padX + (tile.x - minX) * stepX : CANVAS_W / 2;
      const baseY = spanY > 1 ? padY + (tile.y - minY) * stepY : CANVAS_H / 2;

      const jx = (deterministicUnit(run.seed, tile.x, tile.y, 1) - 0.5) * 2 * jitterAmpX;
      const jy = (deterministicUnit(run.seed, tile.x, tile.y, 2) - 0.5) * 2 * jitterAmpY;

      const cx = Math.max(40, Math.min(CANVAS_W - 40, baseX + jx));
      const cy = Math.max(38, Math.min(CANVAS_H - 38, baseY + jy));

      const node: PositionedNode = {
        tile,
        cx,
        cy,
        biomeVisual: getBiomeVisual(tile.biome),
      };
      nodeMap.set(`${tile.x},${tile.y}`, node);
      return node;
    });

    // Build curved organic dungeon tunnels between orthogonally adjacent rooms
    const edgeList: Array<{ a: PositionedNode; b: PositionedNode; ctrlX: number; ctrlY: number }> = [];
    for (const node of positioned) {
      const { x, y } = node.tile;
      const neighbors = [nodeMap.get(`${x + 1},${y}`), nodeMap.get(`${x},${y + 1}`)];
      for (const nb of neighbors) {
        if (!nb) continue;
        const midX = (node.cx + nb.cx) / 2;
        const midY = (node.cy + nb.cy) / 2;
        const dx = nb.cx - node.cx;
        const dy = nb.cy - node.cy;
        const len = Math.hypot(dx, dy) || 1;
        // Normal perpendicular vector for organic tunnel curve
        const nx = -dy / len;
        const ny = dx / len;
        const bend =
          (deterministicUnit(run.seed, x * 7 + nb.tile.x, y * 7 + nb.tile.y, 9) - 0.5) * 22;
        edgeList.push({
          a: node,
          b: nb,
          ctrlX: midX + nx * bend,
          ctrlY: midY + ny * bend,
        });
      }
    }

    const seenBiomes = new Set<DungeonTileBiome>();
    const biomeList: BiomeVisual[] = [];
    for (const node of positioned) {
      if (!node.tile.revealed) continue;
      if (!seenBiomes.has(node.tile.biome)) {
        seenBiomes.add(node.tile.biome);
        biomeList.push(node.biomeVisual);
      }
    }

    return {
      nodes: positioned,
      edges: edgeList,
      discoveredBiomes: biomeList,
      nodeDiameterPx: diameter,
    };
  }, [run.grid, run.seed]);

  const currentTile = run.grid[run.playerPos.y]?.[run.playerPos.x] ?? null;
  const currentBiomeVisual = currentTile ? getBiomeVisual(currentTile.biome) : null;

  return (
    <div
      className="relative overflow-hidden rounded-2xl border"
      style={{
        borderColor: `${(currentBiomeVisual?.accentHex ?? themeVisual.accentHex)}42`,
        backgroundColor: themeVisual.fogHex,
      }}
    >
      {/* Atmospheric layered dungeon canvas backdrop */}
      <img
        src={currentBiomeVisual?.imageUrl ?? themeVisual.imageUrl}
        alt=""
        referrerPolicy="no-referrer"
        className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-15 saturate-115 transition-opacity duration-500"
      />
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background: `radial-gradient(circle at 50% 48%, ${themeVisual.floorHex}99 0%, #040711F2 84%)`,
        }}
      />

      {/* Organic Interconnected Dungeon Map Canvas */}
      <div className="relative z-10 aspect-[7/6] w-full min-h-[300px] sm:min-h-[340px]">
        {/* Full-bleed SVG layer for carved subterranean tunnels & glowing travel paths */}
        <svg
          viewBox={`0 0 ${CANVAS_W} ${CANVAS_H}`}
          preserveAspectRatio="none"
          className="pointer-events-none absolute inset-0 h-full w-full"
          aria-hidden="true"
        >
          <defs>
            {edges.map(({ a, b }) => (
              <linearGradient
                key={`grad_${a.tile.id}_${b.tile.id}`}
                id={`grad_${a.tile.id}_${b.tile.id}`}
                x1={a.cx}
                y1={a.cy}
                x2={b.cx}
                y2={b.cy}
                gradientUnits="userSpaceOnUse"
              >
                <stop offset="0%" stopColor={a.tile.revealed ? a.biomeVisual.stoneHex : '#1E293B'} />
                <stop offset="100%" stopColor={b.tile.revealed ? b.biomeVisual.stoneHex : '#1E293B'} />
              </linearGradient>
            ))}
          </defs>

          {edges.map(({ a, b, ctrlX, ctrlY }) => {
            if (!a.tile.revealed && !b.tile.revealed) return null;

            const aIsPlayer = a.tile.x === run.playerPos.x && a.tile.y === run.playerPos.y;
            const bIsPlayer = b.tile.x === run.playerPos.x && b.tile.y === run.playerPos.y;
            const isMovableLink =
              (aIsPlayer && canMoveToTile(run, b.tile.x, b.tile.y)) ||
              (bIsPlayer && canMoveToTile(run, a.tile.x, a.tile.y));
            const aCleared = isTileCleared(a.tile);
            const bCleared = isTileCleared(b.tile);
            const bothCleared = aCleared && bCleared;
            const isBacktrackLink =
              isMovableLink &&
              !canExitCurrent &&
              ((aIsPlayer && bCleared) || (bIsPlayer && aCleared));

            const d = `M ${a.cx} ${a.cy} Q ${ctrlX} ${ctrlY} ${b.cx} ${b.cy}`;
            const activeTrailColor = isBacktrackLink
              ? '#34D399'
              : isMovableLink
                ? currentBiomeVisual?.accentHex ?? themeVisual.accentHex
                : bothCleared
                  ? '#10B981'
                  : '#64748B';

            return (
              <g key={`edge_${a.tile.id}_${b.tile.id}`}>
                {/* Carved subterranean tunnel outer wall */}
                <path
                  d={d}
                  fill="none"
                  stroke="#040812"
                  strokeWidth="16"
                  strokeLinecap="round"
                  opacity="0.92"
                />
                {/* Biome-blended stone passage floor */}
                <path
                  d={d}
                  fill="none"
                  stroke={`url(#grad_${a.tile.id}_${b.tile.id})`}
                  strokeWidth="10"
                  strokeLinecap="round"
                  opacity={a.tile.revealed && b.tile.revealed ? 0.85 : 0.45}
                />
                {/* Energy / travel status thread */}
                <path
                  d={d}
                  fill="none"
                  stroke={activeTrailColor}
                  strokeWidth={isMovableLink ? '3' : bothCleared ? '2.2' : '1.4'}
                  strokeLinecap="round"
                  strokeDasharray={isMovableLink && !bothCleared ? '6 5' : undefined}
                  opacity={isMovableLink ? 0.95 : bothCleared ? 0.65 : 0.3}
                />
              </g>
            );
          })}
        </svg>

        {/* Sculpted Biome Chamber Nodes */}
        {nodes.map(({ tile, cx, cy, biomeVisual }) => {
          const isPlayer = run.playerPos.x === tile.x && run.playerPos.y === tile.y;
          const isAdj =
            Math.abs(run.playerPos.x - tile.x) + Math.abs(run.playerPos.y - tile.y) === 1;
          const tileCleared = isTileCleared(tile);
          const allCleared =
            tile.challenges.length > 0 && tile.challenges.every((c) => c.cleared);
          const hasCombatRemaining = tile.challenges.some(
            (c) => c.type === 'combat' && !c.cleared
          );
          const canClickMove = isAdj && canMoveToTile(run, tile.x, tile.y);
          const isBacktrackMove = canClickMove && !canExitCurrent && tileCleared;
          const isLockedAdj = isAdj && !canClickMove && !inCombat && run.status === 'exploring';

          const leftPct = (cx / CANVAS_W) * 100;
          const topPct = (cy / CANVAS_H) * 100;

          const roomTitle = tile.revealed
            ? `${tile.name} · ${biomeVisual.label} (${tile.challenges.filter((c) => c.cleared).length}/${tile.challenges.length})`
            : 'Unexplored Chamber';

          return (
            <div
              key={tile.id}
              className="absolute z-20 -translate-x-1/2 -translate-y-1/2"
              style={{
                left: `${leftPct}%`,
                top: `${topPct}%`,
                width: `${nodeDiameterPx}px`,
                height: `${nodeDiameterPx}px`,
              }}
            >
              <button
                type="button"
                disabled={!canClickMove}
                onClick={() => canClickMove && onMoveToTile(tile.x, tile.y)}
                aria-label={roomTitle}
                title={
                  isPlayer
                    ? `Current Room: ${roomTitle}`
                    : isBacktrackMove
                      ? `Return through cleared ${tile.name} (${biomeVisual.label})`
                      : canClickMove
                        ? `Travel to ${tile.name} (${biomeVisual.label})`
                        : isLockedAdj
                          ? 'Clear at least 1 challenge in your current room to advance'
                          : roomTitle
                }
                className={`group relative flex h-full w-full flex-col items-center justify-center transition-transform duration-150 ${
                  canClickMove
                    ? 'cursor-pointer hover:scale-110 active:scale-95'
                    : isPlayer
                      ? 'cursor-default scale-105'
                      : 'cursor-not-allowed'
                }`}
              >
                <ChamberNodeSvg
                  biome={tile.biome}
                  biomeVisual={biomeVisual}
                  revealed={tile.revealed}
                  isCurrent={isPlayer}
                  canMove={canClickMove}
                  isBacktrack={isBacktrackMove}
                  allCleared={allCleared}
                  tileCleared={tileCleared}
                  kind={tile.kind}
                />

                {/* Top-right micro status indicator */}
                {tile.revealed && !isPlayer && (
                  <span className="pointer-events-none absolute -top-0.5 -right-0.5 z-30 flex h-4 w-4 items-center justify-center rounded-full border border-slate-700/80 bg-slate-950/95 shadow">
                    {allCleared ? (
                      <Check className="h-2.5 w-2.5 text-emerald-400" />
                    ) : canClickMove ? (
                      <Footprints
                        className="h-2.5 w-2.5"
                        style={{ color: isBacktrackMove ? '#34D399' : biomeVisual.accentHex }}
                      />
                    ) : tileCleared ? (
                      <Footprints className="h-2.5 w-2.5 text-emerald-400/80" />
                    ) : isLockedAdj ? (
                      <Lock className="h-2.5 w-2.5 text-slate-400" />
                    ) : null}
                  </span>
                )}

                {/* Center Landmark or Player Beacon */}
                <div className="relative z-20 flex items-center justify-center">
                  {!tile.revealed ? (
                    <span className="h-2.5 w-2.5 rotate-45 rounded-[2px] border border-slate-600/80 bg-slate-800/80" />
                  ) : isPlayer ? (
                    <div className="relative flex h-8 w-8 items-center justify-center">
                      <span
                        className="absolute inset-0 animate-ping rounded-full opacity-35"
                        style={{ backgroundColor: biomeVisual.accentHex }}
                      />
                      <span
                        className="relative flex h-7 w-7 items-center justify-center rounded-full border-2 border-white/90 bg-slate-950 shadow-lg"
                        style={{ boxShadow: `0 0 12px ${biomeVisual.accentHex}` }}
                      >
                        {tile.kind === 'boss' ? (
                          <Crown className="h-3.5 w-3.5 text-amber-300" />
                        ) : (
                          <Compass
                            className="h-3.5 w-3.5"
                            style={{ color: biomeVisual.accentHex }}
                          />
                        )}
                      </span>
                    </div>
                  ) : tile.kind === 'boss' ? (
                    allCleared ? (
                      <Trophy className="h-5 w-5 text-emerald-400 drop-shadow-[0_0_8px_rgba(52,211,153,0.65)]" />
                    ) : (
                      <Skull className="h-5 w-5 text-rose-400 drop-shadow-[0_0_8px_rgba(244,63,94,0.75)]" />
                    )
                  ) : tile.kind === 'treasure' ? (
                    <Sparkles
                      className={`h-4 w-4 ${
                        allCleared
                          ? 'text-emerald-400/75'
                          : 'text-amber-300 drop-shadow-[0_0_8px_rgba(251,191,36,0.75)]'
                      }`}
                    />
                  ) : tile.kind === 'entrance' ? (
                    <span
                      className="flex h-6 w-6 items-center justify-center rounded-full border"
                      style={{
                        borderColor: `${biomeVisual.accentHex}99`,
                        backgroundColor: `${biomeVisual.accentHex}24`,
                      }}
                    >
                      <Compass className="h-3.5 w-3.5" style={{ color: biomeVisual.accentHex }} />
                    </span>
                  ) : hasCombatRemaining ? (
                    <Swords className="h-4 w-4 text-rose-300 drop-shadow-[0_0_6px_rgba(244,63,94,0.5)]" />
                  ) : allCleared ? (
                    <Check className="h-4 w-4 text-emerald-400" />
                  ) : (
                    <span
                      className="h-2.5 w-2.5 rotate-45 rounded-[2px]"
                      style={{ backgroundColor: biomeVisual.torchHex }}
                    />
                  )}
                </div>

                {/* Bottom Challenge Gem Pips */}
                {tile.revealed && (
                  <div className="pointer-events-none absolute -bottom-0.5 left-1/2 z-30 flex -translate-x-1/2 items-center gap-0.5 rounded-full bg-slate-950/85 px-1.5 py-0.5">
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
        })}
      </div>

      {/* Compact Discovered Biomes Strip */}
      {discoveredBiomes.length > 0 && (
        <div className="relative z-10 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 border-t border-white/[0.06] bg-slate-950/75 px-3 py-1.5 text-[10px] font-bold tracking-wide text-slate-300">
          {discoveredBiomes.map((bv) => (
            <span key={bv.biome} className="inline-flex items-center gap-1.5">
              <span
                className="h-2 w-2 rounded-full"
                style={{
                  backgroundColor: bv.accentHex,
                  boxShadow: `0 0 6px ${bv.accentHex}`,
                }}
              />
              <span>{bv.shortLabel}</span>
            </span>
          ))}
        </div>
      )}
    </div>
  );
};
