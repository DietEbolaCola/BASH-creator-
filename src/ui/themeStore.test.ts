import { describe, expect, it } from "vitest";
import {
  MODE_STORAGE_KEY,
  SCHEME_STORAGE_KEY,
  applyAppearance,
  persistAndApplyAppearance,
  readColorMode,
  readColorScheme,
  themeColorFor,
  writeColorMode,
  writeColorScheme,
  type ColorMode,
  type ColorScheme,
  type ThemeRoot,
} from "./themeStore";

function memoryStorage(initial: Record<string, string> = {}) {
  const values = new Map(Object.entries(initial));
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => {
      values.set(key, value);
    },
    values,
  };
}

function fakeRoot(): ThemeRoot & { classes: Set<string> } {
  const classes = new Set<string>();
  return {
    dataset: {},
    style: { colorScheme: "" },
    classes,
    classList: {
      add: (...tokens: string[]) => {
        for (const token of tokens) classes.add(token);
      },
      remove: (...tokens: string[]) => {
        for (const token of tokens) classes.delete(token);
      },
    },
  };
}

describe("color scheme persistence", () => {
  it("falls back to the default scheme and dark mode when nothing is stored", () => {
    const storage = memoryStorage();
    expect(readColorScheme(storage)).toBe("default");
    expect(readColorMode(storage)).toBe("dark");
  });

  it("keeps the existing light/dark key and ignores an unknown stored scheme", () => {
    const storage = memoryStorage({
      [MODE_STORAGE_KEY]: "light",
      [SCHEME_STORAGE_KEY]: "neon",
    });
    expect(readColorMode(storage)).toBe("light");
    expect(readColorScheme(storage)).toBe("default");
  });

  it("persists default, nexara, and classic beside the light/dark preference", () => {
    const storage = memoryStorage({ [MODE_STORAGE_KEY]: "dark" });
    for (const scheme of ["default", "nexara", "classic"] as const) {
      writeColorScheme(scheme, storage);
      expect(storage.values.get(SCHEME_STORAGE_KEY)).toBe(scheme);
      expect(readColorScheme(storage)).toBe(scheme);
      expect(readColorMode(storage)).toBe("dark");
    }
    writeColorMode("light", storage);
    expect(readColorMode(storage)).toBe("light");
    expect(readColorScheme(storage)).toBe("classic");
  });
});

describe("color scheme DOM application", () => {
  it("writes data attributes, scheme classes, and theme-color for each scheme", () => {
    const root = fakeRoot();
    const meta = {
      content: "",
      setAttribute(name: string, value: string) {
        if (name === "content") this.content = value;
      },
    };

    const cases: { mode: ColorMode; scheme: ColorScheme }[] = [
      { mode: "dark", scheme: "default" },
      { mode: "light", scheme: "default" },
      { mode: "dark", scheme: "nexara" },
      { mode: "light", scheme: "nexara" },
      { mode: "dark", scheme: "classic" },
      { mode: "light", scheme: "classic" },
    ];

    for (const item of cases) {
      applyAppearance(item.mode, item.scheme, root, meta);
      expect(root.dataset.theme).toBe(item.mode);
      expect(root.dataset.scheme).toBe(item.scheme);
      expect(root.style.colorScheme).toBe(item.mode);
      expect(root.classes.has(`scheme-${item.scheme}`)).toBe(true);
      expect([...root.classes].filter((token) => token.startsWith("scheme-"))).toEqual([`scheme-${item.scheme}`]);
      expect(meta.content).toBe(themeColorFor(item.mode, item.scheme));
    }
  });

  it("switches schemes immediately and stores the choice", () => {
    const storage = memoryStorage();
    const root = fakeRoot();
    persistAndApplyAppearance("dark", "nexara", storage, root, null);
    expect(readColorScheme(storage)).toBe("nexara");
    expect(root.dataset.scheme).toBe("nexara");
    expect(root.classes.has("scheme-nexara")).toBe(true);

    persistAndApplyAppearance("light", "classic", storage, root, null);
    expect(readColorMode(storage)).toBe("light");
    expect(readColorScheme(storage)).toBe("classic");
    expect(root.dataset.theme).toBe("light");
    expect(root.dataset.scheme).toBe("classic");
    expect(root.classes.has("scheme-classic")).toBe(true);
    expect(root.classes.has("scheme-nexara")).toBe(false);
  });
});
