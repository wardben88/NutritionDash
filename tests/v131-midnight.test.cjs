const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const read=p=>fs.readFileSync(p,'utf8');
test('Midnight CSS is available in PWA and native build, with coherent versions',()=>{
  const html=read('index.html'),css=read('midnight.css'),android=read('android/app/build.gradle.kts');
  assert.match(html,/style\.css[^>]*><link rel="stylesheet" href="\.\/midnight\.css">/);
  assert.match(read('sw.js'),/midnight\.css/);
  assert.match(android,/"style\.css", "midnight\.css"/);
  assert.match(android,/versionCode = 134/);assert.match(android,/versionName = "13\.4"/);
  assert.match(css,/prefers-reduced-motion:reduce/);
  assert.match(css,/data-motion="on"/);
  assert.match(css,/var\(--nav-drop\)/);
  assert.match(css,/coast\.webp/);
});
test('dark and light system chrome and local preference keys remain stable',()=>{
 const app=read('app.js'),native=read('android/app/src/main/java/com/averagedadtris/fitness/MainActivity.kt');
 assert.match(app,/fitness-dashboard-appearance-v13/);
 assert.match(app,/fitness-dashboard-motion-v13/);
 assert.match(app,/#09121e':'#e9eef5/);
 assert.match(native,/Color.rgb\(9,18,30\)/);
 assert.match(native,/Color.rgb\(233,238,245\)/);
});

 test("Midnight Dots display accent",()=>{const css=read("midnight.css");assert.match(css,/@font-face\{font-family:"Midnight Dots"/);assert.match(css,/dashboard-brand h1\{font-family:"Midnight Dots"/);assert.match(css,/simple-count strong\{font-family:"Midnight Dots"/);});

test('balanced display type and one-click theme switch',()=>{const css=read('midnight.css'),html=read('index.html'),app=read('app.js');assert.match(html,/id="quickThemeToggle"/);assert.match(css,/#nav \.nav-label,[^{}]*\{font:600 13px\/1.2 system-ui/);assert.match(css,/\.flow-dot-icon\{font:400 26px\/1 "Midnight Dots"/);assert.match(app,/changeAppearance\(darkMode\(\)\?'light':'dark',false\)/);});
