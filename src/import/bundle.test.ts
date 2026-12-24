import { describe, expect, it } from "vitest";
import { COREBOOK_PRESET } from "../engine/house";
import { sampleToCharacter } from "../model/sample";
import { rules } from "../rules/load";
import {
  findExistingCharacter,
  importText,
  importTexts,
  matchingCount,
  planImports,
  summarizeApply,
} from "./batch";
import { isPartyBundle, partyBundleFilename, toPartyBundle } from "./bundle";
import { importDocument, toCharacterFile } from "./pipeline";
import sampleExport from "./fixtures/bashcreator-sample.json";

function namedSample(index: number, name: string) {
  const character = sampleToCharacter(rules.samples[index] ?? rules.samples[0]);
  character.name = name;
  return character;
}

describe("party bundle", () => {
  it("round-trips a Party Bundle of practice heroes", () => {
    const cobalt = namedSample(0, "Cobalt Guard");
    const solar = namedSample(1, "Solar Flare");
    const bundle = toPartyBundle([cobalt, solar], COREBOOK_PRESET, "2026-12-24T00:00:00.000Z");
    expect(bundle.format).toBe("bash-creator-bundle");
    expect(bundle.version).toBe(1);
    expect(bundle.exportedAt).toBe("2026-12-24T00:00:00.000Z");
    expect(isPartyBundle(bundle)).toBe(true);
    expect(partyBundleFilename(new Date("2026-12-24T15:00:00"))).toBe("bash-party-bundle-2026-12-24.json");

    const parsed = importText(JSON.stringify(bundle), rules, "party.json");
    expect(parsed.failures).toEqual([]);
    expect(parsed.results.map((result) => result.character.name)).toEqual(["Cobalt Guard", "Solar Flare"]);
    expect(parsed.results[0]?.character.powers).toHaveLength(cobalt.powers.length);
    expect(parsed.results[1]?.character.id).toBe(solar.id);
    expect(parsed.results[0]?.houseRules).toEqual(COREBOOK_PRESET);
  });

  it("accepts a plain JSON array of characters and native files", () => {
    const vanguard = namedSample(2, "Vanguard");
    const iron = namedSample(1, "Iron Sentinel");
    const parsed = importText(JSON.stringify([toCharacterFile(vanguard, COREBOOK_PRESET), iron]), rules);
    expect(parsed.failures).toEqual([]);
    expect(parsed.results.map((result) => result.character.name)).toEqual(["Vanguard", "Iron Sentinel"]);
    expect(parsed.results[1]?.character.stats).toEqual(iron.stats);
  });

  it("still reads a pasted Party Bundle through the batch importer", () => {
    const cobalt = namedSample(0, "Cobalt Guard");
    const pasted = JSON.stringify(toPartyBundle([cobalt], COREBOOK_PRESET));
    const parsed = importText(pasted, rules, "clipboard");
    expect(parsed.results).toHaveLength(1);
    expect(parsed.results[0]?.character.name).toBe("Cobalt Guard");
    expect(() => importDocument(JSON.parse(pasted), rules)).toThrow(/not a character file/);
  });
});

describe("multi-file import", () => {
  it("imports native, bashcreator.net, and Party Bundle files together", () => {
    const cobalt = namedSample(0, "Cobalt Guard");
    const solar = namedSample(1, "Solar Flare");
    const iron = namedSample(2, "Iron Sentinel");
    const parsed = importTexts(
      [
        { name: "cobalt-guard.json", text: JSON.stringify(toCharacterFile(cobalt, COREBOOK_PRESET)) },
        { name: "sample-psion.json", text: JSON.stringify(sampleExport) },
        { name: "party.json", text: JSON.stringify(toPartyBundle([solar, iron], COREBOOK_PRESET)) },
      ],
      rules,
    );
    expect(parsed.failures).toEqual([]);
    expect(parsed.results.map((result) => result.character.name)).toEqual([
      "Cobalt Guard",
      "Sample Psion",
      "Solar Flare",
      "Iron Sentinel",
    ]);
    expect(parsed.results[0]?.mapperId).toBe("bash-creator");
    expect(parsed.results[1]?.mapperId).toBe("bashcreator-net");
  });

  it("keeps valid files when one selected file is malformed", () => {
    const cobalt = namedSample(0, "Cobalt Guard");
    const parsed = importTexts(
      [
        { name: "cobalt-guard.json", text: JSON.stringify(toCharacterFile(cobalt, COREBOOK_PRESET)) },
        { name: "broken.json", text: "{ this is not json" },
        { name: "notes.json", text: JSON.stringify({ hello: "nope" }) },
      ],
      rules,
    );
    expect(parsed.results.map((result) => result.character.name)).toEqual(["Cobalt Guard"]);
    expect(parsed.failures).toEqual([
      { source: "broken.json", error: "That text is not valid JSON." },
      { source: "notes.json", error: "This JSON is not a character file this app recognizes." },
    ]);
  });
});

describe("duplicate handling", () => {
  it("updates an existing sheet by id, and by name when the id differs", () => {
    const saved = namedSample(0, "Cobalt Guard");
    saved.concept = "Old concept";
    const sameId = { ...namedSample(0, "Cobalt Guard"), id: saved.id, concept: "Updated by id" };
    const renamedId = namedSample(1, "cobalt guard");
    renamedId.concept = "Updated by name";

    expect(findExistingCharacter(sameId, [saved])?.id).toBe(saved.id);
    expect(findExistingCharacter(renamedId, [saved])?.id).toBe(saved.id);
    expect(matchingCount([sameId, renamedId], [saved])).toBe(2);

    const byId = planImports([sameId], [saved], "update");
    expect(byId).toHaveLength(1);
    expect(byId[0]?.action).toBe("update");
    expect(byId[0]?.character.id).toBe(saved.id);
    expect(byId[0]?.character.createdAt).toBe(saved.createdAt);
    expect(byId[0]?.character.concept).toBe("Updated by id");

    const byName = planImports([renamedId], [saved], "update");
    expect(byName[0]?.action).toBe("update");
    expect(byName[0]?.character.id).toBe(saved.id);
    expect(byName[0]?.character.name).toBe("cobalt guard");
    expect(byName[0]?.character.concept).toBe("Updated by name");
  });

  it("keeps new copies when asked, even if the name or id already exists", () => {
    const saved = namedSample(0, "Solar Flare");
    const incoming = { ...namedSample(0, "Solar Flare"), id: saved.id, concept: "Second printing" };
    const copies = planImports([incoming], [saved], "copy");
    expect(copies[0]?.action).toBe("add");
    expect(copies[0]?.character.id).not.toBe(saved.id);
    expect(copies[0]?.character.name).toBe("Solar Flare");
    expect(copies[0]?.character.concept).toBe("Second printing");
    expect(summarizeApply(copies, 1)).toMatchObject({ added: 1, updated: 0, failed: 1 });
  });

  it("adds a character that does not match any saved sheet", () => {
    const saved = namedSample(0, "Cobalt Guard");
    const incoming = namedSample(2, "Iron Sentinel");
    const plans = planImports([incoming], [saved], "update");
    expect(plans[0]?.action).toBe("add");
    expect(plans[0]?.character.id).toBe(incoming.id);
  });
});
