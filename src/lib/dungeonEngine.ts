import {
  GATE_THEMES,
  getGateThemeForDepth,
  SHOP_ITEM_BY_ID,
} from '../data/config/dungeon';
import { GEAR_BY_ID } from '../data/config/gear';
import { DEFAULT_DUNGEON_PROGRESS } from './profileMigration';
import type { DungeonProgress, HunterProfile, HunterRank } from '../types/arise';

export const DUNGEON_WIDTH = 13;
export const DUNGEON_HEIGHT = 11;
export const POWER_STRIKE_STAMINA_COST = 18;

export type TileKind = 'wall' | 'floor' | 'portal';
export type VisibilityState = 'unexplored' | 'explored' | 'visible';

export interface GridPoint {
  x: number;
  y: number;
}

export interface DungeonMonster {
  id: string;
  name: string;
  glyph: string;
  isBoss: boolean;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  attack: number;
  defense: number;
  goldDrop: number;
  turnCounter: number;
  charging: boolean;
}

export interface DungeonPickup {
  id: string;
  kind: 'chest' | 'shrine';
  x: number;
  y: number;
  goldAmount: number;
  opened: boolean;
}

export interface PlayerCombatStats {
  maxHp: number;
  maxStamina: number;
  attack: number;
  defense: number;
  critChance: number;
  dodgeChance: number;
  activeWeaponName: string;
  activeWeaponSource: 'quest' | 'shop';
  activeArmorName: string;
  activeArmorSource: 'quest' | 'shop';
  activeCloakName: string;
  activeAccessoryName: string;
}

export interface DungeonLogEntry {
  id: number;
  tone: 'system' | 'player' | 'enemy' | 'loot' | 'heal';
  text: string;
}

export type DungeonRunStatus = 'exploring' | 'victory' | 'defeat';

export interface DungeonRunState {
  depth: number;
  gateRank: HunterRank;
  realmName: string;
  accentHex: string;
  floorHex: string;
  wallHex: string;
  width: number;
  height: number;
  tiles: TileKind[][];
  visibility: VisibilityState[][];
  playerPos: GridPoint;
  portalPos: GridPoint;
  portalUnlocked: boolean;
  playerHp: number;
  playerMaxHp: number;
  playerStamina: number;
  playerMaxStamina: number;
  guarding: boolean;
  stats: PlayerCombatStats;
  monsters: DungeonMonster[];
  pickups: DungeonPickup[];
  goldCollected: number;
  monstersSlain: number;
  turnsElapsed: number;
  healthPotions: number;
  greaterHealthPotions: number;
  staminaPotions: number;
  status: DungeonRunStatus;
  log: DungeonLogEntry[];
  nextLogId: number;
}

export function getNormalizedDungeonProgress(profile: HunterProfile): DungeonProgress {
  return {
    ...DEFAULT_DUNGEON_PROGRESS,
    ...(profile.dungeon ?? {}),
    ownedShopItemIds: Array.isArray(profile.dungeon?.ownedShopItemIds)
      ? [...profile.dungeon.ownedShopItemIds]
      : [],
  };
}

/**
 * Computes the hunter's live combat stats strictly from their exercise level,
 * core stats, unlocked/equipped Exercise-Quest gear, and equipped Store basic gear.
 */
export function computePlayerCombatStats(profile: HunterProfile): PlayerCombatStats {
  const dungeon = getNormalizedDungeonProgress(profile);
  const unlockedSet = new Set(profile.unlockedGearIds);
  const ownedShopSet = new Set(dungeon.ownedShopItemIds);

  const questWeapon = unlockedSet.has(profile.avatar.weaponId)
    ? GEAR_BY_ID[profile.avatar.weaponId]
    : GEAR_BY_ID.weapon_wooden_practice;
  const questArmor = unlockedSet.has(profile.avatar.armorId)
    ? GEAR_BY_ID[profile.avatar.armorId]
    : GEAR_BY_ID.armor_initiate_tunic;
  const questCloak = unlockedSet.has(profile.avatar.cloakId)
    ? GEAR_BY_ID[profile.avatar.cloakId]
    : undefined;
  const questTitle = Object.values(GEAR_BY_ID).find(
    (g) => g.slot === 'title' && g.name === profile.avatar.title && unlockedSet.has(g.id)
  );

  const shopWeapon =
    dungeon.equippedShopWeaponId && ownedShopSet.has(dungeon.equippedShopWeaponId)
      ? SHOP_ITEM_BY_ID[dungeon.equippedShopWeaponId]
      : undefined;
  const shopArmor =
    dungeon.equippedShopArmorId && ownedShopSet.has(dungeon.equippedShopArmorId)
      ? SHOP_ITEM_BY_ID[dungeon.equippedShopArmorId]
      : undefined;
  const shopAccessory =
    dungeon.equippedAccessoryId && ownedShopSet.has(dungeon.equippedAccessoryId)
      ? SHOP_ITEM_BY_ID[dungeon.equippedAccessoryId]
      : undefined;

  // Compare equipped quest weapon vs equipped store weapon: exercise-unlocked quest weapons scale much higher
  const questWepAtk = questWeapon?.combatBonus?.attack ?? 2;
  const shopWepAtk = shopWeapon?.effect?.attack ?? 0;
  const useShopWeapon = Boolean(shopWeapon && shopWepAtk > questWepAtk);

  const questArmDef = questArmor?.combatBonus?.defense ?? 1;
  const questArmHp = questArmor?.combatBonus?.maxHp ?? 8;
  const shopArmDef = shopArmor?.effect?.defense ?? 0;
  const shopArmHp = shopArmor?.effect?.maxHp ?? 0;
  const useShopArmor = Boolean(
    shopArmor && shopArmDef * 4 + shopArmHp > questArmDef * 4 + questArmHp
  );

  const activeWeaponAttack = useShopWeapon ? shopWepAtk : questWepAtk;
  const activeWeaponDef = useShopWeapon ? 0 : (questWeapon?.combatBonus?.defense ?? 0);
  const activeWeaponHp = useShopWeapon ? 0 : (questWeapon?.combatBonus?.maxHp ?? 0);
  const activeWeaponCrit = useShopWeapon ? 0 : (questWeapon?.combatBonus?.critChance ?? 0);

  const activeArmorDef = useShopArmor ? shopArmDef : questArmDef;
  const activeArmorHp = useShopArmor ? shopArmHp : questArmHp;
  const activeArmorAtk = useShopArmor ? 0 : (questArmor?.combatBonus?.attack ?? 0);
  const activeArmorStamina = useShopArmor ? 0 : (questArmor?.combatBonus?.maxStamina ?? 0);

  const cloakDef = questCloak?.combatBonus?.defense ?? 0;
  const cloakStamina = questCloak?.combatBonus?.maxStamina ?? 0;
  const cloakCrit = questCloak?.combatBonus?.critChance ?? 0;

  const titleHp = questTitle?.combatBonus?.maxHp ?? 0;
  const titleStamina = questTitle?.combatBonus?.maxStamina ?? 0;

  const accAtk = shopAccessory?.effect?.attack ?? 0;
  const accDef = shopAccessory?.effect?.defense ?? 0;
  const accHp = shopAccessory?.effect?.maxHp ?? 0;
  const accStamina = shopAccessory?.effect?.maxStamina ?? 0;

  const maxHp =
    60 +
    profile.level * 14 +
    profile.stats.vit * 4 +
    activeArmorHp +
    activeWeaponHp +
    titleHp +
    accHp;

  const maxStamina =
    40 +
    profile.level * 4 +
    profile.stats.end * 3 +
    activeArmorStamina +
    cloakStamina +
    titleStamina +
    accStamina;

  const attack =
    8 +
    profile.level * 3 +
    Math.floor(profile.stats.str * 1.1) +
    activeWeaponAttack +
    activeArmorAtk +
    accAtk;

  const defense =
    2 +
    Math.floor(profile.level * 1.4) +
    Math.floor(profile.stats.vit * 0.45) +
    activeArmorDef +
    activeWeaponDef +
    cloakDef +
    accDef;

  const critChance = Math.min(
    0.48,
    0.06 + profile.stats.agi * 0.005 + activeWeaponCrit + cloakCrit
  );
  const dodgeChance = Math.min(0.28, 0.02 + profile.stats.agi * 0.0035);

  return {
    maxHp,
    maxStamina,
    attack,
    defense,
    critChance,
    dodgeChance,
    activeWeaponName: useShopWeapon
      ? shopWeapon!.name
      : (questWeapon?.name ?? 'Training Wraps'),
    activeWeaponSource: useShopWeapon ? 'shop' : 'quest',
    activeArmorName: useShopArmor
      ? shopArmor!.name
      : (questArmor?.name ?? 'Initiate Training Tunic'),
    activeArmorSource: useShopArmor ? 'shop' : 'quest',
    activeCloakName: questCloak && questCloak.id !== 'cloak_none' ? questCloak.name : 'None',
    activeAccessoryName: shopAccessory ? shopAccessory.name : 'None',
  };
}

function randInt(min: number, max: number, rng: () => number): number {
  return Math.floor(rng() * (max - min + 1)) + min;
}

interface RoomRect {
  x: number;
  y: number;
  w: number;
  h: number;
  cx: number;
  cy: number;
}

function carveCorridor(tiles: TileKind[][], x1: number, y1: number, x2: number, y2: number, rng: () => number) {
  let cx = x1;
  let cy = y1;
  const horizontalFirst = rng() < 0.5;

  if (horizontalFirst) {
    while (cx !== x2) {
      tiles[cy][cx] = 'floor';
      cx += cx < x2 ? 1 : -1;
    }
    while (cy !== y2) {
      tiles[cy][cx] = 'floor';
      cy += cy < y2 ? 1 : -1;
    }
  } else {
    while (cy !== y2) {
      tiles[cy][cx] = 'floor';
      cy += cy < y2 ? 1 : -1;
    }
    while (cx !== x2) {
      tiles[cy][cx] = 'floor';
      cx += cx < x2 ? 1 : -1;
    }
  }
  tiles[y2][x2] = 'floor';
}

function computeDistanceMap(tiles: TileKind[][], start: GridPoint): Map<string, number> {
  const dist = new Map<string, number>();
  const queue: GridPoint[] = [start];
  dist.set(`${start.x},${start.y}`, 0);

  const dirs = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];

  while (queue.length > 0) {
    const cur = queue.shift()!;
    const curDist = dist.get(`${cur.x},${cur.y}`)!;
    for (const [dx, dy] of dirs) {
      const nx = cur.x + dx;
      const ny = cur.y + dy;
      if (nx < 0 || ny < 0 || nx >= DUNGEON_WIDTH || ny >= DUNGEON_HEIGHT) continue;
      if (tiles[ny][nx] === 'wall') continue;
      const key = `${nx},${ny}`;
      if (!dist.has(key)) {
        dist.set(key, curDist + 1);
        queue.push({ x: nx, y: ny });
      }
    }
  }
  return dist;
}

export function updateVisibility(
  tiles: TileKind[][],
  prevVis: VisibilityState[][],
  playerPos: GridPoint,
  radius = 3
): VisibilityState[][] {
  const next: VisibilityState[][] = prevVis.map((row) =>
    row.map((cell) => (cell === 'visible' ? 'explored' : cell))
  );

  for (let y = 0; y < tiles.length; y++) {
    for (let x = 0; x < tiles[0].length; x++) {
      const dx = x - playerPos.x;
      const dy = y - playerPos.y;
      if (dx * dx + dy * dy <= radius * radius + 1) {
        next[y][x] = 'visible';
      }
    }
  }
  return next;
}

/**
 * Generates a fresh randomly-carved roguelike Gate dungeon for the given depth.
 * Difficulty scales exponentially with depth so deeper Gates naturally require
 * real-world exercise levels & quest gear to conquer.
 */
export function generateDungeonRun(
  profile: HunterProfile,
  depth: number,
  rng: () => number = Math.random
): DungeonRunState {
  const safeDepth = Math.max(1, Math.floor(depth));
  const theme = getGateThemeForDepth(safeDepth) ?? GATE_THEMES[0];
  const dungeonProg = getNormalizedDungeonProgress(profile);
  const stats = computePlayerCombatStats(profile);

  const tiles: TileKind[][] = Array.from({ length: DUNGEON_HEIGHT }, () =>
    Array.from({ length: DUNGEON_WIDTH }, () => 'wall')
  );

  // Carve 5 randomized rooms across the grid
  const rooms: RoomRect[] = [];
  for (let attempt = 0; attempt < 36 && rooms.length < 5; attempt++) {
    const w = randInt(2, 4, rng);
    const h = randInt(2, 3, rng);
    const x = randInt(1, DUNGEON_WIDTH - w - 1, rng);
    const y = randInt(1, DUNGEON_HEIGHT - h - 1, rng);

    const overlaps = rooms.some(
      (r) => x <= r.x + r.w && x + w >= r.x && y <= r.y + r.h && y + h >= r.y
    );
    if (overlaps && rooms.length > 0) continue;

    for (let ry = y; ry < y + h; ry++) {
      for (let rx = x; rx < x + w; rx++) {
        tiles[ry][rx] = 'floor';
      }
    }
    rooms.push({
      x,
      y,
      w,
      h,
      cx: Math.floor(x + w / 2),
      cy: Math.floor(y + h / 2),
    });
  }

  // Fallback guaranteed rooms if random attempts were sparse
  if (rooms.length < 2) {
    const r1: RoomRect = { x: 1, y: 1, w: 3, h: 3, cx: 2, cy: 2 };
    const r2: RoomRect = { x: 8, y: 6, w: 3, h: 3, cx: 9, cy: 7 };
    for (const r of [r1, r2]) {
      for (let ry = r.y; ry < r.y + r.h; ry++) {
        for (let rx = r.x; rx < r.x + r.w; rx++) {
          tiles[ry][rx] = 'floor';
        }
      }
    }
    rooms.push(r1, r2);
  }

  // Connect every room in sequence + one extra loop corridor for roguelike exploration
  for (let i = 1; i < rooms.length; i++) {
    carveCorridor(tiles, rooms[i - 1].cx, rooms[i - 1].cy, rooms[i].cx, rooms[i].cy, rng);
  }
  if (rooms.length >= 3) {
    carveCorridor(
      tiles,
      rooms[0].cx,
      rooms[0].cy,
      rooms[rooms.length - 1].cx,
      rooms[rooms.length - 1].cy,
      rng
    );
  }

  const playerPos: GridPoint = { x: rooms[0].cx, y: rooms[0].cy };
  const distMap = computeDistanceMap(tiles, playerPos);

  // Choose farthest reachable floor tile for Exit Gate Portal & Boss
  let portalPos: GridPoint = { x: rooms[rooms.length - 1].cx, y: rooms[rooms.length - 1].cy };
  let maxDist = -1;
  for (const [key, d] of distMap.entries()) {
    if (d > maxDist) {
      maxDist = d;
      const [px, py] = key.split(',').map(Number);
      portalPos = { x: px, y: py };
    }
  }
  tiles[portalPos.y][portalPos.x] = 'portal';

  // Collect candidate reachable floor tiles away from player spawn
  const occupied = new Set<string>([`${playerPos.x},${playerPos.y}`, `${portalPos.x},${portalPos.y}`]);
  const reachableTiles: GridPoint[] = [];
  for (const [key, d] of distMap.entries()) {
    if (d >= 2 && !occupied.has(key)) {
      const [fx, fy] = key.split(',').map(Number);
      reachableTiles.push({ x: fx, y: fy });
    }
  }

  // Shuffle reachable tiles
  for (let i = reachableTiles.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [reachableTiles[i], reachableTiles[j]] = [reachableTiles[j], reachableTiles[i]];
  }

  // Exponential progressive scaling (quietly creates an unbeatable wall if the player doesn't level up via workouts)
  const depthScale = Math.pow(1.31, safeDepth - 1);

  // Place Boss on tile closest to the exit portal (or on portal tile if isolated)
  const bossCandidates = [...reachableTiles].sort(
    (a, b) =>
      Math.abs(a.x - portalPos.x) +
      Math.abs(a.y - portalPos.y) -
      (Math.abs(b.x - portalPos.x) + Math.abs(b.y - portalPos.y))
  );
  const bossTile = bossCandidates[0] ?? portalPos;
  occupied.add(`${bossTile.x},${bossTile.y}`);

  const bossHp = Math.round(36 * depthScale * theme.boss.hpMul);
  const bossAtk = Math.round(13 * depthScale * theme.boss.atkMul);
  const bossDef = Math.round(3.2 * depthScale * theme.boss.defMul);
  const bossGold = Math.round(theme.boss.goldBase * (1 + (safeDepth - 1) * 0.22));

  const monsters: DungeonMonster[] = [
    {
      id: `boss_${safeDepth}`,
      name: theme.boss.name,
      glyph: theme.boss.glyph,
      isBoss: true,
      x: bossTile.x,
      y: bossTile.y,
      hp: bossHp,
      maxHp: bossHp,
      attack: bossAtk,
      defense: bossDef,
      goldDrop: bossGold,
      turnCounter: 0,
      charging: false,
    },
  ];

  // Place 4..6 regular monsters
  const regularCount = Math.min(6, 4 + Math.floor(safeDepth / 3));
  let placed = 0;
  for (const tile of reachableTiles) {
    if (placed >= regularCount) break;
    const key = `${tile.x},${tile.y}`;
    if (occupied.has(key)) continue;
    occupied.add(key);

    const template = theme.enemies[Math.floor(rng() * theme.enemies.length)];
    const mHp = Math.round(36 * depthScale * template.hpMul);
    const mAtk = Math.round(13 * depthScale * template.atkMul);
    const mDef = Math.round(3.2 * depthScale * template.defMul);
    const mGold = Math.round(template.goldBase * (1 + (safeDepth - 1) * 0.18));

    monsters.push({
      id: `mob_${safeDepth}_${placed}`,
      name: template.name,
      glyph: template.glyph,
      isBoss: false,
      x: tile.x,
      y: tile.y,
      hp: mHp,
      maxHp: mHp,
      attack: mAtk,
      defense: mDef,
      goldDrop: mGold,
      turnCounter: 0,
      charging: false,
    });
    placed += 1;
  }

  // Place 2..3 Gold Chests + 1 Mana Fountain shrine
  const pickups: DungeonPickup[] = [];
  const chestTarget = 2 + (safeDepth % 2);
  let chestsPlaced = 0;
  let shrinePlaced = false;

  for (const tile of reachableTiles) {
    const key = `${tile.x},${tile.y}`;
    if (occupied.has(key)) continue;
    if (chestsPlaced < chestTarget) {
      occupied.add(key);
      pickups.push({
        id: `chest_${safeDepth}_${chestsPlaced}`,
        kind: 'chest',
        x: tile.x,
        y: tile.y,
        goldAmount: Math.round((22 + safeDepth * 14) * (0.85 + rng() * 0.35)),
        opened: false,
      });
      chestsPlaced += 1;
    } else if (!shrinePlaced) {
      occupied.add(key);
      pickups.push({
        id: `shrine_${safeDepth}`,
        kind: 'shrine',
        x: tile.x,
        y: tile.y,
        goldAmount: 0,
        opened: false,
      });
      shrinePlaced = true;
      break;
    }
  }

  const emptyVis: VisibilityState[][] = Array.from({ length: DUNGEON_HEIGHT }, () =>
    Array.from({ length: DUNGEON_WIDTH }, () => 'unexplored')
  );
  const visibility = updateVisibility(tiles, emptyVis, playerPos, 3);

  return {
    depth: safeDepth,
    gateRank: theme.rank,
    realmName: theme.realmName,
    accentHex: theme.accentHex,
    floorHex: theme.floorHex,
    wallHex: theme.wallHex,
    width: DUNGEON_WIDTH,
    height: DUNGEON_HEIGHT,
    tiles,
    visibility,
    playerPos,
    portalPos,
    portalUnlocked: false,
    playerHp: stats.maxHp,
    playerMaxHp: stats.maxHp,
    playerStamina: stats.maxStamina,
    playerMaxStamina: stats.maxStamina,
    guarding: false,
    stats,
    monsters,
    pickups,
    goldCollected: 0,
    monstersSlain: 0,
    turnsElapsed: 0,
    healthPotions: dungeonProg.healthPotions,
    greaterHealthPotions: dungeonProg.greaterHealthPotions,
    staminaPotions: dungeonProg.staminaPotions,
    status: 'exploring',
    log: [
      {
        id: 1,
        tone: 'system',
        text: `Entered Gate ${safeDepth} (${theme.rank}-Rank · ${theme.realmName}). Defeat ${theme.boss.name} to open the exit portal.`,
      },
    ],
    nextLogId: 2,
  };
}

function appendLog(
  log: DungeonLogEntry[],
  nextId: number,
  tone: DungeonLogEntry['tone'],
  text: string
): { log: DungeonLogEntry[]; nextLogId: number } {
  const updated = [{ id: nextId, tone, text }, ...log].slice(0, 18);
  return { log: updated, nextLogId: nextId + 1 };
}

export interface DungeonStepResult {
  state: DungeonRunState;
  events: Array<'step' | 'hit' | 'crit' | 'hurt' | 'gold' | 'potion' | 'guard' | 'victory' | 'defeat'>;
}

function runEnemyTurns(
  state: DungeonRunState,
  rng: () => number,
  events: DungeonStepResult['events']
): DungeonRunState {
  if (state.status !== 'exploring') return state;

  let playerHp = state.playerHp;
  let log = state.log;
  let nextLogId = state.nextLogId;
  const occupied = new Set<string>(
    state.monsters.map((m) => `${m.x},${m.y}`)
  );

  const nextMonsters = state.monsters.map((monster) => {
    if (playerHp <= 0) return monster;
    const m = { ...monster, turnCounter: monster.turnCounter + 1 };
    const dist = Math.abs(m.x - state.playerPos.x) + Math.abs(m.y - state.playerPos.y);

    // Adjacent -> attack player (or boss telegraph every 3rd turn)
    if (dist === 1) {
      if (m.isBoss && !m.charging && m.turnCounter % 3 === 0) {
        m.charging = true;
        const entry = appendLog(
          log,
          nextLogId,
          'enemy',
          `${m.name} gathers dark mana for a crushing strike! Guard to brace.`
        );
        log = entry.log;
        nextLogId = entry.nextLogId;
        return m;
      }

      // Dodge check
      if (!m.charging && rng() < state.stats.dodgeChance) {
        const entry = appendLog(log, nextLogId, 'player', `Dodged ${m.name}'s strike!`);
        log = entry.log;
        nextLogId = entry.nextLogId;
        return m;
      }

      const rawAtk = m.charging ? Math.round(m.attack * 1.65) : m.attack;
      const wasCharging = m.charging;
      m.charging = false;

      const mitigated = Math.max(1, Math.round(rawAtk - state.stats.defense * 0.72));
      const finalDamage = state.guarding ? Math.max(1, Math.round(mitigated * 0.48)) : mitigated;
      playerHp = Math.max(0, playerHp - finalDamage);
      events.push('hurt');

      const entry = appendLog(
        log,
        nextLogId,
        'enemy',
        `${m.name} ${wasCharging ? 'unleashes a heavy blow' : 'strikes'} for ${finalDamage} damage${state.guarding ? ' (guarded)' : ''}.`
      );
      log = entry.log;
      nextLogId = entry.nextLogId;
      return m;
    }

    // Aggro chase when player is within 5 tiles
    if (dist <= 5) {
      m.charging = false;
      const dx = Math.sign(state.playerPos.x - m.x);
      const dy = Math.sign(state.playerPos.y - m.y);
      const candidates: GridPoint[] =
        Math.abs(state.playerPos.x - m.x) >= Math.abs(state.playerPos.y - m.y)
          ? [
              { x: m.x + dx, y: m.y },
              { x: m.x, y: m.y + dy },
            ]
          : [
              { x: m.x, y: m.y + dy },
              { x: m.x + dx, y: m.y },
            ];

      for (const c of candidates) {
        if (c.x === m.x && c.y === m.y) continue;
        if (c.x < 0 || c.y < 0 || c.x >= state.width || c.y >= state.height) continue;
        if (state.tiles[c.y][c.x] === 'wall') continue;
        if (c.x === state.playerPos.x && c.y === state.playerPos.y) continue;
        const cKey = `${c.x},${c.y}`;
        if (occupied.has(cKey)) continue;

        occupied.delete(`${m.x},${m.y}`);
        occupied.add(cKey);
        m.x = c.x;
        m.y = c.y;
        break;
      }
    }

    return m;
  });

  let status: DungeonRunStatus = state.status;
  if (playerHp <= 0) {
    status = 'defeat';
    events.push('defeat');
    const entry = appendLog(
      log,
      nextLogId,
      'enemy',
      `Fallen inside Gate ${state.depth}. Emergency recall recovered ${Math.floor(state.goldCollected * 0.5)} Gold.`
    );
    log = entry.log;
    nextLogId = entry.nextLogId;
  }

  return {
    ...state,
    playerHp,
    guarding: false,
    monsters: nextMonsters,
    status,
    log,
    nextLogId,
  };
}

export function stepPlayerMoveOrAttack(
  prevState: DungeonRunState,
  dx: number,
  dy: number,
  rng: () => number = Math.random
): DungeonStepResult {
  if (prevState.status !== 'exploring') {
    return { state: prevState, events: [] };
  }

  const nx = prevState.playerPos.x + dx;
  const ny = prevState.playerPos.y + dy;
  if (nx < 0 || ny < 0 || nx >= prevState.width || ny >= prevState.height) {
    return { state: prevState, events: [] };
  }
  if (prevState.tiles[ny][nx] === 'wall') {
    return { state: prevState, events: [] };
  }

  const events: DungeonStepResult['events'] = [];
  let state: DungeonRunState = {
    ...prevState,
    guarding: false,
    turnsElapsed: prevState.turnsElapsed + 1,
  };

  // Check for monster at target tile -> Basic Attack
  const targetMonster = state.monsters.find((m) => m.x === nx && m.y === ny);
  if (targetMonster) {
    const isCrit = rng() < state.stats.critChance;
    const rawDamage = Math.max(
      1,
      Math.round((state.stats.attack - targetMonster.defense * 0.65) * (isCrit ? 1.65 : 1))
    );
    events.push(isCrit ? 'crit' : 'hit');

    const remainingHp = targetMonster.hp - rawDamage;
    let monsters = state.monsters;
    let goldCollected = state.goldCollected;
    let monstersSlain = state.monstersSlain;
    let portalUnlocked = state.portalUnlocked;
    let log = state.log;
    let nextLogId = state.nextLogId;

    if (remainingHp <= 0) {
      monsters = state.monsters.filter((m) => m.id !== targetMonster.id);
      goldCollected += targetMonster.goldDrop;
      monstersSlain += 1;
      events.push('gold');
      if (targetMonster.isBoss) {
        portalUnlocked = true;
      }
      const entry = appendLog(
        log,
        nextLogId,
        'loot',
        `Slain ${targetMonster.name}${isCrit ? ' (CRIT!)' : ''} for ${rawDamage} dmg · +${targetMonster.goldDrop} Gold${targetMonster.isBoss ? ' · Exit Gate Unlocked!' : ''}`
      );
      log = entry.log;
      nextLogId = entry.nextLogId;
    } else {
      monsters = state.monsters.map((m) =>
        m.id === targetMonster.id ? { ...m, hp: remainingHp } : m
      );
      const entry = appendLog(
        log,
        nextLogId,
        'player',
        `Hit ${targetMonster.name}${isCrit ? ' (CRIT!)' : ''} for ${rawDamage} dmg (${remainingHp}/${targetMonster.maxHp} HP).`
      );
      log = entry.log;
      nextLogId = entry.nextLogId;
    }

    state = {
      ...state,
      playerStamina: Math.min(state.playerMaxStamina, state.playerStamina + 4),
      monsters,
      goldCollected,
      monstersSlain,
      portalUnlocked,
      log,
      nextLogId,
    };

    state = runEnemyTurns(state, rng, events);
    return { state, events };
  }

  // Move to open floor/portal tile
  events.push('step');
  const nextPos: GridPoint = { x: nx, y: ny };
  const visibility = updateVisibility(state.tiles, state.visibility, nextPos, 3);
  let pickups = state.pickups;
  let goldCollected = state.goldCollected;
  let playerHp = state.playerHp;
  let playerStamina = Math.min(state.playerMaxStamina, state.playerStamina + 3);
  let log = state.log;
  let nextLogId = state.nextLogId;

  const pickup = state.pickups.find((p) => !p.opened && p.x === nx && p.y === ny);
  if (pickup) {
    pickups = state.pickups.map((p) => (p.id === pickup.id ? { ...p, opened: true } : p));
    if (pickup.kind === 'chest') {
      goldCollected += pickup.goldAmount;
      events.push('gold');
      const entry = appendLog(
        log,
        nextLogId,
        'loot',
        `Opened treasure chest · +${pickup.goldAmount} Gold.`
      );
      log = entry.log;
      nextLogId = entry.nextLogId;
    } else {
      const hpRestore = Math.round(state.playerMaxHp * 0.35);
      const stamRestore = Math.round(state.playerMaxStamina * 0.45);
      playerHp = Math.min(state.playerMaxHp, playerHp + hpRestore);
      playerStamina = Math.min(state.playerMaxStamina, playerStamina + stamRestore);
      events.push('potion');
      const entry = appendLog(
        log,
        nextLogId,
        'heal',
        `Mana Fountain restored +${hpRestore} HP and +${stamRestore} Stamina.`
      );
      log = entry.log;
      nextLogId = entry.nextLogId;
    }
  }

  // Entering unlocked exit portal clears the Gate!
  if (state.tiles[ny][nx] === 'portal') {
    if (state.portalUnlocked) {
      const clearBounty = Math.round(35 + state.depth * 22);
      goldCollected += clearBounty;
      events.push('victory');
      const entry = appendLog(
        log,
        nextLogId,
        'system',
        `Gate ${state.depth} Cleared! Gate Bounty: +${clearBounty} Gold.`
      );
      return {
        state: {
          ...state,
          playerPos: nextPos,
          visibility,
          pickups,
          goldCollected,
          playerHp,
          playerStamina,
          status: 'victory',
          log: entry.log,
          nextLogId: entry.nextLogId,
        },
        events,
      };
    } else {
      const entry = appendLog(
        log,
        nextLogId,
        'system',
        'Exit Gate is sealed. Defeat the Gate Boss to open the portal.'
      );
      log = entry.log;
      nextLogId = entry.nextLogId;
    }
  }

  state = {
    ...state,
    playerPos: nextPos,
    visibility,
    pickups,
    goldCollected,
    playerHp,
    playerStamina,
    log,
    nextLogId,
  };

  state = runEnemyTurns(state, rng, events);
  return { state, events };
}

/**
 * Heavy Stamina skill: strikes all adjacent enemies with armor-piercing damage.
 */
export function performPowerStrike(
  prevState: DungeonRunState,
  rng: () => number = Math.random
): DungeonStepResult {
  if (prevState.status !== 'exploring') {
    return { state: prevState, events: [] };
  }
  if (prevState.playerStamina < POWER_STRIKE_STAMINA_COST) {
    const entry = appendLog(
      prevState.log,
      prevState.nextLogId,
      'system',
      `Need ${POWER_STRIKE_STAMINA_COST} Stamina for Power Strike. Guard or drink a Stamina Potion.`
    );
    return {
      state: { ...prevState, log: entry.log, nextLogId: entry.nextLogId },
      events: [],
    };
  }

  const adjacent = prevState.monsters.filter(
    (m) => Math.abs(m.x - prevState.playerPos.x) + Math.abs(m.y - prevState.playerPos.y) === 1
  );
  if (adjacent.length === 0) {
    const entry = appendLog(
      prevState.log,
      prevState.nextLogId,
      'system',
      'No adjacent monsters in range for Power Strike.'
    );
    return {
      state: { ...prevState, log: entry.log, nextLogId: entry.nextLogId },
      events: [],
    };
  }

  const events: DungeonStepResult['events'] = ['crit'];
  let monsters = [...prevState.monsters];
  let goldCollected = prevState.goldCollected;
  let monstersSlain = prevState.monstersSlain;
  let portalUnlocked = prevState.portalUnlocked;
  let log = prevState.log;
  let nextLogId = prevState.nextLogId;

  for (const target of adjacent) {
    const dmg = Math.max(
      2,
      Math.round(prevState.stats.attack * 1.85 - target.defense * 0.4)
    );
    const rem = target.hp - dmg;
    if (rem <= 0) {
      monsters = monsters.filter((m) => m.id !== target.id);
      goldCollected += target.goldDrop;
      monstersSlain += 1;
      events.push('gold');
      if (target.isBoss) portalUnlocked = true;
      const entry = appendLog(
        log,
        nextLogId,
        'loot',
        `Power Strike cleaved ${target.name} for ${dmg} dmg · +${target.goldDrop} Gold${target.isBoss ? ' · Exit Gate Unlocked!' : ''}`
      );
      log = entry.log;
      nextLogId = entry.nextLogId;
    } else {
      monsters = monsters.map((m) => (m.id === target.id ? { ...m, hp: rem } : m));
      const entry = appendLog(
        log,
        nextLogId,
        'player',
        `Power Strike hit ${target.name} for ${dmg} dmg (${rem}/${target.maxHp} HP).`
      );
      log = entry.log;
      nextLogId = entry.nextLogId;
    }
  }

  let nextState: DungeonRunState = {
    ...prevState,
    playerStamina: prevState.playerStamina - POWER_STRIKE_STAMINA_COST,
    guarding: false,
    turnsElapsed: prevState.turnsElapsed + 1,
    monsters,
    goldCollected,
    monstersSlain,
    portalUnlocked,
    log,
    nextLogId,
  };

  nextState = runEnemyTurns(nextState, rng, events);
  return { state: nextState, events };
}

export function performGuardTurn(
  prevState: DungeonRunState,
  rng: () => number = Math.random
): DungeonStepResult {
  if (prevState.status !== 'exploring') {
    return { state: prevState, events: [] };
  }
  const events: DungeonStepResult['events'] = ['guard'];
  const stamGain = 18;
  const entry = appendLog(
    prevState.log,
    prevState.nextLogId,
    'player',
    `Braced stance: incoming damage halved this turn (+${stamGain} Stamina).`
  );

  const guardedState: DungeonRunState = {
    ...prevState,
    guarding: true,
    playerStamina: Math.min(prevState.playerMaxStamina, prevState.playerStamina + stamGain),
    turnsElapsed: prevState.turnsElapsed + 1,
    log: entry.log,
    nextLogId: entry.nextLogId,
  };

  const afterEnemies = runEnemyTurns(guardedState, rng, events);
  return { state: afterEnemies, events };
}

export function useDungeonPotion(
  prevState: DungeonRunState,
  kind: 'health' | 'greater_health' | 'stamina'
): DungeonStepResult {
  if (prevState.status !== 'exploring') {
    return { state: prevState, events: [] };
  }

  if (kind === 'health') {
    if (prevState.healthPotions <= 0 || prevState.playerHp >= prevState.playerMaxHp) {
      return { state: prevState, events: [] };
    }
    const heal = Math.max(15, Math.round(prevState.playerMaxHp * 0.45));
    const nextHp = Math.min(prevState.playerMaxHp, prevState.playerHp + heal);
    const entry = appendLog(
      prevState.log,
      prevState.nextLogId,
      'heal',
      `Drank Health Potion (+${nextHp - prevState.playerHp} HP).`
    );
    return {
      state: {
        ...prevState,
        playerHp: nextHp,
        healthPotions: prevState.healthPotions - 1,
        log: entry.log,
        nextLogId: entry.nextLogId,
      },
      events: ['potion'],
    };
  }

  if (kind === 'greater_health') {
    if (prevState.greaterHealthPotions <= 0 || prevState.playerHp >= prevState.playerMaxHp) {
      return { state: prevState, events: [] };
    }
    const heal = Math.max(30, Math.round(prevState.playerMaxHp * 0.85));
    const nextHp = Math.min(prevState.playerMaxHp, prevState.playerHp + heal);
    const entry = appendLog(
      prevState.log,
      prevState.nextLogId,
      'heal',
      `Drank Greater Health Elixir (+${nextHp - prevState.playerHp} HP).`
    );
    return {
      state: {
        ...prevState,
        playerHp: nextHp,
        greaterHealthPotions: prevState.greaterHealthPotions - 1,
        log: entry.log,
        nextLogId: entry.nextLogId,
      },
      events: ['potion'],
    };
  }

  if (prevState.staminaPotions <= 0 || prevState.playerStamina >= prevState.playerMaxStamina) {
    return { state: prevState, events: [] };
  }
  const restore = Math.max(18, Math.round(prevState.playerMaxStamina * 0.6));
  const nextStam = Math.min(prevState.playerMaxStamina, prevState.playerStamina + restore);
  const entry = appendLog(
    prevState.log,
    prevState.nextLogId,
    'heal',
    `Drank Stamina Potion (+${nextStam - prevState.playerStamina} Stamina).`
  );
  return {
    state: {
      ...prevState,
      playerStamina: nextStam,
      staminaPotions: prevState.staminaPotions - 1,
      log: entry.log,
      nextLogId: entry.nextLogId,
    },
    events: ['potion'],
  };
}

/**
 * Merges a completed or failed dungeon run's Gold, potions used, and highest gate cleared
 * into persistent DungeonProgress (NEVER grants XP or levels!).
 */
export function applyDungeonRunOutcome(
  current: DungeonProgress,
  run: DungeonRunState
): DungeonProgress {
  const earnedGold =
    run.status === 'victory' ? run.goldCollected : Math.floor(run.goldCollected * 0.5);

  return {
    ...current,
    gold: Math.min(100_000_000, current.gold + earnedGold),
    highestGateCleared:
      run.status === 'victory'
        ? Math.max(current.highestGateCleared, run.depth)
        : current.highestGateCleared,
    totalMonstersSlain: current.totalMonstersSlain + run.monstersSlain,
    totalRuns: current.totalRuns + 1,
    healthPotions: run.healthPotions,
    greaterHealthPotions: run.greaterHealthPotions,
    staminaPotions: run.staminaPotions,
  };
}

/**
 * Purchases a consumable or basic gear item from the in-game Store using Dungeon Gold.
 */
export function purchaseDungeonShopItem(
  current: DungeonProgress,
  itemId: string
): { next: DungeonProgress; message: string } | { error: string } {
  const item = SHOP_ITEM_BY_ID[itemId];
  if (!item) return { error: 'Unknown store item.' };
  if (current.gold < item.cost) {
    return { error: `Not enough Gold (need ${item.cost}g).` };
  }

  if (item.category === 'consumable') {
    const next = { ...current, gold: current.gold - item.cost };
    if (item.id === 'potion_health') {
      next.healthPotions = Math.min(999, next.healthPotions + 1);
    } else if (item.id === 'potion_greater_health') {
      next.greaterHealthPotions = Math.min(999, next.greaterHealthPotions + 1);
    } else if (item.id === 'potion_stamina') {
      next.staminaPotions = Math.min(999, next.staminaPotions + 1);
    }
    return { next, message: `Purchased ${item.name}.` };
  }

  if (current.ownedShopItemIds.includes(item.id)) {
    return { error: 'You already own this equipment.' };
  }

  const next: DungeonProgress = {
    ...current,
    gold: current.gold - item.cost,
    ownedShopItemIds: [...current.ownedShopItemIds, item.id],
  };

  if (item.category === 'weapon') {
    next.equippedShopWeaponId = item.id;
  } else if (item.category === 'armor') {
    next.equippedShopArmorId = item.id;
  } else if (item.category === 'accessory') {
    next.equippedAccessoryId = item.id;
  }

  return { next, message: `Purchased and equipped ${item.name}.` };
}

export function equipOwnedShopItem(
  current: DungeonProgress,
  itemId: string
): DungeonProgress {
  const item = SHOP_ITEM_BY_ID[itemId];
  if (!item || !current.ownedShopItemIds.includes(itemId)) return current;
  if (item.category === 'weapon') {
    return { ...current, equippedShopWeaponId: itemId };
  }
  if (item.category === 'armor') {
    return { ...current, equippedShopArmorId: itemId };
  }
  if (item.category === 'accessory') {
    return { ...current, equippedAccessoryId: itemId };
  }
  return current;
}
