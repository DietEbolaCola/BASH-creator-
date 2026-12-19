import { describe, expect, it } from "vitest";
import { readUnlocked, shouldShowPasswordGate, UNLOCK_STORAGE_KEY, writeUnlocked } from "./gate";

describe("password gate", () => {
  it("stays off in the Android shell even when the gate is enabled", () => {
    expect(shouldShowPasswordGate({ native: true, unlocked: false, gateEnabled: true })).toBe(false);
  });

  it("stays off for a static build unless the gate is turned on", () => {
    expect(shouldShowPasswordGate({ native: false, unlocked: false, gateEnabled: false })).toBe(false);
  });

  it("locks the hosted site until this browser has unlocked", () => {
    expect(shouldShowPasswordGate({ native: false, unlocked: false, gateEnabled: true })).toBe(true);
    expect(shouldShowPasswordGate({ native: false, unlocked: true, gateEnabled: true })).toBe(false);
  });

  it("remembers a successful unlock without storing the password", () => {
    const values = new Map<string, string>();
    const storage = {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => values.set(key, value),
    };
    expect(readUnlocked(storage)).toBe(false);
    writeUnlocked(storage);
    expect(values.get(UNLOCK_STORAGE_KEY)).toBe("1");
    expect(readUnlocked(storage)).toBe(true);
  });
});
