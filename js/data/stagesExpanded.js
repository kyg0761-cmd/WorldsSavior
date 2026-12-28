/**
 * Stages 3 ~ 20: Complete Multi-World Fantasy Expansion for Worlds Savior
 * Each stage defines:
 * - Distinct Act (1~4), Map Layout Type, Palette & Wall/Decor Style
 * - 3 themed regular enemies + 1 Elite mini-boss + 1 Unique Final Boss
 * - Balanced Roguelike Lv.1-entry scaling + escalating Account EXP rewards
 */

function makeEnemy({
  id, name, level, sprite, radius = 14, hp, physAtk, magAtk = 0, defense,
  hardness, toughness = 25, magDef = 0, magRes = 0.08,
  evasion, accuracy, speed, aggroRange = 250, attackRange = 36, attackCooldown = 1.45,
  ai = 'melee', stealthed = false, isElite = false, isBoss = false,
  magWeak = 1, projectileColor = '#fbbf24', projectileSpeed = 250,
  exp, gold, dropChance = 0.18
}) {
  const effHardness = typeof hardness === 'number' ? hardness : (defense || 0);
  return {
    id, name, level, sprite, radius, hp, physAtk, magAtk,
    defense: effHardness,
    hardness: effHardness,
    toughness,
    magDef,
    magRes,
    evasion, accuracy, speed, aggroRange, attackRange, attackCooldown,
    ai, stealthed, isElite, isBoss, magWeak,
    projectileColor, projectileSpeed, exp, gold, dropChance
  };
}

/**
 * Physical Body-Size HP Table (Adult human = 100 HP) for all 90 expanded enemies (Stages 3~20)!
 * Smaller creatures (spiders, imps, drones) have 42~75 HP; humanoids 90~135 HP;
 * giants/golems/wyverns 240~580 HP; colossal titans/dragons/gods 700~1100 HP.
 */
const BODY_SIZE_HP = {
  // Stage 3: Elf Forest
  s3_treant: 250, s3_spider: 45, s3_delf: 95, s3_elite: 340, s3_boss: 460,
  // Stage 4: Desert
  s4_mummy: 95, s4_scorpion: 145, s4_bandit: 98, s4_elite: 240, s4_boss: 170,
  // Stage 5: Snowfield
  s5_wolf: 82, s5_yeti: 255, s5_witch: 95, s5_elite: 330, s5_boss: 580,
  // Stage 6: Poison Swamp
  s6_lizard: 112, s6_toad: 52, s6_hydra_jr: 165, s6_elite: 115, s6_boss: 700,
  // Stage 7: Pirate Isles
  s7_pirate: 100, s7_cannoneer: 102, s7_siren: 98, s7_elite: 130, s7_boss: 820,
  // Stage 8: Volcano
  s8_salamander: 76, s8_elemental: 70, s8_knight: 175, s8_elite: 460, s8_boss: 520,
  // Stage 9: Undead Empire
  s9_skeleton: 65, s9_ghoul: 85, s9_dknight: 165, s9_elite: 380, s9_boss: 165,
  // Stage 10: Clockwork City
  s10_automaton: 120, s10_drone: 55, s10_engineer: 95, s10_elite: 450, s10_boss: 850,
  // Stage 11: Sky Islands
  s11_harpy: 72, s11_griffin: 225, s11_storm: 70, s11_elite: 135, s11_boss: 480,
  // Stage 12: Atlantis
  s12_merfolk: 110, s12_eel: 58, s12_coral: 360, s12_elite: 250, s12_boss: 920,
  // Stage 13: Vampire Domain
  s13_werewolf: 155, s13_gargoyle: 185, s13_vamp: 105, s13_elite: 125, s13_boss: 160,
  // Stage 14: Giant Plateau
  s14_ogre: 270, s14_cyclops: 350, s14_rockgiant: 440, s14_elite: 420, s14_boss: 900,
  // Stage 15: Dragon Canyon
  s15_drake: 155, s15_wyvern: 245, s15_whelp: 175, s15_elite: 450, s15_boss: 980,
  // Stage 16: Chrono Temple
  s16_wraith: 65, s16_phantom: 110, s16_keeper: 175, s16_elite: 205, s16_boss: 250,
  // Stage 17: Fallen Heaven
  s17_paladin: 118, s17_judge: 105, s17_angel: 125, s17_elite: 215, s17_boss: 240,
  // Stage 18: Demon Hell
  s18_imp: 48, s18_succubus: 95, s18_guard: 185, s18_elite: 265, s18_boss: 560,
  // Stage 19: Star Graveyard
  s19_wraith: 60, s19_comet: 68, s19_sentinel: 185, s19_elite: 255, s19_boss: 1050,
  // Stage 20: Void End
  s20_apostle: 105, s20_shadow: 100, s20_ravager: 215, s20_elite: 270, s20_boss: 1100
};

/**
 * Infers anatomical DT (단단함 / 마법 방어력) & LoL-style DR Rating (질김 -> t/(100+t)) from enemy identity:
 * - Skeleton / Bone / Lich: 0 질김 (0% — no flesh), high 단단함 (hard bone)!
 * - Golem / Statue / Clockwork / Armored Knight: very high 단단함, 0 or low 질김!
 * - Beast / Ogre / Hydra / Kraken / Dragon: high 질김 (thick hide/flesh)!
 * - Wraith / Elemental / Mage: high 마법 방어력 & 마법 저항력!
 * - Regular living creatures: 25+ 질김 (20%+), scaling with stage world strength!
 */
function inferDefenseProfile(id, name, stageNum, role, defBonus = 0, isElite = false, isBoss = false) {
  const s = Math.max(0, stageNum - 2);
  const text = `${id} ${name}`;
  const isBone = /skeleton|bone|lich|스켈레톤|해골|리치|본 드래곤/i.test(text);
  const isConstruct = /golem|statue|anubis|clock|automaton|drone|titan|gargoyle|rockgiant|obsidian|골렘|석상|태엽|타이탄|가고일|바위 거인|흑요석/i.test(text);
  const isArmored = /knight|paladin|guard|warden|sentinel|champion|gladiator|기사|성기사|친위대|수호자|파수꾼|투사/i.test(text);
  const isThickHide = /treant|yeti|toad|hydra|kraken|ogre|cyclops|dragon|wyvern|drake|leviathan|트렌트|예티|두꺼비|히드라|크라켄|오우거|사이클롭스|드래곤|와이번|고룡|리바이어던/i.test(text);
  const isEthereal = /wraith|phantom|elemental|spirit|shadow|void|망령|정령|그림자|공허/i.test(text);
  const isMagicType = role === 'mage' || /witch|siren|vamp|inquisitor|apostle|seraphim|마녀|주술사|심판관|사도|천사/i.test(text);

  let hardness = Math.round(1 + s * 0.35 + defBonus * 0.6);
  let toughness = Math.round(25 + s * 4);
  let magDef = Math.round(1 + s * 0.4);
  let magRes = Math.min(0.45, 0.08 + s * 0.01);

  if (isBone) {
    // Skeletons & bone creatures: NO soft flesh -> 0 질김 (0%), solid bone -> high 단단함!
    toughness = 0;
    hardness = Math.round((isBoss ? 22 : isElite ? 16 : 12) + s * 0.9);
    if (/lich|리치/i.test(text)) {
      magDef = Math.round(12 + s * 0.9);
      magRes = Math.min(0.55, 0.28 + s * 0.012);
    }
  } else if (isConstruct) {
    // Golems, stone statues, clockwork machines: very high 단단함, 0 질김!
    toughness = 0;
    hardness = Math.round((isBoss ? 30 : isElite ? 20 : 14) + s * 1.0 + defBonus * 0.5);
    magDef = Math.round((isBoss ? 12 : 6) + s * 0.5);
    magRes = 0.18;
  } else if (isArmored) {
    // Armored knights / guardians: strong armor (단단함) + trained flesh underneath
    toughness = Math.round((isBoss ? 90 : isElite ? 55 : 30) + s * 5);
    hardness = Math.round((isBoss ? 24 : isElite ? 16 : 10) + s * 0.8 + defBonus * 0.5);
    magDef = Math.round(5 + s * 0.45);
    magRes = 0.18;
  } else if (isThickHide) {
    // Monsters with thick hide / tough flesh / scales -> high 질김 rating
    toughness = Math.round((isBoss ? 150 : isElite ? 95 : 55) + s * 8);
    hardness = Math.round((isBoss ? 16 : isElite ? 9 : 4) + s * 0.55 + defBonus * 0.4);
    magDef = Math.round(5 + s * 0.45);
    magRes = isBoss ? 0.28 : 0.16;
  } else if (isEthereal) {
    // Spirits & wraiths: low physical hardness, moderate toughness, high magic defenses
    hardness = Math.round((isBoss ? 12 : 2) + s * 0.35);
    toughness = Math.round((isBoss ? 110 : isElite ? 60 : 25) + s * 5);
    magDef = Math.round((isBoss ? 18 : isElite ? 11 : 7) + s * 0.75);
    magRes = Math.min(0.55, (isBoss ? 0.40 : 0.28) + s * 0.01);
  } else {
    // Regular flesh-and-blood monsters (humanoid bosses stay human-sized HP but very tough!)
    toughness = Math.round((isBoss ? 160 : isElite ? 80 : 25) + s * 6);
    hardness = Math.round((isBoss ? 16 : isElite ? 8 : 1) + s * 0.4 + defBonus * 0.5);
  }

  if (isMagicType && !isBone && !isEthereal) {
    magDef = Math.round(magDef + (isBoss ? 12 : 6) + s * 0.45);
    magRes = Math.min(0.50, magRes + 0.15);
  }

  return { hardness, toughness, magDef, magRes: Number(magRes.toFixed(2)) };
}

// Compact stage & roster builder so all 18 worlds are super readable and easy to tune!
const STAGE_SPECS = [
  // =========================================================================
  // ACT 1 (Stage 3 ~ 6): 자연과 종족의 세계
  // =========================================================================
  {
    id: 3, act: 1,
    name: '제3세계: 엘프의 세계수 숲',
    subtitle: '거대한 나무 뿌리와 짙은 안개의 원시림 · 브라이어 퀸',
    description: '오염된 세계수의 뿌리와 덩굴이 얽힌 깊은 숲입니다. 짙은 숲안개 속에서 매복하는 거미와 다크 엘프 궁수를 돌파해 세계수에 기생한 브라이어 퀸을 정화하세요.',
    mapType: 'open_wilds', wallStyle: 'forest', decorStyle: 'flower',
    width: 106, height: 84, accountExpReward: 320, themeColor: '#10b981',
    campNpcPrefix: '엘프 숲',
    palette: { bg: '#0c231a', floor1: '#1c4d38', floor2: '#17402e', path: '#856b49', wall: '#0c291d', wallTop: '#115e3b', wallDetail: '#064e3b', accent: '#047857', bossFloor: '#3b1d36', campFloor: '#4d6b57' },
    zones: ['세계수 쉼터', '이끼 낀 뿌리길', '안개 덩굴 숲', '타락한 수관 지대', '세계수의 심장부'],
    enemies: [
      { id: 's3_treant', name: '타락한 트렌트', sprite: 'treant_corrupt', role: 'melee', level: 2, hpMult: 1.25, defBonus: 3, spd: 102 },
      { id: 's3_spider', name: '숲독 거미', sprite: 'forest_spider', role: 'assassin', level: 6, hpMult: 0.92, evaBonus: 8, spd: 142 },
      { id: 's3_delf', name: '다크 엘프 궁수', sprite: 'dark_elf_archer', role: 'ranged', level: 10, hpMult: 0.95, projColor: '#a855f7', spd: 124 }
    ],
    elite: { id: 's3_elite', name: '고대 가시 수호목', sprite: 'treant_elite', level: 15 },
    boss: { id: 's3_boss', name: '세계수 기생 여왕 브라이어 퀸', sprite: 'boss_briar_queen', level: 22, ai: 'boss_ring_barrage', projColor: '#c084fc' }
  },
  {
    id: 4, act: 1,
    name: '제4세계: 태양의 사막 왕국',
    subtitle: '끝없는 모래언덕과 고대 피라미드 · 황금 파라오 리치',
    description: '작열하는 태양 아래 오아시스 거점과 모래 유적이 펼쳐진 사막 세계입니다. 거대 전갈과 미라 군단을 뚫고 고대 피라미드의 황금 파라오 리치를 쓰러뜨리세요.',
    mapType: 'open_wilds', wallStyle: 'desert', decorStyle: 'cactus',
    width: 108, height: 84, accountExpReward: 400, themeColor: '#eab308',
    campNpcPrefix: '오아시스',
    palette: { bg: '#3b2610', floor1: '#c29855', floor2: '#b38948', path: '#8c6936', wall: '#785223', wallTop: '#a17332', wallDetail: '#5c3c16', accent: '#0284c7', bossFloor: '#543518', campFloor: '#d4b475' },
    zones: ['오아시스 거점', '황금 모래언덕', '전갈 협곡', '저주받은 피라미드 외곽', '태양왕의 현실'],
    enemies: [
      { id: 's4_mummy', name: '미라 전사', sprite: 'mummy_warrior', role: 'melee', level: 3, hpMult: 1.2, defBonus: 3, spd: 108 },
      { id: 's4_scorpion', name: '거대 사막 전갈', sprite: 'desert_scorpion', role: 'assassin', level: 7, hpMult: 1.0, spd: 138 },
      { id: 's4_bandit', name: '모래폭풍 도적', sprite: 'sand_bandit', role: 'ranged', level: 11, hpMult: 0.95, projColor: '#facc15', spd: 128 }
    ],
    elite: { id: 's4_elite', name: '아누비스 석상 수호병', sprite: 'anubis_guard', level: 16 },
    boss: { id: 's4_boss', name: '황금 파라오 리치 아문-라', sprite: 'boss_pharaoh_lich', level: 24, ai: 'boss_triple_slam', projColor: '#fde047' }
  },
  {
    id: 5, act: 1,
    name: '제5세계: 혹한의 북방 설원',
    subtitle: '얼어붙은 호수와 눈보라 협곡 · 서리 거인 군주',
    description: '얼어붙은 설원과 바이킹 변경 마을이 눈보라에 잠겨 있습니다. 서리 늑대와 예티, 얼음 마녀를 물리치고 만년설 정상에 군림한 서리 거인 군주를 격파하세요.',
    mapType: 'open_wilds', wallStyle: 'ice', decorStyle: 'snow',
    width: 108, height: 84, accountExpReward: 480, themeColor: '#38bdf8',
    campNpcPrefix: '설원 요새',
    palette: { bg: '#0c1e33', floor1: '#93b4d1', floor2: '#82a5c4', path: '#5c7c99', wall: '#1e3a5f', wallTop: '#38bdf8', wallDetail: '#0f2942', accent: '#0ea5e9', bossFloor: '#1d3557', campFloor: '#64748b' },
    zones: ['바이킹 화로 요새', '백설 들판', '얼어붙은 호수', '눈보라 빙하 협곡', '서리 거인의 왕좌'],
    enemies: [
      { id: 's5_wolf', name: '서리 늑대', sprite: 'frost_wolf', role: 'assassin', level: 4, hpMult: 0.95, spd: 146 },
      { id: 's5_yeti', name: '설산 예티', sprite: 'snow_yeti', role: 'melee', level: 8, hpMult: 1.35, defBonus: 4, spd: 112 },
      { id: 's5_witch', name: '얼음 마녀', sprite: 'ice_witch', role: 'mage', level: 12, hpMult: 0.95, projColor: '#67e8f9', spd: 106 }
    ],
    elite: { id: 's5_elite', name: '빙결 맘모스 전사', sprite: 'frost_champion', level: 17 },
    boss: { id: 's5_boss', name: '서리 거인 군주', sprite: 'boss_frost_giant', level: 26, ai: 'boss_triple_slam', projColor: '#38bdf8' }
  },
  {
    id: 6, act: 1,
    name: '제6세계: 독안개 늪지대',
    subtitle: '나무 다리와 진흙 늪의 미궁 · 삼두 늪지 히드라',
    description: '맹독이 피어오르는 늪지대 위로 좁은 나무 다리가 이어져 있습니다. 리자드맨과 독두꺼비, 히드라 유체를 헤치고 늪의 주인 삼두 히드라를 쓰러뜨리세요.',
    mapType: 'island_bridges', wallStyle: 'swamp', decorStyle: 'flower',
    width: 104, height: 84, accountExpReward: 560, themeColor: '#84cc16',
    campNpcPrefix: '늪지 야영지',
    palette: { bg: '#0f1c11', floor1: '#2e4a2b', floor2: '#263d23', path: '#785a3a', wall: '#162b19', wallTop: '#3f6212', wallDetail: '#0f1f11', accent: '#4d7c0f', bossFloor: '#2c3d18', campFloor: '#5c4d3c' },
    zones: ['고지대 횃불 야영지', '진흙 둑길', '독안개 습지 섬', '마녀의 늪 군락', '히드라의 독연못'],
    enemies: [
      { id: 's6_lizard', name: '늪지 리자드맨', sprite: 'lizardman', role: 'melee', level: 5, hpMult: 1.15, spd: 122 },
      { id: 's6_toad', name: '맹독 두꺼비', sprite: 'poison_toad', role: 'bomber', level: 9, hpMult: 1.1, projColor: '#84cc16', spd: 104 },
      { id: 's6_hydra_jr', name: '히드라 유체', sprite: 'hydra_spawn', role: 'ranged', level: 13, hpMult: 1.1, projColor: '#22c55e', spd: 118 }
    ],
    elite: { id: 's6_elite', name: '독안개 대주술사', sprite: 'swamp_witch', level: 18 },
    boss: { id: 's6_boss', name: '삼두 늪지 히드라', sprite: 'boss_hydra', level: 28, ai: 'boss_ring_barrage', projColor: '#84cc16' }
  },

  // =========================================================================
  // ACT 2 (Stage 7 ~ 11): 원소와 문명의 전쟁
  // =========================================================================
  {
    id: 7, act: 2,
    name: '제7세계: 폭풍의 해적 군도',
    subtitle: '부교로 이어진 해적 섬들 · 심해 괴수 크라켄',
    description: '거친 파도 위 여러 섬을 나무 부교로 이은 해적 군도입니다. 해적 선원과 포수, 인어 주술사를 뚫고 폭풍의 바다에서 깨어난 심해 괴수 크라켄을 격퇴하세요.',
    mapType: 'island_bridges', wallStyle: 'ocean', decorStyle: 'pebble',
    width: 106, height: 84, accountExpReward: 660, themeColor: '#06b6d4',
    campNpcPrefix: '항구 요새',
    palette: { bg: '#082032', floor1: '#b89f6d', floor2: '#a89060', path: '#7c5532', wall: '#0c3654', wallTop: '#0284c7', wallDetail: '#07243b', accent: '#0ea5e9', bossFloor: '#164e63', campFloor: '#8c7250' },
    zones: ['자유 항구 부두', '난파선 모래섬', '해적 정박지', '폭풍 포격 지대', '크라켄의 소용돌이'],
    enemies: [
      { id: 's7_pirate', name: '해적 선원', sprite: 'pirate_blade', role: 'melee', level: 6, hpMult: 1.1, spd: 128 },
      { id: 's7_cannoneer', name: '해적 대포 포수', sprite: 'pirate_bomber', role: 'bomber', level: 10, hpMult: 1.0, projColor: '#f97316', spd: 114 },
      { id: 's7_siren', name: '폭풍 인어 주술사', sprite: 'siren_mage', role: 'mage', level: 14, hpMult: 0.98, projColor: '#38bdf8', spd: 118 }
    ],
    elite: { id: 's7_elite', name: '붉은 수염 해적 선장', sprite: 'pirate_captain', level: 19 },
    boss: { id: 's7_boss', name: '심해 괴수 크라켄', sprite: 'boss_kraken', level: 30, ai: 'boss_ring_barrage', projColor: '#06b6d4' }
  },
  {
    id: 8, act: 2,
    name: '제8세계: 화산과 흑요석 요새',
    subtitle: '용암 강과 무너지는 돌다리 · 화산의 마왕 이프리트',
    description: '끓어오르는 용암 강 위로 흑요석 다리가 놓인 불타는 세계입니다. 화염 정령과 살라맨더, 용암 기사를 격파하고 분화구 정상의 화산 마왕을 쓰러뜨리세요.',
    mapType: 'island_bridges', wallStyle: 'lava', decorStyle: 'ember',
    width: 106, height: 84, accountExpReward: 760, themeColor: '#ef4444',
    campNpcPrefix: '흑요석 진지',
    palette: { bg: '#240b08', floor1: '#3b2421', floor2: '#301d1b', path: '#5c4038', wall: '#7c1d12', wallTop: '#f97316', wallDetail: '#dc2626', accent: '#f97316', bossFloor: '#54140e', campFloor: '#4f3a36' },
    zones: ['내열 흑요석 진지', '재가 내리는 길', '용암 대장간 지대', '화염 요새 다리', '이프리트 분화구'],
    enemies: [
      { id: 's8_salamander', name: '화염 살라맨더', sprite: 'salamander', role: 'assassin', level: 7, hpMult: 1.05, spd: 140 },
      { id: 's8_elemental', name: '화염 정령', sprite: 'fire_elemental', role: 'mage', level: 11, hpMult: 1.0, projColor: '#f97316', spd: 118 },
      { id: 's8_knight', name: '용암 기사', sprite: 'lava_knight', role: 'melee', level: 15, hpMult: 1.35, defBonus: 6, spd: 116 }
    ],
    elite: { id: 's8_elite', name: '흑요석 화염 거신', sprite: 'obsidian_giant', level: 20 },
    boss: { id: 's8_boss', name: '화산의 마왕 이프리트 로드', sprite: 'boss_ifrit', level: 32, ai: 'boss_dash_nova', projColor: '#f97316' }
  },
  {
    id: 9, act: 2,
    name: '제9세계: 망자의 폐허 제국',
    subtitle: '무너진 대성당과 끝없는 공동묘지 · 아크리치',
    description: '죽음의 저주로 멸망해 망자들의 제국이 된 폐허입니다. 해골 군단과 구울, 데스나이트를 베어 넘기고 대성당 안쪽의 불멸 대강령술사를 정화하세요.',
    mapType: 'gothic_fortress', wallStyle: 'stone', decorStyle: 'bone',
    width: 106, height: 84, accountExpReward: 860, themeColor: '#a855f7',
    campNpcPrefix: '성화 예배당',
    palette: { bg: '#100d17', floor1: '#2d2838', floor2: '#252130', path: '#4a4357', wall: '#1a1724', wallTop: '#475569', wallDetail: '#0f172a', accent: '#7c3aed', bossFloor: '#341a47', campFloor: '#474259' },
    zones: ['성화 예배당', '망자의 외곽 묘지', '납골당 회랑', '폐허 대성당 광장', '아크리치의 제단'],
    enemies: [
      { id: 's9_skeleton', name: '스켈레톤 병사', sprite: 'skeleton_soldier', role: 'melee', level: 8, hpMult: 1.05, spd: 124 },
      { id: 's9_ghoul', name: '탐식 구울', sprite: 'crypt_ghoul', role: 'assassin', level: 12, hpMult: 1.0, spd: 144 },
      { id: 's9_dknight', name: '데스나이트', sprite: 'death_knight', role: 'melee', level: 16, hpMult: 1.4, defBonus: 7, spd: 120 }
    ],
    elite: { id: 's9_elite', name: '무덤 수호자 본 드래곤 유체', sprite: 'bone_warden', level: 22 },
    boss: { id: 's9_boss', name: '불멸의 대강령술사 아크리치', sprite: 'boss_archlich', level: 34, ai: 'boss_ring_barrage', projColor: '#c084fc' }
  },
  {
    id: 10, act: 2,
    name: '제10세계: 강철 시계탑 도시',
    subtitle: '톱니바퀴 미로와 증기 공장 · 거대 태엽 타이탄',
    description: '폭주한 기계 군단이 장악한 스팀펑크 시계탑 도시입니다. 태엽 병사와 증기 드론, 광기 공학자들을 돌파해 시계탑 심장부의 거대 태엽 타이탄을 멈추세요.',
    mapType: 'ant_mine', wallStyle: 'clockwork', decorStyle: 'gear',
    width: 102, height: 82, accountExpReward: 980, themeColor: '#f59e0b',
    campNpcPrefix: '정비소 거점',
    palette: { bg: '#171412', floor1: '#3f3830', floor2: '#363029', path: '#6b583e', wall: '#241e18', wallTop: '#92400e', wallDetail: '#451a03', accent: '#f59e0b', bossFloor: '#4d3319', campFloor: '#574c3f' },
    zones: ['지하 정비소', '증기 파이프 구역', '톱니바퀴 조립실', '대시계탑 내부 회랑', '크로노스 기어 심장부'],
    enemies: [
      { id: 's10_automaton', name: '태엽 병사', sprite: 'clock_soldier', role: 'melee', level: 9, hpMult: 1.25, defBonus: 6, spd: 118 },
      { id: 's10_drone', name: '증기 포격 드론', sprite: 'steam_drone', role: 'ranged', level: 13, hpMult: 1.0, projColor: '#fbbf24', spd: 132 },
      { id: 's10_engineer', name: '광기 공학자', sprite: 'mad_engineer', role: 'bomber', level: 17, hpMult: 1.05, projColor: '#f97316', spd: 118 }
    ],
    elite: { id: 's10_elite', name: '황동 증기 골렘', sprite: 'brass_colossus', level: 23 },
    boss: { id: 's10_boss', name: '거대 태엽 타이탄 크로노스 기어', sprite: 'boss_clock_titan', level: 36, ai: 'boss_triple_slam', projColor: '#f59e0b' }
  },
  {
    id: 11, act: 2,
    name: '제11세계: 천공의 부유 섬',
    subtitle: '구름 위 부유 섬과 바람 다리 · 폭풍의 천둥새',
    description: '하늘 높이 떠 있는 부유 섬들이 무지개 빛 바람 다리로 이어진 천공 세계입니다. 하피와 그리핀, 폭풍 정령을 물리치고 뇌운 정상에서 폭풍의 천둥새와 맞서세요.',
    mapType: 'island_bridges', wallStyle: 'sky', decorStyle: 'crystal',
    width: 106, height: 84, accountExpReward: 1100, themeColor: '#60a5fa',
    campNpcPrefix: '천공 정거장',
    palette: { bg: '#172554', floor1: '#cbd5e1', floor2: '#b8c7db', path: '#7dd3fc', wall: '#1e3a8a', wallTop: '#93c5fd', wallDetail: '#1d4ed8', accent: '#38bdf8', bossFloor: '#1e3a5f', campFloor: '#e2e8f0' },
    zones: ['비행선 정거장', '흰구름 부유섬', '하피의 바람 절벽', '뇌운 폭풍 다리', '천둥새의 둥지'],
    enemies: [
      { id: 's11_harpy', name: '폭풍 하피', sprite: 'sky_harpy', role: 'assassin', level: 10, hpMult: 1.0, evaBonus: 10, spd: 148 },
      { id: 's11_griffin', name: '천공 그리핀', sprite: 'sky_griffin', role: 'melee', level: 14, hpMult: 1.25, spd: 136 },
      { id: 's11_storm', name: '번개 정령', sprite: 'storm_elemental', role: 'mage', level: 18, hpMult: 1.0, projColor: '#fde047', spd: 124 }
    ],
    elite: { id: 's11_elite', name: '폭풍 날개 발키리', sprite: 'storm_valkyrie', level: 24 },
    boss: { id: 's11_boss', name: '폭풍의 천둥새 썬더버드', sprite: 'boss_thunderbird', level: 38, ai: 'boss_dash_nova', projColor: '#fde047' }
  },

  // =========================================================================
  // ACT 3 (Stage 12 ~ 16): 신화와 어둠의 영역
  // =========================================================================
  {
    id: 12, act: 3,
    name: '제12세계: 가라앉은 아틀란티스',
    subtitle: '빛나는 진주 기둥의 수중 도시 · 심해의 폭군 리바이어던',
    description: '깊은 바닷속에 잠긴 고대 수중 문명 아틀란티스입니다. 심해어인과 전기뱀장어, 산호 골렘을 돌파해 해저 신전을 지배하는 리바이어던을 쓰러뜨리세요.',
    mapType: 'island_bridges', wallStyle: 'abyss_sea', decorStyle: 'crystal',
    width: 106, height: 84, accountExpReward: 1240, themeColor: '#14b8a6',
    campNpcPrefix: '진주 돔 거점',
    palette: { bg: '#041c24', floor1: '#155e75', floor2: '#114e61', path: '#2dd4bf', wall: '#062c38', wallTop: '#0d9488', wallDetail: '#042029', accent: '#14b8a6', bossFloor: '#134e4a', campFloor: '#1e6b78' },
    zones: ['진주 보호막 돔', '산호초 대로', '침몰한 아틀란티스 광장', '심해 해구 신전', '리바이어던의 심연'],
    enemies: [
      { id: 's12_merfolk', name: '심해어인 창병', sprite: 'deep_merfolk', role: 'melee', level: 11, hpMult: 1.15, spd: 128 },
      { id: 's12_eel', name: '고압 전기뱀장어', sprite: 'electric_eel', role: 'mage', level: 15, hpMult: 1.0, projColor: '#38bdf8', spd: 136 },
      { id: 's12_coral', name: '산호 골렘', sprite: 'coral_golem', role: 'melee', level: 19, hpMult: 1.45, defBonus: 9, spd: 108 }
    ],
    elite: { id: 's12_elite', name: '아틀란티스 심해 수호자', sprite: 'atlantis_warden', level: 25 },
    boss: { id: 's12_boss', name: '심해의 폭군 리바이어던', sprite: 'boss_leviathan', level: 40, ai: 'boss_ring_barrage', projColor: '#2dd4bf' }
  },
  {
    id: 13, act: 3,
    name: '제13세계: 붉은 달의 흡혈귀 영지',
    subtitle: '고딕 대저택과 핏빛 정원 · 진조 뱀파이어 로드',
    description: '영원한 붉은 달이 떠 있는 저주받은 밤의 영지입니다. 늑대인간과 가고일, 흡혈 귀족들을 뚫고 고딕 대성채 깊숙한 곳의 진조 블라드와 결전을 벌이세요.',
    mapType: 'gothic_fortress', wallStyle: 'crimson_stone', decorStyle: 'flower',
    width: 108, height: 86, accountExpReward: 1380, themeColor: '#e11d48',
    campNpcPrefix: '은빛 성당',
    palette: { bg: '#17070d', floor1: '#331822', floor2: '#29121a', path: '#5c2b3b', wall: '#1f0b12', wallTop: '#881337', wallDetail: '#4c0519', accent: '#e11d48', bossFloor: '#4a0d1f', campFloor: '#4a2b36' },
    zones: ['은빛 십자 성당', '안개 낀 야간 마을', '핏빛 장미 정원', '고딕 대저택 회랑', '진조의 붉은 알현실'],
    enemies: [
      { id: 's13_werewolf', name: '붉은 달 늑대인간', sprite: 'werewolf', role: 'assassin', level: 12, hpMult: 1.15, spd: 148 },
      { id: 's13_gargoyle', name: '석상 가고일', sprite: 'gargoyle', role: 'melee', level: 16, hpMult: 1.35, defBonus: 8, spd: 126 },
      { id: 's13_vamp', name: '흡혈 귀족', sprite: 'vampire_noble', role: 'mage', level: 20, hpMult: 1.1, projColor: '#f43f5e', spd: 132 }
    ],
    elite: { id: 's13_elite', name: '핏빛 백작부인 카밀라', sprite: 'vampire_countess', level: 26 },
    boss: { id: 's13_boss', name: '진조 뱀파이어 로드 블라드', sprite: 'boss_vampire_lord', level: 42, ai: 'boss_dash_nova', projColor: '#f43f5e' }
  },
  {
    id: 14, act: 3,
    name: '제14세계: 거인들의 황폐한 고원',
    subtitle: '거대한 검과 석상의 황야 · 고대 전쟁신 타이탄',
    description: '신화 시대 거인들의 거대한 무기가 꽂혀 있는 장엄한 황야입니다. 오우거와 사이클롭스, 바위 거인을 쓰러뜨리고 원형 투기장의 고대 전쟁신 타이탄에 도전하세요.',
    mapType: 'open_wilds', wallStyle: 'canyon', decorStyle: 'pebble',
    width: 110, height: 86, accountExpReward: 1520, themeColor: '#d97706',
    campNpcPrefix: '고원 야영지',
    palette: { bg: '#211710', floor1: '#6e523a', floor2: '#614731', path: '#8c6f52', wall: '#3b291d', wallTop: '#78563c', wallDetail: '#291c13', accent: '#d97706', bossFloor: '#4f3422', campFloor: '#7a6450' },
    zones: ['고원 탐색대 기지', '부러진 검의 평원', '사이클롭스 계곡', '거석 석상 지대', '거인의 원형 투기장'],
    enemies: [
      { id: 's14_ogre', name: '황야 오우거', sprite: 'plateau_ogre', role: 'melee', level: 13, hpMult: 1.4, defBonus: 7, spd: 118 },
      { id: 's14_cyclops', name: '외눈 사이클롭스', sprite: 'cyclops', role: 'bomber', level: 17, hpMult: 1.35, projColor: '#d97706', spd: 112 },
      { id: 's14_rockgiant', name: '바위 거인', sprite: 'rock_giant', role: 'melee', level: 21, hpMult: 1.55, defBonus: 10, spd: 106 }
    ],
    elite: { id: 's14_elite', name: '황금 투구 거인 투사', sprite: 'titan_gladiator', level: 27 },
    boss: { id: 's14_boss', name: '고대 전쟁신 타이탄', sprite: 'boss_war_titan', level: 44, ai: 'boss_triple_slam', projColor: '#f59e0b' }
  },
  {
    id: 15, act: 3,
    name: '제15세계: 용들의 협곡',
    subtitle: '깎아지른 용의 뼈 무덤 · 홍련의 고룡 엘더 드래곤',
    description: '불타는 유성이 떨어지는 거대한 용들의 협곡입니다. 와이번과 드래곤뉴트, 화염 새끼 용을 넘어 협곡 최심부의 홍련의 고룡과 운명을 건 결전을 치르세요.',
    mapType: 'open_wilds', wallStyle: 'lava', decorStyle: 'bone',
    width: 110, height: 86, accountExpReward: 1680, themeColor: '#dc2626',
    campNpcPrefix: '용사냥꾼 기지',
    palette: { bg: '#1c0c0a', floor1: '#4d2b24', floor2: '#42241e', path: '#70493c', wall: '#2b120e', wallTop: '#991b1b', wallDetail: '#450a0a', accent: '#ef4444', bossFloor: '#591611', campFloor: '#5e463e' },
    zones: ['용사냥꾼 전초기지', '용뼈 협곡 입구', '와이번 절벽 지대', '불타는 용의 계곡', '홍련 고룡의 둥지'],
    enemies: [
      { id: 's15_drake', name: '드래곤뉴트 전사', sprite: 'dragonnewt', role: 'melee', level: 14, hpMult: 1.25, defBonus: 8, spd: 132 },
      { id: 's15_wyvern', name: '협곡 와이번', sprite: 'canyon_wyvern', role: 'assassin', level: 18, hpMult: 1.15, spd: 148 },
      { id: 's15_whelp', name: '홍련 새끼 용', sprite: 'fire_whelp', role: 'mage', level: 22, hpMult: 1.15, projColor: '#ef4444', spd: 128 }
    ],
    elite: { id: 's15_elite', name: '용혈의 비룡 군주', sprite: 'crimson_drake', level: 29 },
    boss: { id: 's15_boss', name: '홍련의 고룡 엘더 드래곤', sprite: 'boss_elder_dragon', level: 46, ai: 'boss_void_cataclysm', projColor: '#ef4444' }
  },
  {
    id: 16, act: 3,
    name: '제16세계: 뒤틀린 시간의 사원',
    subtitle: '과거와 미래가 뒤섞인 기하학 미궁 · 시간의 감시자',
    description: '황금빛 고대 신전과 무너진 미래의 폐허가 뒤섞인 시간의 미궁입니다. 모래시계 망령과 환영 기사를 뚫고 시간축을 지배하는 크로노스 워든을 쓰러뜨리세요.',
    mapType: 'ant_mine', wallStyle: 'chrono', decorStyle: 'crystal',
    width: 104, height: 84, accountExpReward: 1840, themeColor: '#8b5cf6',
    campNpcPrefix: '시간의 틈',
    palette: { bg: '#110d21', floor1: '#2e264d', floor2: '#261f42', path: '#b49449', wall: '#1a1433', wallTop: '#6366f1', wallDetail: '#312e81', accent: '#a855f7', bossFloor: '#3b245e', campFloor: '#4d4173' },
    zones: ['정지된 시간의 쉼터', '과거의 황금 회랑', '모래시계 미궁', '미래의 붕괴 구역', '영원의 시간 왕좌'],
    enemies: [
      { id: 's16_wraith', name: '모래시계 망령', sprite: 'time_wraith', role: 'mage', level: 15, hpMult: 1.1, projColor: '#a855f7', spd: 130 },
      { id: 's16_phantom', name: '환영 기사', sprite: 'phantom_knight', role: 'assassin', level: 19, hpMult: 1.2, evaBonus: 10, spd: 146 },
      { id: 's16_keeper', name: '시간 수호자', sprite: 'time_keeper', role: 'melee', level: 23, hpMult: 1.35, defBonus: 9, spd: 126 }
    ],
    elite: { id: 's16_elite', name: '시공 균열의 집행자', sprite: 'chrono_enforcer', level: 30 },
    boss: { id: 's16_boss', name: '시간의 감시자 크로노스 워든', sprite: 'boss_chrono_warden', level: 48, ai: 'boss_dash_nova', projColor: '#c084fc' }
  },

  // =========================================================================
  // ACT 4 (Stage 17 ~ 20): 차원의 끝과 세계의 구원
  // =========================================================================
  {
    id: 17, act: 4,
    name: '제17세계: 타락한 백은 천계',
    subtitle: '검은 균열로 오염된 신들의 궁전 · 타락한 대천사 세라핌',
    description: '찬란했던 대리석과 황금의 천계가 공허의 균열에 침식되었습니다. 타락 천사와 빛의 심판관을 넘어, 백은 궁전 최상층의 타락한 대천사 세라핌을 해방하세요.',
    mapType: 'gothic_fortress', wallStyle: 'heaven', decorStyle: 'crystal',
    width: 108, height: 86, accountExpReward: 2000, themeColor: '#fde047',
    campNpcPrefix: '백은 성소',
    palette: { bg: '#1a1a2e', floor1: '#cbd5e1', floor2: '#bcc8d9', path: '#eab308', wall: '#475569', wallTop: '#f8fafc', wallDetail: '#94a3b8', accent: '#facc15', bossFloor: '#3d3428', campFloor: '#e2e8f0' },
    zones: ['순백의 성소', '대리석 회랑', '타락한 심판의 뜰', '황금 날개의 성벽', '세라핌의 백은 옥좌'],
    enemies: [
      { id: 's17_paladin', name: '성기사 영혼', sprite: 'spirit_paladin', role: 'melee', level: 16, hpMult: 1.35, defBonus: 10, spd: 128 },
      { id: 's17_judge', name: '빛의 심판관', sprite: 'light_inquisitor', role: 'mage', level: 20, hpMult: 1.15, projColor: '#fef08a', spd: 126 },
      { id: 's17_angel', name: '타락 천사', sprite: 'fallen_angel', role: 'assassin', level: 24, hpMult: 1.25, spd: 150 }
    ],
    elite: { id: 's17_elite', name: '검은 날개 치천사', sprite: 'dark_cherub', level: 32 },
    boss: { id: 's17_boss', name: '타락한 대천사 세라핌', sprite: 'boss_seraphim', level: 50, ai: 'boss_void_cataclysm', projColor: '#fde047' }
  },
  {
    id: 18, act: 4,
    name: '제18세계: 심연의 악마 지옥',
    subtitle: '핏빛 대지와 유황 불기둥의 마계 · 칠죄종 대마왕 아바돈',
    description: '유황 불기둥이 솟구치고 마왕의 성채가 겹겹이 둘러싼 심연의 지옥입니다. 임프와 서큐버스, 지옥 친위대를 격파하고 칠죄종 대마왕 아바돈을 심판하세요.',
    mapType: 'gothic_fortress', wallStyle: 'hell', decorStyle: 'ember',
    width: 110, height: 86, accountExpReward: 2180, themeColor: '#f43f5e',
    campNpcPrefix: '결계 진영',
    palette: { bg: '#170407', floor1: '#3b1016', floor2: '#300b11', path: '#6b1d28', wall: '#210509', wallTop: '#9f1239', wallDetail: '#4c0519', accent: '#f43f5e', bossFloor: '#520a14', campFloor: '#4d2128' },
    zones: ['성광 결계 진영', '유황 불길 외곽', '욕망의 마계 회랑', '칠죄종 요새 내성', '아바돈의 지옥 옥좌'],
    enemies: [
      { id: 's18_imp', name: '지옥 임프', sprite: 'hell_imp', role: 'ranged', level: 17, hpMult: 1.1, projColor: '#fb7185', spd: 138 },
      { id: 's18_succubus', name: '심연 서큐버스', sprite: 'succubus', role: 'assassin', level: 21, hpMult: 1.2, evaBonus: 12, spd: 150 },
      { id: 's18_guard', name: '지옥 군주 친위대', sprite: 'hell_guard', role: 'melee', level: 25, hpMult: 1.45, defBonus: 11, spd: 130 }
    ],
    elite: { id: 's18_elite', name: '지옥불 심판 마장군', sprite: 'hell_general', level: 34 },
    boss: { id: 's18_boss', name: '칠죄종 대마왕 아바돈', sprite: 'boss_abaddon', level: 52, ai: 'boss_void_cataclysm', projColor: '#f43f5e' }
  },
  {
    id: 19, act: 4,
    name: '제19세계: 별들의 무덤',
    subtitle: '부서진 행성과 은하 성운 회랑 · 아스트랄 드래곤',
    description: '수많은 멸망한 별들의 파편이 우주 성운 위로 이어진 성계 회랑입니다. 성간 망령과 혜성 정령, 별의 파수꾼을 물리치고 별을 삼키는 아스트랄 드래곤을 격파하세요.',
    mapType: 'cosmic_fracture', wallStyle: 'cosmos', decorStyle: 'star',
    width: 110, height: 88, accountExpReward: 2350, themeColor: '#818cf8',
    campNpcPrefix: '성간 방주',
    palette: { bg: '#050614', floor1: '#1e2147', floor2: '#171938', path: '#4f46e5', wall: '#090b1f', wallTop: '#312e81', wallDetail: '#1e1b4b', accent: '#818cf8', bossFloor: '#2e1a59', campFloor: '#2c3163' },
    zones: ['성간 방주 거점', '부서진 위성 파편', '은하수 성운 다리', '초신성 잔해 지대', '별을 삼키는 자의 영역'],
    enemies: [
      { id: 's19_wraith', name: '성간 망령', sprite: 'astral_wraith', role: 'assassin', level: 18, hpMult: 1.2, spd: 150 },
      { id: 's19_comet', name: '혜성 정령', sprite: 'comet_spirit', role: 'mage', level: 22, hpMult: 1.2, projColor: '#38bdf8', spd: 134 },
      { id: 's19_sentinel', name: '별의 파수꾼', sprite: 'star_sentinel', role: 'melee', level: 26, hpMult: 1.45, defBonus: 12, spd: 132 }
    ],
    elite: { id: 's19_elite', name: '은하 수호 성신', sprite: 'nebula_warden', level: 36 },
    boss: { id: 's19_boss', name: '별을 삼키는 자 아스트랄 드래곤', sprite: 'boss_astral_dragon', level: 55, ai: 'boss_void_cataclysm', projColor: '#818cf8' }
  },
  {
    id: 20, act: 4,
    name: '제20세계: 공허의 종말 왕좌',
    subtitle: '모든 세계의 파편이 뒤섞인 최종 공간 · 공허의 신 보이드 엔드',
    description: '초원·광산·사막·용암·성계의 파편이 뒤섞여 무너져 내리는 차원의 끝입니다. 공허의 사도와 세계의 그림자를 넘어, 모든 세계를 삼키려는 공허의 신 보이드 엔드를 쓰러뜨리고 다중 우주를 구원하세요!',
    mapType: 'cosmic_fracture', wallStyle: 'void', decorStyle: 'star',
    width: 112, height: 88, accountExpReward: 2800, themeColor: '#e879f9',
    campNpcPrefix: '최후의 영혼 성소',
    palette: { bg: '#07030d', floor1: '#231438', floor2: '#1b0f2e', path: '#701a75', wall: '#0d0617', wallTop: '#4a044e', wallDetail: '#2e1065', accent: '#e879f9', bossFloor: '#3b0764', campFloor: '#362152' },
    zones: ['최후의 영혼 성소', '뒤섞인 세계의 파편', '공허 침식 회랑', '이전 세계들의 그림자', '공허의 종말 왕좌'],
    enemies: [
      { id: 's20_apostle', name: '공허의 사도', sprite: 'void_apostle', role: 'mage', level: 19, hpMult: 1.25, projColor: '#e879f9', spd: 136 },
      { id: 's20_shadow', name: '세계의 그림자', sprite: 'world_shadow', role: 'assassin', level: 23, hpMult: 1.3, evaBonus: 12, spd: 152 },
      { id: 's20_ravager', name: '차원 파괴자', sprite: 'void_ravager', role: 'melee', level: 27, hpMult: 1.5, defBonus: 13, spd: 134 }
    ],
    elite: { id: 's20_elite', name: '종말의 전령 오메가', sprite: 'void_herald', level: 38 },
    boss: { id: 's20_boss', name: '세계 포식자 공허의 신 보이드 엔드', sprite: 'boss_void_end', level: 60, ai: 'boss_void_cataclysm', projColor: '#e879f9' }
  }
];

export const EXTRA_ENEMY_TYPES = {};
export const EXTRA_STAGES = [];

for (const sp of STAGE_SPECS) {
  const s = sp.id;
  // Gentle Lv.1-entry scaling curve (each stage gets progressively tougher yet always playable from Lv.1!)
  const stageScale = 1 + (s - 2) * 0.085;
  const bossScale = 1 + (s - 2) * 0.14;

  const regIds = [];
  sp.enemies.forEach((ed, idx) => {
    regIds.push(ed.id);
    const bodyHp = BODY_SIZE_HP[ed.id] || 100;
    const baseAtk = Math.round(14 * stageScale * (1 + idx * 0.18));
    const isMag = ed.role === 'mage' || ed.role === 'bomber';
    const isRanged = ed.role === 'ranged' || isMag;

    const defProf = inferDefenseProfile(ed.id, ed.name, s, ed.role, ed.defBonus || 0, false, false);
    EXTRA_ENEMY_TYPES[ed.id] = makeEnemy({
      id: ed.id,
      name: ed.name,
      level: ed.level,
      sprite: ed.sprite,
      radius: bodyHp >= 220 ? 17 : bodyHp >= 140 ? 15 : bodyHp <= 65 ? 12 : 14,
      hp: bodyHp,
      physAtk: isMag ? Math.round(baseAtk * 0.55) : baseAtk,
      magAtk: isMag ? Math.round(baseAtk * 1.1) : 0,
      defense: defProf.hardness,
      hardness: defProf.hardness,
      toughness: defProf.toughness,
      magDef: defProf.magDef,
      magRes: defProf.magRes,
      evasion: Math.round(14 + idx * 5 + (s - 2) * 0.45 + (ed.evaBonus || 0)),
      accuracy: Math.round(23 + idx * 5 + (s - 2) * 0.8),
      speed: ed.spd || 124,
      aggroRange: isRanged ? 285 : 250,
      attackRange: ed.role === 'assassin' ? 132 : isRanged ? 200 : 38,
      attackCooldown: ed.role === 'assassin' ? 1.95 : isRanged ? 1.65 : 1.35,
      ai: ed.role === 'assassin' ? 'assassin_dash' : ed.role,
      stealthed: ed.role === 'assassin' && s >= 9,
      projectileColor: ed.projectileColor || ed.projColor || '#fbbf24',
      projectileSpeed: ed.role === 'bomber' ? 225 : 265,
      exp: Math.round((24 + idx * 12) * (1 + (s - 2) * 0.12)),
      gold: [Math.round(5 + idx * 3 + s * 0.6), Math.round(10 + idx * 5 + s * 1.1)],
      dropChance: 0.17
    });
  });

  // Stage Elite Mini-Boss (HP reflects true anatomical body size!)
  const eliteDef = inferDefenseProfile(sp.elite.id, sp.elite.name, s, 'elite', 4, true, false);
  const eliteHp = BODY_SIZE_HP[sp.elite.id] || 240;
  EXTRA_ENEMY_TYPES[sp.elite.id] = makeEnemy({
    id: sp.elite.id,
    name: sp.elite.name,
    level: sp.elite.level,
    sprite: sp.elite.sprite,
    radius: eliteHp >= 300 ? 22 : eliteHp >= 180 ? 19 : 16,
    hp: eliteHp,
    physAtk: Math.round(32 * stageScale),
    magAtk: Math.round(26 * stageScale),
    defense: eliteDef.hardness,
    hardness: eliteDef.hardness,
    toughness: eliteDef.toughness,
    magDef: eliteDef.magDef,
    magRes: eliteDef.magRes,
    evasion: Math.round(16 + (s - 2) * 0.4),
    accuracy: Math.round(34 + (s - 2) * 1.0),
    speed: 118,
    aggroRange: 300,
    attackRange: 48,
    attackCooldown: 1.25,
    ai: 'elite_charge',
    isElite: true,
    exp: Math.round(170 * (1 + (s - 2) * 0.14)),
    gold: [Math.round(36 + s * 4), Math.round(58 + s * 6)],
    dropChance: 1.0
  });

  // Stage Final Boss (HP reflects true anatomical body size!)
  const bossDef = inferDefenseProfile(sp.boss.id, sp.boss.name, s, 'boss', 6, false, true);
  const bossHp = BODY_SIZE_HP[sp.boss.id] || 500;
  EXTRA_ENEMY_TYPES[sp.boss.id] = makeEnemy({
    id: sp.boss.id,
    name: sp.boss.name,
    level: sp.boss.level,
    sprite: sp.boss.sprite,
    radius: bossHp >= 800 ? 31 : bossHp >= 450 ? 27 : 22,
    hp: bossHp,
    physAtk: Math.round(52 * stageScale),
    magAtk: Math.round(44 * stageScale),
    defense: bossDef.hardness,
    hardness: bossDef.hardness,
    toughness: bossDef.toughness,
    magDef: bossDef.magDef,
    magRes: bossDef.magRes,
    evasion: Math.round(18 + Math.min(14, (s - 2) * 0.5)),
    accuracy: Math.round(44 + (s - 2) * 1.15),
    speed: 120 + Math.min(18, Math.floor(s / 2)),
    aggroRange: 410,
    attackRange: 58,
    attackCooldown: 1.25,
    ai: sp.boss.ai || 'boss_ring_barrage',
    isBoss: true,
    projectileColor: sp.boss.projColor || '#facc15',
    exp: Math.round(620 * (1 + (s - 2) * 0.15)),
    gold: [Math.round(140 + s * 12), Math.round(210 + s * 18)],
    dropChance: 1.0
  });

  EXTRA_STAGES.push({
    id: sp.id,
    act: sp.act,
    name: sp.name,
    subtitle: sp.subtitle,
    description: sp.description,
    mapType: sp.mapType,
    wallStyle: sp.wallStyle,
    decorStyle: sp.decorStyle,
    campNpcPrefix: sp.campNpcPrefix,
    width: sp.width,
    height: sp.height,
    accountExpReward: sp.accountExpReward,
    recommendedText: `${sp.act}부 세계 · 계정 경험치 +${sp.accountExpReward}`,
    bossId: sp.boss.id,
    eliteId: sp.elite.id,
    themeColor: sp.themeColor,
    palette: sp.palette,
    zones: [
      { id: 'camp', name: sp.zones[0], danger: '안전', dangerClass: 'safe', tier: 0 },
      { id: 'zone1', name: sp.zones[1], danger: '위험도 ★', dangerClass: 'low', tier: 1, enemies: [regIds[0], regIds[1]] },
      { id: 'zone2', name: sp.zones[2], danger: '위험도 ★★', dangerClass: 'mid', tier: 2, enemies: [regIds[0], regIds[1], regIds[2]] },
      { id: 'zone3', name: sp.zones[3], danger: '위험도 ★★★', dangerClass: 'high', tier: 3, enemies: [regIds[1], regIds[2]] },
      { id: 'boss_arena', name: sp.zones[4], danger: '최종 보스', dangerClass: 'boss', tier: 4, enemies: [sp.boss.id] }
    ]
  });
}
