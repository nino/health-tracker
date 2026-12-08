import { useEffectEvent, useMemo, useRef, useState } from "react";
import {
  type GestureResponderEvent,
  type LayoutChangeEvent,
  Platform,
  Pressable,
  StyleSheet,
  View,
  type ViewProps,
} from "react-native";
import { Line } from "react-native-svg";

import { type TimeRange } from "../lib/chartGeometry";
import {
  type GestureEffect,
  type GestureState,
  type GestureTouch,
  gestureTouchEnd,
  gestureTouchMove,
  gestureTouchStart,
  holdsScroll,
  IDLE_GESTURE,
  PAN_SLOP,
} from "../lib/chartGesture";
import { timeTicks } from "../lib/chartTicks";
import {
  FULL_VIEWPORT,
  minViewportSpan,
  panViewport,
  visibleRange,
  type Viewport,
  zoomViewport,
} from "../lib/chartViewport";
import { reportChartGesture } from "../app/telemetry";
import {
  chartGestureEvent,
  type ChartGestureLog,
  logChartGesture,
  startChartGestureLog,
} from "../telemetry/chartGesture";
import { TwoFingerGuard } from "../../modules/two-finger-guard";
import { useScrollLock } from "./scrollLock";
import { Text } from "./Text";
import { useTheme } from "./theme";
import { useMountEffect } from "./useMountEffect";

// Zoom/pan gestures for the history charts, shared by LineChart and
// BarChart. One finger (or a mouse) dragging sideways pans; two fingers
// pinching zooms the x-axis about the pinch midpoint; on web a trackpad
// pinch (ctrl+wheel) zooms and a horizontal scroll pans. Zoom never touches
// the y-axis — the fixed y-domains are the point of these charts.
//
// Touch gestures run on the plot's raw touch events (the state machine in
// lib/chartGesture.ts), not on the responder callbacks: the sheet's
// ScrollView takes the JS responder as soon as it scrolls under a finger,
// and from then on the chart would never be asked again (see that file).
// While a pan or pinch runs, the chart switches the sheet's scrolling off
// (see scrollLock.tsx). On iOS that alone isn't enough: a pan recognizer on a
// native view *above* React Native's surface — the pageSheet's own
// UIPanGestureRecognizer on UIDropShadowView — makes RCTSurfaceTouchHandler
// cancel every JS touch (`_cancelTouches`) the moment it begins, which any
// two-finger drag on the sheet triggers, even with scrolling off. So the
// plot sits inside a native TwoFingerGuard (modules/two-finger-guard): while
// two fingers are down on it, ancestor pans wait for it, and it never cancels
// touches itself. ChartPlot below does the wrapping.
//
// The chart still claims the responder for its gestures, so a Pressable
// underneath is cancelled and Android's ScrollView can't intercept; the
// responder callbacks only drive the mouse pan on web.

/** Target pixel spacing between x-axis labels. */
const LABEL_SPACING = 64;
/** Width reserved per label; ticks whose label would spill past the plot's
 * edges are drawn without one. */
const LABEL_WIDTH = 56;

export interface ChartViewport {
  /** Visible fraction of the full range. */
  viewport: Viewport;
  /** The visible time window. */
  range: TimeRange;
  /** Measured plot width, 0 before layout. */
  width: number;
  isZoomed: boolean;
  reset: () => void;
  /** Spread onto the plot's container View. */
  plotProps: Pick<
    ViewProps,
    | "onLayout"
    | "onTouchStart"
    | "onTouchMove"
    | "onTouchEnd"
    | "onTouchCancel"
    | "onStartShouldSetResponder"
    | "onMoveShouldSetResponder"
    | "onResponderGrant"
    | "onResponderMove"
    | "onResponderRelease"
    | "onResponderTerminate"
    | "onResponderTerminationRequest"
  > & { ref: React.RefObject<View | null> };
}

/** The plot's container: spreads `plotProps` and, on iOS, keeps the sheet's
 * pans off two-finger gestures (see the comment at the top). */
export function ChartPlot(props: {
  plotProps: ChartViewport["plotProps"];
  style?: ViewProps["style"];
  children?: React.ReactNode;
}) {
  return (
    <TwoFingerGuard>
      <View style={props.style} {...props.plotProps}>
        {props.children}
      </View>
    </TwoFingerGuard>
  );
}

interface MouseMemory {
  /** Where the mouse button went down, for deciding whether a drag is ours. */
  startX: number;
  startY: number;
  /** Previous x, so each move applies only its increment. */
  lastX: number;
}

// Plain event-handler props rather than PanResponder: they are recreated
// every render, so they read width and minSpan straight from it, and
// React's compiler lint (rightly) refuses refs captured by a factory called
// during render.
export function useChartViewport(full: TimeRange): ChartViewport {
  const [viewport, setViewport] = useState<Viewport>(FULL_VIEWPORT);
  const [width, setWidth] = useState(0);
  const ref = useRef<View>(null);
  // The plot's x in the window, from measureInWindow's async callback.
  const plotLeft = useRef(0);
  const minSpan = minViewportSpan(full);
  const zoomable = minSpan < 1;
  const gesture = useRef<GestureState>(IDLE_GESTURE);
  const mouse = useRef<MouseMemory>({ startX: 0, startY: 0, lastX: 0 });
  /** Releases the sheet's scroll lock while this chart holds it. */
  const releaseScroll = useRef<(() => void) | undefined>(undefined);
  const acquireScrollLock = useScrollLock();
  const lockScroll = () => {
    releaseScroll.current ??= acquireScrollLock();
  };
  const unlockScroll = () => {
    releaseScroll.current?.();
    releaseScroll.current = undefined;
  };
  // A chart unmounting mid-gesture (mode switch, sheet close) must not
  // leave the sheet unscrollable. Releasing only this chart's own lock
  // leaves any other chart's gesture alone.
  useMountEffect(() => {
    const release = releaseScroll;
    return () => release.current?.();
  });

  const pan = (deltaPx: number) => {
    if (width <= 0) return;
    setViewport((v) => panViewport(v, deltaPx / width));
  };
  const zoom = (factor: number, anchorPx: number) => {
    if (width <= 0) return;
    setViewport((v) => zoomViewport(v, factor, anchorPx / width, minSpan));
  };

  // What happened in this gesture, sent as `chart_gesture` when it ends
  // (opt-in error reports only; see src/telemetry/chartGesture.ts).
  const log = useRef<ChartGestureLog | null>(null);
  const isZoomed = viewport.start > 0 || viewport.end < 1;

  type TouchPhase = "start" | "move" | "end" | "cancel";
  const setGesture = (
    phase: TouchPhase,
    next: GestureState,
    effect?: GestureEffect,
  ) => {
    const now = performance.now();
    if (gesture.current.mode === "idle" && next.mode !== "idle") {
      log.current = startChartGestureLog(now, isZoomed);
    }
    gesture.current = next;
    const current = log.current;
    if (current) {
      logChartGesture(
        current,
        next,
        phase === "move" ? { zoom: effect?.zoom?.factor } : null,
      );
    }
    if (holdsScroll(next)) {
      if (current && current.lockMs === undefined) {
        current.lockMs = now - current.startMs;
      }
      lockScroll();
    } else {
      unlockScroll();
    }
    if (effect?.zoom) {
      zoom(effect.zoom.factor, effect.zoom.anchorX - plotLeft.current);
    }
    if (effect?.panPx) pan(effect.panPx);
    if (next.mode === "idle" && current) {
      log.current = null;
      const event = chartGestureEvent(
        current,
        phase === "cancel" ? "cancel" : "end",
        now,
      );
      if (event) reportChartGesture(event);
    }
  };
  const onTouchStart = (e: GestureResponderEvent) => {
    setGesture(
      "start",
      gestureTouchStart(
        gesture.current,
        touchList(e.nativeEvent.touches),
        touchIds(e.nativeEvent.changedTouches),
        zoomable,
      ),
    );
  };
  const onTouchMove = (e: GestureResponderEvent) => {
    const { state, effect } = gestureTouchMove(
      gesture.current,
      touchList(e.nativeEvent.touches),
    );
    setGesture("move", state, effect);
  };
  const endTouches = (phase: "end" | "cancel", e: GestureResponderEvent) => {
    setGesture(
      phase,
      gestureTouchEnd(
        gesture.current,
        touchList(e.nativeEvent.touches),
        touchIds(e.nativeEvent.changedTouches),
      ),
    );
  };
  const onTouchEnd = (e: GestureResponderEvent) => endTouches("end", e);
  const onTouchCancel = (e: GestureResponderEvent) => endTouches("cancel", e);

  // The responder only decides who else may have these touches: the chart
  // claims it on the same event that makes the gesture machine call a pan
  // or pinch, computed here from the event itself because the responder
  // callbacks can run before the raw touch handlers.
  //
  // Mouse drags on web fire no raw touch events (react-native-web hands the
  // responder an emulated one-finger touch instead), so on web an idle
  // gesture machine means a mouse, judged and applied here.
  const isMouse = () =>
    Platform.OS === "web" && gesture.current.mode === "idle";
  const onStartShouldSetResponder = (e: GestureResponderEvent) => {
    const { x, y } = pointer(e);
    mouse.current = { startX: x, startY: y, lastX: x };
    const next = gestureTouchStart(
      gesture.current,
      touchList(e.nativeEvent.touches),
      touchIds(e.nativeEvent.changedTouches),
      zoomable,
    );
    return next.mode === "pinch";
  };
  const onMoveShouldSetResponder = (e: GestureResponderEvent) => {
    if (!zoomable) return false;
    if (isMouse()) {
      const { x, y } = pointer(e);
      const dx = Math.abs(x - mouse.current.startX);
      const dy = Math.abs(y - mouse.current.startY);
      return dx > PAN_SLOP && dx > dy;
    }
    const { state } = gestureTouchMove(
      gesture.current,
      touchList(e.nativeEvent.touches),
    );
    return holdsScroll(state);
  };
  const onResponderGrant = (e: GestureResponderEvent) => {
    if (log.current) log.current.responder = true;
    if (isMouse()) {
      mouse.current.lastX = pointer(e).x;
      lockScroll();
    }
    // Returning true blocks the native responder (Android's ScrollView)
    // from taking the touches — the same switch PanResponder exposes as
    // onShouldBlockNativeResponder.
    return true;
  };
  const onResponderMove = (e: GestureResponderEvent) => {
    if (!isMouse()) return; // the touch handlers' job
    const { x } = pointer(e);
    pan(x - mouse.current.lastX);
    mouse.current.lastX = x;
  };
  const onResponderEnd = () => {
    if (!holdsScroll(gesture.current)) unlockScroll();
  };

  // Web only: trackpad pinch arrives as ctrl+wheel, horizontal scroll as
  // deltaX. RN's View has no onWheel, so listen on the DOM node directly.
  // touch-action keeps the browser from page-zooming on a two-finger pinch
  // over the plot while still letting vertical swipes scroll the sheet.
  // The listener is attached once; onWheel always sees the latest render.
  const onWheel = useEffectEvent((e: WheelEvent) => {
    if (width <= 0 || minSpan >= 1) return;
    if (e.ctrlKey) {
      e.preventDefault();
      zoom(Math.exp(-e.deltaY / 100), e.offsetX);
    } else if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) {
      e.preventDefault();
      pan(-e.deltaX);
    }
  });
  useMountEffect(() => {
    if (Platform.OS !== "web") return;
    const node = ref.current as unknown as HTMLElement | null;
    if (!node?.addEventListener) return;
    node.style.touchAction = "pan-y";
    const listener = (e: WheelEvent) => onWheel(e);
    node.addEventListener("wheel", listener, { passive: false });
    return () => node.removeEventListener("wheel", listener);
  });

  const onLayout = (e: LayoutChangeEvent) => {
    setWidth(e.nativeEvent.layout.width);
    ref.current?.measureInWindow((x) => {
      plotLeft.current = x;
    });
  };

  return {
    viewport,
    range: visibleRange(full, viewport),
    width,
    isZoomed,
    reset: () => setViewport(FULL_VIEWPORT),
    plotProps: {
      ref,
      onLayout,
      onTouchStart,
      onTouchMove,
      onTouchEnd,
      onTouchCancel,
      onStartShouldSetResponder,
      onMoveShouldSetResponder,
      onResponderGrant,
      onResponderMove,
      onResponderRelease: onResponderEnd,
      onResponderTerminate: onResponderEnd,
      onResponderTerminationRequest: () => false,
    },
  };
}

type NativeTouches = GestureResponderEvent["nativeEvent"]["touches"];

// Native passes arrays; react-native-web passes raw onTouch* props the DOM
// event itself, whose touch lists are TouchLists (no .map).
function touchList(touches: NativeTouches): GestureTouch[] {
  return Array.from(touches, (touch) => ({
    id: Number(touch.identifier),
    x: touch.pageX,
    y: touch.pageY,
  }));
}

function touchIds(touches: NativeTouches): number[] {
  return Array.from(touches, (touch) => Number(touch.identifier));
}

/** The single pointer's page position. Native fills pageX/pageY on the
 * event itself; react-native-web's touch events only fill `touches`, and
 * its mouse events only the event, so check both. */
function pointer(e: GestureResponderEvent): { x: number; y: number } {
  const touch = e.nativeEvent.touches[0];
  return touch
    ? { x: touch.pageX, y: touch.pageY }
    : { x: e.nativeEvent.pageX, y: e.nativeEvent.pageY };
}

/** Tick positions for the visible window, in plot pixels via `px`. */
export function useXTicks(
  range: TimeRange,
  width: number,
  px: (fraction: number) => number,
) {
  return useMemo(() => {
    if (width <= 0) return [];
    const span = range.tMax - range.tMin;
    return timeTicks(range, Math.max(1, Math.floor(width / LABEL_SPACING))).map(
      (tick) => ({
        ...tick,
        x: px(span === 0 ? 0.5 : (tick.date.getTime() - range.tMin) / span),
      }),
    );
  }, [range.tMin, range.tMax, width]); // eslint-disable-line react-hooks/exhaustive-deps
}

export type XTick = ReturnType<typeof useXTicks>[number];

/** Vertical gridlines at the ticks, drawn inside the chart's Svg. */
export function XGridLines(props: {
  ticks: XTick[];
  y1: number;
  y2: number;
  color: string;
}) {
  return (
    <>
      {props.ticks.map((tick) => (
        <Line
          key={tick.date.getTime()}
          x1={tick.x}
          y1={props.y1}
          x2={tick.x}
          y2={props.y2}
          stroke={props.color}
          strokeWidth={StyleSheet.hairlineWidth}
        />
      ))}
    </>
  );
}

/** The label row under a chart: one centered label per tick. */
export function XAxis(props: { ticks: XTick[]; width: number }) {
  const theme = useTheme();
  const half = LABEL_WIDTH / 2;
  return (
    <View style={styles.axis}>
      {props.ticks
        .filter((tick) => tick.x >= half && tick.x <= props.width - half)
        .map((tick) => (
          <Text
            key={tick.date.getTime()}
            style={[
              styles.label,
              { color: theme.secondaryText, left: tick.x - half },
            ]}
            numberOfLines={1}
          >
            {tick.label}
          </Text>
        ))}
    </View>
  );
}

/** "Reset" affordance shown over a zoomed plot's top-left corner. */
export function ResetZoomButton(props: {
  visible: boolean;
  onPress: () => void;
}) {
  const theme = useTheme();
  if (!props.visible) return null;
  return (
    <Pressable
      onPress={props.onPress}
      hitSlop={8}
      style={[
        styles.reset,
        { backgroundColor: theme.background, borderColor: theme.border },
      ]}
    >
      <Text style={[styles.resetText, { color: theme.tint }]}>Reset zoom</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  axis: { height: 16 },
  label: {
    position: "absolute",
    top: 0,
    width: LABEL_WIDTH,
    textAlign: "center",
    fontSize: 11,
  },
  reset: {
    position: "absolute",
    top: 0,
    left: 0,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
    borderWidth: StyleSheet.hairlineWidth,
  },
  resetText: { fontSize: 11, fontWeight: "600" },
});
