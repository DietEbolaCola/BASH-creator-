import { describe, expect, it } from "vitest";
import { evaluateCharacter } from "../engine/evaluate";
import { TABLE_DEFAULTS } from "../engine/house";
import { coerceCharacter } from "../import/coerce";
import { rules } from "../rules/load";
import { TIERS } from "./config";
import { ONBOARDING_EXAMPLES, exampleToCharacter } from "./examples";
import { defaultAnswers, generateStarterBuilds, haloAnswers, kestrelAnswers } from "./generate";
import { catalogSkills, shouldApplyGadget, skillAllowed } from "./guardrails";
import { buildGmSummary } from "./gmSummary";
import { validateExample, validateGeneratedCharacter } from "./validate";

describe("onboarding examples", () => {
  it("validates every worked example and tier template from onboarding_examples.json", () => {
    expect(ONBOARDING_EXAMPLES).toHaveLength(9);
    for (const example of ONBOARDING_EXAMPLES) {
      const result = validateExample(example);
      expect(result.errors, example.name).toEqual([]);
      expect(result.ok, example.name).toBe(true);
    }
  });

  it("maps Brass Kestrel and Halo onto the native character model with matching totals", () => {
    const kestrel = exampleToCharacter(ONBOARDING_EXAMPLES[0]);
    const halo = exampleToCharacter(ONBOARDING_EXAMPLES[3]);
    const kestrelEval = evaluateCharacter(kestrel, rules, TABLE_DEFAULTS);
    const haloEval = evaluateCharacter(halo, rules, TABLE_DEFAULTS);
    expect(kestrel.campaignSetting).toBe("catalyst");
    expect(halo.campaignSetting).toBe("nexara");
    expect(kestrelEval.totals.total).toBe(29);
    expect(kestrelEval.totals.heroPoints).toBe(1);
    expect(kestrelEval.powerLines.find((line) => line.name === "Danger Sense")?.cost).toBe(3);
    expect(haloEval.totals.total).toBe(28);
    expect(haloEval.totals.heroPoints).toBe(2);
    expect(halo.powers.some((power) => power.limitations.some((item) => item.name === "Gadget (Easily Taken)"))).toBe(false);
  });
});

describe("onboarding generator", () => {
  it("rebuilds the Brass Kestrel primary, simpler, and toolbox cards", () => {
    const builds = generateStarterBuilds(kestrelAnswers());
    expect(builds).toHaveLength(3);
    const [primary, simpler, toolbox] = builds;
    const primaryEval = evaluateCharacter(primary.character, rules, TABLE_DEFAULTS);
    const simplerEval = evaluateCharacter(simpler.character, rules, TABLE_DEFAULTS);
    const toolboxEval = evaluateCharacter(toolbox.character, rules, TABLE_DEFAULTS);
    expect(primary.character.name).toBe("The Brass Kestrel");
    expect(primaryEval.totals.statPoints).toBe(16);
    expect(primaryEval.totals.powerPoints).toBe(13);
    expect(primaryEval.totals.total).toBe(29);
    expect(primaryEval.totals.heroPoints).toBe(1);
    expect(simplerEval.totals.total).toBe(25);
    expect(simplerEval.totals.heroPoints).toBe(5);
    expect(toolboxEval.totals.total).toBe(28);
    expect(toolbox.character.powers).toHaveLength(6);
    expect(primary.character.powers.some((power) => power.limitations.some((item) => item.name === "Gadget (Easily Taken)"))).toBe(
      true,
    );
  });

  it("rebuilds Halo without Gadget (Easily Taken) on suit powers", () => {
    const builds = generateStarterBuilds(haloAnswers());
    const [primary, simpler, toolbox] = builds;
    const primaryEval = evaluateCharacter(primary.character, rules, TABLE_DEFAULTS);
    expect(primary.character.name).toBe("Halo");
    expect(primary.character.campaignSetting).toBe("nexara");
    expect(primaryEval.totals.total).toBe(28);
    expect(primaryEval.totals.heroPoints).toBe(2);
    expect(evaluateCharacter(simpler.character, rules, TABLE_DEFAULTS).totals.heroPoints).toBe(4);
    expect(toolbox.character.powers.map((power) => power.name)).toEqual(
      expect.arrayContaining(["Special Attack", "Force Field", "Flight", "Illusion", "Mind Shield"]),
    );
    for (const build of builds) {
      expect(build.character.powers.some((power) => power.limitations.some((item) => item.name === "Gadget (Easily Taken)"))).toBe(
        false,
      );
      expect(build.character.skills.mental.some((skill) => skill.skill === "Occultism")).toBe(false);
      expect(
        build.character.powers.some((power) =>
          ["Teleportation (Dimensional)", "Ghost Form (Astral Projection)", "Clairvoyance", "Summoning", "Summoning (Animation)"].includes(
            power.name,
          ),
        ),
      ).toBe(false);
    }
  });

  it("keeps generated Catalyst and Nexara builds legal at 15, 30, and 60 CP", () => {
    for (const campaign of ["catalyst", "nexara"] as const) {
      for (const tier of [15, 30, 60] as const) {
        const answers = defaultAnswers(campaign, tier);
        answers.complexity = tier === 60 ? "toolbox" : "streamlined";
        if (tier === 60) {
          answers.edges = ["mentor", "stunts"];
          answers.complications = ["secret", "duty"];
        }
        const builds = generateStarterBuilds(answers);
        expect(builds.length).toBeGreaterThanOrEqual(2);
        for (const build of builds) {
          const complexity =
            build.variant === "simpler"
              ? "streamlined"
              : build.variant === "alternate"
                ? answers.complexity === "streamlined"
                  ? "toolbox"
                  : "streamlined"
                : answers.complexity;
          const result = validateGeneratedCharacter(build.character, {
            campaign,
            tier,
            complexity,
            simpler: build.variant === "simpler",
          });
          expect(result.errors, `${campaign} ${tier} ${build.variant}: ${result.errors.join("; ")}`).toEqual([]);
          expect(build.character.campaignPoints).toBe(tier);
          expect(TIERS[tier].powerLevelCap).toBe(tier === 15 ? 3 : 5);
          const evaluation = evaluateCharacter(build.character, rules, TABLE_DEFAULTS);
          expect(evaluation.totals.total).toBeLessThanOrEqual(tier);
          expect(evaluation.totals.setbacks).toBe(0);
          if (campaign === "nexara") {
            expect(build.character.skills.mental.some((skill) => skill.skill === "Occultism")).toBe(false);
            expect(
              build.character.powers.some((power) => power.limitations.some((item) => item.name === "Gadget (Easily Taken)")),
            ).toBe(false);
          }
        }
      }
    }
  });

  it("flags Normal with Brawn or Agility above 2 instead of capping heroic stats", () => {
    const answers = defaultAnswers("catalyst", 30);
    answers.powerSource = "training";
    answers.instinct = "bruiser";
    answers.complications = ["normal"];
    answers.edges = ["grit"];
    const [primary] = generateStarterBuilds(answers);
    expect(primary.character.stats.Brawn).toBe(4);
    expect(primary.flags.some((flag) => flag.code === "normal-review")).toBe(true);
    expect(primary.character.normalStats?.Brawn).toBe(2);
  });
});

describe("Nexara guardrails after onboarding", () => {
  it("hides Occultism in Nexara skill catalogs and still allows it in Catalyst", () => {
    expect(skillAllowed("nexara", "Occultism")).toBe(false);
    expect(skillAllowed("catalyst", "Occultism")).toBe(true);
    expect(catalogSkills(rules.skills.mental.skills, "nexara")).not.toContain("Occultism");
    expect(catalogSkills(rules.skills.mental.skills, "catalyst")).toContain("Occultism");
  });

  it("warns when a Nexara character is later edited to include Occultism", () => {
    const character = exampleToCharacter(ONBOARDING_EXAMPLES[3]);
    character.skills.mental = [...character.skills.mental, { skill: "Occultism", slots: 1, specialties: ["Legend"] }];
    const evaluation = evaluateCharacter(character, rules, TABLE_DEFAULTS);
    expect(evaluation.issues.some((issue) => issue.code === "nexara-occultism")).toBe(true);
  });

  it("applies Gadget (Easily Taken) only to detachable gadgets", () => {
    expect(shouldApplyGadget({ campaign: "nexara", powerSource: "gear", detachableGadget: false })).toBe(false);
    expect(shouldApplyGadget({ campaign: "nexara", powerSource: "gear", detachableGadget: true })).toBe(true);
    expect(shouldApplyGadget({ campaign: "catalyst", powerSource: "gear", detachableGadget: true })).toBe(true);
  });

  it("round-trips campaign setting and GM Summary on the saved character", () => {
    const [primary] = generateStarterBuilds(haloAnswers());
    const summary = buildGmSummary({
      character: primary.character,
      answers: haloAnswers(),
      variant: "primary",
      flags: primary.flags,
    });
    primary.character.onboardingMeta = {
      campaign: "nexara",
      tier: 30,
      answers: haloAnswers(),
      hs4Status: "skipped",
      chosenVariant: "primary",
      gmSummary: summary,
      flags: primary.flags,
      generatedAt: "2026-12-25T00:00:00.000Z",
    };
    const restored = coerceCharacter(JSON.parse(JSON.stringify(primary.character)));
    expect(restored?.campaignSetting).toBe("nexara");
    expect(restored?.onboardingMeta?.gmSummary).toContain("HS-4 status: skipped");
    expect(summary).not.toMatch(/Harmony Score|caste modifier|bracket/i);
    expect(summary).not.toMatch(/implant|crytorium|passive-mode/i);
  });
});
