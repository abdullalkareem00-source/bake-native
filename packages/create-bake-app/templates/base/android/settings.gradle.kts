// Set BAKE_ANDROID_MAVEN to a local Maven directory or HTTPS repository containing the
// BakeNative runtime AAR. Otherwise the __RENDERER_NAME__ app links the checkout's :bakenative.
pluginManagement {
    repositories {
        google()
        mavenCentral()
        gradlePluginPortal()
    }
}

val bakenative = file("__BAKENATIVE__")
val runtimeRepository = providers.gradleProperty("bakenative.maven")
    .orElse(providers.environmentVariable("BAKE_ANDROID_MAVEN")).orNull?.trim()?.ifEmpty { null }

dependencyResolutionManagement {
    repositoriesMode.set(RepositoriesMode.FAIL_ON_PROJECT_REPOS)
    repositories {
        if (runtimeRepository != null) {
            exclusiveContent {
                forRepository { maven { url = uri(runtimeRepository) } }
                filter { includeModule("com.bakenative", "bakenative") }
            }
        }
        google()
        mavenCentral()
    }
}

rootProject.name = "__NAME__"
include(":app")
if (runtimeRepository == null) {
    val checkout = providers.gradleProperty("bakenative.checkout").orNull?.let { file(it) } ?: bakenative
    val runtime = checkout.resolve("native/android/bakenative")
    check(runtime.resolve("build.gradle.kts").isFile) {
        "BakeNative not found at $checkout. Set BAKE_ANDROID_MAVEN or pass -Pbakenative.checkout=<path>."
    }
    include(":bakenative")
    project(":bakenative").projectDir = runtime
}
