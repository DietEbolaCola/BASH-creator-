import {
  computeDerivedBundle,
  skillMultiplier,
  walkPowerLines,
  type Evaluation,
  type PowerLine,
  type SkillLine,
} from "./evaluate";
import {
  activeConditions,
  conditionsOf,
} from "../model/conditions";
import type { Character, ConditionToggle } from "../model/character";
import { maxHitsOf } from "../model/play";
import type { DerivedStats, MovementStats, Ruleset, StatName } from "../rules/types";

export type RollConditionMods = {
  diceMod: number;
  multiplierMod: number;
  resultMod: number;
};

export type PlayState = {
  stats: Record<StatName, number>;
  baseStats: Record<StatName, number>;
  derived: { base: DerivedStats; withPowers: DerivedStats; resultNotes: string[] };
  purchasedDerived: { base: DerivedStats; withPowers: DerivedStats; resultNotes: string[] };
  movement: MovementStats;
  purchasedMovement: MovementStats;
  languages: number;
  skillLines: SkillLine[];
  powerLines: PowerLine[];
  unavailablePowerIds: string[];
  rollMods: RollConditionMods;
  active: ConditionToggle[];
  anyActive: boolean;
  statsAdjusted: Record<StatName, boolean>;
  derivedAdjusted: Record<keyof DerivedStats, boolean>;
};

function clonePowerLines(lines: PowerLine[]): PowerLine[] {
  return lines.map((line) => ({
    ...line,
    styles: [...line.styles],
    mods: line.mods.map((mod) => ({ ...mod })),
    child: line.child ? clonePowerLines([line.child])[0]! : null,
  }));
}

function applyNumber(current: number, mode: "add" | "set", value: number): number {
  return mode === "set" ? value : current + value;
}

function findPowerLine(lines: PowerLine[], id: string): PowerLine | null {
  let found: PowerLine | null = null;
  walkPowerLines(lines, (line) => {
    if (line.id === id) found = line;
  });
  return found;
}

function dropUnavailable(lines: PowerLine[], unavailable: Set<string>): PowerLine[] {
  return lines.flatMap((line) => {
    if (unavailable.has(line.id)) return [];
    const child = line.child ? dropUnavailable([line.child], unavailable)[0] ?? null : null;
    return [{ ...line, child }];
  });
}

export function applyConditions(character: Character, evaluation: Evaluation, rules: Ruleset): PlayState {
  const purchasedStats = { ...character.stats };
  const stats = { ...character.stats };
  const powerLines = clonePowerLines(evaluation.powerLines);
  const unavailable = new Set<string>();
  const derivedOverrides: Partial<Record<keyof DerivedStats, { mode: "add" | "set"; value: number }[]>> = {};
  const rollMods: RollConditionMods = { diceMod: 0, multiplierMod: 0, resultMod: 0 };
  const active = activeConditions(character);

  for (const toggle of active) {
    for (const effect of toggle.effects) {
      if (effect.kind === "stat") {
        stats[effect.target] = applyNumber(stats[effect.target], effect.mode, effect.value);
      } else if (effect.kind === "power") {
        const line = findPowerLine(powerLines, effect.powerId);
        if (!line) continue;
        if (effect.mode === "unavailable") {
          unavailable.add(effect.powerId);
        } else if (effect.mode === "set") {
          line.level = effect.value ?? line.level;
        } else {
          line.level += effect.value ?? 0;
        }
      } else if (effect.kind === "derived") {
        const list = derivedOverrides[effect.target] ?? [];
        list.push({ mode: effect.mode, value: effect.value });
        derivedOverrides[effect.target] = list;
      } else if (effect.kind === "roll") {
        rollMods[effect.target] += effect.value;
      }
    }
  }

  const usablePowers = dropUnavailable(powerLines, unavailable);
  const humanities = character.skills.mental.find((skill) => skill.skill === "Humanities");
  const ageOld = character.disadvantages.some((item) => item.name === "Age (Old)");
  const bundle = computeDerivedBundle(stats, usablePowers, {
    ageOld,
    liftByBrawn: rules.liftByBrawn,
    humanities,
  });

  const withPowers = { ...bundle.derived.withPowers };
  const base = { ...bundle.derived.base };
  for (const key of ["priority", "defence", "mental_defence", "soak", "hits"] as const) {
    const overrides = derivedOverrides[key];
    if (!overrides) continue;
    for (const override of overrides) {
      withPowers[key] = applyNumber(withPowers[key], override.mode, override.value);
      if (key !== "hits") base[key] = applyNumber(base[key], override.mode, override.value);
      else base.hits = withPowers.hits;
    }
  }

  const skillLines: SkillLine[] = evaluation.skillLines.map((skill) => {
    const stat = skill.category === "mental" ? stats.Mind : stats.Agility;
    return {
      ...skill,
      specialties: [...skill.specialties],
      multiplier: skillMultiplier(stat, skill.slots, skill.specialties.length),
    };
  });

  const statsAdjusted = {
    Brawn: stats.Brawn !== purchasedStats.Brawn,
    Agility: stats.Agility !== purchasedStats.Agility,
    Mind: stats.Mind !== purchasedStats.Mind,
  };
  const derivedAdjusted = {
    priority: withPowers.priority !== evaluation.derived.withPowers.priority,
    defence: withPowers.defence !== evaluation.derived.withPowers.defence,
    mental_defence: withPowers.mental_defence !== evaluation.derived.withPowers.mental_defence,
    soak: withPowers.soak !== evaluation.derived.withPowers.soak,
    hits: withPowers.hits !== evaluation.derived.withPowers.hits,
  };

  return {
    stats,
    baseStats: purchasedStats,
    derived: { base, withPowers, resultNotes: bundle.derived.resultNotes },
    purchasedDerived: evaluation.derived,
    movement: bundle.movement,
    purchasedMovement: evaluation.movement,
    languages: bundle.languages,
    skillLines,
    powerLines,
    unavailablePowerIds: [...unavailable],
    rollMods,
    active,
    anyActive: active.length > 0,
    statsAdjusted,
    derivedAdjusted,
  };
}

export function playMaxHits(character: Character, purchasedHits: number, playHits: number): number {
  const stored = maxHitsOf(character, purchasedHits);
  if (stored === purchasedHits) return Math.max(1, playHits);
  return Math.max(1, stored + (playHits - purchasedHits));
}

export function formatAdjusted(base: number, play: number): string {
  return base === play ? String(play) : `${base} → ${play}`;
}

export function conditionRollNote(play: PlayState): string {
  if (!play.anyActive) return "";
  const names = play.active.map((item) => item.name.trim() || "Condition").join(", ");
  const bits = [
    play.rollMods.diceMod ? `dice ${play.rollMods.diceMod > 0 ? "+" : ""}${play.rollMods.diceMod}` : "",
    play.rollMods.multiplierMod ? `x ${play.rollMods.multiplierMod > 0 ? "+" : ""}${play.rollMods.multiplierMod}` : "",
    play.rollMods.resultMod ? `result ${play.rollMods.resultMod > 0 ? "+" : ""}${play.rollMods.resultMod}` : "",
  ].filter(Boolean);
  return bits.length ? `${names} · ${bits.join(" · ")}` : names;
}

export function hasConditions(character: Character): boolean {
  return conditionsOf(character).length > 0;
}
