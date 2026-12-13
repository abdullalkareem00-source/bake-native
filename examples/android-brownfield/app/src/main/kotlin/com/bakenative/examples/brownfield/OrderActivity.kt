package com.bakenative.examples.brownfield

import android.content.res.Configuration
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.os.Bundle
import android.util.TypedValue
import android.view.Gravity
import android.view.Menu
import android.view.MenuItem
import android.view.View
import android.view.ViewGroup.LayoutParams.MATCH_PARENT
import android.view.ViewGroup.LayoutParams.WRAP_CONTENT
import android.widget.Button
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import androidx.activity.ComponentActivity
import com.bakenative.BakeNativeRootView
import java.util.Locale
import kotlin.math.roundToInt

/**
 * Native Android Views order screen with an embedded Signal Engine (`BakeNativeRootView`) live delivery
 * card in the middle of a `ScrollView`.
 *
 * - Native -> JS: delivery speed toggle calls `bn.sendEvent("speed", "\"standard\"" | "\"express\"")`.
 * - JS -> Native: card tip & drop-off buttons invoke registered module `OrderScreen`
 *   (`setTip(dollars)` and `setDropOff(atDoor)`), updating the pinned native summary with `ChangeCue`.
 */
class OrderActivity : ComponentActivity() {
    private var embeddedRoot: BakeNativeRootView? = null
    private lateinit var totalView: TextView
    private lateinit var dropOffView: TextView
    private lateinit var pillView: TextView
    private lateinit var outlineFrame: OutlineFrame
    private val speedButtons = ArrayList<Button>()
    private var accent = 0
    private var tipDollars = 0
    private var leaveAtDoor = true

    private val dark: Boolean
        get() = resources.configuration.uiMode and Configuration.UI_MODE_NIGHT_MASK == Configuration.UI_MODE_NIGHT_YES

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val renderer = Renderer.fromFolder(intent.getStringExtra(ExampleActivity.EXTRA_RENDERER))
        val bundleId = intent.getStringExtra(ExampleActivity.EXTRA_BUNDLE)
            ?: BrownfieldApp.embedded(this, renderer).firstOrNull()?.bundle
            ?: return
        val assetPrefix = intent.getStringExtra(ExampleActivity.EXTRA_BUNDLE_ASSET)
            ?: "${renderer.folder}/$bundleId"

        title = "Order"
        actionBar?.setDisplayHomeAsUpEnabled(true)
        accent = resolveAccentColor()

        val d = resources.displayMetrics.density
        fun dp(v: Int) = (v * d).roundToInt()
        val fg = if (dark) Color.WHITE else Color.rgb(20, 20, 24)
        val muted = if (dark) Color.argb(170, 255, 255, 255) else Color.argb(150, 0, 0, 0)
        val cardBg = if (dark) Color.rgb(38, 38, 44) else Color.rgb(246, 246, 248)
        val dividerColor = if (dark) Color.argb(40, 255, 255, 255) else Color.argb(24, 0, 0, 0)

        val root = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }

        // Pinned native order summary card
        val summary = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(16), dp(14), dp(16), dp(14))
            background = GradientDrawable().apply { cornerRadius = 16 * d; setColor(cardBg) }
        }
        val topRow = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
        }
        topRow.addView(
            TextView(this).apply {
                text = "Order #4182 · 3 items"
                textSize = 13f
                setTextColor(muted)
            },
            LinearLayout.LayoutParams(0, WRAP_CONTENT, 1f),
        )
        pillView = ChangeCue.pill(this, accent, "Updated from ${renderer.label}")
        topRow.addView(pillView)
        summary.addView(topRow)

        totalView = TextView(this).apply {
            textSize = 28f
            setTypeface(typeface, Typeface.BOLD)
            setTextColor(fg)
            setPadding(dp(4), dp(2), dp(4), dp(2))
        }
        summary.addView(totalView, LinearLayout.LayoutParams(WRAP_CONTENT, WRAP_CONTENT))

        dropOffView = TextView(this).apply {
            textSize = 15f
            setTextColor(fg)
            setPadding(dp(4), dp(2), dp(4), dp(2))
        }
        summary.addView(dropOffView, LinearLayout.LayoutParams(WRAP_CONTENT, WRAP_CONTENT))
        renderSummary()

        root.addView(
            summary,
            LinearLayout.LayoutParams(MATCH_PARENT, WRAP_CONTENT).apply {
                setMargins(dp(16), dp(12), dp(16), dp(8))
            },
        )

        // Native delivery speed segmented buttons -> host event `speed`
        val speedRow = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            setPadding(dp(16), dp(4), dp(16), dp(8))
        }
        val speeds = listOf("standard" to "Standard", "express" to "Express")
        speeds.forEachIndexed { idx, (value, label) ->
            val btn = Button(this).apply {
                text = label
                isAllCaps = false
                setOnClickListener {
                    selectSpeedButton(idx)
                    embeddedRoot?.sendEvent("speed", value)
                }
            }
            speedButtons.add(btn)
            speedRow.addView(
                btn,
                LinearLayout.LayoutParams(0, WRAP_CONTENT, 1f).apply {
                    if (idx > 0) marginStart = dp(8)
                },
            )
        }
        selectSpeedButton(0)
        root.addView(speedRow, LinearLayout.LayoutParams(MATCH_PARENT, WRAP_CONTENT))

        // Scrollable content with embedded Signal Engine BakeNativeRootView in the middle
        val scrollBody = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(16), dp(4), dp(16), dp(24))
        }

        val initialCardHeightDp = 360f
        val bn = BakeNativeRootView(this).apply {
            setBackgroundColor(Color.TRANSPARENT)
            bundleAssetPrefix = assetPrefix
            fitsContent = true
            initialProps = mapOf("variant" to "delivery")
            onContentHeight = { hDp ->
                runOnUiThread {
                    val lp = layoutParams
                    val nextPx = (hDp * d).roundToInt().coerceAtLeast(dp(120))
                    if (lp != null && lp.height != nextPx) {
                        lp.height = nextPx
                        layoutParams = lp
                    }
                }
            }
            registerModule("OrderScreen") { method, args ->
                when (method) {
                    "setTip" -> {
                        val dollars = (args.getOrNull(0) as? Number)?.toInt() ?: 0
                        runOnUiThread { showTip(dollars) }
                        null
                    }
                    "setDropOff" -> {
                        val atDoor = args.getOrNull(0) as? Boolean ?: true
                        runOnUiThread { showDropOff(atDoor) }
                        null
                    }
                    else -> null
                }
            }
        }
        embeddedRoot = bn

        outlineFrame = OutlineFrame(this, accent, renderer.label).apply {
            outlined = Settings.outline
            addView(bn, LinearLayout.LayoutParams(MATCH_PARENT, (initialCardHeightDp * d).roundToInt()))
        }
        scrollBody.addView(outlineFrame, LinearLayout.LayoutParams(MATCH_PARENT, WRAP_CONTENT))

        // Native order items & help rows below the embedded Signal Engine card
        scrollBody.addView(
            TextView(this).apply {
                text = "Items"
                textSize = 13f
                setTypeface(typeface, Typeface.BOLD)
                setTextColor(accent)
                setPadding(0, dp(20), 0, dp(8))
            },
        )
        for ((name, price) in ITEMS) {
            val row = LinearLayout(this).apply {
                orientation = LinearLayout.HORIZONTAL
                setPadding(0, dp(10), 0, dp(10))
            }
            row.addView(TextView(this).apply { text = name; textSize = 15f; setTextColor(fg) }, LinearLayout.LayoutParams(0, WRAP_CONTENT, 1f))
            row.addView(TextView(this).apply { text = price; textSize = 15f; setTextColor(muted) })
            scrollBody.addView(row)
            scrollBody.addView(View(this).apply { setBackgroundColor(dividerColor) }, LinearLayout.LayoutParams(MATCH_PARENT, 1))
        }

        val scroll = ScrollView(this).apply {
            addView(scrollBody, LinearLayout.LayoutParams(MATCH_PARENT, WRAP_CONTENT))
        }
        root.addView(scroll, LinearLayout.LayoutParams(MATCH_PARENT, 0, 1f))
        setContentView(root)

        val hbc = runCatching { assets.open("$assetPrefix/app.hbc").readBytes() }.getOrNull()
        val baked = runCatching { assets.open("$assetPrefix/frame.baked").readBytes() }.getOrNull()
            ?: runCatching { assets.open("$assetPrefix/app.baked").readBytes() }.getOrNull()
        if (hbc != null) {
            val wDp = (resources.displayMetrics.widthPixels.toFloat() / d - 32f).coerceAtLeast(240f)
            bn.post {
                val measuredWDp = if (bn.width > 0) bn.width.toFloat() / d else wDp
                bn.loadBundle(baked, hbc, measuredWDp, initialCardHeightDp)
            }
        }
    }

    private fun resolveAccentColor(): Int {
        val tv = TypedValue()
        return if (theme.resolveAttribute(android.R.attr.colorAccent, tv, true)) tv.data else Color.parseColor("#2563EB")
    }

    private fun selectSpeedButton(selectedIndex: Int) {
        val d = resources.displayMetrics.density
        speedButtons.forEachIndexed { idx, btn ->
            val selected = idx == selectedIndex
            btn.isSelected = selected
            btn.setTextColor(if (selected) Color.WHITE else if (dark) Color.WHITE else Color.rgb(30, 41, 59))
            btn.background = GradientDrawable().apply {
                cornerRadius = 10 * d
                setColor(if (selected) accent else if (dark) Color.rgb(48, 48, 56) else Color.rgb(236, 238, 242))
            }
        }
    }

    private fun renderSummary() {
        val total = BASE_TOTAL + tipDollars
        val tipNote = if (tipDollars > 0) " (incl. $$tipDollars tip)" else ""
        totalView.text = String.format(Locale.US, "$%.2f%s", total, tipNote)
        dropOffView.text = if (leaveAtDoor) "Leave at the door" else "Hand it to me"
    }

    private fun showTip(dollars: Int) {
        tipDollars = dollars
        renderSummary()
        ChangeCue.play(totalView, pillView, accent)
    }

    private fun showDropOff(atDoor: Boolean) {
        leaveAtDoor = atDoor
        renderSummary()
        ChangeCue.play(dropOffView, pillView, accent)
    }

    override fun onCreateOptionsMenu(menu: Menu): Boolean {
        menu.add(0, MENU_OUTLINE, 0, "Outline")
            .setCheckable(true)
            .setChecked(Settings.outline)
            .setShowAsAction(MenuItem.SHOW_AS_ACTION_ALWAYS)
        return true
    }

    override fun onOptionsItemSelected(item: MenuItem): Boolean {
        when (item.itemId) {
            android.R.id.home -> finish()
            MENU_OUTLINE -> {
                Settings.outline = !Settings.outline
                item.isChecked = Settings.outline
                outlineFrame.outlined = Settings.outline
            }
            else -> return super.onOptionsItemSelected(item)
        }
        return true
    }

    override fun onDestroy() {
        embeddedRoot?.destroy()
        embeddedRoot = null
        super.onDestroy()
    }

    private companion object {
        const val MENU_OUTLINE = 1
        const val BASE_TOTAL = 38.40
        val ITEMS = listOf(
            "1× Spicy ramen bowl" to "$16.50",
            "1× Crispy gyoza (6 pcs)" to "$9.40",
            "1× Yuzu sparkling tea" to "$4.50",
            "Delivery & service" to "$8.00",
        )
    }
}
