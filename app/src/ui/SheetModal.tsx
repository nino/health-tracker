import { createContext, useContext, useState, type ReactNode } from "react";
import {
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ConsoleFrame, consoleAccent, type SidebarBlock } from "./ConsoleFrame";
import { GlassBackdrop } from "./GlassArt";
import { Linen, WoodButton, WoodPanel, woodText } from "./GroveArt";
import { ScrollLockContext } from "./scrollLock";
import { useTheme } from "./theme";
import { CONSOLE_COLORS } from "./themes";
import { Text } from "./Text";

// Set by a host that owns the Modal itself (SheetDeck, for the Save & Next
// chain): sheets inside it render only their frame, so swapping one log
// sheet for the next animates inside a single presented modal instead of
// a full native dismiss followed by a full native present.
export const HostedSheetContext = createContext(false);

// Shared sheet shell: title bar, scrollable content. Sheets with a primary
// action (the log sheets) render their own Save/Cancel buttons in the
// content and pass closeLabel={null}; passive sheets keep a header button.
export function SheetModal(props: {
  visible: boolean;
  title: string;
  onClose: () => void;
  /** Header close-button label; null hides the header button entirely. */
  closeLabel?: string | null;
  children: ReactNode;
}) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const closeLabel = props.closeLabel === undefined ? "Done" : props.closeLabel;
  const consoleLook = theme.id === "console";
  const groveLook = theme.id === "grove";
  const glassLook = theme.id === "glass";
  // Fixed when the sheet opens: iOS can't switch a presented modal between
  // a page sheet and full screen (Settings stays a page sheet when the look
  // is changed from inside it, until it closes).
  const [fullScreen] = useState(consoleLook);
  // iOS pageSheet floats below the status bar; Android modals (and a
  // full-screen one left over from Console) are edge-to-edge, so the header
  // needs the top inset there.
  const headerTopInset =
    Platform.OS === "android" || fullScreen ? insets.top : 0;
  const hosted = useContext(HostedSheetContext);
  // Charts switch scrolling off for the duration of a pinch/pan (see
  // scrollLock.tsx); everything else leaves it alone.
  const [scrollLocks, setScrollLocks] = useState(0);
  const acquireScrollLock = () => {
    setScrollLocks((n) => n + 1);
    let released = false;
    return () => {
      if (released) return;
      released = true;
      setScrollLocks((n) => n - 1);
    };
  };
  const scroll = (
    <ScrollView
      // Without this, the first tap on Save while the keyboard is up
      // only dismisses the keyboard and never reaches the button.
      keyboardShouldPersistTaps="handled"
      scrollEnabled={scrollLocks === 0}
      contentContainerStyle={[
        styles.content,
        consoleLook
          ? styles.consoleContent
          : { paddingBottom: 40 + insets.bottom },
      ]}
    >
      <ScrollLockContext.Provider value={acquireScrollLock}>
        {props.children}
      </ScrollLockContext.Provider>
    </ScrollView>
  );
  const frame = consoleLook ? (
    <ConsoleFrame
      title={props.title}
      accent={consoleAccent(props.title)}
      sidebar={consoleSidebar(props.title, closeLabel, props.onClose)}
      animate
      insetTop={fullScreen || Platform.OS === "android"}
    >
      {scroll}
    </ConsoleFrame>
  ) : (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      {glassLook && <GlassBackdrop />}
      {groveLook ? (
        <>
          <Linen />
          <WoodPanel
            style={{
              ...styles.header,
              ...styles.woodHeader,
              paddingTop: 16 + headerTopInset,
            }}
            seed={props.title.length}
          >
            {closeLabel !== null ? (
              <View style={styles.headerSpacer}>
                <WoodButton label={closeLabel} onPress={props.onClose} />
              </View>
            ) : (
              <View style={styles.headerSpacer} />
            )}
            <Text style={[styles.title, styles.woodTitle, woodText]}>
              {props.title}
            </Text>
            <View style={styles.headerSpacer} />
          </WoodPanel>
        </>
      ) : (
        <View
          style={[
            styles.header,
            {
              borderBottomColor: theme.border,
              paddingTop: 14 + headerTopInset,
            },
          ]}
        >
          {closeLabel !== null ? (
            <Pressable onPress={props.onClose} hitSlop={8}>
              <Text style={[styles.headerButton, { color: theme.tint }]}>
                {closeLabel}
              </Text>
            </Pressable>
          ) : (
            <View style={styles.headerSpacer} />
          )}
          <Text style={[styles.title, { color: theme.text }]}>
            {props.title}
          </Text>
          <View style={styles.headerSpacer} />
        </View>
      )}
      {scroll}
    </View>
  );
  if (hosted) return frame;
  return (
    <Modal
      visible={props.visible}
      // Console draws itself in (see ConsoleFrame) over the whole screen;
      // a sliding page sheet would be iOS's motion, not its own.
      animationType={fullScreen ? "none" : "slide"}
      presentationStyle={fullScreen ? "fullScreen" : "pageSheet"}
      onRequestClose={props.onClose}
    >
      {frame}
    </Modal>
  );
}

// The Console sidebar: the close button (when the sheet has one), then
// coloured blocks with made-up readouts.
function consoleSidebar(
  title: string,
  closeLabel: string | null,
  onClose: () => void,
): SidebarBlock[] {
  const code = String(title.length * 37 + 1000).slice(-4);
  return [
    ...(closeLabel !== null
      ? [
          {
            label: closeLabel,
            color: CONSOLE_COLORS.violet,
            height: 64,
            onPress: onClose,
          },
        ]
      : []),
    {
      label: `${code.slice(0, 2)}-${code.slice(2)}`,
      color: CONSOLE_COLORS.lilac,
      height: 96,
    },
    { label: "", color: CONSOLE_COLORS.panel, height: 40 },
    { label: "", color: CONSOLE_COLORS.peach },
  ];
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingBottom: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  headerButton: { fontSize: 17, minWidth: 60 },
  headerSpacer: { minWidth: 60, alignItems: "flex-start" },
  woodHeader: { paddingBottom: 14, borderBottomWidth: 1 },
  woodTitle: { fontSize: 21, fontWeight: "700" },
  title: { fontSize: 17, fontWeight: "600" },
  content: { padding: 20, paddingTop: 24, gap: 20 },
  consoleContent: { paddingHorizontal: 0, paddingTop: 8, paddingBottom: 24 },
});
