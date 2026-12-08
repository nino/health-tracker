import { Pressable, StyleSheet, type ViewStyle } from "react-native";

import { CONSOLE_COLORS, GROVE_COLORS, type Theme } from "./themes";
import { Text } from "./Text";
import { useTheme } from "./theme";

// Console buttons are flat pills, label pushed to the right end, that light
// up while pressed instead of fading; the other themes fade.
function pressedStyle(theme: Theme, pressed: boolean): ViewStyle | false {
  if (!pressed) return false;
  if (theme.id === "console") return { filter: "brightness(1.35)" };
  return styles.pressed;
}

const consoleShape: ViewStyle = { alignItems: "flex-end", paddingRight: 24 };

export function PrimaryButton(props: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
}) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={props.onPress}
      disabled={props.disabled}
      style={({ pressed }) => [
        styles.primary,
        {
          backgroundColor: theme.tint,
          borderRadius: theme.radius.button,
          boxShadow: theme.shadow.tint ?? undefined,
        },
        theme.id === "console" && consoleShape,
        pressedStyle(theme, pressed),
        props.disabled && styles.disabled,
      ]}
    >
      <Text style={[styles.primaryLabel, { color: theme.onTint }]}>
        {props.label}
      </Text>
    </Pressable>
  );
}

// iOS-style "tinted" button: tint at low opacity behind tinted text. Depth
// raises it as a white key; Console makes it a peach pill.
export function TintedButton(props: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
}) {
  const theme = useTheme();
  const look: ViewStyle =
    theme.id === "console"
      ? { ...consoleShape, backgroundColor: CONSOLE_COLORS.peach }
      : theme.id === "grove"
        ? {
            backgroundColor: GROVE_COLORS.wood,
            boxShadow: `inset 0 1px 0 rgba(255, 255, 255, 0.3), 0 0 0 1px ${GROVE_COLORS.woodDark}, 0 2px 4px rgba(60, 35, 10, 0.35)`,
          }
        : theme.shadow.raised
          ? { backgroundColor: theme.card, boxShadow: theme.shadow.raised }
          : { backgroundColor: `${theme.tint}26` };
  return (
    <Pressable
      onPress={props.onPress}
      disabled={props.disabled}
      style={({ pressed }) => [
        styles.primary,
        { borderRadius: theme.radius.button },
        look,
        pressedStyle(theme, pressed),
        props.disabled && styles.disabled,
      ]}
    >
      <Text
        style={[
          styles.primaryLabel,
          {
            color:
              theme.id === "console"
                ? theme.onTint
                : theme.id === "grove"
                  ? GROVE_COLORS.cream
                  : theme.tint,
          },
        ]}
      >
        {props.label}
      </Text>
    </Pressable>
  );
}

export function PlainButton(props: { label: string; onPress: () => void }) {
  const theme = useTheme();
  if (theme.id === "console") {
    return (
      <Pressable
        onPress={props.onPress}
        style={({ pressed }) => [
          styles.consolePlain,
          consoleShape,
          pressedStyle(theme, pressed),
        ]}
      >
        <Text style={[styles.primaryLabel, { color: theme.onTint }]}>
          {props.label}
        </Text>
      </Pressable>
    );
  }
  return (
    <Pressable
      onPress={props.onPress}
      style={({ pressed }) => [styles.plain, pressed && styles.pressed]}
    >
      <Text
        style={[
          styles.plainLabel,
          theme.id === "grove"
            ? { color: theme.secondaryText, fontWeight: "700" }
            : { color: theme.tint },
        ]}
      >
        {props.label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  primary: { height: 50, alignItems: "center", justifyContent: "center" },
  primaryLabel: { fontSize: 17, fontWeight: "600" },
  plain: { alignItems: "center", paddingVertical: 8 },
  plainLabel: { fontSize: 17 },
  consolePlain: {
    height: 44,
    borderRadius: 22,
    justifyContent: "center",
    backgroundColor: CONSOLE_COLORS.rust,
  },
  pressed: { opacity: 0.7 },
  disabled: { opacity: 0.4 },
});
