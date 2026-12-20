import { describe, expect, it } from "vitest";
import { canSpendHeroDice, clampHeroDiceToSpend, heroDieSpendGuards, spendHeroDice } from "./play";

describe("Hero Die spend guards", () => {
  it("cannot spend when the character has 0 Hero Dice", () => {
    expect(canSpendHeroDice(0, 1)).toBe(false);
    expect(spendHeroDice(0, 1)).toEqual({ remaining: 0, spent: 0, short: true, ok: false });
    const guards = heroDieSpendGuards(0, 0);
    expect(guards.rollAndSpendDisabled).toBe(true);
    expect(guards.rerollUsingHeroDieDisabled).toBe(true);
    expect(guards.plusDisabled).toBe(true);
    expect(guards.canFreeReroll).toBe(true);
  });

  it("cannot spend more Hero Dice than the character has", () => {
    expect(canSpendHeroDice(1, 2)).toBe(false);
    expect(spendHeroDice(1, 2)).toEqual({ remaining: 1, spent: 0, short: true, ok: false });
    expect(heroDieSpendGuards(1, 2).rollAndSpendDisabled).toBe(true);
    expect(heroDieSpendGuards(2, 2).canRollAndSpend).toBe(true);
  });

  it("disables Roll & spend Hero Die when none are selected or none remain", () => {
    expect(heroDieSpendGuards(3, 0).rollAndSpendDisabled).toBe(true);
    expect(heroDieSpendGuards(0, 1).rollAndSpendDisabled).toBe(true);
    expect(heroDieSpendGuards(2, 1).rollAndSpendDisabled).toBe(false);
  });

  it("disables Reroll using Hero Die when fewer than 1 Hero Die remains", () => {
    expect(heroDieSpendGuards(0, 0).rerollUsingHeroDieDisabled).toBe(true);
    expect(heroDieSpendGuards(1, 0).rerollUsingHeroDieDisabled).toBe(false);
  });

  it("caps the Hero Die stepper at the available pool and clamps a stale selection", () => {
    expect(heroDieSpendGuards(2, 2).plusDisabled).toBe(true);
    expect(heroDieSpendGuards(2, 1).plusDisabled).toBe(false);
    expect(clampHeroDiceToSpend(3, 1)).toBe(1);
    expect(clampHeroDiceToSpend(2, 0)).toBe(0);
  });

  it("lets a free Reroll happen at 0 Hero Dice without decrementing the pool", () => {
    const before = 0;
    const guards = heroDieSpendGuards(before, 0);
    expect(guards.canFreeReroll).toBe(true);
    expect(spendHeroDice(before, 0)).toEqual({ remaining: 0, spent: 0, short: false, ok: false });
    expect(before).toBe(0);
  });
});
