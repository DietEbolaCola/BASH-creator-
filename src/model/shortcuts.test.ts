import { describe, expect, it } from "vitest";
import { COREBOOK_PRESET } from "../engine/house";
import { importText } from "../import/batch";
import { toPartyBundle } from "../import/bundle";
import { coerceCharacter } from "../import/coerce";
import { importDocument, toCharacterFile } from "../import/pipeline";
import { rules } from "../rules/load";
import { sampleToCharacter } from "./sample";
import {
  isShortcut,
  nestedPowerVisible,
  powerShortcutId,
  powerVisible,
  shortcutIdsOf,
  skillShortcutId,
  skillVisible,
  toggleShortcut,
} from "./shortcuts";

describe("sheet shortcuts", () => {
  it("toggles power and skill pins and ignores stale IDs", () => {
    const character = sampleToCharacter(rules.samples[0]);
    const powerId = powerShortcutId(character.powers[0].id);
    const skill = character.skills.mental[0];
    const skillId = skillShortcutId("mental", skill.skill);
    const pinned = toggleShortcut(toggleShortcut(character, powerId), skillId);
    expect(shortcutIdsOf(pinned)).toEqual([powerId, skillId]);
    expect(isShortcut(pinned, powerId)).toBe(true);
    const unpinned = toggleShortcut(pinned, powerId);
    expect(isShortcut(unpinned, powerId)).toBe(false);
    expect(shortcutIdsOf({ ...unpinned, shortcutIds: [...(unpinned.shortcutIds ?? []), "power:missing"] })).toEqual([skillId]);
  });

  it("filters unpinned powers and skills when Shortcuts only is on", () => {
    const character = sampleToCharacter(rules.samples[0]);
    const power = character.powers[0];
    const skill = character.skills.physical[0];
    const pinned = toggleShortcut(
      toggleShortcut(character, powerShortcutId(power.id)),
      skillShortcutId("physical", skill.skill),
    );
    expect(powerVisible(pinned, power, true)).toBe(true);
    expect(powerVisible(pinned, character.powers[1], true)).toBe(false);
    expect(skillVisible(pinned, "physical", skill.skill, true)).toBe(true);
    expect(skillVisible(pinned, "mental", character.skills.mental[0].skill, true)).toBe(false);
    expect(powerVisible(pinned, character.powers[1], false)).toBe(true);
    if (power.nested) {
      expect(nestedPowerVisible(pinned, power, true)).toBe(false);
    }
  });

  it("round-trips shortcut IDs through JSON, coerce, and a Party Bundle", () => {
    const character = sampleToCharacter(rules.samples[0]);
    character.name = "Shortcut Guard";
    const pinned = toggleShortcut(
      toggleShortcut(character, powerShortcutId(character.powers[0].id)),
      skillShortcutId("mental", character.skills.mental[0].skill),
    );
    const file = toCharacterFile(pinned, COREBOOK_PRESET);
    const imported = importDocument(JSON.parse(JSON.stringify(file)), rules);
    expect(imported.character.shortcutIds).toEqual(pinned.shortcutIds);

    const coerced = coerceCharacter(JSON.parse(JSON.stringify(pinned)));
    expect(coerced?.shortcutIds).toEqual(pinned.shortcutIds);

    const older = JSON.parse(JSON.stringify(character)) as { shortcutIds?: string[] };
    delete older.shortcutIds;
    expect(coerceCharacter(older)?.shortcutIds).toBeUndefined();

    const bundle = toPartyBundle([pinned], COREBOOK_PRESET);
    const parsed = importText(JSON.stringify(bundle), rules, "party.json");
    expect(parsed.results[0]?.character.shortcutIds).toEqual(pinned.shortcutIds);
  });
});
