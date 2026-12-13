// A consuming Android app with only the BakeNative runtime AAR: no BakeNative project, no NDK, no CMake.
// It resolves com.bakenative:bakenative from the local Maven repository that
// tools/build-android-aar/build.ts publishes (build/maven at the repository root, or
// -Pbakenative.maven=<dir>) and shows its fixture bundle (dist/android).
//
//   node tools/build-android-aar/build.ts --abis x86_64,arm64-v8a
//   pnpm --filter @bake-native/android-runtime-aar-fixture build
//   native/android/gradlew -p tests/android-runtime-aar :app:assembleDebug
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
        maven { url = uri(providers.gradleProperty("bakenative.maven").getOrElse(rootDir.resolve("../../build/maven").path)) }
        google()
        mavenCentral()
    }
}

rootProject.name = "bakenative-runtime-aar-app"
include(":app")
