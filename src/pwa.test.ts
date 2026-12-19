import { describe, expect, it } from "vitest";
import { shouldUseServiceWorker } from "./pwa";

describe("service worker registration", () => {
  it("registers only for a production browser", () => {
    expect(shouldUseServiceWorker({ production: true, native: false, serviceWorker: true })).toBe(true);
  });

  it("stays off inside the Capacitor shell", () => {
    expect(shouldUseServiceWorker({ production: true, native: true, serviceWorker: true })).toBe(false);
  });

  it("stays off in dev and in browsers without a worker", () => {
    expect(shouldUseServiceWorker({ production: false, native: false, serviceWorker: true })).toBe(false);
    expect(shouldUseServiceWorker({ production: true, native: false, serviceWorker: false })).toBe(false);
  });
});
