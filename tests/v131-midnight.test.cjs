const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const read=p=>fs.readFileSync(p,'utf8');
test('Midnight CSS is available in PWA and native build, with coherent versions',()=>{
  const html=read('index.html'),css=read('midnight.css'),android=read('android/app/build.gradle.kts');
  assert.match(html,/style\.css[^>]*><link rel="stylesheet" href="\.\/midnight\.css">/);
  assert.match(read('sw.js'),/midnight\.css/);
  assert.match(android,/"style\.css", "midnight\.css"/);
  assert.match(android,/versionCode = 140/);assert.match(android,/versionName = "14\.0"/);
  assert.match(css,/prefers-reduced-motion:reduce/);
  assert.match(css,/data-motion="on"/);
  assert.match(css,/var\(--nav-drop\)/);
  assert.match(css,/coast\.webp/);
});
test('dark and light system chrome and local preference keys remain stable',()=>{
 const app=read('app.js'),native=read('android/app/src/main/java/com/averagedadtris/fitness/MainActivity.kt');
 assert.match(app,/fitness-dashboard-appearance-v13/);
 assert.match(app,/fitness-dashboard-motion-v13/);
 assert.match(app,/#1b1b1e':'#f1f0ed/);
 assert.match(native,/Color.rgb\(27,27,30\)/);
 assert.match(native,/Color.rgb\(241,240,237\)/);
});


test('Soft Studio uses solid charcoal, pastel cards and line icons with one-click theme',()=>{const css=read('midnight.css'),html=read('index.html'),app=read('app.js');assert.doesNotMatch(css,/Midnight Dots|data:font\/ttf/);assert.doesNotMatch(html,/&#xE0[0-9A-F]{2};/);assert.match(css,/--studio-mint:#c9e9e5/);assert.match(css,/--studio-bg:#1b1b1e/);assert.match(html,/id="quickThemeToggle"/);assert.match(html,/<svg viewBox="0 0 24 24"/);assert.match(app,/changeAppearance\(darkMode\(\)\?'light':'dark',false\)/);});
