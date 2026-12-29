package com.averagedadtris.fitness

import android.app.AlertDialog
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.provider.Settings
import android.widget.Toast
import androidx.core.content.FileProvider
import kotlinx.coroutines.*
import org.json.JSONObject
import java.io.File
import java.io.InputStream
import java.io.ByteArrayOutputStream
import java.net.HttpURLConnection
import java.net.URI
import java.security.MessageDigest

/** User-initiated, signed-update-only downloads. Never accesses dashboard, sync or health data. */
internal class AppUpdates(private val activity: MainActivity, private val scope: CoroutineScope) {
    companion object {
        private const val RELEASE_API = "https://api.github.com/repos/wardben88/NutritionDash/releases/latest"
        private const val RELEASE_PATH = "/wardben88/NutritionDash/releases/download/"
        private const val LIMIT = 100L * 1024 * 1024
        private val assetName = Regex("^Fitness-Dashboard-V([0-9]{1,3}\\.[0-9]{1,3}(?:\\.[0-9]{1,3})?)\\.apk$")
        private val checksum = Regex("^sha256:[0-9a-fA-F]{64}$")
        private val trustedDownloadHosts = setOf("github.com", "release-assets.githubusercontent.com", "objects.githubusercontent.com", "github-releases.githubusercontent.com")
    }

    private data class Release(val version: String, val url: URI, val bytes: Long, val digest: String?)
    private data class Verified(val apk: File, val version: String)
    private var busy = false
    private var pending: Verified? = null
    private var waitingPermission = false
    private val pm get() = activity.packageManager
    private val installed get() = pm.getPackageInfo(activity.packageName, PackageManager.PackageInfoFlags.of(PackageManager.GET_SIGNING_CERTIFICATES.toLong()))
    fun version(): String = installed.versionName ?: "Unknown"
    fun isBusy(): Boolean = busy

    private fun versionParts(text: String): List<Int> = text.split('.').map { it.toIntOrNull() ?: -1 }
    private fun newer(candidate: String, current: String): Boolean {
        val a = versionParts(candidate); val b = versionParts(current)
        if (a.any { it < 0 } || b.any { it < 0 }) return false
        for (i in 0 until maxOf(a.size,b.size)) {
            val diff = a.getOrElse(i){0}.compareTo(b.getOrElse(i){0})
            if (diff != 0) return diff > 0
        }
        return false
    }

    private fun connection(uri: URI, metadata: Boolean): HttpURLConnection {
        require(uri.scheme.equals("https", true) && uri.userInfo == null && uri.fragment == null && (uri.port == -1 || uri.port == 443))
        val host=uri.host?.lowercase() ?: error("Invalid update host")
        require(if (metadata) host=="api.github.com" && uri.path=="/repos/wardben88/NutritionDash/releases/latest" else host in trustedDownloadHosts)
        return (uri.toURL().openConnection() as HttpURLConnection).apply {
            instanceFollowRedirects=false
            connectTimeout=15_000; readTimeout=30_000
            setRequestProperty("User-Agent","FitnessDashboardUpdater")
            setRequestProperty("Accept",if(metadata) "application/vnd.github+json" else "application/octet-stream")
        }
    }

    private fun latest(): Release? {
        val conn=connection(URI(RELEASE_API),true)
        try {
            if(conn.responseCode==404) return null
            require(conn.responseCode==200) {"GitHub update check failed"}
            val data=conn.inputStream.use { input ->
                val out=ByteArrayOutputStream()
                val buffer=ByteArray(16384); var count=0
                while(true){val n=input.read(buffer);if(n<0)break;count+=n;require(count<=1024*1024);out.write(buffer,0,n)}
                JSONObject(out.toString(Charsets.UTF_8.name()))
            }
            require(!data.optBoolean("draft")&&!data.optBoolean("prerelease"))
            val assets=data.optJSONArray("assets") ?: return null
            for(i in 0 until assets.length()){
                val x=assets.optJSONObject(i) ?: continue
                val match=assetName.matchEntire(x.optString("name")) ?: continue
                val url=URI(x.optString("browser_download_url"))
                if(url.scheme!="https"||url.host!="github.com"||url.userInfo!=null||url.port!=-1||url.query!=null||url.fragment!=null||
                   !url.path.startsWith(RELEASE_PATH)||!url.path.endsWith("/"+x.optString("name"))) continue
                val bytes=x.optLong("size",0)
                if(bytes !in 1..LIMIT) continue
                val digest=x.optString("digest","").takeIf{checksum.matches(it)}?.substringAfter(':')?.lowercase()
                return Release(match.groupValues[1],url,bytes,digest)
            }
            return null
        } finally { conn.disconnect() }
    }

    private fun toast(s:String)=Toast.makeText(activity,s,Toast.LENGTH_LONG).show()
    private fun notice(title:String,message:String) {
        if(!activity.isFinishing&&!activity.isDestroyed) AlertDialog.Builder(activity).setTitle(title).setMessage(message).setPositiveButton("OK",null).show()
    }

    fun check(){
        if(busy){toast("An update is already being checked or downloaded");return}
        val ready=pending
        if (ready!=null && ready.apk.exists()) { confirmInstall(ready); return }
        busy=true
        toast("Checking GitHub Releases…")
        scope.launch {
            try {
                val release=withContext(Dispatchers.IO){latest()}
                if(release==null){notice("App updates","No signed APK release is available yet. Installed version: "+version());return@launch}
                if(!newer(release.version,version())){notice("You're up to date","Installed version: "+version());return@launch}
                if(!activity.isFinishing&&!activity.isDestroyed) AlertDialog.Builder(activity).setTitle("Update available")
                    .setMessage("Version "+release.version+" · "+String.format(java.util.Locale.US,"%.1f MB",release.bytes/1_000_000.0)+". Download and verify this signed update? Your local data will stay on your phone.")
                    .setNegativeButton("Later",null).setPositiveButton("Download & install"){_,_->download(release)}.show()
            } catch(e:CancellationException){throw e} catch(_:Exception){notice("Couldn't check updates","Check your internet connection and try again. No data or settings were changed.")}
            finally{busy=false}
        }
    }

    private fun outputFile(): File {
        val dir=File(activity.cacheDir,"updates")
        require(dir.isDirectory||dir.mkdirs())
        return File(dir,"fitness-update.apk")
    }

    private fun copy(input: InputStream, target: File, size: Long?=null, digest: String?=null) {
        val hash=MessageDigest.getInstance("SHA-256")
        var total=0L
        target.outputStream().use { output ->
            val buffer=ByteArray(65536)
            while(true){
                val n=input.read(buffer);if(n<0)break
                total+=n;require(total<=LIMIT && (size==null||total<=size)){"Update file is too large"}
                output.write(buffer,0,n);hash.update(buffer,0,n)
            }
        }
        require(total>0 && (size==null||total==size)){"Incomplete update download"}
        if(digest!=null) require(hash.digest().joinToString(""){ "%02x".format(it.toInt() and 0xff) }==digest){"Update checksum mismatch"}
    }

    private fun fetchAsset(release:Release,target:File) {
        var uri=release.url
        repeat(6){
            val conn=connection(uri,false)
            try {
                when(conn.responseCode){
                    200 -> {conn.inputStream.use{copy(it,target,release.bytes,release.digest)};return}
                    301,302,303,307,308 -> {uri=uri.resolve(conn.getHeaderField("Location") ?: error("Missing download location"))}
                    else -> error("Update download failed")
                }
            } finally {conn.disconnect()}
        }
        error("Too many download redirects")
    }

    private fun verify(file:File,expectedVersion:String?=null):Verified {
        val flags=PackageManager.PackageInfoFlags.of(PackageManager.GET_SIGNING_CERTIFICATES.toLong())
        val candidate=pm.getPackageArchiveInfo(file.absolutePath,flags) ?: error("Not a valid Android APK")
        val current=installed
        require(candidate.packageName==activity.packageName){"This APK is not Fitness Dashboard"}
        require(candidate.longVersionCode>current.longVersionCode){"This APK is not newer than the installed version"}
        require(expectedVersion==null||candidate.versionName==expectedVersion){"Release version does not match APK"}
        fun certs(info:android.content.pm.PackageInfo):Set<String>{
            val signers=info.signingInfo?.apkContentsSigners ?: error("APK signature missing")
            require(signers.isNotEmpty())
            return signers.map { sig -> MessageDigest.getInstance("SHA-256").digest(sig.toByteArray()).joinToString(""){ "%02x".format(it.toInt() and 0xff) } }.toSet()
        }
        require(certs(current)==certs(candidate)){"APK has a different signing certificate"}
        return Verified(file,candidate.versionName ?: candidate.longVersionCode.toString())
    }

    private fun process(title:String,read:(File)->Verified){
        if(busy){toast("An update is already running");return}
        busy=true;pending=null
        val dialog=AlertDialog.Builder(activity).setTitle(title).setMessage("Verifying the signed APK. Please wait.").setCancelable(false).create()
        dialog.show()
        scope.launch {
            var file:File?=null
            try{
                val verified=withContext(Dispatchers.IO){
                    val target=outputFile();file=target;target.delete()
                    try{read(target)}catch(e:Exception){target.delete();throw e}
                }
                pending=verified
                dialog.dismiss()
                confirmInstall(verified)
            }catch(e:CancellationException){file?.delete();throw e}
            catch(e:Exception){file?.delete();notice("Update not installed","The APK could not be downloaded or verified as a newer version of this app. Your current installation is unchanged.")}
            finally{dialog.dismiss();busy=false}
        }
    }

    private fun download(release:Release)=process("Downloading "+release.version){ target ->
        fetchAsset(release,target);verify(target,release.version)
    }
    fun importApk(uri:Uri){
        if(uri.scheme!="content"){toast("Choose an APK from your files");return}
        process("Checking selected APK"){target ->
            activity.contentResolver.openInputStream(uri)?.use{copy(it,target)} ?: error("Couldn't read APK")
            verify(target)
        }
    }

    private fun confirmInstall(update:Verified) {
        if(activity.isFinishing||activity.isDestroyed)return
        AlertDialog.Builder(activity).setTitle("Ready to install "+update.version)
            .setMessage("The APK matches your installed application's signing certificate. Android will ask you to confirm installation.")
            .setNegativeButton("Later",null).setPositiveButton("Install"){_,_->install(update)}.show()
    }
    private fun install(update:Verified){
        if(!update.apk.exists()){pending=null;notice("Update not found","Please download it again.");return}
        if(!pm.canRequestPackageInstalls()){
            AlertDialog.Builder(activity).setTitle("Allow app updates")
                .setMessage("Android requires permission to install updates from Fitness Dashboard. Enable Allow from this source in the next screen, then return here.")
                .setNegativeButton("Cancel",null).setPositiveButton("Open settings"){_,_->
                    waitingPermission=true
                    try{activity.startActivity(Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,Uri.parse("package:"+activity.packageName)))}
                    catch(_:Exception){waitingPermission=false;notice("Permission required","Open Android settings and allow installs from Fitness Dashboard.")}
                }.show();return
        }
        try{
            val uri=FileProvider.getUriForFile(activity,activity.packageName+".updates",update.apk)
            activity.startActivity(Intent(Intent.ACTION_INSTALL_PACKAGE).apply{
                data=uri;addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
            })
        }catch(_:Exception){notice("Couldn't open installer","Try again from App updates.")}
    }
    fun onResume(){
        if(waitingPermission){
            waitingPermission=false
            if(pm.canRequestPackageInstalls()) pending?.let{confirmInstall(it)}
        }
    }
}
