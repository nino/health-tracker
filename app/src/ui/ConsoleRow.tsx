import { Pressable, StyleSheet, View } from "react-native";

import { consoleAge, relativeAge, staleness } from "../lib/staleness";
import { Text } from "./Text";
import { stalenessColor, useTheme } from "./theme";

// The Console theme's take on a tile: a pill band with the item's name, its
// age as a fixed-width readout, and an end cap, both in the recency colour.
export function ConsoleRow(props: {
  title: string;
  band: string;
  lastDate: Date | null;
  now: Date;
  onPress: () => void;
}) {
  const theme = useTheme();
  const color = stalenessColor(staleness(props.lastDate, props.now), theme);
  const age = consoleAge(props.lastDate, props.now);
  const spokenAge = relativeAge(props.lastDate, props.now);
  return (
    <Pressable
      onPress={props.onPress}
      accessibilityRole="button"
      accessibilityLabel={`${props.title}, ${props.lastDate === null ? "never logged" : `last logged ${spokenAge} ago`}`}
      style={styles.row}
    >
      {({ pressed }) => (
        <>
          <View
            style={[
              styles.band,
              { backgroundColor: props.band },
              // Lights up while pressed, as a console key does: no fade.
              pressed && styles.lit,
            ]}
          >
            <Text style={styles.name} numberOfLines={1}>
              {props.title}
            </Text>
          </View>
          <Text style={[styles.age, { color }]}>{age}</Text>
          <View style={[styles.cap, { backgroundColor: color }]} />
        </>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", height: 40, gap: 4 },
  band: {
    flex: 1,
    borderTopLeftRadius: 20,
    borderBottomLeftRadius: 20,
    justifyContent: "center",
    paddingLeft: 16,
  },
  lit: { filter: "brightness(1.35)" },
  name: { color: "#000000", fontSize: 17, fontWeight: "600" },
  age: {
    width: 54,
    alignSelf: "center",
    textAlign: "right",
    fontSize: 20,
    fontWeight: "600",
    fontVariant: ["tabular-nums"],
  },
  cap: { width: 14, borderTopRightRadius: 20, borderBottomRightRadius: 20 },
});
