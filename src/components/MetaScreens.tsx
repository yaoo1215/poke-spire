import React, { useState } from 'react';
import { ArrowRight, Coins, Flame, HeartPulse, Sparkles, Trash2, Trophy } from 'lucide-react';
import { getHeldItem } from '../data/items';
import { getPokemonLine, getPokemonStage } from '../data/pokemon';
import { createCardInstance } from '../engine/runEngine';
import { CardInstance, RunState } from '../types/game';
import { CardView } from './CardView';
import { DeckModal } from './DeckModal';
import { PokemonSprite } from './PokemonSprite';

/* ==================== Title Screen ==================== */
interface TitleScreenProps {
  onStart: () => void;
  hasSavedRun?: boolean;
  savedFloor?: number;
  onResume?: () => void;
}

export const TitleScreen: React.FC<TitleScreenProps> = ({
  onStart,
  hasSavedRun = false,
  savedFloor = 0,
  onResume,
}) => {
  const line = getPokemonLine('charmander');

  return (
    <main className="title-screen">
      <div className="title-card">
        <div className="title-badge">
          <Flame size={14} />
          POKÉSPIRE · V0.1 极简试玩版
        </div>
        <h1 className="title-heading">宝可梦尖塔</h1>
        <p className="title-sub">
          参考《杀戮尖塔》核心牌组构筑，融合宝可梦进化与携带道具。无复杂属性克制表，属性即流派——从只有「抓」与「格挡」的小火龙出发，一路打穿 12 层野生试炼！
        </p>

        <div className="evo-showcase">
          {line.stages.map((st, idx) => (
            <React.Fragment key={st.dexId}>
              <div className={`evo-mini-box ${idx === 2 ? 'featured' : ''}`}>
                <PokemonSprite dexId={st.dexId} name={st.name} size={76} />
                <div className="evo-mini-name">{st.name}</div>
                <div className="evo-mini-sub">{st.abilityName}</div>
              </div>
              {idx < line.stages.length - 1 && (
                <ArrowRight size={18} color="#fb923c" className="evo-arrow" />
              )}
            </React.Fragment>
          ))}
        </div>

        <div className="feature-pills">
          <div className="feature-pill">
            <strong>🃏 极简开局 · 爽快构筑</strong>
            <span>初始仅 5 张「抓」+ 5 张「格挡」，逐步抓入火系共通牌与小火龙专属技。</span>
          </div>
          <div className="feature-pill">
            <strong>🔥 属性即流派 · 可扩展牌库</strong>
            <span>底层拆分为同属性共通牌池 + 精灵专属技，专注灼烧引爆与龙舞猛攻。</span>
          </div>
          <div className="feature-pill">
            <strong>🎒 经典道具 + 里程碑进化</strong>
            <span>第 4 / 8 层首领战后触发三段进化，搭配木炭、生命宝珠、气势披带等道具。</span>
          </div>
        </div>

        <div className="title-actions">
          {hasSavedRun && onResume && (
            <button
              type="button"
              className="btn btn-gold"
              style={{ padding: '13px 26px', fontSize: 16 }}
              onClick={onResume}
            >
              继续上次进度（第 {savedFloor} 层）
            </button>
          )}
          <button
            type="button"
            className="btn btn-primary"
            style={{ padding: '13px 32px', fontSize: 16 }}
            onClick={onStart}
          >
            {hasSavedRun ? '开始新冒险' : '带着小火龙出发'} <ArrowRight size={18} />
          </button>
        </div>
      </div>
    </main>
  );
};

/* ==================== Reward Screen ==================== */
interface RewardScreenProps {
  run: RunState;
  onClaimGold: () => void;
  onPickCard: (defId: string) => void;
  onSkipCard: () => void;
  onClaimItem: () => void;
  onContinue: () => void;
}

export const RewardScreen: React.FC<RewardScreenProps> = ({
  run,
  onClaimGold,
  onPickCard,
  onSkipCard,
  onClaimItem,
  onContinue,
}) => {
  const reward = run.reward!;
  const willEvolve = reward.pendingEvolutionToStage !== undefined;
  const isFinalClear = run.combat?.nodeType === 'final_boss';

  return (
    <main className="panel-screen">
      <div className="surface-box" style={{ textAlign: 'center' }}>
        <h2 style={{ margin: '0 0 6px' }}>战斗胜利！领取战利品</h2>
        <p style={{ margin: 0, color: 'var(--text-muted)', fontSize: 13 }}>
          精简牌组也是构筑高手的关键，如果不合流派可以随时跳过选牌。
        </p>

        <div
          style={{
            display: 'flex',
            justifyContent: 'center',
            gap: 12,
            marginTop: 18,
            flexWrap: 'wrap',
          }}
        >
          <button
            type="button"
            className="btn btn-gold"
            disabled={reward.goldClaimed}
            onClick={onClaimGold}
          >
            <Coins size={16} />
            {reward.goldClaimed ? `已领取 ${reward.gold} 金币` : `领取 ${reward.gold} 金币`}
          </button>

          {reward.itemReward && (
            <button
              type="button"
              className="btn btn-secondary"
              disabled={reward.itemClaimed}
              onClick={onClaimItem}
            >
              <span>{reward.itemReward.icon}</span>
              <span>
                {reward.itemClaimed
                  ? `已装备「${reward.itemReward.name}」`
                  : `装备携带道具「${reward.itemReward.name}」`}
              </span>
            </button>
          )}
        </div>
        {reward.itemReward && (
          <p style={{ fontSize: 12, color: '#93c5fd', marginTop: 8 }}>
            {reward.itemReward.name}：{reward.itemReward.description}
          </p>
        )}
      </div>

      <div className="surface-box">
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: 14,
            flexWrap: 'wrap',
            gap: 8,
          }}
        >
          <h3 style={{ margin: 0 }}>
            {reward.cardClaimed ? '已完成本次选牌' : '选择 1 张技能牌加入牌组'}
          </h3>
          {!reward.cardClaimed && (
            <button type="button" className="btn" onClick={onSkipCard}>
              跳过选牌
            </button>
          )}
        </div>

        {!reward.cardClaimed ? (
          <div className="cards-grid">
            {reward.cardChoices.map((def) => (
              <CardView
                key={def.id}
                card={createCardInstance(def.id)}
                playable
                canAfford
                onClick={() => onPickCard(def.id)}
              />
            ))}
          </div>
        ) : (
          <div style={{ textAlign: 'center', color: 'var(--text-muted)', padding: '16px 0' }}>
            已处理卡牌奖励，可以继续前进了。
          </div>
        )}
      </div>

      <div style={{ display: 'flex', justifyContent: 'center' }}>
        <button
          type="button"
          className="btn btn-primary"
          style={{ padding: '13px 32px', fontSize: 16 }}
          onClick={onContinue}
        >
          {isFinalClear ? (
            <>
              <Trophy size={18} /> 查看通关结算
            </>
          ) : willEvolve ? (
            <>
              <Sparkles size={18} /> 触发进化蜕变！
            </>
          ) : (
            <>
              返回试炼地图 <ArrowRight size={17} />
            </>
          )}
        </button>
      </div>
    </main>
  );
};

/* ==================== Evolution Screen ==================== */
interface EvolutionScreenProps {
  run: RunState;
  onConfirmEvolution: (chosenCardDefId?: string) => void;
}

export const EvolutionScreen: React.FC<EvolutionScreenProps> = ({
  run,
  onConfirmEvolution,
}) => {
  const targetStageIdx = run.reward?.pendingEvolutionToStage ?? run.stageIndex + 1;
  const fromStage = getPokemonStage(run.pokemonLineId, run.stageIndex);
  const toStage = getPokemonStage(run.pokemonLineId, targetStageIdx);
  const choices = run.reward?.evolutionCardChoices ?? [];

  return (
    <main className="panel-screen">
      <div
        className="surface-box"
        style={{
          textAlign: 'center',
          borderColor: 'rgba(255, 107, 53, 0.55)',
          boxShadow: '0 0 36px rgba(255, 107, 53, 0.18)',
        }}
      >
        <div className="title-badge">
          <Sparkles size={14} /> 进化时刻！
        </div>
        <h2 style={{ margin: '0 0 6px', fontSize: 28 }}>
          {fromStage.name} 正在进化为 {toStage.name}！
        </h2>

        <div className="evo-hero">
          <div>
            <PokemonSprite dexId={fromStage.dexId} name={fromStage.name} size={118} />
            <div style={{ fontSize: 13, color: 'var(--text-muted)' }}>{fromStage.name}</div>
          </div>
          <ArrowRight size={32} color="#fb923c" />
          <div>
            <PokemonSprite dexId={toStage.dexId} name={toStage.name} size={156} />
            <div style={{ fontSize: 16, fontWeight: 800, color: '#fdba74' }}>{toStage.name}</div>
          </div>
        </div>

        <div
          style={{
            display: 'inline-flex',
            flexDirection: 'column',
            gap: 4,
            padding: '12px 20px',
            borderRadius: 14,
            background: 'rgba(255, 107, 53, 0.12)',
            border: '1px solid rgba(255, 107, 53, 0.35)',
            fontSize: 13,
          }}
        >
          <strong>最大生命 +{toStage.hpGain}，并立刻回复 {toStage.hpGain + 10} 点生命值</strong>
          <span>
            特性升级为【{toStage.abilityName}】：{toStage.abilityDesc}
          </span>
        </div>
      </div>

      <div className="surface-box">
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: 14,
            flexWrap: 'wrap',
            gap: 8,
          }}
        >
          <h3 style={{ margin: 0 }}>选择 1 张进化专属/高阶技能牌，完成进化！</h3>
          <button type="button" className="btn" onClick={() => onConfirmEvolution(undefined)}>
            跳过选牌直接进化
          </button>
        </div>

        <div className="cards-grid">
          {choices.map((def) => (
            <CardView
              key={def.id}
              card={createCardInstance(def.id)}
              playable
              canAfford
              onClick={() => onConfirmEvolution(def.id)}
            />
          ))}
        </div>
      </div>
    </main>
  );
};

/* ==================== Pokémon Center Screen ==================== */
interface CenterScreenProps {
  run: RunState;
  onRest: () => void;
  onUpgradeCard: (cardUid: string) => void;
}

export const CenterScreen: React.FC<CenterScreenProps> = ({
  run,
  onRest,
  onUpgradeCard,
}) => {
  const [pickingUpgrade, setPickingUpgrade] = useState(false);
  const healAmt = Math.round(run.maxHp * 0.35);
  const upgradeableCards = run.deck.filter((c) => !c.upgraded);

  return (
    <main className="panel-screen">
      <div className="surface-box" style={{ textAlign: 'center' }}>
        <h2 style={{ margin: '0 0 6px' }}>🏥 宝可梦中心</h2>
        <p style={{ margin: 0, color: 'var(--text-muted)', fontSize: 14 }}>
          乔伊小姐向你微笑致意。你可以选择恢复体力，或特训升级 1 张招式牌。
        </p>
      </div>

      <div className="center-choices">
        <div className="center-choice-card">
          <HeartPulse size={38} color="#4ade80" />
          <h3 style={{ margin: 0 }}>体力恢复</h3>
          <p style={{ margin: 0, color: 'var(--text-muted)', fontSize: 13 }}>
            回复 35% 最大生命值（+{healAmt} HP）。当前：{run.hp}/{run.maxHp}
          </p>
          <button type="button" className="btn btn-primary" onClick={onRest}>
            休息回复
          </button>
        </div>

        <div className="center-choice-card">
          <Sparkles size={38} color="#facc15" />
          <h3 style={{ margin: 0 }}>招式特训（升级 +）</h3>
          <p style={{ margin: 0, color: 'var(--text-muted)', fontSize: 13 }}>
            选择牌组中 1 张未升级的技能牌，强化其伤害、格挡或状态层数。
          </p>
          <button
            type="button"
            className="btn btn-gold"
            disabled={upgradeableCards.length === 0}
            onClick={() => setPickingUpgrade(true)}
          >
            {upgradeableCards.length === 0 ? '所有卡牌已满级' : '选择卡牌升级'}
          </button>
        </div>
      </div>

      {pickingUpgrade && (
        <DeckModal
          title="选择 1 张牌进行强化升级"
          subtitle="点击卡牌立刻升级为「+」强化版并返回地图"
          cards={upgradeableCards}
          onSelectCard={(card: CardInstance) => {
            setPickingUpgrade(false);
            onUpgradeCard(card.uid);
          }}
          onClose={() => setPickingUpgrade(false)}
        />
      )}
    </main>
  );
};

/* ==================== Poké Mart (Shop) Screen ==================== */
interface ShopScreenProps {
  run: RunState;
  onBuyCard: (index: number) => void;
  onBuyItem: (index: number) => void;
  onRemoveCard: (cardUid: string) => void;
  onLeave: () => void;
}

export const ShopScreen: React.FC<ShopScreenProps> = ({
  run,
  onBuyCard,
  onBuyItem,
  onRemoveCard,
  onLeave,
}) => {
  const shop = run.shop!;
  const [pickingRemove, setPickingRemove] = useState(false);

  return (
    <main className="panel-screen">
      <div
        className="surface-box"
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 12,
        }}
      >
        <div>
          <h2 style={{ margin: '0 0 4px' }}>🏪 友好商店 & 忘光老爷爷</h2>
          <p style={{ margin: 0, color: 'var(--text-muted)', fontSize: 13 }}>
            当前持有金币：<strong style={{ color: '#facc15' }}>{run.gold}</strong> · 删掉多余的「抓/格挡」能让核心流派抽得更稳！
          </p>
        </div>
        <button type="button" className="btn btn-primary" onClick={onLeave}>
          离开商店 <ArrowRight size={16} />
        </button>
      </div>

      <div className="surface-box">
        <h3 style={{ margin: '0 0 14px' }}>技能招式区</h3>
        <div className="cards-grid">
          {shop.cards.map((entry, idx) => (
            <div key={`${entry.def.id}_${idx}`} style={{ opacity: entry.sold ? 0.35 : 1 }}>
              <CardView
                card={createCardInstance(entry.def.id)}
                playable={!entry.sold}
                canAfford={!entry.sold && run.gold >= entry.price}
                priceTag={entry.sold ? undefined : entry.price}
                onClick={
                  !entry.sold && run.gold >= entry.price ? () => onBuyCard(idx) : undefined
                }
              />
              {entry.sold && (
                <div style={{ textAlign: 'center', fontSize: 12, color: '#94a3b8', marginTop: 4 }}>
                  已售罄
                </div>
              )}
            </div>
          ))}
        </div>
      </div>

      <div className="surface-box">
        <h3 style={{ margin: '0 0 14px' }}>携带道具 & 遗忘服务</h3>
        <div className="shop-item-row">
          {shop.items.map((entry, idx) => (
            <div key={entry.def.id} className="shop-item-card">
              <div>
                <div style={{ fontWeight: 800, fontSize: 15, marginBottom: 4 }}>
                  {entry.def.icon} {entry.def.name}
                </div>
                <div style={{ fontSize: 12, color: 'var(--text-muted)', lineHeight: 1.5 }}>
                  {entry.def.description}
                </div>
              </div>
              <button
                type="button"
                className="btn btn-gold"
                disabled={entry.sold || run.gold < entry.price}
                onClick={() => onBuyItem(idx)}
              >
                {entry.sold ? '已购买' : `购买 (${entry.price} 金币)`}
              </button>
            </div>
          ))}

          <div className="shop-item-card" style={{ borderColor: 'rgba(248, 113, 113, 0.35)' }}>
            <div>
              <div style={{ fontWeight: 800, fontSize: 15, marginBottom: 4 }}>
                🧹 忘光老爷爷（删牌）
              </div>
              <div style={{ fontSize: 12, color: 'var(--text-muted)', lineHeight: 1.5 }}>
                永久移除牌组中的 1 张牌，提高核心流派牌的上手率（每店限 1 次）。
              </div>
            </div>
            <button
              type="button"
              className="btn"
              disabled={shop.removedCard || run.gold < shop.removePrice || run.deck.length <= 5}
              onClick={() => setPickingRemove(true)}
            >
              <Trash2 size={14} />
              {shop.removedCard
                ? '已使用过遗忘服务'
                : `移除 1 张牌 (${shop.removePrice} 金币)`}
            </button>
          </div>
        </div>
      </div>

      {pickingRemove && (
        <DeckModal
          title="选择 1 张牌永久移除"
          subtitle={`将消耗 ${shop.removePrice} 金币`}
          cards={run.deck}
          onSelectCard={(card) => {
            setPickingRemove(false);
            onRemoveCard(card.uid);
          }}
          onClose={() => setPickingRemove(false)}
        />
      )}
    </main>
  );
};

/* ==================== Victory / Defeat Screen ==================== */
interface EndScreenProps {
  run: RunState;
  won: boolean;
  onRestart: () => void;
}

export const EndScreen: React.FC<EndScreenProps> = ({ run, won, onRestart }) => {
  const stage = getPokemonStage(run.pokemonLineId, run.stageIndex);

  return (
    <main className="panel-screen">
      <div
        className="surface-box"
        style={{
          textAlign: 'center',
          borderColor: won ? 'rgba(250, 204, 21, 0.55)' : 'rgba(239, 68, 68, 0.45)',
        }}
      >
        <div className="title-badge">
          {won ? <Trophy size={14} /> : <Flame size={14} />}
          {won ? '试炼制霸！' : '旅途暂歇'}
        </div>
        <h2 style={{ margin: '0 0 10px', fontSize: 30 }}>
          {won ? `恭喜！${stage.name} 登顶关都试炼之塔！` : `${stage.name} 倒在了第 ${run.currentFloor} 层`}
        </h2>

        <div style={{ margin: '12px 0' }}>
          <PokemonSprite dexId={stage.dexId} name={stage.name} size={148} />
        </div>

        <div
          style={{
            display: 'flex',
            justifyContent: 'center',
            gap: 18,
            flexWrap: 'wrap',
            margin: '16px 0 22px',
            fontSize: 14,
          }}
        >
          <span>到达层数：第 {run.currentFloor} / 12 层</span>
          <span>击败宝可梦：{run.stats.enemiesDefeated}</span>
          <span>打出卡牌：{run.stats.cardsPlayed}</span>
          <span>最终牌组：{run.deck.length} 张</span>
        </div>

        {run.items.length > 0 && (
          <div style={{ marginBottom: 20 }}>
            <div style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 8 }}>
              收集到的携带道具
            </div>
            <div style={{ display: 'flex', justifyContent: 'center', gap: 8, flexWrap: 'wrap' }}>
              {run.items.map((id) => {
                const it = getHeldItem(id);
                return (
                  <span key={id} className="item-chip" title={it.description}>
                    {it.icon} {it.name}
                  </span>
                );
              })}
            </div>
          </div>
        )}

        <button
          type="button"
          className="btn btn-primary"
          style={{ padding: '12px 30px', fontSize: 16 }}
          onClick={onRestart}
        >
          再来一局新构筑
        </button>
      </div>

      <div className="surface-box">
        <h3 style={{ margin: '0 0 14px' }}>最终成型牌组（{run.deck.length} 张）</h3>
        <div className="cards-grid">
          {run.deck.map((card) => (
            <CardView key={card.uid} card={card} playable={false} canAfford />
          ))}
        </div>
      </div>
    </main>
  );
};
