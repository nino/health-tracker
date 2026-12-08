// The theme definitions: every colour, radius, font and shadow a look needs.
// Pure data (no React Native imports), so the domain tests can check them.
// Components read the active one through useTheme() (theme.ts); a look that
// changes structure, not just values (Console), is picked by `id`.

import { type Staleness } from "../lib/staleness";
import { type ThemeId } from "../lib/themeId";

export interface ThemeFont {
  regular: string;
  bold: string;
  /** Multiplies every font size: a condensed face reads smaller. */
  scale: number;
  uppercase: boolean;
  /** A coloured offset copy behind every text (Glass's chromatic
   * aberration). */
  fringe?: string;
}

export interface Theme {
  id: ThemeId;
  /** What the OS draws (date picker, switches, sheet chrome, status bar)
   * follows this. */
  scheme: "light" | "dark";
  background: string;
  card: string;
  text: string;
  secondaryText: string;
  border: string;
  tint: string;
  /** Text and icons drawn on a tint-filled background. */
  onTint: string;
  /** The main grid's recency dots, from just logged to over a day. */
  staleness: Record<Staleness, string>;
  /** Chart colours. Mood (high is good) and stress/anxiety (high is bad)
   * must stay told apart. */
  series: { good: string; bad: string; neutral: string };
  /** The "✓ Saved" stamp on Save & Next. */
  success: string;
  /** Switch track when on; null keeps the platform's own. */
  switchOn: string | null;
  radius: { tile: number; card: number; control: number; button: number };
  /** null: the platform font. */
  font: ThemeFont | null;
  /** CSS box-shadow lists (supported natively since RN 0.76). */
  shadow: {
    /** Tiles, cards and lists. */
    raised: string | null;
    /** The same, pressed in. */
    pressed: string | null;
    /** Recessed wells: inputs and the rating readout. */
    well: string | null;
    /** Under filled tint buttons. */
    tint: string | null;
  };
  /** Recency dots glow in their own colour. */
  glowingDots: boolean;
}

const NO_SHADOW = { raised: null, pressed: null, well: null, tint: null };

// Today's look: the iOS system palette, following the system's light/dark.
const standardLight: Theme = {
  id: "standard",
  scheme: "light",
  background: "#f2f2f7",
  card: "#ffffff",
  text: "#000000",
  secondaryText: "#6e6e73",
  border: "#e5e5ea",
  tint: "#007aff",
  onTint: "#ffffff",
  staleness: {
    fresh: "#6e6e73",
    green: "#34c759",
    yellow: "#ffcc00",
    orange: "#ff9500",
    red: "#ff3b30",
  },
  series: { good: "#34c759", bad: "#ff9500", neutral: "#007aff" },
  success: "#34c759",
  switchOn: null,
  radius: { tile: 16, card: 12, control: 10, button: 12 },
  font: null,
  shadow: NO_SHADOW,
  glowingDots: false,
};

const standardDark: Theme = {
  ...standardLight,
  scheme: "dark",
  background: "#000000",
  card: "#1c1c1e",
  text: "#ffffff",
  secondaryText: "#98989e",
  border: "#38383a",
  tint: "#0a84ff",
  staleness: { ...standardLight.staleness, fresh: "#98989e" },
  series: { ...standardLight.series, neutral: "#0a84ff" },
};

// Raised tiles with layered shadows, recessed wells, glowing recency dots.
// Light only: the shadows carry the look and vanish on black.
const depth: Theme = {
  id: "depth",
  scheme: "light",
  background: "#e3e8ef",
  card: "#f9fbfd",
  text: "#18202f",
  secondaryText: "#586178",
  border: "#d3d9e3",
  tint: "#0a6cff",
  onTint: "#ffffff",
  staleness: {
    fresh: "#8a93a6",
    green: "#22c55e",
    yellow: "#f5b800",
    orange: "#ff8a00",
    red: "#ff3b30",
  },
  series: { good: "#16a34a", bad: "#f97316", neutral: "#0a6cff" },
  success: "#16a34a",
  switchOn: "#0a6cff",
  radius: { tile: 18, card: 20, control: 14, button: 25 },
  font: null,
  shadow: {
    raised:
      "inset 0 1px 0 rgba(255, 255, 255, 0.95), 0 1px 2px rgba(20, 30, 60, 0.08), 0 10px 20px -8px rgba(20, 30, 60, 0.25)",
    pressed:
      "inset 0 3px 8px rgba(20, 30, 60, 0.18), 0 1px 0 rgba(255, 255, 255, 0.9)",
    well: "inset 0 2px 6px rgba(20, 30, 60, 0.14), 0 1px 0 rgba(255, 255, 255, 0.9)",
    tint: "inset 0 1px 0 rgba(255, 255, 255, 0.5), 0 12px 24px -8px rgba(10, 108, 255, 0.6)",
  },
  glowingDots: true,
};

// A starship-console look: black, flat pastel blocks, elbow frames, tall
// condensed capitals. Dark only. Called "Console" in the UI: the look it
// borrows from is a trademark, and Antonio (OFL) stands in for its fonts.
export const CONSOLE_COLORS = {
  orange: "#ff9900",
  peach: "#ffcc99",
  lilac: "#cc99cc",
  violet: "#9999ff",
  gold: "#ffcc66",
  rust: "#cc6666",
  blue: "#99ccff",
  green: "#99dd66",
  red: "#ff5555",
  panel: "#222244",
} as const;

const consoleTheme: Theme = {
  id: "console",
  scheme: "dark",
  background: "#000000",
  card: "#111122",
  text: CONSOLE_COLORS.peach,
  secondaryText: CONSOLE_COLORS.violet,
  border: "#333366",
  tint: CONSOLE_COLORS.orange,
  onTint: "#000000",
  staleness: {
    fresh: CONSOLE_COLORS.blue,
    green: CONSOLE_COLORS.green,
    yellow: "#ffcc33",
    orange: CONSOLE_COLORS.orange,
    red: CONSOLE_COLORS.red,
  },
  series: {
    good: CONSOLE_COLORS.blue,
    bad: CONSOLE_COLORS.orange,
    neutral: CONSOLE_COLORS.lilac,
  },
  success: CONSOLE_COLORS.green,
  switchOn: CONSOLE_COLORS.orange,
  radius: { tile: 999, card: 0, control: 999, button: 999 },
  font: {
    regular: "Antonio-Regular",
    bold: "Antonio-Bold",
    scale: 1.15,
    uppercase: true,
  },
  shadow: NO_SHADOW,
  glowingDots: false,
};

// iOS 6 in a forest: a carved wood header, linen ground, paper tiles with
// stitched icon wells, leaves for recency, pebbles for numbers, serif type.
// Light only.
export const GROVE_COLORS = {
  wood: "#8f5d2e",
  woodDark: "#5a3615",
  woodLight: "#a8743e",
  cream: "#fbf1da",
  linen: "#efe5cf",
  linenThread: "#e2d5b8",
  paper: "#fbf5e6",
  stitch: "#c2a978",
  moss: "#5f9a2c",
  mossDark: "#355d14",
  ink: "#4a3a24",
} as const;

const grove: Theme = {
  id: "grove",
  scheme: "light",
  background: GROVE_COLORS.linen,
  card: GROVE_COLORS.paper,
  text: GROVE_COLORS.ink,
  secondaryText: "#7a6646",
  border: "#d8c7a2",
  tint: GROVE_COLORS.moss,
  onTint: "#ffffff",
  // Leaves: spring green, summer, then turning to autumn red.
  staleness: {
    fresh: "#8cc63f",
    green: "#4f8a2b",
    yellow: "#d9b02a",
    orange: "#d9761c",
    red: "#b5381f",
  },
  series: { good: "#3f7a1e", bad: "#a8501c", neutral: "#4a6a8a" },
  success: GROVE_COLORS.mossDark,
  switchOn: GROVE_COLORS.moss,
  radius: { tile: 12, card: 8, control: 10, button: 10 },
  font: {
    regular: "AlegreyaSans-Regular",
    bold: "Alegreya-Bold",
    scale: 1.08,
    uppercase: false,
  },
  shadow: {
    raised:
      "inset 0 1px 0 #ffffff, 0 0 0 1px #d8c7a2, 0 2px 0 #d3c09a, 0 4px 8px rgba(80, 55, 20, 0.18)",
    pressed:
      "inset 0 2px 5px rgba(80, 55, 20, 0.3), 0 0 0 1px #c9b48a, 0 1px 0 #ffffff",
    well: "inset 0 1px 3px rgba(80, 55, 20, 0.25), 0 0 0 1px #d8c7a2, 0 1px 0 #ffffff",
    tint: "inset 0 1px 0 rgba(255, 255, 255, 0.45), 0 0 0 1px #355d14, 0 2px 4px rgba(40, 60, 10, 0.35)",
  },
  glowingDots: false,
};

// Liquid Glass, but too much (a parody Nino asked for): everything a
// translucent wobbly lozenge over neon blobs, rainbow-fringed edges and text,
// presses that jiggle. Dark scheme, since the text is white.
export const GLASS_COLORS = {
  pink: "#ff5ec4",
  cyan: "#3ee8ff",
  yellow: "#ffd23e",
  violet: "#7a5cff",
  mint: "#36ffb0",
  orange: "#ff7a59",
  purple: "#b43cff",
  blue: "#3c7bff",
} as const;

const GLASS_EDGE =
  "inset 0 3px 2px rgba(255, 255, 255, 0.9), inset 8px 0 14px rgba(255, 0, 170, 0.3), inset -8px 0 14px rgba(0, 220, 255, 0.3), 0 0 0 1.5px rgba(255, 255, 255, 0.8)";

const glass: Theme = {
  id: "glass",
  scheme: "dark",
  background: "#5a2a9a",
  card: "rgba(255, 255, 255, 0.2)",
  text: "#ffffff",
  secondaryText: "rgba(255, 255, 255, 0.78)",
  border: "rgba(255, 255, 255, 0.45)",
  // White, since any colour vanishes over the blob of the same colour.
  tint: "#ffffff",
  onTint: "#6a1fa0",
  staleness: {
    fresh: GLASS_COLORS.cyan,
    green: GLASS_COLORS.mint,
    yellow: GLASS_COLORS.yellow,
    orange: "#ff9a3e",
    red: "#ff3e6c",
  },
  series: {
    good: GLASS_COLORS.mint,
    bad: GLASS_COLORS.yellow,
    neutral: "#ffffff",
  },
  success: GLASS_COLORS.mint,
  switchOn: GLASS_COLORS.pink,
  radius: { tile: 26, card: 28, control: 999, button: 999 },
  font: {
    regular: "Fredoka-Medium",
    bold: "Fredoka-Bold",
    scale: 1.02,
    uppercase: false,
    fringe: "rgba(255, 0, 110, 0.65)",
  },
  shadow: {
    raised: `${GLASS_EDGE}, 0 16px 28px -6px rgba(60, 0, 120, 0.5)`,
    pressed: `${GLASS_EDGE}, 0 6px 12px -4px rgba(60, 0, 120, 0.5)`,
    well: "inset 0 2px 8px rgba(60, 0, 120, 0.45), 0 0 0 1.5px rgba(255, 255, 255, 0.6)",
    tint: `${GLASS_EDGE}, 0 0 24px rgba(255, 255, 255, 0.7)`,
  },
  glowingDots: true,
};

/** Glass with Reduce Transparency on: the same look on solid fills. */
const glassOpaque: Theme = {
  ...glass,
  card: "#7a4ab8",
  font: glass.font && { ...glass.font, fringe: undefined },
};

export interface ThemeOption {
  id: ThemeId;
  name: string;
  description: string;
  /** Background, card, tint: the swatch in Settings. */
  swatch: [string, string, string];
}

export const THEME_OPTIONS: readonly ThemeOption[] = [
  {
    id: "standard",
    name: "Standard",
    description: "Follows the system's light or dark setting",
    swatch: ["#f2f2f7", "#ffffff", "#007aff"],
  },
  {
    id: "depth",
    name: "Depth",
    description: "Raised tiles and soft shadows, always light",
    swatch: [depth.background, depth.card, depth.tint],
  },
  {
    id: "console",
    name: "Console",
    description: "A starship's control panel, always dark",
    swatch: ["#000000", CONSOLE_COLORS.lilac, CONSOLE_COLORS.orange],
  },
  {
    id: "grove",
    name: "Grove",
    description: "Wood, linen and leaves, always light",
    swatch: [GROVE_COLORS.wood, GROVE_COLORS.linen, GROVE_COLORS.moss],
  },
  {
    id: "glass",
    name: "Liquid Glass, but too much",
    description: "Everything is glass. Everything. Always dark",
    swatch: [GLASS_COLORS.pink, GLASS_COLORS.cyan, GLASS_COLORS.violet],
  },
];

/** The theme to draw for a setting and the system's current scheme (which
 * only the standard look follows). */
export function resolveTheme(
  id: ThemeId,
  systemScheme: string | null | undefined,
  reduceTransparency = false,
): Theme {
  switch (id) {
    case "standard":
      return systemScheme === "dark" ? standardDark : standardLight;
    case "depth":
      return depth;
    case "console":
      return consoleTheme;
    case "grove":
      return grove;
    case "glass":
      return reduceTransparency ? glassOpaque : glass;
  }
}

/** The scheme to force on the OS-drawn parts, or null to follow the system. */
export function fixedScheme(id: ThemeId): "light" | "dark" | null {
  return id === "standard" ? null : resolveTheme(id, null).scheme;
}
