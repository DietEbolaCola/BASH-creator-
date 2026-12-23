import { describe, expect, it } from "vitest";
import { sheetRollTargets } from "../engine/abilities";
import { applyConditions } from "../engine/conditions";
import { evaluateCharacter } from "../engine/evaluate";
import { TABLE_DEFAULTS } from "../engine/house";
import { rollAbility, scoreRoll, sequenceRng } from "../engine/roll";
import { coerceCharacter } from "../import/coerce";
import { importDocument, toCharacterFile } from "../import/pipeline";
import { COREBOOK_PRESET } from "../engine/house";
import { rules } from "../rules/load";
import { blankArtifact, createCharacter } from "./character";
import {
  artifactToItem,
  blankInventoryItem,
  defaultActiveGearIds,
  equipmentOf,
  gearModsForRoll,
  withEquipment,
} from "./equipment";

function hero() {
  const character = createCharacter(rules);
  character.name = "Practice Hero";
  character.stats = { Brawn: 3, Agility: 3, Mind: 4 };
  return character;
}

describe("equipment inventory", () => {
  it("migrates old artifacts into equipment and keeps their settings", () => {
    const legacy = coerceCharacter({
      name: "Older save",
      stats: { Brawn: 2, Agility: 2, Mind: 2 },
      artifacts: [
        {
          id: "starblade",
          name: "Starblade",
          equipped: false,
          bonusDiceCount: 2,
          bonusDiceExplode: false,
          diceMod: 1,
          multiplierMod: 2,
          resultMod: 3,
          notes: "Practice relic used only in tests.",
        },
      ],
    });
    expect(legacy?.equipment).toHaveLength(1);
    expect(legacy?.equipment?.[0]).toMatchObject({
      id: "starblade",
      name: "Starblade",
      kind: "artifact",
      equipped: false,
      notes: "Practice relic used only in tests.",
    });
    expect(legacy?.equipment?.[0]?.effects[0]).toMatchObject({
      targets: ["all"],
      bonusDiceCount: 2,
      bonusDiceExplode: false,
      diceMod: 1,
      multiplierMod: 2,
      resultMod: 3,
    });
    expect(legacy?.artifacts?.[0]).toMatchObject({
      id: "starblade",
      equipped: false,
      bonusDiceCount: 2,
      multiplierMod: 2,
    });
  });

  it("only applies equipped gear by default, and can turn it off for one roll", () => {
    const helm = blankInventoryItem("gear", "Practice Helm");
    helm.id = "helm";
    helm.effects[0]!.targets = ["combat-mental", "combat-mind-soak"];
    helm.effects[0]!.multiplierMod = 2;
    const packed = blankInventoryItem("gear", "Practice Cloak");
    packed.id = "cloak";
    packed.equipped = false;
    packed.effects[0]!.resultMod = 4;
    expect(defaultActiveGearIds([helm, packed], "combat-mental")).toEqual(["helm"]);
    expect(defaultActiveGearIds([helm, packed], "stat-Brawn")).toEqual([]);

    const character = withEquipment(hero(), [helm, packed]);
    const evaluation = evaluateCharacter(character, rules, TABLE_DEFAULTS);
    expect(evaluation.totals.total).toBe(evaluateCharacter(hero(), rules, TABLE_DEFAULTS).totals.total);

    const on = rollAbility(
      {
        label: "Mental Defence",
        multiplier: 4,
        artifacts: equipmentOf(character),
        activeArtifactIds: ["helm"],
        diceMod: 0,
        multiplierMod: 0,
        resultMod: 0,
        rollId: "combat-mental",
      },
      sequenceRng([2, 3]),
    );
    expect(on.appliedMultiplier).toBe(6);
    expect(on.total).toBe(30);

    const off = scoreRoll(
      {
        label: "Mental Defence",
        multiplier: 4,
        artifacts: equipmentOf(character),
        activeArtifactIds: [],
        diceMod: 0,
        multiplierMod: 0,
        resultMod: 0,
        rollId: "combat-mental",
      },
      on.groups,
    );
    expect(off.appliedMultiplier).toBe(4);
    expect(off.total).toBe(20);
  });

  it("applies a targeted gear effect only to Mind Defence and Mind Soak", () => {
    const helm = blankInventoryItem("gear", "Practice Helm");
    helm.id = "helm";
    helm.effects[0]!.targets = ["combat-mental", "combat-mind-soak"];
    helm.effects[0]!.multiplierMod = 2;
    const character = withEquipment(hero(), [helm]);
    const evaluation = evaluateCharacter(character, rules, TABLE_DEFAULTS);
    const play = applyConditions(character, evaluation, rules);
    const targets = sheetRollTargets(character, evaluation, play);
    expect(targets.combat.find((item) => item.id === "combat-mind-soak")?.multiplier).toBe(4);
    expect(targets.combat.find((item) => item.id === "combat-mental")?.multiplier).toBe(4);

    const mental = gearModsForRoll(equipmentOf(character), ["helm"], "combat-mental");
    const mindSoak = gearModsForRoll(equipmentOf(character), ["helm"], "combat-mind-soak");
    const soak = gearModsForRoll(equipmentOf(character), ["helm"], "combat-soak");
    const brawn = gearModsForRoll(equipmentOf(character), ["helm"], "stat-Brawn");
    expect(mental.multiplierMod).toBe(2);
    expect(mindSoak.multiplierMod).toBe(2);
    expect(soak.multiplierMod).toBe(0);
    expect(brawn.multiplierMod).toBe(0);

    const soakRoll = rollAbility(
      {
        label: "Soak",
        multiplier: 3,
        artifacts: equipmentOf(character),
        activeArtifactIds: ["helm"],
        diceMod: 0,
        multiplierMod: 0,
        resultMod: 0,
        rollId: "combat-soak",
      },
      sequenceRng([2, 3]),
    );
    expect(soakRoll.appliedMultiplier).toBe(3);
    expect(soakRoll.total).toBe(15);
  });

  it("round-trips equipment in JSON and still reads a migrated artifact file", () => {
    const character = hero();
    const blade = artifactToItem(blankArtifact("Starblade"));
    blade.id = "starblade";
    blade.effects[0]!.bonusDiceCount = 1;
    const helm = blankInventoryItem("gear", "Practice Helm");
    helm.effects[0]!.targets = ["combat-mental", "combat-mind-soak"];
    helm.effects[0]!.multiplierMod = 1;
    character.equipment = [blade, helm];
    character.artifacts = [blankArtifact("Starblade")];
    const file = toCharacterFile(character, COREBOOK_PRESET);
    const restored = importDocument(JSON.parse(JSON.stringify(file)), rules);
    expect(restored.character.equipment?.map((item) => item.kind)).toEqual(["artifact", "gear"]);
    expect(restored.character.equipment?.[1]?.effects[0]?.targets).toEqual(["combat-mental", "combat-mind-soak"]);
  });
});
