import { type Character } from "../model/character";
import { usedAdvantagesOf } from "../model/advantages";
import { coerceCharacter } from "./coerce";
import { importBashcreator, isBashcreatorExport } from "./bashcreator";
import type { HouseRules } from "../engine/house";
import { normalizeHouse } from "../engine/house";
import type { Ruleset } from "../rules/types";

export type ImportResult = {
  character: Character;
  mapperId: string;
  label: string;
  warnings: string[];
  unmapped: string[];
  houseRules: HouseRules | null;
};

export type Mapper = {
  id: string;
  label: string;
  priority: number;
  detect: (input: unknown) => boolean;
  map: (input: unknown, rules: Ruleset) => Omit<ImportResult, "mapperId" | "label">;
};

const mappers: Mapper[] = [];

export function registerMapper(mapper: Mapper) {
  const index = mappers.findIndex((item) => item.id === mapper.id);
  if (index >= 0) mappers.splice(index, 1);
  mappers.push(mapper);
}

export class ImportError extends Error {}

export function importDocument(input: unknown, rules: Ruleset): ImportResult {
  const match = [...mappers].sort((a, b) => b.priority - a.priority).find((mapper) => mapper.detect(input));
  if (!match) {
    throw new ImportError("This JSON is not a character file this app recognizes.");
  }
  const mapped = match.map(input, rules);
  return { ...mapped, mapperId: match.id, label: match.label };
}

/** Native files, bashcreator.net exports, or a bare saved character object. */
export function importAnyCharacter(input: unknown, rules: Ruleset): ImportResult {
  try {
    return importDocument(input, rules);
  } catch (error) {
    const character = coerceCharacter(input);
    if (character) {
      return {
        character,
        mapperId: "bash-creator",
        label: "BASH Creator",
        warnings: [],
        unmapped: [],
        houseRules: null,
      };
    }
    if (error instanceof ImportError) throw error;
    throw new ImportError("This JSON is not a character file this app recognizes.");
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

const nativeMapper: Mapper = {
  id: "bash-creator",
  label: "BASH Creator",
  priority: 100,
  detect: (input) => isRecord(input) && input.format === "bash-creator",
  map: (input) => {
    const row = input as Record<string, unknown>;
    const character = coerceCharacter(row.character);
    if (!character) throw new ImportError("The character in this file could not be read.");
    const warnings: string[] = [];
    if (row.formatVersion !== 1) warnings.push("This file's format version is not 1. Some fields may be skipped.");
    return {
      character,
      warnings,
      unmapped: [],
      houseRules: row.houseRules ? normalizeHouse(row.houseRules) : null,
    };
  },
};

const bashcreatorMapper: Mapper = {
  id: "bashcreator-net",
  label: "bashcreator.net",
  priority: 50,
  detect: (input) => isBashcreatorExport(input),
  map: (input, rules) => importBashcreator(input as Record<string, unknown>, rules),
};

registerMapper(nativeMapper);
registerMapper(bashcreatorMapper);

export function toCharacterFile(character: Character, houseRules: HouseRules) {
  return {
    format: "bash-creator" as const,
    formatVersion: 1 as const,
    exportedAt: new Date().toISOString(),
    houseRules,
    character: {
      ...character,
      usedAdvantages: usedAdvantagesOf(character),
    },
  };
}
