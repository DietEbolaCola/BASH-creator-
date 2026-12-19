export type PortraitTarget =
  | { kind: "direct"; imageUrl: string; sourceUrl: string }
  | { kind: "wiki"; host: "miraheze" | "fandom" | "mediawiki"; origin: string; title: string; apiPath: "/w/api.php" | "/api.php"; sourceUrl: string };

const IMAGE_EXT = /\.(png|jpe?g|webp|gif|svg)(?:$|[?#])/i;
const DIRECT_HOST = /(^|\.)((wikia|fandom)\.nocookie\.net|wikitide\.net|wikimedia\.org|wikipedia\.org)$/i;

function decodeTitle(raw: string): string {
  try {
    return decodeURIComponent(raw.replace(/\+/g, " "));
  } catch {
    return raw;
  }
}

function wikiTitleFromPath(pathname: string): string | null {
  const match = pathname.match(/\/wiki\/(.+)$/i);
  if (!match?.[1]) return null;
  const title = decodeTitle(match[1]).replace(/_/g, " ").trim();
  return title || null;
}

export function isDirectImageUrl(value: string): boolean {
  try {
    const url = new URL(value);
    if (url.protocol !== "http:" && url.protocol !== "https:") return false;
    if (IMAGE_EXT.test(url.pathname) || IMAGE_EXT.test(url.href)) return true;
    return DIRECT_HOST.test(url.hostname);
  } catch {
    return false;
  }
}

export function mirahezeApiUrl(origin: string, title: string, extra: Record<string, string> = {}): string {
  return mediawikiApiUrl(origin, "/w/api.php", title, extra);
}

export function fandomApiUrl(origin: string, title: string, extra: Record<string, string> = {}): string {
  return mediawikiApiUrl(origin, "/api.php", title, extra);
}

export function mediawikiApiUrl(
  origin: string,
  apiPath: "/w/api.php" | "/api.php",
  title: string,
  extra: Record<string, string> = {},
): string {
  const url = new URL(apiPath, origin.endsWith("/") ? origin : `${origin}/`);
  url.searchParams.set("action", extra.action ?? "query");
  if (extra.titles ?? title) url.searchParams.set("titles", extra.titles ?? title);
  for (const [key, value] of Object.entries(extra)) {
    if (key === "action" || key === "titles") continue;
    url.searchParams.set(key, value);
  }
  if (!url.searchParams.has("format")) url.searchParams.set("format", "json");
  if (!url.searchParams.has("origin")) url.searchParams.set("origin", "*");
  return url.toString();
}

export function pageImagesQuery(target: Extract<PortraitTarget, { kind: "wiki" }>): string {
  return mediawikiApiUrl(target.origin, target.apiPath, target.title, {
    prop: "pageimages",
    pithumbsize: "600",
    piprop: "thumbnail|original",
  });
}

export function pageImagesFallbackQuery(target: Extract<PortraitTarget, { kind: "wiki" }>): string {
  return mediawikiApiUrl(target.origin, target.apiPath, target.title, {
    prop: "images",
    imlimit: "20",
  });
}

export function imageInfoQuery(target: Extract<PortraitTarget, { kind: "wiki" }>, fileTitle: string): string {
  return mediawikiApiUrl(target.origin, target.apiPath, fileTitle, {
    prop: "imageinfo",
    iiprop: "url",
    iiurlwidth: "600",
  });
}

export function parsePortraitInput(raw: string): PortraitTarget | { kind: "invalid"; error: string } {
  const value = raw.trim();
  if (!value) return { kind: "invalid", error: "Paste a wiki page URL or a direct image URL." };
  if (value.startsWith("data:image/")) return { kind: "direct", imageUrl: value, sourceUrl: value };

  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return { kind: "invalid", error: "That does not look like a URL." };
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    return { kind: "invalid", error: "Use an http or https URL." };
  }

  if (isDirectImageUrl(url.href) && !/\/wiki\//i.test(url.pathname)) {
    return { kind: "direct", imageUrl: url.href, sourceUrl: url.href };
  }

  const host = url.hostname.toLowerCase();
  const title = wikiTitleFromPath(url.pathname);
  if (title && host.endsWith(".miraheze.org")) {
    return {
      kind: "wiki",
      host: "miraheze",
      origin: url.origin,
      title,
      apiPath: "/w/api.php",
      sourceUrl: url.href,
    };
  }
  if (title && (host.endsWith(".fandom.com") || host.endsWith(".wikia.com"))) {
    const origin = host.endsWith(".wikia.com") ? url.origin.replace(/\.wikia\.com$/i, ".fandom.com") : url.origin;
    return {
      kind: "wiki",
      host: "fandom",
      origin,
      title,
      apiPath: "/api.php",
      sourceUrl: url.href,
    };
  }
  if (title) {
    const apiPath: "/w/api.php" | "/api.php" = host.includes("fandom.com") ? "/api.php" : "/w/api.php";
    return {
      kind: "wiki",
      host: "mediawiki",
      origin: url.origin,
      title,
      apiPath,
      sourceUrl: url.href,
    };
  }

  if (isDirectImageUrl(url.href)) {
    return { kind: "direct", imageUrl: url.href, sourceUrl: url.href };
  }
  return { kind: "invalid", error: "Paste a Miraheze or Fandom wiki page, a File: page, or a direct image URL." };
}

type QueryPages = Record<string, Record<string, unknown>>;

function pagesOf(payload: unknown): QueryPages {
  if (!payload || typeof payload !== "object") return {};
  const query = (payload as { query?: { pages?: QueryPages } }).query;
  return query?.pages ?? {};
}

export function imageFromPageImages(payload: unknown): string | null {
  for (const page of Object.values(pagesOf(payload))) {
    const original = page.original as { source?: string } | undefined;
    const thumbnail = page.thumbnail as { source?: string } | undefined;
    const source = original?.source || thumbnail?.source;
    if (typeof source === "string" && source.trim()) return source.trim();
  }
  return null;
}

export function fileTitlesFromImages(payload: unknown): string[] {
  const titles: string[] = [];
  for (const page of Object.values(pagesOf(payload))) {
    const images = page.images;
    if (!Array.isArray(images)) continue;
    for (const image of images) {
      if (!image || typeof image !== "object") continue;
      const title = (image as { title?: unknown }).title;
      if (typeof title === "string" && title.trim()) titles.push(title.trim());
    }
  }
  return titles;
}

export function imageFromImageInfo(payload: unknown): string | null {
  for (const page of Object.values(pagesOf(payload))) {
    const info = page.imageinfo;
    if (!Array.isArray(info) || !info[0] || typeof info[0] !== "object") continue;
    const row = info[0] as { thumburl?: unknown; url?: unknown };
    const source = (typeof row.thumburl === "string" && row.thumburl) || (typeof row.url === "string" && row.url);
    if (source) return source;
  }
  return null;
}

export function looksLikeImageTitle(title: string): boolean {
  return /\.(png|jpe?g|webp|gif|svg)$/i.test(title);
}
