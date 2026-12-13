import BakeNativeKit
import PhotosUI
import UIKit
import UniformTypeIdentifiers

extension BakeNativeRootView {
  public func installImageAttachments() {
    let handlers = ActivityResultModule.Handlers(pickMedia: { options in
      try await RelayPhotoPicker().pick(options)
    })
    registerModule(ActivityResultModule(handlers: handlers))
    registerModule(FileSystemModule())
  }

  public func installRegistryModules(only: Set<String>? = nil) {
    for module in registryModules() {
      if let only, !only.contains(type(of: module).name) { continue }
      registerModule(module)
    }
  }
}

@MainActor
private final class RelayPhotoPicker: PHPickerViewControllerDelegate {
  private var continuation: CheckedContinuation<[PHPickerResult], Never>?

  func pick(_ options: MediaPickerOptions?) async throws -> PickerResult {
    let scenes = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }
    guard var presenter = scenes.first(where: { $0.activationState == .foregroundActive })?.keyWindow?.rootViewController else {
      throw BakeNativeModuleError(code: "E_UNAVAILABLE", "No active window for photo selection")
    }
    while let next = presenter.presentedViewController { presenter = next }
    var config = PHPickerConfiguration()
    config.filter = .images
    config.selectionLimit = options?.multiple == true ? options?.selectionLimit ?? 0 : 1
    let picker = PHPickerViewController(configuration: config)
    picker.delegate = self
    let results = await withCheckedContinuation { continuation in
      self.continuation = continuation
      presenter.present(picker, animated: true)
    }
    defer { withExtendedLifetime(self) {} }
    var assets: [PickedAsset] = []
    for result in results {
      let provider = result.itemProvider
      // The provider's URL is valid only until its completion handler returns.
      let asset: PickedAsset = try await withCheckedThrowingContinuation { done in
        provider.loadFileRepresentation(forTypeIdentifier: UTType.image.identifier) { url, error in
          guard let url else {
            done.resume(throwing: error ?? BakeNativeModuleError(code: "E_FAILED", "Could not read photo"))
            return
          }
          do {
            let dest = FileManager.default.temporaryDirectory
              .appendingPathComponent(UUID().uuidString).appendingPathExtension(url.pathExtension)
            try FileManager.default.copyItem(at: url, to: dest)
            let size = try dest.resourceValues(forKeys: [.fileSizeKey]).fileSize
            let mime = UTType(filenameExtension: url.pathExtension)?.preferredMIMEType
            done.resume(returning: PickedAsset(uri: dest.absoluteString, name: url.lastPathComponent, mimeType: mime, size: size))
          } catch {
            done.resume(throwing: error)
          }
        }
      }
      assets.append(asset)
    }
    return PickerResult(canceled: results.isEmpty, assets: assets)
  }

  func picker(_ picker: PHPickerViewController, didFinishPicking results: [PHPickerResult]) {
    picker.dismiss(animated: true)
    continuation?.resume(returning: results)
    continuation = nil
  }
}
