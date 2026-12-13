// Clipboard on Android: the primary clip as plain text (ClipboardManager). Spec: Clipboard.native.ts
// next to this file. Copied into the app by `bake add clipboard` (registry/modules/clipboard); the
// app owns it. The next bake build registers it (.bake/native/android, generated).
//
// Android 10+ lets an app read the clipboard only while it has focus; reading from the background
// gives null. Both members (suspend: a background thread) post to the main thread
// (ClipboardManager is a UI service).
package bakenative.app.clipboard

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.os.Handler
import android.os.Looper
import com.bakenative.generated.ClipboardSpec
import com.bakenative.modules.BakeNativeModuleError
import kotlin.coroutines.resume
import kotlin.coroutines.resumeWithException
import kotlin.coroutines.suspendCoroutine

/** `native.Clipboard.writeText(text)`, `.readText()`. `context`: the view's context. */
class ClipboardModule(private val context: Context) : ClipboardSpec() {
    private val clipboard: ClipboardManager?
        get() = context.getSystemService(Context.CLIPBOARD_SERVICE) as? ClipboardManager

    override suspend fun writeText(text: String) = suspendCoroutine { done ->
        main.post {
            val board = clipboard ?: return@post done.resumeWithException(BakeNativeModuleError("E_FAILED", "no clipboard service"))
            try {
                board.setPrimaryClip(ClipData.newPlainText("text", text))
                done.resume(Unit)
            } catch (e: SecurityException) {
                done.resumeWithException(BakeNativeModuleError("E_PERMISSION", e.message ?: "the system did not allow writing the clipboard"))
            } catch (e: RuntimeException) {
                done.resumeWithException(BakeNativeModuleError("E_FAILED", e.message ?: "the clipboard did not take the text"))
            }
        }
    }

    override suspend fun readText(): String? = suspendCoroutine { done ->
        main.post {
            val clip = clipboard?.primaryClip
            done.resume(if (clip == null || clip.itemCount == 0) null else clip.getItemAt(0).coerceToText(context)?.toString())
        }
    }

    companion object {
        private val main by lazy { Handler(Looper.getMainLooper()) }
    }
}
