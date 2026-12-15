import { CardDefinition } from '../types/game';

/**
 * 牌库架构：
 * 1. pool: 'starter'         -> 所有宝可梦通用的基础牌（抓、格挡）
 * 2. pool: 'type:fire'       -> 火属性共通牌池（未来所有火系精灵可共享）
 * 3. pool: 'signature:xxx'   -> 特定宝可梦进化线的专属招牌技
 */
export const CARD_DEFINITIONS: Record<string, CardDefinition> = {
  // ===== 初始基础牌 =====
  scratch: {
    id: 'scratch',
    name: '抓',
    pool: 'starter',
    element: 'normal',
    cardType: 'attack',
    rarity: 'starter',
    cost: 1,
    target: 'enemy',
    base: { damage: 6 },
    upgraded: { damage: 9 },
    description: (u) => `对目标造成 ${u ? 9 : 6} 点伤害。`,
  },
  guard: {
    id: 'guard',
    name: '格挡',
    pool: 'starter',
    element: 'normal',
    cardType: 'skill',
    rarity: 'starter',
    cost: 1,
    target: 'self',
    base: { block: 5 },
    upgraded: { block: 8 },
    description: (u) => `获得 ${u ? 8 : 5} 点格挡。`,
  },

  // ===== 火属性共通牌池 (type:fire) =====
  ember: {
    id: 'ember',
    name: '火花',
    pool: 'type:fire',
    element: 'fire',
    cardType: 'attack',
    rarity: 'common',
    cost: 1,
    target: 'enemy',
    base: { damage: 6, burn: 3 },
    upgraded: { damage: 8, burn: 5 },
    description: (u) => `造成 ${u ? 8 : 6} 点伤害，施加 ${u ? 5 : 3} 层「灼烧」。`,
  },
  will_o_wisp: {
    id: 'will_o_wisp',
    name: '鬼火',
    pool: 'type:fire',
    element: 'fire',
    cardType: 'skill',
    rarity: 'common',
    cost: 1,
    target: 'enemy',
    base: { burn: 5, weak: 1 },
    upgraded: { burn: 8, weak: 2 },
    description: (u) => `施加 ${u ? 8 : 5} 层「灼烧」和 ${u ? 2 : 1} 层「虚弱」。`,
  },
  flame_charge: {
    id: 'flame_charge',
    name: '蓄能焰袭',
    pool: 'type:fire',
    element: 'fire',
    cardType: 'attack',
    rarity: 'common',
    cost: 1,
    target: 'enemy',
    base: { damage: 6, draw: 1 },
    upgraded: { damage: 8, draw: 2 },
    description: (u) => `造成 ${u ? 8 : 6} 点伤害，抽 ${u ? 2 : 1} 张牌。`,
  },
  flame_shield: {
    id: 'flame_shield',
    name: '火焰护盾',
    pool: 'type:fire',
    element: 'fire',
    cardType: 'skill',
    rarity: 'common',
    cost: 1,
    target: 'self',
    base: { block: 7, bonusBlockIfTargetBurned: 3 },
    upgraded: { block: 10, bonusBlockIfTargetBurned: 4 },
    description: (u) =>
      `获得 ${u ? 10 : 7} 点格挡。若场上有敌人处于「灼烧」，额外获得 ${u ? 4 : 3} 点格挡。`,
  },
  fire_spin: {
    id: 'fire_spin',
    name: '火焰漩涡',
    pool: 'type:fire',
    element: 'fire',
    cardType: 'attack',
    rarity: 'uncommon',
    cost: 1,
    target: 'all_enemies',
    base: { damage: 5, burn: 3 },
    upgraded: { damage: 7, burn: 5 },
    description: (u) => `对所有敌人造成 ${u ? 7 : 5} 点伤害，并施加 ${u ? 5 : 3} 层「灼烧」。`,
  },
  flamethrower: {
    id: 'flamethrower',
    name: '喷射火焰',
    pool: 'type:fire',
    element: 'fire',
    cardType: 'attack',
    rarity: 'uncommon',
    cost: 2,
    target: 'enemy',
    base: { damage: 14, burn: 4 },
    upgraded: { damage: 19, burn: 6 },
    description: (u) => `造成 ${u ? 19 : 14} 点伤害，施加 ${u ? 6 : 4} 层「灼烧」。`,
  },
  sunny_day: {
    id: 'sunny_day',
    name: '大晴天',
    pool: 'type:fire',
    element: 'fire',
    cardType: 'power',
    rarity: 'uncommon',
    cost: 1,
    target: 'self',
    exhaust: true,
    base: { strength: 2, sunnyBurnPerTurn: 2 },
    upgraded: { strength: 3, sunnyBurnPerTurn: 3 },
    description: (u) =>
      `【能力】获得 ${u ? 3 : 2} 层「力量」，每回合开始对所有敌人施加 ${u ? 3 : 2} 层「灼烧」。`,
  },
  flare_detonate: {
    id: 'flare_detonate',
    name: '爆焰引燃',
    pool: 'type:fire',
    element: 'fire',
    cardType: 'skill',
    rarity: 'rare',
    cost: 1,
    target: 'enemy',
    base: { burnTriggerTimes: 2 },
    upgraded: { burnTriggerTimes: 3 },
    description: (u) => `立刻结算目标身上「灼烧」伤害 ${u ? 3 : 2} 次（不消耗灼烧层数）。`,
  },

  // ===== 小火龙线专属技 (signature:charmander) =====
  dragon_rage: {
    id: 'dragon_rage',
    name: '龙之怒',
    pool: 'signature:charmander',
    element: 'dragon',
    cardType: 'attack',
    rarity: 'uncommon',
    cost: 1,
    target: 'enemy',
    base: { damage: 9, vulnerable: 1, ignoreWeak: true },
    upgraded: { damage: 13, vulnerable: 2, ignoreWeak: true },
    description: (u) =>
      `造成 ${u ? 13 : 9} 点伤害（无视虚弱），并施加 ${u ? 2 : 1} 层「易伤」。`,
  },
  dragon_dance: {
    id: 'dragon_dance',
    name: '龙之舞',
    pool: 'signature:charmander',
    element: 'dragon',
    cardType: 'skill',
    rarity: 'uncommon',
    cost: 1,
    target: 'self',
    base: { strength: 2, block: 4 },
    upgraded: { strength: 3, block: 6 },
    description: (u) => `获得 ${u ? 3 : 2} 层「力量」和 ${u ? 6 : 4} 点格挡。`,
  },
  fire_blast: {
    id: 'fire_blast',
    name: '大字爆炎',
    pool: 'signature:charmander',
    element: 'fire',
    cardType: 'attack',
    rarity: 'rare',
    cost: 2,
    target: 'all_enemies',
    base: { damage: 18, burn: 6 },
    upgraded: { damage: 24, burn: 8 },
    description: (u) => `对所有敌人造成 ${u ? 24 : 18} 点伤害，并施加 ${u ? 8 : 6} 层「灼烧」。`,
  },
  heat_wave_wing: {
    id: 'heat_wave_wing',
    name: '热风疾翼',
    pool: 'signature:charmander',
    element: 'flying',
    cardType: 'attack',
    rarity: 'rare',
    cost: 1,
    target: 'all_enemies',
    base: { damage: 8, comboFireRefund: true },
    upgraded: { damage: 12, comboFireRefund: true },
    description: (u) =>
      `对所有敌人造成 ${u ? 12 : 8} 点伤害。若本回合已打出过火系牌，回复 1 点能量并抽 1 张牌。`,
  },
};

export function getCardDef(defId: string): CardDefinition {
  const def = CARD_DEFINITIONS[defId];
  if (!def) {
    throw new Error(`Unknown card definition: ${defId}`);
  }
  return def;
}

export function getCardsByPools(pools: string[], excludeStarter = true): CardDefinition[] {
  return Object.values(CARD_DEFINITIONS).filter(
    (c) => pools.includes(c.pool) && (!excludeStarter || c.rarity !== 'starter')
  );
}
