import { describe, expect, test } from "bun:test";

import {
  gestureTouchEnd,
  gestureTouchMove,
  gestureTouchStart,
  holdsScroll,
  IDLE_GESTURE,
  type GestureState,
  type GestureTouch,
} from "./chartGesture";

const t = (id: number, x: number, y: number): GestureTouch => ({ id, x, y });

function start(
  touches: GestureTouch[],
  changed: number[],
  from = IDLE_GESTURE,
) {
  return gestureTouchStart(from, touches, changed, true);
}

describe("one finger", () => {
  test("a sideways drag pans, from where it crossed the slop", () => {
    let s = start([t(1, 100, 100)], [1]);
    expect(s.mode).toBe("undecided");
    s = gestureTouchMove(s, [t(1, 112, 101)]).state;
    expect(s.mode).toBe("pan");
    expect(holdsScroll(s)).toBe(true);
    const { state, effect } = gestureTouchMove(s, [t(1, 130, 103)]);
    expect(effect?.panPx).toBe(18);
    expect(state.lastX).toBe(130);
  });

  test("a vertical drag is left to the sheet", () => {
    let s = start([t(1, 100, 100)], [1]);
    s = gestureTouchMove(s, [t(1, 103, 115)]).state;
    expect(s.mode).toBe("scroll");
    expect(holdsScroll(s)).toBe(false);
    expect(gestureTouchMove(s, [t(1, 140, 130)]).effect).toBeUndefined();
  });

  test("lifting it ends the gesture", () => {
    let s = start([t(1, 100, 100)], [1]);
    s = gestureTouchMove(s, [t(1, 120, 100)]).state;
    expect(gestureTouchEnd(s, [], [1])).toEqual(IDLE_GESTURE);
  });
});

describe("pinch", () => {
  test("a second finger landing mid-scroll still starts a pinch", () => {
    // The case the responder-based version lost: the first finger has
    // already scrolled the sheet before the second one lands.
    let s = start([t(1, 100, 100)], [1]);
    s = gestureTouchMove(s, [t(1, 101, 130)]).state;
    expect(s.mode).toBe("scroll");
    s = start([t(1, 101, 130), t(2, 201, 130)], [2], s);
    expect(s.mode).toBe("pinch");
    expect(holdsScroll(s)).toBe(true);
  });

  test("spreading the fingers zooms in about their midpoint", () => {
    let s = start([t(1, 100, 100), t(2, 200, 100)], [1, 2]);
    const { effect } = gestureTouchMove(s, [t(1, 50, 100), t(2, 250, 100)]);
    expect(effect?.zoom).toEqual({ factor: 2, anchorX: 150 });
    expect(effect?.panPx).toBe(0);
  });

  test("moving both fingers sideways pans by the midpoint's shift", () => {
    let s = start([t(1, 100, 100), t(2, 200, 100)], [1, 2]);
    const { effect } = gestureTouchMove(s, [t(1, 130, 100), t(2, 230, 100)]);
    expect(effect?.zoom?.factor).toBe(1);
    expect(effect?.panPx).toBe(30);
  });

  test("a finger outside the chart takes no part", () => {
    // A thumb resting elsewhere on the screen comes first in `touches`.
    let s = start([t(9, 10, 10), t(1, 100, 100)], [1]);
    expect(s.mode).toBe("undecided");
    s = start([t(9, 10, 10), t(1, 100, 100), t(2, 200, 100)], [2], s);
    expect(s.mode).toBe("pinch");
    const { effect } = gestureTouchMove(s, [
      t(9, 10, 10),
      t(1, 50, 100),
      t(2, 250, 100),
    ]);
    expect(effect?.zoom).toEqual({ factor: 2, anchorX: 150 });
  });

  test("lifting one finger carries on as a pan without jumping", () => {
    let s = start([t(1, 100, 100), t(2, 200, 100)], [1, 2]);
    s = gestureTouchEnd(s, [t(1, 100, 100)], [2]);
    expect(s.mode).toBe("pan");
    expect(s.lastX).toBe(100);
    expect(gestureTouchMove(s, [t(1, 110, 100)]).effect?.panPx).toBe(10);
  });

  test("ends when the chart's own fingers are gone, even if others remain", () => {
    let s = start([t(1, 100, 100), t(2, 200, 100)], [1, 2]);
    s = gestureTouchEnd(s, [t(9, 300, 100)], [1, 2]);
    expect(s).toEqual(IDLE_GESTURE);
  });
});

test("nothing happens when there is nothing to zoom into", () => {
  const s: GestureState = gestureTouchStart(
    IDLE_GESTURE,
    [t(1, 100, 100), t(2, 200, 100)],
    [1, 2],
    false,
  );
  expect(s).toEqual(IDLE_GESTURE);
  expect(
    gestureTouchMove(s, [t(1, 50, 100), t(2, 250, 100)]).effect,
  ).toBeUndefined();
});
