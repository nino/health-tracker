import { createContext, useContext } from "react";
import {
  StyleSheet,
  Text as NativeText,
  type TextProps,
  type TextStyle,
} from "react-native";

import { useTheme } from "./theme";

// Text in the theme's font. React Native has no font inheritance outside
// nested Text, so every UI file imports Text from here rather than from
// react-native. A theme without its own font (Standard, Depth) gets the
// plain component, untouched.

const NestedText = createContext(false);

const DEFAULT_FONT_SIZE = 14; // React Native's own

export function Text(props: TextProps) {
  const theme = useTheme();
  const nested = useContext(NestedText);
  const font = theme.font;
  if (font === null) return <NativeText {...props} />;

  const flat: TextStyle = StyleSheet.flatten(props.style) ?? {};
  // Custom fonts ship one file per weight, and Android ignores fontWeight
  // for them, so the weight picks the file.
  const weight =
    flat.fontWeight === "bold" ? 700 : Number(flat.fontWeight ?? 400);
  const override: TextStyle = {
    fontFamily: weight >= 600 ? font.bold : font.regular,
    fontWeight: "normal",
  };
  if (font.uppercase) override.textTransform = "uppercase";
  if (font.fringe !== undefined && !nested) {
    override.textShadowColor = font.fringe;
    override.textShadowOffset = { width: -1.5, height: 0 };
    override.textShadowRadius = 0;
  }
  // A nested Text without a size inherits its parent's (already scaled) one.
  if (flat.fontSize !== undefined || !nested) {
    override.fontSize = (flat.fontSize ?? DEFAULT_FONT_SIZE) * font.scale;
  }
  if (flat.lineHeight !== undefined) {
    override.lineHeight = flat.lineHeight * font.scale;
  }
  return (
    <NestedText.Provider value>
      <NativeText {...props} style={[props.style, override]} />
    </NestedText.Provider>
  );
}
