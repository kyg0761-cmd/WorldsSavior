import { PIXELS_PER_METER, createBaseStats, computeDerivedStats, computeHitChance, getStageExpForNextLevel } from '../data/stats.js';
import { getStageById } from '../data/stages.js';
import { computePerkBonuses } from '../data/perks.js';
import { SKILLS } from '../data/skills.js';
import { createStarterWeapon } from '../data/items.js';
import { BASE_SKILL_BONUS_CHANCE, rollStatCards, rollSkillCards, applyLevelUpCard } from '../data/cards.js';
import {
  generateWorldMap,
  isPositionWalkable,
  isWalkableTile,
  getZoneAt,
  createEnemyInstance,
  createAllyInstance,
  TILE,
  TILE_SIZE
} from '../world/mapGenerator.js';

function encodeFogRLE(fog) {
  const out = [];
  let i = 0;
  while (i < fog.length) {
    const val = fog[i] > 0 ? 1 : 0;
    let count = 1;
    while (i + count < fog.length && (fog[i + count] > 0 ? 1 : 0) === val) count++;
    out.push(val, count);
    i += count;
  }
  return out;
}

function decodeFogRLE(rle, fog) {
  let idx = 0;
  for (let i = 0; i < rle.length; i += 2) {
    const val = rle[i];
    const count = rle[i + 1];
    for (let c = 0; c < count && idx < fog.length; c++) {
      fog[idx++] = val;
    }
  }
}

export class GameEngine {
  constructor({ audio, onToast, onStageVictory, onPlayerDeath, onOpenCamp, onHudDirty, onAutoSave }) {
    this.audio = audio;
    this.onToast = onToast;
    this.onStageVictory = onStageVictory;
    this.onPlayerDeath = onPlayerDeath;
    this.onOpenCamp = onOpenCamp;
    this.onHudDirty = onHudDirty;
    this.onAutoSave = onAutoSave;

    this.active = false;
    this.paused = false;
    this.stage = null;
    this.world = null;
    this.player = null;
    this.perkBonus = computePerkBonuses({});
    this.derived = null;

    this.projectiles = [];
    this.slashes = [];
    this.particles = [];
    this.floatingTexts = [];
    this.shopStock = [];

    this.currentZone = null;
    this.nearestInteractable = null;
    this.activeBoss = null;
    this.bossAlerted = false;
    this.colonyWarned = false;
    this.elapsedTime = 0;
    this.autoSaveTimer = 0;
    this.lastFogTile = { x: -1, y: -1 };
    this.camera = { x: 0, y: 0, shake: 0 };
  }

  startNewRun(stageId, account) {
    this.stage = getStageById(stageId);
    this.perkBonus = computePerkBonuses(account.allocatedPerks);
    const seed = Math.floor(Math.random() * 1e9);
    this.world = generateWorldMap(this.stage, seed);

    // Pure Move + Basic Attack start! No default dodge or starter skill.
    this.player = {
      x: this.world.campPos.x,
      y: this.world.campPos.y,
      radius: 12,
      facingX: 1,
      facingAngle: 0,
      level: 1,
      exp: 0,
      nextExp: getStageExpForNextLevel(1),
      pendingLevelUps: 0,
      pendingSkillDrafts: 0,
      currentCardOffer: null,
      currentOfferType: null,
      stats: createBaseStats(),
      hp: 100,
      maxHp: 100,
      mp: 50,
      maxMp: 50,
      gold: 40,
      potions: 3,
      kills: 0,
      equipment: {
        weapon: createStarterWeapon(),
        helmet: null,
        armor: null,
        boots: null,
        accessory: null
      },
      inventory: [],
      learnedSkills: [],
      skillLevels: {},
      equippedSkills: [null, null, null, null],
      skillCooldowns: [0, 0, 0, 0],
      attackCd: 0,
      dodgeTimer: 0,
      invulnTimer: 0,
      hitFlash: 0,
      dodgeDir: { x: 1, y: 0 },
      buffs: {
        guardBlock: 0,
        guardAngle: 0,
        guardShout: 0,
        hawkEye: 0,
        smokeStep: 0,
        counterAtk: 0,
        riposte: 0,
        shadowHaste: 0,
        killHaste: 0,
        spellblade: false
      }
    };

    this.recalcStats(true);
    this._generateShopStock();
    this._resetTransientState();
    this._updateFog(true);
    this.camera.x = this.player.x;
    this.camera.y = this.player.y;
    this.active = true;
    this.paused = false;
    this.onHudDirty?.();
  }

  restoreRun(saved, account) {
    this.stage = getStageById(saved.stageId);
    this.perkBonus = computePerkBonuses(account.allocatedPerks);
    this.world = generateWorldMap(this.stage, saved.seed);

    if (Array.isArray(saved.fogRLE)) {
      decodeFogRLE(saved.fogRLE, this.world.fog);
    } else if (Array.isArray(saved.exploredIndices)) {
      for (const idx of saved.exploredIndices) {
        if (idx >= 0 && idx < this.world.fog.length) this.world.fog[idx] = 1;
      }
    }
    // Restore dynamic camp chests if saved
    if (Array.isArray(saved.dynamicChests)) {
      for (const dc of saved.dynamicChests) {
        if (!this.world.chests.some((c) => c.id === dc.id)) {
          this.world.chests.push(dc);
        }
      }
    }
    const openedSet = new Set(saved.openedChests || []);
    for (const c of this.world.chests) {
      if (openedSet.has(c.id)) c.opened = true;
    }
    const deadSet = new Set(saved.deadEnemies || []);
    for (const e of this.world.enemies) {
      if (deadSet.has(e.uid)) e.dead = true;
    }
    // Restore Kingdom / Villages / Goblin Camps state if present
    if (saved.kingdomState && this.world.kingdom) {
      Object.assign(this.world.kingdom, saved.kingdomState);
    }
    if (Array.isArray(saved.villageStates) && this.world.villages) {
      for (const vs of saved.villageStates) {
        const v = this.world.villages.find((x) => x.id === vs.id);
        if (v) Object.assign(v, vs);
      }
    }
    if (Array.isArray(saved.campStates) && this.world.goblinCamps) {
      for (const cs of saved.campStates) {
        const c = this.world.goblinCamps.find((x) => x.id === cs.id);
        if (c) {
          Object.assign(c, cs);
        } else if (cs.isDynamic || cs.isOccupiedVillage) {
          this.world.goblinCamps.push({
            spawnTimer: 20,
            spawnInterval: 24,
            raidThreshold: 5,
            garrisonUids: [],
            ...cs
          });
          if (cs.isDynamic && !cs.destroyed) {
            this._stampCampClearing(cs.tileX, cs.tileY, 3.4);
          }
        }
      }
    }
    if (typeof saved.campExpandTimer === 'number') this.world.campExpandTimer = saved.campExpandTimer;
    if (typeof saved.expandedCampCount === 'number') this.world.expandedCampCount = saved.expandedCampCount;
    this.world.finalWarStarted = !!saved.finalWarStarted;

    this.player = saved.player;
    if (typeof this.player.pendingLevelUps !== 'number') {
      this.player.pendingLevelUps = Math.floor((this.player.statPoints || 0) / 3);
    }
    if (typeof this.player.pendingSkillDrafts !== 'number') this.player.pendingSkillDrafts = 0;
    if (!this.player.skillLevels) this.player.skillLevels = {};
    if (this.player.currentCardOffer === undefined) this.player.currentCardOffer = null;
    if (this.player.currentOfferType === undefined) this.player.currentOfferType = null;
    if (!this.player.buffs) this.player.buffs = {};
    if (typeof this.player.buffs.guardBlock !== 'number') this.player.buffs.guardBlock = 0;
    if (typeof this.player.buffs.guardAngle !== 'number') this.player.buffs.guardAngle = 0;
    if (typeof this.player.buffs.riposte !== 'number') this.player.buffs.riposte = 0;
    if (!isPositionWalkable(this.world, this.player.x, this.player.y, this.player.radius * 0.7)) {
      this.player.x = this.world.campPos.x;
      this.player.y = this.world.campPos.y;
    }
    this._generateShopStock();
    this.elapsedTime = saved.elapsedTime || 0;

    this.recalcStats(false);
    this._resetTransientState();
    this._updateFog(true);
    this.camera.x = this.player.x;
    this.camera.y = this.player.y;
    this.active = true;
    this.paused = false;
    this.onHudDirty?.();
  }

  serializeRun() {
    if (!this.active || !this.world || !this.player) return null;
    return {
      runVersion: 3,
      mapWidth: this.world.width,
      mapHeight: this.world.height,
      stageId: this.stage.id,
      stageName: this.stage.name,
      seed: this.world.seed,
      elapsedTime: Math.round(this.elapsedTime),
      player: this.player,
      shopStock: this.shopStock,
      fogRLE: encodeFogRLE(this.world.fog),
      openedChests: this.world.chests.filter((c) => c.opened).map((c) => c.id),
      dynamicChests: this.world.chests.filter((c) => c.isDynamic),
      deadEnemies: this.world.enemies.filter((e) => e.dead).map((e) => e.uid),
      kingdomState: this.world.kingdom ? { hp: this.world.kingdom.hp, fallen: this.world.kingdom.fallen } : null,
      villageStates: (this.world.villages || []).map((v) => ({ id: v.id, hp: v.hp, fallen: v.fallen })),
      campStates: (this.world.goblinCamps || []).map((c) => ({
        id: c.id,
        name: c.name,
        x: c.x,
        y: c.y,
        tileX: c.tileX,
        tileY: c.tileY,
        tier: c.tier,
        hp: c.hp,
        maxHp: c.maxHp,
        destroyed: c.destroyed,
        isOccupiedVillage: !!c.isOccupiedVillage,
        villageId: c.villageId || null,
        isDynamic: !!c.isDynamic
      })),
      campExpandTimer: this.world.campExpandTimer ?? 75,
      expandedCampCount: this.world.expandedCampCount || 0,
      finalWarStarted: !!this.world.finalWarStarted
    };
  }

  _resetTransientState() {
    this.projectiles = [];
    this.slashes = [];
    this.particles = [];
    this.floatingTexts = [];
    this.activeBoss = null;
    this.bossAlerted = false;
    this.colonyWarned = false;
    this.autoSaveTimer = 0;
    this.lastFogTile = { x: -1, y: -1 };
    this.currentZone = getZoneAt(this.world, this.stage, this.player.x, this.player.y);
  }

  _generateShopStock() {
    this.shopStock = [
      { kind: 'potion', name: '체력 물약 (+55% HP / +35% MP)', icon: '🧪', price: 28, stock: 99 }
    ];
  }

  isInSafeZone() {
    if (!this.currentZone) return false;
    return this.currentZone.id === 'camp' || (this.currentZone.id === 'village' && this.currentZone.dangerClass === 'safe');
  }

  getTotalPendingDrafts() {
    if (!this.player) return 0;
    return (this.player.pendingLevelUps || 0) + (this.player.pendingSkillDrafts || 0);
  }

  getOrRollLevelUpCards() {
    const p = this.player;
    if (!p || !this.isInSafeZone()) return null;

    // Prioritize lucky Bonus Skill Card draft first!
    if ((p.pendingSkillDrafts || 0) > 0) {
      if (p.currentOfferType !== 'skill' || !Array.isArray(p.currentCardOffer) || p.currentCardOffer.length === 0) {
        p.currentOfferType = 'skill';
        p.currentCardOffer = rollSkillCards(p, this.perkBonus);
        this.onAutoSave?.();
      }
      return { type: 'skill', cards: p.currentCardOffer };
    }

    if ((p.pendingLevelUps || 0) > 0) {
      if (p.currentOfferType !== 'stat' || !Array.isArray(p.currentCardOffer) || p.currentCardOffer.length === 0) {
        p.currentOfferType = 'stat';
        p.currentCardOffer = rollStatCards();
        this.onAutoSave?.();
      }
      return { type: 'stat', cards: p.currentCardOffer };
    }

    return null;
  }

  chooseLevelUpCard(index) {
    const p = this.player;
    if (!p || !this.isInSafeZone()) return null;
    if (!Array.isArray(p.currentCardOffer) || !p.currentCardOffer[index]) return null;

    const offerType = p.currentOfferType || 'stat';
    const chosen = p.currentCardOffer[index];
    applyLevelUpCard(p, chosen);
    p.currentCardOffer = null;
    p.currentOfferType = null;

    let bonusTriggered = false;
    if (offerType === 'skill') {
      p.pendingSkillDrafts = Math.max(0, (p.pendingSkillDrafts || 1) - 1);
      this.audio.play('levelUp');
      this.onToast?.(`✨ 스킬 [${chosen.name}] ${chosen.isUpgrade ? `Lv.${chosen.nextSkillLevel} 강화!` : '습득 완료!'}`);
    } else {
      p.pendingLevelUps = Math.max(0, (p.pendingLevelUps || 1) - 1);
      // Roll lucky Bonus Skill Card round!
      const skillChance = Math.min(0.95, BASE_SKILL_BONUS_CHANCE + (this.perkBonus.skillBonusChance || 0));
      if (Math.random() < skillChance) {
        p.pendingSkillDrafts = (p.pendingSkillDrafts || 0) + 1;
        bonusTriggered = true;
        this.audio.play('chest');
        this.onToast?.(`✨ 행운 발동! 보너스 스킬 카드 3장이 한 번 더 등장합니다!`);
      } else {
        this.audio.play('levelUp');
        this.onToast?.(`🃏 [${chosen.name}] 스텟 카드 선택 완료!`);
      }
    }

    this.recalcStats(false);
    this.onHudDirty?.();
    this.onAutoSave?.();
    return { chosen, offerType, bonusTriggered };
  }

  recalcStats(healFull = false) {
    const prevMaxHp = this.player.maxHp || 100;
    const prevMaxMp = this.player.maxMp || 50;
    this.derived = computeDerivedStats(this.player, this.perkBonus);
    this.player.maxHp = this.derived.maxHp;
    this.player.maxMp = this.derived.maxMp;
    if (healFull) {
      this.player.hp = this.player.maxHp;
      this.player.mp = this.player.maxMp;
    } else {
      if (this.player.maxHp > prevMaxHp) this.player.hp += this.player.maxHp - prevMaxHp;
      if (this.player.maxMp > prevMaxMp) this.player.mp += this.player.maxMp - prevMaxMp;
      this.player.hp = Math.min(this.player.hp, this.player.maxHp);
      this.player.mp = Math.min(this.player.mp, this.player.maxMp);
    }
  }

  update(dt, input) {
    if (!this.active || this.paused) return;
    dt = Math.min(0.05, dt);
    this.elapsedTime += dt;

    const p = this.player;
    this.recalcStats(false);

    // Tick timers & buffs
    p.attackCd = Math.max(0, p.attackCd - dt);
    p.invulnTimer = Math.max(0, p.invulnTimer - dt);
    p.hitFlash = Math.max(0, p.hitFlash - dt);
    for (let i = 0; i < 4; i++) {
      p.skillCooldowns[i] = Math.max(0, p.skillCooldowns[i] - dt);
    }
    for (const key of ['guardBlock', 'guardShout', 'hawkEye', 'smokeStep', 'counterAtk', 'riposte', 'shadowHaste', 'killHaste']) {
      if (p.buffs[key] > 0) p.buffs[key] = Math.max(0, p.buffs[key] - dt);
    }

    // Keep active Guard shield pointed dynamically toward the nearest enemy!
    if (p.buffs.guardBlock > 0) {
      const nearAngle = this._getNearestEnemyAngle(360);
      if (nearAngle !== null) p.buffs.guardAngle = nearAngle;
    }

    // MP natural regen always; HP auto-regen ONLY in Safe Zones (zero outdoor HP regen!)
    p.mp = Math.min(p.maxMp, p.mp + this.derived.mpRegen * dt);
    const curZoneNow = getZoneAt(this.world, this.stage, p.x, p.y);
    const inSafeHub = curZoneNow && (curZoneNow.id === 'camp' || (curZoneNow.id === 'village' && curZoneNow.dangerClass === 'safe'));
    if (inSafeHub) {
      p.hp = Math.min(p.maxHp, p.hp + p.maxHp * 0.08 * dt);
      p.mp = Math.min(p.maxMp, p.mp + p.maxMp * 0.14 * dt);
    }

    // Check if player is walking on a Road (TILE.PATH -> +25% movement speed!)
    const curTx = Math.max(0, Math.min(this.world.width - 1, Math.floor(p.x / TILE_SIZE)));
    const curTy = Math.max(0, Math.min(this.world.height - 1, Math.floor(p.y / TILE_SIZE)));
    const onRoad = this.world.tiles[curTy * this.world.width + curTx] === TILE.PATH;
    const roadMult = onRoad ? 1.25 : 1.0;

    // Movement (or learned Dodge Roll dash)
    if (p.dodgeTimer > 0) {
      p.dodgeTimer -= dt;
      const spd = this.derived.moveSpeed * roadMult * 2.45;
      this._moveEntity(p, p.dodgeDir.x * spd * dt, p.dodgeDir.y * spd * dt);
      if (Math.random() < 0.55) this.spawnParticle(p.x, p.y, '#94a3b8', 3, 0.22);
    } else {
      const mv = input.getMoveVector();
      if (Math.abs(mv.x) > 0.05 || Math.abs(mv.y) > 0.05) {
        const spd = this.derived.moveSpeed * roadMult;
        this._moveEntity(p, mv.x * spd * dt, mv.y * spd * dt);
        p.facingAngle = Math.atan2(mv.y, mv.x);
        if (Math.abs(mv.x) > 0.1) p.facingX = mv.x >= 0 ? 1 : -1;
      }
    }

    if (input.attackHeld && p.attackCd <= 0) {
      this.performBasicAttack(input.mouseWorldDir);
    }

    // Fog of War & Zone
    this._updateFog(false);
    const newZone = getZoneAt(this.world, this.stage, p.x, p.y);
    if (!this.currentZone || newZone.name !== this.currentZone.name) {
      this.currentZone = newZone;
      this.onToast?.(`${newZone.name} (${newZone.danger})`);
      this.onHudDirty?.();
    }

    // Stage 1 Living World: Goblin Colony Warning, Final War Trigger, Camps & Raids, Village Guards!
    if (this.stage.mapType === 'open_kingdom') {
      this._updateKingdomWar(dt);
    }

    this._updateInteractable();
    this._updateAllies(dt);
    this._updateEnemies(dt);
    this._updateProjectiles(dt);
    this._updateEffects(dt);

    // Camera smooth follow
    this.camera.x += (p.x - this.camera.x) * Math.min(1, dt * 9);
    this.camera.y += (p.y - this.camera.y) * Math.min(1, dt * 9);
    if (this.camera.shake > 0) this.camera.shake = Math.max(0, this.camera.shake - dt * 24);

    this.autoSaveTimer += dt;
    if (this.autoSaveTimer >= 10) {
      this.autoSaveTimer = 0;
      this.onAutoSave?.();
    }
  }

  _moveEntity(ent, dx, dy) {
    let moved = false;
    if (dx !== 0 && isPositionWalkable(this.world, ent.x + dx, ent.y, ent.radius * 0.68)) {
      ent.x += dx;
      moved = true;
    }
    if (dy !== 0 && isPositionWalkable(this.world, ent.x, ent.y + dy, ent.radius * 0.68)) {
      ent.y += dy;
      moved = true;
    }
    return moved;
  }

  // Smooth obstacle-steering movement for direct / open paths
  _steerTowards(ent, tx, ty, spd, dt) {
    const dx = tx - ent.x;
    const dy = ty - ent.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 4) return;
    const baseAng = Math.atan2(dy, dx);
    ent.facing = dx >= 0 ? 1 : -1;

    const tryAngles = [0, 0.45, -0.45, 0.95, -0.95, 1.45, -1.45];
    for (const off of tryAngles) {
      const a = baseAng + off;
      const mx = Math.cos(a) * spd * dt;
      const my = Math.sin(a) * spd * dt;
      if (isPositionWalkable(this.world, ent.x + mx, ent.y + my, ent.radius * 0.6)) {
        ent.x += mx;
        ent.y += my;
        return;
      }
    }
  }

  // Fast ray-march check: true if no solid wall/tree blocks the straight segment
  _hasClearLine(x0, y0, x1, y1) {
    const dist = Math.hypot(x1 - x0, y1 - y0);
    if (dist <= 16) return true;
    const steps = Math.ceil(dist / 16);
    const w = this.world.width;
    const h = this.world.height;
    const tiles = this.world.tiles;
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      const tx = Math.floor((x0 + (x1 - x0) * t) / TILE_SIZE);
      const ty = Math.floor((y0 + (y1 - y0) * t) / TILE_SIZE);
      if (tx < 0 || ty < 0 || tx >= w || ty >= h) return false;
      if (!isWalkableTile(tiles[ty * w + tx])) return false;
    }
    return true;
  }

  /**
   * Fast bounded tile BFS pathfinder.
   * - Instant return when clear line-of-sight exists (zero BFS overhead!).
   * - Rejects targets whose shortest detour around walls/trees exceeds `maxTiles`.
   */
  _findTilePath(x0, y0, x1, y1, maxTiles = 11) {
    const euclid = Math.hypot(x1 - x0, y1 - y0);
    if (this._hasClearLine(x0, y0, x1, y1)) {
      const lenTiles = euclid / TILE_SIZE;
      if (lenTiles > maxTiles + 1) return { reachable: false, length: Infinity, path: null };
      return { reachable: true, length: lenTiles, path: [{ x: x1, y: y1 }] };
    }

    const w = this.world.width;
    const h = this.world.height;
    const tiles = this.world.tiles;
    const sx = Math.max(0, Math.min(w - 1, Math.floor(x0 / TILE_SIZE)));
    const sy = Math.max(0, Math.min(h - 1, Math.floor(y0 / TILE_SIZE)));
    const gx = Math.max(0, Math.min(w - 1, Math.floor(x1 / TILE_SIZE)));
    const gy = Math.max(0, Math.min(h - 1, Math.floor(y1 / TILE_SIZE)));

    if (Math.abs(gx - sx) + Math.abs(gy - sy) > maxTiles) {
      return { reachable: false, length: Infinity, path: null };
    }
    if (sx === gx && sy === gy) {
      return { reachable: true, length: 0, path: [{ x: x1, y: y1 }] };
    }

    const startKey = sy * w + sx;
    const goalKey = gy * w + gx;
    const gMap = new Map([[startKey, 0]]);
    const parentMap = new Map();
    const open = [{ key: startKey, f: Math.hypot(gx - sx, gy - sy) }];
    const closed = new Set();
    const MAX_VISITED = 420;
    let found = false;

    const dirs = [
      [1, 0], [-1, 0], [0, 1], [0, -1],
      [1, 1], [1, -1], [-1, 1], [-1, -1]
    ];

    while (open.length > 0 && closed.size < MAX_VISITED) {
      // Pick lowest f-score node (A* search — finds paths around castle walls in a tiny fraction of nodes!)
      let bestIdx = 0;
      for (let i = 1; i < open.length; i++) {
        if (open[i].f < open[bestIdx].f) bestIdx = i;
      }
      const cur = open[bestIdx].key;
      open.splice(bestIdx, 1);
      if (closed.has(cur)) continue;
      closed.add(cur);

      if (cur === goalKey) {
        found = true;
        break;
      }

      const curG = gMap.get(cur);
      if (curG >= maxTiles) continue;
      const cx = cur % w;
      const cy = (cur - cx) / w;

      for (const [dx, dy] of dirs) {
        const nx = cx + dx;
        const ny = cy + dy;
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        const nKey = ny * w + nx;
        if (closed.has(nKey)) continue;
        if (!isWalkableTile(tiles[nKey])) continue;
        if (dx !== 0 && dy !== 0) {
          if (!isWalkableTile(tiles[cy * w + nx]) || !isWalkableTile(tiles[ny * w + cx])) continue;
        }
        const nextG = curG + (dx !== 0 && dy !== 0 ? 1.41 : 1);
        if (nextG > maxTiles) continue;
        const prevG = gMap.get(nKey);
        if (prevG === undefined || nextG < prevG) {
          gMap.set(nKey, nextG);
          parentMap.set(nKey, cur);
          open.push({ key: nKey, f: nextG + Math.hypot(gx - nx, gy - ny) });
        }
      }
    }

    if (!found) return { reachable: false, length: Infinity, path: null };

    const path = [];
    let trace = goalKey;
    while (trace !== startKey && trace !== undefined) {
      const tx = trace % w;
      const ty = (trace - tx) / w;
      path.push({ x: tx * TILE_SIZE + TILE_SIZE / 2, y: ty * TILE_SIZE + TILE_SIZE / 2 });
      trace = parentMap.get(trace);
    }
    path.reverse();
    if (path.length > 0) {
      path[path.length - 1] = { x: x1, y: y1 };
    }
    return { reachable: true, length: gMap.get(goalKey), path };
  }

  // Smart path-following movement: direct when unobstructed, tile waypoints around walls/gates!
  _moveSmartTowards(ent, tx, ty, spd, dt, maxDetourTiles = 14) {
    if (this._hasClearLine(ent.x, ent.y, tx, ty)) {
      ent._navPath = null;
      this._steerTowards(ent, tx, ty, spd, dt);
      return;
    }

    ent._navRefresh = (ent._navRefresh || 0) - dt;
    if (!ent._navPath || ent._navPath.length === 0 || ent._navRefresh <= 0) {
      ent._navRefresh = 0.45 + Math.random() * 0.15;
      const res = this._findTilePath(ent.x, ent.y, tx, ty, maxDetourTiles);
      ent._navPath = res.reachable ? res.path : null;
    }

    if (ent._navPath && ent._navPath.length > 0) {
      while (ent._navPath.length > 1 && Math.hypot(ent._navPath[0].x - ent.x, ent._navPath[0].y - ent.y) < 16) {
        ent._navPath.shift();
      }
      const wp = ent._navPath[0];
      this._steerTowards(ent, wp.x, wp.y, spd, dt);
    } else {
      this._steerTowards(ent, tx, ty, spd, dt);
    }
  }

  _updateFog(force = false) {
    const ptx = Math.floor(this.player.x / TILE_SIZE);
    const pty = Math.floor(this.player.y / TILE_SIZE);
    if (!force && ptx === this.lastFogTile.x && pty === this.lastFogTile.y) return;
    this.lastFogTile.x = ptx;
    this.lastFogTile.y = pty;

    const w = this.world.width;
    const h = this.world.height;
    const fog = this.world.fog;
    for (let i = 0; i < fog.length; i++) {
      if (fog[i] === 2) fog[i] = 1;
    }
    const px = this.player.x / TILE_SIZE;
    const py = this.player.y / TILE_SIZE;
    const r = this.derived.visionRadius;
    const r2 = r * r;
    const minX = Math.max(0, Math.floor(px - r));
    const maxX = Math.min(w - 1, Math.ceil(px + r));
    const minY = Math.max(0, Math.floor(py - r));
    const maxY = Math.min(h - 1, Math.ceil(py + r));
    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        const dx = x + 0.5 - px;
        const dy = y + 0.5 - py;
        if (dx * dx + dy * dy <= r2) fog[y * w + x] = 2;
      }
    }
  }

  // =========================================================================
  // STAGE 1 LIVING KINGDOM, GOBLIN CAMPS, RAIDS, AND FINAL WAR SIMULATION
  // =========================================================================
  _findRaidTarget(fromX, fromY) {
    const livingVillages = (this.world.villages || []).filter((v) => !v.fallen);
    if (livingVillages.length > 0) {
      let best = livingVillages[0];
      let bestD = Math.hypot(best.x - fromX, best.y - fromY);
      for (const v of livingVillages) {
        const d = Math.hypot(v.x - fromX, v.y - fromY);
        if (d < bestD) { bestD = d; best = v; }
      }
      return { type: 'village', id: best.id, obj: best };
    }
    if (this.world.kingdom && !this.world.kingdom.fallen) {
      return { type: 'kingdom', id: this.world.kingdom.id, obj: this.world.kingdom };
    }
    return null;
  }

  _getTargetObj(type, id) {
    if (type === 'village') {
      return (this.world.villages || []).find((v) => v.id === id && !v.fallen) || null;
    }
    if (type === 'kingdom' && this.world.kingdom && !this.world.kingdom.fallen) {
      return this.world.kingdom;
    }
    return null;
  }

  _updateKingdomWar(dt) {
    const w = this.world;
    const p = this.player;

    // 1. Decay village under-attack indicator + steady HP repair & guard reinforcement while standing
    for (const v of w.villages) {
      if (v.fallen) continue;
      if (v.underAttackTimer > 0) {
        v.underAttackTimer = Math.max(0, v.underAttackTimer - dt);
      } else if (v.hp < v.maxHp) {
        v.hp = Math.min(v.maxHp, v.hp + 4.5 * dt);
      }
      // Slowly replenish a fallen guard every 35s while village stands (max 5)
      v.reinforceTimer = (v.reinforceTimer ?? 35) - dt;
      if (v.reinforceTimer <= 0) {
        v.reinforceTimer = 35;
        const aliveGuards = w.allies.filter((a) => !a.dead && a.homeId === v.id).length;
        if (aliveGuards < 5) {
          const ang = Math.random() * Math.PI * 2;
          w.allies.push(
            createAllyInstance('guard', v.x + Math.cos(ang) * 85, v.y + Math.sin(ang) * 85, v.id, `ally_re_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`)
          );
        }
      }
    }

    // Human Kingdom gradual repair & knight replenishment while standing
    if (w.kingdom && !w.kingdom.fallen) {
      if (w.kingdom.hp < w.kingdom.maxHp) {
        w.kingdom.hp = Math.min(w.kingdom.maxHp, w.kingdom.hp + 3.0 * dt);
      }
      w.kingdom.reinforceTimer = (w.kingdom.reinforceTimer ?? 35) - dt;
      if (w.kingdom.reinforceTimer <= 0) {
        w.kingdom.reinforceTimer = 35;
        const aliveKnights = w.allies.filter((a) => !a.dead && a.homeId === 'human_kingdom').length;
        if (aliveKnights < 6) {
          const ang = Math.random() * Math.PI * 2;
          w.allies.push(
            createAllyInstance('knight', w.kingdom.x + Math.cos(ang) * 140, w.kingdom.y + Math.sin(ang) * 140, 'human_kingdom', `ally_kn_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`)
          );
        }
      }
    }

    // 2. Goblin Colony Boundary Warning & Final War Trigger!
    if (w.colony) {
      const distColony = Math.hypot(p.x - w.colony.x, p.y - w.colony.y);
      if (!this.colonyWarned && distColony <= w.colony.warningRadius) {
        this.colonyWarned = true;
        this.onToast?.('☠️ 거대한 고블린 군락 경계입니다! 안으로 진입하면 최종 결전이 시작됩니다!');
      }
      if (!w.finalWarStarted && distColony <= w.colony.triggerRadius) {
        this._startFinalWar();
      }
    }

    // 3. Active Goblin Camps: Periodic Spawning -> Launch Raid Squad when stacked!
    const liveEnemyCount = w.enemies.reduce((acc, e) => acc + (e.dead ? 0 : 1), 0);
    for (const camp of w.goblinCamps) {
      if (camp.destroyed) continue;
      camp.spawnTimer -= dt;
      if (camp.spawnTimer <= 0) {
        camp.spawnTimer = w.finalWarStarted ? camp.spawnInterval * 0.6 : camp.spawnInterval;

        // Clean dead UIDs from garrison
        camp.garrisonUids = camp.garrisonUids.filter((uid) => {
          const en = w.enemies.find((x) => x.uid === uid);
          return en && !en.dead && !en.raidMode;
        });

        if (liveEnemyCount < 310) {
          const pool = camp.tier === 1
            ? ['goblin_scout']
            : camp.tier === 2
              ? ['goblin_scout', 'goblin_archer']
              : ['goblin_scout', 'goblin_archer', 'goblin_assassin'];
          const tId = pool[Math.floor(Math.random() * pool.length)];
          const ang = Math.random() * Math.PI * 2;
          const uid = `e_${w.nextEnemyUid++}`;
          const spawned = createEnemyInstance(tId, camp.x + Math.cos(ang) * 52, camp.y + Math.sin(ang) * 52, camp.tier, uid, { campId: camp.id });
          if (spawned) {
            w.enemies.push(spawned);
            camp.garrisonUids.push(uid);
          }
        }

        // If enough goblins stacked up (or Final War is active!), launch a Raid Squad!
        const threshold = w.finalWarStarted ? 2 : camp.raidThreshold;
        if (camp.garrisonUids.length >= threshold) {
          const target = this._findRaidTarget(camp.x, camp.y);
          if (target) {
            for (const uid of camp.garrisonUids) {
              const g = w.enemies.find((x) => x.uid === uid);
              if (g && !g.dead) {
                g.raidMode = true;
                g.raidTargetType = target.type;
                g.raidTargetId = target.id;
              }
            }
            camp.garrisonUids = [];
            this.onToast?.(`⚠️ [${camp.name}] 습격대가 [${target.obj.name}]을 향해 진격합니다!`);
            this.onHudDirty?.();
          }
        }
      }
    }

    // 3.5. Global World-Map Goblin Camp Proliferation Timer (single world cycle, expands nearest to Goblin territory first!)
    w.campExpandTimer = (w.campExpandTimer ?? 75) - dt;
    if (w.campExpandTimer <= 0) {
      w.campExpandTimer = w.finalWarStarted ? 45 : (w.campExpandInterval || 75);
      this._tryExpandGoblinCamp();
    }

    // 4. Final War: Continuous Goblin Legion waves marching from the Goblin Colony toward the Human Kingdom!
    if (w.finalWarStarted) {
      w.warWaveTimer -= dt;
      if (w.warWaveTimer <= 0) {
        w.warWaveTimer = 24;
        if (liveEnemyCount < 330) {
          const target = this._findRaidTarget(w.colony.gateX, w.colony.gateY);
          if (target) {
            const waveTypes = ['goblin_scout', 'goblin_archer', 'goblin_assassin'];
            for (let i = 0; i < 4; i++) {
              const tId = waveTypes[i % waveTypes.length];
              const uid = `e_${w.nextEnemyUid++}`;
              const en = createEnemyInstance(
                tId,
                w.colony.gateX + (Math.random() - 0.5) * 80,
                w.colony.gateY + (Math.random() - 0.5) * 80,
                3,
                uid,
                { raidMode: true, raidTargetType: target.type, raidTargetId: target.id }
              );
              if (en) w.enemies.push(en);
            }
            this.onToast?.(`⚔️ 고블린 대군단 증원군이 [${target.obj.name}] 방면으로 진격합니다!`);
          }
        }
      }
    }
  }

  _startFinalWar() {
    const w = this.world;
    w.finalWarStarted = true;
    w.warWaveTimer = 14;
    this.audio.play('bossAlert');
    this.camera.shake = 10;
    this.onToast?.('⚔️ 최종 결전 개시! 모든 고블린 군단이 인간 왕국을 향해 총진격합니다!');

    // Mobilize every idle camp goblin & nearby non-boss goblin to march on the Human Kingdom / Villages!
    for (const e of w.enemies) {
      if (e.dead || e.isBoss || e.isElite) continue;
      if (e.campId || Math.random() < 0.45) {
        const target = this._findRaidTarget(e.x, e.y);
        if (target) {
          e.raidMode = true;
          e.raidTargetType = target.type;
          e.raidTargetId = target.id;
        }
      }
    }
    for (const c of w.goblinCamps) c.garrisonUids = [];

    // Rally 3 reinforcement Royal Knights at the Human Kingdom gates!
    if (w.kingdom && !w.kingdom.fallen) {
      for (let i = 0; i < 3; i++) {
        const a = (Math.PI * 2 * i) / 3;
        w.allies.push(
          createAllyInstance(
            'knight',
            w.kingdom.x + Math.cos(a) * 140,
            w.kingdom.y + Math.sin(a) * 140,
            'human_kingdom',
            `ally_war_${Date.now()}_${i}`
          )
        );
      }
    }
    this.onHudDirty?.();
  }

  _stampCampClearing(cx, cy, radius = 3.4) {
    const w = this.world.width;
    const h = this.world.height;
    const r2 = radius * radius;
    for (let y = Math.max(2, Math.floor(cy - radius)); y <= Math.min(h - 3, Math.ceil(cy + radius)); y++) {
      for (let x = Math.max(2, Math.floor(cx - radius)); x <= Math.min(w - 3, Math.ceil(cx + radius)); x++) {
        const dx = x - cx;
        const dy = y - cy;
        if (dx * dx + dy * dy <= r2) {
          this.world.tiles[y * w + x] = TILE.BOSS;
        }
      }
    }
  }

  _tryExpandGoblinCamp() {
    const w = this.world;
    if (!w.colony || !w.kingdom) return;
    const activeWildCamps = w.goblinCamps.filter((c) => !c.destroyed && !c.isOccupiedVillage).length;
    if (activeWildCamps >= 14) return;

    const colonyTx = Math.floor(w.colony.x / TILE_SIZE);
    const colonyTy = Math.floor(w.colony.y / TILE_SIZE);
    const candidates = [];

    for (let ty = 7; ty < w.height - 7; ty += 4) {
      for (let tx = 7; tx < w.width - 7; tx += 4) {
        const idx = ty * w.width + tx;
        if (!isWalkableTile(w.tiles[idx])) continue;
        const z = w.zoneGrid[idx];
        // Exclude Human Kingdom (0), Village centers (1), and Goblin Colony interior (5)
        if (z === 0 || z === 1 || z === 5) continue;

        // Must be outside Human Kingdom buffer
        if (Math.hypot(tx - w.kingdom.tileX, ty - w.kingdom.tileY) < 20) continue;
        // Must be outside Goblin Colony core walls
        const dColony = Math.hypot(tx - colonyTx, ty - colonyTy);
        if (dColony < 19) continue;
        // Must not overlap any Village
        if (w.villages.some((v) => Math.hypot(tx - v.tileX, ty - v.tileY) < 13)) continue;
        // Must not overlap any existing active Goblin Camp
        if (w.goblinCamps.some((c) => !c.destroyed && Math.hypot(tx - c.tileX, ty - c.tileY) < 15)) continue;

        // Ensure open room (3x3 neighborhood mostly walkable)
        let openCount = 0;
        for (let oy = -1; oy <= 1; oy++) {
          for (let ox = -1; ox <= 1; ox++) {
            if (isWalkableTile(w.tiles[(ty + oy) * w.width + (tx + ox)])) openCount++;
          }
        }
        if (openCount < 7) continue;

        candidates.push({ tx, ty, dColony, z });
      }
    }

    if (candidates.length === 0) return;

    // Prioritize free spaces CLOSEST to Goblin territory first!
    candidates.sort((a, b) => a.dColony - b.dColony);
    const pickPool = candidates.slice(0, Math.min(4, candidates.length));
    const chosen = pickPool[Math.floor(Math.random() * pickPool.length)];

    this._stampCampClearing(chosen.tx, chosen.ty, 3.4);
    w.expandedCampCount = (w.expandedCampCount || 0) + 1;
    const tier = chosen.z >= 4 ? 3 : chosen.z === 3 ? 2 : 1;
    const gx = chosen.tx * TILE_SIZE + TILE_SIZE / 2;
    const gy = chosen.ty * TILE_SIZE + TILE_SIZE / 2;

    const newCamp = {
      id: `gcamp_exp_${w.expandedCampCount}_${Date.now().toString(36)}`,
      name: `확장 고블린 캠프 #${w.expandedCampCount}`,
      x: gx,
      y: gy,
      tileX: chosen.tx,
      tileY: chosen.ty,
      tier,
      hp: 150 + tier * 45,
      maxHp: 150 + tier * 45,
      destroyed: false,
      isDynamic: true,
      spawnTimer: 18,
      spawnInterval: 28 - tier * 2,
      raidThreshold: 5,
      garrisonUids: []
    };
    w.goblinCamps.push(newCamp);

    // 50% chance for a treasure chest inside the newly expanded Goblin Camp!
    if (Math.random() < 0.5) {
      const cAng = Math.random() * Math.PI * 2;
      w.nextChestId = (w.nextChestId || 100) + 1;
      w.chests.push({
        id: `chest_dyn_${w.nextChestId}`,
        x: gx + Math.cos(cAng) * 44,
        y: gy + Math.sin(cAng) * 44,
        tier,
        rare: tier >= 3 && Math.random() < 0.35,
        hidden: false,
        opened: false,
        campId: newCamp.id,
        isDynamic: true
      });
    }

    // Spawn 2 initial camp defenders
    const liveEnemyCount = w.enemies.reduce((acc, e) => acc + (e.dead ? 0 : 1), 0);
    if (liveEnemyCount < 310) {
      const pool = tier === 1 ? ['goblin_scout'] : tier === 2 ? ['goblin_scout', 'goblin_archer'] : ['goblin_scout', 'goblin_archer', 'goblin_assassin'];
      for (let k = 0; k < 2; k++) {
        const ang = Math.random() * Math.PI * 2;
        const tId = pool[Math.floor(Math.random() * pool.length)];
        const uid = `e_${w.nextEnemyUid++}`;
        const en = createEnemyInstance(tId, gx + Math.cos(ang) * 48, gy + Math.sin(ang) * 48, tier, uid, { campId: newCamp.id });
        if (en) {
          w.enemies.push(en);
          newCamp.garrisonUids.push(uid);
        }
      }
    }

    this.onToast?.(`⛺ 고블린 세력이 확장되어 [${newCamp.name}]가 새로 세워졌습니다!`);
    this.onHudDirty?.();
  }

  _occupyFallenVillage(village) {
    const w = this.world;
    const occId = `occ_${village.id}`;
    let occCamp = w.goblinCamps.find((c) => c.id === occId);
    if (occCamp) {
      occCamp.destroyed = false;
      occCamp.hp = occCamp.maxHp;
      occCamp.spawnTimer = 18;
      occCamp.garrisonUids = [];
    } else {
      occCamp = {
        id: occId,
        name: `${village.name} 점령 캠프`,
        x: village.x,
        y: village.y,
        tileX: village.tileX,
        tileY: village.tileY,
        tier: 2,
        hp: 240,
        maxHp: 240,
        destroyed: false,
        isOccupiedVillage: true,
        villageId: village.id,
        spawnTimer: 18,
        spawnInterval: 24,
        raidThreshold: 5,
        garrisonUids: []
      };
      w.goblinCamps.push(occCamp);
    }
  }

  _damageVillageOrKingdom(targetType, targetId, dmg) {
    const obj = this._getTargetObj(targetType, targetId);
    if (!obj || obj.fallen) return;
    obj.hp = Math.max(0, obj.hp - dmg);
    obj.underAttackTimer = 5.0;
    this.addFloatingText(obj.x, obj.y - 28, `-${dmg}`, '#f97316');

    if (obj.hp <= 0) {
      obj.fallen = true;
      if (targetType === 'village') {
        this.audio.play('bossAlert');
        this._occupyFallenVillage(obj);
        this.onToast?.(`🔥 [${obj.name}]이 점령당해 고블린 캠프화되었습니다! 캠프를 파괴해 포로 주민을 구출하세요!`);
        // Reassign raiders to next living village or Kingdom
        for (const e of this.world.enemies) {
          if (!e.dead && e.raidMode && e.raidTargetId === obj.id) {
            const next = this._findRaidTarget(e.x, e.y);
            if (next) {
              e.raidTargetType = next.type;
              e.raidTargetId = next.id;
            }
          }
        }
      } else if (targetType === 'kingdom') {
        this.active = false;
        this.audio.play('gameOver');
        this.onPlayerDeath?.({
          stage: this.stage,
          playerLevel: this.player.level,
          kills: this.player.kills,
          elapsedTime: Math.round(this.elapsedTime),
          reason: 'kingdom_fallen'
        });
      }
      this.onHudDirty?.();
    }
  }

  _updateAllies(dt) {
    const allies = this.world.allies;
    if (!allies || allies.length === 0) return;

    const MAX_GUARD_PATH_TILES = 11;

    for (const a of allies) {
      if (a.dead) continue;
      if (a.hitFlash > 0) a.hitFlash -= dt;
      if (a.attackCd > 0) a.attackCd -= dt;
      a._aggroCd = (a._aggroCd ?? Math.random() * 0.25) - dt;

      const scanRadius = a.kind === 'knight' ? 320 : 250;
      let target = a._targetUid ? this.world.enemies.find((e) => e.uid === a._targetUid && !e.dead) : null;

      // Always re-evaluate if cooldown elapsed, no target, or target moved far away!
      // Picks the enemy with the shortest ACTUAL walkable path distance (ignores overly long wall detours,
      // and immediately switches when a closer enemy appears on the same side of the wall!).
      if (a._aggroCd <= 0 || !target || Math.hypot(target.x - a.x, target.y - a.y) > scanRadius * 1.25) {
        a._aggroCd = 0.25 + Math.random() * 0.1;
        let bestEnemy = null;
        let bestEffDist = Infinity;
        let bestPath = null;

        for (const e of this.world.enemies) {
          if (e.dead) continue;
          const d = Math.hypot(e.x - a.x, e.y - a.y);
          if (d >= scanRadius || d >= bestEffDist) continue;

          if (this._hasClearLine(a.x, a.y, e.x, e.y)) {
            bestEffDist = d;
            bestEnemy = e;
            bestPath = null;
          } else {
            const res = this._findTilePath(a.x, a.y, e.x, e.y, MAX_GUARD_PATH_TILES);
            if (!res.reachable) continue; // Detour around wall is too long -> do NOT aggro!
            const pathPx = res.length * TILE_SIZE;
            if (pathPx < bestEffDist) {
              bestEffDist = pathPx;
              bestEnemy = e;
              bestPath = res.path;
            }
          }
        }

        target = bestEnemy;
        a._targetUid = target ? target.uid : null;
        a._navPath = bestPath;
        a._navRefresh = 0.45;
      } else if (target) {
        // Quick check every frame: if a much closer CLEAR-LOS enemy appears, switch immediately!
        const curDist = this._hasClearLine(a.x, a.y, target.x, target.y)
          ? Math.hypot(target.x - a.x, target.y - a.y)
          : Math.hypot(target.x - a.x, target.y - a.y) + 96;
        for (const e of this.world.enemies) {
          if (e.dead || e === target) continue;
          const d = Math.hypot(e.x - a.x, e.y - a.y);
          if (d + 20 < curDist && d < scanRadius && this._hasClearLine(a.x, a.y, e.x, e.y)) {
            target = e;
            a._targetUid = e.uid;
            a._navPath = null;
            break;
          }
        }
      }

      if (target) {
        const dTarget = Math.hypot(target.x - a.x, target.y - a.y);
        a.facing = target.x >= a.x ? 1 : -1;
        const canStrike = dTarget <= a.attackRange && this._hasClearLine(a.x, a.y, target.x, target.y);
        if (!canStrike) {
          this._moveSmartTowards(a, target.x, target.y, a.speed, dt, MAX_GUARD_PATH_TILES + 2);
        } else if (a.attackCd <= 0) {
          a.attackCd = a.kind === 'knight' ? 0.82 : 0.85;
          const dmg = Math.max(2, Math.round(a.physAtk - target.defense * 0.4));
          target.hp -= dmg;
          target.hitFlash = 0.12;
          if (Math.hypot(a.x - this.player.x, a.y - this.player.y) < 420) {
            this.slashes.push({
              x: a.x,
              y: a.y,
              angle: Math.atan2(target.y - a.y, target.x - a.x),
              range: 34,
              arc: Math.PI * 0.6,
              color: '#93c5fd',
              timer: 0.14,
              maxTimer: 0.14
            });
            this.addFloatingText(target.x, target.y - 16, `${dmg}`, '#93c5fd');
          }
          if (target.hp <= 0) {
            target.dead = true;
            target.hp = 0;
            a._targetUid = null;
          }
        }
      } else {
        // Return smartly to home patrol point & recover HP
        const dh = Math.hypot(a.homeX - a.x, a.homeY - a.y);
        if (dh > 28) {
          this._moveSmartTowards(a, a.homeX, a.homeY, a.speed * 0.75, dt, 16);
        } else if (a.hp < a.maxHp) {
          a.hp = Math.min(a.maxHp, a.hp + 4 * dt);
        }
      }
    }
  }

  _updateInteractable() {
    const p = this.player;
    let best = null;
    let bestDist = 56;

    for (const npc of this.world.npcs) {
      if (npc.villageId) {
        const v = (this.world.villages || []).find((x) => x.id === npc.villageId);
        if (v && v.fallen) continue;
      }
      const d = Math.hypot(npc.x - p.x, npc.y - p.y);
      if (d < bestDist) {
        bestDist = d;
        best = { kind: 'npc', obj: npc, label: `⚡ [E] ${npc.name}` };
      }
    }
    for (const c of this.world.chests) {
      if (c.opened) continue;
      const d = Math.hypot(c.x - p.x, c.y - p.y);
      if (d < bestDist) {
        bestDist = d;
        best = { kind: 'chest', obj: c, label: c.rare ? '💎 [E] 숨겨진 보물상자 열기' : '📦 [E] 보물상자 열기' };
      }
    }
    this.nearestInteractable = best;
  }

  interact() {
    if (!this.active || this.paused || !this.nearestInteractable) return;
    const target = this.nearestInteractable;
    if (target.kind === 'npc') {
      this.onOpenCamp?.(target.obj.tab);
    } else if (target.kind === 'chest') {
      this._openChest(target.obj);
    }
  }

  _openChest(chest) {
    chest.opened = true;
    this.audio.play('chest');
    const goldBase = (chest.rare ? 55 : 26) + chest.tier * (chest.rare ? 22 : 12);
    const gold = Math.round(goldBase * (1 + this.perkBonus.goldGainPct));
    this.player.gold += gold;
    this.addFloatingText(chest.x, chest.y - 16, `+${gold} G`, '#facc15');

    const potCount = chest.rare ? 2 : 1;
    this.player.potions += potCount;
    this.addFloatingText(chest.x, chest.y - 32, `+${potCount} 물약`, '#4ade80');
    this.onToast?.(`${chest.rare ? '💎 숨겨진 보물상자' : '📦 보물상자'}: +${gold}G & 물약 +${potCount}!`);
    for (let i = 0; i < 14; i++) this.spawnParticle(chest.x, chest.y, chest.rare ? '#38bdf8' : '#facc15', 3, 0.55);
    this.onHudDirty?.();
  }

  _getNearestEnemyAngle(maxDist = 360) {
    const p = this.player;
    let nearest = null;
    let bestD = maxDist;
    for (const e of this.world.enemies) {
      if (e.dead || !e.revealed) continue;
      const d = Math.hypot(e.x - p.x, e.y - p.y);
      if (d < bestD) { bestD = d; nearest = e; }
    }
    return nearest ? Math.atan2(nearest.y - p.y, nearest.x - p.x) : null;
  }

  _getAimAngle(overrideDir = null) {
    if (overrideDir) return Math.atan2(overrideDir.y, overrideDir.x);
    const p = this.player;
    let nearest = null;
    let bestD = 360;
    for (const e of this.world.enemies) {
      if (e.dead || !e.revealed) continue;
      const d = Math.hypot(e.x - p.x, e.y - p.y);
      if (d < bestD) { bestD = d; nearest = e; }
    }
    // Also aim at nearby Goblin Camp Totems!
    for (const c of this.world.goblinCamps || []) {
      if (c.destroyed) continue;
      const d = Math.hypot(c.x - p.x, c.y - p.y);
      if (d < bestD) { bestD = d; nearest = c; }
    }
    if (nearest) return Math.atan2(nearest.y - p.y, nearest.x - p.x);
    return p.facingAngle;
  }

  performBasicAttack(overrideDir = null) {
    if (!this.active || this.paused) return;
    const p = this.player;
    if (p.attackCd > 0) return;

    const wType = this.derived.weaponType || 'sword';
    const baseCd = wType === 'bow' ? 1.15 : 1.0;
    p.attackCd = baseCd / this.derived.atkSpeed;

    const angle = this._getAimAngle(overrideDir);
    p.facingAngle = angle;
    p.facingX = Math.cos(angle) >= 0 ? 1 : -1;

    const spellbladeMult = p.buffs.spellblade ? 1 + (this.perkBonus.spellbladePct || 0) : 1;
    p.buffs.spellblade = false;

    const reachPx = (this.derived.weaponReach || 1.5) * PIXELS_PER_METER;

    if (wType === 'bow') {
      this.audio.play('bow');
      const arrowSpeed = 410;
      this.projectiles.push({
        fromPlayer: true,
        x: p.x + Math.cos(angle) * 14,
        y: p.y + Math.sin(angle) * 14,
        vx: Math.cos(angle) * arrowSpeed,
        vy: Math.sin(angle) * arrowSpeed,
        radius: 5,
        damage: Math.round(this.derived.physAtk * 0.95 * spellbladeMult),
        damageType: 'phys',
        color: '#fde047',
        life: Math.max(0.25, reachPx / arrowSpeed),
        bonusMagic: Math.round(this.derived.totalStats.mag * (this.perkBonus.bonusMagicOnHitRatio || 0))
      });
    } else if (wType === 'staff') {
      this.audio.play('magic');
      const orbSpeed = 340;
      this.projectiles.push({
        fromPlayer: true,
        x: p.x + Math.cos(angle) * 14,
        y: p.y + Math.sin(angle) * 14,
        vx: Math.cos(angle) * orbSpeed,
        vy: Math.sin(angle) * orbSpeed,
        radius: 7,
        damage: Math.round(this.derived.magAtk * 1.0 * spellbladeMult),
        damageType: 'mag',
        color: '#c084fc',
        life: Math.max(0.25, reachPx / orbSpeed),
        bonusMagic: Math.round(this.derived.totalStats.mag * (this.perkBonus.bonusMagicOnHitRatio || 0))
      });
    } else {
      // Narrow, single-target melee strike using weapon's exact meter reach (Sword = 1.5m = 48px)
      this.audio.play('swing');
      const range = reachPx;
      const arc = Math.PI * 0.36;
      const dmg = Math.round(this.derived.physAtk * spellbladeMult);
      this.slashes.push({ x: p.x, y: p.y, angle, range, arc, color: '#f8fafc', timer: 0.15, maxTimer: 0.15 });
      this._meleeHitCheck(p.x, p.y, angle, range, arc, dmg, 'phys', true, 8, true);

      // 4단계 전설 검술 패시브: 바람 가르기 (검풍 투사체 추가 발사!)
      const windLv = (p.skillLevels && p.skillLevels.wind_cleave) || (p.learnedSkills.includes('wind_cleave') ? 1 : 0);
      if (windLv > 0 && wType === 'sword') {
        const waveSpeed = 430;
        const waveReachPx = (6.5 + (windLv - 1) * 0.75) * PIXELS_PER_METER;
        const waveScale = 0.75 + (windLv - 1) * 0.2;
        this.audio.play('bow');
        this.projectiles.push({
          fromPlayer: true,
          shape: 'crescent',
          angle,
          x: p.x + Math.cos(angle) * 18,
          y: p.y + Math.sin(angle) * 18,
          vx: Math.cos(angle) * waveSpeed,
          vy: Math.sin(angle) * waveSpeed,
          radius: 14,
          damage: Math.round(this.derived.physAtk * waveScale * spellbladeMult),
          damageType: 'phys',
          pierce: true,
          hitIds: new Set(),
          color: '#38bdf8',
          life: waveReachPx / waveSpeed,
          bonusMagic: Math.round(this.derived.totalStats.mag * (this.perkBonus.bonusMagicOnHitRatio || 0))
        });
      }
    }
  }

  _performLearnedDodge(inputMoveVec = null) {
    const p = this.player;
    p.dodgeTimer = 0.21;
    p.invulnTimer = 0.30 * (1 + (this.perkBonus.dodgeInvulnPct || 0));

    let dx = inputMoveVec ? inputMoveVec.x : 0;
    let dy = inputMoveVec ? inputMoveVec.y : 0;
    if (Math.hypot(dx, dy) < 0.1) {
      dx = Math.cos(p.facingAngle);
      dy = Math.sin(p.facingAngle);
    }
    const len = Math.hypot(dx, dy) || 1;
    p.dodgeDir = { x: dx / len, y: dy / len };

    if (this.perkBonus.dodgeHastePct > 0) p.buffs.shadowHaste = 3.0;
    this.audio.play('dodge');
    this.addFloatingText(p.x, p.y - 18, '구르기!', '#38bdf8');
  }

  usePotion() {
    if (!this.active || this.paused) return;
    const p = this.player;
    if (p.potions <= 0) {
      this.onToast?.('물약이 부족합니다! 왕국 상점에서 구매하세요.');
      return;
    }
    if (p.hp >= p.maxHp && p.mp >= p.maxMp) return;
    p.potions -= 1;
    const healHp = Math.round(p.maxHp * 0.55 * (1 + (this.perkBonus.potionHealPct || 0)));
    const healMp = Math.round(p.maxMp * 0.35);
    p.hp = Math.min(p.maxHp, p.hp + healHp);
    p.mp = Math.min(p.maxMp, p.mp + healMp);
    this.audio.play('potion');
    this.addFloatingText(p.x, p.y - 20, `+${healHp} HP`, '#4ade80');
    for (let i = 0; i < 10; i++) this.spawnParticle(p.x, p.y, '#4ade80', 3, 0.45);
    this.onHudDirty?.();
  }

  useSkill(slotIndex, moveVec = null) {
    if (!this.active || this.paused) return;
    const p = this.player;
    const skillId = p.equippedSkills[slotIndex];
    if (!skillId) return;
    const sk = SKILLS[skillId];
    if (!sk || p.skillCooldowns[slotIndex] > 0) return;

    const mpCost = Math.max(1, Math.round(sk.mpCost * (1 - (this.perkBonus.mpCostReduction || 0))));
    if (p.mp < mpCost) {
      this.addFloatingText(p.x, p.y - 22, 'MP 부족', '#a855f7');
      return;
    }

    p.mp -= mpCost;
    const skLv = (p.skillLevels && p.skillLevels[skillId]) || 1;
    const cdRed = (skillId === 'dodge_roll' ? (this.perkBonus.dodgeCdReduction || 0) : (this.perkBonus.skillCdReduction || 0)) + Math.min(0.28, (skLv - 1) * 0.06);
    p.skillCooldowns[slotIndex] = Math.max(0.45, sk.cooldown * (1 - cdRed));
    if (this.perkBonus.spellbladePct > 0) p.buffs.spellblade = true;

    if (skillId === 'dodge_roll') {
      this._performLearnedDodge(moveVec);
      this.onHudDirty?.();
      return;
    }

    const angle = this._getAimAngle();
    p.facingAngle = angle;
    p.facingX = Math.cos(angle) >= 0 ? 1 : -1;
    const skillMult = (1 + (this.perkBonus.skillDamagePct || 0) + (this.derived.passiveSkillDmgPct || 0)) * (1 + (skLv - 1) * 0.2);

    switch (skillId) {
      case 'guard_block': {
        this.audio.play('perk');
        const dur = sk.duration + (skLv - 1) * 0.25;
        p.buffs.guardBlock = dur;
        const nearAng = this._getNearestEnemyAngle(400);
        p.buffs.guardAngle = nearAng !== null ? nearAng : p.facingAngle;
        const mit = Math.round((this.derived.totalStats.str + this.derived.totalStats.vit) * (1 + (skLv - 1) * 0.2));
        this.addFloatingText(p.x, p.y - 24, `🛡️ 가드! (-${mit})`, '#38bdf8');
        break;
      }
      case 'power_slash': {
        this.audio.play('swing');
        const dmg = Math.round(this.derived.physAtk * sk.scale * skillMult);
        this.slashes.push({ x: p.x, y: p.y, angle, range: sk.range, arc: sk.arc, color: '#f97316', timer: 0.24, maxTimer: 0.24 });
        this._meleeHitCheck(p.x, p.y, angle, sk.range, sk.arc, dmg, 'phys', false, 18);
        break;
      }
      case 'whirlwind': {
        this.audio.play('swing');
        const dmg = Math.round(this.derived.physAtk * sk.scale * skillMult);
        this.slashes.push({ x: p.x, y: p.y, angle: 0, range: sk.range, arc: Math.PI * 2, color: '#38bdf8', timer: 0.28, maxTimer: 0.28 });
        this._meleeHitCheck(p.x, p.y, 0, sk.range, Math.PI * 2, dmg, 'phys', false, 30);
        break;
      }
      case 'guard_shout': {
        this.audio.play('perk');
        p.buffs.guardShout = sk.duration;
        const heal = Math.round(p.maxHp * 0.14);
        p.hp = Math.min(p.maxHp, p.hp + heal);
        this.slashes.push({ x: p.x, y: p.y, angle: 0, range: sk.range, arc: Math.PI * 2, color: '#facc15', timer: 0.3, maxTimer: 0.3 });
        this.addFloatingText(p.x, p.y - 24, `수호! +${heal} HP`, '#facc15');
        for (const e of this.world.enemies) {
          if (!e.dead && Math.hypot(e.x - p.x, e.y - p.y) < sk.range) {
            const ang = Math.atan2(e.y - p.y, e.x - p.x);
            this._moveEntity(e, Math.cos(ang) * 42, Math.sin(ang) * 42);
          }
        }
        break;
      }
      case 'piercing_arrow': {
        this.audio.play('bow');
        this.projectiles.push({
          fromPlayer: true, x: p.x, y: p.y, vx: Math.cos(angle) * sk.speed, vy: Math.sin(angle) * sk.speed,
          radius: 6, damage: Math.round(this.derived.physAtk * sk.scale * skillMult), damageType: 'phys',
          pierce: true, hitIds: new Set(), color: '#38bdf8', life: 1.05
        });
        break;
      }
      case 'triple_shot': {
        this.audio.play('bow');
        [-0.22, 0, 0.22].forEach((offset) => {
          const a = angle + offset;
          this.projectiles.push({
            fromPlayer: true, x: p.x, y: p.y, vx: Math.cos(a) * sk.speed, vy: Math.sin(a) * sk.speed,
            radius: 5, damage: Math.round(this.derived.physAtk * sk.scale * skillMult), damageType: 'phys',
            color: '#4ade80', life: 0.9
          });
        });
        break;
      }
      case 'hawk_eye': {
        this.audio.play('perk');
        p.buffs.hawkEye = sk.duration;
        this.addFloatingText(p.x, p.y - 24, '👁️ 매의 표식!', '#38bdf8');
        for (const e of this.world.enemies) {
          if (!e.dead && e.stealthed && !e.revealed && Math.hypot(e.x - p.x, e.y - p.y) < 340) {
            e.revealed = true;
            this.addFloatingText(e.x, e.y - 20, '👁️ 은신 포착!', '#38bdf8');
          }
        }
        break;
      }
      case 'shadow_dash': {
        this.audio.play('dodge');
        p.invulnTimer = Math.max(p.invulnTimer, 0.25);
        const steps = 10;
        const stepDist = sk.distance / steps;
        const dmg = Math.round(this.derived.physAtk * sk.scale * skillMult);
        const hitSet = new Set();
        for (let s = 0; s < steps; s++) {
          this._moveEntity(p, Math.cos(angle) * stepDist, Math.sin(angle) * stepDist);
          this.spawnParticle(p.x, p.y, '#818cf8', 4, 0.3);
          for (const e of this.world.enemies) {
            if (e.dead || hitSet.has(e.uid)) continue;
            if (Math.hypot(e.x - p.x, e.y - p.y) < e.radius + 26) {
              hitSet.add(e.uid);
              this._damageEnemy(e, dmg, 'phys', false);
            }
          }
        }
        break;
      }
      case 'venom_daggers': {
        this.audio.play('bow');
        [-0.12, 0.12].forEach((offset) => {
          const a = angle + offset;
          this.projectiles.push({
            fromPlayer: true, x: p.x, y: p.y, vx: Math.cos(a) * sk.speed, vy: Math.sin(a) * sk.speed,
            radius: 5, damage: Math.round(this.derived.physAtk * sk.scale * skillMult), damageType: 'phys',
            poisonDuration: sk.poisonDuration, poisonDps: Math.max(4, Math.round(this.derived.physAtk * 0.25)),
            color: '#22c55e', life: 0.85
          });
        });
        break;
      }
      case 'smoke_step': {
        this.audio.play('dodge');
        p.buffs.smokeStep = sk.duration;
        this.addFloatingText(p.x, p.y - 24, '💨 연막 스텝!', '#cbd5e1');
        for (let i = 0; i < 12; i++) this.spawnParticle(p.x, p.y, '#94a3b8', 5, 0.45);
        break;
      }
      case 'fireball': {
        this.audio.play('magic');
        this.projectiles.push({
          fromPlayer: true, x: p.x, y: p.y, vx: Math.cos(angle) * sk.speed, vy: Math.sin(angle) * sk.speed,
          radius: 9, damage: Math.round(this.derived.magAtk * sk.scale * skillMult), damageType: 'mag',
          aoeRadius: sk.aoeRadius, color: '#f97316', life: 1.15
        });
        break;
      }
      case 'frost_nova': {
        this.audio.play('magic');
        const dmg = Math.round(this.derived.magAtk * sk.scale * skillMult);
        this.slashes.push({ x: p.x, y: p.y, angle: 0, range: sk.range, arc: Math.PI * 2, color: '#67e8f9', timer: 0.34, maxTimer: 0.34 });
        for (const e of this.world.enemies) {
          if (!e.dead && Math.hypot(e.x - p.x, e.y - p.y) <= sk.range + e.radius) {
            e.slowTimer = sk.slowDuration;
            this._damageEnemy(e, dmg, 'mag', false);
          }
        }
        break;
      }
      case 'arcane_missiles': {
        this.audio.play('magic');
        [-0.35, 0, 0.35].forEach((offset) => {
          const a = angle + offset;
          this.projectiles.push({
            fromPlayer: true, x: p.x, y: p.y, vx: Math.cos(a) * sk.speed, vy: Math.sin(a) * sk.speed,
            radius: 6, damage: Math.round(this.derived.magAtk * sk.scale * skillMult), damageType: 'mag',
            homing: true, color: '#c084fc', life: 1.35
          });
        });
        break;
      }
    }
    this.onHudDirty?.();
  }

  _meleeHitCheck(ox, oy, angle, range, arc, baseDamage, dmgType, isBasic = false, knockback = 10, singleTarget = false) {
    const bonusMagic = isBasic ? Math.round(this.derived.totalStats.mag * (this.perkBonus.bonusMagicOnHitRatio || 0)) : 0;

    if (singleTarget) {
      // Basic melee hits ONLY the single closest target inside the compact attack cone
      let bestTarget = null;
      let bestKind = null;
      let bestDist = Infinity;

      for (const e of this.world.enemies) {
        if (e.dead) continue;
        const dx = e.x - ox;
        const dy = e.y - oy;
        const dist = Math.hypot(dx, dy);
        if (dist > range + e.radius) continue;
        if (arc < Math.PI * 1.99) {
          let diff = Math.atan2(dy, dx) - angle;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          if (Math.abs(diff) > arc * 0.55) continue;
        }
        if (dist < bestDist) {
          bestDist = dist;
          bestTarget = e;
          bestKind = 'enemy';
        }
      }
      for (const camp of this.world.goblinCamps || []) {
        if (camp.destroyed) continue;
        const dist = Math.hypot(camp.x - ox, camp.y - oy);
        if (dist <= range + 22 && dist < bestDist) {
          bestDist = dist;
          bestTarget = camp;
          bestKind = 'camp';
        }
      }
      if (bestKind === 'enemy') {
        this._damageEnemy(bestTarget, baseDamage, dmgType, isBasic, bonusMagic, knockback);
      } else if (bestKind === 'camp') {
        this._damageGoblinCamp(bestTarget, baseDamage + bonusMagic);
      }
      return;
    }

    for (const e of this.world.enemies) {
      if (e.dead) continue;
      const dx = e.x - ox;
      const dy = e.y - oy;
      if (Math.hypot(dx, dy) > range + e.radius) continue;
      if (arc < Math.PI * 1.99) {
        let diff = Math.atan2(dy, dx) - angle;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        if (Math.abs(diff) > arc * 0.55) continue;
      }
      this._damageEnemy(e, baseDamage, dmgType, isBasic, bonusMagic, knockback);
    }

    // Also hit destructible Goblin Camp Totems!
    for (const camp of this.world.goblinCamps || []) {
      if (camp.destroyed) continue;
      if (Math.hypot(camp.x - ox, camp.y - oy) <= range + 22) {
        this._damageGoblinCamp(camp, baseDamage + bonusMagic);
      }
    }
  }

  _damageGoblinCamp(camp, dmg) {
    if (camp.destroyed) return;
    const finalDmg = Math.max(1, Math.round(dmg));
    camp.hp -= finalDmg;
    this.audio.play('hit');
    this.addFloatingText(camp.x, camp.y - 24, `-${finalDmg}`, '#fb923c');
    for (let i = 0; i < 6; i++) this.spawnParticle(camp.x, camp.y, '#f97316', 3, 0.35);

    if (camp.hp <= 0) {
      camp.hp = 0;
      camp.destroyed = true;
      this.audio.play('chest');
      const gold = Math.round((35 + camp.tier * 20) * (1 + (this.perkBonus.goldGainPct || 0)));
      this.player.gold += gold;
      this.player.potions += 1;
      this._gainStageExp(65 + camp.tier * 25);

      if (camp.isOccupiedVillage && camp.villageId) {
        // Liberate the fallen village and rescue the captive villagers!
        const v = (this.world.villages || []).find((x) => x.id === camp.villageId);
        if (v) {
          v.fallen = false;
          v.hp = v.maxHp;
          v.underAttackTimer = 0;
          v.reinforceTimer = 35;
          for (let g = 0; g < 3; g++) {
            const ga = (Math.PI * 2 * g) / 3;
            this.world.allies.push(
              createAllyInstance(
                'guard',
                v.x + Math.cos(ga) * 84,
                v.y + Math.sin(ga) * 84,
                v.id,
                `ally_lib_${Date.now()}_${g}`
              )
            );
          }
          this.audio.play('levelUp');
          this.onToast?.(`🎉 [${v.name}] 해방! 포로 주민들을 구출해 마을(회복·대장간·레벨업)이 복구되었습니다! (+${gold}G)`);
          for (let i = 0; i < 28; i++) this.spawnParticle(camp.x, camp.y, i % 2 === 0 ? '#38bdf8' : '#facc15', 4, 0.7);
        }
      } else {
        this.onToast?.(`🔥 [${camp.name}] 파괴 완료! +${gold}G & 물약 +1 획득!`);
        for (let i = 0; i < 24; i++) this.spawnParticle(camp.x, camp.y, '#facc15', 4, 0.6);
      }
      this.onHudDirty?.();
    }
  }

  _damageEnemy(e, rawDamage, dmgType, isBasic = false, bonusMagic = 0, knockback = 8) {
    if (e.dead) return;
    if (e.stealthed && !e.revealed) e.revealed = true;

    const hitChance = computeHitChance(this.derived.accuracy, e.evasion);
    if (Math.random() * 100 >= hitChance) {
      this.audio.play('miss');
      this.addFloatingText(e.x, e.y - 16, '빗나감', '#94a3b8');
      return;
    }

    let dmg = rawDamage;
    if (this.perkBonus.ambushBonusPct > 0 && e.hp / e.maxHp >= 0.85) {
      dmg *= 1 + this.perkBonus.ambushBonusPct;
    }
    if (dmgType === 'phys') {
      dmg = Math.max(1, dmg * (1 - (e.physResist || 0)) - e.defense * 0.55);
    } else {
      dmg = Math.max(1, dmg * (e.magWeak || 1) - e.defense * 0.2);
    }

    const isCrit = Math.random() * 100 < this.derived.critChance;
    if (isCrit) dmg *= this.derived.critMult;
    if (this.player.buffs.riposte > 0) this.player.buffs.riposte = 0;

    let finalDmg = Math.max(1, Math.round(dmg));
    if (bonusMagic > 0) finalDmg += Math.max(1, Math.round(bonusMagic * (e.magWeak || 1)));

    e.hp -= finalDmg;
    e.hitFlash = 0.14;
    this.audio.play(isCrit ? 'crit' : 'hit');
    this.addFloatingText(
      e.x + (Math.random() - 0.5) * 14,
      e.y - e.radius - 6,
      isCrit ? `${finalDmg}!` : `${finalDmg}`,
      isCrit ? '#facc15' : dmgType === 'mag' ? '#c084fc' : '#ffffff'
    );

    if (knockback > 0 && !e.isBoss && !e.attackWindup) {
      const ang = Math.atan2(e.y - this.player.y, e.x - this.player.x);
      this._moveEntity(e, Math.cos(ang) * knockback, Math.sin(ang) * knockback);
    }

    for (let i = 0; i < (isCrit ? 8 : 4); i++) {
      this.spawnParticle(e.x, e.y, dmgType === 'mag' ? '#c084fc' : '#f87171', 3, 0.32);
    }

    if (e.hp <= 0) this._onEnemyKilled(e);
  }

  _onEnemyKilled(e) {
    e.dead = true;
    e.hp = 0;
    this.player.kills += 1;
    this.audio.play('kill');

    if (this.perkBonus.killSpeedPct > 0) this.player.buffs.killHaste = 3.0;

    // Monster EXP Level Cap check (e.g., Goblin Lv.10+, Goblin Archer Lv.15+, Goblin King Lv.50+)
    const isExpCapped = e.expCapLevel && this.player.level >= e.expCapLevel;
    const expGain = isExpCapped ? 0 : Math.round(e.exp * (1 + (this.perkBonus.stageExpPct || 0)));
    const [gMin, gMax] = e.gold;
    const rawGold = gMin + Math.floor(Math.random() * (gMax - gMin + 1));
    const goldGain = Math.round(rawGold * (1 + (this.perkBonus.goldGainPct || 0)));

    this.player.gold += goldGain;
    if (expGain > 0) {
      this._gainStageExp(expGain);
      this.addFloatingText(e.x, e.y - 24, `+${expGain} EXP  +${goldGain}G`, '#fde047');
    } else {
      this.addFloatingText(e.x, e.y - 24, `EXP 없음(Lv.${e.expCapLevel}↑)  +${goldGain}G`, '#cbd5e1');
    }

    // No equipment drops from monsters — only Gold & occasional Potions (buy weapons at Blacksmith!)
    const effectiveDrop = e.dropChance + (this.perkBonus.dropRatePct || 0);
    if (!e.isBoss && Math.random() < effectiveDrop * 0.65) {
      this.player.potions += 1;
      this.addFloatingText(e.x, e.y - 38, '+1 물약', '#4ade80');
    }

    for (let i = 0; i < (e.isBoss ? 36 : 12); i++) {
      this.spawnParticle(e.x, e.y, e.isBoss ? '#facc15' : '#ef4444', e.isBoss ? 5 : 3, 0.6);
    }

    if (e.isBoss) {
      this.active = false;
      this.audio.play('victory');
      this.onStageVictory?.({
        stage: this.stage,
        playerLevel: this.player.level,
        kills: this.player.kills,
        elapsedTime: Math.round(this.elapsedTime)
      });
    }
    this.onHudDirty?.();
  }

  _gainStageExp(amount) {
    const p = this.player;
    p.exp += amount;
    let leveledUp = false;
    while (p.exp >= p.nextExp) {
      p.exp -= p.nextExp;
      p.level += 1;
      p.pendingLevelUps = (p.pendingLevelUps || 0) + 1;
      p.nextExp = getStageExpForNextLevel(p.level);
      leveledUp = true;
    }
    if (leveledUp) {
      this.recalcStats(false);
      const bonusHeal = 0.28 + (this.perkBonus.levelUpHealPct || 0);
      p.hp = Math.min(p.maxHp, p.hp + Math.round(p.maxHp * bonusHeal));
      p.mp = Math.min(p.maxMp, p.mp + Math.round(p.maxMp * bonusHeal));
      this.audio.play('levelUp');
      this.addFloatingText(p.x, p.y - 30, `LEVEL UP! (카드 +1)`, '#facc15');
      this.onToast?.(`✨ 레벨 ${p.level} 달성! 안전지대에서 캐릭터 창의 [레벨업]을 눌러 카드를 선택하세요.`);
      for (let i = 0; i < 18; i++) this.spawnParticle(p.x, p.y, '#facc15', 4, 0.65);
    }
  }

  _damagePlayer(rawDamage, dmgType = 'phys', enemyAccuracy = 20) {
    const p = this.player;
    if (p.invulnTimer > 0) return;

    const hitChance = computeHitChance(enemyAccuracy, this.derived.evasion);
    if (Math.random() * 100 >= hitChance) {
      const parryLv = (p.skillLevels && p.skillLevels.parry_passive) || (p.learnedSkills.includes('parry_passive') ? 1 : 0);
      const riposteLv = (p.skillLevels && p.skillLevels.riposte_passive) || (p.learnedSkills.includes('riposte_passive') ? 1 : 0);
      if (this.perkBonus.counterPhysPct > 0) p.buffs.counterAtk = 3.0;
      if (riposteLv > 0) p.buffs.riposte = 3.0;

      if (parryLv > 0) {
        // 2단계 패시브 패링 성공: 맑은 금속음 + 반격 충격파!
        this.audio.play('crit');
        this.addFloatingText(p.x, p.y - 22, riposteLv > 0 ? '🤺 패링! ⚡응수!' : '🤺 패링!', '#facc15');
        for (let i = 0; i < 10; i++) this.spawnParticle(p.x, p.y, i % 2 === 0 ? '#facc15' : '#38bdf8', 3.5, 0.35);
        const parryDmg = Math.max(2, Math.round(this.derived.physAtk * (0.5 + (parryLv - 1) * 0.2)));
        for (const en of this.world.enemies) {
          if (!en.dead && Math.hypot(en.x - p.x, en.y - p.y) <= 2.2 * PIXELS_PER_METER + en.radius) {
            this._damageEnemy(en, parryDmg, 'phys', false, 0, 14);
          }
        }
      } else {
        this.audio.play('miss');
        this.addFloatingText(p.x, p.y - 20, riposteLv > 0 ? '회피! ⚡응수!' : '회피!', '#38bdf8');
      }
      return;
    }

    let dmg = dmgType === 'phys' ? rawDamage - this.derived.defense * 0.55 : rawDamage - this.derived.defense * 0.25;
    dmg *= 1 - (this.perkBonus.damageTakenReduction || 0);

    // Active Guard skill: reduces incoming damage by [STR + VIT] (scales with Guard level!)
    let guardedBy = 0;
    if (p.buffs.guardBlock > 0) {
      const guardLv = (p.skillLevels && p.skillLevels.guard_block) || 1;
      guardedBy = Math.round((this.derived.totalStats.str + this.derived.totalStats.vit) * (1 + (guardLv - 1) * 0.2));
      dmg -= guardedBy;
      for (let i = 0; i < 8; i++) this.spawnParticle(p.x + Math.cos(p.buffs.guardAngle) * 18, p.y + Math.sin(p.buffs.guardAngle) * 18, '#38bdf8', 3, 0.35);
      if (dmg <= 0) {
        p.invulnTimer = 0.22;
        this.audio.play('perk');
        this.addFloatingText(p.x, p.y - 22, '🛡️ 완벽 가드!', '#38bdf8');
        return;
      }
    }

    dmg = Math.max(1, Math.round(dmg));

    p.hp -= dmg;
    p.hitFlash = 0.18;
    p.invulnTimer = 0.28;
    this.camera.shake = guardedBy > 0 ? 3 : 6;
    this.audio.play(guardedBy > 0 ? 'perk' : 'hurt');
    this.addFloatingText(p.x, p.y - 20, guardedBy > 0 ? `🛡️ -${dmg}` : `-${dmg}`, guardedBy > 0 ? '#60a5fa' : '#ef4444');

    if (p.hp <= 0) {
      p.hp = 0;
      this.active = false;
      this.audio.play('gameOver');
      this.onPlayerDeath?.({
        stage: this.stage,
        playerLevel: p.level,
        kills: p.kills,
        elapsedTime: Math.round(this.elapsedTime)
      });
    }
    this.onHudDirty?.();
  }

  _updateEnemies(dt) {
    const p = this.player;
    const detectPx = this.derived.stealthDetectRadius * TILE_SIZE;
    this.activeBoss = null;

    for (const e of this.world.enemies) {
      if (e.dead) continue;

      if (e.hitFlash > 0) e.hitFlash -= dt;
      if (e.slowTimer > 0) e.slowTimer -= dt;
      if (e.cdTimer > 0) e.cdTimer -= dt;
      if (e.specialTimer > 0) e.specialTimer -= dt;
      if (e.thrustAnim) {
        e.thrustAnim.timer -= dt;
        if (e.thrustAnim.timer <= 0) e.thrustAnim = null;
      }

      // Poison DoT
      if (e.poisonTimer > 0) {
        e.poisonTimer -= dt;
        e.poisonAccum = (e.poisonAccum || 0) + dt;
        if (e.poisonAccum >= 0.7) {
          e.poisonAccum = 0;
          e.hp -= e.poisonDps;
          this.addFloatingText(e.x, e.y - 16, `${e.poisonDps}`, '#22c55e');
          if (e.hp <= 0) {
            this._onEnemyKilled(e);
            continue;
          }
        }
      }

      const distPlayer = Math.hypot(p.x - e.x, p.y - e.y);

      // Stealth detection via 주의력
      if (e.stealthed && !e.revealed && distPlayer <= detectPx) {
        e.revealed = true;
        this.addFloatingText(e.x, e.y - 22, '👁️ 포착!', '#38bdf8');
      }

      // Boss HUD
      if (e.isBoss && distPlayer < 480) {
        this.activeBoss = e;
        if (!this.bossAlerted) {
          this.bossAlerted = true;
          this.audio.play('bossAlert');
          this.onToast?.(`⚠️ 최종 보스 [${e.name}] 조우!`);
        }
      }

      // --- 0. Active High-Speed Dash-Slash Execution with Wall Sliding (Goblin Assassin!) ---
      if (e.dashAnim) {
        const da = e.dashAnim;
        const stepDt = Math.min(dt, da.timer);
        da.timer -= dt;

        // Strictly cap movement speed to normal unobstructed dash speed (da.speed)
        const moveBudget = da.speed * stepDt;
        const reachedTarget = this._stepDashWithWallSlide(e, da, moveBudget);
        da.trail.push({ x: e.x, y: e.y });
        if (da.trail.length > 24) da.trail.shift();
        if (Math.random() < 0.85) this.spawnParticle(e.x, e.y, '#f43f5e', 3.5, 0.25);

        // Hit check along the dash path (once per target per dash)
        if (!da.hitPlayer && Math.hypot(p.x - e.x, p.y - e.y) <= e.radius + p.radius + 10) {
          da.hitPlayer = true;
          this._damagePlayer(da.damage, 'phys', e.accuracy);
        }
        for (const ally of this.world.allies || []) {
          if (!ally.dead && !da.hitAllies.has(ally.uid) && Math.hypot(ally.x - e.x, ally.y - e.y) <= e.radius + ally.radius + 8) {
            da.hitAllies.add(ally.uid);
            const admg = Math.max(2, Math.round(da.damage - ally.defense * 0.5));
            ally.hp -= admg;
            ally.hitFlash = 0.14;
            if (ally.hp <= 0) ally.dead = true;
          }
        }
        // Strictly end dash when normal dash duration expires (even if detouring didn't reach target!)
        if (da.timer <= 0 || reachedTarget) {
          e.dashAnim = null;
        }
        continue;
      }

      // --- 1. Resolve Clock-Timer Special AoE Telegraph ---
      if (e.telegraph) {
        e.telegraph.timer -= dt;
        if (e.telegraph.timer <= 0) {
          const tg = e.telegraph;
          e.telegraph = null;
          if (Math.hypot(p.x - tg.x, p.y - tg.y) <= tg.radius + p.radius) {
            this._damagePlayer(tg.damage, tg.dmgType, e.accuracy + 6);
          }
          this.slashes.push({ x: tg.x, y: tg.y, angle: 0, range: tg.radius, arc: Math.PI * 2, color: '#ef4444', timer: 0.25, maxTimer: 0.25 });
          this.camera.shake = Math.max(this.camera.shake, 7);
          for (let i = 0; i < 14; i++) this.spawnParticle(tg.x, tg.y, '#f97316', 4, 0.45);
        }
        continue;
      }

      // --- 2. Resolve Clock-Timer Regular Attack Windup (NO Contact Damage!) ---
      if (e.attackWindup) {
        e.attackWindup.timer -= dt;
        if (e.attackWindup.timer <= 0) {
          const aw = e.attackWindup;
          e.attackWindup = null;
          e.cdTimer = e.attackCooldown;

          if (aw.kind === 'dash') {
            // Launch rapid dash slash (speed & duration capped to unobstructed dash values!)
            if (distPlayer < 520) this.audio.play('dodge');
            const dashDur = 0.17;
            e.dashAnim = {
              angle: aw.angle,
              startX: e.x,
              startY: e.y,
              targetX: aw.endX,
              targetY: aw.endY,
              speed: aw.dashDist / dashDur,
              timer: dashDur,
              maxTimer: dashDur,
              slideSign: 0,
              trail: [{ x: e.x, y: e.y }],
              damage: aw.damage,
              hitPlayer: false,
              hitAllies: new Set()
            };
          } else if (aw.kind === 'ranged') {
            this.projectiles.push({
              fromPlayer: false,
              x: e.x,
              y: e.y,
              vx: Math.cos(aw.angle) * e.projectileSpeed,
              vy: Math.sin(aw.angle) * e.projectileSpeed,
              radius: e.ai === 'bomber' ? 7 : 5,
              damage: aw.damage,
              damageType: aw.dmgType,
              aoeRadius: e.ai === 'bomber' ? 42 : 0,
              accuracy: e.accuracy,
              color: e.projectileColor,
              life: 1.45
            });
          } else {
            // Melee strike lands at the locked telegraphed circle!
            // Player can dodge purely by stepping outside before the red clock completes!
            if (distPlayer < 520) {
              this.slashes.push({ x: aw.x, y: aw.y, angle: 0, range: aw.radius, arc: Math.PI * 2, color: '#ef4444', timer: 0.16, maxTimer: 0.16 });
            }
            if (Math.hypot(p.x - aw.x, p.y - aw.y) <= aw.radius + p.radius) {
              this._damagePlayer(aw.damage, aw.dmgType, e.accuracy);
            }
            // Also hit allied guards inside strike zone
            for (const ally of this.world.allies || []) {
              if (!ally.dead && Math.hypot(ally.x - aw.x, ally.y - aw.y) <= aw.radius + ally.radius) {
                const admg = Math.max(2, Math.round(aw.damage - ally.defense * 0.5));
                ally.hp -= admg;
                ally.hitFlash = 0.14;
                if (ally.hp <= 0) ally.dead = true;
              }
            }
            // Siege damage to target Village or Kingdom if raiding!
            if (aw.siegeTarget) {
              this._damageVillageOrKingdom(aw.siegeTarget.type, aw.siegeTarget.id, Math.max(4, Math.round(aw.damage * 0.75)));
            }
          }
        }
        continue;
      }

      // --- 3. Smart Target Selection (Path-Aware Aggro: ignores long wall detours, switches to closer target!) ---
      const MAX_ENEMY_PATH_TILES = 11;
      e._aggroCd = (e._aggroCd ?? Math.random() * 0.25) - dt;

      let combatTarget = null;
      let isPlayerTarget = false;
      let siegeTarget = null;

      // Resolve currently tracked target if still valid (enemies CAN enter & fight inside the Kingdom!)
      if (e._targetKind === 'player') {
        if (distPlayer <= e.aggroRange * 1.2) {
          combatTarget = p;
          isPlayerTarget = true;
        }
      } else if (e._targetKind === 'ally' && e._targetUid) {
        const foundAlly = (this.world.allies || []).find((a) => a.uid === e._targetUid && !a.dead);
        if (foundAlly && Math.hypot(foundAlly.x - e.x, foundAlly.y - e.y) <= 260) {
          combatTarget = foundAlly;
        }
      }

      // Periodically (or when target lost) evaluate all candidates by ACTUAL walkable path distance
      if (e._aggroCd <= 0 || !combatTarget) {
        e._aggroCd = 0.28 + Math.random() * 0.12;
        let bestTarget = null;
        let bestIsPlayer = false;
        let bestEffDist = Infinity;
        let bestPath = null;

        // 1) Nearby living Ally Guards / Knights
        for (const ally of this.world.allies || []) {
          if (ally.dead) continue;
          const d = Math.hypot(ally.x - e.x, ally.y - e.y);
          if (d >= 220 || d >= bestEffDist) continue;
          if (this._hasClearLine(e.x, e.y, ally.x, ally.y)) {
            bestEffDist = d;
            bestTarget = ally;
            bestIsPlayer = false;
            bestPath = null;
          } else {
            const res = this._findTilePath(e.x, e.y, ally.x, ally.y, MAX_ENEMY_PATH_TILES);
            if (!res.reachable) continue; // Too long detour around wall -> do NOT aggro!
            const pathPx = res.length * TILE_SIZE;
            if (pathPx < bestEffDist) {
              bestEffDist = pathPx;
              bestTarget = ally;
              bestIsPlayer = false;
              bestPath = res.path;
            }
          }
        }

        // 2) Player (goblins CAN pursue and invade inside the Kingdom!)
        if (distPlayer <= e.aggroRange && distPlayer < bestEffDist) {
          if (this._hasClearLine(e.x, e.y, p.x, p.y)) {
            bestEffDist = distPlayer;
            bestTarget = p;
            bestIsPlayer = true;
            bestPath = null;
          } else {
            const res = this._findTilePath(e.x, e.y, p.x, p.y, MAX_ENEMY_PATH_TILES);
            if (res.reachable) {
              const pathPx = res.length * TILE_SIZE;
              if (pathPx < bestEffDist) {
                bestEffDist = pathPx;
                bestTarget = p;
                bestIsPlayer = true;
                bestPath = res.path;
              }
            }
          }
        }

        combatTarget = bestTarget;
        isPlayerTarget = bestIsPlayer;
        e._targetKind = bestTarget ? (bestIsPlayer ? 'player' : 'ally') : null;
        e._targetUid = bestTarget && !bestIsPlayer ? bestTarget.uid : null;
        e._navPath = bestPath;
        e._navRefresh = 0.45;
      } else if (combatTarget) {
        // Instant aggro switch if a closer CLEAR-LOS unit appears while walking around a wall!
        const curHasLos = this._hasClearLine(e.x, e.y, combatTarget.x, combatTarget.y);
        const curScore = Math.hypot(combatTarget.x - e.x, combatTarget.y - e.y) + (curHasLos ? 0 : 96);

        if (!isPlayerTarget && distPlayer <= e.aggroRange && distPlayer + 20 < curScore && this._hasClearLine(e.x, e.y, p.x, p.y)) {
          combatTarget = p;
          isPlayerTarget = true;
          e._targetKind = 'player';
          e._targetUid = null;
          e._navPath = null;
        } else {
          for (const ally of this.world.allies || []) {
            if (ally.dead || ally === combatTarget) continue;
            const d = Math.hypot(ally.x - e.x, ally.y - e.y);
            if (d < 220 && d + 20 < curScore && this._hasClearLine(e.x, e.y, ally.x, ally.y)) {
              combatTarget = ally;
              isPlayerTarget = false;
              e._targetKind = 'ally';
              e._targetUid = ally.uid;
              e._navPath = null;
              break;
            }
          }
        }
      }

      // If in Raid Mode and no nearby combatant, march smartly toward target Village or Human Kingdom!
      if (!combatTarget && e.raidMode) {
        let dest = this._getTargetObj(e.raidTargetType, e.raidTargetId);
        if (!dest) {
          const next = this._findRaidTarget(e.x, e.y);
          if (next) {
            e.raidTargetType = next.type;
            e.raidTargetId = next.id;
            dest = next.obj;
          }
        }
        if (dest) {
          const dDest = Math.hypot(dest.x - e.x, dest.y - e.y);
          if (dDest > 65) {
            // If assaulting the Human Kingdom from outside its stone walls, funnel smartly through the nearest Gate!
            let navX = dest.x;
            let navY = dest.y;
            if (e.raidTargetType === 'kingdom' && dest.gates && dest.gates.length > 0 && dDest > dest.radius - 28 && !this._hasClearLine(e.x, e.y, dest.x, dest.y)) {
              let bestGate = dest.gates[0];
              let bestGD = Math.hypot(bestGate.x - e.x, bestGate.y - e.y);
              for (const g of dest.gates) {
                const gd = Math.hypot(g.x - e.x, g.y - e.y);
                if (gd < bestGD) { bestGD = gd; bestGate = g; }
              }
              if (bestGD > 44) {
                navX = bestGate.x;
                navY = bestGate.y;
              } else {
                navX = bestGate.inX;
                navY = bestGate.inY;
              }
            }
            this._moveSmartTowards(e, navX, navY, e.speed * 0.92, dt, 22);
          } else if (e.cdTimer <= 0) {
            const ang = Math.atan2(dest.y - e.y, dest.x - e.x);
            if (e.noWindup) {
              e.cdTimer = e.attackCooldown;
              e.thrustAnim = { angle: ang, timer: 0.30, maxTimer: 0.30, length: 34 };
              this._damageVillageOrKingdom(e.raidTargetType, e.raidTargetId, Math.max(4, Math.round(e.physAtk * 0.75)));
            } else {
              e.attackWindup = {
                kind: 'melee',
                x: dest.x,
                y: dest.y,
                angle: ang,
                radius: 36,
                timer: 0.85,
                maxTimer: 0.85,
                damage: e.physAtk,
                dmgType: 'phys',
                siegeTarget: { type: e.raidTargetType, id: e.raidTargetId }
              };
            }
          }
        }
        continue;
      }

      if (!combatTarget) continue;

      const dx = combatTarget.x - e.x;
      const dy = combatTarget.y - e.y;
      const dist = Math.hypot(dx, dy);
      const angle = Math.atan2(dy, dx);
      e.facing = dx >= 0 ? 1 : -1;
      const spd = e.speed * (e.slowTimer > 0 ? 0.5 : 1);

      // Boss & Elite Special Patterns (with red clock-timer telegraph!)
      if (isPlayerTarget && e.specialTimer <= 0 && dist < 270) {
        if (e.ai === 'boss_goblin_king') {
          e.specialTimer = 4.6;
          if (Math.random() < 0.58) {
            e.telegraph = { x: p.x, y: p.y, radius: 78, timer: 1.0, maxTimer: 1.0, damage: Math.round(e.physAtk * 1.45), dmgType: 'phys' };
          } else {
            for (let k = 0; k < 8; k++) {
              const a = (Math.PI * 2 * k) / 8 + angle;
              this.projectiles.push({
                fromPlayer: false, x: e.x, y: e.y, vx: Math.cos(a) * 230, vy: Math.sin(a) * 230,
                radius: 6, damage: Math.round(e.magAtk * 1.05), damageType: 'phys', accuracy: e.accuracy, color: '#facc15', life: 1.5
              });
            }
          }
          continue;
        } else if (e.ai === 'boss_ancient_golem') {
          e.specialTimer = 4.4;
          if (Math.random() < 0.58) {
            e.telegraph = { x: e.x, y: e.y, radius: 115, timer: 1.05, maxTimer: 1.05, damage: Math.round(e.physAtk * 1.5), dmgType: 'phys' };
          } else {
            for (let k = 0; k < 10; k++) {
              const a = (Math.PI * 2 * k) / 10 + angle;
              this.projectiles.push({
                fromPlayer: false, x: e.x, y: e.y, vx: Math.cos(a) * 245, vy: Math.sin(a) * 245,
                radius: 7, damage: Math.round(e.magAtk * 1.15), damageType: 'mag', accuracy: e.accuracy, color: '#38bdf8', life: 1.7
              });
            }
          }
          continue;
        } else if (e.isElite) {
          e.specialTimer = 4.8;
          e.telegraph = { x: p.x, y: p.y, radius: 64, timer: 0.9, maxTimer: 0.9, damage: Math.round(e.physAtk * 1.35), dmgType: e.ai === 'elite_slime' ? 'mag' : 'phys' };
          continue;
        }
      }

      // --- Special AI: Goblin Assassin (Dash-Slash + Maintain Max Attack Range During Cooldown!) ---
      if (e.ai === 'assassin_dash') {
        const dashRange = e.attackRange; // 135px (shorter than bow's 205px)
        if (e.cdTimer > 0) {
          // While waiting on 2s cooldown, try to maintain distance right at the edge of dash range!
          if (dist < dashRange - 18) {
            // Too close -> retreat to the edge of dash range
            this._steerTowards(e, e.x - Math.cos(angle) * 80, e.y - Math.sin(angle) * 80, spd * 0.95, dt);
          } else if (dist > dashRange + 14) {
            // Too far -> creep closer to the edge
            this._steerTowards(e, combatTarget.x, combatTarget.y, spd * 0.88, dt);
          } else {
            // Sweet spot at the edge of attack range -> stalk sideways!
            const strafeDir = (e.uid.charCodeAt(e.uid.length - 1) % 2 === 0 ? 1 : -1);
            const sa = angle + (Math.PI / 2) * strafeDir;
            this._moveEntity(e, Math.cos(sa) * spd * 0.45 * dt, Math.sin(sa) * spd * 0.45 * dt);
          }
        } else {
          // Cooldown ready -> move into dash range and start brief straight-line windup!
          if (dist > dashRange + 6) {
            this._steerTowards(e, combatTarget.x, combatTarget.y, spd, dt);
          } else {
            if (e.stealthed && !e.revealed) {
              e.revealed = true;
              this.addFloatingText(e.x, e.y - 20, '기습!', '#f43f5e');
            }
            const windupDur = 0.48; // Brief, crisp pre-delay!
            const dashDist = Math.min(dashRange + 18, Math.max(85, dist + 28));
            e.attackWindup = {
              kind: 'dash',
              x: e.x,
              y: e.y,
              endX: e.x + Math.cos(angle) * dashDist,
              endY: e.y + Math.sin(angle) * dashDist,
              angle,
              dashDist,
              radius: 22,
              timer: windupDur,
              maxTimer: windupDur,
              damage: e.physAtk,
              dmgType: 'phys'
            };
          }
        }
        continue;
      }

      // Approach or Kite (with smart pathfinding around walls/trees!)
      const isRanged = e.ai === 'ranged' || e.ai === 'mage' || e.ai === 'bomber';
      const hasTargetLos = this._hasClearLine(e.x, e.y, combatTarget.x, combatTarget.y);
      if (dist > e.attackRange + 4 || !hasTargetLos) {
        this._moveSmartTowards(e, combatTarget.x, combatTarget.y, spd, dt, MAX_ENEMY_PATH_TILES + 2);
      } else if (isRanged && dist < 85) {
        this._moveEntity(e, -Math.cos(angle) * spd * 0.55 * dt, -Math.sin(angle) * spd * 0.55 * dt);
      }

      // Initiate Attack (NO instant contact damage, and require clear LOS so units never strike through solid walls!)
      if (hasTargetLos && dist <= e.attackRange + combatTarget.radius + 4 && e.cdTimer <= 0) {
        if (e.stealthed && !e.revealed) {
          e.revealed = true;
          this.addFloatingText(e.x, e.y - 20, '기습!', '#f43f5e');
        }

        if (e.noWindup && !isRanged) {
          // Goblin instant forward sword thrust with slow 2.0s attack speed (no wind-up timer)
          e.cdTimer = e.attackCooldown;
          const reach = e.attackRange + 8;
          e.thrustAnim = { angle, timer: 0.30, maxTimer: 0.30, length: reach };
          const tipX = e.x + Math.cos(angle) * (reach * 0.75);
          const tipY = e.y + Math.sin(angle) * (reach * 0.75);
          if (distPlayer < 480) this.audio.play('swing');

          // Check forward thrust hit against player or allied guards
          if (Math.hypot(p.x - tipX, p.y - tipY) <= 22 + p.radius) {
            this._damagePlayer(e.physAtk, 'phys', e.accuracy);
          }
          for (const ally of this.world.allies || []) {
            if (!ally.dead && Math.hypot(ally.x - tipX, ally.y - tipY) <= 22 + ally.radius) {
              const admg = Math.max(2, Math.round(e.physAtk - ally.defense * 0.5));
              ally.hp -= admg;
              ally.hitFlash = 0.14;
              if (ally.hp <= 0) ally.dead = true;
            }
          }
        } else {
          const windupDur = isRanged ? 0.85 : e.isBoss ? 0.92 : e.isElite ? 0.82 : 0.72;
          const strikeDist = Math.min(dist, e.attackRange * 0.85);
          e.attackWindup = {
            kind: isRanged ? 'ranged' : 'melee',
            x: e.x + Math.cos(angle) * strikeDist,
            y: e.y + Math.sin(angle) * strikeDist,
            angle,
            radius: e.isBoss ? 50 : e.isElite ? 38 : 30,
            timer: windupDur,
            maxTimer: windupDur,
            damage: isRanged && e.magAtk > e.physAtk ? e.magAtk : e.physAtk,
            dmgType: isRanged && e.magAtk > e.physAtk ? 'mag' : 'phys',
            siegeTarget
          };
        }
      }
    }
  }

  _stepDashWithWallSlide(e, da, moveBudget) {
    const colR = e.radius * 0.65;
    let remaining = moveBudget;
    const subSize = 4;

    while (remaining > 0.25) {
      const dxT = da.targetX - e.x;
      const dyT = da.targetY - e.y;
      const distT = Math.hypot(dxT, dyT);
      if (distT <= 3) return true;

      const step = Math.min(subSize, remaining, distT);
      const baseAng = Math.atan2(dyT, dxT);

      // 1. Direct path toward target
      const nx = e.x + Math.cos(baseAng) * step;
      const ny = e.y + Math.sin(baseAng) * step;
      if (isPositionWalkable(this.world, nx, ny, colR)) {
        e.x = nx;
        e.y = ny;
        da.slideSign = 0;
        remaining -= step;
        continue;
      }

      // 2. Smoothly slide along tree/wall surface without exceeding `step` speed
      const preferredOrder = da.slideSign === -1 ? [-1, 1] : [1, -1];
      const degOffsets = [18, 36, 54, 72, 90, 105];
      let slid = false;

      for (const deg of degOffsets) {
        const rad = (deg * Math.PI) / 180;
        let bestCand = null;
        let bestScore = Infinity;

        for (const sign of preferredOrder) {
          const a = baseAng + rad * sign;
          const cx = e.x + Math.cos(a) * step;
          const cy = e.y + Math.sin(a) * step;
          if (!isPositionWalkable(this.world, cx, cy, colR)) continue;
          const lookX = e.x + Math.cos(a) * 14;
          const lookY = e.y + Math.sin(a) * 14;
          const openBonus = isPositionWalkable(this.world, lookX, lookY, colR) ? -12 : 0;
          const score = Math.hypot(da.targetX - cx, da.targetY - cy) + openBonus + (da.slideSign === sign ? -6 : 0);
          if (score < bestScore) {
            bestScore = score;
            bestCand = { cx, cy, sign };
          }
        }

        if (bestCand) {
          e.x = bestCand.cx;
          e.y = bestCand.cy;
          da.slideSign = bestCand.sign;
          remaining -= step;
          slid = true;
          break;
        }
      }

      if (!slid) break;
    }
    return false;
  }

  _updateProjectiles(dt) {
    const p = this.player;
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const pr = this.projectiles[i];
      pr.life -= dt;
      if (pr.life <= 0) { this.projectiles.splice(i, 1); continue; }

      if (pr.homing && pr.fromPlayer) {
        let best = null;
        let bestD = 260;
        for (const e of this.world.enemies) {
          if (e.dead || !e.revealed) continue;
          const d = Math.hypot(e.x - pr.x, e.y - pr.y);
          if (d < bestD) { bestD = d; best = e; }
        }
        if (best) {
          const spd = Math.hypot(pr.vx, pr.vy);
          const ang = Math.atan2(best.y - pr.y, best.x - pr.x);
          pr.vx += (Math.cos(ang) * spd - pr.vx) * Math.min(1, dt * 6);
          pr.vy += (Math.sin(ang) * spd - pr.vy) * Math.min(1, dt * 6);
        }
      }

      pr.x += pr.vx * dt;
      pr.y += pr.vy * dt;

      if (!isPositionWalkable(this.world, pr.x, pr.y, 2)) {
        if (pr.aoeRadius) this._explodeProjectile(pr);
        this.projectiles.splice(i, 1);
        continue;
      }

      if (pr.fromPlayer) {
        let remove = false;
        for (const e of this.world.enemies) {
          if (e.dead || (pr.hitIds && pr.hitIds.has(e.uid))) continue;
          if (Math.hypot(e.x - pr.x, e.y - pr.y) <= e.radius + pr.radius) {
            if (pr.aoeRadius) { this._explodeProjectile(pr); remove = true; break; }
            this._damageEnemy(e, pr.damage, pr.damageType, false, pr.bonusMagic || 0);
            if (pr.poisonDuration) { e.poisonTimer = pr.poisonDuration; e.poisonDps = pr.poisonDps || 5; }
            if (pr.pierce) pr.hitIds.add(e.uid);
            else { remove = true; break; }
          }
        }
        if (!remove) {
          for (const camp of this.world.goblinCamps || []) {
            if (camp.destroyed) continue;
            if (Math.hypot(camp.x - pr.x, camp.y - pr.y) <= 22 + pr.radius) {
              this._damageGoblinCamp(camp, pr.damage + (pr.bonusMagic || 0));
              if (!pr.pierce) { remove = true; break; }
            }
          }
        }
        if (remove) this.projectiles.splice(i, 1);
      } else {
        let hit = false;
        if (Math.hypot(p.x - pr.x, p.y - pr.y) <= p.radius + pr.radius) {
          if (pr.aoeRadius) this._explodeProjectile(pr);
          else this._damagePlayer(pr.damage, pr.damageType, pr.accuracy || 24);
          hit = true;
        }
        if (!hit) {
          for (const ally of this.world.allies || []) {
            if (!ally.dead && Math.hypot(ally.x - pr.x, ally.y - pr.y) <= ally.radius + pr.radius) {
              ally.hp -= Math.max(2, Math.round(pr.damage - ally.defense * 0.4));
              ally.hitFlash = 0.14;
              if (ally.hp <= 0) ally.dead = true;
              hit = true;
              break;
            }
          }
        }
        if (hit) this.projectiles.splice(i, 1);
      }
    }
  }

  _explodeProjectile(pr) {
    this.slashes.push({ x: pr.x, y: pr.y, angle: 0, range: pr.aoeRadius, arc: Math.PI * 2, color: pr.color, timer: 0.25, maxTimer: 0.25 });
    for (let k = 0; k < 12; k++) this.spawnParticle(pr.x, pr.y, pr.color, 4, 0.4);
    if (pr.fromPlayer) {
      for (const e of this.world.enemies) {
        if (!e.dead && Math.hypot(e.x - pr.x, e.y - pr.y) <= pr.aoeRadius + e.radius) {
          this._damageEnemy(e, pr.damage, pr.damageType, false);
        }
      }
      for (const camp of this.world.goblinCamps || []) {
        if (!camp.destroyed && Math.hypot(camp.x - pr.x, camp.y - pr.y) <= pr.aoeRadius + 20) {
          this._damageGoblinCamp(camp, pr.damage);
        }
      }
    } else {
      if (Math.hypot(this.player.x - pr.x, this.player.y - pr.y) <= pr.aoeRadius + this.player.radius) {
        this._damagePlayer(pr.damage, pr.damageType, pr.accuracy || 24);
      }
    }
  }

  _updateEffects(dt) {
    for (let i = this.slashes.length - 1; i >= 0; i--) {
      this.slashes[i].timer -= dt;
      if (this.slashes[i].timer <= 0) this.slashes.splice(i, 1);
    }
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.life -= dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      if (pt.life <= 0) this.particles.splice(i, 1);
    }
    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const ft = this.floatingTexts[i];
      ft.life -= dt;
      ft.y -= 28 * dt;
      if (ft.life <= 0) this.floatingTexts.splice(i, 1);
    }
  }

  spawnParticle(x, y, color, size = 3, life = 0.4) {
    const a = Math.random() * Math.PI * 2;
    const s = 30 + Math.random() * 85;
    this.particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, color, size, life, maxLife: life });
  }

  addFloatingText(x, y, text, color = '#ffffff') {
    this.floatingTexts.push({ x, y, text, color, life: 0.85, maxLife: 0.85 });
  }
}
