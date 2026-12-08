import { useEffectEvent, useState, type ReactNode } from "react";
import {
  Animated,
  Easing,
  Pressable,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import Svg, { Circle, Defs, RadialGradient, Stop } from "react-native-svg";

import { Text } from "./Text";
import { useTheme } from "./theme";
import { GLASS_COLORS } from "./themes";
import { useMountEffect } from "./useMountEffect";
import { useReduceMotion } from "./useReduceMotion";

// The "Liquid Glass, but too much" theme's pieces: neon blobs drifting
// behind everything, presses that wobble, and a performance readout that
// brags about nothing. No blur: a live blur behind every tile would cost
// real frames, and the joke works without it.

const BLOBS = [
  { color: GLASS_COLORS.pink, x: "-10%", y: "-6%", size: 340, drift: 40 },
  { color: GLASS_COLORS.cyan, x: "45%", y: "18%", size: 300, drift: -50 },
  { color: GLASS_COLORS.yellow, x: "-5%", y: "52%", size: 280, drift: 36 },
  { color: GLASS_COLORS.violet, x: "40%", y: "70%", size: 360, drift: -44 },
  { color: GLASS_COLORS.mint, x: "20%", y: "88%", size: 240, drift: 30 },
] as const;

/** Fills its parent with slowly drifting neon blobs (still under Reduce
 * Motion). Remounted when Reduce Motion changes, so the drift starts or
 * stops with it (its first value may arrive after the first render). */
export function GlassBackdrop() {
  const reduceMotion = useReduceMotion();
  return <Blobs key={reduceMotion ? "still" : "drift"} still={reduceMotion} />;
}

function Blobs(props: { still: boolean }) {
  const reduceMotion = props.still;
  const phase = useState(() => new Animated.Value(0))[0];
  const startDrift = useEffectEvent(() => {
    if (reduceMotion) return null;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(phase, {
          toValue: 1,
          duration: 9000,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(phase, {
          toValue: 0,
          duration: 9000,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ]),
    );
    loop.start();
    return loop;
  });
  useMountEffect(() => {
    const loop = startDrift();
    return () => loop?.stop();
  });
  return (
    <View
      style={[StyleSheet.absoluteFill, styles.backdrop]}
      pointerEvents="none"
    >
      {BLOBS.map((blob, i) => (
        <Animated.View
          key={blob.color}
          style={{
            position: "absolute",
            left: blob.x,
            top: blob.y,
            width: blob.size,
            height: blob.size,
            transform: reduceMotion
              ? []
              : [
                  {
                    translateX: phase.interpolate({
                      inputRange: [0, 1],
                      outputRange: [0, blob.drift],
                    }),
                  },
                  {
                    translateY: phase.interpolate({
                      inputRange: [0, 1],
                      outputRange: [0, i % 2 === 0 ? -blob.drift : blob.drift],
                    }),
                  },
                ],
          }}
        >
          <Svg width="100%" height="100%" viewBox="0 0 100 100">
            <Defs>
              <RadialGradient id={`blob${i}`} cx="50%" cy="50%" r="50%">
                <Stop offset="0" stopColor={blob.color} stopOpacity={0.95} />
                <Stop offset="0.55" stopColor={blob.color} stopOpacity={0.5} />
                <Stop offset="1" stopColor={blob.color} stopOpacity={0} />
              </RadialGradient>
            </Defs>
            <Circle cx="50" cy="50" r="50" fill={`url(#blob${i})`} />
          </Svg>
        </Animated.View>
      ))}
    </View>
  );
}

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

/** A Pressable that squishes on touch and jiggles back like a jelly
 * (a plain fade under Reduce Motion). */
export function WobblePressable(props: {
  onPress: () => void;
  style: StyleProp<ViewStyle>;
  /** Degrees; each tile leans a little differently. */
  tilt: number;
  accessibilityLabel?: string;
  children: ReactNode;
}) {
  const reduceMotion = useReduceMotion();
  const squish = useState(() => new Animated.Value(0))[0];
  const [pressed, setPressed] = useState(false);
  const to = (value: number, bouncy: boolean) => {
    setPressed(value === 1);
    if (reduceMotion) return;
    Animated.spring(squish, {
      toValue: value,
      useNativeDriver: true,
      friction: bouncy ? 3 : 8,
      tension: bouncy ? 160 : 300,
    }).start();
  };
  const transform = [
    {
      scaleX: squish.interpolate({
        inputRange: [-1, 0, 1],
        outputRange: [0.94, 1, 1.06],
      }),
    },
    {
      scaleY: squish.interpolate({
        inputRange: [-1, 0, 1],
        outputRange: [1.06, 1, 0.9],
      }),
    },
    { rotate: `${props.tilt}deg` },
  ];
  return (
    // One animated Pressable carrying the whole tile style, so the tile's
    // padding is part of the touch target too.
    <AnimatedPressable
      onPress={props.onPress}
      onPressIn={() => to(1, false)}
      onPressOut={() => to(0, true)}
      accessibilityRole="button"
      accessibilityLabel={props.accessibilityLabel}
      style={[
        props.style,
        { transform },
        reduceMotion && pressed && styles.faded,
      ]}
    >
      {props.children}
    </AnimatedPressable>
  );
}

/** The made-up performance readout under the main screen's title. */
export function RefractionReadout() {
  const theme = useTheme();
  return (
    <View style={[styles.pill, { boxShadow: theme.shadow.raised ?? "" }]}>
      <Text style={[styles.pillText, { color: theme.text }]}>
        Refraction quality: Unhinged ✦ 38 fps
      </Text>
    </View>
  );
}

/** A tile's lean, from its title, so it stays put across renders. */
export function glassTilt(title: string): number {
  let hash = 0;
  for (const char of title) hash = (hash * 31 + char.charCodeAt(0)) | 0;
  return ((Math.abs(hash) % 7) - 3) * 0.6;
}

const styles = StyleSheet.create({
  backdrop: { overflow: "hidden" },
  faded: { opacity: 0.7 },
  pill: {
    alignSelf: "flex-start",
    marginHorizontal: 16,
    marginBottom: 12,
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: "rgba(255, 255, 255, 0.18)",
  },
  pillText: { fontSize: 12 },
});
