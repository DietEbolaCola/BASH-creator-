import { describe, expect, it } from "vitest";
import { evaluateCharacter, warnings } from "./evaluate";
import { COREBOOK_PRESET, TABLE_DEFAULTS } from "./house";
import { allowedLevels } from "../rules/levels";
import { loadRules, rules } from "../rules/load";
import { sampleToCharacter } from "../model/sample";

describe("rules file", () => {
  it("loads the bundled BASH UE dataset", () => {
    expect(rules.powers.length).toBe(86);
    expect(rules.powers.filter((power) => power.source === "awesome_powers_1").map((power) => power.name).sort()).toEqual([
      "Absorption",
      "Imbue",
      "Trample",
    ]);
    expect(rules.bookMinimumPowerCost).toBe(1);
    expect(rules.bookLinkedNestedPowersFree).toBe(false);
    expect(rules.samples.map((sample) => sample.name)).toEqual(["Night Heron", "Bulwark", "Lumen"]);
    expect(rules.powerLevels.map((level) => [level.name, level.characterPoints, level.openEnded])).toEqual([
      ["Mystery Men", 20, false],
      ["Street Level", 25, false],
      ["World Class", 40, false],
      ["Cosmic", 60, true],
    ]);
  });

  it("rejects a file that is missing a required section", () => {
    expect(() => loadRules({ metadata: { title: "x", generated: "y" } })).toThrow(/missing/);
  });

  it("parses unusual level strings", () => {
    const levels = Object.fromEntries(rules.powers.map((power) => [power.name, allowedLevels(power.levels)]));
    expect(levels["Flight"]).toEqual([1, 2, 3, 4, 5]);
    expect(levels["Super Speed"]).toEqual([3, 5]);
    expect(levels["Invisibility"]).toEqual([1, 3, 5]);
    expect(levels["Copycat"]).toEqual([2, 4, 6, 8, 10]);
    expect(levels["Special Attack"]).toEqual([0, 1, 2, 3, 4, 5]);
    expect(levels["Danger Sense"]).toBeNull();
    expect(levels["Heightened"]).toBeNull();
    expect(levels["Growing (Density Increase)"]).toEqual([1, 2, 3, 4, 5]);
    expect(levels.Mimic).toEqual([3, 4]);
  });
});

describe("sample characters under the core-book preset", () => {
  for (const sample of rules.samples) {
    it(`${sample.name} matches the verified totals`, () => {
      const character = sampleToCharacter(sample);
      const evaluation = evaluateCharacter(character, rules, COREBOOK_PRESET);
      const costs = Object.fromEntries(evaluation.powerLines.map((line) => [line.name, line.cost]));
      for (const power of sample.powers) {
        expect(costs[power.name], power.name).toBe(power.cost);
      }
      expect(evaluation.totals).toMatchObject({
        statPoints: sample.expected.stat_points,
        powerPoints: sample.expected.power_points,
        weaknessRefund: sample.expected.weakness_refund,
        total: sample.expected.total_points,
        heroPoints: sample.expected.hero_points,
        setbacks: sample.expected.setbacks,
        advantages: sample.expected.advantages_count,
        disadvantages: sample.expected.disadvantages_count,
        campaign: sample.campaign_points,
      });
      expect(evaluation.derived.base).toEqual(sample.expected.derived_base);
      expect(evaluation.derived.withPowers).toEqual(sample.expected.derived_with_powers);
      expect(evaluation.movement).toEqual(sample.expected.movement);
      expect(warnings(evaluation)).toEqual([]);
    });
  }
});

describe("table-default house rules", () => {
  it("charges Danger Sense 3 and lifts Night Heron and Lumen by 1", () => {
    const night = rules.samples[0];
    const lumen = rules.samples[2];
    const nightEval = evaluateCharacter(sampleToCharacter(night), rules, TABLE_DEFAULTS);
    const lumenEval = evaluateCharacter(sampleToCharacter(lumen), rules, TABLE_DEFAULTS);
    expect(nightEval.powerLines.find((line) => line.name === "Danger Sense")?.cost).toBe(3);
    expect(nightEval.totals.total).toBe(25);
    expect(nightEval.totals.heroPoints).toBe(0);
    expect(nightEval.totals.setbacks).toBe(0);
    expect(lumenEval.powerLines.find((line) => line.name === "Danger Sense")?.cost).toBe(3);
    expect(lumenEval.totals.total).toBe(57);
    expect(lumenEval.totals.heroPoints).toBe(3);
    const bulwark = evaluateCharacter(sampleToCharacter(rules.samples[1]), rules, TABLE_DEFAULTS);
    expect(bulwark.totals.total).toBe(36);
  });
});
