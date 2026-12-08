import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Pressable, StyleSheet, View, type ViewStyle } from "react-native";

import { saveEntry } from "../app/health";
import { type Metric } from "../catalog";
import { PlainButton, PrimaryButton, TintedButton } from "./Buttons";
import { DateField } from "./DateField";
import { SaveButtonRow } from "./SaveButtonRow";
import { SheetModal } from "./SheetModal";
import { useTheme, type Theme } from "./theme";
import { CONSOLE_COLORS } from "./themes";
import { Text } from "./Text";

export function MetricLogSheet(props: {
  metric: Metric;
  onClose: () => void;
  nextAvailable: boolean;
  onSaveAndNext: () => void;
}) {
  const theme = useTheme();
  const queryClient = useQueryClient();
  const [value, setValue] = useState<number | null>(null);
  const [date, setDate] = useState(() => new Date());

  const save = () => {
    if (value == null) return;
    saveEntry(queryClient, props.metric.id, value, date);
    props.onClose();
  };

  const saveAndNext = () => {
    if (value == null) return;
    saveEntry(queryClient, props.metric.id, value, date);
    props.onSaveAndNext();
  };

  // Console's pills and Grove's pebbles want room: two rows of five.
  const bigKeys = theme.id !== "standard" && theme.id !== "depth";
  const ratings = [];
  for (let r = props.metric.min; r <= props.metric.max; r++) {
    ratings.push(r);
  }

  return (
    <SheetModal
      visible
      title={`${props.metric.icon} ${props.metric.name}`}
      onClose={props.onClose}
      closeLabel={null}
    >
      <View style={styles.readout}>
        <Text style={[styles.value, { color: theme.text }]}>
          {value ?? "–"}
        </Text>
        <Text style={{ color: theme.secondaryText }}>
          {value == null ? "Select a value" : props.metric.describe(value)}
        </Text>
      </View>
      <View style={[styles.ratingRow, bigKeys && styles.ratingGrid]}>
        {ratings.map((rating) => (
          <Pressable
            key={rating}
            onPress={() => setValue(rating)}
            style={[
              styles.rating,
              bigKeys && styles.ratingCell,
              ratingLook(theme, rating),
              rating === value && {
                backgroundColor: theme.tint,
                boxShadow: theme.shadow.tint ?? undefined,
              },
            ]}
          >
            <Text
              style={[
                styles.ratingLabel,
                {
                  color:
                    rating === value || theme.id === "console"
                      ? theme.onTint
                      : theme.text,
                },
              ]}
            >
              {rating}
            </Text>
          </Pressable>
        ))}
      </View>
      <DateField label="Date" value={date} onChange={setDate} />
      <SaveButtonRow>
        <PrimaryButton label="Save" onPress={save} disabled={value == null} />
        <TintedButton
          label="Save & Next"
          onPress={saveAndNext}
          disabled={value == null || !props.nextAvailable}
        />
      </SaveButtonRow>
      <PlainButton label="Cancel" onPress={props.onClose} />
    </SheetModal>
  );
}

const STONES = ["#cbbfa8", "#b9ad96", "#d3c7ae", "#bfb39a", "#c6baa2"];
const PEBBLES: ViewStyle[] = [
  {
    borderTopLeftRadius: 30,
    borderTopRightRadius: 24,
    borderBottomRightRadius: 32,
    borderBottomLeftRadius: 22,
  },
  {
    borderTopLeftRadius: 22,
    borderTopRightRadius: 32,
    borderBottomRightRadius: 24,
    borderBottomLeftRadius: 30,
  },
  {
    borderTopLeftRadius: 32,
    borderTopRightRadius: 27,
    borderBottomRightRadius: 21,
    borderBottomLeftRadius: 28,
  },
];

// Unpicked values: plain keys, raised keys (Depth) or alternating lilac and
// violet pills (Console).
function ratingLook(theme: Theme, rating: number): ViewStyle {
  if (theme.id === "console") {
    return {
      borderRadius: theme.radius.control,
      backgroundColor:
        rating % 2 ? CONSOLE_COLORS.violet : CONSOLE_COLORS.lilac,
    };
  }
  if (theme.id === "grove") {
    // Pebbles: each one a slightly different stone and shape.
    const shape = PEBBLES[rating % PEBBLES.length];
    return {
      ...shape,
      backgroundColor: STONES[rating % STONES.length],
      boxShadow:
        "inset 0 1px 0 rgba(255, 255, 255, 0.55), 0 0 0 1px #857a66, 0 3px 5px rgba(60, 40, 15, 0.3)",
    };
  }
  if (theme.id === "glass") {
    // Bubbles, none of them quite level.
    return {
      borderRadius: theme.radius.control,
      backgroundColor: theme.card,
      boxShadow: theme.shadow.raised ?? undefined,
      transform: [{ rotate: `${((rating * 7) % 5) - 2}deg` }],
    };
  }
  return {
    borderRadius: theme.radius.control,
    backgroundColor: theme.card,
    ...(theme.shadow.raised
      ? { boxShadow: theme.shadow.raised }
      : { borderColor: theme.border, borderWidth: StyleSheet.hairlineWidth }),
  };
}

const styles = StyleSheet.create({
  readout: { alignItems: "center", gap: 4 },
  value: { fontSize: 44, fontWeight: "700" },
  ratingRow: { flexDirection: "row", gap: 4 },
  // Two rows of five big keys in the themed looks (Console's sheets are narrower).
  // (17% leaves room for the gaps down to a 320 pt wide phone.)
  ratingGrid: { flexWrap: "wrap", gap: 5 },
  ratingCell: { flexBasis: "17%", height: 52 },
  rating: {
    flex: 1,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  ratingLabel: { fontSize: 17, fontWeight: "600" },
});
