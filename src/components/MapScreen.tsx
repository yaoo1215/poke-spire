import React, { useEffect, useMemo, useRef } from 'react';
import {
  Crown,
  Gift,
  HeartPulse,
  HelpCircle,
  ShoppingBag,
  Skull,
  Swords,
} from 'lucide-react';
import { ACT_TITLES, ARCEUS_ACT_TITLES, getSelectableNodeIds } from '../engine/mapGenerator';
import { MapNode, MapNodeType, RunState } from '../types/game';

interface MapScreenProps {
  run: RunState;
  onSelectNode: (nodeId: string) => void;
}

function getNodeIcon(type: MapNodeType) {
  switch (type) {
    case 'center':
      return <HeartPulse size={16} color="#4ade80" />;
    case 'shop':
      return <ShoppingBag size={16} color="#facc15" />;
    case 'treasure':
      return <Gift size={16} color="#fbbf24" />;
    case 'event':
      return <HelpCircle size={16} color="#38bdf8" />;
    case 'elite':
      return <Skull size={16} color="#c084fc" />;
    case 'boss_lorelei':
    case 'boss_bruno':
    case 'boss_agatha':
    case 'boss_lance':
    case 'boss_champion':
    case 'boss_red':
    case 'boss_dialga':
    case 'boss_palkia':
    case 'boss_giratina':
    case 'boss_arceus':
      return <Crown size={16} color="#fb923c" />;
    default:
      return <Swords size={16} color="#f87171" />;
  }
}

export const MapScreen: React.FC<MapScreenProps> = ({ run, onSelectNode }) => {
  const selectableIds = useMemo(
    () => getSelectableNodeIds(run.map, run.currentFloor, run.currentNodeId),
    [run.map, run.currentFloor, run.currentNodeId]
  );

  const actMeta = run.arceusMode
    ? (ARCEUS_ACT_TITLES[run.act] ?? ARCEUS_ACT_TITLES[1])
    : (ACT_TITLES[run.act] ?? ACT_TITLES[1]);

  const floors = useMemo(() => {
    const grouped = new Map<number, MapNode[]>();
    let maxFloor = 0;
    for (const node of run.map) {
      const list = grouped.get(node.floor) ?? [];
      list.push(node);
      grouped.set(node.floor, list);
      if (node.floor > maxFloor) maxFloor = node.floor;
    }
    return Array.from({ length: maxFloor }, (_, i) => i + 1).map((floor) => ({
      floor,
      nodes: grouped.get(floor) ?? [],
    }));
  }, [run.map]);

  const activeRowRef = useRef<HTMLDivElement | null>(null);
  const maxFloor = floors.length;
  const targetFloor = Math.min(maxFloor, run.currentFloor + 1);

  useEffect(() => {
    activeRowRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, [run.act, targetFloor]);

  return (
    <main className="map-screen">
      <div className="map-header">
        <div>
          <h2>{actMeta.name}</h2>
          <p>{actMeta.bossHint}</p>
        </div>
        <div className="map-legend">
          <span>⚔️ 野生</span>
          <span>💀 精英(掉道具)</span>
          <span>🎁 宝箱</span>
          <span>❓ 奇遇</span>
          <span>🏥 中心</span>
          <span>🏪 商店</span>
        </div>
      </div>

      <div className="map-canvas">
        <div className="map-rows">
          {floors.map(({ floor, nodes }) => {
            const isSingleBoss = nodes.length === 1;
            const renderNodeButton = (node: MapNode) => {
              const isSelectable = selectableIds.has(node.id);
              const isCurrent = run.currentNodeId === node.id;
              const isBoss = node.type.startsWith('boss_');
              const isElite = node.type === 'elite';
              const isTreasure = node.type === 'treasure';
              const isEvent = node.type === 'event';

              const classes = [
                'map-node',
                isBoss ? 'boss' : '',
                isElite ? 'node-elite' : '',
                isTreasure ? 'node-treasure' : '',
                isEvent ? 'node-event' : '',
                node.visited ? 'visited' : '',
                isCurrent ? 'current' : '',
                isSelectable ? 'selectable' : '',
              ]
                .filter(Boolean)
                .join(' ');

              return (
                <button
                  type="button"
                  className={classes}
                  disabled={!isSelectable}
                  onClick={() => onSelectNode(node.id)}
                >
                  {getNodeIcon(node.type)}
                  <span>{node.label}</span>
                </button>
              );
            };

            return (
              <div
                key={floor}
                ref={floor === targetFloor ? activeRowRef : undefined}
                className="map-row"
              >
                <div className="floor-tag">F{floor}</div>
                {isSingleBoss ? (
                  <div className="map-cell" style={{ gridColumn: '2 / span 3' }}>
                    {renderNodeButton(nodes[0])}
                  </div>
                ) : (
                  [0, 1, 2].map((col) => {
                    const node = nodes.find((n) => n.col === col);
                    if (!node) {
                      return <div key={col} className="map-cell" />;
                    }
                    return (
                      <div key={node.id} className="map-cell">
                        {renderNodeButton(node)}
                      </div>
                    );
                  })
                )}
              </div>
            );
          })}
        </div>
      </div>
    </main>
  );
};
