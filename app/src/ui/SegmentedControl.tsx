import { Pressable, StyleSheet, View } from "react-native";

import { useTheme } from "./theme";
import { Text } from "./Text";

// iOS-style segmented control: a bordered track of equal-width segments,
// selected one filled with the tint.
export function SegmentedControl<Id extends string>(props: {
  segments: readonly { id: Id; label: string }[];
  value: Id;
  onChange: (id: Id) => void;
}) {
  const theme = useTheme();
  return (
    <View
      style={[
        styles.track,
        {
          backgroundColor: theme.card,
          borderColor: theme.border,
          borderRadius: theme.radius.control + 2,
          boxShadow: theme.shadow.well ?? undefined,
        },
      ]}
    >
      {props.segments.map((segment) => {
        const selected = segment.id === props.value;
        return (
          <Pressable
            key={segment.id}
            onPress={() => props.onChange(segment.id)}
            style={[
              styles.segment,
              { borderRadius: theme.radius.control },
              selected && {
                backgroundColor: theme.tint,
                boxShadow: theme.shadow.tint ?? undefined,
              },
            ]}
          >
            <Text
              style={[
                styles.label,
                { color: selected ? theme.onTint : theme.text },
                selected && styles.selectedLabel,
              ]}
            >
              {segment.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    flexDirection: "row",
    borderWidth: StyleSheet.hairlineWidth,
    overflow: "hidden",
    padding: 2,
    gap: 2,
  },
  segment: { flex: 1, alignItems: "center", paddingVertical: 8 },
  label: { fontSize: 14 },
  selectedLabel: { fontWeight: "600" },
});
