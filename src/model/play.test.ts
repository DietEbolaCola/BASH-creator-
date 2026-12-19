import { describe, expect, it } from "vitest";
import { blankPower, createCharacter } from "./character";
import { rules } from "../rules/load";
import {
  currentHitsOf,
  heroDiceOf,
  maxHitsOf,
  portraitSrc,
  suggestedBarrier,
  suggestedBarrierMax,
} from "./play";

describe("play-state defaults", () => {
  it("defaults Hits to the derived maximum and Hero Dice to the starting count", () => {
    const character = createCharacter(rules);
    expect(maxHitsOf(character, 80)).toBe(80);
    expect(currentHitsOf(character, 80)).toBe(80);
    expect(heroDiceOf(character, 2)).toBe(2);
    character.maxHits = 120;
    character.currentHits = 45;
    character.heroDice = 1;
    expect(maxHitsOf(character, 100)).toBe(120);
    expect(currentHitsOf(character, 100)).toBe(45);
    expect(heroDiceOf(character, 4)).toBe(1);
  });

  it("suggests Barrier Hits from Force Field and keeps portrait URLs", () => {
    const character = createCharacter(rules);
    character.stats.Mind = 4;
    const field = blankPower("Force Field", 2);
    character.powers = [field];
    expect(suggestedBarrierMax(character)).toBe(100);
    expect(suggestedBarrier(character)).toMatchObject({ enabled: true, current: 100, max: 100, label: "Force Field" });
    character.portraitUrl = "https://cdn.example.com/hero.png";
    expect(portraitSrc(character)).toBe("https://cdn.example.com/hero.png");
  });
});
