package com.averagedadtris.fitness

import android.app.AlertDialog
import android.app.Activity
import android.provider.OpenableColumns
import android.content.Intent
import android.graphics.Color
import android.net.Uri
import android.os.Bundle
import android.text.InputType
import android.view.ViewGroup
import android.view.WindowInsets
import android.webkit.*
import android.widget.*
import androidx.core.view.WindowCompat
import androidx.activity.ComponentActivity
import androidx.activity.OnBackPressedCallback
import androidx.activity.result.contract.ActivityResultContracts
import androidx.health.connect.client.HealthConnectClient
import androidx.health.connect.client.PermissionController
import androidx.webkit.WebViewAssetLoader
import kotlinx.coroutines.*
import org.json.JSONObject
import java.io.ByteArrayInputStream
import java.io.ByteArrayOutputStream

class MainActivity : ComponentActivity() {
    private lateinit var web: WebView
    private lateinit var rootFrame: FrameLayout
    private lateinit var store: SyncStore
    private lateinit var updater: AppUpdates
    private var loaded=false
    private var syncing=false
    private val scope=MainScope()
    private var fileCallback: ValueCallback<Array<Uri>>? = null
    private var pendingBackup: String?=null
    @Volatile private var pendingWorkoutCsv: String? = null
    @Volatile private var pendingWorkoutName: String = "TrainingPeaks.csv"
    private var readingWorkout = false
    @Volatile private var pendingCalendar: String? = null
    @Volatile private var calendarBusy = false
    @Volatile private var calendarMessage = ""
    private var lastCalendarAttempt = 0L
    private fun calendarRefresh(candidate: String? = null) {
        if (calendarBusy || (candidate == null && !store.calendarEnabled)) return
        calendarBusy = true
        lastCalendarAttempt = android.os.SystemClock.elapsedRealtime()
        calendarMessage = "Refreshing calendar…"
        notifyCalendar()
        scope.launch {
            try {
                val result = withContext(Dispatchers.IO) {
                    val uri = TrainingCalendar.normalize(candidate ?: store.readCalendar() ?: error("No calendar connected"))
                    val text = TrainingCalendar.read(uri)
                    if (candidate != null) store.saveCalendar(uri.toString())
                    text
                }
                pendingCalendar = result
                calendarMessage = "Calendar received; validating workouts"
            } catch (e: CancellationException) { throw e }
            catch (_: Exception) { calendarMessage = "Could not refresh TrainingPeaks. Check your link and internet connection; the last imported plan is kept." }
            finally {
                calendarBusy = false
                notifyCalendar()
            }
        }
    }
    private fun notifyCalendar() {
        if (loaded) web.evaluateJavascript("window.refreshTrainingCalendar && window.refreshTrainingCalendar()", null)
    }
    private fun calendarOnOpen() {
        if (store.calendarEnabled && (lastCalendarAttempt == 0L || android.os.SystemClock.elapsedRealtime() - lastCalendarAttempt > 6 * 60 * 60 * 1000L))
            calendarRefresh()
    }
    private val origin="appassets.androidplatform.net"
    private val chooser=registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { result ->
        val selected = if (result.resultCode == Activity.RESULT_OK) {
            val returned = result.data
            buildList<Uri> {
                returned?.data?.let { if (it.scheme == "content") add(it) }
                returned?.clipData?.let { clips ->
                    for (i in 0 until clips.itemCount) clips.getItemAt(i).uri?.let { if (it.scheme == "content") add(it) }
                }
            }.distinct().toTypedArray().takeIf { it.isNotEmpty() }
        } else null
        val callback = fileCallback; fileCallback=null
        callback?.onReceiveValue(selected)
    }
    private val updateDocument = registerForActivityResult(ActivityResultContracts.OpenDocument()) { uri ->
        if (uri != null && ::updater.isInitialized) updater.importApk(uri)
    }
    private val workoutDocument = registerForActivityResult(ActivityResultContracts.OpenDocument()) { uri ->
        if (uri != null && uri.scheme == "content") readWorkoutCsv(uri)
    }
    private val export=registerForActivityResult(ActivityResultContracts.CreateDocument("application/json")) { uri ->
        val payload=pendingBackup; pendingBackup=null
        if(uri!=null && payload!=null) {
            try { contentResolver.openOutputStream(uri,"wt")!!.use { it.write(payload.toByteArray(Charsets.UTF_8)) }; message("Backup saved") }
            catch(_:Exception) { message("Backup could not be saved") }
        }
    }
    private val permission=registerForActivityResult(PermissionController.createRequestPermissionResultContract()) { grants ->
        store.healthEnabled=grants.any { it in HealthReader.basePermissions }
        store.status("health",if(store.healthEnabled) "Permission granted; syncing…" else "Health Connect permission not granted",false)
        NativeSync.schedule(this)
        if(store.healthEnabled) runSync() else refresh()
    }
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        store=SyncStore(this)
        updater=AppUpdates(this,scope)
        val dark = getSharedPreferences("appearance", MODE_PRIVATE).getBoolean("dark", true)
        val surface = if(dark) Color.rgb(14,25,22) else Color.rgb(237,243,238)
        window.statusBarColor=surface
        window.navigationBarColor=surface
        WindowCompat.getInsetsController(window,window.decorView).apply { isAppearanceLightStatusBars=!dark; isAppearanceLightNavigationBars=!dark }
        WindowCompat.setDecorFitsSystemWindows(window,false)
        val root = FrameLayout(this).apply { setBackgroundColor(surface) }
        rootFrame=root
        web=WebView(this)
        web.setBackgroundColor(surface)
        web.layoutParams=FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT,ViewGroup.LayoutParams.MATCH_PARENT)
        root.setOnApplyWindowInsetsListener { v,insets ->
            val bars=insets.getInsets(WindowInsets.Type.systemBars() or WindowInsets.Type.displayCutout())
            v.setPadding(bars.left,bars.top,bars.right,bars.bottom); WindowInsets.CONSUMED
        }
        val loader=WebViewAssetLoader.Builder().addPathHandler("/assets/",WebViewAssetLoader.AssetsPathHandler(this)).build()
        web.settings.apply {
            javaScriptEnabled=true; domStorageEnabled=true
            allowFileAccess=false; allowContentAccess=true
            mixedContentMode=WebSettings.MIXED_CONTENT_NEVER_ALLOW
            setSupportMultipleWindows(false); javaScriptCanOpenWindowsAutomatically=false
        }
        web.addJavascriptInterface(Bridge(),"AndroidSync")
        web.webViewClient=object:WebViewClient() {
            override fun shouldInterceptRequest(view:WebView?, request:WebResourceRequest):WebResourceResponse? {
                val uri=request.url
                if(uri.scheme=="https" && uri.host==origin && uri.path?.startsWith("/assets/")==true)
                    return loader.shouldInterceptRequest(uri) ?: blocked()
                if(uri.scheme=="blob" || uri.scheme=="data") return null
                return blocked()
            }
            override fun shouldOverrideUrlLoading(view:WebView, request:WebResourceRequest):Boolean {
                val uri=request.url
                if(uri.scheme=="https" && uri.host==origin && uri.path?.startsWith("/assets/")==true) return false
                if(request.isForMainFrame && uri.scheme=="https" && request.hasGesture()) openExternal(uri)
                return true
            }
            override fun onPageFinished(view:WebView,url:String) {
                if(Uri.parse(url).host==origin) { loaded=true; refresh(); calendarOnOpen() }
            }
        }
        web.webChromeClient=object:WebChromeClient() {
            override fun onShowFileChooser(view:WebView, callback:ValueCallback<Array<Uri>>, params:FileChooserParams):Boolean {
                fileCallback?.onReceiveValue(null); fileCallback=callback
                // Android Downloads providers often label CSV as Excel, plain text or unknown.
                // Do not use WebView's strict accept/MIME filter; the existing import parser validates the file.
                val intent = Intent(Intent.ACTION_OPEN_DOCUMENT).apply {
                    addCategory(Intent.CATEGORY_OPENABLE)
                    type = "*/*"
                    putExtra(Intent.EXTRA_ALLOW_MULTIPLE, params.mode == WebChromeClient.FileChooserParams.MODE_OPEN_MULTIPLE)
                    addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                }
                try { chooser.launch(intent) } catch(_:Exception) { fileCallback=null; callback.onReceiveValue(null); message("Unable to open Android file picker") }
                return true
            }
        }
        root.addView(web)
        setContentView(root)
        root.requestApplyInsets()
        web.loadUrl("https://$origin/assets/index.html")
        onBackPressedDispatcher.addCallback(this,object:OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                web.evaluateJavascript("window.dashboardBack ? window.dashboardBack() : false") { handled ->
                    if (handled != "true") {
                        if(web.canGoBack()) web.goBack() else { isEnabled=false; onBackPressedDispatcher.onBackPressed() }
                    }
                }
            }
        })
        NativeSync.schedule(this)
        // Refresh on launch as well as on the periodic schedule; no request until connected.
        if(store.autoEnabled && (store.garminEnabled || store.healthEnabled)) runSync()
    }
    /** Read the explicitly selected document directly through Android, bypassing WebView file handling. */
    private fun readWorkoutCsv(uri: Uri) {
        if (readingWorkout) { message("A TrainingPeaks import is already running"); return }
        readingWorkout=true
        scope.launch {
            try {
                val (name, csv) = withContext(Dispatchers.IO) {
                    val display = contentResolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)?.use { cursor ->
                        if (cursor.moveToFirst()) cursor.getString(0) else null
                    } ?: "TrainingPeaks.csv"
                    val bytes = contentResolver.openInputStream(uri)?.use { input ->
                        val output=ByteArrayOutputStream()
                        val chunk=ByteArray(32768)
                        var total=0
                        while (true) {
                            val count=input.read(chunk)
                            if (count < 0) break
                            total+=count
                            require(total<=20*1024*1024) { "Choose a CSV under 20 MB" }
                            output.write(chunk,0,count)
                        }
                        output.toByteArray()
                    } ?: error("Unable to open the selected file")
                    require(bytes.isNotEmpty()) { "Selected file is empty" }
                    require(!(bytes.size>=2 && bytes[0]==0x50.toByte() && bytes[1]==0x4b.toByte())) { "Choose the Workout Summary CSV, not a ZIP file" }
                    display.take(180) to bytes.toString(Charsets.UTF_8)
                }
                pendingWorkoutName=name; pendingWorkoutCsv=csv
                web.evaluateJavascript("window.finishNativeTrainingPeaksImport && window.finishNativeTrainingPeaksImport()", null)
            } catch (e: CancellationException) { throw e }
            catch (e: IllegalArgumentException) { message(e.message ?: "Invalid CSV") }
            catch (_: Exception) { message("Could not read the selected CSV. Try saving it in Downloads first.") }
            finally { readingWorkout=false }
        }
    }
    private fun blocked()=WebResourceResponse("text/plain","UTF-8",403,"Forbidden",emptyMap(),ByteArrayInputStream(byteArrayOf()))
    private fun openExternal(uri:Uri) {
        try { startActivity(Intent(Intent.ACTION_VIEW,uri)) } catch(_:Exception) { message("No app can open this link") }
    }
    override fun onResume() { super.onResume(); if(::updater.isInitialized) updater.onResume(); if(::web.isInitialized) { refresh(); calendarOnOpen() } }
    override fun onDestroy() { scope.cancel(); if(::web.isInitialized) { web.removeJavascriptInterface("AndroidSync"); web.destroy() }; super.onDestroy() }
    private fun refresh() {
        if(loaded) web.evaluateJavascript("window.refreshAndroidSync && window.refreshAndroidSync()",null)
    }
    private fun message(text:String) { Toast.makeText(this,text,Toast.LENGTH_LONG).show() }
    private fun runSync() {
        if(syncing) { message("Sync already running"); return }
        if(!store.garminEnabled && !store.healthEnabled) { message("Connect Garmin or Health Connect first"); return }
        syncing=true; refresh()
        scope.launch {
            try { NativeSync.sync(this@MainActivity,false) }
            finally { syncing=false; refresh() }
        }
    }
    private fun healthPermission() {
        if(!HealthReader.available(this)) { message("Health Connect requires a supported Android 14+ phone"); return }
        val client=HealthConnectClient.getOrCreate(this)
        val permissions=HealthReader.basePermissions.toMutableSet()
        if(HealthReader.backgroundAvailable(client)) permissions.add(HealthReader.BACKGROUND)
        permission.launch(permissions)
    }
    private fun garminDialog() {
        val input=EditText(this).apply {
            hint="Paste Garmin personal API key"; inputType=InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_PASSWORD
            setSingleLine(true)
        }
        val layout=LinearLayout(this).apply {
            orientation=LinearLayout.VERTICAL; setPadding(42,10,42,0)
            addView(TextView(context).apply { text="Create a Personal API Key in Garmin Connect web settings. Paste it here only; it is encrypted on this phone and never sent to GitHub." })
            addView(input)
        }
        val dialog=AlertDialog.Builder(this).setTitle("Connect Garmin").setView(layout)
            .setPositiveButton("Connect",null).setNegativeButton("Cancel",null)
            .setNeutralButton("Garmin settings") { _,_->openExternal(Uri.parse("https://connect.garmin.com/")) }.create()
        dialog.setOnShowListener {
            dialog.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener {
                val value=input.text.toString().trim()
                if(value.length<10 || value.any { it.isWhitespace() }) { input.error="Paste a valid personal API key"; return@setOnClickListener }
                try { store.saveKey(value); input.text.clear(); dialog.dismiss(); NativeSync.schedule(this); runSync() }
                catch(_:Exception) { message("Key could not be saved securely") }
            }
        }
        dialog.show()
    }
    inner class Bridge {
        @JavascriptInterface fun openSystemSettings() = runOnUiThread {
            try {
                startActivity(android.content.Intent(android.provider.Settings.ACTION_APPLICATION_DETAILS_SETTINGS, android.net.Uri.parse("package:" + packageName)))
            } catch (e: Exception) {
                android.widget.Toast.makeText(this@MainActivity, "System settings unavailable", android.widget.Toast.LENGTH_SHORT).show()
            }
        }
        @JavascriptInterface fun setAppearance(dark:Boolean)=runOnUiThread {
            val surface=if(dark) Color.rgb(14,25,22) else Color.rgb(237,243,238)
            if(::rootFrame.isInitialized)rootFrame.setBackgroundColor(surface)
            if(::web.isInitialized)web.setBackgroundColor(surface)
            window.statusBarColor=surface;window.navigationBarColor=surface
            WindowCompat.getInsetsController(window,window.decorView).apply { isAppearanceLightStatusBars=!dark; isAppearanceLightNavigationBars=!dark }
            val preferences=getSharedPreferences("appearance",MODE_PRIVATE)
            if(!preferences.contains("dark")||preferences.getBoolean("dark",true)!=dark)preferences.edit().putBoolean("dark",dark).apply()
        }
        @JavascriptInterface fun haptic()=runOnUiThread { web.performHapticFeedback(android.view.HapticFeedbackConstants.CLOCK_TICK) }
        @JavascriptInterface fun installedAppVersion():String=updater.version()
        @JavascriptInterface fun checkAppUpdates()=runOnUiThread { updater.check() }
        @JavascriptInterface fun chooseUpdateApk()=runOnUiThread {
            if(updater.isBusy()) message("An update is already running")
            else try { updateDocument.launch(arrayOf("application/vnd.android.package-archive","application/octet-stream","*/*")) } catch(_:Exception) { message("Unable to open Downloads") }
        }

        @JavascriptInterface fun calendarStatus(): String = JSONObject()
            .put("connected",store.calendarEnabled).put("busy",calendarBusy).put("message",calendarMessage)
            .put("length",pendingCalendar?.length ?: 0).toString()
        @JavascriptInterface fun connectCalendar(value: String) = runOnUiThread {
            try { calendarRefresh(TrainingCalendar.normalize(value).toString()) }
            catch (_: Exception) { calendarMessage = "Paste a valid TrainingPeaks webcal or HTTPS calendar link."; notifyCalendar() }
        }
        @JavascriptInterface fun refreshCalendar() = runOnUiThread { calendarRefresh() }
        @JavascriptInterface fun calendarChunk(offset: Int): String {
            val value = pendingCalendar ?: return ""
            if (offset < 0 || offset >= value.length) return ""
            return value.substring(offset, minOf(offset + 32768, value.length))
        }
        @JavascriptInterface fun clearCalendarPayload() { pendingCalendar = null }
        @JavascriptInterface fun disconnectCalendar() = runOnUiThread {
            if (!calendarBusy) {
                store.clearCalendar(); pendingCalendar = null; calendarMessage = "Disconnected; last imported plan retained"
                notifyCalendar()
            }
        }
        @JavascriptInterface fun chooseTrainingPeaksCsv() = runOnUiThread {
            if (readingWorkout) message("A TrainingPeaks import is already running")
            else try { workoutDocument.launch(arrayOf("*/*")) } catch (_: Exception) { message("Unable to open Downloads") }
        }
        // Bridge small chunks to avoid Binder limits for longer CSV exports.
        @JavascriptInterface fun trainingPeaksCsvLength(): Int = pendingWorkoutCsv?.length ?: 0
        @JavascriptInterface fun trainingPeaksCsvName(): String = pendingWorkoutName
        @JavascriptInterface fun trainingPeaksCsvChunk(offset: Int): String {
            val value = pendingWorkoutCsv ?: return ""
            if (offset < 0 || offset >= value.length) return ""
            return value.substring(offset, minOf(offset+32768, value.length))
        }
        @JavascriptInterface fun clearTrainingPeaksCsv() { pendingWorkoutCsv=null }
        @JavascriptInterface fun coachWidget(date:String,session:String,review:String,enabled:Boolean) = runOnUiThread {
            CoachWidget.save(this@MainActivity,date,session,review)
            CoachReminders.schedule(this@MainActivity,enabled)
        }
        @JavascriptInterface fun setCoachNotifications(enabled:Boolean) = runOnUiThread {
            CoachReminders.schedule(this@MainActivity,enabled)
            if(enabled && checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS)!=android.content.pm.PackageManager.PERMISSION_GRANTED)
                requestPermissions(arrayOf(android.Manifest.permission.POST_NOTIFICATIONS),812)
        }
        @JavascriptInterface fun getSnapshotRevision():String=store.snapshotRevision()+":"+syncing
        @JavascriptInterface fun getSnapshot():String=store.snapshot().put("busy",syncing).toString()
        @JavascriptInterface fun connectGarmin()=runOnUiThread { garminDialog() }
        @JavascriptInterface fun connectHealth()=runOnUiThread { healthPermission() }
        @JavascriptInterface fun syncNow()=runOnUiThread { runSync() }
        @JavascriptInterface fun setAuto(enabled:Boolean)=runOnUiThread { store.autoEnabled=enabled; NativeSync.schedule(this@MainActivity); refresh() }
        @JavascriptInterface fun disconnectGarmin()=runOnUiThread {
            AlertDialog.Builder(this@MainActivity).setTitle("Disconnect Garmin?").setMessage("Removes the key from this phone; previously imported data stays.")
                .setNegativeButton("Cancel",null).setPositiveButton("Disconnect") { _,_->store.clearKey(); store.status("garmin","Disconnected",false); NativeSync.schedule(this@MainActivity); refresh() }.show()
        }
        @JavascriptInterface fun disconnectHealth()=runOnUiThread {
            AlertDialog.Builder(this@MainActivity).setTitle("Pause Health Connect?").setMessage("Stops automatic reads. You can also revoke permissions in Android Health Connect settings. Previously imported records stay.")
                .setNegativeButton("Cancel",null).setPositiveButton("Pause") { _,_->store.healthEnabled=false; store.status("health","Paused",false); NativeSync.schedule(this@MainActivity); refresh() }.show()
        }
        @JavascriptInterface fun backup(json:String) = runOnUiThread {
            if(json.length>20_000_000) { message("Backup too large"); return@runOnUiThread }
            pendingBackup=json
            export.launch("fitness-backup-"+java.time.LocalDate.now()+".json")
        }
        @JavascriptInterface fun resetAll()=runOnUiThread {
            store.autoEnabled=false;store.healthEnabled=false;store.clearKey();store.clearCalendar();pendingCalendar=null
            store.write("garmin",JSONObject());store.write("health",JSONObject())
            store.status("garmin","Disconnected",false);store.status("health","Paused",false)
            CoachReminders.schedule(this@MainActivity,false); CoachWidget.clear(this@MainActivity)
            NativeSync.schedule(this@MainActivity);refresh()
        }
    }
}
class PrivacyActivity: ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(ScrollView(this).apply { addView(TextView(context).apply {
            setPadding(30,40,30,40);textSize=17f
            text="Fitness Dashboard • Privacy\n\nHealth Connect permissions are read-only. MyNetDiary food records, weight and RENPHO body fat are imported into private storage on your phone to populate your dashboard. Background access is optional for scheduled sync. Health Connect data is not transmitted to any server, analytics service or GitHub. Garmin sync contacts Garmin's official API using your encrypted key. TrainingPeaks calendar sync reads your private subscription URL directly from TrainingPeaks; the link is encrypted on this phone and excluded from exported backups. You can pause sync, revoke permissions through Android settings, export a private backup or clear dashboard records. Circuit 17 workouts are saved locally with your other dashboard records; external websites may open in your browser."
        }) })
    }
}
