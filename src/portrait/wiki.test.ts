import { describe, expect, it } from "vitest";
import {
  fandomApiUrl,
  imageFromImageInfo,
  imageFromPageImages,
  mirahezeApiUrl,
  pageImagesQuery,
  parsePortraitInput,
} from "./wiki";

describe("portrait URL parser", () => {
  it("builds a Miraheze pageimages API URL", () => {
    const parsed = parsePortraitInput("https://your-wiki.miraheze.org/wiki/Hero_Name");
    expect(parsed).toMatchObject({
      kind: "wiki",
      host: "miraheze",
      origin: "https://your-wiki.miraheze.org",
      title: "Hero Name",
      apiPath: "/w/api.php",
    });
    if (parsed.kind !== "wiki") throw new Error("expected wiki");
    const api = pageImagesQuery(parsed);
    expect(api).toContain("https://your-wiki.miraheze.org/w/api.php?");
    expect(api).toContain("titles=Hero+Name");
    expect(api).toContain("prop=pageimages");
    expect(api).toContain("pithumbsize=600");
    expect(api).toContain("origin=*");
    expect(mirahezeApiUrl("https://your-wiki.miraheze.org", "Hero Name")).toContain("/w/api.php?");
  });

  it("builds a Fandom pageimages API URL", () => {
    const parsed = parsePortraitInput("https://your-wiki.fandom.com/wiki/Hero_Name");
    expect(parsed).toMatchObject({
      kind: "wiki",
      host: "fandom",
      origin: "https://your-wiki.fandom.com",
      title: "Hero Name",
      apiPath: "/api.php",
    });
    if (parsed.kind !== "wiki") throw new Error("expected wiki");
    expect(pageImagesQuery(parsed)).toContain("https://your-wiki.fandom.com/api.php?");
    expect(fandomApiUrl("https://your-wiki.fandom.com", "Hero Name")).toContain("/api.php?");
  });

  it("decodes URL-encoded page titles", () => {
    const parsed = parsePortraitInput("https://your-wiki.miraheze.org/wiki/Hero%20Name%2FAlias");
    expect(parsed).toMatchObject({ kind: "wiki", title: "Hero Name/Alias" });
    if (parsed.kind !== "wiki") throw new Error("expected wiki");
    expect(pageImagesQuery(parsed)).toContain("titles=Hero+Name%2FAlias");
  });

  it("accepts File: pages and direct image URLs", () => {
    expect(parsePortraitInput("https://your-wiki.miraheze.org/wiki/File:Hero_Portrait.png")).toMatchObject({
      kind: "wiki",
      title: "File:Hero Portrait.png",
    });
    expect(parsePortraitInput("https://cdn.example.com/art/hero.webp")).toMatchObject({
      kind: "direct",
      imageUrl: "https://cdn.example.com/art/hero.webp",
    });
    expect(parsePortraitInput("https://static.wikia.nocookie.net/your-wiki/images/a/ab/Hero.png/revision/latest")).toMatchObject({
      kind: "direct",
    });
    expect(parsePortraitInput("https://static.wikitide.net/yourwikiwiki/thumb/a/ab/Hero.png/600px-Hero.png")).toMatchObject({
      kind: "direct",
    });
  });

  it("reads a thumbnail from pageimages and imageinfo payloads", () => {
    expect(
      imageFromPageImages({
        query: { pages: { "1": { thumbnail: { source: "https://cdn.example.com/thumb.jpg" } } } },
      }),
    ).toBe("https://cdn.example.com/thumb.jpg");
    expect(
      imageFromImageInfo({
        query: { pages: { "2": { imageinfo: [{ thumburl: "https://cdn.example.com/file-thumb.jpg", url: "https://cdn.example.com/file.jpg" }] } } },
      }),
    ).toBe("https://cdn.example.com/file-thumb.jpg");
  });
});
