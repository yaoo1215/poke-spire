import { PlayablePokemonLine, PokemonStage } from '../types/game';

/**
 * 本地打包静态资源路径（支持 GitHub Pages 子路径部署，国内零裂图！）
 */
export function getLocalSpriteUrl(dexId: number): string {
  const base = import.meta.env.BASE_URL || './';
  return `${base}sprites/${dexId}.gif`;
}

export function getLocalSpritePngFallback(dexId: number): string {
  const base = import.meta.env.BASE_URL || './';
  return `${base}sprites/${dexId}.png`;
}

export function getRemoteSpriteFallback(dexId: number): string {
  return `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/${dexId}.png`;
}

export const PLAYABLE_POKEMON_LINES: Record<string, PlayablePokemonLine> = {
  charmander: {
    id: 'charmander',
    primaryType: 'fire',
    sharedCardPools: ['type:fire'],
    signatureCardPool: 'signature:charmander',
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
        title: '火系初阶',
        hpGain: 74,
        abilityName: '猛火 I',
        abilityDesc: '生命 ≤ 50% 时，火系攻击牌伤害 +3。',
        allAttackFlatBonus: 0,
        fireBonusFlat: 0,
        blazeThreshold: 0.5,
        blazeBonus: 3,
        startStrength: 0,
      },
      {
        stageIndex: 1,
        dexId: 5,
        name: '火恐龙',
        title: '火系一阶 · 科拿试炼突破',
        hpGain: 14,
        abilityName: '猛火 II',
        abilityDesc: '火系攻击伤害常驻 +1；生命 ≤ 55% 时额外 +3。',
        allAttackFlatBonus: 0,
        fireBonusFlat: 1,
        blazeThreshold: 0.55,
        blazeBonus: 3,
        startStrength: 0,
      },
      {
        stageIndex: 2,
        dexId: 6,
        name: '喷火龙',
        title: '火系终阶 · 希巴试炼突破',
        hpGain: 16,
        abilityName: '猛火 III',
        abilityDesc: '战斗开始获得 1 层力量；火系攻击伤害常驻 +2，生命 ≤ 60% 时额外 +4。',
        allAttackFlatBonus: 0,
        fireBonusFlat: 2,
        blazeThreshold: 0.6,
        blazeBonus: 4,
        startStrength: 1,
      },
      {
        stageIndex: 3,
        dexId: 10034,
        name: 'Mega 喷火龙 X',
        title: '苍炎觉醒 · 菊子试炼突破',
        hpGain: 18,
        abilityName: '硬爪 · 苍炎',
        abilityDesc: '战斗开始获得 2 层力量；所有攻击常驻 +2，火系额外 +2，生命 ≤ 65% 时火系再 +4！',
        allAttackFlatBonus: 2,
        fireBonusFlat: 2,
        blazeThreshold: 0.65,
        blazeBonus: 4,
        startStrength: 2,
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
