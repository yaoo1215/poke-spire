import { HeldItemDefinition, PokemonType } from '../types/game';

export const HELD_ITEMS: Record<string, HeldItemDefinition> = {
  // ===== 通用携带道具 =====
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
  metronome: {
    id: 'metronome',
    name: '节拍器',
    price: 140,
    icon: '🎵',
    description: '每回合第 4 张打出的牌，回复 1 点能量并抽 1 张牌。',
  },
  sitrus_berry: {
    id: 'sitrus_berry',
    name: '文柚果',
    price: 115,
    icon: '🍋',
    description: '每场战斗首次生命值降至 50% 以下时，立刻回复 12 点生命值。',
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
  baton_pass: {
    id: 'baton_pass',
    name: '接力棒',
    price: 125,
    icon: '🥢',
    description: '每回合结束时，可以额外选择 1 张手牌保留到下回合（波克比线可叠加保留上限并同享天恩恩赐）。',
  },

  // ===== 火系专属道具 =====
  charcoal: {
    id: 'charcoal',
    name: '木炭',
    price: 110,
    icon: '🔥',
    description: '所有火系攻击牌伤害 +2。',
    onlyForType: 'fire',
  },
  wide_lens: {
    id: 'wide_lens',
    name: '广角镜',
    price: 120,
    icon: '🔍',
    description: '每次通过卡牌施加「灼烧」时，额外多施加 2 层。',
    onlyForType: 'fire',
  },
  dragon_fang: {
    id: 'dragon_fang',
    name: '龙之牙',
    price: 125,
    icon: '🦷',
    description: '战斗开始获得 6 点格挡；所有龙系与飞行系攻击牌伤害 +3。',
    onlyForType: 'fire',
  },

  // ===== 水系专属道具 =====
  mystic_water: {
    id: 'mystic_water',
    name: '神秘水滴',
    price: 115,
    icon: '💧',
    description: '所有水系攻击伤害 +1；每场战斗开始获得 1 层「水压」。',
    onlyForType: 'water',
  },
  never_melt_ice: {
    id: 'never_melt_ice',
    name: '不融冰',
    price: 120,
    icon: '❄️',
    description: '所有冰系攻击伤害 +1；每回合首次施加「寒霜」时，额外多施加 1 层寒霜。',
    onlyForType: 'water',
  },

  // ===== 草/毒系专属道具 =====
  miracle_seed: {
    id: 'miracle_seed',
    name: '奇迹种子',
    price: 115,
    icon: '🌱',
    description: '所有草系攻击伤害 +3；战斗中通过卡牌回复生命时额外 +1 HP。',
    onlyForType: 'grass',
  },
  big_root: {
    id: 'big_root',
    name: '大根茎',
    price: 115,
    icon: '🌿',
    description: '寄生种子、终极吸取等吸取类效果的回复量 +30%（向上取整，至少额外 +1）。',
    onlyForType: 'grass',
  },
  kings_rock: {
    id: 'kings_rock',
    name: '王者之证',
    price: 125,
    icon: '👑',
    description: '每回合首次触发【逆转】时，额外抽 1 张牌。',
    onlyForLine: 'snivy',
  },
  black_sludge: {
    id: 'black_sludge',
    name: '黑色污泥',
    price: 120,
    icon: '☠️',
    description: '每回合首次施加「剧毒」时，额外多施加 1 层剧毒。',
    onlyForType: 'poison',
  },

  // ===== 幽灵系专属道具 =====
  spell_tag: {
    id: 'spell_tag',
    name: '诅咒之符',
    price: 115,
    icon: '🔮',
    description: '所有幽灵系攻击伤害 +2；每次施加「诅咒」时，额外多施加 1 层诅咒。',
    onlyForType: 'ghost',
  },
  reaper_cloth: {
    id: 'reaper_cloth',
    name: '灵界之布',
    price: 125,
    icon: '🧥',
    description: '每当你进入「隐形」回合时（含第 1 回合），额外抽 1 张牌并回复 1 点能量。',
    onlyForType: 'ghost',
  },

  // ===== 超能力系专属道具 =====
  twisted_spoon: {
    id: 'twisted_spoon',
    name: '弯曲的汤匙',
    price: 115,
    icon: '🥄',
    description: '所有超能系攻击伤害 +2；每回合首次获得「念力」时额外 +1 层。',
    onlyForType: 'psychic',
  },
  mind_plate: {
    id: 'mind_plate',
    name: '神奇石板',
    price: 125,
    icon: '🔮',
    description: '每次「占卜」额外多检视 1 张牌；每回合开始对所有敌人施加 2 层「威压」。',
    onlyForType: 'psychic',
  },

  // ===== 妖精系 / 波克比线专属道具 =====
  fairy_feather: {
    id: 'fairy_feather',
    name: '妖精羽毛',
    price: 115,
    icon: '🎀',
    description: '所有妖精系攻击伤害 +2；每场战斗开始获得 6 点格挡。',
    onlyForType: 'fairy',
  },
  lucky_egg: {
    id: 'lucky_egg',
    name: '幸运蛋',
    price: 125,
    icon: '🍀',
    description: '每回合通过「天恩」保留手牌时回复 1 点生命（每回合限 1 次）；「挥指 / 命运挥指」摇出的攻击牌额外 +3 伤害。',
    onlyForLine: 'togepi',
  },

  // ===== 凤王专属道具 =====
  sacred_ash_item: {
    id: 'sacred_ash_item',
    name: '圣灰',
    price: 130,
    icon: '🔥',
    description: '「圣灰涅槃」复活后的生命值提升至 60%（原 35%），并额外对全场敌人施加 3 层灼烧。',
    onlyForLine: 'hooh',
  },
  rainbow_wing_item: {
    id: 'rainbow_wing_item',
    name: '虹色之羽',
    price: 125,
    icon: '🌈',
    description: '每回合首次触发「虹光」时，额外抽 1 张牌并获得 4 点格挡。',
    onlyForLine: 'hooh',
  },
};

export function getHeldItem(id: string): HeldItemDefinition {
  const item = HELD_ITEMS[id];
  if (!item) {
    throw new Error(`Unknown item: ${id}`);
  }
  return item;
}

export function getAvailableItems(
  ownedIds: string[],
  types?: PokemonType | PokemonType[],
  lineId?: string
): HeldItemDefinition[] {
  const typeList = types ? (Array.isArray(types) ? types : [types]) : null;
  return Object.values(HELD_ITEMS).filter(
    (item) =>
      !ownedIds.includes(item.id) &&
      (!item.onlyForType || !typeList || typeList.includes(item.onlyForType)) &&
      (!item.onlyForLine || !lineId || item.onlyForLine === lineId)
  );
}
