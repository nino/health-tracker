import { describe, expect, test } from "bun:test";

import { parseThemeId, THEME_IDS } from "../lib/themeId";
import { fixedScheme, resolveTheme, THEME_OPTIONS } from "./themes";

describe("themes", () => {
  test("unknown or missing settings fall back to standard", () => {
    expect(parseThemeId(null)).toBe("standard");
    expect(parseThemeId("nature")).toBe("standard");
    expect(parseThemeId("console")).toBe("console");
  });

  test("only standard follows the system scheme", () => {
    expect(resolveTheme("standard", "dark").scheme).toBe("dark");
    expect(resolveTheme("standard", "light").scheme).toBe("light");
    expect(resolveTheme("standard", null).scheme).toBe("light");
    expect(fixedScheme("standard")).toBeNull();
    expect(resolveTheme("depth", "dark").scheme).toBe("light");
    expect(resolveTheme("console", "light").scheme).toBe("dark");
    expect(fixedScheme("console")).toBe("dark");
  });

  test("every theme is offered in Settings, once", () => {
    expect(THEME_OPTIONS.map((o) => o.id)).toEqual([...THEME_IDS]);
  });

  test("good and bad chart series stay apart, as do recency colours", () => {
    for (const id of THEME_IDS) {
      for (const scheme of ["light", "dark"]) {
        const theme = resolveTheme(id, scheme);
        expect(theme.series.good).not.toBe(theme.series.bad);
        expect(new Set(Object.values(theme.staleness)).size).toBe(5);
      }
    }
  });

  test("Reduce Transparency makes glass opaque and only glass", () => {
    const glass = resolveTheme("glass", "dark", true);
    expect(glass.card).toMatch(/^#/);
    expect(glass.font?.fringe).toBeUndefined();
    for (const id of THEME_IDS) {
      if (id === "glass") continue;
      expect(resolveTheme(id, "dark", true)).toBe(resolveTheme(id, "dark"));
    }
  });
});
