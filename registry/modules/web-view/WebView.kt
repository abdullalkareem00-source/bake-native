package bakenative.app.webview

import android.content.Context
import android.widget.FrameLayout
import com.bakenative.BakeNativeCustomView

/**
 * Registry view entry for `WebView`.
 * `BakeViewHost` provides the built-in Android WebView host view for
 * `BakeNativeCustomViewRegistry.typeIdFor("WebView")`; apps can customize and register this view.
 */
class WebViewView(context: Context) : FrameLayout(context), BakeNativeCustomView {
    private var eventEmitter: ((event: String, payloadJson: String?) -> Unit)? = null
    private var lastPayload: String = ""

    override fun applyCustomPayload(payload: String) {
        lastPayload = payload
    }

    override fun setCustomEventEmitter(emitter: ((event: String, payloadJson: String?) -> Unit)?) {
        eventEmitter = emitter
    }
}
