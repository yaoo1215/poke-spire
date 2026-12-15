import { getCardDef } from '../data/cards';
import { ENEMY_DEFINITIONS, getEnemyDef } from '../data/enemies';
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

function createEnemyInstance(defId: string, hpScale = 1): EnemyInstance {
  const def = getEnemyDef(defId);
  const scaledHp = Math.round(def.maxHp * hpScale);
  return {
    uid: nextUid('enemy'),
    defId: def.id,
    dexId: def.dexId,
    name: def.name,
    hp: scaledHp,
    maxHp: scaledHp,
    block: 0,
    statuses: createEmptyStatuses(),
    moveIndex: 0,
    currentMove: def.moves[0],
    isBoss: def.tier === 'boss1' || def.tier === 'boss2' || def.tier === 'final_boss',
  };
}

export function spawnEnemiesForNode(floor: number, nodeType: MapNodeType): EnemyInstance[] {
  if (nodeType === 'boss_evo1') {
    return [createEnemyInstance('beedrill')];
  }
  if (nodeType === 'boss_evo2') {
    return [createEnemyInstance('pidgeot')];
  }
  if (nodeType === 'final_boss') {
    return [createEnemyInstance('onix')];
  }

  const earlyIds = Object.values(ENEMY_DEFINITIONS)
    .filter((e) => e.tier === 'early')
    .map((e) => e.id);
  const midIds = Object.values(ENEMY_DEFINITIONS)
    .filter((e) => e.tier === 'mid')
    .map((e) => e.id);

  // 1~3层：单只野生前期精灵（第3层偶发双早期怪或微幅强化）
  if (floor <= 2) {
    const [picked] = pickRandomDistinct(earlyIds, 1);
    return [createEnemyInstance(picked, floor === 2 ? 1.08 : 1)];
  }
  if (floor === 3) {
    const picked = pickRandomDistinct(earlyIds, 2);
    return [createEnemyInstance(picked[0], 0.9), createEnemyInstance(picked[1], 0.85)];
  }
  // 5~7层：进阶野生精灵（6层双怪）
  if (floor === 5 || floor === 7) {
    const [picked] = pickRandomDistinct(midIds, 1);
    return [createEnemyInstance(picked, floor === 7 ? 1.15 : 1)];
  }
  if (floor === 6) {
    const [mid] = pickRandomDistinct(midIds, 1);
    const [early] = pickRandomDistinct(earlyIds, 1);
    return [createEnemyInstance(mid, 0.95), createEnemyInstance(early, 1.05)];
  }
  // 9~10层：双进阶野生精灵检验完全体喷火龙
  const picked = pickRandomDistinct(midIds, 2);
  const scale = floor >= 10 ? 1.12 : 1.0;
  return [createEnemyInstance(picked[0], scale), createEnemyInstance(picked[1], scale)];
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
  let dmg = vals.damage + combat.playerStatuses.strength;

  if (def.element === 'fire') {
    dmg += stage.fireBonusFlat;
    if (isBlazeActive(run)) {
      dmg += stage.blazeBonus;
    }
    if (run.items.includes('charcoal')) {
      dmg += 2;
    }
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
  move: EnemyMove
): number {
  if (!move.damage) return 0;
  let dmg = move.damage + enemy.statuses.strength;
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
  const enemies = spawnEnemiesForNode(floor, nodeType);
  const playerStatuses = createEmptyStatuses();

  if (stage.startStrength > 0) {
    playerStatuses.strength += stage.startStrength;
  }
  if (run.items.includes('muscle_band')) {
    playerStatuses.strength += 2;
  }

  const initialDrawCount = run.items.includes('quick_claw') ? 7 : 5;
  const shuffledDeck = shuffle(run.deck.map((c) => ({ ...c })));
  const drawn = drawCards(shuffledDeck, [], [], initialDrawCount);

  const log: CombatLogEntry[] = [
    {
      id: nextEventId(),
      text: `遭遇了 ${enemies.map((e) => e.name).join('、')}！`,
      tone: 'system',
    },
  ];

  if (playerStatuses.strength > 0) {
    log.push({
      id: nextEventId(),
      text: `开局触发增益：获得 ${playerStatuses.strength} 层「力量」。`,
      tone: 'system',
    });
  }

  return {
    turn: 1,
    energy: 3,
    maxEnergy: 3,
    playerBlock: 0,
    playerStatuses,
    drawPile: drawn.drawPile,
    hand: drawn.hand,
    discardPile: drawn.discardPile,
    exhaustPile: [],
    enemies,
    selectedCardUid: null,
    playedFireThisTurn: false,
    playedSkillThisTurn: false,
    focusSashUsed: false,
    phase: 'player_turn',
    log,
    popups: [],
    isBossFight: nodeType === 'boss_evo1' || nodeType === 'boss_evo2' || nodeType === 'final_boss',
    nodeType,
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

  // Validate target for single-enemy cards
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
  const playerStatuses: StatusEffects = { ...combat.playerStatuses };
  let enemies = combat.enemies.map((e) => ({ ...e, statuses: { ...e.statuses } }));
  let hand = combat.hand.filter((c) => c.uid !== cardUid);
  let drawPile = [...combat.drawPile];
  let discardPile = [...combat.discardPile];
  const exhaustPile = [...combat.exhaustPile];
  const log = [...combat.log];
  const popups: FloatingPopup[] = [];

  const wasFireAlreadyPlayed = combat.playedFireThisTurn;
  const wasSkillAlreadyPlayed = combat.playedSkillThisTurn;

  // 1. Block gain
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

  // Light Clay bonus on first skill played each turn
  if (def.cardType === 'skill' && !wasSkillAlreadyPlayed && run.items.includes('light_clay')) {
    playerBlock += 3;
    popups.push({
      id: nextEventId(),
      targetId: 'player',
      text: '+3 黏土盾',
      color: '#38bdf8',
    });
  }

  // 2. Self buffs & powers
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

  // 3. Damage & debuffs on enemies
  const targetIndices: number[] =
    def.target === 'all_enemies'
      ? enemies.map((e, idx) => (e.hp > 0 ? idx : -1)).filter((i) => i !== -1)
      : def.target === 'enemy'
        ? [enemies.findIndex((e) => e.uid === resolvedTargetUid)]
        : [];

  const hits = vals.hits ?? 1;

  for (const idx of targetIndices) {
    if (idx < 0 || !enemies[idx] || enemies[idx].hp <= 0) continue;

    if (vals.damage !== undefined) {
      for (let h = 0; h < hits; h++) {
        if (enemies[idx].hp <= 0) break;
        const dmg = computeCardDamage(run, combat, card, enemies[idx]);
        const res = dealDamageToEnemy(enemies[idx], dmg, popups);
        enemies[idx] = res.enemy;
      }
    }

    if (enemies[idx].hp > 0) {
      if (vals.burn) {
        enemies[idx].statuses.burn += vals.burn;
        popups.push({
          id: nextEventId(),
          targetId: enemies[idx].uid,
          text: `+${vals.burn} 灼烧`,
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
          for (let t = 0; t < vals.burnTriggerTimes; t++) {
            if (enemies[idx].hp <= 0) break;
            const res = dealDamageToEnemy(enemies[idx], burnStacks, popups);
            enemies[idx] = res.enemy;
          }
          log.push({
            id: nextEventId(),
            text: `「爆焰引燃」引爆了 ${enemies[idx].name} 身上 ${burnStacks} 层灼烧（×${vals.burnTriggerTimes}）！`,
            tone: 'burn',
          });
        } else {
          log.push({
            id: nextEventId(),
            text: `${enemies[idx].name} 身上没有灼烧层数，爆焰引燃未能生效。`,
            tone: 'system',
          });
        }
      }
    }
  }

  // 4. Life Orb recoil (never kills you directly; stops at 1 HP)
  if (def.cardType === 'attack' && run.items.includes('life_orb') && nextHp > 1) {
    nextHp -= 1;
    popups.push({
      id: nextEventId(),
      targetId: 'player',
      text: '-1 宝珠反伤',
      color: '#e879f9',
    });
  }

  // 5. Card draw & combo refund
  let cardsToDraw = vals.draw ?? 0;
  if (vals.energyGain) {
    energy += vals.energyGain;
  }
  if (vals.comboFireRefund && wasFireAlreadyPlayed) {
    energy += 1;
    cardsToDraw += 1;
    log.push({
      id: nextEventId(),
      text: '「热风疾翼」触发火系连携：回复 1 点能量并抽 1 张牌！',
      tone: 'system',
    });
  }

  // Move played card to discard or exhaust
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

  const allDead = enemies.every((e) => e.hp <= 0);
  const newlyDefeated = enemies.filter(
    (e, i) => e.hp <= 0 && combat.enemies[i].hp > 0
  ).length;

  let nextPhase: CombatState['phase'] = allDead ? 'victory' : 'player_turn';

  // Shell Bell heal on victory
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
      phase: nextPhase,
      log: log.slice(-18),
      popups,
    },
  };
}

export function endPlayerTurn(run: RunState): RunState {
  const combat = run.combat;
  if (!combat || combat.phase !== 'player_turn') return run;

  let nextHp = run.hp;
  let playerBlock = combat.playerBlock;
  let focusSashUsed = combat.focusSashUsed;
  const playerStatuses: StatusEffects = { ...combat.playerStatuses };
  let enemies = combat.enemies.map((e) => ({ ...e, statuses: { ...e.statuses } }));
  let discardPile = [...combat.discardPile, ...combat.hand];
  let drawPile = [...combat.drawPile];
  let hand: CardInstance[] = [];
  const log = [...combat.log];
  const popups: FloatingPopup[] = [];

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

    // Reset enemy block at start of its own turn
    enemy.block = 0;
    const move = enemy.currentMove;

    // 1. Enemy block
    if (move.block) {
      enemy.block += move.block;
      popups.push({
        id: nextEventId(),
        targetId: enemy.uid,
        text: `+${move.block} 盾`,
        color: '#60a5fa',
      });
    }

    // 2. Enemy heal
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

    // 3. Enemy strength buff
    if (move.strength) {
      enemy.statuses.strength += move.strength;
      popups.push({
        id: nextEventId(),
        targetId: enemy.uid,
        text: `+${move.strength} 力量`,
        color: '#f59e0b',
      });
    }

    // 4. Enemy attack
    if (move.damage) {
      const hits = move.hits ?? 1;
      for (let h = 0; h < hits; h++) {
        if (nextHp <= 0) break;
        const dmg = computeEnemyIntentDamage(enemy, playerStatuses, move);
        let remaining = dmg;
        if (playerBlock > 0) {
          const absorbed = Math.min(playerBlock, remaining);
          playerBlock -= absorbed;
          remaining -= absorbed;
        }
        if (remaining > 0) {
          nextHp -= remaining;
          popups.push({
            id: nextEventId(),
            targetId: 'player',
            text: `-${remaining}`,
            color: '#ef4444',
          });

          // Focus Sash save
          if (nextHp <= 0 && run.items.includes('focus_sash') && !focusSashUsed) {
            nextHp = 1;
            playerBlock += 10;
            focusSashUsed = true;
            log.push({
              id: nextEventId(),
              text: '气势披带发动！以 1 HP 撑住致命一击并获得 10 点格挡！',
              tone: 'heal',
            });
            popups.push({
              id: nextEventId(),
              targetId: 'player',
              text: '气势披带!',
              color: '#facc15',
            });
          }
        } else {
          popups.push({
            id: nextEventId(),
            targetId: 'player',
            text: '完全格挡',
            color: '#60a5fa',
          });
        }

        // Rocky Helmet thorns on every enemy attack hit
        if (run.items.includes('rocky_helmet') && enemy.hp > 0) {
          const thornRes = dealDamageToEnemy(enemy, 4, popups);
          enemy = thornRes.enemy;
        }
      }
    }

    // 5. Enemy debuffs to player
    if (move.applyWeak) {
      playerStatuses.weak += move.applyWeak;
    }
    if (move.applyVulnerable) {
      playerStatuses.vulnerable += move.applyVulnerable;
    }

    log.push({
      id: nextEventId(),
      text: `${enemy.name} 使用了「${move.name}」（${move.desc}）。`,
      tone: move.damage ? 'damage' : 'system',
    });

    // 6. Tick Burn on enemy at end of enemy turn
    if (enemy.hp > 0 && enemy.statuses.burn > 0) {
      const burnDmg = enemy.statuses.burn;
      const burnRes = dealDamageToEnemy(enemy, burnDmg, popups);
      enemy = burnRes.enemy;
      enemy.statuses.burn = Math.max(0, enemy.statuses.burn - 1);
      log.push({
        id: nextEventId(),
        text: `${enemy.name} 受到 ${burnDmg} 点灼烧伤害！`,
        tone: 'burn',
      });
    }

    // Decrement enemy temporary statuses & advance move cycle
    if (enemy.statuses.weak > 0) enemy.statuses.weak -= 1;
    if (enemy.statuses.vulnerable > 0) enemy.statuses.vulnerable -= 1;

    const enemyDef = getEnemyDef(enemy.defId);
    const nextMoveIdx = (enemy.moveIndex + 1) % enemyDef.moves.length;
    enemy.moveIndex = nextMoveIdx;
    enemy.currentMove = enemyDef.moves[nextMoveIdx];

    enemies[i] = enemy;
  }

  // Count newly defeated enemies (e.g. from Burn or Rocky Helmet)
  const newlyDefeated = enemies.filter(
    (e, i) => e.hp <= 0 && combat.enemies[i].hp > 0
  ).length;

  // Check defeat / victory
  if (nextHp <= 0) {
    return {
      ...run,
      hp: 0,
      screen: 'defeat',
      combat: {
        ...combat,
        enemies,
        hand,
        discardPile,
        playerBlock: 0,
        focusSashUsed,
        phase: 'defeat',
        log: log.slice(-18),
        popups,
      },
    };
  }

  const allDead = enemies.every((e) => e.hp <= 0);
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
      },
      combat: {
        ...combat,
        enemies,
        hand,
        discardPile,
        playerBlock: 0,
        focusSashUsed,
        phase: 'victory',
        log: log.slice(-18),
        popups,
      },
    };
  }

  // ===== Start Next Player Turn =====
  if (playerStatuses.weak > 0) playerStatuses.weak -= 1;
  if (playerStatuses.vulnerable > 0) playerStatuses.vulnerable -= 1;

  // Sunny Day power triggers at start of player turn
  if (playerStatuses.sunnyBurn > 0) {
    for (let i = 0; i < enemies.length; i++) {
      if (enemies[i].hp > 0) {
        enemies[i].statuses.burn += playerStatuses.sunnyBurn;
      }
    }
    log.push({
      id: nextEventId(),
      text: `大晴天照耀全场，所有敌人获得 ${playerStatuses.sunnyBurn} 层「灼烧」。`,
      tone: 'burn',
    });
  }

  const drawn = drawCards(drawPile, discardPile, [], 5);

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
      focusSashUsed,
      phase: 'player_turn',
      log: log.slice(-18),
      popups,
    },
  };
}
