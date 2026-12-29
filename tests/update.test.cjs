const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),{spawnSync}=require('node:child_process');
const read=p=>fs.readFileSync(p,'utf8');
test('app update action is explicit, native-only and constrained to signed newer packages',()=>{
 const kt=read('android/app/src/main/java/com/averagedadtris/fitness/AppUpdates.kt');
 const main=read('android/app/src/main/java/com/averagedadtris/fitness/MainActivity.kt');
 const manifest=read('android/app/src/main/AndroidManifest.xml');
 const ui=read('android/app/src/main/assets-overlay/android-sync.js');
 assert.match(kt,/https:\/\/api\.github\.com\/repos\/wardben88\/NutritionDash\/releases\/latest/);
 assert.match(kt,/instanceFollowRedirects=false/);assert.match(kt,/trustedDownloadHosts/);
 assert.match(kt,/candidate\.packageName==activity\.packageName/);
 assert.match(kt,/candidate\.longVersionCode>current\.longVersionCode/);
 assert.match(kt,/certs\(current\)==certs\(candidate\)/);
 assert.match(kt,/size==null\|\|total==size/);assert.match(kt,/digest\)/);
 assert.match(kt,/canRequestPackageInstalls\(\)/);
 assert.match(kt,/ACTION_INSTALL_PACKAGE/);assert.match(kt,/FLAG_GRANT_READ_URI_PERMISSION/);
 assert.match(manifest,/REQUEST_INSTALL_PACKAGES/);
 assert.match(manifest,/android:exported="false" android:grantUriPermissions="true"/);
 assert.match(read('android/app/src/main/res/xml/update_paths.xml'),/cache-path name="app_updates" path="updates\//);
 assert.match(main,/@JavascriptInterface fun checkAppUpdates\(\)=runOnUiThread/);
 assert.match(ui,/onclick=\(\)=>AndroidSync.checkAppUpdates\(\)/);
 assert.match(ui,/Choose APK/);
 assert.doesNotMatch(kt,/SyncStore|HealthReader|localStorage/);
});
test('signed release delta rejects altered input and output',()=>{
 const python=spawnSync('python3',['-c',`
from scripts.signed_release_delta import rebuild,sha
import zlib,base64
source=b'12345678'
literal=b'hello'
m={'schema':1,'version':'9.3','run_id':1,'build_sha':'a'*40,'unsigned_sha256':sha(source),
'signed_sha256':sha(b'123hello678'),'certificate_sha256':'b'*64,'signed_bytes':11,'literal_bytes':5,
'ops':[['copy',0,3],['literal',0,5],['copy',5,3]],'literal_zlib_base64':base64.b64encode(zlib.compress(literal)).decode()}
assert rebuild(m,source)==b'123hello678'
for mm,ss in [(m,b'12345670'),({**m,'signed_sha256':'c'*64},source),({**m,'ops':[['copy',100,1]]},source)]:
 try:rebuild(mm,ss)
 except (AssertionError,ValueError):pass
 else:raise AssertionError('Accepted tampered release')
`],{encoding:'utf8'});
 assert.equal(python.status,0,python.stderr);
});
