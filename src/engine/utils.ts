import { StatusEffects } from '../types/game';

let _uidCounter = 1;

export function nextUid(prefix = 'id'): string {
  _uidCounter += 1;
  return `${prefix}_${_uidCounter}_${Math.random().toString(36).slice(2, 6)}`;
}

export function randomInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

export function shuffle<T>(arr: readonly T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function pickRandomDistinct<T>(arr: readonly T[], count: number): T[] {
  return shuffle(arr).slice(0, Math.min(count, arr.length));
}

export function createEmptyStatuses(): StatusEffects {
  return {
    burn: 0,
    strength: 0,
    vulnerable: 0,
    weak: 0,
    sunnyBurn: 0,
    tailwindDraw: 0,
    thorns: 0,
    waterPressure: 0,
    waterPressurePerTurn: 0,
    tempThorns: 0,
    frost: 0,
    frozen: 0,
    freezeCount: 0,
    freezeImmune: 0,
    poison: 0,
    poisonTurns: 0,
    venomMist: 0,
    leechSeed: 0,
    leechSeedTurns: 0,
    ingrain: 0,
    sleep: 0,
    nextTurnEnergy: 0,
    nextAttackBonusPct: 0,
    curse: 0,
    confused: 0,
    perishCount: 0,
    perishBaseDmg: 0,
    perishPerCurse: 0,
    intangible: 0,
    destinyBond: false,
    netherGate: 0,
    psyPower: 0,
    psyPowerPerStackBonus: 0,
    retainPsyPowerCap: 0,
    autoScryPerTurn: 0,
    scryDiscardDmg: 0,
    suppression: 0,
    hitPenalty: 0,
    dominionStun: 0,
    substitute: 0,
    emeraldThrone: 0,
    sacredVeilBlock: 0,
    sacredVeilWeak: 0,
    luckyChant: 0,
    paralyze: 0,
    flinch: 0,
    flinchStun: 0,
    flinchStunnedOnce: false,
    rainbowWingsDmg: 0,
    rainbowWingsBurn: 0,
  };
}
