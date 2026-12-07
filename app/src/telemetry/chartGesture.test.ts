import { describe, expect, test } from "bun:test";

import {
  gestureTouchEnd,
  gestureTouchMove,
  gestureTouchStart,
  IDLE_GESTURE,
  type GestureTouch,
} from "../lib/chartGesture";
import {
  chartGestureEvent,
  logChartGesture,
  startChartGestureLog,
} from "./chartGesture";

const t = (id: number, x: number, y: number): GestureTouch => ({ id, x, y });

describe("chartGestureEvent", () => {
  test("a pinch reports spread, zoom, drift and how it ended", () => {
    const log = startChartGestureLog(1000, false);
    let s = gestureTouchStart(
      IDLE_GESTURE,
      [t(1, 100, 100), t(2, 200, 100)],
      [1, 2],
      true,
    );
    logChartGesture(log, s, null);
    log.lockMs = 12.4;
    log.responder = true;
    const move = gestureTouchMove(s, [t(1, 50, 80), t(2, 250, 80)]);
    s = move.state;
    logChartGesture(log, s, { zoom: move.effect?.zoom?.factor });
    s = gestureTouchEnd(s, [], [1, 2]);
    expect(chartGestureEvent(log, "end", 1250)).toEqual({
      name: "chart_gesture",
      schema: 1,
      kind: "pinch",
      ended: "end",
      fingers: 2,
      duration_ms: 250,
      moves: 1,
      pinch_moves: 1,
      spread: 2,
      zoom: 2,
      drift_y: 20,
      lock_ms: 12,
      responder: true,
      was_zoomed: false,
    });
  });

  test("a cancelled two-finger touch that never moved is still reported", () => {
    const log = startChartGestureLog(0, true);
    const s = gestureTouchStart(
      IDLE_GESTURE,
      [t(1, 100, 100), t(2, 200, 100)],
      [1, 2],
      true,
    );
    logChartGesture(log, s, null);
    const event = chartGestureEvent(log, "cancel", 40);
    expect(event?.kind).toBe("pinch");
    expect(event?.ended).toBe("cancel");
    expect(event?.pinch_moves).toBe(0);
    expect(event?.spread).toBe(1);
  });

  test("taps and vertical scrolls are not sent", () => {
    const log = startChartGestureLog(0, false);
    let s = gestureTouchStart(IDLE_GESTURE, [t(1, 100, 100)], [1], true);
    logChartGesture(log, s, null);
    s = gestureTouchMove(s, [t(1, 100, 140)]).state;
    logChartGesture(log, s, {});
    expect(chartGestureEvent(log, "end", 300)).toBeNull();
  });

  test("a pan carries no pinch geometry", () => {
    const log = startChartGestureLog(0, true);
    let s = gestureTouchStart(IDLE_GESTURE, [t(1, 100, 100)], [1], true);
    s = gestureTouchMove(s, [t(1, 130, 100)]).state;
    logChartGesture(log, s, {});
    const event = chartGestureEvent(log, "end", 100);
    expect(event?.kind).toBe("pan");
    expect(event).not.toHaveProperty("spread");
    expect(event).not.toHaveProperty("zoom");
  });
});
