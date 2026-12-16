import { EventDefinition } from '../types/game';

export const RANDOM_EVENTS: Record<string, EventDefinition> = {
  team_rocket_deal: {
    id: 'team_rocket_deal',
    title: '火箭队黑市摊位',
    icon: '🕶️',
    description: '两名穿黑衣的火箭队手下在洞穴阴影里低声招揽：“想要稀罕的携带道具？还是来比划比划抢走我们的赃款？”',
    choices: [
      {
        id: 'buy_relic',
        label: '暗中交易',
        detail: '花费 45 金币，随机获得 1 个携带道具',
        requiresGold: 45,
      },
      {
        id: 'rob_gold',
        label: '强行突袭',
        detail: '失去 12 点生命，夺走 90 金币',
      },
      {
        id: 'leave',
        label: '无视离开',
        detail: '安全离开，什么也不发生',
      },
    ],
  },
  move_tutor: {
    id: 'move_tutor',
    title: '山崖上的招式名师',
    icon: '🥋',
    description: '一位白发武道家正迎风演练招式：“小家伙火焰不错！愿意接受魔鬼特训，还是让我细心指点一招？”',
    choices: [
      {
        id: 'hard_train',
        label: '魔鬼特训',
        detail: '失去 8 点生命，随机将牌组中 2 张未升级的牌强化为「+」',
      },
      {
        id: 'pick_upgrade',
        label: '单招指点',
        detail: '免费挑选 1 张卡牌升级为「+」',
      },
      {
        id: 'leave',
        label: '礼貌告辞',
        detail: '恢复 8 点生命后继续赶路',
      },
    ],
  },
  snorlax_road: {
    id: 'snorlax_road',
    title: '挡路的沉睡卡比兽',
    icon: '😴',
    description: '一只巨大的卡比兽正躺在路中央打呼噜，身旁散落着旅行者留下的树果和包裹。',
    choices: [
      {
        id: 'feed_snorlax',
        label: '买树果喂它',
        detail: '花费 35 金币，最大生命 +10、回复 12 生命，并获赠 1 张随机树果/伤药牌',
        requiresGold: 35,
      },
      {
        id: 'loot_bag',
        label: '悄悄摸走包裹',
        detail: '随机获得 1 个携带道具，但被翻身压伤失去 11 点生命',
      },
      {
        id: 'nap_together',
        label: '靠着它小憩片刻',
        detail: '回复 25% 最大生命',
      },
    ],
  },
  wandering_deleter: {
    id: 'wandering_deleter',
    title: '流浪的忘光老爷爷',
    icon: '🧹',
    description: '“哎呀呀，背着太多没用的基础招式可爬不上石英高原哦！让我帮你精简牌组，或者把旧招式重塑一下？”',
    choices: [
      {
        id: 'free_remove',
        label: '免费忘却 1 张牌',
        detail: '永久移除牌组中任意 1 张牌（大幅提升抓牌质量）',
        requiresRemovableDeck: true,
      },
      {
        id: 'transform_card',
        label: '招式重塑',
        detail: '花费 30 金币，将选中的 1 张牌变成随机稀有技能牌',
        requiresGold: 30,
        requiresRemovableDeck: true,
      },
      {
        id: 'leave',
        label: '暂时不用',
        detail: '礼貌离开',
      },
    ],
  },
  berry_grove: {
    id: 'berry_grove',
    title: '幽暗森林的树果丛',
    icon: '🍓',
    description: '荆棘丛深处散发着诱人的甜香，似乎还藏着一张闪亮的招式学习器。',
    choices: [
      {
        id: 'eat_berries',
        label: '摘取外围甜树果',
        detail: '回复 32% 最大生命',
      },
      {
        id: 'pack_berries',
        label: '采集便携树果/伤药',
        detail: '免费获得 1 张随机 0 费消耗补给牌（好伤药 / 苹野果 / 木子果）',
      },
      {
        id: 'grab_tm',
        label: '伸手掏出学习器',
        detail: '失去 7 点生命，随机获得 1 张已升级的稀有技能牌',
      },
    ],
  },
  fossil_cave: {
    id: 'fossil_cave',
    title: '月见山深处化石堆',
    icon: '🪨',
    description: '坍塌的岩壁里露出了古代道具的微光，旁边散落着几颗值钱的金珠。',
    choices: [
      {
        id: 'dig_relic',
        label: '深入挖掘遗物',
        detail: '最大生命 -5，获得 1 个随机携带道具',
      },
      {
        id: 'take_nuggets',
        label: '拾取散落金珠',
        detail: '安全获得 60 金币',
      },
    ],
  },
  flame_shrine: {
    id: 'flame_shrine',
    title: '红莲岛古火祭坛',
    icon: '⛩️',
    description: '古老的石坛燃烧着不灭之火，你的尾巴火焰随之共鸣剧烈跳动起来。',
    choices: [
      {
        id: 'blood_oath',
        label: '以血淬火',
        detail: '失去 12 点生命，将牌组中所有「抓」全部强化为「抓+」并获得 1 张稀有火牌',
      },
      {
        id: 'warm_rest',
        label: '静心取暖',
        detail: '回复 18 点生命',
      },
    ],
  },
  injured_growlithe: {
    id: 'injured_growlithe',
    title: '受伤的野生卡蒂狗',
    icon: '🐕',
    description: '一只浑身焦痕的卡蒂狗躲在岩缝里，警惕却渴望帮助地看着你。',
    choices: [
      {
        id: 'share_vitality',
        label: '分担体力救治',
        detail: '失去 10 点生命，最大生命 +8，并随机获得 1 张已升级火系牌',
      },
      {
        id: 'give_potion',
        label: '留下金币买药',
        detail: '花费 35 金币，卡蒂狗衔来 1 个随机携带道具报答你',
        requiresGold: 35,
      },
      {
        id: 'leave',
        label: '悄悄离开',
        detail: '继续前进',
      },
    ],
  },
};

export function getEventDef(id: string): EventDefinition {
  return RANDOM_EVENTS[id] ?? RANDOM_EVENTS.berry_grove;
}
