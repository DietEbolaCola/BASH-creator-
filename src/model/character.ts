import { defaultLevel } from "../rules/levels";
import type { Ruleset, StatName } from "../rules/types";

export type EnhancementPick = {
  name: string;
  size?: string;
  duration?: string;
  extraTargets?: number;
  /** Custom enhancement, 1–5. */
  points?: number;
  note?: string;
};

export type LimitationPick = {
  name: string;
  /** Custom limitation, 1 or 2. */
  reduction?: number;
  note?: string;
};

export type NestMode = "linked" | "multi-same" | "multi-different" | "multi-suite";

export type PowerInstance = {
  id: string;
  name: string;
  level: number;
  note: string;
  stat: StatName | "";
  styles: string[];
  toHit: number | null;
  damage: number | null;
  enhancements: EnhancementPick[];
  limitations: LimitationPick[];
  nested: { mode: NestMode; power: PowerInstance } | null;
  sharesLimitationWith: string | null;
  /** True when this power comes from a detachable gadget. Nexara suits and wearables leave this unset. */
  detachableGadget?: boolean;
};

export type SkillPick = {
  skill: string;
  slots: number;
  specialties: string[];
};

/** Campaign gear. Artifacts never spend Character Points. */
export type Artifact = {
  id: string;
  name: string;
  equipped: boolean;
  bonusDiceCount: number;
  bonusDiceExplode: boolean;
  diceMod: number;
  multiplierMod: number;
  resultMod: number;
  notes: string;
};

/** Live barrier Hits. Missing on older saves. */
export type BarrierState = {
  enabled: boolean;
  current: number;
  max: number;
  label?: string;
  /** When true, incoming damage drains Barrier before Health. Default true. */
  absorbFirst?: boolean;
};

export type ConditionMode = "add" | "set";

export type DerivedConditionTarget = "priority" | "defence" | "mental_defence" | "soak" | "hits";

export type RollConditionTarget = "diceMod" | "multiplierMod" | "resultMod";

export type StatConditionEffect = {
  kind: "stat";
  target: StatName;
  mode: ConditionMode;
  value: number;
};

export type DerivedConditionEffect = {
  kind: "derived";
  target: DerivedConditionTarget;
  mode: ConditionMode;
  value: number;
};

export type PowerConditionEffect = {
  kind: "power";
  powerId: string;
  mode: "add" | "set" | "unavailable";
  value?: number;
};

export type RollConditionEffect = {
  kind: "roll";
  target: RollConditionTarget;
  value: number;
};

export type ConditionEffect =
  | StatConditionEffect
  | DerivedConditionEffect
  | PowerConditionEffect
  | RollConditionEffect;

/** Play-state switch. Does not change point cost or validation. */
export type ConditionToggle = {
  id: string;
  name: string;
  active: boolean;
  notes?: string;
  effects: ConditionEffect[];
  /** Toggles that share a non-empty group are mutually exclusive. */
  group?: string;
  /** Optional link to one of the character's powers. */
  powerId?: string;
};

export type CampaignSetting = "catalyst" | "nexara" | "general";

export type Character = {
  id: string;
  formatVersion: 1;
  name: string;
  concept: string;
  identity: string;
  mentalMalfunction: string;
  notes: string;
  /** Campaign tag. Nexara keeps Occultism hidden on later edits. Missing on older saves. */
  campaignSetting?: CampaignSetting;
  /** Questionnaire record and GM Summary. Missing on older saves. */
  onboardingMeta?: import("../onboarding/types").OnboardingMeta;
  /** Portrait URL from an import. Kept in sync with portraitUrl when a portrait is set. */
  imageUrl: string;
  /** Display portrait: a remote image URL or a compressed data URL. */
  portraitUrl?: string;
  /** Wiki page URL the player pasted, if the portrait came from a wiki. */
  portraitSourceUrl?: string;
  powerLevelName: string;
  campaignPoints: number;
  stats: Record<StatName, number>;
  /** Present when the Normal disadvantage needs a civilian stat line. */
  normalStats: Record<StatName, number> | null;
  powers: PowerInstance[];
  weaknesses: { id: string; name: string; sourceDetail: string }[];
  advantages: { id: string; name: string; note: string; used?: boolean }[];
  disadvantages: { id: string; name: string; note: string }[];
  skills: { mental: SkillPick[]; physical: SkillPick[] };
  /** Missing on older saves. Treat as []. Kept in sync with artifact items in equipment. */
  artifacts?: Artifact[];
  /** Campaign inventory. Missing on older saves; migrate from artifacts. */
  equipment?: import("./equipment").InventoryItem[];
  /** Live Hits. Missing values default to maxHits. */
  currentHits?: number;
  /** Maximum Hits. Missing values default to the derived Hits (usually 100). */
  maxHits?: number;
  barrier?: BarrierState;
  /** Remaining Hero Dice this session. Missing values use the starting count from leftover points. */
  heroDice?: number;
  /** Play-state condition toggles. Missing on older saves. Treat as []. */
  conditions?: ConditionToggle[];
  /** Pinned power and skill shortcut IDs. Missing on older saves. Treat as []. */
  shortcutIds?: string[];
  createdAt: string;
  updatedAt: string;
};

export const STEPS = [
  { id: "concept", label: "Concept" },
  { id: "stats", label: "Stats" },
  { id: "powers", label: "Powers" },
  { id: "advantages", label: "Advantages" },
  { id: "disadvantages", label: "Disadvantages" },
  { id: "weaknesses", label: "Weaknesses" },
  { id: "skills", label: "Skills" },
  { id: "equipment", label: "Equipment" },
  { id: "review", label: "Review" },
] as const;

export type StepId = (typeof STEPS)[number]["id"];

export function uid(): string {
  return crypto.randomUUID();
}

export function now(): string {
  return new Date().toISOString();
}

export function blankArtifact(name = ""): Artifact {
  return {
    id: uid(),
    name,
    equipped: true,
    bonusDiceCount: 0,
    bonusDiceExplode: true,
    diceMod: 0,
    multiplierMod: 0,
    resultMod: 0,
    notes: "",
  };
}

export function artifactsOf(character: Character): Artifact[] {
  if (character.equipment) {
    return character.equipment
      .filter((item) => item.kind === "artifact")
      .map((item) => {
        const effects = item.effects.length ? item.effects : [];
        const all = effects.filter((effect) => effect.targets.length === 0 || effect.targets.includes("all"));
        const source = all.length ? all : effects;
        return {
          id: item.id,
          name: item.name,
          equipped: item.equipped,
          bonusDiceCount: source.reduce((sum, effect) => sum + effect.bonusDiceCount, 0),
          bonusDiceExplode: source.some((effect) => effect.bonusDiceExplode),
          diceMod: source.reduce((sum, effect) => sum + effect.diceMod, 0),
          multiplierMod: source.reduce((sum, effect) => sum + effect.multiplierMod, 0),
          resultMod: source.reduce((sum, effect) => sum + effect.resultMod, 0),
          notes: item.notes,
        };
      });
  }
  return character.artifacts ?? [];
}

export function blankPower(name: string, level: number): PowerInstance {
  return {
    id: uid(),
    name,
    level,
    note: "",
    stat: "",
    styles: [],
    toHit: null,
    damage: null,
    enhancements: [],
    limitations: [],
    nested: null,
    sharesLimitationWith: null,
  };
}

export function createCharacter(rules: Ruleset): Character {
  const level = rules.powerLevels.find((row) => row.name === "Street Level") ?? rules.powerLevels[0];
  const stamp = now();
  return {
    id: uid(),
    formatVersion: 1,
    name: "",
    concept: "",
    identity: "",
    mentalMalfunction: "",
    notes: "",
    imageUrl: "",
    portraitUrl: "",
    powerLevelName: level?.name ?? "Street Level",
    campaignPoints: level?.characterPoints ?? 25,
    stats: { Brawn: 0, Agility: 0, Mind: 0 },
    normalStats: null,
    powers: [],
    weaknesses: [],
    advantages: [],
    disadvantages: [],
    skills: { mental: [], physical: [] },
    artifacts: [],
    equipment: [],
    conditions: [],
    createdAt: stamp,
    updatedAt: stamp,
  };
}

export function touch(character: Character): Character {
  return { ...character, updatedAt: now() };
}

export function startingLevel(rules: Ruleset, powerName: string): number {
  const def = rules.powerByName.get(powerName);
  return def ? defaultLevel(def.levels) : 1;
}

export const STAT_NAMES: StatName[] = ["Brawn", "Agility", "Mind"];

export function needsStatChoice(name: string): boolean {
  return name === "Heightened" || name === "Boost" || name === "Weaken";
}

export function slug(value: string): string {
  const cleaned = value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  return cleaned || "character";
}
