import { now, type Character } from "./character";
import type { Ruleset, TraitDef } from "../rules/types";

const LIMITED_USE_PATTERN =
  /\b(once per issue|once per scene|once per session|once per|per issue|per scene|per session)\b/i;

export type TraitPick = Character["advantages"][number];

export function traitSummary(rules: Ruleset, kind: "advantages" | "disadvantages", name: string): string {
  const catalog = kind === "advantages" ? rules.advantageByName : rules.disadvantageByName;
  return catalog.get(name)?.summary?.trim() ?? "";
}

export function distinctNote(summary: string, note: string): string {
  const detail = note.trim();
  if (!detail) return "";
  const effect = summary.trim();
  if (!effect) return detail;
  if (detail.toLowerCase() === effect.toLowerCase()) return "";
  if (effect.toLowerCase().includes(detail.toLowerCase())) return "";
  return detail;
}

export function limitedUseText(trait: Pick<TraitDef, "summary" | "notes" | "limitedUse"> | undefined, playerNote = ""): string {
  return [trait?.limitedUse ?? "", trait?.summary ?? "", trait?.notes ?? "", playerNote].join(" ");
}

export function isLimitedUseAdvantage(
  trait: Pick<TraitDef, "summary" | "notes" | "limitedUse"> | undefined,
  playerNote = "",
): boolean {
  if (trait?.limitedUse) return true;
  return LIMITED_USE_PATTERN.test(limitedUseText(trait, playerNote));
}

export function limitedUseLabel(
  trait: Pick<TraitDef, "summary" | "notes" | "limitedUse"> | undefined,
  playerNote = "",
): string {
  const tag = (trait?.limitedUse ?? "").toLowerCase().replace(/-/g, "_");
  const text = limitedUseText(trait, playerNote).toLowerCase();
  if (tag === "once_per_issue" || text.includes("once per issue")) return "Once/Issue";
  if (tag === "once_per_scene" || text.includes("once per scene")) return "Once/Scene";
  if (tag === "once_per_session" || text.includes("once per session")) return "Once/Session";
  if (tag === "per_scene" || text.includes("per scene")) return "Per Scene";
  if (tag === "per_session" || text.includes("per session")) return "Per Session";
  if (tag === "per_issue" || text.includes("per issue")) return "Per Issue";
  if (text.includes("once per")) return "Once";
  return "Limited";
}

export function isAdvantageUsed(advantage: TraitPick): boolean {
  return advantage.used === true;
}

export function anyAdvantageUsed(character: Character): boolean {
  return character.advantages.some((item) => isAdvantageUsed(item));
}

export function toggleAdvantageUsed(character: Character, id: string): Character {
  return {
    ...character,
    updatedAt: now(),
    advantages: character.advantages.map((item) =>
      item.id === id ? { ...item, used: item.used === true ? false : true } : item,
    ),
  };
}

export function resetIssueUses(character: Character): Character {
  return {
    ...character,
    updatedAt: now(),
    advantages: character.advantages.map((item) => ({ ...item, used: false })),
  };
}

export function usedAdvantagesOf(character: Character): Record<string, boolean> {
  const used: Record<string, boolean> = {};
  for (const advantage of character.advantages) {
    if (advantage.used === true) used[advantage.id] = true;
  }
  return used;
}
