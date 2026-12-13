---
"@bake-native/core": minor
---

`alert()` and `confirm()` on native targets show the platform's system dialog (UIAlertController, NSAlert, AlertDialog, a Windows message box) and return a Promise: `if (await confirm(x))` works on every target. A `confirm()` result that is not awaited or returned is a build error (`global-confirm-sync`), so is `.then` on either (`global-dialog-then`, it throws on the web), and a bare `alert(x)` followed by more code warns (`global-alert-unawaited`). `prompt()` stays a build error on native.
