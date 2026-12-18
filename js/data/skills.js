/**
 * Free-build Active & Passive Skills with 1~4 Tier Tech-Tree Prerequisites.
 * Higher-tier skills only appear in Bonus Skill Card drafts once their prerequisite skill is learned!
 */
export const SKILLS = {
  // =========================================================================
  // 1. DEFENSE / PARRY LINE (가드 -> 패링 -> 응수)
  // =========================================================================
  guard_block: {
    id: 'guard_block',
    name: '가드',
    icon: '🛡️',
    kind: 'active',
    tier: 1,
    requires: null,
    style: '전사풍',
    category: 'warrior',
    damageType: 'buff',
    mpCost: 6,
    cooldown: 3.5,
    duration: 1.8,
    desc: '가장 가까운 적 방향으로 방패를 띄워 1.8초간 받는 피해를 [힘 + 강인함]만큼 감소시킵니다.'
  },
  parry_passive: {
    id: 'parry_passive',
    name: '패링',
    icon: '🤺',
    kind: 'passive',
    tier: 2,
    requires: 'guard_block',
    style: '방어/반격',
    category: 'warrior',
    desc: '[패시브] 손놀림에 비례해 회피(패링) 확률이 상승(손놀림×0.55%+)하며, 패링 성공 시 피해를 막고 주변 적에게 반격 충격을 줍니다.'
  },
  riposte_passive: {
    id: 'riposte_passive',
    name: '응수',
    icon: '⚡',
    kind: 'passive',
    tier: 3,
    requires: 'parry_passive',
    style: '방어/반격',
    category: 'warrior',
    desc: '[패시브] 패링 또는 회피 성공 후 3초간 다음 공격이 확정 치명타가 되며 피해가 +35% 증가합니다.'
  },
  guard_shout: {
    id: 'guard_shout',
    name: '수호의 외침',
    icon: '✝️',
    kind: 'active',
    tier: 2,
    requires: 'guard_block',
    style: '성기사풍',
    category: 'warrior',
    damageType: 'buff',
    mpCost: 15,
    cooldown: 9.0,
    range: 95,
    duration: 6.0,
    desc: '6초간 방어력을 크게 높이고 주변 적을 밀어내며 약간의 체력을 회복합니다.'
  },

  // =========================================================================
  // 2. SWORDMANSHIP -> WIND CLEAVE (검풍) 4-TIER LINE
  //    1단계: 파워 슬래시 -> 2단계: 예리한 칼날 / 회전 베기 -> 3단계: 검기 숙련 -> 4단계: 바람 가르기
  // =========================================================================
  power_slash: {
    id: 'power_slash',
    name: '파워 슬래시',
    icon: '⚔️',
    kind: 'active',
    tier: 1,
    requires: null,
    style: '검술',
    category: 'warrior',
    damageType: 'phys',
    mpCost: 8,
    cooldown: 3.2,
    range: 72,
    arc: Math.PI * 0.85,
    scale: 1.75,
    desc: '전방 넓은 부채꼴을 힘껏 베어 여러 적에게 강력한 물리 피해를 입힙니다.'
  },
  keen_edge: {
    id: 'keen_edge',
    name: '예리한 칼날',
    icon: '🗡️',
    kind: 'passive',
    tier: 2,
    requires: 'power_slash',
    style: '검술',
    category: 'warrior',
    desc: '[패시브] 검 장착 시 물리 공격력 +15%(레벨당 +8%) 및 치명타 확률 +6%(레벨당 +3%)가 상승합니다.'
  },
  whirlwind: {
    id: 'whirlwind',
    name: '회전 베기',
    icon: '🌀',
    kind: 'active',
    tier: 2,
    requires: 'power_slash',
    style: '검술',
    category: 'warrior',
    damageType: 'phys',
    mpCost: 14,
    cooldown: 5.0,
    range: 82,
    scale: 1.55,
    desc: '주변 모든 적을 360도로 베며 밀쳐냅니다.'
  },
  aura_blade: {
    id: 'aura_blade',
    name: '검기 숙련',
    icon: '🌊',
    kind: 'passive',
    tier: 3,
    requires: 'keen_edge',
    style: '상급 검술',
    category: 'warrior',
    desc: '[패시브] 검에 기운을 실어 검 사거리 +0.5m(레벨당 +0.25m), 검 공격속도 +12%(레벨당 +6%)가 증가합니다.'
  },
  wind_cleave: {
    id: 'wind_cleave',
    name: '바람 가르기',
    icon: '🌪️',
    kind: 'passive',
    tier: 4,
    requires: 'aura_blade',
    style: '전설 검술',
    category: 'warrior',
    desc: '[패시브 · 검풍] 검으로 일반 공격을 할 때마다 전방을 관통하는 날카로운 검풍 투사체(사거리 6.5m, 물공 75%+)를 추가로 발사합니다.'
  },

  // =========================================================================
  // 3. ARCHER LINE (관통 사격 -> 정밀 사격술 / 삼연사)
  // =========================================================================
  piercing_arrow: {
    id: 'piercing_arrow',
    name: '관통 사격',
    icon: '🏹',
    kind: 'active',
    tier: 1,
    requires: null,
    style: '궁수풍',
    category: 'archer',
    damageType: 'phys',
    mpCost: 10,
    cooldown: 3.8,
    speed: 440,
    scale: 1.65,
    pierce: true,
    desc: '일직선상의 모든 적을 꿰뚫는 고속 화살을 발사합니다.'
  },
  hawk_eye: {
    id: 'hawk_eye',
    name: '매의 표식',
    icon: '👁️',
    kind: 'active',
    tier: 1,
    requires: null,
    style: '궁수/탐험풍',
    category: 'archer',
    damageType: 'buff',
    mpCost: 12,
    cooldown: 10.0,
    duration: 7.0,
    desc: '7초간 주의력·치명타가 크게 상승하고 넓은 범위의 은신 적을 즉시 포착합니다.'
  },
  eagle_focus: {
    id: 'eagle_focus',
    name: '정밀 사격술',
    icon: '🎯',
    kind: 'passive',
    tier: 2,
    requires: 'piercing_arrow',
    style: '궁수풍',
    category: 'archer',
    desc: '[패시브] 주의력에 비례해 치명타 확률이 상승(주의력×0.45%+)하며, 활 장착 시 사거리가 +1.0m(레벨당 +0.5m) 늘어납니다.'
  },
  triple_shot: {
    id: 'triple_shot',
    name: '삼연사',
    icon: '🔱',
    kind: 'active',
    tier: 2,
    requires: 'piercing_arrow',
    style: '궁수풍',
    category: 'archer',
    damageType: 'phys',
    mpCost: 12,
    cooldown: 4.2,
    speed: 390,
    scale: 1.05,
    desc: '전방 부채꼴로 3발의 화살을 동시에 발사합니다.'
  },

  // =========================================================================
  // 4. ROGUE / MOBILITY LINE (긴급 구르기 -> 가벼운 발놀림 / 그림자 돌진 / 연막 스텝)
  // =========================================================================
  dodge_roll: {
    id: 'dodge_roll',
    name: '긴급 구르기',
    icon: '💨',
    kind: 'active',
    tier: 1,
    requires: null,
    style: '도적/기동풍',
    category: 'rogue',
    damageType: 'buff',
    mpCost: 4,
    cooldown: 2.2,
    desc: '이동 방향으로 재빠르게 굴러 적의 공격을 무적으로 회피합니다.'
  },
  venom_daggers: {
    id: 'venom_daggers',
    name: '독 단검',
    icon: '🧪',
    kind: 'active',
    tier: 1,
    requires: null,
    style: '도적풍',
    category: 'rogue',
    damageType: 'phys',
    mpCost: 10,
    cooldown: 4.0,
    speed: 370,
    scale: 0.95,
    poisonDuration: 4.0,
    desc: '독을 바른 단검 2개를 던져 물리 피해와 지속 독 피해를 줍니다.'
  },
  fleet_foot: {
    id: 'fleet_foot',
    name: '가벼운 발놀림',
    icon: '👣',
    kind: 'passive',
    tier: 2,
    requires: 'dodge_roll',
    style: '도적/기동풍',
    category: 'rogue',
    desc: '[패시브] 이동 속도가 +8%(레벨당 +4%) 상승하고, 민첩성에 비례해 회피력(민첩×0.35%+)이 증가합니다.'
  },
  shadow_dash: {
    id: 'shadow_dash',
    name: '그림자 돌진',
    icon: '🌑',
    kind: 'active',
    tier: 2,
    requires: 'dodge_roll',
    style: '도적풍',
    category: 'rogue',
    damageType: 'phys',
    mpCost: 11,
    cooldown: 4.5,
    distance: 135,
    scale: 1.5,
    desc: '전방으로 순식간에 돌진하며 경로 위의 적을 베어 넘깁니다.'
  },
  smoke_step: {
    id: 'smoke_step',
    name: '연막 스텝',
    icon: '🌫️',
    kind: 'active',
    tier: 2,
    requires: 'dodge_roll',
    style: '도적풍',
    category: 'rogue',
    damageType: 'buff',
    mpCost: 13,
    cooldown: 8.5,
    duration: 4.5,
    desc: '4.5초간 이동 속도와 회피력이 대폭 상승합니다.'
  },

  // =========================================================================
  // 5. MAGE LINE (파이어볼 / 비전 미사일 -> 마력 공명 / 서리 폭발)
  // =========================================================================
  fireball: {
    id: 'fireball',
    name: '파이어볼',
    icon: '🔥',
    kind: 'active',
    tier: 1,
    requires: null,
    style: '마법사풍',
    category: 'mage',
    damageType: 'mag',
    mpCost: 14,
    cooldown: 4.0,
    speed: 330,
    aoeRadius: 68,
    scale: 1.85,
    desc: '적중 시 폭발하는 화염구를 날려 범위 마법 피해를 입힙니다.'
  },
  arcane_missiles: {
    id: 'arcane_missiles',
    name: '비전 미사일',
    icon: '🔮',
    kind: 'active',
    tier: 1,
    requires: null,
    style: '마법사풍',
    category: 'mage',
    damageType: 'mag',
    mpCost: 12,
    cooldown: 3.6,
    speed: 340,
    scale: 0.85,
    desc: '가까운 적을 자동 추적하는 비전 탄환 3발을 발사합니다.'
  },
  mana_resonance: {
    id: 'mana_resonance',
    name: '마력 공명',
    icon: '✨',
    kind: 'passive',
    tier: 2,
    requires: ['fireball', 'arcane_missiles'],
    style: '마법사풍',
    category: 'mage',
    desc: '[패시브] MP 자연 회복량이 +30%(레벨당 +15%) 늘어나고, 모든 스킬 피해가 +12%(레벨당 +6%) 증가합니다.'
  },
  frost_nova: {
    id: 'frost_nova',
    name: '서리 폭발',
    icon: '❄️',
    kind: 'active',
    tier: 2,
    requires: 'fireball',
    style: '마법사풍',
    category: 'mage',
    damageType: 'mag',
    mpCost: 16,
    cooldown: 6.0,
    range: 105,
    scale: 1.45,
    slowDuration: 3.5,
    desc: '주변에 냉기를 폭발시켜 마법 피해를 주고 적을 3.5초간 둔화시킵니다.'
  }
};

export const ALL_SKILL_IDS = Object.keys(SKILLS);

export function isSkillUnlocked(skillId, learnedSkills = []) {
  const sk = SKILLS[skillId];
  if (!sk) return false;
  if (!sk.requires) return true;
  if (Array.isArray(sk.requires)) {
    return sk.requires.some((reqId) => learnedSkills.includes(reqId));
  }
  return learnedSkills.includes(sk.requires);
}

export function getSkillReqLabel(skillId) {
  const sk = SKILLS[skillId];
  if (!sk || !sk.requires) return null;
  if (Array.isArray(sk.requires)) {
    return sk.requires.map((id) => SKILLS[id]?.name || id).join(' 또는 ');
  }
  return SKILLS[sk.requires]?.name || sk.requires;
}

export function getUnlockedNextSkills(skillId) {
  return ALL_SKILL_IDS.filter((id) => {
    const req = SKILLS[id]?.requires;
    if (!req) return false;
    return Array.isArray(req) ? req.includes(skillId) : req === skillId;
  }).map((id) => SKILLS[id]);
}
