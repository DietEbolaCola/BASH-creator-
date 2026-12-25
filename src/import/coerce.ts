import {
  blankArtifact,
  blankPower,
  now,
  uid,
  type Artifact,
  type BarrierState,
  type Character,
  type PowerInstance,
  type SkillPick,
} from "../model/character";
import { coerceConditions } from "../model/conditions";
import { shortcutIdsOf } from "../model/shortcuts";
import { artifactsFromEquipment, coerceEquipment, migrateEquipment } from "../model/equipment";
import type { StatName } from "../rules/types";

function record(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

function text(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback;
}

function whole(value: unknown, fallback = 0): number {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

const MODES = new Set(["linked", "multi-same", "multi-different", "multi-suite"]);

export function coercePower(value: unknown): PowerInstance | null {
  const row = record(value);
  if (!row || typeof row.name !== "string" || !row.name.trim()) return null;
  const power = blankPower(row.name, whole(row.level, 1));
  if (typeof row.id === "string" && row.id) power.id = row.id;
  power.note = text(row.note);
  power.stat = row.stat === "Brawn" || row.stat === "Agility" || row.stat === "Mind" ? row.stat : "";
  power.styles = Array.isArray(row.styles) ? row.styles.filter((item): item is string => typeof item === "string") : [];
  power.toHit = typeof row.toHit === "number" ? row.toHit : null;
  power.damage = typeof row.damage === "number" ? row.damage : null;
  power.enhancements = Array.isArray(row.enhancements)
    ? row.enhancements.flatMap((item) => {
        const mod = record(item);
        if (!mod || typeof mod.name !== "string") return [];
        return [
          {
            name: mod.name,
            size: typeof mod.size === "string" ? mod.size : undefined,
            duration: typeof mod.duration === "string" ? mod.duration : undefined,
            extraTargets: typeof mod.extraTargets === "number" ? mod.extraTargets : undefined,
            points: typeof mod.points === "number" ? mod.points : undefined,
            note: typeof mod.note === "string" ? mod.note : undefined,
          },
        ];
      })
    : [];
  power.limitations = Array.isArray(row.limitations)
    ? row.limitations.flatMap((item) => {
        const mod = record(item);
        if (!mod || typeof mod.name !== "string") return [];
        return [
          {
            name: mod.name,
            reduction: typeof mod.reduction === "number" ? mod.reduction : undefined,
            note: typeof mod.note === "string" ? mod.note : undefined,
          },
        ];
      })
    : [];
  power.sharesLimitationWith = typeof row.sharesLimitationWith === "string" ? row.sharesLimitationWith : null;
  if (row.detachableGadget === true) power.detachableGadget = true;
  const nested = record(row.nested);
  if (nested && typeof nested.mode === "string" && MODES.has(nested.mode)) {
    const child = coercePower(nested.power);
    if (child) power.nested = { mode: nested.mode as NonNullable<PowerInstance["nested"]>["mode"], power: child };
  }
  return power;
}

function coerceSkills(value: unknown): SkillPick[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    const row = record(item);
    if (!row || typeof row.skill !== "string") return [];
    return [
      {
        skill: row.skill,
        slots: whole(row.slots, 1),
        specialties: Array.isArray(row.specialties)
          ? row.specialties.filter((spec): spec is string => typeof spec === "string")
          : [],
      },
    ];
  });
}

function coerceNamedList(value: unknown): { id: string; name: string; note: string }[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    if (typeof item === "string") return [{ id: uid(), name: item, note: "" }];
    const row = record(item);
    if (!row || typeof row.name !== "string") return [];
    return [{ id: text(row.id, uid()), name: row.name, note: text(row.note) }];
  });
}

function coerceUsedMap(value: unknown): Record<string, boolean> {
  const row = record(value);
  if (!row) return {};
  const used: Record<string, boolean> = {};
  for (const [key, flagValue] of Object.entries(row)) {
    if (flagValue === true) used[key] = true;
  }
  return used;
}

function coerceAdvantages(value: unknown, usedMap: Record<string, boolean>): Character["advantages"] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    if (typeof item === "string") {
      return [{ id: uid(), name: item, note: "", ...(usedMap[item] === true ? { used: true } : {}) }];
    }
    const row = record(item);
    if (!row || typeof row.name !== "string") return [];
    const id = text(row.id, uid());
    const used = row.used === true || usedMap[id] === true || usedMap[row.name] === true;
    return [{ id, name: row.name, note: text(row.note), ...(used ? { used: true } : {}) }];
  });
}

function flag(value: unknown, fallback: boolean): boolean {
  return typeof value === "boolean" ? value : fallback;
}

export function coerceArtifacts(value: unknown): Artifact[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    const row = record(item);
    if (!row) return [];
    const artifact = blankArtifact(text(row.name));
    if (typeof row.id === "string" && row.id) artifact.id = row.id;
    artifact.equipped = flag(row.equipped, true);
    artifact.bonusDiceCount = Math.max(0, Math.round(whole(row.bonusDiceCount, 0)));
    artifact.bonusDiceExplode = flag(row.bonusDiceExplode, true);
    artifact.diceMod = Math.round(whole(row.diceMod, 0));
    artifact.multiplierMod = Math.round(whole(row.multiplierMod, 0));
    artifact.resultMod = Math.round(whole(row.resultMod, 0));
    artifact.notes = text(row.notes);
    return [artifact];
  });
}

function optionalWhole(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) ? Math.round(value) : undefined;
}

export function coerceBarrier(value: unknown): BarrierState | undefined {
  const row = record(value);
  if (!row) return undefined;
  const max = Math.max(0, whole(row.max, 0));
  const current = Math.max(0, Math.min(max || Number.POSITIVE_INFINITY, whole(row.current, max)));
  return {
    enabled: flag(row.enabled, false),
    current: Number.isFinite(current) ? current : 0,
    max,
    label: typeof row.label === "string" && row.label.trim() ? row.label.trim() : undefined,
    absorbFirst: flag(row.absorbFirst, true),
  };
}

function coerceStats(value: unknown): Record<StatName, number> | null {
  const row = record(value);
  if (!row) return null;
  return {
    Brawn: whole(row.Brawn),
    Agility: whole(row.Agility),
    Mind: whole(row.Mind),
  };
}

function coerceOnboardingMeta(value: unknown): Character["onboardingMeta"] {
  const row = record(value);
  if (!row) return undefined;
  const campaign = row.campaign === "catalyst" || row.campaign === "nexara" ? row.campaign : null;
  const tier = row.tier === 15 || row.tier === 30 || row.tier === 60 ? row.tier : null;
  if (!campaign || !tier) return undefined;
  const answers = record(row.answers);
  if (!answers) return undefined;
  const hs4Status =
    row.hs4Status === "completed" || row.hs4Status === "skipped" || row.hs4Status === "not_offered"
      ? row.hs4Status
      : "not_offered";
  const chosenVariant =
    row.chosenVariant === "primary" || row.chosenVariant === "simpler" || row.chosenVariant === "alternate"
      ? row.chosenVariant
      : "primary";
  const flags = Array.isArray(row.flags)
    ? row.flags.flatMap((item) => {
        const flag = record(item);
        if (!flag || typeof flag.code !== "string" || typeof flag.message !== "string") return [];
        return [{ code: flag.code, message: flag.message }];
      })
    : [];
  return {
    campaign,
    tier,
    answers: answers as NonNullable<Character["onboardingMeta"]>["answers"],
    hs4Status,
    chosenVariant,
    gmSummary: text(row.gmSummary),
    flags,
    generatedAt: text(row.generatedAt, now()),
    answersChangedAfterLoad: row.answersChangedAfterLoad === true ? true : undefined,
    editedAfterFill: row.editedAfterFill === true ? true : undefined,
  };
}

export function coerceCharacter(value: unknown): Character | null {
  const row = record(value);
  if (!row) return null;
  const stats = coerceStats(row.stats);
  if (!stats) return null;
  const skills = record(row.skills);
  const stamp = now();
  const normal = coerceStats(row.normalStats);
  const imageUrl = text(row.imageUrl);
  const portraitUrl = text(row.portraitUrl) || imageUrl;
  const currentHits = optionalWhole(row.currentHits);
  const maxHits = optionalWhole(row.maxHits);
  const heroDice = optionalWhole(row.heroDice);
  const barrier = coerceBarrier(row.barrier);
  const character: Character = {
    id: text(row.id, uid()),
    formatVersion: 1,
    name: text(row.name),
    concept: text(row.concept),
    identity: text(row.identity),
    mentalMalfunction: text(row.mentalMalfunction),
    notes: text(row.notes),
    campaignSetting:
      row.campaignSetting === "catalyst" || row.campaignSetting === "nexara" || row.campaignSetting === "general"
        ? row.campaignSetting
        : undefined,
    onboardingMeta: coerceOnboardingMeta(row.onboardingMeta),
    imageUrl: imageUrl || portraitUrl,
    portraitUrl: portraitUrl || undefined,
    portraitSourceUrl: text(row.portraitSourceUrl) || undefined,
    powerLevelName: text(row.powerLevelName, "Street Level"),
    campaignPoints: whole(row.campaignPoints, 25),
    stats,
    normalStats: row.normalStats == null ? null : normal,
    powers: Array.isArray(row.powers) ? row.powers.flatMap((item) => {
      const power = coercePower(item);
      return power ? [power] : [];
    }) : [],
    weaknesses: Array.isArray(row.weaknesses)
      ? row.weaknesses.flatMap((item) => {
          const weakness = record(item);
          if (!weakness || typeof weakness.name !== "string") return [];
          return [
            {
              id: text(weakness.id, uid()),
              name: weakness.name,
              sourceDetail: text(weakness.sourceDetail ?? weakness.source_detail),
            },
          ];
        })
      : [],
    advantages: coerceAdvantages(row.advantages, coerceUsedMap(row.usedAdvantages)),
    disadvantages: coerceNamedList(row.disadvantages),
    skills: {
      mental: coerceSkills(skills?.mental),
      physical: coerceSkills(skills?.physical),
    },
    ...(() => {
      const legacy = coerceArtifacts(row.artifacts);
      const stored = Array.isArray(row.equipment) ? coerceEquipment(row.equipment) : undefined;
      const equipment = migrateEquipment({ equipment: stored, artifacts: legacy });
      return { equipment, artifacts: artifactsFromEquipment(equipment) };
    })(),
    currentHits,
    maxHits: maxHits != null && maxHits > 0 ? maxHits : undefined,
    barrier,
    heroDice: heroDice != null && heroDice >= 0 ? heroDice : undefined,
    conditions: coerceConditions(row.conditions),
    shortcutIds: Array.isArray(row.shortcutIds)
      ? row.shortcutIds.filter((item): item is string => typeof item === "string" && item.trim().length > 0)
      : undefined,
    createdAt: text(row.createdAt, stamp),
    updatedAt: text(row.updatedAt, stamp),
  };
  const pruned = shortcutIdsOf(character);
  character.shortcutIds = Array.isArray(row.shortcutIds) ? pruned : pruned.length ? pruned : undefined;
  return character;
}
