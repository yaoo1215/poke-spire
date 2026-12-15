import { MapNode, MapNodeType } from '../types/game';

interface FloorBlueprint {
  floor: number;
  nodes: { col: number; type: MapNodeType; label: string }[];
}

const FLOOR_BLUEPRINTS: FloorBlueprint[] = [
  {
    floor: 1,
    nodes: [
      { col: 0, type: 'battle', label: '草丛遭遇' },
      { col: 2, type: 'battle', label: '林间小径' },
    ],
  },
  {
    floor: 2,
    nodes: [
      { col: 0, type: 'battle', label: '野生遭遇' },
      { col: 1, type: 'shop', label: '友好商店' },
      { col: 2, type: 'battle', label: '野生遭遇' },
    ],
  },
  {
    floor: 3,
    nodes: [
      { col: 0, type: 'center', label: '宝可梦中心' },
      { col: 1, type: 'battle', label: '林地伏击' },
      { col: 2, type: 'center', label: '宝可梦中心' },
    ],
  },
  {
    floor: 4,
    nodes: [{ col: 1, type: 'boss_evo1', label: '首领战 · 大针蜂（进化节点）' }],
  },
  {
    floor: 5,
    nodes: [
      { col: 0, type: 'battle', label: '洞窟遭遇' },
      { col: 2, type: 'battle', label: '山道遭遇' },
    ],
  },
  {
    floor: 6,
    nodes: [
      { col: 0, type: 'shop', label: '友好商店' },
      { col: 1, type: 'battle', label: '双怪群袭' },
      { col: 2, type: 'center', label: '宝可梦中心' },
    ],
  },
  {
    floor: 7,
    nodes: [
      { col: 0, type: 'battle', label: '荒野遭遇' },
      { col: 1, type: 'center', label: '宝可梦中心' },
      { col: 2, type: 'battle', label: '荒野遭遇' },
    ],
  },
  {
    floor: 8,
    nodes: [{ col: 1, type: 'boss_evo2', label: '霸主战 · 比雕（终极进化）' }],
  },
  {
    floor: 9,
    nodes: [
      { col: 0, type: 'battle', label: '峻岭遭遇' },
      { col: 2, type: 'battle', label: '峡谷遭遇' },
    ],
  },
  {
    floor: 10,
    nodes: [
      { col: 0, type: 'battle', label: '精英双怪' },
      { col: 1, type: 'shop', label: '联盟商店' },
      { col: 2, type: 'battle', label: '精英双怪' },
    ],
  },
  {
    floor: 11,
    nodes: [
      { col: 0, type: 'center', label: '终战宝可梦中心' },
      { col: 2, type: 'center', label: '终战宝可梦中心' },
    ],
  },
  {
    floor: 12,
    nodes: [{ col: 1, type: 'final_boss', label: '关底首领 · 尼比巨岩王' }],
  },
];

export function generateTowerMap(): MapNode[] {
  const nodes: MapNode[] = [];
  const byFloor = new Map<number, MapNode[]>();

  for (const bp of FLOOR_BLUEPRINTS) {
    const floorNodes: MapNode[] = bp.nodes.map((n) => ({
      id: `f${bp.floor}_c${n.col}`,
      floor: bp.floor,
      col: n.col,
      type: n.type,
      label: n.label,
      nextIds: [],
      visited: false,
    }));
    byFloor.set(bp.floor, floorNodes);
    nodes.push(...floorNodes);
  }

  // Connect each floor cleanly to adjacent columns on the next floor
  for (let floor = 1; floor < FLOOR_BLUEPRINTS.length; floor++) {
    const current = byFloor.get(floor) ?? [];
    const next = byFloor.get(floor + 1) ?? [];

    for (const node of current) {
      if (next.length === 1) {
        node.nextIds = [next[0].id];
      } else if (current.length === 1) {
        node.nextIds = next.map((n) => n.id);
      } else {
        const linked = next.filter((n) => Math.abs(n.col - node.col) <= 1);
        node.nextIds = linked.length > 0 ? linked.map((n) => n.id) : [next[0].id];
      }
    }
  }

  return nodes;
}

export function getSelectableNodeIds(
  map: MapNode[],
  currentFloor: number,
  currentNodeId: string | null
): Set<string> {
  if (currentFloor === 0 || !currentNodeId) {
    return new Set(map.filter((n) => n.floor === 1).map((n) => n.id));
  }
  const current = map.find((n) => n.id === currentNodeId);
  if (!current) return new Set();
  return new Set(current.nextIds);
}
