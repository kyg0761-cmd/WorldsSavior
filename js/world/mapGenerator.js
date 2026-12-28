import { ENEMY_TYPES } from '../data/stages.js';

export const TILE_SIZE = 32;

// Tile codes
export const TILE = {
  FLOOR: 0,
  WALL: 1,
  PATH: 2,
  CAMP: 3,
  BOSS: 4,
  ACCENT_WALL: 5,
  STONE_WALL: 6,
  GOBLIN_WALL: 7
};

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function carveCircle(tiles, zoneGrid, w, h, cx, cy, r, tileVal, zoneIdx = null) {
  const r2 = r * r;
  for (let y = Math.max(1, Math.floor(cy - r)); y <= Math.min(h - 2, Math.ceil(cy + r)); y++) {
    for (let x = Math.max(1, Math.floor(cx - r)); x <= Math.min(w - 2, Math.ceil(cx + r)); x++) {
      const dx = x - cx;
      const dy = y - cy;
      if (dx * dx + dy * dy <= r2) {
        tiles[y * w + x] = tileVal;
        if (zoneIdx !== null) zoneGrid[y * w + x] = zoneIdx;
      }
    }
  }
}

function carveRing(tiles, zoneGrid, w, h, cx, cy, innerR, outerR, tileVal, zoneIdx = null) {
  const in2 = innerR * innerR;
  const out2 = outerR * outerR;
  for (let y = Math.max(1, Math.floor(cy - outerR)); y <= Math.min(h - 2, Math.ceil(cy + outerR)); y++) {
    for (let x = Math.max(1, Math.floor(cx - outerR)); x <= Math.min(w - 2, Math.ceil(cx + outerR)); x++) {
      const dx = x - cx;
      const dy = y - cy;
      const d2 = dx * dx + dy * dy;
      if (d2 >= in2 && d2 <= out2) {
        tiles[y * w + x] = tileVal;
        if (zoneIdx !== null) zoneGrid[y * w + x] = zoneIdx;
      }
    }
  }
}

function carveTunnel(tiles, zoneGrid, w, h, x0, y0, x1, y1, radius, tileVal, rng, zoneIdx = null) {
  const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) * 2 + 1;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const wobbleX = Math.sin(t * Math.PI * 3) * (rng() - 0.5) * 2.2;
    const wobbleY = Math.cos(t * Math.PI * 3) * (rng() - 0.5) * 2.2;
    const cx = Math.round(x0 + (x1 - x0) * t + wobbleX);
    const cy = Math.round(y0 + (y1 - y0) * t + wobbleY);
    carveCircle(tiles, zoneGrid, w, h, cx, cy, radius, tileVal, zoneIdx);
  }
}

export function isWalkableTile(tile) {
  return tile === TILE.FLOOR || tile === TILE.PATH || tile === TILE.CAMP || tile === TILE.BOSS;
}

export function createEnemyInstance(typeId, x, y, zoneTier, uid, extra = {}) {
  const def = ENEMY_TYPES[typeId];
  if (!def) return null;
  const scale = 1 + Math.max(0, zoneTier - 1) * 0.14;
  // HP represents anatomical body size, so it stays true to the monster species across zones!
  const hp = def.hp;
  const baseTough = def.toughness ?? 25;
  const zoneToughBonus = (def.isBoss || def.isElite || baseTough === 0) ? 0 : Math.max(0, zoneTier - 1) * 5;
  return {
    uid,
    typeId,
    name: def.name,
    level: def.level || 1,
    sprite: def.sprite,
    x,
    y,
    spawnX: x,
    spawnY: y,
    radius: def.radius,
    hp,
    maxHp: hp,
    physAtk: Math.round(def.physAtk * (def.isBoss || def.isElite ? 1 : scale)),
    magAtk: Math.round(def.magAtk * (def.isBoss || def.isElite ? 1 : scale)),
    defense: def.hardness ?? def.defense ?? 0,
    hardness: def.hardness ?? def.defense ?? 0,
    toughness: baseTough + zoneToughBonus,
    magDef: def.magDef ?? 0,
    magRes: def.magRes ?? 0.05,
    magWeak: def.magWeak || 1,
    evasion: def.evasion,
    accuracy: def.accuracy,
    speed: def.speed,
    aggroRange: def.aggroRange,
    attackRange: def.attackRange,
    attackCooldown: def.attackCooldown,
    noWindup: !!def.noWindup,
    swordThrust: !!def.swordThrust,
    cdTimer: 0.4 + Math.random() * 0.5,
    specialTimer: 3.6 + Math.random() * 1.5,
    ai: def.ai,
    projectileColor: def.projectileColor || '#f97316',
    projectileSpeed: def.projectileSpeed || 240,
    isElite: !!def.isElite,
    isBoss: !!def.isBoss,
    stealthed: !!def.stealthed,
    revealed: !def.stealthed,
    exp: Math.round(def.exp * (def.isBoss || def.isElite ? 1 : 1 + Math.max(0, zoneTier - 1) * 0.18)),
    gold: def.gold,
    dropChance: def.dropChance,
    tier: zoneTier,
    dead: false,
    hitFlash: 0,
    slowTimer: 0,
    poisonTimer: 0,
    poisonDps: 0,
    facing: 1,
    attackWindup: null,
    thrustAnim: null,
    dashAnim: null,
    telegraph: null,
    campId: extra.campId || null,
    raidMode: !!extra.raidMode,
    raidTargetType: extra.raidTargetType || null,
    raidTargetId: extra.raidTargetId || null
  };
}

export function createAllyInstance(kind, x, y, homeId, uid) {
  const isKnight = kind === 'knight';
  return {
    uid,
    kind,
    name: isKnight ? '왕국 기사' : '마을 경비병',
    sprite: isKnight ? 'guard_knight' : 'guard_village',
    homeId,
    x,
    y,
    homeX: x,
    homeY: y,
    radius: isKnight ? 14 : 13,
    hp: isKnight ? 115 : 100, // 성인 인간 체구 기준 HP (갑옷 단단함·단련된 질김으로 방어!)
    maxHp: isKnight ? 115 : 100,
    physAtk: isKnight ? 36 : 24,
    defense: isKnight ? 10 : 7,
    hardness: isKnight ? 10 : 7,
    toughness: isKnight ? 120 : 60,
    magDef: isKnight ? 5 : 3,
    magRes: 0.12,
    heaviness: isKnight ? 4 : 2,
    sharpness: isKnight ? 0.14 : 0.10,
    speed: isKnight ? 136 : 126,
    attackRange: 42,
    attackCd: 0,
    hitFlash: 0,
    facing: 1,
    dead: false
  };
}

export function generateWorldMap(stage, seed = Math.floor(Math.random() * 1e9)) {
  const rng = mulberry32(seed);
  const w = stage.width;
  const h = stage.height;
  const tiles = new Uint8Array(w * h);
  const zoneGrid = new Uint8Array(w * h);
  const decor = [];
  const buildings = [];
  const villages = [];
  const goblinCamps = [];
  const allies = [];
  let kingdom = null;
  let colony = null;

  let enemyUid = 1;
  let allyUid = 1;
  let chestId = 1;
  const enemies = [];
  const chests = [];
  const npcs = [];

  const campCenter = stage.mapType === 'open_kingdom'
    ? { x: 18, y: h - 18 }
    : { x: 10, y: h - 10 };
  const bossCenter = stage.mapType === 'open_kingdom'
    ? { x: w - 21, y: 21 }
    : { x: w - 12, y: 12 };

  if (stage.mapType === 'open_kingdom') {
    // =========================================================================
    // STAGE 1: VAST 150x120 HUMAN KINGDOM OPEN WORLD
    // =========================================================================
    tiles.fill(TILE.FLOOR);

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (x <= 2 || y <= 2 || x >= w - 3 || y >= h - 3) {
          tiles[y * w + x] = TILE.WALL;
        }
      }
    }

    const maxDist = Math.hypot(bossCenter.x - campCenter.x, bossCenter.y - campCenter.y);
    for (let y = 3; y < h - 3; y++) {
      for (let x = 3; x < w - 3; x++) {
        const dCamp = Math.hypot(x - campCenter.x, y - campCenter.y);
        const dBoss = Math.hypot(x - bossCenter.x, y - bossCenter.y);
        const progress = dCamp / maxDist;
        if (dCamp <= 12) {
          zoneGrid[y * w + x] = 0;
        } else if (dBoss <= 17) {
          zoneGrid[y * w + x] = 5;
        } else if (progress < 0.36) {
          zoneGrid[y * w + x] = 2;
        } else if (progress < 0.68) {
          zoneGrid[y * w + x] = 3;
        } else {
          zoneGrid[y * w + x] = 4;
        }
      }
    }

    for (let i = 0; i < 190; i++) {
      const cx = 5 + Math.floor(rng() * (w - 10));
      const cy = 5 + Math.floor(rng() * (h - 10));
      const z = zoneGrid[cy * w + cx];
      if (z === 0 || z === 5) continue;
      const rad = z === 3 ? 2.2 + rng() * 3.1 : 1.3 + rng() * 2.1;
      const wallType = rng() < 0.10 && z === 2 ? TILE.ACCENT_WALL : TILE.WALL;
      carveCircle(tiles, zoneGrid, w, h, cx, cy, rad, wallType, null);
    }

    const villageDefs = [
      { id: 'v_meadow', name: '밀밭 마을', tx: Math.round(48 + (rng() - 0.5) * 6), ty: Math.round(h - 24 + (rng() - 0.5) * 6) },
      { id: 'v_north', name: '숲길 마을', tx: Math.round(30 + (rng() - 0.5) * 6), ty: Math.round(h - 60 + (rng() - 0.5) * 6) },
      { id: 'v_cross', name: '강변 교차로 마을', tx: Math.round(76 + (rng() - 0.5) * 6), ty: Math.round(h - 54 + (rng() - 0.5) * 6) },
      { id: 'v_frontier', name: '변경 요새 마을', tx: Math.round(104 + (rng() - 0.5) * 5), ty: Math.round(h - 76 + (rng() - 0.5) * 5) }
    ];

    // Human Kingdom Capital (Stone Walls + Gates + Courtyard)
    carveCircle(tiles, zoneGrid, w, h, campCenter.x, campCenter.y, 12.2, TILE.STONE_WALL, 0);
    carveCircle(tiles, zoneGrid, w, h, campCenter.x, campCenter.y, 10.2, TILE.CAMP, 0);

    kingdom = {
      id: 'human_kingdom',
      name: '인간 왕국 성채',
      x: campCenter.x * TILE_SIZE,
      y: campCenter.y * TILE_SIZE,
      tileX: campCenter.x,
      tileY: campCenter.y,
      radius: 11 * TILE_SIZE,
      gates: [
        {
          name: '동문',
          outX: (campCenter.x + 13.5) * TILE_SIZE,
          outY: campCenter.y * TILE_SIZE,
          x: (campCenter.x + 11) * TILE_SIZE,
          y: campCenter.y * TILE_SIZE,
          inX: (campCenter.x + 7.5) * TILE_SIZE,
          inY: campCenter.y * TILE_SIZE
        },
        {
          name: '북문',
          outX: campCenter.x * TILE_SIZE,
          outY: (campCenter.y - 13.5) * TILE_SIZE,
          x: campCenter.x * TILE_SIZE,
          y: (campCenter.y - 11) * TILE_SIZE,
          inX: campCenter.x * TILE_SIZE,
          inY: (campCenter.y - 7.5) * TILE_SIZE
        }
      ],
      hp: 1400,
      maxHp: 1400,
      fallen: false,
      reinforceTimer: 35
    };
    buildings.push(
      { sprite: 'castle_banner', x: campCenter.x * TILE_SIZE, y: (campCenter.y - 5.5) * TILE_SIZE, size: 52, label: '인간 왕국 성채' },
      { sprite: 'house', x: (campCenter.x - 5.5) * TILE_SIZE, y: (campCenter.y - 4) * TILE_SIZE, size: 46 },
      { sprite: 'house', x: (campCenter.x + 5.5) * TILE_SIZE, y: (campCenter.y - 4) * TILE_SIZE, size: 46 },
      { sprite: 'house', x: (campCenter.x - 5.5) * TILE_SIZE, y: (campCenter.y + 3.5) * TILE_SIZE, size: 44 },
      { sprite: 'house', x: (campCenter.x + 5.5) * TILE_SIZE, y: (campCenter.y + 3.5) * TILE_SIZE, size: 44 }
    );

    npcs.push(
      { id: 'campfire', kind: 'campfire', name: '왕국 광장 모닥불', sprite: 'campfire', x: campCenter.x * TILE_SIZE, y: campCenter.y * TILE_SIZE, tab: 'rest' },
      { id: 'merchant', kind: 'merchant', name: '왕국 보급 상인', sprite: 'npc_merchant', x: (campCenter.x - 3.2) * TILE_SIZE, y: (campCenter.y - 1.2) * TILE_SIZE, tab: 'shop' },
      { id: 'smith', kind: 'smith', name: '왕실 대장장이', sprite: 'npc_smith', x: (campCenter.x + 3.2) * TILE_SIZE, y: (campCenter.y - 1.2) * TILE_SIZE, tab: 'smith' }
    );

    // Royal Knights stationed slightly deeper INSIDE the Kingdom walls so they don't kill-steal outside meadow mobs!
    const knightOffsets = [
      [0, -6.8], [6.8, 0], [5.8, -2.2], [2.2, -5.8], [3.5, 3.0]
    ];
    for (const [ox, oy] of knightOffsets) {
      allies.push(createAllyInstance('knight', (campCenter.x + ox) * TILE_SIZE, (campCenter.y + oy) * TILE_SIZE, 'human_kingdom', `ally_${allyUid++}`));
    }

    // Massive Goblin Colony Stronghold (Northeast)
    carveCircle(tiles, zoneGrid, w, h, bossCenter.x, bossCenter.y, 17.5, TILE.BOSS, 5);
    carveRing(tiles, zoneGrid, w, h, bossCenter.x, bossCenter.y, 13.8, 16.0, TILE.GOBLIN_WALL, 5);
    carveCircle(tiles, zoneGrid, w, h, bossCenter.x, bossCenter.y, 13.5, TILE.BOSS, 5);

    const colonyGateTile = { x: bossCenter.x - 13, y: bossCenter.y + 9 };
    carveCircle(tiles, zoneGrid, w, h, colonyGateTile.x, colonyGateTile.y, 3.6, TILE.PATH, 4);
    carveTunnel(tiles, zoneGrid, w, h, colonyGateTile.x, colonyGateTile.y, bossCenter.x, bossCenter.y, 2.8, TILE.BOSS, rng, 5);

    colony = {
      name: '거대한 고블린 군락',
      x: bossCenter.x * TILE_SIZE,
      y: bossCenter.y * TILE_SIZE,
      gateX: colonyGateTile.x * TILE_SIZE,
      gateY: colonyGateTile.y * TILE_SIZE,
      triggerRadius: 13.8 * TILE_SIZE,
      warningRadius: 21 * TILE_SIZE
    };

    buildings.push(
      { sprite: 'warning_sign', x: (colonyGateTile.x - 3.5) * TILE_SIZE, y: (colonyGateTile.y + 2.5) * TILE_SIZE, size: 38, label: '☠️ 고블린 대군락 경계' },
      { sprite: 'warning_sign', x: (colonyGateTile.x - 1.0) * TILE_SIZE, y: (colonyGateTile.y + 4.8) * TILE_SIZE, size: 38, label: '진입 시 최종 결전!' },
      { sprite: 'goblin_totem', x: (colonyGateTile.x - 1.5) * TILE_SIZE, y: (colonyGateTile.y - 2.0) * TILE_SIZE, size: 40 },
      { sprite: 'goblin_totem', x: (colonyGateTile.x + 2.2) * TILE_SIZE, y: (colonyGateTile.y + 2.2) * TILE_SIZE, size: 40 }
    );

    // Kingdom Highway Roads connecting Kingdom -> Villages -> Goblin Colony
    const v0 = villageDefs[0];
    const v1 = villageDefs[1];
    const v2 = villageDefs[2];
    const v3 = villageDefs[3];

    carveTunnel(tiles, zoneGrid, w, h, campCenter.x + 8, campCenter.y, v0.tx, v0.ty, 2.3, TILE.PATH, rng);
    carveTunnel(tiles, zoneGrid, w, h, campCenter.x, campCenter.y - 8, v1.tx, v1.ty, 2.2, TILE.PATH, rng);
    carveTunnel(tiles, zoneGrid, w, h, v0.tx, v0.ty, v2.tx, v2.ty, 2.2, TILE.PATH, rng);
    carveTunnel(tiles, zoneGrid, w, h, v1.tx, v1.ty, v2.tx, v2.ty, 2.1, TILE.PATH, rng);
    carveTunnel(tiles, zoneGrid, w, h, v2.tx, v2.ty, v3.tx, v3.ty, 2.2, TILE.PATH, rng);
    const roadMid = { x: Math.round((v3.tx + colonyGateTile.x) / 2), y: Math.round((v3.ty + colonyGateTile.y) / 2) };
    carveTunnel(tiles, zoneGrid, w, h, v3.tx, v3.ty, roadMid.x, roadMid.y, 2.2, TILE.PATH, rng);
    carveTunnel(tiles, zoneGrid, w, h, roadMid.x, roadMid.y, colonyGateTile.x - 2, colonyGateTile.y + 2, 2.3, TILE.PATH, rng);

    carveCircle(tiles, zoneGrid, w, h, campCenter.x, campCenter.y, 10.0, TILE.CAMP, 0);
    carveCircle(tiles, zoneGrid, w, h, campCenter.x + 11, campCenter.y, 2.9, TILE.PATH, 0);
    carveCircle(tiles, zoneGrid, w, h, campCenter.x, campCenter.y - 11, 2.9, TILE.PATH, 0);

    // 4 Villages with Guards
    for (const vd of villageDefs) {
      carveCircle(tiles, zoneGrid, w, h, vd.tx, vd.ty, 6.2, TILE.CAMP, 1);
      const vx = vd.tx * TILE_SIZE;
      const vy = vd.ty * TILE_SIZE;
      villages.push({
        id: vd.id,
        name: vd.name,
        x: vx,
        y: vy,
        tileX: vd.tx,
        tileY: vd.ty,
        radius: 6.2 * TILE_SIZE,
        hp: 650,
        maxHp: 650,
        fallen: false,
        underAttackTimer: 0,
        reinforceTimer: 35
      });

      buildings.push(
        { sprite: 'house', x: vx - 90, y: vy - 72, size: 42, villageId: vd.id },
        { sprite: 'house', x: vx + 90, y: vy - 72, size: 42, villageId: vd.id },
        { sprite: 'house', x: vx - 88, y: vy + 74, size: 40, villageId: vd.id }
      );
      npcs.push(
        {
          id: `camp_${vd.id}`,
          kind: 'campfire',
          name: `${vd.name} 모닥불`,
          sprite: 'campfire',
          x: vx,
          y: vy,
          tab: 'rest',
          villageId: vd.id
        },
        {
          id: `smith_${vd.id}`,
          kind: 'smith',
          name: `${vd.name} 대장장이`,
          sprite: 'npc_smith',
          x: vx + 74,
          y: vy + 36,
          tab: 'smith',
          villageId: vd.id
        },
        {
          id: `merch_${vd.id}`,
          kind: 'merchant',
          name: `${vd.name} 상인`,
          sprite: 'npc_merchant',
          x: vx - 74,
          y: vy + 36,
          tab: 'shop',
          villageId: vd.id
        }
      );

      for (let g = 0; g < 5; g++) {
        const ga = (Math.PI * 2 * g) / 5 + 0.3;
        allies.push(createAllyInstance('guard', vx + Math.cos(ga) * 72, vy + Math.sin(ga) * 72, vd.id, `ally_${allyUid++}`));
      }
    }

    // 5 Destructible Goblin Camps (Spawn & Raid Villages!)
    const campCandidates = [
      { id: 'gcamp_1', name: '들판 고블린 캠프', tx: 64, ty: h - 20, tier: 1 },
      { id: 'gcamp_2', name: '서북 숲 고블린 캠프', tx: 46, ty: h - 86, tier: 2 },
      { id: 'gcamp_3', name: '동남 숲 고블린 캠프', tx: 102, ty: h - 32, tier: 2 },
      { id: 'gcamp_4', name: '중앙 고지 고블린 캠프', tx: 82, ty: h - 86, tier: 3 },
      { id: 'gcamp_5', name: '전초 기지 고블린 캠프', tx: 122, ty: h - 56, tier: 3 }
    ];

    for (const gc of campCandidates) {
      const tx = Math.max(8, Math.min(w - 10, Math.round(gc.tx + (rng() - 0.5) * 6)));
      const ty = Math.max(8, Math.min(h - 10, Math.round(gc.ty + (rng() - 0.5) * 6)));
      carveCircle(tiles, zoneGrid, w, h, tx, ty, 4.6, TILE.BOSS, Math.min(4, gc.tier + 1));
      const gx = tx * TILE_SIZE;
      const gy = ty * TILE_SIZE;

      const nearestV = villages.reduce((best, v) =>
        Math.hypot(v.tileX - tx, v.tileY - ty) < Math.hypot(best.tileX - tx, best.tileY - ty) ? v : best
      );
      carveTunnel(tiles, zoneGrid, w, h, tx, ty, nearestV.tileX, nearestV.tileY, 1.4, TILE.FLOOR, rng);

      const campObj = {
        id: gc.id,
        name: gc.name,
        x: gx,
        y: gy,
        tileX: tx,
        tileY: ty,
        tier: gc.tier,
        hp: 150 + gc.tier * 45,
        maxHp: 150 + gc.tier * 45,
        destroyed: false,
        spawnTimer: 16 + rng() * 14,
        spawnInterval: 28 - gc.tier * 2,
        raidThreshold: 5,
        garrisonUids: []
      };
      goblinCamps.push(campObj);

      for (let k = 0; k < 2; k++) {
        const a = rng() * Math.PI * 2;
        const typePool = gc.tier === 1
          ? ['goblin_scout']
          : gc.tier === 2
            ? ['goblin_scout', 'goblin_scout', 'goblin_archer']
            : ['goblin_scout', 'goblin_scout', 'goblin_scout', 'goblin_archer', 'goblin_assassin'];
        const tId = typePool[Math.floor(rng() * typePool.length)];
        const uid = `e_${enemyUid++}`;
        const en = createEnemyInstance(tId, gx + Math.cos(a) * 58, gy + Math.sin(a) * 58, gc.tier, uid, { campId: gc.id });
        if (en) {
          enemies.push(en);
          campObj.garrisonUids.push(uid);
        }
      }
    }

    const findSpotInZones = (allowedZones, existing = [], minSep = 120) => {
      for (let tries = 0; tries < 220; tries++) {
        const tx = 5 + Math.floor(rng() * (w - 10));
        const ty = 5 + Math.floor(rng() * (h - 10));
        if (!isWalkableTile(tiles[ty * w + tx])) continue;
        if (!allowedZones.includes(zoneGrid[ty * w + tx])) continue;
        const wx = tx * TILE_SIZE + TILE_SIZE / 2;
        const wy = ty * TILE_SIZE + TILE_SIZE / 2;
        if (existing.some((p) => Math.hypot(p.x - wx, p.y - wy) < minSep)) continue;
        return { x: wx, y: wy, zone: zoneGrid[ty * w + tx] };
      }
      return null;
    };

    // No random field chests — 50% chance for a chest inside each Goblin Camp only!
    for (const campObj of goblinCamps) {
      if (rng() < 0.5) {
        const ang = rng() * Math.PI * 2;
        chests.push({
          id: `chest_${chestId++}`,
          x: campObj.x + Math.cos(ang) * 46,
          y: campObj.y + Math.sin(ang) * 46,
          tier: campObj.tier,
          rare: campObj.tier >= 3 && rng() < 0.35,
          hidden: false,
          opened: false,
          campId: campObj.id
        });
      }
    }

    // Zone-scaled goblin swarms:
    // ★ Meadow (48 regular goblins) -> ★★ Forest (92 total: ~69 regular + ~23 archers, NO assassins!)
    // -> ★★★ Frontier (140 total: ~93 regular + ~23 archers + ~24 assassins!)
    const wildPlans = [
      { z: 2, count: 48, tier: 1, minSep: 92 },
      { z: 3, count: 92, tier: 2, minSep: 68 },
      { z: 4, count: 140, tier: 3, minSep: 52 }
    ];
    for (const wp of wildPlans) {
      const zDef = stage.zones[wp.z];
      for (let i = 0; i < wp.count; i++) {
        const pos = findSpotInZones([wp.z], enemies, wp.minSep);
        if (!pos) continue;
        const tId = zDef.enemies[Math.floor(rng() * zDef.enemies.length)];
        const en = createEnemyInstance(tId, pos.x, pos.y, wp.tier, `e_${enemyUid++}`);
        if (en) enemies.push(en);
      }
    }

    const bx = bossCenter.x * TILE_SIZE;
    const by = bossCenter.y * TILE_SIZE;
    enemies.push(createEnemyInstance(stage.bossId, bx, by, 4, `e_${enemyUid++}`));
    const colonyGuardTypes = ['goblin_scout', 'goblin_archer', 'goblin_assassin'];
    // Keep pre-Final-War colony guards moderate for smooth performance; massive legion spawns when Final War starts!
    for (let k = 0; k < 12; k++) {
      const ring = k < 6 ? 190 : 300;
      const a = (Math.PI * 2 * (k % 6)) / 6 + (k >= 6 ? 0.35 : 0);
      const tId = colonyGuardTypes[k % colonyGuardTypes.length];
      enemies.push(createEnemyInstance(tId, bx + Math.cos(a) * ring, by + Math.sin(a) * ring, 3, `e_${enemyUid++}`));
    }

    for (let i = 0; i < 420; i++) {
      const tx = 3 + Math.floor(rng() * (w - 6));
      const ty = 3 + Math.floor(rng() * (h - 6));
      if (tiles[ty * w + tx] === TILE.FLOOR) {
        decor.push({
          x: tx * TILE_SIZE + rng() * TILE_SIZE,
          y: ty * TILE_SIZE + rng() * TILE_SIZE,
          kind: rng() < 0.5 ? 'flower' : 'grass_tuft',
          color: rng() < 0.5 ? '#fde047' : '#f472b6'
        });
      }
    }
  } else {
    // =========================================================================
    // STAGES 2 ~ 20: DIVERSE MULTI-WORLD PROCEDURAL GENERATORS
    // - ant_mine: Subterranean tunnels & chambers (Stage 2, 10, 16)
    // - open_wilds: Wide open wilderness with obstacle clusters & winding roads (Stage 3, 4, 5, 14, 15)
    // - island_bridges: Distinct islands linked by narrow bridges over water/lava/sky/swamp (Stage 6, 7, 8, 11, 12)
    // - gothic_fortress: Structured courtyards, fortified stone walls & grand gates (Stage 9, 13, 17, 18)
    // - cosmic_fracture: Shattered planetary shards & luminous starlight causeways (Stage 19, 20)
    // =========================================================================
    const maxDist = Math.hypot(bossCenter.x - campCenter.x, bossCenter.y - campCenter.y);

    const carveStraightBridge = (x0, y0, x1, y1, radius, tileVal, zoneIdx) => {
      const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) * 2 + 1;
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const cx = Math.round(x0 + (x1 - x0) * t);
        const cy = Math.round(y0 + (y1 - y0) * t);
        carveCircle(tiles, zoneGrid, w, h, cx, cy, radius, tileVal, zoneIdx);
      }
    };

    if (stage.mapType === 'open_wilds') {
      tiles.fill(TILE.FLOOR);
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          if (x <= 2 || y <= 2 || x >= w - 3 || y >= h - 3) {
            tiles[y * w + x] = TILE.WALL;
          } else {
            const dCamp = Math.hypot(x - campCenter.x, y - campCenter.y);
            const dBoss = Math.hypot(x - bossCenter.x, y - bossCenter.y);
            const prog = dCamp / maxDist;
            if (dCamp <= 9) zoneGrid[y * w + x] = 0;
            else if (dBoss <= 11) zoneGrid[y * w + x] = 4;
            else if (prog < 0.36) zoneGrid[y * w + x] = 1;
            else if (prog < 0.68) zoneGrid[y * w + x] = 2;
            else zoneGrid[y * w + x] = 3;
          }
        }
      }

      // Organic obstacle clusters (trees, dunes, ice ridges, basalt spires)
      for (let i = 0; i < 115; i++) {
        const cx = 6 + Math.floor(rng() * (w - 12));
        const cy = 6 + Math.floor(rng() * (h - 12));
        const z = zoneGrid[cy * w + cx];
        if (z === 0 || z === 4) continue;
        const rad = 1.6 + rng() * 2.5;
        const wt = rng() < 0.16 ? TILE.ACCENT_WALL : TILE.WALL;
        carveCircle(tiles, zoneGrid, w, h, cx, cy, rad, wt, null);
      }

      // Winding main highway & side trail connecting Safe Camp -> Waypoints -> Boss Arena
      const wp1 = { x: Math.round(w * 0.36 + (rng() - 0.5) * 10), y: Math.round(h * 0.72 + (rng() - 0.5) * 10) };
      const wp2 = { x: Math.round(w * 0.54 + (rng() - 0.5) * 12), y: Math.round(h * 0.45 + (rng() - 0.5) * 10) };
      const wp3 = { x: Math.round(w * 0.76 + (rng() - 0.5) * 8), y: Math.round(h * 0.34 + (rng() - 0.5) * 8) };
      carveTunnel(tiles, zoneGrid, w, h, campCenter.x, campCenter.y, wp1.x, wp1.y, 2.2, TILE.PATH, rng);
      carveTunnel(tiles, zoneGrid, w, h, wp1.x, wp1.y, wp2.x, wp2.y, 2.2, TILE.PATH, rng);
      carveTunnel(tiles, zoneGrid, w, h, wp2.x, wp2.y, wp3.x, wp3.y, 2.2, TILE.PATH, rng);
      carveTunnel(tiles, zoneGrid, w, h, wp3.x, wp3.y, bossCenter.x, bossCenter.y, 2.3, TILE.PATH, rng);

      carveCircle(tiles, zoneGrid, w, h, campCenter.x, campCenter.y, 7.2, TILE.CAMP, 0);
      carveRing(tiles, zoneGrid, w, h, bossCenter.x, bossCenter.y, 8.6, 10.2, TILE.STONE_WALL, 4);
      carveCircle(tiles, zoneGrid, w, h, bossCenter.x, bossCenter.y, 8.5, TILE.BOSS, 4);
      // Open wide Boss Arena entrance from road
      carveStraightBridge(wp3.x, wp3.y, bossCenter.x, bossCenter.y, 2.6, TILE.BOSS, 4);
    } else if (stage.mapType === 'island_bridges' || stage.mapType === 'cosmic_fracture') {
      const isCosmic = stage.mapType === 'cosmic_fracture';
      tiles.fill(TILE.WALL);
      zoneGrid.fill(1);

      const islands = [
        { x: campCenter.x, y: campCenter.y, r: 7.0, zone: 0, tile: TILE.CAMP },
        { x: bossCenter.x, y: bossCenter.y, r: 9.0, zone: 4, tile: TILE.BOSS }
      ];

      let tries = 0;
      const targetIslands = isCosmic ? 20 : 17;
      while (islands.length < targetIslands && tries < 360) {
        tries++;
        const cx = 9 + Math.floor(rng() * (w - 18));
        const cy = 9 + Math.floor(rng() * (h - 18));
        if (islands.some((c) => Math.hypot(c.x - cx, c.y - cy) < 14.5)) continue;
        const progress = Math.hypot(cx - campCenter.x, cy - campCenter.y) / maxDist;
        const z = progress >= 0.68 ? 3 : progress >= 0.36 ? 2 : 1;
        islands.push({ x: cx, y: cy, r: 5.0 + rng() * 3.2, zone: z, tile: TILE.FLOOR });
      }

      for (const isl of islands) {
        carveCircle(tiles, zoneGrid, w, h, isl.x, isl.y, isl.r, isl.tile, isl.zone);
        // Add small thematic center ornament / shard edge for Stage 20 Void End
        if (isCosmic && stage.id === 20 && isl.zone >= 1 && isl.zone <= 3 && rng() < 0.45) {
          carveCircle(tiles, zoneGrid, w, h, isl.x, isl.y, 2.2, TILE.CAMP, isl.zone);
        }
      }

      // Connect all islands via MST clean bridges (narrow bridges feel awesome over ocean/lava/void!)
      const connected = [islands[0]];
      const remaining = islands.slice(1);
      while (remaining.length > 0) {
        let bestDist = Infinity;
        let bestA = null;
        let bestBIdx = 0;
        for (const a of connected) {
          for (let i = 0; i < remaining.length; i++) {
            const d = Math.hypot(a.x - remaining[i].x, a.y - remaining[i].y);
            if (d < bestDist) { bestDist = d; bestA = a; bestBIdx = i; }
          }
        }
        const b = remaining.splice(bestBIdx, 1)[0];
        connected.push(b);
        const tz = Math.min(3, Math.max(1, Math.round((bestA.zone + b.zone) / 2)));
        carveStraightBridge(bestA.x, bestA.y, b.x, b.y, isCosmic ? 1.8 : 1.7, TILE.PATH, tz);
      }

      // Extra loop bridges so the player has flanking routes
      for (let i = 0; i < 6; i++) {
        const a = islands[Math.floor(rng() * islands.length)];
        const b = islands[Math.floor(rng() * islands.length)];
        if (a !== b && Math.hypot(a.x - b.x, a.y - b.y) < 30) {
          carveStraightBridge(a.x, a.y, b.x, b.y, 1.6, TILE.PATH, Math.min(3, Math.max(1, a.zone)));
        }
      }

      carveCircle(tiles, zoneGrid, w, h, campCenter.x, campCenter.y, 6.8, TILE.CAMP, 0);
      carveCircle(tiles, zoneGrid, w, h, bossCenter.x, bossCenter.y, 8.8, TILE.BOSS, 4);
    } else if (stage.mapType === 'gothic_fortress') {
      tiles.fill(TILE.FLOOR);
      const wallTile = stage.wallStyle === 'hell' ? TILE.GOBLIN_WALL : TILE.STONE_WALL;
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          if (x <= 2 || y <= 2 || x >= w - 3 || y >= h - 3) {
            tiles[y * w + x] = wallTile;
          } else {
            const dCamp = Math.hypot(x - campCenter.x, y - campCenter.y);
            const dBoss = Math.hypot(x - bossCenter.x, y - bossCenter.y);
            const prog = dCamp / maxDist;
            if (dCamp <= 9) zoneGrid[y * w + x] = 0;
            else if (dBoss <= 12) zoneGrid[y * w + x] = 4;
            else if (prog < 0.36) zoneGrid[y * w + x] = 1;
            else if (prog < 0.68) zoneGrid[y * w + x] = 2;
            else zoneGrid[y * w + x] = 3;
          }
        }
      }

      // Grand ruined fortress walls dividing courtyards with wide open gateways
      const wallXs = [Math.round(w * 0.34), Math.round(w * 0.66)];
      for (const wx of wallXs) {
        for (let y = 3; y < h - 3; y++) {
          tiles[y * w + wx] = wallTile;
          tiles[y * w + wx + 1] = wallTile;
        }
        // Carve 3 generous gates through each fortress wall
        for (const gy of [Math.round(h * 0.22), Math.round(h * 0.52), Math.round(h * 0.8)]) {
          carveCircle(tiles, zoneGrid, w, h, wx, gy, 3.4, TILE.PATH, null);
        }
      }
      const wallY = Math.round(h * 0.5);
      for (let x = 3; x < w - 3; x++) {
        tiles[wallY * w + x] = wallTile;
      }
      for (const gx of [Math.round(w * 0.18), Math.round(w * 0.5), Math.round(w * 0.82)]) {
        carveCircle(tiles, zoneGrid, w, h, gx, wallY, 3.6, TILE.PATH, null);
      }

      // Symmetrical cathedral pillars inside courtyards
      for (let py = 12; py < h - 12; py += 12) {
        for (let px = 12; px < w - 12; px += 14) {
          if (zoneGrid[py * w + px] === 0 || zoneGrid[py * w + px] === 4) continue;
          if (tiles[py * w + px] === TILE.FLOOR) {
            carveCircle(tiles, zoneGrid, w, h, px, py, 1.3, wallTile, null);
          }
        }
      }

      // Grand royal avenue from Safe Sanctuary -> Boss Sanctum
      carveStraightBridge(campCenter.x, campCenter.y, Math.round(w * 0.5), Math.round(h * 0.52), 2.3, TILE.PATH, null);
      carveStraightBridge(Math.round(w * 0.5), Math.round(h * 0.52), bossCenter.x, bossCenter.y, 2.3, TILE.PATH, null);

      carveCircle(tiles, zoneGrid, w, h, campCenter.x, campCenter.y, 7.2, TILE.CAMP, 0);
      carveRing(tiles, zoneGrid, w, h, bossCenter.x, bossCenter.y, 9.2, 10.8, wallTile, 4);
      carveCircle(tiles, zoneGrid, w, h, bossCenter.x, bossCenter.y, 9.0, TILE.BOSS, 4);
      carveStraightBridge(bossCenter.x - 11, bossCenter.y + 8, bossCenter.x, bossCenter.y, 3.0, TILE.BOSS, 4);
    } else {
      // ant_mine (Stage 2 Dwarf Mines, Stage 10 Clockwork City, Stage 16 Time Temple)
      tiles.fill(TILE.WALL);
      zoneGrid.fill(1);

      const chambers = [
        { x: campCenter.x, y: campCenter.y, r: 6.2, zone: 0, tile: TILE.CAMP },
        { x: bossCenter.x, y: bossCenter.y, r: 7.8, zone: 4, tile: TILE.BOSS }
      ];

      let tries = 0;
      while (chambers.length < 24 && tries < 320) {
        tries++;
        const cx = 7 + Math.floor(rng() * (w - 14));
        const cy = 7 + Math.floor(rng() * (h - 14));
        if (chambers.some((c) => Math.hypot(c.x - cx, c.y - cy) < 10.5)) continue;
        const progress = Math.hypot(cx - campCenter.x, cy - campCenter.y) / maxDist;
        const z = progress >= 0.68 ? 3 : progress >= 0.36 ? 2 : 1;
        chambers.push({ x: cx, y: cy, r: 3.6 + rng() * 2.8, zone: z, tile: TILE.FLOOR });
      }

      for (const c of chambers) {
        carveCircle(tiles, zoneGrid, w, h, c.x, c.y, c.r, c.tile, c.zone);
      }

      const connected = [chambers[0]];
      const remaining = chambers.slice(1);
      while (remaining.length > 0) {
        let bestDist = Infinity;
        let bestA = null;
        let bestBIdx = 0;
        for (const a of connected) {
          for (let i = 0; i < remaining.length; i++) {
            const d = Math.hypot(a.x - remaining[i].x, a.y - remaining[i].y);
            if (d < bestDist) { bestDist = d; bestA = a; bestBIdx = i; }
          }
        }
        const b = remaining.splice(bestBIdx, 1)[0];
        connected.push(b);
        const tz = Math.min(3, Math.max(1, Math.round((bestA.zone + b.zone) / 2)));
        carveTunnel(tiles, zoneGrid, w, h, bestA.x, bestA.y, b.x, b.y, 1.9, TILE.PATH, rng, tz);
      }

      for (let i = 0; i < 12; i++) {
        const a = chambers[Math.floor(rng() * chambers.length)];
        const b = chambers[Math.floor(rng() * chambers.length)];
        if (a !== b && Math.hypot(a.x - b.x, a.y - b.y) < 28) {
          carveTunnel(tiles, zoneGrid, w, h, a.x, a.y, b.x, b.y, 1.6, TILE.FLOOR, rng, Math.min(3, Math.max(1, a.zone)));
        }
      }

      carveCircle(tiles, zoneGrid, w, h, campCenter.x, campCenter.y, 5.8, TILE.CAMP, 0);
      carveCircle(tiles, zoneGrid, w, h, bossCenter.x, bossCenter.y, 7.6, TILE.BOSS, 4);
    }

    // Themed Safe Camp NPCs
    const npcPrefix = stage.campNpcPrefix || (stage.id === 2 ? '드워프' : '전초기지');
    npcs.push(
      { id: 'campfire', kind: 'campfire', name: `${npcPrefix} 모닥불`, sprite: 'campfire', x: campCenter.x * TILE_SIZE, y: campCenter.y * TILE_SIZE, tab: 'rest' },
      { id: 'merchant', kind: 'merchant', name: `${npcPrefix} 상인`, sprite: 'npc_merchant', x: (campCenter.x - 2.8) * TILE_SIZE, y: (campCenter.y - 1.4) * TILE_SIZE, tab: 'shop' },
      { id: 'smith', kind: 'smith', name: `${npcPrefix} 대장장이`, sprite: 'npc_smith', x: (campCenter.x + 2.8) * TILE_SIZE, y: (campCenter.y - 1.4) * TILE_SIZE, tab: 'smith' }
    );

    const findZoneSpot = (z, existing = [], minSep = 105) => {
      for (let t = 0; t < 260; t++) {
        const tx = 4 + Math.floor(rng() * (w - 8));
        const ty = 4 + Math.floor(rng() * (h - 8));
        if (!isWalkableTile(tiles[ty * w + tx]) || zoneGrid[ty * w + tx] !== z) continue;
        const wx = tx * TILE_SIZE + TILE_SIZE / 2;
        const wy = ty * TILE_SIZE + TILE_SIZE / 2;
        if (existing.some((p) => Math.hypot(p.x - wx, p.y - wy) < minSep)) continue;
        return { x: wx, y: wy };
      }
      return null;
    };

    for (const plan of [{ z: 1, c: 5, r: false }, { z: 2, c: 5, r: false }, { z: 2, c: 2, r: true }, { z: 3, c: 5, r: false }, { z: 3, c: 3, r: true }]) {
      for (let i = 0; i < plan.c; i++) {
        const pos = findZoneSpot(plan.z, chests, 155);
        if (pos) chests.push({ id: `chest_${chestId++}`, x: pos.x, y: pos.y, tier: plan.z, rare: plan.r, hidden: plan.r, opened: false });
      }
    }

    const densityBoost = stage.mapType === 'open_wilds' || stage.mapType === 'gothic_fortress' ? 24 : 20;
    for (const [z, count] of [[1, densityBoost], [2, densityBoost + 4], [3, densityBoost + 2]]) {
      const pool = (stage.zones[z] && stage.zones[z].enemies) || [];
      if (pool.length === 0) continue;
      for (let i = 0; i < count; i++) {
        const pos = findZoneSpot(z, enemies, 92);
        if (pos) enemies.push(createEnemyInstance(pool[Math.floor(rng() * pool.length)], pos.x, pos.y, z, `e_${enemyUid++}`));
      }
    }
    if (stage.eliteId) {
      for (const ez of [2, 3]) {
        const pos = findZoneSpot(ez, enemies, 140);
        if (pos) enemies.push(createEnemyInstance(stage.eliteId, pos.x, pos.y, ez, `e_${enemyUid++}`));
      }
    }
    enemies.push(createEnemyInstance(stage.bossId, bossCenter.x * TILE_SIZE, bossCenter.y * TILE_SIZE, 4, `e_${enemyUid++}`));

    // Thematic Floor Decor Props
    const dStyle = stage.decorStyle || (stage.id === 2 ? 'crystal' : 'pebble');
    const decorPalettes = {
      flower: ['#fde047', '#f472b6', '#4ade80'],
      cactus: ['#4ade80', '#22c55e', '#d97706'],
      snow: ['#e0f2fe', '#bae6fd', '#ffffff'],
      ember: ['#f97316', '#ef4444', '#facc15'],
      bone: ['#e2e8f0', '#cbd5e1', '#94a3b8'],
      gear: ['#f59e0b', '#d97706', '#94a3b8'],
      star: ['#38bdf8', '#e879f9', '#fef08a', '#ffffff'],
      crystal: ['#38bdf8', '#c084fc', '#fde047'],
      pebble: ['#64748b', '#94a3b8']
    };
    const dColors = decorPalettes[dStyle] || decorPalettes.pebble;
    for (let i = 0; i < 260; i++) {
      const tx = 3 + Math.floor(rng() * (w - 6));
      const ty = 3 + Math.floor(rng() * (h - 6));
      if (isWalkableTile(tiles[ty * w + tx])) {
        const z = zoneGrid[ty * w + tx];
        decor.push({
          x: tx * TILE_SIZE + rng() * TILE_SIZE,
          y: ty * TILE_SIZE + rng() * TILE_SIZE,
          kind: stage.id === 2 ? (z === 3 ? 'crystal' : 'pebble') : dStyle,
          color: dColors[Math.floor(rng() * dColors.length)]
        });
      }
    }
  }

  const fog = new Uint8Array(w * h);

  return {
    seed,
    stageId: stage.id,
    width: w,
    height: h,
    tileSize: TILE_SIZE,
    tiles,
    zoneGrid,
    fog,
    decor,
    buildings,
    kingdom,
    colony,
    villages,
    goblinCamps,
    allies,
    campPos: { x: campCenter.x * TILE_SIZE, y: (campCenter.y + 2.4) * TILE_SIZE },
    bossPos: { x: bossCenter.x * TILE_SIZE, y: bossCenter.y * TILE_SIZE },
    npcs,
    chests,
    enemies,
    nextEnemyUid: enemyUid,
    nextChestId: chestId,
    nextSiteId: 1,
    pendingCampSites: [],
    finalWarStarted: false,
    bossDefeated: false,
    bossAscensionDone: false,
    warWaveTimer: 0,
    campExpandTimer: 75,
    campExpandInterval: 75,
    campExpandReady: false,
    expandedCampCount: 0
  };
}

export function isPositionWalkable(world, px, py, radius = 10) {
  const ts = world.tileSize;
  const checks = [
    [px - radius, py - radius],
    [px + radius, py - radius],
    [px - radius, py + radius],
    [px + radius, py + radius]
  ];
  for (const [cx, cy] of checks) {
    const tx = Math.floor(cx / ts);
    const ty = Math.floor(cy / ts);
    if (tx < 0 || ty < 0 || tx >= world.width || ty >= world.height) return false;
    if (!isWalkableTile(world.tiles[ty * world.width + tx])) return false;
  }
  return true;
}

export function getZoneAt(world, stage, px, py) {
  if (world.villages) {
    for (const v of world.villages) {
      if (Math.hypot(px - v.x, py - v.y) <= v.radius) {
        return {
          id: 'village',
          name: v.fallen ? `${v.name} (함락됨)` : v.name,
          danger: v.fallen ? '폐허' : '아군 마을',
          dangerClass: v.fallen ? 'high' : 'safe',
          tier: 1
        };
      }
    }
  }
  const tx = Math.max(0, Math.min(world.width - 1, Math.floor(px / world.tileSize)));
  const ty = Math.max(0, Math.min(world.height - 1, Math.floor(py / world.tileSize)));
  const zIdx = world.zoneGrid[ty * world.width + tx] || 0;
  return stage.zones[zIdx] || stage.zones[0];
}
