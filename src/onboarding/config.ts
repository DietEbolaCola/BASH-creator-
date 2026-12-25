import type {
  CampaignId,
  ComplicationId,
  DefenseId,
  EdgeId,
  InstinctId,
  LifeOffClockId,
  LifeOption,
  MovementId,
  OffenseId,
  OnboardingTier,
  PowerSourceId,
  TierConfig,
} from "./types";

export const DEFAULT_TIER: OnboardingTier = 30;

export const TIERS: Record<OnboardingTier, TierConfig> = {
  15: {
    statsCP: 8,
    statsCPRange: [8, 10],
    heroPointTarget: [1, 4],
    powerLevelCap: 3,
    powerCount: { streamlined: [1, 2], toolbox: [3, 4] },
    traitPairs: [1, 1],
  },
  30: {
    statsCP: 16,
    statsCPRange: [14, 16],
    heroPointTarget: [1, 3],
    powerLevelCap: 5,
    powerCount: { streamlined: [2, 3], toolbox: [4, 6] },
    traitPairs: [1, 1],
  },
  60: {
    statsCP: 24,
    statsCPRange: [22, 24],
    heroPointTarget: [2, 4],
    powerLevelCap: 5,
    powerCount: { streamlined: [3, 4], toolbox: [5, 8] },
    traitPairs: [1, 2],
  },
};

export const CAMPAIGNS: Record<CampaignId, { label: string; tier: OnboardingTier; blurb: string }> = {
  catalyst: {
    label: "Catalyst",
    tier: DEFAULT_TIER,
    blurb: "1940s–50s Megapolis, Prime Earth",
  },
  nexara: {
    label: "Nexara",
    tier: DEFAULT_TIER,
    blurb: "A futuristic, Harmony-ranked megacity on an Alternate Earth",
  },
};

export const STAT_SPLITS: Record<OnboardingTier, Record<InstinctId, { Brawn: number; Agility: number; Mind: number }>> = {
  15: {
    bruiser: { Brawn: 2, Agility: 1, Mind: 1 },
    speed: { Brawn: 1, Agility: 2, Mind: 1 },
    brains: { Brawn: 1, Agility: 1, Mind: 2 },
    balanced: { Brawn: 2, Agility: 1, Mind: 1 },
  },
  30: {
    bruiser: { Brawn: 4, Agility: 2, Mind: 2 },
    speed: { Brawn: 2, Agility: 4, Mind: 2 },
    brains: { Brawn: 2, Agility: 2, Mind: 4 },
    balanced: { Brawn: 3, Agility: 3, Mind: 2 },
  },
  60: {
    bruiser: { Brawn: 5, Agility: 4, Mind: 3 },
    speed: { Brawn: 3, Agility: 5, Mind: 4 },
    brains: { Brawn: 3, Agility: 4, Mind: 5 },
    balanced: { Brawn: 4, Agility: 4, Mind: 4 },
  },
};

export const POWER_SOURCES: {
  id: PowerSourceId;
  catalyst: string;
  nexara: string;
  campaigns: CampaignId[];
}[] = [
  { id: "awakened", catalyst: "Awakened metahuman: powers that are part of who you are", nexara: "Awakened metahuman: powers that are part of who you are", campaigns: ["catalyst", "nexara"] },
  { id: "accident", catalyst: "Science or lab accident", nexara: "Science or lab accident", campaigns: ["catalyst", "nexara"] },
  { id: "training", catalyst: "Elite training or martial discipline", nexara: "Elite training or martial discipline", campaigns: ["catalyst", "nexara"] },
  { id: "gear", catalyst: "High-tech gadgets", nexara: "High-tech wearables or a nanotech suit", campaigns: ["catalyst", "nexara"] },
  { id: "magic", catalyst: "Magic or ley lines", nexara: "", campaigns: ["catalyst"] },
  { id: "artifact", catalyst: "Ancient artifact or relic", nexara: "", campaigns: ["catalyst"] },
  { id: "heritage", catalyst: "Alien, cosmic, or mythic heritage", nexara: "", campaigns: ["catalyst"] },
];

export const LIFE_OPTIONS: Record<CampaignId, LifeOption[]> = {
  catalyst: [
    {
      id: "c_merit",
      label: "MERIT asset",
      hook: "Works with or for MERIT.",
      mental: [
        { skill: "Investigation", specialty: "Questioning" },
        { skill: "Military", specialty: "Tactics" },
        { skill: "Security", specialty: "Surveillance" },
      ],
      physical: [
        { skill: "Athletics", specialty: "Running" },
        { skill: "Stealth", specialty: "Shadowing" },
      ],
    },
    {
      id: "c_street",
      label: "Megapolis street regular (the Sal's Bar crowd)",
      hook: "Knows the neighborhood and its regulars.",
      mental: [
        { skill: "Streetwise", specialty: "Gather Information" },
        { skill: "Investigation", specialty: "Finding Clues" },
      ],
      physical: [
        { skill: "Athletics", specialty: "Acrobatics" },
        { skill: "Stealth", specialty: "Shadowing" },
        { skill: "Drive", specialty: "Steering" },
      ],
    },
    {
      id: "c_science",
      label: "Scientist or investigator",
      hook: "Solves problems with evidence.",
      mental: [
        { skill: "Science", specialty: "Physics" },
        { skill: "Investigation", specialty: "Analysis" },
        { skill: "Technology", specialty: "Invent" },
      ],
      physical: [
        { skill: "Drive", specialty: "Steering" },
        { skill: "Athletics", specialty: "Climbing" },
      ],
    },
    {
      id: "c_public",
      label: "Public figure or reporter",
      hook: "Known face around Megapolis.",
      mental: [
        { skill: "Investigation", specialty: "Questioning" },
        { skill: "Deception", specialty: "Detect Deception" },
        { skill: "Social Science", specialty: "Law" },
      ],
      physical: [
        { skill: "Perform", specialty: "Acting" },
        { skill: "Drive", specialty: "Steering" },
      ],
    },
    {
      id: "c_outsider",
      label: "Mysterious outsider",
      hook: "New to town, or not from here.",
      mental: [
        { skill: "Streetwise", specialty: "Gut" },
        { skill: "Social Science", specialty: "Geography" },
        { skill: "Humanities", specialty: "Foreign Cultures" },
      ],
      physical: [
        { skill: "Stealth", specialty: "Hiding" },
        { skill: "Athletics", specialty: "Running" },
      ],
    },
  ],
  nexara: [
    {
      id: "n_spire",
      label: "Spire elite or enforcer",
      hook: "Upper-caste authority or security.",
      mental: [
        { skill: "Military", specialty: "Command" },
        { skill: "Commerce", specialty: "Bureaucracy" },
        { skill: "Investigation", specialty: "Questioning" },
      ],
      physical: [
        { skill: "Pilot", specialty: "Control" },
        { skill: "Athletics", specialty: "Acrobatics" },
      ],
    },
    {
      id: "n_grid",
      label: "Grid worker or entertainer",
      hook: "Hab-stack worker or performer.",
      mental: [
        { skill: "Technology", specialty: "Modify" },
        { skill: "Commerce", specialty: "Bargaining" },
        { skill: "Deception", specialty: "Detect Deception" },
      ],
      physical: [
        { skill: "Perform", specialty: "Singing" },
        { skill: "Craftsmanship", specialty: "Metalwork" },
      ],
    },
    {
      id: "n_depths",
      label: "Depths survivor",
      hook: "Gets by in the mines and bunk-hives.",
      mental: [
        { skill: "Streetwise", specialty: "Shortcuts" },
        { skill: "Technology", specialty: "Jury-Rig" },
        { skill: "Medicine", specialty: "First Aid" },
      ],
      physical: [
        { skill: "Athletics", specialty: "Climbing" },
        { skill: "Stealth", specialty: "Hiding" },
      ],
    },
    {
      id: "n_rebel",
      label: "Underground rebel or sympathizer",
      hook: "Quietly works against the system.",
      mental: [
        { skill: "Security", specialty: "Disabling Security Alarms and Cameras" },
        { skill: "Streetwise", specialty: "Gather Information" },
        { skill: "Deception", specialty: "Lying" },
      ],
      physical: [
        { skill: "Stealth", specialty: "Evading Security Cameras and Alarms" },
        { skill: "Escapology", specialty: "Improvising" },
      ],
    },
  ],
};

export const EDGES: { id: EdgeId; label: string; advantage: string }[] = [
  { id: "contacts", label: "People owe me favors around town.", advantage: "Contacts" },
  { id: "luck", label: "Luck tends to break my way.", advantage: "Dumb Luck" },
  { id: "grit", label: "I don't stay down.", advantage: "Never Surrender" },
  { id: "charm", label: "I can charm almost anyone.", advantage: "Appeal" },
  { id: "famous", label: "Everyone knows my name.", advantage: "Celebrity" },
  { id: "memory", label: "I never forget a detail.", advantage: "Photographic Memory" },
  { id: "quick", label: "I react before anyone else.", advantage: "Quick-Thinking" },
  { id: "stunts", label: "I find creative uses for my powers.", advantage: "Versatile" },
  { id: "clearance", label: "I have access to restricted information.", advantage: "Security Clearance" },
  { id: "inventor", label: "I can rebuild my gear in a pinch.", advantage: "Gadgeteer" },
  { id: "mentor", label: "Someone wise looks out for me.", advantage: "Mentor" },
  { id: "leader", label: "Others follow my lead.", advantage: "Leadership" },
];

export const COMPLICATIONS: {
  id: ComplicationId;
  label: string;
  disadvantage: string;
  sources?: PowerSourceId[];
}[] = [
  { id: "archenemy", label: "A powerful enemy wants me destroyed.", disadvantage: "Arch-Enemy" },
  { id: "duty", label: "I answer to an organization.", disadvantage: "Duty" },
  { id: "secret", label: "I carry a secret I must protect.", disadvantage: "Secret" },
  { id: "public", label: "Everyone knows who I am.", disadvantage: "Public ID" },
  { id: "outsider", label: "I don't fully belong in this world.", disadvantage: "Outsider" },
  { id: "ward", label: "Someone I care for depends on me.", disadvantage: "Ward" },
  { id: "relationship", label: "I'm committed to someone who complicates things.", disadvantage: "In a Relationship" },
  { id: "stigma", label: "People judge me for the group I belong to.", disadvantage: "Social Stigma" },
  { id: "onrun", label: "The law or the press is after me.", disadvantage: "On the Run" },
  { id: "young", label: "I'm still a minor.", disadvantage: "Age (Young)" },
  { id: "destitute", label: "I have almost nothing to my name.", disadvantage: "Destitute" },
  {
    id: "normal",
    label: "Without my training or gear, I'm an ordinary person.",
    disadvantage: "Normal",
    sources: ["training", "gear"],
  },
];

export const TRAIT_CONFLICTS: { advantage: string; disadvantage: string }[] = [
  { advantage: "Celebrity", disadvantage: "Destitute" },
  { advantage: "Celebrity", disadvantage: "Secret" },
  { advantage: "Resources", disadvantage: "Destitute" },
  { advantage: "Headquarters", disadvantage: "Destitute" },
  { advantage: "Super Vehicle", disadvantage: "Destitute" },
  { advantage: "Jack of All Trades", disadvantage: "Unskilled" },
  { advantage: "Security Clearance", disadvantage: "On the Run" },
];

export const WEAKNESSES_STANDARD = [
  { name: "Vulnerability", label: "Something normally harmless hurts me.", refund: 2, devastating: false },
  { name: "Damaging Weakness", label: "One kind of attack hurts me double.", refund: 2, devastating: false },
  { name: "Negating Weakness (Exposure)", label: "Being near something shuts my powers down.", refund: 2, devastating: false },
  { name: "Negating Weakness (Deprivation)", label: "Going a day without something shuts my powers down.", refund: 2, devastating: false },
];

export const WEAKNESSES_DEVASTATING = [
  { name: "Devastating Weakness (Damaging)", label: "One kind of attack hurts me triple. (GM approval)", refund: 4, devastating: true },
  { name: "Devastating Weakness (Exposure)", label: "Exposure to something shuts me down and burns me. (GM approval)", refund: 4, devastating: true },
  { name: "Devastating Weakness (Deprivation)", label: "Deprivation shuts me down and burns me. (GM approval)", refund: 4, devastating: true },
];

export const INSTINCTS: { id: InstinctId; label: string }[] = [
  { id: "bruiser", label: "Hit hard and shrug it off." },
  { id: "speed", label: "Move fast and don't get hit." },
  { id: "brains", label: "Outthink and control the fight." },
  { id: "balanced", label: "A bit of everything." },
];

export const OFFENSES: { id: OffenseId; label: string }[] = [
  { id: "melee", label: "Heavy melee or martial arts" },
  { id: "ranged", label: "Ranged blasts or shots" },
  { id: "control", label: "Battlefield or mind control" },
  { id: "tricks", label: "Gadgets, tricks, and tactics" },
];

export const DEFENSES: { id: DefenseId; label: string }[] = [
  { id: "armor", label: "Armor or toughness" },
  { id: "barrier", label: "Barriers or shields" },
  { id: "evasion", label: "Evasion or danger sense" },
  { id: "regen", label: "Regeneration" },
];

export const MOVEMENTS: { id: MovementId; label: string }[] = [
  { id: "flight", label: "Flight" },
  { id: "speed", label: "Super Speed" },
  { id: "teleport", label: "Teleportation" },
  { id: "jump", label: "Jumping or swinging" },
  { id: "grounded", label: "Grounded" },
];

export function lifeOption(campaign: CampaignId, id: LifeOffClockId): LifeOption {
  const found = LIFE_OPTIONS[campaign].find((item) => item.id === id);
  if (!found) throw new Error(`Unknown life option ${id} for ${campaign}`);
  return found;
}

export function sourceLabel(campaign: CampaignId, id: PowerSourceId): string {
  const row = POWER_SOURCES.find((item) => item.id === id);
  if (!row) return id;
  return campaign === "nexara" ? row.nexara : row.catalyst;
}

export function traitPairLimit(tier: OnboardingTier): number {
  return TIERS[tier].traitPairs[1];
}

export function isOnboardingTier(value: number): value is OnboardingTier {
  return value === 15 || value === 30 || value === 60;
}
