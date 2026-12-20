export type StatName = "Brawn" | "Agility" | "Mind";

export type PowerCost = {
  type: string;
  points?: number;
  points_per_level?: number;
  flat?: number;
  by_level?: Record<string, number>;
  base_points?: number;
};

export type PowerDef = {
  name: string;
  category: string;
  levels: string;
  cost: PowerCost;
  summary: string;
  descriptors: string[];
  source: string;
  notes?: string;
  styles?: Record<string, string>;
  stylesPerLevel?: Record<string, number>;
};

export type ModifierCost = {
  kind?: string;
  points?: number | string;
  plus?: string;
  points_by_size?: Record<string, number>;
  points_by_duration?: Record<string, number>;
};

export type ModifierDef = {
  name: string;
  type: string;
  summary: string;
  source: string;
  cost: ModifierCost;
  notes?: string;
  appliesTo?: string;
};

export type TraitDef = {
  name: string;
  summary: string;
  source: string;
  cost: number;
  hits?: number;
  notes?: string;
  /** Explicit limited-use tag from the rules file, e.g. once_per_issue. */
  limitedUse?: string;
};

export type WeaknessDef = {
  name: string;
  refund: number;
  summary: string;
  source: string;
};

export type PowerLevelDef = {
  name: string;
  characterPoints: number;
  openEnded: boolean;
  recommendedStats: string;
  recommendedPowers: string;
};

export type StatDef = {
  name: StatName;
  costPerPoint: number;
  min: number;
  max: number;
  summary: string;
};

export type SkillCatalog = {
  mental: { stat: "Mind"; skills: Record<string, string[]> };
  physical: { stat: "Agility"; skills: Record<string, string[]> };
};

export type SampleSkill = {
  skill: string;
  slots: number;
  specialties: string[];
};

export type SamplePower = {
  name: string;
  level: number;
  base_cost: number;
  cost: number;
  note?: string;
  stat?: StatName;
  styles?: string[];
  enhancements: { name: string; cost: number; size?: string }[];
  limitations: { name: string; reduction: number }[];
};

export type DerivedStats = {
  priority: number;
  defence: number;
  mental_defence: number;
  soak: number;
  hits: number;
};

export type MovementStats = {
  lift: string;
  run: number;
  jump: number;
  climb: number;
  swim: number;
  fly: number;
};

export type SampleCharacter = {
  name: string;
  concept: string;
  power_level: string;
  campaign_points: number;
  stats: Record<StatName, number>;
  powers: SamplePower[];
  weaknesses: { name: string; refund: number; source_detail?: string }[];
  skills: { mental: SampleSkill[]; physical: SampleSkill[] };
  advantages: string[];
  disadvantages: string[];
  expected: {
    stat_points: number;
    power_points: number;
    weakness_refund: number;
    total_points: number;
    hero_points: number;
    setbacks: number;
    advantages_count: number;
    disadvantages_count: number;
    derived_base: DerivedStats;
    derived_with_powers: DerivedStats;
    movement: MovementStats;
  };
};

export type Ruleset = {
  meta: { title: string; generated: string };
  powerLevels: PowerLevelDef[];
  stats: StatDef[];
  zeroStatRule: string;
  liftByBrawn: Record<number, number>;
  powers: PowerDef[];
  powerByName: Map<string, PowerDef>;
  limitations: ModifierDef[];
  limitationByName: Map<string, ModifierDef>;
  enhancements: ModifierDef[];
  enhancementByName: Map<string, ModifierDef>;
  advantages: TraitDef[];
  advantageByName: Map<string, TraitDef>;
  disadvantages: TraitDef[];
  disadvantageByName: Map<string, TraitDef>;
  weaknesses: WeaknessDef[];
  weaknessByName: Map<string, WeaknessDef>;
  skills: SkillCatalog;
  samples: SampleCharacter[];
  bookMinimumPowerCost: number;
  bookLinkedNestedPowersFree: boolean;
  validationRules: { id: string; rule: string }[];
};
