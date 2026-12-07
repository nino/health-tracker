import { type GestureState } from "../lib/chartGesture";

// `chart_gesture`: how a pinch or pan on a history chart went, so failed
// pinches on real phones can be told apart (touches cancelled, the sheet
// holding on, the zoom lagging the fingers). It says nothing about the data:
// no chart, item, value or date, only counts, durations and geometry of the
// fingers. Opt-in like every other event.

export type ChartGestureEvent = {
  name: "chart_gesture";
  schema: 1;
  /** The furthest the gesture got: a pinch, a pan, or neither. */
  kind: "pinch" | "pan" | "other";
  /** How the chart's last finger left: lifted, or cancelled by the system. */
  ended: "end" | "cancel";
  /** Most of the chart's own fingers down at once. */
  fingers: number;
  duration_ms: number;
  /** Move events the chart saw, and how many of them had two fingers. */
  moves: number;
  pinch_moves: number;
  /** Final over first finger distance across the pinch. */
  spread?: number;
  /** Product of the zoom factors the pinch asked for (before clamping). */
  zoom?: number;
  /** Largest vertical drift of the pinch midpoint, in points. */
  drift_y?: number;
  /** Gesture start → the sheet's scroll lock taken, if it was. */
  lock_ms?: number;
  /** Whether the chart held the JS responder at any point. */
  responder: boolean;
  /** Whether the chart was already zoomed when the gesture began. */
  was_zoomed: boolean;
};

export interface ChartGestureLog {
  startMs: number;
  wasZoomed: boolean;
  kind: ChartGestureEvent["kind"];
  fingers: number;
  moves: number;
  pinchMoves: number;
  firstPinch?: { distance: number; midY: number };
  lastDistance?: number;
  maxDriftY: number;
  zoom: number;
  lockMs?: number;
  responder: boolean;
}

export function startChartGestureLog(
  nowMs: number,
  wasZoomed: boolean,
): ChartGestureLog {
  return {
    startMs: nowMs,
    wasZoomed,
    kind: "other",
    fingers: 0,
    moves: 0,
    pinchMoves: 0,
    maxDriftY: 0,
    zoom: 1,
    responder: false,
  };
}

/** Fold the gesture state after an event into the log (mutates it). */
export function logChartGesture(
  log: ChartGestureLog,
  state: GestureState,
  move: { zoom?: number } | null,
): void {
  log.fingers = Math.max(log.fingers, state.own.length);
  if (state.mode === "pinch") log.kind = "pinch";
  else if (state.mode === "pan" && log.kind === "other") log.kind = "pan";
  if (move) {
    log.moves += 1;
    if (state.mode === "pinch") log.pinchMoves += 1;
    if (move.zoom !== undefined) log.zoom *= move.zoom;
  }
  const pinch = state.mode === "pinch" ? state.pinch : undefined;
  if (pinch) {
    log.firstPinch ??= { distance: pinch.distance, midY: pinch.midY };
    log.lastDistance = pinch.distance;
    log.maxDriftY = Math.max(
      log.maxDriftY,
      Math.abs(pinch.midY - log.firstPinch.midY),
    );
  }
}

const round2 = (n: number) => Math.round(n * 100) / 100;

/** The event for a finished gesture, or null when it isn't worth sending:
 * taps and plain vertical scrolls that started on a chart say nothing about
 * pinching, and would only spend the hourly event budget. */
export function chartGestureEvent(
  log: ChartGestureLog,
  ended: ChartGestureEvent["ended"],
  nowMs: number,
): ChartGestureEvent | null {
  if (log.kind === "other" && log.fingers < 2) return null;
  const first = log.firstPinch;
  return {
    name: "chart_gesture",
    schema: 1,
    kind: log.kind,
    ended,
    fingers: log.fingers,
    duration_ms: Math.round(nowMs - log.startMs),
    moves: log.moves,
    pinch_moves: log.pinchMoves,
    ...(first && first.distance > 0 && log.lastDistance !== undefined
      ? { spread: round2(log.lastDistance / first.distance) }
      : {}),
    ...(log.kind === "pinch"
      ? { zoom: round2(log.zoom), drift_y: Math.round(log.maxDriftY) }
      : {}),
    ...(log.lockMs !== undefined ? { lock_ms: Math.round(log.lockMs) } : {}),
    responder: log.responder,
    was_zoomed: log.wasZoomed,
  };
}
