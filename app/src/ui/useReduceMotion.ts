import { useState } from "react";
import { AccessibilityInfo } from "react-native";

import { useMountEffect } from "./useMountEffect";

// These settings are only readable asynchronously, so the last value seen is
// kept here: a component mounting later (a Console sheet) then knows it on
// its first render instead of animating for a frame before it finds out.
function accessibilitySetting(
  read: (() => Promise<boolean>) | undefined,
  event: "reduceMotionChanged" | "reduceTransparencyChanged",
) {
  let lastKnown = false;
  const query = (update: (value: boolean) => void) => {
    // Reduce Transparency is iOS only; elsewhere the reader may be missing.
    if (typeof read !== "function") return;
    read().then(update, () => {});
  };
  return {
    prime() {
      query((value) => {
        lastKnown = value;
      });
    },
    use(): boolean {
      const [value, setValue] = useState(lastKnown);
      useMountEffect(() => {
        // Wrapped, since the hooks lint reads a bare setter in an effect with
        // no dependency list as a possible update loop.
        const update = (next: boolean) => {
          lastKnown = next;
          setValue(next);
        };
        query(update);
        const sub = AccessibilityInfo.addEventListener(event, update);
        return () => sub.remove();
      });
      return value;
    },
  };
}

const reduceMotion = accessibilitySetting(
  AccessibilityInfo.isReduceMotionEnabled?.bind(AccessibilityInfo),
  "reduceMotionChanged",
);
const reduceTransparency = accessibilitySetting(
  AccessibilityInfo.isReduceTransparencyEnabled?.bind(AccessibilityInfo),
  "reduceTransparencyChanged",
);

/** Reads Reduce Motion and Reduce Transparency once at launch, ahead of the
 * first sheet. */
export function primeReduceMotion(): void {
  reduceMotion.prime();
  reduceTransparency.prime();
}

/** iOS/Android Reduce Motion, kept current. */
export function useReduceMotion(): boolean {
  return reduceMotion.use();
}

/** iOS Reduce Transparency, kept current (always false elsewhere). */
export function useReduceTransparency(): boolean {
  return reduceTransparency.use();
}
