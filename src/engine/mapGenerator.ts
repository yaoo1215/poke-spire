import { getAscensionInfo } from '../data/ascension';
import { MapNode, MapNodeType } from '../types/game';

interface FloorBlueprint {
  floor: number;
  nodes: { col: number; type: MapNodeType; label: string }[];
}

export const ACT_TITLES: Record<number, { name: string; subtitle: string; bossHint: string }> = {
  1: {
    name: '第一区域 · 常磐森林与月见山',
    subtitle: '构筑流派雏形，挑战关都冰系四天王',
    bossHint: '关底首领：四天王 · 科拿（3 只冰系车轮战）→ 触发一阶进化',
  },
  2: {
    name: '第二区域 · 岩山隧道与黄金道',
    subtitle: '猎杀精英获取携带道具，打磨核心卡组',
    bossHint: '关底首领：四天王 · 希巴（3 只格斗/岩车轮战）→ 触发终阶进化',
  },
  3: {
    name: '第三区域 · 紫苑幽灵塔与冠军之路',
    subtitle: '精简废牌、升级核心招式，冲击终极觉醒',
    bossHint: '关底首领：四天王 · 菊子（3 只幽灵/毒车轮战）→ 触发 Mega 觉醒',
  },
  4: {
    name: '终极区域 · 石英高原联盟殿堂',
    subtitle: '最后整备，直面御龙天王与关都联盟冠军！',
    bossHint: '连战：四天王 · 阿渡 ➔ 满血恢复 ➔ 冠军 · 青绿',
  },
};

export const ARCEUS_ACT_TITLES: Record<number, { name: string; subtitle: string; bossHint: string }> = {
  1: {
    name: '第一神域 · 时间回廊',
    subtitle: '构筑神域流派，途中随机事件有概率邂逅三圣兽！',
    bossHint: '关底守护者：💎 时间之神 · 帝牙卢卡 → 触发一阶进化',
  },
  2: {
    name: '第二神域 · 裂空星界',
    subtitle: '猎杀精英搜集道具，突破时空守护者的试炼',
    bossHint: '关底守护者：🌌 空间之神 · 帕路奇亚 → 触发终阶进化',
  },
  3: {
    name: '第三神域 · 毁坏世界',
    subtitle: '整备完全体卡组，突破反转世界直面创世神！',
    bossHint: '关底守护者：🌑 反转之神 · 骑拉帝纳 → 终极觉醒 ➔ 满血直面阿尔宙斯！',
  },
};

function getActBlueprints(act: number, extraElite: boolean, arceusMode = false): FloorBlueprint[] {
  if (act === 1) {
    return [
      {
        floor: 1,
        nodes: [
          { col: 0, type: 'battle', label: '常磐草丛' },
          { col: 2, type: 'battle', label: '林间小径' },
        ],
      },
      {
        floor: 2,
        nodes: [
          { col: 0, type: 'event', label: '未知奇遇' },
          { col: 1, type: 'battle', label: '野生遭遇' },
          { col: 2, type: 'shop', label: '友好商店' },
        ],
      },
      {
        floor: 3,
        nodes: [
          { col: 0, type: 'battle', label: '林地伏击' },
          { col: 1, type: 'elite', label: '精英首领' },
          { col: 2, type: 'event', label: '未知奇遇' },
        ],
      },
      {
        floor: 4,
        nodes: [
          { col: 0, type: 'center', label: '宝可梦中心' },
          { col: 1, type: 'treasure', label: '神秘宝箱' },
          { col: 2, type: 'center', label: '宝可梦中心' },
        ],
      },
      {
        floor: 5,
        nodes: [
          { col: 0, type: extraElite ? 'elite' : 'battle', label: extraElite ? '精英首领' : '山道遭遇' },
          { col: 1, type: 'shop', label: '友好商店' },
          { col: 2, type: 'battle', label: '洞窟遭遇' },
        ],
      },
      {
        floor: 6,
        nodes: [
          { col: 0, type: 'event', label: '未知奇遇' },
          { col: 1, type: 'battle', label: '双怪伏击' },
          { col: 2, type: 'elite', label: '精英首领' },
        ],
      },
      {
        floor: 7,
        nodes: [
          { col: 0, type: 'center', label: '宝可梦中心' },
          { col: 2, type: 'center', label: '宝可梦中心' },
        ],
      },
      {
        floor: 8,
        nodes: [
          arceusMode
            ? { col: 1, type: 'boss_dialga', label: '💎 时间守护者 · 帝牙卢卡' }
            : { col: 1, type: 'boss_lorelei', label: '四天王 · 科拿（3只车轮战）' },
        ],
      },
    ];
  }

  if (act === 2) {
    return [
      {
        floor: 1,
        nodes: [
          { col: 0, type: 'battle', label: '岩山隧道' },
          { col: 2, type: 'battle', label: '黄金荒道' },
        ],
      },
      {
        floor: 2,
        nodes: [
          { col: 0, type: 'event', label: '未知奇遇' },
          { col: 1, type: 'shop', label: '友好商店' },
          { col: 2, type: 'battle', label: '野生遭遇' },
        ],
      },
      {
        floor: 3,
        nodes: [
          { col: 0, type: 'elite', label: '精英首领' },
          { col: 1, type: 'battle', label: '双怪群袭' },
          { col: 2, type: 'event', label: '未知奇遇' },
        ],
      },
      {
        floor: 4,
        nodes: [
          { col: 0, type: 'center', label: '宝可梦中心' },
          { col: 1, type: 'treasure', label: '神秘宝箱' },
          { col: 2, type: 'shop', label: '友好商店' },
        ],
      },
      {
        floor: 5,
        nodes: [
          { col: 0, type: 'battle', label: '险峻山道' },
          { col: 1, type: 'elite', label: '精英首领' },
          { col: 2, type: extraElite ? 'elite' : 'event', label: extraElite ? '精英首领' : '未知奇遇' },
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
          { col: 0, type: 'center', label: '宝可梦中心' },
          { col: 2, type: 'center', label: '宝可梦中心' },
        ],
      },
      {
        floor: 8,
        nodes: [
          arceusMode
            ? { col: 1, type: 'boss_palkia', label: '🌌 空间守护者 · 帕路奇亚' }
            : { col: 1, type: 'boss_bruno', label: '四天王 · 希巴（3只车轮战）' },
        ],
      },
    ];
  }

  if (act === 3) {
    return [
      {
        floor: 1,
        nodes: [
          { col: 0, type: 'battle', label: '幽灵回廊' },
          { col: 2, type: 'battle', label: '冠军之路' },
        ],
      },
      {
        floor: 2,
        nodes: [
          { col: 0, type: 'event', label: '未知奇遇' },
          { col: 1, type: 'battle', label: '双怪伏击' },
          { col: 2, type: 'shop', label: '联盟商店' },
        ],
      },
      {
        floor: 3,
        nodes: [
          { col: 0, type: 'elite', label: '精英首领' },
          { col: 1, type: 'event', label: '未知奇遇' },
          { col: 2, type: 'elite', label: '精英首领' },
        ],
      },
      {
        floor: 4,
        nodes: [
          { col: 0, type: 'center', label: '宝可梦中心' },
          { col: 1, type: 'treasure', label: '联盟秘宝' },
          { col: 2, type: 'shop', label: '联盟商店' },
        ],
      },
      {
        floor: 5,
        nodes: [
          { col: 0, type: 'battle', label: '幽暗深处' },
          { col: 1, type: 'elite', label: '精英首领' },
          { col: 2, type: 'battle', label: '冠军试炼' },
        ],
      },
      {
        floor: 6,
        nodes: [
          { col: 0, type: 'shop', label: '联盟商店' },
          { col: 1, type: 'event', label: '未知奇遇' },
          { col: 2, type: 'center', label: '宝可梦中心' },
        ],
      },
      {
        floor: 7,
        nodes: [
          { col: 0, type: 'center', label: '宝可梦中心' },
          { col: 2, type: 'center', label: '宝可梦中心' },
        ],
      },
      {
        floor: 8,
        nodes: [
          arceusMode
            ? { col: 1, type: 'boss_giratina', label: '🌑 反转守护者 · 骑拉帝纳' }
            : { col: 1, type: 'boss_agatha', label: '四天王 · 菊子（3只车轮战）' },
        ],
      },
    ];
  }

  // Act 4: 石英高原终局殿堂（整备 -> 阿渡 -> 满血 -> 冠军青绿）
  return [
    {
      floor: 1,
      nodes: [
        { col: 0, type: 'shop', label: '石英高原商店' },
        { col: 1, type: 'treasure', label: '联盟冠军补给箱' },
        { col: 2, type: 'center', label: '石英宝可梦中心' },
      ],
    },
    {
      floor: 2,
      nodes: [{ col: 1, type: 'boss_lance', label: '四天王 · 阿渡（3只龙系车轮战）' }],
    },
    {
      floor: 3,
      nodes: [{ col: 1, type: 'boss_champion', label: '关都联盟冠军 · 青绿（最终决战）' }],
    },
  ];
}

export function generateActMap(act: number, ascension: number, arceusMode = false): MapNode[] {
  const asc = getAscensionInfo(ascension);
  const blueprints = getActBlueprints(act, asc.extraElite, arceusMode);
  const nodes: MapNode[] = [];
  const byFloor = new Map<number, MapNode[]>();

  for (const bp of blueprints) {
    const floorNodes: MapNode[] = bp.nodes.map((n) => ({
      id: `a${act}_f${bp.floor}_c${n.col}`,
      act,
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

  for (let floor = 1; floor < blueprints.length; floor++) {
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
