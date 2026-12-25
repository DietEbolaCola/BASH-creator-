import { createContext, useContext, useLayoutEffect, useState, type ReactNode } from "react";
import {
  persistAndApplyAppearance,
  readColorMode,
  readColorScheme,
  type ColorMode,
  type ColorScheme,
} from "./themeStore";

type ThemeContextValue = {
  theme: ColorMode;
  scheme: ColorScheme;
  toggle: () => void;
  setTheme: (theme: ColorMode) => void;
  setScheme: (scheme: ColorScheme) => void;
};

const ThemeContext = createContext<ThemeContextValue>({
  theme: "dark",
  scheme: "default",
  toggle: () => undefined,
  setTheme: () => undefined,
  setScheme: () => undefined,
});

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<ColorMode>(() => readColorMode());
  const [scheme, setSchemeState] = useState<ColorScheme>(() => readColorScheme());

  useLayoutEffect(() => {
    persistAndApplyAppearance(theme, scheme);
  }, [theme, scheme]);

  const setTheme = (next: ColorMode) => {
    persistAndApplyAppearance(next, scheme);
    setThemeState(next);
  };
  const setScheme = (next: ColorScheme) => {
    persistAndApplyAppearance(theme, next);
    setSchemeState(next);
  };

  return (
    <ThemeContext.Provider
      value={{
        theme,
        scheme,
        setTheme,
        setScheme,
        toggle: () => setTheme(theme === "dark" ? "light" : "dark"),
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  return useContext(ThemeContext);
}
