export type ColorMode = "dark" | "light";
export type ColorScheme = "default" | "nexara" | "classic";

export const MODE_STORAGE_KEY = "bash-creator-theme";
export const SCHEME_STORAGE_KEY = "bash-creator-scheme";

export const COLOR_SCHEMES: { id: ColorScheme; label: string; blurb: string }[] = [
  { id: "default", label: "Default", blurb: "The current BASH Creator brass-and-ink look." },
  { id: "nexara", label: "Nexara", blurb: "Clinical cyan panels, sharp corners, and technical type." },
  { id: "classic", label: "Classic", blurb: "The original bashcreator.net cards, comic headings, and blue buttons." },
];

const SCHEME_CLASSES = ["scheme-default", "scheme-nexara", "scheme-classic"] as const;

const THEME_COLORS: Record<ColorScheme, Record<ColorMode, string>> = {
  default: { dark: "#14160f", light: "#f4efe4" },
  nexara: { dark: "#07090c", light: "#e7eef2" },
  classic: { dark: "#121417", light: "#f3f6f9" },
};

export type ThemeStorage = {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
};

export type ThemeRoot = {
  dataset: { theme?: string; scheme?: string };
  style: { colorScheme: string };
  classList: {
    add(...tokens: string[]): void;
    remove(...tokens: string[]): void;
  };
};

export type ThemeMeta = {
  setAttribute(name: string, value: string): void;
} | null;

export function isColorScheme(value: string | null | undefined): value is ColorScheme {
  return value === "default" || value === "nexara" || value === "classic";
}

export function isColorMode(value: string | null | undefined): value is ColorMode {
  return value === "dark" || value === "light";
}

export function readColorMode(storage: ThemeStorage | null | undefined = browserStorage()): ColorMode {
  try {
    return storage?.getItem(MODE_STORAGE_KEY) === "light" ? "light" : "dark";
  } catch {
    return "dark";
  }
}

export function readColorScheme(storage: ThemeStorage | null | undefined = browserStorage()): ColorScheme {
  try {
    const stored = storage?.getItem(SCHEME_STORAGE_KEY);
    return isColorScheme(stored) ? stored : "default";
  } catch {
    return "default";
  }
}

export function writeColorMode(mode: ColorMode, storage: ThemeStorage | null | undefined = browserStorage()): void {
  storage?.setItem(MODE_STORAGE_KEY, mode);
}

export function writeColorScheme(
  scheme: ColorScheme,
  storage: ThemeStorage | null | undefined = browserStorage(),
): void {
  storage?.setItem(SCHEME_STORAGE_KEY, scheme);
}

export function themeColorFor(mode: ColorMode, scheme: ColorScheme): string {
  return THEME_COLORS[scheme][mode];
}

export function applyAppearance(
  mode: ColorMode,
  scheme: ColorScheme,
  root: ThemeRoot | null | undefined = browserRoot(),
  meta: ThemeMeta = browserThemeMeta(),
): void {
  if (!root) return;
  root.dataset.theme = mode;
  root.dataset.scheme = scheme;
  root.style.colorScheme = mode;
  root.classList.remove(...SCHEME_CLASSES);
  root.classList.add(`scheme-${scheme}`);
  meta?.setAttribute("content", themeColorFor(mode, scheme));
}

export function persistAndApplyAppearance(
  mode: ColorMode,
  scheme: ColorScheme,
  storage: ThemeStorage | null | undefined = browserStorage(),
  root: ThemeRoot | null | undefined = browserRoot(),
  meta: ThemeMeta = browserThemeMeta(),
): void {
  writeColorMode(mode, storage);
  writeColorScheme(scheme, storage);
  applyAppearance(mode, scheme, root, meta);
}

function browserStorage(): ThemeStorage | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

function browserRoot(): ThemeRoot | null {
  try {
    return globalThis.document?.documentElement ?? null;
  } catch {
    return null;
  }
}

function browserThemeMeta(): ThemeMeta {
  try {
    return globalThis.document?.querySelector('meta[name="theme-color"]') ?? null;
  } catch {
    return null;
  }
}
