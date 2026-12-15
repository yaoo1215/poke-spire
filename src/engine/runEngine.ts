import { getCardsByPools } from '../data/cards';
import { getEnemyDef } from '../data/enemies';
import { getAvailableItems } from '../data/items';
import { getPokemonLine, getPokemonStage } from '../data/pokemon';
import {
  CardInstance,
  CombatState,
  RewardState,
  RunState,
  ShopState,
} from '../types/game';
import { startCombat } from './combatEngine';
import { generateTowerMap } from './mapGenerator';
import { nextUid, pickRandomDistinct, randomInt } from './utils';

export function createCardInstance(defId: string, upgraded = false): CardInstance {
  return {
    uid: nextUid('card'),
    defId,
    upgraded,
  };
}

export function createNewRun(pokemonLineId = 'charmander'): RunState {
  const line = getPokemonLine(pokemonLineId);
  const stage0 = line.stages[0];

  return {
    screen: 'map',
    pokemonLineId,
    stageIndex: 0,
    hp: stage0.hpGain,
    maxHp: stage0.hpGain,
    gold: 60,
    deck: line.starterDeckDefIds.map((defId) => createCardInstance(defId)),
    items: [],
    map: generateTowerMap(),
    currentFloor: 0,
    currentNodeId: null,
    combat: null,
    reward: null,
    shop: null,
    stats: {
      enemiesDefeated: 0,
      cardsPlayed: 0,
      turnsTaken: 1,
    },
  };
}

export function generateCombatReward(run: RunState, combat: CombatState): RewardState {
  const line = getPokemonLine(run.pokemonLineId);
  const allPools = [...line.sharedCardPools, line.signatureCardPool];
  const candidateCards = getCardsByPools(allPools, true);

  let gold = 0;
  for (const enemy of combat.enemies) {
    const def = getEnemyDef(enemy.defId);
    gold += randomInt(def.goldMin, def.goldMax);
  }
  if (run.items.includes('amulet_coin')) {
    gold = Math.round(gold * 1.4);
  }

  const cardChoices = pickRandomDistinct(candidateCards, 3);

  let itemReward = undefined;
  if (combat.isBossFight) {
    const available = getAvailableItems(run.items);
    if (available.length > 0) {
      itemReward = pickRandomDistinct(available, 1)[0];
    }
  }

  let pendingEvolutionToStage: number | undefined;
  let evolutionCardChoices = undefined;

  if (combat.nodeType === 'boss_evo1' && run.stageIndex < 1) {
    pendingEvolutionToStage = 1;
    const sigCards = getCardsByPools([line.signatureCardPool], true);
    const rareOrSig = sigCards.length >= 3 ? sigCards : candidateCards;
    evolutionCardChoices = pickRandomDistinct(rareOrSig, 3);
  } else if (combat.nodeType === 'boss_evo2' && run.stageIndex < 2) {
    pendingEvolutionToStage = 2;
    const highCards = candidateCards.filter(
      (c) => c.rarity === 'rare' || c.pool === line.signatureCardPool
    );
    evolutionCardChoices = pickRandomDistinct(highCards, 3);
  }

  return {
    gold,
    cardChoices,
    itemReward,
    goldClaimed: false,
    cardClaimed: false,
    itemClaimed: !itemReward,
    pendingEvolutionToStage,
    evolutionCardChoices,
  };
}

export function generateShop(run: RunState): ShopState {
  const line = getPokemonLine(run.pokemonLineId);
  const poolCards = getCardsByPools([...line.sharedCardPools, line.signatureCardPool], true);
  const pickedCards = pickRandomDistinct(poolCards, 4);

  const priceByRarity = {
    starter: 35,
    common: 48,
    uncommon: 72,
    rare: 105,
  };

  const availableItems = getAvailableItems(run.items);
  const pickedItems = pickRandomDistinct(availableItems, 2);

  return {
    cards: pickedCards.map((def) => ({
      def,
      price: priceByRarity[def.rarity] + randomInt(-4, 6),
      sold: false,
    })),
    items: pickedItems.map((def) => ({
      def,
      price: def.price,
      sold: false,
    })),
    removePrice: 55,
    removedCard: false,
  };
}

export function enterMapNode(run: RunState, nodeId: string): RunState {
  const node = run.map.find((n) => n.id === nodeId);
  if (!node) return run;

  const updatedMap = run.map.map((n) =>
    n.id === nodeId ? { ...n, visited: true } : n
  );

  const base: RunState = {
    ...run,
    map: updatedMap,
    currentFloor: node.floor,
    currentNodeId: node.id,
    reward: null,
    shop: null,
  };

  if (node.type === 'center') {
    return {
      ...base,
      screen: 'center',
      combat: null,
    };
  }

  if (node.type === 'shop') {
    return {
      ...base,
      screen: 'shop',
      combat: null,
      shop: generateShop(base),
    };
  }

  return {
    ...base,
    screen: 'combat',
    combat: startCombat(base, node.floor, node.type),
  };
}

export function applyEvolution(run: RunState, chosenCardDefId?: string): RunState {
  const targetStage = run.reward?.pendingEvolutionToStage;
  if (targetStage === undefined) {
    return { ...run, screen: 'map', reward: null, combat: null };
  }

  const nextStage = getPokemonStage(run.pokemonLineId, targetStage);
  const newMaxHp = run.maxHp + nextStage.hpGain;
  const healAmount = nextStage.hpGain + 10;
  const newHp = Math.min(newMaxHp, run.hp + healAmount);

  const nextDeck = chosenCardDefId
    ? [...run.deck, createCardInstance(chosenCardDefId)]
    : run.deck;

  return {
    ...run,
    stageIndex: targetStage,
    maxHp: newMaxHp,
    hp: newHp,
    deck: nextDeck,
    reward: null,
    combat: null,
    screen: 'map',
  };
}
