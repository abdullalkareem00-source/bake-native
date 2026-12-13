package __PACKAGE__

import android.content.Context
import android.widget.TextView
import com.bakenative.BakeNativeCustomView
import org.json.JSONObject

class Bake__NAME__(context: Context) : TextView(context), BakeNativeCustomView {
    override fun applyCustomPayload(payload: String) {
        text = JSONObject(payload).optString("text", "")
    }

    override fun setCustomEventEmitter(emitter: ((event: String, payloadJson: String?) -> Unit)?) = Unit
}
