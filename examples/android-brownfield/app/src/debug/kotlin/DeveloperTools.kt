package com.bakenative.examples.brownfield

import android.app.Application
import android.content.Context
import androidx.compose.foundation.lazy.LazyListScope
import androidx.compose.foundation.selection.toggleable
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.ListItem
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.Role
import com.bakenative.debug.PerfMonitor

private var enabled by mutableStateOf(false)
private lateinit var monitor: PerfMonitor

fun Application.installDeveloperTools() {
    enabled = getSharedPreferences("developer", Context.MODE_PRIVATE).getBoolean("performanceOverlay", false)
    monitor = PerfMonitor({ enabled })
    registerActivityLifecycleCallbacks(monitor)
}

fun resetDeveloperTools() {
    enabled = false
    monitor.sync()
}

fun LazyListScope.performanceSettings(context: Context) {
    item(key = "perf-monitor-toggle") {
        ListItem(
            headlineContent = { Text("Perf monitor") },
            supportingContent = { Text("Tap the floating FPS and memory readout for details") },
            modifier = Modifier.toggleable(value = enabled, role = Role.Switch) { on ->
                enabled = on
                context.getSharedPreferences("developer", Context.MODE_PRIVATE)
                    .edit().putBoolean("performanceOverlay", on).apply()
                monitor.sync()
            },
            trailingContent = { Switch(checked = enabled, onCheckedChange = null) },
        )
        HorizontalDivider()
    }
}
