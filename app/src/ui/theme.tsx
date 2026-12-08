import { useQuery } from "@tanstack/react-query";
import { createContext, useContext, type ReactNode } from "react";
import { Appearance, useColorScheme } from "react-native";

import { themeOptions } from "../app/queries";
import { type Staleness } from "../lib/staleness";
import { type ThemeId } from "../lib/themeId";
import { fixedScheme, resolveTheme, type Theme } from "./themes";
import { useReduceTransparency } from "./useReduceMotion";

export { type Theme } from "./themes";

const ThemeContext = createContext<Theme>(resolveTheme("standard", "light"));

/** Provides the theme picked in Settings (read from the store, primed
 * before the first render, so the first frame already has it). */
export function ThemeProvider(props: { children: ReactNode }) {
  const themeId = useQuery(themeOptions()).data ?? "standard";
  const systemScheme = useColorScheme();
  const reduceTransparency = useReduceTransparency();
  return (
    <ThemeContext.Provider
      value={resolveTheme(themeId, systemScheme, reduceTransparency)}
    >
      {props.children}
    </ThemeContext.Provider>
  );
}

export function useTheme(): Theme {
  return useContext(ThemeContext);
}

/** Makes what the OS draws (date picker, switches, sheet chrome, keyboard)
 * match a theme with a fixed scheme, or follow the system again. Called at
 * launch and when the setting changes, never during render. */
export function applyThemeColorScheme(id: ThemeId): void {
  // Not on web (react-native-web has no override), where it doesn't matter.
  if (typeof Appearance.setColorScheme !== "function") return;
  Appearance.setColorScheme(fixedScheme(id) ?? "unspecified");
}

export function stalenessColor(bucket: Staleness, theme: Theme): string {
  return theme.staleness[bucket];
}
