const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const html=fs.readFileSync('index.html','utf8'),css=fs.readFileSync('style.css','utf8');
const overlay=fs.readFileSync('android/app/src/main/assets-overlay/android-sync.js','utf8');
test('primary destinations and utilities are in the mobile navigation',()=>{
 const header=html.match(/<header>.*?<\/header>/s)[0],nav=html.match(/<nav\b.*?<\/nav>/s)[0];
 assert.match(header,/nativeSyncButton/);assert.doesNotMatch(header,/circuit-link/);
 assert.deepEqual([...nav.matchAll(/data-page="([^"]+)"/g)].map(m=>m[1]),['overview','training','progress','strength']);
 assert.doesNotMatch(nav,/nativeSyncButton/);
 assert.match(fs.readFileSync("app.js","utf8"),/data-go="strength"/);assert.doesNotMatch(nav,/https:\/\/circuit-17/);
 assert.match(overlay,/btn.hidden=false/);
 assert.match(overlay,/btn.onclick=\(\)=>\{go\('data'\)/);
 assert.doesNotMatch(overlay,/AndroidSync\.circuit\(\)/);
});
test('Soft Studio workspace defaults to dark, supports light and matching native chrome',()=>{
 assert.match(css,/:root\[data-theme="dark"\]/);
 const midnight=fs.readFileSync("midnight.css","utf8");assert.match(midnight,/--studio-bg:#eeefee/);assert.match(midnight,/--studio-bg:#090a0b/);
 assert.match(midnight,/#nav::after\{display:none!important/);assert.match(midnight,/#nav button.active \.flow-icon\{background:var\(--studio-selection\)/);
 assert.match(html,/<meta name="theme-color" content="#090a0b">/);
 assert.equal(JSON.parse(fs.readFileSync('manifest.webmanifest')).theme_color,'#090a0b');
 const styles=fs.readFileSync('android/app/src/main/res/values/styles.xml','utf8');
 assert.match(styles,/windowLightStatusBar">false/);assert.match(styles,/statusBarColor">#090a0b/);
 const native=fs.readFileSync('android/app/src/main/java/com/averagedadtris/fitness/MainActivity.kt','utf8');
 assert.match(native,/fun setAppearance\(dark:Boolean\)/);assert.match(native,/Color.rgb\(238,239,238\)/);
});
