/**
 * Free-build active skills.
 * Players can learn skills from Skill Books (drops, chests, elites, shop)
 * and equip up to 4 skills freely regardless of weapon/stats.
 */
export const SKILLS = {
  guard_block: {
    id: 'guard_block',
    name: '가드',
    icon: '🛡️',
    style: '전사풍',
    category: 'warrior',
    damageType: 'buff',
    mpCost: 6,
    cooldown: 3.5,
    duration: 1.8,
    desc: '가장 가까운 적 방향으로 방패를 띄워 1.8초간 받는 피해를 [힘 + 강인함]만큼 감소시킵니다.'
  },
  dodge_roll: {
    id: 'dodge_roll',
    name: '긴급 구르기',
    icon: '💨',
    style: '도적/기동풍',
    category: 'rogue',
    damageType: 'buff',
    mpCost: 4,
    cooldown: 2.2,
    desc: '이동 방향으로 재빠르게 굴러 적의 공격을 무적으로 회피합니다.'
  },
  power_slash: {
    id: 'power_slash',
    name: '파워 슬래시',
    icon: '⚔️',
    style: '전사풍',
    category: 'warrior',
    damageType: 'phys',
    mpCost: 8,
    cooldown: 3.2,
    range: 72,
    arc: Math.PI * 0.85,
    scale: 1.75,
    desc: '전방 넓은 부채꼴을 힘껏 베어 강력한 물리 피해를 입힙니다.'
  },
  whirlwind: {
    id: 'whirlwind',
    name: '회전 베기',
    icon: '🌀',
    style: '전사풍',
    category: 'warrior',
    damageType: 'phys',
    mpCost: 14,
    cooldown: 5.0,
    range: 82,
    scale: 1.55,
    desc: '주변 모든 적을 360도로 베며 밀쳐냅니다.'
  },
  guard_shout: {
    id: 'guard_shout',
    name: '수호의 외침',
    icon: '✝️',
    style: '성기사풍',
    category: 'warrior',
    damageType: 'buff',
    mpCost: 15,
    cooldown: 9.0,
    range: 95,
    duration: 6.0,
    desc: '6초간 방어력을 크게 높이고 주변 적을 밀어내며 약간의 체력을 회복합니다.'
  },
  piercing_arrow: {
    id: 'piercing_arrow',
    name: '관통 사격',
    icon: '🏹',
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
  triple_shot: {
    id: 'triple_shot',
    name: '삼연사',
    icon: '🎯',
    style: '궁수풍',
    category: 'archer',
    damageType: 'phys',
    mpCost: 12,
    cooldown: 4.2,
    speed: 390,
    scale: 1.05,
    desc: '전방 부채꼴로 3발의 화살을 동시에 발사합니다.'
  },
  hawk_eye: {
    id: 'hawk_eye',
    name: '매의 표식',
    icon: '👁️',
    style: '궁수/탐험풍',
    category: 'archer',
    damageType: 'buff',
    mpCost: 12,
    cooldown: 10.0,
    duration: 7.0,
    desc: '7초간 주의력·치명타가 크게 상승하고 넓은 범위의 은신 적을 즉시 포착합니다.'
  },
  shadow_dash: {
    id: 'shadow_dash',
    name: '그림자 돌진',
    icon: '⚡',
    style: '도적풍',
    category: 'rogue',
    damageType: 'phys',
    mpCost: 11,
    cooldown: 4.5,
    distance: 135,
    scale: 1.5,
    desc: '전방으로 순식간에 돌진하며 경로 위의 적을 베어 넘깁니다.'
  },
  venom_daggers: {
    id: 'venom_daggers',
    name: '독 단검',
    icon: '🧪',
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
  smoke_step: {
    id: 'smoke_step',
    name: '연막 스텝',
    icon: '💨',
    style: '도적풍',
    category: 'rogue',
    damageType: 'buff',
    mpCost: 13,
    cooldown: 8.5,
    duration: 4.5,
    desc: '4.5초간 이동 속도와 회피력이 대폭 상승합니다.'
  },
  fireball: {
    id: 'fireball',
    name: '파이어볼',
    icon: '🔥',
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
  frost_nova: {
    id: 'frost_nova',
    name: '서리 폭발',
    icon: '❄️',
    style: '마법사풍',
    category: 'mage',
    damageType: 'mag',
    mpCost: 16,
    cooldown: 6.0,
    range: 105,
    scale: 1.45,
    slowDuration: 3.5,
    desc: '주변에 냉기를 폭발시켜 마법 피해를 주고 적을 3.5초간 둔화시킵니다.'
  },
  arcane_missiles: {
    id: 'arcane_missiles',
    name: '비전 미사일',
    icon: '🔮',
    style: '마법사풍',
    category: 'mage',
    damageType: 'mag',
    mpCost: 12,
    cooldown: 3.6,
    speed: 340,
    scale: 0.85,
    desc: '가까운 적을 자동 추적하는 비전 탄환 3발을 발사합니다.'
  }
};

export const ALL_SKILL_IDS = Object.keys(SKILLS);
