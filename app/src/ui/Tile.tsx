import {
  Pressable,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";

import { relativeAge, staleness } from "../lib/staleness";
import { stalenessColor, useTheme, type Theme } from "./theme";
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
    <Pressable
      onPress={props.onPress}
      style={({ pressed }) => tileStyle(theme, pressed)}
    >
      <Text style={styles.icon}>{props.icon}</Text>
      <View style={styles.textColumn}>
        <Text style={[styles.title, { color: theme.text }]} numberOfLines={2}>
          {props.title}
        </Text>
        <View style={styles.ageRow}>
          <View
            style={[styles.dot, dotStyle(stalenessColor(bucket, theme), theme)]}
          />
          <Text style={[styles.age, { color: theme.secondaryText }]}>
            {relativeAge(props.lastDate, props.now)}
          </Text>
        </View>
      </View>
    </Pressable>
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
    <Pressable
      onPress={props.onPress}
      style={({ pressed }) => tileStyle(theme, pressed)}
    >
      <Text style={styles.icon}>{props.icon}</Text>
      <View style={styles.textColumn}>
        <Text style={[styles.title, { color: theme.text }]}>{props.title}</Text>
      </View>
    </Pressable>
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

export function dotStyle(color: string, theme: Theme): ViewStyle {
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
  dot: { width: 8, height: 8, borderRadius: 4 },
  age: { fontSize: 12 },
});
