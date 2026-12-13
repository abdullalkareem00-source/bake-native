package bakenative.app.cameraview

import android.content.Context
import android.widget.FrameLayout
import com.bakenative.BakeNativeCustomView

/**
 * Registry view entry for `CameraView`.
 * `BakeViewHost` provides the built-in Camera2 + ZXing QR host view for
 * `BakeNativeCustomViewRegistry.typeIdFor("CameraView")`; apps can customize and register this view.
 */
class CameraViewView(context: Context) : FrameLayout(context), BakeNativeCustomView {
    private var eventEmitter: ((event: String, payloadJson: String?) -> Unit)? = null
    private var lastPayload: String = ""

    override fun applyCustomPayload(payload: String) {
        lastPayload = payload
    }

    override fun setCustomEventEmitter(emitter: ((event: String, payloadJson: String?) -> Unit)?) {
        eventEmitter = emitter
    }
}
