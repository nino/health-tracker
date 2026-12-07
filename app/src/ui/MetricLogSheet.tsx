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
      <View
        style={[styles.ratingRow, theme.id === "console" && styles.ratingGrid]}
      >
        {ratings.map((rating) => (
          <Pressable
            key={rating}
            onPress={() => setValue(rating)}
            style={[
              styles.rating,
              theme.id === "console" && styles.ratingCell,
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
  // Console: two rows of five big pills (its sheets are narrower).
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
