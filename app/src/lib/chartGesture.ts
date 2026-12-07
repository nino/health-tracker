// The chart's touch gesture as a pure state machine, fed straight from the
// plot's raw touch events (onTouchStart/Move/End/Cancel).
//
// Raw touch events, unlike the responder callbacks, reach the chart no matter
// which view holds the JS responder. That matters on iOS: the sheet's
// ScrollView takes the responder the moment it scrolls while a finger is
// down (Fabric's iOS scroll events don't set `responderIgnoreScroll`), and
// also on any touch start while it is still decelerating. Once an ancestor
// holds the responder, the responder system never asks a descendant again,
// so a chart that only reacted to responder moves ignored every pinch whose
// first finger had nudged the sheet before the second landed.
//
// Raw touches can still be cancelled outright (touchCancel): on iOS a native
// pan above React Native's surface — the pageSheet's own — cancels them when
// it begins. The plot's TwoFingerGuard (ui/chartViewport.tsx) keeps those
// pans waiting while two fingers are down; a cancel here ends the gesture.
//
// One finger dragging sideways pans; a vertical drag is left to the sheet;
// a second finger landing on the chart at any point starts a pinch, even
// mid-scroll. Only fingers that went down on the chart count: `touches` holds
// every finger on the screen, and a thumb resting elsewhere must not turn a
// one-finger drag into a pinch or take part in one.

/** Minimum movement before a one-finger drag picks a direction. */
export const PAN_SLOP = 8;

export interface GestureTouch {
  id: number;
  /** Page (window) coordinates. */
  x: number;
  y: number;
}

export type GestureMode =
  /** No finger of ours is down. */
  | "idle"
  /** One finger down, not yet moved far enough to pick a direction. */
  | "undecided"
  | "pan"
  | "pinch"
  /** A vertical drag: the sheet's to scroll. */
  | "scroll";

export interface GestureState {
  mode: GestureMode;
  /** Touches that started on the chart and are still down. */
  own: readonly number[];
  startX: number;
  startY: number;
  /** Previous x of the panning finger. */
  lastX: number;
  /** The previous pinch measurement, the baseline for the next move. */
  pinch?: Pinch;
}

export interface Pinch {
  distance: number;
  /** Midpoint, in page coordinates. */
  midX: number;
  midY: number;
}

/** What a move asks the chart to do. Both are in page pixels. */
export interface GestureEffect {
  zoom?: { factor: number; anchorX: number };
  panPx?: number;
}

export const IDLE_GESTURE: GestureState = {
  mode: "idle",
  own: [],
  startX: 0,
  startY: 0,
  lastX: 0,
};

/** Whether the sheet must stop scrolling while the gesture runs. */
export function holdsScroll(state: GestureState): boolean {
  return state.mode === "pan" || state.mode === "pinch";
}

function measure(touches: readonly GestureTouch[]): Pinch {
  const [a, b] = touches;
  return {
    distance: Math.hypot(a.x - b.x, a.y - b.y),
    midX: (a.x + b.x) / 2,
    midY: (a.y + b.y) / 2,
  };
}

/** The chart's own fingers among `touches`, in touch order. */
function ownTouches(
  own: readonly number[],
  touches: readonly GestureTouch[],
): GestureTouch[] {
  return touches.filter((touch) => own.includes(touch.id));
}

export function gestureTouchStart(
  state: GestureState,
  touches: readonly GestureTouch[],
  changedIds: readonly number[],
  zoomable: boolean,
): GestureState {
  if (!zoomable) return IDLE_GESTURE;
  const mine = ownTouches([...state.own, ...changedIds], touches);
  const own = mine.map((touch) => touch.id);
  if (own.length === 0) return IDLE_GESTURE;
  if (mine.length >= 2) {
    return { ...state, own, mode: "pinch", pinch: measure(mine) };
  }
  if (state.mode === "idle") {
    const [touch] = mine;
    return {
      mode: "undecided",
      own,
      startX: touch.x,
      startY: touch.y,
      lastX: touch.x,
    };
  }
  return { ...state, own };
}

export function gestureTouchMove(
  state: GestureState,
  touches: readonly GestureTouch[],
): { state: GestureState; effect?: GestureEffect } {
  if (state.mode === "idle") return { state };
  const mine = ownTouches(state.own, touches);
  const own = mine.map((touch) => touch.id);
  if (own.length === 0) return { state: IDLE_GESTURE };

  if (mine.length >= 2) {
    const pinch = measure(mine);
    const prev = state.pinch;
    const next: GestureState = { ...state, own, mode: "pinch", pinch };
    if (state.mode !== "pinch" || !prev || prev.distance <= 0) {
      return { state: next };
    }
    return {
      state: next,
      effect: {
        zoom: { factor: pinch.distance / prev.distance, anchorX: pinch.midX },
        panPx: pinch.midX - prev.midX,
      },
    };
  }

  const [touch] = mine;
  switch (state.mode) {
    case "undecided": {
      const dx = Math.abs(touch.x - state.startX);
      const dy = Math.abs(touch.y - state.startY);
      if (dx > PAN_SLOP && dx > dy) {
        return { state: { ...state, own, mode: "pan", lastX: touch.x } };
      }
      if (dy > PAN_SLOP) return { state: { ...state, own, mode: "scroll" } };
      return { state: { ...state, own } };
    }
    case "pan":
      return {
        state: { ...state, own, lastX: touch.x },
        effect: { panPx: touch.x - state.lastX },
      };
    case "pinch":
      // A finger lifted without an end event reaching us: carry on as a
      // pan from here, without jumping by the old midpoint.
      return {
        state: { ...state, own, mode: "pan", lastX: touch.x, pinch: undefined },
      };
    default:
      return { state: { ...state, own } };
  }
}

/** For touchEnd and touchCancel alike. */
export function gestureTouchEnd(
  state: GestureState,
  touches: readonly GestureTouch[],
  changedIds: readonly number[],
): GestureState {
  const mine = ownTouches(
    state.own.filter((id) => !changedIds.includes(id)),
    touches,
  );
  const own = mine.map((touch) => touch.id);
  if (own.length === 0) return IDLE_GESTURE;
  if (state.mode !== "pinch") return { ...state, own };
  if (mine.length >= 2) {
    // A third finger lifted: re-measure so the next move doesn't jump.
    return { ...state, own, pinch: measure(mine) };
  }
  // Down to one finger: keep panning with it.
  return { ...state, own, mode: "pan", lastX: mine[0].x, pinch: undefined };
}
