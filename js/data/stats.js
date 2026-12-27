export const PIXELS_PER_METER = 32; // 1m = 1 tile (32px)
export const STAT_KEYS = ['str', 'dex', 'agi', 'mag', 'vit', 'per'];

export const STAT_META = {
  str: {
    key: 'str',
    name: '힘',
    short: '힘',
    icon: '💪',
    color: '#ef4444',
    desc: '물리 공격력을 높입니다.'
  },
  dex: {
    key: 'dex',
    name: '손놀림',
    short: '손놀림',
    icon: '🎯',
    color: '#f59e0b',
    desc: '공격 속도와 명중력, 치명타를 높입니다.'
  },
  agi: {
    key: 'agi',
    name: '민첩성',
    short: '민첩',
    icon: '💨',
    color: '#22c55e',
    desc: '이동 속도와 회피력을 높입니다.'
  },
  mag: {
    key: 'mag',
    name: '마력',
    short: '마력',
    icon: '🔮',
    color: '#a855f7',
    desc: '마법 공격력과 최대 MP를 높입니다.'
  },
  vit: {
    key: 'vit',
    name: '강인함',
    short: '강인',
    icon: '❤️',
    color: '#ec4899',
    desc: '최대 HP, 기본 방어력, 마을/성채 회복 속도를 높입니다.'
  },
  per: {
    key: 'per',
    name: '주의력',
    short: '주의',
    icon: '👁️',
    color: '#38bdf8',
    desc: '시야 반경(안개 해제), 명중력, 회피력, 은신 포착 능력을 높입니다.'
  }
};

export function createBaseStats() {
  return {
    str: 5,
    dex: 5,
    agi: 5,
    mag: 5,
    vit: 5,
    per: 5
  };
}

export function getStageExpForNextLevel(level) {
  return Math.floor(35 + (level - 1) * 22 + Math.pow(level - 1, 1.45) * 9);
}

export function getAccountExpForNextLevel(accLevel) {
  return Math.floor(100 + (accLevel - 1) * 55 + Math.pow(accLevel - 1, 1.35) * 20);
}

/**
 * Pure Logistic Sigmoid Hit Rate (0% ~ 100% asymptotic, never exact 0% or 100%).
 * Steep change near parity (attackerAcc ≈ defenderEva), smooth diminishing returns at extremes.
 */
export function computeHitChance(attackerAcc, defenderEva) {
  const delta = attackerAcc - defenderEva;
  const pct = 100 / (1 + Math.exp(-(delta + 6) / 12));
  return Math.max(0.01, Math.min(99.99, pct));
}

/**
 * Computes total effective 6 stats + all derived combat/exploration stats
 * from base stats, equipment, stage level, and permanent Soul Power perks.
 */
export function computeDerivedStats(player, perkBonus) {
  const total = { ...player.stats };

  // Add equipment stat bonuses
  let eqPhys = 0;
  let eqMag = 0;
  let eqDef = 0;
  let eqEva = 0;
  let eqHp = 0;
  let eqMp = 0;
  let weaponType = 'sword';
  let weaponReach = 1.5; // meters

  const slots = player.equipment || {};
  for (const slotKey of Object.keys(slots)) {
    const item = slots[slotKey];
    if (!item) continue;
    const enhanceMult = 1 + (item.enhance || 0) * 0.14;
    if (item.physAtk) eqPhys += Math.round(item.physAtk * enhanceMult);
    if (item.magAtk) eqMag += Math.round(item.magAtk * enhanceMult);
    if (item.defense) eqDef += Math.round(item.defense * enhanceMult);
    if (item.evasion) eqEva += Math.round(item.evasion * enhanceMult);
    if (item.hp) eqHp += Math.round(item.hp * enhanceMult);
    if (item.mp) eqMp += Math.round(item.mp * enhanceMult);
    if (item.weaponType) weaponType = item.weaponType;
    if (typeof item.reach === 'number') weaponReach = item.reach;
    if (item.bonuses) {
      for (const k of STAT_KEYS) {
        if (item.bonuses[k]) total[k] += item.bonuses[k];
      }
    }
  }

  // Modest Soul Power Perks: "+1 stat per 10 stage levels"
  const levelTens = Math.floor(player.level / 10);
  if (levelTens > 0) {
    total.str += levelTens * (perkBonus.strPer10 || 0);
    total.vit += levelTens * (perkBonus.vitPer10 || 0);
    total.per += levelTens * (perkBonus.perPer10 || 0);
    total.agi += levelTens * (perkBonus.agiPer10 || 0);
    total.mag += levelTens * (perkBonus.magPer10 || 0);
  }

  // Temporary buff adjustments
  const buffs = player.buffs || {};
  const bonusPer = buffs.hawkEye > 0 ? 6 : 0;
  total.per += bonusPer;

  // Passive skill level helper
  const getPassiveLv = (id) => {
    if (player.skillLevels && player.skillLevels[id] > 0) return player.skillLevels[id];
    if (Array.isArray(player.learnedSkills) && player.learnedSkills.includes(id)) return 1;
    return 0;
  };
  const keenLv = getPassiveLv('keen_edge');
  const auraLv = getPassiveLv('aura_blade');
  const parryLv = getPassiveLv('parry_passive');
  const riposteLv = getPassiveLv('riposte_passive');
  const eagleLv = getPassiveLv('eagle_focus');
  const fleetLv = getPassiveLv('fleet_foot');
  const manaResLv = getPassiveLv('mana_resonance');

  // Derived formulas
  let physAtk = total.str * 1.0 + eqPhys;
  let magAtk = total.mag * 1.2 + eqMag;

  // Keen Edge (2단계 검술 패시브)
  if (keenLv > 0 && weaponType === 'sword') {
    physAtk *= 1 + (0.15 + (keenLv - 1) * 0.08);
  }
  // Riposte (3단계 응수 패시브 버프)
  if (riposteLv > 0 && buffs.riposte > 0) {
    physAtk *= 1 + (0.35 + (riposteLv - 1) * 0.15);
  }
  // Berserker low-HP bonus
  if (perkBonus.lowHpPhysPct > 0 && player.maxHp > 0 && player.hp / player.maxHp <= 0.4) {
    physAtk *= 1 + perkBonus.lowHpPhysPct;
  }
  // Swordmaster counter buff after dodge
  if (buffs.counterAtk > 0 && perkBonus.counterPhysPct > 0) {
    physAtk *= 1 + perkBonus.counterPhysPct;
  }
  // Archmage magic boost
  magAtk *= 1 + (perkBonus.magAtkPct || 0);

  let atkSpeed = 0.85 + total.dex * 0.03 + (perkBonus.atkSpeedPct || 0);
  if (auraLv > 0 && weaponType === 'sword') {
    atkSpeed *= 1 + (0.12 + (auraLv - 1) * 0.06);
  }
  if (buffs.shadowHaste > 0 && perkBonus.dodgeHastePct > 0) {
    atkSpeed *= 1 + perkBonus.dodgeHastePct;
  }
  atkSpeed = Math.min(2.8, atkSpeed);

  // Passive weapon reach bonuses (Aura Blade for Sword, Eagle Focus for Bow)
  if (auraLv > 0 && weaponType === 'sword') {
    weaponReach = Number((weaponReach + 0.5 + (auraLv - 1) * 0.25).toFixed(2));
  }
  if (eagleLv > 0 && weaponType === 'bow') {
    weaponReach = Number((weaponReach + 1.0 + (eagleLv - 1) * 0.5).toFixed(2));
  }

  // Unit Accuracy Rating (명중력) & Evasion Rating (회피력)
  const accuracy = 10 + total.dex * 0.6 + total.per * 1.4 + (perkBonus.accuracyFlat || 0);

  let moveSpeed = (96 + total.agi * 3.4) * (1 + (perkBonus.moveSpeedPct || 0));
  if (fleetLv > 0) {
    moveSpeed *= 1 + (0.08 + (fleetLv - 1) * 0.04);
  }
  if (buffs.killHaste > 0 && perkBonus.killSpeedPct > 0) {
    moveSpeed *= 1 + perkBonus.killSpeedPct;
  }
  if (buffs.smokeStep > 0) {
    moveSpeed *= 1.32;
  }
  moveSpeed = Math.min(290, moveSpeed);

  const parryBonus = parryLv > 0 ? total.dex * (0.8 + (parryLv - 1) * 0.35) : 0;
  const fleetEvade = fleetLv > 0 ? total.agi * (0.5 + (fleetLv - 1) * 0.25) : 0;
  const smokeEvade = buffs.smokeStep > 0 ? 18 : 0;
  const deflectEvade = buffs.deflectStance > 0 ? 12 + total.dex * 1.0 : 0;
  const evasion = 5 + total.agi * 1.2 + total.per * 0.6 + eqEva + parryBonus + fleetEvade + smokeEvade + deflectEvade + (perkBonus.evasionFlat || 0);

  let maxHp = 50 + total.vit * 10 + (player.level - 1) * 5 + eqHp;
  maxHp += total.mag * (perkBonus.magToHpRatio || 0);
  maxHp = Math.round(maxHp * (1 + (perkBonus.maxHpPct || 0)));

  let maxMp = 42 + total.mag * 5.5 + (player.level - 1) * 2 + eqMp;
  maxMp = Math.round(maxMp * (1 + (perkBonus.maxMpPct || 0)));

  let defense = total.vit * 0.48 + eqDef + (perkBonus.defenseFlat || 0);
  if (buffs.guardShout > 0) defense += 10 + total.vit * 0.5;

  const visionRadius = (5.8 + total.per * 0.22) * (1 + (perkBonus.visionPct || 0));
  const stealthDetectRadius = (2.3 + total.per * 0.34) * (1 + (perkBonus.stealthDetectPct || 0));

  let critChance = 5 + total.dex * 0.35 + total.per * 0.25 + (perkBonus.critChanceFlat || 0);
  if (keenLv > 0 && weaponType === 'sword') critChance += 6 + (keenLv - 1) * 3;
  if (eagleLv > 0 && weaponType === 'bow') critChance += total.per * (0.45 + (eagleLv - 1) * 0.2);
  if (buffs.hawkEye > 0) critChance += 15;
  if (riposteLv > 0 && buffs.riposte > 0) critChance = 100;
  critChance = Math.min(100, critChance);

  const critMult = 1.55 + (perkBonus.critMultBonus || 0);
  // Slow outdoor natural MP regen so mana management & village rest matter!
  let mpRegen = (0.55 + total.mag * 0.05) * (1 + (perkBonus.mpRegenPct || 0));
  if (manaResLv > 0) mpRegen *= 1 + (0.30 + (manaResLv - 1) * 0.15);
  const hpRegen = 0.45 + total.vit * 0.05;
  const safeHealPctPerSec = Math.min(0.5, 0.035 + total.vit * 0.008);
  const safeMpPctPerSec = 0.22; // Fast max-MP proportional recovery in Villages & Kingdom!
  const passiveSkillDmgPct = manaResLv > 0 ? 0.12 + (manaResLv - 1) * 0.06 : 0;

  return {
    totalStats: total,
    weaponType,
    weaponReach,
    physAtk: Math.round(physAtk),
    magAtk: Math.round(magAtk),
    atkSpeed: Number(atkSpeed.toFixed(2)),
    accuracy: Number(accuracy.toFixed(1)),
    moveSpeed: Math.round(moveSpeed),
    evasion: Number(evasion.toFixed(1)),
    parryChance: Number(parryBonus.toFixed(1)),
    passiveSkillDmgPct,
    maxHp,
    maxMp,
    defense: Math.round(defense),
    visionRadius: Number(visionRadius.toFixed(2)),
    stealthDetectRadius: Number(stealthDetectRadius.toFixed(2)),
    critChance: Number(critChance.toFixed(1)),
    critMult: Number(critMult.toFixed(2)),
    mpRegen,
    hpRegen,
    safeHealPctPerSec,
    safeMpPctPerSec
  };
}
