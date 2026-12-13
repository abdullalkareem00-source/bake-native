import SwiftUI
import UIKit

/// Visual feedback cue when an embedded Signal Engine section updates native UIKit / SwiftUI state:
/// a light haptic, rolling text update, brief bounce, accent wash, and a short-lived source pill.
@MainActor
enum ChangeCue {
  static var accent: UIColor { CatalogViewController.bakeNativeTint }
  static let washAlpha: CGFloat = 0.16
  static let pillSeconds: TimeInterval = 1.5

  static func play(on view: UIView) {
    UIImpactFeedbackGenerator(style: .light).impactOccurred()
    view.layer.removeAllAnimations()
    view.backgroundColor = accent.withAlphaComponent(washAlpha)
    UIView.animate(withDuration: 0.8, delay: 0.15, options: [.allowUserInteraction, .curveEaseOut]) {
      view.backgroundColor = .clear
    }
    guard !UIAccessibility.isReduceMotionEnabled else { return }
    view.transform = .identity
    UIView.animate(withDuration: 0.15, delay: 0, options: [.allowUserInteraction, .curveEaseOut]) {
      view.transform = CGAffineTransform(scaleX: 1.06, y: 1.06)
    } completion: { _ in
      UIView.animate(
        withDuration: 0.35,
        delay: 0,
        usingSpringWithDamping: 0.55,
        initialSpringVelocity: 0,
        options: [.allowUserInteraction]
      ) {
        view.transform = .identity
      }
    }
  }

  static func roll(_ label: UILabel, to text: String) {
    guard label.text != text else { return }
    let t = CATransition()
    t.duration = 0.25
    t.timingFunction = CAMediaTimingFunction(name: .easeOut)
    if UIAccessibility.isReduceMotionEnabled {
      t.type = .fade
    } else {
      t.type = .push
      t.subtype = .fromTop
    }
    label.layer.add(t, forKey: "roll")
    label.text = text
    label.accessibilityLabel = text
  }

  static func pill(_ text: String) -> UILabel {
    let pill = PaddedLabel()
    pill.text = text
    pill.font = AppFont.font(12, .semibold, scaledAs: .caption1)
    pill.textColor = .white
    pill.backgroundColor = accent
    pill.layer.cornerRadius = 11
    pill.layer.cornerCurve = .continuous
    pill.clipsToBounds = true
    pill.alpha = 0
    pill.isAccessibilityElement = true
    return pill
  }

  static func show(_ pill: UILabel) {
    pill.tag &+= 1
    let generation = pill.tag
    UIView.animate(withDuration: 0.15) { pill.alpha = 1 }
    UIAccessibility.post(notification: .announcement, argument: pill.text)
    DispatchQueue.main.asyncAfter(deadline: .now() + pillSeconds) {
      guard pill.tag == generation else { return }
      UIView.animate(withDuration: 0.3) { pill.alpha = 0 }
    }
  }
}

final class PaddedLabel: UILabel {
  var insets = UIEdgeInsets(top: 3, left: 9, bottom: 3, right: 9)

  override func drawText(in rect: CGRect) {
    super.drawText(in: rect.inset(by: insets))
  }

  override var intrinsicContentSize: CGSize {
    let s = super.intrinsicContentSize
    return CGSize(width: s.width + insets.left + insets.right, height: s.height + insets.top + insets.bottom)
  }
}

struct ChangeCueModifier<T: Equatable>: ViewModifier {
  let trigger: T
  let label: String
  @Environment(\.accessibilityReduceMotion) private var reduceMotion
  @State private var wash = false
  @State private var pop = false
  @State private var pill = false
  @State private var generation = 0

  func body(content: Content) -> some View {
    let accent = Color(ChangeCue.accent)
    content
      .padding(.horizontal, 6)
      .padding(.vertical, 2)
      .background(accent.opacity(wash ? Double(ChangeCue.washAlpha) : 0), in: RoundedRectangle(cornerRadius: 6, style: .continuous))
      .scaleEffect(pop && !reduceMotion ? 1.06 : 1, anchor: .leading)
      .padding(.horizontal, -6)
      .padding(.vertical, -2)
      .overlay(alignment: .topTrailing) {
        if pill {
          Text(label)
            .font(AppFont.swiftUI(12, .semibold))
            .foregroundStyle(.white)
            .padding(.horizontal, 9)
            .padding(.vertical, 3)
            .background(accent, in: Capsule())
            .fixedSize()
            .offset(y: -22)
            .transition(.opacity)
            .accessibilityHidden(true)
        }
      }
      .onChange(of: trigger) { _ in
        UIImpactFeedbackGenerator(style: .light).impactOccurred()
        UIAccessibility.post(notification: .announcement, argument: label)
        generation += 1
        let g = generation
        withAnimation(.easeOut(duration: 0.12)) { wash = true; pill = true }
        withAnimation(.easeOut(duration: 0.15)) { pop = true }
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.15) {
          withAnimation(.spring(response: 0.35, dampingFraction: 0.55)) { pop = false }
          withAnimation(.easeOut(duration: 0.8)) { wash = false }
        }
        DispatchQueue.main.asyncAfter(deadline: .now() + ChangeCue.pillSeconds) {
          guard generation == g else { return }
          withAnimation(.easeOut(duration: 0.3)) { pill = false }
        }
      }
  }
}

extension View {
  func changeCue<T: Equatable>(trigger: T, label: String) -> some View {
    modifier(ChangeCueModifier(trigger: trigger, label: label))
  }
}
