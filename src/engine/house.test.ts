import { describe, expect, it } from "vitest";
import { blankPower, createCharacter, type PowerInstance } from "../model/character";
import { rules } from "../rules/load";
import { catalogPowers, evaluateCharacter } from "./evaluate";
import { COREBOOK_PRESET, TABLE_DEFAULTS, type HouseRules } from "./house";

function withPowers(powers: PowerInstance[], house: HouseRules) {
  const character = createCharacter(rules);
  character.name = "Test";
  character.stats = { Brawn: 0, Agility: 0, Mind: 0 };
  character.powers = powers;
  character.campaignPoints = 40;
  return evaluateCharacter(character, rules, house);
}

function pair(left: string, right: string, mode: NonNullable<PowerInstance["nested"]>["mode"]): PowerInstance {
  const host = blankPower(left, left === "Flight" ? 5 : 1);
  if (left === "Armor") host.level = 1;
  if (left === "Flight" && mode !== "linked") host.level = 3;
  const nested = blankPower(right, right === "Super Running" ? 2 : right === "Special Attack" ? 4 : 2);
  if (right === "Armor") nested.level = 2;
  host.nested = { mode, power: nested };
  return host;
}

describe("linked and multi-power", () => {
  it("drops the nested power's cost under table defaults", () => {
    const linked = pair("Flight", "Super Running", "linked");
    const table = withPowers([linked], TABLE_DEFAULTS);
    const book = withPowers([structuredClone(linked)], COREBOOK_PRESET);
    expect(table.totals.powerPoints).toBe(7);
    expect(table.powerLines[0].cost).toBe(7);
    expect(table.powerLines[0].child?.cost).toBe(0);
    expect(table.powerLines[0].child?.bookCost).toBe(2);
    expect(book.totals.powerPoints).toBe(9);
    expect(book.powerLines[0].cost + (book.powerLines[0].child?.cost ?? 0)).toBe(9);
  });

  it("puts Linked +2 on the costlier power when both are charged", () => {
    const host = blankPower("Armor", 1);
    host.nested = { mode: "linked", power: blankPower("Special Attack", 4) };
    const book = withPowers([host], COREBOOK_PRESET);
    expect(book.powerLines[0].cost).toBe(1);
    expect(book.powerLines[0].child?.cost).toBe(6);
    expect(book.totals.powerPoints).toBe(7);
    expect(book.issues.some((item) => item.code === "link-value")).toBe(true);
    const table = withPowers([structuredClone(host)], TABLE_DEFAULTS);
    expect(table.totals.powerPoints).toBe(3);
    expect(table.powerLines[0].child?.charged).toBe(false);
  });

  it("charges +1 or +2 for Multi-Power from the categories, and can make the add-on free", () => {
    const same = pair("Flight", "Super Running", "multi-same");
    const bookSame = withPowers([same], COREBOOK_PRESET);
    expect(bookSame.totals.powerPoints).toBe(6);
    const tableSame = withPowers([structuredClone(same)], TABLE_DEFAULTS);
    expect(tableSame.totals.powerPoints).toBe(4);

    const different = blankPower("Flight", 3);
    different.nested = { mode: "multi-different", power: blankPower("Armor", 2) };
    const bookDifferent = withPowers([different], COREBOOK_PRESET);
    expect(bookDifferent.totals.powerPoints).toBe(7);
    const tableDifferent = withPowers([structuredClone(different)], TABLE_DEFAULTS);
    expect(tableDifferent.totals.powerPoints).toBe(5);
  });
});

describe("limitations", () => {
  it("counts only the strongest limitation, and keeps the 1-point floor", () => {
    const flight = blankPower("Flight", 4);
    flight.limitations = [{ name: "Activation" }, { name: "Tiring" }];
    const floored = withPowers([flight], TABLE_DEFAULTS);
    expect(floored.powerLines[0].reduction).toBe(1);
    expect(floored.powerLines[0].cost).toBe(3);
    expect(floored.issues.some((item) => item.code === "limitation-once")).toBe(true);

    const custom = blankPower("Flight", 4);
    custom.limitations = [{ name: "Custom", reduction: 2 }];
    expect(withPowers([custom], TABLE_DEFAULTS).powerLines[0].cost).toBe(2);
  });

  it("lets a limitation zero a power only when the floor is off", () => {
    const gliding = blankPower("Gliding", 1);
    gliding.limitations = [{ name: "Gadget (Easily Taken)" }];
    expect(withPowers([gliding], TABLE_DEFAULTS).powerLines[0].cost).toBe(1);
    const noFloor: HouseRules = { ...TABLE_DEFAULTS, minimumPowerCost: false };
    expect(withPowers([structuredClone(gliding)], noFloor).powerLines[0].cost).toBe(0);
  });

  it("prices two level-1 powers that share one limitation at 1 point together", () => {
    const clinging = blankPower("Clinging", 1);
    const gliding = blankPower("Gliding", 1);
    clinging.limitations = [{ name: "Gadget (Easily Taken)" }];
    gliding.limitations = [{ name: "Gadget (Easily Taken)" }];
    clinging.sharesLimitationWith = gliding.id;
    gliding.sharesLimitationWith = clinging.id;
    const shared = withPowers([clinging, gliding], TABLE_DEFAULTS);
    expect(shared.totals.powerPoints).toBe(1);
    expect(shared.shareLines[0].pairCost).toBe(1);
    expect(shared.shareLines[0].delta).toBe(-1);

    const noFloor: HouseRules = { ...TABLE_DEFAULTS, minimumPowerCost: false };
    const unfloored = withPowers(
      [structuredClone(clinging), structuredClone(gliding)].map((power, index, list) => {
        power.sharesLimitationWith = list[index === 0 ? 1 : 0].id;
        return power;
      }),
      noFloor,
    );
    expect(unfloored.powerLines.map((line) => line.cost)).toEqual([0, 0]);
    expect(unfloored.totals.powerPoints).toBe(1);
  });
});

describe("catalog", () => {
  it("hides Awesome Powers #1 unless the toggle is on", () => {
    const names = (house: HouseRules) => catalogPowers(rules, house).map((power) => power.name);
    expect(names(TABLE_DEFAULTS)).toEqual(expect.arrayContaining(["Absorption", "Imbue", "Trample", "Flight"]));
    expect(names(COREBOOK_PRESET)).not.toEqual(expect.arrayContaining(["Absorption", "Imbue", "Trample"]));
    expect(names(COREBOOK_PRESET)).toContain("Flight");
  });
});

describe("movement edges", () => {
  it("applies clinging, fleet of foot, and super swimming", () => {
    const character = createCharacter(rules);
    character.name = "Mover";
    character.stats = { Brawn: 2, Agility: 2, Mind: 0 };
    character.powers = [blankPower("Fleet of Foot", 1), blankPower("Clinging", 1), blankPower("Super Swimming", 2)];
    const evaluation = evaluateCharacter(character, rules, COREBOOK_PRESET);
    expect(evaluation.movement.run).toBe(8);
    expect(evaluation.movement.jump).toBe(5);
    expect(evaluation.movement.climb).toBe(8);
    expect(evaluation.movement.swim).toBe(6);
  });
});
