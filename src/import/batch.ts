import type { Character } from "../model/character";
import { now, uid } from "../model/character";
import type { Ruleset } from "../rules/types";
import { isCharacterArray, isPartyBundle } from "./bundle";
import { ImportError, importAnyCharacter, type ImportResult } from "./pipeline";

export type ImportFailure = {
  source: string;
  error: string;
};

export type ParsedImport = {
  results: ImportResult[];
  failures: ImportFailure[];
};

export type DuplicateMode = "update" | "copy";

export type ApplyPlan = {
  character: Character;
  action: "add" | "update";
  incomingName: string;
};

export type ApplySummary = {
  added: number;
  updated: number;
  failed: number;
  plans: ApplyPlan[];
};

function errorMessage(error: unknown, fallback: string): string {
  if (error instanceof ImportError) return error.message;
  if (error instanceof Error && error.message) return error.message;
  return fallback;
}

function importItems(items: unknown[], rules: Ruleset, source: string): ParsedImport {
  const results: ImportResult[] = [];
  const failures: ImportFailure[] = [];
  items.forEach((item, index) => {
    const label = items.length === 1 ? source : `${source} #${index + 1}`;
    try {
      if (isPartyBundle(item) || isCharacterArray(item)) {
        const nested = importUnknown(item, rules, label);
        results.push(...nested.results);
        failures.push(...nested.failures);
        return;
      }
      results.push(importAnyCharacter(item, rules));
    } catch (error) {
      failures.push({ source: label, error: errorMessage(error, "This character could not be read.") });
    }
  });
  if (results.length === 0 && failures.length === 0) {
    failures.push({ source, error: "This bundle has no characters." });
  }
  return { results, failures };
}

export function importUnknown(input: unknown, rules: Ruleset, source = "JSON"): ParsedImport {
  if (isPartyBundle(input)) return importItems(input.characters, rules, source);
  if (isCharacterArray(input)) return importItems(input, rules, source);
  try {
    return { results: [importAnyCharacter(input, rules)], failures: [] };
  } catch (error) {
    return { results: [], failures: [{ source, error: errorMessage(error, "This JSON is not a character file this app recognizes.") }] };
  }
}

export function importText(raw: string, rules: Ruleset, source = "JSON"): ParsedImport {
  const trimmed = raw.trim();
  if (!trimmed) return { results: [], failures: [{ source, error: "Paste the JSON, or choose a file." }] };
  try {
    return importUnknown(JSON.parse(trimmed) as unknown, rules, source);
  } catch {
    return { results: [], failures: [{ source, error: "That text is not valid JSON." }] };
  }
}

export function importTexts(files: { name: string; text: string }[], rules: Ruleset): ParsedImport {
  const results: ImportResult[] = [];
  const failures: ImportFailure[] = [];
  for (const file of files) {
    const parsed = importText(file.text, rules, file.name);
    results.push(...parsed.results);
    failures.push(...parsed.failures);
  }
  if (files.length === 0) failures.push({ source: "Files", error: "Choose one or more .json files." });
  return { results, failures };
}

function normalizedName(name: string): string {
  return name.trim().toLowerCase();
}

export function findExistingCharacter(incoming: Character, existing: Character[]): Character | null {
  const byId = existing.find((character) => character.id === incoming.id);
  if (byId) return byId;
  const name = normalizedName(incoming.name);
  if (!name) return null;
  const named = existing.filter((character) => normalizedName(character.name) === name);
  if (named.length === 0) return null;
  return [...named].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0] ?? null;
}

export function planImports(incoming: Character[], existing: Character[], mode: DuplicateMode): ApplyPlan[] {
  const roster = existing.map((character) => ({ ...character }));
  const plans: ApplyPlan[] = [];
  for (const character of incoming) {
    const match = findExistingCharacter(character, roster);
    if (match && mode === "update") {
      const updated: Character = {
        ...character,
        id: match.id,
        createdAt: match.createdAt,
        updatedAt: now(),
      };
      plans.push({ character: updated, action: "update", incomingName: character.name });
      const index = roster.findIndex((item) => item.id === match.id);
      if (index >= 0) roster[index] = updated;
      continue;
    }
    const idTaken = roster.some((item) => item.id === character.id);
    const copy: Character =
      mode === "copy" && (match || idTaken)
        ? { ...character, id: uid(), createdAt: now(), updatedAt: now() }
        : idTaken
          ? { ...character, id: uid(), createdAt: character.createdAt || now(), updatedAt: now() }
          : character;
    plans.push({ character: copy, action: "add", incomingName: character.name });
    roster.push(copy);
  }
  return plans;
}

export function summarizeApply(plans: ApplyPlan[], failed: number): ApplySummary {
  return {
    added: plans.filter((plan) => plan.action === "add").length,
    updated: plans.filter((plan) => plan.action === "update").length,
    failed,
    plans,
  };
}

export function formatImportSummary(summary: ApplySummary, failures: ImportFailure[]): string {
  const parts: string[] = [];
  if (summary.added) parts.push(`${summary.added} added`);
  if (summary.updated) parts.push(`${summary.updated} updated`);
  if (summary.failed) parts.push(`${summary.failed} failed`);
  const head = parts.length ? `Imported characters: ${parts.join(", ")}.` : "No characters were imported.";
  if (failures.length === 0) return head;
  const detail = failures.map((failure) => `${failure.source}: ${failure.error}`).join(" ");
  return `${head} ${detail}`;
}

export function matchingCount(incoming: Character[], existing: Character[]): number {
  return incoming.filter((character) => findExistingCharacter(character, existing)).length;
}
