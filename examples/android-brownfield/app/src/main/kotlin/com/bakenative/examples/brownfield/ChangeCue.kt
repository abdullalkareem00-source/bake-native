package com.bakenative.examples.brownfield

import android.animation.ArgbEvaluator
import android.animation.ValueAnimator
import android.content.Context
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.DashPathEffect
import android.graphics.Paint
import android.graphics.RectF
import android.graphics.drawable.GradientDrawable
import android.provider.Settings as SystemSettings
import android.view.HapticFeedbackConstants
import android.view.View
import android.widget.FrameLayout
import android.widget.TextView
import java.util.WeakHashMap

/**
 * Visual & haptic change cue played on a native View when an embedded Signal Engine card updates it:
 * subtle haptic, 1.06x scale bounce, accent wash fading over 800ms, and a tinted status pill.
 */
object ChangeCue {
    private val hides = WeakHashMap<View, Runnable>()

    fun play(target: View, pill: TextView?, accent: Int) {
        target.performHapticFeedback(HapticFeedbackConstants.CONFIRM)
        val reduced = SystemSettings.Global.getFloat(
            target.context.contentResolver,
            SystemSettings.Global.ANIMATOR_DURATION_SCALE,
            1f,
        ) == 0f
        if (!reduced) {
            target.animate().cancel()
            target.animate().scaleX(1.06f).scaleY(1.06f).setDuration(75).withEndAction {
                target.animate().scaleX(1f).scaleY(1f).setDuration(75).start()
            }.start()
        }
        val wash = GradientDrawable().apply { cornerRadius = 10 * target.resources.displayMetrics.density }
        target.background = wash
        ValueAnimator.ofObject(ArgbEvaluator(), withAlpha(accent, 0x55), withAlpha(accent, 0)).apply {
            duration = 800
            addUpdateListener { wash.setColor(it.animatedValue as Int) }
            start()
        }
        pill ?: return
        pill.visibility = View.VISIBLE
        pill.alpha = 1f
        hides[pill]?.let { pill.removeCallbacks(it) }
        val hide = Runnable {
            pill.animate().alpha(0f).setDuration(200).withEndAction { pill.visibility = View.INVISIBLE }.start()
        }
        hides[pill] = hide
        pill.postDelayed(hide, 1500)
    }

    fun withAlpha(color: Int, alpha: Int): Int =
        Color.argb(alpha, Color.red(color), Color.green(color), Color.blue(color))

    fun pill(context: Context, accent: Int, text: String): TextView = TextView(context).apply {
        this.text = text
        textSize = 12f
        setTextColor(accent)
        val d = resources.displayMetrics.density
        setPadding((10 * d).toInt(), (3 * d).toInt(), (10 * d).toInt(), (3 * d).toInt())
        background = GradientDrawable().apply {
            cornerRadius = 100 * d
            setColor(withAlpha(accent, 0x22))
        }
        visibility = View.INVISIBLE
    }
}

/**
 * Optional section outline overlay (action bar Outline toggle, OFF by default): draws a dashed
 * border and renderer tag badge over an embedded `BakeNativeRootView`.
 */
class OutlineFrame(context: Context, accent: Int, private val tag: String) : FrameLayout(context) {
    private val d = resources.displayMetrics.density
    private val dash = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        color = accent
        style = Paint.Style.STROKE
        strokeWidth = 1.5f * d
        pathEffect = DashPathEffect(floatArrayOf(6 * d, 4 * d), 0f)
    }
    private val tagBg = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = accent }
    private val tagText = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = Color.WHITE; textSize = 11 * d }

    var outlined: Boolean = false
        set(v) {
            field = v
            invalidate()
        }

    init {
        setWillNotDraw(false)
    }

    override fun dispatchDraw(canvas: Canvas) {
        super.dispatchDraw(canvas)
        if (!outlined) return
        val r = RectF(1 * d, 1 * d, width - 1 * d, height - 1 * d)
        canvas.drawRoundRect(r, 12 * d, 12 * d, dash)
        val w = tagText.measureText(tag) + 12 * d
        canvas.drawRoundRect(RectF(width - w - 8 * d, 6 * d, width - 8 * d, 24 * d), 6 * d, 6 * d, tagBg)
        canvas.drawText(tag, width - w - 2 * d, 19 * d, tagText)
    }
}
