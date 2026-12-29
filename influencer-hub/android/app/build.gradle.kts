plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

// Address of the live site, e.g. -PhubUrl=https://hub.example.com. Empty builds the on-phone demo.
val hubUrl = (findProperty("hubUrl") as String? ?: "").trimEnd('/')
require(hubUrl.isEmpty() || hubUrl.startsWith("https://")) { "hubUrl must start with https://" }

android {
    namespace = "com.elu.influencerhub"
    compileSdk = 36
    defaultConfig {
        applicationId = "com.elu.influencerhub"
        minSdk = 26
        targetSdk = 36
        versionCode = 1
        versionName = "0.1.0"
        buildConfigField("String", "HUB_URL", "\"$hubUrl\"")
    }
    buildFeatures { buildConfig = true }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
}
kotlin { compilerOptions { jvmTarget.set(org.jetbrains.kotlin.gradle.dsl.JvmTarget.JVM_17) } }

val webAssets by tasks.registering(Exec::class) {
    workingDir = rootDir
    commandLine("node", "build-web.mjs")
}
tasks.named("preBuild") { dependsOn(webAssets) }
