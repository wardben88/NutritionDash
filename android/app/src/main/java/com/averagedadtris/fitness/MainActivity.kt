package com.averagedadtris.fitness

import android.app.AlertDialog
import android.content.Intent
import android.graphics.Color
import android.net.Uri
import android.os.Bundle
import android.text.InputType
import android.view.ViewGroup
import android.view.WindowInsets
import android.webkit.*
import android.widget.*
import androidx.activity.ComponentActivity
import androidx.activity.OnBackPressedCallback
import androidx.activity.result.contract.ActivityResultContracts
import androidx.health.connect.client.HealthConnectClient
import androidx.health.connect.client.PermissionController
import androidx.webkit.WebViewAssetLoader
import kotlinx.coroutines.*
import org.json.JSONObject
import java.io.ByteArrayInputStream

class MainActivity : ComponentActivity() {
    private lateinit var web: WebView
    private lateinit var store: SyncStore
    private var loaded=false
    private var syncing=false
    private val scope=MainScope()
    private var fileCallback: ValueCallback<Array<Uri>>? = null
    private var pendingBackup: String?=null
    private val origin="appassets.androidplatform.net"
    private val chooser=registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { result ->
        fileCallback?.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(result.resultCode,result.data))
        fileCallback=null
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
        window.statusBarColor=Color.rgb(238,236,232)
        window.navigationBarColor=Color.rgb(238,236,232)
        web=WebView(this)
        web.setBackgroundColor(Color.rgb(238,236,232))
        web.layoutParams=ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT,ViewGroup.LayoutParams.MATCH_PARENT)
        web.setOnApplyWindowInsetsListener { v,insets ->
            val bars=insets.getInsets(WindowInsets.Type.systemBars() or WindowInsets.Type.displayCutout())
            v.setPadding(bars.left,bars.top,bars.right,bars.bottom); insets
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
                if(Uri.parse(url).host==origin) { loaded=true; refresh() }
            }
        }
        web.webChromeClient=object:WebChromeClient() {
            override fun onShowFileChooser(view:WebView, callback:ValueCallback<Array<Uri>>, params:FileChooserParams):Boolean {
                fileCallback?.onReceiveValue(null); fileCallback=callback
                try { chooser.launch(params.createIntent()) } catch(_:Exception) { fileCallback=null; callback.onReceiveValue(null) }
                return true
            }
        }
        setContentView(web)
        web.loadUrl("https://$origin/assets/index.html")
        onBackPressedDispatcher.addCallback(this,object:OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                if(web.canGoBack()) web.goBack() else { isEnabled=false; onBackPressedDispatcher.onBackPressed() }
            }
        })
        NativeSync.schedule(this)
        // Refresh on launch as well as on the periodic schedule; no request until connected.
        if(store.autoEnabled && (store.garminEnabled || store.healthEnabled)) runSync()
    }
    private fun blocked()=WebResourceResponse("text/plain","UTF-8",403,"Forbidden",emptyMap(),ByteArrayInputStream(byteArrayOf()))
    private fun openExternal(uri:Uri) {
        try { startActivity(Intent(Intent.ACTION_VIEW,uri)) } catch(_:Exception) { message("No app can open this link") }
    }
    override fun onResume() { super.onResume(); if(::web.isInitialized) refresh() }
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
            store.autoEnabled=false;store.healthEnabled=false;store.clearKey()
            store.write("garmin",JSONObject());store.write("health",JSONObject())
            store.status("garmin","Disconnected",false);store.status("health","Paused",false)
            NativeSync.schedule(this@MainActivity);refresh()
        }
        @JavascriptInterface fun circuit()=runOnUiThread { openExternal(Uri.parse("https://circuit-17-strength.trustworthyion32.chatgpt.site")) }
    }
}
class PrivacyActivity: ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(ScrollView(this).apply { addView(TextView(context).apply {
            setPadding(30,40,30,40);textSize=17f
            text="Fitness Dashboard • Privacy\n\nHealth Connect permissions are read-only. Food and weight are imported into private storage on your phone to populate your dashboard. Background access is optional for scheduled sync. Health Connect data is not transmitted to any server, analytics service or GitHub. Garmin sync contacts Garmin's official API using your encrypted key. You can pause sync, revoke permissions through Android settings, export a private backup or clear dashboard records. Circuit 17 and external websites open separately in your browser."
        }) })
    }
}
