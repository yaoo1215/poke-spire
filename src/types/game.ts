export type PokemonType = 'normal' | 'fire' | 'water' | 'grass' | 'dragon' | 'flying';

export type CardType = 'attack' | 'skill' | 'power';

export type CardRarity = 'starter' | 'common' | 'uncommon' | 'rare';

export type CardTarget = 'enemy' | 'all_enemies' | 'self';

export type CardPoolId = 'starter' | `type:${PokemonType}` | `signature:${string}`;

export interface CardValues {
  damage?: number;
  hits?: number;
  block?: number;
  burn?: number;
  weak?: number;
  vulnerable?: number;
  strength?: number;
  draw?: number;
  energyGain?: number;
  burnTriggerTimes?: number;
  ignoreWeak?: boolean;
  bonusBlockIfTargetBurned?: number;
  sunnyBurnPerTurn?: number;
  comboFireRefund?: boolean;
}

export interface CardDefinition {
  id: string;
  name: string;
  pool: CardPoolId;
  element: PokemonType;
  cardType: CardType;
  rarity: CardRarity;
  cost: number;
  upgradedCost?: number;
  target: CardTarget;
  exhaust?: boolean;
  base: CardValues;
  upgraded: CardValues;
  description: (upgraded: boolean) => string;
}

export interface CardInstance {
  uid: string;
  defId: string;
  upgraded: boolean;
}

export interface StatusEffects {
  burn: number;
  strength: number;
  vulnerable: number;
  weak: number;
  sunnyBurn: number; // Power effect: apply Burn to all enemies each turn
}

export interface PokemonStage {
  stageIndex: number;
  dexId: number;
  name: string;
  title: string;
  hpGain: number; // stage 0 is base maxHp, stage 1/2 are bonuses on evolution
  abilityName: string;
  abilityDesc: string;
  fireBonusFlat: number;
  blazeThreshold: number; // e.g. 0.5 means <= 50% HP
  blazeBonus: number;
  startStrength: number;
}

export interface PlayablePokemonLine {
  id: string;
  primaryType: PokemonType;
  sharedCardPools: CardPoolId[];
  signatureCardPool: CardPoolId;
  starterDeckDefIds: string[];
  stages: PokemonStage[];
}

export type EnemyIntentType = 'attack' | 'defend' | 'buff' | 'debuff' | 'attack_debuff' | 'attack_heal' | 'buff_defend';

export interface EnemyMove {
  id: string;
  name: string;
  intent: EnemyIntentType;
  damage?: number;
  hits?: number;
  block?: number;
  heal?: number;
  strength?: number;
  applyWeak?: number;
  applyVulnerable?: number;
  desc: string;
}

export interface EnemyDefinition {
  id: string;
  dexId: number;
  name: string;
  tier: 'early' | 'mid' | 'boss1' | 'boss2' | 'final_boss';
  maxHp: number;
  goldMin: number;
  goldMax: number;
  moves: EnemyMove[];
}

export interface EnemyInstance {
  uid: string;
  defId: string;
  dexId: number;
  name: string;
  hp: number;
  maxHp: number;
  block: number;
  statuses: StatusEffects;
  moveIndex: number;
  currentMove: EnemyMove;
  isBoss: boolean;
}

export interface HeldItemDefinition {
  id: string;
  name: string;
  price: number;
  icon: string;
  description: string;
}

export type MapNodeType = 'battle' | 'center' | 'shop' | 'boss_evo1' | 'boss_evo2' | 'final_boss';

export interface MapNode {
  id: string;
  floor: number; // 1 to 12
  col: number; // 0 to 2
  type: MapNodeType;
  label: string;
  nextIds: string[];
  visited: boolean;
}

export interface CombatLogEntry {
  id: number;
  text: string;
  tone?: 'damage' | 'block' | 'burn' | 'heal' | 'system';
}

export interface FloatingPopup {
  id: number;
  targetId: string; // 'player' or enemy uid
  text: string;
  color: string;
}

export interface CombatState {
  turn: number;
  energy: number;
  maxEnergy: number;
  playerBlock: number;
  playerStatuses: StatusEffects;
  drawPile: CardInstance[];
  hand: CardInstance[];
  discardPile: CardInstance[];
  exhaustPile: CardInstance[];
  enemies: EnemyInstance[];
  selectedCardUid: string | null;
  playedFireThisTurn: boolean;
  playedSkillThisTurn: boolean;
  focusSashUsed: boolean;
  phase: 'player_turn' | 'enemy_turn' | 'victory' | 'defeat';
  log: CombatLogEntry[];
  popups: FloatingPopup[];
  isBossFight: boolean;
  nodeType: MapNodeType;
}

export interface RewardState {
  gold: number;
  cardChoices: CardDefinition[];
  itemReward?: HeldItemDefinition;
  goldClaimed: boolean;
  cardClaimed: boolean;
  itemClaimed: boolean;
  pendingEvolutionToStage?: number;
  evolutionCardChoices?: CardDefinition[];
}

export interface ShopState {
  cards: { def: CardDefinition; price: number; sold: boolean }[];
  items: { def: HeldItemDefinition; price: number; sold: boolean }[];
  removePrice: number;
  removedCard: boolean;
}

export type GameScreen =
  | 'title'
  | 'map'
  | 'combat'
  | 'reward'
  | 'evolution'
  | 'center'
  | 'shop'
  | 'victory'
  | 'defeat';

export interface RunState {
  screen: GameScreen;
  pokemonLineId: string;
  stageIndex: number;
  hp: number;
  maxHp: number;
  gold: number;
  deck: CardInstance[];
  items: string[]; // HeldItemDefinition IDs
  map: MapNode[];
  currentFloor: number; // 0 before starting floor 1
  currentNodeId: string | null;
  combat: CombatState | null;
  reward: RewardState | null;
  shop: ShopState | null;
  stats: {
    enemiesDefeated: number;
    cardsPlayed: number;
    turnsTaken: number;
  };
}
