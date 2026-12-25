export type CampaignId = "catalyst" | "nexara";
export type CampaignSetting = CampaignId | "general";
export type OnboardingTier = 15 | 30 | 60;
export type PowerSourceId = "awakened" | "accident" | "training" | "gear" | "magic" | "artifact" | "heritage";
export type LifeOffClockId =
  | "c_merit"
  | "c_street"
  | "c_science"
  | "c_public"
  | "c_outsider"
  | "n_spire"
  | "n_grid"
  | "n_depths"
  | "n_rebel";
export type EdgeId =
  | "contacts"
  | "luck"
  | "grit"
  | "charm"
  | "famous"
  | "memory"
  | "quick"
  | "stunts"
  | "clearance"
  | "inventor"
  | "mentor"
  | "leader";
export type ComplicationId =
  | "archenemy"
  | "duty"
  | "secret"
  | "public"
  | "outsider"
  | "ward"
  | "relationship"
  | "stigma"
  | "onrun"
  | "young"
  | "destitute"
  | "normal";
export type InstinctId = "bruiser" | "speed" | "brains" | "balanced";
export type OffenseId = "melee" | "ranged" | "control" | "tricks";
export type DefenseId = "armor" | "barrier" | "evasion" | "regen";
export type MovementId = "flight" | "speed" | "teleport" | "jump" | "grounded";
export type ComplexityId = "streamlined" | "toolbox";
export type VariantId = "primary" | "simpler" | "alternate";
export type Hs4Status = "completed" | "skipped" | "not_offered";

export type WeaknessAnswer = {
  name: string;
  source: string;
};

export type OnboardingAnswers = {
  campaign: CampaignId;
  tier: OnboardingTier;
  powerSource: PowerSourceId;
  lifeOffClock: LifeOffClockId;
  hs4Status: Hs4Status;
  edges: EdgeId[];
  complications: ComplicationId[];
  weakness: WeaknessAnswer | null;
  instinct: InstinctId;
  offense: OffenseId;
  defense: DefenseId;
  movement: MovementId;
  complexity: ComplexityId;
};

export type OnboardingIdentity = {
  name: string;
  realName: string;
  playerName: string;
  mentalMalfunction: string;
  description: string;
};

export type GmFlag = {
  code: string;
  message: string;
};

export type OnboardingMeta = {
  campaign: CampaignId;
  tier: OnboardingTier;
  answers: OnboardingAnswers;
  hs4Status: Hs4Status;
  chosenVariant: VariantId;
  gmSummary: string;
  flags: GmFlag[];
  generatedAt: string;
  answersChangedAfterLoad?: boolean;
  editedAfterFill?: boolean;
};

export type SkillTemplate = {
  skill: string;
  specialty: string;
};

export type LifeOption = {
  id: LifeOffClockId;
  label: string;
  hook: string;
  mental: SkillTemplate[];
  physical: SkillTemplate[];
};

export type TierConfig = {
  statsCP: number;
  statsCPRange: [number, number];
  heroPointTarget: [number, number];
  powerLevelCap: number;
  powerCount: { streamlined: [number, number]; toolbox: [number, number] };
  traitPairs: [number, number];
};
