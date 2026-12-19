import { describe, expect, it } from "vitest";
import { interpretUnlockResponse, passwordsMatch, unlockStatus } from "./checkPassword";

describe("password check", () => {
  it("accepts only the server secret", () => {
    const secret = "table-secret-9";
    expect(passwordsMatch(secret, secret)).toBe(true);
    expect(passwordsMatch("table-secret-8", secret)).toBe(false);
    expect(passwordsMatch(`${secret} `, secret)).toBe(false);
    expect(passwordsMatch("", secret)).toBe(false);
    expect(passwordsMatch("anything", "")).toBe(false);
  });

  it("refuses to unlock when the server has no secret", () => {
    expect(unlockStatus("anything", undefined)).toBe(503);
    expect(unlockStatus("anything", "")).toBe(503);
    expect(unlockStatus("nope", "secret")).toBe(401);
    expect(unlockStatus("secret", "secret")).toBe(200);
  });

  it("ignores a 200 that is not the unlock answer", () => {
    expect(interpretUnlockResponse(200, { ok: true })).toBe("ok");
    expect(interpretUnlockResponse(200, "<!doctype html>")).toBe("offline");
    expect(interpretUnlockResponse(200, { ok: false })).toBe("offline");
    expect(interpretUnlockResponse(401, { ok: false })).toBe("denied");
    expect(interpretUnlockResponse(503, { ok: false })).toBe("unconfigured");
  });
});
