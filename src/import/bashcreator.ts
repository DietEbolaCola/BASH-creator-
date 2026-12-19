import { blankPower, createCharacter, uid, type Character, type EnhancementPick, type LimitationPick } from "../model/character";
import { suggestedBarrier } from "../model/play";
import type { Ruleset } from "../rules/types";
import type { ImportResult } from "./pipeline";

/**
 * bashcreator.net's Export button copies a raw JSON object.
 * Portrait URLs are kept as text. The sheet can display them later.
 */

const AREA_SIZES: Record<string, { name: string; size: string }> = {
  "area small burst": { name: "Area (Burst)", size: "Small (2x2)" },
  "area medium burst": { name: "Area (Burst)", size: "Medium (5x5)" },
  "area large burst": { name: "Area (Burst)", size: "Large (10x10)" },
  "area huge burst": { name: "Area (Burst)", size: "Huge (15x15)" },
  "area short line": { name: "Area (Line)", size: "Short (4x1)" },
  "area medium line": { name: "Area (Line)", size: "Medium (8x2)" },
  "area long line": { name: "Area (Line)", size: "Long (16x4)" },
  "area extreme line": { name: "Area (Line)", size: "Extreme (32x8)" },
  "area small arc": { name: "Area (Arc)", size: "Small (4x1)" },
  "area medium arc": { name: "Area (Arc)", size: "Medium (8x1)" },
  "area large arc": { name: "Area (Arc)", size: "Large (15x1)" },
  "area huge arc": { name: "Area (Arc)", size: "Huge (30x1)" },
  "area small cone": { name: "Area (Cone)", size: "Small (3x3 sides)" },
  "area medium cone": { name: "Area (Cone)", size: "Medium (7x7 sides)" },
  "area large cone": { name: "Area (Cone)", size: "Large (14x14 sides)" },
  "area extreme cone": { name: "Area (Cone)", size: "Extreme (20x20 sides)" },
};

export type ParsedNameAndLevel = {
  label: string;
  level: number;
  toHit: number | null;
  damage: number | null;
};

export function isBashcreatorExport(input: unknown): input is Record<string, unknown> {
  if (!isRecord(input) || input.format === "bash-creator") return false;
  if (Array.isArray(input.powerInstances)) return true;
  const stats = ["brawn", "agility", "mind"].filter((key) => numberish(input[key]) != null);
  return stats.length >= 2 && (typeof input.name === "string" || input.pointAllowance != null);
}

export function parseNameAndLevel(raw: string): ParsedNameAndLevel {
  let label = raw.trim();
  let level = 1;
  const levelMatch = label.match(/^(.*?)(?:\s+)(\d+)\s*$/);
  if (levelMatch?.[1] && levelMatch[2]) {
    label = levelMatch[1].trim();
    level = Number(levelMatch[2]);
  }
  let toHit: number | null = null;
  let damage: number | null = null;
  const split = label.match(/^(.*?)(?:\s*)\[\s*(\d+)\s*to\s*damage\s*,\s*(\d+)\s*to\s*hit\s*\]\s*$/i);
  if (split?.[1] != null && split[2] != null && split[3] != null) {
    label = split[1].trim();
    damage = Number(split[2]);
    toHit = Number(split[3]);
  }
  return { label, level, toHit, damage };
}

export function importBashcreator(
  input: Record<string, unknown>,
  rules: Ruleset,
): Omit<ImportResult, "mapperId" | "label"> {
  const warnings: string[] = [];
  const unmapped: string[] = [];
  const consumed = new Set<string>();
  const take = (key: string) => {
    consumed.add(key);
    return input[key];
  };

  const character = createCharacter(rules);
  const publicName = text(take("name"));
  if (publicName) character.name = publicName;
  character.identity = text(take("realName"));
  character.concept = text(take("description"));
  character.mentalMalfunction = text(take("mm"));

  const notes: string[] = [];
  const player = text(take("playerName"));
  if (player) notes.push(`Player: ${player}`);
  const equipment = text(take("ft"));
  if (equipment) notes.push(equipment);
  character.notes = notes.join("\n\n");

  const image = text(take("image"));
  character.imageUrl = image;
  if (image) character.portraitUrl = image;

  const allowance = numberish(take("pointAllowance"));
  if (allowance == null) {
    warnings.push("No point allowance was in the file. The campaign total stayed at the new-character default.");
  } else {
    const points = Math.max(0, Math.round(allowance));
    const named = rules.powerLevels.find((level) => level.characterPoints === points);
    character.campaignPoints = points;
    character.powerLevelName = named ? named.name : "Custom";
  }

  const nextStats = { ...character.stats };
  for (const stat of ["Brawn", "Agility", "Mind"] as const) {
    const value = numberish(take(stat.toLowerCase()));
    if (value == null) continue;
    const rank = Math.round(value);
    if (rank < 0 || rank > 5) warnings.push(`${stat} ${value} is outside 0–5 and was clamped.`);
    nextStats[stat] = Math.min(5, Math.max(0, rank));
  }
  character.stats = nextStats;

  const hits = numberish(take("hits"));
  const old = arrayOf(take("disadvantages")).some((item) => isRecord(item) && norm(text(item.name)) === norm("Age (Old)"));
  if (hits != null) {
    const expected = old ? 80 : 100;
    const stored = Math.max(1, Math.round(hits));
    character.maxHits = stored;
    character.currentHits = stored;
    if (hits !== expected) {
      warnings.push(`The file says ${hits} hits. This app uses ${expected}${old ? " with Age (Old)" : ""} unless you edit Max Hits.`);
    }
  }

  take("useCust");
  take("useAP1");
  take("isPublic");
  const customsAllowed = input.useCust !== false;

  character.powers = arrayOf(take("powerInstances")).flatMap((item, index) => {
    if (!isRecord(item) || typeof item.nameAndLevel !== "string") {
      unmapped.push(`powerInstances[${index}]`);
      return [];
    }
    return [mapPower(item, index, rules, warnings, unmapped, customsAllowed)];
  });

  character.skills = {
    mental: mapSkills(take("mentalSkills"), "mental", rules, unmapped),
    physical: mapSkills(take("physicalSkills"), "physical", rules, unmapped),
  };
  character.weaknesses = arrayOf(take("weaknesses")).flatMap((item, index) => {
    if (!isRecord(item) || typeof item.name !== "string") {
      unmapped.push(`weaknesses[${index}]`);
      return [];
    }
    const known = matchName(item.name, [...rules.weaknessByName.keys()]);
    const refund = known ? rules.weaknessByName.get(known)?.refund : undefined;
    const stated = numberish(item.pointCost);
    if (!known) {
      unmapped.push(`weaknesses[${index}].${item.name}`);
      warnings.push(`Weakness "${item.name}" is not in this rules file. It refunds nothing until the name matches.`);
    } else if (stated != null && refund != null && stated !== refund) {
      warnings.push(`${known} refunds ${refund} here (the file said ${stated}).`);
    }
    return [{ id: uid(), name: known ?? item.name, sourceDetail: text(item.description) }];
  });
  character.advantages = mapTraits(take("advantages"), [...rules.advantageByName.keys()], "advantages", warnings, unmapped);
  character.disadvantages = mapTraits(
    take("disadvantages"),
    [...rules.disadvantageByName.keys()],
    "disadvantages",
    warnings,
    unmapped,
  );

  for (const key of Object.keys(input)) {
    if (!consumed.has(key)) unmapped.push(key);
  }
  const barrier = suggestedBarrier(character);
  if (barrier) character.barrier = barrier;
  return { character, warnings, unmapped, houseRules: null };
}

function mapPower(
  item: Record<string, unknown>,
  index: number,
  rules: Ruleset,
  warnings: string[],
  unmapped: string[],
  customsAllowed: boolean,
): Character["powers"][number] {
  const parsed = parseNameAndLevel(item.nameAndLevel as string);
  const matched = matchPowerLabel(parsed.label, [...rules.powerByName.keys()]);
  const power = blankPower(matched.name, parsed.level);
  if (!matched.known) {
    warnings.push(`Power "${parsed.label}" is not in this rules file. It was kept at 0 cost.`);
    unmapped.push(`powerInstances[${index}].nameAndLevel`);
  }
  power.toHit = parsed.toHit;
  power.damage = parsed.damage;
  const title = [text(item.coolName), matched.subtype ? `(${matched.subtype})` : ""].filter(Boolean).join(" ");
  const body = text(item.note);
  power.note = [title, body].filter(Boolean).join("\n");
  if (item.active === false) {
    warnings.push(`${power.name} is marked inactive on bashcreator.net. It is still counted here.`);
    power.note = ["Inactive on bashcreator.net.", power.note].filter(Boolean).join("\n");
  }
  power.enhancements = arrayOf(item.enhancements).flatMap((entry, modIndex) => {
    const pick = mapEnhancement(entry, rules, warnings, unmapped, `powerInstances[${index}].enhancements[${modIndex}]`, customsAllowed);
    return pick ? [pick] : [];
  });
  power.limitations = arrayOf(item.limitations).flatMap((entry, modIndex) => {
    const pick = mapLimitation(entry, rules, warnings, unmapped, `powerInstances[${index}].limitations[${modIndex}]`, customsAllowed);
    return pick ? [pick] : [];
  });
  return power;
}

function mapEnhancement(
  value: unknown,
  rules: Ruleset,
  warnings: string[],
  unmapped: string[],
  where: string,
  customsAllowed: boolean,
): EnhancementPick | null {
  if (!isRecord(value) || typeof value.name !== "string") {
    unmapped.push(where);
    return null;
  }
  const note = text(value.note) || undefined;
  const pointCost = numberish(value.pointCost);
  const area = AREA_SIZES[norm(value.name)];
  if (area) {
    const expected = rules.enhancementByName.get(area.name)?.cost.points_by_size?.[area.size];
    if (pointCost != null && expected != null && pointCost !== expected) {
      warnings.push(`${value.name} costs ${expected} here (the file said ${pointCost}).`);
    }
    return { name: area.name, size: area.size, note };
  }
  if (norm(value.name) === "custom") {
    if (!customsAllowed) warnings.push("A custom enhancement was imported even though useCust is off.");
    return { name: "Custom", points: clampCustomPoints(pointCost, warnings, "enhancement"), note };
  }
  const known = matchName(value.name, [...rules.enhancementByName.keys()]);
  if (!known) {
    unmapped.push(`${where} ${value.name}`);
    warnings.push(`Enhancement "${value.name}" is not in this rules file.`);
    return { name: value.name, note };
  }
  const catalog = rules.enhancementByName.get(known);
  if (catalog && typeof catalog.cost.points === "number" && pointCost != null && pointCost !== catalog.cost.points) {
    warnings.push(`${known} costs ${catalog.cost.points} here (the file said ${pointCost}).`);
  }
  return { name: known, note };
}

function mapLimitation(
  value: unknown,
  rules: Ruleset,
  warnings: string[],
  unmapped: string[],
  where: string,
  customsAllowed: boolean,
): LimitationPick | null {
  if (!isRecord(value) || typeof value.name !== "string") {
    unmapped.push(where);
    return null;
  }
  const note = text(value.note) || undefined;
  const pointCost = numberish(value.pointCost);
  if (norm(value.name) === "custom") {
    if (!customsAllowed) warnings.push("A custom limitation was imported even though useCust is off.");
    const reduction = pointCost == null ? 1 : Math.round(pointCost);
    if (reduction !== 1 && reduction !== 2) {
      warnings.push(`Custom limitation point cost ${pointCost} was kept as ${reduction > 2 ? 2 : 1}.`);
    }
    return { name: "Custom", reduction: reduction >= 2 ? 2 : 1, note };
  }
  const known = matchName(value.name, [...rules.limitationByName.keys()]);
  if (!known) {
    unmapped.push(`${where} ${value.name}`);
    warnings.push(`Limitation "${value.name}" is not in this rules file.`);
    return { name: value.name, note };
  }
  const catalog = rules.limitationByName.get(known);
  if (catalog && typeof catalog.cost.points === "number" && pointCost != null && pointCost !== catalog.cost.points) {
    warnings.push(`${known} reduces by ${catalog.cost.points} here (the file said ${pointCost}).`);
  }
  return { name: known, note };
}

function mapSkills(
  value: unknown,
  category: "mental" | "physical",
  rules: Ruleset,
  unmapped: string[],
): Character["skills"]["mental"] {
  const catalog = rules.skills[category].skills;
  return arrayOf(value).flatMap((item, index) => {
    if (!isRecord(item) || typeof item.name !== "string") {
      unmapped.push(`${category}Skills[${index}]`);
      return [];
    }
    const known = matchName(item.name, Object.keys(catalog));
    if (!known) unmapped.push(`${category}Skills[${index}].${item.name}`);
    const specs = Array.isArray(item.specs) ? item.specs.filter((spec): spec is string => typeof spec === "string") : [];
    const allowed = known ? catalog[known] : [];
    return [
      {
        skill: known ?? item.name,
        slots: Math.max(1, Math.round(numberish(item.slots) ?? 1)),
        specialties: specs.map((spec) => matchName(spec, allowed) ?? spec),
      },
    ];
  });
}

function mapTraits(
  value: unknown,
  catalog: string[],
  key: string,
  warnings: string[],
  unmapped: string[],
): { id: string; name: string; note: string }[] {
  return arrayOf(value).flatMap((item, index) => {
    if (!isRecord(item) || typeof item.name !== "string") {
      unmapped.push(`${key}[${index}]`);
      return [];
    }
    const known = matchName(item.name, catalog);
    if (!known) {
      unmapped.push(`${key}[${index}].${item.name}`);
      warnings.push(`${item.name} is not in the ${key} list.`);
    }
    return [{ id: uid(), name: known ?? item.name, note: text(item.description) }];
  });
}

function matchPowerLabel(label: string, names: string[]): { name: string; subtype: string; known: boolean } {
  const exact = matchName(label, names);
  if (exact) return { name: exact, subtype: "", known: true };
  const paren = label.match(/^(.*)\s+\(([^)]+)\)\s*$/);
  if (paren?.[1] && paren[2]) {
    const base = matchName(paren[1], names);
    if (base) return { name: base, subtype: paren[2], known: true };
  }
  return { name: label, subtype: "", known: false };
}

function matchName(wanted: string, names: string[]): string | null {
  const target = norm(wanted);
  return names.find((name) => norm(name) === target) ?? null;
}

function norm(value: string): string {
  return value
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function clampCustomPoints(pointCost: number | null, warnings: string[], kind: string): number {
  if (pointCost == null) return 1;
  const points = Math.round(pointCost);
  if (points < 1 || points > 5) warnings.push(`Custom ${kind} point cost ${pointCost} was kept between 1 and 5.`);
  return Math.min(5, Math.max(1, points));
}

function numberish(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() && Number.isFinite(Number(value))) return Number(value);
  return null;
}

function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

function arrayOf(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}
