import { createContext, useContext, useState, type ReactNode } from "react";
import {
  Animated,
  Platform,
  Pressable,
  StyleSheet,
  View,
  useWindowDimensions,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Text } from "./Text";
import { CONSOLE_COLORS } from "./themes";
import { useMountEffect } from "./useMountEffect";
import { useReduceMotion } from "./useReduceMotion";

// The Console theme's screen chrome: an elbow across the top that bends into
// a column of coloured blocks down the left (the sidebar, whose blocks can
// be buttons), a bar along the bottom, and the content to the right.
//
// Its motion is its own, not iOS's: an 80s computer graphic. Everything runs
// linearly (no easing, no springs) and in visible steps, as if drawn at a low
// frame rate: the elbow bar extends from the left, the sidebar blocks light
// up one by one, the bottom bar extends, and a scan line wipes the content
// in from the top. Closing is a hard cut, like a screen switching off.
// (Nino: "no easing, just linear interpolation … like old 80s computer
// animations".)

const useNativeDriver = Platform.OS !== "web";

/** Frames per second of the stepped look. */
const FPS = 15;
const SWEEP_MS = 480;

/** Linear progress, held still between frames: no easing, only steps. */
export function steppedLinear(frames: number) {
  return (t: number) => Math.floor(t * frames) / frames;
}

/** A delay before a frame starts drawing itself: Save & Next sets it so the
 * next card waits until the saved one has blinked out. */
export const ConsoleSweepDelay = createContext(0);

export interface SidebarBlock {
  label: string;
  color: string;
  /** Fixed height; the last block without one fills the rest. */
  height?: number;
  onPress?: () => void;
  accessibilityLabel?: string;
}

export function ConsoleFrame(props: {
  title: string;
  /** The elbow's colour. */
  accent: string;
  sidebar: SidebarBlock[];
  footerText?: string;
  /** Draws itself in on mount; false for the main screen, which must look
   * finished on its first frame. */
  animate: boolean;
  /** Clears the status bar; false inside an iOS page sheet, which already
   * sits below it. */
  insetTop?: boolean;
  children: ReactNode;
}) {
  const insets = useSafeAreaInsets();
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const delay = useContext(ConsoleSweepDelay);
  const reduceMotion = useReduceMotion();
  const [progress] = useState(() => new Animated.Value(props.animate ? 0 : 1));

  useMountEffect(() => {
    if (!props.animate) return;
    const animation = Animated.sequence([
      Animated.delay(delay),
      Animated.timing(progress, {
        toValue: 1,
        duration: SWEEP_MS,
        easing: steppedLinear(Math.round((SWEEP_MS / 1000) * FPS)),
        useNativeDriver,
      }),
    ]);
    animation.start();
    return () => animation.stop();
  });

  // With Reduce Motion everything is simply there (the sweep still runs,
  // unseen, so a flip mid-way needs no special case).
  const still = reduceMotion || !props.animate;
  // A black cover sliding off to the right uncovers what it lies on, so the
  // bars extend from the left without their text being squashed.
  const wipe = (from: number, to: number) =>
    still ? null : (
      <Animated.View
        pointerEvents="none"
        style={[
          styles.wipe,
          {
            transform: [
              {
                translateX: progress.interpolate({
                  inputRange: [from, to],
                  outputRange: [0, windowWidth],
                  extrapolate: "clamp",
                }),
              },
            ],
          },
        ]}
      />
    );
  const lightUp = (at: number) =>
    still
      ? {}
      : {
          opacity: progress.interpolate({
            inputRange: [at, at + 0.001],
            outputRange: [0, 1],
            extrapolate: "clamp",
          }),
        };

  return (
    <View
      style={[
        styles.frame,
        {
          paddingTop: (props.insetTop === false ? 0 : insets.top) + 8,
          paddingBottom: Math.max(insets.bottom, 12),
        },
      ]}
    >
      <View style={styles.header}>
        <View style={[styles.elbow, { backgroundColor: props.accent }]} />
        <View style={[styles.headerBar, { backgroundColor: props.accent }]}>
          <View style={styles.elbowInner} />
          <View style={styles.headerCap} />
          <Text
            style={[styles.title, { color: props.accent }]}
            numberOfLines={1}
            accessibilityRole="header"
          >
            {props.title}
          </Text>
        </View>
        {wipe(0, 0.35)}
      </View>

      <View style={styles.body}>
        <View style={styles.sidebar}>
          {props.sidebar.map((block, index) => {
            const style = [
              styles.block,
              block.height !== undefined
                ? { height: block.height }
                : styles.fill,
              { backgroundColor: block.color },
            ];
            const label = (
              <Text style={styles.blockLabel} numberOfLines={1}>
                {block.label}
              </Text>
            );
            return (
              <Animated.View
                key={`${index}:${block.label}`}
                style={[
                  block.height === undefined && styles.fill,
                  lightUp(0.2 + 0.08 * index),
                ]}
              >
                {block.onPress ? (
                  <Pressable
                    onPress={block.onPress}
                    accessibilityRole="button"
                    accessibilityLabel={block.accessibilityLabel ?? block.label}
                    style={({ pressed }) => [style, pressed && styles.lit]}
                  >
                    {label}
                  </Pressable>
                ) : (
                  <View style={style}>{label}</View>
                )}
              </Animated.View>
            );
          })}
        </View>
        <View style={styles.content}>
          {props.children}
          {!still && (
            // The scan line: a black curtain with a lit edge, wiping
            // downwards to uncover the content.
            <Animated.View
              pointerEvents="none"
              style={[
                styles.curtain,
                { borderTopColor: props.accent },
                {
                  transform: [
                    {
                      translateY: progress.interpolate({
                        inputRange: [0.45, 1],
                        outputRange: [0, windowHeight],
                        extrapolate: "clamp",
                      }),
                    },
                  ],
                },
              ]}
            />
          )}
        </View>
      </View>

      <View style={styles.footer}>
        <View style={[styles.footerElbow, { backgroundColor: props.accent }]} />
        <View style={[styles.footerBar, { backgroundColor: props.accent }]}>
          {props.footerText !== undefined && (
            <Text style={styles.footerText} numberOfLines={1}>
              {props.footerText}
            </Text>
          )}
        </View>
        <View style={styles.footerCap} />
        {wipe(0.3, 0.6)}
      </View>
    </View>
  );
}

/** One of the palette's colours for a title, so each sheet keeps its own. */
export function consoleAccent(title: string): string {
  const accents = [
    CONSOLE_COLORS.lilac,
    CONSOLE_COLORS.violet,
    CONSOLE_COLORS.peach,
    CONSOLE_COLORS.orange,
    CONSOLE_COLORS.gold,
  ];
  let hash = 0;
  for (const char of title) hash = (hash * 31 + char.charCodeAt(0)) % 9973;
  return accents[hash % accents.length];
}

const SIDEBAR = 88;

const styles = StyleSheet.create({
  frame: { flex: 1, backgroundColor: "#000000", paddingHorizontal: 12, gap: 6 },
  header: { flexDirection: "row", height: 64 },
  elbow: { width: SIDEBAR, height: 64, borderTopLeftRadius: 40 },
  headerBar: { flex: 1 },
  // Black inset under the bar: its rounded corner is the elbow's inner curve.
  elbowInner: {
    position: "absolute",
    left: 0,
    top: 18,
    right: 0,
    bottom: 0,
    backgroundColor: "#000000",
    borderTopLeftRadius: 20,
  },
  headerCap: {
    position: "absolute",
    right: 0,
    top: 0,
    width: 52,
    height: 18,
    backgroundColor: CONSOLE_COLORS.lilac,
    borderLeftWidth: 5,
    borderLeftColor: "#000000",
  },
  title: {
    position: "absolute",
    right: 0,
    left: 24,
    bottom: -4,
    textAlign: "right",
    fontSize: 30,
    fontWeight: "700",
    letterSpacing: 1,
  },
  body: { flex: 1, flexDirection: "row", gap: 10, minHeight: 0 },
  sidebar: { width: SIDEBAR, gap: 5 },
  block: {
    justifyContent: "flex-end",
    alignItems: "flex-end",
    paddingHorizontal: 8,
    paddingBottom: 4,
  },
  fill: { flex: 1 },
  lit: { filter: "brightness(1.35)" },
  blockLabel: { color: "#000000", fontSize: 14, fontWeight: "600" },
  content: { flex: 1, minWidth: 0, overflow: "hidden" },
  wipe: {
    position: "absolute",
    left: 0,
    top: 0,
    bottom: 0,
    right: -2000,
    backgroundColor: "#000000",
  },
  curtain: {
    position: "absolute",
    left: 0,
    right: 0,
    top: 0,
    bottom: -2000,
    backgroundColor: "#000000",
    borderTopWidth: 2,
  },
  footer: { flexDirection: "row", height: 24, gap: 5 },
  footerElbow: { width: SIDEBAR, borderBottomLeftRadius: 24 },
  footerBar: { flex: 1, justifyContent: "center", paddingLeft: 8 },
  footerText: { color: "#000000", fontSize: 12 },
  footerCap: {
    width: 40,
    backgroundColor: CONSOLE_COLORS.violet,
    borderTopRightRadius: 12,
    borderBottomRightRadius: 12,
  },
});
