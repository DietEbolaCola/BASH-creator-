/**
 * Table defaults are Andrew's choices.
 * COREBOOK_PRESET is what the sample-character totals were checked against.
 */
export type HouseRules = {
  /** Nested Linked / Multi-Power powers add no points of their own. */
  linkedNestedPowersFree: boolean;
  /** Book cost is 2. The site charges 3. */
  dangerSenseCost: 2 | 3;
  /**
   * When true, every power is at least 1 point after limitations.
   * When false, a limitation can bring a power to 0, but never below 0.
   */
  minimumPowerCost: boolean;
  /** Absorption, Imbue, and Trample, plus other Awesome Powers entries. */
  awesomePowers1: boolean;
};

export const TABLE_DEFAULTS: HouseRules = {
  linkedNestedPowersFree: true,
  dangerSenseCost: 3,
  minimumPowerCost: true,
  awesomePowers1: true,
};

export const COREBOOK_PRESET: HouseRules = {
  linkedNestedPowersFree: false,
  dangerSenseCost: 2,
  minimumPowerCost: true,
  awesomePowers1: false,
};

const STORAGE_KEY = "bash-creator-house-v1";

export function normalizeHouse(value: unknown): HouseRules {
  const row = value && typeof value === "object" ? (value as Partial<HouseRules>) : {};
  return {
    linkedNestedPowersFree:
      typeof row.linkedNestedPowersFree === "boolean"
        ? row.linkedNestedPowersFree
        : TABLE_DEFAULTS.linkedNestedPowersFree,
    dangerSenseCost: row.dangerSenseCost === 2 ? 2 : 3,
    minimumPowerCost:
      typeof row.minimumPowerCost === "boolean" ? row.minimumPowerCost : TABLE_DEFAULTS.minimumPowerCost,
    awesomePowers1: typeof row.awesomePowers1 === "boolean" ? row.awesomePowers1 : TABLE_DEFAULTS.awesomePowers1,
  };
}

export function loadHouse(): HouseRules {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...TABLE_DEFAULTS };
    return normalizeHouse(JSON.parse(raw));
  } catch {
    return { ...TABLE_DEFAULTS };
  }
}

export function saveHouse(house: HouseRules): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(house));
}

export function houseSummary(house: HouseRules): string {
  return [
    house.linkedNestedPowersFree ? "nested powers free" : "nested powers cost points",
    `Danger Sense ${house.dangerSenseCost}`,
    house.minimumPowerCost ? "minimum 1" : "zero-cost powers allowed",
    house.awesomePowers1 ? "Awesome Powers on" : "Awesome Powers off",
  ].join(" · ");
}

export function floorFor(house: HouseRules): number {
  return house.minimumPowerCost ? 1 : 0;
}

export function isAwesomeSource(source: string): boolean {
  return source === "awesome_powers_1" || source.startsWith("awesome_powers");
}

export function sourceLabel(source: string): string {
  switch (source) {
    case "core_1st":
      return "Core";
    case "core_2nd":
      return "2nd printing";
    case "awesome_powers_1":
    case "awesome_powers":
      return "Awesome Powers";
    case "bashcreator_custom":
      return "Custom";
    default:
      return source;
  }
}
