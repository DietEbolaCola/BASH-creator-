import type { HouseRules } from "../engine/house";
import { normalizeHouse } from "../engine/house";
import type { Character } from "../model/character";
import { toCharacterFile } from "./pipeline";

export const BUNDLE_FORMAT = "bash-creator-bundle" as const;
export const BUNDLE_VERSION = 1 as const;

export type PartyBundle = {
  format: typeof BUNDLE_FORMAT;
  version: typeof BUNDLE_VERSION;
  exportedAt: string;
  houseRules?: HouseRules;
  characters: unknown[];
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

export function isPartyBundle(input: unknown): input is PartyBundle {
  return isRecord(input) && input.format === BUNDLE_FORMAT && Array.isArray(input.characters);
}

export function isCharacterArray(input: unknown): input is unknown[] {
  return Array.isArray(input);
}

export function toPartyBundle(
  characters: Character[],
  houseRules: HouseRules,
  exportedAt = new Date().toISOString(),
): PartyBundle {
  return {
    format: BUNDLE_FORMAT,
    version: BUNDLE_VERSION,
    exportedAt,
    houseRules,
    characters: characters.map((character) => toCharacterFile(character, houseRules)),
  };
}

export function partyBundleFilename(date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `bash-party-bundle-${year}-${month}-${day}.json`;
}

export function bundleHouseRules(input: unknown): HouseRules | null {
  if (!isPartyBundle(input) || input.houseRules == null) return null;
  return normalizeHouse(input.houseRules);
}
