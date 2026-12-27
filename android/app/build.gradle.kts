import java.util.zip.GZIPInputStream
plugins { id("com.android.application"); id("org.jetbrains.kotlin.android") }
android {
    namespace = "com.averagedadtris.fitness"
    compileSdk = 36
    defaultConfig {
        applicationId = "com.averagedadtris.fitness.app"
        minSdk = 34
        targetSdk = 35
        versionCode = 56
        versionName = "5.6"
    }
    compileOptions { sourceCompatibility = JavaVersion.VERSION_17; targetCompatibility = JavaVersion.VERSION_17 }
    kotlinOptions { jvmTarget = "17" }
    sourceSets["main"].assets.srcDir(layout.buildDirectory.dir("generated/dashboard"))
}
val prepareDashboard by tasks.registering(Sync::class) {
    val dashboard = rootProject.projectDir.parentFile
    from(dashboard) { include("index.html", "app.js", "circuit.js", "circuit/**", "style.css", "core.js", "progress.js", "garmin.js", "coast.webp", "icon-192.png", "icon-512.png", "manifest.webmanifest", "ocr/**", "pdf/**"); exclude("ocr/worker.min.js", "ocr/eng.traineddata.gz") }
    from("src/main/assets-overlay")
    into(layout.buildDirectory.dir("generated/dashboard"))
    doLast {
        val dir = destinationDir
        // Android V4.2+ packages the local uncompressed OCR model and page-side language loader.
        GZIPInputStream(dashboard.resolve("ocr/eng.traineddata.gz").inputStream()).use { input ->
            dir.resolve("ocr/eng.traineddata").outputStream().use { output -> input.copyTo(output) }
        }
        val index = dir.resolve("index.html")
        index.writeText(index.readText().replace("<script src=\"./app.js\">", "<script src=\"./android-sync-core.js\"></script><script src=\"./app.js\">").replace("</body>", "<script src=\"./android-sync.js\"></script></body>"))
        val app = dir.resolve("app.js")
        val content = app.readText()
            .replace("if('serviceWorker'in navigator)", "if(!window.AndroidSync && 'serviceWorker'in navigator)")
            .replace("This cannot be undone without a backup.'))save(C.blank());", "This cannot be undone without a backup.')){if(save(C.blank()))AndroidSync.resetAll()};")
        app.writeText(content + "\nfunction androidWorkoutRows(){return AndroidSyncCore.effectiveWorkouts(state.workouts,state.garminActivities||[])}\n")
    }
}
tasks.named("preBuild").configure { dependsOn(prepareDashboard) }
dependencies {
    implementation("androidx.activity:activity-ktx:1.10.1")
    implementation("androidx.webkit:webkit:1.13.0")
    implementation("androidx.health.connect:connect-client:1.1.0")
    implementation("androidx.work:work-runtime-ktx:2.10.0")
    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-android:1.10.1")
}
