import { STAT_KEYS, STAT_META } from './stats.js';
import { ALL_SKILL_IDS, SKILLS } from './skills.js';

/**
 * Equal-value Roguelike Level-Up Cards
 * Every card targets the same baseline budget (~4 net stat points, or 1 Skill Learn/Upgrade + 1 stat).
 * No scripted combo bonuses — synergies emerge naturally from the player's build choices!
 */

export const BASE_SKILL_BONUS_CHANCE = 0.35;

const SKILL_PRIMARY_STAT = {
  guard_block: 'vit',
  dodge_roll: 'agi',
  power_slash: 'str',
  whirlwind: 'str',
  guard_shout: 'vit',
  piercing_arrow: 'dex',
  triple_shot: 'dex',
  hawk_eye: 'per',
  shadow_dash: 'agi',
  venom_daggers: 'dex',
  smoke_step: 'agi',
  fireball: 'mag',
  frost_nova: 'mag',
  arcane_missiles: 'mag'
};

export const STAT_CARDS = [
  // === 1. Focused Single-Stat Cards (Net +4) ===
  { id: 'c_str4', category: 'stat', tag: '특화 수련', name: '거인의 근력', icon: '💪', color: '#ef4444', deltas: { str: 4 } },
  { id: 'c_dex4', category: 'stat', tag: '특화 수련', name: '장인의 손재주', icon: '🎯', color: '#f59e0b', deltas: { dex: 4 } },
  { id: 'c_agi4', category: 'stat', tag: '특화 수련', name: '질풍의 발걸음', icon: '💨', color: '#22c55e', deltas: { agi: 4 } },
  { id: 'c_mag4', category: 'stat', tag: '특화 수련', name: '심연의 마력', icon: '🔮', color: '#a855f7', deltas: { mag: 4 } },
  { id: 'c_vit4', category: 'stat', tag: '특화 수련', name: '강철의 육체', icon: '❤️', color: '#ec4899', deltas: { vit: 4 } },
  { id: 'c_per4', category: 'stat', tag: '특화 수련', name: '매의 감각', icon: '👁️', color: '#38bdf8', deltas: { per: 4 } },

  // === 2. Dual / Balanced Stat Cards (Net +4) ===
  { id: 'c_str_vit', category: 'dual', tag: '복합 수련', name: '전사의 단련', icon: '🛡️', color: '#f87171', deltas: { str: 2, vit: 2 } },
  { id: 'c_str_dex', category: 'dual', tag: '복합 수련', name: '검사의 호흡', icon: '⚔️', color: '#fb923c', deltas: { str: 2, dex: 2 } },
  { id: 'c_dex_per', category: 'dual', tag: '복합 수련', name: '사수의 집중', icon: '🏹', color: '#34d399', deltas: { dex: 2, per: 2 } },
  { id: 'c_agi_per', category: 'dual', tag: '복합 수련', name: '척후병의 기동', icon: '🌿', color: '#2dd4bf', deltas: { agi: 2, per: 2 } },
  { id: 'c_dex_agi', category: 'dual', tag: '복합 수련', name: '도적의 몸놀림', icon: '🗡️', color: '#fbbf24', deltas: { dex: 2, agi: 2 } },
  { id: 'c_mag_per', category: 'dual', tag: '복합 수련', name: '현자의 통찰', icon: '✨', color: '#c084fc', deltas: { mag: 2, per: 2 } },
  { id: 'c_str_mag', category: 'dual', tag: '복합 수련', name: '마검사의 소양', icon: '⚡', color: '#818cf8', deltas: { str: 2, mag: 2 } },
  { id: 'c_mag_vit', category: 'dual', tag: '복합 수련', name: '마력 갑주의 이해', icon: '💠', color: '#a78bfa', deltas: { mag: 2, vit: 2 } },
  { id: 'c_vit_per', category: 'dual', tag: '복합 수련', name: '경비병의 경계', icon: '🏰', color: '#60a5fa', deltas: { vit: 2, per: 2 } },
  { id: 'c_all_bal', category: 'dual', tag: '균형 성장', name: '모험가의 본능', icon: '🧭', color: '#94a3b8', deltas: { str: 1, dex: 1, agi: 1, vit: 1 } },

  // === 3. Trade-Off Cards (+6 / -2 = Net +4, huge payoff if the penalty stat is unused!) ===
  { id: 'c_trade_str', category: 'trade', tag: '대가와 집중', name: '야수의 맹세', icon: '🪓', color: '#dc2626', deltas: { str: 6, mag: -2 } },
  { id: 'c_trade_mag', category: 'trade', tag: '대가와 집중', name: '비전의 대가', icon: '🔥', color: '#9333ea', deltas: { mag: 6, str: -2 } },
  { id: 'c_trade_agi', category: 'trade', tag: '대가와 집중', name: '가벼운 경장', icon: '🌀', color: '#16a34a', deltas: { agi: 5, dex: 1, vit: -2 } },
  { id: 'c_trade_vit', category: 'trade', tag: '대가와 집중', name: '중갑의 무게', icon: '🪨', color: '#db2777', deltas: { vit: 6, agi: -2 } },
  { id: 'c_trade_per', category: 'trade', tag: '대가와 집중', name: '냉철한 관찰', icon: '🔭', color: '#0284c7', deltas: { per: 5, dex: 1, str: -2 } },
  { id: 'c_trade_dex', category: 'trade', tag: '대가와 집중', name: '극한의 정밀함', icon: '⚙️', color: '#d97706', deltas: { dex: 6, vit: -2 } }
];

function buildSkillCard(skillId, player) {
  const sk = SKILLS[skillId];
  const curLv = (player.skillLevels && player.skillLevels[skillId]) || (player.learnedSkills.includes(skillId) ? 1 : 0);
  const statKey = SKILL_PRIMARY_STAT[skillId] || 'str';
  const isUpgrade = curLv > 0;
  return {
    id: `c_sk_${skillId}`,
    category: 'skill',
    tag: isUpgrade ? `스킬 강화 (Lv.${curLv} → ${curLv + 1})` : '신규 스킬 습득',
    name: sk.name,
    icon: sk.icon,
    color: isUpgrade ? '#facc15' : '#38bdf8',
    skillId,
    isUpgrade,
    nextSkillLevel: curLv + 1,
    skillDesc: sk.desc,
    skillMeta: `${sk.style} · MP ${sk.mpCost} · 쿨타임 ${sk.cooldown}초`,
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
 * Regular Level-Up: ALWAYS rolls 3 distinct random Stat Cards.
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
 * Supports per-category weight bonuses from future Soul Power perks (perkBonus.skillCategoryWeight).
 */
export function rollSkillCards(player, perkBonus = null) {
  const catWeights = (perkBonus && perkBonus.skillCategoryWeight) || {};
  const available = [...ALL_SKILL_IDS];
  const picked = [];

  while (picked.length < 3 && available.length > 0) {
    const weights = available.map((sid) => {
      const sk = SKILLS[sid];
      const base = 1.0 + (catWeights[sk.category] || 0);
      return Math.max(0.1, base);
    });
    const totalW = weights.reduce((a, b) => a + b, 0);
    let r = Math.random() * totalW;
    let chosenIdx = 0;
    for (let i = 0; i < available.length; i++) {
      r -= weights[i];
      if (r <= 0) {
        chosenIdx = i;
        break;
      }
    }
    const sid = available.splice(chosenIdx, 1)[0];
    picked.push(buildSkillCard(sid, player));
  }
  return picked;
}

export function rollLevelUpCards() {
  return rollStatCards();
}

export function applyLevelUpCard(player, card) {
  if (!player.skillLevels) player.skillLevels = {};

  // Apply stat deltas (clamped to minimum 1)
  if (card.deltas) {
    for (const [k, delta] of Object.entries(card.deltas)) {
      if (!delta) continue;
      player.stats[k] = Math.max(1, (player.stats[k] || 1) + delta);
    }
  }

  // Apply skill learn or upgrade
  if (card.category === 'skill' && card.skillId) {
    const sid = card.skillId;
    if (!player.learnedSkills.includes(sid)) {
      player.learnedSkills.push(sid);
      player.skillLevels[sid] = 1;
      const emptySlot = player.equippedSkills.findIndex((s) => !s);
      if (emptySlot !== -1) player.equippedSkills[emptySlot] = sid;
    } else {
      player.skillLevels[sid] = (player.skillLevels[sid] || 1) + 1;
    }
  }
}
