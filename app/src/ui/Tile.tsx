import { type ReactNode } from "react";
import {
  Pressable,
  StyleSheet,
  View,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from "react-native";

import { relativeAge, staleness } from "../lib/staleness";
import { glassTilt, WobblePressable } from "./GlassArt";
import { Leaf } from "./GroveArt";
import { stalenessColor, useTheme, type Theme } from "./theme";
import { GROVE_COLORS } from "./themes";
import { Text } from "./Text";

export function Tile(props: {
  title: string;
  icon: string;
  lastDate: Date | null;
  now: Date;
  onPress: () => void;
}) {
  const theme = useTheme();
  const bucket = staleness(props.lastDate, props.now);
  return (
    <TilePressable title={props.title} onPress={props.onPress}>
      <TileIcon icon={props.icon} />
      <View style={styles.textColumn}>
        <Text style={titleStyle(theme)} numberOfLines={2}>
          {props.title}
        </Text>
        <View style={styles.ageRow}>
          <RecencyMark color={stalenessColor(bucket, theme)} />
          <Text style={[styles.age, { color: theme.secondaryText }]}>
            {relativeAge(props.lastDate, props.now)}
          </Text>
        </View>
      </View>
    </TilePressable>
  );
}

// A plain tile without recency (the Random button).
export function PlainTile(props: {
  title: string;
  icon: string;
  onPress: () => void;
}) {
  const theme = useTheme();
  return (
    <TilePressable title={props.title} onPress={props.onPress}>
      <TileIcon icon={props.icon} />
      <View style={styles.textColumn}>
        <Text style={titleStyle(theme)}>{props.title}</Text>
      </View>
    </TilePressable>
  );
}

// Glass tiles lean and wobble; every other look presses plainly.
function TilePressable(props: {
  title: string;
  onPress: () => void;
  children: ReactNode;
}) {
  const theme = useTheme();
  if (theme.id === "glass") {
    return (
      <WobblePressable
        onPress={props.onPress}
        style={tileStyle(theme, false)}
        tilt={glassTilt(props.title)}
      >
        {props.children}
      </WobblePressable>
    );
  }
  return (
    <Pressable
      onPress={props.onPress}
      style={({ pressed }) => tileStyle(theme, pressed)}
    >
      {props.children}
    </Pressable>
  );
}

// Grove sets the emoji in a stitched leather well.
function TileIcon(props: { icon: string }) {
  const theme = useTheme();
  if (theme.id !== "grove")
    return <Text style={styles.icon}>{props.icon}</Text>;
  return (
    <View style={styles.well}>
      <Text style={styles.wellIcon}>{props.icon}</Text>
    </View>
  );
}

function titleStyle(theme: Theme): TextStyle[] {
  return [
    styles.title,
    { color: theme.text },
    // Grove names its tiles in the bold serif.
    theme.id === "grove" ? styles.serifTitle : {},
  ];
}

/** The recency dot; a leaf in Grove, turning from spring green to autumn
 * red. */
export function RecencyMark(props: { color: string; size?: number }) {
  const theme = useTheme();
  if (theme.id === "grove") {
    return <Leaf color={props.color} size={props.size ?? 11} />;
  }
  const size = props.size ?? 8;
  return (
    <View
      style={[
        { width: size, height: size, borderRadius: size / 2 },
        dotStyle(props.color, theme),
      ]}
    />
  );
}

function tileStyle(theme: Theme, pressed: boolean): StyleProp<ViewStyle> {
  const raised = theme.shadow.raised;
  return [
    styles.card,
    { backgroundColor: theme.card, borderRadius: theme.radius.tile },
    raised
      ? // Depth: a raised key that sinks in when pressed.
        { boxShadow: pressed ? (theme.shadow.pressed ?? raised) : raised }
      : { borderColor: theme.border, borderWidth: StyleSheet.hairlineWidth },
    pressed && !raised && styles.pressed,
  ];
}

function dotStyle(color: string, theme: Theme): ViewStyle {
  return theme.glowingDots
    ? {
        backgroundColor: color,
        boxShadow: `0 0 0 2px ${color}33, 0 0 8px ${color}`,
      }
    : { backgroundColor: color };
}

const styles = StyleSheet.create({
  card: {
    width: "48.5%",
    minHeight: 64,
    paddingHorizontal: 14,
    paddingVertical: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  pressed: { opacity: 0.7, transform: [{ scale: 0.98 }] },
  icon: { fontSize: 22, width: 28, textAlign: "center" },
  textColumn: { flex: 1, gap: 3 },
  title: { fontWeight: "500" },
  ageRow: { flexDirection: "row", alignItems: "center", gap: 4 },
  well: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1.5,
    borderStyle: "dashed",
    borderColor: GROVE_COLORS.stitch,
    backgroundColor: "#f1e4c6",
    alignItems: "center",
    justifyContent: "center",
    boxShadow: "0 0 0 3px #f1e4c6, inset 0 1px 2px rgba(80, 55, 20, 0.25)",
  },
  wellIcon: { fontSize: 18 },
  serifTitle: { fontWeight: "700", fontSize: 16 },
  age: { fontSize: 12 },
});
