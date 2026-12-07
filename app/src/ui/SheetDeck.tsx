import { useEffectEvent, useState, type ReactNode } from "react";
import {
  Animated,
  Easing,
  Modal,
  Platform,
  StyleSheet,
  View,
  useWindowDimensions,
} from "react-native";

import { ConsoleSweepDelay } from "./ConsoleFrame";
import { HostedSheetContext } from "./SheetModal";
import { useTheme } from "./theme";
import { CONSOLE_COLORS } from "./themes";
import { useMountEffect } from "./useMountEffect";
import { useReduceMotion } from "./useReduceMotion";
import { Text } from "./Text";

const useNativeDriver = Platform.OS !== "web";

export interface DeckCard {
  key: string;
  node: ReactNode;
}

// One presented modal for the Save & Next chain. Native modals can't
// overlap (iOS won't present until the previous dismiss finishes), so
// advancing used to cost a full slide-down plus a full slide-up. Here the
// modal stays up and the sheets inside it swap like a deck of cards: the
// saved card gets a ✓ stamp and is flicked off to the top-left while the
// next one springs up from underneath, both at once.
//
// The caller renders both cards (keyed by item), so the leaving sheet keeps
// its component state — its selected value is still showing as it flies.
export function SheetDeck(props: {
  current: DeckCard;
  /** The card being flicked away, until onLeft fires. */
  leaving: DeckCard | null;
  onLeft: () => void;
  onRequestClose: () => void;
}) {
  const theme = useTheme();
  const { width } = useWindowDimensions();
  const reduceMotion = useReduceMotion();
  // 0 = resting in front, 1 = gone / fully arrived. Fresh values per
  // transition, created at 0 during the render that brings the new card in
  // (state adjusted during render, so React redoes that render before
  // painting), so neither card shows its end state for a frame.
  const leavingKey = props.leaving?.key;
  const [transition, setTransition] = useState(() => newTransition(leavingKey));
  if (transition?.key !== leavingKey) {
    setTransition(newTransition(leavingKey));
  }

  const consoleLook = theme.id === "console";
  const animated =
    transition &&
    (consoleLook
      ? consoleDeckStyles(transition.out, reduceMotion)
      : deckStyles(transition.out, transition.enter, reduceMotion, width));

  const layers = props.leaving
    ? [
        { card: props.leaving, leaving: true },
        { card: props.current, leaving: false },
      ]
    : [{ card: props.current, leaving: false }];

  return (
    <Modal
      visible
      // Console cards draw themselves in (see ConsoleFrame).
      animationType={consoleLook ? "none" : "slide"}
      presentationStyle={consoleLook ? "fullScreen" : "pageSheet"}
      onRequestClose={props.onRequestClose}
    >
      <HostedSheetContext.Provider value>
        <View
          style={[
            styles.deck,
            { backgroundColor: consoleLook ? "#000000" : theme.border },
          ]}
        >
          {layers.map(({ card, leaving }) => (
            <Animated.View
              key={card.key}
              pointerEvents={leaving ? "none" : "auto"}
              style={[
                StyleSheet.absoluteFill,
                // The leaving card flies over the arriving one.
                { zIndex: leaving ? 1 : 0 },
                animated && (leaving ? animated.leaving : animated.entering),
              ]}
            >
              {consoleLook ? (
                // The next card waits for the saved one to blink out.
                <ConsoleSweepDelay.Provider
                  value={props.leaving && !leaving ? CONSOLE_LEAVE_MS : 0}
                >
                  {card.node}
                </ConsoleSweepDelay.Provider>
              ) : (
                card.node
              )}
              {leaving && animated && consoleLook && (
                <View style={styles.consoleStamp}>
                  <Text style={styles.consoleStampText}>Entry logged</Text>
                </View>
              )}
              {leaving && animated && !consoleLook && !reduceMotion && (
                <Animated.View
                  style={[
                    styles.stamp,
                    { borderColor: theme.success },
                    animated.stamp,
                  ]}
                >
                  <Text style={[styles.stampText, { color: theme.success }]}>
                    ✓ SAVED
                  </Text>
                </Animated.View>
              )}
            </Animated.View>
          ))}
        </View>
        {transition && (
          // Keyed, so each transition mounts its own animation. Reduce
          // Motion flipping mid-flight remounts it too, continuing from the
          // current values with the matching timing.
          <DeckAnimation
            key={`${transition.key}:${reduceMotion}`}
            out={transition.out}
            enter={transition.enter}
            reduceMotion={reduceMotion}
            consoleLook={consoleLook}
            onDone={props.onLeft}
          />
        )}
      </HostedSheetContext.Provider>
    </Modal>
  );
}

// Interpolations for one transition: the leaving card's flick, its ✓
// stamp, and the arriving card's spring.
function deckStyles(
  out: Animated.Value,
  enter: Animated.Value,
  reduceMotion: boolean,
  width: number,
) {
  const leavingStyle = reduceMotion
    ? { opacity: out.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }) }
    : {
        opacity: out.interpolate({
          inputRange: [0, 0.75, 1],
          outputRange: [1, 1, 0],
        }),
        // A short wind-up (nudged right while the stamp lands), then an
        // accelerating flick off to the top-left.
        transform: [
          {
            translateX: out.interpolate({
              inputRange: [0, 0.3, 0.6, 1],
              outputRange: [0, 0.04 * width, -0.3 * width, -1.1 * width],
            }),
          },
          {
            translateY: out.interpolate({
              inputRange: [0, 0.3, 0.6, 1],
              outputRange: [0, 6, -15, -80],
            }),
          },
          {
            rotate: out.interpolate({
              inputRange: [0, 0.3, 0.6, 1],
              outputRange: ["0deg", "1.5deg", "-5deg", "-16deg"],
            }),
          },
        ],
      };
  const stampStyle = {
    opacity: out.interpolate({
      inputRange: [0, 0.12, 1],
      outputRange: [0, 1, 1],
    }),
    transform: [
      {
        scale: out.interpolate({
          inputRange: [0, 0.12, 0.2],
          outputRange: [2.2, 0.9, 1],
          extrapolate: "clamp",
        }),
      },
      { rotate: "-12deg" },
    ],
  };
  const enteringStyle = reduceMotion
    ? { opacity: enter }
    : {
        opacity: enter.interpolate({
          inputRange: [0, 0.5],
          outputRange: [0.5, 1],
          extrapolate: "clamp",
        }),
        transform: [
          {
            translateY: enter.interpolate({
              inputRange: [0, 1],
              outputRange: [40, 0],
            }),
          },
          {
            scale: enter.interpolate({
              inputRange: [0, 1],
              outputRange: [0.9, 1],
            }),
          },
        ],
      };
  return { leaving: leavingStyle, stamp: stampStyle, entering: enteringStyle };
}

// Console: the saved card blinks twice and is gone (stepped, no fading),
// stamped ENTRY LOGGED; the next card then draws itself in underneath. With
// Reduce Motion it just cuts.
const CONSOLE_LEAVE_MS = 280;

function consoleDeckStyles(out: Animated.Value, reduceMotion: boolean) {
  const leaving = {
    opacity: reduceMotion
      ? out.interpolate({
          inputRange: [0, 0.5, 0.501, 1],
          outputRange: [1, 1, 0, 0],
        })
      : out.interpolate({
          inputRange: [0, 0.25, 0.251, 0.5, 0.501, 0.75, 0.751, 1],
          outputRange: [1, 1, 0, 0, 1, 1, 0, 0],
        }),
  };
  return { leaving, stamp: {}, entering: null };
}

function newTransition(key: string | undefined) {
  if (key === undefined) return null;
  return { key, out: new Animated.Value(0), enter: new Animated.Value(0) };
}

// Runs one card swap from mount to finish. Renders nothing; it exists so
// the animation starts and stops with a mount instead of an effect with
// dependencies.
function DeckAnimation(props: {
  out: Animated.Value;
  enter: Animated.Value;
  reduceMotion: boolean;
  consoleLook: boolean;
  onDone: () => void;
}) {
  // The parent re-renders mid-flight (the save invalidates queries); this
  // always calls the latest callback without restarting anything.
  const onDone = useEffectEvent(props.onDone);
  useMountEffect(() => {
    const { out, enter, reduceMotion, consoleLook } = props;
    const animation = consoleLook
      ? Animated.timing(out, {
          toValue: 1,
          duration: CONSOLE_LEAVE_MS,
          easing: Easing.linear,
          useNativeDriver,
        })
      : Animated.parallel([
          Animated.timing(out, {
            toValue: 1,
            // Linear in time; the interpolations above shape it (native-driven
            // interpolations can't take an easing function).
            duration: reduceMotion ? 150 : 120,
            easing: Easing.linear,
            useNativeDriver,
          }),
          reduceMotion
            ? Animated.timing(enter, {
                toValue: 1,
                duration: 150,
                useNativeDriver,
              })
            : Animated.spring(enter, {
                toValue: 1,
                stiffness: 1920,
                damping: 54,
                mass: 1,
                useNativeDriver,
              }),
        ]);
    animation.start(({ finished }) => {
      if (finished) onDone();
    });
    return () => animation.stop();
  });
  return null;
}

const styles = StyleSheet.create({
  deck: { flex: 1 },
  stamp: {
    position: "absolute",
    top: "30%",
    alignSelf: "center",
    paddingHorizontal: 18,
    paddingVertical: 8,
    borderWidth: 4,
    borderRadius: 12,
  },
  consoleStamp: {
    position: "absolute",
    top: "40%",
    alignSelf: "center",
    paddingHorizontal: 24,
    height: 44,
    justifyContent: "center",
    borderRadius: 22,
    backgroundColor: CONSOLE_COLORS.green,
  },
  consoleStampText: { color: "#000000", fontSize: 26, fontWeight: "700" },
  stampText: { fontSize: 32, fontWeight: "900", letterSpacing: 2 },
});
