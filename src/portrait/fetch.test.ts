import { afterEach, describe, expect, it, vi } from "vitest";
import { resolvePortraitUrl } from "./fetch";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("portrait lookup", () => {
  it("returns a direct image URL without calling the network", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    await expect(resolvePortraitUrl("https://cdn.example.com/hero.png")).resolves.toEqual({
      ok: true,
      imageUrl: "https://cdn.example.com/hero.png",
      sourceUrl: "https://cdn.example.com/hero.png",
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("reads a Miraheze page image and falls back to imageinfo", async () => {
    const fetchMock = vi.fn(async (url: string) => {
      if (String(url).includes("prop=pageimages")) {
        return { ok: true, json: async () => ({ query: { pages: { "1": { title: "Hero Name" } } } }) };
      }
      if (String(url).includes("prop=images")) {
        return { ok: true, json: async () => ({ query: { pages: { "1": { images: [{ title: "File:Hero Portrait.png" }] } } } }) };
      }
      return {
        ok: true,
        json: async () => ({
          query: { pages: { "2": { imageinfo: [{ thumburl: "https://cdn.example.com/hero-thumb.png" }] } } },
        }),
      };
    });
    vi.stubGlobal("fetch", fetchMock);
    await expect(resolvePortraitUrl("https://your-wiki.miraheze.org/wiki/Hero_Name")).resolves.toEqual({
      ok: true,
      imageUrl: "https://cdn.example.com/hero-thumb.png",
      sourceUrl: "https://your-wiki.miraheze.org/wiki/Hero_Name",
    });
    expect(fetchMock.mock.calls[0]?.[0]).toContain("/w/api.php?");
  });
});
