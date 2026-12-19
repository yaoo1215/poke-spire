import React, { useEffect, useState } from 'react';
import { ArrowRight, Crown, Shield, Sparkles, Swords } from 'lucide-react';
import { getCardDef } from '../data/cards';
import { ARCEUS_PLATES } from '../data/enemies';
import { BEAST_BLESSING_INFO } from '../data/events';
import { getPokemonStage } from '../data/pokemon';
import {
  computeCardDamage,
  computeEnemyIntentDamage,
  getCardCost,
  getCardValues,
  getEffectiveEnemyHits,
  getFrostThreshold,
  isBlazeActive,
} from '../engine/combatEngine';
import { CardInstance, EnemyInstance, RunState } from '../types/game';
import { CardView } from './CardView';
import { DeckModal } from './DeckModal';
import { PokemonSprite } from './PokemonSprite';

interface CombatScreenProps {
  run: RunState;
  onPlayCard: (cardUid: string, targetEnemyUid?: string) => void;
  onResolveScry: (discardUids: string[]) => void;
  onResolveRetain: (retainedUids: string[]) => void;
  onEndTurn: () => void;
  onClaimVictory: () => void;
}

export const CombatScreen: React.FC<CombatScreenProps> = ({
  run,
  onPlayCard,
  onResolveScry,
  onResolveRetain,
  onEndTurn,
  onClaimVictory,
}) => {
  const combat = run.combat!;
  const stage = getPokemonStage(run.pokemonLineId, run.stageIndex);
  const [selectedUid, setSelectedUid] = useState<string | null>(null);
  const [pileView, setPileView] = useState<'draw' | 'discard' | 'exhaust' | 'erased' | null>(null);
  const [scryDiscardUids, setScryDiscardUids] = useState<string[]>([]);
  const [retainSelectedUids, setRetainSelectedUids] = useState<string[]>([]);

  useEffect(() => {
    setScryDiscardUids([]);
  }, [combat.pendingScry]);

  useEffect(() => {
    setRetainSelectedUids([]);
  }, [combat.pendingRetain]);

  const aliveEnemies = combat.enemies.filter((e) => e.hp > 0);
  const selectedCard = combat.hand.find((c) => c.uid === selectedUid) ?? null;

  useEffect(() => {
    setSelectedUid(null);
  }, [combat.turn, combat.hand.length]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.key.toLowerCase() === 'e' &&
        combat.phase === 'player_turn' &&
        !pileView &&
        !combat.pendingScry &&
        !combat.pendingRetain
      ) {
        onEndTurn();
      }
      if (e.key === 'Escape') {
        setSelectedUid(null);
        setPileView(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [combat.phase, combat.pendingScry, combat.pendingRetain, onEndTurn, pileView]);

  const handleCardClick = (card: CardInstance) => {
    if (combat.phase !== 'player_turn') return;
    const def = getCardDef(card.defId);
    if (def.unplayable) return;
    if (combat.energy < getCardCost(card, combat)) return;

    if (def.target !== 'enemy' || aliveEnemies.length <= 1) {
      onPlayCard(card.uid, aliveEnemies[0]?.uid);
      setSelectedUid(null);
      return;
    }

    if (selectedUid === card.uid) {
      onPlayCard(card.uid, aliveEnemies[0]?.uid);
      setSelectedUid(null);
    } else {
      setSelectedUid(card.uid);
    }
  };

  const handleEnemyClick = (enemy: EnemyInstance) => {
    if (combat.phase !== 'player_turn' || enemy.hp <= 0) return;
    if (!selectedCard) return;
    onPlayCard(selectedCard.uid, enemy.uid);
    setSelectedUid(null);
  };

  const renderIntent = (enemy: EnemyInstance) => {
    if ((enemy.statuses.dominionStun ?? 0) > 0) {
      return (
        <div
          className="intent-pill"
          style={{ borderColor: 'rgba(250, 204, 21, 0.75)', color: '#fef08a' }}
          title="绝对支配压制：跳过本回合行动"
        >
          <span>👑 绝对支配 · 无法行动</span>
        </div>
      );
    }
    if (enemy.statuses.frozen > 0) {
      return (
        <div className="intent-pill defend" title="冰冻状态：下回合跳过行动，受击不解冻">
          <span>❄️ 已冰冻 · 无法行动</span>
        </div>
      );
    }
    if (enemy.statuses.sleep > 0) {
      return (
        <div
          className="intent-pill"
          style={{ borderColor: 'rgba(167, 139, 250, 0.7)', color: '#ddd6fe' }}
          title="睡眠状态：不受到伤害则持续跳过行动，受任何伤害立刻惊醒"
        >
          <span>💤 熟睡 ({enemy.statuses.sleep}回合)</span>
        </div>
      );
    }

    const move = enemy.currentMove;
    const isAttack = Boolean(move.damage);
    const dmg = computeEnemyIntentDamage(
      enemy,
      combat.playerStatuses,
      move,
      run.ascension,
      combat.enemies
    );
    const hits = getEffectiveEnemyHits(enemy, move);
    const statusSuffix = move.addStatusCard
      ? ` · +${move.addStatusCard.count}${getCardDef(move.addStatusCard.cardId).name}`
      : '';

    const pillClass = isAttack
      ? 'attack'
      : move.block && !move.strength && !move.heal && !move.thorns
        ? 'defend'
        : 'buff';

    return (
      <div className={`intent-pill ${pillClass}`} title={`${move.name}：${move.desc}`}>
        {isAttack ? (
          <>
            <Swords size={12} />
            <span>
              {move.name} · {hits > 1 ? `${dmg}×${hits}` : dmg}
              {statusSuffix}
            </span>
          </>
        ) : move.block && !move.strength && !move.heal && !move.thorns ? (
          <>
            <Shield size={12} />
            <span>
              {move.name} · +{move.block}盾{statusSuffix}
            </span>
          </>
        ) : (
          <>
            <Sparkles size={12} />
            <span>
              {move.name}
              {move.heal ? ` · +${move.heal}血` : ''}
              {move.strength ? ` · +${move.strength}力` : ''}
              {move.block ? ` · +${move.block}盾` : ''}
              {move.thorns ? ` · +${move.thorns}反伤` : ''}
              {statusSuffix}
            </span>
          </>
        )}
      </div>
    );
  };

  const renderPassiveBadge = (enemy: EnemyInstance) => {
    if (!enemy.passive) return null;
    let liveSuffix = '';
    if (enemy.passive.id === 'cursed_body') {
      liveSuffix = ` ${enemy.passiveCounter ?? 0}/3`;
    } else if (enemy.passive.id === 'multiscale') {
      liveSuffix = enemy.multiscaleReady ? ' · 生效中' : ' · 已破除';
    } else if (enemy.passive.id === 'shell_armor') {
      liveSuffix = ' · 限伤18';
    } else if (enemy.passive.id === 'no_guard') {
      liveSuffix = ' · 攻+20%';
    } else if (enemy.passive.id === 'torrent_armor') {
      liveSuffix = enemy.defId === 'guardian_dialga' ? ' · +5盾/回合' : ' · +10盾/回合';
    } else if (enemy.passive.id === 'thick_fat') {
      liveSuffix = ' · 烧/霜减半';
    } else if (enemy.passive.id === 'psychic_barrier') {
      liveSuffix = enemy.isMirror ? ' · +12盾/回合' : ' · +12盾 · 读心弃牌';
    } else if (enemy.passive.id === 'mind_control') {
      liveSuffix = ` ${enemy.passiveCounter ?? 0}/3 · 读心/抹除`;
    } else if (enemy.passive.id === 'arceus_multitype' && enemy.arceusPlate) {
      const plate = ARCEUS_PLATES[enemy.arceusPlate];
      const phaseHint =
        (enemy.arceusPlateTurnsLeft ?? 2) <= 1 ? ' · 下回合切换' : ' · 下回合制裁光砾';
      const extraInfo =
        enemy.arceusPlate === 'mind_spooky' ? ` · 噩梦 ${enemy.passiveCounter ?? 0}/3` : '';
      return (
        <div
          className="boss-passive-badge"
          style={{
            borderColor: `${plate.color}bb`,
            color: plate.color,
            background: 'rgba(15, 23, 42, 0.9)',
          }}
          title={`【${plate.name}】${plate.passiveSummary}`}
        >
          <span>{plate.icon}</span>
          <span>
            【{plate.name}】{extraInfo}
            {phaseHint}
          </span>
        </div>
      );
    }

    const inactive = enemy.passive.id === 'multiscale' && !enemy.multiscaleReady;

    return (
      <div
        className={`boss-passive-badge ${inactive ? 'inactive' : ''}`}
        title={`【${enemy.passive.name}】${enemy.passive.desc}`}
      >
        <span>{enemy.passive.icon}</span>
        <span>
          【{enemy.passive.name}】{liveSuffix}
        </span>
      </div>
    );
  };

  const playerPopups = combat.popups.filter((p) => p.targetId === 'player');
  const hpPct = Math.max(0, Math.min(100, (run.hp / run.maxHp) * 100));
  const latestLog = combat.log[combat.log.length - 1];

  const playerAnimClass =
    combat.playerAnim === 'attack'
      ? 'anim-lunge-right'
      : combat.playerAnim === 'hit'
        ? 'anim-hit-shake'
        : '';

  return (
    <main className="combat-screen">
      {/* ===== Trainer Relay Header (Elite Four / Champion / Red) ===== */}
      {combat.trainerName && (
        <div className="trainer-relay-bar">
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontWeight: 800 }}>
            <Crown size={15} color="#fbbf24" />
            <span>
              {combat.trainerTitle} · {combat.trainerName}
            </span>
          </div>
          <div className="pokeball-roster" title="对手剩余精灵球数量">
            {Array.from({ length: combat.relayTotal }).map((_, idx) => {
              const isDefeated = idx < combat.relayDefeated;
              const isCurrent = idx === combat.relayDefeated && combat.phase !== 'victory';
              return (
                <span
                  key={idx}
                  className={`pokeball-dot ${isDefeated ? 'fainted' : isCurrent ? 'active' : 'waiting'}`}
                />
              );
            })}
            <span style={{ fontSize: 12, color: '#cbd5e1', marginLeft: 4 }}>
              {Math.min(combat.relayDefeated + 1, combat.relayTotal)}/{combat.relayTotal}
            </span>
          </div>
        </div>
      )}

      {/* ===== Battle Arena ===== */}
      <section className="arena">
        <div className="turn-banner">
          <span>第 {combat.turn} 回合</span>
          {combat.cardsPlayedThisTurn > 0 && (
            <>
              <span>·</span>
              <span style={{ color: '#fde047' }}>已出 {combat.cardsPlayedThisTurn} 牌</span>
            </>
          )}
          <span>·</span>
          <span>
            {selectedCard
              ? `点选敌人打出「${getCardDef(selectedCard.defId).name}」`
              : combat.relayBanner && combat.phase !== 'victory'
                ? combat.relayBanner
                : combat.phase === 'victory'
                  ? '战斗胜利！'
                  : '点击手牌出招'}
          </span>
        </div>

        {/* Player Side */}
        <div className="combatant-card">
          <div
            key={`player-${combat.lastAnimKey}`}
            className={`sprite-stage player ${playerAnimClass}`}
          >
            <div className="popup-stack">
              {playerPopups.map((p) => (
                <span key={p.id} className="popup-tag" style={{ color: p.color }}>
                  {p.text}
                </span>
              ))}
            </div>
            <div className="sprite-shadow" />
            <PokemonSprite
              dexId={stage.dexId}
              name={stage.name}
              size={136}
              isTerastal={stage.isTerastal}
              terastalType={stage.terastalType}
            />
          </div>

          <div className="hp-bar-wrap">
            <div className="hp-bar-header">
              <span>{stage.name}</span>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                {combat.playerBlock > 0 && (
                  <span className="block-badge">
                    <Shield size={11} /> {combat.playerBlock}
                  </span>
                )}
                <span>
                  {run.hp}/{run.maxHp}
                </span>
              </span>
            </div>
            <div className="hp-track">
              <div
                className={`hp-fill player ${isBlazeActive(run) ? 'low' : ''}`}
                style={{ width: `${hpPct}%` }}
              />
            </div>
          </div>

          <div className="status-row">
            {isBlazeActive(run) && <span className="status-chip burn">🔥 猛火</span>}
            {stage.blockRetainCap > 0 && (
              <span className="status-chip frost">
                🛡️ 留盾{stage.blockRetainCap >= 999 ? '全额' : stage.blockRetainCap}
              </span>
            )}
            {combat.playerStatuses.waterPressure > 0 && (
              <span className="status-chip frost">
                💧 水压 {combat.playerStatuses.waterPressure}/5
              </span>
            )}
            {(combat.sacredAshCharges ?? 0) > 0 && (
              <span
                className="status-chip burn"
                title="受到致命伤害时以 35%（圣灰道具 60%）生命复活、清空虚弱/易伤并对全场施加灼烧"
              >
                🔥 圣灰涅槃 ×{combat.sacredAshCharges}
              </span>
            )}
            {(combat.playerStatuses.rainbowWingsDmg ?? 0) > 0 && (
              <span
                className="status-chip sunny"
                title="每当实际回复生命时，对所有敌人造成圣火伤害并施加灼烧"
              >
                🌈 虹色之翼 {combat.playerStatuses.rainbowWingsDmg}伤/
                {combat.playerStatuses.rainbowWingsBurn}烧
              </span>
            )}
            {combat.pendingSolarBeam && (
              <span
                className="status-chip sunny"
                title="下回合开始自动发射！期间若遭到敌人攻击将被打断取消"
              >
                ☀️ 日光束蓄力 ({combat.pendingSolarBeam.baseDamage})
              </span>
            )}
            {(stage.intangibleEveryNTurns ?? 0) > 0 &&
              (combat.playerStatuses.intangible ?? 0) <= 0 && (
                <span
                  className="status-chip weak"
                  title={`固定第 1 回合及之后每 ${stage.intangibleEveryNTurns} 回合进入「隐形」回合并触发异常引爆`}
                >
                  👻 距下次隐形{' '}
                  {stage.intangibleEveryNTurns! -
                    ((combat.turn - 1) % stage.intangibleEveryNTurns!)}{' '}
                  回合
                </span>
              )}
            {combat.pendingPhantomStrike && (
              <span
                className="status-chip poison"
                title="下回合开始自动发动潜灵奇袭（隐形状态，不会被打断）"
              >
                👻 潜灵奇袭 ({combat.pendingPhantomStrike.baseDamage})
              </span>
            )}
            {(combat.playerStatuses.intangible ?? 0) > 0 && (
              <span
                className="status-chip sleep"
                title="本敌人回合每段攻击伤害降为 1；隐形回合内异常增伤与引爆效果激活"
              >
                👻 隐形
                {(stage.intangibleStatusDmgBonusPct ?? 0) > 0
                  ? ` (+${stage.intangibleStatusDmgBonusPct}%异常伤)`
                  : ''}
              </span>
            )}
            {combat.playerStatuses.destinyBond && (
              <span className="status-chip vulnerable" title="本敌人回合实际损失的生命值将原数反弹给攻击者">
                💀 同命
              </span>
            )}
            {(combat.playerStatuses.psyPower ?? 0) > 0 && (
              <span
                className="status-chip poison"
                title={`每层念力使下张攻击牌伤害 +${3 + (combat.playerStatuses.psyPowerPerStackBonus ?? 0)}`}
              >
                🔮 念力 {combat.playerStatuses.psyPower} (+
                {combat.playerStatuses.psyPower *
                  (3 + (combat.playerStatuses.psyPowerPerStackBonus ?? 0))}
                伤)
              </span>
            )}
            {(combat.playerStatuses.autoScryPerTurn ?? 0) > 0 && (
              <span className="status-chip sleep">
                👁️ 全知 占卜{combat.playerStatuses.autoScryPerTurn}/伤
                {combat.playerStatuses.scryDiscardDmg}
              </span>
            )}
            {(combat.playerStatuses.psyPowerPerStackBonus ?? 0) > 0 && (
              <span className="status-chip sunny">
                ⚡ 超能过载 (+{3 + combat.playerStatuses.psyPowerPerStackBonus}/层)
              </span>
            )}
            {(combat.playerStatuses.netherGate ?? 0) > 0 && (
              <span className="status-chip poison" title="每消耗 1 张牌对随机敌人造成伤害">
                🌀 冥界 +{combat.playerStatuses.netherGate}
              </span>
            )}
            {combat.playerStatuses.nextTurnEnergy > 0 && (
              <span className="status-chip sunny">
                ⚡ 下回合+{combat.playerStatuses.nextTurnEnergy}费
              </span>
            )}
            {combat.playerStatuses.nextTurnEnergy < 0 && (
              <span className="status-chip vulnerable">
                ⚡ 硬直 下回合{combat.playerStatuses.nextTurnEnergy}费
              </span>
            )}
            {(combat.playerStatuses.nextAttackBonusPct ?? 0) > 0 && (
              <span className="status-chip sunny">
                🎯 聚气 +{combat.playerStatuses.nextAttackBonusPct}%
              </span>
            )}
            {combat.playerStatuses.tempThorns > 0 && (
              <span className="status-chip frost">🪞 镜反 {combat.playerStatuses.tempThorns}</span>
            )}
            {(stage.contraryCooldownTurns ?? 0) > 0 && (
              <span
                className={`status-chip ${(combat.contraryCooldown ?? 0) === 0 ? 'grass' : 'weak'}`}
                title={`天邪鬼冷却充能制（触发后冷却 ${stage.contraryCooldownTurns} 回合，单场力量反转累计 ${combat.reversedStrengthGained ?? 0}/10）`}
              >
                🔄{' '}
                {(combat.contraryCooldown ?? 0) === 0
                  ? '天邪鬼就绪'
                  : `天邪鬼冷却 ${combat.contraryCooldown}回合`}
                {(combat.reversedStrengthGained ?? 0) > 0
                  ? ` · 力+${combat.reversedStrengthGained}/10`
                  : ''}
              </span>
            )}
            {(combat.playerStatuses.substitute ?? 0) > 0 && (
              <span
                className="status-chip frost"
                title="每层替身最多抵挡 12 点单段伤害（超出穿透）；存在时免疫敌方施加的虚弱/易伤（最多 2 层）"
              >
                🧸 替身 {combat.playerStatuses.substitute}/2
              </span>
            )}
            {(combat.playerStatuses.emeraldThrone ?? 0) > 0 && (
              <span
                className="status-chip grass"
                title="替身抵挡敌方攻击时，全场带寄生种子的敌人立刻被额外吸取 1 次"
              >
                👑 翠绿王座
              </span>
            )}
            {((stage.retainLimit ?? 0) > 0 || run.items.includes('baton_pass')) && (
              <span
                className="status-chip poison"
                title={`回合结束时可弹窗选择至多 ${(stage.retainLimit ?? 0) + (run.items.includes('baton_pass') ? 1 : 0)} 张手牌保留至下回合${(stage.retainBlessingStacks ?? 0) > 0 ? `并赋予 ${stage.retainBlessingStacks} 层「✨ 恩赐」` : ''}`}
              >
                {(stage.retainBlessingStacks ?? 0) > 0 ? '✨ 天恩留牌' : '🥢 接力留牌'}{' '}
                {(stage.retainLimit ?? 0) + (run.items.includes('baton_pass') ? 1 : 0)}张
              </span>
            )}
            {(combat.playerStatuses.sacredVeilBlock ?? 0) > 0 && (
              <span className="status-chip sleep">
                🌟 神圣光幕 +{combat.playerStatuses.sacredVeilBlock}盾
              </span>
            )}
            {(combat.playerStatuses.luckyChant ?? 0) > 0 && (
              <span className="status-chip sunny">🍀 幸运咒语</span>
            )}
            {run.arceusMode &&
              (run.activeBeastBlessings ?? []).map((bid) => {
                const info = BEAST_BLESSING_INFO[bid];
                return (
                  <span
                    key={bid}
                    className="status-chip sunny"
                    title={`${info.name} · ${info.blessingTitle}：${info.blessingDesc}`}
                  >
                    {info.icon} {info.name}祝福
                  </span>
                );
              })}
            {combat.playerStatuses.strength > 0 && (
              <span className="status-chip strength">力量 +{combat.playerStatuses.strength}</span>
            )}
            {combat.playerStatuses.strength < 0 && (
              <span className="status-chip vulnerable">力量 {combat.playerStatuses.strength}</span>
            )}
            {combat.playerStatuses.sunnyBurn > 0 && (
              <span className="status-chip sunny">
                ☀️ 晴天 {combat.playerStatuses.sunnyBurn}
              </span>
            )}
            {combat.playerStatuses.tailwindDraw > 0 && (
              <span className="status-chip sunny">
                🌪️ 抽牌 +{combat.playerStatuses.tailwindDraw}
              </span>
            )}
            {combat.playerStatuses.waterPressurePerTurn > 0 && (
              <span className="status-chip frost">
                🌊 潮旋 +{combat.playerStatuses.waterPressurePerTurn}
              </span>
            )}
            {combat.playerStatuses.venomMist > 0 && (
              <span
                className="status-chip poison"
                title="每打出 3 张牌，对所有敌人施加剧毒（吃黑色污泥每回合首次加成）"
              >
                ☠️ 毒雾 +{combat.playerStatuses.venomMist} ({combat.venomMistCounter ?? 0}/3)
              </span>
            )}
            {combat.playerStatuses.ingrain > 0 && (
              <span className="status-chip grass">
                🌿 扎根 +{combat.playerStatuses.ingrain}
              </span>
            )}
            {combat.playerStatuses.weak > 0 && (
              <span className="status-chip weak">虚弱 {combat.playerStatuses.weak}</span>
            )}
            {combat.playerStatuses.vulnerable > 0 && (
              <span className="status-chip vulnerable">
                易伤 {combat.playerStatuses.vulnerable}
              </span>
            )}
          </div>
        </div>

        {/* Enemy Side */}
        <div className="enemies-zone">
          {combat.enemies.map((enemy) => {
            const enemyHpPct = Math.max(0, Math.min(100, (enemy.hp / enemy.maxHp) * 100));
            const isTargetable = Boolean(selectedCard && enemy.hp > 0);
            const enemyPopups = combat.popups.filter((p) => p.targetId === enemy.uid);
            const wasHit = combat.hitEnemyUids.includes(enemy.uid);

            return (
              <div
                key={enemy.uid}
                className={`combatant-card ${isTargetable ? 'targetable' : ''} ${enemy.hp <= 0 ? 'dead' : ''}`}
                onClick={() => handleEnemyClick(enemy)}
              >
                {enemy.hp > 0 && renderIntent(enemy)}
                {enemy.hp > 0 && renderPassiveBadge(enemy)}

                <div
                  key={`${enemy.uid}-${combat.lastAnimKey}`}
                  className={`sprite-stage ${enemy.isBoss || enemy.isElite ? 'boss' : ''} ${enemy.isMirror ? 'mirror-enemy-sprite' : ''} ${enemy.arceusPlate ? `arceus-plate-${enemy.arceusPlate}` : ''} ${wasHit ? 'anim-hit-shake' : ''}`}
                >
                  <div className="popup-stack">
                    {enemyPopups.map((p) => (
                      <span key={p.id} className="popup-tag" style={{ color: p.color }}>
                        {p.text}
                      </span>
                    ))}
                  </div>
                  <div className="sprite-shadow" />
                  <PokemonSprite
                    dexId={enemy.dexId}
                    name={enemy.name}
                    size={enemy.isBoss ? 156 : enemy.isElite ? 144 : 124}
                  />
                </div>

                <div className="hp-bar-wrap">
                  <div className="hp-bar-header">
                    <span>{enemy.name}</span>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                      {enemy.block > 0 && (
                        <span className="block-badge">
                          <Shield size={11} /> {enemy.block}
                        </span>
                      )}
                      <span>
                        {enemy.hp}/{enemy.maxHp}
                      </span>
                    </span>
                  </div>
                  <div className="hp-track">
                    <div className="hp-fill" style={{ width: `${enemyHpPct}%` }} />
                  </div>
                </div>

                <div className="status-row">
                  {(enemy.statuses.suppression ?? 0) > 0 && (
                    <span
                      className="status-chip sleep"
                      title="本回合降低目标每次攻击伤害，敌人行动后清零"
                    >
                      🌀 威压 -{enemy.statuses.suppression}伤
                    </span>
                  )}
                  {(enemy.statuses.curse ?? 0) > 0 && (
                    <span
                      className="status-chip poison"
                      title="不自动衰减，可被「怨恨」「灭亡之歌」收割，或触发「祸不单行」伤害翻倍"
                    >
                      👻 诅咒 {enemy.statuses.curse}
                    </span>
                  )}
                  {(enemy.statuses.confused ?? 0) > 0 && (
                    <span
                      className="status-chip sunny"
                      title="下一次攻击改为攻击自己（造成 50% 伤害）"
                    >
                      💫 混乱
                    </span>
                  )}
                  {(enemy.statuses.perishCount ?? 0) > 0 && (
                    <span
                      className="status-chip vulnerable"
                      title={`倒计时归零时直接造成 ${enemy.statuses.perishBaseDmg} + 诅咒×${enemy.statuses.perishPerCurse} 真实伤害`}
                    >
                      🎵 灭亡 {enemy.statuses.perishCount}回合
                    </span>
                  )}
                  {enemy.statuses.burn > 0 && (
                    <span className="status-chip burn" title="敌人回合结束扣血并减1层">
                      🔥 灼烧 {enemy.statuses.burn}
                    </span>
                  )}
                  {enemy.statuses.poison > 0 && (
                    <span
                      className="status-chip poison"
                      title="无视格挡扣血且每回合+1，4 回合后强制排毒清零（续毒只叠层、不刷新回合）"
                    >
                      ☠️ 剧毒 {enemy.statuses.poison} ({enemy.statuses.poisonTurns}回合)
                    </span>
                  )}
                  {enemy.statuses.leechSeed > 0 && (
                    <span
                      className="status-chip grass"
                      title="每回合吸敌血回复给自己，倒计时归零后消散"
                    >
                      🌱 寄生 {enemy.statuses.leechSeed} ({enemy.statuses.leechSeedTurns}回合)
                    </span>
                  )}
                  {enemy.statuses.frost > 0 && (
                    <span
                      className="status-chip frost"
                      title={`叠满 ${getFrostThreshold(enemy)} 层触发冰冻 1 回合（每次冻结后上限 +2，解冻后免疫寒霜 1 回合）`}
                    >
                      ❄️ 寒霜 {enemy.statuses.frost}/{getFrostThreshold(enemy)}
                    </span>
                  )}
                  {enemy.statuses.frozen > 0 && (
                    <span className="status-chip frost" title="冰冻期间无法行动，且不会叠加新的寒霜">
                      🧊 冰冻
                    </span>
                  )}
                  {(enemy.statuses.freezeImmune ?? 0) > 0 && (
                    <span
                      className="status-chip weak"
                      title="刚从冰冻中解冻，本回合免疫寒霜叠加（防止无限永冻）"
                    >
                      🧊 抗寒免疫
                    </span>
                  )}
                  {enemy.statuses.sleep > 0 && (
                    <span className="status-chip sleep">💤 睡眠 {enemy.statuses.sleep}</span>
                  )}
                  {(enemy.statuses.paralyze ?? 0) > 0 && (
                    <span
                      className="status-chip sunny"
                      title="麻痹期间攻击伤害 -20%，配合「畏缩」可触发跳过行动（每敌限 1 次）"
                    >
                      ⚡ 麻痹 {enemy.statuses.paralyze}
                    </span>
                  )}
                  {(enemy.statuses.flinchStun ?? 0) > 0 && (
                    <span className="status-chip poison" title="本回合将因麻痹畏缩跳过行动">
                      🪽 畏缩跳过
                    </span>
                  )}
                  {(enemy.statuses.flinch ?? 0) > 0 && (enemy.statuses.flinchStun ?? 0) <= 0 && (
                    <span className="status-chip poison" title="本回合攻击伤害减半">
                      🪽 畏缩
                    </span>
                  )}
                  {enemy.statuses.strength > 0 && (
                    <span className="status-chip strength">力量 +{enemy.statuses.strength}</span>
                  )}
                  {enemy.statuses.thorns > 0 && (
                    <span className="status-chip vulnerable">
                      🌵 反伤 {enemy.statuses.thorns}
                    </span>
                  )}
                  {enemy.statuses.vulnerable > 0 && (
                    <span className="status-chip vulnerable">
                      易伤 {enemy.statuses.vulnerable}
                    </span>
                  )}
                  {enemy.statuses.weak > 0 && (
                    <span className="status-chip weak">虚弱 {enemy.statuses.weak}</span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* ===== Log Strip or Victory Banner ===== */}
      {combat.phase === 'victory' ? (
        <div
          className="combat-log-strip"
          style={{
            borderColor: 'rgba(74, 222, 128, 0.5)',
            background: 'rgba(20, 83, 45, 0.35)',
            color: '#dcfce7',
            padding: '10px 16px',
          }}
        >
          <span style={{ fontWeight: 700, fontSize: 14 }}>
            🎉 {combat.trainerName ? `击败了${combat.trainerTitle} ${combat.trainerName}全部阵容！` : '战斗胜利！领取战利品。'}
          </span>
          <button type="button" className="btn btn-primary" onClick={onClaimVictory}>
            领取奖励 <ArrowRight size={16} />
          </button>
        </div>
      ) : (
        <div className="combat-log-strip">
          <span>{latestLog ? latestLog.text : '战斗进行中...'}</span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
            {(combat.erasedCards?.length ?? 0) > 0 && (
              <button
                type="button"
                className="subtle-link-btn"
                style={{ padding: '2px 6px', color: '#fda4af' }}
                onClick={() => setPileView('erased')}
              >
                🧬 已抹除：{combat.erasedCards!.length}
              </button>
            )}
            <button
              type="button"
              className="subtle-link-btn"
              style={{ padding: '2px 6px' }}
              onClick={() => setPileView('exhaust')}
            >
              消耗堆：{combat.exhaustPile.length}
            </button>
            <span>
              · 快捷键：<kbd>E</kbd> 结束回合
            </span>
          </span>
        </div>
      )}

      {/* ===== Hand & Energy Dock ===== */}
      <section className="hand-dock">
        <div className="energy-box">
          <div className="energy-orb" title="当前可用能量 / 每回合上限">
            {combat.energy}/{combat.maxEnergy}
          </div>
          <div className="pile-group">
            <button type="button" className="pile-btn" onClick={() => setPileView('draw')}>
              抽牌 ({combat.drawPile.length})
            </button>
            <button
              type="button"
              className="pile-btn mobile-only-pile"
              onClick={() => setPileView('discard')}
            >
              弃牌 ({combat.discardPile.length})
            </button>
          </div>
          <button
            type="button"
            className="btn btn-primary mobile-end-turn"
            disabled={combat.phase !== 'player_turn'}
            onClick={onEndTurn}
          >
            结束回合
          </button>
        </div>

        <div className="hand-cards">
          {combat.hand.map((card) => {
            const def = getCardDef(card.defId);
            const vals = getCardValues(card);
            const cost = getCardCost(card, combat);
            const needsOtherHandCard = Boolean(
              vals.exhaustLeftmostFromHand && combat.hand.length <= 1
            );
            const needsLastPlayedCard = Boolean(
              vals.encoreLastCard && !combat.lastPlayedCardThisTurn
            );
            const canAfford =
              !def.unplayable &&
              !needsOtherHandCard &&
              !needsLastPlayedCard &&
              combat.energy >= cost &&
              combat.phase === 'player_turn';
            const liveDamage =
              def.cardType === 'attack'
                ? computeCardDamage(run, combat, card, aliveEnemies[0])
                : null;

            return (
              <CardView
                key={card.uid}
                card={card}
                playable={
                  combat.phase === 'player_turn' &&
                  !def.unplayable &&
                  !needsOtherHandCard &&
                  !needsLastPlayedCard
                }
                canAfford={canAfford}
                effectiveCost={cost}
                selected={selectedUid === card.uid}
                liveDamage={liveDamage}
                onClick={
                  def.unplayable || needsOtherHandCard || needsLastPlayedCard
                    ? undefined
                    : () => handleCardClick(card)
                }
              />
            );
          })}
          {combat.hand.length === 0 && combat.phase === 'player_turn' && (
            <div style={{ color: 'var(--text-muted)', fontSize: 13 }}>
              手牌已打空，点击「结束回合」。
            </div>
          )}
        </div>

        <div className="end-turn-col">
          <button
            type="button"
            className="btn btn-primary"
            style={{ padding: '14px 16px', fontSize: 15 }}
            disabled={combat.phase !== 'player_turn'}
            onClick={onEndTurn}
          >
            结束回合
          </button>
          <button type="button" className="pile-btn" onClick={() => setPileView('discard')}>
            弃牌堆 ({combat.discardPile.length})
          </button>
        </div>
      </section>

      {pileView === 'draw' && (
        <DeckModal
          title="抽牌堆"
          subtitle="牌堆内卡牌检视"
          cards={combat.drawPile}
          onClose={() => setPileView(null)}
        />
      )}
      {pileView === 'discard' && (
        <DeckModal
          title="弃牌堆"
          subtitle="抽牌堆空时将洗回抽牌堆"
          cards={combat.discardPile}
          onClose={() => setPileView(null)}
        />
      )}
      {pileView === 'exhaust' && (
        <DeckModal
          title="消耗堆"
          subtitle="本场战斗已消耗的卡牌（树果/伤药等永久牌战后恢复可用）"
          cards={combat.exhaustPile}
          onClose={() => setPileView(null)}
        />
      )}
      {pileView === 'erased' && (
        <DeckModal
          title="🧬 记忆抹除区"
          subtitle="被 Mega 超梦 Y 抹除的招式，本场战斗无法再抽到（战后自动恢复）"
          cards={combat.erasedCards ?? []}
          onClose={() => setPileView(null)}
        />
      )}
      {combat.pendingScry && (
        <div className="modal-backdrop">
          <div className="modal-panel scry-modal" onClick={(e) => e.stopPropagation()}>
            <div style={{ textAlign: 'center', marginBottom: 14 }}>
              <div className="title-badge" style={{ borderColor: '#e879f9', color: '#f5d0fe' }}>
                🔮 占卜 · {combat.pendingScry.sourceLabel}
              </div>
              <h3 style={{ margin: '4px 0' }}>
                检视抽牌堆顶 {combat.pendingScry.cards.length} 张牌
              </h3>
              <p style={{ margin: 0, fontSize: 13, color: 'var(--text-muted)' }}>
                点击选中想要<strong>丢弃进弃牌堆</strong>的卡牌，其余将按顺序保留在抽牌堆顶
                {combat.pendingScry.drawAfter > 0
                  ? `（随后抽 ${combat.pendingScry.drawAfter} 张牌）`
                  : ''}
                。
              </p>
            </div>

            <div className="cards-grid" style={{ marginBottom: 18 }}>
              {combat.pendingScry.cards.map((card) => {
                const marked = scryDiscardUids.includes(card.uid);
                return (
                  <div
                    key={card.uid}
                    className={`scry-card-wrap ${marked ? 'marked-discard' : ''}`}
                  >
                    <CardView
                      card={card}
                      playable
                      canAfford
                      selected={marked}
                      onClick={() =>
                        setScryDiscardUids((prev) =>
                          prev.includes(card.uid)
                            ? prev.filter((id) => id !== card.uid)
                            : [...prev, card.uid]
                        )
                      }
                    />
                    <div className={`scry-status-tag ${marked ? 'discard' : 'keep'}`}>
                      {marked ? '🗑️ 将丢弃' : '⬆️ 留牌堆顶'}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="title-actions">
              <button
                type="button"
                className="btn"
                onClick={() => onResolveScry([])}
              >
                全部保留
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => onResolveScry(scryDiscardUids)}
              >
                确认占卜（丢弃 {scryDiscardUids.length} 张）
              </button>
            </div>
          </div>
        </div>
      )}
      {combat.pendingRetain && (
        <div className="modal-backdrop">
          <div className="modal-panel scry-modal" onClick={(e) => e.stopPropagation()}>
            <div style={{ textAlign: 'center', marginBottom: 14 }}>
              <div className="title-badge" style={{ borderColor: '#f472b6', color: '#fbcfe8' }}>
                {combat.pendingRetain.grantsBlessing > 0
                  ? `✨ 天恩保留 · 赐福 +${combat.pendingRetain.grantsBlessing}`
                  : '🥢 接力棒 · 手牌保留'}
              </div>
              <h3 style={{ margin: '4px 0' }}>
                选择至多 {combat.pendingRetain.maxCount} 张手牌保留至下回合
              </h3>
              <p style={{ margin: 0, fontSize: 13, color: 'var(--text-muted)' }}>
                {combat.pendingRetain.grantsBlessing > 0
                  ? `被保留的手牌将留在下回合手里并获得 ${combat.pendingRetain.grantsBlessing} 层「✨ 恩赐」${stage.blessedCostDiscount ? '（且费用 -1）' : ''}！`
                  : '被保留的手牌不会进入弃牌堆，将在下回合继续留在手牌中。'}
              </p>
            </div>

            <div className="cards-grid" style={{ marginBottom: 18 }}>
              {combat.hand
                .filter((c) => combat.pendingRetain!.eligibleUids.includes(c.uid))
                .map((card) => {
                  const chosen = retainSelectedUids.includes(card.uid);
                  const reachedCap =
                    !chosen && retainSelectedUids.length >= combat.pendingRetain!.maxCount;
                  return (
                    <div
                      key={card.uid}
                      className={`scry-card-wrap ${chosen ? 'marked-retain' : ''}`}
                    >
                      <CardView
                        card={card}
                        playable={!reachedCap}
                        canAfford={!reachedCap}
                        selected={chosen}
                        onClick={() =>
                          setRetainSelectedUids((prev) => {
                            if (prev.includes(card.uid)) {
                              return prev.filter((id) => id !== card.uid);
                            }
                            if (prev.length >= combat.pendingRetain!.maxCount) {
                              return prev;
                            }
                            return [...prev, card.uid];
                          })
                        }
                      />
                      <div className={`scry-status-tag ${chosen ? 'retain' : 'keep'}`}>
                        {chosen
                          ? combat.pendingRetain!.grantsBlessing > 0
                            ? `✨ 保留并赐福`
                            : '🥢 将保留'
                          : '点击选择保留'}
                      </div>
                    </div>
                  );
                })}
            </div>

            <div className="title-actions">
              <button
                type="button"
                className="btn"
                onClick={() => onResolveRetain([])}
              >
                不保留，直接结束
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => onResolveRetain(retainSelectedUids)}
              >
                确认保留（{retainSelectedUids.length}/{combat.pendingRetain.maxCount}）并结束回合
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
};
