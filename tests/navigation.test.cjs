const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const html=fs.readFileSync('index.html','utf8'),css=fs.readFileSync('style.css','utf8');
const overlay=fs.readFileSync('android/app/src/main/assets-overlay/android-sync.js','utf8');
test('primary destinations and utilities are in the mobile navigation',()=>{
 const header=html.match(/<header>.*?<\/header>/s)[0],nav=html.match(/<nav\b.*?<\/nav>/s)[0];
 assert.match(header,/nativeSyncButton/);assert.doesNotMatch(header,/circuit-link/);
 assert.deepEqual([...nav.matchAll(/data-page="([^"]+)"/g)].map(m=>m[1]),['overview','training','nutrition','progress']);
 assert.doesNotMatch(nav,/nativeSyncButton/);
 assert.match(fs.readFileSync("app.js","utf8"),/data-go="strength"/);assert.doesNotMatch(nav,/https:\/\/circuit-17/);
 assert.match(overlay,/btn.hidden=false/);
 assert.match(overlay,/btn.onclick=\(\)=>\{go\('data'\)/);
 assert.doesNotMatch(overlay,/AndroidSync\.circuit\(\)/);
});
test('studio workspace uses light navigation and matching platform bars',()=>{
 assert.match(css,/:root\{\s*color-scheme:light;\s*--bg:#eeede9/);
 assert.match(css,/nav\{background:var\(--card\);border-color:var\(--border\);box-shadow:none/);
 assert.match(css,/@media\(max-width:1023px\)\{\s*nav\{position:fixed;bottom:0/);
 assert.match(html,/<meta name="theme-color" content="#eeede9">/);
 assert.equal(JSON.parse(fs.readFileSync('manifest.webmanifest')).theme_color,'#eeede9');
 const styles=fs.readFileSync('android/app/src/main/res/values/styles.xml','utf8');
 assert.match(styles,/Theme.Material.Light.NoActionBar/);
 assert.match(styles,/windowLightStatusBar">true/);
 assert.match(styles,/statusBarColor">#eeede9/);
});
