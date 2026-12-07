import { type ReactNode } from "react";
import {
  StyleSheet,
  View,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from "react-native";

import { useTheme, type Theme } from "./theme";

// The skinned card: lists, chart cards and legends draw on one of these
// instead of a plain View, so a theme's surface (border or shadow, radius)
// changes everywhere at once.
export function Surface(props: {
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
}) {
  const theme = useTheme();
  return (
    <View style={[surfaceStyle(theme), props.style]}>{props.children}</View>
  );
}

export function surfaceStyle(theme: Theme): ViewStyle {
  return {
    backgroundColor: theme.card,
    borderRadius: theme.radius.card,
    // A shadow draws the edge where there is one; a hairline otherwise.
    ...(theme.shadow.raised
      ? { boxShadow: theme.shadow.raised }
      : { borderColor: theme.border, borderWidth: StyleSheet.hairlineWidth }),
  };
}

/** A recessed well for text inputs. */
export function wellStyle(theme: Theme): TextStyle {
  return {
    color: theme.text,
    backgroundColor: theme.card,
    borderRadius: theme.radius.card,
    // Typed text in the theme's face (inputs aren't Text, so Text.tsx
    // doesn't reach them).
    ...(theme.font && { fontFamily: theme.font.regular }),
    ...(theme.shadow.well
      ? { boxShadow: theme.shadow.well }
      : { borderColor: theme.border, borderWidth: StyleSheet.hairlineWidth }),
  };
}

/** The hairline between rows of a list on a Surface. */
export function rowDivider(theme: Theme): ViewStyle {
  return {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: theme.border,
  };
}
