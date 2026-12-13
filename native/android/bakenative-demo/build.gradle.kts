plugins {
    alias(libs.plugins.android.application)
}

android {
    namespace = "com.bakenative.demo"
    compileSdk = 37

    defaultConfig {
        applicationId = "com.bakenative.demo"
        minSdk = 29
        targetSdk = 36
        versionCode = 1
        versionName = "1.0"
        ndk {
            abiFilters += providers.gradleProperty("bakenative.abis").orElse("arm64-v8a").get()
                .split(',').map { it.trim() }.filter { it.isNotEmpty() }
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            signingConfig = signingConfigs.getByName("debug")
        }
    }

    packaging {
        jniLibs.useLegacyPackaging = false
    }

    sourceSets {
        getByName("main") {
            kotlin.directories.add("../../../registry/modules/enriched-markdown")
        }
    }
}

dependencies {
    implementation(project(":bakenative"))
}
