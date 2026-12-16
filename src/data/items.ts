import { HeldItemDefinition } from '../types/game';

export const HELD_ITEMS: Record<string, HeldItemDefinition> = {
  charcoal: {
    id: 'charcoal',
    name: '木炭',
    price: 110,
    icon: '🔥',
    description: '所有火系攻击牌伤害 +2。',
  },
  leftovers: {
    id: 'leftovers',
    name: '吃剩的东西',
    price: 120,
    icon: '🍎',
    description: '每回合结束时，回复 2 点生命值。',
  },
  life_orb: {
    id: 'life_orb',
    name: '生命宝珠',
    price: 135,
    icon: '🔮',
    description: '所有攻击牌伤害 +3，但每次打出攻击牌失去 1 点生命值。',
  },
  focus_sash: {
    id: 'focus_sash',
    name: '气势披带',
    price: 125,
    icon: '🧣',
    description: '每场战斗 1 次，受到致命伤害时以 1 HP 存活并获得 12 点格挡。',
  },
  rocky_helmet: {
    id: 'rocky_helmet',
    name: '凸凸头盔',
    price: 115,
    icon: '🪖',
    description: '受到敌人攻击时，对攻击者反弹 4 点伤害。',
  },
  shell_bell: {
    id: 'shell_bell',
    name: '贝壳之铃',
    price: 105,
    icon: '🐚',
    description: '每场战斗胜利后，额外回复 8 点生命值。',
  },
  muscle_band: {
    id: 'muscle_band',
    name: '力量头带',
    price: 130,
    icon: '🥋',
    description: '每场战斗开始时，获得 2 层「力量」。',
  },
  light_clay: {
    id: 'light_clay',
    name: '光之黏土',
    price: 105,
    icon: '🧱',
    description: '每回合首次打出技能牌时，额外获得 3 点格挡。',
  },
  amulet_coin: {
    id: 'amulet_coin',
    name: '护符金币',
    price: 95,
    icon: '🪙',
    description: '战斗胜利获得的金币提高 40%。',
  },
  quick_claw: {
    id: 'quick_claw',
    name: '先制之爪',
    price: 110,
    icon: '⚡',
    description: '每场战斗的第 1 回合额外抽 2 张牌。',
  },
  wide_lens: {
    id: 'wide_lens',
    name: '广角镜',
    price: 120,
    icon: '🔍',
    description: '每次通过卡牌施加「灼烧」时，额外多施加 2 层。',
  },
  metronome: {
    id: 'metronome',
    name: '节拍器',
    price: 140,
    icon: '🎵',
    description: '每回合第 4 张打出的牌，回复 1 点能量并抽 1 张牌（连击流神器）。',
  },
  sitrus_berry: {
    id: 'sitrus_berry',
    name: '文柚果',
    price: 115,
    icon: '🍋',
    description: '每场战斗首次生命值降至 50% 以下时，立刻回复 12 点生命值。',
  },
  dragon_fang: {
    id: 'dragon_fang',
    name: '龙之牙',
    price: 125,
    icon: '🦷',
    description: '战斗开始获得 6 点格挡；所有龙系与飞行系攻击牌伤害 +3。',
  },
  expert_belt: {
    id: 'expert_belt',
    name: '达人带',
    price: 130,
    icon: '🎗️',
    description: '在精英战、四天王与冠军战中，所有攻击牌伤害 +3。',
  },
  white_herb: {
    id: 'white_herb',
    name: '白色香草',
    price: 110,
    icon: '🌿',
    description: '完全免疫敌人施加的「虚弱」效果。',
  },
};

export function getHeldItem(id: string): HeldItemDefinition {
  const item = HELD_ITEMS[id];
  if (!item) {
    throw new Error(`Unknown item: ${id}`);
  }
  return item;
}

export function getAvailableItems(ownedIds: string[]): HeldItemDefinition[] {
  return Object.values(HELD_ITEMS).filter((item) => !ownedIds.includes(item.id));
}
