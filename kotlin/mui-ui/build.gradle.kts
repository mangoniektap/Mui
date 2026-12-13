import java.security.MessageDigest

plugins {
    alias(libs.plugins.android.library)
    alias(libs.plugins.kotlin.compose)
}

android {
    namespace = "com.mui"
    compileSdk {
        version = release(36) {
            minorApiLevel = 1
        }
    }

    defaultConfig {
        minSdk = 33
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_11
        targetCompatibility = JavaVersion.VERSION_11
    }

    buildFeatures {
        compose = true
    }
}

dependencies {
    implementation(platform(libs.androidx.compose.bom))
    implementation(libs.androidx.compose.ui)
    implementation(libs.androidx.compose.ui.graphics)
    implementation(libs.androidx.compose.foundation)
    implementation(libs.androidx.compose.animation)
}

// Android consumers use checked-in sources without installing Node.
abstract class VerifyMuiTokens : DefaultTask() {
    @get:InputFile abstract val manifest: RegularFileProperty

    @TaskAction fun verify() {
        val index = manifest.get().asFile
        val root = index.parentFile.parentFile
        val digest = MessageDigest.getInstance("SHA-256")
        index.readLines().filter { it.isNotBlank() }.forEach { line ->
            val (expected, path) = line.split("  ", limit = 2)
            val file = root.resolve(path)
            val actual = if (file.isFile) {
                digest.digest(file.readText().replace("\r\n", "\n").toByteArray())
                    .joinToString("") { "%02x".format(it) }
            } else null
            check(actual == expected) { "Outdated MUI tokens ($path). Run node tools/tokens.mjs at repository root." }
        }
    }
}

val tokenIndex = layout.projectDirectory.file("../../tools/tokens.sha256")
if (tokenIndex.asFile.isFile || layout.projectDirectory.file("../../tools/tokens.mjs").asFile.isFile) {
    val verifyMuiTokens = tasks.register<VerifyMuiTokens>("verifyMuiTokens") {
        manifest.set(tokenIndex)
    }
    tasks.named("preBuild").configure { dependsOn(verifyMuiTokens) }
}
