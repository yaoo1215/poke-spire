import { getAscensionInfo } from '../data/ascension';
import { getCardsByPools, getConsumableCards, getUniversalCards } from '../data/cards';
import { getEnemyDef, TRAINER_ENCOUNTERS } from '../data/enemies';
import { CREATION_BLESSINGS, RANDOM_EVENTS } from '../data/events';
import { getAvailableItems } from '../data/items';
import { getPokemonLine, getPokemonStage } from '../data/pokemon';
import {
  BeastId,
  CardDefinition,
  CardInstance,
  CombatState,
  CreationBlessingId,
  RewardState,
  RunState,
  ShopState,
  TreasureState,
} from '../types/game';
import { startCombat } from './combatEngine';
import { generateActMap } from './mapGenerator';
import { nextUid, pickRandomDistinct, randomInt, shuffle } from './utils';

export function createCardInstance(defId: string, upgraded = false): CardInstance {
  return {
    uid: nextUid('card'),
    defId,
    upgraded,
  };
}

export function createNewRun(
  pokemonLineId = 'charmander',
  ascension = 0,
  mewtwoMode = false,
  arceusOpts?: {
    arceusMode: boolean;
    trialLevel: number;
    beastAffinity?: Record<BeastId, number>;
  }
): RunState {
  const arceusMode = Boolean(arceusOpts?.arceusMode);
  const arceusTrialLevel = arceusMode ? Math.max(1, Math.floor(arceusOpts?.trialLevel ?? 1)) : 1;
  const effectiveAscension = mewtwoMode || arceusMode ? 5 : ascension;
  const line = getPokemonLine(pokemonLineId);
  const stage0 = line.stages[0];
  const asc = getAscensionInfo(effectiveAscension);

  const activeBeastBlessings: BeastId[] = arceusMode
    ? (['raikou', 'entei', 'suicune'] as BeastId[]).filter(
        (b) => (arceusOpts?.beastAffinity?.[b] ?? 0) >= 3
      )
    : [];

  const suicuneHpBonus = activeBeastBlessings.includes('suicune') ? 12 : 0;
  const startMaxHp = Math.max(40, stage0.hpGain - asc.playerMaxHpPenalty + suicuneHpBonus);

  const arceusBlessingChoices: CreationBlessingId[] | undefined = arceusMode
    ? pickRandomDistinct(
        CREATION_BLESSINGS.map((b) => b.id),
        3
      )
    : undefined;

  return {
    screen: arceusMode ? 'arceus_blessing' : 'map',
    ascension: effectiveAscension,
    mewtwoMode: arceusMode ? false : mewtwoMode,
    mewtwoDialoguePhase: null,
    defeatedMewtwo: false,
    arceusMode,
    arceusTrialLevel,
    defeatedArceus: false,
    arceusBlessingChoices,
    chosenArceusBlessing: null,
    activeBeastBlessings,
    pendingBeastAffinityGain: null,
    act: 1,
    pokemonLineId,
    stageIndex: 0,
    hp: startMaxHp,
    maxHp: startMaxHp,
    gold: 65,
    cardsRemovedCount: 0,
    rarePityOffset: 0,
    deck: line.starterDeckDefIds.map((defId) => createCardInstance(defId)),
    items: [],
    map: generateActMap(1, effectiveAscension, arceusMode),
    currentFloor: 0,
    totalFloorsCleared: 0,
    currentNodeId: null,
    combat: null,
    reward: null,
    shop: null,
    treasure: null,
    activeEvent: null,
    seenEventIds: [],
    defeatedRed: false,
    stats: {
      enemiesDefeated: 0,
      elitesDefeated: 0,
      cardsPlayed: 0,
      turnsTaken: 1,
    },
  };
}

export function applyCreationBlessing(run: RunState, blessingId: CreationBlessingId): RunState {
  const line = getPokemonLine(run.pokemonLineId);
  const poolCards = getCardsByPools([...line.sharedCardPools, line.signatureCardPool], true);
  let next: RunState = {
    ...run,
    screen: 'map',
    chosenArceusBlessing: blessingId,
  };

  switch (blessingId) {
    case 'relic_gold': {
      const avail = getAvailableItems(run.items, line.types, line.id);
      const [picked] = pickRandomDistinct(avail, 1);
      next = {
        ...next,
        gold: next.gold + 40,
        items: picked ? [...next.items, picked.id] : next.items,
      };
      break;
    }
    case 'forge_uncommon': {
      const unupgradedIdx = next.deck
        .map((c, idx) => (!c.upgraded ? idx : -1))
        .filter((idx) => idx !== -1);
      const toUpgrade = new Set(pickRandomDistinct(unupgradedIdx, 2));
      const upgradedDeck = next.deck.map((c, idx) =>
        toUpgrade.has(idx) ? { ...c, upgraded: true } : c
      );
      const uncommons = poolCards.filter((c) => c.rarity === 'uncommon');
      const [pickedCard] = pickRandomDistinct(uncommons.length > 0 ? uncommons : poolCards, 1);
      next = {
        ...next,
        deck: pickedCard ? [...upgradedDeck, createCardInstance(pickedCard.id)] : upgradedDeck,
      };
      break;
    }
    case 'rare_hp': {
      const rares = poolCards.filter((c) => c.rarity === 'rare');
      const [pickedCard] = pickRandomDistinct(rares.length > 0 ? rares : poolCards, 1);
      next = {
        ...next,
        maxHp: next.maxHp + 10,
        hp: next.hp + 10,
        deck: pickedCard ? [...next.deck, createCardInstance(pickedCard.id)] : next.deck,
      };
      break;
    }
    case 'golden_temple': {
      next = { ...next, gold: next.gold + 130 };
      break;
    }
    case 'purify_deck': {
      let removed = 0;
      const filteredDeck = next.deck.filter((c) => {
        if (removed < 2 && (c.defId === 'scratch' || c.defId === 'guard')) {
          removed += 1;
          return false;
        }
        return true;
      });
      next = { ...next, deck: filteredDeck };
      break;
    }
    case 'divine_supply': {
      next = {
        ...next,
        deck: [
          ...next.deck,
          createCardInstance('super_potion_card', true),
          createCardInstance('leppa_berry_card', true),
          createCardInstance('lum_berry_card', true),
        ],
      };
      break;
    }
  }

  return next;
}

function rollWeightedCardChoices(
  pool: CardDefinition[],
  count: number,
  weights: { common: number; uncommon: number; rare: number },
  minRares = 0
): CardDefinition[] {
  const byRarity: Record<'common' | 'uncommon' | 'rare', CardDefinition[]> = {
    common: shuffle(pool.filter((c) => c.rarity === 'common')),
    uncommon: shuffle(pool.filter((c) => c.rarity === 'uncommon')),
    rare: shuffle(pool.filter((c) => c.rarity === 'rare')),
  };

  const picked: CardDefinition[] = [];
  const pickedIds = new Set<string>();

  const takeFromBucket = (rarity: 'common' | 'uncommon' | 'rare'): CardDefinition | null => {
    const bucket = byRarity[rarity];
    while (bucket.length > 0) {
      const candidate = bucket.pop()!;
      if (!pickedIds.has(candidate.id)) {
        pickedIds.add(candidate.id);
        return candidate;
      }
    }
    return null;
  };

  // Guarantee minimum rares (e.g., evolution picks)
  for (let i = 0; i < minRares && picked.length < count; i++) {
    const rareCard = takeFromBucket('rare') ?? takeFromBucket('uncommon') ?? takeFromBucket('common');
    if (rareCard) picked.push(rareCard);
  }

  const totalW = weights.common + weights.uncommon + weights.rare;
  while (picked.length < count) {
    const roll = Math.random() * (totalW > 0 ? totalW : 1);
    let desired: 'common' | 'uncommon' | 'rare';
    if (roll < weights.rare) {
      desired = 'rare';
    } else if (roll < weights.rare + weights.uncommon) {
      desired = 'uncommon';
    } else {
      desired = 'common';
    }

    const fallbackOrder: ('common' | 'uncommon' | 'rare')[] =
      desired === 'rare'
        ? ['rare', 'uncommon', 'common']
        : desired === 'uncommon'
          ? ['uncommon', 'common', 'rare']
          : ['common', 'uncommon', 'rare'];

    let chosen: CardDefinition | null = null;
    for (const r of fallbackOrder) {
      chosen = takeFromBucket(r);
      if (chosen) break;
    }
    if (!chosen) break;
    picked.push(chosen);
  }

  return shuffle(picked);
}

export function generateCombatReward(run: RunState, combat: CombatState): RewardState {
  const line = getPokemonLine(run.pokemonLineId);
  // Mix starter shared/signature pools with universal TM pool!
  const allPools = [...line.sharedCardPools, line.signatureCardPool, 'universal'];
  const candidateCards = getCardsByPools(allPools, true);
  const starterOnlyCards = getCardsByPools([...line.sharedCardPools, line.signatureCardPool], true);

  let gold = 0;
  if (combat.nodeType === 'boss_mirror') {
    gold = 180;
  } else if (combat.trainerId && TRAINER_ENCOUNTERS[combat.trainerId]) {
    gold = TRAINER_ENCOUNTERS[combat.trainerId].goldReward;
  } else {
    for (const enemy of combat.enemies) {
      const def = getEnemyDef(enemy.defId);
      gold += randomInt(def.goldMin, def.goldMax);
    }
  }
  if (run.items.includes('amulet_coin')) {
    gold = Math.round(gold * 1.4);
  }

  const currentPity = run.rarePityOffset ?? 0;
  let cardChoices: CardDefinition[];
  let nextRarePityOffset = currentPity;

  if (combat.isBossFight) {
    // 四天王 / Boss：高保底（70% 罕见 / 30% 稀有）
    cardChoices = rollWeightedCardChoices(candidateCards, 3, {
      common: 0,
      uncommon: 0.7,
      rare: 0.3,
    });
  } else if (combat.isEliteFight) {
    // 精英首领战：普通 30% / 罕见 50% / 稀有 20%
    cardChoices = rollWeightedCardChoices(candidateCards, 3, {
      common: 0.3,
      uncommon: 0.5,
      rare: 0.2,
    });
    if (cardChoices.some((c) => c.rarity === 'rare')) {
      nextRarePityOffset = 0;
    }
  } else {
    // 普通野生战：普通 65% / 罕见 30% / 稀有 5%（带保底：每场没出稀有 +3%，出了重置）
    const rareChance = Math.min(0.65, 0.05 + currentPity);
    const uncommonChance = 0.3;
    const commonChance = Math.max(0, 1 - uncommonChance - rareChance);
    cardChoices = rollWeightedCardChoices(candidateCards, 3, {
      common: commonChance,
      uncommon: uncommonChance,
      rare: rareChance,
    });
    if (cardChoices.some((c) => c.rarity === 'rare')) {
      nextRarePityOffset = 0;
    } else {
      nextRarePityOffset = Math.round((currentPity + 0.03) * 1000) / 1000;
    }
  }

  // Elites AND Bosses always drop a Held Item!
  let itemReward = undefined;
  if (combat.isBossFight || combat.isEliteFight) {
    const available = getAvailableItems(run.items, line.types, line.id);
    if (available.length > 0) {
      itemReward = pickRandomDistinct(available, 1)[0];
    }
  }

  let pendingEvolutionToStage: number | undefined;
  let pendingBranchStages: number[] | undefined;
  let evolutionCardChoices = undefined;
  let advanceToAct: number | undefined;
  let fullHealApplied = false;
  let postBossHealRatio: number | undefined;
  let postBossHealAmount: number | undefined;
  let unlockRedChallenge = false;
  let enterMewtwoDialogue: 'before_mirror' | 'before_mewtwo' | undefined;
  let enterArceusDialogue = false;

  const asc = getAscensionInfo(run.ascension);
  const applyBossHealPolicy = (forceFull = false) => {
    const ratio = forceFull ? 1 : asc.bossHealMissingRatio;
    postBossHealRatio = ratio;
    if (ratio >= 1) {
      fullHealApplied = true;
      postBossHealAmount = Math.max(0, run.maxHp - run.hp);
    } else {
      fullHealApplied = false;
      postBossHealAmount = Math.round(Math.max(0, run.maxHp - run.hp) * ratio);
    }
  };

  const singleEvoDone = Boolean(
    line.noEvolution || (line.singleEvolutionOnly && run.stageIndex >= 1)
  );

  // 打前三位天王 / 三位龙神守护者：战后按难度回复生命 + 进化 + 推进到下一区域
  if (combat.nodeType === 'boss_lorelei' || combat.nodeType === 'boss_dialga') {
    applyBossHealPolicy(false);
    advanceToAct = 2;
    if (!line.noEvolution && run.stageIndex < 1) {
      if (line.branchEvolutionStages && line.branchEvolutionStages.length >= 2) {
        pendingBranchStages = [...line.branchEvolutionStages];
        pendingEvolutionToStage = line.branchEvolutionStages[0];
      } else {
        pendingEvolutionToStage = 1;
      }
      evolutionCardChoices = rollWeightedCardChoices(
        starterOnlyCards,
        3,
        { common: 0, uncommon: 0.7, rare: 0.3 },
        1
      );
    }
  } else if (combat.nodeType === 'boss_bruno' || combat.nodeType === 'boss_palkia') {
    applyBossHealPolicy(false);
    advanceToAct = 3;
    if (!singleEvoDone && run.stageIndex < 2) {
      pendingEvolutionToStage = 2;
      evolutionCardChoices = rollWeightedCardChoices(
        starterOnlyCards,
        3,
        { common: 0, uncommon: 0.7, rare: 0.3 },
        Math.random() < 0.5 ? 1 : 2
      );
    }
  } else if (combat.nodeType === 'boss_agatha') {
    applyBossHealPolicy(false);
    advanceToAct = 4;
    if (!singleEvoDone && run.stageIndex < 3) {
      pendingEvolutionToStage = 3; // Mega 觉醒!
      evolutionCardChoices = rollWeightedCardChoices(
        starterOnlyCards,
        3,
        { common: 0, uncommon: 0.7, rare: 0.3 },
        2
      );
    }
  } else if (combat.nodeType === 'boss_giratina') {
    // 击败第 3 守护者骑拉帝纳：触发终极觉醒（Mega/太晶），并准备满血直面阿尔宙斯！
    applyBossHealPolicy(true);
    enterArceusDialogue = true;
    if (!singleEvoDone && run.stageIndex < 3) {
      pendingEvolutionToStage = 3;
      evolutionCardChoices = rollWeightedCardChoices(
        starterOnlyCards,
        3,
        { common: 0, uncommon: 0.7, rare: 0.3 },
        2
      );
    }
  } else if (combat.nodeType === 'boss_lance') {
    applyBossHealPolicy(false);
  } else if (combat.nodeType === 'boss_champion') {
    if (run.mewtwoMode) {
      // 超梦异变模式：击败被控冠军后回 60% 损血（或保持紧张进入镜像战），触发超梦对话 1！
      applyBossHealPolicy(false);
      enterMewtwoDialogue = 'before_mirror';
    } else {
      // 迎战赤红前始终全额回满生命！
      applyBossHealPolicy(true);
      if (asc.unlocksRed) {
        unlockRedChallenge = true;
      }
    }
  } else if (combat.nodeType === 'boss_mirror') {
    // 击败自身镜像后，触发超梦对话 2（超梦治愈你的精灵 -> 迎战超梦！）
    enterMewtwoDialogue = 'before_mewtwo';
  }

  return {
    gold,
    cardChoices,
    itemReward,
    goldClaimed: false,
    cardClaimed: false,
    itemClaimed: !itemReward,
    fullHealApplied,
    postBossHealRatio,
    postBossHealAmount,
    pendingEvolutionToStage,
    pendingBranchStages,
    evolutionCardChoices,
    advanceToAct,
    unlockRedChallenge,
    enterMewtwoDialogue,
    enterArceusDialogue,
    nextRarePityOffset,
  };
}

export function generateTreasure(run: RunState): TreasureState {
  const line = getPokemonLine(run.pokemonLineId);
  const available = getAvailableItems(run.items, line.types, line.id);
  const itemChoices = pickRandomDistinct(available, 2);
  const [bonusCard] = pickRandomDistinct(getConsumableCards(), 1);
  return {
    gold: randomInt(32, 48),
    itemChoices,
    bonusCard,
    bonusCardClaimed: false,
    claimed: false,
  };
}

export function generateShop(run: RunState): ShopState {
  const line = getPokemonLine(run.pokemonLineId);
  const asc = getAscensionInfo(run.ascension);
  const starterPool = getCardsByPools([...line.sharedCardPools, line.signatureCardPool], true);
  const universalPool = getUniversalCards();

  // 商店固定刷新：2 白 + 1 蓝 + 1 金 + 1 张通用技能牌
  const commons = pickRandomDistinct(
    starterPool.filter((c) => c.rarity === 'common'),
    2
  );
  const uncommons = pickRandomDistinct(
    starterPool.filter((c) => c.rarity === 'uncommon'),
    1
  );
  const rares = pickRandomDistinct(
    starterPool.filter((c) => c.rarity === 'rare'),
    1
  );
  const universals = pickRandomDistinct(universalPool, 1);

  const pickedCards = [...commons, ...uncommons, ...rares, ...universals];

  const priceByRarity = {
    starter: 35,
    common: 48,
    uncommon: 75,
    rare: 112,
    status: 30,
  };

  // 树果与伤药补给（便宜买到 2 张）
  const consumableBasePrice: Record<string, number> = {
    super_potion_card: 28,
    leppa_berry_card: 32,
    lum_berry_card: 30,
  };
  const pickedConsumables = pickRandomDistinct(getConsumableCards(), 2);

  const availableItems = getAvailableItems(run.items, line.types, line.id);
  const pickedItems = pickRandomDistinct(availableItems, 2);

  return {
    cards: pickedCards.map((def) => ({
      def,
      price: Math.round((priceByRarity[def.rarity] + randomInt(-4, 6)) * asc.shopPriceMult),
      sold: false,
    })),
    consumables: pickedConsumables.map((def) => ({
      def,
      price: Math.round(
        ((consumableBasePrice[def.id] ?? 30) + randomInt(-2, 3)) * asc.shopPriceMult
      ),
      sold: false,
    })),
    items: pickedItems.map((def) => ({
      def,
      price: Math.round(def.price * asc.shopPriceMult),
      sold: false,
    })),
    removePrice: Math.round((55 + (run.cardsRemovedCount ?? 0) * 25) * asc.shopPriceMult),
    removedCard: false,
  };
}

export function enterMapNode(
  run: RunState,
  nodeId: string,
  beastAffinity?: Record<BeastId, number>
): RunState {
  const node = run.map.find((n) => n.id === nodeId);
  if (!node) return run;

  const updatedMap = run.map.map((n) => (n.id === nodeId ? { ...n, visited: true } : n));

  const base: RunState = {
    ...run,
    map: updatedMap,
    currentFloor: node.floor,
    totalFloorsCleared: run.totalFloorsCleared + 1,
    currentNodeId: node.id,
    reward: null,
    shop: null,
    treasure: null,
    activeEvent: null,
    pendingBeastAffinityGain: null,
  };

  if (node.type === 'center') {
    return { ...base, screen: 'center', combat: null };
  }
  if (node.type === 'shop') {
    return { ...base, screen: 'shop', combat: null, shop: generateShop(base) };
  }
  if (node.type === 'treasure') {
    return { ...base, screen: 'treasure', combat: null, treasure: generateTreasure(base) };
  }
  if (node.type === 'event') {
    // 仅在阿尔宙斯试炼模式中，有 1/4 概率邂逅尚未满好感（<3）的三圣兽之一！
    if (run.arceusMode) {
      const unmaxedBeasts = (['raikou', 'entei', 'suicune'] as BeastId[]).filter(
        (b) => (beastAffinity?.[b] ?? 0) < 3
      );
      if (unmaxedBeasts.length > 0 && Math.random() < 0.25) {
        const [pickedBeast] = pickRandomDistinct(unmaxedBeasts, 1);
        return {
          ...base,
          screen: 'event',
          combat: null,
          activeEvent: {
            defId: `beast_${pickedBeast}`,
            resolvedText: null,
            pickingCardMode: null,
          },
        };
      }
    }

    const allIds = Object.keys(RANDOM_EVENTS);
    const unseen = allIds.filter((id) => !run.seenEventIds.includes(id));
    const [pickedId] = pickRandomDistinct(unseen.length > 0 ? unseen : allIds, 1);
    return {
      ...base,
      screen: 'event',
      combat: null,
      seenEventIds: [...run.seenEventIds, pickedId],
      activeEvent: {
        defId: pickedId,
        resolvedText: null,
        pickingCardMode: null,
      },
    };
  }

  return {
    ...base,
    screen: 'combat',
    combat: startCombat(base, node.floor, node.type),
  };
}

export function transitionToNextAct(run: RunState, nextAct: number): RunState {
  return {
    ...run,
    act: nextAct,
    map: generateActMap(nextAct, run.ascension, Boolean(run.arceusMode)),
    currentFloor: 0,
    currentNodeId: null,
    screen: 'map',
    combat: null,
    reward: null,
  };
}

export function applyEvolution(
  run: RunState,
  chosenCardDefId?: string,
  chosenBranchStage?: number
): RunState {
  const targetStage = chosenBranchStage ?? run.reward?.pendingEvolutionToStage;
  const nextAct = run.reward?.advanceToAct;
  const goArceusDialogue = Boolean(run.reward?.enterArceusDialogue);

  if (targetStage === undefined) {
    if (goArceusDialogue) {
      return { ...run, hp: run.maxHp, screen: 'arceus_dialogue', reward: null, combat: null };
    }
    return nextAct
      ? transitionToNextAct(run, nextAct)
      : { ...run, screen: 'map', reward: null, combat: null };
  }

  const asc = getAscensionInfo(run.ascension);
  const nextStage = getPokemonStage(run.pokemonLineId, targetStage);
  const newMaxHp = run.maxHp + nextStage.hpGain;
  const nextHp =
    asc.bossHealMissingRatio >= 1 || goArceusDialogue
      ? newMaxHp
      : Math.min(newMaxHp, run.hp + nextStage.hpGain);

  const nextDeck = chosenCardDefId
    ? [...run.deck, createCardInstance(chosenCardDefId)]
    : run.deck;

  const evolved: RunState = {
    ...run,
    stageIndex: targetStage,
    maxHp: newMaxHp,
    hp: nextHp,
    deck: nextDeck,
    reward: null,
    combat: null,
  };

  if (goArceusDialogue) {
    return { ...evolved, screen: 'arceus_dialogue' };
  }
  return nextAct ? transitionToNextAct(evolved, nextAct) : { ...evolved, screen: 'map' };
}

export function startSecretRedBattle(run: RunState): RunState {
  return {
    ...run,
    hp: run.maxHp,
    screen: 'combat',
    reward: null,
    combat: startCombat({ ...run, hp: run.maxHp }, 4, 'boss_red'),
  };
}

export function startMirrorBattle(run: RunState): RunState {
  return {
    ...run,
    screen: 'combat',
    reward: null,
    mewtwoDialoguePhase: null,
    combat: startCombat(run, 5, 'boss_mirror'),
  };
}

export function startMewtwoFinalBattle(run: RunState): RunState {
  // 超梦用念力修复 60% 已损失的生命后开启终极决战！
  const healAmt = Math.round(Math.max(0, run.maxHp - run.hp) * 0.6);
  const nextHp = Math.min(run.maxHp, run.hp + healAmt);
  const healedRun: RunState = {
    ...run,
    hp: nextHp,
    screen: 'combat',
    reward: null,
    mewtwoDialoguePhase: null,
  };
  return {
    ...healedRun,
    combat: startCombat(healedRun, 6, 'boss_mewtwo'),
  };
}

export function startArceusFinalBattle(run: RunState): RunState {
  // 迎战阿尔宙斯前全额回满 100% 生命！
  const healedRun: RunState = {
    ...run,
    hp: run.maxHp,
    screen: 'combat',
    reward: null,
  };
  return {
    ...healedRun,
    combat: startCombat(healedRun, 4, 'boss_arceus'),
  };
}

export function resolveEventChoice(
  run: RunState,
  choiceId: string
): RunState {
  const active = run.activeEvent;
  if (!active || active.resolvedText) return run;

  const line = getPokemonLine(run.pokemonLineId);
  const poolCards = getCardsByPools([...line.sharedCardPools, line.signatureCardPool], true);
  const rareCards = poolCards.filter((c) => c.rarity === 'rare');
  const sharedTypeCards = poolCards.filter((c) => line.sharedCardPools.includes(c.pool));
  const availItems = getAvailableItems(run.items, line.types, line.id);

  const finish = (next: RunState, text: string): RunState => ({
    ...next,
    activeEvent: { ...active, resolvedText: text, pickingCardMode: null },
  });

  if (choiceId === 'leave') {
    if (active.defId === 'move_tutor') {
      const healed = Math.min(8, run.maxHp - run.hp);
      return finish({ ...run, hp: run.hp + healed }, `你礼貌告别了武道家，顺便休整回复了 ${healed} 点生命。`);
    }
    return finish(run, '你保持警惕，安然离开了这里。');
  }

  switch (`${active.defId}:${choiceId}`) {
    case 'team_rocket_deal:buy_relic': {
      if (run.gold < 45) return run;
      const [item] = pickRandomDistinct(availItems, 1);
      if (!item) return finish(run, '黑市老板摊手表示你已经收齐了所有携带道具！');
      return finish(
        { ...run, gold: run.gold - 45, items: [...run.items, item.id] },
        `交易成交！你花费 45 金币获得了携带道具「${item.icon} ${item.name}」（${item.description}）。`
      );
    }
    case 'team_rocket_deal:rob_gold': {
      const nextHp = Math.max(1, run.hp - 12);
      return finish(
        { ...run, hp: nextHp, gold: run.gold + 90 },
        '你一口烈焰吓跑了火箭队手下！虽受了 12 点轻伤，但抢走了 90 金币！'
      );
    }
    case 'move_tutor:hard_train': {
      const nextHp = Math.max(1, run.hp - 8);
      const unupgraded = run.deck.filter((c) => !c.upgraded);
      const picked = pickRandomDistinct(unupgraded, 2);
      const pickedUids = new Set(picked.map((c) => c.uid));
      const nextDeck = run.deck.map((c) =>
        pickedUids.has(c.uid) ? { ...c, upgraded: true } : c
      );
      return finish(
        { ...run, hp: nextHp, deck: nextDeck },
        `经过残酷的魔鬼特训，你失去了 8 点生命，但成功将 ${picked.length} 张牌升级为「+」！`
      );
    }
    case 'move_tutor:pick_upgrade': {
      if (!run.deck.some((c) => !c.upgraded)) {
        return finish(run, '你的全部卡牌都已满级，武道家赞许地点了点头！');
      }
      return {
        ...run,
        activeEvent: { ...active, pickingCardMode: 'upgrade' },
      };
    }
    case 'snorlax_road:feed_snorlax': {
      if (run.gold < 35) return run;
      const newMax = run.maxHp + 10;
      const newHp = Math.min(newMax, run.hp + 12);
      const [berry] = pickRandomDistinct(getConsumableCards(), 1);
      return finish(
        {
          ...run,
          gold: run.gold - 35,
          maxHp: newMax,
          hp: newHp,
          deck: berry ? [...run.deck, createCardInstance(berry.id)] : run.deck,
        },
        `卡比兽心满意足地让开了道路：最大生命 +10、回复 12 生命，还分给你 1 张「${berry?.icon ?? ''} ${berry?.name ?? '树果'}」补给牌！`
      );
    }
    case 'snorlax_road:loot_bag': {
      const nextHp = Math.max(1, run.hp - 11);
      const [item] = pickRandomDistinct(availItems, 1);
      if (!item) return finish({ ...run, hp: nextHp, gold: run.gold + 50 }, '你摸走了 50 金币，但被卡比兽翻身压伤失去了 11 点生命！');
      return finish(
        { ...run, hp: nextHp, items: [...run.items, item.id] },
        `你拿到了携带道具「${item.icon} ${item.name}」，但被翻身的卡比兽砸掉 11 点生命！`
      );
    }
    case 'snorlax_road:nap_together': {
      const heal = Math.round(run.maxHp * 0.25);
      return finish(
        { ...run, hp: Math.min(run.maxHp, run.hp + heal) },
        `靠在软绵绵的卡比兽身旁睡了一觉，回复了 ${heal} 点生命！`
      );
    }
    case 'wandering_deleter:free_remove': {
      if (run.deck.length <= 5) return finish(run, '你的牌组已经足够精简，老爷爷摇了摇头。');
      return { ...run, activeEvent: { ...active, pickingCardMode: 'remove' } };
    }
    case 'wandering_deleter:transform_card': {
      if (run.gold < 30 || run.deck.length <= 5) return run;
      return { ...run, activeEvent: { ...active, pickingCardMode: 'transform' } };
    }
    case 'berry_grove:eat_berries': {
      const heal = Math.round(run.maxHp * 0.32);
      return finish(
        { ...run, hp: Math.min(run.maxHp, run.hp + heal) },
        `甜美的树果让你恢复了 ${heal} 点生命！`
      );
    }
    case 'berry_grove:pack_berries': {
      const [berry] = pickRandomDistinct(getConsumableCards(), 1);
      if (!berry) return finish(run, '树果已被采摘一空。');
      return finish(
        { ...run, deck: [...run.deck, createCardInstance(berry.id)] },
        `你精心采摘并收好了一张 0 费消耗补给牌「${berry.icon ?? ''} ${berry.name}」（${berry.description(false)}）！`
      );
    }
    case 'berry_grove:grab_tm': {
      const nextHp = Math.max(1, run.hp - 7);
      const [rare] = pickRandomDistinct(rareCards.length > 0 ? rareCards : poolCards, 1);
      return finish(
        { ...run, hp: nextHp, deck: [...run.deck, createCardInstance(rare.id, true)] },
        `被荆棘划伤失去 7 点生命，但你抓到了已强化的稀有技能牌「${rare.name}+」！`
      );
    }
    case 'fossil_cave:dig_relic': {
      const newMax = Math.max(35, run.maxHp - 5);
      const newHp = Math.min(run.hp, newMax);
      const [item] = pickRandomDistinct(availItems, 1);
      if (!item) return finish({ ...run, maxHp: newMax, hp: newHp, gold: run.gold + 70 }, '只挖出了一块古代金矿，获得 70 金币。');
      return finish(
        { ...run, maxHp: newMax, hp: newHp, items: [...run.items, item.id] },
        `耗费元气（最大生命 -5），挖出了珍贵的携带道具「${item.icon} ${item.name}」！`
      );
    }
    case 'fossil_cave:take_nuggets': {
      return finish({ ...run, gold: run.gold + 60 }, '你轻松收走了散落的金珠，获得 60 金币！');
    }
    case 'flame_shrine:blood_oath': {
      const nextHp = Math.max(1, run.hp - 12);
      const upgradedDeck = run.deck.map((c) =>
        c.defId === 'scratch' ? { ...c, upgraded: true } : c
      );
      const [rare] = pickRandomDistinct(rareCards.length > 0 ? rareCards : poolCards, 1);
      return finish(
        { ...run, hp: nextHp, deck: [...upgradedDeck, createCardInstance(rare.id)] },
        `古火回应了你的血誓（生命 -12）：牌组中所有「抓」已强化为「抓+」，并获赠稀有牌「${rare.name}」！`
      );
    }
    case 'flame_shrine:warm_rest': {
      const healed = Math.min(18, run.maxHp - run.hp);
      return finish({ ...run, hp: run.hp + healed }, `温暖的火光治愈了你的伤势，回复了 ${healed} 点生命。`);
    }
    case 'injured_growlithe:share_vitality': {
      const nextHp = Math.max(1, run.hp - 10);
      const newMax = run.maxHp + 8;
      const [cardDef] = pickRandomDistinct(sharedTypeCards.length > 0 ? sharedTypeCards : poolCards, 1);
      return finish(
        {
          ...run,
          hp: nextHp,
          maxHp: newMax,
          deck: [...run.deck, createCardInstance(cardDef.id, true)],
        },
        `卡蒂狗振作了起来！你的最大生命 +8，并领悟了已升级的「${cardDef.name}+」！`
      );
    }
    case 'injured_growlithe:give_potion': {
      if (run.gold < 35) return run;
      const [item] = pickRandomDistinct(availItems, 1);
      if (!item) return finish({ ...run, gold: run.gold - 35, hp: run.maxHp }, '卡蒂狗开心极了，带你找到温泉回满了生命！');
      return finish(
        { ...run, gold: run.gold - 35, items: [...run.items, item.id] },
        `花费 35 金币买药救治了它，卡蒂狗衔来「${item.icon} ${item.name}」报答你！`
      );
    }
    case 'beast_raikou:help_beast': {
      const nextHp = Math.max(1, run.hp - 8);
      return finish(
        {
          ...run,
          hp: nextHp,
          deck: [...run.deck, createCardInstance('leppa_berry_card', true)],
          pendingBeastAffinityGain: 'raikou',
        },
        '⚡ 雷公长啸一声冲破了乱流！雷公好感度永久 +1（满 3 次永久解锁【迅雷祝福】），并留下 1 张「苹野果+」答谢！'
      );
    }
    case 'beast_entei:help_beast': {
      if (run.gold < 30) return run;
      const unupgraded = run.deck.filter((c) => !c.upgraded);
      const [targetCard] = pickRandomDistinct(unupgraded, 1);
      const nextDeck = targetCard
        ? run.deck.map((c) => (c.uid === targetCard.uid ? { ...c, upgraded: true } : c))
        : run.deck;
      return finish(
        {
          ...run,
          gold: run.gold - 30,
          deck: nextDeck,
          pendingBeastAffinityGain: 'entei',
        },
        '🔥 炎帝颔首致意，圣火淬炼了你的招式！炎帝好感度永久 +1（满 3 次永久解锁【圣炎祝福】），随机升级了 1 张卡牌！'
      );
    }
    case 'beast_suicune:help_beast': {
      const nextHp = Math.max(1, run.hp - 6);
      return finish(
        {
          ...run,
          hp: nextHp,
          deck: [...run.deck, createCardInstance('lum_berry_card', true)],
          pendingBeastAffinityGain: 'suicune',
        },
        '💧 圣泉重归清澈，北风拂过你的身躯！水君好感度永久 +1（满 3 次永久解锁【清泉祝福】），并获赠 1 张「木子果+」！'
      );
    }
    default:
      return finish(run, '你离开了这里。');
  }
}

export function resolveEventCardPick(run: RunState, cardUid: string): RunState {
  const active = run.activeEvent;
  if (!active || !active.pickingCardMode) return run;

  const line = getPokemonLine(run.pokemonLineId);
  const rarePool = getCardsByPools([...line.sharedCardPools, line.signatureCardPool], true).filter(
    (c) => c.rarity === 'rare' || c.rarity === 'uncommon'
  );

  if (active.pickingCardMode === 'upgrade') {
    const nextDeck = run.deck.map((c) => (c.uid === cardUid ? { ...c, upgraded: true } : c));
    return {
      ...run,
      deck: nextDeck,
      activeEvent: { ...active, pickingCardMode: null, resolvedText: '指点完成！选中的技能牌已升级为「+」。' },
    };
  }

  if (active.pickingCardMode === 'remove') {
    return {
      ...run,
      deck: run.deck.filter((c) => c.uid !== cardUid),
      activeEvent: { ...active, pickingCardMode: null, resolvedText: '老爷爷帮你彻底忘却了那张旧招式，牌组更精炼了！' },
    };
  }

  // transform
  const [replacement] = pickRandomDistinct(rarePool, 1);
  const nextDeck = run.deck.map((c) =>
    c.uid === cardUid ? createCardInstance(replacement.id, false) : c
  );
  return {
    ...run,
    gold: Math.max(0, run.gold - 30),
    deck: nextDeck,
    activeEvent: {
      ...active,
      pickingCardMode: null,
      resolvedText: `重塑成功！旧招式蜕变成了高阶技能牌「${replacement.name}」！`,
    },
  };
}
