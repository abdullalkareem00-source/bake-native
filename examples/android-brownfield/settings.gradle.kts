// examples/android-brownfield: the "Brownfield" app (pure Signal Engine via BakeNativeRootView).
//   :app        this app
//   :bakenative Signal Engine host library (`com.bakenative.BakeNativeRootView` + libbakenative.so)
pluginManagement {
    repositories {
        google()
        mavenCentral()
        gradlePluginPortal()
    }
}

dependencyResolutionManagement {
    repositoriesMode.set(RepositoriesMode.FAIL_ON_PROJECT_REPOS)
    repositories {
        google()
        mavenCentral()
    }
    versionCatalogs {
        create("libs") { from(files("../../native/android/gradle/libs.versions.toml")) }
    }
}

rootProject.name = "bakenative-example-android-brownfield"
include(":app")
include(":bakenative")
project(":bakenative").projectDir = file("../../native/android/bakenative")
