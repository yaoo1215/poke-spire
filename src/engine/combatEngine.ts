import { getAscensionInfo } from '../data/ascension';
import { getCardDef, getMetronomePoolCards } from '../data/cards';
import {
  ARCEUS_PLATE_ORDER,
  ARCEUS_PLATES,
  ENEMY_DEFINITIONS,
  getEnemyDef,
  TRAINER_ENCOUNTERS,
} from '../data/enemies';
import { getPokemonStage } from '../data/pokemon';
import {
  ArceusPlateId,
  CardInstance,
  CombatLogEntry,
  CombatState,
  EnemyDefinition,
  EnemyInstance,
  EnemyMove,
  FloatingPopup,
  MapNodeType,
  RunState,
  StatusEffects,
} from '../types/game';
import { createEmptyStatuses, nextUid, pickRandomDistinct, shuffle } from './utils';

export const MAX_WATER_PRESSURE = 5;
export const MAX_SUBSTITUTE = 2;
export const SUBSTITUTE_DAMAGE_CAP = 12;
export const MAX_REVERSED_STRENGTH = 10;
export const SHELL_ARMOR_CAP = 18;
export const BASE_FROST_THRESHOLD = 6;
export const FROST_THRESHOLD_STEP = 2;

function applyBigRootBonus(baseHeal: number, items: string[]): number {
  if (baseHeal <= 0) return 0;
  if (!items.includes('big_root')) return baseHeal;
  return Math.max(baseHeal + 1, Math.ceil(baseHeal * 1.3));
}

export function getFrostThreshold(enemy: EnemyInstance): number {
  return BASE_FROST_THRESHOLD + (enemy.statuses.freezeCount ?? 0) * FROST_THRESHOLD_STEP;
}

let _eventCounter = 1;
function nextEventId(): number {
  _eventCounter += 1;
  return _eventCounter;
}

function weightedPickMove(moves: EnemyMove[]): EnemyMove {
  const totalWeight = moves.reduce((sum, m) => sum + (m.weight ?? 30), 0);
  if (totalWeight <= 0) return moves[0];
  let roll = Math.random() * totalWeight;
  for (const m of moves) {
    roll -= m.weight ?? 30;
    if (roll <= 0) return m;
  }
  return moves[moves.length - 1];
}

function pickNextEnemyMoveFromList(
  moves: EnemyMove[],
  aiState: {
    turnsActed: number;
    lastMoveId: string | null;
    consecutiveCount: number;
    moveCooldowns: Record<string, number>;
  }
): { move: EnemyMove; moveIndex: number } {
  if (moves.length <= 1) {
    return { move: moves[0], moveIndex: 0 };
  }

  // Turn 1 opener priority
  if (aiState.turnsActed === 0) {
    const openers = moves.filter((m) => m.opener);
    if (openers.length > 0) {
      const chosen = weightedPickMove(openers);
      return { move: chosen, moveIndex: moves.findIndex((m) => m.id === chosen.id) };
    }
  }

  const notOnCooldown = moves.filter((m) => (aiState.moveCooldowns[m.id] ?? 0) <= 0);
  const cdPool = notOnCooldown.length > 0 ? notOnCooldown : moves;

  const eligible = cdPool.filter((m) => {
    if (m.id !== aiState.lastMoveId) return true;
    const limit = m.maxConsecutive ?? 2;
    return aiState.consecutiveCount < limit;
  });

  const finalPool = eligible.length > 0 ? eligible : cdPool;
  const chosen = weightedPickMove(finalPool);
  return { move: chosen, moveIndex: moves.findIndex((m) => m.id === chosen.id) };
}

function pickNextEnemyMove(
  def: EnemyDefinition,
  aiState: {
    turnsActed: number;
    lastMoveId: string | null;
    consecutiveCount: number;
    moveCooldowns: Record<string, number>;
  }
): { move: EnemyMove; moveIndex: number } {
  return pickNextEnemyMoveFromList(def.moves, aiState);
}

function getEnemyMoveList(enemy: EnemyInstance): EnemyMove[] {
  if (enemy.customMoves && enemy.customMoves.length > 0) {
    return enemy.customMoves;
  }
  return getEnemyDef(enemy.defId).moves;
}

function createStatusCardInstance(cardId: string): CardInstance {
  return {
    uid: nextUid('status'),
    defId: cardId,
    upgraded: false,
  };
}

function hasAliveNoGuard(enemies?: EnemyInstance[]): boolean {
  if (!enemies) return false;
  return enemies.some((e) => e.hp > 0 && e.passive?.id === 'no_guard');
}

function isEnemyDebuffed(enemy: EnemyInstance): boolean {
  return countEnemyDebuffTypes(enemy) > 0;
}

function countEnemyDebuffTypes(enemy: EnemyInstance): number {
  const s = enemy.statuses;
  let count = 0;
  if ((s.curse ?? 0) > 0) count += 1;
  if (s.burn > 0) count += 1;
  if (s.poison > 0) count += 1;
  if (s.leechSeed > 0) count += 1;
  if (s.frost > 0) count += 1;
  if (s.frozen > 0) count += 1;
  if (s.sleep > 0) count += 1;
  if (s.weak > 0) count += 1;
  if (s.vulnerable > 0) count += 1;
  if ((s.confused ?? 0) > 0) count += 1;
  if ((s.perishCount ?? 0) > 0) count += 1;
  if ((s.suppression ?? 0) > 0) count += 1;
  if ((s.paralyze ?? 0) > 0) count += 1;
  if ((s.flinch ?? 0) > 0) count += 1;
  return count;
}

function applyBlessingToCard(
  card: CardInstance,
  stacks: number,
  stage: ReturnType<typeof getPokemonStage>,
  allowDiscount = false
): CardInstance {
  if (stacks <= 0) return card;
  return {
    ...card,
    blessingStacks: (card.blessingStacks ?? 0) + stacks,
    blessedDiscountApplied: Boolean(
      card.blessedDiscountApplied || (allowDiscount && stage.blessedCostDiscount)
    ),
  };
}

function applyFlinchToEnemy(
  enemy: EnemyInstance,
  popups: FloatingPopup[],
  log: CombatLogEntry[]
): void {
  if (enemy.hp <= 0) return;
  if ((enemy.statuses.paralyze ?? 0) > 0 && !enemy.statuses.flinchStunnedOnce) {
    enemy.statuses.flinchStun = 1;
    enemy.statuses.flinchStunnedOnce = true;
    popups.push({
      id: nextEventId(),
      targetId: enemy.uid,
      text: '🪽 麻痹畏缩·跳过!',
      color: '#f472b6',
    });
    log.push({
      id: nextEventId(),
      text: `🪽 触发「麻痹 × 畏缩」天恩连携！${enemy.name} 将跳过本回合行动！`,
      tone: 'block',
    });
  } else {
    enemy.statuses.flinch = 1;
    popups.push({
      id: nextEventId(),
      targetId: enemy.uid,
      text: '🪽 畏缩 (攻减半!)',
      color: '#f472b6',
    });
    log.push({
      id: nextEventId(),
      text: `🪽 ${enemy.name} 陷入「畏缩」，本回合攻击伤害减半！`,
      tone: 'block',
    });
  }
}

function triggerStatusDetonationOnEnemy(
  enemy: EnemyInstance,
  opts: {
    triggerDots: boolean;
    curseDmgPerStack: number;
    clearCurse: boolean;
  },
  popups: FloatingPopup[],
  log: CombatLogEntry[],
  hitEnemyUids: string[]
): { enemy: EnemyInstance; totalHpLost: number; triggered: boolean } {
  let cur = enemy;
  let totalHpLost = 0;
  let triggered = false;

  if (opts.triggerDots && cur.hp > 0 && cur.statuses.burn > 0) {
    const burnDmg = cur.statuses.burn;
    const res = dealDamageToEnemy(cur, burnDmg, popups, log, {
      popupLabel: `🔥 引爆 -${burnDmg}`,
      color: '#fb923c',
    });
    cur = res.enemy;
    totalHpLost += res.hpLost;
    hitEnemyUids.push(cur.uid);
    triggered = true;
  }

  if (opts.triggerDots && cur.hp > 0 && cur.statuses.poison > 0) {
    const poisonDmg = cur.statuses.poison;
    const res = dealDamageToEnemy(cur, poisonDmg, popups, log, {
      ignoreBlock: true,
      popupLabel: `☠️ 引爆 -${poisonDmg}`,
      color: '#c084fc',
    });
    cur = res.enemy;
    totalHpLost += res.hpLost;
    hitEnemyUids.push(cur.uid);
    triggered = true;
  }

  if (cur.hp > 0 && (cur.statuses.curse ?? 0) > 0 && opts.curseDmgPerStack > 0) {
    const stacks = cur.statuses.curse;
    const curseDmg = stacks * opts.curseDmgPerStack;
    if (opts.clearCurse) {
      cur.statuses.curse = 0;
    }
    const res = dealDamageToEnemy(cur, curseDmg, popups, log, {
      ignoreBlock: true,
      popupLabel: `👻 诅咒引爆 -${curseDmg}`,
      color: '#e879f9',
    });
    cur = res.enemy;
    totalHpLost += res.hpLost;
    hitEnemyUids.push(cur.uid);
    triggered = true;
  }

  return { enemy: cur, totalHpLost, triggered };
}

function applyCurseToEnemy(
  enemy: EnemyInstance,
  amount: number,
  items: string[],
  popups: FloatingPopup[]
): void {
  if (amount <= 0 || enemy.hp <= 0) return;
  const bonus = items.includes('spell_tag') ? 1 : 0;
  const total = amount + bonus;
  enemy.statuses.curse = (enemy.statuses.curse ?? 0) + total;
  popups.push({
    id: nextEventId(),
    targetId: enemy.uid,
    text: `👻 +${total} 诅咒`,
    color: '#c084fc',
  });
}

function applyPlayerStageEntryEffects(
  enemies: EnemyInstance[],
  stage: ReturnType<typeof getPokemonStage>,
  items: string[],
  popups: FloatingPopup[],
  log: CombatLogEntry[]
): void {
  if ((stage.startEnemyCurse ?? 0) > 0) {
    let appliedAny = false;
    for (const enemy of enemies) {
      if (enemy.hp > 0) {
        applyCurseToEnemy(enemy, stage.startEnemyCurse!, items, popups);
        appliedAny = true;
      }
    }
    if (appliedAny) {
      log.push({
        id: nextEventId(),
        text: `👻 ${stage.name} 发动【${stage.abilityName}】：全场敌人获得 ${stage.startEnemyCurse! + (items.includes('spell_tag') ? 1 : 0)} 层「诅咒」！`,
        tone: 'system',
      });
    }
  }
}

function exhaustCardsWithHooks(
  cardsToExhaust: CardInstance[],
  exhaustPile: CardInstance[],
  enemies: EnemyInstance[],
  playerBlock: number,
  playerStatuses: StatusEffects,
  stage: ReturnType<typeof getPokemonStage>,
  items: string[],
  exhaustedThisTurn: boolean,
  duringPlayerTurn: boolean,
  popups: FloatingPopup[],
  log: CombatLogEntry[],
  hitEnemyUids: string[]
): {
  playerBlock: number;
  enemies: EnemyInstance[];
  exhaustedThisTurn: boolean;
  bonusDraws: number;
} {
  let nextBlock = playerBlock;
  const nextEnemies = enemies;
  let nextExhaustedThisTurn = exhaustedThisTurn;
  let bonusDraws = 0;

  for (const c of cardsToExhaust) {
    exhaustPile.push(c);

    // 鬼斯线特性：每消耗 1 张牌，对随机存活敌人施加诅咒 & 获得格挡
    if ((stage.exhaustCurse ?? 0) > 0) {
      const alive = nextEnemies.filter((e) => e.hp > 0);
      if (alive.length > 0) {
        const target = alive[Math.floor(Math.random() * alive.length)];
        applyCurseToEnemy(target, stage.exhaustCurse!, items, popups);
      }
    }
    if ((stage.exhaustBlock ?? 0) > 0) {
      nextBlock += stage.exhaustBlock!;
      popups.push({
        id: nextEventId(),
        targetId: 'player',
        text: `👻 +${stage.exhaustBlock} 盾`,
        color: '#a78bfa',
      });
    }

    // 能力「冥界之门」：每消耗 1 张牌，对随机存活敌人造成伤害
    if ((playerStatuses.netherGate ?? 0) > 0) {
      const aliveIndices = nextEnemies
        .map((e, idx) => (e.hp > 0 ? idx : -1))
        .filter((idx) => idx !== -1);
      if (aliveIndices.length > 0) {
        const pickIdx = aliveIndices[Math.floor(Math.random() * aliveIndices.length)];
        const res = dealDamageToEnemy(
          nextEnemies[pickIdx],
          playerStatuses.netherGate,
          popups,
          log,
          { popupLabel: `🌀 -${playerStatuses.netherGate}`, color: '#c084fc' }
        );
        nextEnemies[pickIdx] = res.enemy;
        hitEnemyUids.push(nextEnemies[pickIdx].uid);
      }
    }

    // （灵界之布已改为进入「隐形」回合时触发抽牌+回费，不再绑定消耗）
  }

  return {
    playerBlock: nextBlock,
    enemies: nextEnemies,
    exhaustedThisTurn: nextExhaustedThisTurn,
    bonusDraws,
  };
}

function applyEnemyEntryPassives(
  enemies: EnemyInstance[],
  discardPile: CardInstance[],
  popups: FloatingPopup[],
  log: CombatLogEntry[]
): void {
  for (const enemy of enemies) {
    if (enemy.hp <= 0) continue;
    if (enemy.passive?.id === 'no_guard') {
      discardPile.push(createStatusCardInstance('status_rubble'));
      discardPile.push(createStatusCardInstance('status_rubble'));
      popups.push({
        id: nextEventId(),
        targetId: enemy.uid,
        text: '💥 无防守 +2碎岩!',
        color: '#f97316',
      });
      log.push({
        id: nextEventId(),
        text: `💥 ${enemy.name} 发动【无防守】：双方攻击伤害 +20%，并往你的弃牌堆塞入 2 张「🪨 碎岩」！`,
        tone: 'damage',
      });
    } else if (enemy.passive?.id === 'torrent_armor') {
      const blkAmt = enemy.defId === 'guardian_dialga' ? 5 : 10;
      log.push({
        id: nextEventId(),
        text: `🛡️ ${enemy.name} 发动【${enemy.passive.name}】：每回合自带 ${blkAmt} 点基础格挡！`,
        tone: 'block',
      });
    }
  }
}

function createEnemyInstance(
  defId: string,
  ascension: number,
  options?: { isBoss?: boolean; isElite?: boolean; extraScale?: number; arceusTrialLevel?: number }
): EnemyInstance {
  const def = getEnemyDef(defId);
  const asc = getAscensionInfo(ascension);
  const isBoss = options?.isBoss ?? def.tier === 'boss';
  const isElite = options?.isElite ?? def.tier.startsWith('elite');
  const isArceus = defId === 'arceus_god';
  const trialLevel = Math.max(1, Math.floor(options?.arceusTrialLevel ?? 1));

  // 阿尔宙斯独立无上限成长公式：每阶血量 +8%（不叠 Lv.5 通用血量倍率）
  const mult = isArceus
    ? Math.pow(1.08, trialLevel - 1)
    : (isBoss ? asc.bossHpMult : asc.enemyHpMult) * (options?.extraScale ?? 1);
  const scaledHp = Math.max(10, Math.round(def.maxHp * mult));
  const statuses = createEmptyStatuses();

  if (isBoss && !isArceus && asc.bossStartStrength > 0) {
    statuses.strength += asc.bossStartStrength;
  }

  let arceusPlate: ArceusPlateId | undefined;
  let arceusPlateTurnsLeft: number | undefined;
  let initialMove: EnemyMove;
  let initialMoveIdx = 0;

  if (isArceus) {
    arceusPlate = ARCEUS_PLATE_ORDER[Math.floor(Math.random() * ARCEUS_PLATE_ORDER.length)];
    arceusPlateTurnsLeft = 2;
    const plateDef = ARCEUS_PLATES[arceusPlate];
    initialMove =
      plateDef.regularMoves[Math.floor(Math.random() * plateDef.regularMoves.length)];
  } else {
    const initialPick = pickNextEnemyMove(def, {
      turnsActed: 0,
      lastMoveId: null,
      consecutiveCount: 0,
      moveCooldowns: {},
    });
    initialMove = initialPick.move;
    initialMoveIdx = initialPick.moveIndex;
  }

  const startBlock =
    def.passive?.id === 'torrent_armor'
      ? def.id === 'guardian_dialga'
        ? 5
        : 10
      : def.passive?.id === 'psychic_barrier' || def.passive?.id === 'mind_control'
        ? 12
        : 0;

  return {
    uid: nextUid('enemy'),
    defId: def.id,
    dexId: def.dexId,
    name: isArceus ? `${def.name} (试炼 Lv.${trialLevel})` : def.name,
    hp: scaledHp,
    maxHp: scaledHp,
    block: startBlock,
    statuses,
    moveIndex: initialMoveIdx,
    currentMove: initialMove,
    isBoss,
    isElite,
    passive: def.passive,
    passiveCounter: 0,
    multiscaleReady: def.passive?.id === 'multiscale',
    lastMoveId: null,
    consecutiveCount: 0,
    moveCooldowns: {},
    turnsActed: 0,
    arceusPlate,
    arceusPlateTurnsLeft,
    arceusEraseCount: 0,
    arceusTrialLevel: isArceus ? trialLevel : undefined,
  };
}

function translatePlayerCardToMirrorMove(card: CardInstance): EnemyMove | null {
  const def = getCardDef(card.defId);
  if (
    def.pool === 'starter' ||
    def.pool === 'consumable' ||
    def.pool === 'status' ||
    def.pool === 'token'
  ) {
    return null;
  }
  const vals = getCardValues(card);
  const label = `${def.name}${card.upgraded ? '+' : ''}`;
  const isHeavy = def.rarity === 'rare' || def.cost >= 2;

  const hasAttackPayload =
    vals.damage !== undefined ||
    vals.delayedSolarBeamDmg !== undefined ||
    vals.delayedPhantomDmg !== undefined ||
    vals.fixedTrueDamage !== undefined ||
    vals.damageEqualToBlock ||
    vals.consumeCurseDmgPerStack !== undefined ||
    vals.exhaustAllOtherHandDmgPerCard !== undefined;

  if (hasAttackPayload) {
    let addStatusCard: { cardId: string; count: number } | undefined;
    if (vals.frost) {
      addStatusCard = { cardId: 'status_frostbite', count: isHeavy ? 2 : 1 };
    } else if (vals.poison || vals.curse || vals.sleepTurns || vals.suppress) {
      addStatusCard = { cardId: 'status_nightmare', count: 1 };
    } else if (vals.burn || vals.selfDamage || vals.consumeWaterPressureDmgPerStack) {
      addStatusCard = { cardId: 'status_rubble', count: 1 };
    }

    const applyWeak = vals.weak ? Math.min(2, vals.weak) : undefined;
    const applyVulnerable = vals.vulnerable ? Math.min(2, vals.vulnerable) : undefined;

    if ((vals.hits ?? 1) > 1) {
      const hits = Math.min(3, vals.hits ?? 2);
      const perHit = Math.max(11, Math.min(15, Math.round((vals.damage ?? 9) * 1.3)));
      return {
        id: `mirror_${def.id}`,
        name: label,
        intent: addStatusCard || applyWeak || applyVulnerable ? 'attack_debuff' : 'attack',
        damage: perHit,
        hits,
        applyWeak,
        applyVulnerable,
        addStatusCard,
        weight: isHeavy ? 28 : 40,
        maxConsecutive: isHeavy ? 1 : 2,
        cooldown: isHeavy ? 1 : undefined,
        desc: `镜像复刻「${label}」：连续造成 ${perHit}×${hits} 伤害`,
      };
    }

    const rawBase =
      vals.delayedSolarBeamDmg ??
      vals.delayedPhantomDmg ??
      vals.fixedTrueDamage ??
      (vals.exhaustAllOtherHandDmgPerCard ? vals.exhaustAllOtherHandDmgPerCard * 3 : undefined) ??
      (vals.consumeWaterPressureDmgPerStack ? 32 : undefined) ??
      (vals.damageEqualToBlock ? 26 : undefined) ??
      (vals.consumeCurseDmgPerStack ? 24 : undefined) ??
      (vals.damage ?? 16);

    const dmg = isHeavy
      ? Math.max(28, Math.min(36, Math.round(rawBase * 1.1)))
      : Math.max(18, Math.min(26, Math.round(rawBase * 1.45)));

    return {
      id: `mirror_${def.id}`,
      name: label,
      intent: addStatusCard || applyWeak || applyVulnerable ? 'attack_debuff' : 'attack',
      damage: dmg,
      applyWeak,
      applyVulnerable,
      addStatusCard,
      weight: isHeavy ? 26 : 42,
      maxConsecutive: isHeavy ? 1 : 2,
      cooldown: isHeavy ? 2 : undefined,
      desc: `镜像复刻「${label}」：造成 ${dmg} 点伤害${addStatusCard ? `并塞入状态牌` : ''}`,
    };
  }

  // Skill / Power defensive or buff translation
  const hasDefenseOrBuff =
    vals.block ||
    vals.doubleBlock ||
    vals.heal ||
    vals.strength ||
    vals.psyPower ||
    vals.sunnyBurnPerTurn ||
    vals.waterPressurePerTurn ||
    vals.netherGateDmg ||
    vals.suppress ||
    vals.suppressAllEnemies ||
    vals.substitute ||
    vals.subTriggersLeechDrain;

  if (hasDefenseOrBuff) {
    const block = vals.doubleBlock
      ? 24
      : vals.block
        ? Math.max(14, Math.min(24, Math.round(vals.block * 1.4)))
        : 14;
    const heal = vals.heal ? Math.max(12, Math.min(18, Math.round(vals.heal * 1.4))) : undefined;
    const strength =
      vals.strength || vals.psyPower || vals.sunnyBurnPerTurn || vals.netherGateDmg
        ? Math.max(2, Math.min(3, vals.strength ?? 2))
        : undefined;
    const addStatusCard =
      vals.suppress || vals.suppressAllEnemies || vals.curse || vals.poison
        ? { cardId: 'status_nightmare', count: 1 }
        : undefined;

    return {
      id: `mirror_${def.id}`,
      name: label,
      intent: 'buff_defend',
      block,
      heal,
      strength,
      addStatusCard,
      weight: 24,
      opener: Boolean(strength),
      maxConsecutive: 1,
      cooldown: 2,
      desc: `镜像复刻「${label}」：${strength ? `力量 +${strength}，` : ''}格挡 +${block}${heal ? `，回复 ${heal} HP` : ''}`,
    };
  }

  return null;
}

function createMirrorBossEnemy(run: RunState): EnemyInstance {
  const stage = getPokemonStage(run.pokemonLineId, run.stageIndex);
  const asc = getAscensionInfo(run.ascension);

  // Deduplicate player's deck, preferring upgraded copies, and sort by impact
  const bestByDefId = new Map<string, CardInstance>();
  for (const c of run.deck) {
    const prev = bestByDefId.get(c.defId);
    if (!prev || (c.upgraded && !prev.upgraded)) {
      bestByDefId.set(c.defId, c);
    }
  }

  const rarityWeight: Record<string, number> = { rare: 6, uncommon: 4, common: 2, starter: 0 };
  const ranked = Array.from(bestByDefId.values())
    .map((c) => {
      const def = getCardDef(c.defId);
      const move = translatePlayerCardToMirrorMove(c);
      const score =
        (rarityWeight[def.rarity] ?? 1) +
        (c.upgraded ? 3 : 0) +
        (def.pool.startsWith('signature:') ? 2 : 0);
      return { move, score };
    })
    .filter((x): x is { move: EnemyMove; score: number } => x.move !== null)
    .sort((a, b) => b.score - a.score);

  const attacks = ranked.filter((x) => Boolean(x.move.damage)).map((x) => x.move);
  const supports = ranked.filter((x) => !x.move.damage).map((x) => x.move);

  const selectedMoves: EnemyMove[] = [];
  for (const m of attacks.slice(0, 3)) selectedMoves.push(m);
  if (supports.length > 0) selectedMoves.push(supports[0]);

  // Fallback signature moves if player deck had too few translatable cards
  if (selectedMoves.filter((m) => Boolean(m.damage)).length < 2) {
    selectedMoves.push({
      id: 'mirror_fallback_strike',
      name: '镜像猛击',
      intent: 'attack',
      damage: 24,
      weight: 40,
      maxConsecutive: 2,
      desc: '镜像全力猛攻：造成 24 点伤害',
    });
    selectedMoves.push({
      id: 'mirror_fallback_burst',
      name: '镜像终结技',
      intent: 'attack_debuff',
      damage: 32,
      applyVulnerable: 1,
      addStatusCard: { cardId: 'status_nightmare', count: 1 },
      weight: 28,
      maxConsecutive: 1,
      cooldown: 2,
      desc: '镜像释放杀招：打 32、易伤 +1 并塞入 1 张「噩梦」',
    });
  }
  if (!selectedMoves.some((m) => !m.damage)) {
    selectedMoves.push({
      id: 'mirror_fallback_guard',
      name: '镜像蓄势',
      intent: 'buff_defend',
      strength: 2,
      block: 18,
      weight: 24,
      opener: true,
      maxConsecutive: 1,
      cooldown: 2,
      desc: '力量 +2，格挡 +18',
    });
  }

  const passiveByLine: Record<string, EnemyInstance['passive']> = {
    charmander: {
      id: 'no_guard',
      name: '镜像猛火',
      icon: '🔥',
      desc: '双方攻击伤害 +20%；登场塞入 2 张「碎岩」',
    },
    squirtle: {
      id: 'torrent_armor',
      name: '镜像激流盾',
      icon: '🛡️',
      desc: '每回合开始自带 10 点基础格挡',
    },
    bulbasaur: {
      id: 'thick_fat',
      name: '镜像厚脂肪',
      icon: '🌿',
      desc: '受到的灼烧与寒霜叠加量减半',
    },
    gastly: {
      id: 'cursed_body',
      name: '镜像诅咒之躯',
      icon: '👻',
      desc: '玩家每打出 3 张牌，向弃牌堆塞入 1 张「噩梦」',
    },
    mewtwo: {
      id: 'psychic_barrier',
      name: '镜像念力护幕',
      icon: '🔮',
      desc: '每回合开始自动生成 12 点念力护盾',
    },
    snivy: {
      id: 'multiscale',
      name: '镜像王蛇鳞片',
      icon: '🐍',
      desc: '每回合受到的第 1 次伤害减半！',
    },
    togepi: {
      id: 'torrent_armor',
      name: '镜像天恩光幕',
      icon: '🌸',
      desc: '每回合开始自动生成 10 点妖精护盾',
    },
    hooh: {
      id: 'thick_fat',
      name: '镜像圣灰护体',
      icon: '🔥',
      desc: '受到的灼烧与寒霜叠加量减半',
    },
  };

  const passive = passiveByLine[run.pokemonLineId] ?? passiveByLine.mewtwo;
  const mirrorHp = Math.max(195, Math.round(run.maxHp * 2.5));
  const statuses = createEmptyStatuses();
  statuses.strength += Math.max(2, asc.bossStartStrength + 1);

  const initialPick = pickNextEnemyMoveFromList(selectedMoves, {
    turnsActed: 0,
    lastMoveId: null,
    consecutiveCount: 0,
    moveCooldowns: {},
  });

  const startBlock =
    passive?.id === 'torrent_armor' ? 10 : passive?.id === 'psychic_barrier' ? 12 : 0;

  return {
    uid: nextUid('mirror'),
    defId: `mirror_${run.pokemonLineId}`,
    dexId: stage.dexId,
    name: `镜像 · ${stage.name}`,
    hp: mirrorHp,
    maxHp: mirrorHp,
    block: startBlock,
    statuses,
    moveIndex: initialPick.moveIndex,
    currentMove: initialPick.move,
    isBoss: true,
    isElite: false,
    isMirror: true,
    customMoves: selectedMoves,
    passive,
    passiveCounter: 0,
    multiscaleReady: passive?.id === 'multiscale',
    lastMoveId: null,
    consecutiveCount: 0,
    moveCooldowns: {},
    turnsActed: 0,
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
    case 'boss_mewtwo':
      return 'mewtwo_boss';
    case 'boss_dialga':
      return 'dialga_guardian';
    case 'boss_palkia':
      return 'palkia_guardian';
    case 'boss_giratina':
      return 'giratina_guardian';
    case 'boss_arceus':
      return 'arceus_god';
    default:
      return null;
  }
}

export function getCardCost(card: CardInstance, _combat?: CombatState | null): number {
  const def = getCardDef(card.defId);
  if (def.unplayable) return -1;
  const base =
    card.combatCostOverride !== undefined
      ? card.combatCostOverride
      : card.upgraded && def.upgradedCost !== undefined
        ? def.upgradedCost
        : def.cost;
  if ((card.blessingStacks ?? 0) > 0 && card.blessedDiscountApplied) {
    return Math.max(0, base - 1);
  }
  return base;
}

export function getCardValues(card: CardInstance) {
  const def = getCardDef(card.defId);
  return card.upgraded ? def.upgraded : def.base;
}

export function isBlazeActive(run: RunState): boolean {
  const stage = getPokemonStage(run.pokemonLineId, run.stageIndex);
  if (stage.blazeThreshold <= 0 || stage.blazeBonus <= 0) return false;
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

  // 黑夜魔影：固定真实伤害，不受任何加成或虚弱/易伤影响
  if (vals.fixedTrueDamage !== undefined) {
    return vals.fixedTrueDamage;
  }

  // 怨恨：引爆全部诅咒（每层 3 真伤）并额外触发灼烧与剧毒各 1 次
  if (vals.consumeCurseDmgPerStack !== undefined) {
    const cursePart = (targetEnemy?.statuses.curse ?? 0) * vals.consumeCurseDmgPerStack;
    const dotPart =
      vals.detonateStatus && targetEnemy
        ? targetEnemy.statuses.burn + targetEnemy.statuses.poison
        : 0;
    return cursePart + dotPart;
  }

  // 王蛇绞杀：目标生命低于 40% 时触发处刑真伤（不吃力量/虚弱/易伤，对 Boss 有上限）
  if (
    vals.executeBelowPct !== undefined &&
    targetEnemy &&
    targetEnemy.hp > 0 &&
    targetEnemy.hp / targetEnemy.maxHp < vals.executeBelowPct
  ) {
    return targetEnemy.isBoss && vals.executeBossCap !== undefined
      ? Math.min(targetEnemy.hp, vals.executeBossCap)
      : targetEnemy.hp;
  }

  const isPoltergeist = vals.exhaustAllOtherHandDmgPerCard !== undefined;
  if (vals.damage === undefined && !vals.damageEqualToBlock && !isPoltergeist) return 0;

  const stage = getPokemonStage(run.pokemonLineId, run.stageIndex);
  let dmg = vals.damageEqualToBlock
    ? combat.playerBlock
    : isPoltergeist
      ? Math.max(0, combat.hand.filter((c) => c.uid !== card.uid).length) *
        vals.exhaustAllOtherHandDmgPerCard!
      : (vals.damage ?? 0);

  if (!vals.damageEqualToBlock) {
    dmg += combat.playerStatuses.strength + stage.allAttackFlatBonus;
  }

  // 天恩「✨ 恩赐」攻击牌加成（波克比 +3，进化后 +4；魔法闪耀双倍；神速额外 +3）
  const blessingStacks = card.blessingStacks ?? 0;
  if (blessingStacks > 0) {
    const perStackDmg = stage.blessingDmgPerStack ?? 3;
    dmg += blessingStacks * (vals.doubleBlessingDamage ? perStackDmg * 2 : perStackDmg);
    if (vals.drawAndEnergyIfBlessed) {
      dmg += 3;
    }
  }

  if (vals.bonusPerExhaust) {
    const rawBonus = combat.exhaustPile.length * vals.bonusPerExhaust;
    dmg +=
      vals.bonusPerExhaustCap !== undefined
        ? Math.min(vals.bonusPerExhaustCap, rawBonus)
        : rawBonus;
  }

  if (vals.bonusPerStatusStack && targetEnemy) {
    const statusStacks =
      (targetEnemy.statuses.curse ?? 0) + targetEnemy.statuses.burn + targetEnemy.statuses.poison;
    const rawBonus = statusStacks * vals.bonusPerStatusStack;
    dmg +=
      vals.bonusPerStatusStackCap !== undefined
        ? Math.min(vals.bonusPerStatusStackCap, rawBonus)
        : rawBonus;
  }

  if (vals.bonusDmgPerStatusType && targetEnemy) {
    dmg += countEnemyDebuffTypes(targetEnemy) * vals.bonusDmgPerStatusType;
  }

  if (vals.damagePerCardPlayed) {
    dmg += vals.damagePerCardPlayed * combat.cardsPlayedThisTurn;
  }

  if (vals.damagePerWaterPressure) {
    dmg += vals.damagePerWaterPressure * combat.playerStatuses.waterPressure;
  }

  if (vals.consumeWaterPressureDmgPerStack && combat.playerStatuses.waterPressure > 0) {
    dmg += vals.consumeWaterPressureDmgPerStack * combat.playerStatuses.waterPressure;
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

  if (def.element === 'grass' && run.items.includes('miracle_seed')) {
    dmg += 3;
  }

  if (def.element === 'ghost') {
    if (run.items.includes('spell_tag')) {
      dmg += 2;
    }
    if ((stage.cursedGhostBonus ?? 0) > 0 && targetEnemy && (targetEnemy.statuses.curse ?? 0) > 0) {
      dmg += stage.cursedGhostBonus!;
    }
  }

  if (def.element === 'psychic' && run.items.includes('twisted_spoon')) {
    dmg += 2;
  }

  if (def.element === 'fairy' && run.items.includes('fairy_feather')) {
    dmg += 2;
  }

  if (vals.damagePerHandCard) {
    const otherHandCount = combat.hand.filter((c) => c.uid !== card.uid).length;
    dmg += vals.damagePerHandCard * otherHandCount;
  }

  // 念力：每层 +3 伤害（超能过载提升至 +5/+6），精神强念享受 1.5 倍加成！
  if ((combat.playerStatuses.psyPower ?? 0) > 0) {
    const perStack = 3 + (combat.playerStatuses.psyPowerPerStackBonus ?? 0);
    const psyMult = vals.psyPowerScalingMult ?? (vals.doublePsyPowerScaling ? 2 : 1);
    dmg += Math.round(combat.playerStatuses.psyPower * perStack * psyMult);
  }

  if (def.element === 'water' || def.element === 'ice') {
    if (stage.shieldedWaterBonus > 0 && combat.playerBlock > 0) {
      dmg += stage.shieldedWaterBonus;
    }
    if (def.element === 'water' && run.items.includes('mystic_water')) {
      dmg += 1;
    }
    if (def.element === 'ice' && run.items.includes('never_melt_ice')) {
      dmg += 1;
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

  // 炎帝永久祝福（仅阿尔宙斯试炼模式）：所有攻击牌伤害常驻 +2
  if (run.arceusMode && run.activeBeastBlessings?.includes('entei')) {
    dmg += 2;
  }

  if (vals.doubleDmgIfPoisoned && targetEnemy && targetEnemy.statuses.poison > 0) {
    dmg *= 2;
  }

  if (vals.doubleIfDebuffed && targetEnemy && isEnemyDebuffed(targetEnemy)) {
    dmg *= 2;
  }

  if (vals.sleepBonusDouble && targetEnemy && targetEnemy.statuses.sleep > 0) {
    dmg *= 2;
  }

  if (vals.doubleIfIntangible && (combat.playerStatuses.intangible ?? 0) > 0) {
    dmg *= 2;
  }

  if (
    (stage.intangibleStatusDmgBonusPct ?? 0) > 0 &&
    (combat.playerStatuses.intangible ?? 0) > 0 &&
    targetEnemy &&
    isEnemyDebuffed(targetEnemy)
  ) {
    dmg = Math.round(dmg * (1 + stage.intangibleStatusDmgBonusPct! / 100));
  }

  if (
    vals.bonusIfTargetAboveHalf &&
    targetEnemy &&
    targetEnemy.hp / targetEnemy.maxHp > 0.5
  ) {
    dmg *= 2;
  }

  if (vals.doubleDmgIfBlessedAtLeast && (card.blessingStacks ?? 0) >= vals.doubleDmgIfBlessedAtLeast) {
    dmg *= 2;
  }

  if ((combat.playerStatuses.nextAttackBonusPct ?? 0) > 0) {
    dmg = Math.floor(dmg * (1 + (combat.playerStatuses.nextAttackBonusPct ?? 0) / 100));
  }

  if (hasAliveNoGuard(combat.enemies)) {
    dmg = Math.round(dmg * 1.2);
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
  ascension = 0,
  allEnemies?: EnemyInstance[]
): number {
  if (!move.damage) return 0;
  const asc = getAscensionInfo(ascension);
  // 阿尔宙斯独立无上限成长：每阶招式伤害 +5%（不叠 Lv.5 通用伤害倍率）
  const dmgMult =
    enemy.defId === 'arceus_god'
      ? Math.pow(1.05, Math.max(1, enemy.arceusTrialLevel ?? 1) - 1)
      : asc.enemyDmgMult;
  let dmg = Math.round(move.damage * dmgMult) + enemy.statuses.strength;
  if (enemy.arceusPlate === 'flame') {
    dmg = Math.round(dmg * 1.2);
  }
  if (enemy.passive?.id === 'no_guard' || hasAliveNoGuard(allEnemies)) {
    dmg = Math.round(dmg * 1.2);
  }
  if (enemy.statuses.weak > 0) {
    dmg = Math.floor(dmg * 0.75);
  }
  if ((enemy.statuses.paralyze ?? 0) > 0) {
    dmg = Math.floor(dmg * 0.8);
  }
  if ((enemy.statuses.flinch ?? 0) > 0) {
    dmg = Math.floor(dmg * 0.5);
  }
  if (playerStatuses.vulnerable > 0) {
    dmg = Math.floor(dmg * 1.5);
  }
  if ((enemy.statuses.suppression ?? 0) > 0) {
    dmg = Math.max(0, dmg - (enemy.statuses.suppression ?? 0));
  }
  return Math.max(0, dmg);
}

export function getEffectiveEnemyHits(enemy: EnemyInstance, move: EnemyMove): number {
  const baseHits = move.hits ?? 1;
  return Math.max(1, baseHits - (enemy.statuses.hitPenalty ?? 0));
}

function gainPsyPower(
  amount: number,
  playerStatuses: StatusEffects,
  items: string[],
  psyPowerGainedThisTurn: boolean,
  popups: FloatingPopup[]
): { psyPowerGainedThisTurn: boolean; gained: number } {
  if (amount <= 0) return { psyPowerGainedThisTurn, gained: 0 };
  const spoonBonus = !psyPowerGainedThisTurn && items.includes('twisted_spoon') ? 1 : 0;
  const total = amount + spoonBonus;
  playerStatuses.psyPower = (playerStatuses.psyPower ?? 0) + total;
  popups.push({
    id: nextEventId(),
    targetId: 'player',
    text: `🔮 +${total} 念力`,
    color: '#e879f9',
  });
  return { psyPowerGainedThisTurn: true, gained: total };
}

function applySuppressionToEnemy(
  enemy: EnemyInstance,
  amount: number,
  stage: ReturnType<typeof getPokemonStage>,
  popups: FloatingPopup[]
): number {
  if (amount <= 0 || enemy.hp <= 0) return 0;
  const total = amount + (stage.suppressBonus ?? 0);
  enemy.statuses.suppression = (enemy.statuses.suppression ?? 0) + total;
  popups.push({
    id: nextEventId(),
    targetId: enemy.uid,
    text: `🌀 威压 +${total}`,
    color: '#f472b6',
  });
  return total;
}

function preparePendingScry(
  drawPile: CardInstance[],
  discardPile: CardInstance[],
  scryCount: number,
  drawAfter: number,
  sourceLabel: string,
  items: string[],
  triggerMindReadAfterDraw = false
): {
  drawPile: CardInstance[];
  discardPile: CardInstance[];
  pendingScry: CombatState['pendingScry'];
} {
  const effectiveCount = scryCount + (items.includes('mind_plate') ? 1 : 0);
  let dPile = [...drawPile];
  let disc = [...discardPile];
  const peeked: CardInstance[] = [];

  for (let i = 0; i < effectiveCount; i++) {
    if (dPile.length === 0) {
      if (disc.length === 0) break;
      dPile = shuffle(disc);
      disc = [];
    }
    const top = dPile.pop();
    if (top) peeked.push(top);
  }

  if (peeked.length === 0) {
    return { drawPile: dPile, discardPile: disc, pendingScry: null };
  }

  return {
    drawPile: dPile,
    discardPile: disc,
    pendingScry: {
      cards: peeked,
      drawAfter,
      sourceLabel,
      triggerMindReadAfterDraw,
    },
  };
}

function isBossMewtwo(enemy: EnemyInstance): boolean {
  return !enemy.isMirror && (enemy.defId === 'mewtwo_p1' || enemy.defId === 'mewtwo_mega_y');
}

function applyMewtwoMindReadDiscard(
  enemies: EnemyInstance[],
  hand: CardInstance[],
  discardPile: CardInstance[],
  popups: FloatingPopup[],
  log: CombatLogEntry[]
): { hand: CardInstance[]; discardPile: CardInstance[] } {
  const bossMewtwo = enemies.find((e) => e.hp > 0 && isBossMewtwo(e));
  if (!bossMewtwo || hand.length <= 1) {
    return { hand, discardPile };
  }
  const idx = Math.floor(Math.random() * hand.length);
  const picked = hand[idx];
  const nextHand = hand.filter((_, i) => i !== idx);
  const nextDiscard = [...discardPile, picked];
  const pDef = getCardDef(picked.defId);
  popups.push({
    id: nextEventId(),
    targetId: 'player',
    text: `👁️ 读心弃牌: ${pDef.name}`,
    color: '#e879f9',
  });
  log.push({
    id: nextEventId(),
    text: `👁️ ${bossMewtwo.name} 看穿了你的手牌，随机丢弃了「${pDef.name}${picked.upgraded ? '+' : ''}」！`,
    tone: 'damage',
  });
  return { hand: nextHand, discardPile: nextDiscard };
}

/**
 * 方案 B：Mega 超梦 Y 变身瞬间，从抽牌堆+手牌（不足再补弃牌堆）中随机永久抹除本场战斗的 3 张非基础牌
 * （不进入消耗堆、不触发耿鬼消耗钩子；战后自动恢复！）
 */
function applyMegaMewtwoYMemoryErase(
  drawPile: CardInstance[],
  hand: CardInstance[],
  discardPile: CardInstance[],
  erasedCards: CardInstance[],
  popups: FloatingPopup[],
  log: CombatLogEntry[],
  eraseCount = 3,
  sourceLabel = 'Mega 超梦 Y'
): {
  drawPile: CardInstance[];
  hand: CardInstance[];
  discardPile: CardInstance[];
  erasedCards: CardInstance[];
  erasedNames: string[];
} {
  const isNonStarterRealCard = (c: CardInstance) => {
    const d = getCardDef(c.defId);
    return (
      d.pool !== 'starter' &&
      d.pool !== 'status' &&
      d.pool !== 'token' &&
      d.cardType !== 'status'
    );
  };
  const isFallbackCard = (c: CardInstance) => {
    const d = getCardDef(c.defId);
    return d.cardType !== 'status' && d.pool !== 'token';
  };

  type TaggedCard = { pile: 'draw' | 'hand' | 'discard'; card: CardInstance };
  const primaryPool: TaggedCard[] = [
    ...drawPile.filter(isNonStarterRealCard).map((card) => ({ pile: 'draw' as const, card })),
    ...hand.filter(isNonStarterRealCard).map((card) => ({ pile: 'hand' as const, card })),
  ];
  const secondaryPool: TaggedCard[] = discardPile
    .filter(isNonStarterRealCard)
    .map((card) => ({ pile: 'discard' as const, card }));
  const fallbackPool: TaggedCard[] = [
    ...drawPile.filter(isFallbackCard).map((card) => ({ pile: 'draw' as const, card })),
    ...hand.filter(isFallbackCard).map((card) => ({ pile: 'hand' as const, card })),
    ...discardPile.filter(isFallbackCard).map((card) => ({ pile: 'discard' as const, card })),
  ];

  const chosen: TaggedCard[] = [];
  const chosenUids = new Set<string>();
  const pickFrom = (pool: TaggedCard[]) => {
    for (const entry of shuffle(pool)) {
      if (chosen.length >= eraseCount) break;
      if (chosenUids.has(entry.card.uid)) continue;
      chosen.push(entry);
      chosenUids.add(entry.card.uid);
    }
  };

  pickFrom(primaryPool);
  if (chosen.length < eraseCount) pickFrom(secondaryPool);
  if (chosen.length < eraseCount) pickFrom(fallbackPool);

  if (chosen.length === 0) {
    return { drawPile, hand, discardPile, erasedCards, erasedNames: [] };
  }

  const nextDraw = drawPile.filter((c) => !chosenUids.has(c.uid));
  const nextHand = hand.filter((c) => !chosenUids.has(c.uid));
  const nextDiscard = discardPile.filter((c) => !chosenUids.has(c.uid));
  const newlyErased = chosen.map((e) => e.card);
  const nextErased = [...erasedCards, ...newlyErased];
  const erasedNames = newlyErased.map((c) => {
    const d = getCardDef(c.defId);
    return `${d.name}${c.upgraded ? '+' : ''}`;
  });

  popups.push({
    id: nextEventId(),
    targetId: 'player',
    text: `🧬 记忆抹除 -${newlyErased.length}牌!`,
    color: '#f43f5e',
  });
  log.push({
    id: nextEventId(),
    text: `🧬 ${sourceLabel} 发动【记忆抹除】：本场战斗永久抹除了你的 ${newlyErased.length} 张招式「${erasedNames.join('、')}」（战后恢复）！`,
    tone: 'damage',
  });

  return {
    drawPile: nextDraw,
    hand: nextHand,
    discardPile: nextDiscard,
    erasedCards: nextErased,
    erasedNames,
  };
}

function drawCards(
  drawPile: CardInstance[],
  discardPile: CardInstance[],
  hand: CardInstance[],
  count: number
): {
  drawPile: CardInstance[];
  discardPile: CardInstance[];
  hand: CardInstance[];
  newlyDrawn: CardInstance[];
} {
  let dPile = [...drawPile];
  let disc = [...discardPile];
  const nextHand = [...hand];
  const newlyDrawn: CardInstance[] = [];

  for (let i = 0; i < count; i++) {
    if (nextHand.length >= 10) break;
    if (dPile.length === 0) {
      if (disc.length === 0) break;
      dPile = shuffle(disc);
      disc = [];
    }
    const top = dPile.pop();
    if (top) {
      nextHand.push(top);
      newlyDrawn.push(top);
    }
  }

  return { drawPile: dPile, discardPile: disc, hand: nextHand, newlyDrawn };
}

function applyOnDrawCardEffects(
  newlyDrawn: CardInstance[],
  playerStatuses: StatusEffects,
  items: string[],
  popups: FloatingPopup[],
  log: CombatLogEntry[]
): void {
  for (const card of newlyDrawn) {
    const def = getCardDef(card.defId);
    const vals = getCardValues(card);
    if (vals.onDrawWeak) {
      if (items.includes('white_herb')) {
        log.push({
          id: nextEventId(),
          text: `抽到「${def.name}」，但白色香草抵消了虚弱效果！`,
          tone: 'heal',
        });
      } else {
        playerStatuses.weak += vals.onDrawWeak;
        popups.push({
          id: nextEventId(),
          targetId: 'player',
          text: `👻 ${def.name}: 虚弱+${vals.onDrawWeak}`,
          color: '#c084fc',
        });
        log.push({
          id: nextEventId(),
          text: `👻 抽到了「${def.name}」，立刻受到 ${vals.onDrawWeak} 层「虚弱」！`,
          tone: 'damage',
        });
      }
    }
  }
}

export function startCombat(run: RunState, floor: number, nodeType: MapNodeType): CombatState {
  const stage = getPokemonStage(run.pokemonLineId, run.stageIndex);
  const playerStatuses = createEmptyStatuses();

  if (stage.startStrength > 0) {
    playerStatuses.strength += stage.startStrength;
  }
  if ((stage.startSubstitute ?? 0) > 0) {
    playerStatuses.substitute = Math.min(MAX_SUBSTITUTE, stage.startSubstitute!);
  }
  if (run.items.includes('muscle_band')) {
    playerStatuses.strength += 2;
  }
  if (run.arceusMode && run.activeBeastBlessings?.includes('entei')) {
    playerStatuses.strength += 1;
  }
  if (run.items.includes('mystic_water')) {
    playerStatuses.waterPressure += 1;
  }

  const startBlock =
    (run.items.includes('dragon_fang') ? 6 : 0) +
    (run.items.includes('fairy_feather') ? 6 : 0) +
    (run.arceusMode && run.activeBeastBlessings?.includes('suicune') ? 3 : 0);

  let enemies: EnemyInstance[] = [];
  let relayQueue: string[] = [];
  let relayTotal = 0;
  let trainerId: string | undefined;
  let trainerName: string | undefined;
  let trainerTitle: string | undefined;
  let isBossFight = false;
  let isEliteFight = nodeType === 'elite';

  const mappedTrainerId = getTrainerIdForNode(nodeType);
  if (nodeType === 'boss_mirror') {
    isBossFight = true;
    trainerId = 'mirror';
    trainerName = '超梦的精神投影';
    trainerTitle = '心智镜像试炼 · 面对你自己';
    relayTotal = 1;
    enemies = [createMirrorBossEnemy(run)];
    relayQueue = [];
  } else if (mappedTrainerId) {
    const enc = TRAINER_ENCOUNTERS[mappedTrainerId];
    isBossFight = true;
    trainerId = enc.id;
    trainerName = enc.trainerName;
    const isMindControlledLeague =
      Boolean(run.mewtwoMode) &&
      mappedTrainerId !== 'mewtwo_boss' &&
      mappedTrainerId !== 'red';
    trainerTitle = isMindControlledLeague
      ? `🧬 被超梦支配的 · ${enc.trainerTitle}`
      : enc.trainerTitle;
    relayTotal = enc.roster.length;
    const [firstId, ...restIds] = enc.roster;
    enemies = [
      createEnemyInstance(firstId, run.ascension, {
        isBoss: true,
        arceusTrialLevel: run.arceusTrialLevel,
      }),
    ];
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

  // 鬼斯-耿鬼线：进战斗第 1 回合自带「隐形」！
  const startsIntangible = (stage.intangibleEveryNTurns ?? 0) > 0;
  if (startsIntangible) {
    playerStatuses.intangible = (playerStatuses.intangible ?? 0) + 1;
  }
  const reaperStartBonus = startsIntangible && run.items.includes('reaper_cloth') ? 1 : 0;
  const raikouStartBonus = run.arceusMode && run.activeBeastBlessings?.includes('raikou') ? 1 : 0;

  const initialDrawCount =
    (run.items.includes('quick_claw') ? 7 : 5) +
    (stage.turnStartExtraDraw ?? 0) +
    reaperStartBonus +
    raikouStartBonus;
  const shuffledDeck = shuffle(run.deck.map((c) => ({ ...c, blessingStacks: 0, blessedDiscountApplied: false })));
  const drawn = drawCards(shuffledDeck, [], [], initialDrawCount);
  const popups: FloatingPopup[] = [];
  let psyPowerGainedThisTurn = false;

  // 太晶波克基斯：第 1 回合开局随机让 2 张起始手牌自带 1 层「✨ 恩赐」！
  if ((stage.startRandomBlessedCards ?? 0) > 0 && drawn.hand.length > 0) {
    const eligibleIdx = drawn.hand
      .map((c, idx) => (getCardDef(c.defId).cardType !== 'status' ? idx : -1))
      .filter((idx) => idx !== -1);
    const chosenIdx = pickRandomDistinct(eligibleIdx, stage.startRandomBlessedCards!);
    for (const idx of chosenIdx) {
      drawn.hand[idx] = applyBlessingToCard(drawn.hand[idx], 1, stage);
    }
    if (chosenIdx.length > 0) {
      popups.push({
        id: nextEventId(),
        targetId: 'player',
        text: `✨ 太晶天恩 ${chosenIdx.length}牌赐福!`,
        color: '#f472b6',
      });
    }
  }

  if ((stage.turnStartPsyPower ?? 0) > 0) {
    const gp = gainPsyPower(
      stage.turnStartPsyPower!,
      playerStatuses,
      run.items,
      psyPowerGainedThisTurn,
      popups
    );
    psyPowerGainedThisTurn = gp.psyPowerGainedThisTurn;
  }
  if ((stage.startSubstitute ?? 0) > 0) {
    popups.push({
      id: nextEventId(),
      targetId: 'player',
      text: `🧸 太晶替身 +${playerStatuses.substitute}`,
      color: '#10b981',
    });
  }
  if (run.items.includes('mind_plate')) {
    for (const enemy of enemies) {
      applySuppressionToEnemy(enemy, 2, stage, popups);
    }
  }

  const log: CombatLogEntry[] = [
    {
      id: nextEventId(),
      text:
        nodeType === 'boss_mirror'
          ? `🔮 超梦的念力具现出了你的镜像：${enemies[0].name}（复刻了你当前牌组的核心招式）！`
          : trainerName
            ? `${trainerTitle}「${trainerName}」发起了挑战！派出了首发：${enemies[0].name}（1/${relayTotal}）！`
            : `遭遇了 ${enemies.map((e) => e.name).join('、')}！`,
      tone: 'system',
    },
  ];

  applyEnemyEntryPassives(enemies, drawn.discardPile, popups, log);
  applyPlayerStageEntryEffects(enemies, stage, run.items, popups, log);

  if (startsIntangible) {
    popups.push({
      id: nextEventId(),
      targetId: 'player',
      text: '👻 开局隐形!',
      color: '#c084fc',
    });
    if ((stage.intangibleEntryCurse ?? 0) > 0) {
      for (const enemy of enemies) {
        if (enemy.hp > 0) {
          applyCurseToEnemy(enemy, stage.intangibleEntryCurse!, run.items, popups);
        }
      }
    }
    if (reaperStartBonus > 0) {
      popups.push({
        id: nextEventId(),
        targetId: 'player',
        text: '🧥 灵界之布 +1牌 +1费',
        color: '#c084fc',
      });
    }
    log.push({
      id: nextEventId(),
      text: `👻 ${stage.name}【${stage.abilityName}】发动：第 1 回合自带「隐形」，全场敌人获得诅咒${reaperStartBonus > 0 ? '，灵界之布额外抽 1 牌并 +1 能量' : ''}！`,
      tone: 'block',
    });
  }

  applyOnDrawCardEffects(drawn.newlyDrawn, playerStatuses, run.items, popups, log);
  const mindReadInit = applyMewtwoMindReadDiscard(
    enemies,
    drawn.hand,
    drawn.discardPile,
    popups,
    log
  );

  let initDrawPile = drawn.drawPile;
  let initHand = mindReadInit.hand;
  let initDiscardPile = mindReadInit.discardPile;
  let initErasedCards: CardInstance[] = [];

  // 若阿尔宙斯开局恰好处于「神奇 × 妖怪石板」，立刻抹除 1 张非基础牌！
  const arceusEnemy = enemies.find((e) => e.defId === 'arceus_god');
  if (arceusEnemy && arceusEnemy.arceusPlate) {
    const pDef = ARCEUS_PLATES[arceusEnemy.arceusPlate];
    log.push({
      id: nextEventId(),
      text: `${pDef.icon} 阿尔宙斯唤出了【${pDef.name}】（${pDef.passiveSummary}）！`,
      tone: 'system',
    });
    if (arceusEnemy.arceusPlate === 'mind_spooky') {
      const erRes = applyMegaMewtwoYMemoryErase(
        initDrawPile,
        initHand,
        initDiscardPile,
        initErasedCards,
        popups,
        log,
        1,
        '阿尔宙斯 · 神奇×妖怪石板'
      );
      initDrawPile = erRes.drawPile;
      initHand = erRes.hand;
      initDiscardPile = erRes.discardPile;
      initErasedCards = erRes.erasedCards;
      arceusEnemy.arceusEraseCount = (arceusEnemy.arceusEraseCount ?? 0) + 1;
    }
  }

  return {
    turn: 1,
    energy: 3 + reaperStartBonus + raikouStartBonus,
    maxEnergy: 3,
    playerBlock: startBlock,
    playerStatuses,
    drawPile: initDrawPile,
    hand: initHand,
    discardPile: initDiscardPile,
    exhaustPile: [],
    erasedCards: initErasedCards,
    enemies,
    selectedCardUid: null,
    playedFireThisTurn: false,
    playedSkillThisTurn: false,
    appliedFrostThisTurn: false,
    appliedPoisonThisTurn: false,
    venomMistCounter: 0,
    exhaustedThisTurn: false,
    psyPowerGainedThisTurn,
    psychoCutDrawnThisTurn: false,
    absoluteDominionUsed: false,
    reversalsUsedThisTurn: 0,
    contraryCooldown: 0,
    reversedStrengthGained: 0,
    energyReversalUsedThisTurn: false,
    reversalDrawTriggeredThisTurn: false,
    playedBlessedCardThisTurn: false,
    lastPlayedCardThisTurn: null,
    sacredAshCharges: stage.sacredAshRevives ?? 0,
    rainbowTriggeredThisTurn: false,
    cardsPlayedThisTurn: 0,
    focusSashUsed: false,
    sitrusUsed: false,
    phase: 'player_turn',
    log,
    popups,
    isBossFight,
    isEliteFight,
    nodeType,
    trainerId,
    trainerName,
    trainerTitle,
    relayQueue,
    relayTotal,
    relayDefeated: 0,
    relayBanner:
      nodeType === 'boss_mirror'
        ? `镜像试炼：击败与你同源的 ${enemies[0].name}！`
        : trainerName
          ? `${trainerTitle} ${trainerName} 派出了 ${enemies[0].name}！`
          : null,
    lastAnimKey: 1,
    playerAnim: 'idle',
    hitEnemyUids: [],
    pendingSolarBeam: null,
    pendingPhantomStrike: null,
    pendingScry: null,
    pendingRetain: null,
  };
}

function dealDamageToEnemy(
  enemy: EnemyInstance,
  rawDamage: number,
  popups: FloatingPopup[],
  log: CombatLogEntry[],
  options?: {
    ignoreBlock?: boolean;
    ignorePassives?: boolean;
    isDirectAttack?: boolean;
    popupLabel?: string;
    color?: string;
  }
): { enemy: EnemyInstance; hpLost: number } {
  let block = enemy.block;
  let hp = enemy.hp;
  let remaining = Math.max(0, rawDamage);
  let multiscaleReady = enemy.multiscaleReady;
  const statuses = { ...enemy.statuses };

  // 阿渡 · 快龙【多重鳞片】：每回合受到的第 1 次伤害减半！（黑夜魔影等真伤无视）
  if (!options?.ignorePassives && enemy.passive?.id === 'multiscale' && multiscaleReady && remaining > 0) {
    remaining = Math.floor(remaining * 0.5);
    multiscaleReady = false;
    popups.push({
      id: nextEventId(),
      targetId: enemy.uid,
      text: '🐉 多重鳞片减半!',
      color: '#38bdf8',
    });
    log.push({
      id: nextEventId(),
      text: `🐉 ${enemy.name} 的【多重鳞片】触发，本次伤害减半至 ${remaining}（本回合鳞片已破除）！`,
      tone: 'block',
    });
  }

  // 科拿 · 刺甲贝【坚硬外壳】：单次攻击最多受到 18 点伤害；阿尔宙斯【钢铁×翠绿石板】：单次限伤 22
  if (
    !options?.ignorePassives &&
    options?.isDirectAttack &&
    enemy.passive?.id === 'shell_armor' &&
    remaining > SHELL_ARMOR_CAP
  ) {
    remaining = SHELL_ARMOR_CAP;
    popups.push({
      id: nextEventId(),
      targetId: enemy.uid,
      text: `🐚 坚硬外壳限伤 ${SHELL_ARMOR_CAP}`,
      color: '#93c5fd',
    });
    log.push({
      id: nextEventId(),
      text: `🐚 ${enemy.name} 的【坚硬外壳】挡住了超额爆发，单次攻击伤害限制为 ${SHELL_ARMOR_CAP} 点！`,
      tone: 'block',
    });
  } else if (
    !options?.ignorePassives &&
    options?.isDirectAttack &&
    enemy.arceusPlate === 'iron_meadow' &&
    remaining > 22
  ) {
    remaining = 22;
    popups.push({
      id: nextEventId(),
      targetId: enemy.uid,
      text: '🛡️ 钢翠石板限伤 22',
      color: '#34d399',
    });
    log.push({
      id: nextEventId(),
      text: `🛡️ 阿尔宙斯的【钢铁 × 翠绿石板】生效，单次攻击伤害限制为 22 点！`,
      tone: 'block',
    });
  }

  const effectiveRaw = remaining;

  if (!options?.ignoreBlock && block > 0) {
    const absorbed = Math.min(block, remaining);
    block -= absorbed;
    remaining -= absorbed;
  }

  const hpLost = Math.min(hp, remaining);
  hp = Math.max(0, hp - remaining);

  popups.push({
    id: nextEventId(),
    targetId: enemy.uid,
    text: options?.popupLabel ?? (remaining > 0 ? `-${remaining}` : '格挡!'),
    color: options?.color ?? (remaining > 0 ? '#ff6b57' : '#60a5fa'),
  });

  // 睡眠机制：只要受到任何伤害（哪怕被格挡也算受击伤害，或只要 effectiveRaw > 0）立刻惊醒！
  if (statuses.sleep > 0 && effectiveRaw > 0 && hp > 0) {
    statuses.sleep = 0;
    popups.push({
      id: nextEventId(),
      targetId: enemy.uid,
      text: '❗ 惊醒!',
      color: '#fde047',
    });
    log.push({
      id: nextEventId(),
      text: `${enemy.name} 受到伤害立刻惊醒了！`,
      tone: 'system',
    });
  }

  return {
    enemy: { ...enemy, block, hp, statuses, multiscaleReady },
    hpLost,
  };
}

function adjustThermalStackForThickFat(
  enemy: EnemyInstance,
  amount: number,
  popups: FloatingPopup[]
): number {
  if (amount <= 0) return 0;
  if (enemy.passive?.id !== 'thick_fat') return amount;
  const halved = Math.max(1, Math.floor(amount / 2));
  if (halved < amount) {
    popups.push({
      id: nextEventId(),
      targetId: enemy.uid,
      text: '🛡️ 厚脂肪减半',
      color: '#94a3b8',
    });
  }
  return halved;
}

function applyFrostToEnemy(
  enemy: EnemyInstance,
  amount: number,
  popups: FloatingPopup[],
  log: CombatLogEntry[]
): EnemyInstance {
  if (amount <= 0 || enemy.hp <= 0) return enemy;
  const statuses = { ...enemy.statuses };

  if (statuses.frozen > 0) {
    popups.push({
      id: nextEventId(),
      targetId: enemy.uid,
      text: '🧊 已冰冻(不叠霜)',
      color: '#94a3b8',
    });
    return enemy;
  }

  if ((statuses.freezeImmune ?? 0) > 0) {
    popups.push({
      id: nextEventId(),
      targetId: enemy.uid,
      text: '🧊 抗寒免疫!',
      color: '#94a3b8',
    });
    log.push({
      id: nextEventId(),
      text: `🧊 ${enemy.name} 刚解冻处于「抗寒免疫」，本回合免疫寒霜叠加！`,
      tone: 'system',
    });
    return enemy;
  }

  const actualAmount = adjustThermalStackForThickFat(enemy, amount, popups);
  const threshold = getFrostThreshold(enemy);

  statuses.frost += actualAmount;
  if (statuses.frost >= threshold) {
    statuses.frost = 0;
    statuses.frozen = 1;
    statuses.freezeCount = (statuses.freezeCount ?? 0) + 1;
    const nextThreshold = BASE_FROST_THRESHOLD + statuses.freezeCount * FROST_THRESHOLD_STEP;
    popups.push({
      id: nextEventId(),
      targetId: enemy.uid,
      text: '❄️ 冰冻!',
      color: '#38bdf8',
    });
    log.push({
      id: nextEventId(),
      text: `❄️ ${enemy.name} 寒霜叠满 ${threshold} 层，陷入「冰冻」（解冻后免疫 1 回合，下次冻结需 ${nextThreshold} 层）！`,
      tone: 'block',
    });
  } else {
    popups.push({
      id: nextEventId(),
      targetId: enemy.uid,
      text: `❄️ 寒霜 ${statuses.frost}/${threshold}`,
      color: '#67e8f9',
    });
  }

  return { ...enemy, statuses };
}

function trySacredAshRevive(
  hp: number,
  maxHp: number,
  sacredAshCharges: number,
  playerStatuses: StatusEffects,
  enemies: EnemyInstance[],
  items: string[],
  popups: FloatingPopup[],
  log: CombatLogEntry[],
  hitEnemyUids: string[]
): { hp: number; sacredAshCharges: number; revived: boolean } {
  if (hp > 0 || sacredAshCharges <= 0) {
    return { hp, sacredAshCharges, revived: false };
  }
  const hasAshItem = items.includes('sacred_ash_item');
  const ratio = hasAshItem ? 0.6 : 0.35;
  const reviveHp = Math.max(1, Math.round(maxHp * ratio));
  playerStatuses.weak = 0;
  playerStatuses.vulnerable = 0;
  const burnAmt = 4 + (hasAshItem ? 3 : 0);
  for (let i = 0; i < enemies.length; i++) {
    if (enemies[i].hp > 0) {
      const applied = adjustThermalStackForThickFat(enemies[i], burnAmt, popups);
      enemies[i].statuses.burn += applied;
      hitEnemyUids.push(enemies[i].uid);
      popups.push({
        id: nextEventId(),
        targetId: enemies[i].uid,
        text: `🔥 涅槃灼烧 +${applied}`,
        color: '#f59e0b',
      });
    }
  }
  popups.push({
    id: nextEventId(),
    targetId: 'player',
    text: `🔥 圣灰涅槃! (+${reviveHp}HP)`,
    color: '#fbbf24',
  });
  log.push({
    id: nextEventId(),
    text: `🔥【圣灰涅槃】发动！凤王自灰烬中重生（恢复至 ${reviveHp} HP），净化全部虚弱/易伤，并对全场施加 ${burnAmt} 层灼烧！`,
    tone: 'heal',
  });
  return { hp: reviveHp, sacredAshCharges: sacredAshCharges - 1, revived: true };
}

function applyPlayerHeal(
  amount: number,
  hp: number,
  maxHp: number,
  playerBlock: number,
  enemies: EnemyInstance[],
  stage: ReturnType<typeof getPokemonStage>,
  popups: FloatingPopup[],
  log: CombatLogEntry[],
  hitEnemyUids: string[],
  playerStatuses?: StatusEffects
): { hp: number; playerBlock: number; enemies: EnemyInstance[]; actualHeal: number } {
  if (amount <= 0) return { hp, playerBlock, enemies, actualHeal: 0 };

  const actualHeal = Math.min(amount, maxHp - hp);
  const nextHp = hp + actualHeal;
  let nextBlock = playerBlock;
  const nextEnemies = [...enemies];

  if (actualHeal > 0) {
    popups.push({
      id: nextEventId(),
      targetId: 'player',
      text: `+${actualHeal} HP`,
      color: '#4ade80',
    });
  }

  // 妙蛙种子线特性「茂盛」：仅满血溢出的过量回复按 50% 转化为格挡
  const overflow = Math.max(0, amount - actualHeal);
  const overflowBlock = Math.floor(overflow * 0.5);
  if (stage.overhealToBlock && overflowBlock > 0) {
    nextBlock += overflowBlock;
    popups.push({
      id: nextEventId(),
      targetId: 'player',
      text: `🌿 +${overflowBlock} 溢出盾`,
      color: '#34d399',
    });
  }

  // 妙蛙草/妙蛙花/Mega 妙蛙花：仅实际恢复了生命时弹射荆棘伤害（优先打清醒敌人）
  if (stage.healSplashDamage > 0 && actualHeal > 0) {
    const awakeIdx = nextEnemies.findIndex((e) => e.hp > 0 && e.statuses.sleep === 0);
    const targetIdx = awakeIdx !== -1 ? awakeIdx : -1;
    if (targetIdx !== -1) {
      const res = dealDamageToEnemy(
        nextEnemies[targetIdx],
        stage.healSplashDamage,
        popups,
        log,
        { popupLabel: `🌿 -${stage.healSplashDamage}`, color: '#4ade80' }
      );
      nextEnemies[targetIdx] = res.enemy;
      hitEnemyUids.push(nextEnemies[targetIdx].uid);
    }
  }

  // 凤王能力「虹色之翼」：实际回复生命时对全场造成圣火伤害并施加灼烧！
  if (actualHeal > 0 && playerStatuses && (playerStatuses.rainbowWingsDmg ?? 0) > 0) {
    for (let i = 0; i < nextEnemies.length; i++) {
      if (nextEnemies[i].hp > 0) {
        const res = dealDamageToEnemy(
          nextEnemies[i],
          playerStatuses.rainbowWingsDmg,
          popups,
          log,
          { popupLabel: `🌈 -${playerStatuses.rainbowWingsDmg}`, color: '#fbbf24' }
        );
        nextEnemies[i] = res.enemy;
        if ((playerStatuses.rainbowWingsBurn ?? 0) > 0) {
          const applied = adjustThermalStackForThickFat(
            nextEnemies[i],
            playerStatuses.rainbowWingsBurn,
            popups
          );
          nextEnemies[i].statuses.burn += applied;
        }
        hitEnemyUids.push(nextEnemies[i].uid);
      }
    }
  }

  return { hp: nextHp, playerBlock: nextBlock, enemies: nextEnemies, actualHeal };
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
  stage: ReturnType<typeof getPokemonStage>,
  items: string[],
  discardPile: CardInstance[],
  popups: FloatingPopup[],
  log: CombatLogEntry[],
  eraseCtx?: {
    drawPile: CardInstance[];
    hand: CardInstance[];
    discardPile: CardInstance[];
    erasedCards: CardInstance[];
  }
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
  let banner = `${trainerName} 派出了第 ${nextDefeated + 1}/${relayTotal} 只宝可梦：${nextEnemy.name}！`;
  log.push({
    id: nextEventId(),
    text: `⚡ ${banner}`,
    tone: 'system',
  });

  applyEnemyEntryPassives([nextEnemy], discardPile, popups, log);
  applyPlayerStageEntryEffects([nextEnemy], stage, items, popups, log);

  // Mega 超梦 Y 变身觉醒：立即永久抹除本场战斗中玩家 3 张非基础牌（方案 B）！
  if (nextEnemy.defId === 'mewtwo_mega_y' && eraseCtx) {
    const eraseRes = applyMegaMewtwoYMemoryErase(
      eraseCtx.drawPile,
      eraseCtx.hand,
      eraseCtx.discardPile,
      eraseCtx.erasedCards,
      popups,
      log
    );
    eraseCtx.drawPile = eraseRes.drawPile;
    eraseCtx.hand = eraseRes.hand;
    eraseCtx.discardPile = eraseRes.discardPile;
    eraseCtx.erasedCards = eraseRes.erasedCards;
    if (eraseRes.erasedNames.length > 0) {
      banner = `🧬 Mega 超梦 Y 觉醒！永久抹除了「${eraseRes.erasedNames.join('、')}」！`;
    }
  }

  return {
    enemies: [nextEnemy],
    relayQueue: remainingQueue,
    relayDefeated: nextDefeated,
    relayBanner: banner,
  };
}

function applyPostVictoryHeals(
  run: RunState,
  hp: number,
  log: CombatLogEntry[]
): number {
  const stage = getPokemonStage(run.pokemonLineId, run.stageIndex);
  let nextHp = hp;
  if (stage.postBattleHeal > 0) {
    const h = Math.min(stage.postBattleHeal, run.maxHp - nextHp);
    if (h > 0) {
      nextHp += h;
      log.push({
        id: nextEventId(),
        text: `${stage.abilityName}生效，战后回复了 ${h} 点生命值。`,
        tone: 'heal',
      });
    }
  }
  if (run.items.includes('shell_bell')) {
    const h = Math.min(8, run.maxHp - nextHp);
    if (h > 0) {
      nextHp += h;
      log.push({
        id: nextEventId(),
        text: `贝壳之铃生效，回复了 ${h} 点生命值。`,
        tone: 'heal',
      });
    }
  }
  return nextHp;
}

export function playCardInCombat(
  run: RunState,
  cardUid: string,
  targetEnemyUid?: string,
  virtualCast?: {
    card: CardInstance;
    sourceLabel: string;
    metronomeBonusDmg?: number;
  }
): RunState {
  const combat = run.combat;
  if (!combat || combat.phase !== 'player_turn' || combat.pendingRetain) return run;
  if (!virtualCast && combat.pendingScry) return run;

  let card: CardInstance;
  if (virtualCast) {
    card = virtualCast.card;
  } else {
    const cardIdx = combat.hand.findIndex((c) => c.uid === cardUid);
    if (cardIdx === -1) return run;
    card = combat.hand[cardIdx];
  }
  const def = getCardDef(card.defId);
  if (def.unplayable) return run;

  const vals = getCardValues(card);
  const cost = virtualCast ? 0 : getCardCost(card, combat);

  if (!virtualCast && combat.energy < cost) return run;

  // 灵魂吞噬等需消耗其他手牌的技能：若手中没有其他牌则不可打出
  if (vals.exhaustLeftmostFromHand && combat.hand.length <= (virtualCast ? 0 : 1)) {
    return run;
  }

  // 再来一次：若本回合尚未打出过其他牌则不可打出
  if (vals.encoreLastCard && !combat.lastPlayedCardThisTurn) {
    return run;
  }

  let resolvedTargetUid = targetEnemyUid;
  if (def.target === 'enemy') {
    const aliveEnemies = combat.enemies.filter((e) => e.hp > 0);
    if (aliveEnemies.length === 0) return run;
    if (!resolvedTargetUid || !aliveEnemies.some((e) => e.uid === resolvedTargetUid)) {
      resolvedTargetUid = aliveEnemies[0].uid;
    }
  }

  const stage = getPokemonStage(run.pokemonLineId, run.stageIndex);
  const cardBlessingStacks = card.blessingStacks ?? 0;
  let nextHp = run.hp;
  let energy = combat.energy - cost;
  let playerBlock = combat.playerBlock;
  let sitrusUsed = combat.sitrusUsed;
  const playerStatuses: StatusEffects = { ...combat.playerStatuses };
  let enemies = combat.enemies.map((e) => ({
    ...e,
    statuses: { ...e.statuses },
    moveCooldowns: { ...(e.moveCooldowns ?? {}) },
  }));
  let hand = virtualCast ? [...combat.hand] : combat.hand.filter((c) => c.uid !== cardUid);
  let drawPile = [...combat.drawPile];
  let discardPile = [...combat.discardPile];
  const exhaustPile = [...combat.exhaustPile];
  let erasedCards = [...(combat.erasedCards ?? [])];
  const log = [...combat.log];
  const popups: FloatingPopup[] = [];
  const hitEnemyUids: string[] = [];

  if (virtualCast) {
    popups.push({
      id: nextEventId(),
      targetId: 'player',
      text: `☝️ ${virtualCast.sourceLabel} → ${def.name}${card.upgraded ? '+' : ''}!`,
      color: '#f472b6',
    });
    log.push({
      id: nextEventId(),
      text: `☝️「${virtualCast.sourceLabel}」发动：随机释放了「${def.name}${card.upgraded ? '+' : ''}」！`,
      tone: 'system',
    });
  }

  const wasFireAlreadyPlayed = combat.playedFireThisTurn;
  const wasSkillAlreadyPlayed = combat.playedSkillThisTurn;
  const hadVenomMistBefore = combat.playerStatuses.venomMist > 0;
  let appliedPoisonThisTurn = Boolean(combat.appliedPoisonThisTurn);
  let venomMistCounter = combat.venomMistCounter ?? 0;
  let exhaustedThisTurn = Boolean(combat.exhaustedThisTurn);
  let psyPowerGainedThisTurn = Boolean(combat.psyPowerGainedThisTurn);
  let psychoCutDrawnThisTurn = Boolean(combat.psychoCutDrawnThisTurn);
  let absoluteDominionUsed = Boolean(combat.absoluteDominionUsed);
  let reversalsUsedThisTurn = combat.reversalsUsedThisTurn ?? 0;
  let contraryCooldown = combat.contraryCooldown ?? 0;
  let reversedStrengthGained = combat.reversedStrengthGained ?? 0;
  let energyReversalUsedThisTurn = Boolean(combat.energyReversalUsedThisTurn);
  let reversalDrawTriggeredThisTurn = Boolean(combat.reversalDrawTriggeredThisTurn);
  let playedBlessedCardThisTurn = Boolean(combat.playedBlessedCardThisTurn);
  let sacredAshCharges = combat.sacredAshCharges ?? 0;
  let rainbowTriggeredThisTurn = Boolean(combat.rainbowTriggeredThisTurn);
  let extraDrawFromExhaust = 0;
  let extraDrawFromPsy = 0;
  let extraDrawFromReversal = 0;
  let extraDrawFromBlessing = 0;
  let extraDrawFromHooh = 0;
  let burnAwayExtraDmg = 0;

  const tryTriggerRainbow = () => {
    if (!stage.rainbowOnHealOrCleanse || rainbowTriggeredThisTurn) return;
    rainbowTriggeredThisTurn = true;
    playerStatuses.nextAttackBonusPct = (playerStatuses.nextAttackBonusPct ?? 0) + 40;
    if (run.items.includes('rainbow_wing_item')) {
      extraDrawFromHooh += 1;
      playerBlock += 4;
      popups.push({
        id: nextEventId(),
        targetId: 'player',
        text: '🌈 虹光+40% (+1牌+4盾)',
        color: '#fbbf24',
      });
    } else {
      popups.push({
        id: nextEventId(),
        targetId: 'player',
        text: '🌈 虹光 (下次攻击+40%)',
        color: '#fbbf24',
      });
    }
    log.push({
      id: nextEventId(),
      text: '🌈【再生力 · 虹光】触发：本回合你的下一张攻击牌伤害 +40%！',
      tone: 'system',
    });
  };
  const cardsPlayedBefore = combat.cardsPlayedThisTurn;
  const nextCardsPlayed = virtualCast ? cardsPlayedBefore : cardsPlayedBefore + 1;
  const prevLastPlayedCard = combat.lastPlayedCardThisTurn ?? null;

  let pendingSolarBeam = combat.pendingSolarBeam;
  let pendingPhantomStrike = combat.pendingPhantomStrike ?? null;
  let pendingScry: CombatState['pendingScry'] = combat.pendingScry ?? null;
  const anyEnemySleeping = enemies.some((e) => e.hp > 0 && e.statuses.sleep > 0);
  const targetSleepingBeforePlay = Boolean(
    resolvedTargetUid &&
      enemies.some((e) => e.uid === resolvedTargetUid && e.hp > 0 && e.statuses.sleep > 0)
  );

  // 1. Self HP loss (Flare Blitz / Belly Drum)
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

  // 2. Direct Heal (Roost / Synthesis / Dream Eater / Draining Kiss / Wish)
  if (vals.heal) {
    const baseHeal = vals.sleepBonusDouble && targetSleepingBeforePlay ? vals.heal * 2 : vals.heal;
    const blessingHealBonus = cardBlessingStacks * (stage.blessingHealPerStack ?? 1);
    const bonusHeal =
      (def.element === 'grass' || def.element === 'poison') &&
      run.items.includes('miracle_seed')
        ? 1
        : 0;
    const hRes = applyPlayerHeal(
      baseHeal + blessingHealBonus + bonusHeal,
      nextHp,
      run.maxHp,
      playerBlock,
      enemies,
      stage,
      popups,
      log,
      hitEnemyUids,
      playerStatuses
    );
    nextHp = hRes.hp;
    playerBlock = hRes.playerBlock;
    enemies = hRes.enemies;
    if (hRes.actualHeal > 0) {
      tryTriggerRainbow();
    }
  }

  // 3. Block gain & Double Block (Iron Defense)
  if (vals.block) {
    let gain = vals.block + cardBlessingStacks * (stage.blessingBlockPerStack ?? 3);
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
  if (vals.doubleBlock && playerBlock > 0) {
    const added = playerBlock;
    playerBlock *= 2;
    popups.push({
      id: nextEventId(),
      targetId: 'player',
      text: `🛡️ 格挡×2 (+${added})`,
      color: '#38bdf8',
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

  // 4. Self buffs, resources & powers
  if (vals.strength) {
    let strGain = vals.strength;
    if (vals.sleepBonusStrength && anyEnemySleeping) {
      strGain += vals.sleepBonusStrength;
      log.push({
        id: nextEventId(),
        text: `「${def.name}」触发睡眠共鸣：力量翻倍（+${strGain}）！`,
        tone: 'system',
      });
    }
    if (
      vals.bonusStrengthIfTargetBurned &&
      resolvedTargetUid &&
      enemies.some((e) => e.uid === resolvedTargetUid && e.hp > 0 && e.statuses.burn > 0)
    ) {
      strGain += vals.bonusStrengthIfTargetBurned;
    }
    playerStatuses.strength += strGain;
    popups.push({
      id: nextEventId(),
      targetId: 'player',
      text: `+${strGain} 力量`,
      color: '#f59e0b',
    });
  }
  if (vals.sleepNextTurnEnergy && anyEnemySleeping) {
    playerStatuses.nextTurnEnergy += vals.sleepNextTurnEnergy;
  }
  if (vals.tempThorns) {
    playerStatuses.tempThorns += vals.tempThorns;
    popups.push({
      id: nextEventId(),
      targetId: 'player',
      text: `+${vals.tempThorns} 镜反`,
      color: '#67e8f9',
    });
  }
  if (vals.waterPressure) {
    const before = playerStatuses.waterPressure;
    playerStatuses.waterPressure = Math.min(
      MAX_WATER_PRESSURE,
      playerStatuses.waterPressure + vals.waterPressure
    );
    const gained = playerStatuses.waterPressure - before;
    popups.push({
      id: nextEventId(),
      targetId: 'player',
      text:
        gained > 0
          ? `💧 +${gained} 水压 (${playerStatuses.waterPressure}/${MAX_WATER_PRESSURE})`
          : `💧 水压已满 (${MAX_WATER_PRESSURE}/${MAX_WATER_PRESSURE})`,
      color: '#38bdf8',
    });
  }
  if (vals.nextTurnEnergy) {
    playerStatuses.nextTurnEnergy += vals.nextTurnEnergy;
    if (vals.nextTurnEnergy < 0) {
      popups.push({
        id: nextEventId(),
        targetId: 'player',
        text: `⚡ 下回合能量 ${vals.nextTurnEnergy}`,
        color: '#f87171',
      });
    }
  }
  if (vals.nextAttackBonusPct) {
    playerStatuses.nextAttackBonusPct =
      (playerStatuses.nextAttackBonusPct ?? 0) + vals.nextAttackBonusPct;
    popups.push({
      id: nextEventId(),
      targetId: 'player',
      text: `🎯 下次攻击 +${vals.nextAttackBonusPct}%`,
      color: '#fde047',
    });
  }
  if (vals.cleansePlayerDebuffs) {
    const clearedWeak = playerStatuses.weak > 0;
    const clearedVuln = playerStatuses.vulnerable > 0;
    playerStatuses.weak = 0;
    playerStatuses.vulnerable = 0;
    if (clearedWeak || clearedVuln) {
      popups.push({
        id: nextEventId(),
        targetId: 'player',
        text: '🍑 负面状态清除!',
        color: '#4ade80',
      });
      tryTriggerRainbow();
    }
  }
  if (vals.cleanseDebuffCount && vals.cleanseDebuffCount > 0) {
    let rem = vals.cleanseDebuffCount;
    let clearedAny = false;
    if (playerStatuses.weak > 0 && rem > 0) {
      const cut = Math.min(rem, playerStatuses.weak);
      playerStatuses.weak -= cut;
      rem -= cut;
      clearedAny = true;
    }
    if (playerStatuses.vulnerable > 0 && rem > 0) {
      const cut = Math.min(rem, playerStatuses.vulnerable);
      playerStatuses.vulnerable -= cut;
      rem -= cut;
      clearedAny = true;
    }
    if (clearedAny) {
      popups.push({
        id: nextEventId(),
        targetId: 'player',
        text: '🪶 净焰净化!',
        color: '#fbbf24',
      });
      if (vals.drawIfCleansed) {
        extraDrawFromHooh += 1;
      }
      tryTriggerRainbow();
    }
  }
  if (vals.burnAwayBonusPerDebuff) {
    let clearedTypes = 0;
    if (playerStatuses.weak > 0) {
      playerStatuses.weak = 0;
      clearedTypes += 1;
    }
    if (playerStatuses.vulnerable > 0) {
      playerStatuses.vulnerable = 0;
      clearedTypes += 1;
    }
    if (clearedTypes > 0) {
      burnAwayExtraDmg = clearedTypes * vals.burnAwayBonusPerDebuff;
      const bGain = clearedTypes * (vals.burnAwayBlockPerDebuff ?? 0);
      if (bGain > 0) playerBlock += bGain;
      popups.push({
        id: nextEventId(),
        targetId: 'player',
        text: `🌅 燃尽+${burnAwayExtraDmg}伤 +${bGain}盾`,
        color: '#f59e0b',
      });
      tryTriggerRainbow();
    }
  }
  if (vals.exhaustOneStatusInHand) {
    const statusIdx = hand.findIndex((c) => getCardDef(c.defId).cardType === 'status');
    if (statusIdx !== -1) {
      const [purged] = hand.splice(statusIdx, 1);
      exhaustPile.push(purged);
      popups.push({
        id: nextEventId(),
        targetId: 'player',
        text: `💧 净化「${getCardDef(purged.defId).name}」!`,
        color: '#38bdf8',
      });
      tryTriggerRainbow();
    }
  }
  if (vals.grantSacredAshRevive) {
    sacredAshCharges = Math.min(2, sacredAshCharges + vals.grantSacredAshRevive);
    popups.push({
      id: nextEventId(),
      targetId: 'player',
      text: `🔥 圣灰涅槃 (${sacredAshCharges}/2)`,
      color: '#fbbf24',
    });
  }
  if (vals.rainbowWingsDmg) {
    playerStatuses.rainbowWingsDmg = (playerStatuses.rainbowWingsDmg ?? 0) + vals.rainbowWingsDmg;
    playerStatuses.rainbowWingsBurn =
      (playerStatuses.rainbowWingsBurn ?? 0) + (vals.rainbowWingsBurn ?? 2);
    popups.push({
      id: nextEventId(),
      targetId: 'player',
      text: `🌈 虹色之翼激活!`,
      color: '#fbbf24',
    });
  }
  if (vals.exhaustStatusInHand) {
    const purged: CardInstance[] = [];
    const remainingHand: CardInstance[] = [];
    for (const hCard of hand) {
      if (getCardDef(hCard.defId).cardType === 'status') {
        purged.push(hCard);
      } else {
        remainingHand.push(hCard);
      }
    }
    if (purged.length > 0) {
      hand = remainingHand;
      const exRes = exhaustCardsWithHooks(
        purged,
        exhaustPile,
        enemies,
        playerBlock,
        playerStatuses,
        stage,
        run.items,
        exhaustedThisTurn,
        true,
        popups,
        log,
        hitEnemyUids
      );
      playerBlock = exRes.playerBlock;
      enemies = exRes.enemies;
      exhaustedThisTurn = exRes.exhaustedThisTurn;
      extraDrawFromExhaust += exRes.bonusDraws;
      popups.push({
        id: nextEventId(),
        targetId: 'player',
        text: `🍑 销毁 ${purged.length} 张污染牌!`,
        color: '#4ade80',
      });
      log.push({
        id: nextEventId(),
        text: `🍑「${def.name}」销毁了手牌中全部 ${purged.length} 张状态污染牌！`,
        tone: 'heal',
      });
    }
  }

  // 灵魂吞噬：默认消耗最左侧的 X 张其他手牌
  if (vals.exhaustLeftmostFromHand && hand.length > 0) {
    const count = Math.min(vals.exhaustLeftmostFromHand, hand.length);
    const toExhaust = hand.slice(0, count);
    hand = hand.slice(count);
    const exRes = exhaustCardsWithHooks(
      toExhaust,
      exhaustPile,
      enemies,
      playerBlock,
      playerStatuses,
      stage,
      run.items,
      exhaustedThisTurn,
      true,
      popups,
      log,
      hitEnemyUids
    );
    playerBlock = exRes.playerBlock;
    enemies = exRes.enemies;
    exhaustedThisTurn = exRes.exhaustedThisTurn;
    extraDrawFromExhaust += exRes.bonusDraws;
    log.push({
      id: nextEventId(),
      text: `👻「${def.name}」消耗了最左侧手牌「${toExhaust.map((c) => getCardDef(c.defId).name).join('、')}」！`,
      tone: 'system',
    });
  }

  // 怨灵连击：若手牌有其他牌，消耗最左侧 1 张牌并追加 1 次攻击
  let extraHitsFromExhaust = 0;
  if (vals.exhaustLeftmostForBonusHit && hand.length > 0) {
    const count = Math.min(vals.exhaustLeftmostForBonusHit, hand.length);
    const toExhaust = hand.slice(0, count);
    hand = hand.slice(count);
    const exRes = exhaustCardsWithHooks(
      toExhaust,
      exhaustPile,
      enemies,
      playerBlock,
      playerStatuses,
      stage,
      run.items,
      exhaustedThisTurn,
      true,
      popups,
      log,
      hitEnemyUids
    );
    playerBlock = exRes.playerBlock;
    enemies = exRes.enemies;
    exhaustedThisTurn = exRes.exhaustedThisTurn;
    extraDrawFromExhaust += exRes.bonusDraws;
    extraHitsFromExhaust = 1;
    log.push({
      id: nextEventId(),
      text: `👻「${def.name}」消耗最左侧手牌「${toExhaust.map((c) => getCardDef(c.defId).name).join('、')}」，追加 1 次攻击！`,
      tone: 'system',
    });
  }

  // 灵骚：消耗手牌中所有其他牌，并按消耗数量造成高额伤害
  let poltergeistExhaustedCount = 0;
  if (vals.exhaustAllOtherHandDmgPerCard !== undefined) {
    poltergeistExhaustedCount = hand.length;
    if (hand.length > 0) {
      const toExhaust = [...hand];
      hand = [];
      const exRes = exhaustCardsWithHooks(
        toExhaust,
        exhaustPile,
        enemies,
        playerBlock,
        playerStatuses,
        stage,
        run.items,
        exhaustedThisTurn,
        true,
        popups,
        log,
        hitEnemyUids
      );
      playerBlock = exRes.playerBlock;
      enemies = exRes.enemies;
      exhaustedThisTurn = exRes.exhaustedThisTurn;
      extraDrawFromExhaust += exRes.bonusDraws;
      log.push({
        id: nextEventId(),
        text: `👻「${def.name}」一口气消耗了 ${poltergeistExhaustedCount} 张手牌，引爆海量亡魂！`,
        tone: 'damage',
      });
    }
  }

  // 影子分身：把衍生 Token 牌「幽影」加入手牌
  if (vals.addTokenToHand) {
    let added = 0;
    for (let t = 0; t < vals.addTokenToHand.count; t++) {
      if (hand.length >= 10) break;
      hand.push({
        uid: nextUid('token'),
        defId: vals.addTokenToHand.cardId,
        upgraded: false,
      });
      added += 1;
    }
    if (added > 0) {
      const tokenDef = getCardDef(vals.addTokenToHand.cardId);
      popups.push({
        id: nextEventId(),
        targetId: 'player',
        text: `👤 +${added} ${tokenDef.name}`,
        color: '#a78bfa',
      });
    }
  }

  if (vals.intangible) {
    playerStatuses.intangible = (playerStatuses.intangible ?? 0) + vals.intangible;
    popups.push({
      id: nextEventId(),
      targetId: 'player',
      text: '👻 进入隐形!',
      color: '#c084fc',
    });
  }
  if (vals.destinyBond) {
    playerStatuses.destinyBond = true;
    popups.push({
      id: nextEventId(),
      targetId: 'player',
      text: '💀 同命开启!',
      color: '#e879f9',
    });
  }
  if (vals.psyPower) {
    const gp = gainPsyPower(
      vals.psyPower,
      playerStatuses,
      run.items,
      psyPowerGainedThisTurn,
      popups
    );
    psyPowerGainedThisTurn = gp.psyPowerGainedThisTurn;
  }
  // 精神转移：默认丢弃最左侧最多 2 张手牌，每弃 1 张获得格挡与念力
  if (vals.discardLeftmostUpTo && hand.length > 0) {
    const count = Math.min(vals.discardLeftmostUpTo, hand.length);
    const discarded = hand.slice(0, count);
    hand = hand.slice(count);
    discardPile.push(...discarded);
    if (vals.blockPerDiscard) {
      const bGain = vals.blockPerDiscard * count;
      playerBlock += bGain;
      popups.push({
        id: nextEventId(),
        targetId: 'player',
        text: `+${bGain} 盾`,
        color: '#60a5fa',
      });
    }
    if (vals.psyPowerPerDiscard) {
      const gp = gainPsyPower(
        vals.psyPowerPerDiscard * count,
        playerStatuses,
        run.items,
        psyPowerGainedThisTurn,
        popups
      );
      psyPowerGainedThisTurn = gp.psyPowerGainedThisTurn;
    }
    log.push({
      id: nextEventId(),
      text: `🔮「${def.name}」丢弃了最左侧 ${count} 张手牌（${discarded.map((c) => getCardDef(c.defId).name).join('、')}）！`,
      tone: 'system',
    });
  }
  // 自我暗示：复制手牌中最左侧 1 张非稀有牌置入抽牌堆顶，本场费用 -1 (或变 0)
  if (vals.copyNonRareToDrawTop) {
    const copyCandidate = hand.find((c) => {
      const cDef = getCardDef(c.defId);
      return cDef.rarity !== 'rare' && cDef.cardType !== 'status';
    });
    if (copyCandidate) {
      const cDef = getCardDef(copyCandidate.defId);
      const origCost = getCardCost(copyCandidate, combat);
      const nextCost = vals.copyDiscountToZero ? 0 : Math.max(0, origCost - 1);
      const clone: CardInstance = {
        uid: nextUid('copy'),
        defId: copyCandidate.defId,
        upgraded: copyCandidate.upgraded,
        combatCostOverride: nextCost,
      };
      drawPile.push(clone); // top of drawPile!
      popups.push({
        id: nextEventId(),
        targetId: 'player',
        text: `🔮 复制「${cDef.name}」(${nextCost}费)`,
        color: '#e879f9',
      });
      log.push({
        id: nextEventId(),
        text: `🔮「自我暗示」复制了「${cDef.name}」（本场费用 ${nextCost}）并置于抽牌堆顶！`,
        tone: 'system',
      });
    }
  }
  if (vals.autoScryPerTurn) {
    playerStatuses.autoScryPerTurn = (playerStatuses.autoScryPerTurn ?? 0) + vals.autoScryPerTurn;
  }
  if (vals.scryDiscardDmg) {
    playerStatuses.scryDiscardDmg = (playerStatuses.scryDiscardDmg ?? 0) + vals.scryDiscardDmg;
  }
  if (vals.psyPowerPerStackBonus) {
    playerStatuses.psyPowerPerStackBonus = Math.max(
      playerStatuses.psyPowerPerStackBonus ?? 0,
      vals.psyPowerPerStackBonus
    );
  }
  if (vals.retainPsyPowerCap) {
    playerStatuses.retainPsyPowerCap = Math.max(
      playerStatuses.retainPsyPowerCap ?? 0,
      vals.retainPsyPowerCap
    );
  }
  if (vals.suppressAllEnemies) {
    for (let i = 0; i < enemies.length; i++) {
      if (enemies[i].hp > 0) {
        applySuppressionToEnemy(enemies[i], vals.suppressAllEnemies, stage, popups);
      }
    }
  }
  if (vals.convertEnemyIntentToSuppress) {
    for (let i = 0; i < enemies.length; i++) {
      if (enemies[i].hp > 0 && enemies[i].currentMove.damage) {
        const intentDmg = computeEnemyIntentDamage(
          enemies[i],
          playerStatuses,
          enemies[i].currentMove,
          run.ascension,
          enemies
        );
        if (intentDmg > 0) {
          applySuppressionToEnemy(enemies[i], intentDmg, stage, popups);
        }
      }
    }
    log.push({
      id: nextEventId(),
      text: '🌀「戏法空间」扭曲了攻势，将敌方当前攻击意图转化为等额「威压」！',
      tone: 'block',
    });
  }
  if (vals.sunnyBurnPerTurn) playerStatuses.sunnyBurn += vals.sunnyBurnPerTurn;
  if (vals.extraDrawPerTurn) playerStatuses.tailwindDraw += vals.extraDrawPerTurn;
  if (vals.waterPressurePerTurn) playerStatuses.waterPressurePerTurn += vals.waterPressurePerTurn;
  if (vals.venomMistPerTurn) playerStatuses.venomMist += vals.venomMistPerTurn;
  if (vals.ingrainRegen) playerStatuses.ingrain += vals.ingrainRegen;
  if (vals.substitute) {
    const beforeSub = playerStatuses.substitute ?? 0;
    playerStatuses.substitute = Math.min(MAX_SUBSTITUTE, beforeSub + vals.substitute);
    const gainedSub = playerStatuses.substitute - beforeSub;
    popups.push({
      id: nextEventId(),
      targetId: 'player',
      text:
        gainedSub > 0
          ? `🧸 +${gainedSub} 替身 (${playerStatuses.substitute}/${MAX_SUBSTITUTE})`
          : `🧸 替身已满 (${MAX_SUBSTITUTE}/${MAX_SUBSTITUTE})`,
      color: '#10b981',
    });
  }
  if (vals.subTriggersLeechDrain) {
    playerStatuses.emeraldThrone = (playerStatuses.emeraldThrone ?? 0) + 1;
    popups.push({
      id: nextEventId(),
      targetId: 'player',
      text: '👑 翠绿王座激活!',
      color: '#10b981',
    });
    log.push({
      id: nextEventId(),
      text: '👑「翠绿王座」激活：今后每当替身抵挡敌方攻击，将立刻额外触发全场寄生种子吸取！',
      tone: 'system',
    });
  }
  if (vals.retainBlockPerCard) {
    playerStatuses.sacredVeilBlock =
      (playerStatuses.sacredVeilBlock ?? 0) + vals.retainBlockPerCard;
    playerStatuses.sacredVeilWeak =
      (playerStatuses.sacredVeilWeak ?? 0) + (vals.retainWeakPerCard ?? 1);
    popups.push({
      id: nextEventId(),
      targetId: 'player',
      text: `🌟 神圣光幕 +${vals.retainBlockPerCard}盾/留牌`,
      color: '#f472b6',
    });
  }
  if (vals.firstBlessedDrawEnergy) {
    playerStatuses.luckyChant = (playerStatuses.luckyChant ?? 0) + 1;
    popups.push({
      id: nextEventId(),
      targetId: 'player',
      text: '🍀 幸运咒语激活!',
      color: '#f472b6',
    });
  }
  if (vals.blessAllOtherHand && hand.length > 0) {
    let blessedCount = 0;
    hand = hand.map((hCard) => {
      if (getCardDef(hCard.defId).cardType === 'status') return hCard;
      blessedCount += 1;
      return applyBlessingToCard(hCard, vals.blessAllOtherHand!, stage);
    });
    if (blessedCount > 0) {
      popups.push({
        id: nextEventId(),
        targetId: 'player',
        text: `🙏 ${blessedCount}张手牌获恩赐!`,
        color: '#f472b6',
      });
      log.push({
        id: nextEventId(),
        text: `🙏「${def.name}」为手中其余 ${blessedCount} 张牌施加了 1 层「✨ 恩赐」！`,
        tone: 'system',
      });
    }
  }
  if (vals.cleanseAndDrawIfBlessed && cardBlessingStacks > 0) {
    playerStatuses.weak = 0;
    playerStatuses.vulnerable = 0;
    extraDrawFromBlessing += 1;
    popups.push({
      id: nextEventId(),
      targetId: 'player',
      text: '🛡️ 恩赐净化 +1牌!',
      color: '#f472b6',
    });
  }
  if (vals.drawAndEnergyIfBlessed && cardBlessingStacks > 0) {
    extraDrawFromBlessing += 1;
    popups.push({
      id: nextEventId(),
      targetId: 'player',
      text: '⚡ 恩赐神速 +1牌!',
      color: '#facc15',
    });
  }
  if (cardBlessingStacks > 0 && (playerStatuses.luckyChant ?? 0) > 0 && !playedBlessedCardThisTurn) {
    playedBlessedCardThisTurn = true;
    const bonusBlk = playerStatuses.luckyChant * 4;
    playerBlock += bonusBlk;
    extraDrawFromBlessing += playerStatuses.luckyChant;
    popups.push({
      id: nextEventId(),
      targetId: 'player',
      text: `🍀 幸运咒语 +${playerStatuses.luckyChant}牌 +${bonusBlk}盾`,
      color: '#f472b6',
    });
  }

  // Delayed Phantom Force strike (NOT interrupted by attacks!)
  if (vals.delayedPhantomDmg && resolvedTargetUid) {
    const capturedBonusPct = playerStatuses.nextAttackBonusPct ?? 0;
    if (capturedBonusPct > 0) {
      playerStatuses.nextAttackBonusPct = 0;
    }
    pendingPhantomStrike = {
      targetUid: resolvedTargetUid,
      baseDamage: vals.delayedPhantomDmg,
      cardName: `${def.name}${card.upgraded ? '+' : ''}`,
      bonusPct: capturedBonusPct,
    };
    popups.push({
      id: nextEventId(),
      targetId: 'player',
      text: `👻 潜灵奇袭蓄力 (${vals.delayedPhantomDmg})`,
      color: '#c084fc',
    });
    log.push({
      id: nextEventId(),
      text: `👻 潜入暗影！本回合隐形，下回合开始自动发动 ${vals.delayedPhantomDmg} 点基础伤害的潜灵奇袭！`,
      tone: 'system',
    });
  }

  // Delayed Solar Beam charge (does NOT deal damage now, does NOT wake Sleep!)
  if (vals.delayedSolarBeamDmg && resolvedTargetUid) {
    const capturedBonusPct = playerStatuses.nextAttackBonusPct ?? 0;
    if (capturedBonusPct > 0) {
      playerStatuses.nextAttackBonusPct = 0;
    }
    pendingSolarBeam = {
      targetUid: resolvedTargetUid,
      baseDamage: vals.delayedSolarBeamDmg,
      cardName: `${def.name}${card.upgraded ? '+' : ''}`,
      bonusPct: capturedBonusPct,
    };
    popups.push({
      id: nextEventId(),
      targetId: 'player',
      text:
        capturedBonusPct > 0
          ? `☀️ 聚气日光束 (+${capturedBonusPct}%)`
          : `☀️ 蓄力日光束 (${vals.delayedSolarBeamDmg})`,
      color: '#fde047',
    });
    log.push({
      id: nextEventId(),
      text: `☀️ 开始吸收日光！若下回合前未被敌人攻击，将自动发射 ${vals.delayedSolarBeamDmg} 点基础伤害${capturedBonusPct > 0 ? `（含聚气 +${capturedBonusPct}%）` : ''}的日光束！`,
      tone: 'system',
    });
  }

  // Haze: dispel all enemy Strength & Thorns!
  if (vals.dispelEnemyBuffs) {
    let dispelled = false;
    for (let i = 0; i < enemies.length; i++) {
      if (enemies[i].hp > 0) {
        if (enemies[i].statuses.strength > 0 || enemies[i].statuses.thorns > 0) {
          enemies[i].statuses.strength = 0;
          enemies[i].statuses.thorns = 0;
          dispelled = true;
          popups.push({
            id: nextEventId(),
            targetId: enemies[i].uid,
            text: '🌫️ 增益清除!',
            color: '#94a3b8',
          });
        }
      }
    }
    log.push({
      id: nextEventId(),
      text: dispelled
        ? '「黑雾」清空了所有敌人的力量与反伤增益！'
        : '释放了「黑雾」。',
      tone: 'system',
    });
  }

  // 5. Damage, Frost, Poison, Leech Seed, Sleep & Debuffs on enemies
  const targetIndices: number[] =
    def.target === 'all_enemies'
      ? enemies.map((e, idx) => (e.hp > 0 ? idx : -1)).filter((i) => i !== -1)
      : def.target === 'enemy'
        ? [enemies.findIndex((e) => e.uid === resolvedTargetUid)]
        : [];

  let hits = (vals.hits ?? 1) + extraHitsFromExhaust;
  if (vals.bonusHitIfCardsPlayed && cardsPlayedBefore >= vals.bonusHitIfCardsPlayed) {
    hits += 1;
    log.push({
      id: nextEventId(),
      text: `「${def.name}」触发连击效果：追加 1 次攻击！`,
      tone: 'system',
    });
  }
  if (vals.bonusHitIfBlessed && cardBlessingStacks > 0) {
    hits += 1;
    log.push({
      id: nextEventId(),
      text: `✨「${def.name}」触发天恩连击：追加 1 次攻击！`,
      tone: 'system',
    });
  }

  // 暗影爪：攻击前检查目标是否带有诅咒（即便击杀目标也能正常触发抽牌）
  let bonusDrawFromCursedTarget = 0;
  if (vals.bonusDrawIfTargetCursed) {
    const anyCursedTarget = targetIndices.some(
      (idx) => idx >= 0 && enemies[idx] && enemies[idx].hp > 0 && (enemies[idx].statuses.curse ?? 0) > 0
    );
    if (anyCursedTarget) {
      bonusDrawFromCursedTarget = vals.bonusDrawIfTargetCursed;
    }
  }

  // Hydro Cannon consumes all Water Pressure into ONE massive blast (no multi-hit flat-bonus multiplication!)
  const pressureBeforeConsume = playerStatuses.waterPressure;
  const shouldConsumePressure = Boolean(
    vals.consumeWaterPressureDmgPerStack && pressureBeforeConsume > 0
  );
  if (shouldConsumePressure) {
    log.push({
      id: nextEventId(),
      text: `「加农水炮」消耗了全部 ${pressureBeforeConsume} 层水压，凝聚为单发超高压水炮！`,
      tone: 'damage',
    });
  }

  const burnBonus = run.items.includes('wide_lens') ? 2 : 0;
  const frostBonus =
    run.items.includes('never_melt_ice') && !combat.appliedFrostThisTurn ? 1 : 0;
  const nextAppliedFrostThisTurn = Boolean(combat.appliedFrostThisTurn || vals.frost);

  // 剧毒公共施加函数（方案 A：首次挂毒开启 4 回合强制排毒窗口，续毒只叠层不刷新回合；黑泥每回合限 1 次）
  const applyPoisonStacks = (
    enemy: EnemyInstance,
    baseAmount: number,
    sludgeBonus: number,
    tagLabel?: string
  ) => {
    const total = baseAmount + sludgeBonus;
    const isFresh = enemy.statuses.poison <= 0;
    enemy.statuses.poison += total;
    if (isFresh) {
      enemy.statuses.poisonTurns = 4;
    }
    popups.push({
      id: nextEventId(),
      targetId: enemy.uid,
      text: tagLabel
        ? `☠️ +${total} ${tagLabel}`
        : isFresh
          ? `☠️ +${total} 剧毒(4回合)`
          : `☠️ +${total} 剧毒(剩${enemy.statuses.poisonTurns}回合)`,
      color: '#c084fc',
    });
  };
  let cardSludgeConsumed = false;
  const cardPoisonBonus =
    run.items.includes('black_sludge') && !appliedPoisonThisTurn ? 1 : 0;

  // 幻象光线：攻击前检查目标是否带有威压
  let psyBeamTriggered = false;
  if (vals.bonusPsyPowerIfTargetSuppressed) {
    psyBeamTriggered = targetIndices.some(
      (idx) => idx >= 0 && enemies[idx] && enemies[idx].hp > 0 && (enemies[idx].statuses.suppression ?? 0) > 0
    );
  }

  // 精神利刃：若当前拥有至少 3 层念力，抽 1 张牌（每回合限 1 次）
  if (
    vals.drawIfPsyPowerAtLeast &&
    !psychoCutDrawnThisTurn &&
    (playerStatuses.psyPower ?? 0) >= vals.drawIfPsyPowerAtLeast
  ) {
    extraDrawFromPsy += 1;
    psychoCutDrawnThisTurn = true;
    popups.push({
      id: nextEventId(),
      targetId: 'player',
      text: '🔮 利刃共鸣 +1牌',
      color: '#e879f9',
    });
  }

  const runForDmg: RunState = { ...run, hp: nextHp };
  // Use updated exhaustPile (for Shadow Ball) and snapshot hand count for Poltergeist
  const combatForDmg: CombatState = {
    ...combat,
    enemies,
    playerBlock,
    playerStatuses,
    exhaustPile,
    hand:
      vals.exhaustAllOtherHandDmgPerCard !== undefined
        ? Array.from({ length: poltergeistExhaustedCount }, (_, i) => ({
            uid: `polter_slot_${i}`,
            defId: 'shadow_token',
            upgraded: false,
          }))
        : hand,
  };
  let totalHpDealtForLifesteal = 0;
  let resolvedDirectAttack = false;

  for (const idx of targetIndices) {
    if (idx < 0 || !enemies[idx] || enemies[idx].hp <= 0) continue;
    const hpBeforeAttack = enemies[idx].hp;

    if (vals.fixedTrueDamage !== undefined) {
      resolvedDirectAttack = true;
      hitEnemyUids.push(enemies[idx].uid);
      const res = dealDamageToEnemy(enemies[idx], vals.fixedTrueDamage, popups, log, {
        ignoreBlock: true,
        ignorePassives: true,
        popupLabel: `👻 -${vals.fixedTrueDamage}`,
        color: '#a855f7',
      });
      enemies[idx] = res.enemy;
      totalHpDealtForLifesteal += res.hpLost;
    } else if (vals.consumeCurseDmgPerStack !== undefined) {
      resolvedDirectAttack = true;
      const keepCurse = (playerStatuses.intangible ?? 0) > 0;
      const detRes = triggerStatusDetonationOnEnemy(
        enemies[idx],
        {
          triggerDots: Boolean(vals.detonateStatus),
          curseDmgPerStack: vals.consumeCurseDmgPerStack,
          clearCurse: !keepCurse,
        },
        popups,
        log,
        hitEnemyUids
      );
      enemies[idx] = detRes.enemy;
      totalHpDealtForLifesteal += detRes.totalHpLost;
      if (detRes.triggered) {
        log.push({
          id: nextEventId(),
          text: `👻「${def.name}」引爆了 ${enemies[idx].name} 身上的异常状态${keepCurse ? '（隐形回合保留全部诅咒）' : ''}！`,
          tone: 'damage',
        });
      }
    } else if (
      vals.executeBelowPct !== undefined &&
      enemies[idx].hp > 0 &&
      enemies[idx].hp / enemies[idx].maxHp < vals.executeBelowPct
    ) {
      resolvedDirectAttack = true;
      hitEnemyUids.push(enemies[idx].uid);
      const execDmg =
        enemies[idx].isBoss && vals.executeBossCap !== undefined
          ? Math.min(enemies[idx].hp, vals.executeBossCap)
          : enemies[idx].hp;
      const res = dealDamageToEnemy(enemies[idx], execDmg, popups, log, {
        ignoreBlock: true,
        ignorePassives: true,
        popupLabel: `⚜️ 处刑 -${execDmg}!`,
        color: '#10b981',
      });
      enemies[idx] = res.enemy;
      totalHpDealtForLifesteal += res.hpLost;
      log.push({
        id: nextEventId(),
        text: `⚜️「${def.name}」触发残血处刑！对 ${enemies[idx].name} 造成 ${execDmg} 点真实伤害！`,
        tone: 'damage',
      });
    } else if (
      vals.damage !== undefined ||
      vals.damageEqualToBlock ||
      (vals.exhaustAllOtherHandDmgPerCard !== undefined && poltergeistExhaustedCount > 0)
    ) {
      resolvedDirectAttack = true;
      hitEnemyUids.push(enemies[idx].uid);
      for (let h = 0; h < hits; h++) {
        if (enemies[idx].hp <= 0) break;
        const dmg =
          computeCardDamage(runForDmg, combatForDmg, card, enemies[idx]) +
          burnAwayExtraDmg +
          (virtualCast?.metronomeBonusDmg ?? 0);
        const res = dealDamageToEnemy(enemies[idx], dmg, popups, log, {
          isDirectAttack: true,
          ignoreBlock: Boolean(vals.ignoreEnemyBlock),
        });
        enemies[idx] = res.enemy;
        totalHpDealtForLifesteal += res.hpLost;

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

    // 波导弹：若击杀敌人，返还 1 点能量！
    if (vals.refundEnergyOnKill && hpBeforeAttack > 0 && enemies[idx].hp <= 0) {
      energy += vals.refundEnergyOnKill;
      popups.push({
        id: nextEventId(),
        targetId: 'player',
        text: `🔵 击杀回 +${vals.refundEnergyOnKill}费`,
        color: '#38bdf8',
      });
    }

    if (enemies[idx].hp > 0) {
      if (vals.suppress) {
        applySuppressionToEnemy(enemies[idx], vals.suppress, stage, popups);
      }
      if (vals.reduceAttackHitsOrVuln && enemies[idx].currentMove.damage) {
        const effHits = getEffectiveEnemyHits(enemies[idx], enemies[idx].currentMove);
        if (effHits > 1) {
          enemies[idx].statuses.hitPenalty = (enemies[idx].statuses.hitPenalty ?? 0) + 1;
          popups.push({
            id: nextEventId(),
            targetId: enemies[idx].uid,
            text: '🚫 攻击段数 -1',
            color: '#e879f9',
          });
          log.push({
            id: nextEventId(),
            text: `🚫「定身法」压制了 ${enemies[idx].name}，本回合攻击段数 -1！`,
            tone: 'block',
          });
        } else {
          enemies[idx].statuses.vulnerable += 1;
          popups.push({
            id: nextEventId(),
            targetId: enemies[idx].uid,
            text: '+1 易伤',
            color: '#fca5a5',
          });
        }
      }
      if (vals.stunIfAttackReducedToZero && !absoluteDominionUsed && enemies[idx].currentMove.damage) {
        const reducedDmg = computeEnemyIntentDamage(
          enemies[idx],
          playerStatuses,
          enemies[idx].currentMove,
          run.ascension,
          enemies
        );
        if (reducedDmg <= 0) {
          enemies[idx].statuses.dominionStun = 1;
          absoluteDominionUsed = true;
          popups.push({
            id: nextEventId(),
            targetId: enemies[idx].uid,
            text: '👑 绝对支配·跳过回合!',
            color: '#facc15',
          });
          log.push({
            id: nextEventId(),
            text: `👑「绝对支配」将 ${enemies[idx].name} 的攻击压制至 0，迫使其跳过本回合行动！`,
            tone: 'block',
          });
        }
      }
      if (vals.curse) {
        applyCurseToEnemy(enemies[idx], vals.curse, run.items, popups);
      }
      if (vals.perishSongTurns) {
        enemies[idx].statuses.perishCount = vals.perishSongTurns;
        enemies[idx].statuses.perishBaseDmg = vals.perishSongBaseDmg ?? 20;
        enemies[idx].statuses.perishPerCurse = vals.perishSongPerCurse ?? 3;
        popups.push({
          id: nextEventId(),
          targetId: enemies[idx].uid,
          text: `🎵 灭亡倒计时 ${vals.perishSongTurns}`,
          color: '#e879f9',
        });
        log.push({
          id: nextEventId(),
          text: `🎵 ${enemies[idx].name} 听到了灭亡之歌！${vals.perishSongTurns} 回合后将触发巨额收割！`,
          tone: 'system',
        });
      }
      if (vals.confuse) {
        enemies[idx].statuses.confused = (enemies[idx].statuses.confused ?? 0) + vals.confuse;
        popups.push({
          id: nextEventId(),
          targetId: enemies[idx].uid,
          text: '💫 陷入混乱!',
          color: '#facc15',
        });
        log.push({
          id: nextEventId(),
          text: `💫 ${enemies[idx].name} 陷入「混乱」，下一次攻击将改为打自己（50% 伤害）！`,
          tone: 'system',
        });
      }
      if (vals.sealIntent) {
        const enemyMoves = getEnemyMoveList(enemies[idx]);
        const sealedMove = enemies[idx].currentMove;
        const otherMoves = enemyMoves.filter((m) => m.id !== sealedMove.id);
        if (otherMoves.length > 0) {
          enemies[idx].moveCooldowns = {
            ...(enemies[idx].moveCooldowns ?? {}),
            [sealedMove.id]: 2,
          };
          const replacement = weightedPickMove(otherMoves);
          enemies[idx].currentMove = replacement;
          enemies[idx].moveIndex = enemyMoves.findIndex((m) => m.id === replacement.id);
          popups.push({
            id: nextEventId(),
            targetId: enemies[idx].uid,
            text: `🚫 封印「${sealedMove.name}」`,
            color: '#c084fc',
          });
          log.push({
            id: nextEventId(),
            text: `🚫「定身法」封印了 ${enemies[idx].name} 的「${sealedMove.name}」（2回合禁用），迫使其改用「${replacement.name}」！`,
            tone: 'system',
          });
        }
      }
      if (vals.burn) {
        const applied = adjustThermalStackForThickFat(
          enemies[idx],
          vals.burn + burnBonus,
          popups
        );
        enemies[idx].statuses.burn += applied;
        popups.push({
          id: nextEventId(),
          targetId: enemies[idx].uid,
          text: `+${applied} 灼烧`,
          color: '#fb923c',
        });
      }
      if (vals.burnIfHpAbovePct && nextHp / run.maxHp >= vals.burnIfHpAbovePct.pct) {
        const applied = adjustThermalStackForThickFat(
          enemies[idx],
          vals.burnIfHpAbovePct.burn + burnBonus,
          popups
        );
        enemies[idx].statuses.burn += applied;
        popups.push({
          id: nextEventId(),
          targetId: enemies[idx].uid,
          text: `🔥 苍穹+${applied}灼烧`,
          color: '#f59e0b',
        });
      }
      if (vals.doubleBurn && enemies[idx].statuses.burn > 0) {
        const rawAdded = enemies[idx].statuses.burn;
        const added = adjustThermalStackForThickFat(enemies[idx], rawAdded, popups);
        enemies[idx].statuses.burn += added;
        popups.push({
          id: nextEventId(),
          targetId: enemies[idx].uid,
          text: `灼烧+${added}`,
          color: '#fb923c',
        });
      }
      if (vals.frost) {
        enemies[idx] = applyFrostToEnemy(
          enemies[idx],
          vals.frost + frostBonus,
          popups,
          log
        );
      }
      if (vals.poison) {
        const bonus = !cardSludgeConsumed ? cardPoisonBonus : 0;
        applyPoisonStacks(enemies[idx], vals.poison, bonus);
        appliedPoisonThisTurn = true;
      }
      if (vals.bonusPoisonIfPoisoned && enemies[idx].statuses.poison > 0) {
        const bonus = !cardSludgeConsumed && !vals.poison ? cardPoisonBonus : 0;
        applyPoisonStacks(enemies[idx], vals.bonusPoisonIfPoisoned, bonus);
        appliedPoisonThisTurn = true;
      }
      if (vals.leechSeed) {
        const duration = vals.leechSeedTurns ?? 3;
        enemies[idx].statuses.leechSeed = Math.max(enemies[idx].statuses.leechSeed, vals.leechSeed);
        enemies[idx].statuses.leechSeedTurns = Math.max(
          enemies[idx].statuses.leechSeedTurns,
          duration
        );
        popups.push({
          id: nextEventId(),
          targetId: enemies[idx].uid,
          text: `🌱 寄生 ${enemies[idx].statuses.leechSeed} (${enemies[idx].statuses.leechSeedTurns}回合)`,
          color: '#4ade80',
        });
      }
      if (vals.sleepTurns) {
        enemies[idx].statuses.sleep = vals.sleepTurns;
        popups.push({
          id: nextEventId(),
          targetId: enemies[idx].uid,
          text: `💤 睡眠(${vals.sleepTurns})`,
          color: '#a78bfa',
        });
        log.push({
          id: nextEventId(),
          text: `💤 ${enemies[idx].name} 陷入「睡眠」（最多 ${vals.sleepTurns} 回合，受任何伤害惊醒）！`,
          tone: 'system',
        });
      }
      if (vals.weak) {
        enemies[idx].statuses.weak += vals.weak;
      }
      if (vals.vulnerable) {
        enemies[idx].statuses.vulnerable += vals.vulnerable;
      }
      if (vals.bonusVulnIfSubstitute && (playerStatuses.substitute ?? 0) > 0) {
        enemies[idx].statuses.vulnerable += vals.bonusVulnIfSubstitute;
        popups.push({
          id: nextEventId(),
          targetId: enemies[idx].uid,
          text: `👁️ 替身连携 +${vals.bonusVulnIfSubstitute} 易伤`,
          color: '#10b981',
        });
      }
      if (vals.paralyzeTurns) {
        enemies[idx].statuses.paralyze = Math.max(
          enemies[idx].statuses.paralyze ?? 0,
          vals.paralyzeTurns
        );
        popups.push({
          id: nextEventId(),
          targetId: enemies[idx].uid,
          text: `⚡ 麻痹(${enemies[idx].statuses.paralyze}回合)`,
          color: '#facc15',
        });
        log.push({
          id: nextEventId(),
          text: `⚡ ${enemies[idx].name} 陷入「麻痹」（${enemies[idx].statuses.paralyze} 回合，攻击 -20%，配合畏缩可跳过行动）！`,
          tone: 'system',
        });
      }
      if (vals.flinch || (vals.flinchIfBlessed && cardBlessingStacks > 0)) {
        applyFlinchToEnemy(enemies[idx], popups, log);
      }
      if (vals.burnTriggerTimes) {
        const burnStacks = enemies[idx].statuses.burn;
        if (burnStacks > 0) {
          hitEnemyUids.push(enemies[idx].uid);
          for (let t = 0; t < vals.burnTriggerTimes; t++) {
            if (enemies[idx].hp <= 0) break;
            const res = dealDamageToEnemy(enemies[idx], burnStacks, popups, log);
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

  // 噩梦降临：若当前处于「隐形」，立刻引爆全场所有异常状态 1 次（不消层数）！
  if (vals.detonateAllIfIntangible && (playerStatuses.intangible ?? 0) > 0) {
    const curseMult = Math.max(2, stage.intangibleEntryCurseDmgPerStack ?? 2);
    let detonatedAny = false;
    for (let i = 0; i < enemies.length; i++) {
      if (enemies[i].hp > 0) {
        const detRes = triggerStatusDetonationOnEnemy(
          enemies[i],
          { triggerDots: true, curseDmgPerStack: curseMult, clearCurse: false },
          popups,
          log,
          hitEnemyUids
        );
        enemies[i] = detRes.enemy;
        if (detRes.triggered) detonatedAny = true;
      }
    }
    if (detonatedAny) {
      log.push({
        id: nextEventId(),
        text: `🌑「${def.name}」在隐形回合触发共鸣：立刻引爆了全场所有灼烧、剧毒与诅咒！`,
        tone: 'damage',
      });
    }
  }

  // Mega 耿鬼特性：隐形回合内每次打出攻击牌额外回复 2 HP！
  if (
    def.cardType === 'attack' &&
    (stage.intangibleAttackHeal ?? 0) > 0 &&
    (playerStatuses.intangible ?? 0) > 0
  ) {
    const hRes = applyPlayerHeal(
      stage.intangibleAttackHeal!,
      nextHp,
      run.maxHp,
      playerBlock,
      enemies,
      stage,
      popups,
      log,
      hitEnemyUids
    );
    nextHp = hRes.hp;
    playerBlock = hRes.playerBlock;
    enemies = hRes.enemies;
  }

  // Consume Focus Energy after an attack card resolves
  if (resolvedDirectAttack && (playerStatuses.nextAttackBonusPct ?? 0) > 0) {
    playerStatuses.nextAttackBonusPct = 0;
  }

  // Consume PsyPower after an attack card resolves (unless Psycho Cut keepPsyPower!)
  if (resolvedDirectAttack && !vals.keepPsyPower && (playerStatuses.psyPower ?? 0) > 0) {
    playerStatuses.psyPower = 0;
  }

  // 幻象光线：若目标带有威压，攻击后获得额外念力！
  if (psyBeamTriggered && vals.bonusPsyPowerIfTargetSuppressed) {
    const gp = gainPsyPower(
      vals.bonusPsyPowerIfTargetSuppressed,
      playerStatuses,
      run.items,
      psyPowerGainedThisTurn,
      popups
    );
    psyPowerGainedThisTurn = gp.psyPowerGainedThisTurn;
  }

  // Consume Water Pressure after Hydro Cannon fires
  if (shouldConsumePressure) {
    playerStatuses.waterPressure = 0;
  }

  // 【逆转】结算：仅对带 reverse 关键词的卡牌生效（天邪鬼冷却充能制：4 / 3 / 2 / 2 回合冷却）
  if (vals.reverse) {
    const cdTurns = stage.contraryCooldownTurns ?? 0;
    const canTriggerContrary = cdTurns > 0 && contraryCooldown === 0;
    const triggerKingsRockDraw = () => {
      if (!reversalDrawTriggeredThisTurn && run.items.includes('kings_rock')) {
        reversalDrawTriggeredThisTurn = true;
        extraDrawFromReversal += 1;
        popups.push({
          id: nextEventId(),
          targetId: 'player',
          text: '👑 王者之证 +1牌',
          color: '#facc15',
        });
      }
    };

    if (vals.reverse.strengthLoss && vals.reverse.strengthLoss > 0) {
      if (canTriggerContrary) {
        reversalsUsedThisTurn += 1;
        contraryCooldown = cdTurns;
        const rawGain = vals.reverse.strengthLoss + (stage.reversalBonus ?? 0);
        const remainingCap = Math.max(0, MAX_REVERSED_STRENGTH - reversedStrengthGained);
        const actualGain = Math.min(rawGain, remainingCap);
        if (actualGain > 0) {
          playerStatuses.strength += actualGain;
          reversedStrengthGained += actualGain;
          popups.push({
            id: nextEventId(),
            targetId: 'player',
            text: `🔄 天邪鬼 +${actualGain} 力量`,
            color: '#10b981',
          });
          log.push({
            id: nextEventId(),
            text: `🔄【${stage.abilityName}】逆转生效：力量 +${actualGain}（本战累计 ${reversedStrengthGained}/${MAX_REVERSED_STRENGTH}，进入 ${cdTurns} 回合冷却）！`,
            tone: 'system',
          });
        } else {
          popups.push({
            id: nextEventId(),
            targetId: 'player',
            text: `🔄 逆转力量已满 (+${MAX_REVERSED_STRENGTH})`,
            color: '#10b981',
          });
          log.push({
            id: nextEventId(),
            text: `🔄【${stage.abilityName}】已抵消力量下降（单场逆转力量已达 +${MAX_REVERSED_STRENGTH} 上限，进入 ${cdTurns} 回合冷却）。`,
            tone: 'system',
          });
        }
        triggerKingsRockDraw();
      } else {
        playerStatuses.strength -= vals.reverse.strengthLoss;
        popups.push({
          id: nextEventId(),
          targetId: 'player',
          text: `⬇️ -${vals.reverse.strengthLoss} 力量`,
          color: '#f87171',
        });
        log.push({
          id: nextEventId(),
          text: `⬇️ 天邪鬼冷却中：「${def.name}」使你失去了 ${vals.reverse.strengthLoss} 点力量！`,
          tone: 'damage',
        });
      }
    }

    if (vals.reverse.nextTurnEnergyLoss && vals.reverse.nextTurnEnergyLoss > 0) {
      if (canTriggerContrary) {
        reversalsUsedThisTurn += 1;
        contraryCooldown = cdTurns;
        energyReversalUsedThisTurn = true;
        playerStatuses.nextTurnEnergy += vals.reverse.nextTurnEnergyLoss;
        popups.push({
          id: nextEventId(),
          targetId: 'player',
          text: `🔄 天邪鬼 下回合+${vals.reverse.nextTurnEnergyLoss}费`,
          color: '#10b981',
        });
        log.push({
          id: nextEventId(),
          text: `🔄【${stage.abilityName}】逆转生效：下回合能量 +${vals.reverse.nextTurnEnergyLoss}（进入 ${cdTurns} 回合冷却）！`,
          tone: 'system',
        });
        triggerKingsRockDraw();
      } else {
        playerStatuses.nextTurnEnergy -= vals.reverse.nextTurnEnergyLoss;
        popups.push({
          id: nextEventId(),
          targetId: 'player',
          text: `⬇️ 下回合-${vals.reverse.nextTurnEnergyLoss}费`,
          color: '#f87171',
        });
        log.push({
          id: nextEventId(),
          text: `⬇️ 天邪鬼冷却中：「${def.name}」使你下回合能量 -${vals.reverse.nextTurnEnergyLoss}！`,
          tone: 'damage',
        });
      }
    }
  }

  // Lifesteal heal (Giga Drain)
  if (vals.lifestealRatio && totalHpDealtForLifesteal > 0) {
    const rawDrain = Math.max(1, Math.round(totalHpDealtForLifesteal * vals.lifestealRatio));
    const drainAmt = applyBigRootBonus(rawDrain, run.items);
    const hRes = applyPlayerHeal(
      drainAmt,
      nextHp,
      run.maxHp,
      playerBlock,
      enemies,
      stage,
      popups,
      log,
      hitEnemyUids
    );
    nextHp = hRes.hp;
    playerBlock = hRes.playerBlock;
    enemies = hRes.enemies;
  }

  if (appliedPoisonThisTurn) {
    cardSludgeConsumed = true;
  }

  // 毒雾弥漫（重做）：每打出 3 张牌（不限类型），对所有存活敌人施加剧毒（吃黑泥，黑泥每回合限 1 次；不刷新排毒回合）
  if (!virtualCast && hadVenomMistBefore && playerStatuses.venomMist > 0) {
    venomMistCounter += 1;
    if (venomMistCounter >= 3) {
      venomMistCounter = 0;
      const mistSludgeBonus =
        run.items.includes('black_sludge') && !appliedPoisonThisTurn ? 1 : 0;
      let hitAnyMist = false;
      for (let i = 0; i < enemies.length; i++) {
        if (enemies[i].hp > 0) {
          hitAnyMist = true;
          applyPoisonStacks(enemies[i], playerStatuses.venomMist, mistSludgeBonus, '毒雾');
        }
      }
      if (hitAnyMist) {
        appliedPoisonThisTurn = true;
        log.push({
          id: nextEventId(),
          text: `☠️「毒雾弥漫」触发（每 3 牌）：对全场敌人施加了 ${playerStatuses.venomMist + mistSludgeBonus} 层「剧毒」！`,
          tone: 'burn',
        });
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

  const sitrusCheck = checkSitrusBerry(nextHp, run.maxHp, run.items, sitrusUsed, popups, log);
  nextHp = sitrusCheck.hp;
  sitrusUsed = sitrusCheck.sitrusUsed;

  // 7. Card draw, energy gain, Metronome & combo refund
  let cardsToDraw = (vals.draw ?? 0) + bonusDrawFromCursedTarget;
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

  // 虚拟施放（挥指/再来一次）不进弃牌堆/消耗堆；真实打出的牌重置恩赐后进入弃牌/消耗堆
  const cleanedPlayedCard: CardInstance = {
    ...card,
    blessingStacks: 0,
    blessedDiscountApplied: false,
  };
  if (!virtualCast) {
    if (def.exhaust || def.cardType === 'power') {
      const exRes = exhaustCardsWithHooks(
        [cleanedPlayedCard],
        exhaustPile,
        enemies,
        playerBlock,
        playerStatuses,
        stage,
        run.items,
        exhaustedThisTurn,
        true,
        popups,
        log,
        hitEnemyUids
      );
      playerBlock = exRes.playerBlock;
      enemies = exRes.enemies;
      exhaustedThisTurn = exRes.exhaustedThisTurn;
      extraDrawFromExhaust += exRes.bonusDraws;
    } else {
      discardPile.push(cleanedPlayedCard);
    }
  }

  // Activate Nether Gate power AFTER the power card itself finishes so it doesn't trigger on itself
  if (vals.netherGateDmg) {
    playerStatuses.netherGate = (playerStatuses.netherGate ?? 0) + vals.netherGateDmg;
    popups.push({
      id: nextEventId(),
      targetId: 'player',
      text: `🌀 冥界之门 +${vals.netherGateDmg}`,
      color: '#c084fc',
    });
  }

  cardsToDraw +=
    extraDrawFromExhaust +
    extraDrawFromPsy +
    extraDrawFromReversal +
    extraDrawFromBlessing +
    extraDrawFromHooh;

  // 菊子·耿鬼 / 骑拉帝纳【诅咒之躯】& 阿尔宙斯【神奇×妖怪石板】& Mega 超梦 Y【精神支配】：每打出 3 张牌塞入污染牌！
  for (let i = 0; i < enemies.length; i++) {
    if (
      enemies[i].hp > 0 &&
      (enemies[i].passive?.id === 'cursed_body' || enemies[i].arceusPlate === 'mind_spooky')
    ) {
      const nextCount = (enemies[i].passiveCounter ?? 0) + 1;
      if (nextCount >= 3) {
        enemies[i].passiveCounter = 0;
        discardPile.push(createStatusCardInstance('status_nightmare'));
        const label =
          enemies[i].arceusPlate === 'mind_spooky' ? '🔮 妖超石板 +1噩梦!' : '👻 诅咒之躯 +1噩梦!';
        popups.push({
          id: nextEventId(),
          targetId: enemies[i].uid,
          text: label,
          color: '#c084fc',
        });
        log.push({
          id: nextEventId(),
          text: `👻 ${enemies[i].name} 干扰了你的心智：往你的弃牌堆塞入了 1 张「👻 噩梦」！`,
          tone: 'damage',
        });
      } else {
        enemies[i].passiveCounter = nextCount;
      }
    } else if (enemies[i].hp > 0 && enemies[i].passive?.id === 'mind_control') {
      const nextCount = (enemies[i].passiveCounter ?? 0) + 1;
      if (nextCount >= 3) {
        enemies[i].passiveCounter = 0;
        const statusId = Math.random() < 0.5 ? 'status_nightmare' : 'status_static';
        const stDef = getCardDef(statusId);
        discardPile.push(createStatusCardInstance(statusId));
        popups.push({
          id: nextEventId(),
          targetId: enemies[i].uid,
          text: `🧬 精神支配 +1${stDef.name}!`,
          color: '#e879f9',
        });
        log.push({
          id: nextEventId(),
          text: `🧬 ${enemies[i].name} 发动【精神支配】：往你的弃牌堆塞入了 1 张「${stDef.name}」！`,
          tone: 'damage',
        });
      } else {
        enemies[i].passiveCounter = nextCount;
      }
    }
  }

  log.push({
    id: nextEventId(),
    text: `打出了「${def.name}${card.upgraded ? '+' : ''}」。`,
    tone: def.cardType === 'attack' ? 'damage' : 'block',
  });

  const newlyDefeated = enemies.filter(
    (e, i) => e.hp <= 0 && combat.enemies[i].hp > 0
  ).length;

  const playEraseCtx = { drawPile, hand, discardPile, erasedCards };
  const relayRes = maybeAdvanceTrainerRelay(
    enemies,
    combat.relayQueue,
    combat.relayDefeated,
    combat.relayTotal,
    combat.trainerName,
    run.ascension,
    stage,
    run.items,
    discardPile,
    popups,
    log,
    playEraseCtx
  );
  enemies = relayRes.enemies;
  drawPile = playEraseCtx.drawPile;
  hand = playEraseCtx.hand;
  discardPile = playEraseCtx.discardPile;
  erasedCards = playEraseCtx.erasedCards;

  const allDead = enemies.every((e) => e.hp <= 0) && relayRes.relayQueue.length === 0;
  const nextPhase: CombatState['phase'] = allDead ? 'victory' : 'player_turn';

  // 若卡牌附带占卜（且战斗尚未结束），进入交互式占卜选牌（延后抽牌直到占卜完成）
  if (!allDead && vals.scry && vals.scry > 0) {
    const scryRes = preparePendingScry(
      drawPile,
      discardPile,
      vals.scry,
      cardsToDraw,
      `${def.name}${card.upgraded ? '+' : ''}`,
      run.items
    );
    drawPile = scryRes.drawPile;
    discardPile = scryRes.discardPile;
    pendingScry = scryRes.pendingScry;
    if (!pendingScry && cardsToDraw > 0) {
      const drawn = drawCards(drawPile, discardPile, hand, cardsToDraw);
      drawPile = drawn.drawPile;
      discardPile = drawn.discardPile;
      hand = drawn.hand;
      applyOnDrawCardEffects(drawn.newlyDrawn, playerStatuses, run.items, popups, log);
    }
  } else if (cardsToDraw > 0 && !allDead) {
    const drawn = drawCards(drawPile, discardPile, hand, cardsToDraw);
    drawPile = drawn.drawPile;
    discardPile = drawn.discardPile;
    hand = drawn.hand;
    applyOnDrawCardEffects(drawn.newlyDrawn, playerStatuses, run.items, popups, log);
  }

  if (allDead) {
    nextHp = applyPostVictoryHeals(run, nextHp, log);
  }

  const nextLastPlayedCard =
    virtualCast || def.id === 'encore_card'
      ? prevLastPlayedCard
      : { defId: card.defId, upgraded: card.upgraded };

  let resultRun: RunState = {
    ...run,
    hp: nextHp,
    stats: {
      ...run.stats,
      cardsPlayed: run.stats.cardsPlayed + (virtualCast ? 0 : 1),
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
      erasedCards,
      selectedCardUid: null,
      playedFireThisTurn: wasFireAlreadyPlayed || def.element === 'fire',
      playedSkillThisTurn: wasSkillAlreadyPlayed || def.cardType === 'skill',
      appliedFrostThisTurn: nextAppliedFrostThisTurn,
      appliedPoisonThisTurn,
      venomMistCounter,
      exhaustedThisTurn,
      psyPowerGainedThisTurn,
      psychoCutDrawnThisTurn,
      absoluteDominionUsed,
      reversalsUsedThisTurn,
      contraryCooldown,
      reversedStrengthGained,
      energyReversalUsedThisTurn,
      reversalDrawTriggeredThisTurn,
      playedBlessedCardThisTurn,
      lastPlayedCardThisTurn: nextLastPlayedCard,
      sacredAshCharges,
      rainbowTriggeredThisTurn,
      cardsPlayedThisTurn: nextCardsPlayed,
      sitrusUsed,
      phase: nextPhase,
      log: log.slice(-20),
      popups: virtualCast ? [...combat.popups, ...popups] : popups,
      relayQueue: relayRes.relayQueue,
      relayDefeated: relayRes.relayDefeated,
      relayBanner: relayRes.relayBanner,
      lastAnimKey: combat.lastAnimKey + 1,
      playerAnim:
        def.cardType === 'attack' && !vals.delayedSolarBeamDmg && !vals.delayedPhantomDmg
          ? 'attack'
          : 'idle',
      hitEnemyUids: virtualCast ? [...combat.hitEnemyUids, ...hitEnemyUids] : hitEnemyUids,
      pendingSolarBeam,
      pendingPhantomStrike,
      pendingScry,
    },
  };

  // 挥指 / 命运挥指：纯全随机释放全技能池招式（支持幸运蛋 +4 攻击伤害与天恩加成）！
  if (!allDead && vals.metronomeCasts && vals.metronomeCasts > 0) {
    const totalCasts =
      vals.metronomeCasts +
      (cardBlessingStacks > 0 && vals.metronomeBonusCastIfBlessed
        ? vals.metronomeBonusCastIfBlessed
        : 0);
    const highRarity = Boolean(cardBlessingStacks > 0 && vals.metronomeHighRarityIfBlessed);
    const metroPool = getMetronomePoolCards(highRarity);
    if (metroPool.length > 0) {
      for (let c = 0; c < totalCasts; c++) {
        if (!resultRun.combat || resultRun.combat.phase !== 'player_turn') break;
        const pickedDef = metroPool[Math.floor(Math.random() * metroPool.length)];
        const vCard: CardInstance = {
          uid: nextUid('metro'),
          defId: pickedDef.id,
          upgraded: Boolean(vals.metronomeUpgraded),
        };
        resultRun = playCardInCombat(resultRun, vCard.uid, resolvedTargetUid, {
          card: vCard,
          sourceLabel: `${def.name}${card.upgraded ? '+' : ''}`,
          metronomeBonusDmg: resultRun.items.includes('lucky_egg') ? 3 : 0,
        });
      }
    }
  }

  // 再来一次：复制并施放本回合打出的上一张牌！
  if (!allDead && vals.encoreLastCard && prevLastPlayedCard && prevLastPlayedCard.defId !== 'encore_card') {
    const vCard: CardInstance = {
      uid: nextUid('encore'),
      defId: prevLastPlayedCard.defId,
      upgraded: prevLastPlayedCard.upgraded,
    };
    resultRun = playCardInCombat(resultRun, vCard.uid, resolvedTargetUid, {
      card: vCard,
      sourceLabel: `${def.name}${card.upgraded ? '+' : ''}`,
    });
  }

  return resultRun;
}

export function resolveScryInCombat(run: RunState, discardUids: string[]): RunState {
  const combat = run.combat;
  if (!combat || combat.phase !== 'player_turn' || !combat.pendingScry) return run;

  const stage = getPokemonStage(run.pokemonLineId, run.stageIndex);
  const scry = combat.pendingScry;
  const discardSet = new Set(discardUids);
  const discarded: CardInstance[] = [];
  const kept: CardInstance[] = [];

  for (const c of scry.cards) {
    if (discardSet.has(c.uid)) {
      discarded.push(c);
    } else {
      kept.push(c);
    }
  }

  // Push kept cards back onto top of drawPile so kept[0] is drawn first!
  let drawPile = [...combat.drawPile, ...[...kept].reverse()];
  let discardPile = [...combat.discardPile, ...discarded];
  let hand = [...combat.hand];
  let erasedCards = [...(combat.erasedCards ?? [])];
  let playerBlock = combat.playerBlock;
  const playerStatuses: StatusEffects = { ...combat.playerStatuses };
  let enemies = combat.enemies.map((e) => ({
    ...e,
    statuses: { ...e.statuses },
    moveCooldowns: { ...(e.moveCooldowns ?? {}) },
  }));
  const popups: FloatingPopup[] = [];
  const log = [...combat.log];
  const hitEnemyUids: string[] = [];

  if (discarded.length > 0) {
    if ((stage.scryDiscardBlock ?? 0) > 0) {
      const bGain = stage.scryDiscardBlock! * discarded.length;
      playerBlock += bGain;
      popups.push({
        id: nextEventId(),
        targetId: 'player',
        text: `🔮 +${bGain} 占卜盾`,
        color: '#e879f9',
      });
    }
    if ((playerStatuses.scryDiscardDmg ?? 0) > 0) {
      for (let d = 0; d < discarded.length; d++) {
        const aliveIndices = enemies
          .map((e, idx) => (e.hp > 0 ? idx : -1))
          .filter((idx) => idx !== -1);
        if (aliveIndices.length === 0) break;
        const pickIdx = aliveIndices[Math.floor(Math.random() * aliveIndices.length)];
        const res = dealDamageToEnemy(
          enemies[pickIdx],
          playerStatuses.scryDiscardDmg,
          popups,
          log,
          { popupLabel: `👁️ -${playerStatuses.scryDiscardDmg}`, color: '#e879f9' }
        );
        enemies[pickIdx] = res.enemy;
        hitEnemyUids.push(enemies[pickIdx].uid);
      }
    }
  }

  log.push({
    id: nextEventId(),
    text: `🔮「${scry.sourceLabel}」占卜完成：丢弃 ${discarded.length} 张，保留 ${kept.length} 张在牌堆顶。`,
    tone: 'system',
  });

  const newlyDefeated = enemies.filter(
    (e, i) => e.hp <= 0 && combat.enemies[i].hp > 0
  ).length;

  const scryEraseCtx = { drawPile, hand, discardPile, erasedCards };
  const relayRes = maybeAdvanceTrainerRelay(
    enemies,
    combat.relayQueue,
    combat.relayDefeated,
    combat.relayTotal,
    combat.trainerName,
    run.ascension,
    stage,
    run.items,
    discardPile,
    popups,
    log,
    scryEraseCtx
  );
  enemies = relayRes.enemies;
  drawPile = scryEraseCtx.drawPile;
  hand = scryEraseCtx.hand;
  discardPile = scryEraseCtx.discardPile;
  erasedCards = scryEraseCtx.erasedCards;

  const allDead = enemies.every((e) => e.hp <= 0) && relayRes.relayQueue.length === 0;
  let nextHp = run.hp;
  if (allDead) {
    nextHp = applyPostVictoryHeals(run, nextHp, log);
  } else if (scry.drawAfter > 0) {
    const drawn = drawCards(drawPile, discardPile, hand, scry.drawAfter);
    drawPile = drawn.drawPile;
    discardPile = drawn.discardPile;
    hand = drawn.hand;
    applyOnDrawCardEffects(drawn.newlyDrawn, playerStatuses, run.items, popups, log);
    if (scry.triggerMindReadAfterDraw) {
      const mr = applyMewtwoMindReadDiscard(enemies, hand, discardPile, popups, log);
      hand = mr.hand;
      discardPile = mr.discardPile;
    }
  }

  return {
    ...run,
    hp: nextHp,
    stats: {
      ...run.stats,
      enemiesDefeated: run.stats.enemiesDefeated + newlyDefeated,
      elitesDefeated: run.stats.elitesDefeated + (allDead && combat.isEliteFight ? 1 : 0),
    },
    combat: {
      ...combat,
      playerBlock,
      playerStatuses,
      enemies,
      drawPile,
      hand,
      discardPile,
      erasedCards,
      phase: allDead ? 'victory' : 'player_turn',
      pendingScry: null,
      log: log.slice(-20),
      popups,
      relayQueue: relayRes.relayQueue,
      relayDefeated: relayRes.relayDefeated,
      relayBanner: relayRes.relayBanner,
      lastAnimKey: combat.lastAnimKey + 1,
      hitEnemyUids,
    },
  };
}

export function endPlayerTurn(run: RunState): RunState {
  const combat = run.combat;
  if (!combat || combat.phase !== 'player_turn' || combat.pendingScry || combat.pendingRetain) {
    return run;
  }

  const stage = getPokemonStage(run.pokemonLineId, run.stageIndex);
  const retainLimit = (stage.retainLimit ?? 0) + (run.items.includes('baton_pass') ? 1 : 0);
  const eligibleUids = combat.hand
    .filter((c) => getCardDef(c.defId).cardType !== 'status')
    .map((c) => c.uid);

  if (retainLimit > 0 && eligibleUids.length > 0) {
    return {
      ...run,
      combat: {
        ...combat,
        selectedCardUid: null,
        pendingRetain: {
          maxCount: Math.min(retainLimit, eligibleUids.length),
          eligibleUids,
          grantsBlessing: stage.retainBlessingStacks ?? 0,
        },
      },
    };
  }

  return finalizeEndPlayerTurn(run, []);
}

export function resolveRetainAndEndTurn(run: RunState, retainedUids: string[]): RunState {
  const combat = run.combat;
  if (!combat || !combat.pendingRetain) return run;

  const eligibleSet = new Set(combat.pendingRetain.eligibleUids);
  const validUids = Array.from(new Set(retainedUids.filter((u) => eligibleSet.has(u)))).slice(
    0,
    combat.pendingRetain.maxCount
  );

  return finalizeEndPlayerTurn(
    {
      ...run,
      combat: {
        ...combat,
        pendingRetain: null,
      },
    },
    validUids
  );
}

function finalizeEndPlayerTurn(run: RunState, retainedUids: string[]): RunState {
  const combat = run.combat;
  if (!combat || combat.phase !== 'player_turn') return run;

  const stage = getPokemonStage(run.pokemonLineId, run.stageIndex);
  let nextHp = run.hp;
  let playerBlock = combat.playerBlock;
  let focusSashUsed = combat.focusSashUsed;
  let sitrusUsed = combat.sitrusUsed;
  let sacredAshCharges = combat.sacredAshCharges ?? 0;
  let playerWasHit = false;
  let pendingSolarBeam = combat.pendingSolarBeam;
  let pendingPhantomStrike = combat.pendingPhantomStrike ?? null;
  const playerStatuses: StatusEffects = { ...combat.playerStatuses };
  let enemies = combat.enemies.map((e) => ({
    ...e,
    statuses: { ...e.statuses },
    moveCooldowns: { ...(e.moveCooldowns ?? {}) },
  }));
  let discardPile = [...combat.discardPile];
  const exhaustPile = [...combat.exhaustPile];
  let drawPile = [...combat.drawPile];
  let erasedCards = [...(combat.erasedCards ?? [])];
  const log = [...combat.log];
  const popups: FloatingPopup[] = [];
  const hitEnemyUids: string[] = [];

  const retainSet = new Set(retainedUids);
  const retainedCards: CardInstance[] = [];
  const discardedHandCards: CardInstance[] = [];

  for (const hCard of combat.hand) {
    if (retainSet.has(hCard.uid) && getCardDef(hCard.defId).cardType !== 'status') {
      const blessedCard =
        (stage.retainBlessingStacks ?? 0) > 0
          ? applyBlessingToCard(hCard, stage.retainBlessingStacks!, stage, true)
          : hCard;
      retainedCards.push(blessedCard);
    } else {
      discardedHandCards.push(hCard);
    }
  }

  // Resolve Retain bonuses: Blessing, Lucky Egg heal (once/turn), Wish end-turn heal, Sacred Veil block + weak!
  if (retainedCards.length > 0) {
    const names = retainedCards.map((c) => getCardDef(c.defId).name).join('、');
    const grantsBless = (stage.retainBlessingStacks ?? 0) > 0;
    popups.push({
      id: nextEventId(),
      targetId: 'player',
      text: grantsBless
        ? `✨ 天恩保留 ${retainedCards.length}牌 (+${stage.retainBlessingStacks}恩赐)`
        : `🥢 接力保留 ${retainedCards.length}牌`,
      color: '#f472b6',
    });
    log.push({
      id: nextEventId(),
      text: grantsBless
        ? `✨【${stage.abilityName}】保留了「${names}」，各自获得 ${stage.retainBlessingStacks} 层「✨ 恩赐」！`
        : `🥢 保留了手牌「${names}」至下回合。`,
      tone: 'block',
    });

    if (grantsBless && run.items.includes('lucky_egg')) {
      const hRes = applyPlayerHeal(
        1,
        nextHp,
        run.maxHp,
        playerBlock,
        enemies,
        stage,
        popups,
        log,
        hitEnemyUids
      );
      nextHp = hRes.hp;
      playerBlock = hRes.playerBlock;
      enemies = hRes.enemies;
    }

    for (const rCard of retainedCards) {
      const rVals = getCardValues(rCard);
      if (rVals.retainEndTurnHeal) {
        const hRes = applyPlayerHeal(
          rVals.retainEndTurnHeal,
          nextHp,
          run.maxHp,
          playerBlock,
          enemies,
          stage,
          popups,
          log,
          hitEnemyUids
        );
        nextHp = hRes.hp;
        playerBlock = hRes.playerBlock;
        enemies = hRes.enemies;
        log.push({
          id: nextEventId(),
          text: `🌠 保留中的「许愿」发光，自动回复了 ${rVals.retainEndTurnHeal} 点生命！`,
          tone: 'heal',
        });
      }
      if ((playerStatuses.sacredVeilBlock ?? 0) > 0) {
        playerBlock += playerStatuses.sacredVeilBlock;
        popups.push({
          id: nextEventId(),
          targetId: 'player',
          text: `🌟 +${playerStatuses.sacredVeilBlock} 光幕盾`,
          color: '#f472b6',
        });
        const alive = enemies.filter((e) => e.hp > 0);
        if (alive.length > 0 && (playerStatuses.sacredVeilWeak ?? 0) > 0) {
          const target = alive[Math.floor(Math.random() * alive.length)];
          target.statuses.weak += playerStatuses.sacredVeilWeak;
        }
      }
    }
  }

  // Resolve end-of-turn hand effects on NON-retained cards (Frostbite damage, Nightmare ethereal exhaust)
  for (const hCard of discardedHandCards) {
    const hDef = getCardDef(hCard.defId);
    const hVals = getCardValues(hCard);

    if (hVals.endTurnSelfDamage && nextHp > 0) {
      let rem = hVals.endTurnSelfDamage;
      if (playerBlock > 0) {
        const abs = Math.min(playerBlock, rem);
        playerBlock -= abs;
        rem -= abs;
      }
      if (rem > 0) {
        nextHp -= rem;
        playerWasHit = true;
        popups.push({
          id: nextEventId(),
          targetId: 'player',
          text: `❄️ -${rem} 冻伤`,
          color: '#38bdf8',
        });
        log.push({
          id: nextEventId(),
          text: `❄️ 手牌中的「${hDef.name}」未清理，造成 ${rem} 点寒冻伤害！`,
          tone: 'damage',
        });
        const ashRes = trySacredAshRevive(
          nextHp,
          run.maxHp,
          sacredAshCharges,
          playerStatuses,
          enemies,
          run.items,
          popups,
          log,
          hitEnemyUids
        );
        if (ashRes.revived) {
          nextHp = ashRes.hp;
          sacredAshCharges = ashRes.sacredAshCharges;
        } else if (nextHp <= 0 && run.items.includes('focus_sash') && !focusSashUsed) {
          nextHp = 1;
          playerBlock += 12;
          focusSashUsed = true;
          log.push({
            id: nextEventId(),
            text: '气势披带发动！以 1 HP 撑住致命冻伤并获得 12 点格挡！',
            tone: 'heal',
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
          text: '❄️ 冻伤被格挡',
          color: '#60a5fa',
        });
      }
    }

    if (hDef.ethereal) {
      const exRes = exhaustCardsWithHooks(
        [hCard],
        exhaustPile,
        enemies,
        playerBlock,
        playerStatuses,
        stage,
        run.items,
        Boolean(combat.exhaustedThisTurn),
        false,
        popups,
        log,
        hitEnemyUids
      );
      playerBlock = exRes.playerBlock;
      enemies = exRes.enemies;
      log.push({
        id: nextEventId(),
        text: `👻 手牌中的「${hDef.name}」在回合结束时自动消耗了。`,
        tone: 'system',
      });
    } else {
      discardPile.push({ ...hCard, blessingStacks: 0, blessedDiscountApplied: false });
    }
  }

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
        exhaustPile,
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

  // Ingrain power heal + block at end of player turn
  if (playerStatuses.ingrain > 0) {
    const hRes = applyPlayerHeal(
      playerStatuses.ingrain,
      nextHp,
      run.maxHp,
      playerBlock + playerStatuses.ingrain,
      enemies,
      stage,
      popups,
      log,
      hitEnemyUids
    );
    nextHp = hRes.hp;
    playerBlock = hRes.playerBlock;
    enemies = hRes.enemies;
  }

  // Leftovers heal at end of player turn
  if (run.items.includes('leftovers')) {
    const hRes = applyPlayerHeal(
      2,
      nextHp,
      run.maxHp,
      playerBlock,
      enemies,
      stage,
      popups,
      log,
      hitEnemyUids
    );
    nextHp = hRes.hp;
    playerBlock = hRes.playerBlock;
    enemies = hRes.enemies;
  }

  // ===== Enemy Turn =====
  for (let i = 0; i < enemies.length; i++) {
    let enemy = enemies[i];
    if (enemy.hp <= 0) continue;

    // 阿尔宙斯【钢铁×翠绿石板】可保留最多 20 点未耗格挡！
    if (enemy.arceusPlate === 'iron_meadow') {
      enemy.block = Math.min(enemy.block, 20);
    } else {
      enemy.block = 0;
    }
    // 冠军青绿·水箭龟【激流装甲】/ 帝牙卢卡【钢龙时壁】/ 超梦【超能护幕/精神支配】：每回合开始自带基础格挡
    if (enemy.passive?.id === 'torrent_armor') {
      const blkAmt = enemy.defId === 'guardian_dialga' ? 5 : 10;
      enemy.block += blkAmt;
      popups.push({
        id: nextEventId(),
        targetId: enemy.uid,
        text: `${enemy.passive.icon} ${enemy.passive.name} +${blkAmt}`,
        color: '#38bdf8',
      });
    } else if (
      enemy.passive?.id === 'psychic_barrier' ||
      enemy.passive?.id === 'mind_control'
    ) {
      enemy.block += 12;
      popups.push({
        id: nextEventId(),
        targetId: enemy.uid,
        text: '🔮 念力护幕 +12',
        color: '#e879f9',
      });
    }
    const move = enemy.currentMove;

    // 1. Check Frozen / Sleep / Dominion Stun / Flinch Stun before enemy acts!
    let justThawedThisTurn = false;
    if ((enemy.statuses.dominionStun ?? 0) > 0) {
      enemy.statuses.dominionStun = Math.max(0, (enemy.statuses.dominionStun ?? 0) - 1);
      popups.push({
        id: nextEventId(),
        targetId: enemy.uid,
        text: '👑 绝对支配·跳过!',
        color: '#facc15',
      });
      log.push({
        id: nextEventId(),
        text: `👑 ${enemy.name} 受到「绝对支配」压制，跳过了本回合行动！`,
        tone: 'block',
      });
    } else if ((enemy.statuses.flinchStun ?? 0) > 0) {
      enemy.statuses.flinchStun = 0;
      popups.push({
        id: nextEventId(),
        targetId: enemy.uid,
        text: '🪽 畏缩·无法行动!',
        color: '#f472b6',
      });
      log.push({
        id: nextEventId(),
        text: `🪽 ${enemy.name} 陷入「麻痹 × 畏缩」，跳过了本回合行动！`,
        tone: 'block',
      });
    } else if (enemy.statuses.frozen > 0) {
      enemy.statuses.frozen = Math.max(0, enemy.statuses.frozen - 1);
      if (enemy.statuses.frozen === 0) {
        enemy.statuses.freezeImmune = 1;
        justThawedThisTurn = true;
      }
      popups.push({
        id: nextEventId(),
        targetId: enemy.uid,
        text: '❄️ 冰冻跳过!',
        color: '#38bdf8',
      });
      log.push({
        id: nextEventId(),
        text: `❄️ ${enemy.name} 处于冰冻状态，本回合无法行动！（已解冻，下回合获得抗寒免疫）`,
        tone: 'block',
      });
    } else if (enemy.statuses.sleep > 0) {
      enemy.statuses.sleep = Math.max(0, enemy.statuses.sleep - 1);
      popups.push({
        id: nextEventId(),
        targetId: enemy.uid,
        text: enemy.statuses.sleep > 0 ? `💤 熟睡(${enemy.statuses.sleep})` : '💤 醒来!',
        color: '#a78bfa',
      });
      log.push({
        id: nextEventId(),
        text: `💤 ${enemy.name} 正在熟睡，跳过了本回合行动！`,
        tone: 'system',
      });
    } else {
      // Normal enemy move execution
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
        // 混乱机制：敌人的下一次攻击改为打自己（50%伤害），不消耗隐形，不打断日光束！
        if ((enemy.statuses.confused ?? 0) > 0) {
          enemy.statuses.confused = Math.max(0, (enemy.statuses.confused ?? 0) - 1);
          const hits = getEffectiveEnemyHits(enemy, move);
          for (let h = 0; h < hits; h++) {
            if (enemy.hp <= 0) break;
            const baseAttack = computeEnemyIntentDamage(
              enemy,
              createEmptyStatuses(),
              move,
              run.ascension,
              enemies
            );
            const selfDmg = Math.max(1, Math.floor(baseAttack * 0.5));
            const selfRes = dealDamageToEnemy(enemy, selfDmg, popups, log, {
              isDirectAttack: true,
              popupLabel: `💫 自伤 -${selfDmg}`,
              color: '#facc15',
            });
            enemy = selfRes.enemy;
            hitEnemyUids.push(enemy.uid);
          }
          log.push({
            id: nextEventId(),
            text: `💫 ${enemy.name} 陷入混乱，招式打在了自己身上！`,
            tone: 'system',
          });
        } else {
          // 被敌人攻击直接打断日光束蓄力！（睡眠/冰冻/混乱跳过攻击则不会打断）
          if (pendingSolarBeam) {
            pendingSolarBeam = null;
            popups.push({
              id: nextEventId(),
              targetId: 'player',
              text: '💥 日光束被打断!',
              color: '#f87171',
            });
            log.push({
              id: nextEventId(),
              text: `💥 遭到 ${enemy.name} 攻击，日光束蓄力被打断取消了！`,
              tone: 'damage',
            });
          }
          const hits = getEffectiveEnemyHits(enemy, move);
          for (let h = 0; h < hits; h++) {
            if (nextHp <= 0 || enemy.hp <= 0) break;
            let dmg = computeEnemyIntentDamage(enemy, playerStatuses, move, run.ascension, enemies);

            // 替身抵挡：最多抵挡 12 点单段伤害（超出部分穿透至格挡/生命），受击触发翠绿王座！
            if ((playerStatuses.substitute ?? 0) > 0 && dmg > 0) {
              playerStatuses.substitute -= 1;
              const blocked = Math.min(dmg, SUBSTITUTE_DAMAGE_CAP);
              const spillover = dmg - blocked;
              popups.push({
                id: nextEventId(),
                targetId: 'player',
                text:
                  spillover > 0
                    ? `🧸 替身挡${blocked}/穿${spillover}`
                    : `🧸 替身挡下 ${blocked}! (剩${playerStatuses.substitute})`,
                color: '#10b981',
              });
              log.push({
                id: nextEventId(),
                text:
                  spillover > 0
                    ? `🧸「替身」抵挡了 ${blocked} 点伤害后破碎，剩余 ${spillover} 点伤害穿透！`
                    : `🧸「替身」完整抵挡了 ${enemy.name} 的这 1 段攻击（${blocked} 点）！`,
                tone: 'block',
              });

              if ((playerStatuses.emeraldThrone ?? 0) > 0) {
                let drainedAny = false;
                for (let t = 0; t < playerStatuses.emeraldThrone; t++) {
                  for (let j = 0; j < enemies.length; j++) {
                    const targetE = j === i ? enemy : enemies[j];
                    if (targetE.hp > 0 && targetE.statuses.leechSeed > 0) {
                      drainedAny = true;
                      const seedDrain = targetE.statuses.leechSeed;
                      const dRes = dealDamageToEnemy(targetE, seedDrain, popups, log, {
                        ignoreBlock: true,
                        popupLabel: `👑🌱 -${seedDrain}`,
                        color: '#10b981',
                      });
                      if (j === i) {
                        enemy = dRes.enemy;
                      } else {
                        enemies[j] = dRes.enemy;
                      }
                      hitEnemyUids.push(targetE.uid);
                      const healAmt = applyBigRootBonus(seedDrain, run.items);
                      const hRes = applyPlayerHeal(
                        healAmt,
                        nextHp,
                        run.maxHp,
                        playerBlock,
                        enemies,
                        stage,
                        popups,
                        log,
                        hitEnemyUids
                      );
                      nextHp = hRes.hp;
                      playerBlock = hRes.playerBlock;
                    }
                  }
                }
                if (drainedAny) {
                  log.push({
                    id: nextEventId(),
                    text: '👑「翠绿王座」发动：额外触发了全场「寄生种子」吸取！',
                    tone: 'heal',
                  });
                }
              }
              if (spillover <= 0) {
                continue;
              }
              dmg = spillover;
            }

            if ((playerStatuses.intangible ?? 0) > 0 && dmg > 1) {
              dmg = 1;
            }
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
                text: (playerStatuses.intangible ?? 0) > 0 ? `-1 (隐形)` : `-${remaining}`,
                color: '#ef4444',
              });

              // 同命：实际受到的每一段攻击生命伤害原数反弹给攻击者！
              if (playerStatuses.destinyBond && enemy.hp > 0) {
                const bondRes = dealDamageToEnemy(enemy, remaining, popups, log, {
                  ignoreBlock: true,
                  popupLabel: `💀 同命 -${remaining}`,
                  color: '#e879f9',
                });
                enemy = bondRes.enemy;
                hitEnemyUids.push(enemy.uid);
                log.push({
                  id: nextEventId(),
                  text: `💀「同命」生效！将 ${remaining} 点伤害原数反弹给了 ${enemy.name}！`,
                  tone: 'damage',
                });
              }

              const ashRes = trySacredAshRevive(
                nextHp,
                run.maxHp,
                sacredAshCharges,
                playerStatuses,
                enemies,
                run.items,
                popups,
                log,
                hitEnemyUids
              );
              if (ashRes.revived) {
                nextHp = ashRes.hp;
                sacredAshCharges = ashRes.sacredAshCharges;
              } else if (nextHp <= 0 && run.items.includes('focus_sash') && !focusSashUsed) {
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

            // Rocky Helmet + Mirror Coat (tempThorns) counter-damage!
            const counterDmg =
              (run.items.includes('rocky_helmet') ? 4 : 0) + playerStatuses.tempThorns;
            if (counterDmg > 0 && enemy.hp > 0) {
              const thornRes = dealDamageToEnemy(enemy, counterDmg, popups, log, {
                popupLabel: `-${counterDmg} 反弹`,
                color: '#38bdf8',
              });
              enemy = thornRes.enemy;
              hitEnemyUids.push(enemy.uid);
            }
          }
        }
      }

      if (move.applyWeak) {
        if ((playerStatuses.substitute ?? 0) > 0) {
          popups.push({
            id: nextEventId(),
            targetId: 'player',
            text: '🧸 替身挡下虚弱!',
            color: '#10b981',
          });
          log.push({
            id: nextEventId(),
            text: '🧸「替身」抵挡了敌方施加的「虚弱」！',
            tone: 'block',
          });
        } else if (run.items.includes('white_herb')) {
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
        if ((playerStatuses.substitute ?? 0) > 0) {
          popups.push({
            id: nextEventId(),
            targetId: 'player',
            text: '🧸 替身挡下易伤!',
            color: '#10b981',
          });
          log.push({
            id: nextEventId(),
            text: '🧸「替身」抵挡了敌方施加的「易伤」！',
            tone: 'block',
          });
        } else {
          playerStatuses.vulnerable += move.applyVulnerable;
        }
      }
      if (move.addStatusCard) {
        const statusDef = getCardDef(move.addStatusCard.cardId);
        for (let c = 0; c < move.addStatusCard.count; c++) {
          discardPile.push(createStatusCardInstance(move.addStatusCard.cardId));
        }
        popups.push({
          id: nextEventId(),
          targetId: 'player',
          text: `${statusDef.icon ?? '⚠️'} +${move.addStatusCard.count} ${statusDef.name}`,
          color: '#f59e0b',
        });
      }
      // 阿尔宙斯【制裁光砾·雷冰】同时塞入 1 张静电
      if (move.id === 'arc_judgment_zap_icicle') {
        discardPile.push(createStatusCardInstance('status_static'));
        popups.push({
          id: nextEventId(),
          targetId: 'player',
          text: '⚡ +1 静电',
          color: '#facc15',
        });
      }

      log.push({
        id: nextEventId(),
        text: `${enemy.name} 使用了「${move.name}」（${move.desc}）。`,
        tone: move.damage ? 'damage' : 'system',
      });

      // 阿尔宙斯：每 2 回合切换石板（第 1 回合石板常规招 -> 第 2 回合对应制裁光砾 -> 切换新石板！）
      if (enemy.defId === 'arceus_god' && enemy.arceusPlate) {
        const turnsLeft = enemy.arceusPlateTurnsLeft ?? 2;
        enemy.lastMoveId = move.id;
        enemy.turnsActed = (enemy.turnsActed ?? 0) + 1;

        if (turnsLeft > 1) {
          enemy.arceusPlateTurnsLeft = 1;
          enemy.currentMove = ARCEUS_PLATES[enemy.arceusPlate].judgmentMove;
        } else {
          const otherPlates = ARCEUS_PLATE_ORDER.filter((p) => p !== enemy.arceusPlate);
          const nextPlate = otherPlates[Math.floor(Math.random() * otherPlates.length)];
          const nextPlateDef = ARCEUS_PLATES[nextPlate];
          enemy.arceusPlate = nextPlate;
          enemy.arceusPlateTurnsLeft = 2;
          enemy.passiveCounter = 0;
          enemy.currentMove =
            nextPlateDef.regularMoves[
              Math.floor(Math.random() * nextPlateDef.regularMoves.length)
            ];
          popups.push({
            id: nextEventId(),
            targetId: enemy.uid,
            text: `${nextPlateDef.icon} 切换【${nextPlateDef.name}】!`,
            color: nextPlateDef.color,
          });
          log.push({
            id: nextEventId(),
            text: `✨ 阿尔宙斯切换石板 → ${nextPlateDef.icon}【${nextPlateDef.name}】（${nextPlateDef.passiveSummary}）！`,
            tone: 'system',
          });

          // 切换至【神奇×妖怪石板】：永久抹除 1 张非基础牌（单场最多 3 次防删光牌库）
          if (nextPlate === 'mind_spooky' && (enemy.arceusEraseCount ?? 0) < 3) {
            const erRes = applyMegaMewtwoYMemoryErase(
              drawPile,
              [],
              discardPile,
              erasedCards,
              popups,
              log,
              1,
              '阿尔宙斯 · 神奇×妖怪石板'
            );
            drawPile = erRes.drawPile;
            discardPile = erRes.discardPile;
            erasedCards = erRes.erasedCards;
            enemy.arceusEraseCount = (enemy.arceusEraseCount ?? 0) + 1;
          }
        }
      } else {
        // Constrained weighted random AI: decrement cooldowns, apply move cooldown & consecutive counter
        const nextCooldowns: Record<string, number> = {};
        for (const [mId, rem] of Object.entries(enemy.moveCooldowns ?? {})) {
          if (rem > 1) nextCooldowns[mId] = rem - 1;
        }
        if (move.cooldown && move.cooldown > 0) {
          nextCooldowns[move.id] = move.cooldown;
        }
        const nextConsecutive = enemy.lastMoveId === move.id ? (enemy.consecutiveCount ?? 0) + 1 : 1;
        const nextTurnsActed = (enemy.turnsActed ?? 0) + 1;

        const enemyMoves = getEnemyMoveList(enemy);
        const picked = pickNextEnemyMoveFromList(enemyMoves, {
          turnsActed: nextTurnsActed,
          lastMoveId: move.id,
          consecutiveCount: nextConsecutive,
          moveCooldowns: nextCooldowns,
        });
        enemy.moveCooldowns = nextCooldowns;
        enemy.lastMoveId = move.id;
        enemy.consecutiveCount = nextConsecutive;
        enemy.turnsActed = nextTurnsActed;
        enemy.moveIndex = picked.moveIndex;
        enemy.currentMove = picked.move;
      }
    }

    // 2. End-of-enemy-turn DOTs: Burn (decays -1), Poison (true dmg + escalates +1!), Leech Seed (drains!)
    if (enemy.hp > 0 && enemy.statuses.burn > 0) {
      const burnDmg = enemy.statuses.burn;
      const burnRes = dealDamageToEnemy(enemy, burnDmg, popups, log, {
        popupLabel: `🔥 -${burnDmg}`,
        color: '#fb923c',
      });
      enemy = burnRes.enemy;
      hitEnemyUids.push(enemy.uid);
      enemy.statuses.burn = Math.max(0, enemy.statuses.burn - 1);
      log.push({
        id: nextEventId(),
        text: `${enemy.name} 受到 ${burnDmg} 点灼烧伤害！`,
        tone: 'burn',
      });
    }

    if (enemy.hp > 0 && enemy.statuses.poison > 0) {
      const poisonDmg = enemy.statuses.poison;
      const poisonRes = dealDamageToEnemy(enemy, poisonDmg, popups, log, {
        ignoreBlock: true,
        popupLabel: `☠️ -${poisonDmg}`,
        color: '#c084fc',
      });
      enemy = poisonRes.enemy;
      hitEnemyUids.push(enemy.uid);
      if (enemy.hp > 0) {
        const remTurns = Math.max(0, (enemy.statuses.poisonTurns || 1) - 1);
        enemy.statuses.poisonTurns = remTurns;
        if (remTurns <= 0) {
          enemy.statuses.poison = 0;
          popups.push({
            id: nextEventId(),
            targetId: enemy.uid,
            text: '毒效消散',
            color: '#94a3b8',
          });
          log.push({
            id: nextEventId(),
            text: `${enemy.name} 受到 ${poisonDmg} 点剧毒真伤后，身上毒效消散了。`,
            tone: 'system',
          });
        } else {
          enemy.statuses.poison += 1;
          log.push({
            id: nextEventId(),
            text: `${enemy.name} 受到 ${poisonDmg} 点剧毒真伤（加深至 ${enemy.statuses.poison} 层，剩 ${remTurns} 回合）！`,
            tone: 'burn',
          });
        }
      }
    }

    if (enemy.hp > 0 && enemy.statuses.leechSeed > 0 && nextHp > 0) {
      const drain = enemy.statuses.leechSeed;
      const drainRes = dealDamageToEnemy(enemy, drain, popups, log, {
        ignoreBlock: true,
        popupLabel: `🌱 -${drain}`,
        color: '#4ade80',
      });
      enemy = drainRes.enemy;
      hitEnemyUids.push(enemy.uid);
      const healAmt = applyBigRootBonus(drain, run.items);
      const hRes = applyPlayerHeal(
        healAmt,
        nextHp,
        run.maxHp,
        playerBlock,
        enemies,
        stage,
        popups,
        log,
        hitEnemyUids
      );
      nextHp = hRes.hp;
      playerBlock = hRes.playerBlock;

      if (enemy.hp > 0) {
        const remSeedTurns = Math.max(0, (enemy.statuses.leechSeedTurns || 1) - 1);
        enemy.statuses.leechSeedTurns = remSeedTurns;
        if (remSeedTurns <= 0) {
          enemy.statuses.leechSeed = 0;
          log.push({
            id: nextEventId(),
            text: `${enemy.name} 身上的寄生种子枯萎消散了。`,
            tone: 'system',
          });
        }
      }
    }

    // 灭亡之歌倒计时结算（归零时无视格挡结算基础+诅咒×3，不消诅咒）
    if (enemy.hp > 0 && (enemy.statuses.perishCount ?? 0) > 0) {
      enemy.statuses.perishCount = Math.max(0, (enemy.statuses.perishCount ?? 0) - 1);
      if (enemy.statuses.perishCount === 0) {
        const perishDmg =
          (enemy.statuses.perishBaseDmg || 20) +
          (enemy.statuses.curse ?? 0) * (enemy.statuses.perishPerCurse || 3);
        const perishRes = dealDamageToEnemy(enemy, perishDmg, popups, log, {
          ignoreBlock: true,
          popupLabel: `🎵 灭亡 -${perishDmg}!`,
          color: '#e879f9',
        });
        enemy = perishRes.enemy;
        hitEnemyUids.push(enemy.uid);
        log.push({
          id: nextEventId(),
          text: `🎵 灭亡之歌倒计时归零！对 ${enemy.name} 造成了 ${perishDmg} 点终结真伤！`,
          tone: 'damage',
        });
      }
    }

    // 阿尔宙斯【钢铁 × 翠绿石板】：回合结束自动回复 12 HP！
    if (enemy.hp > 0 && enemy.arceusPlate === 'iron_meadow') {
      const regen = Math.min(12, enemy.maxHp - enemy.hp);
      if (regen > 0) {
        enemy.hp += regen;
        popups.push({
          id: nextEventId(),
          targetId: enemy.uid,
          text: `🌿 钢翠再生 +${regen}`,
          color: '#34d399',
        });
      }
    }

    if (enemy.statuses.weak > 0) enemy.statuses.weak -= 1;
    if (enemy.statuses.vulnerable > 0) enemy.statuses.vulnerable -= 1;
    if ((enemy.statuses.paralyze ?? 0) > 0) enemy.statuses.paralyze -= 1;
    enemy.statuses.flinch = 0;
    enemy.statuses.flinchStun = 0;
    enemy.statuses.suppression = 0;
    enemy.statuses.hitPenalty = 0;
    if (!justThawedThisTurn && (enemy.statuses.freezeImmune ?? 0) > 0) {
      enemy.statuses.freezeImmune = Math.max(0, (enemy.statuses.freezeImmune ?? 0) - 1);
    }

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
        exhaustPile,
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

  const endTurnEraseCtx = { drawPile, hand: [] as CardInstance[], discardPile, erasedCards };
  const relayRes = maybeAdvanceTrainerRelay(
    enemies,
    combat.relayQueue,
    combat.relayDefeated,
    combat.relayTotal,
    combat.trainerName,
    run.ascension,
    stage,
    run.items,
    discardPile,
    popups,
    log,
    endTurnEraseCtx
  );
  enemies = relayRes.enemies;
  drawPile = endTurnEraseCtx.drawPile;
  discardPile = endTurnEraseCtx.discardPile;
  erasedCards = endTurnEraseCtx.erasedCards;

  const allDead = enemies.every((e) => e.hp <= 0) && relayRes.relayQueue.length === 0;
  if (allDead) {
    nextHp = applyPostVictoryHeals(run, nextHp, log);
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
        exhaustPile,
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
  playerStatuses.tempThorns = 0;
  playerStatuses.nextAttackBonusPct = 0;
  playerStatuses.intangible = 0;
  playerStatuses.destinyBond = false;

  // 阿渡 · 快龙【多重鳞片】：每回合重置，本回合首次受伤减半！
  for (let i = 0; i < enemies.length; i++) {
    if (enemies[i].hp > 0 && enemies[i].passive?.id === 'multiscale') {
      enemies[i].multiscaleReady = true;
    }
  }

  // 延迟日光束自动发射（未被打断时！）
  let solarFired = false;
  if (pendingSolarBeam) {
    let targetIdx = enemies.findIndex(
      (e) => e.uid === pendingSolarBeam!.targetUid && e.hp > 0
    );
    if (targetIdx === -1) {
      targetIdx = enemies.findIndex((e) => e.hp > 0);
    }
    if (targetIdx !== -1) {
      let dmg =
        pendingSolarBeam.baseDamage +
        playerStatuses.strength +
        stage.allAttackFlatBonus +
        (run.items.includes('miracle_seed') ? 3 : 0) +
        (run.items.includes('life_orb') ? 3 : 0) +
        ((combat.isBossFight || combat.isEliteFight) && run.items.includes('expert_belt') ? 3 : 0);
      if (pendingSolarBeam.bonusPct && pendingSolarBeam.bonusPct > 0) {
        dmg = Math.floor(dmg * (1 + pendingSolarBeam.bonusPct / 100));
      }
      if (hasAliveNoGuard(enemies)) {
        dmg = Math.round(dmg * 1.2);
      }
      if (playerStatuses.weak > 0) dmg = Math.floor(dmg * 0.75);
      if (enemies[targetIdx].statuses.vulnerable > 0) dmg = Math.floor(dmg * 1.5);
      dmg = Math.max(0, dmg);

      const beamRes = dealDamageToEnemy(enemies[targetIdx], dmg, popups, log, {
        isDirectAttack: true,
        popupLabel: `☀️ -${dmg}!`,
        color: '#fde047',
      });
      enemies[targetIdx] = beamRes.enemy;
      hitEnemyUids.push(enemies[targetIdx].uid);
      solarFired = true;
      log.push({
        id: nextEventId(),
        text: `☀️「${pendingSolarBeam.cardName}」蓄力完成轰然爆发，对 ${enemies[targetIdx].name} 造成 ${dmg} 点毁灭伤害！`,
        tone: 'damage',
      });
    }
    pendingSolarBeam = null;

    // 若日光束直接击杀敌人，检查车轮换怪或直接胜利！
    const beamEraseCtx = { drawPile, hand: [] as CardInstance[], discardPile, erasedCards };
    const postBeamRelay = maybeAdvanceTrainerRelay(
      enemies,
      relayRes.relayQueue,
      relayRes.relayDefeated,
      combat.relayTotal,
      combat.trainerName,
      run.ascension,
      stage,
      run.items,
      discardPile,
      popups,
      log,
      beamEraseCtx
    );
    enemies = postBeamRelay.enemies;
    drawPile = beamEraseCtx.drawPile;
    discardPile = beamEraseCtx.discardPile;
    erasedCards = beamEraseCtx.erasedCards;
    relayRes.relayQueue = postBeamRelay.relayQueue;
    relayRes.relayDefeated = postBeamRelay.relayDefeated;
    if (postBeamRelay.relayBanner) {
      relayRes.relayBanner = postBeamRelay.relayBanner;
    }

    const beamClearedAll =
      enemies.every((e) => e.hp <= 0) && relayRes.relayQueue.length === 0;
    if (beamClearedAll) {
      nextHp = applyPostVictoryHeals(run, nextHp, log);
      return {
        ...run,
        hp: nextHp,
        stats: {
          ...run.stats,
          enemiesDefeated: run.stats.enemiesDefeated + newlyDefeated + 1,
          elitesDefeated: run.stats.elitesDefeated + (combat.isEliteFight ? 1 : 0),
        },
        combat: {
          ...combat,
          enemies,
          hand: [],
          discardPile,
          exhaustPile,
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
          playerAnim: 'attack',
          hitEnemyUids,
          pendingSolarBeam: null,
          pendingPhantomStrike: null,
        },
      };
    }
  }

  // 延迟潜灵奇袭自动发射（隐形状态不可被打断！）
  if (pendingPhantomStrike) {
    let targetIdx = enemies.findIndex(
      (e) => e.uid === pendingPhantomStrike!.targetUid && e.hp > 0
    );
    if (targetIdx === -1) {
      targetIdx = enemies.findIndex((e) => e.hp > 0);
    }
    if (targetIdx !== -1) {
      let dmg =
        pendingPhantomStrike.baseDamage +
        playerStatuses.strength +
        stage.allAttackFlatBonus +
        (run.items.includes('spell_tag') ? 2 : 0) +
        ((stage.cursedGhostBonus ?? 0) > 0 && (enemies[targetIdx].statuses.curse ?? 0) > 0
          ? stage.cursedGhostBonus!
          : 0) +
        (run.items.includes('life_orb') ? 3 : 0) +
        ((combat.isBossFight || combat.isEliteFight) && run.items.includes('expert_belt') ? 3 : 0);
      if (pendingPhantomStrike.bonusPct && pendingPhantomStrike.bonusPct > 0) {
        dmg = Math.floor(dmg * (1 + pendingPhantomStrike.bonusPct / 100));
      }
      if (hasAliveNoGuard(enemies)) {
        dmg = Math.round(dmg * 1.2);
      }
      if (playerStatuses.weak > 0) dmg = Math.floor(dmg * 0.75);
      if (enemies[targetIdx].statuses.vulnerable > 0) dmg = Math.floor(dmg * 1.5);
      dmg = Math.max(0, dmg);

      const phantomRes = dealDamageToEnemy(enemies[targetIdx], dmg, popups, log, {
        isDirectAttack: true,
        popupLabel: `👻 -${dmg}!`,
        color: '#c084fc',
      });
      enemies[targetIdx] = phantomRes.enemy;
      hitEnemyUids.push(enemies[targetIdx].uid);
      solarFired = true;
      log.push({
        id: nextEventId(),
        text: `👻「${pendingPhantomStrike.cardName}」从暗影中现身突袭，对 ${enemies[targetIdx].name} 造成 ${dmg} 点伤害！`,
        tone: 'damage',
      });
    }
    pendingPhantomStrike = null;

    const phantomEraseCtx = { drawPile, hand: [] as CardInstance[], discardPile, erasedCards };
    const postPhantomRelay = maybeAdvanceTrainerRelay(
      enemies,
      relayRes.relayQueue,
      relayRes.relayDefeated,
      combat.relayTotal,
      combat.trainerName,
      run.ascension,
      stage,
      run.items,
      discardPile,
      popups,
      log,
      phantomEraseCtx
    );
    enemies = postPhantomRelay.enemies;
    drawPile = phantomEraseCtx.drawPile;
    discardPile = phantomEraseCtx.discardPile;
    erasedCards = phantomEraseCtx.erasedCards;
    relayRes.relayQueue = postPhantomRelay.relayQueue;
    relayRes.relayDefeated = postPhantomRelay.relayDefeated;
    if (postPhantomRelay.relayBanner) {
      relayRes.relayBanner = postPhantomRelay.relayBanner;
    }

    const phantomClearedAll =
      enemies.every((e) => e.hp <= 0) && relayRes.relayQueue.length === 0;
    if (phantomClearedAll) {
      nextHp = applyPostVictoryHeals(run, nextHp, log);
      return {
        ...run,
        hp: nextHp,
        stats: {
          ...run.stats,
          enemiesDefeated: run.stats.enemiesDefeated + newlyDefeated + 1,
          elitesDefeated: run.stats.elitesDefeated + (combat.isEliteFight ? 1 : 0),
        },
        combat: {
          ...combat,
          enemies,
          hand: [],
          discardPile,
          exhaustPile,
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
          playerAnim: 'attack',
          hitEnemyUids,
          pendingSolarBeam: null,
          pendingPhantomStrike: null,
        },
      };
    }
  }

  // 护盾留存（杰尼龟线「激流」）+ 水君清泉祝福（每回合 +3 基础格挡）
  const suicuneTurnBlock =
    run.arceusMode && run.activeBeastBlessings?.includes('suicune') ? 3 : 0;
  const retainedBlock = Math.min(playerBlock, stage.blockRetainCap) + suicuneTurnBlock;
  if (retainedBlock > 0) {
    log.push({
      id: nextEventId(),
      text: `${stage.abilityName}生效，保留了 ${retainedBlock} 点格挡！`,
      tone: 'block',
    });
  }

  if (playerStatuses.waterPressurePerTurn > 0) {
    playerStatuses.waterPressure = Math.min(
      MAX_WATER_PRESSURE,
      playerStatuses.waterPressure + playerStatuses.waterPressurePerTurn
    );
  }

  if (playerStatuses.sunnyBurn > 0) {
    for (let i = 0; i < enemies.length; i++) {
      if (enemies[i].hp > 0) {
        const applied = adjustThermalStackForThickFat(
          enemies[i],
          playerStatuses.sunnyBurn,
          popups
        );
        enemies[i].statuses.burn += applied;
      }
    }
    log.push({
      id: nextEventId(),
      text: `大晴天照耀全场，敌人获得 ${playerStatuses.sunnyBurn} 层「灼烧」。`,
      tone: 'burn',
    });
  }

  const nextTurn = combat.turn + 1;
  const nextContraryCooldown = Math.max(0, (combat.contraryCooldown ?? 0) - 1);

  // 鬼斯-耿鬼线特性：固定第 1 回合及之后每 3 回合（1/4/7/10...）进入「隐形」回合并触发异常引爆！
  let extraEnergyFromReaper = 0;
  let extraDrawFromReaper = 0;
  if (
    (stage.intangibleEveryNTurns ?? 0) > 0 &&
    (nextTurn - 1) % stage.intangibleEveryNTurns! === 0
  ) {
    playerStatuses.intangible = (playerStatuses.intangible ?? 0) + 1;
    popups.push({
      id: nextEventId(),
      targetId: 'player',
      text: '👻 隐形回合降临!',
      color: '#c084fc',
    });

    if ((stage.intangibleEntryCurse ?? 0) > 0) {
      for (let i = 0; i < enemies.length; i++) {
        if (enemies[i].hp > 0) {
          applyCurseToEnemy(enemies[i], stage.intangibleEntryCurse!, run.items, popups);
        }
      }
    }

    let entryDetonated = false;
    if (
      stage.intangibleEntryDetonateDots ||
      (stage.intangibleEntryCurseDmgPerStack ?? 0) > 0
    ) {
      for (let i = 0; i < enemies.length; i++) {
        if (enemies[i].hp > 0) {
          const detRes = triggerStatusDetonationOnEnemy(
            enemies[i],
            {
              triggerDots: Boolean(stage.intangibleEntryDetonateDots),
              curseDmgPerStack: stage.intangibleEntryCurseDmgPerStack ?? 0,
              clearCurse: false,
            },
            popups,
            log,
            hitEnemyUids
          );
          enemies[i] = detRes.enemy;
          if (detRes.triggered) entryDetonated = true;
        }
      }
    }

    if (run.items.includes('reaper_cloth')) {
      extraEnergyFromReaper = 1;
      extraDrawFromReaper = 1;
      popups.push({
        id: nextEventId(),
        targetId: 'player',
        text: '🧥 灵界之布 +1牌 +1费',
        color: '#c084fc',
      });
    }

    log.push({
      id: nextEventId(),
      text: `👻 ${stage.name}【${stage.abilityName}】触发（第 ${nextTurn} 回合）：进入「隐形」回合${entryDetonated ? '，并自动引爆了全场异常状态' : ''}${extraEnergyFromReaper > 0 ? '，灵界之布 +1牌 +1费' : ''}！`,
      tone: entryDetonated ? 'damage' : 'block',
    });

    // 若隐形回合自动引爆击杀了敌人，立刻处理车轮换怪或胜利结算
    const detEraseCtx = { drawPile, hand: [] as CardInstance[], discardPile, erasedCards };
    const postDetRelay = maybeAdvanceTrainerRelay(
      enemies,
      relayRes.relayQueue,
      relayRes.relayDefeated,
      combat.relayTotal,
      combat.trainerName,
      run.ascension,
      stage,
      run.items,
      discardPile,
      popups,
      log,
      detEraseCtx
    );
    enemies = postDetRelay.enemies;
    drawPile = detEraseCtx.drawPile;
    discardPile = detEraseCtx.discardPile;
    erasedCards = detEraseCtx.erasedCards;
    relayRes.relayQueue = postDetRelay.relayQueue;
    relayRes.relayDefeated = postDetRelay.relayDefeated;
    if (postDetRelay.relayBanner) {
      relayRes.relayBanner = postDetRelay.relayBanner;
    }

    const detClearedAll =
      enemies.every((e) => e.hp <= 0) && relayRes.relayQueue.length === 0;
    if (detClearedAll) {
      nextHp = applyPostVictoryHeals(run, nextHp, log);
      return {
        ...run,
        hp: nextHp,
        stats: {
          ...run.stats,
          enemiesDefeated: run.stats.enemiesDefeated + newlyDefeated + 1,
          elitesDefeated: run.stats.elitesDefeated + (combat.isEliteFight ? 1 : 0),
        },
        combat: {
          ...combat,
          enemies,
          hand: [],
          discardPile,
          exhaustPile,
          erasedCards,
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
          playerAnim: 'attack',
          hitEnemyUids,
          pendingSolarBeam: null,
          pendingPhantomStrike: null,
        },
      };
    }
  }

  // 念力回合末结算：保留至多 retainPsyPowerCap 层（超能过载保留 2 层），其余清空
  const retainPsyCap = playerStatuses.retainPsyPowerCap ?? 0;
  playerStatuses.psyPower = Math.min(playerStatuses.psyPower ?? 0, retainPsyCap);

  let nextPsyPowerGainedThisTurn = false;
  if ((stage.turnStartPsyPower ?? 0) > 0) {
    const gp = gainPsyPower(
      stage.turnStartPsyPower!,
      playerStatuses,
      run.items,
      nextPsyPowerGainedThisTurn,
      popups
    );
    nextPsyPowerGainedThisTurn = gp.psyPowerGainedThisTurn;
  }

  if (run.items.includes('mind_plate')) {
    for (let i = 0; i < enemies.length; i++) {
      if (enemies[i].hp > 0) {
        applySuppressionToEnemy(enemies[i], 2, stage, popups);
      }
    }
  }

  const nextEnergy = Math.max(
    0,
    combat.maxEnergy + playerStatuses.nextTurnEnergy + extraEnergyFromReaper
  );
  playerStatuses.nextTurnEnergy = 0;

  const drawCount =
    5 + playerStatuses.tailwindDraw + (stage.turnStartExtraDraw ?? 0) + extraDrawFromReaper;
  let nextDrawPile = drawPile;
  let nextDiscardPile = discardPile;
  let nextHand: CardInstance[] = [...retainedCards];
  let nextPendingScry: CombatState['pendingScry'] = null;

  if ((playerStatuses.autoScryPerTurn ?? 0) > 0) {
    const scryRes = preparePendingScry(
      nextDrawPile,
      nextDiscardPile,
      playerStatuses.autoScryPerTurn,
      drawCount,
      '全知视界',
      run.items,
      true
    );
    nextDrawPile = scryRes.drawPile;
    nextDiscardPile = scryRes.discardPile;
    nextPendingScry = scryRes.pendingScry;
    if (!nextPendingScry) {
      const drawn = drawCards(nextDrawPile, nextDiscardPile, retainedCards, drawCount);
      nextDrawPile = drawn.drawPile;
      nextDiscardPile = drawn.discardPile;
      nextHand = drawn.hand;
      applyOnDrawCardEffects(drawn.newlyDrawn, playerStatuses, run.items, popups, log);
      const mr = applyMewtwoMindReadDiscard(enemies, nextHand, nextDiscardPile, popups, log);
      nextHand = mr.hand;
      nextDiscardPile = mr.discardPile;
    }
  } else {
    const drawn = drawCards(nextDrawPile, nextDiscardPile, retainedCards, drawCount);
    nextDrawPile = drawn.drawPile;
    nextDiscardPile = drawn.discardPile;
    nextHand = drawn.hand;
    applyOnDrawCardEffects(drawn.newlyDrawn, playerStatuses, run.items, popups, log);
    const mr = applyMewtwoMindReadDiscard(enemies, nextHand, nextDiscardPile, popups, log);
    nextHand = mr.hand;
    nextDiscardPile = mr.discardPile;
  }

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
      turn: nextTurn,
      energy: nextEnergy,
      playerBlock: retainedBlock,
      playerStatuses,
      enemies,
      drawPile: nextDrawPile,
      hand: nextHand,
      discardPile: nextDiscardPile,
      exhaustPile,
      erasedCards,
      selectedCardUid: null,
      playedFireThisTurn: false,
      playedSkillThisTurn: false,
      appliedFrostThisTurn: false,
      appliedPoisonThisTurn: false,
      exhaustedThisTurn: false,
      psyPowerGainedThisTurn: nextPsyPowerGainedThisTurn,
      psychoCutDrawnThisTurn: false,
      reversalsUsedThisTurn: 0,
      contraryCooldown: nextContraryCooldown,
      energyReversalUsedThisTurn: false,
      reversalDrawTriggeredThisTurn: false,
      playedBlessedCardThisTurn: false,
      lastPlayedCardThisTurn: null,
      sacredAshCharges,
      rainbowTriggeredThisTurn: false,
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
      playerAnim: solarFired ? 'attack' : playerWasHit ? 'hit' : 'idle',
      hitEnemyUids,
      pendingSolarBeam: null,
      pendingPhantomStrike: null,
      pendingScry: nextPendingScry,
      pendingRetain: null,
    },
  };
}
