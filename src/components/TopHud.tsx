import React, { useState } from 'react';
import { Coins, Droplets, Flame, Heart, Layers, Leaf, RotateCcw, ShieldAlert } from 'lucide-react';
import { getAscensionInfo } from '../data/ascension';
import { getHeldItem } from '../data/items';
import { getLocalSpriteUrl, getPokemonLine, getPokemonStage } from '../data/pokemon';
import { isBlazeActive } from '../engine/combatEngine';
import { RunState } from '../types/game';

interface TopHudProps {
  run: RunState;
  onOpenDeck: () => void;
  onRestart: () => void;
}

export const TopHud: React.FC<TopHudProps> = ({ run, onOpenDeck, onRestart }) => {
  const line = getPokemonLine(run.pokemonLineId);
  const stage = getPokemonStage(run.pokemonLineId, run.stageIndex);
  const blazeOn = isBlazeActive(run);
  const ascInfo = getAscensionInfo(run.ascension);
  const [inspectInfo, setInspectInfo] = useState<{ title: string; body: string } | null>(null);
  const abilityIcon =
    line.primaryType === 'water' ? (
      <Droplets size={13} color="#38bdf8" />
    ) : line.primaryType === 'grass' ? (
      <Leaf size={13} color="#4ade80" />
    ) : (
      <Flame size={13} color="#fb923c" />
    );
  const abilityEmoji =
    line.primaryType === 'water' ? '💧' : line.primaryType === 'grass' ? '🌿' : '🔥';

  return (
    <>
      <header className="hud-bar">
        <div className="hud-group">
          <div className="hud-pokemon">
            <div className={`hud-avatar ${stage.isTerastal ? 'terastal-avatar' : ''}`}>
              <img
                src={getLocalSpriteUrl(stage.dexId)}
                alt={stage.name}
                className={`pixel-art ${stage.isTerastal ? 'terastal-sprite' : ''}`}
              />
            </div>
            <div>
              <div style={{ fontWeight: 800, fontSize: 13 }}>{stage.name}</div>
              <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                Act {run.act} · F{run.currentFloor}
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
                title: `${abilityEmoji} 特性：${stage.abilityName}`,
                body: stage.abilityDesc,
              })
            }
          >
            {abilityIcon}
            <span>
              {stage.abilityName}
              {blazeOn ? '!' : ''}
            </span>
          </button>

          <div className="hud-stat gold" title="金币">
            <Coins size={13} />
            <span>{run.gold}</span>
          </div>

          {run.ascension > 0 && (
            <button
              type="button"
              className="hud-stat hud-stat-btn"
              style={{ borderColor: 'rgba(168, 85, 247, 0.5)', color: '#d8b4fe' }}
              onClick={() =>
                setInspectInfo({
                  title: `⚔️ 当前难度：${ascInfo.name}`,
                  body: ascInfo.summary,
                })
              }
            >
              <ShieldAlert size={13} />
              <span>Lv.{run.ascension}</span>
            </button>
          )}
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
            title="返回标题界面"
            aria-label="返回标题界面"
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
