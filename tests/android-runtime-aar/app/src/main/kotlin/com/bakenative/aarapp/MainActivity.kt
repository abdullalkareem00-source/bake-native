package com.bakenative.aarapp

import android.os.Bundle
import androidx.activity.ComponentActivity
import com.bakenative.BakeNativeBundle
import com.bakenative.BakeNativeView
import com.bakenative.generated.BakeNativeAppViews
import com.bakenative.generated.BakeNativeBundleModules
import com.bakenative.generated.RuntimeProbeSpec

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val view = BakeNativeView(this)
        view.modules.registerAll(BakeNativeBundleModules.root(runtimeProbe = RuntimeProbeModule()))
        view.views.registerAll(BakeNativeAppViews.views())
        setContentView(view)
        view.load(BakeNativeBundle.Asset("bakenative/app"))
    }
}

private class RuntimeProbeModule : RuntimeProbeSpec() {
    override suspend fun label(): String = "Generated module answered"
}
