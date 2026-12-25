import { now, type Character, type PowerInstance } from "./character";

export function powerShortcutId(powerId: string): string {
  return `power:${powerId}`;
}

export function skillShortcutId(category: "mental" | "physical", skill: string): string {
  return `skill:${category}:${skill}`;
}

function walkPowers(powers: PowerInstance[], visit: (power: PowerInstance) => void) {
  for (const power of powers) {
    visit(power);
    if (power.nested) walkPowers([power.nested.power], visit);
  }
}

export function validShortcutIds(character: Character): Set<string> {
  const ids = new Set<string>();
  walkPowers(character.powers, (power) => ids.add(powerShortcutId(power.id)));
  for (const skill of character.skills.mental) ids.add(skillShortcutId("mental", skill.skill));
  for (const skill of character.skills.physical) ids.add(skillShortcutId("physical", skill.skill));
  return ids;
}

export function shortcutIdsOf(character: Character): string[] {
  const valid = validShortcutIds(character);
  const seen = new Set<string>();
  const ids: string[] = [];
  for (const id of character.shortcutIds ?? []) {
    if (!valid.has(id) || seen.has(id)) continue;
    seen.add(id);
    ids.push(id);
  }
  return ids;
}

export function isShortcut(character: Character, id: string): boolean {
  return shortcutIdsOf(character).includes(id);
}

export function toggleShortcut(character: Character, id: string): Character {
  const current = shortcutIdsOf(character);
  const next = current.includes(id) ? current.filter((item) => item !== id) : [...current, id];
  return { ...character, shortcutIds: next, updatedAt: now() };
}

export function powerVisible(character: Character, power: PowerInstance, shortcutsOnly: boolean): boolean {
  if (!shortcutsOnly) return true;
  if (isShortcut(character, powerShortcutId(power.id))) return true;
  return Boolean(power.nested && isShortcut(character, powerShortcutId(power.nested.power.id)));
}

export function nestedPowerVisible(character: Character, power: PowerInstance, shortcutsOnly: boolean): boolean {
  if (!power.nested) return false;
  if (!shortcutsOnly) return true;
  return isShortcut(character, powerShortcutId(power.nested.power.id));
}

export function skillVisible(
  character: Character,
  category: "mental" | "physical",
  skill: string,
  shortcutsOnly: boolean,
): boolean {
  if (!shortcutsOnly) return true;
  return isShortcut(character, skillShortcutId(category, skill));
}
