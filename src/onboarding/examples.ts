import { blankPower, createCharacter, uid, type Character, type PowerInstance } from "../model/character";
import { rules } from "../rules/load";
import examplesJson from "./fixtures/onboarding_examples.json";

export type ExampleEnhancement = {
  name: string;
  cost: number;
  size?: string;
};

export type ExamplePower = {
  name: string;
  level: number;
  base_cost: number;
  enhancements: ExampleEnhancement[];
  limitations: { name: string; reduction: number }[];
  cost: number;
  detachable_gadget?: boolean;
};

export type ExampleSkill = {
  skill: string;
  slots: number;
  specialties: string[];
};

export type OnboardingExample = {
  name: string;
  campaign: "Catalyst" | "Nexara";
  campaign_points: number;
  complexity: "streamlined" | "toolbox";
  stats: { Brawn: number; Agility: number; Mind: number };
  powers: ExamplePower[];
  weaknesses: { name: string; refund: number }[];
  advantages: string[];
  disadvantages: string[];
  skills: { mental: ExampleSkill[]; physical: ExampleSkill[] };
  expected: {
    stat_points: number;
    power_points: number;
    weakness_refund: number;
    total_points: number;
    hero_points: number;
  };
};

export const ONBOARDING_EXAMPLES = examplesJson as OnboardingExample[];

function splitSpecialAttack(level: number): { toHit: number; damage: number } {
  const damage = Math.floor(level / 2);
  return { damage, toHit: level - damage };
}

function examplePower(power: ExamplePower): PowerInstance {
  const instance = blankPower(power.name, power.level);
  instance.note = "";
  if (power.name === "Special Attack") {
    const split = splitSpecialAttack(power.level);
    instance.toHit = split.toHit;
    instance.damage = split.damage;
  }
  if (power.name === "Martial Arts Mastery") {
    instance.styles = power.level >= 3 ? ["Fast", "Tough", "Defensive", "Grappling", "Tricky"] : ["Defensive"];
  }
  instance.enhancements = power.enhancements.map((enhancement) => ({
    name: enhancement.name,
    size: enhancement.size,
  }));
  instance.limitations = power.limitations.map((limitation) => ({
    name: limitation.name,
    reduction: limitation.reduction,
  }));
  if (power.detachable_gadget) instance.detachableGadget = true;
  return instance;
}

export function exampleToCharacter(example: OnboardingExample): Character {
  const character = createCharacter(rules);
  character.name = example.name;
  character.concept = example.name;
  character.campaignPoints = example.campaign_points;
  character.powerLevelName = example.campaign_points === 60 ? "Cosmic" : "Custom";
  character.campaignSetting = example.campaign === "Nexara" ? "nexara" : "catalyst";
  character.stats = { ...example.stats };
  character.powers = example.powers.map(examplePower);
  character.weaknesses = example.weaknesses.map((weakness) => ({
    id: uid(),
    name: weakness.name,
    sourceDetail: "",
  }));
  character.advantages = example.advantages.map((name) => ({ id: uid(), name, note: "" }));
  character.disadvantages = example.disadvantages.map((name) => ({ id: uid(), name, note: "" }));
  character.skills = {
    mental: example.skills.mental.map((skill) => ({ ...skill, specialties: [...skill.specialties] })),
    physical: example.skills.physical.map((skill) => ({ ...skill, specialties: [...skill.specialties] })),
  };
  return character;
}

export function exampleByName(fragment: string): OnboardingExample {
  const found = ONBOARDING_EXAMPLES.find((example) => example.name.includes(fragment));
  if (!found) throw new Error(`No onboarding example matching ${fragment}`);
  return found;
}
