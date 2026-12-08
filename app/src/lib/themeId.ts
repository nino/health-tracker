// The switchable looks. Kept apart from the theme definitions (src/ui) so the
// settings store can parse the stored key without importing UI code.

export const THEME_IDS = [
  "standard",
  "depth",
  "console",
  "grove",
  "glass",
] as const;

export type ThemeId = (typeof THEME_IDS)[number];

/** The stored setting, or the default for a missing or unknown value (a
 * theme removed in a later version, or an export from a newer one). */
export function parseThemeId(raw: string | null): ThemeId {
  return THEME_IDS.find((id) => id === raw) ?? "standard";
}
