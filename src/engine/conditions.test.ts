import { describe, expect, it } from "vitest";
import { sheetRollTargets } from "./abilities";
import { applyConditions, playMaxHits } from "./conditions";
import { evaluateCharacter } from "./evaluate";
import { COREBOOK_PRESET, TABLE_DEFAULTS } from "./house";
import { scoreRoll, sequenceRng, rollAbility } from "./roll";
import {
  blankCondition,
  clearAllConditions,
  setConditionActive,
  suggestBoostToggle,
  toggleCondition,
  unlinkedBoostPowers,
} from "../model/conditions";
import { blankPower, createCharacter, type Character, type ConditionToggle } from "../model/character";
import { importDocument, toCharacterFile } from "../import/pipeline";
import { coerceCharacter } from "../import/coerce";
import { rules } from "../rules/load";
import { sampleToCharacter } from "../model/sample";

function hero(): Character {
  const character = createCharacter(rules);
  character.name = "Practice Hero";
  character.stats = { Brawn: 3, Agility: 3, Mind: 2 };
  character.skills.physical = [{ skill: "Athletics", slots: 1, specialties: ["Climbing"] }];
  character.skills.mental = [{ skill: "Science", slots: 1, specialties: ["Chemistry"] }];
  return character;
}

function withToggle(character: Character, toggle: ConditionToggle): Character {
  return { ...character, conditions: [...(character.conditions ?? []), toggle] };
}

describe("condition toggles", () => {
  it("adds and sets stats without changing point cost", () => {
    const character = hero();
    const add = blankCondition("Practice boost");
    add.active = true;
    add.effects = [{ kind: "stat", target: "Agility", mode: "add", value: 2 }];
    const set = blankCondition("Focus");
    set.effects = [{ kind: "stat", target: "Mind", mode: "set", value: 5 }];
    const built = withToggle(withToggle(character, add), set);
    const evaluation = evaluateCharacter(built, rules, TABLE_DEFAULTS);
    expect(evaluation.totals.statPoints).toBe(16);
    expect(evaluation.statLines.find((line) => line.name === "Agility")?.rank).toBe(3);

    const play = applyConditions(built, evaluation, rules);
    expect(play.stats.Agility).toBe(5);
    expect(play.stats.Mind).toBe(2);
    expect(play.derived.withPowers.defence).toBe(5);
    expect(play.derived.withPowers.priority).toBe(5);

    const focused = setConditionActive(built, set.id, true);
    const focusedPlay = applyConditions(focused, evaluateCharacter(focused, rules, TABLE_DEFAULTS), rules);
    expect(focusedPlay.stats.Mind).toBe(5);
    expect(focusedPlay.derived.withPowers.mental_defence).toBe(5);
    expect(evaluateCharacter(focused, rules, TABLE_DEFAULTS).totals.total).toBe(evaluation.totals.total);
  });

  it("stacks independent toggles and keeps exclusive groups to one active switch", () => {
    const character = hero();
    const rage = blankCondition("Rage");
    rage.effects = [{ kind: "stat", target: "Brawn", mode: "add", value: 1 }];
    const brace = blankCondition("Brace");
    brace.effects = [{ kind: "derived", target: "soak", mode: "add", value: 2 }];
    const day = blankCondition("Day form");
    day.group = "form";
    day.effects = [{ kind: "stat", target: "Agility", mode: "add", value: 1 }];
    const night = blankCondition("Night form");
    night.group = "form";
    night.effects = [{ kind: "stat", target: "Mind", mode: "add", value: 1 }];
    let next = withToggle(withToggle(withToggle(withToggle(character, rage), brace), day), night);
    next = setConditionActive(next, rage.id, true);
    next = setConditionActive(next, brace.id, true);
    next = setConditionActive(next, day.id, true);
    let play = applyConditions(next, evaluateCharacter(next, rules, TABLE_DEFAULTS), rules);
    expect(play.stats).toEqual({ Brawn: 4, Agility: 4, Mind: 2 });
    expect(play.derived.withPowers.soak).toBe(6);

    next = toggleCondition(next, night.id);
    expect(next.conditions?.find((item) => item.id === day.id)?.active).toBe(false);
    expect(next.conditions?.find((item) => item.id === night.id)?.active).toBe(true);
    play = applyConditions(next, evaluateCharacter(next, rules, TABLE_DEFAULTS), rules);
    expect(play.stats).toEqual({ Brawn: 4, Agility: 3, Mind: 3 });

    next = clearAllConditions(next);
    expect(next.conditions?.every((item) => !item.active)).toBe(true);
  });

  it("recomputes derived stats from adjusted Brawn, Agility, and Mind unless a toggle overrides them", () => {
    const character = hero();
    const armor = blankPower("Armor", 2);
    character.powers = [armor];
    const boost = blankCondition("Boost Agility");
    boost.active = true;
    boost.effects = [{ kind: "stat", target: "Agility", mode: "add", value: 2 }];
    const override = blankCondition("Brace stance");
    override.active = true;
    override.effects = [{ kind: "derived", target: "defence", mode: "set", value: 9 }];
    const built = withToggle(withToggle(character, boost), override);
    const evaluation = evaluateCharacter(built, rules, TABLE_DEFAULTS);
    expect(evaluation.derived.withPowers.defence).toBe(3);
    expect(evaluation.derived.withPowers.soak).toBe(5);
    const play = applyConditions(built, evaluation, rules);
    expect(play.stats.Agility).toBe(5);
    expect(play.derived.withPowers.defence).toBe(9);
    expect(play.derived.withPowers.priority).toBe(5);
    expect(play.derived.withPowers.soak).toBe(5);
    expect(play.movement.run).toBe(15);
    expect(play.skillLines.find((skill) => skill.skill === "Athletics")?.multiplier).toBe(5);
  });

  it("lets the Roll Calculator use adjusted stats and condition roll modifiers", () => {
    const character = hero();
    const toggle = blankCondition("Battle hymn");
    toggle.active = true;
    toggle.effects = [
      { kind: "stat", target: "Brawn", mode: "add", value: 1 },
      { kind: "roll", target: "diceMod", value: 1 },
      { kind: "roll", target: "multiplierMod", value: 1 },
      { kind: "roll", target: "resultMod", value: 2 },
    ];
    const built = withToggle(character, toggle);
    const evaluation = evaluateCharacter(built, rules, TABLE_DEFAULTS);
    const play = applyConditions(built, evaluation, rules);
    const targets = sheetRollTargets(built, evaluation, play);
    const brawn = targets.stats.find((item) => item.id === "stat-Brawn");
    expect(brawn?.multiplier).toBe(4);
    const melee = targets.combat.find((item) => item.id === "combat-melee");
    expect(melee?.multiplier).toBe(4);
    const rolled = rollAbility(
      {
        label: "Brawn",
        multiplier: brawn!.multiplier,
        artifacts: [],
        activeArtifactIds: [],
        diceMod: play.rollMods.diceMod,
        multiplierMod: play.rollMods.multiplierMod,
        resultMod: play.rollMods.resultMod,
      },
      sequenceRng([3, 4]),
    );
    expect(rolled.diceSum).toBe(8);
    expect(rolled.appliedMultiplier).toBe(5);
    expect(rolled.total).toBe(42);
    const rescored = scoreRoll(
      {
        label: "Brawn",
        multiplier: 4,
        artifacts: [],
        activeArtifactIds: [],
        diceMod: 1,
        multiplierMod: 1,
        resultMod: 2,
      },
      rolled.groups,
    );
    expect(rescored.total).toBe(42);
  });

  it("pre-fills a Boost toggle and leaves it off", () => {
    const character = hero();
    const boost = blankPower("Boost", 2);
    boost.stat = "Agility";
    boost.note = "while the practice visor is down";
    character.powers = [boost];
    expect(unlinkedBoostPowers(character)).toHaveLength(1);
    const suggestion = suggestBoostToggle(boost);
    expect(suggestion.active).toBe(false);
    expect(suggestion.powerId).toBe(boost.id);
    expect(suggestion.effects).toEqual([{ kind: "stat", target: "Agility", mode: "add", value: 2 }]);
    const withSuggestion = { ...character, conditions: [suggestion] };
    expect(unlinkedBoostPowers(withSuggestion)).toHaveLength(0);
    const evaluation = evaluateCharacter(withSuggestion, rules, TABLE_DEFAULTS);
    expect(evaluation.statLines.find((line) => line.name === "Agility")?.rank).toBe(3);
    const idle = applyConditions(withSuggestion, evaluation, rules);
    expect(idle.stats.Agility).toBe(3);
    const on = applyConditions(setConditionActive(withSuggestion, suggestion.id, true), evaluation, rules);
    expect(on.stats.Agility).toBe(5);
    expect(on.derived.withPowers.defence).toBe(5);
  });

  it("round-trips conditions in JSON and loads older saves without them", () => {
    const original = sampleToCharacter(rules.samples[0]);
    const toggle = blankCondition("Practice form");
    toggle.notes = "while the sample visor is down";
    toggle.group = "form";
    toggle.effects = [
      { kind: "stat", target: "Agility", mode: "add", value: 1 },
      { kind: "derived", target: "hits", mode: "add", value: 10 },
    ];
    original.conditions = [toggle];
    const file = toCharacterFile(original, COREBOOK_PRESET);
    const restored = importDocument(JSON.parse(JSON.stringify(file)), rules);
    expect(restored.character.conditions).toEqual(original.conditions);

    const legacy = toCharacterFile(sampleToCharacter(rules.samples[0]), COREBOOK_PRESET);
    const stripped = JSON.parse(JSON.stringify(legacy)) as { character: { conditions?: unknown } };
    delete stripped.character.conditions;
    const older = importDocument(stripped, rules);
    expect(older.character.conditions).toEqual([]);
    expect(evaluateCharacter(older.character, rules, COREBOOK_PRESET).totals.total).toBe(24);

    const bare = coerceCharacter({
      stats: { Brawn: 2, Agility: 2, Mind: 2 },
      name: "Older save",
    });
    expect(bare?.conditions).toEqual([]);
  });

  it("applies Hits max from a toggle without rewriting the purchased build", () => {
    const character = hero();
    character.maxHits = 100;
    const toggle = blankCondition("Second wind");
    toggle.active = true;
    toggle.effects = [{ kind: "derived", target: "hits", mode: "add", value: 20 }];
    const built = withToggle(character, toggle);
    const evaluation = evaluateCharacter(built, rules, TABLE_DEFAULTS);
    const play = applyConditions(built, evaluation, rules);
    expect(evaluation.derived.withPowers.hits).toBe(100);
    expect(play.derived.withPowers.hits).toBe(120);
    expect(playMaxHits(built, 100, play.derived.withPowers.hits)).toBe(120);
  });
});
