import { createContext, useContext } from "react";

// Lets a gesture inside a sheet switch the sheet's ScrollView off while it
// runs, so the sheet doesn't scroll under a chart's pan or pinch. Claiming
// the JS responder can't do it on iOS: the native scroll view only stands
// down when an *ancestor* of it is the JS responder (see
// `_shouldDisableScrollInteraction` in RCTScrollViewComponentView.mm), never
// a child such as the chart. Disabling scrolling is the one lever the child
// has. (Why the chart reads raw touches instead of responder moves:
// lib/chartGesture.ts.)
//
// The lock only keeps the sheet still; it doesn't keep the chart's touches
// alive. It lands natively a frame or more after the touch (a re-render and a
// mount), and on iOS the pageSheet's own pan — on a native view above React
// Native's surface, so RCTSurfaceTouchHandler cancels the JS touches when it
// begins — runs whether scrolling is on or not. The native TwoFingerGuard
// around each plot handles that (see chartViewport.tsx).
//
// Acquiring returns that holder's own release (idempotent), and the sheet
// stays locked while any holder remains — so one chart unmounting or
// finishing can't unlock the sheet under another chart's gesture.
export type AcquireScrollLock = () => () => void;

export const ScrollLockContext = createContext<AcquireScrollLock>(
  () => () => {},
);

export function useScrollLock(): AcquireScrollLock {
  return useContext(ScrollLockContext);
}
