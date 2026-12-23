import { describe, expect, it } from "vitest";
import { evaluateCharacter } from "../engine/evaluate";
import { COREBOOK_PRESET, TABLE_DEFAULTS } from "../engine/house";
import { rules } from "../rules/load";
import { sampleToCharacter } from "../model/sample";
import { characterToText } from "../export/text";
import { buildPdf } from "../export/pdf";
import { ImportError, importDocument, toCharacterFile } from "./pipeline";
import { parseNameAndLevel } from "./bashcreator";
import sampleExport from "./fixtures/bashcreator-sample.json";

describe("import pipeline", () => {
  it("round-trips a native character file", () => {
    const original = sampleToCharacter(rules.samples[0]);
    const file = toCharacterFile(original, COREBOOK_PRESET);
    const result = importDocument(JSON.parse(JSON.stringify(file)), rules);
    expect(result.mapperId).toBe("bash-creator");
    expect(result.character.name).toBe("Night Heron");
    expect(result.character.powers).toHaveLength(original.powers.length);
    expect(result.character.artifacts).toEqual([]);
    expect(result.character.equipment).toEqual([]);
    expect(result.character.conditions).toEqual([]);
    expect(result.character.maxHits).toBeUndefined();
    expect(result.character.currentHits).toBeUndefined();
    expect(result.houseRules).toEqual(COREBOOK_PRESET);
    expect(evaluateCharacter(result.character, rules, COREBOOK_PRESET).totals.total).toBe(24);
  });

  it("imports older native files that omit artifacts, and round-trips campaign gear", () => {
    const original = sampleToCharacter(rules.samples[0]);
    const legacy = toCharacterFile(original, COREBOOK_PRESET);
    const stripped = JSON.parse(JSON.stringify(legacy)) as { character: { artifacts?: unknown } };
    delete stripped.character.artifacts;
    const restored = importDocument(stripped, rules);
    expect(restored.character.artifacts).toEqual([]);
    expect(restored.character.equipment).toEqual([]);
    expect(restored.character.heroDice).toBeUndefined();
    expect(restored.character.barrier).toBeUndefined();
    expect(evaluateCharacter(restored.character, rules, COREBOOK_PRESET).totals.total).toBe(24);

    original.artifacts = [
      {
        id: "starblade",
        name: "Starblade",
        equipped: true,
        bonusDiceCount: 2,
        bonusDiceExplode: true,
        diceMod: 0,
        multiplierMod: 1,
        resultMod: 0,
        notes: "Practice relic used only in tests.",
      },
    ];
    const file = toCharacterFile(original, COREBOOK_PRESET);
    const result = importDocument(JSON.parse(JSON.stringify(file)), rules);
    expect(result.character.artifacts).toEqual(original.artifacts);
    expect(result.character.equipment).toHaveLength(1);
    expect(result.character.equipment?.[0]).toMatchObject({
      id: "starblade",
      name: "Starblade",
      kind: "artifact",
      equipped: true,
      notes: "Practice relic used only in tests.",
    });
    expect(result.character.equipment?.[0]?.effects[0]).toMatchObject({
      targets: ["all"],
      bonusDiceCount: 2,
      bonusDiceExplode: true,
      multiplierMod: 1,
    });
    expect(evaluateCharacter(result.character, rules, COREBOOK_PRESET).totals.total).toBe(24);
    const text = characterToText(result.character, evaluateCharacter(result.character, rules, COREBOOK_PRESET), COREBOOK_PRESET, rules);
    expect(text).toContain("EQUIPMENT");
    expect(text).toContain("ARTIFACTS");
    expect(text).toContain("Campaign Gear · 0 CP");
    expect(text).toContain("Starblade");
  });

  it("reads bashcreator.net nameAndLevel strings", () => {
    expect(parseNameAndLevel("Attack Weak Point 2")).toEqual({
      label: "Attack Weak Point",
      level: 2,
      toHit: null,
      damage: null,
    });
    expect(parseNameAndLevel("Mind Spikes (Mind Blast) 5")).toEqual({
      label: "Mind Spikes (Mind Blast)",
      level: 5,
      toHit: null,
      damage: null,
    });
    expect(parseNameAndLevel("Special Attack (Ranged) [0 to Damage, 5 to Hit] 5")).toEqual({
      label: "Special Attack (Ranged)",
      level: 5,
      toHit: 5,
      damage: 0,
    });
  });

  it("imports a synthetic bashcreator.net export and prices it under the table defaults", () => {
    const result = importDocument(sampleExport, rules);
    expect(result.mapperId).toBe("bashcreator-net");
    expect(result.unmapped).toEqual([]);
    const character = result.character;
    expect(character.name).toBe("Sample Psion");
    expect(character.identity).toBe("Alex Reed");
    expect(character.mentalMalfunction).toBe("Startles at sudden noise");
    expect(character.concept).toBe("A practice psychic used to check the importer.");
    expect(character.notes).toContain("Player: Table");
    expect(character.notes).toContain("Notebook");
    expect(character.imageUrl).toBe("https://example.com/sample-psion.png");
    expect(character.portraitUrl).toBe("https://example.com/sample-psion.png");
    expect(character.maxHits).toBe(100);
    expect(character.currentHits).toBe(100);
    expect(character.barrier).toMatchObject({ enabled: true, label: "Force Field" });
    expect(character.powerLevelName).toBe("Custom");
    expect(character.campaignPoints).toBe(30);
    expect(character.stats).toEqual({ Brawn: 2, Agility: 4, Mind: 5 });
    expect(character.powers.map((power) => power.name)).toEqual([
      "Attack Weak Point",
      "Teleportation",
      "Force Field",
      "Danger Sense",
      "Mind Spikes (Mind Blast)",
      "Mind Shield",
      "Special Attack",
      "Deflect",
      "Telekinesis",
      "Telepath",
      "Skillful",
      "Suggestion",
    ]);
    const bolt = character.powers.find((power) => power.name === "Special Attack");
    expect(bolt).toMatchObject({ level: 5, toHit: 5, damage: 0 });
    expect(bolt?.note).toContain("Practice Bolt");
    expect(bolt?.note).toContain("(Ranged)");
    expect(bolt?.enhancements).toEqual([
      expect.objectContaining({
        name: "Custom",
        points: 2,
        note: "Adds a bonus when the character takes a moment to aim.",
      }),
      expect.objectContaining({ name: "Area (Line)", size: "Medium (8x2)" }),
    ]);
    expect(bolt?.limitations).toEqual([
      expect.objectContaining({ name: "Situational", note: expect.stringContaining("small metal object") }),
      expect.objectContaining({ name: "Custom", reduction: 2, note: "Not usable while standing in running water." }),
    ]);
    const blast = character.powers.find((power) => power.name === "Mind Spikes (Mind Blast)");
    expect(blast?.enhancements.map((item) => item.name)).toEqual(["Second Nature (Non-Concentration)", "Extra Effect"]);
    expect(character.skills.mental.find((skill) => skill.skill === "Security")?.specialties).toEqual([
      "Disabling Security Alarms and Cameras",
    ]);
    expect(character.weaknesses.map((item) => item.sourceDetail)).toEqual([
      "Takes extra damage from [sample resin].",
      "When exposed to [sample gas], lose all powers and take triple damage.",
      "When deprived of [sample dose], lose all powers and take triple damage.",
      "Triple damage from [cold].",
    ]);
    expect(character.advantages).toHaveLength(7);
    expect(character.disadvantages).toHaveLength(7);
    expect(character.artifacts).toEqual([]);
    expect(character.equipment).toEqual([]);

    const table = evaluateCharacter(character, rules, TABLE_DEFAULTS);
    const costOf = (name: string) => table.powerLines.find((line) => line.name === name)?.cost;
    expect(costOf("Attack Weak Point")).toBe(1);
    expect(costOf("Teleportation")).toBe(2);
    expect(costOf("Force Field")).toBe(1);
    expect(costOf("Danger Sense")).toBe(1);
    expect(costOf("Mind Spikes (Mind Blast)")).toBe(5);
    expect(costOf("Mind Shield")).toBe(1);
    expect(costOf("Special Attack")).toBe(7);
    expect(costOf("Deflect")).toBe(1);
    expect(costOf("Telekinesis")).toBe(1);
    expect(costOf("Telepath")).toBe(1);
    expect(costOf("Skillful")).toBe(4);
    expect(costOf("Suggestion")).toBe(1);
    expect(table.totals).toMatchObject({
      statPoints: 22,
      powerPoints: 26,
      weaknessRefund: 14,
      total: 34,
      campaign: 30,
      heroPoints: 0,
      setbacks: 4,
    });
    expect(table.issues.some((item) => item.code === "limitation-once" && item.message.includes("Special Attack"))).toBe(
      true,
    );
    const book = evaluateCharacter(character, rules, COREBOOK_PRESET);
    expect(book.powerLines.find((line) => line.name === "Danger Sense")?.cost).toBe(1);
    expect(book.totals.total).toBe(34);
    expect(rules.samples.map((sample) => sample.name)).toEqual(["Night Heron", "Bulwark", "Lumen"]);
  });

  it("rejects a file that is not a character", () => {
    expect(() => importDocument({ hello: "nope" }, rules)).toThrow(ImportError);
  });

  it("round-trips Hits, Barrier, Hero Dice, and portrait fields", () => {
    const original = sampleToCharacter(rules.samples[1]);
    original.currentHits = 64;
    original.maxHits = 110;
    original.heroDice = 2;
    original.barrier = { enabled: true, current: 40, max: 90, label: "Force Field", absorbFirst: true };
    original.portraitUrl = "https://cdn.example.com/practice-hero.png";
    original.portraitSourceUrl = "https://your-wiki.miraheze.org/wiki/Hero_Name";
    original.imageUrl = original.portraitUrl;
    const file = toCharacterFile(original, COREBOOK_PRESET);
    const result = importDocument(JSON.parse(JSON.stringify(file)), rules);
    expect(result.character.currentHits).toBe(64);
    expect(result.character.maxHits).toBe(110);
    expect(result.character.heroDice).toBe(2);
    expect(result.character.barrier).toEqual(original.barrier);
    expect(result.character.portraitUrl).toBe("https://cdn.example.com/practice-hero.png");
    expect(result.character.portraitSourceUrl).toBe("https://your-wiki.miraheze.org/wiki/Hero_Name");
  });
});

describe("sheet text and pdf", () => {
  it("prints Night Heron's core-book total", async () => {
    const character = sampleToCharacter(rules.samples[0]);
    const evaluation = evaluateCharacter(character, rules, COREBOOK_PRESET);
    const text = characterToText(character, evaluation, COREBOOK_PRESET, rules);
    expect(text).toContain("Night Heron");
    expect(text).toContain("Built 24 · 1 Hero Points · 0 Setbacks");
    expect(text).toContain("Danger Sense fixed — 2");
    expect(text).toContain("Lift 400 lbs");
    const pdf = await buildPdf(character, evaluation, TABLE_DEFAULTS, rules);
    expect(String.fromCharCode(...pdf.slice(0, 5))).toBe("%PDF-");
  });
});
