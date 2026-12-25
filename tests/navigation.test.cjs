const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const html=fs.readFileSync('index.html','utf8'),css=fs.readFileSync('style.css','utf8');
const overlay=fs.readFileSync('android/app/src/main/assets-overlay/android-sync.js','utf8');
test('primary destinations and utilities are in the mobile navigation',()=>{
 const header=html.match(/<header>.*?<\/header>/s)[0],nav=html.match(/<nav\b.*?<\/nav>/s)[0];
 assert.doesNotMatch(header,/nativeSyncButton|circuit-link/);
 assert.deepEqual([...nav.matchAll(/data-page="([^"]+)"/g)].map(m=>m[1]),['overview','training','body','data']);
 assert.match(nav,/<button[^>]+id="nativeSyncButton"[^>]+hidden/);
 assert.match(nav,/<a[^>]+class="circuit-link nav-utility"/);
 assert.match(overlay,/btn.hidden=false/);
 assert.match(overlay,/btn.onclick=\(\)=>\{go\('data'\)/);
 assert.match(overlay,/AndroidSync\.circuit\(\)/);
});
test('dark shell, navigation and platform bars use consistent colours',()=>{
 assert.match(css,/:root\{color-scheme:dark;--bg:#12151d/);
 assert.match(css,/@media\(max-width:1023px\)\{\s*nav\{position:fixed;bottom:0/);
 assert.match(html,/<meta name="theme-color" content="#12151d">/);
 assert.equal(JSON.parse(fs.readFileSync('manifest.webmanifest')).theme_color,'#12151d');
 const styles=fs.readFileSync('android/app/src/main/res/values/styles.xml','utf8');
 assert.match(styles,/Theme.Material.NoActionBar/);
 assert.match(styles,/windowLightStatusBar">false/);
 assert.match(styles,/statusBarColor">#12151d/);
});
