import { describe, expect, it } from "vitest";
import { artifactToItem, blankInventoryItem } from "../model/equipment";
import { blankArtifact } from "../model/character";

function relic(name: string) {
  return artifactToItem(blankArtifact(name));
}
import {
  defaultActiveIds,
  rollAbility,
  rollArtifactDice,
  rollExploding1d6,
  rollExploding2d6,
  rollHeroDice,
  scoreRoll,
  sequenceRng,
  type RollSettings,
} from "./roll";
import { spendHeroDice } from "../model/play";

function settings(partial: Partial<RollSettings> = {}): RollSettings {
  return {
    label: "Brawn",
    multiplier: 4,
    artifacts: [],
    activeArtifactIds: [],
    diceMod: 0,
    multiplierMod: 0,
    resultMod: 0,
    ...partial,
  };
}

describe("BASH UE dice", () => {
  it("rolls a plain 2d6 with no explosion", () => {
    const dice = rollExploding2d6(sequenceRng([3, 5]));
    expect(dice.map((die) => die.value)).toEqual([3, 5]);
    expect(dice.some((die) => die.exploded)).toBe(false);
    const roll = rollAbility(settings({ multiplier: 3 }), sequenceRng([3, 5]));
    expect(roll.groups[0]?.total).toBe(8);
    expect(roll.total).toBe(24);
    expect(roll.equation).toBe("(Base 8 [3,5] + Mod 0) × 3 + 0 = 24");
  });

  it("explodes doubles once", () => {
    const dice = rollExploding2d6(sequenceRng([4, 4, 2]));
    expect(dice.map((die) => [die.value, die.exploded])).toEqual([
      [4, false],
      [4, false],
      [2, true],
    ]);
    const roll = rollAbility(settings({ multiplier: 2 }), sequenceRng([4, 4, 2]));
    expect(roll.groups[0]?.total).toBe(10);
    expect(roll.total).toBe(20);
    expect(roll.equation).toContain("[4,4,2!]");
  });

  it("keeps exploding while the extra die matches", () => {
    const dice = rollExploding2d6(sequenceRng([4, 4, 4, 2]));
    expect(dice.map((die) => die.value)).toEqual([4, 4, 4, 2]);
    expect(dice.filter((die) => die.exploded)).toHaveLength(2);
    const roll = rollAbility(settings({ multiplier: 4 }), sequenceRng([4, 4, 4, 2]));
    expect(roll.groups[0]?.total).toBe(14);
    expect(roll.total).toBe(56);
  });

  it("uses 1d6 exploding on 6 when the multiplier is 0", () => {
    const dice = rollExploding1d6(sequenceRng([6, 6, 2]));
    expect(dice.map((die) => [die.value, die.exploded])).toEqual([
      [6, false],
      [6, true],
      [2, true],
    ]);
    const roll = rollAbility(settings({ multiplier: 0 }), sequenceRng([6, 6, 2]));
    expect(roll.zeroRule).toBe(true);
    expect(roll.appliedMultiplier).toBe(1);
    expect(roll.groups[0]?.dice).toHaveLength(3);
    expect(roll.total).toBe(14);
    expect(roll.equation).toBe("(Base 14 [6,6!,2!] + Mod 0) × 1 + 0 = 14");
  });
});

describe("artifact dice and modifiers", () => {
  it("rolls artifact +2d6 independently, including when both explode", () => {
    const blade = relic("Starblade");
    blade.id = "starblade";
    blade.effects[0]!.bonusDiceCount = 2;
    const roll = rollAbility(
      settings({
        multiplier: 4,
        artifacts: [blade],
        activeArtifactIds: ["starblade"],
      }),
      sequenceRng([4, 4, 4, 2, 5, 5, 1]),
    );
    expect(roll.groups.map((group) => group.label)).toEqual(["Base", "Starblade"]);
    expect(roll.groups[0]?.total).toBe(14);
    expect(roll.groups[1]?.total).toBe(11);
    expect(roll.groups[0]?.exploded).toBe(true);
    expect(roll.groups[1]?.exploded).toBe(true);
    expect(roll.total).toBe(100);
    expect(roll.equation).toBe("(Base 14 [4,4,4!,2!] + Starblade 11 [5,5,1!] + Mod 0) × 4 + 0 = 100");
  });

  it("rolls a leftover artifact die as 1d6 exploding on 6", () => {
    const dice = rollArtifactDice(sequenceRng([2, 3, 6, 1]), 3, true);
    expect(dice.map((die) => die.value)).toEqual([2, 3, 6, 1]);
    expect(dice[3]?.exploded).toBe(true);
  });

  it("applies dice, multiplier, and result modifiers", () => {
    const charm = relic("Practice Charm");
    charm.id = "charm";
    charm.effects[0]!.diceMod = 1;
    charm.effects[0]!.multiplierMod = 1;
    charm.effects[0]!.resultMod = 3;
    const rolled = rollAbility(
      settings({
        multiplier: 3,
        artifacts: [charm],
        activeArtifactIds: ["charm"],
        diceMod: 2,
        multiplierMod: 1,
        resultMod: 4,
      }),
      sequenceRng([2, 3]),
    );
    // (5 + 0 artifact dice + diceMod 2+1) * (3+1+1) + (4+3) = 8 * 5 + 7 = 47
    expect(rolled.diceMod).toBe(3);
    expect(rolled.appliedMultiplier).toBe(5);
    expect(rolled.resultMod).toBe(7);
    expect(rolled.total).toBe(47);
  });

  it("clamps a negative dice pool to 0 and can rescore without new dice", () => {
    const rolled = rollAbility(settings({ multiplier: 2, diceMod: -20 }), sequenceRng([1, 2]));
    expect(rolled.rawDiceSum).toBe(-17);
    expect(rolled.clamped).toBe(true);
    expect(rolled.diceSum).toBe(0);
    expect(rolled.total).toBe(0);
    const rescored = scoreRoll(settings({ multiplier: 2, diceMod: 1, resultMod: 5 }), rolled.groups);
    expect(rescored.groups[0]?.dice.map((die) => die.value)).toEqual([1, 2]);
    expect(rescored.total).toBe(13);
  });

  it("adds Hero Dice to the base pool before multiplying", () => {
    const roll = rollAbility(settings({ multiplier: 3, heroDiceCount: 2 }), sequenceRng([3, 5, 4, 2]));
    expect(roll.groups.map((group) => group.kind)).toEqual(["base", "hero"]);
    expect(roll.groups[1]?.dice.map((die) => die.value)).toEqual([4, 2]);
    expect(roll.groups[1]?.total).toBe(6);
    expect(roll.total).toBe(42);
    expect(roll.equation).toBe("(Base 8 [3,5] + Hero Dice 6 [4,2] + Mod 0) × 3 + 0 = 42");
  });

  it("can explode Hero Dice on 6 when that option is on", () => {
    const dice = rollHeroDice(sequenceRng([6, 3, 2]), 2, true);
    expect(dice.map((die) => [die.value, die.exploded])).toEqual([
      [6, false],
      [3, true],
      [2, false],
    ]);
    const roll = rollAbility(
      settings({ multiplier: 2, heroDiceCount: 1, heroDiceExplode: true }),
      sequenceRng([1, 2, 6, 4]),
    );
    expect(roll.groups[1]?.total).toBe(10);
    expect(roll.total).toBe(26);
  });

  it("spends Hero Dice from the pool and refuses a shortfall", () => {
    expect(spendHeroDice(3, 2)).toEqual({ remaining: 1, spent: 2, short: false, ok: true });
    expect(spendHeroDice(1, 2)).toEqual({ remaining: 1, spent: 0, short: true, ok: false });
    expect(spendHeroDice(0, 1)).toEqual({ remaining: 0, spent: 0, short: true, ok: false });
  });

  it("defaults equipped artifacts to active", () => {
    const on = relic("Starblade");
    on.id = "on";
    const off = relic("Practice Charm");
    off.id = "off";
    off.equipped = false;
    expect(defaultActiveIds([on, off])).toEqual(["on"]);
    expect(blankInventoryItem("gear", "Practice Helm").kind).toBe("gear");
  });
});
