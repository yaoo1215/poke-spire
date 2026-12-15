import React from 'react';
import { Coins, Flame, Heart, Layers, RotateCcw } from 'lucide-react';
import { getHeldItem } from '../data/items';
import { getPokemonSpriteUrl, getPokemonStage } from '../data/pokemon';
import { isBlazeActive } from '../engine/combatEngine';
import { RunState } from '../types/game';

interface TopHudProps {
  run: RunState;
  onOpenDeck: () => void;
  onRestart: () => void;
}

export const TopHud: React.FC<TopHudProps> = ({ run, onOpenDeck, onRestart }) => {
  const stage = getPokemonStage(run.pokemonLineId, run.stageIndex);
  const blazeOn = isBlazeActive(run);

  return (
    <header className="hud-bar">
      <div className="hud-group">
        <div className="hud-pokemon">
          <div className="hud-avatar">
            <img src={getPokemonSpriteUrl(stage.dexId)} alt={stage.name} />
          </div>
          <div>
            <div style={{ fontWeight: 800, fontSize: 14 }}>{stage.name}</div>
            <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>第 {run.currentFloor} / 12 层</div>
          </div>
        </div>

        <div className="hud-stat hp" title="当前生命值 / 最大生命值">
          <Heart size={14} />
          <span>
            {run.hp} / {run.maxHp}
          </span>
        </div>

        <div
          className={`hud-stat ${blazeOn ? 'blaze-active' : ''}`}
          title={`${stage.abilityName}：${stage.abilityDesc}`}
        >
          <Flame size={14} />
          <span>
            {stage.abilityName}
            {blazeOn ? ' · 已触发!' : ''}
          </span>
        </div>

        <div className="hud-stat gold" title="金币（可在友好商店买牌、买道具或删牌）">
          <Coins size={14} />
          <span>{run.gold}</span>
        </div>
      </div>

      <div className="hud-group">
        {run.items.length > 0 && (
          <div className="hud-items" aria-label="携带道具">
            {run.items.map((itemId) => {
              const item = getHeldItem(itemId);
              return (
                <div key={item.id} className="item-chip" title={`${item.name}：${item.description}`}>
                  <span>{item.icon}</span>
                  <span>{item.name}</span>
                </div>
              );
            })}
          </div>
        )}

        <button type="button" className="btn" onClick={onOpenDeck}>
          <Layers size={15} />
          牌组 ({run.deck.length})
        </button>

        <button
          type="button"
          className="btn"
          onClick={onRestart}
          title="重新开始一局冒险"
          style={{ padding: '9px 11px' }}
        >
          <RotateCcw size={15} />
        </button>
      </div>
    </header>
  );
};
