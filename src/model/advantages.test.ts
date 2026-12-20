import { describe, expect, it } from "vitest";
import { COREBOOK_PRESET } from "../engine/house";
import { importDocument, toCharacterFile } from "../import/pipeline";
import { rules } from "../rules/load";
import { sampleToCharacter } from "./sample";
import {
  anyAdvantageUsed,
  distinctNote,
  isLimitedUseAdvantage,
  limitedUseLabel,
  resetIssueUses,
  toggleAdvantageUsed,
} from "./advantages";
import { uid } from "./character";

describe("limited-use advantages", () => {
  it("marks once-per-issue advantages as trackable and leaves always-on advantages alone", () => {
    const trackable = ["Never Surrender", "Dumb Luck", "Quick-Thinking", "Gadgeteer", "Versatile", "Leadership"];
    const passive = ["Fearless", "Appeal", "Instant Change", "Contacts", "Headquarters", "Jack of All Trades"];
    for (const name of trackable) {
      const trait = rules.advantageByName.get(name);
      expect(trait, name).toBeTruthy();
      expect(isLimitedUseAdvantage(trait), name).toBe(true);
    }
    for (const name of passive) {
      const trait = rules.advantageByName.get(name);
      expect(trait, name).toBeTruthy();
      expect(isLimitedUseAdvantage(trait), name).toBe(false);
    }
    expect(limitedUseLabel(rules.advantageByName.get("Never Surrender"))).toBe("Once/Issue");
    expect(limitedUseLabel(rules.advantageByName.get("Leadership"))).toBe("Per Issue");
  });

  it("treats a custom note with a once-per-issue limit as trackable", () => {
    expect(isLimitedUseAdvantage(rules.advantageByName.get("Custom"), "Once per issue, call in a favour.")).toBe(true);
    expect(isLimitedUseAdvantage(rules.advantageByName.get("Custom"), "Always-on flavour.")).toBe(false);
  });

  it("gives every advantage and disadvantage a concise summary", () => {
    for (const trait of [...rules.advantages, ...rules.disadvantages]) {
      expect(trait.summary.trim().length, trait.name).toBeGreaterThan(12);
    }
  });

  it("toggles used state, resets issue uses, and keeps notes from duplicating the summary", () => {
    const character = sampleToCharacter(rules.samples[0]);
    const luck = character.advantages.find((item) => item.name === "Dumb Luck");
    expect(luck).toBeTruthy();
    const marked = toggleAdvantageUsed(character, luck!.id);
    expect(marked.advantages.find((item) => item.id === luck!.id)?.used).toBe(true);
    expect(anyAdvantageUsed(marked)).toBe(true);
    const unmarked = toggleAdvantageUsed(marked, luck!.id);
    expect(unmarked.advantages.find((item) => item.id === luck!.id)?.used).toBe(false);
    const reset = resetIssueUses(marked);
    expect(anyAdvantageUsed(reset)).toBe(false);
    expect(distinctNote("Once per issue, reroll any dice roll.", "Once per issue, reroll any dice roll.")).toBe("");
    expect(distinctNote("Once per issue, reroll any dice roll.", "Saved the chase scene.")).toBe("Saved the chase scene.");
  });

  it("round-trips used advantages and still loads older saves and bashcreator.net files", () => {
    const original = sampleToCharacter(rules.samples[1]);
    const surrender = original.advantages.find((item) => item.name === "Never Surrender");
    expect(surrender).toBeTruthy();
    original.advantages = original.advantages.map((item) =>
      item.id === surrender!.id ? { ...item, used: true, note: "Stood back up in the warehouse." } : item,
    );
    const file = toCharacterFile(original, COREBOOK_PRESET);
    const restored = importDocument(JSON.parse(JSON.stringify(file)), rules);
    expect(restored.character.advantages.find((item) => item.name === "Never Surrender")).toMatchObject({
      used: true,
      note: "Stood back up in the warehouse.",
    });

    const legacy = JSON.parse(JSON.stringify(file)) as {
      character: { advantages: { used?: boolean }[]; usedAdvantages?: unknown };
    };
    for (const advantage of legacy.character.advantages) delete advantage.used;
    delete legacy.character.usedAdvantages;
    const older = importDocument(legacy, rules);
    expect(older.character.advantages.every((item) => item.used !== true)).toBe(true);

    const named = importDocument(
      {
        format: "bash-creator",
        formatVersion: 1,
        character: {
          ...original,
          advantages: [{ id: uid(), name: "Dumb Luck", note: "" }],
          usedAdvantages: { "Dumb Luck": true },
        },
      },
      rules,
    );
    expect(named.character.advantages[0]?.used).toBe(true);
  });
});
