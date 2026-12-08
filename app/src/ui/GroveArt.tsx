import { type ReactNode } from "react";
import { Pressable, StyleSheet, View, type ViewStyle } from "react-native";
import Svg, {
  Defs,
  Ellipse,
  LinearGradient,
  Path,
  Pattern,
  Rect,
  Stop,
} from "react-native-svg";

import { Text } from "./Text";
import { GROVE_COLORS } from "./themes";

// The Grove theme's drawn pieces, all vector (no bitmaps): the wood of its
// header bars and buttons, the linen ground, the leaf that shows recency.

/** Deterministic pseudo-random numbers, so the grain is the same on every
 * render and every launch. */
function random(seed: number) {
  let s = seed;
  return () => {
    s = (s * 9301 + 49297) % 233280;
    return s / 233280;
  };
}

/** Wavy grain lines across a 400-wide box, plus a knot or two. */
function grain(height: number, seed: number) {
  const next = random(seed);
  const lines: { d: string; width: number; opacity: number }[] = [];
  for (let y = 2; y < height; y += 2 + next() * 4) {
    const wobble = 1 + next() * 3;
    const a = y + (next() - 0.5) * wobble;
    const b = y + (next() - 0.5) * wobble;
    const c = y + (next() - 0.5) * wobble;
    lines.push({
      d: `M0 ${y.toFixed(1)} C 100 ${a.toFixed(1)}, 200 ${b.toFixed(1)}, 300 ${c.toFixed(1)} S 400 ${y.toFixed(1)}, 420 ${y.toFixed(1)}`,
      width: 0.5 + next() * 1.6,
      opacity: 0.12 + next() * 0.28,
    });
  }
  const knots = [{ cx: 60 + next() * 280, cy: height * (0.3 + next() * 0.4) }];
  return { lines, knots };
}

/** A carved wood band with its children on top (the header bar). */
export function WoodPanel(props: {
  style?: ViewStyle;
  seed?: number;
  children: ReactNode;
}) {
  const height = 120;
  const { lines, knots } = grain(height, props.seed ?? 7);
  return (
    <View style={[styles.wood, props.style]}>
      <Svg
        style={StyleSheet.absoluteFill}
        width="100%"
        height="100%"
        viewBox={`0 0 400 ${height}`}
        preserveAspectRatio="none"
      >
        <Defs>
          <LinearGradient id="woodShade" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor="#ffffff" stopOpacity={0.18} />
            <Stop offset="0.5" stopColor="#ffffff" stopOpacity={0} />
            <Stop offset="1" stopColor="#000000" stopOpacity={0.25} />
          </LinearGradient>
        </Defs>
        {lines.map((line, i) => (
          <Path
            key={i}
            d={line.d}
            stroke="#3b2210"
            strokeOpacity={line.opacity}
            strokeWidth={line.width}
            fill="none"
          />
        ))}
        {knots.map((knot, i) => (
          <Ellipse
            key={i}
            cx={knot.cx}
            cy={knot.cy}
            rx={14}
            ry={4}
            fill="none"
            stroke="#3b2210"
            strokeOpacity={0.35}
            strokeWidth={1.5}
          />
        ))}
        <Rect width="400" height={height} fill="url(#woodShade)" />
      </Svg>
      {props.children}
    </View>
  );
}

/** The linen ground: a fine cross-weave behind everything. */
export function Linen() {
  return (
    <Svg
      style={StyleSheet.absoluteFill}
      width="100%"
      height="100%"
      pointerEvents="none"
    >
      <Defs>
        <Pattern id="linen" width="3" height="3" patternUnits="userSpaceOnUse">
          <Rect width="3" height="1" fill={GROVE_COLORS.linenThread} />
          <Rect width="1" height="3" fill={GROVE_COLORS.linenThread} />
        </Pattern>
      </Defs>
      <Rect width="100%" height="100%" fill="url(#linen)" fillOpacity={0.55} />
    </Svg>
  );
}

/** A leaf in the recency colour, with a darker edge and midrib. */
export function Leaf(props: { color: string; size?: number }) {
  const size = props.size ?? 13;
  const edge = darken(props.color, 0.45);
  return (
    <Svg width={size * 1.15} height={size} viewBox="0 0 30 26">
      <Path
        d="M2 24 C 2 10 12 2 28 2 C 28 16 18 24 2 24 Z"
        fill={props.color}
        stroke={edge}
        strokeWidth={1.5}
      />
      <Path d="M3 23 L 20 9" stroke={edge} strokeWidth={1.5} fill="none" />
    </Svg>
  );
}

/** A small bevelled wooden button for header bars. */
export function WoodButton(props: {
  label: string;
  accessibilityLabel?: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={props.onPress}
      hitSlop={6}
      accessibilityRole="button"
      accessibilityLabel={props.accessibilityLabel ?? props.label}
      style={({ pressed }) => [styles.woodButton, pressed && styles.pressedIn]}
    >
      <Text style={styles.woodButtonLabel}>{props.label}</Text>
    </Pressable>
  );
}

/** A colour darkened towards black by `amount` (0–1). */
export function darken(hex: string, amount: number): string {
  const n = parseInt(hex.slice(1), 16);
  const channel = (shift: number) =>
    Math.round(((n >> shift) & 255) * (1 - amount))
      .toString(16)
      .padStart(2, "0");
  return `#${channel(16)}${channel(8)}${channel(0)}`;
}

/** Engraved cream text on wood. */
export const woodText = {
  color: GROVE_COLORS.cream,
  textShadowColor: "rgba(30, 12, 0, 0.7)",
  textShadowOffset: { width: 0, height: -1 },
  textShadowRadius: 0,
} as const;

const styles = StyleSheet.create({
  wood: {
    backgroundColor: GROVE_COLORS.wood,
    overflow: "hidden",
    borderBottomWidth: 1,
    borderBottomColor: "#2c1a0c",
    boxShadow: "0 3px 8px rgba(40, 20, 0, 0.45)",
    zIndex: 1,
  },
  woodButton: {
    minWidth: 38,
    height: 32,
    paddingHorizontal: 9,
    borderRadius: 7,
    borderWidth: 1,
    borderColor: "#3a210c",
    backgroundColor: "#7a4e27",
    alignItems: "center",
    justifyContent: "center",
    boxShadow:
      "inset 0 1px 0 rgba(255, 255, 255, 0.25), 0 1px 0 rgba(255, 235, 200, 0.3)",
  },
  pressedIn: {
    boxShadow: "inset 0 2px 4px rgba(0, 0, 0, 0.45)",
    backgroundColor: "#6a4220",
  },
  woodButtonLabel: { fontSize: 16, fontWeight: "700", ...woodText },
});
