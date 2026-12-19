export const EQUIP_SLOTS = [
  { key: 'weapon', name: '무기', icon: '⚔️' },
  { key: 'helmet', name: '투구', icon: '🪖' },
  { key: 'armor', name: '갑옷', icon: '🛡️' },
  { key: 'boots', name: '신발', icon: '🥾' },
  { key: 'accessory', name: '장신구', icon: '💍' }
];

let itemUidCounter = 1;

/**
 * Blacksmith Weapon Catalog (Currently Sword & Bow only, 4 tiers each)
 * 검: 나무 검 - 철 검 - 은 검 - 금 검
 * 활: 나무 활 - 철 활 - 은 활 - 금 활
 */
export const BLACKSMITH_WEAPONS = [
  {
    id: 'wood_sword',
    type: 'equipment',
    slot: 'weapon',
    weaponType: 'sword',
    name: '나무 검',
    icon: '🪵',
    rarity: 'common',
    rarityName: '1단계',
    rarityColor: '#cbd5e1',
    tier: 1,
    enhance: 0,
    physAtk: 5,
    magAtk: 0,
    defense: 2,
    evasion: 3,
    reach: 1.5,
    bonuses: {},
    price: 30,
    value: 30
  },
  {
    id: 'iron_sword',
    type: 'equipment',
    slot: 'weapon',
    weaponType: 'sword',
    name: '철 검',
    icon: '⚔️',
    rarity: 'uncommon',
    rarityName: '2단계',
    rarityColor: '#4ade80',
    tier: 2,
    enhance: 0,
    physAtk: 12,
    magAtk: 0,
    defense: 5,
    evasion: 6,
    reach: 1.5,
    bonuses: { str: 1 },
    price: 120,
    value: 120
  },
  {
    id: 'silver_sword',
    type: 'equipment',
    slot: 'weapon',
    weaponType: 'sword',
    name: '은 검',
    icon: '🗡️',
    rarity: 'rare',
    rarityName: '3단계',
    rarityColor: '#38bdf8',
    tier: 3,
    enhance: 0,
    physAtk: 22,
    magAtk: 0,
    defense: 9,
    evasion: 10,
    reach: 1.5,
    bonuses: { str: 2, dex: 1 },
    price: 320,
    value: 320
  },
  {
    id: 'gold_sword',
    type: 'equipment',
    slot: 'weapon',
    weaponType: 'sword',
    name: '금 검',
    icon: '👑',
    rarity: 'legendary',
    rarityName: '4단계',
    rarityColor: '#fbbf24',
    tier: 4,
    enhance: 0,
    physAtk: 36,
    magAtk: 0,
    defense: 14,
    evasion: 15,
    reach: 1.5,
    bonuses: { str: 4, dex: 2 },
    price: 720,
    value: 720
  },
  {
    id: 'wood_bow',
    type: 'equipment',
    slot: 'weapon',
    weaponType: 'bow',
    name: '나무 활',
    icon: '🏹',
    rarity: 'common',
    rarityName: '1단계',
    rarityColor: '#cbd5e1',
    tier: 1,
    enhance: 0,
    physAtk: 4,
    magAtk: 0,
    reach: 8.5,
    bonuses: {},
    price: 40,
    value: 40
  },
  {
    id: 'iron_bow',
    type: 'equipment',
    slot: 'weapon',
    weaponType: 'bow',
    name: '철 활',
    icon: '🏹',
    rarity: 'uncommon',
    rarityName: '2단계',
    rarityColor: '#4ade80',
    tier: 2,
    enhance: 0,
    physAtk: 10,
    magAtk: 0,
    reach: 8.5,
    bonuses: {},
    price: 140,
    value: 140
  },
  {
    id: 'silver_bow',
    type: 'equipment',
    slot: 'weapon',
    weaponType: 'bow',
    name: '은 활',
    icon: '🏹',
    rarity: 'rare',
    rarityName: '3단계',
    rarityColor: '#38bdf8',
    tier: 3,
    enhance: 0,
    physAtk: 19,
    magAtk: 0,
    reach: 8.5,
    bonuses: {},
    price: 350,
    value: 350
  },
  {
    id: 'gold_bow',
    type: 'equipment',
    slot: 'weapon',
    weaponType: 'bow',
    name: '금 활',
    icon: '🏹',
    rarity: 'legendary',
    rarityName: '4단계',
    rarityColor: '#fbbf24',
    tier: 4,
    enhance: 0,
    physAtk: 32,
    magAtk: 0,
    reach: 8.5,
    bonuses: {},
    price: 760,
    value: 760
  }
];

export function createBlacksmithItem(templateId) {
  const tpl = BLACKSMITH_WEAPONS.find((w) => w.id === templateId) || BLACKSMITH_WEAPONS[0];
  return {
    ...tpl,
    uid: `bs_${tpl.id}_${Date.now().toString(36)}_${itemUidCounter++}`,
    bonuses: { ...(tpl.bonuses || {}) }
  };
}

export function createStarterWeapon() {
  return createBlacksmithItem('wood_sword');
}

export function getEnhanceCost(item) {
  return Math.round(35 * Math.pow(1.55, item.enhance || 0) * (1 + ((item.tier || 1) - 1) * 0.25));
}
