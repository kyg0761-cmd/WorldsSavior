import { PIXELS_PER_METER, createBaseStats, computeDerivedStats, computeHitChance, computeMitigatedDamage, getStageExpForNextLevel } from '../data/stats.js';
import { ENEMY_TYPES, getStageById } from '../data/stages.js';
import { computePerkBonuses } from '../data/perks.js';
import { SKILLS } from '../data/skills.js';
import { createStarterWeapon } from '../data/items.js';
import { getSkillBonusChance, rollStatCards, rollSkillCards, applyLevelUpCard } from '../data/cards.js';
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
    this.lightningArcs = [];
    this.bossAscensions = [];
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
      equippedSkills: [null, null, null, null, null],
      skillCooldowns: [0, 0, 0, 0, 0],
      skillAutoCast: [true, true, true, true, true],
      autoMagicEnabled: true,
      magicAutoGapTimer: 0,
      lastAutoMagicSlot: -1,
      attackCd: 0,
      dodgeTimer: 0,
      invulnTimer: 0,
      hitFlash: 0,
      dodgeDir: { x: 1, y: 0 },
      channelBeam: null,
      grappleState: null,
      buffs: {
        guardBlock: 0,
        guardAngle: 0,
        deflectStance: 0,
        guardShout: 0,
        hawkEye: 0,
        weakpointFocus: 0,
        purifyVigor: 0,
        undyingCd: 0,
        sprintStep: 0,
        smokeStep: 0,
        windHaste: 0,
        counterAtk: 0,
        riposte: 0,
        shadowHaste: 0,
        killHaste: 0,
        spellblade: false
      },
      debuffs: {
        slowTimer: 0,
        poisonTimer: 0,
        poisonDps: 0,
        poisonAccum: 0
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
      // Remove freshly-generated guards from any village that is currently occupied/fallen!
      const fallenIds = new Set(this.world.villages.filter((v) => v.fallen).map((v) => v.id));
      if (fallenIds.size > 0 && Array.isArray(this.world.allies)) {
        this.world.allies = this.world.allies.filter((a) => !fallenIds.has(a.homeId));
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
    this.world.campExpandReady = !!saved.campExpandReady;
    this.world.pendingCampSites = [];
    this.world.finalWarStarted = !!saved.finalWarStarted;
    this.world.bossDefeated = !!saved.bossDefeated;
    this.world.bossAscensionDone = saved.bossDefeated ? true : !!saved.bossAscensionDone;

    // Backfill 4-defense stats & migrate legacy decimal toughness -> LoL rating on restored saves
    for (const e of this.world.enemies || []) {
      const def = ENEMY_TYPES[e.typeId];
      if (typeof e.hardness !== 'number') e.hardness = def?.hardness ?? e.defense ?? 0;
      if (typeof e.toughness !== 'number') {
        e.toughness = def?.toughness ?? 25;
      } else if (e.toughness > 0 && e.toughness < 1) {
        e.toughness = Math.round((e.toughness / Math.max(0.05, 1 - e.toughness)) * 100);
      }
      if (typeof e.magDef !== 'number') e.magDef = def?.magDef ?? 0;
      if (typeof e.magRes !== 'number') e.magRes = def?.magRes ?? 0.05;
    }
    for (const a of this.world.allies || []) {
      const isK = a.kind === 'knight';
      if (typeof a.hardness !== 'number') a.hardness = isK ? 10 : 7;
      if (typeof a.toughness !== 'number' || (a.toughness > 0 && a.toughness < 1)) a.toughness = isK ? 120 : 60;
      if (typeof a.magDef !== 'number') a.magDef = isK ? 5 : 3;
      if (typeof a.magRes !== 'number') a.magRes = 0.12;
      if (typeof a.heaviness !== 'number') a.heaviness = isK ? 4 : 2;
      if (typeof a.sharpness !== 'number' || (a.sharpness > 0 && a.sharpness < 1)) a.sharpness = isK ? 18 : 12;
    }

    this.player = saved.player;
    this.player.channelBeam = null;
    this.player.grappleState = null;
    if (!Array.isArray(this.player.equippedSkills)) this.player.equippedSkills = [null, null, null, null, null];
    while (this.player.equippedSkills.length < 5) this.player.equippedSkills.push(null);
    if (!Array.isArray(this.player.skillCooldowns)) this.player.skillCooldowns = [0, 0, 0, 0, 0];
    while (this.player.skillCooldowns.length < 5) this.player.skillCooldowns.push(0);
    if (!Array.isArray(this.player.skillAutoCast)) this.player.skillAutoCast = [true, true, true, true, true];
    while (this.player.skillAutoCast.length < 5) this.player.skillAutoCast.push(true);
    if (typeof this.player.autoMagicEnabled !== 'boolean') this.player.autoMagicEnabled = true;
    this.player.magicAutoGapTimer = 0;
    this.player.lastAutoMagicSlot = -1;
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
    if (typeof this.player.buffs.deflectStance !== 'number') this.player.buffs.deflectStance = 0;
    if (typeof this.player.buffs.riposte !== 'number') this.player.buffs.riposte = 0;
    if (typeof this.player.buffs.sprintStep !== 'number') this.player.buffs.sprintStep = 0;
    if (typeof this.player.buffs.windHaste !== 'number') this.player.buffs.windHaste = 0;
    if (typeof this.player.buffs.weakpointFocus !== 'number') this.player.buffs.weakpointFocus = 0;
    if (typeof this.player.buffs.purifyVigor !== 'number') this.player.buffs.purifyVigor = 0;
    if (typeof this.player.buffs.undyingCd !== 'number') this.player.buffs.undyingCd = 0;
    if (!this.player.debuffs) {
      this.player.debuffs = { slowTimer: 0, poisonTimer: 0, poisonDps: 0, poisonAccum: 0 };
    }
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
      campExpandReady: !!this.world.campExpandReady,
      expandedCampCount: this.world.expandedCampCount || 0,
      finalWarStarted: !!this.world.finalWarStarted,
      bossDefeated: !!this.world.bossDefeated,
      bossAscensionDone: !!this.world.bossAscensionDone
    };
  }

  _resetTransientState() {
    this.projectiles = [];
    this.slashes = [];
    this.lightningArcs = [];
    this.bossAscensions = [];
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
    if (!p) return null;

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
    if (!p) return null;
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
      const skillChance = getSkillBonusChance(this.perkBonus);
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
    this.derived = computeDerivedStats(this.player, this.perkBonus);
    this.player.maxHp = this.derived.maxHp;
    this.player.maxMp = this.derived.maxMp;
    if (healFull) {
      this.player.hp = this.player.maxHp;
      this.player.mp = this.player.maxMp;
    } else {
      // Keep current HP/MP unchanged when Max HP/MP grows (no free mid-combat healing!)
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
    p.magicAutoGapTimer = Math.max(0, (p.magicAutoGapTimer || 0) - dt);
    p.invulnTimer = Math.max(0, p.invulnTimer - dt);
    p.hitFlash = Math.max(0, p.hitFlash - dt);
    for (let i = 0; i < 5; i++) {
      p.skillCooldowns[i] = Math.max(0, (p.skillCooldowns[i] || 0) - dt);
    }
    for (const key of ['guardBlock', 'deflectStance', 'guardShout', 'hawkEye', 'weakpointFocus', 'purifyVigor', 'undyingCd', 'sprintStep', 'smokeStep', 'windHaste', 'counterAtk', 'riposte', 'shadowHaste', 'killHaste']) {
      if (p.buffs[key] > 0) p.buffs[key] = Math.max(0, p.buffs[key] - dt);
    }

    // Tick player debuffs (reduced by 강인함 / 강철 체질 / 정화의 포효 debuffResist!)
    if (!p.debuffs) p.debuffs = { slowTimer: 0, poisonTimer: 0, poisonDps: 0, poisonAccum: 0 };
    if (p.debuffs.slowTimer > 0) p.debuffs.slowTimer = Math.max(0, p.debuffs.slowTimer - dt);
    if (p.debuffs.poisonTimer > 0) {
      p.debuffs.poisonTimer = Math.max(0, p.debuffs.poisonTimer - dt);
      p.debuffs.poisonAccum = (p.debuffs.poisonAccum || 0) + dt;
      if (p.debuffs.poisonAccum >= 0.8) {
        p.debuffs.poisonAccum = 0;
        const resist = this.derived.debuffResist || 0;
        const pdmg = Math.max(1, Math.round((p.debuffs.poisonDps || 3) * (1 - resist)));
        p.hp = Math.max(1, p.hp - pdmg);
        this.addFloatingText(p.x, p.y - 22, `독 -${pdmg}`, '#84cc16');
      }
    }

    // Slowly rotate active Guard barrier toward the nearest enemy (capped turn rate so fast/dashing enemies can flank!)
    if (p.buffs.guardBlock > 0) {
      const nearAngle = this._getNearestEnemyAngle(360);
      if (nearAngle !== null) {
        let diff = nearAngle - p.buffs.guardAngle;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        const maxTurn = 2.0 * dt;
        if (Math.abs(diff) <= maxTurn) {
          p.buffs.guardAngle = nearAngle;
        } else {
          p.buffs.guardAngle += Math.sign(diff) * maxTurn;
        }
      }
    }

    // MP natural regen (paused while channeling Thunder Beam or Grapple); HP auto-regen ONLY in Safe Zones (scales with VIT!)
    if (!p.channelBeam && !p.grappleState) {
      p.mp = Math.min(p.maxMp, p.mp + this.derived.mpRegen * dt);
    }
    const curZoneNow = getZoneAt(this.world, this.stage, p.x, p.y);
    const inSafeHub = curZoneNow && (curZoneNow.id === 'camp' || (curZoneNow.id === 'village' && curZoneNow.dangerClass === 'safe'));
    if (inSafeHub) {
      const safeHealRate = this.derived.safeHealPctPerSec || 0.08;
      const safeMpRate = this.derived.safeMpPctPerSec || 0.22;
      p.hp = Math.min(p.maxHp, p.hp + p.maxHp * safeHealRate * dt);
      if (!p.channelBeam && !p.grappleState) {
        p.mp = Math.min(p.maxMp, p.mp + p.maxMp * safeMpRate * dt);
      }
    } else if (this.derived.outdoorHpRegen > 0 && p.hp > 0 && p.hp < p.maxHp) {
      // Outdoor HP regen is ONLY active when 재생의 숨결 (vital_regen) is learned!
      const lowHpMult = (this.derived.giantBloodLv > 0 && p.hp <= p.maxHp * 0.4) ? 2.0 : 1.0;
      p.hp = Math.min(p.maxHp, p.hp + this.derived.outdoorHpRegen * lowHpMult * dt);
    }

    // Check if player is walking on a Road or inside a Village/Kingdom (+25% movement speed!)
    const curTx = Math.max(0, Math.min(this.world.width - 1, Math.floor(p.x / TILE_SIZE)));
    const curTy = Math.max(0, Math.min(this.world.height - 1, Math.floor(p.y / TILE_SIZE)));
    const curTile = this.world.tiles[curTy * this.world.width + curTx];
    const onFastGround = curTile === TILE.PATH || curTile === TILE.CAMP || (curZoneNow && (curZoneNow.id === 'village' || curZoneNow.id === 'camp'));
    const slowMult = (p.debuffs && p.debuffs.slowTimer > 0) ? (1 - 0.35 * (1 - (this.derived.debuffResist || 0))) : 1.0;
    const roadMult = (onFastGround ? 1.25 : 1.0) * slowMult;

    // Movement (or learned Dodge Roll dash)
    const mv = input.getMoveVector();
    if (p.dodgeTimer > 0) {
      p.dodgeTimer -= dt;
      const spd = this.derived.moveSpeed * roadMult * 2.45;
      this._moveEntity(p, p.dodgeDir.x * spd * dt, p.dodgeDir.y * spd * dt);
      if (Math.random() < 0.55) this.spawnParticle(p.x, p.y, '#94a3b8', 3, 0.22);
    } else if (!p.grappleState) {
      if (Math.abs(mv.x) > 0.05 || Math.abs(mv.y) > 0.05) {
        const beamSlow = p.channelBeam ? 0.68 : 1.0;
        const spd = this.derived.moveSpeed * roadMult * beamSlow;
        this._moveEntity(p, mv.x * spd * dt, mv.y * spd * dt);
        if (!p.channelBeam) {
          p.facingAngle = Math.atan2(mv.y, mv.x);
          if (Math.abs(mv.x) > 0.1) p.facingX = mv.x >= 0 ? 1 : -1;
        }
      }
    }

    // Continuous 4-tier Lightning Beam Channeling & 3-tier Grapple Channeling
    if (p.channelBeam) {
      this._updateChannelBeam(dt);
    }
    if (p.grappleState) {
      this._updateGrapple(dt);
    }

    // Two-Track Auto Combat:
    // 1) Physical Basic Attack + Physical Attack Skills (synced to basic attack speed) + Simultaneous Non-Attack Buffs
    // 2) Magic Skills (independent of attack speed, 1s staggered slot-order rotation when Auto-Magic is ON)
    this._updateAutoCombat(dt, mv);

    // Fog of War & Zone (single-slot top-center transparent zone indicator)
    this._updateFog(false);
    const newZone = getZoneAt(this.world, this.stage, p.x, p.y);
    if (!this.currentZone || newZone.name !== this.currentZone.name) {
      this.currentZone = newZone;
      this.onToast?.(`${newZone.name} (${newZone.danger})`, 'zone');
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
    this._updateBossAscensions(dt);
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

  // Wide corridor ray-check so smoothed long-range paths never clip tree/wall corners!
  _hasWideClearLine(x0, y0, x1, y1, margin = 9) {
    const dx = x1 - x0;
    const dy = y1 - y0;
    const dist = Math.hypot(dx, dy);
    if (dist <= 16) return true;
    const px = (-dy / dist) * margin;
    const py = (dx / dist) * margin;
    return (
      this._hasClearLine(x0, y0, x1, y1) &&
      this._hasClearLine(x0 + px, y0 + py, x1 + px, y1 + py) &&
      this._hasClearLine(x0 - px, y0 - py, x1 - px, y1 - py)
    );
  }

  /**
   * Fast Min-Heap Long-Range A* Pathfinder across the entire 150x120 world!
   * - Adds small wall-adjacency penalty so pioneer squads prefer open paths & clearings
   *   and never snag on tree clusters, lakes, or castle walls.
   * - Returns smoothed world-space waypoints or null if unreachable.
   */
  _findLongTilePath(x0, y0, x1, y1, maxVisited = 4800) {
    if (this._hasWideClearLine(x0, y0, x1, y1, 9)) {
      return [{ x: x1, y: y1 }];
    }

    const w = this.world.width;
    const h = this.world.height;
    const tiles = this.world.tiles;
    const sx = Math.max(0, Math.min(w - 1, Math.floor(x0 / TILE_SIZE)));
    const sy = Math.max(0, Math.min(h - 1, Math.floor(y0 / TILE_SIZE)));
    const gx = Math.max(0, Math.min(w - 1, Math.floor(x1 / TILE_SIZE)));
    const gy = Math.max(0, Math.min(h - 1, Math.floor(y1 / TILE_SIZE)));
    if (sx === gx && sy === gy) return [{ x: x1, y: y1 }];

    const size = w * h;
    const startKey = sy * w + sx;
    const goalKey = gy * w + gx;
    const gScore = new Float32Array(size);
    gScore.fill(1e9);
    const parent = new Int32Array(size);
    parent.fill(-1);
    const closed = new Uint8Array(size);

    // Binary min-heap storing { key, f }
    const heap = [];
    const pushHeap = (node) => {
      heap.push(node);
      let idx = heap.length - 1;
      while (idx > 0) {
        const pIdx = (idx - 1) >> 1;
        if (heap[pIdx].f <= heap[idx].f) break;
        const tmp = heap[pIdx];
        heap[pIdx] = heap[idx];
        heap[idx] = tmp;
        idx = pIdx;
      }
    };
    const popHeap = () => {
      const top = heap[0];
      const last = heap.pop();
      if (heap.length > 0) {
        heap[0] = last;
        let idx = 0;
        const len = heap.length;
        while (true) {
          let smallest = idx;
          const l = (idx << 1) + 1;
          const r = l + 1;
          if (l < len && heap[l].f < heap[smallest].f) smallest = l;
          if (r < len && heap[r].f < heap[smallest].f) smallest = r;
          if (smallest === idx) break;
          const tmp = heap[idx];
          heap[idx] = heap[smallest];
          heap[smallest] = tmp;
          idx = smallest;
        }
      }
      return top;
    };

    gScore[startKey] = 0;
    pushHeap({ key: startKey, f: Math.hypot(gx - sx, gy - sy) });

    const dirs = [
      [1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1],
      [1, 1, 1.414], [1, -1, 1.414], [-1, 1, 1.414], [-1, -1, 1.414]
    ];

    let visited = 0;
    let found = false;
    while (heap.length > 0 && visited < maxVisited) {
      const curNode = popHeap();
      const cur = curNode.key;
      if (closed[cur]) continue;
      closed[cur] = 1;
      visited++;

      if (cur === goalKey) {
        found = true;
        break;
      }

      const cx = cur % w;
      const cy = (cur - cx) / w;
      const curG = gScore[cur];

      for (const [dx, dy, stepCost] of dirs) {
        const nx = cx + dx;
        const ny = cy + dy;
        if (nx <= 1 || ny <= 1 || nx >= w - 2 || ny >= h - 2) continue;
        const nKey = ny * w + nx;
        if (closed[nKey]) continue;
        if (!isWalkableTile(tiles[nKey])) continue;
        // Strict corner-cut prevention on diagonal moves
        if (dx !== 0 && dy !== 0) {
          if (!isWalkableTile(tiles[cy * w + nx]) || !isWalkableTile(tiles[ny * w + cx])) continue;
        }
        // Small wall-proximity penalty so squads walk cleanly down the center of clearings & roads
        let clearancePenalty = 0;
        if (
          !isWalkableTile(tiles[nKey - 1]) ||
          !isWalkableTile(tiles[nKey + 1]) ||
          !isWalkableTile(tiles[nKey - w]) ||
          !isWalkableTile(tiles[nKey + w])
        ) {
          clearancePenalty = 0.65;
        }
        const nextG = curG + stepCost + clearancePenalty;
        if (nextG < gScore[nKey]) {
          gScore[nKey] = nextG;
          parent[nKey] = cur;
          pushHeap({ key: nKey, f: nextG + Math.hypot(gx - nx, gy - ny) * 1.05 });
        }
      }
    }

    if (!found) return null;

    const raw = [];
    let trace = goalKey;
    while (trace !== startKey && trace !== -1) {
      const tx = trace % w;
      const ty = (trace - tx) / w;
      raw.push({ x: tx * TILE_SIZE + TILE_SIZE / 2, y: ty * TILE_SIZE + TILE_SIZE / 2 });
      trace = parent[trace];
    }
    raw.reverse();
    if (raw.length === 0) return [{ x: x1, y: y1 }];
    raw[raw.length - 1] = { x: x1, y: y1 };

    // Smooth waypoints using wide-corridor LOS so movement is natural and obstacle-safe
    const smooth = [];
    let anchor = { x: x0, y: y0 };
    let i = 0;
    while (i < raw.length) {
      let farthest = i;
      const limit = Math.min(raw.length - 1, i + 10);
      for (let j = limit; j > i; j--) {
        if (this._hasWideClearLine(anchor.x, anchor.y, raw[j].x, raw[j].y, 9)) {
          farthest = j;
          break;
        }
      }
      smooth.push(raw[farthest]);
      anchor = raw[farthest];
      i = farthest + 1;
    }
    return smooth;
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

    // 1. Decay village under-attack indicator + steady HP repair & guard reinforcement ONLY while standing & NOT occupied!
    for (const v of w.villages) {
      const isOccupied = v.fallen || (w.goblinCamps || []).some((c) => !c.destroyed && c.isOccupiedVillage && c.villageId === v.id);
      if (isOccupied) continue;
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
            createAllyInstance('guard', v.x + Math.cos(ang) * 72, v.y + Math.sin(ang) * 72, v.id, `ally_re_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`)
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
            createAllyInstance('knight', w.kingdom.x + Math.cos(ang) * 115, w.kingdom.y + Math.sin(ang) * 115, 'human_kingdom', `ally_kn_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`)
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

    // 3. Active Goblin Camps: Periodic Spawning -> Launch Raid Squad OR Camp Pioneer Expansion Squad!
    // Once Goblin King is defeated, goblin legions lose command and stop spawning new reinforcements!
    if (w.bossDefeated) {
      this._updatePendingCampSites(dt);
      return;
    }

    // 3.1. Global World-Map Goblin Camp Expansion Cycle:
    // Never spawns camps remotely! Instead sets campExpandReady so the next assembled raid squad
    // physically marches to the expansion site and occupies it for 10 seconds to build the camp!
    const pendingSites = w.pendingCampSites || (w.pendingCampSites = []);
    if (!w.campExpandReady && pendingSites.length < 2) {
      w.campExpandTimer = (w.campExpandTimer ?? 75) - dt;
      if (w.campExpandTimer <= 0) {
        w.campExpandTimer = 0;
        w.campExpandReady = true;
      }
    }

    const liveEnemyCount = w.enemies.reduce((acc, e) => acc + (e.dead ? 0 : 1), 0);
    for (const camp of w.goblinCamps) {
      if (camp.destroyed) continue;
      camp.spawnTimer -= dt;
      if (camp.spawnTimer <= 0) {
        camp.spawnTimer = w.finalWarStarted ? camp.spawnInterval * 0.6 : camp.spawnInterval;

        // Clean dead / dispatched UIDs from garrison
        camp.garrisonUids = camp.garrisonUids.filter((uid) => {
          const en = w.enemies.find((x) => x.uid === uid);
          return en && !en.dead && !en.raidMode && !en.expandSiteId;
        });

        if (liveEnemyCount < 360) {
          const pool = camp.tier === 1
            ? ['goblin_scout']
            : camp.tier === 2
              ? ['goblin_scout', 'goblin_scout', 'goblin_archer']
              : ['goblin_scout', 'goblin_scout', 'goblin_scout', 'goblin_archer', 'goblin_assassin'];
          const tId = pool[Math.floor(Math.random() * pool.length)];
          const ang = Math.random() * Math.PI * 2;
          const uid = `e_${w.nextEnemyUid++}`;
          const spawned = createEnemyInstance(tId, camp.x + Math.cos(ang) * 52, camp.y + Math.sin(ang) * 52, camp.tier, uid, { campId: camp.id });
          if (spawned) {
            w.enemies.push(spawned);
            camp.garrisonUids.push(uid);
          }
        }

        // If enough goblins stacked up, dispatch them!
        // If camp expansion is due, send THIS raid squad to pioneer & occupy a new camp site for 10s!
        const threshold = w.finalWarStarted ? 2 : camp.raidThreshold;
        if (camp.garrisonUids.length >= threshold) {
          if (w.campExpandReady && this._dispatchExpansionSquad(camp)) {
            w.campExpandReady = false;
            w.campExpandTimer = w.finalWarStarted ? 45 : (w.campExpandInterval || 75);
          } else {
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
    }

    // 3.5. Update active 10-second Pioneer Camp Construction Sites!
    this._updatePendingCampSites(dt);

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
    w.warWaveTimer = 26;
    this.audio.play('bossAlert');
    this.camera.shake = 12;
    this.onToast?.('⚔️ 최종 결전 개시! 고블린 군락에서 대군단이 쏟아져 나와 고블린 킹과 함께 인간 왕국으로 총진격합니다!');

    const mainTarget = this._findRaidTarget(w.colony.x, w.colony.y);

    // Spawn a massive Final War Goblin Legion right inside/around the Colony for performance + epic scale!
    if (w.colony && !w.bossDefeated) {
      const legionPlan = [
        { type: 'goblin_scout', count: 18 },
        { type: 'goblin_archer', count: 10 },
        { type: 'goblin_assassin', count: 8 }
      ];
      for (const grp of legionPlan) {
        for (let i = 0; i < grp.count; i++) {
          const ang = Math.random() * Math.PI * 2;
          const dist = 65 + Math.random() * 290;
          const sx = w.colony.x + Math.cos(ang) * dist;
          const sy = w.colony.y + Math.sin(ang) * dist;
          const spawnX = isPositionWalkable(w, sx, sy, 10) ? sx : w.colony.gateX + (Math.random() - 0.5) * 90;
          const spawnY = isPositionWalkable(w, sx, sy, 10) ? sy : w.colony.gateY + (Math.random() - 0.5) * 90;
          const uid = `e_${w.nextEnemyUid++}`;
          const en = createEnemyInstance(grp.type, spawnX, spawnY, 3, uid, {
            raidMode: !!mainTarget,
            raidTargetType: mainTarget ? mainTarget.type : null,
            raidTargetId: mainTarget ? mainTarget.id : null
          });
          if (en) w.enemies.push(en);
        }
      }
    }

    // Mobilize Goblin King + every goblin in camps/colony to march on the Human Kingdom / Villages!
    for (const e of w.enemies) {
      if (e.dead) continue;
      if (e.isBoss) {
        if (mainTarget) {
          e.raidMode = true;
          e.raidTargetType = mainTarget.type;
          e.raidTargetId = mainTarget.id;
        }
        continue;
      }
      if (e.campId || Math.hypot(e.x - w.colony.x, e.y - w.colony.y) < 560 || Math.random() < 0.55) {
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
            w.kingdom.x + Math.cos(a) * 115,
            w.kingdom.y + Math.sin(a) * 115,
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

  _findExpansionSite(originX, originY) {
    const w = this.world;
    if (!w.colony || !w.kingdom) return null;
    const pendingSites = w.pendingCampSites || [];
    const activeWildCamps = w.goblinCamps.filter((c) => !c.destroyed && !c.isOccupiedVillage).length;
    if (activeWildCamps + pendingSites.length >= 14) return null;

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
        // Must not overlap any pending construction site
        if (pendingSites.some((s) => Math.hypot(tx - s.tileX, ty - s.tileY) < 15)) continue;

        // Ensure open room (3x3 neighborhood mostly walkable)
        let openCount = 0;
        for (let oy = -1; oy <= 1; oy++) {
          for (let ox = -1; ox <= 1; ox++) {
            if (isWalkableTile(w.tiles[(ty + oy) * w.width + (tx + ox)])) openCount++;
          }
        }
        if (openCount < 8) continue;

        candidates.push({ tx, ty, dColony, z });
      }
    }

    if (candidates.length === 0) return null;

    // Prioritize free spaces CLOSEST to Goblin territory first, verifying full A* reachability from origin camp!
    candidates.sort((a, b) => a.dColony - b.dColony);
    const maxCheck = Math.min(10, candidates.length);
    const reachableList = [];
    for (let i = 0; i < maxCheck; i++) {
      const cand = candidates[i];
      const gx = cand.tx * TILE_SIZE + TILE_SIZE / 2;
      const gy = cand.ty * TILE_SIZE + TILE_SIZE / 2;
      const route = this._findLongTilePath(originX, originY, gx, gy);
      if (route) {
        reachableList.push({ ...cand, x: gx, y: gy, route });
        if (reachableList.length >= 3) break;
      }
    }

    if (reachableList.length === 0) return null;
    return reachableList[Math.floor(Math.random() * reachableList.length)];
  }

  _dispatchExpansionSquad(camp) {
    const w = this.world;
    const sitePick = this._findExpansionSite(camp.x, camp.y);
    if (!sitePick) return false;

    const squad = [];
    for (const uid of camp.garrisonUids) {
      const g = w.enemies.find((x) => x.uid === uid);
      if (g && !g.dead) squad.push(g);
    }
    if (squad.length === 0) return false;

    w.nextSiteId = (w.nextSiteId || 1) + 1;
    const tier = sitePick.z >= 4 ? 3 : sitePick.z === 3 ? 2 : 1;
    const site = {
      id: `site_${w.nextSiteId}_${Date.now().toString(36)}`,
      name: `고블린 개척 예정지`,
      x: sitePick.x,
      y: sitePick.y,
      tileX: sitePick.tx,
      tileY: sitePick.ty,
      tier,
      progress: 0,
      duration: 10.0,
      occupying: false,
      arrivedNotified: false,
      builderUids: squad.map((g) => g.uid)
    };

    if (!w.pendingCampSites) w.pendingCampSites = [];
    w.pendingCampSites.push(site);

    for (const g of squad) {
      g.raidMode = false;
      g.raidTargetType = null;
      g.raidTargetId = null;
      g.expandSiteId = site.id;
      g._expandWaypoints = sitePick.route.map((pt) => ({ x: pt.x, y: pt.y }));
      g._stuckTimer = 0;
      g._lastTrackX = g.x;
      g._lastTrackY = g.y;
    }
    camp.garrisonUids = [];

    this.onToast?.(`⛺ [${camp.name}] 고블린 개척 부대(${squad.length}기)가 새 캠프 예정지로 이동합니다!`);
    this.onHudDirty?.();
    return true;
  }

  _updatePendingCampSites(dt) {
    const w = this.world;
    const sites = w.pendingCampSites;
    if (!sites || sites.length === 0) return;

    for (let i = sites.length - 1; i >= 0; i--) {
      const site = sites[i];
      // Keep only living pioneers assigned to this site
      const aliveBuilders = [];
      let occupyingCount = 0;
      for (const uid of site.builderUids) {
        const g = w.enemies.find((x) => x.uid === uid);
        if (g && !g.dead && g.expandSiteId === site.id) {
          aliveBuilders.push(g);
          if (Math.hypot(g.x - site.x, g.y - site.y) <= 92) {
            occupyingCount++;
          }
        }
      }
      site.builderUids = aliveBuilders.map((g) => g.uid);

      // If all pioneer goblins were defeated, cancel the expansion site!
      if (aliveBuilders.length === 0) {
        sites.splice(i, 1);
        this.onToast?.('🛡️ 고블린 개척 부대를 모두 격퇴해 새 캠프 건설을 저지했습니다!');
        this.onHudDirty?.();
        continue;
      }

      if (occupyingCount > 0) {
        site.occupying = true;
        if (!site.arrivedNotified) {
          site.arrivedNotified = true;
          this.onToast?.('⚠️ 고블린 개척 부대가 예정지를 점령해 캠프 건설(10초)을 시작했습니다!');
        }
        site.progress += dt;
        if (Math.random() < 0.25) {
          this.spawnParticle(site.x + (Math.random() - 0.5) * 40, site.y + (Math.random() - 0.5) * 40, '#f97316', 2.8, 0.35);
        }
        if (site.progress >= site.duration) {
          sites.splice(i, 1);
          this._completeGoblinCampSite(site, aliveBuilders);
        }
      } else {
        site.occupying = false;
      }
    }
  }

  _completeGoblinCampSite(site, aliveBuilders) {
    const w = this.world;
    this._stampCampClearing(site.tileX, site.tileY, 3.4);
    w.expandedCampCount = (w.expandedCampCount || 0) + 1;
    const tier = site.tier || 1;
    const gx = site.x;
    const gy = site.y;

    const newCamp = {
      id: `gcamp_exp_${w.expandedCampCount}_${Date.now().toString(36)}`,
      name: `확장 고블린 캠프 #${w.expandedCampCount}`,
      x: gx,
      y: gy,
      tileX: site.tileX,
      tileY: site.tileY,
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

    // 50% chance for a treasure chest inside the newly constructed Goblin Camp!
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

    // Surviving pioneer goblins become the garrison of the newly built camp!
    for (const g of aliveBuilders) {
      g.expandSiteId = null;
      g._expandWaypoints = null;
      g.campId = newCamp.id;
      newCamp.garrisonUids.push(g.uid);
    }

    for (let k = 0; k < 18; k++) this.spawnParticle(gx, gy, '#f97316', 4, 0.55);
    this.onToast?.(`⛺ 고블린 부대가 점령을 마쳐 [${newCamp.name}]가 건설되었습니다!`);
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

    const MAX_GUARD_PATH_TILES = 6;

    for (const a of allies) {
      if (a.dead) continue;
      if (a.hitFlash > 0) a.hitFlash -= dt;
      if (a.attackCd > 0) a.attackCd -= dt;
      a._aggroCd = (a._aggroCd ?? Math.random() * 0.25) - dt;

      // Tighter defensive vision & home leash so guards defend their village/kingdom without stealing player's field mobs!
      const scanRadius = a.kind === 'knight' ? 165 : 150;
      const maxLeash = a.kind === 'knight' ? 210 : 185;
      let target = a._targetUid ? this.world.enemies.find((e) => e.uid === a._targetUid && !e.dead) : null;
      if (target && Math.hypot(target.x - a.homeX, target.y - a.homeY) > maxLeash) {
        target = null;
        a._targetUid = null;
      }

      // Always re-evaluate if cooldown elapsed, no target, or target moved far away!
      if (a._aggroCd <= 0 || !target || Math.hypot(target.x - a.x, target.y - a.y) > scanRadius * 1.2) {
        a._aggroCd = 0.25 + Math.random() * 0.1;
        let bestEnemy = null;
        let bestEffDist = Infinity;
        let bestPath = null;

        for (const e of this.world.enemies) {
          if (e.dead) continue;
          if (Math.hypot(e.x - a.homeX, e.y - a.homeY) > maxLeash) continue;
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
        // Quick check every frame: if a much closer CLEAR-LOS enemy appears within leash, switch immediately!
        const curDist = this._hasClearLine(a.x, a.y, target.x, target.y)
          ? Math.hypot(target.x - a.x, target.y - a.y)
          : Math.hypot(target.x - a.x, target.y - a.y) + 96;
        for (const e of this.world.enemies) {
          if (e.dead || e === target) continue;
          if (Math.hypot(e.x - a.homeX, e.y - a.homeY) > maxLeash) continue;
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
          const dmg = Math.max(1, Math.round(computeMitigatedDamage(a.physAtk, 'phys', target, a)));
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
            if (target.isBoss) {
              this._handleBossDefeated(target, false);
            } else {
              this._checkStageClearCondition();
            }
            this.onHudDirty?.();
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
        const label = npc.kind === 'campfire'
          ? `🔥 [E] ${npc.name} (즉시 회복)`
          : `⚡ [E] ${npc.name}`;
        best = { kind: 'npc', obj: npc, label };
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
      if (target.obj.kind === 'campfire') {
        this._restAtCampfire(target.obj);
        return;
      }
      this.onOpenCamp?.(target.obj.tab);
    } else if (target.kind === 'chest') {
      this._openChest(target.obj);
    }
  }

  _restAtCampfire(campfire) {
    const p = this.player;
    p.hp = p.maxHp;
    p.mp = p.maxMp;
    this.audio.play('potion');
    this.addFloatingText(p.x, p.y - 24, '🔥 HP/MP 완전 회복!', '#4ade80');
    for (let i = 0; i < 14; i++) {
      this.spawnParticle(campfire.x, campfire.y, i % 2 === 0 ? '#fb923c' : '#4ade80', 3.5, 0.55);
    }
    this.onToast?.('🔥 모닥불에서 휴식해 체력과 마력이 완전히 회복되었습니다!');
    this.onHudDirty?.();
    this.onAutoSave?.();
  }

  tryClickCampfire(screenOffsetX, screenOffsetY) {
    if (!this.active || this.paused || !this.world || !this.player) return false;
    const worldClickX = this.camera.x + screenOffsetX;
    const worldClickY = this.camera.y + screenOffsetY;
    const p = this.player;
    for (const npc of this.world.npcs || []) {
      if (npc.kind !== 'campfire') continue;
      if (npc.villageId) {
        const v = (this.world.villages || []).find((x) => x.id === npc.villageId);
        if (v && v.fallen) continue;
      }
      // Must be near the campfire AND clicking on/near the campfire sprite
      if (Math.hypot(npc.x - p.x, npc.y - p.y) <= 78 && Math.hypot(npc.x - worldClickX, npc.y - worldClickY) <= 38) {
        this._restAtCampfire(npc);
        return true;
      }
    }
    return false;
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
    if (p.channelBeam) {
      p.channelBeam = null;
    }
    if (p.grappleState) {
      this._releaseGrapple();
    }
    if (p.attackCd > 0) return;

    const wType = this.derived.weaponType || 'sword';
    p.attackCd = this._getBasicAttackCooldown();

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
      // Narrow, single-target melee strike using weapon's exact meter reach
      // (Sword 1.5m, Greatsword 2.1m, Spear 2.0m pierce, Mace 1.4m blunt)
      this.audio.play('swing');
      const range = reachPx;
      const isHeavy = wType === 'greatsword';
      const isSpear = wType === 'spear';
      const isMace = wType === 'mace';
      const arc = isHeavy ? Math.PI * 0.48 : isMace ? Math.PI * 0.44 : isSpear ? Math.PI * 0.24 : Math.PI * 0.36;
      const slashColor = isHeavy ? '#fde68a' : isMace ? '#fbbf24' : isSpear ? '#e0f2fe' : '#f8fafc';
      const slashDur = (isHeavy || isMace) ? 0.19 : 0.15;
      const dmg = Math.round(this.derived.physAtk * spellbladeMult);
      this.slashes.push({ x: p.x, y: p.y, angle, range, arc, color: slashColor, timer: slashDur, maxTimer: slashDur });
      this._meleeHitCheck(p.x, p.y, angle, range, arc, dmg, 'phys', true, 8, true);

      // 4단계 전설 검술 패시브: 바람 가르기 (검 & 양손검 모두 발동!)
      const windLv = (p.skillLevels && p.skillLevels.wind_cleave) || (p.learnedSkills.includes('wind_cleave') ? 1 : 0);
      if (windLv > 0 && (wType === 'sword' || wType === 'greatsword')) {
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
          pierce: false,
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
    const healHp = Math.round(p.maxHp * 0.55 * (this.derived.potionHealMult || (1 + (this.perkBonus.potionHealPct || 0))));
    const healMp = Math.round(p.maxMp * 0.35);
    p.hp = Math.min(p.maxHp, p.hp + healHp);
    p.mp = Math.min(p.maxMp, p.mp + healMp);
    this.audio.play('potion');
    this.addFloatingText(p.x, p.y - 20, `+${healHp} HP`, '#4ade80');
    for (let i = 0; i < 10; i++) this.spawnParticle(p.x, p.y, '#4ade80', 3, 0.45);
    this.onHudDirty?.();
  }

  toggleAutoMagic() {
    if (!this.active || this.paused || !this.player) return;
    const p = this.player;
    p.autoMagicEnabled = !p.autoMagicEnabled;
    this.audio.play(p.autoMagicEnabled ? 'perk' : 'coin');
    this.addFloatingText(
      p.x,
      p.y - 26,
      p.autoMagicEnabled ? '🔮 자동 마법 ON' : '🔮 자동 마법 OFF',
      p.autoMagicEnabled ? '#38bdf8' : '#94a3b8'
    );
    this.onHudDirty?.();
  }

  _matchesWeaponReq(weaponReq) {
    if (!weaponReq) return true;
    const wt = this.derived.weaponType || 'sword';
    if (weaponReq === 'sword') return wt === 'sword' || wt === 'greatsword';
    return wt === weaponReq;
  }

  _getBasicAttackCooldown() {
    const wType = this.derived.weaponType || 'sword';
    const baseCd = wType === 'greatsword' ? 1.35
      : wType === 'mace' ? 1.18
      : wType === 'bow' ? 1.15
      : wType === 'staff' ? 1.10
      : wType === 'spear' ? 1.02
      : 1.0;
    return baseCd / this.derived.atkSpeed;
  }

  _getSkillRangePx(sk) {
    if (!sk) return 48;
    if (sk.damageType === 'mag') {
      if (sk.id === 'frost_nova') return sk.range || 105;
      if (sk.id === 'thunder_beam') return sk.beamRange || 340;
      return 320;
    }
    if (sk.damageType === 'phys') {
      if (sk.id === 'piercing_arrow' || sk.id === 'triple_shot') {
        return (this.derived.weaponReach || 8.5) * PIXELS_PER_METER;
      }
      if (sk.id === 'venom_daggers') return 250;
      if (sk.id === 'shadow_dash') return sk.distance || 135;
      return sk.range || ((this.derived.weaponReach || 1.5) * PIXELS_PER_METER);
    }
    return 240;
  }

  _findClosestTargetInRange(maxDist, enemiesOnly = false) {
    const p = this.player;
    let best = null;
    let bestD = Infinity;
    for (const e of this.world.enemies) {
      if (e.dead || !e.revealed) continue;
      const d = Math.hypot(e.x - p.x, e.y - p.y);
      if (d <= maxDist + e.radius && d < bestD) {
        bestD = d;
        best = e;
      }
    }
    if (!enemiesOnly) {
      for (const camp of this.world.goblinCamps || []) {
        if (camp.destroyed) continue;
        const d = Math.hypot(camp.x - p.x, camp.y - p.y);
        if (d <= maxDist + 22 && d < bestD) {
          bestD = d;
          best = camp;
        }
      }
    }
    return best;
  }

  _shouldAutoCastBuff(skillId) {
    const p = this.player;
    const nearEnemy = this._findClosestTargetInRange(skillId === 'hawk_eye' ? 320 : 220, true);
    if (!nearEnemy) return false;
    switch (skillId) {
      case 'guard_block': return p.buffs.guardBlock <= 0;
      case 'deflect_stance': return p.buffs.deflectStance <= 0;
      case 'guard_shout': return p.hp < p.maxHp * 0.85 || Boolean(this._findClosestTargetInRange(130, true));
      case 'hawk_eye': return p.buffs.hawkEye <= 0;
      case 'weakpoint_focus': return p.buffs.weakpointFocus <= 0;
      case 'purify_vigor': return p.hp < p.maxHp * 0.85 || Boolean(p.debuffs && (p.debuffs.slowTimer > 0 || p.debuffs.poisonTimer > 0));
      case 'sprint_step': return p.buffs.sprintStep <= 0;
      case 'smoke_step': return p.buffs.smokeStep <= 0;
      case 'dodge_roll': return Boolean(this._findClosestTargetInRange(68, true));
      default: return true;
    }
  }

  _updateAutoCombat(dt, moveVec) {
    const p = this.player;
    if (!p || !this.world) return;
    // Never interrupt active Grapple or continuous Overflow beam with auto-casts
    if (p.grappleState || p.channelBeam) return;

    const autoFlags = p.skillAutoCast || [true, true, true, true, true];

    // 1. Non-Attack Buff / Defense Skills (simultaneous with basic attack, 0 MP, independent of attackCd!)
    for (let i = 0; i < 5; i++) {
      if (!autoFlags[i]) continue;
      const sid = p.equippedSkills[i];
      if (!sid || (p.skillCooldowns[i] || 0) > 0) continue;
      const sk = SKILLS[sid];
      if (!sk || sk.damageType !== 'buff') continue;
      if (!this._matchesWeaponReq(sk.weaponReq)) continue;
      if (this._shouldAutoCastBuff(sid)) {
        this.useSkill(i, moveVec, { auto: true });
      }
    }

    // 2. Physical Track (Synced strictly to basic attack speed p.attackCd!)
    //    If a ready auto-enabled Physical Attack Skill has a target in range, fire it INSTEAD of basic attack!
    //    Otherwise fire Basic Attack automatically whenever an enemy/camp enters weapon reach!
    if (p.attackCd <= 0 && p.dodgeTimer <= 0) {
      let firedPhysSkill = false;
      for (let i = 0; i < 5; i++) {
        if (!autoFlags[i]) continue;
        const sid = p.equippedSkills[i];
        if (!sid || (p.skillCooldowns[i] || 0) > 0) continue;
        const sk = SKILLS[sid];
        if (!sk || sk.damageType !== 'phys') continue;
        if (!this._matchesWeaponReq(sk.weaponReq)) continue;
        const rangePx = this._getSkillRangePx(sk);
        const enemiesOnly = sid === 'grapple_hold';
        if (this._findClosestTargetInRange(rangePx, enemiesOnly)) {
          if (this.useSkill(i, moveVec, { auto: true })) {
            firedPhysSkill = true;
            break;
          }
        }
      }

      if (!firedPhysSkill) {
        const reachPx = (this.derived.weaponReach || 1.5) * PIXELS_PER_METER;
        if (this._findClosestTargetInRange(reachPx, false)) {
          this.performBasicAttack();
        }
      }
    }

    // 3. Magic Track (Completely independent of attack speed!)
    //    Only active when global Auto-Magic button is ON.
    //    Fires auto-enabled magic skills in slot order 1->2->3->4->5 with a 1.0s stagger gap,
    //    automatically skipping spells on long cooldown to cast whichever ready spell is next!
    if (p.autoMagicEnabled && (p.magicAutoGapTimer || 0) <= 0 && !p.channelBeam && !p.grappleState) {
      const startSlot = ((p.lastAutoMagicSlot ?? -1) + 1) % 5;
      for (let step = 0; step < 5; step++) {
        const idx = (startSlot + step) % 5;
        if (!autoFlags[idx]) continue;
        const sid = p.equippedSkills[idx];
        if (!sid || (p.skillCooldowns[idx] || 0) > 0) continue;
        const sk = SKILLS[sid];
        if (!sk || sk.damageType !== 'mag') continue;
        if (!this._matchesWeaponReq(sk.weaponReq)) continue;
        const mpCost = sk.mpCost > 0 ? Math.max(1, Math.round(sk.mpCost * (1 - (this.perkBonus.mpCostReduction || 0)))) : 0;
        if (p.mp < mpCost) continue;
        const rangePx = this._getSkillRangePx(sk);
        if (!this._findClosestTargetInRange(rangePx, false)) continue;

        if (this.useSkill(idx, moveVec, { auto: true })) {
          p.lastAutoMagicSlot = idx;
          p.magicAutoGapTimer = 1.0; // 1-second staggered interval between auto magic spells
          break;
        }
      }
    }
  }

  useSkill(slotIndex, moveVec = null, opts = {}) {
    if (!this.active || this.paused) return false;
    const p = this.player;
    const skillId = p.equippedSkills[slotIndex];
    if (!skillId) return false;
    const sk = SKILLS[skillId];
    if (!sk) return false;

    const isAuto = !!opts.auto;

    // Pressing any skill button manually stops an active Thunder Beam or Grapple channel!
    if (!isAuto && p.channelBeam) {
      const sameBeamSlot = p.channelBeam.slotIndex === slotIndex && skillId === 'thunder_beam';
      p.channelBeam = null;
      this.onHudDirty?.();
      if (sameBeamSlot) return false;
    }
    if (!isAuto && p.grappleState) {
      const sameGrappleSlot = p.grappleState.slotIndex === slotIndex && skillId === 'grapple_hold';
      this._releaseGrapple();
      this.onHudDirty?.();
      if (sameGrappleSlot) return false;
    }

    if ((p.skillCooldowns[slotIndex] || 0) > 0) return false;

    // Physical attack skills obey basic attack speed timing!
    if (sk.damageType === 'phys' && p.attackCd > 0) {
      return false;
    }

    // Enforce weapon-specific skills (e.g., Sword skills accept Sword & Greatsword, Bow skills require Bow)
    if (!this._matchesWeaponReq(sk.weaponReq)) {
      if (!isAuto) {
        const reqLabel = sk.weaponReq === 'sword' ? '⚔️ 검 장착 필요!' : '🏹 활 장착 필요!';
        this.audio.play('miss');
        this.addFloatingText(p.x, p.y - 24, reqLabel, '#f87171');
      }
      return false;
    }

    // Only Magic skills (mpCost > 0) consume mana! Physical & Defense/Buff skills cost 0 MP!
    const mpCost = sk.mpCost > 0
      ? Math.max(1, Math.round(sk.mpCost * (1 - (this.perkBonus.mpCostReduction || 0))))
      : 0;
    if (mpCost > 0 && p.mp < mpCost) {
      if (!isAuto) this.addFloatingText(p.x, p.y - 22, 'MP 부족', '#a855f7');
      return false;
    }

    if (mpCost > 0) p.mp -= mpCost;
    if (sk.damageType === 'phys') {
      p.attackCd = this._getBasicAttackCooldown();
    } else if (sk.damageType === 'mag' && !isAuto) {
      p.magicAutoGapTimer = Math.max(p.magicAutoGapTimer || 0, 1.0);
    }

    const skLv = (p.skillLevels && p.skillLevels[skillId]) || 1;
    const cdRed = (skillId === 'dodge_roll' ? (this.perkBonus.dodgeCdReduction || 0) : (this.perkBonus.skillCdReduction || 0)) + Math.min(0.28, (skLv - 1) * 0.06);
    p.skillCooldowns[slotIndex] = Math.max(0.45, sk.cooldown * (1 - cdRed));
    if (this.perkBonus.spellbladePct > 0) p.buffs.spellblade = true;

    if (skillId === 'dodge_roll') {
      this._performLearnedDodge(moveVec);
      this.onHudDirty?.();
      return true;
    }

    const angle = this._getAimAngle();
    p.facingAngle = angle;
    p.facingX = Math.cos(angle) >= 0 ? 1 : -1;
    const skillMult = (1 + (this.perkBonus.skillDamagePct || 0) + (this.derived.passiveSkillDmgPct || 0)) * (1 + (skLv - 1) * 0.2);

    switch (skillId) {
      case 'guard_block': {
        this.audio.play('perk');
        const dur = sk.duration + (skLv - 1) * 0.5;
        p.buffs.guardBlock = dur;
        const nearAng = this._getNearestEnemyAngle(400);
        p.buffs.guardAngle = nearAng !== null ? nearAng : p.facingAngle;
        const mit = Math.round((this.derived.totalStats.str + this.derived.totalStats.vit) * (0.45 + (skLv - 1) * 0.08));
        this.addFloatingText(p.x, p.y - 24, `가드! (-${mit})`, '#38bdf8');
        break;
      }
      case 'deflect_stance': {
        this.audio.play('perk');
        const dur = sk.duration + (skLv - 1) * 0.4;
        p.buffs.deflectStance = dur;
        this.addFloatingText(p.x, p.y - 24, '🔰 흘리기 태세!', '#4ade80');
        for (let i = 0; i < 10; i++) this.spawnParticle(p.x, p.y, '#4ade80', 3, 0.35);
        break;
      }
      case 'melee_smash': {
        this.audio.play('crit');
        const dmg = Math.round(this.derived.physAtk * sk.scale * skillMult);
        this.slashes.push({ x: p.x, y: p.y, angle, range: sk.range, arc: sk.arc, color: '#fb923c', timer: 0.22, maxTimer: 0.22 });
        this.camera.shake = Math.max(this.camera.shake, 5);
        this._meleeHitCheck(p.x, p.y, angle, sk.range, sk.arc, dmg, 'phys', false, 24, true);
        break;
      }
      case 'grapple_hold': {
        // Find single closest living revealed enemy in grapple reach
        let target = null;
        let bestD = sk.range + 22;
        for (const e of this.world.enemies) {
          if (e.dead || !e.revealed) continue;
          const d = Math.hypot(e.x - p.x, e.y - p.y);
          if (d <= sk.range + e.radius && d < bestD) {
            bestD = d;
            target = e;
          }
        }
        if (!target) {
          this.audio.play('miss');
          this.addFloatingText(p.x, p.y - 24, '대상이 너무 멉니다!', '#94a3b8');
          break;
        }
        // Accuracy check is mandatory to land Grapple!
        const hitChance = computeHitChance(this.derived.accuracy, target.evasion);
        if (Math.random() * 100 >= hitChance) {
          this.audio.play('miss');
          this.addFloatingText(target.x, target.y - 20, '겨루기 빗나감!', '#94a3b8');
          break;
        }
        // Grapple latched! Suppress enemy and drain MP continuously while dealing crushing damage
        target.grappleLocked = true;
        target.attackWindup = null;
        target.telegraph = null;
        target.dashAnim = null;
        const maxDur = (sk.baseDuration || 2.5) + (skLv - 1) * (sk.durationPerLv || 1.0);
        const mpDrain = sk.mpPerSec ? Math.max(4, sk.mpPerSec * (1 - (this.perkBonus.mpCostReduction || 0))) : 0;
        p.grappleState = {
          slotIndex,
          targetUid: target.uid,
          elapsed: 0,
          maxDuration: maxDur,
          tickTimer: 0.15,
          escapeTimer: 0.5,
          mpPerSec: mpDrain,
          tickDamage: Math.max(1, Math.round(this.derived.physAtk * (sk.tickScale || 0.65) * skillMult))
        };
        this.audio.play('hit');
        this.addFloatingText(target.x, target.y - 24, '🤼 겨루기 제압!', '#facc15');
        for (let i = 0; i < 10; i++) this.spawnParticle(target.x, target.y, '#fb923c', 3.5, 0.35);
        break;
      }
      case 'power_slash': {
        this.audio.play('swing');
        const dmg = Math.round(this.derived.physAtk * sk.scale * skillMult);
        this.slashes.push({ x: p.x, y: p.y, angle, range: sk.range, arc: sk.arc, color: '#f97316', timer: 0.24, maxTimer: 0.24 });
        this._meleeHitCheck(p.x, p.y, angle, sk.range, sk.arc, dmg, 'phys', false, 18, false, sk.maxTargets || 3);
        break;
      }
      case 'whirlwind': {
        this.audio.play('swing');
        const dmg = Math.round(this.derived.physAtk * sk.scale * skillMult);
        this.slashes.push({ x: p.x, y: p.y, angle: 0, range: sk.range, arc: Math.PI * 2, color: '#38bdf8', timer: 0.28, maxTimer: 0.28 });
        this._meleeHitCheck(p.x, p.y, 0, sk.range, Math.PI * 2, dmg, 'phys', false, 30, false, sk.maxTargets || 4);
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
              this._damageEnemy(e, dmg, 'phys', false, 0, 8, true);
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
      case 'sprint_step': {
        this.audio.play('dodge');
        p.buffs.sprintStep = sk.duration + (skLv - 1) * 0.5;
        this.addFloatingText(p.x, p.y - 24, '🏃 질주!', '#4ade80');
        for (let i = 0; i < 10; i++) this.spawnParticle(p.x, p.y, '#4ade80', 4, 0.35);
        break;
      }
      case 'weakpoint_focus': {
        this.audio.play('perk');
        p.buffs.weakpointFocus = sk.duration + (skLv - 1) * 0.5;
        this.addFloatingText(p.x, p.y - 24, '⚡ 약점 집중!', '#fbbf24');
        for (let i = 0; i < 10; i++) this.spawnParticle(p.x, p.y, '#fbbf24', 3.5, 0.35);
        break;
      }
      case 'purify_vigor': {
        this.audio.play('potion');
        if (!p.debuffs) p.debuffs = { slowTimer: 0, poisonTimer: 0, poisonDps: 0, poisonAccum: 0 };
        p.debuffs.slowTimer = 0;
        p.debuffs.poisonTimer = 0;
        p.debuffs.poisonAccum = 0;
        p.buffs.purifyVigor = sk.duration;
        const healAmt = Math.round(10 + this.derived.totalStats.vit * (1.2 + (skLv - 1) * 0.4));
        p.hp = Math.min(p.maxHp, p.hp + healAmt);
        this.addFloatingText(p.x, p.y - 24, `✨ 정화! +${healAmt} HP`, '#ec4899');
        for (let i = 0; i < 12; i++) this.spawnParticle(p.x, p.y, '#f472b6', 3.5, 0.4);
        break;
      }
      case 'smoke_step': {
        this.audio.play('dodge');
        p.buffs.smokeStep = sk.duration + (skLv - 1) * 0.4;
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
      case 'jolt': {
        this.audio.play('magic');
        this.projectiles.push({
          fromPlayer: true,
          shape: 'lightning_bolt',
          x: p.x + Math.cos(angle) * 14,
          y: p.y + Math.sin(angle) * 14,
          vx: Math.cos(angle) * sk.speed,
          vy: Math.sin(angle) * sk.speed,
          radius: 6,
          damage: Math.round(this.derived.magAtk * sk.scale * skillMult),
          damageType: 'mag',
          homing: true,
          homingTurn: 14,
          homingRange: 340,
          color: '#38bdf8',
          life: 1.4
        });
        break;
      }
      case 'electric_ball': {
        this.audio.play('magic');
        // Main orb is stronger than Jolt at same skill level; sub-jolts are weaker and depend ONLY on Electric Ball's own level!
        const mainDmg = Math.round(this.derived.magAtk * sk.scale * skillMult);
        const subDmg = Math.max(1, Math.round(this.derived.magAtk * sk.subScale * skillMult));
        this.projectiles.push({
          fromPlayer: true,
          shape: 'electric_ball',
          x: p.x + Math.cos(angle) * 16,
          y: p.y + Math.sin(angle) * 16,
          vx: Math.cos(angle) * sk.speed,
          vy: Math.sin(angle) * sk.speed,
          radius: 10, // Slightly smaller than player (radius 12)
          damage: mainDmg,
          subDamage: subDmg,
          zapRadius: sk.zapRadius,
          zapInterval: sk.zapInterval,
          zapTimer: 0.14,
          damageType: 'mag',
          pierce: true,
          hitIds: new Set(),
          color: '#38bdf8',
          life: 3.4
        });
        break;
      }
      case 'chain_lightning': {
        this.audio.play('crit');
        const maxChains = sk.maxChains + (skLv - 1);
        const baseDmg = Math.round(this.derived.magAtk * sk.scale * skillMult);
        const hitSet = new Set();
        let curX = p.x;
        let curY = p.y;
        let chainsDone = 0;

        for (let step = 0; step < maxChains; step++) {
          const searchR = step === 0 ? 320 : sk.chainRange;
          let bestE = null;
          let bestD = searchR;
          for (const en of this.world.enemies) {
            if (en.dead || !en.revealed || hitSet.has(en.uid)) continue;
            const d = Math.hypot(en.x - curX, en.y - curY);
            if (d < bestD) { bestD = d; bestE = en; }
          }
          if (!bestE) break;
          hitSet.add(bestE.uid);
          chainsDone++;
          this.lightningArcs.push({
            x1: curX, y1: curY, x2: bestE.x, y2: bestE.y,
            timer: 0.30, maxTimer: 0.30, color: '#7dd3fc'
          });
          const jumpDmg = Math.max(1, Math.round(baseDmg * Math.pow(0.9, step)));
          this._damageEnemy(bestE, jumpDmg, 'mag', false, 0, 4);
          for (let sp = 0; sp < 6; sp++) this.spawnParticle(bestE.x, bestE.y, sp % 2 === 0 ? '#fef08a' : '#38bdf8', 3, 0.32);
          curX = bestE.x;
          curY = bestE.y;
        }

        if (chainsDone === 0) {
          // Strike nearest Goblin Camp Totem if no enemies nearby
          let bestCamp = null;
          let bestCD = 320;
          for (const camp of this.world.goblinCamps || []) {
            if (camp.destroyed) continue;
            const d = Math.hypot(camp.x - p.x, camp.y - p.y);
            if (d < bestCD) { bestCD = d; bestCamp = camp; }
          }
          if (bestCamp) {
            this.lightningArcs.push({
              x1: p.x, y1: p.y, x2: bestCamp.x, y2: bestCamp.y,
              timer: 0.30, maxTimer: 0.30, color: '#7dd3fc'
            });
            this._damageGoblinCamp(bestCamp, baseDmg);
          } else {
            this.lightningArcs.push({
              x1: p.x, y1: p.y,
              x2: p.x + Math.cos(angle) * 180, y2: p.y + Math.sin(angle) * 180,
              timer: 0.24, maxTimer: 0.24, color: '#7dd3fc'
            });
          }
        }
        break;
      }
      case 'thunder_beam': {
        this.audio.play('crit');
        const initialTarget = this._findNearestBeamTarget(sk.beamRange + 120);
        const beamAngle = initialTarget ? Math.atan2(initialTarget.y - p.y, initialTarget.x - p.x) : angle;
        const mpDrain = Math.max(4, sk.mpPerSec * (1 - (this.perkBonus.mpCostReduction || 0)));
        p.channelBeam = {
          slotIndex,
          targetUid: initialTarget && initialTarget.uid ? initialTarget.uid : null,
          targetCampId: initialTarget && !initialTarget.uid ? initialTarget.id : null,
          angle: beamAngle,
          endX: p.x + Math.cos(beamAngle) * sk.beamRange,
          endY: p.y + Math.sin(beamAngle) * sk.beamRange,
          range: sk.beamRange,
          width: sk.beamWidth,
          mpPerSec: mpDrain,
          tickTimer: 0,
          tickDamage: Math.max(1, Math.round(this.derived.magAtk * sk.tickScale * skillMult)),
          sfxTimer: 0
        };
        this.addFloatingText(p.x, p.y - 26, '☄️ 오버플로우!', '#fef08a');
        break;
      }
    }
    this.onHudDirty?.();
    return true;
  }

  _findNearestBeamTarget(maxDist = 460) {
    const p = this.player;
    let best = null;
    let bestD = maxDist;
    for (const e of this.world.enemies) {
      if (e.dead || !e.revealed) continue;
      const d = Math.hypot(e.x - p.x, e.y - p.y);
      if (d < bestD) { bestD = d; best = e; }
    }
    if (best) return best;
    for (const camp of this.world.goblinCamps || []) {
      if (camp.destroyed) continue;
      const d = Math.hypot(camp.x - p.x, camp.y - p.y);
      if (d < bestD) { bestD = d; best = camp; }
    }
    return best;
  }

  _distPointToSegment(px, py, x1, y1, x2, y2) {
    const vx = x2 - x1;
    const vy = y2 - y1;
    const len2 = vx * vx + vy * vy;
    if (len2 <= 0.0001) return Math.hypot(px - x1, py - y1);
    let t = ((px - x1) * vx + (py - y1) * vy) / len2;
    t = Math.max(0, Math.min(1, t));
    const cx = x1 + t * vx;
    const cy = y1 + t * vy;
    return Math.hypot(px - cx, py - cy);
  }

  _updateChannelBeam(dt) {
    const p = this.player;
    const beam = p.channelBeam;
    if (!beam) return;

    // Drain MP continuously until depleted
    p.mp -= beam.mpPerSec * dt;
    if (p.mp <= 0) {
      p.mp = 0;
      p.channelBeam = null;
      this.onHudDirty?.();
      return;
    }

    // Resolve current target; if dead/destroyed or out of range, auto-acquire next enemy!
    let target = null;
    if (beam.targetUid) {
      const en = this.world.enemies.find((e) => e.uid === beam.targetUid && !e.dead && e.revealed);
      if (en && Math.hypot(en.x - p.x, en.y - p.y) <= beam.range + 120) target = en;
    } else if (beam.targetCampId) {
      const cp = (this.world.goblinCamps || []).find((c) => c.id === beam.targetCampId && !c.destroyed);
      if (cp && Math.hypot(cp.x - p.x, cp.y - p.y) <= beam.range + 120) target = cp;
    }

    if (!target) {
      target = this._findNearestBeamTarget(beam.range + 120);
      beam.targetUid = target && target.uid ? target.uid : null;
      beam.targetCampId = target && !target.uid ? target.id : null;
    }

    if (target) {
      beam.angle = Math.atan2(target.y - p.y, target.x - p.x);
    }
    p.facingAngle = beam.angle;
    p.facingX = Math.cos(beam.angle) >= 0 ? 1 : -1;

    // Ray-march beam to solid walls or max range
    let actualRange = beam.range;
    const steps = Math.ceil(beam.range / 14);
    for (let s = 1; s <= steps; s++) {
      const dist = (s / steps) * beam.range;
      const rx = p.x + Math.cos(beam.angle) * dist;
      const ry = p.y + Math.sin(beam.angle) * dist;
      if (!isPositionWalkable(this.world, rx, ry, 2)) {
        actualRange = dist;
        break;
      }
    }
    beam.endX = p.x + Math.cos(beam.angle) * actualRange;
    beam.endY = p.y + Math.sin(beam.angle) * actualRange;

    // Periodic crackle particles & sound
    if (Math.random() < 0.7) {
      const frac = Math.random();
      this.spawnParticle(
        p.x + (beam.endX - p.x) * frac,
        p.y + (beam.endY - p.y) * frac,
        Math.random() < 0.5 ? '#fef08a' : '#38bdf8',
        3.5,
        0.18
      );
    }
    beam.sfxTimer -= dt;
    if (beam.sfxTimer <= 0) {
      beam.sfxTimer = 0.28;
      this.audio.play('magic');
    }

    // Continuous piercing beam damage tick
    beam.tickTimer -= dt;
    if (beam.tickTimer <= 0) {
      beam.tickTimer = 0.15;
      const halfW = beam.width * 0.5;
      for (const e of this.world.enemies) {
        if (e.dead) continue;
        const d = this._distPointToSegment(e.x, e.y, p.x, p.y, beam.endX, beam.endY);
        if (d <= halfW + e.radius) {
          this._damageEnemy(e, beam.tickDamage, 'mag', false, 0, 2);
        }
      }
      for (const camp of this.world.goblinCamps || []) {
        if (camp.destroyed) continue;
        const d = this._distPointToSegment(camp.x, camp.y, p.x, p.y, beam.endX, beam.endY);
        if (d <= halfW + 22) {
          this._damageGoblinCamp(camp, beam.tickDamage);
        }
      }
      this.camera.shake = Math.max(this.camera.shake, 1.8);
    }
  }

  _meleeHitCheck(ox, oy, angle, range, arc, baseDamage, dmgType, isBasic = false, knockback = 10, singleTarget = false, maxTargets = Infinity) {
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
        this._damageEnemy(bestTarget, baseDamage, dmgType, isBasic, bonusMagic, knockback, true);
      } else if (bestKind === 'camp') {
        this._damageGoblinCamp(bestTarget, baseDamage + bonusMagic);
      }
      return;
    }

    const hits = [];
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
      hits.push({ e, dist });
    }
    if (Number.isFinite(maxTargets) && hits.length > maxTargets) {
      hits.sort((a, b) => a.dist - b.dist);
      hits.length = maxTargets;
    }
    for (const h of hits) {
      this._damageEnemy(h.e, baseDamage, dmgType, isBasic, bonusMagic, knockback, true);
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

  _getUnitCombatStats(unit) {
    if (unit === this.player) {
      return this.derived.totalStats;
    }
    const lv = unit.level || 1;
    const bossBonus = unit.isBoss ? 12 : unit.isElite ? 5 : 0;
    const bossVitBonus = unit.isBoss ? 16 : unit.isElite ? 6 : 0;
    return {
      str: Math.max(3, Math.round((unit.physAtk || 12) * 0.45 + lv * 0.35 + bossBonus)),
      dex: Math.max(3, Math.round((unit.accuracy || 20) * 0.35)),
      agi: Math.max(3, Math.round((unit.evasion || 12) * 0.45)),
      vit: Math.max(1, Math.round((unit.defense || 2) * 0.8 + lv * 0.45 + bossVitBonus))
    };
  }

  _releaseGrapple() {
    const p = this.player;
    if (!p || !p.grappleState) return;
    const target = this.world?.enemies?.find((e) => e.uid === p.grappleState.targetUid);
    if (target) target.grappleLocked = false;
    p.grappleState = null;
  }

  _updateGrapple(dt) {
    const p = this.player;
    const gr = p.grappleState;
    if (!gr) return;

    const target = this.world.enemies.find((e) => e.uid === gr.targetUid && !e.dead);
    if (!target) {
      this._releaseGrapple();
      this.onHudDirty?.();
      return;
    }

    // Track max duration (and drain MP only if mpPerSec > 0)
    if (gr.mpPerSec > 0) {
      p.mp -= gr.mpPerSec * dt;
      if (p.mp <= 0) {
        p.mp = 0;
        this._releaseGrapple();
        this.addFloatingText(p.x, p.y - 22, 'MP 소진 (겨루기 해제)', '#a855f7');
        this.onHudDirty?.();
        return;
      }
    }
    gr.elapsed += dt;
    if (gr.elapsed >= gr.maxDuration) {
      this._releaseGrapple();
      this.onHudDirty?.();
      return;
    }

    // Keep target locked close in front of player
    target.grappleLocked = true;
    const ang = Math.atan2(target.y - p.y, target.x - p.x);
    p.facingAngle = ang;
    p.facingX = Math.cos(ang) >= 0 ? 1 : -1;
    const dist = Math.hypot(target.x - p.x, target.y - p.y);
    const holdDist = p.radius + target.radius + 10;
    if (dist > holdDist + 4) {
      this._moveEntity(target, -Math.cos(ang) * 140 * dt, -Math.sin(ang) * 140 * dt);
    }

    // Periodic escape roll: User STR vs Target (STR + DEX + AGI)
    gr.escapeTimer -= dt;
    if (gr.escapeTimer <= 0) {
      gr.escapeTimer = 0.5;
      const myStr = this._getUnitCombatStats(p).str;
      const tStats = this._getUnitCombatStats(target);
      const resistPower = tStats.str + tStats.dex + tStats.agi;
      const escapeChance = Math.max(0.05, Math.min(0.68, 0.24 * (resistPower / Math.max(10, myStr))));
      if (Math.random() < escapeChance) {
        this._releaseGrapple();
        this.audio.play('dodge');
        this.addFloatingText(target.x, target.y - 24, '💨 겨루기 탈출!', '#fb923c');
        this._moveEntity(target, Math.cos(ang) * 20, Math.sin(ang) * 20);
        this.onHudDirty?.();
        return;
      }
    }

    // Periodic crushing damage while grappled (guaranteed hit while held!)
    gr.tickTimer -= dt;
    if (gr.tickTimer <= 0) {
      gr.tickTimer = 0.4;
      const dmg = computeMitigatedDamage(gr.tickDamage, 'phys', target, this.derived);
      const finalDmg = Math.max(1, Math.round(dmg));
      target.hp -= finalDmg;
      target.hitFlash = 0.12;
      this.audio.play('hit');
      this.camera.shake = Math.max(this.camera.shake, 2.2);
      this.addFloatingText(target.x + (Math.random() - 0.5) * 12, target.y - target.radius - 6, `${finalDmg}`, '#fb923c');
      for (let i = 0; i < 4; i++) this.spawnParticle(target.x, target.y, '#facc15', 3, 0.25);
      if (target.hp <= 0) {
        this._releaseGrapple();
        this._onEnemyKilled(target);
        this.onHudDirty?.();
      }
    }
  }

  _damageEnemy(e, rawDamage, dmgType, isBasic = false, bonusMagic = 0, knockback = 8, isMelee = false) {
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

    // Roll Critical Hit first so 3-tier 치명적 일격 (fatal_precision) bonus sharpness applies on crit!
    const execLv = this.derived.executionerLv || 0;
    const targetHpRatio = e.maxHp > 0 ? e.hp / e.maxHp : 1;
    let effCritChance = this.derived.critChance || 0;
    if (execLv > 0 && targetHpRatio <= 0.5) {
      effCritChance += 25 + (execLv - 1) * 8;
    }
    const isCrit = Math.random() * 100 < Math.min(100, effCritChance);

    if (dmgType === 'phys') {
      const attackerPen = (isCrit && this.derived.critSharpnessBonus > 0)
        ? { ...this.derived, sharpness: (this.derived.sharpness || 0) + this.derived.critSharpnessBonus }
        : this.derived;
      dmg = computeMitigatedDamage(dmg, 'phys', e, attackerPen);
    } else {
      dmg = computeMitigatedDamage(dmg, 'mag', e, null);
    }

    if (isCrit) {
      dmg *= this.derived.critMult;
      if (execLv > 0 && targetHpRatio <= 0.5) {
        const missingRatio = Math.max(0, 1 - targetHpRatio);
        dmg *= 1 + Math.min(0.40, missingRatio * (0.40 + (execLv - 1) * 0.08));
      }
    }
    if (this.player.buffs.riposte > 0) this.player.buffs.riposte = 0;

    let finalDmg = Math.max(1, Math.round(dmg));
    if (bonusMagic > 0) finalDmg += Math.max(1, Math.round(computeMitigatedDamage(bonusMagic, 'mag', e, null)));

    e.hp -= finalDmg;
    e.hitFlash = 0.14;
    this.audio.play(isCrit ? 'crit' : 'hit');
    this.addFloatingText(
      e.x + (Math.random() - 0.5) * 14,
      e.y - e.radius - 6,
      isCrit ? `${finalDmg}!` : `${finalDmg}`,
      isCrit ? '#facc15' : dmgType === 'mag' ? '#c084fc' : '#ffffff'
    );

    // Knockback is disabled by default on all attacks!
    // ONLY triggers on basic melee & melee attack skills when the player has learned the 4th-tier Passive Knockback skill:
    // Formula: [Attacker STR - Target (STR + VIT)] -> pushback distance!
    const p = this.player;
    const ang = Math.atan2(e.y - p.y, e.x - p.x);
    let totalKb = 0;

    if (isMelee) {
      const kbLv = (p.skillLevels && p.skillLevels.knockback_passive) || (p.learnedSkills.includes('knockback_passive') ? 1 : 0);
      if (kbLv > 0) {
        const myStr = this._getUnitCombatStats(p).str;
        const tStats = this._getUnitCombatStats(e);
        const strDiff = myStr - (tStats.str + tStats.vit);
        if (strDiff > 0) {
          const rawExtra = Math.min(140, strDiff * (3.2 + (kbLv - 1) * 0.8));
          totalKb = e.isBoss ? rawExtra * 0.35 : rawExtra;
          if (totalKb >= 22) {
            this.addFloatingText(e.x, e.y - e.radius - 20, '💨 넉백!', '#38bdf8');
            for (let k = 0; k < 6; k++) this.spawnParticle(e.x, e.y, '#cbd5e1', 3.5, 0.3);
          }
        }
      }
    }

    if (totalKb > 0) {
      let rem = totalKb;
      while (rem > 0.5) {
        const step = Math.min(10, rem);
        if (!this._moveEntity(e, Math.cos(ang) * step, Math.sin(ang) * step)) break;
        rem -= step;
      }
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

    // Gradual EXP scaling based on player level vs monster level:
    // Diff <= 0 -> 100%, Diff 1..9 -> -10% per level diff, Diff >= 10 -> always 1 EXP!
    const monLv = e.level || 1;
    const levelDiff = this.player.level - monLv;
    const rawExp = e.exp * (1 + (this.perkBonus.stageExpPct || 0));
    let expGain;
    if (levelDiff <= 0) {
      expGain = Math.max(1, Math.round(rawExp));
    } else if (levelDiff >= 10) {
      expGain = 1;
    } else {
      expGain = Math.max(1, Math.round(rawExp * ((10 - levelDiff) / 10)));
    }

    const [gMin, gMax] = e.gold;
    const rawGold = gMin + Math.floor(Math.random() * (gMax - gMin + 1));
    const goldGain = Math.round(rawGold * (1 + (this.perkBonus.goldGainPct || 0)));

    this.player.gold += goldGain;
    this._gainStageExp(expGain);
    this.addFloatingText(
      e.x,
      e.y - 24,
      `+${expGain} EXP  +${goldGain}G`,
      levelDiff >= 10 ? '#cbd5e1' : '#fde047'
    );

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
      this._handleBossDefeated(e, true);
    } else {
      this._checkStageClearCondition();
    }
    this.onHudDirty?.();
  }

  _countRemainingStage1Goblins() {
    if (!this.world || !this.world.enemies) return 0;
    let cnt = 0;
    for (const e of this.world.enemies) {
      if (!e.dead) cnt++;
    }
    return cnt;
  }

  _handleBossDefeated(boss, killedByPlayer = true) {
    if (!this.world || this.world.bossDefeated) return;
    this.world.bossDefeated = true;

    if (boss.typeId === 'goblin_king') {
      this.world.bossAscensionDone = false;
      this.bossAscensions.push({
        sprite: boss.sprite,
        x: boss.x,
        y: boss.y,
        startY: boss.y,
        timer: 3.4,
        maxTimer: 3.4,
        swayPhase: 0
      });
      this.audio.play('levelUp');
      this.onToast?.(
        killedByPlayer
          ? '👑 고블린 킹을 처치했습니다! 고블린 킹의 영혼이 승천하고 있습니다...'
          : '👑 고블린 킹이 쓰러졌습니다! 고블린 킹의 영혼이 승천하고 있습니다...'
      );
    } else {
      this.world.bossAscensionDone = true;
      this._checkStageClearCondition();
    }
    this.onHudDirty?.();
  }

  _updateBossAscensions(dt) {
    if (!this.bossAscensions || this.bossAscensions.length === 0) return;
    for (let i = this.bossAscensions.length - 1; i >= 0; i--) {
      const a = this.bossAscensions[i];
      a.timer -= dt;
      a.y -= 34 * dt;
      a.swayPhase += dt * 3.5;
      if (Math.random() < 0.45) {
        this.spawnParticle(
          a.x + (Math.random() - 0.5) * 32,
          a.y + (Math.random() - 0.5) * 24,
          Math.random() < 0.5 ? '#fde047' : '#cbd5e1',
          3,
          0.55
        );
      }
      if (a.timer <= 0) {
        this.bossAscensions.splice(i, 1);
        if (this.world) {
          this.world.bossAscensionDone = true;
          if (this.stage.mapType === 'open_kingdom') {
            const rem = this._countRemainingStage1Goblins();
            if (rem > 0) {
              this.onToast?.(`✨ 고블린 킹의 영혼이 승천했습니다! 남은 고블린 ${rem}마리를 모두 토벌하면 스테이지가 클리어됩니다!`);
            }
          }
          this._checkStageClearCondition();
          this.onHudDirty?.();
        }
      }
    }
  }

  _checkStageClearCondition() {
    if (!this.active || !this.world || !this.world.bossDefeated || !this.world.bossAscensionDone) return;
    if (this.stage.mapType === 'open_kingdom') {
      // Stage 1 requires BOTH Goblin King spirit ascension AND all goblins defeated!
      if (this._countRemainingStage1Goblins() > 0) return;
    }
    this.active = false;
    this.audio.play('victory');
    this.onStageVictory?.({
      stage: this.stage,
      playerLevel: this.player.level,
      kills: this.player.kills,
      elapsedTime: Math.round(this.elapsedTime)
    });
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
      // Do NOT heal HP on level-up (only optional Sage perk applies if invested)
      if ((this.perkBonus.levelUpHealPct || 0) > 0) {
        const perkHeal = this.perkBonus.levelUpHealPct;
        p.hp = Math.min(p.maxHp, p.hp + Math.round(p.maxHp * perkHeal));
        p.mp = Math.min(p.maxMp, p.mp + Math.round(p.maxMp * perkHeal));
      }
      this.audio.play('levelUp');
      this.addFloatingText(p.x, p.y - 30, `LEVEL UP! (카드 +1)`, '#facc15');
      this.onToast?.(`✨ 레벨 ${p.level} 달성! 캐릭터 창의 [레벨업]을 눌러 카드를 선택하세요.`);
      for (let i = 0; i < 18; i++) this.spawnParticle(p.x, p.y, '#facc15', 4, 0.65);
    }
  }

  _applyPlayerDebuff(kind, baseDuration, dps = 0) {
    const p = this.player;
    if (!p) return;
    if (!p.debuffs) p.debuffs = { slowTimer: 0, poisonTimer: 0, poisonDps: 0, poisonAccum: 0 };
    const resist = Math.max(0, Math.min(0.85, this.derived?.debuffResist || 0));
    const dur = Math.max(0.25, baseDuration * (1 - resist));
    if (kind === 'slow') {
      p.debuffs.slowTimer = Math.max(p.debuffs.slowTimer || 0, dur);
      this.addFloatingText(p.x, p.y - 34, resist >= 0.25 ? '❄️ 둔화(경감)' : '❄️ 둔화!', '#67e8f9');
    } else if (kind === 'poison') {
      p.debuffs.poisonTimer = Math.max(p.debuffs.poisonTimer || 0, dur);
      p.debuffs.poisonDps = Math.max(p.debuffs.poisonDps || 0, dps);
      this.addFloatingText(p.x, p.y - 34, resist >= 0.25 ? '🧪 중독(경감)' : '🧪 중독!', '#84cc16');
    }
  }

  _damagePlayer(rawDamage, dmgType = 'phys', enemyAccuracy = 20, sourcePos = null, sourceDebuff = null, bypassHitInvuln = false) {
    const p = this.player;
    if (p.dodgeTimer > 0) return;
    if (!bypassHitInvuln && p.invulnTimer > 0) return;

    const hitChance = computeHitChance(enemyAccuracy, this.derived.evasion);
    if (Math.random() * 100 >= hitChance) {
      const parryLv = (p.skillLevels && p.skillLevels.parry_passive) || (p.learnedSkills.includes('parry_passive') ? 1 : 0);
      const riposteLv = (p.skillLevels && p.skillLevels.riposte_passive) || (p.learnedSkills.includes('riposte_passive') ? 1 : 0);
      const windWalkerLv = (p.skillLevels && p.skillLevels.wind_walker) || (p.learnedSkills.includes('wind_walker') ? 1 : 0);
      if (this.perkBonus.counterPhysPct > 0) p.buffs.counterAtk = 3.0;
      if (riposteLv > 0) p.buffs.riposte = 3.0;
      if (windWalkerLv > 0) p.buffs.windHaste = 3.0;

      if (parryLv > 0) {
        // 2단계 패시브 패링 성공: 순수 회피 방어 (반격 피해 없음)
        this.audio.play('crit');
        this.addFloatingText(p.x, p.y - 22, riposteLv > 0 ? '🤺 패링! ⚡응수!' : '🤺 패링!', '#facc15');
        for (let i = 0; i < 8; i++) this.spawnParticle(p.x, p.y, i % 2 === 0 ? '#facc15' : '#38bdf8', 3.2, 0.32);
      } else if (p.buffs.deflectStance > 0) {
        // 1단계 흘리기 태세 회피 성공: 주변 적에게 역습!
        this.audio.play('hit');
        this.addFloatingText(p.x, p.y - 22, riposteLv > 0 ? '🔰 흘리기 역습! ⚡응수!' : '🔰 흘리기 역습!', '#4ade80');
        for (let i = 0; i < 8; i++) this.spawnParticle(p.x, p.y, '#4ade80', 3, 0.3);
        const defLv = (p.skillLevels && p.skillLevels.deflect_stance) || 1;
        const counterDmg = Math.max(2, Math.round(this.derived.physAtk * (0.45 + (defLv - 1) * 0.15)));
        for (const en of this.world.enemies) {
          if (!en.dead && Math.hypot(en.x - p.x, en.y - p.y) <= 2.0 * PIXELS_PER_METER + en.radius) {
            this._damageEnemy(en, counterDmg, 'phys', false, 0, 10, true);
          }
        }
      } else {
        this.audio.play('miss');
        this.addFloatingText(p.x, p.y - 20, riposteLv > 0 ? '회피! ⚡응수!' : '회피!', '#38bdf8');
      }
      return;
    }

    let dmg = computeMitigatedDamage(rawDamage, dmgType, this.derived, null);
    dmg *= 1 - (this.perkBonus.damageTakenReduction || 0);

    // Directional Active Guard barrier:
    // Only mitigates attacks coming within the front barrier arc (~±45°).
    // Fast/flanking enemies out-maneuver the slow-turning barrier and hit unguarded!
    let guardedBy = 0;
    if (p.buffs.guardBlock > 0) {
      let inGuardArc = true;
      if (sourcePos && Math.hypot(sourcePos.x - p.x, sourcePos.y - p.y) > 4) {
        const atkAng = Math.atan2(sourcePos.y - p.y, sourcePos.x - p.x);
        let diff = atkAng - (p.buffs.guardAngle || 0);
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        inGuardArc = Math.abs(diff) <= 0.80;
      }
      if (inGuardArc) {
        const guardLv = (p.skillLevels && p.skillLevels.guard_block) || 1;
        guardedBy = Math.round((this.derived.totalStats.str + this.derived.totalStats.vit) * (0.45 + (guardLv - 1) * 0.08));
        dmg -= guardedBy;
        for (let i = 0; i < 8; i++) this.spawnParticle(p.x + Math.cos(p.buffs.guardAngle) * 18, p.y + Math.sin(p.buffs.guardAngle) * 18, '#38bdf8', 3, 0.35);
        if (dmg <= 0) {
          p.invulnTimer = 0.22;
          this.audio.play('perk');
          this.addFloatingText(p.x, p.y - 22, '완벽 가드!', '#38bdf8');
          return;
        }
      }
    }

    dmg = Math.max(1, Math.round(dmg));

    p.hp -= dmg;
    p.hitFlash = 0.18;
    p.invulnTimer = 0.28;
    if (sourceDebuff && p.hp > 0) {
      this._applyPlayerDebuff(sourceDebuff.kind, sourceDebuff.duration, sourceDebuff.dps || 0);
    }
    this.camera.shake = guardedBy > 0 ? 3 : 6;
    this.audio.play(guardedBy > 0 ? 'perk' : 'hurt');
    this.addFloatingText(p.x, p.y - 20, guardedBy > 0 ? `가드 -${dmg}` : `-${dmg}`, guardedBy > 0 ? '#60a5fa' : '#ef4444');

    if (p.hp <= 0) {
      // 4단계 강인함 패시브: 불굴의 생명 (치명상 1회 생존 + 디버프 정화, 60초 쿨타임)
      if ((this.derived.undyingLv || 0) > 0 && (p.buffs.undyingCd || 0) <= 0) {
        p.hp = Math.max(1, Math.round(p.maxHp * 0.35));
        p.buffs.undyingCd = 60;
        p.invulnTimer = 1.2;
        if (p.debuffs) {
          p.debuffs.slowTimer = 0;
          p.debuffs.poisonTimer = 0;
        }
        this.audio.play('perk');
        this.addFloatingText(p.x, p.y - 26, '🔥 불굴의 생명!', '#fbbf24');
        for (let i = 0; i < 16; i++) this.spawnParticle(p.x, p.y, '#f97316', 4, 0.5);
        return;
      }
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
      if (e.basicAttackCd > 0) e.basicAttackCd -= dt;
      if (e.specialTimer > 0) e.specialTimer -= dt;
      if (e.thrustAnim) {
        e.thrustAnim.timer -= dt;
        if (e.thrustAnim.timer <= 0) e.thrustAnim = null;
      }

      // If held in player's Grapple, enemy is completely suppressed (cannot move or attack)!
      if (e.grappleLocked) {
        if (!p.grappleState || p.grappleState.targetUid !== e.uid) {
          e.grappleLocked = false;
        } else {
          continue;
        }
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
          this._damagePlayer(da.damage, 'phys', e.accuracy, { x: e.x, y: e.y });
        }
        for (const ally of this.world.allies || []) {
          if (!ally.dead && !da.hitAllies.has(ally.uid) && Math.hypot(ally.x - e.x, ally.y - e.y) <= e.radius + ally.radius + 8) {
            da.hitAllies.add(ally.uid);
            const admg = Math.max(1, Math.round(computeMitigatedDamage(da.damage, 'phys', ally, null)));
            ally.hp -= admg;
            ally.hitFlash = 0.14;
            if (ally.hp <= 0) ally.dead = true;
          }
        }
        // Opportunistic basic dagger attack EVEN DURING dash if a target passes within melee reach!
        this._tryAssassinBasicAttack(e, p, distPlayer, true);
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
            this._damagePlayer(tg.damage, tg.dmgType, e.accuracy + 6, { x: e.x, y: e.y });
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
              const eText = `${e.typeId || ''} ${e.name || ''}`;
              const debuff = /slime|spider|toad|hydra|독|슬라임|거미|두꺼비|히드라/i.test(eText)
                ? { kind: 'poison', duration: 3.6, dps: Math.max(2, Math.round(e.level * 0.35 + 2)) }
                : /frost|ice|snow|서리|얼음|빙결/i.test(eText)
                  ? { kind: 'slow', duration: 3.0 }
                  : null;
              this._damagePlayer(aw.damage, aw.dmgType, e.accuracy, { x: e.x, y: e.y }, debuff);
            }
            // Also hit allied guards inside strike zone
            for (const ally of this.world.allies || []) {
              if (!ally.dead && Math.hypot(ally.x - aw.x, ally.y - aw.y) <= aw.radius + ally.radius) {
                const admg = Math.max(1, Math.round(computeMitigatedDamage(aw.damage, aw.dmgType || 'phys', ally, null)));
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

      // If in Pioneer Camp Expansion Mode and no nearby combatant, march cleanly along A* waypoints to the construction site!
      if (!combatTarget && e.expandSiteId) {
        const site = (this.world.pendingCampSites || []).find((s) => s.id === e.expandSiteId);
        if (!site) {
          e.expandSiteId = null;
          e._expandWaypoints = null;
        } else {
          const dSite = Math.hypot(site.x - e.x, site.y - e.y);
          const marchSpd = e.speed * (e.slowTimer > 0 ? 0.5 : 0.94);

          if (dSite > 56) {
            // Recompute A* path if waypoints missing or goblin got snagged on obstacles
            e._stuckTimer = (e._stuckTimer || 0) + dt;
            if (e._stuckTimer >= 0.65) {
              const moved = Math.hypot(e.x - (e._lastTrackX ?? e.x), e.y - (e._lastTrackY ?? e.y));
              e._lastTrackX = e.x;
              e._lastTrackY = e.y;
              e._stuckTimer = 0;
              if (moved < 10 || !e._expandWaypoints || e._expandWaypoints.length === 0) {
                e._expandWaypoints = this._findLongTilePath(e.x, e.y, site.x, site.y);
              }
            }

            if (this._hasWideClearLine(e.x, e.y, site.x, site.y, 8)) {
              this._steerTowards(e, site.x, site.y, marchSpd, dt);
            } else {
              if (!e._expandWaypoints || e._expandWaypoints.length === 0) {
                e._expandWaypoints = this._findLongTilePath(e.x, e.y, site.x, site.y);
              }
              if (e._expandWaypoints && e._expandWaypoints.length > 0) {
                // Smoothly skip ahead if a further waypoint has wide clear LOS
                while (e._expandWaypoints.length > 1) {
                  const wp0 = e._expandWaypoints[0];
                  const wp1 = e._expandWaypoints[1];
                  if (Math.hypot(wp0.x - e.x, wp0.y - e.y) < 22 || this._hasWideClearLine(e.x, e.y, wp1.x, wp1.y, 8)) {
                    e._expandWaypoints.shift();
                  } else {
                    break;
                  }
                }
                const wp = e._expandWaypoints[0];
                this._steerTowards(e, wp.x, wp.y, marchSpd, dt);
              } else {
                this._steerTowards(e, site.x, site.y, marchSpd, dt);
              }
            }
          } else {
            // Arrived at construction site: hold perimeter & occupy for 10 seconds!
            const slotIdx = (e.uid.charCodeAt(e.uid.length - 1) || 0) % 6;
            const guardAng = (Math.PI * 2 * slotIdx) / 6 + this.elapsedTime * 0.25;
            const holdX = site.x + Math.cos(guardAng) * 34;
            const holdY = site.y + Math.sin(guardAng) * 34;
            if (Math.hypot(holdX - e.x, holdY - e.y) > 10) {
              this._steerTowards(e, holdX, holdY, marchSpd * 0.55, dt);
            }
          }
          continue;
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
        } else if (e.ai === 'boss_ring_barrage') {
          e.specialTimer = 4.2;
          if (Math.random() < 0.5) {
            for (let k = 0; k < 12; k++) {
              const a = (Math.PI * 2 * k) / 12 + angle;
              this.projectiles.push({
                fromPlayer: false, x: e.x, y: e.y, vx: Math.cos(a) * 245, vy: Math.sin(a) * 245,
                radius: 7, damage: Math.round(e.magAtk * 1.15), damageType: 'mag', accuracy: e.accuracy, color: e.projectileColor, life: 1.75
              });
            }
          } else {
            e.telegraph = { x: p.x, y: p.y, radius: 88, timer: 0.95, maxTimer: 0.95, damage: Math.round(e.magAtk * 1.45), dmgType: 'mag' };
          }
          continue;
        } else if (e.ai === 'boss_triple_slam') {
          e.specialTimer = 4.1;
          if (Math.random() < 0.55) {
            e.telegraph = { x: e.x, y: e.y, radius: 126, timer: 1.0, maxTimer: 1.0, damage: Math.round(e.physAtk * 1.55), dmgType: 'phys' };
          } else {
            for (let k = -2; k <= 2; k++) {
              const a = angle + k * 0.22;
              this.projectiles.push({
                fromPlayer: false, x: e.x, y: e.y, vx: Math.cos(a) * 275, vy: Math.sin(a) * 275,
                radius: 7, damage: Math.round(e.physAtk * 1.05), damageType: 'phys', accuracy: e.accuracy, color: e.projectileColor, life: 1.5
              });
            }
          }
          continue;
        } else if (e.ai === 'boss_dash_nova') {
          e.specialTimer = 4.0;
          if (Math.random() < 0.52) {
            const dashDist = Math.min(185, Math.max(105, dist + 30));
            e.attackWindup = {
              kind: 'dash',
              x: e.x, y: e.y,
              endX: e.x + Math.cos(angle) * dashDist,
              endY: e.y + Math.sin(angle) * dashDist,
              angle, dashDist, radius: 28,
              timer: 0.62, maxTimer: 0.62,
              damage: Math.round(e.physAtk * 1.35), dmgType: 'phys'
            };
          } else {
            for (let k = 0; k < 10; k++) {
              const a = (Math.PI * 2 * k) / 10 + angle;
              this.projectiles.push({
                fromPlayer: false, x: e.x, y: e.y, vx: Math.cos(a) * 260, vy: Math.sin(a) * 260,
                radius: 7, damage: Math.round(e.magAtk * 1.15), damageType: 'mag', accuracy: e.accuracy, color: e.projectileColor, life: 1.65
              });
            }
          }
          continue;
        } else if (e.ai === 'boss_void_cataclysm') {
          e.specialTimer = 3.7;
          const roll = Math.random();
          if (roll < 0.36) {
            for (let k = 0; k < 14; k++) {
              const a = (Math.PI * 2 * k) / 14 + this.elapsedTime * 0.6;
              this.projectiles.push({
                fromPlayer: false, x: e.x, y: e.y, vx: Math.cos(a) * 255, vy: Math.sin(a) * 255,
                radius: 7, damage: Math.round(e.magAtk * 1.15), damageType: 'mag', accuracy: e.accuracy, color: e.projectileColor, life: 1.85
              });
            }
          } else if (roll < 0.7) {
            e.telegraph = { x: p.x, y: p.y, radius: 102, timer: 0.92, maxTimer: 0.92, damage: Math.round(Math.max(e.physAtk, e.magAtk) * 1.55), dmgType: 'mag' };
          } else {
            for (let k = -2; k <= 2; k++) {
              const a = angle + k * 0.17;
              this.projectiles.push({
                fromPlayer: false, x: e.x, y: e.y, vx: Math.cos(a) * 300, vy: Math.sin(a) * 300,
                radius: 7, damage: Math.round(e.magAtk * 1.1), damageType: 'mag', accuracy: e.accuracy, color: e.projectileColor, life: 1.55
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

      // --- Special AI: Goblin Assassin (Dash-Slash + Maintain Max Attack Range + Opportunistic Melee Basic Attack!) ---
      if (e.ai === 'assassin_dash') {
        // Opportunistic melee basic attack if any valid target enters close melee range (never walks in just for this!)
        this._tryAssassinBasicAttack(e, p, distPlayer, false);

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
          // Cooldown ready -> move into dash range and start tight, hard-to-react straight-line windup!
          if (dist > dashRange + 6) {
            this._steerTowards(e, combatTarget.x, combatTarget.y, spd, dt);
          } else {
            if (e.stealthed && !e.revealed) {
              e.revealed = true;
              this.addFloatingText(e.x, e.y - 20, '기습!', '#f43f5e');
            }
            const windupDur = 0.28; // Very tight pre-delay — challenging to react to on reflex!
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
            this._damagePlayer(e.physAtk, 'phys', e.accuracy, { x: e.x, y: e.y });
          }
          for (const ally of this.world.allies || []) {
            if (!ally.dead && Math.hypot(ally.x - tipX, ally.y - tipY) <= 22 + ally.radius) {
              const admg = Math.max(1, Math.round(computeMitigatedDamage(e.physAtk, 'phys', ally, null)));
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

  _tryAssassinBasicAttack(e, p, distPlayer, duringDash = false) {
    if ((e.basicAttackCd || 0) > 0) return false;
    const basicRange = 42;
    let target = null;
    let isPlayer = false;
    let bestD = Infinity;

    if (p && p.hp > 0 && distPlayer <= basicRange + p.radius && this._hasClearLine(e.x, e.y, p.x, p.y)) {
      bestD = distPlayer;
      target = p;
      isPlayer = true;
    }
    for (const ally of this.world.allies || []) {
      if (ally.dead) continue;
      const d = Math.hypot(ally.x - e.x, ally.y - e.y);
      if (d <= basicRange + ally.radius && d < bestD && this._hasClearLine(e.x, e.y, ally.x, ally.y)) {
        bestD = d;
        target = ally;
        isPlayer = false;
      }
    }
    if (!target) return false;

    if (e.stealthed && !e.revealed) e.revealed = true;
    e.basicAttackCd = 1.15;
    const ang = Math.atan2(target.y - e.y, target.x - e.x);
    e.facing = Math.cos(ang) >= 0 ? 1 : -1;
    const basicDmg = Math.max(2, Math.round(e.physAtk * 0.65));

    e.thrustAnim = { angle: ang, timer: 0.22, maxTimer: 0.22, length: basicRange };
    if (distPlayer < 480) {
      this.audio.play('swing');
      this.slashes.push({
        x: e.x,
        y: e.y,
        angle: ang,
        range: basicRange,
        arc: Math.PI * 0.55,
        color: '#f43f5e',
        timer: 0.16,
        maxTimer: 0.16
      });
    }

    if (isPlayer) {
      // During dash, allow opportunistic dagger strike to combo cleanly unless player is mid-dodge-roll!
      this._damagePlayer(basicDmg, 'phys', e.accuracy, { x: e.x, y: e.y }, null, duringDash);
    } else {
      const admg = Math.max(1, Math.round(computeMitigatedDamage(basicDmg, 'phys', target, null)));
      target.hp -= admg;
      target.hitFlash = 0.14;
      if (target.hp <= 0) target.dead = true;
    }
    return true;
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
        let bestD = pr.homingRange || 260;
        for (const e of this.world.enemies) {
          if (e.dead || !e.revealed) continue;
          const d = Math.hypot(e.x - pr.x, e.y - pr.y);
          if (d < bestD) { bestD = d; best = e; }
        }
        if (best) {
          const spd = Math.hypot(pr.vx, pr.vy);
          const ang = Math.atan2(best.y - pr.y, best.x - pr.x);
          const turn = pr.homingTurn || 6;
          pr.vx += (Math.cos(ang) * spd - pr.vx) * Math.min(1, dt * turn);
          pr.vy += (Math.sin(ang) * spd - pr.vy) * Math.min(1, dt * turn);
        }
      }

      // 2단계 일렉트릭볼: 직선 비행 중 지근거리 적들에게 작은 전격탄을 주기적으로 발사! (같은 적에게 반복 발사 가능)
      if (pr.shape === 'electric_ball' && pr.fromPlayer) {
        pr.zapTimer -= dt;
        if (pr.zapTimer <= 0) {
          pr.zapTimer = pr.zapInterval || 0.42;
          const nearby = [];
          for (const e of this.world.enemies) {
            if (e.dead || !e.revealed) continue;
            const d = Math.hypot(e.x - pr.x, e.y - pr.y);
            if (d <= (pr.zapRadius || 118) + e.radius) {
              nearby.push({ e, d });
            }
          }
          nearby.sort((a, b) => a.d - b.d);
          const zaps = nearby.slice(0, 2);
          for (const item of zaps) {
            const ang = Math.atan2(item.e.y - pr.y, item.e.x - pr.x);
            const zSpd = 480;
            this.projectiles.push({
              fromPlayer: true,
              shape: 'lightning_bolt',
              x: pr.x,
              y: pr.y,
              vx: Math.cos(ang) * zSpd,
              vy: Math.sin(ang) * zSpd,
              radius: 4,
              damage: pr.subDamage,
              damageType: 'mag',
              homing: true,
              homingTurn: 16,
              homingRange: 200,
              color: '#fef08a',
              life: 0.65
            });
          }
          if (zaps.length > 0) {
            this.spawnParticle(pr.x, pr.y, '#fef08a', 3, 0.2);
          }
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
          else this._damagePlayer(pr.damage, pr.damageType, pr.accuracy || 24, { x: pr.x - pr.vx * 0.05, y: pr.y - pr.vy * 0.05 });
          hit = true;
        }
        if (!hit) {
          for (const ally of this.world.allies || []) {
            if (!ally.dead && Math.hypot(ally.x - pr.x, ally.y - pr.y) <= ally.radius + pr.radius) {
              ally.hp -= Math.max(1, Math.round(computeMitigatedDamage(pr.damage, pr.damageType || 'phys', ally, null)));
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
        this._damagePlayer(pr.damage, pr.damageType, pr.accuracy || 24, { x: pr.x, y: pr.y });
      }
    }
  }

  _updateEffects(dt) {
    for (let i = this.slashes.length - 1; i >= 0; i--) {
      this.slashes[i].timer -= dt;
      if (this.slashes[i].timer <= 0) this.slashes.splice(i, 1);
    }
    for (let i = this.lightningArcs.length - 1; i >= 0; i--) {
      this.lightningArcs[i].timer -= dt;
      if (this.lightningArcs[i].timer <= 0) this.lightningArcs.splice(i, 1);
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
