import { floorFor, isAwesomeSource, type HouseRules } from "./house";
import { allowedLevels } from "../rules/levels";
import type { Character, EnhancementPick, LimitationPick, NestMode, PowerInstance } from "../model/character";
import type { DerivedStats, ModifierDef, MovementStats, PowerDef, Ruleset, StatName } from "../rules/types";

export type Issue = {
  severity: "warning" | "info";
  code: string;
  message: string;
  path: string;
};

export type ModLine = {
  name: string;
  amount: number;
  kind: "extra" | "limit" | "link";
  detail: string;
};

export type PowerLine = {
  id: string;
  name: string;
  level: number;
  fixed: boolean;
  base: number;
  extras: number;
  reduction: number;
  surcharge: number;
  bookCost: number;
  cost: number;
  charged: boolean;
  nested: boolean;
  note: string;
  toHit: number | null;
  damage: number | null;
  stat: string;
  styles: string[];
  mods: ModLine[];
  child: PowerLine | null;
};

export type SkillLine = {
  category: "mental" | "physical";
  skill: string;
  slots: number;
  specialties: string[];
  multiplier: number;
};

export type SkillBudget = {
  mental: number;
  physical: number;
  flexible: number;
  total: number;
  usedMental: number;
  usedPhysical: number;
  skillful: number;
  unskilled: boolean;
  young: boolean;
};

export type ShareLine = {
  names: [string, string];
  delta: number;
  pairCost: number;
};

export type Evaluation = {
  totals: {
    statPoints: number;
    powerPoints: number;
    weaknessRefund: number;
    total: number;
    campaign: number;
    heroPoints: number;
    setbacks: number;
    advantages: number;
    disadvantages: number;
    heroDice: number;
    heroPointRemainder: number;
  };
  statLines: { name: StatName; rank: number; points: number; summary: string }[];
  powerLines: PowerLine[];
  shareLines: ShareLine[];
  weaknessLines: { id: string; name: string; refund: number; sourceDetail: string; summary: string }[];
  skillBudget: SkillBudget;
  skillLines: SkillLine[];
  derived: { base: DerivedStats; withPowers: DerivedStats; resultNotes: string[] };
  movement: MovementStats;
  languages: number;
  issues: Issue[];
};

const LINK_NAMES = new Set([
  "Linked",
  "Multi-Power",
  "Multi-Power (different category)",
  "Multi-power (Same Power Suite)",
]);

const STAT_CHOICE = new Set(["Heightened", "Boost", "Weaken"]);
const CONFLICTS: [string, string][] = [
  ["Destitute", "Resources"],
  ["Destitute", "Headquarters"],
  ["Destitute", "Super Vehicle"],
];

function issue(severity: Issue["severity"], code: string, message: string, path: string): Issue {
  return { severity, code, message, path };
}

export function skillPointBudgetMessage(kind: "mental" | "physical", used: number, allowed: number): string {
  const noun = kind === "mental" ? "mental skill points" : "physical skill points";
  const stat = kind === "mental" ? "Mind" : "Agility";
  if (used > allowed) return `Too many ${noun}: ${used} used, but ${stat} allows ${allowed}.`;
  return `Too few ${noun}: ${used} used, but ${stat} allows ${allowed}.`;
}

function applyFloor(raw: number, house: HouseRules): number {
  return Math.max(floorFor(house), raw);
}

export function powerBaseCost(def: PowerDef, level: number, house: HouseRules): number | null {
  if (def.name === "Danger Sense") return house.dangerSenseCost;
  const cost = def.cost;
  switch (cost.type) {
    case "fixed":
      return typeof cost.points === "number" ? cost.points : null;
    case "per_level":
      return typeof cost.points_per_level === "number" ? cost.points_per_level * level : null;
    case "per_level_plus":
      return typeof cost.points_per_level === "number" && typeof cost.flat === "number"
        ? cost.points_per_level * level + cost.flat
        : null;
    case "table": {
      const value = cost.by_level?.[String(level)];
      return typeof value === "number" ? value : null;
    }
    case "fixed_base_plus_range_area":
      return typeof cost.base_points === "number" ? cost.base_points : null;
    default:
      return null;
  }
}

export function describePowerCost(def: PowerDef, house: HouseRules): string {
  if (def.name === "Danger Sense") return `${house.dangerSenseCost} pts`;
  const cost = def.cost;
  switch (cost.type) {
    case "fixed":
      return `${cost.points ?? "?"} pts`;
    case "per_level":
      return `${cost.points_per_level ?? "?"}/level`;
    case "per_level_plus":
      return `${cost.points_per_level ?? "?"}/level + ${cost.flat ?? 0}`;
    case "table": {
      const pairs = Object.entries(cost.by_level ?? {})
        .map(([level, points]) => `${level}→${points}`)
        .join(", ");
      return pairs || "table";
    }
    case "fixed_base_plus_range_area":
      return `${cost.base_points ?? 2} + range/area`;
    default:
      return cost.type;
  }
}

function enhancementAmount(
  rules: Ruleset,
  pick: EnhancementPick,
  issues: Issue[],
  path: string,
): { amount: number; detail: string } {
  const def = rules.enhancementByName.get(pick.name);
  if (!def) {
    issues.push(issue("warning", "unknown-mod", `Unknown enhancement "${pick.name}".`, path));
    return { amount: 0, detail: "" };
  }
  if (def.cost.points_by_size) {
    const size = pick.size ?? "";
    const amount = def.cost.points_by_size[size];
    if (amount == null) {
      issues.push(issue("warning", "mod-option", `${pick.name} needs a size.`, path));
      return { amount: 0, detail: "" };
    }
    return { amount, detail: size };
  }
  if (def.cost.points_by_duration) {
    const duration = pick.duration ?? "";
    const amount = def.cost.points_by_duration[duration];
    if (amount == null) {
      issues.push(issue("warning", "mod-option", `${pick.name} needs a duration.`, path));
      return { amount: 0, detail: "" };
    }
    return { amount, detail: duration };
  }
  if (pick.name === "Area (Ricochet)") {
    const targets = pick.extraTargets ?? 0;
    if (targets < 1) {
      issues.push(issue("warning", "mod-option", "Ricochet needs at least one extra target.", path));
      return { amount: 0, detail: "" };
    }
    return { amount: targets, detail: `${targets} extra` };
  }
  if (pick.name === "Custom") {
    const points = pick.points ?? 1;
    if (points < 1 || points > 5) {
      issues.push(issue("warning", "mod-option", "Custom enhancement is 1 to 5 points.", path));
    }
    const amount = Math.min(5, Math.max(1, points));
    return { amount, detail: pick.note ?? "" };
  }
  if (typeof def.cost.points === "number") {
    return { amount: def.cost.points, detail: pick.note ?? "" };
  }
  issues.push(issue("warning", "mod-option", `Set a point value for ${pick.name}.`, path));
  return { amount: 0, detail: "" };
}

function limitationAmount(
  rules: Ruleset,
  pick: LimitationPick,
  issues: Issue[],
  path: string,
): { amount: number; detail: string } {
  const def = rules.limitationByName.get(pick.name);
  if (!def) {
    issues.push(issue("warning", "unknown-mod", `Unknown limitation "${pick.name}".`, path));
    return { amount: 0, detail: "" };
  }
  if (pick.name === "Custom" || typeof def.cost.points !== "number") {
    const reduction = pick.reduction === 2 ? 2 : 1;
    if (pick.reduction != null && pick.reduction !== 1 && pick.reduction !== 2) {
      issues.push(issue("warning", "mod-option", "Custom limitation reduces by 1 or 2.", path));
    }
    return { amount: reduction, detail: pick.note ?? "" };
  }
  return { amount: def.cost.points, detail: pick.note ?? "" };
}

type Draft = {
  id: string;
  name: string;
  level: number;
  fixed: boolean;
  category: string;
  base: number;
  extras: number;
  reduction: number;
  surcharge: number;
  note: string;
  toHit: number | null;
  damage: number | null;
  stat: string;
  styles: string[];
  mods: ModLine[];
  mode: NestMode | null;
  child: Draft | null;
  nested: boolean;
  source: string;
};

function priceDraft(
  rules: Ruleset,
  house: HouseRules,
  inst: PowerInstance,
  issues: Issue[],
  depth: number,
): Draft {
  const path = `powers.${inst.id}`;
  const def = rules.powerByName.get(inst.name);
  const allowed = def ? allowedLevels(def.levels) : null;
  let base = 0;
  if (!def) {
    issues.push(issue("warning", "unknown-power", `Unknown power "${inst.name}".`, path));
  } else {
    if (allowed && !allowed.includes(inst.level)) {
      issues.push(
        issue(
          "warning",
          "power-level",
          `${def.name} level ${inst.level} is not one of ${allowed.join(", ")}.`,
          path,
        ),
      );
    }
    const computed = powerBaseCost(def, inst.level, house);
    if (computed == null) {
      issues.push(issue("warning", "power-level", `${def.name} has no cost at level ${inst.level}.`, path));
    } else {
      base = computed;
    }
    if (!house.awesomePowers1 && isAwesomeSource(def.source)) {
      issues.push(
        issue("warning", "awesome-disabled", `${def.name} is an Awesome Powers entry, and that catalog is off.`, path),
      );
    }
    if (def.name.startsWith("Teleportation") && inst.level > 5) {
      issues.push(
        issue("info", "teleport-cap", `${def.name} above 5 is for the Narrator to allow.`, path),
      );
    }
    if (def.stylesPerLevel) {
      const expected = def.stylesPerLevel[String(inst.level)];
      if (expected != null && inst.styles.length !== expected) {
        issues.push(
          issue(
            "warning",
            "martial-styles",
            `${def.name} ${inst.level} uses ${expected} styles, and this one has ${inst.styles.length}.`,
            path,
          ),
        );
      }
      for (const style of inst.styles) {
        if (!def.styles?.[style]) {
          issues.push(issue("warning", "martial-styles", `${style} is not a style on ${def.name}.`, path));
        }
      }
    }
    if (STAT_CHOICE.has(def.name) && !inst.stat) {
      issues.push(issue("warning", "missing-stat", `${def.name} needs a stat.`, path));
    }
    if (
      def.name === "Special Attack" &&
      inst.toHit != null &&
      inst.damage != null &&
      inst.toHit + inst.damage !== inst.level
    ) {
      issues.push(
        issue(
          "warning",
          "special-split",
          `Special Attack splits its ${inst.level} levels between to-hit and damage.`,
          path,
        ),
      );
    }
    const areaNative = def.descriptors.some((item) => /area/i.test(item));
    const rangeNative = def.descriptors.some((item) => /range/i.test(item));
    const names = new Set(inst.enhancements.map((item) => item.name));
    const areaOption = inst.enhancements.some((item) => rules.enhancementByName.get(item.name)?.type === "area_option");
    const rangeOption = inst.enhancements.some((item) => rules.enhancementByName.get(item.name)?.type === "range_option");
    if (areaOption && !areaNative && !names.has("Area")) {
      issues.push(
        issue("info", "range-area", `${def.name} does not include Area. Adding it is also +1.`, path),
      );
    }
    if (rangeOption && !rangeNative && !names.has("Range")) {
      issues.push(
        issue("info", "range-area", `${def.name} does not include Range. Adding it is also +1.`, path),
      );
    }
  }

  const mods: ModLine[] = [];
  let extras = 0;
  for (const pick of inst.enhancements) {
    if (inst.nested && LINK_NAMES.has(pick.name)) {
      issues.push(
        issue("info", "link-pair", `${pick.name} is priced on the nested power, not twice.`, path),
      );
      continue;
    }
    const priced = enhancementAmount(rules, pick, issues, path);
    extras += priced.amount;
    mods.push({ name: pick.name, amount: priced.amount, kind: "extra", detail: priced.detail });
    if (!inst.nested && LINK_NAMES.has(pick.name)) {
      issues.push(issue("warning", "link-pair", `${inst.name} has ${pick.name} but no nested power.`, path));
    }
  }
  const reductions: number[] = [];
  for (const pick of inst.limitations) {
    const priced = limitationAmount(rules, pick, issues, path);
    reductions.push(priced.amount);
    mods.push({ name: pick.name, amount: priced.amount, kind: "limit", detail: priced.detail });
  }
  const reduction = reductions.length ? Math.max(...reductions) : 0;
  if (inst.limitations.length > 1) {
    issues.push(
      issue(
        "info",
        "limitation-once",
        `${inst.name}: only the strongest limitation (−${reduction}) lowers the cost.`,
        path,
      ),
    );
  }

  let child: Draft | null = null;
  let surcharge = 0;
  let mode: Draft["mode"] = null;
  if (inst.nested) {
    mode = inst.nested.mode;
    if (depth > 0) {
      issues.push(issue("warning", "nested-depth", "A linked pair is only two powers.", path));
    } else {
      child = priceDraft(rules, house, inst.nested.power, issues, depth + 1);
      const same = !!def && def.category === child.category;
      if (mode === "linked") {
        surcharge = 0;
      } else if (mode === "multi-suite") {
        surcharge = 1;
        if (!house.awesomePowers1) {
          issues.push(issue("info", "awesome-disabled", "Same-suite Multi-Power is an Awesome Powers option.", path));
        }
      } else if (same) {
        surcharge = 1;
        if (mode === "multi-different") {
          issues.push(
            issue("warning", "link-value", `${inst.name} and ${child.name} share a category, so Multi-Power is +1.`, path),
          );
        }
      } else {
        surcharge = 2;
        if (mode === "multi-same") {
          issues.push(
            issue(
              "warning",
              "link-value",
              `${inst.name} and ${child.name} are different categories, so Multi-Power is +2.`,
              path,
            ),
          );
        }
      }
      if (mode !== "linked" && surcharge) {
        mods.push({
          name: mode === "multi-suite" ? "Multi-power (Same Power Suite)" : surcharge === 2 ? "Multi-Power (different category)" : "Multi-Power",
          amount: surcharge,
          kind: "link",
          detail: child.name,
        });
      }
    }
  }

  return {
    id: inst.id,
    name: inst.name,
    level: inst.level,
    fixed: def ? allowedLevels(def.levels) == null : false,
    category: def?.category ?? "",
    base,
    extras,
    reduction,
    surcharge,
    note: inst.note,
    toHit: inst.toHit,
    damage: inst.damage,
    stat: inst.stat,
    styles: inst.styles,
    mods,
    mode,
    child,
    nested: depth > 0,
    source: def?.source ?? "",
  };
}

function finish(draft: Draft, house: HouseRules, issues: Issue[]): PowerLine {
  const hostCore = draft.base + draft.extras - draft.reduction;
  let hostRaw = hostCore + draft.surcharge;
  let child = draft.child ? finish(draft.child, house, issues) : null;
  if (draft.mode === "linked" && child && draft.child) {
    const nestCore = draft.child.base + draft.child.extras - draft.child.reduction;
    const hostBody = hostCore;
    const nestBody = nestCore;
    if (nestBody > hostBody) {
      issues.push(
        issue(
          "warning",
          "link-value",
          `${child.name} costs more than ${draft.name} before Linked. Linked +2 belongs on the costlier power, and the added power should not exceed the host.`,
          `powers.${draft.id}`,
        ),
      );
    }
    if (house.linkedNestedPowersFree) {
      hostRaw = hostCore + 2;
      child = { ...child, charged: false, cost: 0 };
    } else if (nestBody > hostBody) {
      hostRaw = hostCore;
      const nestCost = applyFloor(nestCore + 2, house);
      child = { ...child, surcharge: 2, bookCost: nestCost, cost: nestCost, charged: true };
    } else {
      hostRaw = hostCore + 2;
    }
    const linkOnHost = hostRaw !== hostCore;
    if (linkOnHost) {
      draft.mods = [
        ...draft.mods,
        { name: "Linked", amount: 2, kind: "link", detail: child.name },
      ];
      draft.surcharge = 2;
    } else if (child) {
      child = {
        ...child,
        mods: [...child.mods, { name: "Linked", amount: 2, kind: "link", detail: draft.name }],
      };
    }
  } else if (child && draft.child && house.linkedNestedPowersFree) {
    const nestCore = draft.child.base + draft.child.extras - draft.child.reduction;
    if (nestCore > hostCore) {
      issues.push(
        issue(
          "warning",
          "link-value",
          `${child.name} costs more than ${draft.name} before Multi-Power.`,
          `powers.${draft.id}`,
        ),
      );
    }
    child = { ...child, charged: false, cost: 0 };
  } else if (child && draft.child) {
    const nestCore = draft.child.base + draft.child.extras - draft.child.reduction;
    if (nestCore > hostCore) {
      issues.push(
        issue(
          "warning",
          "link-value",
          `${child.name} costs more than ${draft.name} before Multi-Power.`,
          `powers.${draft.id}`,
        ),
      );
    }
  }

  const bookCost = applyFloor(hostRaw, house);
  return {
    id: draft.id,
    name: draft.name,
    level: draft.level,
    fixed: draft.fixed,
    base: draft.base,
    extras: draft.extras,
    reduction: draft.reduction,
    surcharge: draft.surcharge,
    bookCost,
    cost: bookCost,
    charged: true,
    nested: draft.nested,
    note: draft.note,
    toHit: draft.toHit,
    damage: draft.damage,
    stat: draft.stat,
    styles: draft.styles,
    mods: draft.mods,
    child,
  };
}

function chargedSum(line: PowerLine): number {
  return (line.charged ? line.cost : 0) + (line.child ? chargedSum(line.child) : 0);
}

function walk(lines: PowerLine[], fn: (line: PowerLine) => void) {
  for (const line of lines) {
    fn(line);
    if (line.child) walk([line.child], fn);
  }
}

function maxLevel(lines: PowerLine[], name: string): number {
  let best = 0;
  let seen = false;
  walk(lines, (line) => {
    if (line.name === name) {
      seen = true;
      best = Math.max(best, line.level);
    }
  });
  return seen ? best : 0;
}

function hasPower(lines: PowerLine[], name: string): boolean {
  let found = false;
  walk(lines, (line) => {
    if (line.name === name) found = true;
  });
  return found;
}

function formatLift(pounds: number): string {
  if (pounds < 2000) return `${pounds} lbs`;
  const tons = pounds / 2000;
  const text = Number.isInteger(tons) ? String(tons) : String(Number(tons.toPrecision(6)));
  return `${text} tons`;
}

export function skillMultiplier(stat: number, slots: number, specialties: number): number {
  return stat + slots - specialties;
}

export function walkPowerLines(lines: PowerLine[], fn: (line: PowerLine) => void) {
  walk(lines, fn);
}

export function resultNotesFromPowers(powerLines: PowerLine[]): string[] {
  const resultNotes: string[] = [];
  walk(powerLines, (line) => {
    if (line.name === "Heightened" && line.stat) {
      resultNotes.push(`Heightened ${line.stat}: +3 to the result of ${line.stat} rolls.`);
    }
    if (line.name === "Growing") {
      resultNotes.push(`Growing ${line.level}: +${line.level * 5} to the result of Brawn rolls.`);
    }
  });
  return resultNotes;
}

export function computeDerivedBundle(
  stats: Record<StatName, number>,
  powerLines: PowerLine[],
  options: {
    ageOld: boolean;
    liftByBrawn: Record<number, number>;
    humanities?: { specialties: string[] };
  },
): {
  derived: { base: DerivedStats; withPowers: DerivedStats; resultNotes: string[] };
  movement: MovementStats;
  languages: number;
} {
  const agility = stats.Agility;
  const brawn = stats.Brawn;
  const mind = stats.Mind;
  const superSpeed = maxLevel(powerLines, "Super Speed");
  const speedBonus = superSpeed === 5 ? 2 : superSpeed === 3 ? 1 : 0;
  const danger = hasPower(powerLines, "Danger Sense") ? 2 : 0;
  let fast = 0;
  walk(powerLines, (line) => {
    if (line.name === "Martial Arts Mastery" && line.styles.includes("Fast")) fast = 1;
  });
  const hits = options.ageOld ? 80 : 100;
  const withPowers: DerivedStats = {
    priority: agility + speedBonus + danger + fast,
    defence: agility + maxLevel(powerLines, "Deflect") + danger,
    mental_defence: mind + 2 * maxLevel(powerLines, "Mind Shield"),
    soak: brawn + maxLevel(powerLines, "Armor"),
    hits,
  };
  const base: DerivedStats = {
    priority: agility,
    defence: agility,
    mental_defence: mind,
    soak: brawn,
    hits,
  };
  const liftBase = options.liftByBrawn[brawn] ?? 0;
  let heightenedBrawn = false;
  walk(powerLines, (line) => {
    if (line.name === "Heightened" && line.stat === "Brawn") heightenedBrawn = true;
  });
  let lift = liftBase * (heightenedBrawn ? 3 : 1);
  const shrink = maxLevel(powerLines, "Shrinking");
  if (shrink > 0) lift = lift / (2 * shrink);
  const superRunning = hasPower(powerLines, "Super Running") ? maxLevel(powerLines, "Super Running") : null;
  const fleet = hasPower(powerLines, "Fleet of Foot");
  const run =
    superRunning != null ? agility * (3 + superRunning) : fleet ? agility * 4 : Math.max(1, agility * 3);
  const superJump = hasPower(powerLines, "Super Jump");
  let jump = brawn ** 2 * (superJump ? 10 : 1);
  if (fleet && !superJump) jump += 1;
  const superSwim = hasPower(powerLines, "Super Swimming") ? maxLevel(powerLines, "Super Swimming") : null;
  const swim = superSwim != null ? brawn * (1 + superSwim) : brawn;
  const clinging = hasPower(powerLines, "Clinging");
  const climb = clinging ? run : brawn;
  const fly = hasPower(powerLines, "Flight") ? 5 * maxLevel(powerLines, "Flight") : 0;
  const humanities = options.humanities;
  const languages = humanities
    ? mind * (humanities.specialties.includes("Foreign Cultures") ? 3 : 2)
    : mind;
  return {
    derived: { base, withPowers, resultNotes: resultNotesFromPowers(powerLines) },
    movement: { lift: formatLift(lift), run, jump, climb, swim, fly },
    languages,
  };
}

export function evaluateCharacter(character: Character, rules: Ruleset, house: HouseRules): Evaluation {
  const issues: Issue[] = [];
  if (!character.name.trim()) {
    issues.push(issue("info", "empty-name", "This character has no name yet.", "concept.name"));
  }
  const statLines = rules.stats.map((def) => {
    const rank = character.stats[def.name];
    if (!Number.isInteger(rank) || rank < def.min || rank > def.max) {
      issues.push(
        issue("warning", "stat-range", `${def.name} must be a whole number from ${def.min} to ${def.max}.`, `stats.${def.name}`),
      );
    }
    const safe = Number.isFinite(rank) ? rank : 0;
    return {
      name: def.name,
      rank: safe,
      points: def.costPerPoint * safe,
      summary: def.summary,
    };
  });
  const statPoints = statLines.reduce((sum, line) => sum + line.points, 0);

  const drafts = character.powers.map((power) => priceDraft(rules, house, power, issues, 0));
  const powerLines = drafts.map((draft) => finish(draft, house, issues));

  const shareLines: ShareLine[] = [];
  const seen = new Set<string>();
  for (const power of character.powers) {
    const otherId = power.sharesLimitationWith;
    if (!otherId || seen.has(power.id)) continue;
    const other = character.powers.find((item) => item.id === otherId);
    const path = `powers.${power.id}`;
    if (!other || other.sharesLimitationWith !== power.id) {
      issues.push(
        issue("warning", "share-limitation", "Both powers have to point at each other to share a limitation.", path),
      );
      continue;
    }
    seen.add(power.id);
    seen.add(other.id);
    const lineA = powerLines.find((line) => line.id === power.id);
    const lineB = powerLines.find((line) => line.id === other.id);
    if (!lineA || !lineB) continue;
    if (lineA.child || lineB.child || lineA.surcharge || lineB.surcharge) {
      issues.push(
        issue("warning", "share-limitation", "Shared limitations are for two plain level-1 powers, not linked ones.", path),
      );
      continue;
    }
    if (lineA.base !== 1 || lineB.base !== 1 || lineA.reduction <= 0 || lineB.reduction <= 0) {
      issues.push(
        issue(
          "warning",
          "share-limitation",
          "A shared limitation is for two 1-point powers that each carry that limitation.",
          path,
        ),
      );
      continue;
    }
    const combined = lineA.base + lineA.extras + lineB.base + lineB.extras - Math.max(lineA.reduction, lineB.reduction);
    const pairCost = applyFloor(combined, house);
    const delta = pairCost - (lineA.cost + lineB.cost);
    shareLines.push({ names: [lineA.name, lineB.name], delta, pairCost });
  }

  const powerPoints =
    powerLines.reduce((sum, line) => sum + chargedSum(line), 0) + shareLines.reduce((sum, line) => sum + line.delta, 0);

  const weaknessLines = character.weaknesses.map((weakness) => {
    const def = rules.weaknessByName.get(weakness.name);
    if (!def) {
      issues.push(issue("warning", "unknown-power", `Unknown weakness "${weakness.name}".`, `weaknesses.${weakness.id}`));
    }
    if (!weakness.sourceDetail.trim()) {
      issues.push(
        issue("warning", "weakness-detail", `${weakness.name} needs the thing it reacts to.`, `weaknesses.${weakness.id}`),
      );
    }
    return {
      id: weakness.id,
      name: weakness.name,
      refund: def?.refund ?? 0,
      sourceDetail: weakness.sourceDetail,
      summary: def?.summary ?? "",
    };
  });
  if (weaknessLines.length > 1) {
    issues.push(
      issue("info", "weakness-count", "More than one weakness is a Narrator call.", "weaknesses"),
    );
  }
  const weaknessRefund = weaknessLines.reduce((sum, line) => sum + line.refund, 0);

  for (const advantage of character.advantages) {
    if (!rules.advantageByName.has(advantage.name)) {
      issues.push(issue("warning", "unknown-power", `Unknown advantage "${advantage.name}".`, `advantages.${advantage.id}`));
    }
  }
  for (const disadvantage of character.disadvantages) {
    if (!rules.disadvantageByName.has(disadvantage.name)) {
      issues.push(
        issue("warning", "unknown-power", `Unknown disadvantage "${disadvantage.name}".`, `disadvantages.${disadvantage.id}`),
      );
    }
  }
  if (character.advantages.length !== character.disadvantages.length) {
    issues.push(
      issue(
        "warning",
        "adv-balance",
        `Advantages (${character.advantages.length}) and disadvantages (${character.disadvantages.length}) have to match in number.`,
        "advantages",
      ),
    );
  }
  const advantageNames = new Set(character.advantages.map((item) => item.name));
  const disadvantageNames = character.disadvantages.map((item) => item.name);
  for (const [bad, good] of CONFLICTS) {
    if (disadvantageNames.includes(bad) && advantageNames.has(good)) {
      issues.push(issue("warning", "conflict-traits", `${bad} fights with ${good}.`, "advantages"));
    }
  }

  const everyPower = character.powers.flatMap((power) =>
    power.nested ? [power, power.nested.power] : [power],
  );
  const heightened = everyPower.filter((power) => power.name === "Heightened");
  if (heightened.length > 3) {
    issues.push(issue("warning", "heightened", "Heightened can be taken at most three times.", "powers"));
  }
  const seenStats = new Set<string>();
  for (const power of heightened) {
    if (!power.stat) continue;
    if (seenStats.has(power.stat)) {
      issues.push(issue("warning", "heightened", `Heightened is already on ${power.stat}.`, `powers.${power.id}`));
    }
    seenStats.add(power.stat);
  }

  const hasDisadvantage = (name: string) => character.disadvantages.some((item) => item.name === name);
  const skillful = everyPower
    .filter((power) => power.name === "Skillful")
    .reduce((sum, power) => sum + power.level, 0);
  if (hasDisadvantage("Unskilled") && skillful > 0) {
    issues.push(issue("warning", "unskilled-conflict", "Unskilled cannot also take Skillful.", "skills"));
  }
  if (hasDisadvantage("Unskilled") && advantageNames.has("Jack of All Trades")) {
    issues.push(issue("warning", "unskilled-conflict", "Unskilled cannot also take Jack of All Trades.", "advantages"));
  }
  if (hasDisadvantage("Normal")) {
    const normal = character.normalStats;
    if (!normal) {
      issues.push(issue("warning", "normal-form", "Normal needs civilian Brawn and Agility, each 2 or less.", "stats"));
    } else if (normal.Brawn > 2 || normal.Agility > 2) {
      issues.push(issue("warning", "normal-form", "In normal form, Brawn and Agility cannot go above 2.", "stats"));
    }
  }

  let mental = character.stats.Mind;
  let physical = character.stats.Agility;
  const unskilled = hasDisadvantage("Unskilled");
  const young = hasDisadvantage("Age (Young)");
  if (unskilled) {
    mental = Math.floor(mental / 2);
    physical = Math.floor(physical / 2);
  }
  const flexible = skillful * 2;
  let slotTotal = mental + physical + flexible;
  if (young) slotTotal -= 1;
  const usedMental = character.skills.mental.reduce((sum, skill) => sum + skill.slots, 0);
  const usedPhysical = character.skills.physical.reduce((sum, skill) => sum + skill.slots, 0);
  const skillBudget: SkillBudget = {
    mental,
    physical,
    flexible,
    total: slotTotal,
    usedMental,
    usedPhysical,
    skillful,
    unskilled,
    young,
  };
  if (flexible > 0) {
    if (usedMental + usedPhysical !== slotTotal) {
      const used = usedMental + usedPhysical;
      const lead = used > slotTotal ? "Too many skill points" : "Too few skill points";
      issues.push(
        issue("warning", "skill-slots", `${lead}: ${used} used, and this build has ${slotTotal}.`, "skills"),
      );
    }
  } else if (young) {
    if (usedMental > mental || usedPhysical > physical || usedMental + usedPhysical !== slotTotal) {
      issues.push(
        issue(
          "warning",
          "skill-slots",
          `Age (Young) drops one skill point. Use ${slotTotal} across mental skill points (up to ${mental}) and physical skill points (up to ${physical}).`,
          "skills",
        ),
      );
    }
  } else {
    if (usedMental !== mental) {
      issues.push(issue("warning", "skill-slots", skillPointBudgetMessage("mental", usedMental, mental), "skills.mental"));
    }
    if (usedPhysical !== physical) {
      issues.push(
        issue("warning", "skill-slots", skillPointBudgetMessage("physical", usedPhysical, physical), "skills.physical"),
      );
    }
  }

  const skillLines: SkillLine[] = [];
  for (const category of ["mental", "physical"] as const) {
    const catalog = rules.skills[category].skills;
    const stat = category === "mental" ? character.stats.Mind : character.stats.Agility;
    const seenSkills = new Set<string>();
    for (const pick of character.skills[category]) {
      const skillPath = `skills.${category}.${pick.skill}`;
      if (seenSkills.has(pick.skill)) {
        issues.push(issue("warning", "duplicate-skill", `${pick.skill} is listed twice.`, skillPath));
      }
      seenSkills.add(pick.skill);
      const specialties = catalog[pick.skill];
      if (!specialties) {
        issues.push(issue("warning", "unknown-power", `Unknown ${category} skill "${pick.skill}".`, skillPath));
      } else if (character.campaignSetting === "nexara" && pick.skill === "Occultism") {
        issues.push(issue("warning", "nexara-occultism", "Occultism is not allowed for Nexara characters.", skillPath));
      } else {
        for (const specialty of pick.specialties) {
          if (!specialties.includes(specialty)) {
            issues.push(
              issue("info", "skill-specialty", `${specialty} is not on the ${pick.skill} list.`, skillPath),
            );
          }
        }
      }
      if (pick.slots < 1) {
        issues.push(issue("warning", "skill-slots", `${pick.skill} needs at least one skill point.`, skillPath));
      }
      if (pick.specialties.length < 1) {
        issues.push(issue("warning", "skill-specialty", `${pick.skill} needs a specialty.`, skillPath));
      }
      skillLines.push({
        category,
        skill: pick.skill,
        slots: pick.slots,
        specialties: pick.specialties,
        multiplier: skillMultiplier(stat, pick.slots, pick.specialties.length),
      });
    }
  }

  const campaign = Number.isFinite(character.campaignPoints) ? character.campaignPoints : 0;
  if (!Number.isInteger(campaign) || campaign < 0) {
    issues.push(issue("warning", "campaign", "Campaign points should be a whole number, zero or more.", "concept"));
  }
  const total = statPoints + powerPoints - weaknessRefund;
  const heroPoints = Math.max(0, campaign - total);
  const setbacks = Math.max(0, total - campaign);
  if (character.campaignSetting === "nexara") {
    for (const power of character.powers) {
      if (
        power.name === "Teleportation (Dimensional)" ||
        power.name === "Ghost Form (Astral Projection)" ||
        power.name === "Clairvoyance" ||
        power.name === "Summoning" ||
        power.name === "Summoning (Animation)"
      ) {
        issues.push(issue("warning", "nexara-power", `${power.name} is outside Nexara starter guardrails.`, `powers.${power.id}`));
      }
    }
  }
  const humanities = character.skills.mental.find((skill) => skill.skill === "Humanities");
  const play = computeDerivedBundle(character.stats, powerLines, {
    ageOld: hasDisadvantage("Age (Old)"),
    liftByBrawn: rules.liftByBrawn,
    humanities,
  });

  return {
    totals: {
      statPoints,
      powerPoints,
      weaknessRefund,
      total,
      campaign,
      heroPoints,
      setbacks,
      advantages: character.advantages.length,
      disadvantages: character.disadvantages.length,
      heroDice: Math.floor(heroPoints / 5),
      heroPointRemainder: heroPoints % 5,
    },
    statLines,
    powerLines,
    shareLines,
    weaknessLines,
    skillBudget,
    skillLines,
    derived: play.derived,
    movement: play.movement,
    languages: play.languages,
    issues,
  };
}

export function warnings(evaluation: Evaluation): Issue[] {
  return evaluation.issues.filter((item) => item.severity === "warning");
}

export function catalogPowers(rules: Ruleset, house: HouseRules): PowerDef[] {
  return rules.powers.filter((power) => house.awesomePowers1 || !isAwesomeSource(power.source));
}

export function catalogModifiers(list: ModifierDef[], house: HouseRules): ModifierDef[] {
  return list.filter((item) => (house.awesomePowers1 || !isAwesomeSource(item.source)) && !LINK_NAMES.has(item.name));
}

export { formatLift };
