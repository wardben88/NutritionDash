const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const html=fs.readFileSync('index.html','utf8'),css=fs.readFileSync('style.css','utf8');
const overlay=fs.readFileSync('android/app/src/main/assets-overlay/android-sync.js','utf8');
test('primary destinations and utilities are in the mobile navigation',()=>{
 const header=html.match(/<header>.*?<\/header>/s)[0],nav=html.match(/<nav\b.*?<\/nav>/s)[0];
 assert.match(header,/nativeSyncButton/);assert.doesNotMatch(header,/circuit-link/);
 assert.deepEqual([...nav.matchAll(/data-page="([^"]+)"/g)].map(m=>m[1]),['overview','training','nutrition','race','coach']);
 assert.doesNotMatch(nav,/nativeSyncButton/);
 assert.match(fs.readFileSync("app.js","utf8"),/data-go="strength"/);assert.doesNotMatch(nav,/https:\/\/circuit-17/);
 assert.match(overlay,/btn.hidden=false/);
 assert.match(overlay,/btn.onclick=\(\)=>\{go\('data'\)/);
 assert.doesNotMatch(overlay,/AndroidSync\.circuit\(\)/);
});
test('graphite workspace preserves dark navigation and platform bars',()=>{
 assert.match(css,/:root\{color-scheme:dark;--bg:#10141c/);
 assert.match(css,/nav\{background:#171e29/);
 assert.match(css,/@media\(max-width:1023px\)\{\s*nav\{position:fixed;bottom:0/);
 assert.match(html,/<meta name="theme-color" content="#10141c">/);
 assert.equal(JSON.parse(fs.readFileSync('manifest.webmanifest')).theme_color,'#10141c');
 const styles=fs.readFileSync('android/app/src/main/res/values/styles.xml','utf8');
 assert.match(styles,/Theme.Material.NoActionBar/);
 assert.match(styles,/windowLightStatusBar">false/);
 assert.match(styles,/statusBarColor">#10141c/);
});
