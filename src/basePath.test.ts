import { describe, expect, it } from "vitest";
import { normalizeBase, passwordGateEnabled } from "./basePath";

describe("build options", () => {
  it("defaults the base path to the site root", () => {
    expect(normalizeBase(undefined)).toBe("/");
    expect(normalizeBase("")).toBe("/");
    expect(normalizeBase("/")).toBe("/");
  });

  it("keeps a GitHub Pages project path with a trailing slash", () => {
    expect(normalizeBase("/BASH-creator-/")).toBe("/BASH-creator-/");
    expect(normalizeBase("/BASH-creator-")).toBe("/BASH-creator-/");
    expect(normalizeBase("BASH-creator-")).toBe("/BASH-creator-/");
  });

  it("turns the password gate on only when the flag is exactly true", () => {
    expect(passwordGateEnabled(undefined)).toBe(false);
    expect(passwordGateEnabled("false")).toBe(false);
    expect(passwordGateEnabled("true")).toBe(true);
  });
});
