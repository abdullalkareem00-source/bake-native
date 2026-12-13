// Audio on iOS and macOS: AVFoundation (AVPlayer + AVAudioRecorder) using closure/timer APIs
// with zero Objective-C or NSObject delegates. Spec: Audio.native.ts next to this file; bake
// build generates AudioSpec. Copied into the app by `bake add audio` (registry/modules/audio);
// the app owns it.
#if canImport(BakeNativeApple)
import BakeNativeApple
#elseif canImport(BakeNativeKit)
import BakeNativeKit
#elseif canImport(BakeNativeAppKit)
import BakeNativeAppKit
#endif
import AVFoundation
import Foundation

/// `native.Audio`: audio playback (`AVPlayer`) and microphone recording (`AVAudioRecorder`).
public final class AudioModule: AudioSpec, @unchecked Sendable {
  private let lock = NSLock()
  private var player: AVPlayer?
  private var endObserver: Any?
  private var isLooping = false
  private var volume: Float = 1.0
  private var recorder: AVAudioRecorder?
  private var recordingURL: URL?
  private var recordingStart: Date?

  public init() {}

  deinit {
    if let observer = endObserver {
      NotificationCenter.default.removeObserver(observer)
    }
    player?.pause()
    recorder?.stop()
  }

  public func load(uri: String, options: AudioPlayOptions?) async throws -> AudioStatus {
    let trimmed = uri.trimmingCharacters(in: .whitespacesAndNewlines)
    guard !trimmed.isEmpty, let url = Self.resolveURL(trimmed) else {
      throw BakeNativeModuleError(code: "E_ARGUMENT", "Audio.load: invalid URI \"\(uri)\"")
    }
    if let requestedVolume = options?.volume {
      guard requestedVolume.isFinite && requestedVolume >= 0.0 && requestedVolume <= 1.0 else {
        throw BakeNativeModuleError(code: "E_ARGUMENT", "Audio.load: volume must be finite and in [0, 1]")
      }
    }
    #if os(iOS)
    let session = AVAudioSession.sharedInstance()
    try? session.setCategory(.playback, mode: .default)
    try? session.setActive(true)
    #endif

    let item = AVPlayerItem(url: url)
    let newPlayer = AVPlayer(playerItem: item)
    lock.lock()
    let currentVol = Double(volume)
    lock.unlock()
    let vol = Float(options?.volume ?? currentVol)
    let loop = options?.isLooping ?? false
    newPlayer.volume = vol

    lock.lock()
    if let prev = endObserver {
      NotificationCenter.default.removeObserver(prev)
      endObserver = nil
    }
    player?.pause()
    player = newPlayer
    volume = vol
    isLooping = loop
    endObserver = NotificationCenter.default.addObserver(
      forName: .AVPlayerItemDidPlayToEndTime,
      object: item,
      queue: .main
    ) { [weak self, weak newPlayer] _ in
      guard let self, let active = newPlayer else { return }
      self.lock.lock()
      let shouldLoop = self.isLooping
      self.lock.unlock()
      if shouldLoop {
        active.seek(to: .zero)
        active.play()
      }
    }
    lock.unlock()

    return currentStatus()
  }

  public func unload() async throws {
    lock.lock()
    let prevObserver = endObserver
    let active = player
    endObserver = nil
    player = nil
    isLooping = false
    lock.unlock()
    if let prevObserver {
      NotificationCenter.default.removeObserver(prevObserver)
    }
    active?.pause()
  }

  public func play() async throws {
    lock.lock()
    let active = player
    lock.unlock()
    guard let active else {
      throw BakeNativeModuleError(code: "E_FAILED", "Audio.play: no audio source is loaded")
    }
    active.play()
  }

  public func pause() async throws {
    lock.lock()
    let active = player
    lock.unlock()
    active?.pause()
  }

  public func stop() async throws {
    lock.lock()
    let active = player
    lock.unlock()
    active?.pause()
    if let active {
      await active.seek(to: .zero)
    }
  }

  public func seek(seconds: Double) async throws {
    guard seconds.isFinite && seconds >= 0.0 else {
      throw BakeNativeModuleError(code: "E_ARGUMENT", "Audio.seek: seconds must be finite and >= 0")
    }
    lock.lock()
    let active = player
    lock.unlock()
    guard let active else {
      throw BakeNativeModuleError(code: "E_FAILED", "Audio.seek: no audio source is loaded")
    }
    let target = CMTime(seconds: seconds, preferredTimescale: 1000)
    await active.seek(to: target)
  }

  public func setVolume(volume: Double) async throws {
    guard volume.isFinite && volume >= 0.0 && volume <= 1.0 else {
      throw BakeNativeModuleError(code: "E_ARGUMENT", "Audio.setVolume: volume must be finite and in [0, 1]")
    }
    let next = Float(volume)
    lock.lock()
    self.volume = next
    let active = player
    lock.unlock()
    active?.volume = next
  }

  public func getStatus() async throws -> AudioStatus {
    currentStatus()
  }

  public func startRecording() async throws {
    #if os(iOS)
    let session = AVAudioSession.sharedInstance()
    if session.recordPermission == .denied {
      throw BakeNativeModuleError(code: "E_PERMISSION", "Audio.startRecording: microphone permission denied")
    }
    do {
      try session.setCategory(.playAndRecord, mode: .default, options: [.defaultToSpeaker])
      try session.setActive(true)
    } catch {
      throw BakeNativeModuleError(code: "E_FAILED", "Audio.startRecording: \(error.localizedDescription)")
    }
    #endif

    let fileURL = FileManager.default.temporaryDirectory
      .appendingPathComponent("bakenative-recording-\(UUID().uuidString).m4a")
    let settings: [String: Any] = [
      AVFormatIDKey: Int(kAudioFormatMPEG4AAC),
      AVSampleRateKey: 44_100.0,
      AVNumberOfChannelsKey: 1,
      AVEncoderAudioQualityKey: AVAudioQuality.high.rawValue,
    ]

    do {
      let rec = try AVAudioRecorder(url: fileURL, settings: settings)
      guard rec.record() else {
        throw BakeNativeModuleError(code: "E_FAILED", "Audio.startRecording: recorder failed to start")
      }
      lock.lock()
      recorder?.stop()
      recorder = rec
      recordingURL = fileURL
      recordingStart = Date()
      lock.unlock()
    } catch let error as BakeNativeModuleError {
      throw error
    } catch {
      throw BakeNativeModuleError(code: "E_FAILED", "Audio.startRecording: \(error.localizedDescription)")
    }
  }

  public func stopRecording() async throws -> AudioRecordingResult {
    lock.lock()
    let rec = recorder
    let url = recordingURL
    let started = recordingStart
    recorder = nil
    recordingURL = nil
    recordingStart = nil
    lock.unlock()

    guard let rec, let url else {
      throw BakeNativeModuleError(code: "E_FAILED", "Audio.stopRecording: no active recording")
    }
    let duration = rec.currentTime > 0 ? rec.currentTime : Date().timeIntervalSince(started ?? Date())
    rec.stop()
    return AudioRecordingResult(uri: url.absoluteString, durationSeconds: max(0.0, duration))
  }

  public func onStatusUpdate(emit: @escaping @Sendable (AudioStatus) -> Void) throws -> BakeNativeSubscription {
    let queue = DispatchQueue(label: "bakenative.audio.status", qos: .utility)
    let timer = DispatchSource.makeTimerSource(queue: queue)
    timer.schedule(deadline: .now(), repeating: .milliseconds(250))
    timer.setEventHandler { [weak self] in
      guard let self else { return }
      emit(self.currentStatus())
    }
    timer.resume()
    return BakeNativeSubscription {
      timer.cancel()
    }
  }

  private func currentStatus() -> AudioStatus {
    lock.lock()
    let active = player
    let vol = Double(volume)
    let loop = isLooping
    lock.unlock()

    guard let active else {
      return AudioStatus(
        isLoaded: false,
        isPlaying: false,
        positionSeconds: 0,
        durationSeconds: 0,
        volume: vol,
        isLooping: loop
      )
    }
    let pos = active.currentTime().seconds
    let dur = active.currentItem?.duration.seconds ?? 0
    return AudioStatus(
      isLoaded: true,
      isPlaying: active.timeControlStatus == .playing || active.rate > 0,
      positionSeconds: pos.isFinite ? max(0, pos) : 0,
      durationSeconds: dur.isFinite ? max(0, dur) : 0,
      volume: Double(active.volume),
      isLooping: loop
    )
  }

  private static func resolveURL(_ uri: String) -> URL? {
    if uri.hasPrefix("/") {
      return URL(fileURLWithPath: uri)
    }
    return URL(string: uri)
  }
}
