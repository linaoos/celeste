import java.util.Properties
plugins {
    id("com.android.application") version "9.2.1"
    id("org.jetbrains.kotlin.plugin.compose") version "2.2.10"
}
val local = Properties().apply {
    rootProject.file("local.properties").takeIf { it.exists() }?.inputStream()?.use { load(it) }
}
android {
    namespace="kz.celeste"
    compileSdk=37
    defaultConfig {
        applicationId="kz.celeste"
        minSdk=30
        targetSdk=37
        versionCode=1
        versionName="0.1.0"
        buildConfigField("String","URL","\"https://udncafnqdbjlasdhdwiu.supabase.co\"")
        buildConfigField("String","KEY","\""+local.getProperty("SUPABASE_PUBLISHABLE_KEY","")+"\"")
    }
    buildFeatures { compose=true; buildConfig=true }
    compileOptions {
        sourceCompatibility=JavaVersion.VERSION_17
        targetCompatibility=JavaVersion.VERSION_17
    }
}
dependencies {
    implementation(platform("androidx.compose:compose-bom:2025.12.01"))
    implementation("androidx.compose.material3:material3")
    implementation("androidx.activity:activity-compose:1.12.2")
    implementation("androidx.lifecycle:lifecycle-service:2.10.0")
    implementation("androidx.lifecycle:lifecycle-runtime-compose:2.10.0")
    implementation("com.composables:icons-lucide-android:2.2.1")
    implementation("com.squareup.okhttp3:okhttp:5.3.2")
    implementation("ai.picovoice:porcupine-android:5.0.0")
    testImplementation("junit:junit:4.13.2")
}
// Debug-only provisioning. No access key in the APK or process arguments.
tasks.register("provisionWake") {
    doLast {
        val key=local.getProperty("PICOVOICE_ACCESS_KEY") ?: error("Missing Picovoice configuration")
        val adb=local.getProperty("sdk.dir")?.let { File(it,"platform-tools/adb").path } ?: "adb"
        val p=ProcessBuilder(adb,"shell","-T","run-as","kz.celeste","sh","-c","'mkdir -p files && cat > files/wake'").start()
        p.outputStream.use { it.write(key.toByteArray()) }
        check(p.waitFor()==0) { "Connect one device and install debug build first" }
    }
}
