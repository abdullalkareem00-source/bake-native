#if canImport(UIKit)
@preconcurrency import AVFoundation
import UIKit

/// Built-in native camera preview + QR/barcode scanner custom view (`customTypeId = 201`).
///
/// Payload JSON:
/// `{ "active": true, "facing": "back" | "front", "barcodeTypes": ["qr"], "requestPermission": false }`
///
/// Custom events emitted via `onCustomEvent`:
/// - `"permission"` -> `{"granted": Bool, "status": "granted"|"denied"|"undetermined", "canAskAgain": Bool}`
/// - `"barcodeScanned"` -> `{"type": "qr", "data": String}`
/// - `"ready"` -> `{"facing": "back"|"front"}`
/// - `"error"` -> `{"message": String}`
@MainActor
internal final class BakeCameraView: UIView, BakeNativeCustomView {
  static let customTypeId: UInt32 = 201

  var onCustomEvent: (@MainActor (_ event: String, _ payloadJson: String?) -> Void)? {
    didSet {
      if onCustomEvent != nil {
        emitPermissionState(force: true)
      }
    }
  }

  private(set) var isActive: Bool = true
  private(set) var facing: String = "back"
  private(set) var desiredRunning: Bool = false
  private var barcodeTypes: [String] = ["qr"]
  private var lastPayload: String?
  private var lastPermissionKey: String?
  private var sessionGeneration: UInt64 = 0

  private let sessionQueue = DispatchQueue(label: "com.bakenative.camera.session")
  private var captureSession: AVCaptureSession?
  private var previewLayer: AVCaptureVideoPreviewLayer?
  private var metadataDelegate: MetadataDelegate?
  private var sessionConfiguredFacing: String?

  override init(frame: CGRect) {
    super.init(frame: frame)
    backgroundColor = .black
    clipsToBounds = true
  }

  required init?(coder: NSCoder) {
    fatalError("init(coder:) has not been implemented")
  }

  override func layoutSubviews() {
    super.layoutSubviews()
    previewLayer?.frame = bounds
  }

  override func didMoveToWindow() {
    super.didMoveToWindow()
    if window == nil {
      // Defer stopping by 1 runloop turn so transient re-parenting (e.g. Modal hoisting from
      // pageContentView into BakeModalViewController) does not tear down or freeze the stream.
      let gen = sessionGeneration
      DispatchQueue.main.async { [weak self] in
        guard let self, self.window == nil, self.sessionGeneration == gen else { return }
        self.stopSession()
      }
    } else {
      sessionGeneration &+= 1
      emitPermissionState(force: true)
      if isActive && AVCaptureDevice.authorizationStatus(for: .video) == .authorized {
        startSessionIfNeeded()
      }
    }
  }

  func applyCustomPayload(_ payload: String) {
    if payload == lastPayload { return }
    lastPayload = payload

    let prevFacing = facing
    var shouldRequestPermission = false

    if let data = payload.data(using: .utf8),
      let obj = try? JSONSerialization.jsonObject(with: data) as? [String: Any]
    {
      if let a = obj["active"] as? Bool {
        isActive = a
      }
      if let f = obj["facing"] as? String, f == "front" || f == "back" {
        facing = f
      }
      if let types = obj["barcodeTypes"] as? [String], !types.isEmpty {
        barcodeTypes = types
      }
      if let req = obj["requestPermission"] as? Bool {
        shouldRequestPermission = req
      }
    }

    let status = AVCaptureDevice.authorizationStatus(for: .video)
    if shouldRequestPermission && status == .notDetermined {
      AVCaptureDevice.requestAccess(for: .video) { [weak self] _ in
        DispatchQueue.main.async { [weak self] in
          guard let self else { return }
          self.emitPermissionState(force: true)
          if self.isActive && self.window != nil && AVCaptureDevice.authorizationStatus(for: .video) == .authorized {
            self.startSessionIfNeeded()
          }
        }
      }
    } else {
      emitPermissionState(force: lastPermissionKey == nil)
    }

    if !isActive {
      stopSession()
      return
    }

    if facing != prevFacing {
      stopSession()
      tearDownSession()
    }

    if window != nil && AVCaptureDevice.authorizationStatus(for: .video) == .authorized {
      startSessionIfNeeded()
    }
  }

  internal func emitBarcode(data: String, type: String = "qr") {
    let json = encodeJson(["type": type, "data": data])
    onCustomEvent?("barcodeScanned", json)
  }

  private func emitPermissionState(force: Bool) {
    let auth = AVCaptureDevice.authorizationStatus(for: .video)
    let granted = auth == .authorized
    let status: String
    let canAskAgain: Bool
    switch auth {
    case .authorized:
      status = "granted"
      canAskAgain = true
    case .notDetermined:
      status = "undetermined"
      canAskAgain = true
    case .denied, .restricted:
      status = "denied"
      canAskAgain = false
    @unknown default:
      status = "denied"
      canAskAgain = false
    }
    let key = "\(status):\(canAskAgain)"
    if !force && key == lastPermissionKey { return }
    lastPermissionKey = key
    let json = encodeJson([
      "granted": granted,
      "status": status,
      "canAskAgain": canAskAgain,
    ])
    onCustomEvent?("permission", json)
  }

  private func startSessionIfNeeded() {
    desiredRunning = true
    sessionGeneration &+= 1
    if let existing = captureSession, sessionConfiguredFacing == facing {
      // Always reconcile on sessionQueue (never short-circuit on main-thread `existing.isRunning`,
      // which races with a queued `stopRunning()` during modal hoisting and freezes on frame 1).
      let session = existing
      sessionQueue.async {
        if !session.isRunning {
          session.startRunning()
        }
      }
      return
    }

    tearDownSession()

    let desiredPosition: AVCaptureDevice.Position = facing == "front" ? .front : .back
    guard
      let device =
        AVCaptureDevice.default(.builtInWideAngleCamera, for: .video, position: desiredPosition)
        ?? AVCaptureDevice.default(for: .video)
    else {
      onCustomEvent?("error", encodeJson(["message": "Camera device unavailable"]))
      return
    }

    guard let input = try? AVCaptureDeviceInput(device: device) else {
      onCustomEvent?("error", encodeJson(["message": "Unable to open camera input"]))
      return
    }

    let session = AVCaptureSession()
    session.beginConfiguration()
    if session.canSetSessionPreset(.high) {
      session.sessionPreset = .high
    }
    if session.canAddInput(input) {
      session.addInput(input)
    }

    let metadataOutput = AVCaptureMetadataOutput()
    if session.canAddOutput(metadataOutput) {
      session.addOutput(metadataOutput)
      let delegate = MetadataDelegate { [weak self] codeType, value in
        DispatchQueue.main.async { [weak self] in
          guard let self, self.isActive else { return }
          self.emitBarcode(data: value, type: codeType)
        }
      }
      metadataDelegate = delegate
      metadataOutput.setMetadataObjectsDelegate(delegate, queue: DispatchQueue.main)
      let mappedTypes = mapBarcodeTypes(barcodeTypes, available: metadataOutput.availableMetadataObjectTypes)
      if !mappedTypes.isEmpty {
        metadataOutput.metadataObjectTypes = mappedTypes
      }
    }
    session.commitConfiguration()

    let preview = AVCaptureVideoPreviewLayer(session: session)
    preview.videoGravity = .resizeAspectFill
    preview.frame = bounds
    layer.insertSublayer(preview, at: 0)

    captureSession = session
    previewLayer = preview
    sessionConfiguredFacing = facing

    let activeFacing = facing
    sessionQueue.async { [weak self] in
      session.startRunning()
      DispatchQueue.main.async { [weak self] in
        guard let self, self.isActive else { return }
        self.onCustomEvent?("ready", self.encodeJson(["facing": activeFacing]))
      }
    }
  }

  private func stopSession() {
    desiredRunning = false
    sessionGeneration &+= 1
    guard let session = captureSession else { return }
    // Always reconcile on sessionQueue so a queued `startRunning()` ahead of us is properly stopped.
    sessionQueue.async {
      if session.isRunning {
        session.stopRunning()
      }
    }
  }

  private func tearDownSession() {
    stopSession()
    previewLayer?.removeFromSuperlayer()
    previewLayer = nil
    captureSession = nil
    metadataDelegate = nil
    sessionConfiguredFacing = nil
  }

  private func mapBarcodeTypes(
    _ requested: [String],
    available: [AVMetadataObject.ObjectType]
  ) -> [AVMetadataObject.ObjectType] {
    var out: [AVMetadataObject.ObjectType] = []
    for raw in requested {
      let mapped: AVMetadataObject.ObjectType? =
        switch raw.lowercased() {
        case "qr": .qr
        case "ean13": .ean13
        case "ean8": .ean8
        case "code128": .code128
        case "code39": .code39
        case "pdf417": .pdf417
        case "aztec": .aztec
        case "datamatrix": .dataMatrix
        default: nil
        }
      if let mapped, available.contains(mapped), !out.contains(mapped) {
        out.append(mapped)
      }
    }
    if out.isEmpty, available.contains(.qr) {
      out.append(.qr)
    }
    return out
  }

  private func encodeJson(_ dict: [String: Any]) -> String {
    guard let data = try? JSONSerialization.data(withJSONObject: dict, options: [.withoutEscapingSlashes]),
      let str = String(data: data, encoding: .utf8)
    else {
      return "{}"
    }
    return str
  }

  private final class MetadataDelegate: NSObject, AVCaptureMetadataOutputObjectsDelegate {
    private let onCode: (String, String) -> Void

    init(onCode: @escaping (String, String) -> Void) {
      self.onCode = onCode
    }

    func metadataOutput(
      _ output: AVCaptureMetadataOutput,
      didOutput metadataObjects: [AVMetadataObject],
      from connection: AVCaptureConnection
    ) {
      for obj in metadataObjects {
        guard let readable = obj as? AVMetadataMachineReadableCodeObject,
          let value = readable.stringValue,
          !value.isEmpty
        else { continue }
        let codeType = readable.type == .qr ? "qr" : readable.type.rawValue
        onCode(codeType, value)
        return
      }
    }
  }
}
#endif
