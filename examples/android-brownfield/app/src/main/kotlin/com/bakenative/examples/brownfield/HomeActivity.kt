package com.bakenative.examples.brownfield

import android.graphics.Color as AndroidColor
import android.os.Bundle
import android.view.HapticFeedbackConstants
import android.view.Menu
import android.view.MenuItem
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.asPaddingValues
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBars
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.ListItem
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.SegmentedButton
import androidx.compose.material3.SegmentedButtonDefaults
import androidx.compose.material3.SingleChoiceSegmentedButtonRow
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.scale
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import com.bakenative.BakeNativeRootView
import kotlinx.coroutines.delay
import java.text.NumberFormat
import java.util.Locale

/**
 * Native Jetpack Compose home screen with an embedded Signal Engine (`BakeNativeRootView`) steps chart
 * inside a `LazyColumn`.
 *
 * - Native -> JS: Compose `SingleChoiceSegmentedButtonRow` sends host event `range` (`"week"` / `"month"`).
 * - JS -> Native: tapping a bar invokes registered module `ActivityScreen` (`showDay(day, steps)` /
 *   `clearDay()`), animating the Compose greeting header with the change cue.
 */
class HomeActivity : ComponentActivity() {
    private var embeddedRoot: BakeNativeRootView? = null
    private var renderer: Renderer = Renderer.OCTANE
    private var day by mutableStateOf<Pair<String, Int>?>(null)
    private var changes by mutableIntStateOf(0)
    private var outlined by mutableStateOf(false)
    private var cardHeightDp by mutableFloatStateOf(300f)

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        renderer = Renderer.fromFolder(intent.getStringExtra(ExampleActivity.EXTRA_RENDERER))
        val bundleId = intent.getStringExtra(ExampleActivity.EXTRA_BUNDLE)
            ?: BrownfieldApp.embedded(this, renderer).firstOrNull()?.bundle
            ?: return
        val assetPrefix = intent.getStringExtra(ExampleActivity.EXTRA_BUNDLE_ASSET)
            ?: "${renderer.folder}/$bundleId"

        title = "Home"
        actionBar?.setDisplayHomeAsUpEnabled(true)
        outlined = Settings.outline

        val bn = BakeNativeRootView(this).apply {
            setBackgroundColor(AndroidColor.TRANSPARENT)
            bundleAssetPrefix = assetPrefix
            fitsContent = true
            initialProps = mapOf("variant" to "activity")
            onContentHeight = { hDp ->
                runOnUiThread {
                    cardHeightDp = hDp.coerceAtLeast(160f)
                }
            }
            registerModule("ActivityScreen") { method, args ->
                when (method) {
                    "showDay" -> {
                        val dName = args.getOrNull(0)?.toString() ?: ""
                        val steps = (args.getOrNull(1) as? Number)?.toInt() ?: 0
                        runOnUiThread {
                            day = dName to steps
                            changes++
                        }
                        null
                    }
                    "clearDay" -> {
                        runOnUiThread {
                            day = null
                            changes++
                        }
                        null
                    }
                    else -> null
                }
            }
        }
        embeddedRoot = bn

        val hbc = runCatching { assets.open("$assetPrefix/app.hbc").readBytes() }.getOrNull()
        val baked = runCatching { assets.open("$assetPrefix/frame.baked").readBytes() }.getOrNull()
            ?: runCatching { assets.open("$assetPrefix/app.baked").readBytes() }.getOrNull()
        if (hbc != null) {
            val dm = resources.displayMetrics
            val wDp = (dm.widthPixels.toFloat() / dm.density - 32f).coerceAtLeast(240f)
            bn.post {
                val measuredWDp = if (bn.width > 0) bn.width.toFloat() / dm.density else wDp
                bn.loadBundle(baked, hbc, measuredWDp, cardHeightDp)
            }
        }

        setContent {
            BrownfieldTheme {
                HomeScreen(bn)
            }
        }
    }

    @OptIn(ExperimentalMaterial3Api::class)
    @Composable
    private fun HomeScreen(bn: BakeNativeRootView) {
        var range by remember { mutableIntStateOf(0) }
        val accent = MaterialTheme.colorScheme.primary
        Column {
            Greeting(accent)
            SingleChoiceSegmentedButtonRow(
                Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 16.dp, vertical = 8.dp),
            ) {
                listOf("week" to "Week", "month" to "Month").forEachIndexed { i, (value, label) ->
                    SegmentedButton(
                        selected = range == i,
                        onClick = {
                            range = i
                            bn.sendEvent("range", value)
                        },
                        shape = SegmentedButtonDefaults.itemShape(i, 2),
                    ) { Text(label) }
                }
            }
            LazyColumn(contentPadding = WindowInsets.navigationBars.asPaddingValues()) {
                item(key = "embedded-chart") {
                    Box(
                        Modifier
                            .padding(horizontal = 16.dp, vertical = 8.dp)
                            .then(
                                if (outlined) Modifier.border(1.5.dp, accent, RoundedCornerShape(12.dp))
                                else Modifier
                            ),
                    ) {
                        AndroidView(
                            factory = { bn },
                            modifier = Modifier
                                .fillMaxWidth()
                                .height(cardHeightDp.dp),
                        )
                        if (outlined) {
                            Text(
                                renderer.label,
                                color = Color.White,
                                style = MaterialTheme.typography.labelSmall,
                                modifier = Modifier
                                    .align(Alignment.TopEnd)
                                    .padding(6.dp)
                                    .background(accent, RoundedCornerShape(6.dp))
                                    .padding(horizontal = 6.dp, vertical = 2.dp),
                            )
                        }
                    }
                }
                item(key = "workouts-header") {
                    Text(
                        "Workouts",
                        style = MaterialTheme.typography.titleSmall,
                        color = MaterialTheme.colorScheme.primary,
                        modifier = Modifier.padding(16.dp),
                    )
                }
                items(WORKOUTS) { (name, detail) ->
                    ListItem(headlineContent = { Text(name) }, supportingContent = { Text(detail) })
                    HorizontalDivider()
                }
            }
        }
    }

    @Composable
    private fun Greeting(accent: Color) {
        val scale = remember { Animatable(1f) }
        val wash = remember { Animatable(0f) }
        var pill by remember { mutableStateOf(false) }
        val host = LocalView.current
        LaunchedEffect(changes) {
            if (changes == 0) return@LaunchedEffect
            host.performHapticFeedback(HapticFeedbackConstants.CONFIRM)
            pill = true
            wash.snapTo(0.33f)
            scale.animateTo(1.06f, tween(75))
            scale.animateTo(1f, tween(75))
            wash.animateTo(0f, tween(650))
            delay(700)
            pill = false
        }
        Column(
            Modifier
                .fillMaxWidth()
                .padding(16.dp),
        ) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text("Good morning", style = MaterialTheme.typography.titleMedium, modifier = Modifier.weight(1f))
                AnimatedVisibility(pill, enter = fadeIn(), exit = fadeOut()) {
                    Text(
                        "Updated from ${renderer.label}",
                        color = accent,
                        style = MaterialTheme.typography.labelMedium,
                        modifier = Modifier
                            .background(accent.copy(alpha = 0.13f), RoundedCornerShape(50))
                            .padding(horizontal = 10.dp, vertical = 3.dp),
                    )
                }
            }
            val d = day
            val line = if (d == null) {
                "Today · 8,420 steps"
            } else {
                "${d.first} · ${NumberFormat.getIntegerInstance(Locale.US).format(d.second)} steps"
            }
            Text(
                line,
                style = MaterialTheme.typography.headlineMedium,
                modifier = Modifier
                    .padding(top = 4.dp)
                    .scale(scale.value)
                    .background(accent.copy(alpha = wash.value), RoundedCornerShape(10.dp))
                    .padding(horizontal = 4.dp),
            )
        }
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
                outlined = Settings.outline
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
        val WORKOUTS = listOf(
            "Morning run" to "5.2 km · 28 min · Today",
            "Strength" to "45 min · Yesterday",
            "Cycling" to "18.4 km · 52 min · Thu",
            "Yoga" to "30 min · Tue",
        )
    }
}
