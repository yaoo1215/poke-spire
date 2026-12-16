export type PokemonType = 'normal' | 'fire' | 'water' | 'grass' | 'dragon' | 'flying';

export type CardType = 'attack' | 'skill' | 'power';

export type CardRarity = 'starter' | 'common' | 'uncommon' | 'rare';

export type CardTarget = 'enemy' | 'all_enemies' | 'self';

export type CardPoolId = 'starter' | `type:${PokemonType}` | `signature:${string}`;

export interface CardValues {
  damage?: number;
  hits?: number;
  block?: number;
  heal?: number;
  selfDamage?: number;
  burn?: number;
  doubleBurn?: boolean;
  weak?: number;
  vulnerable?: number;
  strength?: number;
  draw?: number;
  energyGain?: number;
  burnTriggerTimes?: number;
  ignoreWeak?: boolean;
  bonusBlockIfTargetBurned?: number;
  sunnyBurnPerTurn?: number;
  extraDrawPerTurn?: number;
  comboFireRefund?: boolean;
  damagePerCardPlayed?: number; // +X damage per card already played this turn
  bonusHitIfCardsPlayed?: number; // extra hit if >= N cards already played this turn
}

export interface CardDefinition {
  id: string;
  name: string;
  pool: CardPoolId;
  element: PokemonType;
  cardType: CardType;
  rarity: CardRarity;
  archetypeTag?: '灼烧' | '猛火' | '疾翼' | '基础';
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
  sunnyBurn: number;
  tailwindDraw: number;
  thorns: number;
}

export interface PokemonStage {
  stageIndex: number;
  dexId: number;
  name: string;
  title: string;
  hpGain: number;
  abilityName: string;
  abilityDesc: string;
  allAttackFlatBonus: number;
  fireBonusFlat: number;
  blazeThreshold: number;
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

export type EnemyIntentType =
  | 'attack'
  | 'defend'
  | 'buff'
  | 'debuff'
  | 'attack_debuff'
  | 'attack_heal'
  | 'buff_defend';

export interface EnemyMove {
  id: string;
  name: string;
  intent: EnemyIntentType;
  damage?: number;
  hits?: number;
  block?: number;
  heal?: number;
  strength?: number;
  thorns?: number;
  applyWeak?: number;
  applyVulnerable?: number;
  desc: string;
}

export interface EnemyDefinition {
  id: string;
  dexId: number;
  name: string;
  tier: 'act1' | 'act2' | 'act3' | 'elite1' | 'elite2' | 'elite3' | 'boss';
  maxHp: number;
  goldMin: number;
  goldMax: number;
  moves: EnemyMove[];
}

export interface TrainerEncounter {
  id: string;
  trainerName: string;
  trainerTitle: string;
  roster: string[]; // 3 Pokémon fought sequentially (relay battle)
  goldReward: number;
  isChampion?: boolean;
  isSecretRed?: boolean;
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
  isElite: boolean;
}

export interface HeldItemDefinition {
  id: string;
  name: string;
  price: number;
  icon: string;
  description: string;
}

export type MapNodeType =
  | 'battle'
  | 'elite'
  | 'treasure'
  | 'event'
  | 'center'
  | 'shop'
  | 'boss_lorelei'
  | 'boss_bruno'
  | 'boss_agatha'
  | 'boss_lance'
  | 'boss_champion'
  | 'boss_red';

export interface MapNode {
  id: string;
  act: number; // 1 to 4
  floor: number; // relative floor inside current act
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
  targetId: string;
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
  cardsPlayedThisTurn: number;
  focusSashUsed: boolean;
  sitrusUsed: boolean;
  phase: 'player_turn' | 'victory' | 'defeat';
  log: CombatLogEntry[];
  popups: FloatingPopup[];
  isBossFight: boolean;
  isEliteFight: boolean;
  nodeType: MapNodeType;
  // Trainer 3-Pokémon relay battle fields
  trainerId?: string;
  trainerName?: string;
  trainerTitle?: string;
  relayQueue: string[];
  relayTotal: number;
  relayDefeated: number;
  relayBanner?: string | null;
  lastAnimKey: number;
  playerAnim: 'idle' | 'attack' | 'hit';
  hitEnemyUids: string[];
}

export interface RewardState {
  gold: number;
  cardChoices: CardDefinition[];
  itemReward?: HeldItemDefinition;
  goldClaimed: boolean;
  cardClaimed: boolean;
  itemClaimed: boolean;
  fullHealApplied?: boolean;
  pendingEvolutionToStage?: number;
  evolutionCardChoices?: CardDefinition[];
  advanceToAct?: number;
  unlockRedChallenge?: boolean;
}

export interface TreasureState {
  gold: number;
  itemChoices: HeldItemDefinition[];
  claimed: boolean;
}

export interface EventChoice {
  id: string;
  label: string;
  detail: string;
  requiresGold?: number;
  requiresRemovableDeck?: boolean;
}

export interface EventDefinition {
  id: string;
  title: string;
  icon: string;
  description: string;
  choices: EventChoice[];
}

export interface ActiveEventState {
  defId: string;
  resolvedText: string | null;
  pickingCardMode?: 'upgrade' | 'remove' | 'transform' | null;
}

export interface ShopState {
  cards: { def: CardDefinition; price: number; sold: boolean }[];
  items: { def: HeldItemDefinition; price: number; sold: boolean }[];
  removePrice: number;
  removedCard: boolean;
}

export interface MetaProgress {
  maxUnlockedAscension: number; // 0..5
  clearedAscensions: number[];
  redDefeated: boolean;
  totalRuns: number;
  totalWins: number;
}

export type GameScreen =
  | 'title'
  | 'map'
  | 'combat'
  | 'reward'
  | 'evolution'
  | 'center'
  | 'shop'
  | 'treasure'
  | 'event'
  | 'red_invite'
  | 'victory'
  | 'defeat';

export interface RunState {
  screen: GameScreen;
  ascension: number; // 0..5
  act: number; // 1..4
  pokemonLineId: string;
  stageIndex: number; // 0..3 (Charmander -> Charmeleon -> Charizard -> Mega Charizard X)
  hp: number;
  maxHp: number;
  gold: number;
  deck: CardInstance[];
  items: string[];
  map: MapNode[];
  currentFloor: number; // floor inside current act (0 before starting)
  totalFloorsCleared: number;
  currentNodeId: string | null;
  combat: CombatState | null;
  reward: RewardState | null;
  shop: ShopState | null;
  treasure: TreasureState | null;
  activeEvent: ActiveEventState | null;
  seenEventIds: string[];
  defeatedRed: boolean;
  stats: {
    enemiesDefeated: number;
    elitesDefeated: number;
    cardsPlayed: number;
    turnsTaken: number;
  };
}
