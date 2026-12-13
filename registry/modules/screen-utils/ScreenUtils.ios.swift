// ScreenUtils on iOS: UIApplication.isIdleTimerDisabled, UIScreen.brightness,
// UIWindowScene.requestGeometryUpdate, secure overlay protection, and block-based
// UIDevice.orientationDidChangeNotification (zero ObjC). Spec: ScreenUtils.native.ts next to
// this file; bake build generates ScreenUtilsSpec. Copied into the app by `bake add screen-utils`
// (registry/modules/screen-utils); the app owns it.
#if canImport(UIKit)
#if canImport(BakeNativeApple)
import BakeNativeApple
#elseif canImport(BakeNativeKit)
import BakeNativeKit
#endif
import Foundation
import UIKit

/// `native.ScreenUtils` on iOS.
public final class ScreenUtilsModule: ScreenUtilsSpec, @unchecked Sendable {
  private let lock = NSLock()
  private var secureField: UITextField?

  public init() {}

  @MainActor public func setKeepAwake(enabled: Bool) async throws {
    UIApplication.shared.isIdleTimerDisabled = enabled
  }

  @MainActor public func getBrightness() async throws -> Double {
    Double(Self.activeScreen()?.brightness ?? UIScreen.main.brightness)
  }

  @MainActor public func setBrightness(value: Double) async throws {
    guard value.isFinite && value >= 0.0 && value <= 1.0 else {
      throw BakeNativeModuleError(code: "E_ARGUMENT", "ScreenUtils.setBrightness: value must be finite and in [0, 1]")
    }
    (Self.activeScreen() ?? UIScreen.main).brightness = CGFloat(value)
  }

  @MainActor public func getOrientation() async throws -> ScreenOrientation {
    Self.currentOrientation()
  }

  @MainActor public func lockOrientation(lock: OrientationLock) async throws {
    guard let scene = Self.activeWindowScene() else {
      throw BakeNativeModuleError(code: "E_UNAVAILABLE", "ScreenUtils.lockOrientation: no active window scene")
    }
    let mask = Self.mask(for: lock)
    if #available(iOS 16.0, *) {
      try await withCheckedThrowingContinuation { (cont: CheckedContinuation<Void, Error>) in
        var resumed = false
        scene.requestGeometryUpdate(.iOS(interfaceOrientations: mask)) { error in
          if !resumed {
            resumed = true
            cont.resume(throwing: BakeNativeModuleError(code: "E_FAILED", error.localizedDescription))
          }
        }
        DispatchQueue.main.async {
          if !resumed {
            resumed = true
            cont.resume()
          }
        }
      }
    } else {
      throw BakeNativeModuleError(code: "E_UNAVAILABLE", "ScreenUtils.lockOrientation requires iOS 16+")
    }
  }

  @MainActor public func unlockOrientation() async throws {
    try await lockOrientation(lock: .all)
  }

  @MainActor public func preventScreenCapture(enabled: Bool) async throws {
    guard let window = Self.activeWindowScene()?.windows.first(where: { $0.isKeyWindow })
      ?? Self.activeWindowScene()?.windows.first else {
      throw BakeNativeModuleError(code: "E_UNAVAILABLE", "ScreenUtils.preventScreenCapture: no active window")
    }
    lock.lock()
    let existing = secureField
    lock.unlock()

    if enabled {
      if let field = existing {
        field.isSecureTextEntry = true
        return
      }
      let field = UITextField()
      field.isSecureTextEntry = true
      field.isUserInteractionEnabled = false
      window.addSubview(field)
      window.layer.superlayer?.addSublayer(field.layer)
      field.layer.sublayers?.last?.addSublayer(window.layer)
      lock.lock()
      secureField = field
      lock.unlock()
    } else if let field = existing {
      field.isSecureTextEntry = false
    }
  }

  public func onOrientationChange(
    emit: @escaping @Sendable (ScreenOrientation) -> Void
  ) throws -> BakeNativeSubscription {
    DispatchQueue.main.async {
      UIDevice.current.beginGeneratingDeviceOrientationNotifications()
    }
    let observer = NotificationCenter.default.addObserver(
      forName: UIDevice.orientationDidChangeNotification,
      object: nil,
      queue: .main
    ) { _ in
      MainActor.assumeIsolated {
        emit(Self.currentOrientation())
      }
    }
    return BakeNativeSubscription {
      NotificationCenter.default.removeObserver(observer)
      DispatchQueue.main.async {
        UIDevice.current.endGeneratingDeviceOrientationNotifications()
      }
    }
  }

  @MainActor private static func activeWindowScene() -> UIWindowScene? {
    let scenes = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }
    return scenes.first(where: { $0.activationState == .foregroundActive }) ?? scenes.first
  }

  @MainActor private static func activeScreen() -> UIScreen? {
    activeWindowScene()?.screen
  }

  @MainActor private static func currentOrientation() -> ScreenOrientation {
    if let orientation = activeWindowScene()?.interfaceOrientation {
      switch orientation {
      case .portrait: return .portrait
      case .portraitUpsideDown: return .portraitUpsideDown
      case .landscapeLeft: return .landscapeLeft
      case .landscapeRight: return .landscapeRight
      default: return .unknown
      }
    }
    switch UIDevice.current.orientation {
    case .portrait: return .portrait
    case .portraitUpsideDown: return .portraitUpsideDown
    case .landscapeLeft: return .landscapeLeft
    case .landscapeRight: return .landscapeRight
    default: return .unknown
    }
  }

  private static func mask(for lock: OrientationLock) -> UIInterfaceOrientationMask {
    switch lock {
    case .default, .all: return .all
    case .portrait: return .portrait
    case .landscape: return .landscape
    case .landscapeLeft: return .landscapeLeft
    case .landscapeRight: return .landscapeRight
    }
  }
}
#endif
