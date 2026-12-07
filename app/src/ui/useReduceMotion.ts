import { useState } from "react";
import { AccessibilityInfo } from "react-native";

import { useMountEffect } from "./useMountEffect";

// The setting is only readable asynchronously, so the last value seen is
// kept here: a component mounting later (a Console sheet) then knows it on
// its first render instead of animating for a frame before it finds out.
let lastKnown = false;

/** Reads Reduce Motion once at launch, ahead of the first sheet. */
export function primeReduceMotion(): void {
  AccessibilityInfo.isReduceMotionEnabled().then(
    (value) => {
      lastKnown = value;
    },
    () => {},
  );
}

/** iOS/Android Reduce Motion, kept current. */
export function useReduceMotion(): boolean {
  const [reduce, setReduce] = useState(lastKnown);
  useMountEffect(() => {
    // Wrapped, since the hooks lint reads a bare setter in an effect with no
    // dependency list as a possible update loop.
    const update = (value: boolean) => {
      lastKnown = value;
      setReduce(value);
    };
    AccessibilityInfo.isReduceMotionEnabled().then(update, () => {});
    const sub = AccessibilityInfo.addEventListener(
      "reduceMotionChanged",
      update,
    );
    return () => sub.remove();
  });
  return reduce;
}
