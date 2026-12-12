plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}
android {
    namespace = "com.amandi.android"
    compileSdk = 36
    defaultConfig {
        applicationId = "com.amandi.android"
        minSdk = 23
        targetSdk = 35
        versionCode = 12
        versionName = "1.0.11"
    }
    buildTypes { release { isMinifyEnabled = false } }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions { jvmTarget = "17" }
}
dependencies { implementation("androidx.webkit:webkit:1.15.0") }
