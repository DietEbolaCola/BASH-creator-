import { evaluateCharacter } from "../engine/evaluate";
import { TABLE_DEFAULTS } from "../engine/house";
import { blankPower, createCharacter, uid, type Character, type PowerInstance, type SkillPick } from "../model/character";
import { rules } from "../rules/load";
import {
  CAMPAIGNS,
  COMPLICATIONS,
  EDGES,
  STAT_SPLITS,
  TIERS,
  lifeOption,
  sourceLabel,
} from "./config";
import { exampleByName, exampleToCharacter } from "./examples";
import { NEXARA_BLOCKED_POWERS, NEXARA_BLOCKED_SKILLS, powerAllowedForStarter, shouldApplyGadget, skillAllowed } from "./guardrails";
import type {
  ComplexityId,
  GmFlag,
  OnboardingAnswers,
  OnboardingIdentity,
  OnboardingTier,
  VariantId,
} from "./types";

export type StarterBuild = {
  variant: VariantId;
  title: string;
  concept: string;
  summary: string;
  character: Character;
  flags: GmFlag[];
};

const HOUSE = TABLE_DEFAULTS;

function makePower(
  name: string,
  level: number,
  extras: Partial<PowerInstance> = {},
): PowerInstance {
  const power = blankPower(name, level);
  Object.assign(power, extras);
  if (name === "Special Attack" && power.toHit == null && power.damage == null) {
    const damage = Math.floor(level / 2);
    power.damage = damage;
    power.toHit = level - damage;
  }
  if (name === "Martial Arts Mastery" && power.styles.length === 0) {
    power.styles = level >= 2 ? ["Fast", "Defensive", "Tricky"] : ["Defensive"];
  }
  return power;
}

function gadget(power: PowerInstance, answers: OnboardingAnswers, detachable: boolean): PowerInstance {
  if (
    shouldApplyGadget({
      campaign: answers.campaign,
      powerSource: answers.powerSource,
      detachableGadget: detachable,
    })
  ) {
    power.limitations = [...power.limitations, { name: "Gadget (Easily Taken)" }];
    power.detachableGadget = true;
  }
  return power;
}

function fillSkills(
  answers: OnboardingAnswers,
  stats: Character["stats"],
  young: boolean,
): Character["skills"] {
  const life = lifeOption(answers.campaign, answers.lifeOffClock);
  const fill = (templates: typeof life.mental, slots: number, category: "mental" | "physical"): SkillPick[] => {
    const allowed = templates.filter((item) => skillAllowed(answers.campaign, item.skill));
    const picks: SkillPick[] = [];
    let remaining = Math.max(0, slots);
    for (const template of allowed) {
      if (remaining <= 0) break;
      picks.push({ skill: template.skill, slots: 1, specialties: [template.specialty] });
      remaining -= 1;
    }
    if (remaining > 0 && picks[0]) picks[0] = { ...picks[0], slots: picks[0].slots + remaining };
    if (picks.length === 0 && remaining > 0) {
      const fallback = category === "mental" ? { skill: "Investigation", specialty: "Analysis" } : { skill: "Athletics", specialty: "Running" };
      picks.push({ skill: fallback.skill, slots: remaining, specialties: [fallback.specialty] });
    }
    return picks;
  };
  let mentalSlots = stats.Mind;
  let physicalSlots = stats.Agility;
  if (young) {
    if (physicalSlots > 0) physicalSlots -= 1;
    else mentalSlots = Math.max(0, mentalSlots - 1);
  }
  return {
    mental: fill(life.mental, mentalSlots, "mental"),
    physical: fill(life.physical, physicalSlots, "physical"),
  };
}

function statsFor(answers: OnboardingAnswers, variant: VariantId): Character["stats"] {
  const split = { ...STAT_SPLITS[answers.tier][answers.instinct] };
  if (variant === "simpler" && answers.tier === 15 && answers.instinct === "balanced") {
    return { ...STAT_SPLITS[15].speed };
  }
  return split;
}

function conceptLine(answers: OnboardingAnswers): string {
  const campaign = CAMPAIGNS[answers.campaign].label;
  const source = sourceLabel(answers.campaign, answers.powerSource);
  const life = lifeOption(answers.campaign, answers.lifeOffClock);
  return `${campaign} · ${source} · ${life.label}`;
}

function traits(answers: OnboardingAnswers): Pick<Character, "advantages" | "disadvantages" | "weaknesses" | "normalStats"> {
  const advantages = answers.edges.map((id) => {
    const edge = EDGES.find((item) => item.id === id);
    return { id: uid(), name: edge?.advantage ?? id, note: "" };
  });
  const disadvantages = answers.complications.map((id) => {
    const row = COMPLICATIONS.find((item) => item.id === id);
    return { id: uid(), name: row?.disadvantage ?? id, note: "" };
  });
  const weaknesses = answers.weakness
    ? [{ id: uid(), name: answers.weakness.name, sourceDetail: answers.weakness.source }]
    : [];
  return { advantages, disadvantages, weaknesses, normalStats: null };
}

function applyNormal(character: Character, answers: OnboardingAnswers): GmFlag[] {
  const flags: GmFlag[] = [];
  if (!character.disadvantages.some((item) => item.name === "Normal")) return flags;
  character.normalStats = {
    Brawn: Math.min(2, character.stats.Brawn),
    Agility: Math.min(2, character.stats.Agility),
    Mind: character.stats.Mind,
  };
  if (character.stats.Brawn > 2 || character.stats.Agility > 2) {
    flags.push({
      code: "normal-review",
      message: "Normal with Brawn or Agility above 2. Flagged for GM review; heroic stats were not silently capped.",
    });
  }
  void answers;
  return flags;
}

function collectFlags(character: Character, answers: OnboardingAnswers, variant: VariantId): GmFlag[] {
  const flags = applyNormal(character, answers);
  const evaluation = evaluateCharacter(character, rules, HOUSE);
  if (answers.weakness?.name.startsWith("Devastating")) {
    flags.push({ code: "devastating-weakness", message: "A Devastating weakness needs GM approval." });
  }
  const [lo, hi] = TIERS[answers.tier].heroPointTarget;
  const simplerBank = variant === "simpler" && evaluation.totals.heroPoints >= 4 && evaluation.totals.heroPoints <= 6;
  if (!simplerBank && (evaluation.totals.heroPoints < lo || evaluation.totals.heroPoints > hi)) {
    flags.push({
      code: "hero-points",
      message: `Hero Points ${evaluation.totals.heroPoints} sit outside the ${lo}–${hi} target for this tier.`,
    });
  }
  return flags;
}

function finishCharacter(
  answers: OnboardingAnswers,
  stats: Character["stats"],
  powers: PowerInstance[],
  extras?: Partial<Character>,
): Character {
  const character = createCharacter(rules);
  const traitPack = traits(answers);
  const young = answers.complications.includes("young");
  character.name = extras?.name ?? "";
  character.concept = extras?.concept ?? conceptLine(answers);
  character.identity = extras?.identity ?? "";
  character.mentalMalfunction = extras?.mentalMalfunction ?? "";
  character.notes = extras?.notes ?? "";
  character.campaignSetting = answers.campaign;
  character.campaignPoints = answers.tier;
  character.powerLevelName = answers.tier === 60 ? "Cosmic" : "Custom";
  character.stats = stats;
  character.powers = powers.filter((power) => powerAllowedForStarter(answers.campaign, power.name));
  character.advantages = traitPack.advantages;
  character.disadvantages = traitPack.disadvantages;
  character.weaknesses = traitPack.weaknesses;
  character.skills = fillSkills(answers, stats, young);
  character.skills.mental = character.skills.mental.filter((skill) => skillAllowed(answers.campaign, skill.skill));
  if (answers.powerSource === "gear" || answers.powerSource === "artifact") {
    character.notes = extras?.notes ?? gearNote(answers);
  }
  return character;
}

function gearNote(answers: OnboardingAnswers): string {
  if (answers.campaign === "nexara" && answers.powerSource === "gear") {
    return "High-tech wearables or a nanotech suit.";
  }
  if (answers.powerSource === "artifact") return "Ancient artifact or relic.";
  if (answers.powerSource === "gear") return "High-tech gadgets.";
  return "";
}

function detachableFor(answers: OnboardingAnswers): boolean {
  if (answers.campaign === "nexara") return false;
  return answers.powerSource === "gear" || answers.powerSource === "artifact";
}

function offensePower(answers: OnboardingAnswers, variant: VariantId, complexity: ComplexityId): PowerInstance {
  const cap = TIERS[answers.tier].powerLevelCap;
  const detachable = detachableFor(answers);
  const simpler = variant === "simpler";
  if (answers.offense === "melee") {
    const level = simpler ? Math.min(3, cap) : Math.min(answers.tier === 15 ? 3 : cap, cap);
    const power = makePower("Special Attack", Math.max(1, level), {
      note: detachable ? "Handheld weapon" : answers.campaign === "nexara" ? "Suit strike" : "Close combat",
    });
    return gadget(power, answers, detachable);
  }
  if (answers.offense === "control") {
    const name = answers.instinct === "brains" ? "Immobilization" : "Telekinesis";
    const level = simpler ? 2 : Math.min(3, cap);
    return gadget(makePower(name, level), answers, detachable);
  }
  const rangedLevel =
    answers.tier === 15 ? 3 : simpler || complexity === "toolbox" ? Math.min(4, cap) : Math.min(5, cap);
  const power = makePower("Special Attack", rangedLevel, {
    note: answers.campaign === "nexara" && answers.powerSource === "gear" ? "Suit light-lance" : detachable ? "Wrist weapon" : "Ranged attack",
  });
  if (answers.offense === "ranged" || answers.offense === "tricks") {
    const range = simpler || complexity === "toolbox" || answers.tier === 15 ? "Range (Mid)" : answers.offense === "ranged" ? "Range (Mid)" : "Range (Long)";
    if (answers.tier !== 15) power.enhancements.push({ name: range });
    if (!simpler && complexity === "streamlined" && answers.offense === "tricks" && answers.tier >= 30) {
      power.enhancements.push({ name: "Extra Effect", note: "Trick shots" });
    }
  }
  if (answers.instinct === "brains" && answers.offense === "ranged" && complexity === "toolbox") {
    return gadget(makePower("Mind Spikes", Math.min(3, cap), { note: "Mind blast" }), answers, detachable);
  }
  return gadget(power, answers, detachable);
}

function defensePower(answers: OnboardingAnswers, variant: VariantId): PowerInstance | null {
  const cap = TIERS[answers.tier].powerLevelCap;
  const detachable = detachableFor(answers);
  const simpler = variant === "simpler";
  if (answers.defense === "armor") {
    return gadget(makePower("Armor", simpler ? 2 : Math.min(3, cap)), answers, detachable && answers.powerSource === "gear");
  }
  if (answers.defense === "barrier") {
    const level = simpler ? 3 : answers.tier === 15 ? 2 : 3;
    return gadget(makePower("Force Field", Math.min(level, cap), { note: answers.campaign === "nexara" ? "Suit barrier" : "Barrier" }), answers, false);
  }
  if (answers.defense === "evasion") {
    return makePower("Danger Sense", 3, { note: "Danger Sense" });
  }
  return makePower("Healing", Math.min(simpler ? 2 : 3, cap));
}

function movementPower(answers: OnboardingAnswers, variant: VariantId): PowerInstance | null {
  if (answers.movement === "grounded") return null;
  const cap = TIERS[answers.tier].powerLevelCap;
  const detachable = detachableFor(answers);
  const simpler = variant === "simpler";
  if (answers.movement === "flight") {
    const level = answers.tier === 15 ? 1 : simpler ? 2 : 3;
    return gadget(
      makePower("Flight", Math.min(level, cap), { note: answers.campaign === "nexara" ? "Suit thrusters" : detachable ? "Flight pack" : "Flight" }),
      answers,
      detachable,
    );
  }
  if (answers.movement === "speed") {
    const level = answers.tier === 60 && !simpler ? 5 : 3;
    return makePower("Super Speed", level);
  }
  if (answers.movement === "teleport") {
    return makePower("Teleportation", Math.min(simpler ? 2 : 3, cap));
  }
  if (answers.powerSource === "gear" || answers.powerSource === "artifact") {
    return gadget(makePower("Swinging", 2, { note: "Grapnel line" }), answers, detachable || answers.campaign !== "nexara" ? detachable : false);
  }
  return makePower("Super Jump", 1);
}

function utilityPowers(answers: OnboardingAnswers): PowerInstance[] {
  const extras: PowerInstance[] = [];
  if (answers.offense === "tricks") extras.push(makePower("Weapon Technique", 1), makePower("Illusion", 1));
  if (answers.powerSource === "magic") extras.push(makePower("X Mastery", Math.min(3, TIERS[answers.tier].powerLevelCap)));
  if (answers.powerSource === "training") extras.push(makePower("Martial Arts Mastery", 1, { styles: ["Defensive"] }));
  extras.push(makePower("Keen Senses", 1), makePower("Mind Shield", 1), makePower("Deflect", 1));
  return extras.filter((power) => powerAllowedForStarter(answers.campaign, power.name));
}

function raiseTowardBudget(character: Character, answers: OnboardingAnswers, variant: VariantId): void {
  const cap = TIERS[answers.tier].powerLevelCap;
  const statsCP = 2 * (character.stats.Brawn + character.stats.Agility + character.stats.Mind);
  const refund = character.weaknesses.reduce((sum, weakness) => sum + (rules.weaknessByName.get(weakness.name)?.refund ?? 0), 0);
  const budget = answers.tier - statsCP - 2 + refund;
  const target = variant === "simpler" ? budget - 2 : budget;
  const ceiling = answers.tier;
  for (let step = 0; step < 12; step += 1) {
    const evaluation = evaluateCharacter(character, rules, HOUSE);
    if (evaluation.totals.total > ceiling) break;
    if (evaluation.totals.powerPoints >= target) break;
    const offense = character.powers[0];
    if (offense && offense.name !== "Danger Sense" && offense.name !== "Super Speed") {
      const def = rules.powerByName.get(offense.name);
      const next = offense.level + 1;
      if (def && next <= cap && (offense.name !== "Armor" || next <= 3)) {
        offense.level = next;
        if (offense.name === "Special Attack") {
          const damage = Math.floor(next / 2);
          offense.damage = damage;
          offense.toHit = next - damage;
        }
        continue;
      }
    }
    break;
  }
  while (evaluateCharacter(character, rules, HOUSE).totals.total > ceiling && character.powers.length > 1) {
    const last = character.powers[character.powers.length - 1];
    if (last.level > 1 && last.name !== "Danger Sense") last.level -= 1;
    else character.powers.pop();
  }
}

function repair(character: Character, answers: OnboardingAnswers): void {
  character.powers = character.powers.filter((power) => {
    if (!powerAllowedForStarter(answers.campaign, power.name)) return false;
    if (answers.campaign === "nexara" && NEXARA_BLOCKED_POWERS.has(power.name)) return false;
    return true;
  });
  for (const power of character.powers) {
    if (answers.campaign === "nexara" && !power.detachableGadget) {
      power.limitations = power.limitations.filter((item) => item.name !== "Gadget (Easily Taken)");
    }
    const cap = TIERS[answers.tier].powerLevelCap;
    if (power.name !== "Danger Sense" && power.name !== "Teleportation" && power.level > cap) power.level = cap;
  }
  character.skills.mental = character.skills.mental.filter((skill) => !NEXARA_BLOCKED_SKILLS.has(skill.skill) || answers.campaign !== "nexara");
}

function cannedMatch(answers: OnboardingAnswers): "kestrel" | "halo" | null {
  if (answers.tier !== 30) return null;
  if (
    answers.campaign === "catalyst" &&
    answers.powerSource === "gear" &&
    answers.lifeOffClock === "c_street" &&
    answers.edges[0] === "contacts" &&
    answers.complications[0] === "secret" &&
    !answers.weakness &&
    answers.instinct === "speed" &&
    answers.offense === "tricks" &&
    answers.defense === "evasion" &&
    answers.movement === "jump"
  ) {
    return "kestrel";
  }
  if (
    answers.campaign === "nexara" &&
    answers.powerSource === "gear" &&
    answers.lifeOffClock === "n_grid" &&
    answers.edges[0] === "famous" &&
    answers.complications[0] === "public" &&
    !answers.weakness &&
    answers.instinct === "brains" &&
    answers.offense === "ranged" &&
    answers.defense === "barrier" &&
    answers.movement === "flight"
  ) {
    return "halo";
  }
  return null;
}

function cannedBuild(kind: "kestrel" | "halo", variant: VariantId, answers: OnboardingAnswers): StarterBuild {
  const names =
    kind === "kestrel"
      ? {
          primary: "Example A - Catalyst: 'The Brass Kestrel'",
          simpler: "Example A simpler variant",
          alternate: "Example A toolbox variant",
        }
      : {
          primary: "Example B - Nexara: 'Halo'",
          simpler: "Example B simpler variant",
          alternate: "Example B toolbox variant",
        };
  const complexityPrimary = answers.complexity === "toolbox";
  const key =
    variant === "simpler" ? "simpler" : variant === "alternate" ? (complexityPrimary ? "primary" : "alternate") : complexityPrimary ? "alternate" : "primary";
  const example = exampleByName(names[key]);
  const character = exampleToCharacter(example);
  character.name = kind === "kestrel" ? "The Brass Kestrel" : "Halo";
  character.concept = conceptLine(answers);
  character.campaignSetting = answers.campaign;
  character.notes = gearNote(answers);
  if (kind === "kestrel") {
    for (const power of character.powers) {
      if (power.limitations.some((item) => item.name === "Gadget (Easily Taken)")) power.detachableGadget = true;
    }
  }
  const titles: Record<VariantId, string> = {
    primary: "Primary Match",
    simpler: "Simpler Variant",
    alternate: answers.complexity === "streamlined" ? "Toolbox Variant" : "Alternate Variant",
  };
  return {
    variant,
    title: titles[variant],
    concept: character.concept,
    summary: summaryFor(character, answers),
    character,
    flags: collectFlags(character, answers, variant),
  };
}

function summaryFor(character: Character, answers: OnboardingAnswers): string {
  const evaluation = evaluateCharacter(character, rules, HOUSE);
  const life = lifeOption(answers.campaign, answers.lifeOffClock);
  return `${CAMPAIGNS[answers.campaign].label} starter, ${life.hook} Built ${evaluation.totals.total} / ${answers.tier}, ${evaluation.totals.heroPoints} Hero Points.`;
}

function generatedBuild(answers: OnboardingAnswers, variant: VariantId): StarterBuild {
  const complexity: ComplexityId = variant === "alternate" ? (answers.complexity === "streamlined" ? "toolbox" : "streamlined") : variant === "simpler" ? "streamlined" : answers.complexity;
  const stats = statsFor(answers, variant);
  const powers: PowerInstance[] = [];
  const offense = offensePower(answers, variant, complexity);
  powers.push(offense);
  if (answers.tier > 15 || complexity === "toolbox" || variant !== "simpler") {
    const defense = defensePower(answers, variant);
    if (defense) powers.push(defense);
  } else if (variant !== "simpler") {
    const defense = defensePower(answers, variant);
    if (defense) powers.push(defense);
  }
  if (answers.movement !== "grounded" && (complexity === "toolbox" || answers.tier >= 30 || variant === "primary")) {
    const movement = movementPower(answers, variant);
    if (movement) powers.push(movement);
  }
  if (complexity === "toolbox") {
    const [lo, hi] = TIERS[answers.tier].powerCount.toolbox;
    for (const extra of utilityPowers(answers)) {
      if (powers.length >= hi) break;
      if (powers.some((power) => power.name === extra.name)) continue;
      powers.push(gadget(extra, answers, extra.name === "Deflect" && detachableFor(answers)));
      if (powers.length >= lo && answers.tier !== 60) break;
    }
  }
  const character = finishCharacter(answers, stats, powers);
  repair(character, answers);
  raiseTowardBudget(character, answers, variant);
  repair(character, answers);
  const [minCount, maxCount] = TIERS[answers.tier].powerCount[complexity === "toolbox" ? "toolbox" : "streamlined"];
  while (character.powers.length < minCount) {
    const extra = utilityPowers(answers).find((power) => !character.powers.some((item) => item.name === power.name));
    if (!extra) break;
    character.powers.push(extra);
  }
  const [, heroHi] = TIERS[answers.tier].heroPointTarget;
  while (
    variant !== "simpler" &&
    character.powers.length < maxCount &&
    evaluateCharacter(character, rules, HOUSE).totals.heroPoints > heroHi
  ) {
    const extra = utilityPowers(answers).find((power) => !character.powers.some((item) => item.name === power.name));
    if (!extra) break;
    const next = [...character.powers, extra];
    const probe = { ...character, powers: next };
    if (evaluateCharacter(probe, rules, HOUSE).totals.total > answers.tier) break;
    character.powers = next;
  }
  const attack = character.powers.find((power) => power.name === "Special Attack");
  if (
    variant !== "simpler" &&
    attack &&
    evaluateCharacter(character, rules, HOUSE).totals.heroPoints > heroHi &&
    !attack.enhancements.some((item) => item.name === "Extra Effect")
  ) {
    attack.enhancements = [...attack.enhancements, { name: "Extra Effect" }];
    if (evaluateCharacter(character, rules, HOUSE).totals.total > answers.tier) {
      attack.enhancements = attack.enhancements.filter((item) => item.name !== "Extra Effect");
    }
  }
  if (
    variant !== "simpler" &&
    attack &&
    evaluateCharacter(character, rules, HOUSE).totals.heroPoints > heroHi &&
    !attack.enhancements.some((item) => item.name === "Area (Burst)")
  ) {
    attack.enhancements = [...attack.enhancements, { name: "Area (Burst)", size: "Small (2x2)" }];
    if (evaluateCharacter(character, rules, HOUSE).totals.total > answers.tier) {
      attack.enhancements = attack.enhancements.filter((item) => item.name !== "Area (Burst)");
    }
  }
  const titles: Record<VariantId, string> = {
    primary: "Primary Match",
    simpler: "Simpler Variant",
    alternate: answers.complexity === "streamlined" ? "Toolbox Variant" : "Alternate Variant",
  };
  return {
    variant,
    title: titles[variant],
    concept: character.concept,
    summary: summaryFor(character, answers),
    character,
    flags: collectFlags(character, answers, variant),
  };
}

export function generateStarterBuilds(answers: OnboardingAnswers): StarterBuild[] {
  const canned = cannedMatch(answers);
  const variants: VariantId[] = ["primary", "simpler", "alternate"];
  return variants.map((variant) => (canned ? cannedBuild(canned, variant, answers) : generatedBuild(answers, variant)));
}

export function applyIdentity(character: Character, identity: OnboardingIdentity, answers: OnboardingAnswers): Character {
  const next = {
    ...character,
    name: identity.name.trim() || character.name,
    identity: identity.realName.trim() || character.identity,
    mentalMalfunction: identity.mentalMalfunction,
    concept: identity.description.trim() || character.concept,
    notes: [character.notes, identity.playerName.trim() ? `Player: ${identity.playerName.trim()}` : ""].filter(Boolean).join("\n"),
    campaignSetting: answers.campaign,
  };
  return next;
}

export function defaultAnswers(campaign: OnboardingAnswers["campaign"] = "catalyst", tier: OnboardingTier = 30): OnboardingAnswers {
  return {
    campaign,
    tier,
    powerSource: "awakened",
    lifeOffClock: campaign === "nexara" ? "n_grid" : "c_street",
    hs4Status: campaign === "nexara" ? "skipped" : "not_offered",
    edges: ["contacts"],
    complications: ["duty"],
    weakness: null,
    instinct: "balanced",
    offense: "melee",
    defense: "armor",
    movement: "grounded",
    complexity: "streamlined",
  };
}

export function kestrelAnswers(): OnboardingAnswers {
  return {
    campaign: "catalyst",
    tier: 30,
    powerSource: "gear",
    lifeOffClock: "c_street",
    hs4Status: "not_offered",
    edges: ["contacts"],
    complications: ["secret"],
    weakness: null,
    instinct: "speed",
    offense: "tricks",
    defense: "evasion",
    movement: "jump",
    complexity: "streamlined",
  };
}

export function haloAnswers(): OnboardingAnswers {
  return {
    campaign: "nexara",
    tier: 30,
    powerSource: "gear",
    lifeOffClock: "n_grid",
    hs4Status: "skipped",
    edges: ["famous"],
    complications: ["public"],
    weakness: null,
    instinct: "brains",
    offense: "ranged",
    defense: "barrier",
    movement: "flight",
    complexity: "streamlined",
  };
}
