import React, { useState } from 'react';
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
  const [inspectInfo, setInspectInfo] = useState<{ title: string; body: string } | null>(null);

  return (
    <>
      <header className="hud-bar">
        <div className="hud-group">
          <div className="hud-pokemon">
            <div className="hud-avatar">
              <img src={getPokemonSpriteUrl(stage.dexId)} alt={stage.name} />
            </div>
            <div>
              <div style={{ fontWeight: 800, fontSize: 13 }}>{stage.name}</div>
              <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                F{run.currentFloor}/12
              </div>
            </div>
          </div>

          <div className="hud-stat hp" title="当前生命值 / 最大生命值">
            <Heart size={13} />
            <span>
              {run.hp}/{run.maxHp}
            </span>
          </div>

          <button
            type="button"
            className={`hud-stat hud-stat-btn ${blazeOn ? 'blaze-active' : ''}`}
            title={`${stage.abilityName}：${stage.abilityDesc}`}
            onClick={() =>
              setInspectInfo({
                title: `🔥 特性：${stage.abilityName}`,
                body: stage.abilityDesc,
              })
            }
          >
            <Flame size={13} />
            <span>
              {stage.abilityName}
              {blazeOn ? '!' : ''}
            </span>
          </button>

          <div className="hud-stat gold" title="金币（可在友好商店买牌、买道具或删牌）">
            <Coins size={13} />
            <span>{run.gold}</span>
          </div>
        </div>

        <div className="hud-group hud-actions">
          {run.items.length > 0 && (
            <div className="hud-items" aria-label="携带道具">
              {run.items.map((itemId) => {
                const item = getHeldItem(itemId);
                return (
                  <button
                    key={item.id}
                    type="button"
                    className="item-chip"
                    title={`${item.name}：${item.description}`}
                    onClick={() =>
                      setInspectInfo({
                        title: `${item.icon} 携带道具：${item.name}`,
                        body: item.description,
                      })
                    }
                  >
                    <span>{item.icon}</span>
                    <span className="item-chip-label">{item.name}</span>
                  </button>
                );
              })}
            </div>
          )}

          <button type="button" className="btn btn-compact" onClick={onOpenDeck}>
            <Layers size={14} />
            <span>牌组({run.deck.length})</span>
          </button>

          <button
            type="button"
            className="btn btn-compact"
            onClick={onRestart}
            title="返回标题 / 重新开始"
            aria-label="重新开始"
          >
            <RotateCcw size={14} />
          </button>
        </div>
      </header>

      {inspectInfo && (
        <div className="modal-backdrop" onClick={() => setInspectInfo(null)}>
          <div
            className="modal-panel"
            style={{ maxWidth: 380, textAlign: 'center' }}
            onClick={(e) => e.stopPropagation()}
          >
            <h3 style={{ margin: '0 0 10px' }}>{inspectInfo.title}</h3>
            <p style={{ margin: '0 0 18px', color: '#cbd5e1', fontSize: 14, lineHeight: 1.6 }}>
              {inspectInfo.body}
            </p>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => setInspectInfo(null)}
            >
              知道了
            </button>
          </div>
        </div>
      )}
    </>
  );
};
