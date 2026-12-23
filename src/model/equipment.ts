import { uid, type Artifact, type Character } from "./character";

export type InventoryKind = "artifact" | "gear";

export type GearEffect = {
  id: string;
  /** `all`, or roll ids such as `combat-mental` and `combat-mind-soak`. Empty means all rolls. */
  targets: string[];
  diceMod: number;
  multiplierMod: number;
  resultMod: number;
  bonusDiceCount: number;
  bonusDiceExplode: boolean;
};

export type InventoryItem = {
  id: string;
  name: string;
  kind: InventoryKind;
  equipped: boolean;
  notes: string;
  effects: GearEffect[];
};

export const ROLL_TARGET_CHOICES: { id: string; label: string }[] = [
  { id: "all", label: "All rolls" },
  { id: "stat-Brawn", label: "Brawn" },
  { id: "stat-Agility", label: "Agility" },
  { id: "stat-Mind", label: "Mind" },
  { id: "combat-defence", label: "Defence" },
  { id: "combat-mental", label: "Mental Defence / Mind Defence" },
  { id: "combat-soak", label: "Soak" },
  { id: "combat-mind-soak", label: "Mind Soak" },
  { id: "combat-priority", label: "Priority" },
  { id: "combat-melee", label: "Melee Attack" },
  { id: "combat-ranged", label: "Ranged Attack" },
];

export function blankEffect(partial: Partial<GearEffect> = {}): GearEffect {
  return {
    id: uid(),
    targets: ["all"],
    diceMod: 0,
    multiplierMod: 0,
    resultMod: 0,
    bonusDiceCount: 0,
    bonusDiceExplode: true,
    ...partial,
  };
}

export function blankInventoryItem(kind: InventoryKind, name = ""): InventoryItem {
  return {
    id: uid(),
    name,
    kind,
    equipped: true,
    notes: "",
    effects: [blankEffect()],
  };
}

export function artifactToItem(artifact: Artifact): InventoryItem {
  return {
    id: artifact.id,
    name: artifact.name,
    kind: "artifact",
    equipped: artifact.equipped,
    notes: artifact.notes,
    effects: [
      blankEffect({
        targets: ["all"],
        diceMod: artifact.diceMod,
        multiplierMod: artifact.multiplierMod,
        resultMod: artifact.resultMod,
        bonusDiceCount: artifact.bonusDiceCount,
        bonusDiceExplode: artifact.bonusDiceExplode,
      }),
    ],
  };
}

export function itemToLegacyArtifact(item: InventoryItem): Artifact {
  const effects = item.effects.length ? item.effects : [blankEffect()];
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
}

export function migrateEquipment(character: Pick<Character, "equipment" | "artifacts">): InventoryItem[] {
  if (Array.isArray(character.equipment) && character.equipment.length > 0) return character.equipment;
  if ((character.artifacts ?? []).length > 0) return (character.artifacts ?? []).map(artifactToItem);
  return character.equipment ?? [];
}

export function equipmentOf(character: Character): InventoryItem[] {
  return migrateEquipment(character);
}

export function artifactsFromEquipment(equipment: InventoryItem[]): Artifact[] {
  return equipment.filter((item) => item.kind === "artifact").map(itemToLegacyArtifact);
}

export function withEquipment(character: Character, equipment: InventoryItem[]): Character {
  return {
    ...character,
    equipment,
    artifacts: artifactsFromEquipment(equipment),
  };
}

export function effectApplies(effect: GearEffect, rollId: string | undefined): boolean {
  if (!rollId) return true;
  const targets = effect.targets.length ? effect.targets : ["all"];
  if (targets.includes("all") || targets.includes(rollId)) return true;
  if (rollId === "combat-melee" && targets.includes("stat-Brawn")) return true;
  if (rollId === "combat-ranged" && targets.includes("stat-Agility")) return true;
  return false;
}

export function matchingEffects(item: InventoryItem, rollId: string | undefined): GearEffect[] {
  return item.effects.filter((effect) => effectApplies(effect, rollId));
}

export function itemAppliesToRoll(item: InventoryItem, rollId: string | undefined): boolean {
  return matchingEffects(item, rollId).length > 0;
}

export function gearModsForRoll(
  items: InventoryItem[],
  activeIds: string[],
  rollId: string | undefined,
): { diceMod: number; multiplierMod: number; resultMod: number; bonusDice: { id: string; name: string; count: number; explode: boolean }[] } {
  const wanted = new Set(activeIds);
  const bonusDice: { id: string; name: string; count: number; explode: boolean }[] = [];
  const mods = { diceMod: 0, multiplierMod: 0, resultMod: 0, bonusDice };
  for (const item of items) {
    if (!wanted.has(item.id)) continue;
    const effects = matchingEffects(item, rollId);
    if (effects.length === 0) continue;
    let count = 0;
    let explode = false;
    for (const effect of effects) {
      mods.diceMod += effect.diceMod;
      mods.multiplierMod += effect.multiplierMod;
      mods.resultMod += effect.resultMod;
      count += effect.bonusDiceCount;
      explode = explode || effect.bonusDiceExplode;
    }
    if (count > 0) {
      bonusDice.push({
        id: item.id,
        name: item.name.trim() || (item.kind === "artifact" ? "Artifact" : "Gear"),
        count,
        explode,
      });
    }
  }
  return mods;
}

export function defaultActiveGearIds(items: InventoryItem[], rollId?: string): string[] {
  return items.filter((item) => item.equipped && itemAppliesToRoll(item, rollId)).map((item) => item.id);
}

export function effectSummary(effect: GearEffect): string {
  const bits = [
    effect.bonusDiceCount ? `+${effect.bonusDiceCount}d6${effect.bonusDiceExplode ? " exploding" : ""}` : "",
    effect.diceMod ? `dice ${effect.diceMod > 0 ? "+" : ""}${effect.diceMod}` : "",
    effect.multiplierMod ? `x ${effect.multiplierMod > 0 ? "+" : ""}${effect.multiplierMod}` : "",
    effect.resultMod ? `result ${effect.resultMod > 0 ? "+" : ""}${effect.resultMod}` : "",
  ].filter(Boolean);
  const target =
    !effect.targets.length || effect.targets.includes("all")
      ? "all rolls"
      : effect.targets
          .map((id) => ROLL_TARGET_CHOICES.find((choice) => choice.id === id)?.label ?? id)
          .join(", ");
  return `${bits.join(" · ") || "no modifier"} · ${target}`;
}

function record(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

function text(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback;
}

function whole(value: unknown, fallback = 0): number {
  return typeof value === "number" && Number.isFinite(value) ? Math.round(value) : fallback;
}

function flag(value: unknown, fallback: boolean): boolean {
  return typeof value === "boolean" ? value : fallback;
}

export function coerceEffect(value: unknown): GearEffect | null {
  const row = record(value);
  if (!row) return null;
  const targets = Array.isArray(row.targets)
    ? row.targets.filter((item): item is string => typeof item === "string" && item.trim().length > 0)
    : ["all"];
  return {
    id: text(row.id, uid()) || uid(),
    targets: targets.length ? targets : ["all"],
    diceMod: whole(row.diceMod),
    multiplierMod: whole(row.multiplierMod),
    resultMod: whole(row.resultMod),
    bonusDiceCount: Math.max(0, whole(row.bonusDiceCount)),
    bonusDiceExplode: flag(row.bonusDiceExplode, true),
  };
}

export function coerceInventoryItem(value: unknown): InventoryItem | null {
  const row = record(value);
  if (!row) return null;
  const kind: InventoryKind = row.kind === "gear" ? "gear" : "artifact";
  const effects = Array.isArray(row.effects)
    ? row.effects.flatMap((item) => {
        const effect = coerceEffect(item);
        return effect ? [effect] : [];
      })
    : [];
  const item = blankInventoryItem(kind, text(row.name));
  if (typeof row.id === "string" && row.id) item.id = row.id;
  item.equipped = flag(row.equipped, true);
  item.notes = text(row.notes);
  item.effects = effects.length
    ? effects
    : [
        blankEffect({
          diceMod: whole(row.diceMod),
          multiplierMod: whole(row.multiplierMod),
          resultMod: whole(row.resultMod),
          bonusDiceCount: Math.max(0, whole(row.bonusDiceCount)),
          bonusDiceExplode: flag(row.bonusDiceExplode, true),
        }),
      ];
  return item;
}

export function coerceEquipment(value: unknown): InventoryItem[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    const coerced = coerceInventoryItem(item);
    return coerced ? [coerced] : [];
  });
}
