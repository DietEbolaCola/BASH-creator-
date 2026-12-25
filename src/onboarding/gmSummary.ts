import { evaluateCharacter } from "../engine/evaluate";
import { TABLE_DEFAULTS } from "../engine/house";
import type { Character } from "../model/character";
import { rules } from "../rules/load";
import { CAMPAIGNS, lifeOption, sourceLabel } from "./config";
import type { GmFlag, OnboardingAnswers, VariantId } from "./types";

export function buildGmSummary(options: {
  character: Character;
  answers: OnboardingAnswers;
  variant: VariantId;
  flags: GmFlag[];
}): string {
  const { character, answers, variant, flags } = options;
  const evaluation = evaluateCharacter(character, rules, TABLE_DEFAULTS);
  const life = lifeOption(answers.campaign, answers.lifeOffClock);
  const lines = [
    "GM Summary",
    `Campaign: ${CAMPAIGNS[answers.campaign].label}`,
    `Tier: ${answers.tier} CP`,
    `Variant: ${variant}`,
    `Concept: ${character.concept || character.name || "Unnamed"}`,
    `Power source: ${sourceLabel(answers.campaign, answers.powerSource)}`,
    `Life off the clock: ${life.label}`,
  ];
  if (answers.campaign === "nexara") {
    lines.push(`HS-4 status: ${answers.hs4Status}`);
  }
  lines.push(
    `Stats: Brawn ${character.stats.Brawn} / Agility ${character.stats.Agility} / Mind ${character.stats.Mind} (${evaluation.totals.statPoints} CP)`,
    "Powers:",
    ...evaluation.powerLines.map((power) => `  ${power.name} ${power.fixed ? "fixed" : power.level} — ${power.cost} CP`),
    `Skills: mental ${character.skills.mental.map((skill) => `${skill.skill} ${skill.slots}`).join(", ") || "none"}; physical ${
      character.skills.physical.map((skill) => `${skill.skill} ${skill.slots}`).join(", ") || "none"
    }`,
    `Advantages: ${character.advantages.map((item) => item.name).join(", ") || "none"}`,
    `Disadvantages: ${character.disadvantages.map((item) => item.name).join(", ") || "none"}`,
    `Weakness: ${
      character.weaknesses.map((item) => `${item.name}${item.sourceDetail ? ` (${item.sourceDetail})` : ""}`).join(", ") || "none"
    }`,
    `Points: ${evaluation.totals.statPoints} stats + ${evaluation.totals.powerPoints} powers − ${evaluation.totals.weaknessRefund} weakness = ${evaluation.totals.total} / ${answers.tier}`,
    `Hero Points: ${evaluation.totals.heroPoints}`,
  );
  if (flags.length) {
    lines.push("Flags:", ...flags.map((flag) => `  ${flag.message}`));
  } else {
    lines.push("Flags: none");
  }
  return lines.join("\n");
}
