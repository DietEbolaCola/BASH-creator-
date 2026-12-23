import type { BarrierState, Character, PowerInstance } from "./character";
import { artifactsFromEquipment, migrateEquipment } from "./equipment";

export const DEFAULT_HITS = 100;

export function wholeNumber(value: unknown, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value) ? Math.round(value) : fallback;
}

export function defaultMaxHits(derivedHits?: number): number {
  const hits = wholeNumber(derivedHits, DEFAULT_HITS);
  return hits > 0 ? hits : DEFAULT_HITS;
}

export function maxHitsOf(character: Character, derivedHits?: number): number {
  if (typeof character.maxHits === "number" && Number.isFinite(character.maxHits) && character.maxHits > 0) {
    return Math.round(character.maxHits);
  }
  return defaultMaxHits(derivedHits);
}

export function currentHitsOf(character: Character, derivedHits?: number): number {
  const max = maxHitsOf(character, derivedHits);
  if (typeof character.currentHits === "number" && Number.isFinite(character.currentHits)) {
    return Math.max(0, Math.round(character.currentHits));
  }
  return max;
}

export function heroDiceOf(character: Character, starting: number): number {
  if (typeof character.heroDice === "number" && Number.isFinite(character.heroDice)) {
    return Math.max(0, Math.round(character.heroDice));
  }
  return Math.max(0, Math.round(starting));
}

export function portraitSrc(character: Character): string {
  return (character.portraitUrl || character.imageUrl || "").trim();
}

export function disabledBarrier(): BarrierState {
  return { enabled: false, current: 0, max: 0, absorbFirst: true };
}

export function barrierOf(character: Character): BarrierState {
  const barrier = character.barrier;
  if (!barrier) return disabledBarrier();
  const max = Math.max(0, wholeNumber(barrier.max, 0));
  const current = Math.max(0, Math.min(max, wholeNumber(barrier.current, max)));
  return {
    enabled: barrier.enabled === true,
    current,
    max,
    label: typeof barrier.label === "string" && barrier.label.trim() ? barrier.label.trim() : undefined,
    absorbFirst: barrier.absorbFirst !== false,
  };
}

function walkPowers(powers: PowerInstance[], visit: (power: PowerInstance) => void) {
  for (const power of powers) {
    visit(power);
    if (power.nested) walkPowers([power.nested.power], visit);
  }
}

export function isBarrierPower(name: string): boolean {
  const label = name.toLowerCase();
  return label.includes("force field") || label.includes("barrier");
}

export function barrierPowers(character: Character): PowerInstance[] {
  const found: PowerInstance[] = [];
  walkPowers(character.powers, (power) => {
    if (isBarrierPower(power.name)) found.push(power);
  });
  return found;
}

/** Force Field Hits in BASH! UE: Mind × 10 + 30 per level. Other barrier powers use 30 per level. */
export function suggestedBarrierMax(character: Character): number {
  const powers = barrierPowers(character);
  if (powers.length === 0) return 50;
  const mind = Math.max(0, wholeNumber(character.stats.Mind, 0));
  return powers.reduce((best, power) => {
    const level = Math.max(1, wholeNumber(power.level, 1));
    const hits = power.name.toLowerCase().includes("force field") ? mind * 10 + 30 * level : 30 * level;
    return Math.max(best, hits);
  }, 0);
}

export function suggestedBarrier(character: Character): BarrierState | null {
  const powers = barrierPowers(character);
  if (powers.length === 0) return null;
  const max = Math.max(1, suggestedBarrierMax(character));
  const label = powers[0]?.name ?? "Barrier";
  return { enabled: true, current: max, max, label, absorbFirst: true };
}

export function withPlayDefaults(character: Character, derivedHits: number, startingHeroDice: number): Character {
  const maxHits = maxHitsOf(character, derivedHits);
  const currentHits = currentHitsOf({ ...character, maxHits }, derivedHits);
  const heroDice = heroDiceOf(character, startingHeroDice);
  const portraitUrl = portraitSrc(character);
  let barrier = character.barrier;
  if (!barrier) {
    barrier = suggestedBarrier(character) ?? disabledBarrier();
  } else {
    barrier = barrierOf({ ...character, barrier });
  }
  return {
    ...character,
    maxHits,
    currentHits,
    heroDice,
    barrier,
    portraitUrl: portraitUrl || character.portraitUrl,
    imageUrl: character.imageUrl || portraitUrl,
    conditions: character.conditions ?? [],
    equipment: migrateEquipment(character),
    artifacts: artifactsFromEquipment(migrateEquipment(character)),
  };
}

export function spendHeroDice(
  available: number,
  count: number,
): { remaining: number; spent: number; short: boolean; ok: boolean } {
  const pool = Math.max(0, Math.round(available));
  const want = Math.max(0, Math.round(count));
  if (want <= 0 || pool < want) {
    return { remaining: pool, spent: 0, short: want > pool, ok: false };
  }
  return { remaining: pool - want, spent: want, short: false, ok: true };
}

export function clampHeroDiceToSpend(selected: number, available: number): number {
  const pool = Math.max(0, Math.round(available));
  const want = Math.max(0, Math.round(selected));
  return Math.min(want, pool);
}

export function heroDieSpendGuards(available: number, heroDiceToSpend: number) {
  const pool = Math.max(0, Math.round(available));
  const selected = Math.max(0, Math.round(heroDiceToSpend));
  const canSpendSelected = pool > 0 && selected > 0 && selected <= pool;
  return {
    available: pool,
    selected,
    clampedSpend: clampHeroDiceToSpend(selected, pool),
    plusDisabled: pool === 0 || selected >= pool,
    rollAndSpendDisabled: pool === 0 || selected === 0 || selected > pool,
    rerollUsingHeroDieDisabled: pool < 1,
    canRollAndSpend: canSpendSelected,
    canRerollUsingHeroDie: pool >= 1,
    canFreeReroll: true,
  };
}

export function canSpendHeroDice(available: number, needed: number): boolean {
  const pool = Math.max(0, Math.round(available));
  const want = Math.max(0, Math.round(needed));
  return want > 0 && pool >= want;
}
