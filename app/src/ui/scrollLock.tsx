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
