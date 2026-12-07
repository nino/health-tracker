import { useState } from "react";
import { AccessibilityInfo } from "react-native";

import { useMountEffect } from "./useMountEffect";

/** iOS/Android Reduce Motion, kept current. Starts false: the setting is
 * only readable asynchronously. */
export function useReduceMotion(): boolean {
  const [reduce, setReduce] = useState(false);
  useMountEffect(() => {
    // Wrapped, since the hooks lint reads a bare setter in an effect with no
    // dependency list as a possible update loop.
    const update = (value: boolean) => setReduce(value);
    AccessibilityInfo.isReduceMotionEnabled().then(update, () => {});
    const sub = AccessibilityInfo.addEventListener(
      "reduceMotionChanged",
      update,
    );
    return () => sub.remove();
  });
  return reduce;
}
