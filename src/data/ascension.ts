export interface AscensionLevelInfo {
  level: number;
  name: string;
  summary: string;
  enemyHpMult: number;
  bossHpMult: number;
  enemyDmgMult: number;
  shopPriceMult: number;
  centerHealRatio: number;
  bossHealMissingRatio: number;
  bossStartStrength: number;
  playerMaxHpPenalty: number;
  extraElite: boolean;
  unlocksRed: boolean;
}

export const MAX_ASCENSION = 5;

export const ASCENSION_LEVELS: AscensionLevelInfo[] = [
  {
    level: 0,
    name: 'Lv.0 新人训练家',
    summary: '标准上手难度，体验完整关都四天王与冠军流程。',
    enemyHpMult: 1,
    bossHpMult: 1,
    enemyDmgMult: 1,
    shopPriceMult: 1,
    centerHealRatio: 0.35,
    bossHealMissingRatio: 1,
    bossStartStrength: 0,
    playerMaxHpPenalty: 0,
    extraElite: false,
    unlocksRed: false,
  },
  {
    level: 1,
    name: 'Lv.1 荒野险途',
    summary: '精英怪增多，常规与精英敌人生命 +15%。',
    enemyHpMult: 1.15,
    bossHpMult: 1.05,
    enemyDmgMult: 1,
    shopPriceMult: 1,
    centerHealRatio: 0.35,
    bossHealMissingRatio: 1,
    bossStartStrength: 0,
    playerMaxHpPenalty: 0,
    extraElite: true,
    unlocksRed: false,
  },
  {
    level: 2,
    name: 'Lv.2 猛兽狂袭',
    summary: '继承 Lv.1，所有敌人攻击伤害 +15%。',
    enemyHpMult: 1.15,
    bossHpMult: 1.08,
    enemyDmgMult: 1.15,
    shopPriceMult: 1,
    centerHealRatio: 0.35,
    bossHealMissingRatio: 1,
    bossStartStrength: 0,
    playerMaxHpPenalty: 0,
    extraElite: true,
    unlocksRed: false,
  },
  {
    level: 3,
    name: 'Lv.3 补给紧缩',
    summary: '继承 Lv.2，商店价格 +20%，宝可梦中心回复降至 25%。',
    enemyHpMult: 1.18,
    bossHpMult: 1.12,
    enemyDmgMult: 1.15,
    shopPriceMult: 1.2,
    centerHealRatio: 0.25,
    bossHealMissingRatio: 1,
    bossStartStrength: 0,
    playerMaxHpPenalty: 0,
    extraElite: true,
    unlocksRed: false,
  },
  {
    level: 4,
    name: 'Lv.4 天王威压',
    summary: '继承 Lv.3，四天王与冠军生命 +16%，每只登场自带 +1 力量。',
    enemyHpMult: 1.18,
    bossHpMult: 1.16,
    enemyDmgMult: 1.12,
    shopPriceMult: 1.2,
    centerHealRatio: 0.25,
    bossHealMissingRatio: 1,
    bossStartStrength: 1,
    playerMaxHpPenalty: 0,
    extraElite: true,
    unlocksRed: false,
  },
  {
    level: 5,
    name: 'Lv.5 白银山大师',
    summary: '最高试炼：开局最大生命 -8，天王战后仅回复 60% 已损生命；击败冠军后满血迎战强化版【赤红】！',
    enemyHpMult: 1.2,
    bossHpMult: 1.22,
    enemyDmgMult: 1.15,
    shopPriceMult: 1.2,
    centerHealRatio: 0.25,
    bossHealMissingRatio: 0.6,
    bossStartStrength: 1,
    playerMaxHpPenalty: 8,
    extraElite: true,
    unlocksRed: true,
  },
];

export function getAscensionInfo(level: number): AscensionLevelInfo {
  const clamped = Math.max(0, Math.min(MAX_ASCENSION, level));
  return ASCENSION_LEVELS[clamped];
}
