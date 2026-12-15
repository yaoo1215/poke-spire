import { EnemyDefinition } from '../types/game';

/**
 * 野生宝可梦敌人：不做牌库，纯按预设招式顺序/循环出招，每回合预告明确意图。
 */
export const ENEMY_DEFINITIONS: Record<string, EnemyDefinition> = {
  // ===== 早期野生宝可梦 (1-3层) =====
  caterpie: {
    id: 'caterpie',
    dexId: 10,
    name: '野生绿毛虫',
    tier: 'early',
    maxHp: 24,
    goldMin: 16,
    goldMax: 22,
    moves: [
      { id: 'tackle', name: '撞击', intent: 'attack', damage: 6, desc: '造成 6 点伤害' },
      {
        id: 'string_shot',
        name: '吐丝',
        intent: 'attack_debuff',
        damage: 4,
        applyWeak: 1,
        desc: '造成 4 点伤害并施加 1 层虚弱',
      },
      { id: 'harden', name: '变硬', intent: 'defend', block: 7, desc: '获得 7 点格挡' },
    ],
  },
  pidgey: {
    id: 'pidgey',
    dexId: 16,
    name: '野生波波',
    tier: 'early',
    maxHp: 28,
    goldMin: 18,
    goldMax: 24,
    moves: [
      { id: 'tackle', name: '撞击', intent: 'attack', damage: 6, desc: '造成 6 点伤害' },
      { id: 'sand_attack', name: '泼沙', intent: 'debuff', applyWeak: 2, desc: '施加 2 层虚弱' },
      { id: 'gust', name: '起风', intent: 'attack', damage: 9, desc: '造成 9 点伤害' },
    ],
  },
  rattata: {
    id: 'rattata',
    dexId: 19,
    name: '野生小拉达',
    tier: 'early',
    maxHp: 26,
    goldMin: 18,
    goldMax: 24,
    moves: [
      { id: 'quick_attack', name: '电光一闪', intent: 'attack', damage: 6, desc: '造成 6 点伤害' },
      {
        id: 'tail_whip',
        name: '摇尾巴',
        intent: 'attack_debuff',
        damage: 4,
        applyVulnerable: 1,
        desc: '造成 4 点伤害并施加 1 层易伤',
      },
      { id: 'hyper_fang', name: '必杀门牙', intent: 'attack', damage: 11, desc: '造成 11 点伤害' },
    ],
  },

  // ===== 进阶野生宝可梦 (5-10层) =====
  zubat: {
    id: 'zubat',
    dexId: 41,
    name: '野生超音蝠',
    tier: 'mid',
    maxHp: 38,
    goldMin: 22,
    goldMax: 30,
    moves: [
      {
        id: 'leech_life',
        name: '吸血',
        intent: 'attack_heal',
        damage: 7,
        heal: 5,
        desc: '造成 7 点伤害并回复 5 HP',
      },
      {
        id: 'supersonic',
        name: '超音波',
        intent: 'attack_debuff',
        damage: 5,
        applyWeak: 1,
        desc: '造成 5 点伤害并施加 1 层虚弱',
      },
      { id: 'wing_attack', name: '翅膀攻击', intent: 'attack', damage: 11, desc: '造成 11 点伤害' },
    ],
  },
  sandshrew: {
    id: 'sandshrew',
    dexId: 27,
    name: '野生穿山鼠',
    tier: 'mid',
    maxHp: 44,
    goldMin: 24,
    goldMax: 32,
    moves: [
      { id: 'defense_curl', name: '变圆', intent: 'defend', block: 10, desc: '获得 10 点格挡' },
      {
        id: 'fury_swipes',
        name: '乱抓',
        intent: 'attack',
        damage: 5,
        hits: 2,
        desc: '连续造成 5×2 点伤害',
      },
      { id: 'slash', name: '劈开', intent: 'attack', damage: 13, desc: '造成 13 点伤害' },
    ],
  },
  ekans: {
    id: 'ekans',
    dexId: 23,
    name: '野生阿柏蛇',
    tier: 'mid',
    maxHp: 42,
    goldMin: 24,
    goldMax: 32,
    moves: [
      {
        id: 'wrap',
        name: '紧束',
        intent: 'attack_debuff',
        damage: 7,
        applyWeak: 1,
        desc: '造成 7 点伤害并施加 1 层虚弱',
      },
      {
        id: 'coil',
        name: '盘蜷',
        intent: 'buff_defend',
        strength: 2,
        block: 6,
        desc: '获得 2 层力量与 6 点格挡',
      },
      { id: 'bite', name: '咬住', intent: 'attack', damage: 12, desc: '造成 12 点伤害' },
    ],
  },

  // ===== 第4层 Boss (打赢触发一阶进化：小火龙 -> 火恐龙) =====
  beedrill: {
    id: 'beedrill',
    dexId: 15,
    name: '森林领主 · 大针蜂',
    tier: 'boss1',
    maxHp: 68,
    goldMin: 48,
    goldMax: 58,
    moves: [
      {
        id: 'focus_energy',
        name: '聚气',
        intent: 'buff_defend',
        strength: 2,
        block: 6,
        desc: '获得 2 层力量与 6 点格挡',
      },
      {
        id: 'twineedle',
        name: '双针',
        intent: 'attack',
        damage: 5,
        hits: 2,
        desc: '连续造成 5×2 点伤害',
      },
      { id: 'fell_stinger', name: '致命针刺', intent: 'attack', damage: 13, desc: '造成 13 点伤害' },
      {
        id: 'pin_missile',
        name: '飞弹针',
        intent: 'attack',
        damage: 4,
        hits: 3,
        desc: '连续造成 4×3 点伤害',
      },
    ],
  },

  // ===== 第8层 Boss (打赢触发二阶进化：火恐龙 -> 喷火龙) =====
  pidgeot: {
    id: 'pidgeot',
    dexId: 18,
    name: '天空霸主 · 比雕',
    tier: 'boss2',
    maxHp: 104,
    goldMin: 68,
    goldMax: 80,
    moves: [
      {
        id: 'tailwind',
        name: '顺风',
        intent: 'buff_defend',
        strength: 2,
        block: 10,
        desc: '获得 2 层力量与 10 点格挡',
      },
      { id: 'air_slash', name: '空气斩', intent: 'attack', damage: 12, desc: '造成 12 点伤害' },
      {
        id: 'hurricane',
        name: '暴风',
        intent: 'attack_debuff',
        damage: 15,
        applyWeak: 1,
        desc: '造成 15 点伤害并施加 1 层虚弱',
      },
      {
        id: 'roost',
        name: '羽栖',
        intent: 'buff_defend',
        heal: 12,
        block: 10,
        desc: '回复 12 HP 并获得 10 点格挡',
      },
    ],
  },

  // ===== 第12层 关底 Boss =====
  onix: {
    id: 'onix',
    dexId: 95,
    name: '尼比巨岩王 · 大岩蛇',
    tier: 'final_boss',
    maxHp: 155,
    goldMin: 120,
    goldMax: 120,
    moves: [
      { id: 'rock_polish', name: '岩甲硬化', intent: 'defend', block: 16, desc: '获得 16 点格挡' },
      { id: 'rock_throw', name: '落石', intent: 'attack', damage: 14, desc: '造成 14 点伤害' },
      {
        id: 'stone_edge',
        name: '尖石连击',
        intent: 'attack',
        damage: 9,
        hits: 2,
        desc: '连续造成 9×2 点伤害',
      },
      {
        id: 'sandstorm_charge',
        name: '沙暴蓄力',
        intent: 'buff_defend',
        strength: 3,
        block: 12,
        desc: '获得 3 层力量与 12 点格挡',
      },
      {
        id: 'rock_slide',
        name: '岩崩重压',
        intent: 'attack_debuff',
        damage: 20,
        applyVulnerable: 1,
        desc: '造成 20 点伤害并施加 1 层易伤',
      },
    ],
  },
};

export function getEnemyDef(id: string): EnemyDefinition {
  const def = ENEMY_DEFINITIONS[id];
  if (!def) {
    throw new Error(`Unknown enemy definition: ${id}`);
  }
  return def;
}
