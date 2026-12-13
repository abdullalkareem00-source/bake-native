import AVFoundation
import CoreMediaIO
import Foundation

final class Frames: NSObject, AVCaptureVideoDataOutputSampleBufferDelegate {
    let path: String
    let duration: Double
    let queue: DispatchQueue
    let done = DispatchSemaphore(value: 0)
    var result: Result<Int, Error>?
    var writer: AVAssetWriter?
    var input: AVAssetWriterInput?
    var start: CMTime = .invalid
    var count = 0
    var finished = false

    init(path: String, duration: Double, queue: DispatchQueue) {
        self.path = path
        self.duration = duration
        self.queue = queue
    }

    func finishIfNeeded() {
        guard !finished, let input, let writer else { return }
        finished = true
        input.markAsFinished()
        writer.finishWriting {
            if writer.status == .completed {
                self.result = .success(self.count)
            } else {
                self.result = .failure(writer.error ?? CocoaError(.fileWriteUnknown))
            }
            self.done.signal()
        }
    }

    func captureOutput(_ output: AVCaptureOutput, didOutput sample: CMSampleBuffer, from _: AVCaptureConnection) {
        guard !finished else { return }
        let pts = CMSampleBufferGetPresentationTimeStamp(sample)
        do {
            if writer == nil {
                guard let image = CMSampleBufferGetImageBuffer(sample) else { return }
                let w = try AVAssetWriter(outputURL: URL(fileURLWithPath: path), fileType: .mp4)
                let i = AVAssetWriterInput(mediaType: .video, outputSettings: [
                    AVVideoCodecKey: AVVideoCodecType.h264,
                    AVVideoWidthKey: CVPixelBufferGetWidth(image),
                    AVVideoHeightKey: CVPixelBufferGetHeight(image),
                    AVVideoCompressionPropertiesKey: [AVVideoAverageBitRateKey: 10_000_000],
                ])
                i.expectsMediaDataInRealTime = true
                guard w.canAdd(i) else { throw CocoaError(.fileWriteUnknown) }
                w.add(i)
                guard w.startWriting() else { throw w.error ?? CocoaError(.fileWriteUnknown) }
                w.startSession(atSourceTime: pts)
                writer = w
                input = i
                start = pts
            }
            guard let input, let writer else { return }
            if input.isReadyForMoreMediaData {
                guard input.append(sample) else { throw writer.error ?? CocoaError(.fileWriteUnknown) }
                count += 1
                if count == 1 {
                    print("RECORDING")
                    fflush(stdout)
                    // CoreMediaIO stops emitting frames when the iOS screen becomes static
                    // (e.g. after cold start finishes); finalize on wall-clock duration too.
                    queue.asyncAfter(deadline: .now() + duration + 0.15) { [weak self] in
                        self?.finishIfNeeded()
                    }
                }
            }
            if CMTimeSubtract(pts, start).seconds >= duration {
                finishIfNeeded()
            }
        } catch {
            finished = true
            result = .failure(error)
            done.signal()
        }
    }
}

func main() throws {
    let args = CommandLine.arguments
    guard args.count == 5, let seconds = Double(args[2]), seconds > 0 else {
        throw NSError(domain: "Usage: record-ios-device <output.mp4> <seconds> <udid> <single-wired-device>", code: 1)
    }
    var property = CMIOObjectPropertyAddress(
        mSelector: CMIOObjectPropertySelector(kCMIOHardwarePropertyAllowScreenCaptureDevices),
        mScope: CMIOObjectPropertyScope(kCMIOObjectPropertyScopeGlobal),
        mElement: CMIOObjectPropertyElement(kCMIOObjectPropertyElementMain)
    )
    var enabled: UInt32 = 1
    let status = CMIOObjectSetPropertyData(
        CMIOObjectID(kCMIOObjectSystemObject),
        &property,
        0,
        nil,
        UInt32(MemoryLayout<UInt32>.size),
        &enabled
    )
    guard status == 0 else { throw NSError(domain: "CMIO discovery", code: Int(status)) }

    let discovery = AVCaptureDevice.DiscoverySession(
        deviceTypes: [.external],
        mediaType: .muxed,
        position: .unspecified
    )
    let deadline = Date().addingTimeInterval(15)
    while !discovery.devices.contains(where: { $0.modelID == "iOS Device" }) && Date() < deadline {
        RunLoop.current.run(until: Date().addingTimeInterval(0.1))
    }
    let devices = discovery.devices.filter { $0.modelID == "iOS Device" }
    let udid = args[3].lowercased().replacingOccurrences(of: "-", with: "")
    let matched = devices.first {
        $0.uniqueID.lowercased().replacingOccurrences(of: "-", with: "").contains(udid)
    }
    let unambiguous = args[4] == "1" && devices.count == 1 ? devices.first : nil
    guard let device = matched ?? unambiguous else {
        throw NSError(domain: "Connect a benchmark iPhone by USB for screen capture", code: 2)
    }

    let s = AVCaptureSession()
    let input = try AVCaptureDeviceInput(device: device)
    let captureQueue = DispatchQueue(label: "device-screen")
    let frames = Frames(path: args[1], duration: seconds, queue: captureQueue)
    let output = AVCaptureVideoDataOutput()
    output.alwaysDiscardsLateVideoFrames = true
    output.videoSettings = [kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA]
    output.setSampleBufferDelegate(frames, queue: captureQueue)
    guard s.canAddInput(input) else { throw NSError(domain: "Wired source could not be attached", code: 3) }
    s.addInput(input)
    guard s.canAddOutput(output) else { throw NSError(domain: "Video output could not be attached", code: 4) }
    s.addOutput(output)
    s.startRunning()
    guard frames.done.wait(timeout: .now() + seconds + 12) == .success, let result = frames.result else {
        throw NSError(domain: "No complete wired screen capture", code: 5)
    }
    s.stopRunning()
    print("frames: \(try result.get())")
}

do {
    try main()
} catch {
    FileHandle.standardError.write(Data("\(error)\n".utf8))
    exit(1)
}
