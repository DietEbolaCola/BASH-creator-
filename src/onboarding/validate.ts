import { evaluateCharacter } from "../engine/evaluate";
import { TABLE_DEFAULTS } from "../engine/house";
import type { Character } from "../model/character";
import { allowedLevels } from "../rules/levels";
import { rules } from "../rules/load";
import { TIERS } from "./config";
import { exampleToCharacter, type OnboardingExample } from "./examples";
import { AWESOME_POWERS, NEXARA_BLOCKED_POWERS, NEXARA_BLOCKED_SKILLS } from "./guardrails";
import type { OnboardingTier } from "./types";

export type ValidationResult = {
  ok: boolean;
  errors: string[];
  totals: {
    statPoints: number;
    powerPoints: number;
    weaknessRefund: number;
    total: number;
    heroPoints: number;
  };
};

const CONFLICTS: [string, string][] = [
  ["Resources", "Destitute"],
  ["Headquarters", "Destitute"],
  ["Super Vehicle", "Destitute"],
  ["Jack of All Trades", "Unskilled"],
  ["Celebrity", "Destitute"],
  ["Celebrity", "Secret"],
  ["Security Clearance", "On the Run"],
];

export function validateGeneratedCharacter(
  character: Character,
  options: { campaign: "catalyst" | "nexara"; tier: OnboardingTier; complexity?: "streamlined" | "toolbox"; simpler?: boolean },
): ValidationResult {
  const errors: string[] = [];
  const evaluation = evaluateCharacter(character, rules, TABLE_DEFAULTS);
  const tier = TIERS[options.tier];
  for (const stat of ["Brawn", "Agility", "Mind"] as const) {
    const value = character.stats[stat];
    if (!Number.isInteger(value) || value < 0 || value > 5) errors.push(`stat ${stat}=${value} out of range 0-5`);
  }
  if (evaluation.totals.statPoints !== 2 * (character.stats.Brawn + character.stats.Agility + character.stats.Mind)) {
    errors.push("stat cost mismatch");
  }
  for (const line of evaluation.powerLines) {
    const def = rules.powerByName.get(line.name);
    if (!def) {
      errors.push(`unknown power ${line.name}`);
      continue;
    }
    const allowed = allowedLevels(def.levels);
    if (allowed && !allowed.includes(line.level) && def.levels !== "fixed") {
      errors.push(`${line.name} level ${line.level} not allowed`);
    }
    if (allowed && line.level > tier.powerLevelCap && line.name !== "Teleportation") {
      errors.push(`${line.name} level ${line.level} exceeds tier cap ${tier.powerLevelCap}`);
    }
    if (line.cost < 1) errors.push(`${line.name} costs less than 1`);
    if (AWESOME_POWERS.has(line.name) || def.source.startsWith("awesome_powers")) {
      errors.push(`${line.name} is Awesome Powers #1`);
    }
    if (options.campaign === "nexara" && NEXARA_BLOCKED_POWERS.has(line.name)) {
      errors.push(`Nexara guardrail: ${line.name}`);
    }
    const power = character.powers.find((item) => item.id === line.id);
    if (options.campaign === "nexara" && power && !power.detachableGadget) {
      if (power.limitations.some((item) => item.name === "Gadget (Easily Taken)")) {
        errors.push(`Nexara guardrail: Gadget (Easily Taken) on ${line.name}`);
      }
    }
    if (line.name === "Danger Sense" && line.cost !== 3) errors.push("Danger Sense must cost 3 CP");
  }
  if (options.complexity) {
    const [lo, hi] = tier.powerCount[options.complexity];
    const count = character.powers.length;
    if (!options.simpler && (count < lo || count > hi)) {
      errors.push(`${count} powers outside ${options.complexity} range ${lo}-${hi}`);
    }
  }
  if (character.weaknesses.length > 1) errors.push("more than one weakness");
  if (character.advantages.length !== character.disadvantages.length) errors.push("advantages/disadvantages not 1-for-1");
  for (const advantage of character.advantages) {
    for (const disadvantage of character.disadvantages) {
      if (CONFLICTS.some(([a, d]) => a === advantage.name && d === disadvantage.name)) {
        errors.push(`conflicting pair ${advantage.name} + ${disadvantage.name}`);
      }
    }
  }
  if (evaluation.totals.total > options.tier) errors.push(`overspent: ${evaluation.totals.total} > ${options.tier}`);
  if (evaluation.totals.setbacks !== 0) errors.push("setbacks generated");
  for (const category of ["mental", "physical"] as const) {
    for (const skill of character.skills[category]) {
      if (!rules.skills[category].skills[skill.skill]) errors.push(`unknown ${category} skill ${skill.skill}`);
      if (options.campaign === "nexara" && NEXARA_BLOCKED_SKILLS.has(skill.skill)) {
        errors.push(`Nexara guardrail: skill ${skill.skill}`);
      }
    }
  }
  if (evaluation.issues.some((issue) => issue.severity === "warning" && issue.code !== "adv-disadv")) {
    for (const issue of evaluation.issues.filter((item) => item.severity === "warning")) {
      if (issue.code === "skill-slots" || issue.code === "special-split" || issue.code === "unknown-power" || issue.code === "normal-form") {
        errors.push(issue.message);
      }
    }
  }
  return {
    ok: errors.length === 0,
    errors,
    totals: {
      statPoints: evaluation.totals.statPoints,
      powerPoints: evaluation.totals.powerPoints,
      weaknessRefund: evaluation.totals.weaknessRefund,
      total: evaluation.totals.total,
      heroPoints: evaluation.totals.heroPoints,
    },
  };
}

export function validateExample(example: OnboardingExample): ValidationResult {
  const character = exampleToCharacter(example);
  const result = validateGeneratedCharacter(character, {
    campaign: example.campaign === "Nexara" ? "nexara" : "catalyst",
    tier: example.campaign_points as OnboardingTier,
    complexity: example.complexity,
  });
  const expected = example.expected;
  if (result.totals.statPoints !== expected.stat_points) result.errors.push(`stat_points ${result.totals.statPoints} != ${expected.stat_points}`);
  if (result.totals.powerPoints !== expected.power_points) result.errors.push(`power_points ${result.totals.powerPoints} != ${expected.power_points}`);
  if (result.totals.weaknessRefund !== expected.weakness_refund) {
    result.errors.push(`weakness_refund ${result.totals.weaknessRefund} != ${expected.weakness_refund}`);
  }
  if (result.totals.total !== expected.total_points) result.errors.push(`total_points ${result.totals.total} != ${expected.total_points}`);
  if (result.totals.heroPoints !== expected.hero_points) result.errors.push(`hero_points ${result.totals.heroPoints} != ${expected.hero_points}`);
  result.ok = result.errors.length === 0;
  return result;
}
