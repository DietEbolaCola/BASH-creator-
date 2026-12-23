import { blankPower, now, uid, type Character, type PowerInstance } from "./character";
import type { SampleCharacter, SamplePower } from "../rules/types";

function fromSamplePower(power: SamplePower): PowerInstance {
  const instance = blankPower(power.name, power.level);
  instance.note = power.note ?? "";
  instance.stat = power.stat ?? "";
  instance.styles = power.styles ? [...power.styles] : [];
  instance.enhancements = power.enhancements.map((enhancement) => ({
    name: enhancement.name,
    size: enhancement.size,
  }));
  instance.limitations = power.limitations.map((limitation) => ({
    name: limitation.name,
  }));
  return instance;
}

/** Build a character record from a sample in the rules file. Ids are fresh. */
export function sampleToCharacter(sample: SampleCharacter): Character {
  const stamp = now();
  return {
    id: uid(),
    formatVersion: 1,
    name: sample.name,
    concept: sample.concept,
    identity: "",
    mentalMalfunction: "",
    notes: "",
    imageUrl: "",
    portraitUrl: "",
    powerLevelName: sample.power_level,
    campaignPoints: sample.campaign_points,
    stats: { ...sample.stats },
    normalStats: null,
    powers: sample.powers.map(fromSamplePower),
    weaknesses: sample.weaknesses.map((weakness) => ({
      id: uid(),
      name: weakness.name,
      sourceDetail: weakness.source_detail ?? "",
    })),
    advantages: sample.advantages.map((name) => ({ id: uid(), name, note: "" })),
    disadvantages: sample.disadvantages.map((name) => ({ id: uid(), name, note: "" })),
    skills: {
      mental: sample.skills.mental.map((skill) => ({ ...skill, specialties: [...skill.specialties] })),
      physical: sample.skills.physical.map((skill) => ({ ...skill, specialties: [...skill.specialties] })),
    },
    artifacts: [],
    equipment: [],
    conditions: [],
    createdAt: stamp,
    updatedAt: stamp,
  };
}
