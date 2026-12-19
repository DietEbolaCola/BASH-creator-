import {
  fileTitlesFromImages,
  imageFromImageInfo,
  imageFromPageImages,
  imageInfoQuery,
  looksLikeImageTitle,
  pageImagesFallbackQuery,
  pageImagesQuery,
  parsePortraitInput,
  type PortraitTarget,
} from "./wiki";

export type PortraitLookup =
  | { ok: true; imageUrl: string; sourceUrl: string }
  | { ok: false; error: string };

async function readJson(url: string): Promise<unknown> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Wiki request failed (${response.status}).`);
  return response.json();
}

async function lookupWiki(target: Extract<PortraitTarget, { kind: "wiki" }>): Promise<PortraitLookup> {
  try {
    if (/^file:/i.test(target.title)) {
      const fileTitle = target.title.replace(/^file:/i, "File:");
      const info = await readJson(imageInfoQuery(target, fileTitle));
      const imageUrl = imageFromImageInfo(info);
      if (imageUrl) return { ok: true, imageUrl, sourceUrl: target.sourceUrl };
      return { ok: false, error: "That File: page has no image URL." };
    }

    const page = await readJson(pageImagesQuery(target));
    const fromPage = imageFromPageImages(page);
    if (fromPage) return { ok: true, imageUrl: fromPage, sourceUrl: target.sourceUrl };

    const listed = await readJson(pageImagesFallbackQuery(target));
    const titles = fileTitlesFromImages(listed).filter(looksLikeImageTitle);
    for (const title of titles) {
      const info = await readJson(imageInfoQuery(target, title));
      const imageUrl = imageFromImageInfo(info);
      if (imageUrl) return { ok: true, imageUrl, sourceUrl: target.sourceUrl };
    }
    return { ok: false, error: "That wiki page has no image this app can use." };
  } catch {
    return {
      ok: false,
      error: "Could not fetch that wiki page. Check the URL, or try again when this device is online.",
    };
  }
}

/** Resolve a pasted wiki page or image URL to a displayable portrait. */
export async function resolvePortraitUrl(raw: string): Promise<PortraitLookup> {
  const parsed = parsePortraitInput(raw);
  if (parsed.kind === "invalid") return { ok: false, error: parsed.error };
  if (parsed.kind === "direct") return { ok: true, imageUrl: parsed.imageUrl, sourceUrl: parsed.sourceUrl };
  return lookupWiki(parsed);
}
