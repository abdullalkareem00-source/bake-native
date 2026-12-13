#if canImport(UIKit)
import Foundation

@MainActor
final class BakeWebSockets: NSObject, @preconcurrency URLSessionWebSocketDelegate {
  private struct Connection {
    let task: URLSessionWebSocketTask
    let protocols: [String]
  }

  private var sockets: [Int: Connection] = [:]
  private var session: URLSession?
  private let dispatch: ([String: Any]) -> Void

  init(dispatch: @escaping ([String: Any]) -> Void) {
    self.dispatch = dispatch
  }

  func invoke(_ method: String, _ args: [Any]) -> BakeUIKitHost.ModuleCallResult {
    guard let id = (args.first as? NSNumber)?.intValue else { return .error("Missing socket id") }
    if method == "open" {
      guard args.count == 3, let address = args[1] as? String, let url = URL(string: address),
        let protocols = args[2] as? [String] else { return .error("Invalid socket request") }
      let session = self.session ?? URLSession(configuration: .default, delegate: self, delegateQueue: .main)
      self.session = session
      // Passing [] emits an empty Sec-WebSocket-Protocol header, which servers reject.
      let task = protocols.isEmpty
        ? session.webSocketTask(with: url)
        : session.webSocketTask(with: url, protocols: protocols)
      task.maximumMessageSize = 16 * 1024 * 1024
      task.taskDescription = String(id)
      sockets[id] = Connection(task: task, protocols: protocols)
      task.resume()
      return .sync(true)
    }
    guard let task = sockets[id]?.task else { return .sync(false) }
    switch method {
    case "send":
      let message: URLSessionWebSocketTask.Message
      let size: Int
      if let bytes = args.dropFirst().first as? Data {
        message = .data(bytes)
        size = bytes.count
      } else if let text = args.dropFirst().first as? String {
        message = .string(text)
        size = text.utf8.count
      } else { return .sync(false) }
      task.send(message) { [weak self] error in
        DispatchQueue.main.async {
          guard let self, self.sockets[id]?.task === task else { return }
          if error != nil { self.finish(task) }
          else { self.dispatch(["id": id, "type": "sent", "data": size]) }
        }
      }
    case "close":
      guard args.count == 3, let code = args[1] as? NSNumber, let reason = args[2] as? String,
        let status = URLSessionWebSocketTask.CloseCode(rawValue: code.intValue) else { return .sync(false) }
      task.cancel(with: status, reason: Data(reason.utf8))
    case "cancel":
      sockets.removeValue(forKey: id)
      task.cancel()
    default: return .error("Unknown WebSocket method")
    }
    return .sync(true)
  }

  func cancelAll() {
    sockets.removeAll()
    session?.invalidateAndCancel()
    session = nil
  }

  func urlSession(_ session: URLSession, task: URLSessionTask,
    willPerformHTTPRedirection response: HTTPURLResponse, newRequest request: URLRequest,
    completionHandler: @escaping @Sendable (URLRequest?) -> Void) {
    completionHandler(nil)
  }

  func urlSession(_ session: URLSession, webSocketTask task: URLSessionWebSocketTask,
    didOpenWithProtocol selected: String?) {
    guard let id = Int(task.taskDescription ?? ""), let socket = sockets[id], socket.task === task else { return }
    guard selected.map(socket.protocols.contains) ?? socket.protocols.isEmpty else {
      finish(task)
      return
    }
    dispatch(["id": id, "type": "open", "data": selected ?? ""])
    receive(task, id)
  }

  private func receive(_ task: URLSessionWebSocketTask, _ id: Int) {
    task.receive { [weak self] result in
      DispatchQueue.main.async {
        guard let self, self.sockets[id]?.task === task else { return }
        let data: Any
        switch result {
        case .success(.string(let text)): data = text
        case .success(.data(let bytes)): data = bytes
        default: self.finish(task); return
        }
        self.dispatch(["id": id, "type": "message", "data": data])
        self.receive(task, id)
      }
    }
  }

  func urlSession(_ session: URLSession, task: URLSessionTask, didCompleteWithError error: Error?) {
    if let socket = task as? URLSessionWebSocketTask { finish(socket) }
  }

  func urlSession(_ session: URLSession, webSocketTask task: URLSessionWebSocketTask,
    didCloseWith closeCode: URLSessionWebSocketTask.CloseCode, reason: Data?) {
    finish(task)
  }

  private func finish(_ task: URLSessionWebSocketTask) {
    guard let id = Int(task.taskDescription ?? ""), sockets[id]?.task === task else { return }
    sockets.removeValue(forKey: id)
    if task.closeCode == .invalid || task.closeCode == .abnormalClosure {
      task.cancel()
      dispatch(["id": id, "type": "error"])
    } else {
      dispatch(["id": id, "type": "close", "code": task.closeCode.rawValue,
        "reason": String(decoding: task.closeReason ?? Data(), as: UTF8.self)])
    }
  }
}
#endif
