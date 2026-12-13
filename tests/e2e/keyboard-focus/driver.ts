// What tests/keyboard-focus.e2e.ts needs from a platform: the same scenarios and the same checks
// run on every target through one of these (android.ts, ios.ts). Labels are what the fixture app
// (tests/keyboard-focus) shows: a button's or an area's text, a field's placeholder.
export interface KeyboardFocusDriver {
  /** The fixture app opened fresh (the first screen, nothing focused, the keyboard down). */
  open(): Promise<void>;
  /** A tap at the center of what shows `label` (text, or a field's placeholder). */
  tap(label: string): Promise<void>;
  /** Typed into the focused field through the soft keyboard. */
  type(text: string): Promise<void>;
  /** The keyboard's Enter (Return) key. */
  enter(): Promise<void>;
  /** Whether the platform shows its soft keyboard (the platform's own state, never the app's). */
  keyboardShown(): Promise<boolean>;
  /** Every text on screen (texts, field values, placeholders), from the accessibility tree. */
  texts(): Promise<string[]>;
  /** The app stopped, the device left at its home screen. */
  close(): Promise<void>;
}
