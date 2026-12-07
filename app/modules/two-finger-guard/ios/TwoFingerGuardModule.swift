import ExpoModulesCore
import UIKit

public class TwoFingerGuardModule: Module {
  public func definition() -> ModuleDefinition {
    Name("ExpoTwoFingerGuard")
    View(TwoFingerGuardView.self) {}
  }
}

final class TwoFingerGuardView: ExpoView {
  required init(appContext: AppContext? = nil) {
    super.init(appContext: appContext)
    addGestureRecognizer(TwoFingerRecognizer())
  }
}

/// Recognizes as soon as two fingers are down on this view, and makes every
/// pan on an ancestor (the sheet's scroll view, the pageSheet's own
/// presentation pan) wait for it to fail. It never cancels touches, so React
/// Native keeps receiving them; with one finger it fails after 8 pt of
/// movement, so ordinary scrolling starts barely later than before.
final class TwoFingerRecognizer: UIGestureRecognizer, UIGestureRecognizerDelegate {
  private var touches = Set<UITouch>()
  private var start: CGPoint = .zero

  init() {
    super.init(target: nil, action: nil)
    cancelsTouchesInView = false
    delaysTouchesBegan = false
    delaysTouchesEnded = false
    delegate = self
  }

  override func touchesBegan(_ t: Set<UITouch>, with event: UIEvent) {
    if touches.isEmpty, let first = t.first { start = first.location(in: view) }
    touches.formUnion(t)
    if state == .possible && touches.count >= 2 { state = .began }
  }

  override func touchesMoved(_ t: Set<UITouch>, with event: UIEvent) {
    if state == .possible {
      // One finger so far: give a second finger a moment, but not a scroll.
      if let first = touches.first {
        let p = first.location(in: view)
        if hypot(p.x - start.x, p.y - start.y) > 8 { state = .failed }
      }
    } else if state == .began || state == .changed { state = .changed }
  }

  override func touchesEnded(_ t: Set<UITouch>, with event: UIEvent) {
    touches.subtract(t)
    if state == .possible { state = .failed } else if touches.isEmpty { state = .ended }
  }

  override func touchesCancelled(_ t: Set<UITouch>, with event: UIEvent) {
    touches.subtract(t)
    if state == .possible { state = .failed } else if touches.isEmpty { state = .cancelled }
  }

  override func reset() {
    touches.removeAll()
    super.reset()
  }

  func gestureRecognizer(
    _ g: UIGestureRecognizer, shouldBeRequiredToFailBy other: UIGestureRecognizer
  ) -> Bool {
    guard other is UIPanGestureRecognizer, let mine = view, let theirs = other.view else { return false }
    return mine.isDescendant(of: theirs)
  }

  func gestureRecognizer(
    _ g: UIGestureRecognizer, shouldRecognizeSimultaneouslyWith other: UIGestureRecognizer
  ) -> Bool {
    !(other is UIPanGestureRecognizer)
  }
}
