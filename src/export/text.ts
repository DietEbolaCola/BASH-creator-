import type { Evaluation, PowerLine } from "../engine/evaluate";
import { houseSummary, type HouseRules } from "../engine/house";
import { artifactsOf, type Character } from "../model/character";
import type { Ruleset } from "../rules/types";

function powerBlock(line: PowerLine, indent: string): string[] {
  const rank = line.fixed ? "fixed" : String(line.level);
  const rows = [`${indent}${line.name} ${rank} — ${line.charged ? line.cost : 0}`];
  if (!line.charged) rows.push(`${indent}  included, not charged (book cost ${line.bookCost})`);
  if (line.note) rows.push(`${indent}  ${line.note}`);
  if (line.toHit != null || line.damage != null) {
    rows.push(`${indent}  to-hit ${line.toHit ?? "—"}, damage ${line.damage ?? "—"}`);
  }
  if (line.stat) rows.push(`${indent}  stat: ${line.stat}`);
  if (line.styles.length) rows.push(`${indent}  styles: ${line.styles.join(", ")}`);
  for (const mod of line.mods) {
    const sign = mod.kind === "limit" ? `-${mod.amount}` : `+${mod.amount}`;
    const detail = mod.detail ? ` (${mod.detail})` : "";
    rows.push(`${indent}  ${mod.name} ${sign}${detail}`);
  }
  if (line.child) rows.push(...powerBlock(line.child, `${indent}  `));
  return rows;
}

export function characterToText(character: Character, evaluation: Evaluation, house: HouseRules, rules: Ruleset): string {
  const { totals } = evaluation;
  const lines: string[] = [
    character.name.trim() || "Unnamed character",
    character.concept.trim() || "No concept",
    "",
    `${character.powerLevelName} · ${totals.campaign} campaign points`,
    `Built ${totals.total} · ${totals.heroPoints} Hero Points · ${totals.setbacks} Setbacks`,
    `Hero dice ${character.heroDice ?? totals.heroDice} (${totals.heroPointRemainder} toward the next, 5 per die)`,
    `Stats ${totals.statPoints} · Powers ${totals.powerPoints} · Weaknesses -${totals.weaknessRefund}`,
    `House rules: ${houseSummary(house)}`,
    "",
    "STATS",
  ];
  const heading: string[] = [];
  if (character.identity.trim()) heading.push(`Identity: ${character.identity.trim()}`);
  const portrait = (character.portraitUrl || character.imageUrl).trim();
  if (portrait && !portrait.startsWith("data:")) heading.push(`Portrait: ${portrait}`);
  else if (portrait.startsWith("data:")) heading.push("Portrait: stored on this device");
  if (character.portraitSourceUrl?.trim()) heading.push(`Portrait source: ${character.portraitSourceUrl.trim()}`);
  if (heading.length) lines.splice(2, 0, ...heading);
  for (const stat of evaluation.statLines) {
    lines.push(`${stat.name} ${stat.rank} (${stat.points})`);
  }
  lines.push(
    "",
    "DERIVED",
    `Priority ${evaluation.derived.withPowers.priority} (base ${evaluation.derived.base.priority})`,
    `Defence ${evaluation.derived.withPowers.defence} (base ${evaluation.derived.base.defence})`,
    `Mental defence ${evaluation.derived.withPowers.mental_defence} (base ${evaluation.derived.base.mental_defence})`,
    `Soak ${evaluation.derived.withPowers.soak} (base ${evaluation.derived.base.soak})`,
    `Hits ${character.currentHits ?? evaluation.derived.withPowers.hits} / ${character.maxHits ?? evaluation.derived.withPowers.hits}`,
  );
  if (character.barrier?.enabled) {
    lines.push(
      `${character.barrier.label?.trim() || "Barrier"} ${character.barrier.current} / ${character.barrier.max}`,
    );
  }
  for (const note of evaluation.derived.resultNotes) lines.push(note);
  lines.push(
    "",
    "MOVEMENT",
    `Lift ${evaluation.movement.lift}`,
    `Run ${evaluation.movement.run}`,
    `Jump ${evaluation.movement.jump}`,
    `Climb ${evaluation.movement.climb}`,
    `Swim ${evaluation.movement.swim}`,
    `Fly ${evaluation.movement.fly}`,
    "",
    "POWERS",
  );
  if (evaluation.powerLines.length === 0) lines.push("None");
  for (const power of evaluation.powerLines) lines.push(...powerBlock(power, ""));
  for (const share of evaluation.shareLines) {
    lines.push(`Shared limitation (${share.names.join(" + ")}): pair costs ${share.pairCost} (${share.delta > 0 ? "+" : ""}${share.delta})`);
  }
  lines.push("", "WEAKNESSES");
  if (evaluation.weaknessLines.length === 0) lines.push("None");
  for (const weakness of evaluation.weaknessLines) {
    lines.push(`${weakness.name} — refund ${weakness.refund}${weakness.sourceDetail ? ` · ${weakness.sourceDetail}` : ""}`);
  }
  lines.push("", "ADVANTAGES");
  if (character.advantages.length === 0) lines.push("None");
  for (const advantage of character.advantages) lines.push(advantage.note ? `${advantage.name} — ${advantage.note}` : advantage.name);
  lines.push("", "DISADVANTAGES");
  if (character.disadvantages.length === 0) lines.push("None");
  for (const disadvantage of character.disadvantages) {
    lines.push(disadvantage.note ? `${disadvantage.name} — ${disadvantage.note}` : disadvantage.name);
  }
  lines.push(
    "",
    "SKILLS",
    `Mental ${evaluation.skillBudget.usedMental} used, pool base ${evaluation.skillBudget.mental}`,
    `Physical ${evaluation.skillBudget.usedPhysical} used, pool base ${evaluation.skillBudget.physical}`,
    `Slots allowed ${evaluation.skillBudget.total}`,
    `Languages ${evaluation.languages}`,
  );
  for (const skill of evaluation.skillLines) {
    lines.push(
      `${skill.category === "mental" ? "Mental" : "Physical"} ${skill.skill} x${skill.multiplier} · ${skill.slots} slots · ${skill.specialties.join(", ") || "no specialty"}`,
    );
  }
  const artifacts = artifactsOf(character);
  lines.push("", "ARTIFACTS", "Campaign Gear · 0 CP");
  if (artifacts.length === 0) lines.push("None");
  for (const artifact of artifacts) {
    const bits = [
      artifact.equipped ? "equipped" : "unequipped",
      artifact.bonusDiceCount ? `+${artifact.bonusDiceCount}d6${artifact.bonusDiceExplode ? " exploding" : ""}` : "",
      artifact.diceMod ? `dice ${artifact.diceMod > 0 ? "+" : ""}${artifact.diceMod}` : "",
      artifact.multiplierMod ? `multiplier ${artifact.multiplierMod > 0 ? "+" : ""}${artifact.multiplierMod}` : "",
      artifact.resultMod ? `result ${artifact.resultMod > 0 ? "+" : ""}${artifact.resultMod}` : "",
    ].filter(Boolean);
    lines.push(`${artifact.name.trim() || "Unnamed artifact"} — ${bits.join(" · ")}`);
    if (artifact.notes.trim()) lines.push(`  ${artifact.notes.trim()}`);
  }
  lines.push("", "MENTAL MALFUNCTION", character.mentalMalfunction.trim() || "None");
  if (character.notes.trim()) lines.push("", "NOTES", character.notes.trim());
  const problems = evaluation.issues.filter((item) => item.severity === "warning");
  lines.push("", "WARNINGS");
  if (problems.length === 0) lines.push("None");
  for (const problem of problems) lines.push(`- ${problem.message}`);
  lines.push("", `Rules data ${rules.meta.generated}. Summaries in the app are paraphrases.`);
  return lines.join("\n");
}
