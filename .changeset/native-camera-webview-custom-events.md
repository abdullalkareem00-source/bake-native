---
"@bake-native/react": patch
---

Support custom native view event dispatch (`onCustomEvent`) in the React Signal reconciler and add built-in native `BakeCameraView` (`customTypeId = 201`) and `BakeWebView` (`customTypeId = 202`) views on iOS (UIKit `AVCaptureSession` + `WKWebView`) and Android (`Camera2` + `android.webkit.WebView`).
