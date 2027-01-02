plugins { id("com.android.application"); id("org.jetbrains.kotlin.android") }
android {
    namespace = "com.averagedadtris.fitness"
    compileSdk = 36
    defaultConfig {
        applicationId = "com.averagedadtris.fitness.app"
        minSdk = 34
        targetSdk = 35
        versionCode = 171
        versionName = "17.1"
    }
    compileOptions { sourceCompatibility = JavaVersion.VERSION_17; targetCompatibility = JavaVersion.VERSION_17 }
    kotlinOptions { jvmTarget = "17" }
    sourceSets["main"].assets.srcDir(layout.buildDirectory.dir("generated/dashboard"))
}
val prepareDashboard by tasks.registering(Sync::class) {
    val dashboard = rootProject.projectDir.parentFile
    from(dashboard) { include("index.html", "app.js", "circuit.js", "coach.js", "nutrition-coach.js", "training-calendar.js", "circuit/**", "style.css", "midnight.css", "core.js", "progress.js", "garmin.js", "coast.webp", "pulse-hero.webp", "pulse-swim.webp", "pulse-bike.webp", "pulse-recovery.webp", "icon-192.png", "icon-512.png", "manifest.webmanifest") }
    from("src/main/assets-overlay") { exclude("tanita.js", "ocr/**", "pdf/**") }
    into(layout.buildDirectory.dir("generated/dashboard"))
    doLast {
        val dir = destinationDir
        val index = dir.resolve("index.html")
        index.writeText(index.readText().replace("<script src=\"./app.js\">", "<script src=\"./android-sync-core.js\"></script><script src=\"./app.js\">").replace("</body>", "<script src=\"./android-sync.js\"></script></body>"))
        val app = dir.resolve("app.js")
        val content = app.readText()
            .replace("if('serviceWorker'in navigator)", "if(!window.AndroidSync && 'serviceWorker'in navigator)")
        app.writeText(content + "\nfunction androidWorkoutRows(){return AndroidSyncCore.effectiveWorkouts(state.workouts,state.garminActivities||[])}\n")
    }
}
tasks.named("preBuild").configure { dependsOn(prepareDashboard) }
dependencies {
    testImplementation("junit:junit:4.13.2")
    testImplementation("org.json:json:20240303")
    implementation("androidx.activity:activity-ktx:1.10.1")
    implementation("androidx.webkit:webkit:1.13.0")
    implementation("androidx.health.connect:connect-client:1.1.0")
    implementation("androidx.work:work-runtime-ktx:2.10.1")
    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-android:1.10.1")
}

