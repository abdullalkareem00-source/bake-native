#if canImport(UIKit)
import Foundation
import UIKit

enum BakeTextEditKind: Equatable, Sendable {
  case none
  case insertText
  case deleteBackward
  case lineBreak
  case submit

  var domInputType: String? {
    switch self {
    case .none, .submit: nil
    case .insertText: "insertText"
    case .deleteBackward: "deleteContentBackward"
    case .lineBreak: "insertLineBreak"
    }
  }
}

enum BakeKeyPhase: Equatable, Sendable {
  case down
  case up
}

enum BakeCompositionPhase: Equatable, Sendable {
  case start
  case update
  case end
}

struct BakeInputMeta: Equatable, Sendable {
  let value: String
  let inputType: String
  let data: String?
  let isComposing: Bool
}

/// Coordinates UIKit soft-keyboard and IME edits into DOM-compliant
/// `keydown` -> `beforeinput` -> `input` -> `keyup` (+ `composition*`) sequences,
/// matching Safari iOS 26.4 behavior and synchronous `preventDefault()` gating.
@MainActor
final class BakeTextEditing {
  /// Returns `true` if allowed (not `defaultPrevented`). Return value is ignored for `.up`.
  var onKey: (@MainActor (BakeKeyPhase, String, String, UInt32, Bool) -> Bool)?
  /// `(inputType, data, cancelable, isComposing) -> allowed`.
  var onBeforeInput: (@MainActor (String, String?, Bool, Bool) -> Bool)?
  /// Fired when text or marked composition changes after an allowed edit.
  var onInput: (@MainActor (BakeInputMeta) -> Void)?
  /// Fired for IME composition lifecycle (`compositionstart`, `compositionupdate`, `compositionend`).
  var onComposition: (@MainActor (BakeCompositionPhase, String) -> Void)?

  private(set) var kind: BakeTextEditKind = .none
  private(set) var data: String = ""
  private var active: (key: String, code: String, keyCode: UInt32, composing: Bool)?
  private var delegateEdit: Bool = false
  private var last: (String, String?) = ("", nil)
  private var isComposingSession: Bool = false
  private var lastCompositionData: String = ""
  private var pendingCompositionEnd: String?

  func reset(value: String) {
    if delegateEdit { finish() }
    last = (value, nil)
    isComposingSession = false
    lastCompositionData = ""
    pendingCompositionEnd = nil
  }

  func didChange(_ input: UITextInput, value: String) {
    let marked = input.markedTextRange.flatMap { input.text(in: $0) }
    guard last.0 != value || last.1 != marked else {
      if delegateEdit { finish() }
      return
    }
    last = (value, marked)

    if let marked {
      if !isComposingSession {
        isComposingSession = true
        onComposition?(.start, "")
      }
      lastCompositionData = marked
      onComposition?(.update, marked)
      _ = onBeforeInput?("insertCompositionText", marked, false, true)
      onInput?(BakeInputMeta(value: value, inputType: "insertCompositionText", data: marked, isComposing: true))
    } else if isComposingSession {
      let committed = !data.isEmpty ? data : lastCompositionData
      onComposition?(.update, committed)
      _ = onBeforeInput?("insertCompositionText", committed, false, true)
      onInput?(BakeInputMeta(value: value, inputType: "insertCompositionText", data: committed, isComposing: true))
      isComposingSession = false
      lastCompositionData = ""
      if active != nil {
        pendingCompositionEnd = committed
      } else {
        onComposition?(.end, committed)
      }
    } else {
      let inputType = kind.domInputType ?? "insertText"
      let inputData: String? = switch kind {
      case .insertText: data
      case .deleteBackward, .lineBreak, .submit, .none: nil
      }
      onInput?(BakeInputMeta(value: value, inputType: inputType, data: inputData, isComposing: false))
    }

    if delegateEdit { finish() }
  }

  func didUnmark(_ input: UITextInput, value: String, committed: String?) {
    last = (value, nil)
    guard isComposingSession else { return }
    let finalData = committed ?? lastCompositionData
    isComposingSession = false
    lastCompositionData = ""
    if active != nil {
      pendingCompositionEnd = finalData
    } else {
      onComposition?(.end, finalData)
    }
  }

  /// Some keyboards edit UIKit's internal field editor directly rather than calling
  /// `insertText` on the control itself. The delegate gates that edit before it takes effect.
  func shouldChange(_ edit: BakeTextEditKind, data: String, composing: Bool, changesText: Bool) -> Bool {
    if active != nil { return true }
    guard begin(edit, data, composing: composing) else { return false }
    // UITextField can send editingChanged on a later UIKit turn. Keep the edit
    // metadata until that notification rather than sending keyup before input.
    delegateEdit = changesText
    if !changesText { finish() }
    return true
  }

  func run(
    _ edit: BakeTextEditKind,
    _ text: String = "",
    composing: Bool,
    beforeInput: Bool = true,
    _ apply: () -> Void
  ) {
    if active != nil {
      apply()
      return
    }
    guard begin(edit, text, composing: composing, beforeInput: beforeInput) else { return }
    defer { finish() }
    apply()
  }

  private func begin(
    _ edit: BakeTextEditKind,
    _ text: String,
    composing: Bool,
    beforeInput: Bool = true
  ) -> Bool {
    let event: (String, String, UInt32) = if composing {
      ("Process", "", 229)
    } else {
      switch edit {
      case .deleteBackward: ("Backspace", "Backspace", 8)
      case .lineBreak, .submit: ("Enter", "Enter", 13)
      default: Self.characterKey(text)
      }
    }
    let (name, code, keyCode) = event
    if composing {
      _ = onKey?(.down, name, code, keyCode, true)
    } else {
      if onKey?(.down, name, code, keyCode, false) == false {
        _ = onKey?(.up, name, code, keyCode, false)
        return false
      }
      if beforeInput, let domType = edit.domInputType {
        let beforeData: String? = (edit == .insertText) ? text : nil
        if onBeforeInput?(domType, beforeData, true, false) == false {
          _ = onKey?(.up, name, code, keyCode, false)
          return false
        }
      }
    }
    active = (name, code, keyCode, composing)
    kind = composing ? .none : edit
    data = text
    return true
  }

  // WebKit's virtual key for an on-screen character, not the position of the
  // onscreen key. Some characters (emoji, non-Latin layouts) have no DOM code.
  static func characterKey(_ text: String) -> (String, String, UInt32) {
    if text == "\t" { return ("Tab", "Tab", 9) }
    guard text.count == 1, let char = text.first else { return ("Unidentified", "", 0) }
    if let ascii = char.asciiValue {
      switch ascii {
      case 65...90, 97...122:
        let upper = ascii >= 97 ? ascii - 32 : ascii
        return (text, "Key\(UnicodeScalar(upper))", UInt32(upper))
      case 48...57:
        return (text, "Digit\(char)", UInt32(ascii))
      default:
        break
      }
    }
    for (digit, shifted) in ")!@#$%^&*(".enumerated() where char == shifted {
      return (text, "Digit\(digit)", UInt32(48 + digit))
    }
    let (code, vk): (String, UInt32) = switch char {
    case " ": ("Space", 32)
    case ";", ":": ("Semicolon", 186)
    case "=", "+": ("Equal", 187)
    case ",", "<": ("Comma", 188)
    case "-", "_": ("Minus", 189)
    case ".", ">": ("Period", 190)
    case "/", "?": ("Slash", 191)
    case "`", "~": ("Backquote", 192)
    case "[", "{": ("BracketLeft", 219)
    case "\\", "|": ("Backslash", 220)
    case "]", "}": ("BracketRight", 221)
    case "'", "\"": ("Quote", 222)
    default: ("", 0)
    }
    return (text, code, vk)
  }

  private func finish() {
    guard let event = active else { return }
    active = nil
    delegateEdit = false
    data = ""
    kind = .none
    _ = onKey?(.up, event.key, event.code, event.keyCode, event.composing)
    if let endData = pendingCompositionEnd {
      pendingCompositionEnd = nil
      onComposition?(.end, endData)
    }
  }
}

@MainActor
protocol BakeMobileInputView: AnyObject {
  var keyboardType: UIKeyboardType { get set }
  var returnKeyType: UIReturnKeyType { get set }
  var autocapitalizationType: UITextAutocapitalizationType { get set }
  var autocorrectionType: UITextAutocorrectionType { get set }
  var spellCheckingType: UITextSpellCheckingType { get set }
  var isSecureTextEntry: Bool { get set }
  var inputView: UIView? { get set }
}

extension UITextField: BakeMobileInputView {}
extension UITextView: BakeMobileInputView {}

struct BakeInputTraits {
  let values: [String: Any]

  init(object: [String: Any]) {
    values = object
  }

  init(_ json: String) {
    values = (try? JSONSerialization.jsonObject(with: Data(json.utf8))) as? [String: Any] ?? [:]
  }

  @MainActor
  func apply(to input: UIView & BakeMobileInputView, defaultReturnKey: UIReturnKeyType) {
    var changed = false

    let rawInputMode = (values["inputMode"] as? String)?.lowercased()
    let rawKeyboard = (values["keyboardType"] as? String)?.lowercased()
    let modeKey = rawInputMode ?? rawKeyboard

    if let modeKey {
      let wantHidden = rawInputMode == "none"
      if wantHidden {
        if input.inputView == nil {
          input.inputView = UIView()
          changed = true
        }
      } else if input.inputView != nil {
        input.inputView = nil
        changed = true
      }

      let targetKb: UIKeyboardType = switch modeKey {
      case "email", "email-address": .emailAddress
      case "number", "numeric", "number-pad": .numberPad
      case "decimal", "decimal-pad": .decimalPad
      case "tel", "phone", "phone-pad": .phonePad
      case "url": .URL
      case "search", "web-search": .webSearch
      default: .default
      }
      if input.keyboardType != targetKb {
        input.keyboardType = targetKb
        changed = true
      }
    }

    if let bk = (values["bakeKeyboard"] as? String)?.lowercased(), bk == "ascii" {
      if input.keyboardType != .asciiCapable {
        input.keyboardType = .asciiCapable
        changed = true
      }
    }

    if let rk = ((values["enterKeyHint"] as? String) ?? (values["returnKeyType"] as? String))?.lowercased() {
      let targetRk: UIReturnKeyType = switch rk {
      case "enter": .default
      case "go": .go
      case "next": .next
      case "previous": .default
      case "search": .search
      case "send": .send
      case "done": .done
      default: defaultReturnKey
      }
      if input.returnKeyType != targetRk {
        input.returnKeyType = targetRk
        changed = true
      }
    }

    if let ac = (values["autoCapitalize"] as? String)?.lowercased() {
      let targetCap: UITextAutocapitalizationType = switch ac {
      case "none", "off": UITextAutocapitalizationType.none
      case "words": .words
      case "characters": .allCharacters
      default: .sentences
      }
      if input.autocapitalizationType != targetCap {
        input.autocapitalizationType = targetCap
        changed = true
      }
    }

    if let raw = values["autoCorrect"] {
      let str = (raw as? String)?.lowercased()
      let targetCorr: UITextAutocorrectionType = if (raw as? Bool == false) || str == "off" || str == "false" {
        .no
      } else if (raw as? Bool == true) || str == "on" || str == "true" {
        .yes
      } else {
        .default
      }
      if input.autocorrectionType != targetCorr {
        input.autocorrectionType = targetCorr
        changed = true
      }
      if targetCorr == .no {
        input.inputAssistantItem.leadingBarButtonGroups = []
        input.inputAssistantItem.trailingBarButtonGroups = []
      }
    }

    if let raw = values["spellCheck"] {
      let str = (raw as? String)?.lowercased()
      let isOff = (raw as? Bool == false) || str == "false"
      let isOn = (raw as? Bool == true) || str == "true"
      let targetSpell: UITextSpellCheckingType = isOff ? .no : (isOn ? .yes : .default)
      if input.spellCheckingType != targetSpell {
        input.spellCheckingType = targetSpell
        changed = true
      }
      if isOff {
        if let tf = input as? UITextField {
          tf.smartQuotesType = .no
          tf.smartDashesType = .no
          tf.smartInsertDeleteType = .no
        } else if let tv = input as? UITextView {
          tv.smartQuotesType = .no
          tv.smartDashesType = .no
          tv.smartInsertDeleteType = .no
        }
        input.inputAssistantItem.leadingBarButtonGroups = []
        input.inputAssistantItem.trailingBarButtonGroups = []
      }
    }

    if let autoComplete = (values["autoComplete"] as? String)?.lowercased() {
      let targetContent: UITextContentType? = switch autoComplete {
      case "username": .username
      case "current-password", "password": .password
      case "new-password": .newPassword
      case "one-time-code": .oneTimeCode
      case "email": .emailAddress
      case "tel": .telephoneNumber
      case "name": .name
      case "given-name": .givenName
      case "family-name": .familyName
      case "organization": .organizationName
      case "street-address": .fullStreetAddress
      case "address-line1": .streetAddressLine1
      case "address-line2": .streetAddressLine2
      case "address-level2": .addressCity
      case "address-level1": .addressState
      case "country-name", "country": .countryName
      case "postal-code": .postalCode
      case "cc-number": .creditCardNumber
      case "url": .URL
      case "off", "none": nil
      default: nil
      }
      if let tf = input as? UITextField {
        if tf.textContentType != targetContent {
          tf.textContentType = targetContent
          changed = true
        }
      } else if let tv = input as? UITextView {
        if tv.textContentType != targetContent {
          tv.textContentType = targetContent
          changed = true
        }
      }
    }

    if let sec = (values["secureTextEntry"] as? Bool) ?? (values["secure"] as? Bool) {
      if input.isSecureTextEntry != sec {
        input.isSecureTextEntry = sec
        changed = true
      }
    }

    if changed && input.isFirstResponder {
      input.reloadInputViews()
    }
  }
}
#endif
