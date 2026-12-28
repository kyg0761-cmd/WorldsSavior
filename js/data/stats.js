import { getWeaponTemplateById } from './items.js';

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
    desc: '공격 속도와 명중력을 높입니다. (치명타는 급소 포착 패시브로 활성화)'
  },
  agi: {
    key: 'agi',
    name: '민첩성',
    short: '민첩',
    icon: '💨',
    color: '#22c55e',
    desc: '회피력을 높입니다. (이동 속도는 민첩성 계열 스킬/패시브로 증가)'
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
    desc: '강인함 1당 최대 HP +1, 질김(물리 상대방어) +5, 단단함·회복 속도를 높입니다.'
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
 * League of Legends style hyperbolic reduction for 질김 (Toughness Rating):
 * Damage Reduction = toughness / (100 + toughness)
 * Examples: 0 -> 0%, 25 -> 20%, 67 -> 40.1%, 100 -> 50%, 200 -> 66.7%
 */
export function computeToughnessReduction(toughnessRating) {
  const t = Math.max(0, toughnessRating || 0);
  return t / (100 + t);
}

/**
 * Fallout-inspired Absolute (DT) + LoL-style Relative (DR) Defense Mitigation:
 * - Physical:
 *     DT = 단단함(hardness), penetrated 1:1 by 묵직함(heaviness): effDt = max(0, hardness - heaviness)
 *     DR = 질김(toughness), penetrated 1:1 by 예리함(sharpness): effTough = max(0, toughness - sharpness)
 *          reduction = effTough / (100 + effTough)
 * - Magic (no magic penetration for now):
 *     DT = 마법 방어력(magDef)
 *     DR = 마법 저항력(magRes, 0~85%)
 * Formula: max(1, (rawDamage - effDT) * (1 - effDR))
 */
export function computeMitigatedDamage(rawDamage, dmgType, defender = {}, attacker = {}) {
  const def = defender || {};
  const atk = attacker || {};
  if (dmgType === 'mag') {
    const dt = Math.max(0, def.magDef || 0);
    const dr = Math.max(0, Math.min(0.85, def.magRes || 0));
    const magWeak = def.magWeak || 1;
    const afterDt = Math.max(0, rawDamage * magWeak - dt);
    return Math.max(1, afterDt * (1 - dr));
  }

  const baseDt = Math.max(0, def.hardness ?? def.defense ?? 0);
  let baseTough = Math.max(0, def.toughness ?? 0);
  // Seamless fallback if an older save still stores toughness as a 0..1 fraction
  if (baseTough > 0 && baseTough < 1) {
    baseTough = (baseTough / Math.max(0.05, 1 - baseTough)) * 100;
  }
  const heaviness = Math.max(0, atk.heaviness || 0);
  const sharpness = Math.max(0, atk.sharpness || 0);
  const effDt = Math.max(0, baseDt - heaviness);
  const effTough = Math.max(0, baseTough - sharpness);
  const dr = computeToughnessReduction(effTough);
  const afterDt = Math.max(0, rawDamage - effDt);
  return Math.max(1, afterDt * (1 - dr));
}

/**
 * Computes total effective 6 stats + all derived combat/exploration stats
 * from base stats, equipment, stage level, and permanent Soul Power perks.
 */
export function computeDerivedStats(player, perkBonus) {
  const total = { ...player.stats };

  // 1. Add non-weapon equipment bonuses & per-10-level Soul Power perks FIRST
  //    so weapon mastery ratio is computed cleanly against the player's true stat!
  let eqNonWpnPhys = 0;
  let eqNonWpnMag = 0;
  let eqHardness = 0;
  let eqToughness = 0;
  let eqMagDef = 0;
  let eqMagRes = 0;
  let eqEva = 0;
  let eqHp = 0;
  let eqMp = 0;
  let eqMpRegen = 0;

  const slots = player.equipment || {};
  for (const slotKey of Object.keys(slots)) {
    if (slotKey === 'weapon') continue;
    const item = slots[slotKey];
    if (!item) continue;
    const enhanceMult = 1 + (item.enhance || 0) * 0.14;
    if (item.physAtk) eqNonWpnPhys += item.physAtk * enhanceMult;
    if (item.magAtk) eqNonWpnMag += item.magAtk * enhanceMult;
    if (item.hardness || item.defense) eqHardness += (item.hardness ?? item.defense) * enhanceMult;
    if (item.toughness) eqToughness += item.toughness;
    if (item.magDef) eqMagDef += item.magDef * enhanceMult;
    if (item.magRes) eqMagRes += item.magRes;
    if (item.evasion) eqEva += item.evasion * enhanceMult;
    if (item.hp) eqHp += item.hp * enhanceMult;
    if (item.mp) eqMp += item.mp * enhanceMult;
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

  // 2. Equipped Weapon Mastery Scaling (All weapons require STR!)
  //    - Below reqVal: Attack & ALL other stats on the weapon (sharpness, heaviness, hardness, etc.) scale linearly by (STR / reqVal)
  //    - At/Above reqVal: Weapon hits 100% max power (capped!), excess STR grants 묵직함 (Heaviness / DT Penetration)!
  let weaponType = 'sword';
  let weaponReach = 1.5; // meters
  let weaponReqStat = 'str';
  let weaponReqVal = 10;
  let weaponMasteryRatio = 1.0;
  let heaviness = 0;  // 묵직함 (단단함 1:1 관통)
  let sharpness = 0;  // 예리함 (질김 1:1 관통)
  let wpnPhysAtk = 0;
  let wpnMagAtk = 0;

  const rawWeapon = slots.weapon;
  if (rawWeapon) {
    const tpl = getWeaponTemplateById(rawWeapon.id);
    const wpn = tpl
      ? {
          ...tpl,
          ...rawWeapon,
          reqStat: 'str',
          reqVal: tpl.reqVal,
          sharpness: tpl.sharpness || 0,
          heaviness: tpl.heaviness || 0,
          hardness: tpl.hardness ?? tpl.defense ?? 0
        }
      : rawWeapon;
    const enhanceMult = 1 + (wpn.enhance || 0) * 0.14;
    weaponType = wpn.weaponType || 'sword';
    weaponReach = typeof wpn.reach === 'number' ? wpn.reach : 1.5;
    weaponReqStat = 'str';
    weaponReqVal = Math.max(1, wpn.reqVal || 10);

    const curReqStat = total[weaponReqStat] || 0;
    weaponMasteryRatio = Math.max(0, Math.min(1, curReqStat / weaponReqVal));
    const overflow = Math.max(0, curReqStat - weaponReqVal);

    if (wpn.physAtk) wpnPhysAtk = wpn.physAtk * enhanceMult * weaponMasteryRatio;
    if (wpn.magAtk) wpnMagAtk = wpn.magAtk * enhanceMult * weaponMasteryRatio;
    if (wpn.hardness || wpn.defense) eqHardness += (wpn.hardness ?? wpn.defense) * enhanceMult * weaponMasteryRatio;
    if (wpn.evasion) eqEva += wpn.evasion * enhanceMult * weaponMasteryRatio;
    if (wpn.hp) eqHp += wpn.hp * enhanceMult * weaponMasteryRatio;
    if (wpn.mp) eqMp += wpn.mp * enhanceMult * weaponMasteryRatio;
    if (wpn.mpRegenBonus) eqMpRegen += wpn.mpRegenBonus * enhanceMult * weaponMasteryRatio;
    if (wpn.bonuses) {
      for (const k of STAT_KEYS) {
        if (wpn.bonuses[k]) total[k] += Math.round(wpn.bonuses[k] * weaponMasteryRatio);
      }
    }

    // Weapon penetration stats (Magic has NO penetration for now)
    if (weaponType !== 'staff') {
      if (wpn.heaviness) heaviness += wpn.heaviness * weaponMasteryRatio;
      if (wpn.sharpness) sharpness += wpn.sharpness * weaponMasteryRatio;
      // Excess STR beyond weapon's required STR directly adds 묵직함!
      heaviness += overflow;
    }
  }
  heaviness = Number(heaviness.toFixed(1));
  sharpness = Number(sharpness.toFixed(1));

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
  const windWalkerLv = getPassiveLv('wind_walker');
  const sprintLv = getPassiveLv('sprint_step');
  const smokeLv = getPassiveLv('smoke_step');
  const manaResLv = getPassiveLv('mana_resonance');
  const vitalEyeLv = getPassiveLv('vital_eye');
  const weakFocusLv = getPassiveLv('weakpoint_focus');
  const fatalPrecLv = getPassiveLv('fatal_precision');
  const execEdgeLv = getPassiveLv('executioner_edge');
  const ironConstLv = getPassiveLv('iron_constitution');
  const vitalRegenLv = getPassiveLv('vital_regen');
  const giantBloodLv = getPassiveLv('giant_blood');
  const undyingLv = getPassiveLv('undying_body');

  const isSwordLike = weaponType === 'sword' || weaponType === 'greatsword';

  // Derived Attack Power (Strictly capped by weapon's Max Attack at reqVal!)
  let physAtk = weaponType === 'staff'
    ? Math.max(1, total.str * 0.5 + eqNonWpnPhys)
    : (rawWeapon ? wpnPhysAtk + eqNonWpnPhys : total.str * 1.0 + eqNonWpnPhys);

  let magAtk = weaponType === 'staff'
    ? (wpnMagAtk + eqNonWpnMag)
    : (total.mag * 0.8 + eqNonWpnMag);

  // Keen Edge (2단계 검술 패시브 — 한손검 & 양손검 모두 적용)
  if (keenLv > 0 && isSwordLike) {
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
  if (auraLv > 0 && isSwordLike) {
    atkSpeed *= 1 + (0.12 + (auraLv - 1) * 0.06);
  }
  if (buffs.shadowHaste > 0 && perkBonus.dodgeHastePct > 0) {
    atkSpeed *= 1 + perkBonus.dodgeHastePct;
  }
  atkSpeed = Math.min(2.8, atkSpeed);

  // Passive weapon reach bonuses (Aura Blade for Sword/Greatsword, Eagle Focus for Bow)
  if (auraLv > 0 && isSwordLike) {
    weaponReach = Number((weaponReach + 0.5 + (auraLv - 1) * 0.25).toFixed(2));
  }
  if (eagleLv > 0 && weaponType === 'bow') {
    weaponReach = Number((weaponReach + 1.0 + (eagleLv - 1) * 0.5).toFixed(2));
  }

  // Unit Accuracy Rating (명중력) & Evasion Rating (회피력)
  const accuracy = 10 + total.dex * 0.6 + total.per * 1.4 + (perkBonus.accuracyFlat || 0);

  // Base movement speed no longer scales from AGI directly;
  // Agility-tree skills & passives (질주, 가벼운 발놀림, 연막 스텝, 질풍 보법) grant AGI-scaled speed!
  let moveSpeed = 113 * (1 + (perkBonus.moveSpeedPct || 0));
  if (fleetLv > 0) {
    moveSpeed *= 1 + (0.08 + (fleetLv - 1) * 0.04) + total.agi * (0.006 + (fleetLv - 1) * 0.002);
  }
  if (windWalkerLv > 0) {
    moveSpeed *= 1 + (0.12 + (windWalkerLv - 1) * 0.05) + total.agi * (0.008 + (windWalkerLv - 1) * 0.0025);
  }
  if (buffs.sprintStep > 0) {
    moveSpeed *= 1 + (0.18 + (Math.max(1, sprintLv) - 1) * 0.04) + total.agi * 0.008;
  }
  if (buffs.smokeStep > 0) {
    moveSpeed *= 1 + (0.24 + (Math.max(1, smokeLv) - 1) * 0.05) + total.agi * 0.009;
  }
  if (buffs.windHaste > 0 && windWalkerLv > 0) {
    moveSpeed *= 1.15;
  }
  if (buffs.killHaste > 0 && perkBonus.killSpeedPct > 0) {
    moveSpeed *= 1 + perkBonus.killSpeedPct;
  }
  moveSpeed = Math.min(290, moveSpeed);

  const parryBonus = parryLv > 0 ? total.dex * (0.8 + (parryLv - 1) * 0.35) : 0;
  const fleetEvade = fleetLv > 0 ? total.agi * (0.5 + (fleetLv - 1) * 0.25) : 0;
  const smokeEvade = buffs.smokeStep > 0 ? 18 + total.agi * 0.5 : 0;
  const deflectEvade = buffs.deflectStance > 0 ? 12 + total.dex * 1.0 : 0;
  const evasion = 5 + total.agi * 1.2 + total.per * 0.6 + eqEva + parryBonus + fleetEvade + smokeEvade + deflectEvade + (perkBonus.evasionFlat || 0);

  // HP represents physical body size (Adult human baseline = 100 HP at VIT 5).
  // Leveling up does NOT grant HP; each +1 강인함(VIT) grants +1 HP and +5 질김!
  // Vitality skill tree (강철 체질 / 거인의 혈통) unlocks additional VIT-scaled Max HP!
  let maxHp = 95 + total.vit + Math.round(eqHp);
  if (ironConstLv > 0) {
    maxHp += Math.round(total.vit * (2.5 + (ironConstLv - 1) * 1.0));
  }
  if (giantBloodLv > 0) {
    maxHp += Math.round(total.vit * (2.0 + (giantBloodLv - 1) * 1.0));
  }
  maxHp += total.mag * (perkBonus.magToHpRatio || 0);
  const giantHpMult = giantBloodLv > 0 ? 0.20 + (giantBloodLv - 1) * 0.08 : 0;
  maxHp = Math.round(maxHp * (1 + (perkBonus.maxHpPct || 0) + giantHpMult));

  let maxMp = 42 + total.mag * 5.5 + (player.level - 1) * 2 + Math.round(eqMp);
  maxMp = Math.round(maxMp * (1 + (perkBonus.maxMpPct || 0)));

  // 4-Stat Defense System:
  // - 단단함 (hardness): Physical DT (flat reduction)
  // - 질김 (toughness): Physical DR rating -> reduction = toughness / (100 + toughness)
  //   (VIT 5 -> toughness 25 -> 20.0% reduction, matching living human flesh!)
  // - 마법 방어력 (magDef): Magic DT (flat reduction)
  // - 마법 저항력 (magRes): Magic DR (% reduction)
  let hardness = total.vit * 0.25 + eqHardness + (perkBonus.defenseFlat || 0);
  if (buffs.guardShout > 0) hardness += 10 + total.vit * 0.5;
  const undyingTough = undyingLv > 0 ? total.vit * (2.0 + (undyingLv - 1) * 0.8) : 0;
  const toughness = Math.round(total.vit * 5 + eqToughness + undyingTough);
  const toughnessPct = computeToughnessReduction(toughness);
  const magDef = total.mag * 0.25 + total.vit * 0.1 + eqMagDef;
  const magRes = Math.min(0.45, 0.04 + total.mag * 0.007 + eqMagRes);

  // Debuff Resistance (디버프 지속시간 및 독 피해 경감, 강인함 + 강철 체질 + 정화의 포효)
  let debuffResist = 0;
  if (ironConstLv > 0) {
    debuffResist += 0.15 + (ironConstLv - 1) * 0.06 + total.vit * 0.008;
  }
  if (buffs.purifyVigor > 0) {
    debuffResist += 0.40;
  }
  debuffResist = Math.min(0.85, debuffResist);

  const visionRadius = (5.8 + total.per * 0.22) * (1 + (perkBonus.visionPct || 0));
  const stealthDetectRadius = (2.3 + total.per * 0.34) * (1 + (perkBonus.stealthDetectPct || 0));

  // Critical Hit Chance: base 0% from raw stats; unlocked & scaled by DEX + PER via 급소 포착 (vital_eye) passive!
  let critChance = perkBonus.critChanceFlat || 0;
  if (vitalEyeLv > 0) {
    const coeff = 0.55 + (vitalEyeLv - 1) * 0.20;
    critChance += (total.dex + total.per) * coeff;
  }
  if (buffs.weakpointFocus > 0) {
    critChance += 18 + (Math.max(1, weakFocusLv) - 1) * 5;
  }
  if (keenLv > 0 && isSwordLike) critChance += 6 + (keenLv - 1) * 3;
  if (eagleLv > 0 && weaponType === 'bow') critChance += total.per * (0.45 + (eagleLv - 1) * 0.2);
  if (buffs.hawkEye > 0) critChance += 15;
  if (riposteLv > 0 && buffs.riposte > 0) critChance = 100;
  critChance = Math.min(100, critChance);

  let critMult = 1.55 + (perkBonus.critMultBonus || 0);
  if (buffs.weakpointFocus > 0) critMult += 0.30;
  if (fatalPrecLv > 0) critMult += 0.35 + (fatalPrecLv - 1) * 0.15;
  const critSharpnessBonus = fatalPrecLv > 0 ? 20 + (fatalPrecLv - 1) * 10 : 0;

  // Slow outdoor natural MP regen + scaled Staff MP regen bonus!
  let mpRegen = (0.55 + total.mag * 0.05 + eqMpRegen) * (1 + (perkBonus.mpRegenPct || 0));
  if (manaResLv > 0) mpRegen *= 1 + (0.30 + (manaResLv - 1) * 0.15);
  const hpRegen = 0.45 + total.vit * 0.05;
  // Outdoor HP regen is 0 by default; unlocked by 재생의 숨결 (vital_regen) passive!
  const outdoorHpRegen = vitalRegenLv > 0
    ? Number((0.4 + (vitalRegenLv - 1) * 0.25 + total.vit * (0.08 + (vitalRegenLv - 1) * 0.03)).toFixed(2))
    : 0;
  const regenHealMult = vitalRegenLv > 0 ? 1 + (0.20 + (vitalRegenLv - 1) * 0.10) : 1.0;
  const safeHealPctPerSec = Math.min(0.65, (0.035 + total.vit * 0.008) * regenHealMult);
  const potionHealMult = (1 + (perkBonus.potionHealPct || 0)) * regenHealMult;
  const safeMpPctPerSec = 0.22; // Fast max-MP proportional recovery in Villages & Kingdom!
  const passiveSkillDmgPct = manaResLv > 0 ? 0.12 + (manaResLv - 1) * 0.06 : 0;

  return {
    totalStats: total,
    weaponType,
    weaponReach,
    weaponReqStat,
    weaponReqVal,
    weaponMasteryRatio: Number(weaponMasteryRatio.toFixed(3)),
    heaviness,
    sharpness,
    physAtk: Math.max(1, Math.round(physAtk)),
    magAtk: Math.max(1, Math.round(magAtk)),
    atkSpeed: Number(atkSpeed.toFixed(2)),
    accuracy: Number(accuracy.toFixed(1)),
    moveSpeed: Math.round(moveSpeed),
    evasion: Number(evasion.toFixed(1)),
    parryChance: Number(parryBonus.toFixed(1)),
    passiveSkillDmgPct,
    maxHp,
    maxMp,
    hardness: Math.round(hardness),
    toughness,
    toughnessPct: Number(toughnessPct.toFixed(4)),
    magDef: Math.round(magDef),
    magRes: Number(magRes.toFixed(3)),
    defense: Math.round(hardness),
    visionRadius: Number(visionRadius.toFixed(2)),
    stealthDetectRadius: Number(stealthDetectRadius.toFixed(2)),
    critChance: Number(critChance.toFixed(1)),
    critMult: Number(critMult.toFixed(2)),
    critSharpnessBonus,
    executionerLv: execEdgeLv,
    giantBloodLv,
    undyingLv,
    debuffResist: Number(debuffResist.toFixed(3)),
    outdoorHpRegen,
    potionHealMult,
    mpRegen,
    hpRegen,
    safeHealPctPerSec,
    safeMpPctPerSec
  };
}
