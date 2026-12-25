plugins { id("com.android.application"); id("org.jetbrains.kotlin.android") }
android {
    namespace = "com.averagedadtris.fitness"
    compileSdk = 36
    defaultConfig {
        applicationId = "com.averagedadtris.fitness.app"
        minSdk = 34
        targetSdk = 35
        versionCode = 41
        versionName = "4.1"
    }
    compileOptions { sourceCompatibility = JavaVersion.VERSION_17; targetCompatibility = JavaVersion.VERSION_17 }
    kotlinOptions { jvmTarget = "17" }
    sourceSets["main"].assets.srcDir(layout.buildDirectory.dir("generated/dashboard"))
}
val prepareDashboard by tasks.registering(Sync::class) {
    val dashboard = rootProject.projectDir.parentFile
    from(dashboard) { include("index.html", "app.js", "style.css", "core.js", "garmin.js", "tanita.js", "coast.webp", "icon-192.png", "icon-512.png", "manifest.webmanifest", "ocr/**", "pdf/**") }
    from("src/main/assets-overlay")
    into(layout.buildDirectory.dir("generated/dashboard"))
    doLast {
        val dir = destinationDir
        val index = dir.resolve("index.html")
        index.writeText(index.readText().replace("<script src=\"./app.js\">", "<script src=\"./android-sync-core.js\"></script><script src=\"./app.js\">").replace("</body>", "<script src=\"./android-sync.js\"></script></body>"))
        val app = dir.resolve("app.js")
        val content = app.readText()
            .replace("if('serviceWorker'in navigator)", "if(!window.AndroidSync && 'serviceWorker'in navigator)")
            .replace("state.workouts", "androidWorkoutRows()")
            .replace("G.race(androidWorkoutRows(),garminActivities()", "G.race(state.workouts,garminActivities()")
            .replace("C.racePlan(androidWorkoutRows(),today())", "C.racePlan(state.workouts,today())")
            .replace("save(C.blank());", "{if(save(C.blank()))AndroidSync.resetAll()};")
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
