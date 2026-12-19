import { describe, expect, it } from "vitest";
import {
  adjustBarrier,
  applyDamage,
  applyHealing,
  enableBarrier,
  fullHeal,
  netDamage,
  rechargeBarrier,
  setMaxHits,
  type Vitals,
} from "./health";

function vitals(partial: Partial<Vitals> = {}): Vitals {
  return {
    currentHits: 100,
    maxHits: 100,
    barrier: { enabled: false, current: 0, max: 0, absorbFirst: true },
    ...partial,
  };
}

describe("health and barrier math", () => {
  it("clamps healing at max Hits and damage at 0", () => {
    expect(applyHealing(vitals({ currentHits: 92 }), 20).currentHits).toBe(100);
    expect(applyHealing(vitals({ currentHits: 92 }), 20, { overheal: true }).currentHits).toBe(112);
    expect(applyDamage(vitals({ currentHits: 8 }), 20).currentHits).toBe(0);
    expect(fullHeal(vitals({ currentHits: 12 })).currentHits).toBe(100);
  });

  it("lets Barrier absorb damage first and overflow the rest to Health", () => {
    const start = vitals({
      currentHits: 80,
      barrier: { enabled: true, current: 25, max: 40, absorbFirst: true },
    });
    const hit = applyDamage(start, 40);
    expect(hit.barrier.current).toBe(0);
    expect(hit.currentHits).toBe(65);
  });

  it("sends damage straight to Health when Barrier absorb is off", () => {
    const start = vitals({
      currentHits: 80,
      barrier: { enabled: true, current: 25, max: 40, absorbFirst: false },
    });
    const hit = applyDamage(start, 10, false);
    expect(hit.barrier.current).toBe(25);
    expect(hit.currentHits).toBe(70);
  });

  it("heals Health by default and Barrier when asked", () => {
    const start = vitals({
      currentHits: 50,
      barrier: { enabled: true, current: 10, max: 40, absorbFirst: true },
    });
    expect(applyHealing(start, 15).currentHits).toBe(65);
    expect(applyHealing(start, 15).barrier.current).toBe(10);
    expect(applyHealing(start, 15, { target: "barrier" }).barrier.current).toBe(25);
    expect(rechargeBarrier(start).barrier.current).toBe(40);
    expect(adjustBarrier(start, -4).barrier.current).toBe(6);
  });

  it("computes incoming damage minus Soak and never goes below 0", () => {
    expect(netDamage(40, 18)).toBe(22);
    expect(netDamage(12, 18)).toBe(0);
    const start = vitals({
      currentHits: 90,
      barrier: { enabled: true, current: 10, max: 30, absorbFirst: true },
    });
    const applied = applyDamage(start, netDamage(40, 18));
    expect(applied.barrier.current).toBe(0);
    expect(applied.currentHits).toBe(78);
  });

  it("lowers current Hits when Max Hits drops", () => {
    const next = setMaxHits(vitals({ currentHits: 100, maxHits: 100 }), 80);
    expect(next.maxHits).toBe(80);
    expect(next.currentHits).toBe(80);
    const barrier = enableBarrier(vitals(), 50, "Force Field");
    expect(barrier.barrier).toMatchObject({ enabled: true, current: 50, max: 50, label: "Force Field" });
  });
});
