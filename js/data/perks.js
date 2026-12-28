/**
 * Soul Power Perk Tree (영혼력 퍽트리)
 * 4 Virtual Class Archetypes x 3 Sub-class Branches = 12 Distinct Flavors.
 * All perks are intentionally modest so every new world stays fresh & challenging.
 */

export const PERK_CLASSES = [
  {
    id: 'warrior',
    name: '전사 계열',
    icon: '⚔️',
    color: '#ef4444',
    desc: '근접 전투, 강인한 체력, 힘과 수비의 균형을 다집니다.',
    rootPerkId: 'w_root',
    skillPerkId: 'w_skill',
    branches: [
      {
        id: 'berserker',
        name: '야만전사',
        tag: '화끈한 공격형',
        icon: '🪓',
        perks: ['w_ber_1', 'w_ber_2']
      },
      {
        id: 'paladin',
        name: '성기사',
        tag: '수비·유지력형',
        icon: '🛡️',
        perks: ['w_pal_1', 'w_pal_2']
      },
      {
        id: 'swordmaster',
        name: '소드마스터',
        tag: '밸런스·테크니컬',
        icon: '🗡️',
        perks: ['w_swm_1', 'w_swm_2']
      }
    ]
  },
  {
    id: 'archer',
    name: '궁수 계열',
    icon: '🏹',
    color: '#22c55e',
    desc: '명중, 시야, 기동력과 원거리 정밀 타격을 강화합니다.',
    rootPerkId: 'a_root',
    skillPerkId: 'a_skill',
    branches: [
      {
        id: 'sniper',
        name: '명사수',
        tag: '원거리 치명타형',
        icon: '🎯',
        perks: ['a_snp_1', 'a_snp_2']
      },
      {
        id: 'ranger',
        name: '레인저',
        tag: '기동·탐험 특화',
        icon: '🌿',
        perks: ['a_rng_1', 'a_rng_2']
      },
      {
        id: 'arcane_archer',
        name: '마도궁수',
        tag: '속성·스킬 연계',
        icon: '⚡',
        perks: ['a_arc_1', 'a_arc_2']
      }
    ]
  },
  {
    id: 'rogue',
    name: '도적 계열',
    icon: '🗡️',
    color: '#f59e0b',
    desc: '회피, 기습, 은신 포착과 보물 약탈에 특화됩니다.',
    rootPerkId: 'r_root',
    skillPerkId: 'r_skill',
    branches: [
      {
        id: 'assassin',
        name: '암살자',
        tag: '일격·은신 포착',
        icon: '🌑',
        perks: ['r_asn_1', 'r_asn_2']
      },
      {
        id: 'treasure_hunter',
        name: '보물사냥꾼',
        tag: '파밍·약탈 특화',
        icon: '💎',
        perks: ['r_trs_1', 'r_trs_2']
      },
      {
        id: 'shadow_dancer',
        name: '그림자춤꾼',
        tag: '회피·연타 특화',
        icon: '🌀',
        perks: ['r_shd_1', 'r_shd_2']
      }
    ]
  },
  {
    id: 'mage',
    name: '마법사 계열',
    icon: '🔮',
    color: '#a855f7',
    desc: '마력, MP 효율, 경험치 성장과 주문 강화를 이끕니다.',
    rootPerkId: 'm_root',
    skillPerkId: 'm_skill',
    branches: [
      {
        id: 'archmage',
        name: '대마도사',
        tag: '순수 주문 화력',
        icon: '🔥',
        perks: ['m_arm_1', 'm_arm_2']
      },
      {
        id: 'sage',
        name: '현자',
        tag: '성장·MP 효율형',
        icon: '📖',
        perks: ['m_sag_1', 'm_sag_2']
      },
      {
        id: 'battlemage',
        name: '배틀메이지',
        tag: '근접·주문 하이브리드',
        icon: '✨',
        perks: ['m_btm_1', 'm_btm_2']
      }
    ]
  }
];

export const PERKS = {
  // === WARRIOR ===
  w_root: {
    id: 'w_root',
    classId: 'warrior',
    name: '강철의 기개',
    icon: '💪',
    maxRank: 3,
    requires: null,
    desc: (r) => `최대 HP +${(r || 1) * 4}% (랭크당 +4%)`,
    apply: (b, r) => { b.maxHpPct += 0.04 * r; }
  },
  w_skill: {
    id: 'w_skill',
    classId: 'warrior',
    name: '무예의 깨달음',
    icon: '⚔️',
    maxRank: 5,
    requires: 'w_root',
    desc: (r) => `레벨업 스킬 등장 확률 +${((r || 1) * 1.5).toFixed(1).replace(/\.0$/, '')}%p · 전사 계열 스킬 우선 확률 +${(r || 1) * 3}%p (랭크당 +1.5%p / +3%p)`,
    apply: (b, r) => {
      b.skillBonusChance += 0.015 * r;
      b.skillCategoryWeight.warrior += 0.03 * r;
    }
  },
  w_ber_1: {
    id: 'w_ber_1',
    classId: 'warrior',
    name: '광기의 힘',
    icon: '🪓',
    maxRank: 3,
    requires: 'w_skill',
    desc: (r) => `스테이지 10레벨마다 힘 +${r || 1} 보너스`,
    apply: (b, r) => { b.strPer10 += r; }
  },
  w_ber_2: {
    id: 'w_ber_2',
    classId: 'warrior',
    name: '피의 갈망',
    icon: '🩸',
    maxRank: 3,
    requires: 'w_ber_1',
    desc: (r) => `HP 40% 이하일 때 물리 공격력 +${(r || 1) * 5}%`,
    apply: (b, r) => { b.lowHpPhysPct += 0.05 * r; }
  },
  w_pal_1: {
    id: 'w_pal_1',
    classId: 'warrior',
    name: '신성한 체격',
    icon: '🛡️',
    maxRank: 3,
    requires: 'w_skill',
    desc: (r) => `스테이지 10레벨마다 강인함 +${r || 1} 보너스`,
    apply: (b, r) => { b.vitPer10 += r; }
  },
  w_pal_2: {
    id: 'w_pal_2',
    classId: 'warrior',
    name: '축복의 방벽',
    icon: '✝️',
    maxRank: 3,
    requires: 'w_pal_1',
    desc: (r) => `받는 피해 -${(r || 1) * 3}%, 물약 회복량 +${(r || 1) * 5}%`,
    apply: (b, r) => { b.damageTakenReduction += 0.03 * r; b.potionHealPct += 0.05 * r; }
  },
  w_swm_1: {
    id: 'w_swm_1',
    classId: 'warrior',
    name: '검의 호흡',
    icon: '⚔️',
    maxRank: 3,
    requires: 'w_skill',
    desc: (r) => `공격 속도 +${(r || 1) * 3}%, 명중력 +${(r || 1) * 2}`,
    apply: (b, r) => { b.atkSpeedPct += 0.03 * r; b.accuracyFlat += 2 * r; }
  },
  w_swm_2: {
    id: 'w_swm_2',
    classId: 'warrior',
    name: '간파와 반격',
    icon: '⚡',
    maxRank: 3,
    requires: 'w_swm_1',
    desc: (r) => `회피 성공 후 3초간 물리 공격력 +${(r || 1) * 6}%`,
    apply: (b, r) => { b.counterPhysPct += 0.06 * r; }
  },

  // === ARCHER ===
  a_root: {
    id: 'a_root',
    classId: 'archer',
    name: '매의 눈',
    icon: '👁️',
    maxRank: 3,
    requires: null,
    desc: (r) => `명중력 +${(r || 1) * 3}, 시야 반경 +${(r || 1) * 4}%`,
    apply: (b, r) => { b.accuracyFlat += 3 * r; b.visionPct += 0.04 * r; }
  },
  a_skill: {
    id: 'a_skill',
    classId: 'archer',
    name: '사격의 깨달음',
    icon: '🏹',
    maxRank: 5,
    requires: 'a_root',
    desc: (r) => `레벨업 스킬 등장 확률 +${((r || 1) * 1.5).toFixed(1).replace(/\.0$/, '')}%p · 궁수 계열 스킬 우선 확률 +${(r || 1) * 3}%p (랭크당 +1.5%p / +3%p)`,
    apply: (b, r) => {
      b.skillBonusChance += 0.015 * r;
      b.skillCategoryWeight.archer += 0.03 * r;
    }
  },
  a_snp_1: {
    id: 'a_snp_1',
    classId: 'archer',
    name: '정밀한 조준',
    icon: '🎯',
    maxRank: 3,
    requires: 'a_skill',
    desc: (r) => `스테이지 10레벨마다 주의력 +${r || 1} 보너스`,
    apply: (b, r) => { b.perPer10 += r; }
  },
  a_snp_2: {
    id: 'a_snp_2',
    classId: 'archer',
    name: '원거리 급소',
    icon: '🏹',
    maxRank: 3,
    requires: 'a_snp_1',
    desc: (r) => `치명타 확률 +${(r || 1) * 2}%, 치명타 피해 +${(r || 1) * 6}%`,
    apply: (b, r) => { b.critChanceFlat += 2 * r; b.critMultBonus += 0.06 * r; }
  },
  a_rng_1: {
    id: 'a_rng_1',
    classId: 'archer',
    name: '야생의 발걸음',
    icon: '🌿',
    maxRank: 3,
    requires: 'a_skill',
    desc: (r) => `이동 속도 +${(r || 1) * 3}%, 회피 쿨타임 -${(r || 1) * 4}%`,
    apply: (b, r) => { b.moveSpeedPct += 0.03 * r; b.dodgeCdReduction += 0.04 * r; }
  },
  a_rng_2: {
    id: 'a_rng_2',
    classId: 'archer',
    name: '개척자의 직감',
    icon: '🧭',
    maxRank: 3,
    requires: 'a_rng_1',
    desc: (r) => `시야 반경 +${(r || 1) * 6}%, 처치 시 3초간 이동 속도 +${(r || 1) * 5}%`,
    apply: (b, r) => { b.visionPct += 0.06 * r; b.killSpeedPct += 0.05 * r; }
  },
  a_arc_1: {
    id: 'a_arc_1',
    classId: 'archer',
    name: '속성 부여',
    icon: '✨',
    maxRank: 3,
    requires: 'a_skill',
    desc: (r) => `기본 공격 시 마력의 ${(r || 1) * 8}% 추가 마법 피해`,
    apply: (b, r) => { b.bonusMagicOnHitRatio += 0.08 * r; }
  },
  a_arc_2: {
    id: 'a_arc_2',
    classId: 'archer',
    name: '마력 순환',
    icon: '🔄',
    maxRank: 3,
    requires: 'a_arc_1',
    desc: (r) => `모든 스킬 쿨타임 -${(r || 1) * 4}%`,
    apply: (b, r) => { b.skillCdReduction += 0.04 * r; }
  },

  // === ROGUE ===
  r_root: {
    id: 'r_root',
    classId: 'rogue',
    name: '재빠른 손발',
    icon: '💨',
    maxRank: 3,
    requires: null,
    desc: (r) => `회피력 +${(r || 1) * 2}, 이동 속도 +${(r || 1) * 2}%`,
    apply: (b, r) => { b.evasionFlat += 2 * r; b.moveSpeedPct += 0.02 * r; }
  },
  r_skill: {
    id: 'r_skill',
    classId: 'rogue',
    name: '기습의 깨달음',
    icon: '🗡️',
    maxRank: 5,
    requires: 'r_root',
    desc: (r) => `레벨업 스킬 등장 확률 +${((r || 1) * 1.5).toFixed(1).replace(/\.0$/, '')}%p · 도적 계열 스킬 우선 확률 +${(r || 1) * 3}%p (랭크당 +1.5%p / +3%p)`,
    apply: (b, r) => {
      b.skillBonusChance += 0.015 * r;
      b.skillCategoryWeight.rogue += 0.03 * r;
    }
  },
  r_asn_1: {
    id: 'r_asn_1',
    classId: 'rogue',
    name: '그림자 감각',
    icon: '🌑',
    maxRank: 3,
    requires: 'r_skill',
    desc: (r) => `은신 포착 거리 +${(r || 1) * 15}%, 치명타 확률 +${(r || 1) * 2}%`,
    apply: (b, r) => { b.stealthDetectPct += 0.15 * r; b.critChanceFlat += 2 * r; }
  },
  r_asn_2: {
    id: 'r_asn_2',
    classId: 'rogue',
    name: '기습 일격',
    icon: '🗡️',
    maxRank: 3,
    requires: 'r_asn_1',
    desc: (r) => `HP 85% 이상 적에게 주는 첫 타격 피해 +${(r || 1) * 7}%`,
    apply: (b, r) => { b.ambushBonusPct += 0.07 * r; }
  },
  r_trs_1: {
    id: 'r_trs_1',
    classId: 'rogue',
    name: '황금빛 눈썰미',
    icon: '🪙',
    maxRank: 3,
    requires: 'r_skill',
    desc: (r) => `처치·상자 골드 획득량 +${(r || 1) * 6}%`,
    apply: (b, r) => { b.goldGainPct += 0.06 * r; }
  },
  r_trs_2: {
    id: 'r_trs_2',
    classId: 'rogue',
    name: '행운의 손길',
    icon: '💎',
    maxRank: 3,
    requires: 'r_trs_1',
    desc: (r) => `장비 드랍률 +${(r || 1) * 5}%, 상점 할인 ${(r || 1) * 4}%`,
    apply: (b, r) => { b.dropRatePct += 0.05 * r; b.shopDiscountPct += 0.04 * r; }
  },
  r_shd_1: {
    id: 'r_shd_1',
    classId: 'rogue',
    name: '유연한 몸놀림',
    icon: '🌀',
    maxRank: 3,
    requires: 'r_skill',
    desc: (r) => `스테이지 10레벨마다 민첩성 +${r || 1} 보너스`,
    apply: (b, r) => { b.agiPer10 += r; }
  },
  r_shd_2: {
    id: 'r_shd_2',
    classId: 'rogue',
    name: '신기루 스텝',
    icon: '👣',
    maxRank: 3,
    requires: 'r_shd_1',
    desc: (r) => `회피 무적 시간 +${(r || 1) * 8}%, 회피 후 3초간 공속 +${(r || 1) * 5}%`,
    apply: (b, r) => { b.dodgeInvulnPct += 0.08 * r; b.dodgeHastePct += 0.05 * r; }
  },

  // === MAGE ===
  m_root: {
    id: 'm_root',
    classId: 'mage',
    name: '마나의 샘',
    icon: '🔮',
    maxRank: 3,
    requires: null,
    desc: (r) => `최대 MP +${(r || 1) * 6}%, MP 자연 회복 +${(r || 1) * 8}%`,
    apply: (b, r) => { b.maxMpPct += 0.06 * r; b.mpRegenPct += 0.08 * r; }
  },
  m_skill: {
    id: 'm_skill',
    classId: 'mage',
    name: '비전의 깨달음',
    icon: '📜',
    maxRank: 5,
    requires: 'm_root',
    desc: (r) => `레벨업 스킬 등장 확률 +${((r || 1) * 1.5).toFixed(1).replace(/\.0$/, '')}%p · 마법사 계열 스킬 우선 확률 +${(r || 1) * 3}%p (랭크당 +1.5%p / +3%p)`,
    apply: (b, r) => {
      b.skillBonusChance += 0.015 * r;
      b.skillCategoryWeight.mage += 0.03 * r;
    }
  },
  m_arm_1: {
    id: 'm_arm_1',
    classId: 'mage',
    name: '비전의 지혜',
    icon: '🌟',
    maxRank: 3,
    requires: 'm_skill',
    desc: (r) => `스테이지 10레벨마다 마력 +${r || 1} 보너스`,
    apply: (b, r) => { b.magPer10 += r; }
  },
  m_arm_2: {
    id: 'm_arm_2',
    classId: 'mage',
    name: '원소 증폭',
    icon: '🔥',
    maxRank: 3,
    requires: 'm_arm_1',
    desc: (r) => `마법 공격력 +${(r || 1) * 4}%, 스킬 피해 +${(r || 1) * 4}%`,
    apply: (b, r) => { b.magAtkPct += 0.04 * r; b.skillDamagePct += 0.04 * r; }
  },
  m_sag_1: {
    id: 'm_sag_1',
    classId: 'mage',
    name: '깨달음의 서',
    icon: '📖',
    maxRank: 3,
    requires: 'm_skill',
    desc: (r) => `스테이지 경험치 획득량 +${(r || 1) * 5}%`,
    apply: (b, r) => { b.stageExpPct += 0.05 * r; }
  },
  m_sag_2: {
    id: 'm_sag_2',
    classId: 'mage',
    name: '명상과 축적',
    icon: '🧘',
    maxRank: 3,
    requires: 'm_sag_1',
    desc: (r) => `레벨업 시 HP/MP 추가 ${(r || 1) * 10}% 회복, 스킬 MP 소모 -${(r || 1) * 4}%`,
    apply: (b, r) => { b.levelUpHealPct += 0.10 * r; b.mpCostReduction += 0.04 * r; }
  },
  m_btm_1: {
    id: 'm_btm_1',
    classId: 'mage',
    name: '마력 갑주',
    icon: '💠',
    maxRank: 3,
    requires: 'm_skill',
    desc: (r) => `마력의 ${(r || 1) * 15}%만큼 최대 HP 증가, 방어력 +${r || 1}`,
    apply: (b, r) => { b.magToHpRatio += 0.15 * r; b.defenseFlat += r; }
  },
  m_btm_2: {
    id: 'm_btm_2',
    classId: 'mage',
    name: '주문 검격',
    icon: '⚡',
    maxRank: 3,
    requires: 'm_btm_1',
    desc: (r) => `스킬 사용 후 다음 기본 공격 피해 +${(r || 1) * 10}%`,
    apply: (b, r) => { b.spellbladePct += 0.10 * r; }
  }
};

export function createEmptyPerkBonuses() {
  return {
    maxHpPct: 0,
    maxMpPct: 0,
    mpRegenPct: 0,
    strPer10: 0,
    vitPer10: 0,
    perPer10: 0,
    agiPer10: 0,
    magPer10: 0,
    lowHpPhysPct: 0,
    damageTakenReduction: 0,
    potionHealPct: 0,
    atkSpeedPct: 0,
    accuracyFlat: 0,
    counterPhysPct: 0,
    visionPct: 0,
    critChanceFlat: 0,
    critMultBonus: 0,
    moveSpeedPct: 0,
    dodgeCdReduction: 0,
    killSpeedPct: 0,
    bonusMagicOnHitRatio: 0,
    skillCdReduction: 0,
    evasionFlat: 0,
    stealthDetectPct: 0,
    ambushBonusPct: 0,
    goldGainPct: 0,
    dropRatePct: 0,
    shopDiscountPct: 0,
    dodgeInvulnPct: 0,
    dodgeHastePct: 0,
    magAtkPct: 0,
    skillDamagePct: 0,
    stageExpPct: 0,
    levelUpHealPct: 0,
    mpCostReduction: 0,
    magToHpRatio: 0,
    defenseFlat: 0,
    spellbladePct: 0,
    // Hooks for future Soul Power perks that boost Skill Bonus Chance or specific Skill Category weights!
    skillBonusChance: 0,
    skillCategoryWeight: { warrior: 0, archer: 0, rogue: 0, mage: 0 }
  };
}

export function computePerkBonuses(allocatedPerks = {}) {
  const bonuses = createEmptyPerkBonuses();
  for (const [perkId, rank] of Object.entries(allocatedPerks)) {
    if (!rank || rank <= 0) continue;
    const def = PERKS[perkId];
    if (def && def.apply) {
      def.apply(bonuses, rank);
    }
  }
  return bonuses;
}

export function canUpgradePerk(perkId, allocatedPerks, availablePoints) {
  if (availablePoints <= 0) return false;
  const def = PERKS[perkId];
  if (!def) return false;
  const cur = allocatedPerks[perkId] || 0;
  if (cur >= def.maxRank) return false;
  if (def.requires && !(allocatedPerks[def.requires] > 0)) return false;
  return true;
}
