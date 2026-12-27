import { describe, expect, it } from "vitest";
import { blankPower, createCharacter } from "../model/character";
import { rules } from "../rules/load";
import { evaluateCharacter, skillPointBudgetMessage } from "../engine/evaluate";
import { TABLE_DEFAULTS } from "../engine/house";
import { fallbackAnchors, issueJump } from "./issueJump";

describe("skill-slot warning wording", () => {
  it("names mental skill points and keeps the used and allowed numbers", () => {
    expect(skillPointBudgetMessage("mental", 3, 2)).toBe("Too many mental skill points: 3 used, but Mind allows 2.");
    expect(skillPointBudgetMessage("mental", 0, 5)).toBe("Too few mental skill points: 0 used, but Mind allows 5.");
  });

  it("names physical skill points the same way", () => {
    expect(skillPointBudgetMessage("physical", 4, 1)).toBe(
      "Too many physical skill points: 4 used, but Agility allows 1.",
    );
    expect(skillPointBudgetMessage("physical", 0, 2)).toBe(
      "Too few physical skill points: 0 used, but Agility allows 2.",
    );
  });

  it("puts the reworded mental warning on a Mind 2 build with 3 mental skill points", () => {
    const character = createCharacter(rules);
    character.name = "Harbor Light";
    character.stats = { Brawn: 1, Agility: 1, Mind: 2 };
    character.skills.mental = [{ skill: "Science", slots: 3, specialties: ["Chemistry"] }];
    character.skills.physical = [{ skill: "Athletics", slots: 1, specialties: ["Running"] }];
    const evaluation = evaluateCharacter(character, rules, TABLE_DEFAULTS);
    const mental = evaluation.issues.find((item) => item.path === "skills.mental");
    expect(mental?.message).toBe("Too many mental skill points: 3 used, but Mind allows 2.");
    expect(evaluation.issues.some((item) => /Mental slots used/.test(item.message))).toBe(false);
  });

  it("names skill points when Skillful shares the budget", () => {
    const character = createCharacter(rules);
    character.name = "Harbor Light";
    character.stats = { Brawn: 1, Agility: 1, Mind: 2 };
    const skillful = blankPower("Skillful", 1);
    character.powers = [skillful];
    character.skills.mental = [{ skill: "Science", slots: 1, specialties: ["Chemistry"] }];
    const evaluation = evaluateCharacter(character, rules, TABLE_DEFAULTS);
    const budget = evaluation.issues.find((item) => item.code === "skill-slots" && item.path === "skills");
    expect(budget?.message).toMatch(/skill points: \d+ used, and this build has \d+\./);
    expect(budget?.message).not.toMatch(/slots/i);
  });
});

describe("warning-to-target mapping", () => {
  it("sends each common check to the builder control that can fix it", () => {
    expect(issueJump({ path: "concept.name" })).toEqual({ step: "concept", anchor: "concept-name" });
    expect(issueJump({ path: "concept" })).toEqual({ step: "concept", anchor: "concept-campaign" });
    expect(issueJump({ path: "stats.Mind" })).toEqual({ step: "stats", anchor: "stat-Mind" });
    expect(issueJump({ path: "stats" })).toEqual({ step: "stats", anchor: "stats" });
    expect(issueJump({ path: "powers.abc" })).toEqual({ step: "powers", anchor: "power-abc" });
    expect(issueJump({ path: "powers" })).toEqual({ step: "powers", anchor: "powers" });
    expect(issueJump({ path: "advantages" })).toEqual({ step: "advantages", anchor: "advantages" });
    expect(issueJump({ path: "advantages.xyz" })).toEqual({ step: "advantages", anchor: "advantages" });
    expect(issueJump({ path: "disadvantages.xyz" })).toEqual({ step: "disadvantages", anchor: "disadvantages" });
    expect(issueJump({ path: "weaknesses.w1" })).toEqual({ step: "weaknesses", anchor: "weakness-w1" });
    expect(issueJump({ path: "weaknesses" })).toEqual({ step: "weaknesses", anchor: "weaknesses" });
    expect(issueJump({ path: "skills.mental" })).toEqual({ step: "skills", anchor: "skills-mental" });
    expect(issueJump({ path: "skills.physical" })).toEqual({ step: "skills", anchor: "skills-physical" });
    expect(issueJump({ path: "skills.mental.Science" })).toEqual({ step: "skills", anchor: "skill-mental-Science" });
    expect(issueJump({ path: "skills" })).toEqual({ step: "skills", anchor: "skills" });
  });

  it("leaves a warning with no path unmapped", () => {
    expect(issueJump({ path: "" })).toBeNull();
    expect(issueJump({ path: "table-notes" })).toBeNull();
  });

  it("falls back from a missing skill card to the mental skills section", () => {
    expect(fallbackAnchors("skill-mental-Science")).toEqual(["skill-mental-Science", "skills-mental", "skills"]);
  });

  it("maps live evaluation paths from a broken build", () => {
    const character = createCharacter(rules);
    character.name = "";
    character.stats = { Brawn: 9, Agility: 1, Mind: 2 };
    character.campaignPoints = -1;
    const power = blankPower("Heightened", 1);
    character.powers = [power];
    character.advantages = [{ id: "adv-1", name: "Resources", note: "" }];
    character.weaknesses = [
      { id: "weak-1", name: "Vulnerability", sourceDetail: "" },
      { id: "weak-2", name: "Vulnerability", sourceDetail: "fire" },
    ];
    character.skills.mental = [{ skill: "Science", slots: 3, specialties: ["Chemistry"] }];
    const evaluation = evaluateCharacter(character, rules, TABLE_DEFAULTS);
    expect(evaluation.issues.length).toBeGreaterThan(0);
    for (const item of evaluation.issues) {
      expect(issueJump(item), `${item.code} ${item.path}`).not.toBeNull();
    }
    expect(issueJump(evaluation.issues.find((item) => item.code === "empty-name")!)).toEqual({
      step: "concept",
      anchor: "concept-name",
    });
    expect(issueJump(evaluation.issues.find((item) => item.code === "stat-range")!)).toEqual({
      step: "stats",
      anchor: "stat-Brawn",
    });
    expect(issueJump(evaluation.issues.find((item) => item.path === "skills.mental")!)).toEqual({
      step: "skills",
      anchor: "skills-mental",
    });
  });
});
