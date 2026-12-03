import org.jetbrains.kotlin.gradle.dsl.JvmTarget

plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
    id("org.jetbrains.kotlin.plugin.serialization")
}

// Where the pages are: -Photwire.url (`vp run android` gives the dev server's, and sends its port to this Mac, or
// the deployed app's).
val hotwireUrl = providers.gradleProperty("hotwire.url").getOrElse("https://hotwire.localhost:5173")

android {
    namespace = "dev.hotwireskills.example"
    // 36: the AndroidX libraries joemasilotti/bridge-components builds with ask for it.
    compileSdk = 36

    defaultConfig {
        applicationId = "dev.hotwireskills.example"
        minSdk = 28
        targetSdk = 35
        versionCode = 1
        versionName = "1.0"
        buildConfigField("String", "HOTWIRE_URL", "\"$hotwireUrl\"")
    }

    buildFeatures {
        buildConfig = true
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    sourceSets {
        named("main") {
            java.srcDirs("src/main/kotlin")
            // The path configuration the app starts with, before it has the server's: the server's own public/,
            // not a copy (assets/configurations/android_v1.json).
            assets.srcDirs("../../../public")
        }
    }
}

kotlin {
    compilerOptions {
        jvmTarget.set(JvmTarget.JVM_17)
    }
}

dependencies {
    implementation("dev.hotwire:core:1.4.1")
    implementation("dev.hotwire:navigation-fragments:1.4.1")
    // The native halves of joemasilotti/bridge-components (the web halves: @joemasilotti/bridge-components in
    // package.json), the same version as the iOS app's (native/ios/project.yml).
    implementation("com.github.joemasilotti:bridge-components:v0.14.0")
    implementation("androidx.credentials:credentials:1.5.0")
    implementation("androidx.credentials:credentials-play-services-auth:1.5.0")
    implementation("com.google.android.material:material:1.12.0")
    implementation("org.jetbrains.kotlinx:kotlinx-serialization-json:1.8.1")
}
