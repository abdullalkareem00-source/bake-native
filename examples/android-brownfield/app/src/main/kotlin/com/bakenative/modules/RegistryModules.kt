package com.bakenative.modules

import com.bakenative.BakeNativeRootView

fun BakeNativeRootView.installRegistryModules(only: Set<String>? = null) {
    for (module in registryModules(context)) {
        if (only != null && module.name !in only) continue
        registerModule(module)
    }
}
