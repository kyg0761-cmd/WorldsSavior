import { STAT_KEYS, STAT_META } from './stats.js';
import { ALL_SKILL_IDS, SKILLS, WEAPON_REQ_LABELS, isSkillUnlocked, getSkillReqLabel } from './skills.js';

export const BASE_SKILL_BONUS_CHANCE = 0.10;

/**
 * Total probability that a level-up triggers a Bonus Skill Card draft.
 * Base 10% + up to +30% from all 4 class skill-discovery perks (4 x 5 ranks x +1.5%p) = 40% max.
 */
export function getSkillBonusChance(perkBonus = null) {
  const extra = (perkBonus && perkBonus.skillBonusChance) || 0;
  return Math.min(0.95, Math.max(0, BASE_SKILL_BONUS_CHANCE + extra));
}

/**
 * Computes normalized category selection probabilities across active skill categories.
 * Each rank in a class's skill-discovery perk adds +2%p priority to that class relative to baseline;
 * equal investment across all 4 classes cancels out cleanly to uniform 25% each.
 */
export function getSkillCategoryShares(activeCats, perkBonus = null) {
  const n = activeCats.length;
  if (n <= 0) return {};
  if (n === 1) return { [activeCats[0]]: 1 };

  const catWeights = (perkBonus && perkBonus.skillCategoryWeight) || {};
  const raw = activeCats.map((c) => catWeights[c] || 0);
  const avg = raw.reduce((a, b) => a + b, 0) / n;
  const scale = n / (n - 1);
  const base = 1 / n;

  const shares = activeCats.map((c, idx) => Math.max(0.02, base + scale * (raw[idx] - avg)));
  const total = shares.reduce((a, b) => a + b, 0);
  const out = {};
  activeCats.forEach((c, idx) => {
    out[c] = shares[idx] / total;
  });
  return out;
}

const SKILL_PRIMARY_STAT = {
  guard_block: 'vit',
  melee_smash: 'str',
  grapple_hold: 'str',
  knockback_passive: 'str',
  deflect_stance: 'dex',
  parry_passive: 'dex',
  riposte_passive: 'dex',
  guard_shout: 'vit',
  power_slash: 'str',
  keen_edge: 'str',
  whirlwind: 'str',
  aura_blade: 'dex',
  wind_cleave: 'str',
  piercing_arrow: 'dex',
  hawk_eye: 'per',
  eagle_focus: 'per',
  triple_shot: 'dex',
  dodge_roll: 'agi',
  sprint_step: 'agi',
  venom_daggers: 'dex',
  fleet_foot: 'agi',
  shadow_dash: 'agi',
  smoke_step: 'agi',
  wind_walker: 'agi',
  fireball: 'mag',
  arcane_missiles: 'mag',
  mana_resonance: 'mag',
  frost_nova: 'mag',
  jolt: 'mag',
  electric_ball: 'mag',
  chain_lightning: 'mag',
  thunder_beam: 'mag',
  vital_eye: 'per',
  weakpoint_focus: 'dex',
  fatal_precision: 'dex',
  executioner_edge: 'per',
  iron_constitution: 'vit',
  vital_regen: 'vit',
  purify_vigor: 'vit',
  giant_blood: 'vit',
  undying_body: 'vit'
};

export const STAT_CARDS = [
  // 6대 스텟 단일 카드 (각 1종 스텟 +4, 마이너스 효과 없음)
  { id: 'c_str4', category: 'stat', tag: '능력치 성장', name: '힘 수련', icon: '💪', color: '#ef4444', deltas: { str: 4 } },
  { id: 'c_dex4', category: 'stat', tag: '능력치 성장', name: '손놀림 수련', icon: '🎯', color: '#f59e0b', deltas: { dex: 4 } },
  { id: 'c_agi4', category: 'stat', tag: '능력치 성장', name: '민첩성 수련', icon: '💨', color: '#22c55e', deltas: { agi: 4 } },
  { id: 'c_mag4', category: 'stat', tag: '능력치 성장', name: '마력 수련', icon: '🔮', color: '#a855f7', deltas: { mag: 4 } },
  { id: 'c_vit4', category: 'stat', tag: '능력치 성장', name: '강인함 수련', icon: '❤️', color: '#ec4899', deltas: { vit: 4 } },
  { id: 'c_per4', category: 'stat', tag: '능력치 성장', name: '주의력 수련', icon: '👁️', color: '#38bdf8', deltas: { per: 4 } }
];

function buildSkillCard(skillId, player) {
  const sk = SKILLS[skillId];
  const curLv = (player.skillLevels && player.skillLevels[skillId]) || (player.learnedSkills.includes(skillId) ? 1 : 0);
  const statKey = SKILL_PRIMARY_STAT[skillId] || 'str';
  const isUpgrade = curLv > 0;
  const isPassive = sk.kind === 'passive';
  const tierLabel = `${sk.tier}단계 ${isPassive ? '패시브' : '액티브'}`;
  const reqName = getSkillReqLabel(skillId);

  const tierColors = {
    1: isPassive ? '#22c55e' : '#38bdf8',
    2: '#4ade80',
    3: '#c084fc',
    4: '#fbbf24'
  };

  const weaponLabel = sk.weaponReq ? WEAPON_REQ_LABELS[sk.weaponReq] : null;
  const reqPart = reqName ? ` · 선행: ${reqName}` : '';
  const wpnPart = weaponLabel ? ` · ${weaponLabel}` : '';
  const mpText = sk.mpCost > 0
    ? (sk.mpPerSec ? `MP ${sk.mpCost} (+${sk.mpPerSec}/초)` : `MP ${sk.mpCost}`)
    : 'MP 소모 없음';

  return {
    id: `c_sk_${skillId}`,
    category: 'skill',
    skillKind: sk.kind,
    tier: sk.tier,
    weaponReq: sk.weaponReq || null,
    tag: isUpgrade ? `${tierLabel} 강화 (Lv.${curLv}→${curLv + 1})` : `${tierLabel} 습득`,
    name: sk.name,
    icon: sk.icon,
    color: isUpgrade ? '#facc15' : (tierColors[sk.tier] || '#38bdf8'),
    skillId,
    isUpgrade,
    nextSkillLevel: curLv + 1,
    skillDesc: sk.desc,
    skillMeta: isPassive
      ? `${sk.style}${wpnPart} · 상시 적용 패시브${reqPart}`
      : `${sk.style}${wpnPart} · ${mpText} · 쿨타임 ${sk.cooldown}초${reqPart}`,
    deltas: { [statKey]: 1 }
  };
}

export function formatCardDeltas(deltas) {
  const parts = [];
  for (const k of STAT_KEYS) {
    const v = deltas[k];
    if (!v) continue;
    const m = STAT_META[k];
    parts.push({
      key: k,
      text: `${m.icon} ${m.name} ${v > 0 ? `+${v}` : v}`,
      positive: v > 0
    });
  }
  return parts;
}

/**
 * Regular Level-Up: ALWAYS rolls 3 distinct random single-stat Cards.
 */
export function rollStatCards() {
  const pool = [...STAT_CARDS];
  const picked = [];
  while (picked.length < 3 && pool.length > 0) {
    const idx = Math.floor(Math.random() * pool.length);
    const card = pool.splice(idx, 1)[0];
    picked.push({ ...card, deltas: { ...card.deltas } });
  }
  return picked;
}

/**
 * Lucky Bonus Round: rolls 3 distinct Skill Learn/Upgrade Cards!
 * Strictly enforces Tech-Tree prerequisites (isSkillUnlocked),
 * and uses two-step category-first weighting so each class skill perk (+2%p/rank)
 * shifts that class's appearance share cleanly and cancels out when all 4 trees are equal.
 */
export function rollSkillCards(player, perkBonus = null) {
  const learned = player.learnedSkills || [];
  const playerLevel = player.level || 1;
  const available = ALL_SKILL_IDS.filter((sid) => isSkillUnlocked(sid, learned, playerLevel));
  const picked = [];

  while (picked.length < 3 && available.length > 0) {
    // 1. Group remaining unlocked skills by class category
    const byCat = {};
    for (const sid of available) {
      const cat = SKILLS[sid].category || 'warrior';
      if (!byCat[cat]) byCat[cat] = [];
      byCat[cat].push(sid);
    }
    const activeCats = Object.keys(byCat);
    const shares = getSkillCategoryShares(activeCats, perkBonus);

    // 2. Pick a category according to perk-adjusted shares
    let rc = Math.random();
    let chosenCat = activeCats[0];
    for (const c of activeCats) {
      rc -= shares[c];
      if (rc <= 0) {
        chosenCat = c;
        break;
      }
    }

    // 3. Pick 1 skill inside chosenCat (higher unlocked tiers get a slight discovery boost)
    const catPool = byCat[chosenCat];
    const weights = catPool.map((sid) => {
      const sk = SKILLS[sid];
      const isNewHigherTier = sk.tier >= 2 && !learned.includes(sid);
      return isNewHigherTier ? 1.55 + (sk.tier - 2) * 0.45 : 1.0;
    });
    const totalW = weights.reduce((a, b) => a + b, 0);
    let r = Math.random() * totalW;
    let chosenSid = catPool[0];
    for (let i = 0; i < catPool.length; i++) {
      r -= weights[i];
      if (r <= 0) {
        chosenSid = catPool[i];
        break;
      }
    }

    const removeIdx = available.indexOf(chosenSid);
    if (removeIdx !== -1) available.splice(removeIdx, 1);
    picked.push(buildSkillCard(chosenSid, player));
  }
  return picked;
}

export function rollLevelUpCards() {
  return rollStatCards();
}

export function applyLevelUpCard(player, card) {
  if (!player.skillLevels) player.skillLevels = {};

  if (card.deltas) {
    for (const [k, delta] of Object.entries(card.deltas)) {
      if (!delta) continue;
      player.stats[k] = Math.max(1, (player.stats[k] || 1) + delta);
    }
  }

  if (card.category === 'skill' && card.skillId) {
    const sid = card.skillId;
    const sk = SKILLS[sid];
    if (!player.learnedSkills.includes(sid)) {
      player.learnedSkills.push(sid);
      player.skillLevels[sid] = 1;
      // Only auto-equip ACTIVE skills into the 4 active skill slots!
      if (!sk || sk.kind !== 'passive') {
        const emptySlot = player.equippedSkills.findIndex((s) => !s);
        if (emptySlot !== -1) player.equippedSkills[emptySlot] = sid;
      }
    } else {
      player.skillLevels[sid] = (player.skillLevels[sid] || 1) + 1;
    }
  }
}
