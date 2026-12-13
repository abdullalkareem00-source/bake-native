package bakenative.app.core

import androidx.annotation.Keep
import com.bakenative.generated.CoreSpec
import uniffi.core.Bindings

/** Calls into its Maven dependencies (JNA as an AAR, androidx.annotation) and its Kotlin sources. */
@Keep
class CoreModule : CoreSpec() {
    override fun ping() {
        Bindings.platform()
    }
}
