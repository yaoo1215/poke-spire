import { getAscensionInfo } from '../data/ascension';
import { getCardDef } from '../data/cards';
import { ENEMY_DEFINITIONS, getEnemyDef, TRAINER_ENCOUNTERS } from '../data/enemies';
import { getPokemonStage } from '../data/pokemon';
import {
  CardInstance,
  CombatLogEntry,
  CombatState,
  EnemyInstance,
  EnemyMove,
  FloatingPopup,
  MapNodeType,
  RunState,
  StatusEffects,
} from '../types/game';
import { createEmptyStatuses, nextUid, pickRandomDistinct, shuffle } from './utils';

let _eventCounter = 1;
function nextEventId(): number {
  _eventCounter += 1;
  return _eventCounter;
}

function createEnemyInstance(
  defId: string,
  ascension: number,
  options?: { isBoss?: boolean; isElite?: boolean; extraScale?: number }
): EnemyInstance {
  const def = getEnemyDef(defId);
  const asc = getAscensionInfo(ascension);
  const isBoss = options?.isBoss ?? def.tier === 'boss';
  const isElite = options?.isElite ?? def.tier.startsWith('elite');
  const mult = (isBoss ? asc.bossHpMult : asc.enemyHpMult) * (options?.extraScale ?? 1);
  const scaledHp = Math.max(10, Math.round(def.maxHp * mult));
  const statuses = createEmptyStatuses();

  if (isBoss && asc.bossStartStrength > 0) {
    statuses.strength += asc.bossStartStrength;
  }

  return {
    uid: nextUid('enemy'),
    defId: def.id,
    dexId: def.dexId,
    name: def.name,
    hp: scaledHp,
    maxHp: scaledHp,
    block: 0,
    statuses,
    moveIndex: 0,
    currentMove: def.moves[0],
    isBoss,
    isElite,
  };
}

function getTrainerIdForNode(nodeType: MapNodeType): string | null {
  switch (nodeType) {
    case 'boss_lorelei':
      return 'lorelei';
    case 'boss_bruno':
      return 'bruno';
    case 'boss_agatha':
      return 'agatha';
    case 'boss_lance':
      return 'lance';
    case 'boss_champion':
      return 'champion';
    case 'boss_red':
      return 'red';
    default:
      return null;
  }
}

export function getCardCost(card: CardInstance): number {
  const def = getCardDef(card.defId);
  return card.upgraded && def.upgradedCost !== undefined ? def.upgradedCost : def.cost;
}

export function getCardValues(card: CardInstance) {
  const def = getCardDef(card.defId);
  return card.upgraded ? def.upgraded : def.base;
}

export function isBlazeActive(run: RunState): boolean {
  const stage = getPokemonStage(run.pokemonLineId, run.stageIndex);
  return run.hp / run.maxHp <= stage.blazeThreshold;
}

export function computeCardDamage(
  run: RunState,
  combat: CombatState,
  card: CardInstance,
  targetEnemy?: EnemyInstance
): number {
  const def = getCardDef(card.defId);
  const vals = getCardValues(card);
  if (vals.damage === undefined) return 0;

  const stage = getPokemonStage(run.pokemonLineId, run.stageIndex);
  let dmg = vals.damage + combat.playerStatuses.strength + stage.allAttackFlatBonus;

  if (vals.damagePerCardPlayed) {
    dmg += vals.damagePerCardPlayed * combat.cardsPlayedThisTurn;
  }

  if (def.element === 'fire') {
    dmg += stage.fireBonusFlat;
    if (isBlazeActive(run)) {
      dmg += stage.blazeBonus;
    }
    if (run.items.includes('charcoal')) {
      dmg += 2;
    }
  }

  if ((def.element === 'dragon' || def.element === 'flying') && run.items.includes('dragon_fang')) {
    dmg += 3;
  }

  if ((combat.isBossFight || combat.isEliteFight) && run.items.includes('expert_belt')) {
    dmg += 3;
  }

  if (run.items.includes('life_orb')) {
    dmg += 3;
  }

  if (combat.playerStatuses.weak > 0 && !vals.ignoreWeak) {
    dmg = Math.floor(dmg * 0.75);
  }

  if (targetEnemy && targetEnemy.statuses.vulnerable > 0) {
    dmg = Math.floor(dmg * 1.5);
  }

  return Math.max(0, dmg);
}

export function computeEnemyIntentDamage(
  enemy: EnemyInstance,
  playerStatuses: StatusEffects,
  move: EnemyMove,
  ascension = 0
): number {
  if (!move.damage) return 0;
  const asc = getAscensionInfo(ascension);
  let dmg = Math.round(move.damage * asc.enemyDmgMult) + enemy.statuses.strength;
  if (enemy.statuses.weak > 0) {
    dmg = Math.floor(dmg * 0.75);
  }
  if (playerStatuses.vulnerable > 0) {
    dmg = Math.floor(dmg * 1.5);
  }
  return Math.max(0, dmg);
}

function drawCards(
  drawPile: CardInstance[],
  discardPile: CardInstance[],
  hand: CardInstance[],
  count: number
): { drawPile: CardInstance[]; discardPile: CardInstance[]; hand: CardInstance[] } {
  let dPile = [...drawPile];
  let disc = [...discardPile];
  const nextHand = [...hand];

  for (let i = 0; i < count; i++) {
    if (nextHand.length >= 10) break;
    if (dPile.length === 0) {
      if (disc.length === 0) break;
      dPile = shuffle(disc);
      disc = [];
    }
    const top = dPile.pop();
    if (top) nextHand.push(top);
  }

  return { drawPile: dPile, discardPile: disc, hand: nextHand };
}

export function startCombat(run: RunState, floor: number, nodeType: MapNodeType): CombatState {
  const stage = getPokemonStage(run.pokemonLineId, run.stageIndex);
  const playerStatuses = createEmptyStatuses();

  if (stage.startStrength > 0) {
    playerStatuses.strength += stage.startStrength;
  }
  if (run.items.includes('muscle_band')) {
    playerStatuses.strength += 2;
  }

  const startBlock = run.items.includes('dragon_fang') ? 6 : 0;

  let enemies: EnemyInstance[] = [];
  let relayQueue: string[] = [];
  let relayTotal = 0;
  let trainerId: string | undefined;
  let trainerName: string | undefined;
  let trainerTitle: string | undefined;
  let isBossFight = false;
  let isEliteFight = nodeType === 'elite';

  const mappedTrainerId = getTrainerIdForNode(nodeType);
  if (mappedTrainerId) {
    const enc = TRAINER_ENCOUNTERS[mappedTrainerId];
    isBossFight = true;
    trainerId = enc.id;
    trainerName = enc.trainerName;
    trainerTitle = enc.trainerTitle;
    relayTotal = enc.roster.length;
    const [firstId, ...restIds] = enc.roster;
    enemies = [createEnemyInstance(firstId, run.ascension, { isBoss: true })];
    relayQueue = restIds;
  } else if (nodeType === 'elite') {
    const eliteTier = run.act === 1 ? 'elite1' : run.act === 2 ? 'elite2' : 'elite3';
    const pool = Object.values(ENEMY_DEFINITIONS)
      .filter((e) => e.tier === eliteTier)
      .map((e) => e.id);
    const [picked] = pickRandomDistinct(pool, 1);
    enemies = [createEnemyInstance(picked, run.ascension, { isElite: true })];
  } else {
    const wildTier = run.act === 1 ? 'act1' : run.act === 2 ? 'act2' : 'act3';
    const pool = Object.values(ENEMY_DEFINITIONS)
      .filter((e) => e.tier === wildTier)
      .map((e) => e.id);
    const isDouble = floor >= 5 || (run.act >= 2 && floor >= 3);
    if (isDouble) {
      const picked = pickRandomDistinct(pool, 2);
      enemies = [
        createEnemyInstance(picked[0], run.ascension, { extraScale: 0.92 }),
        createEnemyInstance(picked[1], run.ascension, { extraScale: 0.88 }),
      ];
    } else {
      const [picked] = pickRandomDistinct(pool, 1);
      enemies = [createEnemyInstance(picked, run.ascension, { extraScale: floor >= 3 ? 1.08 : 1 })];
    }
  }

  const initialDrawCount = run.items.includes('quick_claw') ? 7 : 5;
  const shuffledDeck = shuffle(run.deck.map((c) => ({ ...c })));
  const drawn = drawCards(shuffledDeck, [], [], initialDrawCount);

  const log: CombatLogEntry[] = [
    {
      id: nextEventId(),
      text: trainerName
        ? `${trainerTitle}「${trainerName}」发起了挑战！派出了首发：${enemies[0].name}（1/${relayTotal}）！`
        : `遭遇了 ${enemies.map((e) => e.name).join('、')}！`,
      tone: 'system',
    },
  ];

  return {
    turn: 1,
    energy: 3,
    maxEnergy: 3,
    playerBlock: startBlock,
    playerStatuses,
    drawPile: drawn.drawPile,
    hand: drawn.hand,
    discardPile: drawn.discardPile,
    exhaustPile: [],
    enemies,
    selectedCardUid: null,
    playedFireThisTurn: false,
    playedSkillThisTurn: false,
    cardsPlayedThisTurn: 0,
    focusSashUsed: false,
    sitrusUsed: false,
    phase: 'player_turn',
    log,
    popups: [],
    isBossFight,
    isEliteFight,
    nodeType,
    trainerId,
    trainerName,
    trainerTitle,
    relayQueue,
    relayTotal,
    relayDefeated: 0,
    relayBanner: trainerName ? `${trainerTitle} ${trainerName} 派出了 ${enemies[0].name}！` : null,
    lastAnimKey: 1,
    playerAnim: 'idle',
    hitEnemyUids: [],
  };
}

function dealDamageToEnemy(
  enemy: EnemyInstance,
  rawDamage: number,
  popups: FloatingPopup[]
): { enemy: EnemyInstance; hpLost: number } {
  let block = enemy.block;
  let hp = enemy.hp;
  let remaining = Math.max(0, rawDamage);

  if (block > 0) {
    const absorbed = Math.min(block, remaining);
    block -= absorbed;
    remaining -= absorbed;
  }

  const hpLost = Math.min(hp, remaining);
  hp = Math.max(0, hp - remaining);

  popups.push({
    id: nextEventId(),
    targetId: enemy.uid,
    text: remaining > 0 ? `-${remaining}` : '格挡!',
    color: remaining > 0 ? '#ff6b57' : '#60a5fa',
  });

  return {
    enemy: { ...enemy, block, hp },
    hpLost,
  };
}

function checkSitrusBerry(
  hp: number,
  maxHp: number,
  items: string[],
  sitrusUsed: boolean,
  popups: FloatingPopup[],
  log: CombatLogEntry[]
): { hp: number; sitrusUsed: boolean } {
  if (!sitrusUsed && items.includes('sitrus_berry') && hp > 0 && hp / maxHp < 0.5) {
    const healed = Math.min(12, maxHp - hp);
    if (healed > 0) {
      popups.push({
        id: nextEventId(),
        targetId: 'player',
        text: `🍋 +${healed} HP`,
        color: '#4ade80',
      });
      log.push({
        id: nextEventId(),
        text: `文柚果触发！回复了 ${healed} 点生命值。`,
        tone: 'heal',
      });
      return { hp: hp + healed, sitrusUsed: true };
    }
  }
  return { hp, sitrusUsed };
}

function maybeAdvanceTrainerRelay(
  enemies: EnemyInstance[],
  relayQueue: string[],
  relayDefeated: number,
  relayTotal: number,
  trainerName: string | undefined,
  ascension: number,
  log: CombatLogEntry[]
): {
  enemies: EnemyInstance[];
  relayQueue: string[];
  relayDefeated: number;
  relayBanner: string | null;
} {
  if (!trainerName) {
    return { enemies, relayQueue, relayDefeated, relayBanner: null };
  }
  const allDead = enemies.every((e) => e.hp <= 0);
  if (!allDead) {
    return { enemies, relayQueue, relayDefeated, relayBanner: null };
  }

  const nextDefeated = relayDefeated + 1;
  if (relayQueue.length === 0) {
    return { enemies, relayQueue, relayDefeated: nextDefeated, relayBanner: null };
  }

  const [nextId, ...remainingQueue] = relayQueue;
  const nextEnemy = createEnemyInstance(nextId, ascension, { isBoss: true });
  const banner = `${trainerName} 派出了第 ${nextDefeated + 1}/${relayTotal} 只宝可梦：${nextEnemy.name}！`;
  log.push({
    id: nextEventId(),
    text: `⚡ ${banner}`,
    tone: 'system',
  });

  return {
    enemies: [nextEnemy],
    relayQueue: remainingQueue,
    relayDefeated: nextDefeated,
    relayBanner: banner,
  };
}

export function playCardInCombat(
  run: RunState,
  cardUid: string,
  targetEnemyUid?: string
): RunState {
  const combat = run.combat;
  if (!combat || combat.phase !== 'player_turn') return run;

  const cardIdx = combat.hand.findIndex((c) => c.uid === cardUid);
  if (cardIdx === -1) return run;

  const card = combat.hand[cardIdx];
  const def = getCardDef(card.defId);
  const vals = getCardValues(card);
  const cost = getCardCost(card);

  if (combat.energy < cost) return run;

  let resolvedTargetUid = targetEnemyUid;
  if (def.target === 'enemy') {
    const aliveEnemies = combat.enemies.filter((e) => e.hp > 0);
    if (aliveEnemies.length === 0) return run;
    if (!resolvedTargetUid || !aliveEnemies.some((e) => e.uid === resolvedTargetUid)) {
      resolvedTargetUid = aliveEnemies[0].uid;
    }
  }

  let nextHp = run.hp;
  let energy = combat.energy - cost;
  let playerBlock = combat.playerBlock;
  let sitrusUsed = combat.sitrusUsed;
  const playerStatuses: StatusEffects = { ...combat.playerStatuses };
  let enemies = combat.enemies.map((e) => ({ ...e, statuses: { ...e.statuses } }));
  let hand = combat.hand.filter((c) => c.uid !== cardUid);
  let drawPile = [...combat.drawPile];
  let discardPile = [...combat.discardPile];
  const exhaustPile = [...combat.exhaustPile];
  const log = [...combat.log];
  const popups: FloatingPopup[] = [];
  const hitEnemyUids: string[] = [];

  const wasFireAlreadyPlayed = combat.playedFireThisTurn;
  const wasSkillAlreadyPlayed = combat.playedSkillThisTurn;
  const cardsPlayedBefore = combat.cardsPlayedThisTurn;
  const nextCardsPlayed = cardsPlayedBefore + 1;

  // 1. Self HP loss (Flare Blitz / Belly Drum) — leaves at least 1 HP so player never suicides cleanly
  if (vals.selfDamage && nextHp > 1) {
    const loss = Math.min(vals.selfDamage, nextHp - 1);
    nextHp -= loss;
    popups.push({
      id: nextEventId(),
      targetId: 'player',
      text: `-${loss} 燃血`,
      color: '#f97316',
    });
  }

  // 2. Self heal (Roost)
  if (vals.heal && nextHp < run.maxHp) {
    const healed = Math.min(vals.heal, run.maxHp - nextHp);
    nextHp += healed;
    popups.push({
      id: nextEventId(),
      targetId: 'player',
      text: `+${healed} HP`,
      color: '#4ade80',
    });
  }

  // 3. Block gain
  if (vals.block) {
    let gain = vals.block;
    if (vals.bonusBlockIfTargetBurned && enemies.some((e) => e.hp > 0 && e.statuses.burn > 0)) {
      gain += vals.bonusBlockIfTargetBurned;
    }
    playerBlock += gain;
    popups.push({
      id: nextEventId(),
      targetId: 'player',
      text: `+${gain} 盾`,
      color: '#60a5fa',
    });
  }

  if (def.cardType === 'skill' && !wasSkillAlreadyPlayed && run.items.includes('light_clay')) {
    playerBlock += 3;
    popups.push({
      id: nextEventId(),
      targetId: 'player',
      text: '+3 黏土盾',
      color: '#38bdf8',
    });
  }

  // 4. Self buffs & powers
  if (vals.strength) {
    playerStatuses.strength += vals.strength;
    popups.push({
      id: nextEventId(),
      targetId: 'player',
      text: `+${vals.strength} 力量`,
      color: '#f59e0b',
    });
  }
  if (vals.sunnyBurnPerTurn) {
    playerStatuses.sunnyBurn += vals.sunnyBurnPerTurn;
  }
  if (vals.extraDrawPerTurn) {
    playerStatuses.tailwindDraw += vals.extraDrawPerTurn;
  }

  // 5. Damage & debuffs on enemies
  const targetIndices: number[] =
    def.target === 'all_enemies'
      ? enemies.map((e, idx) => (e.hp > 0 ? idx : -1)).filter((i) => i !== -1)
      : def.target === 'enemy'
        ? [enemies.findIndex((e) => e.uid === resolvedTargetUid)]
        : [];

  let hits = vals.hits ?? 1;
  if (vals.bonusHitIfCardsPlayed && cardsPlayedBefore >= vals.bonusHitIfCardsPlayed) {
    hits += 1;
    log.push({
      id: nextEventId(),
      text: `「${def.name}」触发连击效果：追加 1 次攻击！`,
      tone: 'system',
    });
  }

  const burnBonus = run.items.includes('wide_lens') ? 2 : 0;

  // Build snapshot with updated HP so Blaze immediately reflects self-damage (e.g. Flare Blitz / Belly Drum!)
  const runForDmg: RunState = { ...run, hp: nextHp };
  const combatForDmg: CombatState = { ...combat, playerStatuses };

  for (const idx of targetIndices) {
    if (idx < 0 || !enemies[idx] || enemies[idx].hp <= 0) continue;

    if (vals.damage !== undefined) {
      hitEnemyUids.push(enemies[idx].uid);
      for (let h = 0; h < hits; h++) {
        if (enemies[idx].hp <= 0) break;
        const dmg = computeCardDamage(runForDmg, combatForDmg, card, enemies[idx]);
        const res = dealDamageToEnemy(enemies[idx], dmg, popups);
        enemies[idx] = res.enemy;

        // Enemy Thorns counter-damage on player attack hits
        if (enemies[idx].statuses.thorns > 0 && nextHp > 0) {
          let thornRem = enemies[idx].statuses.thorns;
          if (playerBlock > 0) {
            const abs = Math.min(playerBlock, thornRem);
            playerBlock -= abs;
            thornRem -= abs;
          }
          if (thornRem > 0) {
            nextHp = Math.max(1, nextHp - thornRem);
            popups.push({
              id: nextEventId(),
              targetId: 'player',
              text: `-${thornRem} 反伤`,
              color: '#f43f5e',
            });
          }
        }
      }
    }

    if (enemies[idx].hp > 0) {
      if (vals.burn) {
        const applied = vals.burn + burnBonus;
        enemies[idx].statuses.burn += applied;
        popups.push({
          id: nextEventId(),
          targetId: enemies[idx].uid,
          text: `+${applied} 灼烧`,
          color: '#fb923c',
        });
      }
      if (vals.doubleBurn && enemies[idx].statuses.burn > 0) {
        const added = enemies[idx].statuses.burn;
        enemies[idx].statuses.burn *= 2;
        popups.push({
          id: nextEventId(),
          targetId: enemies[idx].uid,
          text: `灼烧×2 (+${added})`,
          color: '#fb923c',
        });
      }
      if (vals.weak) {
        enemies[idx].statuses.weak += vals.weak;
      }
      if (vals.vulnerable) {
        enemies[idx].statuses.vulnerable += vals.vulnerable;
      }
      if (vals.burnTriggerTimes) {
        const burnStacks = enemies[idx].statuses.burn;
        if (burnStacks > 0) {
          hitEnemyUids.push(enemies[idx].uid);
          for (let t = 0; t < vals.burnTriggerTimes; t++) {
            if (enemies[idx].hp <= 0) break;
            const res = dealDamageToEnemy(enemies[idx], burnStacks, popups);
            enemies[idx] = res.enemy;
          }
          log.push({
            id: nextEventId(),
            text: `「爆焰引燃」引爆了 ${enemies[idx].name} 的 ${burnStacks} 层灼烧（×${vals.burnTriggerTimes}）！`,
            tone: 'burn',
          });
        }
      }
    }
  }

  // 6. Life Orb recoil
  if (def.cardType === 'attack' && run.items.includes('life_orb') && nextHp > 1) {
    nextHp -= 1;
    popups.push({
      id: nextEventId(),
      targetId: 'player',
      text: '-1 宝珠',
      color: '#e879f9',
    });
  }

  // Sitrus Berry check after any self-damage/thorns
  const sitrusCheck = checkSitrusBerry(nextHp, run.maxHp, run.items, sitrusUsed, popups, log);
  nextHp = sitrusCheck.hp;
  sitrusUsed = sitrusCheck.sitrusUsed;

  // 7. Card draw, energy gain, Metronome & combo refund
  let cardsToDraw = vals.draw ?? 0;
  if (vals.energyGain) {
    energy += vals.energyGain;
  }
  if (vals.comboFireRefund && wasFireAlreadyPlayed) {
    energy += 1;
    cardsToDraw += 1;
    log.push({
      id: nextEventId(),
      text: '「热风疾翼」触发火系连携：回 1 费并抽 1 牌！',
      tone: 'system',
    });
  }
  if (nextCardsPlayed === 4 && run.items.includes('metronome')) {
    energy += 1;
    cardsToDraw += 1;
    popups.push({
      id: nextEventId(),
      targetId: 'player',
      text: '🎵 +1费 +1牌',
      color: '#facc15',
    });
    log.push({
      id: nextEventId(),
      text: '节拍器触发（本回合第 4 张牌）：回复 1 点能量并抽 1 张牌！',
      tone: 'system',
    });
  }

  if (def.exhaust || def.cardType === 'power') {
    exhaustPile.push(card);
  } else {
    discardPile.push(card);
  }

  if (cardsToDraw > 0) {
    const drawn = drawCards(drawPile, discardPile, hand, cardsToDraw);
    drawPile = drawn.drawPile;
    discardPile = drawn.discardPile;
    hand = drawn.hand;
  }

  log.push({
    id: nextEventId(),
    text: `打出了「${def.name}${card.upgraded ? '+' : ''}」。`,
    tone: def.cardType === 'attack' ? 'damage' : 'block',
  });

  const newlyDefeated = enemies.filter(
    (e, i) => e.hp <= 0 && combat.enemies[i].hp > 0
  ).length;

  // Trainer 3-Pokémon Relay progression!
  const relayRes = maybeAdvanceTrainerRelay(
    enemies,
    combat.relayQueue,
    combat.relayDefeated,
    combat.relayTotal,
    combat.trainerName,
    run.ascension,
    log
  );
  enemies = relayRes.enemies;

  const allDead = enemies.every((e) => e.hp <= 0) && relayRes.relayQueue.length === 0;
  const nextPhase: CombatState['phase'] = allDead ? 'victory' : 'player_turn';

  if (allDead && run.items.includes('shell_bell')) {
    const healed = Math.min(8, run.maxHp - nextHp);
    if (healed > 0) {
      nextHp += healed;
      log.push({
        id: nextEventId(),
        text: `贝壳之铃生效，回复了 ${healed} 点生命值。`,
        tone: 'heal',
      });
    }
  }

  return {
    ...run,
    hp: nextHp,
    stats: {
      ...run.stats,
      cardsPlayed: run.stats.cardsPlayed + 1,
      enemiesDefeated: run.stats.enemiesDefeated + newlyDefeated,
      elitesDefeated: run.stats.elitesDefeated + (allDead && combat.isEliteFight ? 1 : 0),
    },
    combat: {
      ...combat,
      energy,
      playerBlock,
      playerStatuses,
      enemies,
      hand,
      drawPile,
      discardPile,
      exhaustPile,
      selectedCardUid: null,
      playedFireThisTurn: wasFireAlreadyPlayed || def.element === 'fire',
      playedSkillThisTurn: wasSkillAlreadyPlayed || def.cardType === 'skill',
      cardsPlayedThisTurn: nextCardsPlayed,
      sitrusUsed,
      phase: nextPhase,
      log: log.slice(-20),
      popups,
      relayQueue: relayRes.relayQueue,
      relayDefeated: relayRes.relayDefeated,
      relayBanner: relayRes.relayBanner,
      lastAnimKey: combat.lastAnimKey + 1,
      playerAnim: def.cardType === 'attack' ? 'attack' : 'idle',
      hitEnemyUids,
    },
  };
}

export function endPlayerTurn(run: RunState): RunState {
  const combat = run.combat;
  if (!combat || combat.phase !== 'player_turn') return run;

  let nextHp = run.hp;
  let playerBlock = combat.playerBlock;
  let focusSashUsed = combat.focusSashUsed;
  let sitrusUsed = combat.sitrusUsed;
  let playerWasHit = false;
  const playerStatuses: StatusEffects = { ...combat.playerStatuses };
  let enemies = combat.enemies.map((e) => ({ ...e, statuses: { ...e.statuses } }));
  let discardPile = [...combat.discardPile, ...combat.hand];
  let drawPile = [...combat.drawPile];
  const log = [...combat.log];
  const popups: FloatingPopup[] = [];
  const hitEnemyUids: string[] = [];

  // Leftovers heal at end of player turn
  if (run.items.includes('leftovers') && nextHp < run.maxHp) {
    const heal = Math.min(2, run.maxHp - nextHp);
    nextHp += heal;
    popups.push({
      id: nextEventId(),
      targetId: 'player',
      text: `+${heal} HP`,
      color: '#4ade80',
    });
  }

  // ===== Enemy Turn =====
  for (let i = 0; i < enemies.length; i++) {
    let enemy = enemies[i];
    if (enemy.hp <= 0) continue;

    enemy.block = 0;
    const move = enemy.currentMove;

    if (move.block) {
      enemy.block += move.block;
      popups.push({
        id: nextEventId(),
        targetId: enemy.uid,
        text: `+${move.block} 盾`,
        color: '#60a5fa',
      });
    }

    if (move.heal) {
      const healed = Math.min(move.heal, enemy.maxHp - enemy.hp);
      enemy.hp += healed;
      if (healed > 0) {
        popups.push({
          id: nextEventId(),
          targetId: enemy.uid,
          text: `+${healed} HP`,
          color: '#4ade80',
        });
      }
    }

    if (move.strength) {
      enemy.statuses.strength += move.strength;
      popups.push({
        id: nextEventId(),
        targetId: enemy.uid,
        text: `+${move.strength} 力量`,
        color: '#f59e0b',
      });
    }

    if (move.thorns) {
      enemy.statuses.thorns += move.thorns;
    }

    if (move.damage) {
      const hits = move.hits ?? 1;
      for (let h = 0; h < hits; h++) {
        if (nextHp <= 0) break;
        const dmg = computeEnemyIntentDamage(enemy, playerStatuses, move, run.ascension);
        let remaining = dmg;
        if (playerBlock > 0) {
          const absorbed = Math.min(playerBlock, remaining);
          playerBlock -= absorbed;
          remaining -= absorbed;
        }
        if (remaining > 0) {
          nextHp -= remaining;
          playerWasHit = true;
          popups.push({
            id: nextEventId(),
            targetId: 'player',
            text: `-${remaining}`,
            color: '#ef4444',
          });

          if (nextHp <= 0 && run.items.includes('focus_sash') && !focusSashUsed) {
            nextHp = 1;
            playerBlock += 12;
            focusSashUsed = true;
            log.push({
              id: nextEventId(),
              text: '气势披带发动！以 1 HP 撑住致命一击并获得 12 点格挡！',
              tone: 'heal',
            });
            popups.push({
              id: nextEventId(),
              targetId: 'player',
              text: '气势披带!',
              color: '#facc15',
            });
          } else {
            const sitrusCheck = checkSitrusBerry(
              nextHp,
              run.maxHp,
              run.items,
              sitrusUsed,
              popups,
              log
            );
            nextHp = sitrusCheck.hp;
            sitrusUsed = sitrusCheck.sitrusUsed;
          }
        } else {
          popups.push({
            id: nextEventId(),
            targetId: 'player',
            text: '完全格挡',
            color: '#60a5fa',
          });
        }

        if (run.items.includes('rocky_helmet') && enemy.hp > 0) {
          const thornRes = dealDamageToEnemy(enemy, 4, popups);
          enemy = thornRes.enemy;
          hitEnemyUids.push(enemy.uid);
        }
      }
    }

    if (move.applyWeak) {
      if (run.items.includes('white_herb')) {
        log.push({
          id: nextEventId(),
          text: '白色香草抵消了「虚弱」效果！',
          tone: 'heal',
        });
      } else {
        playerStatuses.weak += move.applyWeak;
      }
    }
    if (move.applyVulnerable) {
      playerStatuses.vulnerable += move.applyVulnerable;
    }

    log.push({
      id: nextEventId(),
      text: `${enemy.name} 使用了「${move.name}」（${move.desc}）。`,
      tone: move.damage ? 'damage' : 'system',
    });

    // Tick Burn on enemy
    if (enemy.hp > 0 && enemy.statuses.burn > 0) {
      const burnDmg = enemy.statuses.burn;
      const burnRes = dealDamageToEnemy(enemy, burnDmg, popups);
      enemy = burnRes.enemy;
      hitEnemyUids.push(enemy.uid);
      enemy.statuses.burn = Math.max(0, enemy.statuses.burn - 1);
      log.push({
        id: nextEventId(),
        text: `${enemy.name} 受到 ${burnDmg} 点灼烧伤害！`,
        tone: 'burn',
      });
    }

    if (enemy.statuses.weak > 0) enemy.statuses.weak -= 1;
    if (enemy.statuses.vulnerable > 0) enemy.statuses.vulnerable -= 1;

    const enemyDef = getEnemyDef(enemy.defId);
    const nextMoveIdx = (enemy.moveIndex + 1) % enemyDef.moves.length;
    enemy.moveIndex = nextMoveIdx;
    enemy.currentMove = enemyDef.moves[nextMoveIdx];

    enemies[i] = enemy;
  }

  const newlyDefeated = enemies.filter(
    (e, i) => e.hp <= 0 && combat.enemies[i].hp > 0
  ).length;

  if (nextHp <= 0) {
    return {
      ...run,
      hp: 0,
      screen: 'defeat',
      combat: {
        ...combat,
        enemies,
        hand: [],
        discardPile,
        playerBlock: 0,
        focusSashUsed,
        sitrusUsed,
        phase: 'defeat',
        log: log.slice(-20),
        popups,
        lastAnimKey: combat.lastAnimKey + 1,
        playerAnim: 'hit',
        hitEnemyUids,
      },
    };
  }

  // Check trainer relay if enemy died to burn or Rocky Helmet
  const relayRes = maybeAdvanceTrainerRelay(
    enemies,
    combat.relayQueue,
    combat.relayDefeated,
    combat.relayTotal,
    combat.trainerName,
    run.ascension,
    log
  );
  enemies = relayRes.enemies;

  const allDead = enemies.every((e) => e.hp <= 0) && relayRes.relayQueue.length === 0;
  if (allDead) {
    if (run.items.includes('shell_bell')) {
      const healed = Math.min(8, run.maxHp - nextHp);
      if (healed > 0) {
        nextHp += healed;
        log.push({
          id: nextEventId(),
          text: `贝壳之铃生效，回复了 ${healed} 点生命值。`,
          tone: 'heal',
        });
      }
    }

    return {
      ...run,
      hp: nextHp,
      stats: {
        ...run.stats,
        enemiesDefeated: run.stats.enemiesDefeated + newlyDefeated,
        elitesDefeated: run.stats.elitesDefeated + (combat.isEliteFight ? 1 : 0),
      },
      combat: {
        ...combat,
        enemies,
        hand: [],
        discardPile,
        playerBlock: 0,
        focusSashUsed,
        sitrusUsed,
        phase: 'victory',
        log: log.slice(-20),
        popups,
        relayQueue: relayRes.relayQueue,
        relayDefeated: relayRes.relayDefeated,
        relayBanner: relayRes.relayBanner,
        lastAnimKey: combat.lastAnimKey + 1,
        playerAnim: playerWasHit ? 'hit' : 'idle',
        hitEnemyUids,
      },
    };
  }

  // ===== Start Next Player Turn =====
  if (playerStatuses.weak > 0) playerStatuses.weak -= 1;
  if (playerStatuses.vulnerable > 0) playerStatuses.vulnerable -= 1;

  if (playerStatuses.sunnyBurn > 0) {
    for (let i = 0; i < enemies.length; i++) {
      if (enemies[i].hp > 0) {
        enemies[i].statuses.burn += playerStatuses.sunnyBurn;
      }
    }
    log.push({
      id: nextEventId(),
      text: `大晴天照耀全场，敌人获得 ${playerStatuses.sunnyBurn} 层「灼烧」。`,
      tone: 'burn',
    });
  }

  const drawCount = 5 + playerStatuses.tailwindDraw;
  const drawn = drawCards(drawPile, discardPile, [], drawCount);

  return {
    ...run,
    hp: nextHp,
    stats: {
      ...run.stats,
      turnsTaken: run.stats.turnsTaken + 1,
      enemiesDefeated: run.stats.enemiesDefeated + newlyDefeated,
    },
    combat: {
      ...combat,
      turn: combat.turn + 1,
      energy: combat.maxEnergy,
      playerBlock: 0,
      playerStatuses,
      enemies,
      drawPile: drawn.drawPile,
      hand: drawn.hand,
      discardPile: drawn.discardPile,
      selectedCardUid: null,
      playedFireThisTurn: false,
      playedSkillThisTurn: false,
      cardsPlayedThisTurn: 0,
      focusSashUsed,
      sitrusUsed,
      phase: 'player_turn',
      log: log.slice(-20),
      popups,
      relayQueue: relayRes.relayQueue,
      relayDefeated: relayRes.relayDefeated,
      relayBanner: relayRes.relayBanner,
      lastAnimKey: combat.lastAnimKey + 1,
      playerAnim: playerWasHit ? 'hit' : 'idle',
      hitEnemyUids,
    },
  };
}
