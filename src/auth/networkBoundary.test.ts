import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const NETWORK = /fetch\(|XMLHttpRequest|new WebSocket/;

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return walk(path);
    return /\.(ts|tsx)$/.test(name) ? [path] : [];
  });
}

describe("network boundary", () => {
  it("keeps runtime network calls in the password check and portrait lookup", () => {
    const hits = walk("src")
      .filter((file) => !file.endsWith(`${join("src", "auth", "unlock.ts")}`))
      .filter((file) => !file.endsWith(`${join("src", "portrait", "fetch.ts")}`))
      .filter((file) => !file.endsWith("networkBoundary.test.ts"))
      .filter((file) => NETWORK.test(readFileSync(file, "utf8")));
    expect(hits).toEqual([]);
  });
});
