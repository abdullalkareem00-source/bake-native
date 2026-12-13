package com.bakenative.examples.brownfield

import android.content.Context
import android.content.Intent
import android.os.Bundle
import android.view.MenuItem
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.asPaddingValues
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.navigationBars
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.ListItem
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import org.json.JSONArray
import org.json.JSONObject

/**
 * Native preset launcher for any multi-screen catalog row (`screenPresets` in `examples.json`).
 * Lets developers launch each screen + structured `params` preset directly on frame 0 — with or
 * without Hermes hydration (`holdHydration`).
 */
class ScreenLauncherActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        val renderer = Renderer.fromFolder(intent.getStringExtra(EXTRA_RENDERER))
        val name = intent.getStringExtra(EXTRA_NAME) ?: ""
        val bundle = intent.getStringExtra(EXTRA_BUNDLE) ?: name
        val screenTitle = intent.getStringExtra(EXTRA_TITLE) ?: name
        val subtitle = intent.getStringExtra(EXTRA_SUBTITLE) ?: ""
        val edgeToEdge = intent.getBooleanExtra(EXTRA_EDGE_TO_EDGE, false)
        val promo = intent.getBooleanExtra(EXTRA_PROMO, false)
        val presets = BrownfieldApp.parseScreenPresets(
            intent.getStringExtra(EXTRA_PRESETS_JSON)?.let { runCatching { JSONArray(it) }.getOrNull() },
        )
        val example = Example(
            name = name,
            title = screenTitle,
            subtitle = subtitle,
            edgeToEdge = edgeToEdge,
            bundle = bundle,
            promo = promo,
            screenPresets = presets,
            renderer = renderer,
        )

        title = screenTitle
        actionBar?.setDisplayHomeAsUpEnabled(true)

        setContent {
            var forceHoldJs by remember { mutableStateOf(false) }

            BrownfieldTheme {
                LazyColumn(contentPadding = WindowInsets.navigationBars.asPaddingValues()) {
                    item(key = "hydration-header") { SectionHeader("Hydration") }
                    item(key = "hold-js-toggle") {
                        ListItem(
                            headlineContent = { Text("Force Frame-0 only (No JS)") },
                            supportingContent = {
                                Text("Hold Hermes hydration for every preset below so only the baked snapshot renders")
                            },
                            trailingContent = {
                                Switch(
                                    checked = forceHoldJs,
                                    onCheckedChange = { forceHoldJs = it },
                                )
                            },
                        )
                        HorizontalDivider()
                    }
                    item(key = "presets-header") { SectionHeader("Launch presets (${presets.size})") }
                    itemsIndexed(presets, key = { idx, p -> "$idx-${p.title}" }) { _, preset ->
                        val noJs = forceHoldJs || preset.holdHydration
                        ListItem(
                            headlineContent = {
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically,
                                ) {
                                    Text(
                                        text = preset.title,
                                        modifier = Modifier.weight(1f),
                                        fontWeight = FontWeight.Medium,
                                    )
                                    Surface(
                                        color = if (noJs) {
                                            MaterialTheme.colorScheme.tertiaryContainer
                                        } else {
                                            MaterialTheme.colorScheme.secondaryContainer
                                        },
                                        shape = MaterialTheme.shapes.small,
                                    ) {
                                        Text(
                                            text = if (noJs) "No JS" else "Adopt",
                                            style = MaterialTheme.typography.labelSmall,
                                            color = if (noJs) {
                                                MaterialTheme.colorScheme.onTertiaryContainer
                                            } else {
                                                MaterialTheme.colorScheme.onSecondaryContainer
                                            },
                                            modifier = Modifier.padding(horizontal = 8.dp, vertical = 2.dp),
                                        )
                                    }
                                }
                            },
                            supportingContent = {
                                if (preset.subtitle.isNotBlank()) {
                                    Column {
                                        Text(preset.subtitle)
                                    }
                                }
                            },
                            modifier = Modifier.clickable {
                                val launch = ExampleActivity.intent(this@ScreenLauncherActivity, example)
                                if (preset.screen.isNotBlank()) {
                                    launch.putExtra(ExampleActivity.EXTRA_SCREEN, preset.screen)
                                }
                                if (preset.params.isNotEmpty()) {
                                    val po = JSONObject()
                                    for ((k, v) in preset.params) po.put(k, v)
                                    launch.putExtra(ExampleActivity.EXTRA_SCREEN_PARAMS, po.toString())
                                }
                                if (noJs) {
                                    launch.putExtra(ExampleActivity.EXTRA_HYDRATION, "manual")
                                }
                                startActivity(launch)
                            },
                        )
                        HorizontalDivider()
                    }
                }
            }
        }
    }

    override fun onOptionsItemSelected(item: MenuItem): Boolean {
        if (item.itemId == android.R.id.home) {
            finish()
            return true
        }
        return super.onOptionsItemSelected(item)
    }

    companion object {
        private const val EXTRA_RENDERER = "renderer"
        private const val EXTRA_NAME = "name"
        private const val EXTRA_BUNDLE = "bundle"
        private const val EXTRA_TITLE = "title"
        private const val EXTRA_SUBTITLE = "subtitle"
        private const val EXTRA_EDGE_TO_EDGE = "edgeToEdge"
        private const val EXTRA_PROMO = "promo"
        private const val EXTRA_PRESETS_JSON = "presetsJson"

        fun intent(context: Context, example: Example): Intent {
            val arr = JSONArray()
            for (p in example.screenPresets) {
                val obj = JSONObject()
                    .put("title", p.title)
                    .put("subtitle", p.subtitle)
                    .put("screen", p.screen)
                    .put("holdHydration", p.holdHydration)
                if (p.params.isNotEmpty()) {
                    val po = JSONObject()
                    for ((k, v) in p.params) po.put(k, v)
                    obj.put("params", po)
                }
                arr.put(obj)
            }
            return Intent(context, ScreenLauncherActivity::class.java)
                .putExtra(EXTRA_RENDERER, example.renderer.folder)
                .putExtra(EXTRA_NAME, example.name)
                .putExtra(EXTRA_BUNDLE, example.bundle)
                .putExtra(EXTRA_TITLE, example.title)
                .putExtra(EXTRA_SUBTITLE, example.subtitle)
                .putExtra(EXTRA_EDGE_TO_EDGE, example.edgeToEdge)
                .putExtra(EXTRA_PROMO, example.promo)
                .putExtra(EXTRA_PRESETS_JSON, arr.toString())
        }
    }
}
