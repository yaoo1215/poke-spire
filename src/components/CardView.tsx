import React from 'react';
import { getCardDef } from '../data/cards';
import { getCardCost } from '../engine/combatEngine';
import { CardInstance, PokemonType } from '../types/game';

interface CardViewProps {
  card: CardInstance;
  playable?: boolean;
  canAfford?: boolean;
  selected?: boolean;
  liveDamage?: number | null;
  priceTag?: number;
  onClick?: () => void;
}

const ELEMENT_ICON: Record<PokemonType, string> = {
  normal: '🐾',
  fire: '🔥',
  water: '💧',
  grass: '🌿',
  dragon: '🐉',
  flying: '🌪️',
};

const CARD_TYPE_LABEL = {
  attack: '攻击',
  skill: '技能',
  power: '能力',
};

export const CardView: React.FC<CardViewProps> = ({
  card,
  playable = true,
  canAfford = true,
  selected = false,
  liveDamage = null,
  priceTag,
  onClick,
}) => {
  const def = getCardDef(card.defId);
  const cost = getCardCost(card);
  const baseDamage = (card.upgraded ? def.upgraded.damage : def.base.damage) ?? null;

  const poolBadge =
    def.pool === 'starter'
      ? '初始'
      : def.pool.startsWith('signature:')
        ? '专属技'
        : '火系共通';

  const classes = [
    'game-card',
    `element-${def.element}`,
    `rarity-${def.rarity}`,
    playable && canAfford ? 'playable' : 'unplayable',
    selected ? 'selected' : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <button type="button" className={classes} onClick={onClick} disabled={!playable && !onClick}>
      <div className={`card-cost ${!canAfford ? 'cant-afford' : ''}`}>{cost}</div>

      <div className="card-header">
        <span className={`card-name ${card.upgraded ? 'upgraded' : ''}`}>
          {def.name}
          {card.upgraded ? '+' : ''}
        </span>
      </div>

      <div className="card-tags">
        <span className="card-tag">{CARD_TYPE_LABEL[def.cardType]}</span>
        <span className={`card-tag ${def.pool.startsWith('signature:') ? 'sig' : ''}`}>
          {poolBadge}
        </span>
      </div>

      <div className="card-art-strip" aria-hidden="true">
        {ELEMENT_ICON[def.element]}
      </div>

      <div className="card-desc">{def.description(card.upgraded)}</div>

      {liveDamage !== null && baseDamage !== null && liveDamage !== baseDamage && (
        <div
          className="card-live-dmg"
          style={{ color: liveDamage > baseDamage ? '#4ade80' : '#fca5a5' }}
        >
          当前实伤：{liveDamage}
        </div>
      )}

      {priceTag !== undefined && (
        <div style={{ fontSize: 12, fontWeight: 800, color: '#facc15', marginTop: 4 }}>
          💰 {priceTag} 金币
        </div>
      )}
    </button>
  );
};
