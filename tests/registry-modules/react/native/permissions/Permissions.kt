// Permissions on Android: runtime permission checks, NotificationManager, BiometricManager and
// Activity permission request dispatch. Spec: Permissions.native.ts next to this file.
// Copied into the app by `bake add permissions` (registry/modules/permissions); the app owns it.
package bakenative.app.permissions

import android.Manifest
import android.app.Activity
import android.app.NotificationManager
import android.content.Context
import android.content.ContextWrapper
import android.content.pm.PackageManager
import android.hardware.biometrics.BiometricManager
import android.os.Build
import android.os.Handler
import android.os.Looper
import com.bakenative.generated.PermissionName
import com.bakenative.generated.PermissionState
import com.bakenative.generated.PermissionsSpec
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.atomic.AtomicInteger
import kotlin.coroutines.Continuation
import kotlin.coroutines.resume
import kotlin.coroutines.suspendCoroutine

/**
 * `native.Permissions` on Android.
 *
 * `context`: the view's context (an Activity or ContextWrapper of one).
 * `requester`: optional custom permission requester (used by host ActivityResultLaunchers or tests).
 * When `requester` is null, `request` invokes `Activity.requestPermissions` and waits for
 * [onRequestPermissionsResult] to be forwarded from the host Activity.
 */
class PermissionsModule(
    private val context: Context,
    private val requester: (suspend (Array<String>) -> Map<String, Boolean>)? = null,
) : PermissionsSpec() {
    private val prefs by lazy { context.getSharedPreferences(PREFS_FILE, Context.MODE_PRIVATE) }

    override suspend fun status(name: PermissionName): PermissionState {
        if (name == PermissionName.BIOMETRICS) {
            return biometricsStatus()
        }
        if (name == PermissionName.NOTIFICATIONS) {
            val nm = context.getSystemService(NotificationManager::class.java)
            if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) {
                return if (nm?.areNotificationsEnabled() != false) PermissionState.GRANTED else PermissionState.DENIED
            }
            val granted = context.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED
            if (granted) {
                return if (nm?.areNotificationsEnabled() != false) PermissionState.GRANTED else PermissionState.DENIED
            }
            return deniedOrUndetermined(Manifest.permission.POST_NOTIFICATIONS)
        }
        if (name == PermissionName.PHOTOS && Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
            val full = context.checkSelfPermission(Manifest.permission.READ_MEDIA_IMAGES) == PackageManager.PERMISSION_GRANTED
            if (full) return PermissionState.GRANTED
            val partial = context.checkSelfPermission(Manifest.permission.READ_MEDIA_VISUAL_USER_SELECTED) == PackageManager.PERMISSION_GRANTED
            if (partial) return PermissionState.LIMITED
            return deniedOrUndetermined(Manifest.permission.READ_MEDIA_IMAGES)
        }
        val perms = manifestPermissions(name)
        if (perms.isEmpty()) return PermissionState.GRANTED
        val missing = perms.firstOrNull { context.checkSelfPermission(it) != PackageManager.PERMISSION_GRANTED }
            ?: return PermissionState.GRANTED
        return deniedOrUndetermined(missing)
    }

    override suspend fun request(name: PermissionName): PermissionState {
        val current = status(name)
        if (current == PermissionState.GRANTED || name == PermissionName.BIOMETRICS) {
            return current
        }
        // Android 11+ (API 30) forbids requesting foreground and background location together;
        // request foreground location first, then background location only if foreground was granted.
        if (name == PermissionName.LOCATION_ALWAYS && Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            val fg = Manifest.permission.ACCESS_FINE_LOCATION
            val bg = Manifest.permission.ACCESS_BACKGROUND_LOCATION
            var fgGranted = context.checkSelfPermission(fg) == PackageManager.PERMISSION_GRANTED
            if (!fgGranted) {
                val fgResults = requestPermissionsList(arrayOf(fg))
                fgGranted = fgResults[fg] == true ||
                    context.checkSelfPermission(fg) == PackageManager.PERMISSION_GRANTED
                if (!fgGranted) return status(name)
            }
            if (context.checkSelfPermission(bg) != PackageManager.PERMISSION_GRANTED) {
                val bgResults = requestPermissionsList(arrayOf(bg))
                if (bgResults[bg] == true) return PermissionState.GRANTED
            }
            return status(name)
        }
        val perms = manifestPermissions(name)
        if (perms.isEmpty()) return status(name)
        val results = requestPermissionsList(perms)
        if (perms.all { results[it] == true }) return PermissionState.GRANTED
        return status(name)
    }

    override suspend fun canAskAgain(name: PermissionName): Boolean {
        val current = status(name)
        if (current == PermissionState.GRANTED ||
            current == PermissionState.RESTRICTED ||
            name == PermissionName.BIOMETRICS
        ) {
            return false
        }
        val perms = manifestPermissions(name)
        if (perms.isEmpty()) return false
        val primary = perms.firstOrNull { context.checkSelfPermission(it) != PackageManager.PERMISSION_GRANTED }
            ?: return false
        if (!wasAsked(primary)) return true
        val activity = context.activity() ?: return false
        return activity.shouldShowRequestPermissionRationale(primary)
    }

    private suspend fun requestPermissionsList(perms: Array<String>): Map<String, Boolean> {
        perms.forEach { markAsked(it) }
        val custom = requester
        if (custom != null) {
            return custom(perms)
        }
        val activity = context.activity() ?: return emptyMap()
        val requestCode = nextCode.getAndIncrement()
        return suspendCoroutine { cont ->
            pending[requestCode] = cont
            main.post {
                try {
                    activity.requestPermissions(perms, requestCode)
                } catch (_: RuntimeException) {
                    pending.remove(requestCode)?.resume(emptyMap())
                }
            }
        }
    }

    private fun deniedOrUndetermined(permission: String): PermissionState {
        if (!wasAsked(permission)) return PermissionState.UNDETERMINED
        return PermissionState.DENIED
    }

    private fun wasAsked(permission: String): Boolean = prefs.getBoolean(permission, false)

    private fun markAsked(permission: String) {
        prefs.edit().putBoolean(permission, true).apply()
    }

    private fun biometricsStatus(): PermissionState {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            val bm = context.getSystemService(BiometricManager::class.java) ?: return PermissionState.RESTRICTED
            @Suppress("DEPRECATION")
            val result = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                bm.canAuthenticate(BiometricManager.Authenticators.BIOMETRIC_WEAK)
            } else {
                bm.canAuthenticate()
            }
            return when (result) {
                BiometricManager.BIOMETRIC_SUCCESS -> PermissionState.GRANTED
                BiometricManager.BIOMETRIC_ERROR_NONE_ENROLLED -> PermissionState.UNDETERMINED
                BiometricManager.BIOMETRIC_ERROR_NO_HARDWARE,
                BiometricManager.BIOMETRIC_ERROR_HW_UNAVAILABLE -> PermissionState.RESTRICTED
                else -> PermissionState.DENIED
            }
        }
        val hasFingerprint = context.packageManager.hasSystemFeature(PackageManager.FEATURE_FINGERPRINT)
        return if (hasFingerprint) PermissionState.GRANTED else PermissionState.RESTRICTED
    }

    companion object {
        private const val PREFS_FILE = "bakenative.permissions.asked"
        private val main by lazy { Handler(Looper.getMainLooper()) }
        private val nextCode = AtomicInteger(9100)
        private val pending = ConcurrentHashMap<Int, Continuation<Map<String, Boolean>>>()

        /** Forward from the host Activity's `onRequestPermissionsResult` to settle pending requests. */
        @JvmStatic
        fun onRequestPermissionsResult(requestCode: Int, permissions: Array<out String>, grantResults: IntArray): Boolean {
            val cont = pending.remove(requestCode) ?: return false
            val map = buildMap {
                permissions.forEachIndexed { i, p ->
                    put(p, grantResults.getOrNull(i) == PackageManager.PERMISSION_GRANTED)
                }
            }
            cont.resume(map)
            return true
        }

        /** The Android manifest permissions corresponding to [name] for the current SDK level. */
        fun manifestPermissions(name: PermissionName): Array<String> = when (name) {
            PermissionName.CAMERA -> arrayOf(Manifest.permission.CAMERA)
            PermissionName.MICROPHONE -> arrayOf(Manifest.permission.RECORD_AUDIO)
            PermissionName.PHOTOS -> when {
                Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU -> arrayOf(
                    Manifest.permission.READ_MEDIA_IMAGES,
                    Manifest.permission.READ_MEDIA_VIDEO,
                )
                else -> arrayOf(Manifest.permission.READ_EXTERNAL_STORAGE)
            }
            PermissionName.LOCATION -> arrayOf(Manifest.permission.ACCESS_FINE_LOCATION)
            PermissionName.LOCATION_ALWAYS -> when {
                Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q -> arrayOf(
                    Manifest.permission.ACCESS_FINE_LOCATION,
                    Manifest.permission.ACCESS_BACKGROUND_LOCATION,
                )
                else -> arrayOf(Manifest.permission.ACCESS_FINE_LOCATION)
            }
            PermissionName.NOTIFICATIONS -> when {
                Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU -> arrayOf(Manifest.permission.POST_NOTIFICATIONS)
                else -> emptyArray()
            }
            PermissionName.BIOMETRICS -> emptyArray()
            PermissionName.CONTACTS -> arrayOf(Manifest.permission.READ_CONTACTS)
            PermissionName.CALENDARS -> arrayOf(Manifest.permission.READ_CALENDAR)
            PermissionName.BLUETOOTH -> when {
                Build.VERSION.SDK_INT >= Build.VERSION_CODES.S -> arrayOf(
                    Manifest.permission.BLUETOOTH_SCAN,
                    Manifest.permission.BLUETOOTH_CONNECT,
                )
                else -> arrayOf(Manifest.permission.ACCESS_FINE_LOCATION)
            }
        }

        private tailrec fun Context.activity(): Activity? = when (this) {
            is Activity -> this
            is ContextWrapper -> baseContext.activity()
            else -> null
        }
    }
}
