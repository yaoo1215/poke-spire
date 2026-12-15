import { PlayablePokemonLine, PokemonStage } from '../types/game';

export function getPokemonSpriteUrl(dexId: number): string {
  return `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/${dexId}.png`;
}

export function getPokemonFallbackSpriteUrl(dexId: number): string {
  return `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/${dexId}.png`;
}

export const PLAYABLE_POKEMON_LINES: Record<string, PlayablePokemonLine> = {
  charmander: {
    id: 'charmander',
    primaryType: 'fire',
    sharedCardPools: ['type:fire'],
    signatureCardPool: 'signature:charmander',
    // 极简初始牌组：5张「抓」+ 5张「格挡」
    starterDeckDefIds: [
      'scratch',
      'scratch',
      'scratch',
      'scratch',
      'scratch',
      'guard',
      'guard',
      'guard',
      'guard',
      'guard',
    ],
    stages: [
      {
        stageIndex: 0,
        dexId: 4,
        name: '小火龙',
        title: '火系初阶 · 猛火幼龙',
        hpGain: 72,
        abilityName: '猛火 I',
        abilityDesc: '生命 ≤ 50% 时，火系攻击牌伤害 +3。',
        fireBonusFlat: 0,
        blazeThreshold: 0.5,
        blazeBonus: 3,
        startStrength: 0,
      },
      {
        stageIndex: 1,
        dexId: 5,
        name: '火恐龙',
        title: '火系一阶 · 烈焰斗士',
        hpGain: 14,
        abilityName: '猛火 II',
        abilityDesc: '火系攻击伤害常驻 +1；生命 ≤ 55% 时额外 +3。',
        fireBonusFlat: 1,
        blazeThreshold: 0.55,
        blazeBonus: 3,
        startStrength: 0,
      },
      {
        stageIndex: 2,
        dexId: 6,
        name: '喷火龙',
        title: '火系终阶 · 苍穹焰王',
        hpGain: 18,
        abilityName: '猛火 · 觉醒',
        abilityDesc: '战斗开始获得 1 层力量；火系攻击伤害常驻 +2，生命 ≤ 60% 时额外 +4。',
        fireBonusFlat: 2,
        blazeThreshold: 0.6,
        blazeBonus: 4,
        startStrength: 1,
      },
    ],
  },
};

export function getPokemonLine(lineId: string): PlayablePokemonLine {
  return PLAYABLE_POKEMON_LINES[lineId] ?? PLAYABLE_POKEMON_LINES.charmander;
}

export function getPokemonStage(lineId: string, stageIndex: number): PokemonStage {
  const line = getPokemonLine(lineId);
  return line.stages[Math.min(stageIndex, line.stages.length - 1)];
}
