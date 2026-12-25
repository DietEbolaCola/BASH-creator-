import type { CampaignSetting } from "./types";

export const NEXARA_BLOCKED_SKILLS = new Set(["Occultism"]);

export const NEXARA_BLOCKED_POWERS = new Set([
  "Teleportation (Dimensional)",
  "Ghost Form (Astral Projection)",
  "Clairvoyance",
  "Summoning",
  "Summoning (Animation)",
]);

export const NEXARA_BLOCKED_SOURCES = new Set(["magic", "artifact", "heritage"]);

export const AWESOME_POWERS = new Set(["Absorption", "Imbue", "Trample"]);

export function isNexara(setting: CampaignSetting | undefined): boolean {
  return setting === "nexara";
}

export function skillAllowed(setting: CampaignSetting | undefined, skill: string): boolean {
  if (!isNexara(setting)) return true;
  return !NEXARA_BLOCKED_SKILLS.has(skill);
}

export function powerAllowedForStarter(setting: CampaignSetting | undefined, power: string): boolean {
  if (AWESOME_POWERS.has(power)) return false;
  if (!isNexara(setting)) return true;
  return !NEXARA_BLOCKED_POWERS.has(power);
}

export function catalogSkills(catalog: Record<string, string[]>, setting: CampaignSetting | undefined): string[] {
  return Object.keys(catalog).filter((name) => skillAllowed(setting, name));
}

/** Gadget (Easily Taken) applies only to detachable gadgets, never to Nexara suits or wearables. */
export function shouldApplyGadget(options: {
  campaign: CampaignSetting | undefined;
  powerSource: string;
  detachableGadget: boolean;
}): boolean {
  if (!options.detachableGadget) return false;
  if (options.campaign === "nexara") return true;
  return options.powerSource === "gear" || options.powerSource === "artifact";
}
