import React, { useEffect, useMemo, useRef } from 'react';
import { Crown, HeartPulse, ShoppingBag, Swords } from 'lucide-react';
import { getSelectableNodeIds } from '../engine/mapGenerator';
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
    case 'boss_evo1':
    case 'boss_evo2':
    case 'final_boss':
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

  const activeRowRef = useRef<HTMLDivElement | null>(null);
  const targetFloor = Math.min(12, run.currentFloor + 1);

  useEffect(() => {
    activeRowRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, [targetFloor]);

  const floors = useMemo(() => {
    const grouped = new Map<number, MapNode[]>();
    for (const node of run.map) {
      const list = grouped.get(node.floor) ?? [];
      list.push(node);
      grouped.set(node.floor, list);
    }
    return Array.from({ length: 12 }, (_, i) => i + 1).map((floor) => ({
      floor,
      nodes: grouped.get(floor) ?? [],
    }));
  }, [run.map]);

  return (
    <main className="map-screen">
      <div className="map-header">
        <div>
          <h2>关都试炼之塔 · 选择下一层路线</h2>
          <p>第 4 层与第 8 层首领战胜利后将触发进化；第 12 层为最终首领战。</p>
        </div>
        <div className="map-legend">
          <span>⚔️ 野生遭遇</span>
          <span>🏥 宝可梦中心</span>
          <span>🏪 友好商店</span>
          <span>👑 首领/进化节点</span>
        </div>
      </div>

      <div className="map-canvas">
        <div className="map-rows">
          {floors.map(({ floor, nodes }) => {
            const isSingleBoss = nodes.length === 1;
            const renderNodeButton = (node: MapNode) => {
              const isSelectable = selectableIds.has(node.id);
              const isCurrent = run.currentNodeId === node.id;
              const isBoss =
                node.type === 'boss_evo1' ||
                node.type === 'boss_evo2' ||
                node.type === 'final_boss';

              const classes = [
                'map-node',
                isBoss ? 'boss' : '',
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
