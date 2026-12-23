import { applyConditions, formatAdjusted } from "../engine/conditions";
import type { Evaluation, PowerLine } from "../engine/evaluate";
import { houseSummary, type HouseRules } from "../engine/house";
import { type Character } from "../model/character";
import { effectSummary, equipmentOf } from "../model/equipment";
import { conditionSummary, conditionsOf } from "../model/conditions";
import { maxHitsOf } from "../model/play";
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
  const play = applyConditions(character, evaluation, rules);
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
  const conditions = conditionsOf(character);
  if (conditions.length) {
    lines.push("", "CONDITIONS");
    for (const toggle of conditions) {
      lines.push(
        `${toggle.active ? "ON" : "off"} · ${toggle.name.trim() || "Condition"} — ${conditionSummary(toggle, character)}`,
      );
      if (toggle.notes?.trim()) lines.push(`  ${toggle.notes.trim()}`);
    }
  }
  for (const stat of evaluation.statLines) {
    const playRank = play.stats[stat.name];
    const shown = play.statsAdjusted[stat.name] ? formatAdjusted(stat.rank, playRank) : String(stat.rank);
    lines.push(`${stat.name} ${shown} (${stat.points})`);
  }
  const purchasedHits = evaluation.derived.withPowers.hits;
  const playHits = play.derived.withPowers.hits;
  const storedMax = maxHitsOf(character, purchasedHits);
  const shownMax = storedMax === purchasedHits ? playHits : Math.max(1, storedMax + (playHits - purchasedHits));
  lines.push(
    "",
    "DERIVED",
    `Priority ${play.derived.withPowers.priority} (base ${play.derived.base.priority})`,
    `Defence ${play.derived.withPowers.defence} (base ${play.derived.base.defence})`,
    `Mental defence ${play.derived.withPowers.mental_defence} (base ${play.derived.base.mental_defence})`,
    `Soak ${play.derived.withPowers.soak} (base ${play.derived.base.soak})`,
    `Mind Soak ${play.stats.Mind}`,
    `Hits ${character.currentHits ?? shownMax} / ${shownMax}`,
  );
  if (play.anyActive) {
    lines.push(
      `Purchased Priority ${evaluation.derived.withPowers.priority} · Defence ${evaluation.derived.withPowers.defence} · Mental defence ${evaluation.derived.withPowers.mental_defence} · Soak ${evaluation.derived.withPowers.soak}`,
    );
  }
  if (character.barrier?.enabled) {
    lines.push(
      `${character.barrier.label?.trim() || "Barrier"} ${character.barrier.current} / ${character.barrier.max}`,
    );
  }
  for (const note of play.derived.resultNotes) lines.push(note);
  lines.push(
    "",
    "MOVEMENT",
    `Lift ${play.movement.lift}`,
    `Run ${play.movement.run}`,
    `Jump ${play.movement.jump}`,
    `Climb ${play.movement.climb}`,
    `Swim ${play.movement.swim}`,
    `Fly ${play.movement.fly}`,
    "",
    "POWERS",
  );
  if (evaluation.powerLines.length === 0) lines.push("None");
  for (const power of play.powerLines) {
    const unavailable = play.unavailablePowerIds.includes(power.id);
    const block = powerBlock(power, "");
    if (unavailable) block[0] = `${block[0]} · unavailable`;
    lines.push(...block);
  }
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
    `Languages ${play.languages}`,
  );
  for (const skill of play.skillLines) {
    lines.push(
      `${skill.category === "mental" ? "Mental" : "Physical"} ${skill.skill} x${skill.multiplier} · ${skill.slots} slots · ${skill.specialties.join(", ") || "no specialty"}`,
    );
  }
  const equipment = equipmentOf(character);
  lines.push("", "EQUIPMENT", "Campaign Gear · 0 CP");
  const gear = equipment.filter((item) => item.kind === "gear");
  const artifacts = equipment.filter((item) => item.kind === "artifact");
  lines.push("GEAR");
  if (gear.length === 0) lines.push("None");
  for (const item of gear) {
    lines.push(`${item.name.trim() || "Unnamed gear"} — ${item.equipped ? "equipped" : "unequipped"}`);
    for (const effect of item.effects) lines.push(`  ${effectSummary(effect)}`);
    if (item.notes.trim()) lines.push(`  ${item.notes.trim()}`);
  }
  lines.push("ARTIFACTS");
  if (artifacts.length === 0) lines.push("None");
  for (const item of artifacts) {
    lines.push(`${item.name.trim() || "Unnamed artifact"} — ${item.equipped ? "equipped" : "unequipped"}`);
    for (const effect of item.effects) lines.push(`  ${effectSummary(effect)}`);
    if (item.notes.trim()) lines.push(`  ${item.notes.trim()}`);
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
