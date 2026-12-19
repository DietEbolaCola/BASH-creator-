import type { BarrierState } from "../model/character";

export type Vitals = {
  currentHits: number;
  maxHits: number;
  barrier: BarrierState;
};

export type HealOptions = {
  overheal?: boolean;
  target?: "health" | "barrier";
};

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function whole(value: number): number {
  return Number.isFinite(value) ? Math.round(value) : 0;
}

export function cloneVitals(vitals: Vitals): Vitals {
  return {
    currentHits: vitals.currentHits,
    maxHits: vitals.maxHits,
    barrier: { ...vitals.barrier },
  };
}

/** Incoming Hits after a Soak or Defence roll. Never negative. */
export function netDamage(incomingDamage: number, soakTotal: number): number {
  return Math.max(0, whole(incomingDamage) - whole(soakTotal));
}

export function applyHealing(vitals: Vitals, amount: number, options: HealOptions = {}): Vitals {
  const next = cloneVitals(vitals);
  const heal = Math.max(0, whole(amount));
  if (heal === 0) return next;
  if (options.target === "barrier" && next.barrier.enabled) {
    next.barrier.current = clamp(next.barrier.current + heal, 0, Math.max(0, next.barrier.max));
    return next;
  }
  const cap = options.overheal ? Number.POSITIVE_INFINITY : Math.max(0, next.maxHits);
  next.currentHits = clamp(next.currentHits + heal, 0, cap);
  return next;
}

export function applyDamage(vitals: Vitals, amount: number, absorbFirst = vitals.barrier.absorbFirst !== false): Vitals {
  const next = cloneVitals(vitals);
  let remaining = Math.max(0, whole(amount));
  if (remaining === 0) return next;
  if (next.barrier.enabled && absorbFirst && next.barrier.current > 0) {
    const absorbed = Math.min(next.barrier.current, remaining);
    next.barrier.current -= absorbed;
    remaining -= absorbed;
  }
  next.currentHits = Math.max(0, next.currentHits - remaining);
  return next;
}

export function adjustHealth(vitals: Vitals, delta: number, options: HealOptions = {}): Vitals {
  const change = whole(delta);
  if (change > 0) return applyHealing(vitals, change, { ...options, target: "health" });
  if (change < 0) return applyDamage(vitals, -change, false);
  return cloneVitals(vitals);
}

export function adjustBarrier(vitals: Vitals, delta: number): Vitals {
  const next = cloneVitals(vitals);
  if (!next.barrier.enabled) return next;
  const change = whole(delta);
  next.barrier.current = clamp(next.barrier.current + change, 0, Math.max(0, next.barrier.max));
  return next;
}

export function setHealth(vitals: Vitals, current: number, options: HealOptions = {}): Vitals {
  const next = cloneVitals(vitals);
  const cap = options.overheal ? Number.POSITIVE_INFINITY : Math.max(0, next.maxHits);
  next.currentHits = clamp(whole(current), 0, cap);
  return next;
}

export function setMaxHits(vitals: Vitals, maxHits: number): Vitals {
  const next = cloneVitals(vitals);
  next.maxHits = Math.max(1, whole(maxHits) || 1);
  next.currentHits = clamp(next.currentHits, 0, next.maxHits);
  return next;
}

export function fullHeal(vitals: Vitals): Vitals {
  const next = cloneVitals(vitals);
  next.currentHits = Math.max(0, next.maxHits);
  return next;
}

export function rechargeBarrier(vitals: Vitals): Vitals {
  const next = cloneVitals(vitals);
  if (!next.barrier.enabled) return next;
  next.barrier.current = Math.max(0, next.barrier.max);
  return next;
}

export function setBarrierMax(vitals: Vitals, max: number): Vitals {
  const next = cloneVitals(vitals);
  next.barrier.max = Math.max(0, whole(max));
  next.barrier.current = clamp(next.barrier.current, 0, next.barrier.max);
  return next;
}

export function enableBarrier(vitals: Vitals, max: number, label?: string): Vitals {
  const next = cloneVitals(vitals);
  const hits = Math.max(1, whole(max) || 1);
  next.barrier = {
    enabled: true,
    current: hits,
    max: hits,
    label: label?.trim() || next.barrier.label || "Barrier",
    absorbFirst: next.barrier.absorbFirst !== false,
  };
  return next;
}

export function disableBarrier(vitals: Vitals): Vitals {
  const next = cloneVitals(vitals);
  next.barrier = { ...next.barrier, enabled: false };
  return next;
}
