package com.bakenative.examples.brownfield

import android.app.Application
import android.content.Context
import androidx.compose.foundation.lazy.LazyListScope

// No diagnostics, callbacks, or menu entries in the release variant.
fun Application.installDeveloperTools() = Unit
fun resetDeveloperTools() = Unit
fun LazyListScope.performanceSettings(context: Context) = Unit
