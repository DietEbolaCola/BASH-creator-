import rawJson from "./bash-ue-core.json";
import type {
  ModifierDef,
  PowerDef,
  PowerLevelDef,
  Ruleset,
  SampleCharacter,
  SkillCatalog,
  StatDef,
  StatName,
  TraitDef,
  WeaknessDef,
} from "./types";

type Loose = Record<string, unknown>;

function asObject(value: unknown, label: string): Loose {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error(`${label} must be an object`);
  }
  return value as Loose;
}

function asArray(value: unknown, label: string): unknown[] {
  if (!Array.isArray(value)) throw new Error(`${label} must be an array`);
  return value;
}

function need(obj: Loose, key: string, label: string): unknown {
  if (!(key in obj)) throw new Error(`${label} is missing "${key}"`);
  return obj[key];
}

function num(value: unknown, label: string): number {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    throw new Error(`${label} must be a number`);
  }
  return value;
}

function str(value: unknown, label: string): string {
  if (typeof value !== "string" || value.length === 0) {
    throw new Error(`${label} must be a non-empty string`);
  }
  return value;
}

function pointsField(value: unknown): number {
  if (typeof value === "number") return value;
  const match = String(value).match(/\d+/);
  return match ? Number(match[0]) : 0;
}

function indexByName<T extends { name: string }>(items: T[], label: string): Map<string, T> {
  const map = new Map<string, T>();
  for (const item of items) {
    if (map.has(item.name)) throw new Error(`duplicate ${label} name "${item.name}"`);
    map.set(item.name, item);
  }
  return map;
}

function parsePower(value: unknown, index: number): PowerDef {
  const row = asObject(value, `powers[${index}]`);
  const cost = asObject(need(row, "cost", `powers[${index}]`), `powers[${index}].cost`);
  const styles = row.styles && typeof row.styles === "object" ? (row.styles as Record<string, string>) : undefined;
  const per = row.styles_per_level;
  const stylesPerLevel =
    per && typeof per === "object"
      ? Object.fromEntries(Object.entries(per as Record<string, unknown>).map(([k, v]) => [k, Number(v)]))
      : undefined;
  return {
    name: str(row.name, `powers[${index}].name`),
    category: str(row.category, `powers[${index}].category`),
    levels: str(row.levels, `powers[${index}].levels`),
    summary: str(row.summary, `powers[${index}].summary`),
    descriptors: asArray(row.descriptors ?? [], `powers[${index}].descriptors`).map((d, i) =>
      str(d, `powers[${index}].descriptors[${i}]`),
    ),
    source: str(row.source, `powers[${index}].source`),
    notes: typeof row.notes === "string" ? row.notes : undefined,
    styles,
    stylesPerLevel,
    cost: {
      type: str(cost.type, `powers[${index}].cost.type`),
      points: typeof cost.points === "number" ? cost.points : undefined,
      points_per_level: typeof cost.points_per_level === "number" ? cost.points_per_level : undefined,
      flat: typeof cost.flat === "number" ? cost.flat : undefined,
      by_level:
        cost.by_level && typeof cost.by_level === "object"
          ? Object.fromEntries(
              Object.entries(cost.by_level as Record<string, unknown>).map(([k, v]) => [k, num(v, "by_level")]),
            )
          : undefined,
      base_points: typeof cost.base_points === "number" ? cost.base_points : undefined,
    },
  };
}

function parseModifier(value: unknown, label: string): ModifierDef {
  const row = asObject(value, label);
  const cost = asObject(need(row, "cost", label), `${label}.cost`);
  const parsed: ModifierDef["cost"] = {};
  if (typeof cost.kind === "string") parsed.kind = cost.kind;
  if (typeof cost.points === "number" || typeof cost.points === "string") parsed.points = cost.points;
  if (typeof cost.plus === "string") parsed.plus = cost.plus;
  if (cost.points_by_size && typeof cost.points_by_size === "object") {
    parsed.points_by_size = Object.fromEntries(
      Object.entries(cost.points_by_size as Record<string, unknown>).map(([k, v]) => [k, num(v, k)]),
    );
  }
  if (cost.points_by_duration && typeof cost.points_by_duration === "object") {
    parsed.points_by_duration = Object.fromEntries(
      Object.entries(cost.points_by_duration as Record<string, unknown>).map(([k, v]) => [k, num(v, k)]),
    );
  }
  return {
    name: str(row.name, `${label}.name`),
    type: str(row.type, `${label}.type`),
    summary: str(row.summary, `${label}.summary`),
    source: str(row.source, `${label}.source`),
    notes: typeof row.notes === "string" ? row.notes : undefined,
    appliesTo: typeof row.applies_to === "string" ? row.applies_to : undefined,
    cost: parsed,
  };
}

function parseTrait(value: unknown, label: string): TraitDef {
  const row = asObject(value, label);
  return {
    name: str(row.name, `${label}.name`),
    summary: str(row.summary, `${label}.summary`),
    source: str(row.source, `${label}.source`),
    cost: typeof row.cost === "number" ? row.cost : 0,
    hits: typeof row.hits === "number" ? row.hits : undefined,
    notes: typeof row.notes === "string" ? row.notes : undefined,
    limitedUse: typeof row.limited_use === "string" && row.limited_use.trim() ? row.limited_use.trim() : undefined,
  };
}

function parseLevel(value: unknown, index: number): PowerLevelDef {
  const row = asObject(value, `power_levels[${index}]`);
  const rawPoints = row.character_points;
  const openEnded = typeof rawPoints === "string" && rawPoints.includes("+");
  const characterPoints = typeof rawPoints === "number" ? rawPoints : pointsField(rawPoints);
  return {
    name: str(row.name, `power_levels[${index}].name`),
    characterPoints,
    openEnded,
    recommendedStats: String(row.recommended_stats_points ?? ""),
    recommendedPowers: String(row.recommended_powers_points ?? ""),
  };
}

const STAT_NAMES: StatName[] = ["Brawn", "Agility", "Mind"];

export function loadRules(input: unknown = rawJson): Ruleset {
  const root = asObject(input, "rules");
  for (const key of [
    "metadata",
    "power_levels",
    "attributes",
    "powers",
    "modifiers",
    "advantages",
    "disadvantages",
    "weaknesses",
    "skills",
    "validation_rules",
    "sample_characters",
  ]) {
    if (!(key in root)) throw new Error(`rules file is missing "${key}"`);
  }
  const meta = asObject(root.metadata, "metadata");
  const attributes = asObject(root.attributes, "attributes");
  const stats: StatDef[] = asArray(attributes.stats, "attributes.stats").map((value, index) => {
    const row = asObject(value, `stats[${index}]`);
    const name = str(row.name, "stat name");
    if (!STAT_NAMES.includes(name as StatName)) throw new Error(`unknown stat ${name}`);
    return {
      name: name as StatName,
      costPerPoint: num(row.cost_per_point, `${name}.cost_per_point`),
      min: num(row.min, `${name}.min`),
      max: num(row.max, `${name}.max`),
      summary: str(row.summary, `${name}.summary`),
    };
  });
  const liftRaw = asObject(attributes.lift_lbs_by_brawn, "lift_lbs_by_brawn");
  const liftByBrawn: Record<number, number> = {};
  for (const [key, value] of Object.entries(liftRaw)) {
    liftByBrawn[Number(key)] = num(value, `lift ${key}`);
  }
  const powers = asArray(root.powers, "powers").map(parsePower);
  const modifiers = asObject(root.modifiers, "modifiers");
  const limitations = asArray(modifiers.limitations, "limitations").map((row, i) =>
    parseModifier(row, `limitations[${i}]`),
  );
  const enhancements = asArray(modifiers.enhancements, "enhancements").map((row, i) =>
    parseModifier(row, `enhancements[${i}]`),
  );
  const math = asObject(modifiers.math_rules, "math_rules");
  const advantages = asArray(root.advantages, "advantages").map((row, i) => parseTrait(row, `advantages[${i}]`));
  const disadvantages = asArray(root.disadvantages, "disadvantages").map((row, i) =>
    parseTrait(row, `disadvantages[${i}]`),
  );
  const weaknessRoot = asObject(root.weaknesses, "weaknesses");
  const weaknesses: WeaknessDef[] = asArray(weaknessRoot.types, "weaknesses.types").map((value, index) => {
    const row = asObject(value, `weaknesses[${index}]`);
    return {
      name: str(row.name, "weakness name"),
      refund: num(row.refund, "weakness refund"),
      summary: str(row.summary, "weakness summary"),
      source: str(row.source, "weakness source"),
    };
  });
  const skillsRoot = asObject(root.skills, "skills");
  const categories = asObject(skillsRoot.categories, "skills.categories");
  const skillBucket = <S extends "Mind" | "Agility">(key: "mental" | "physical", stat: S) => {
    const bucket = asObject(categories[key], key);
    const list = asObject(bucket.skills, `${key}.skills`);
    const skills: Record<string, string[]> = {};
    for (const [name, specs] of Object.entries(list)) {
      skills[name] = asArray(specs, name).map((item, i) => str(item, `${name}[${i}]`));
    }
    return { stat, skills };
  };
  const skills: SkillCatalog = {
    mental: skillBucket("mental", "Mind"),
    physical: skillBucket("physical", "Agility"),
  };
  const samples = asArray(root.sample_characters, "sample_characters") as SampleCharacter[];
  for (const sample of samples) {
    if (!sample?.name || !sample.expected) throw new Error("sample character is missing a name or expected block");
  }
  const validationRules = asArray(root.validation_rules, "validation_rules").map((value, index) => {
    const row = asObject(value, `validation_rules[${index}]`);
    return { id: str(row.id, "rule id"), rule: str(row.rule, "rule") };
  });
  return {
    meta: {
      title: str(meta.title, "metadata.title"),
      generated: str(meta.generated, "metadata.generated"),
    },
    powerLevels: asArray(root.power_levels, "power_levels").map(parseLevel),
    stats,
    zeroStatRule: str(attributes.zero_stat_rule, "zero_stat_rule"),
    liftByBrawn,
    powers,
    powerByName: indexByName(powers, "power"),
    limitations,
    limitationByName: indexByName(limitations, "limitation"),
    enhancements,
    enhancementByName: indexByName(enhancements, "enhancement"),
    advantages,
    advantageByName: indexByName(advantages, "advantage"),
    disadvantages,
    disadvantageByName: indexByName(disadvantages, "disadvantage"),
    weaknesses,
    weaknessByName: indexByName(weaknesses, "weakness"),
    skills,
    samples,
    bookMinimumPowerCost: num(math.minimum_power_cost, "minimum_power_cost"),
    bookLinkedNestedPowersFree: math.linked_nested_powers_free === true,
    validationRules,
  };
}

export const rules = loadRules();
