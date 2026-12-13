// ScreenUtils on macOS: ProcessInfo display sleep activity and NSWindow.sharingType capture
// prevention. Spec: ScreenUtils.native.ts next to this file; bake build generates ScreenUtilsSpec.
// Copied into the app by `bake add screen-utils` (registry/modules/screen-utils); the app owns it.
#if canImport(AppKit)
import AppKit
#if canImport(BakeNativeApple)
import BakeNativeApple
#elseif canImport(BakeNativeAppKit)
import BakeNativeAppKit
#endif
import Foundation

/// `native.ScreenUtils` on macOS.
public final class ScreenUtilsModule: ScreenUtilsSpec, @unchecked Sendable {
  private let lock = NSLock()
  private var sleepActivity: NSObjectProtocol?

  public init() {}

  deinit {
    if let activity = sleepActivity {
      ProcessInfo.processInfo.endActivity(activity)
    }
  }

  public func setKeepAwake(enabled: Bool) async throws {
    lock.lock()
    defer { lock.unlock() }
    if enabled {
      if sleepActivity == nil {
        sleepActivity = ProcessInfo.processInfo.beginActivity(
          options: [.idleDisplaySleepDisabled, .idleSystemSleepDisabled],
          reason: "BakeNative ScreenUtils keep-awake"
        )
      }
    } else if let activity = sleepActivity {
      ProcessInfo.processInfo.endActivity(activity)
      sleepActivity = nil
    }
  }

  public func getBrightness() async throws -> Double {
    throw BakeNativeModuleError(
      code: "E_UNAVAILABLE",
      "ScreenUtils.getBrightness is not available via public AppKit APIs on macOS"
    )
  }

  public func setBrightness(value: Double) async throws {
    guard value.isFinite && value >= 0.0 && value <= 1.0 else {
      throw BakeNativeModuleError(code: "E_ARGUMENT", "ScreenUtils.setBrightness: value must be finite and in [0, 1]")
    }
    throw BakeNativeModuleError(
      code: "E_UNAVAILABLE",
      "ScreenUtils.setBrightness is not available via public AppKit APIs on macOS"
    )
  }

  @MainActor public func getOrientation() async throws -> ScreenOrientation {
    guard let frame = NSScreen.main?.frame else { return .unknown }
    return frame.width >= frame.height ? .landscapeLeft : .portrait
  }

  public func lockOrientation(lock: OrientationLock) async throws {
    throw BakeNativeModuleError(
      code: "E_UNAVAILABLE",
      "ScreenUtils.lockOrientation is not supported on macOS"
    )
  }

  public func unlockOrientation() async throws {}

  @MainActor public func preventScreenCapture(enabled: Bool) async throws {
    let type: NSWindow.SharingType = enabled ? .none : .readOnly
    for window in NSApplication.shared.windows {
      window.sharingType = type
    }
  }

  public func onOrientationChange(
    emit: @escaping @Sendable (ScreenOrientation) -> Void
  ) throws -> BakeNativeSubscription {
    let observer = NotificationCenter.default.addObserver(
      forName: NSApplication.didChangeScreenParametersNotification,
      object: nil,
      queue: .main
    ) { _ in
      MainActor.assumeIsolated {
        let frame = NSScreen.main?.frame
        let orientation: ScreenOrientation =
          if let frame { frame.width >= frame.height ? .landscapeLeft : .portrait } else { .unknown }
        emit(orientation)
      }
    }
    return BakeNativeSubscription {
      NotificationCenter.default.removeObserver(observer)
    }
  }
}
#endif
