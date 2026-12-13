// App package AARs for the third-party check (tests/package-third-party/run.ts builds them).
//   :acme     a plain Java library standing in for a third-party dependency, the library "vendor" (com.acme.vendor)
//   :alpha    declares vendor "shared" and links it compileOnly: passes
//   :beta     declares vendor "isolated" and carries a relocated copy + a renamed .so: passes
//   :delta    declares vendor "isolated" but carries it under its original names: fails
//   :sneaky   carries vendor's classes, a vendor .so and an NDK r27 libc++_shared.so undeclared: fails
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
}

rootProject.name = "package-third-party"
include(":acme", ":alpha", ":beta", ":delta", ":sneaky")
