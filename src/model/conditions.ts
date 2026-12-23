import {
  now,
  uid,
  type Character,
  type ConditionEffect,
  type ConditionMode,
  type ConditionToggle,
  type DerivedConditionTarget,
  type PowerConditionEffect,
  type PowerInstance,
  type RollConditionTarget,
  type StatConditionEffect,
} from "./character";
import type { StatName } from "../rules/types";

const STATS = new Set<StatName>(["Brawn", "Agility", "Mind"]);
const DERIVED = new Set<DerivedConditionTarget>(["priority", "defence", "mental_defence", "soak", "hits"]);
const ROLL = new Set<RollConditionTarget>(["diceMod", "multiplierMod", "resultMod"]);
const MODES = new Set<ConditionMode>(["add", "set"]);

export function conditionsOf(character: Character): ConditionToggle[] {
  return character.conditions ?? [];
}

export function blankCondition(name = ""): ConditionToggle {
  return {
    id: uid(),
    name,
    active: false,
    notes: "",
    effects: [],
  };
}

export function blankStatEffect(): StatConditionEffect {
  return { kind: "stat", target: "Agility", mode: "add", value: 1 };
}

export function walkCharacterPowers(powers: PowerInstance[], visit: (power: PowerInstance) => void) {
  for (const power of powers) {
    visit(power);
    if (power.nested) walkCharacterPowers([power.nested.power], visit);
  }
}

export function allCharacterPowers(character: Character): PowerInstance[] {
  const found: PowerInstance[] = [];
  walkCharacterPowers(character.powers, (power) => found.push(power));
  return found;
}

export function powerById(character: Character, id: string): PowerInstance | undefined {
  return allCharacterPowers(character).find((power) => power.id === id);
}

export function boostPowers(character: Character): PowerInstance[] {
  return allCharacterPowers(character).filter((power) => power.name === "Boost");
}

export function unlinkedBoostPowers(character: Character): PowerInstance[] {
  const linked = new Set(
    conditionsOf(character)
      .map((toggle) => toggle.powerId)
      .filter((id): id is string => typeof id === "string" && id.length > 0),
  );
  return boostPowers(character).filter((power) => !linked.has(power.id));
}

export function suggestBoostToggle(power: PowerInstance): ConditionToggle {
  const stat: StatName = power.stat === "Brawn" || power.stat === "Agility" || power.stat === "Mind" ? power.stat : "Brawn";
  const level = Number.isFinite(power.level) ? Math.round(power.level) : 1;
  const note = power.note.trim();
  return {
    id: uid(),
    name: `Boost ${stat}`,
    active: false,
    notes: note || `When the Boost ${stat} condition applies.`,
    effects: [{ kind: "stat", target: stat, mode: "add", value: level }],
    powerId: power.id,
  };
}

function signed(value: number): string {
  return value > 0 ? `+${value}` : String(value);
}

export function effectSummary(effect: ConditionEffect, character?: Character): string {
  if (effect.kind === "stat") {
    return effect.mode === "set" ? `${effect.target} set to ${effect.value}` : `${effect.target} ${signed(effect.value)}`;
  }
  if (effect.kind === "derived") {
    const label =
      effect.target === "mental_defence"
        ? "Mental Defence"
        : effect.target === "hits"
          ? "Hits max"
          : effect.target[0]!.toUpperCase() + effect.target.slice(1);
    return effect.mode === "set" ? `${label} set to ${effect.value}` : `${label} ${signed(effect.value)}`;
  }
  if (effect.kind === "power") {
    const power = character ? powerById(character, effect.powerId) : undefined;
    const name = power?.name ?? "Power";
    if (effect.mode === "unavailable") return `${name} unavailable`;
    if (effect.mode === "set") return `${name} set to ${effect.value ?? 0}`;
    return `${name} ${signed(effect.value ?? 0)}`;
  }
  const label =
    effect.target === "diceMod" ? "Dice mod" : effect.target === "multiplierMod" ? "Multiplier mod" : "Result mod";
  return `${label} ${signed(effect.value)}`;
}

export function conditionSummary(toggle: ConditionToggle, character?: Character): string {
  if (toggle.effects.length === 0) return "No effects yet";
  return toggle.effects.map((effect) => effectSummary(effect, character)).join(" · ");
}

export function patchConditions(character: Character, conditions: ConditionToggle[]): Character {
  return { ...character, conditions, updatedAt: now() };
}

export function setConditionActive(character: Character, id: string, active: boolean): Character {
  const conditions = conditionsOf(character);
  const target = conditions.find((item) => item.id === id);
  if (!target) return character;
  const group = target.group?.trim() ?? "";
  const next = conditions.map((item) => {
    if (item.id === id) return { ...item, active };
    if (active && group && (item.group?.trim() ?? "") === group) return { ...item, active: false };
    return item;
  });
  return patchConditions(character, next);
}

export function toggleCondition(character: Character, id: string): Character {
  const current = conditionsOf(character).find((item) => item.id === id);
  if (!current) return character;
  return setConditionActive(character, id, !current.active);
}

export function clearAllConditions(character: Character): Character {
  const conditions = conditionsOf(character);
  if (conditions.every((item) => !item.active)) return character;
  return patchConditions(
    character,
    conditions.map((item) => ({ ...item, active: false })),
  );
}

export function activeConditions(character: Character): ConditionToggle[] {
  return conditionsOf(character).filter((item) => item.active);
}

function whole(value: unknown, fallback = 0): number {
  return typeof value === "number" && Number.isFinite(value) ? Math.round(value) : fallback;
}

function text(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback;
}

function record(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

function coerceMode(value: unknown): ConditionMode {
  return value === "set" ? "set" : "add";
}

export function coerceEffect(value: unknown): ConditionEffect | null {
  const row = record(value);
  if (!row || typeof row.kind !== "string") return null;
  if (row.kind === "stat") {
    const target = row.target;
    if (typeof target !== "string" || !STATS.has(target as StatName)) return null;
    return { kind: "stat", target: target as StatName, mode: coerceMode(row.mode), value: whole(row.value) };
  }
  if (row.kind === "derived") {
    const target = row.target;
    if (typeof target !== "string" || !DERIVED.has(target as DerivedConditionTarget)) return null;
    return {
      kind: "derived",
      target: target as DerivedConditionTarget,
      mode: coerceMode(row.mode),
      value: whole(row.value),
    };
  }
  if (row.kind === "power") {
    const powerId = text(row.powerId);
    if (!powerId) return null;
    const mode = row.mode === "set" || row.mode === "unavailable" ? row.mode : "add";
    const effect: PowerConditionEffect = { kind: "power", powerId, mode };
    if (mode !== "unavailable") effect.value = whole(row.value);
    return effect;
  }
  if (row.kind === "roll") {
    const target = row.target;
    if (typeof target !== "string" || !ROLL.has(target as RollConditionTarget)) return null;
    return { kind: "roll", target: target as RollConditionTarget, value: whole(row.value) };
  }
  return null;
}

export function coerceCondition(value: unknown): ConditionToggle | null {
  const row = record(value);
  if (!row) return null;
  const name = text(row.name).trim();
  const toggle: ConditionToggle = {
    id: text(row.id, uid()) || uid(),
    name: name || "Condition",
    active: row.active === true,
    effects: Array.isArray(row.effects) ? row.effects.flatMap((item) => {
      const effect = coerceEffect(item);
      return effect ? [effect] : [];
    }) : [],
  };
  const notes = text(row.notes).trim();
  if (notes) toggle.notes = notes;
  const group = text(row.group).trim();
  if (group) toggle.group = group;
  const powerId = text(row.powerId).trim();
  if (powerId) toggle.powerId = powerId;
  return toggle;
}

export function coerceConditions(value: unknown): ConditionToggle[] {
  if (!Array.isArray(value)) return [];
  const toggles = value.flatMap((item) => {
    const toggle = coerceCondition(item);
    return toggle ? [toggle] : [];
  });
  const seenGroup = new Set<string>();
  return toggles.map((toggle) => {
    const group = toggle.group?.trim() ?? "";
    if (!toggle.active || !group) return toggle;
    if (seenGroup.has(group)) return { ...toggle, active: false };
    seenGroup.add(group);
    return toggle;
  });
}

export { MODES };
