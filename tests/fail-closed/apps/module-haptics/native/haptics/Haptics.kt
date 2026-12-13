// Haptics on Android: the system's haptic feedback constants through the Vibrator service (no
// VIBRATE permission is needed for predefined effects played this way on API 29+). Spec:
// Haptics.native.ts next to this file. Copied into the app by `bake add haptics`
// (registry/modules/haptics); the app owns it.
package bakenative.app.haptics

import android.content.Context
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager
import android.os.Build
import dev.bakenative.generated.HapticsSpec
import dev.bakenative.generated.ImpactStyle
import dev.bakenative.generated.NotificationType

/** `native.Haptics.impact(style?)`, `.notification(type?)`, `.selection()`, `.supported`. */
class HapticsModule(private val context: Context) : HapticsSpec() {
    private val vibrator: Vibrator?
        get() = if (Build.VERSION.SDK_INT >= 31) {
            (context.getSystemService(Context.VIBRATOR_MANAGER_SERVICE) as? VibratorManager)?.defaultVibrator
        } else {
            @Suppress("DEPRECATION")
            context.getSystemService(Context.VIBRATOR_SERVICE) as? Vibrator
        }

    private fun play(effect: Int) {
        val v = vibrator ?: return
        if (!v.hasVibrator()) return
        try { v.vibrate(VibrationEffect.createPredefined(effect)) } catch (_: RuntimeException) {}
    }

    override val supported: Boolean get() = vibrator?.hasVibrator() == true

    // Sync members, on the JS thread: the Vibrator service takes the call from any thread.
    override fun impact(style: ImpactStyle?) = play(when (style ?: ImpactStyle.MEDIUM) {
        ImpactStyle.LIGHT, ImpactStyle.SOFT -> VibrationEffect.EFFECT_TICK
        ImpactStyle.MEDIUM, ImpactStyle.RIGID -> VibrationEffect.EFFECT_CLICK
        ImpactStyle.HEAVY -> VibrationEffect.EFFECT_HEAVY_CLICK
    })

    override fun notification(type: NotificationType?) =
        play(if ((type ?: NotificationType.SUCCESS) == NotificationType.SUCCESS) VibrationEffect.EFFECT_CLICK else VibrationEffect.EFFECT_DOUBLE_CLICK)

    override fun selection() = play(VibrationEffect.EFFECT_TICK)
}
