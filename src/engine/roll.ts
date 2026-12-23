import type { InventoryItem } from "../model/equipment";
import { defaultActiveGearIds, gearModsForRoll } from "../model/equipment";

export type Rng = () => number;

export type DieChip = {
  value: number;
  exploded: boolean;
};

export type DiceGroup = {
  id: string;
  label: string;
  kind: "base" | "artifact" | "hero";
  dice: DieChip[];
  total: number;
  exploded: boolean;
};

export type RollSettings = {
  label: string;
  multiplier: number;
  artifacts: InventoryItem[];
  activeArtifactIds: string[];
  diceMod: number;
  multiplierMod: number;
  resultMod: number;
  /** Current roll id, used to apply targeted gear effects. */
  rollId?: string;
  /** Hero Dice spent on this roll. Each die adds +1d6 to the base pool before multiplying. */
  heroDiceCount?: number;
  /** When true, each Hero Die explodes on 6. Default false: a flat +1d6. */
  heroDiceExplode?: boolean;
};

export type ScoredRoll = {
  label: string;
  baseMultiplier: number;
  multiplierMod: number;
  effectiveMultiplier: number;
  appliedMultiplier: number;
  zeroRule: boolean;
  groups: DiceGroup[];
  diceMod: number;
  resultMod: number;
  rawDiceSum: number;
  diceSum: number;
  clamped: boolean;
  total: number;
  equation: string;
};

const EXPLOSION_CAP = 100;

export function mulberry32(seed: number): Rng {
  let t = seed >>> 0;
  return () => {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

/** Faces are 1–6. Used by unit tests so a roll is fully determined. */
export function sequenceRng(faces: number[]): Rng {
  let index = 0;
  return () => {
    const face = faces[index] ?? 1;
    index += 1;
    const clamped = Math.min(6, Math.max(1, Math.round(face)));
    return (clamped - 0.5) / 6;
  };
}

export function cryptoRng(): Rng {
  return () => {
    const buffer = new Uint32Array(1);
    crypto.getRandomValues(buffer);
    return (buffer[0] ?? 0) / 4294967296;
  };
}

export function rollD6(rng: Rng): number {
  return Math.min(6, Math.max(1, Math.floor(rng() * 6) + 1));
}

function chip(value: number, exploded: boolean): DieChip {
  return { value, exploded };
}

function groupTotal(dice: DieChip[]): number {
  return dice.reduce((sum, die) => sum + die.value, 0);
}

function finishGroup(id: string, label: string, kind: DiceGroup["kind"], dice: DieChip[]): DiceGroup {
  return {
    id,
    label,
    kind,
    dice,
    total: groupTotal(dice),
    exploded: dice.some((die) => die.exploded),
  };
}

/** Standard BASH 2d6. Doubles of N keep adding d6 while the new die is also N. */
export function rollExploding2d6(rng: Rng): DieChip[] {
  const first = rollD6(rng);
  const second = rollD6(rng);
  const dice = [chip(first, false), chip(second, false)];
  if (first !== second) return dice;
  const match = first;
  for (let step = 0; step < EXPLOSION_CAP; step += 1) {
    const extra = rollD6(rng);
    dice.push(chip(extra, true));
    if (extra !== match) break;
  }
  return dice;
}

/** Multiplier 0: 1d6 that keeps rolling while it shows 6. */
export function rollExploding1d6(rng: Rng): DieChip[] {
  const dice: DieChip[] = [];
  for (let step = 0; step < EXPLOSION_CAP; step += 1) {
    const value = rollD6(rng);
    dice.push(chip(value, step > 0));
    if (value !== 6) break;
  }
  return dice;
}

export function rollPlainDice(rng: Rng, count: number): DieChip[] {
  const dice: DieChip[] = [];
  for (let i = 0; i < count; i += 1) dice.push(chip(rollD6(rng), false));
  return dice;
}

/**
 * Hero Dice: +1d6 per die, added to the base pool before multiplying.
 * Default is a flat d6. When exploding is on, each die keeps rolling on 6.
 */
export function rollHeroDice(rng: Rng, count: number, explode: boolean): DieChip[] {
  const n = Math.max(0, Math.floor(count));
  if (n === 0) return [];
  if (!explode) return rollPlainDice(rng, n);
  const dice: DieChip[] = [];
  for (let i = 0; i < n; i += 1) dice.push(...rollExploding1d6(rng));
  return dice;
}

/**
 * Artifact bonus dice.
 * +2d6 (and every extra pair) explode on doubles. A leftover single die explodes on 6.
 * When exploding is off, the dice are a flat sum.
 */
export function rollArtifactDice(rng: Rng, count: number, explode: boolean): DieChip[] {
  const n = Math.max(0, Math.floor(count));
  if (n === 0) return [];
  if (!explode) return rollPlainDice(rng, n);
  const dice: DieChip[] = [];
  let remaining = n;
  while (remaining >= 2) {
    dice.push(...rollExploding2d6(rng));
    remaining -= 2;
  }
  if (remaining === 1) dice.push(...rollExploding1d6(rng));
  return dice;
}

export function activeArtifacts(artifacts: InventoryItem[], activeIds: string[]): InventoryItem[] {
  const wanted = new Set(activeIds);
  return artifacts.filter((artifact) => wanted.has(artifact.id));
}

export function artifactMods(
  artifacts: InventoryItem[],
  rollId?: string,
): { diceMod: number; multiplierMod: number; resultMod: number } {
  const mods = gearModsForRoll(artifacts, artifacts.map((item) => item.id), rollId);
  return { diceMod: mods.diceMod, multiplierMod: mods.multiplierMod, resultMod: mods.resultMod };
}

export function formatDice(dice: DieChip[]): string {
  return dice.map((die) => `${die.value}${die.exploded ? "!" : ""}`).join(",");
}

export function formatEquation(roll: Omit<ScoredRoll, "equation">): string {
  const parts = roll.groups.map((group) => {
    const name = group.kind === "base" ? "Base" : group.kind === "hero" ? "Hero Dice" : group.label;
    return `${name} ${group.total} [${formatDice(group.dice)}]`;
  });
  parts.push(`Mod ${signed(roll.diceMod)}`);
  const inside = parts.join(" + ");
  const clamped = roll.clamped ? ` → ${roll.diceSum}` : "";
  const result = roll.resultMod < 0 ? `− ${Math.abs(roll.resultMod)}` : `+ ${roll.resultMod}`;
  return `(${inside}${clamped}) × ${roll.appliedMultiplier} ${result} = ${roll.total}`;
}

function signed(value: number): string {
  return value < 0 ? `−${Math.abs(value)}` : String(value);
}

export function scoreRoll(settings: RollSettings, groups: DiceGroup[]): ScoredRoll {
  const active = activeArtifacts(settings.artifacts, settings.activeArtifactIds);
  const fromGear = artifactMods(active, settings.rollId);
  const diceMod = settings.diceMod + fromGear.diceMod;
  const multiplierMod = settings.multiplierMod + fromGear.multiplierMod;
  const resultMod = settings.resultMod + fromGear.resultMod;
  const effectiveMultiplier = settings.multiplier + multiplierMod;
  const zeroRule = effectiveMultiplier <= 0;
  const appliedMultiplier = zeroRule ? 1 : effectiveMultiplier;
  const visible = groups.filter(
    (group) => group.kind === "base" || group.kind === "hero" || settings.activeArtifactIds.includes(group.id),
  );
  const rawDiceSum = visible.reduce((sum, group) => sum + group.total, 0) + diceMod;
  const diceSum = Math.max(0, rawDiceSum);
  const total = diceSum * appliedMultiplier + resultMod;
  const scored: Omit<ScoredRoll, "equation"> = {
    label: settings.label,
    baseMultiplier: settings.multiplier,
    multiplierMod,
    effectiveMultiplier,
    appliedMultiplier,
    zeroRule,
    groups: visible,
    diceMod,
    resultMod,
    rawDiceSum,
    diceSum,
    clamped: rawDiceSum < 0,
    total,
  };
  return { ...scored, equation: formatEquation(scored) };
}

export function rollAbility(settings: RollSettings, rng: Rng): ScoredRoll {
  const active = activeArtifacts(settings.artifacts, settings.activeArtifactIds);
  const fromGear = gearModsForRoll(active, settings.activeArtifactIds, settings.rollId);
  const effectiveMultiplier = settings.multiplier + settings.multiplierMod + fromGear.multiplierMod;
  const baseDice = effectiveMultiplier <= 0 ? rollExploding1d6(rng) : rollExploding2d6(rng);
  const groups: DiceGroup[] = [finishGroup("base", "Base", "base", baseDice)];
  const heroDice = rollHeroDice(rng, settings.heroDiceCount ?? 0, settings.heroDiceExplode === true);
  if (heroDice.length > 0) groups.push(finishGroup("hero", "Hero Dice", "hero", heroDice));
  for (const bonus of fromGear.bonusDice) {
    const dice = rollArtifactDice(rng, bonus.count, bonus.explode);
    if (dice.length === 0) continue;
    groups.push(finishGroup(bonus.id, bonus.name, "artifact", dice));
  }
  return scoreRoll(settings, groups);
}

export function defaultActiveIds(artifacts: InventoryItem[], rollId?: string): string[] {
  return defaultActiveGearIds(artifacts, rollId);
}
