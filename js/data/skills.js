/**
 * Free-build Active & Passive Skills with 1~4 Tier Tech-Tree Prerequisites.
 * Higher-tier skills only appear in Bonus Skill Card drafts once their prerequisite skill is learned!
 */
export const SKILLS = {
  // =========================================================================
  // 1. MELEE COMBAT BASIC LINE (가드 -> 스매시 -> 겨루기 -> 넉백)
  // =========================================================================
  guard_block: {
    id: 'guard_block',
    name: '가드',
    icon: '🛡️',
    kind: 'active',
    tier: 1,
    requires: null,
    style: '근접 전투',
    category: 'warrior',
    damageType: 'buff',
    mpCost: 0,
    cooldown: 10.0,
    duration: 10.0,
    desc: '10초간 가장 가까운 적을 천천히 추적하는 전방 방벽을 전개해 정면에서 들어오는 피해를 [(힘+강인함)×45%+]만큼 감소시킵니다.'
  },
  melee_smash: {
    id: 'melee_smash',
    name: '스매시',
    icon: '💥',
    kind: 'active',
    tier: 2,
    requires: 'guard_block',
    style: '근접 전투',
    category: 'warrior',
    damageType: 'phys',
    mpCost: 0,
    cooldown: 4.2,
    range: 64,
    arc: Math.PI * 0.45,
    scale: 2.35,
    desc: '전방 단일 대상에게 온 힘을 실어 강하게 내리쳐 막대한 물리 피해를 입힙니다.'
  },
  grapple_hold: {
    id: 'grapple_hold',
    name: '겨루기',
    icon: '🤼',
    kind: 'active',
    tier: 3,
    requires: 'melee_smash',
    style: '근접 전투',
    category: 'warrior',
    damageType: 'phys',
    mpCost: 0,
    cooldown: 7.0,
    range: 72,
    baseDuration: 2.5,
    durationPerLv: 1.0,
    tickScale: 0.65,
    desc: '단일 적에게 명중 시 제압해 일정 시간 동안 지속 피해를 입힙니다. [내 힘 vs 상대의 힘+손놀림+민첩성]에 따라 상대가 도중 탈출할 수 있으며, 최대 지속 시간은 스킬 레벨에 비례합니다.'
  },
  knockback_passive: {
    id: 'knockback_passive',
    name: '넉백',
    icon: '💨',
    kind: 'passive',
    tier: 4,
    requires: 'grapple_hold',
    style: '근접 전투',
    category: 'warrior',
    desc: '[패시브] 모든 일반 근접 공격 및 근접 공격 스킬에 적용됩니다. [내 힘 - 상대의 (힘+강인함)] 차이만큼 적을 강하게 밀쳐냅니다.'
  },

  // =========================================================================
  // 1-B. COUNTER / PARRY LINE (흘리기 -> 패링 -> 응수 / 수호의 외침)
  // =========================================================================
  deflect_stance: {
    id: 'deflect_stance',
    name: '흘리기',
    icon: '🔰',
    kind: 'active',
    tier: 1,
    requires: null,
    style: '방어/반격',
    category: 'warrior',
    damageType: 'buff',
    mpCost: 0,
    cooldown: 6.0,
    duration: 3.0,
    desc: '3초간 적의 공격을 흘려보낼 태세를 갖춰 회피력이 [손놀림×1.0 + 12] 상승하며, 회피 성공 시 주변 적에게 역습 피해를 입힙니다.'
  },
  parry_passive: {
    id: 'parry_passive',
    name: '패링',
    icon: '🤺',
    kind: 'passive',
    tier: 2,
    requires: 'deflect_stance',
    style: '방어/반격',
    category: 'warrior',
    desc: '[패시브] 손놀림에 비례해 회피력(손놀림×0.8+)이 상승합니다.'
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
    requires: 'deflect_stance',
    style: '성기사풍',
    category: 'warrior',
    damageType: 'buff',
    mpCost: 0,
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
    weaponReq: 'sword',
    style: '검술',
    category: 'warrior',
    damageType: 'phys',
    mpCost: 0,
    cooldown: 3.2,
    range: 72,
    arc: Math.PI * 0.85,
    scale: 1.75,
    maxTargets: 3,
    desc: '[검 전용] 전방 넓은 부채꼴을 힘껏 베어 최대 3마리의 적에게 강력한 물리 피해를 입힙니다.'
  },
  keen_edge: {
    id: 'keen_edge',
    name: '예리한 칼날',
    icon: '🗡️',
    kind: 'passive',
    tier: 2,
    requires: 'power_slash',
    weaponReq: 'sword',
    style: '검술',
    category: 'warrior',
    desc: '[패시브 · 검 전용] 검 장착 시 물리 공격력 +15%(레벨당 +8%) 및 치명타 확률 +6%(레벨당 +3%)가 상승합니다.'
  },
  whirlwind: {
    id: 'whirlwind',
    name: '회전 베기',
    icon: '🌀',
    kind: 'active',
    tier: 2,
    requires: 'power_slash',
    weaponReq: 'sword',
    style: '검술',
    category: 'warrior',
    damageType: 'phys',
    mpCost: 0,
    cooldown: 5.0,
    range: 82,
    scale: 1.55,
    maxTargets: 4,
    desc: '[검 전용] 주변의 가까운 적 최대 4마리를 360도로 강하게 베어 넘깁니다.'
  },
  aura_blade: {
    id: 'aura_blade',
    name: '검기 숙련',
    icon: '🌊',
    kind: 'passive',
    tier: 3,
    requires: 'keen_edge',
    weaponReq: 'sword',
    style: '상급 검술',
    category: 'warrior',
    desc: '[패시브 · 검 전용] 검에 기운을 실어 검 사거리 +0.5m(레벨당 +0.25m), 검 공격속도 +12%(레벨당 +6%)가 증가합니다.'
  },
  wind_cleave: {
    id: 'wind_cleave',
    name: '바람 가르기',
    icon: '🌪️',
    kind: 'passive',
    tier: 4,
    requires: 'aura_blade',
    weaponReq: 'sword',
    style: '전설 검술',
    category: 'warrior',
    desc: '[패시브 · 검 전용] 검으로 일반 공격을 할 때마다 전방으로 날아가는 날카로운 검풍 투사체(사거리 6.5m, 물공 75%+, 비관통)를 추가로 발사합니다.'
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
    weaponReq: 'bow',
    style: '궁수풍',
    category: 'archer',
    damageType: 'phys',
    mpCost: 0,
    cooldown: 3.8,
    speed: 440,
    scale: 1.65,
    pierce: true,
    desc: '[활 전용] 일직선상의 모든 적을 꿰뚫는 고속 화살을 발사합니다.'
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
    mpCost: 0,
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
    weaponReq: 'bow',
    style: '궁수풍',
    category: 'archer',
    desc: '[패시브 · 활 전용] 활 장착 시 주의력에 비례해 치명타 확률이 상승(주의력×0.45%+)하며, 사거리가 +1.0m(레벨당 +0.5m) 늘어납니다.'
  },
  triple_shot: {
    id: 'triple_shot',
    name: '삼연사',
    icon: '🔱',
    kind: 'active',
    tier: 2,
    requires: 'piercing_arrow',
    weaponReq: 'bow',
    style: '궁수풍',
    category: 'archer',
    damageType: 'phys',
    mpCost: 0,
    cooldown: 4.2,
    speed: 390,
    scale: 1.05,
    desc: '[활 전용] 전방 부채꼴로 3발의 화살을 동시에 발사합니다.'
  },

  // =========================================================================
  // 4. ROGUE / MOBILITY LINE (긴급 구르기 / 질주 -> 가벼운 발놀림 -> 질풍 보법, 그림자 돌진, 연막 스텝)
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
    mpCost: 0,
    cooldown: 2.2,
    desc: '이동 방향으로 재빠르게 굴러 적의 공격을 무적으로 회피합니다.'
  },
  sprint_step: {
    id: 'sprint_step',
    name: '질주',
    icon: '🏃',
    kind: 'active',
    tier: 1,
    requires: null,
    style: '도적/기동풍',
    category: 'rogue',
    damageType: 'buff',
    mpCost: 0,
    cooldown: 8.0,
    duration: 4.5,
    desc: '4.5초간 민첩성에 비례해 이동 속도가 [18% + 민첩×0.8%](레벨당 +4%) 상승합니다.'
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
    mpCost: 0,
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
    requires: ['dodge_roll', 'sprint_step'],
    style: '도적/기동풍',
    category: 'rogue',
    desc: '[패시브] 민첩성에 비례해 상시 이동 속도가 [8% + 민첩×0.6%](레벨당 +4% + 민첩×0.2%) 상승하고, 회피력(민첩×0.5+)이 증가합니다.'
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
    mpCost: 0,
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
    requires: ['dodge_roll', 'sprint_step'],
    style: '도적풍',
    category: 'rogue',
    damageType: 'buff',
    mpCost: 0,
    cooldown: 8.5,
    duration: 4.5,
    desc: '4.5초간 민첩성에 비례해 이동 속도가 [24% + 민첩×0.9%](레벨당 +5%) 상승하고 회피력이 [18 + 민첩×0.5] 대폭 증가합니다.'
  },
  wind_walker: {
    id: 'wind_walker',
    name: '질풍 보법',
    icon: '🍃',
    kind: 'passive',
    tier: 3,
    requires: 'fleet_foot',
    style: '상급 기동술',
    category: 'rogue',
    desc: '[패시브] 민첩성에 비례해 상시 이동 속도가 추가로 [12% + 민첩×0.8%](레벨당 +5% + 민첩×0.25%) 상승하며, 회피 성공 시 3초간 이동 속도가 15% 더 빨라집니다.'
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
    mpCost: 26,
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
    mpCost: 22,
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
    requires: ['fireball', 'arcane_missiles', 'jolt'],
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
    mpCost: 30,
    cooldown: 6.0,
    range: 105,
    scale: 1.45,
    slowDuration: 3.5,
    desc: '주변에 냉기를 폭발시켜 마법 피해를 주고 적을 3.5초간 둔화시킵니다.'
  },

  // =========================================================================
  // 6. LIGHTNING MAGIC LINE (졸트 -> 일렉트릭볼 -> 체인 라이트닝 -> 천둥의 뇌광)
  // =========================================================================
  jolt: {
    id: 'jolt',
    name: '졸트',
    icon: '⚡',
    kind: 'active',
    tier: 1,
    requires: null,
    style: '전기 마법',
    category: 'mage',
    damageType: 'mag',
    mpCost: 16,
    cooldown: 2.4,
    speed: 520,
    scale: 1.35,
    desc: '적을 빠르게 추적해 감전시키는 고속 전기 투사체를 발사합니다.'
  },
  electric_ball: {
    id: 'electric_ball',
    name: '일렉트릭볼',
    icon: '🔵',
    kind: 'active',
    tier: 2,
    requires: 'jolt',
    style: '전기 마법',
    category: 'mage',
    damageType: 'mag',
    mpCost: 28,
    cooldown: 5.0,
    speed: 145,
    scale: 1.85,
    subScale: 0.65,
    zapRadius: 118,
    zapInterval: 0.42,
    desc: '직선으로 천천히 날아가는 거대한 전기 구체를 발사합니다. 직격 시 강한 피해를 주며, 비행 중 지근거리 적들에게 자동으로 작은 전격탄을 계속 발사합니다.'
  },
  chain_lightning: {
    id: 'chain_lightning',
    name: '체인 라이트닝',
    icon: '🌩️',
    kind: 'active',
    tier: 3,
    requires: 'electric_ball',
    style: '상급 전기 마법',
    category: 'mage',
    damageType: 'mag',
    mpCost: 36,
    cooldown: 5.5,
    scale: 1.75,
    maxChains: 5,
    chainRange: 180,
    desc: '가장 가까운 적에게 강력한 번개를 내리꽂고, 주변 적들에게 최대 5회(+레벨당 1회) 연쇄 전이됩니다.'
  },
  thunder_beam: {
    id: 'thunder_beam',
    name: '오버플로우',
    icon: '☄️',
    kind: 'active',
    tier: 4,
    requires: 'chain_lightning',
    style: '전설 전기 마법',
    category: 'mage',
    damageType: 'mag',
    mpCost: 18,
    mpPerSec: 24,
    cooldown: 6.5,
    beamRange: 340,
    beamWidth: 26,
    tickScale: 0.45,
    desc: '다른 공격·스킬을 누르기 전까지 마나가 바닥날 때까지 두꺼운 전격 광선을 지속 발사합니다. 목표가 쓰러지면 자동으로 다음 적을 조준합니다.'
  },

  // =========================================================================
  // 7. CRITICAL HIT / WEAKPOINT LINE (급소 포착 -> 약점 집중 / 치명적 일격 -> 처형자의 감각)
  // =========================================================================
  vital_eye: {
    id: 'vital_eye',
    name: '급소 포착',
    icon: '🎯',
    kind: 'passive',
    tier: 1,
    requires: null,
    style: '치명타/급소',
    category: 'archer',
    desc: '[패시브] 손놀림과 주의력의 영향을 받아 치명타 확률이 [(손놀림+주의력)×0.55%](레벨당 계수 +0.2%) 생성됩니다.'
  },
  weakpoint_focus: {
    id: 'weakpoint_focus',
    name: '약점 집중',
    icon: '⚡',
    kind: 'active',
    tier: 2,
    requires: 'vital_eye',
    style: '치명타/급소',
    category: 'archer',
    damageType: 'buff',
    mpCost: 0,
    cooldown: 9.0,
    duration: 5.0,
    desc: '5초간 적의 급소를 집중 조준해 치명타 확률 +18%(레벨당 +5%), 치명타 피해 배율 +0.30x 상승합니다.'
  },
  fatal_precision: {
    id: 'fatal_precision',
    name: '치명적 일격',
    icon: '💥',
    kind: 'passive',
    tier: 3,
    requires: 'vital_eye',
    style: '상급 치명타',
    category: 'archer',
    desc: '[패시브] 치명타 피해 배율이 +0.35x(레벨당 +0.15x) 증가하며, 치명타 발동 시 예리함 +15%(레벨당 +5%)가 추가 적용됩니다.'
  },
  executioner_edge: {
    id: 'executioner_edge',
    name: '처형자의 감각',
    icon: '☠️',
    kind: 'passive',
    tier: 4,
    requires: 'fatal_precision',
    style: '전설 치명타',
    category: 'archer',
    desc: '[패시브] HP가 50% 이하인 적에게 치명타 확률 +25%(레벨당 +8%)가 추가되며, 치명타 적중 시 잃은 체력 비율만큼 추가 피해(+최대 40%)를 입힙니다.'
  },

  // =========================================================================
  // 8. VITALITY / FORTITUDE LINE (강철 체질 -> 재생의 숨결 / 정화의 포효 -> 거인의 혈통 -> 불굴의 생명)
  // =========================================================================
  iron_constitution: {
    id: 'iron_constitution',
    name: '강철 체질',
    icon: '❤️',
    kind: 'passive',
    tier: 1,
    requires: null,
    style: '강인함/생명력',
    category: 'warrior',
    desc: '[패시브] 강인함에 비례해 최대 HP가 [강인함×2.5](레벨당 +1.0) 추가 증가하고, 디버프 지속시간·피해가 [15% + 강인함×0.8%](레벨당 +6%) 감소합니다.'
  },
  vital_regen: {
    id: 'vital_regen',
    name: '재생의 숨결',
    icon: '🌿',
    kind: 'passive',
    tier: 2,
    requires: 'iron_constitution',
    style: '강인함/회복',
    category: 'warrior',
    desc: '[패시브] 야외에서도 매초 [0.4 + 강인함×0.08](레벨당 +0.25 + 강인함×0.03)씩 HP가 자연 회복되며, 마을 회복 속도와 물약 회복량이 +20%(레벨당 +10%) 증가합니다.'
  },
  purify_vigor: {
    id: 'purify_vigor',
    name: '정화의 포효',
    icon: '✨',
    kind: 'active',
    tier: 2,
    requires: 'iron_constitution',
    style: '강인함/정화',
    category: 'warrior',
    damageType: 'buff',
    mpCost: 0,
    cooldown: 11.0,
    duration: 5.0,
    desc: '즉시 모든 디버프(독·둔화)를 정화하고 강인함에 비례해 HP를 [10 + 강인함×1.2](레벨당 +강인함×0.4) 회복하며, 5초간 디버프 저항이 +40% 증가합니다.'
  },
  giant_blood: {
    id: 'giant_blood',
    name: '거인의 혈통',
    icon: '🗿',
    kind: 'passive',
    tier: 3,
    requires: 'vital_regen',
    style: '상급 강인함',
    category: 'warrior',
    desc: '[패시브] 최대 HP가 추가로 [+20% + 강인함×2](레벨당 +8% + 강인함×1) 증가하며, HP 40% 이하일 때 재생의 숨결 회복량이 2배가 됩니다.'
  },
  undying_body: {
    id: 'undying_body',
    name: '불굴의 생명',
    icon: '🔥',
    kind: 'passive',
    tier: 4,
    requires: 'giant_blood',
    style: '전설 강인함',
    category: 'warrior',
    desc: '[패시브] 강인함에 비례해 질김이 [강인함×2](레벨당 +강인함×0.8) 추가 상승하며, 치명상을 입을 때 60초마다 1회 HP 35%로 버텨내고 디버프를 모두 해제합니다.'
  }
};

export const WEAPON_REQ_LABELS = {
  sword: '⚔️ 검 전용',
  bow: '🏹 활 전용'
};

export const SKILL_TREE_GROUPS = [
  {
    id: 'melee_basic',
    title: '🥊 근접 전투 계열',
    color: '#fb923c',
    subtitle: '방벽 가드 · 강타 스매시 · 제압 겨루기 · 힘 비례 넉백',
    paths: [
      ['guard_block', 'melee_smash', 'grapple_hold', 'knockback_passive']
    ]
  },
  {
    id: 'defense',
    title: '🤺 방어 / 반격 계열',
    color: '#38bdf8',
    subtitle: '공격 흘리기 · 손놀림 패링 & 확정 치명타 응수',
    paths: [
      ['deflect_stance', 'parry_passive', 'riposte_passive'],
      ['deflect_stance', 'guard_shout']
    ]
  },
  {
    id: 'sword',
    title: '⚔️ 검술 계열',
    color: '#f97316',
    subtitle: '검 장착 시에만 발동 · 4단계 검풍 해금',
    paths: [
      ['power_slash', 'keen_edge', 'aura_blade', 'wind_cleave'],
      ['power_slash', 'whirlwind']
    ]
  },
  {
    id: 'vitality',
    title: '❤️ 강인함 / 생명력 계열',
    color: '#ec4899',
    subtitle: '디버프 경감·정화 · 강인함 비례 최대 HP 증가 · 야외/물약 회복력 강화',
    paths: [
      ['iron_constitution', 'vital_regen', 'giant_blood', 'undying_body'],
      ['iron_constitution', 'purify_vigor']
    ]
  },
  {
    id: 'critical',
    title: '🎯 치명타 / 급소 계열',
    color: '#fbbf24',
    subtitle: '손놀림·주의력 비례 치명타 해금 · 약점 집중 · 급소 관통 · 처형',
    paths: [
      ['vital_eye', 'fatal_precision', 'executioner_edge'],
      ['vital_eye', 'weakpoint_focus']
    ]
  },
  {
    id: 'archer',
    title: '🏹 궁술 계열',
    color: '#4ade80',
    subtitle: '사격 스킬은 활 장착 시에만 발동',
    paths: [
      ['piercing_arrow', 'eagle_focus'],
      ['piercing_arrow', 'triple_shot'],
      ['hawk_eye']
    ]
  },
  {
    id: 'rogue',
    title: '💨 도적 / 기동 계열',
    color: '#94a3b8',
    subtitle: '질주 · 민첩 비례 이동속도 패시브 · 구르기 회피 & 독 단검',
    paths: [
      ['sprint_step', 'fleet_foot', 'wind_walker'],
      ['dodge_roll', 'fleet_foot', 'wind_walker'],
      ['sprint_step', 'smoke_step'],
      ['dodge_roll', 'shadow_dash'],
      ['venom_daggers']
    ]
  },
  {
    id: 'lightning',
    title: '⚡ 전기 마법 계열',
    color: '#facc15',
    subtitle: '고속 추적 졸트 · 구체 · 연쇄 번개 · 지속 오버플로우',
    paths: [
      ['jolt', 'electric_ball', 'chain_lightning', 'thunder_beam']
    ]
  },
  {
    id: 'arcane',
    title: '🔥 화염 / 비전 마법 계열',
    color: '#c084fc',
    subtitle: '범위 폭발 · 추적 탄환 · 마력 공명',
    paths: [
      ['fireball', 'frost_nova'],
      ['fireball', 'mana_resonance'],
      ['arcane_missiles', 'mana_resonance']
    ]
  }
];

export const ALL_SKILL_IDS = Object.keys(SKILLS);

export const SKILL_TIER_MIN_LEVEL = {
  1: 0,
  2: 10,
  3: 20,
  4: 30
};

export function getSkillMinLevel(skillId) {
  const sk = SKILLS[skillId];
  if (!sk) return 0;
  return SKILL_TIER_MIN_LEVEL[sk.tier] ?? 0;
}

export function isSkillUnlocked(skillId, learnedSkills = [], playerLevel = Infinity) {
  const sk = SKILLS[skillId];
  if (!sk) return false;
  const minLv = SKILL_TIER_MIN_LEVEL[sk.tier] ?? 0;
  if (playerLevel < minLv) return false;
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
