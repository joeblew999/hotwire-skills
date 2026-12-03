// The example's Android app: Hotwire Native around the same pages. `vp run android` builds and runs it.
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
        // joemasilotti/bridge-components' Kotlin halves, which JitPack builds from its GitHub release; only them.
        maven("https://jitpack.io") {
            content { includeGroup("com.github.joemasilotti") }
        }
    }
}

rootProject.name = "hotwire-example"
// The app, and a keeper of passkeys for the emulator (keeper/build.gradle.kts).
include(":app", ":keeper")
