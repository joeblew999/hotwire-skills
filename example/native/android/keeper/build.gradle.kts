import org.jetbrains.kotlin.gradle.dsl.JvmTarget

// A keeper of passkeys for the emulator, which has none as it comes (Google's needs an account, and asks Google's
// servers whether the domain names the app, which they can't for a name on this Mac). `vp run android` installs it
// beside the app and makes it the emulator's keeper. Not for a real phone: it asks for no finger.
plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

android {
    namespace = "dev.hotwireskills.keeper"
    compileSdk = 36

    defaultConfig {
        applicationId = "dev.hotwireskills.keeper"
        // 34: Android 14, the first to let an app keep passkeys for the others.
        minSdk = 34
        targetSdk = 35
        versionCode = 1
        versionName = "1.0"
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    sourceSets {
        named("main") {
            java.srcDirs("src/main/kotlin")
        }
    }
}

kotlin {
    compilerOptions {
        jvmTarget.set(JvmTarget.JVM_17)
    }
}

dependencies {
    implementation("androidx.credentials:credentials:1.5.0")
}
