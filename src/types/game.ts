export type PokemonType =
  | 'normal'
  | 'fire'
  | 'water'
  | 'ice'
  | 'grass'
  | 'poison'
  | 'dragon'
  | 'flying'
  | 'electric'
  | 'rock'
  | 'ghost'
  | 'psychic'
  | 'fairy'
  | 'status';

export type CardType = 'attack' | 'skill' | 'power' | 'status';

export type CardRarity = 'starter' | 'common' | 'uncommon' | 'rare' | 'status';

export type CardTarget = 'enemy' | 'all_enemies' | 'self';

export type CardPoolId =
  | 'starter'
  | 'universal'
  | 'consumable'
  | 'status'
  | 'token'
  | 'hooh_shared'
  | `type:${PokemonType}`
  | `signature:${string}`;

export type ArchetypeTag =
  | '基础'
  | '通用'
  | '补给'
  | '污染'
  | '灼烧'
  | '猛火'
  | '疾翼'
  | '铁壁'
  | '水压'
  | '冰控'
  | '剧毒'
  | '寄生'
  | '催眠'
  | '亡魂'
  | '诅咒'
  | '幻影'
  | '占卜'
  | '念力'
  | '威压'
  | '逆转'
  | '替身'
  | '绞杀'
  | '恩赐'
  | '畏缩'
  | '挥指'
  | '圣火'
  | '虹光'
  | '三圣';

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
  damagePerCardPlayed?: number;
  bonusHitIfCardsPlayed?: number;
  // Water / Ice mechanics
  doubleBlock?: boolean;
  damageEqualToBlock?: boolean;
  waterPressure?: number;
  damagePerWaterPressure?: number;
  consumeWaterPressureDmgPerStack?: number;
  waterPressurePerTurn?: number;
  frost?: number;
  dispelEnemyBuffs?: boolean;
  tempThorns?: number;
  // Grass / Poison / Sleep mechanics
  poison?: number;
  doubleDmgIfPoisoned?: boolean;
  bonusPoisonIfPoisoned?: number;
  venomMistPerTurn?: number;
  leechSeed?: number;
  leechSeedTurns?: number;
  lifestealRatio?: number;
  ingrainRegen?: number;
  sleepTurns?: number;
  sleepBonusStrength?: number;
  sleepNextTurnEnergy?: number;
  delayedSolarBeamDmg?: number;
  nextTurnEnergy?: number;
  // Universal / Consumable / Status mechanics
  nextAttackBonusPct?: number;
  cleansePlayerDebuffs?: boolean;
  exhaustStatusInHand?: boolean;
  endTurnSelfDamage?: number;
  onDrawWeak?: number;
  // Ghost / Gengar mechanics
  curse?: number;
  fixedTrueDamage?: number;
  bonusPerExhaust?: number;
  bonusPerExhaustCap?: number;
  doubleIfDebuffed?: boolean;
  consumeCurseDmgPerStack?: number;
  perishSongTurns?: number;
  perishSongBaseDmg?: number;
  perishSongPerCurse?: number;
  exhaustLeftmostFromHand?: number;
  exhaustLeftmostForBonusHit?: number;
  exhaustAllOtherHandDmgPerCard?: number;
  bonusDrawIfTargetCursed?: number;
  addTokenToHand?: { cardId: string; count: number };
  confuse?: number;
  sealIntent?: boolean;
  intangible?: number;
  delayedPhantomDmg?: number;
  destinyBond?: boolean;
  netherGateDmg?: number;
  sleepBonusDouble?: boolean;
  bonusDmgPerStatusType?: number;
  doubleIfIntangible?: boolean;
  bonusPerStatusStack?: number;
  bonusPerStatusStackCap?: number;
  detonateStatus?: boolean;
  detonateAllIfIntangible?: boolean;
  // Psychic / Mewtwo mechanics
  scry?: number;
  psyPower?: number;
  discardLeftmostUpTo?: number;
  blockPerDiscard?: number;
  psyPowerPerDiscard?: number;
  copyNonRareToDrawTop?: boolean;
  copyDiscountToZero?: boolean;
  autoScryPerTurn?: number;
  scryDiscardDmg?: number;
  bonusPsyPowerIfTargetSuppressed?: number;
  doublePsyPowerScaling?: boolean;
  psyPowerScalingMult?: number;
  ignoreEnemyBlock?: boolean;
  refundEnergyOnKill?: number;
  keepPsyPower?: boolean;
  drawIfPsyPowerAtLeast?: number;
  damagePerHandCard?: number;
  psyPowerPerStackBonus?: number;
  retainPsyPowerCap?: number;
  suppress?: number;
  suppressAllEnemies?: number;
  reduceAttackHitsOrVuln?: boolean;
  convertEnemyIntentToSuppress?: boolean;
  stunIfAttackReducedToZero?: boolean;
  // Grass / Snivy-Serperior (Contrary / Substitute / Execute) mechanics
  reverse?: {
    strengthLoss?: number;
    nextTurnEnergyLoss?: number;
  };
  substitute?: number;
  subTriggersLeechDrain?: boolean;
  bonusIfTargetAboveHalf?: boolean;
  bonusVulnIfSubstitute?: number;
  executeBelowPct?: number;
  executeBossCap?: number;
  // Fairy / Togepi-Togekiss (Retain / Serene Grace / Flinch / Metronome) mechanics
  retainEndTurnHeal?: number;
  doubleBlessingDamage?: boolean;
  doubleDmgIfBlessedAtLeast?: number;
  paralyzeTurns?: number;
  flinch?: boolean;
  flinchIfBlessed?: boolean;
  cleanseAndDrawIfBlessed?: boolean;
  bonusHitIfBlessed?: boolean;
  retainBlockPerCard?: number;
  retainWeakPerCard?: number;
  metronomeCasts?: number;
  metronomeUpgraded?: boolean;
  metronomeHighRarityIfBlessed?: boolean;
  metronomeBonusCastIfBlessed?: number;
  drawAndEnergyIfBlessed?: boolean;
  encoreLastCard?: boolean;
  blessAllOtherHand?: number;
  firstBlessedDrawEnergy?: boolean;
  // Fire/Flying / Ho-Oh mechanics
  burnIfHpAbovePct?: { pct: number; burn: number };
  bonusStrengthIfTargetBurned?: number;
  cleanseDebuffCount?: number;
  drawIfCleansed?: boolean;
  burnAwayBonusPerDebuff?: number;
  burnAwayBlockPerDebuff?: number;
  exhaustOneStatusInHand?: boolean;
  grantSacredAshRevive?: number;
  rainbowWingsDmg?: number;
  rainbowWingsBurn?: number;
}

export interface CardDefinition {
  id: string;
  name: string;
  pool: CardPoolId;
  extraPools?: CardPoolId[];
  element: PokemonType;
  cardType: CardType;
  rarity: CardRarity;
  archetypeTag?: ArchetypeTag;
  icon?: string;
  cost: number;
  upgradedCost?: number;
  target: CardTarget;
  exhaust?: boolean;
  unplayable?: boolean;
  ethereal?: boolean;
  base: CardValues;
  upgraded: CardValues;
  description: (upgraded: boolean) => string;
}

export interface CardInstance {
  uid: string;
  defId: string;
  upgraded: boolean;
  combatCostOverride?: number;
  blessingStacks?: number;
  blessedDiscountApplied?: boolean;
}

export interface StatusEffects {
  burn: number;
  strength: number;
  vulnerable: number;
  weak: number;
  sunnyBurn: number;
  tailwindDraw: number;
  thorns: number;
  // Water / Ice
  waterPressure: number;
  waterPressurePerTurn: number;
  tempThorns: number;
  frost: number; // Enemy: reaches threshold (6 + 2*freezeCount) -> Frozen (skip 1 turn)
  frozen: number; // Enemy: skips turn, does NOT wake on damage; cannot stack frost while frozen
  freezeCount: number; // Enemy: times already frozen this fight (threshold scales +2 each time)
  freezeImmune: number; // Enemy: turns of frost immunity after thawing (prevents perma-freeze)
  // Grass / Poison / Sleep
  poison: number; // Enemy: true damage ignoring block, +1 stack per turn while active
  poisonTurns: number; // Enemy: 4-turn forced detox window (reapplying poison stacks without refreshing turns)
  venomMist: number; // Player power: apply X poison to all enemies every 3 cards played
  leechSeed: number; // Enemy: drains X HP to player each enemy turn
  leechSeedTurns: number; // Enemy: remaining turns of leech seed
  ingrain: number; // Player power: heal X + block X end of turn
  sleep: number; // Enemy: up to 3 turns, wakes immediately on ANY damage!
  nextTurnEnergy: number; // Player: extra (or penalty) energy next turn
  nextAttackBonusPct: number; // Player: Focus Energy (+50% / +75% on next attack this turn)
  // Ghost / Gengar mechanics
  curse: number; // Enemy: non-decaying stack harvested by Spite / Perish Song / Hex
  confused: number; // Enemy: next attack hits itself for 50% damage
  perishCount: number; // Enemy: Perish Song countdown (triggers true dmg on reaching 0)
  perishBaseDmg: number;
  perishPerCurse: number;
  intangible: number; // Player: reduces every incoming attack hit to 1 during enemy turn
  destinyBond: boolean; // Player: reflects actual HP damage taken from each hit back to attacker
  netherGate: number; // Player power: deals X dmg to random alive enemy on every card exhaust
  // Psychic / Mewtwo mechanics
  psyPower: number; // Player: next attack gains +3 (+5/+6 with overload) per stack
  psyPowerPerStackBonus: number; // Player power: extra dmg per psyPower stack (+2/+3)
  retainPsyPowerCap: number; // Player power: retains up to X psyPower at end of turn
  autoScryPerTurn: number; // Player power: Scry X at start of each turn
  scryDiscardDmg: number; // Player power: deal X dmg to random enemy per card discarded in Scry
  suppression: number; // Enemy: reduces attack damage by X this turn
  hitPenalty: number; // Enemy: reduces multi-hit count this turn (min 1)
  dominionStun: number; // Enemy: skips next turn (from Absolute Dominion)
  // Snivy / Serperior mechanics
  substitute: number; // Player: blocks next enemy attack hit (max 2 stacks); also blocks enemy Weak/Vulnerable
  emeraldThrone: number; // Player power: triggers bonus leech seed drain whenever Substitute blocks an attack
  // Fairy / Togepi-Togekiss mechanics
  sacredVeilBlock: number; // Player power: block gained per card retained at end of turn
  sacredVeilWeak: number; // Player power: weak applied to random enemy per card retained
  luckyChant: number; // Player power: draw + energy on first blessed card played each turn
  paralyze: number; // Enemy: turns of paralysis (-20% attack dmg, enables Flinch stun)
  flinch: number; // Enemy: halves attack dmg this turn
  flinchStun: number; // Enemy: skips this turn (from Flinch + Paralyze, once per enemy per combat)
  flinchStunnedOnce?: boolean; // Enemy: tracks whether already skipped once by Flinch
  // Ho-Oh mechanics
  rainbowWingsDmg: number; // Player power: deals X dmg to all enemies when healing
  rainbowWingsBurn: number; // Player power: applies Y burn to all enemies when healing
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
  // Water line ability
  blockRetainCap: number;
  shieldedWaterBonus: number;
  // Grass line ability
  postBattleHeal: number;
  overhealToBlock: boolean;
  healSplashDamage: number;
  // Ghost line ability
  exhaustCurse?: number;
  exhaustBlock?: number;
  cursedGhostBonus?: number;
  startEnemyCurse?: number;
  intangibleEveryNTurns?: number;
  intangibleStatusDmgBonusPct?: number;
  intangibleEntryCurse?: number;
  intangibleEntryDetonateDots?: boolean;
  intangibleEntryCurseDmgPerStack?: number;
  intangibleAttackHeal?: number;
  // Psychic / Mewtwo line ability
  turnStartPsyPower?: number;
  scryDiscardBlock?: number;
  turnStartExtraDraw?: number;
  suppressBonus?: number;
  // Snivy / Serperior line ability & Terastal
  reversalsPerTurn?: number;
  contraryCooldownTurns?: number;
  reversalBonus?: number;
  startSubstitute?: number;
  isTerastal?: boolean;
  terastalType?: PokemonType;
  // Fairy / Togepi-Togekiss line ability (Serene Grace)
  retainLimit?: number;
  retainBlessingStacks?: number;
  blessingDmgPerStack?: number;
  blessingBlockPerStack?: number;
  blessingHealPerStack?: number;
  blessedCostDiscount?: boolean;
  startRandomBlessedCards?: number;
  // Ho-Oh line ability
  sacredAshRevives?: number;
  rainbowOnHealOrCleanse?: boolean;
}

export interface PlayablePokemonLine {
  id: string;
  primaryType: PokemonType;
  types: PokemonType[];
  tagline: string;
  accentColor: string;
  sharedCardPools: CardPoolId[];
  signatureCardPool: CardPoolId;
  starterDeckDefIds: string[];
  branchEvolutionStages?: number[]; // e.g., [1, 2] for Mega Mewtwo X vs Mega Mewtwo Y
  singleEvolutionOnly?: boolean;
  noEvolution?: boolean;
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

export type EnemyPassiveId =
  | 'shell_armor'
  | 'no_guard'
  | 'cursed_body'
  | 'multiscale'
  | 'torrent_armor'
  | 'thick_fat'
  | 'psychic_barrier'
  | 'mind_control'
  | 'arceus_multitype';

export type ArceusPlateId = 'flame' | 'iron_meadow' | 'zap_icicle' | 'mind_spooky';

export type BeastId = 'raikou' | 'entei' | 'suicune';

export type CreationBlessingId =
  | 'relic_gold'
  | 'forge_uncommon'
  | 'rare_hp'
  | 'golden_temple'
  | 'purify_deck'
  | 'divine_supply';

export interface EnemyPassiveDef {
  id: EnemyPassiveId;
  name: string;
  icon: string;
  desc: string;
}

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
  addStatusCard?: {
    cardId: string;
    count: number;
  };
  // Constrained weighted random AI parameters
  weight?: number;
  maxConsecutive?: number;
  opener?: boolean;
  cooldown?: number;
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
  passive?: EnemyPassiveDef;
  moves: EnemyMove[];
}

export interface TrainerEncounter {
  id: string;
  trainerName: string;
  trainerTitle: string;
  roster: string[];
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
  isMirror?: boolean;
  customMoves?: EnemyMove[];
  passive?: EnemyPassiveDef;
  passiveCounter: number;
  multiscaleReady: boolean;
  lastMoveId: string | null;
  consecutiveCount: number;
  moveCooldowns: Record<string, number>;
  turnsActed: number;
  // Arceus Multitype Plate system
  arceusPlate?: ArceusPlateId;
  arceusPlateTurnsLeft?: number;
  arceusEraseCount?: number;
  arceusTrialLevel?: number;
}

export interface HeldItemDefinition {
  id: string;
  name: string;
  price: number;
  icon: string;
  description: string;
  onlyForType?: PokemonType;
  onlyForLine?: string;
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
  | 'boss_red'
  | 'boss_mirror'
  | 'boss_mewtwo'
  | 'boss_dialga'
  | 'boss_palkia'
  | 'boss_giratina'
  | 'boss_arceus';

export interface MapNode {
  id: string;
  act: number;
  floor: number;
  col: number;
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
  erasedCards?: CardInstance[];
  enemies: EnemyInstance[];
  selectedCardUid: string | null;
  playedFireThisTurn: boolean;
  playedSkillThisTurn: boolean;
  appliedFrostThisTurn?: boolean;
  appliedPoisonThisTurn?: boolean;
  venomMistCounter?: number;
  exhaustedThisTurn?: boolean;
  psyPowerGainedThisTurn?: boolean;
  psychoCutDrawnThisTurn?: boolean;
  absoluteDominionUsed?: boolean;
  reversalsUsedThisTurn?: number;
  contraryCooldown?: number;
  reversedStrengthGained?: number;
  energyReversalUsedThisTurn?: boolean;
  reversalDrawTriggeredThisTurn?: boolean;
  playedBlessedCardThisTurn?: boolean;
  lastPlayedCardThisTurn?: { defId: string; upgraded: boolean } | null;
  sacredAshCharges?: number;
  rainbowTriggeredThisTurn?: boolean;
  cardsPlayedThisTurn: number;
  focusSashUsed: boolean;
  sitrusUsed: boolean;
  phase: 'player_turn' | 'victory' | 'defeat';
  log: CombatLogEntry[];
  popups: FloatingPopup[];
  isBossFight: boolean;
  isEliteFight: boolean;
  nodeType: MapNodeType;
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
  pendingSolarBeam: {
    targetUid: string;
    baseDamage: number;
    cardName: string;
    bonusPct?: number;
  } | null;
  pendingPhantomStrike?: {
    targetUid: string;
    baseDamage: number;
    cardName: string;
    bonusPct?: number;
  } | null;
  pendingScry?: {
    cards: CardInstance[];
    drawAfter: number;
    sourceLabel: string;
    triggerMindReadAfterDraw?: boolean;
  } | null;
  pendingRetain?: {
    maxCount: number;
    eligibleUids: string[];
    grantsBlessing: number;
  } | null;
}

export interface RewardState {
  gold: number;
  cardChoices: CardDefinition[];
  itemReward?: HeldItemDefinition;
  goldClaimed: boolean;
  cardClaimed: boolean;
  itemClaimed: boolean;
  fullHealApplied?: boolean;
  postBossHealRatio?: number;
  postBossHealAmount?: number;
  pendingEvolutionToStage?: number;
  pendingBranchStages?: number[];
  evolutionCardChoices?: CardDefinition[];
  advanceToAct?: number;
  unlockRedChallenge?: boolean;
  enterMewtwoDialogue?: 'before_mirror' | 'before_mewtwo';
  enterArceusDialogue?: boolean;
  nextRarePityOffset?: number;
}

export interface TreasureState {
  gold: number;
  itemChoices: HeldItemDefinition[];
  bonusCard?: CardDefinition;
  bonusCardClaimed?: boolean;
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
  spriteDexId?: number;
  beastId?: BeastId;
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
  consumables?: { def: CardDefinition; price: number; sold: boolean }[];
  items: { def: HeldItemDefinition; price: number; sold: boolean }[];
  removePrice: number;
  removedCard: boolean;
}

export interface MetaProgress {
  schemaVersion: number;
  maxUnlockedAscension: number;
  clearedAscensions: number[];
  unlockedPokemon: string[];
  redDefeated: boolean;
  mewtwoDefeated?: boolean;
  arceusTrialLevel?: number;
  arceusBestByPokemon?: Record<string, number>;
  beastAffinity?: Record<BeastId, number>;
  totalRuns: number;
  totalWins: number;
}

export type GameScreen =
  | 'title'
  | 'arceus_blessing'
  | 'map'
  | 'combat'
  | 'reward'
  | 'evolution'
  | 'center'
  | 'shop'
  | 'treasure'
  | 'event'
  | 'red_invite'
  | 'mewtwo_dialogue'
  | 'arceus_dialogue'
  | 'victory'
  | 'defeat';

export interface RunState {
  screen: GameScreen;
  ascension: number;
  mewtwoMode?: boolean;
  mewtwoDialoguePhase?: 'before_mirror' | 'before_mewtwo' | null;
  defeatedMewtwo?: boolean;
  arceusMode?: boolean;
  arceusTrialLevel?: number;
  defeatedArceus?: boolean;
  arceusBlessingChoices?: CreationBlessingId[];
  chosenArceusBlessing?: CreationBlessingId | null;
  activeBeastBlessings?: BeastId[];
  pendingBeastAffinityGain?: BeastId | null;
  act: number;
  pokemonLineId: string;
  stageIndex: number;
  hp: number;
  maxHp: number;
  gold: number;
  cardsRemovedCount: number;
  rarePityOffset: number;
  deck: CardInstance[];
  items: string[];
  map: MapNode[];
  currentFloor: number;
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
