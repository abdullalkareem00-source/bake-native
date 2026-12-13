// Stands in for UniFFI's generated Kotlin bindings (android.sources): they use JNA.
package uniffi.core

import com.sun.jna.Platform

object Bindings {
    fun platform(): Boolean = Platform.isAndroid()
}
