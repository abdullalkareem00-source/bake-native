package com.bakenative.examples.brownfield

import android.os.SystemClock
import android.util.Log
import android.view.View
import android.view.ViewTreeObserver
import com.bakenative.BakeNativeMetrics
import com.bakenative.BakeNativeRootView
import java.util.Locale

/**
 * Measures how a Signal Engine screen opens from the tap/launch intent to its first frame with
 * content (`BrownfieldOpen` logcat line consumed by `first-open.e2e.ts` / `tap-first-frame.e2e.ts`).
 */
class OpenProbe(private val name: String, private val tapNs: Long, private val view: BakeNativeRootView) {
    private val phases = StringBuilder()
    private var draws = 0
    private var firstDrawMs = -1.0
    private var contentMs = -1.0
    private var blank = 0
    private var prewarm = "none"
    private var frameRecorded = false
    private var hydrateRecorded = false
    private var reported = false
    private var tapNsAt = 0L

    private fun ms(): Double = (SystemClock.elapsedRealtimeNanos() - tapNs) / 1e6

    fun install() {
        view.viewTreeObserver.addOnDrawListener(object : ViewTreeObserver.OnDrawListener {
            override fun onDraw() {
                draws++
                val nowMs = ms()
                if (firstDrawMs < 0) firstDrawMs = nowMs
                if (contentMs < 0) {
                    if (hasContent()) {
                        contentMs = nowMs
                        maybeScheduleReport()
                        view.postDelayed({ report() }, 2000)
                    } else {
                        blank++
                    }
                }
            }
        })
    }

    fun mark(step: String) {
        Log.i(TAG, String.format(Locale.ROOT, "open %s: %s +%.1f ms", name, step, ms()))
    }

    fun onMetrics(metrics: BakeNativeMetrics) {
        if (metrics.bakedLoaded && !frameRecorded) {
            frameRecorded = true
            prewarm = "hit"
            val elapsed = ms()
            phases.append(String.format(Locale.ROOT, " frame+%.0f", elapsed))
            mark("phase frame (matched 0, views ${metrics.viewsBeforeHermes})")
            mark("first frame committed")
        }
        if (metrics.viewsCreatedOnAdopt >= 0 && !hydrateRecorded) {
            hydrateRecorded = true
            val phaseName = if (metrics.bakedLoaded) "adopted" else "mounted"
            val elapsed = ms()
            phases.append(String.format(Locale.ROOT, " %s+%.0f", phaseName, elapsed))
            mark("phase $phaseName (matched ${metrics.adoptedNodes}, views ${metrics.viewsCreatedOnAdopt})")
            maybeScheduleReport()
        }
    }

    fun touched() {
        if (tapNsAt == 0L) tapNsAt = SystemClock.elapsedRealtimeNanos()
    }

    private fun hasContent(): Boolean =
        view.mountedViewCount > 0 && view.width > 0 && view.height > 0 && view.visibility == View.VISIBLE

    private fun maybeScheduleReport() {
        if (contentMs >= 0 && hydrateRecorded) {
            view.post { view.post { report() } }
        }
    }

    private fun report() {
        if (reported || contentMs < 0) return
        reported = true
        val phaseText = if (phases.isEmpty()) " none" else phases.toString()
        Log.i(
            TAG,
            String.format(
                Locale.ROOT,
                "open %s: content +%.0f ms, first draw +%.0f ms, blank frames %d, draws %d, phases%s, prewarm %s",
                name,
                contentMs,
                firstDrawMs,
                blank,
                draws,
                phaseText,
                prewarm,
            ),
        )
    }

    companion object {
        const val TAG = "BrownfieldOpen"
        const val EXTRA_TAP_NS = "tapNs"
    }
}
